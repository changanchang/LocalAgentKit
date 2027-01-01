import assert from 'node:assert/strict';
import { after, mock, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { getEventListeners, EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { syncBuiltinESMExports } from 'node:module';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import childProcess from 'node:child_process';

// Fail closed even if an SDK regression tries to reach a daemon, open a
// gateway listener, use fetch, or execute an installed provider. The only
// enabled transport below is an offline, in-memory Ollama protocol fixture.
const forbiddenCalls: string[] = [];
function forbidden(kind: string): never {
  forbiddenCalls.push(kind);
  throw new Error('SDK test denied an unexpected ' + kind);
}
for (const method of ['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync', 'fork'] as const) {
  mock.method(childProcess, method, () => forbidden('process invocation'));
}
mock.method(net.Server.prototype, 'listen', () => forbidden('server listener'));
mock.method(net.Socket.prototype, 'connect', () => forbidden('socket connection'));
mock.method(globalThis, 'fetch', () => forbidden('fetch'));
mock.method(http, 'get', () => forbidden('HTTP GET'));
mock.method(https, 'request', () => forbidden('HTTPS request'));
mock.method(https, 'get', () => forbidden('HTTPS GET'));

const alias = 'sdk-fixture:latest';
const localId = 'ollama:' + alias;
const localText = '本地 🐈';
type LocalMode = 'ok' | 'partial' | 'wrongModel' | 'oversize' | 'blocked' | 'length';
let fixtureMode: LocalMode | undefined;
const requests: Array<{ path: string; method: string; body: unknown }> = [];
let closedResponses = 0;
let stallStatus = false;
const stalledStatus = new Set<AbortSignal>();
let cancelledStatus = 0;

function localEvent(content: string, done = false, extra: Record<string, unknown> = {}) {
  return { model: alias + ':local', done, message: { role: 'assistant', content }, ...extra };
}
function responseFor(path: string): { mime: string; bytes: Buffer[] } {
  const json = (value: unknown) => ({ mime: 'application/json', bytes: [Buffer.from(JSON.stringify(value))] });
  switch (path) {
    case '/api/status': return json({ cloud: { disabled: fixtureMode !== 'blocked', source: 'env' } });
    case '/api/tags': return json({ models: [{ name: alias, model: alias, size: 512, digest: 'a'.repeat(64) }] });
    case '/api/show': return json({ capabilities: ['completion'] });
    case '/api/chat': {
      const done = localEvent('🐈', true, { done_reason: fixtureMode === 'length' ? 'length' : 'stop', prompt_eval_count: 7, eval_count: 3 });
      const events = fixtureMode === 'partial' ? [localEvent('已收到部分文本')] :
        fixtureMode === 'wrongModel' ? [localEvent('first'), { ...done, model: 'other:latest' }] :
        fixtureMode === 'oversize' ? [localEvent('x'.repeat(1025), true, { done_reason: 'stop' })] :
        [localEvent('本地 '), done];
      // Split every byte, including CJK and emoji, into distinct chunks.
      const full = Buffer.from(events.map(value => JSON.stringify(value)).join('\n') + '\n');
      return { mime: 'application/x-ndjson', bytes: Array.from(full, byte => Buffer.from([byte])) };
    }
    default: return forbidden('unknown fixture route');
  }
}
const intercept = ((options: http.RequestOptions, callback: (res: http.IncomingMessage) => void) => {
  if (!fixtureMode || options.protocol !== 'http:' || options.hostname !== '127.0.0.1' ||
      options.port !== 11434 || options.agent !== false || typeof options.path !== 'string' ||
      !['/api/status', '/api/tags', '/api/show', '/api/chat'].includes(options.path)) {
    return forbidden('HTTP request');
  }
  const path = options.path;
  assert.equal(options.method, path === '/api/show' || path === '/api/chat' ? 'POST' : 'GET');
  assert.ok(options.signal instanceof AbortSignal);
  assert.ok(!Object.keys(options.headers ?? {}).some(key => key.toLowerCase() === 'authorization'));
  const signal = options.signal;
  signal.throwIfAborted();
  let response: Readable | undefined;
  const req = Object.assign(new EventEmitter(), {
    setTimeout: () => req,
    destroy: () => { response?.destroy(); return req; },
    end(payload?: Buffer) {
      const body = payload === undefined ? undefined : JSON.parse(payload.toString('utf8'));
      requests.push({ path, method: String(options.method), body });
      if (stallStatus && path === '/api/status') {
        // Model metadata is hung until the SDK propagates cancellation to its
        // actual underlying request, exactly as a real socket would do.
        stalledStatus.add(signal);
        const stop = () => {
          stalledStatus.delete(signal);
          cancelledStatus++;
          req.emit('error', signal.reason);
        };
        signal.addEventListener('abort', stop, { once: true });
        if (signal.aborted) stop();
        return req;
      }
      const result = responseFor(path);
      response = Object.assign(Readable.from(result.bytes), { statusCode: 200, headers: { 'content-type': result.mime } });
      response.once('close', () => { closedResponses++; });
      callback(response as unknown as http.IncomingMessage);
      return req;
    },
  });
  return req as unknown as http.ClientRequest;
}) as typeof http.request;
mock.method(http, 'request', intercept);
syncBuiltinESMExports();

// Import only after installing the guards for named ESM built-in imports.
const { createLocalAgentKit, LocalAgentKitError } = await import('../src/sdk.ts');
after(() => {
  mock.restoreAll();
  syncBuiltinESMExports();
  assert.deepEqual(forbiddenCalls, [], 'no real daemon, network, account CLI, or HTTP server was used');
});
type Client = Awaited<ReturnType<typeof createLocalAgentKit>>;
type Request = Parameters<Client['generate']>[0];
type Options = Parameters<typeof createLocalAgentKit>[0];
const modelIds = ['demo:delay', 'demo:echo', 'demo:empty', 'studio:echo'];
const code = (expected: string) => (error: unknown) => error instanceof LocalAgentKitError && error.code === expected;
const prefix = '[Demo: demo] Echo: ';
const prompt = (model = 'demo:echo', content = '你好 🐈'): Request => ({ model, messages: [{ role: 'user', content }] });
const result = (model: string, text: string, finishReason: 'stop' | 'length' = 'stop') =>
  ({ model, text, simulated: true, finishReason, usage: null });
type StreamEvent = Awaited<ReturnType<Client['stream']> extends AsyncIterable<infer E> ? E : never>;

async function collect(client: Client, value: Request) {
  const events: StreamEvent[] = [];
  for await (const event of client.stream(value)) events.push(event);
  const text = events.map(event => event.type === 'delta' ? event.text : '').join('');
  const terminal = events.filter(event => event.type === 'done');
  assert.equal(terminal.length, 1, 'exactly one successful terminal event');
  assert.equal(events.at(-1), terminal[0], 'no events after the terminal event');
  assert.ok(events.slice(0, -1).every(event => event.type === 'delta' && event.text.length > 0));
  return { text, terminal: terminal[0] };
}

test('SDK by default starts no listener/daemon, discovers the same four preview models and blocks account/local candidates', async t => {
  const kit = await createLocalAgentKit();
  t.after(() => kit.close());
  const discovery = await kit.discover();
  assert.equal(discovery.filter(row => row.simulated).length, 2);
  const blocked = discovery.filter(row => !row.simulated);
  assert.ok(blocked.length >= 23);
  assert.ok(blocked.every(row => row.status !== 'ready' && row.policy?.state === 'blocked' &&
    row.capabilities?.generation === false && row.models.length === 0));
  const workbuddy = discovery.find(row => row.id === 'workbuddy');
  assert.equal(workbuddy?.policy?.state, 'blocked');
  assert.equal(workbuddy?.authStatus, 'unknown');
  assert.deepEqual(workbuddy?.models, []);
  const listed = await kit.listModels();
  assert.deepEqual(listed.map(row => row.id).sort(), modelIds);
  assert.ok(listed.every(row => row.simulated));
  // Mutating any caller-side catalog must not change a later route resolution.
  listed[0]!.name = 'changed by consumer';
  discovery[0]!.models[0]!.id = 'wrong:route';
  assert.deepEqual((await kit.listModels()).map(row => row.id).sort(), modelIds);
  assert.deepEqual(await kit.generate(prompt()), result('demo:echo', prefix + '你好 🐈'));
  assert.equal(requests.length, 0);
});

test('generate and stream preserve exact model, Unicode text, deterministic sampling and null preview usage', async t => {
  const kit = await createLocalAgentKit();
  t.after(() => kit.close());
  const request = { ...prompt(), temperature: .2, top_p: .8, frequency_penalty: .1, presence_penalty: -.5, seed: 2 };
  const generated = await kit.generate(request);
  assert.deepEqual(generated, result('demo:echo', prefix + '你好 🐈'));
  const streamed = await collect(kit, request);
  assert.equal(streamed.text, generated.text);
  assert.deepEqual(streamed.terminal, { type: 'done', model: 'demo:echo', simulated: true, finishReason: 'stop', usage: null });
  const [left, right] = await Promise.all([kit.generate(prompt('demo:echo', '甲')), kit.generate(prompt('studio:echo', '乙'))]);
  assert.deepEqual(left, result('demo:echo', prefix + '甲'));
  assert.deepEqual(right, result('studio:echo', '[Demo: studio] Echo: 乙'));
});

test('both token-budget spellings cap simulated UTF-8 bytes without splitting or skipping an emoji', async t => {
  const kit = await createLocalAgentKit();
  t.after(() => kit.close());
  const prefixBytes = Buffer.byteLength(prefix);
  for (const field of ['max_tokens', 'max_completion_tokens'] as const) {
    for (const [budget, text] of [[prefixBytes + 4, prefix + '🐈'], [prefixBytes + 3, prefix], [1, '[']] as const) {
      const input = { ...prompt('demo:echo', '🐈x'), [field]: budget };
      const generated = await kit.generate(input);
      assert.deepEqual(generated, result('demo:echo', text, 'length'));
      assert.ok(Buffer.byteLength(generated.text) <= budget);
      assert.ok(generated.text.isWellFormed());
      const streamed = await collect(kit, input);
      assert.equal(streamed.text, text);
      assert.deepEqual(streamed.terminal, { type: 'done', model: 'demo:echo', simulated: true, finishReason: 'length', usage: null });
    }
  }
});

test('strict request/config validation rejects tools, guessing, wrong routes, oversized requests and unapproved capabilities', async t => {
  const kit = await createLocalAgentKit({ maxBodyBytes: 4096 });
  t.after(() => kit.close());
  const invalid = [
    { ...prompt(), tools: [{ type: 'function' }] },
    { ...prompt(), tool_choice: 'auto' },
    { ...prompt(), response_format: { type: 'json_object' } },
    { ...prompt(), provider: 'workbuddy' },
    { ...prompt(), max_tokens: 2, max_completion_tokens: 3 },
    { ...prompt(), temperature: NaN }, { ...prompt(), top_p: 1.1 },
    { ...prompt(), seed: -1 }, { ...prompt(), max_tokens: 0 }, { ...prompt(), presence_penalty: 3 },
    { ...prompt(), messages: [{ role: 'tool', content: 'placeholder' }] },
    { ...prompt(), messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://example.invalid' } }] }] },
    { ...prompt(), messages: [{ role: 'user', content: 'placeholder', tool_calls: [] }] },
    { ...prompt(), messages: [{ role: 'user', content: '' }] },
    prompt('demo:echo', '猫'.repeat(1800)),
    ...['Echo', 'workbuddy:echo', 'codex:echo', 'ollama:' + alias, 'studio:delay', 'demo:unknown', 'missing:echo'].map(id => prompt(id)),
  ];
  for (const input of invalid) {
    await assert.rejects(async () => kit.generate(input as Request));
    await assert.rejects(async () => collect(kit, input as Request));
  }
  for (const option of [
    null, [], { port: 8318 }, { key: 'synthetic-test-key' }, { configPath: '/not-a-real-file' },
    { baseURL: 'https://example.invalid' }, { adapters: [] }, { registry: {} }, { clientOrigins: [] },
    { maxConcurrent: 0 }, { maxBodyBytes: 1024 }, { maxOutputChars: 1 },
    { idleTimeoutMs: 1000, totalTimeoutMs: 500 }, { providers: { workbuddy: true } },
    { providers: { ollamaLocal: { url: 'http://127.0.0.1:11434' } } },
    { providers: { llamacppLocal: { modelAlias: 'fiction', trustedLocalSingleModel: false } } },
    { providers: { mlxLocal: { modelAlias: 'fiction', trustedLocalSingleModel: true, transport: 'custom' } } },
  ]) {
    await assert.rejects(async () => {
      const bad = await createLocalAgentKit(option as Options);
      await bad.close();
    });
  }
  await assert.rejects(kit.generate(prompt('studio:delay')), code('model_not_found'));
  await assert.rejects(kit.generate(prompt('workbuddy:echo')), code('agent_unavailable'));
  assert.equal(requests.length, 0);
  assert.deepEqual(await kit.generate(prompt('demo:echo', 'ok')), result('demo:echo', prefix + 'ok'));
});

test('empty diagnostics reject instead of succeeding or silently falling back', async t => {
  const kit = await createLocalAgentKit();
  t.after(() => kit.close());
  await assert.rejects(kit.generate(prompt('demo:empty')), code('empty_output'));
  const observed: StreamEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of kit.stream(prompt('demo:empty'))) observed.push(event);
  });
  assert.ok(!observed.some(event => event.type === 'done'));
  assert.equal((await kit.generate(prompt())).finishReason, 'stop');
});

test('pre-abort and in-flight abort stop SDK operations, remove listeners and free concurrency slots', { timeout: 3000 }, async t => {
  const kit = await createLocalAgentKit({ maxConcurrent: 1 });
  t.after(() => kit.close());
  const pre = new AbortController();
  pre.abort();
  await assert.rejects(async () => kit.discover({ signal: pre.signal }), code('cancelled'));
  await assert.rejects(async () => kit.listModels({ signal: pre.signal }), code('cancelled'));
  await assert.rejects(async () => kit.generate(prompt(), { signal: pre.signal }), code('cancelled'));
  await assert.rejects(async () => {
    for await (const _event of kit.stream(prompt(), { signal: pre.signal })) { /* cannot yield */ }
  });
  const controller = new AbortController();
  const pending = kit.generate(prompt('demo:delay'), { signal: controller.signal });
  const rejection = assert.rejects(pending, code('cancelled'));
  await sleep(30);
  controller.abort();
  await rejection;
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  assert.equal((await kit.generate(prompt())).finishReason, 'stop');

  const mid = new AbortController();
  const iterator = kit.stream(prompt(), { signal: mid.signal })[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value?.type, 'delta');
  mid.abort();
  await assert.rejects(iterator.next(), code('cancelled'));
  assert.equal(getEventListeners(mid.signal, 'abort').length, 0);
  assert.equal((await kit.generate(prompt())).finishReason, 'stop');
});

test('concurrency limit rejects busy calls, and early stream return releases its slot', { timeout: 3000 }, async t => {
  const kit = await createLocalAgentKit({ maxConcurrent: 1 });
  t.after(() => kit.close());
  const iterator = kit.stream(prompt())[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value?.type, 'delta');
  await assert.rejects(kit.generate(prompt('studio:echo')), code('local_busy'));
  await assert.rejects(async () => collect(kit, prompt('studio:echo')), code('local_busy'));
  await iterator.return?.();
  assert.deepEqual(await kit.generate(prompt('studio:echo', 'free')), result('studio:echo', '[Demo: studio] Echo: free'));
});

test('idle timeout rejects a silent model and never emits success; the SDK remains usable', { timeout: 3500 }, async t => {
  const kit = await createLocalAgentKit({ maxConcurrent: 1, idleTimeoutMs: 1000, totalTimeoutMs: 3000 });
  t.after(() => kit.close());
  const observed: StreamEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of kit.stream(prompt('demo:delay'))) observed.push(event);
  }, code('idle_timeout'));
  assert.deepEqual(observed, []);
  assert.equal((await kit.generate(prompt())).finishReason, 'stop');
});

test('total deadline rejects after a delta even if it arrived before the idle budget expired', { timeout: 5500 }, async t => {
  const kit = await createLocalAgentKit({ maxConcurrent: 1, idleTimeoutMs: 2700, totalTimeoutMs: 3300 });
  t.after(() => kit.close());
  const observed: StreamEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of kit.stream(prompt('demo:delay'))) observed.push(event);
  }, code('total_timeout'));
  assert.ok(observed.some(event => event.type === 'delta'));
  assert.ok(!observed.some(event => event.type === 'done'));
  assert.equal((await kit.generate(prompt())).finishReason, 'stop');
});

test('close cancels active generation, forbids further calls, and is idempotent without affecting another client', { timeout: 3000 }, async t => {
  const kit = await createLocalAgentKit();
  const other = await createLocalAgentKit();
  t.after(async () => { await kit.close(); await other.close(); });
  const active = kit.generate(prompt('demo:delay'));
  const rejected = assert.rejects(active, code('sdk_closed'));
  await sleep(30);
  await kit.close();
  await rejected;
  await kit.close();
  await assert.rejects(async () => kit.generate(prompt()), code('sdk_closed'));
  await assert.rejects(async () => kit.discover(), code('sdk_closed'));
  await assert.rejects(async () => kit.listModels(), code('sdk_closed'));
  await assert.rejects(async () => collect(kit, prompt()), code('sdk_closed'));
  assert.equal((await other.generate(prompt())).finishReason, 'stop');
});


test('SDK snapshots requests before iteration, rejects accessor/symbol metadata, and validates call options', async t => {
  const kit = await createLocalAgentKit();
  t.after(() => kit.close());
  const mutable = { model: 'demo:echo', messages: [{ role: 'user' as const, content: 'original' }] };
  const iterator = kit.stream(mutable);
  mutable.model = 'studio:echo';
  mutable.messages[0]!.content = 'changed';
  const observed: StreamEvent[] = [];
  for await (const event of iterator) observed.push(event);
  assert.equal(observed.map(event => event.type === 'delta' ? event.text : '').join(''), prefix + 'original');
  const last = observed.at(-1);
  assert.equal(last?.type, 'done');
  assert.equal(last?.type === 'done' && last.model, 'demo:echo');

  let getterInvoked = 0;
  const nested = { ...prompt(), messages: [{ role: 'user', get content() { getterInvoked++; return 'forbidden getter'; } }] };
  const accessor = { ...prompt(), get temperature() { getterInvoked++; return .5; } };
  const hidden = Object.defineProperty(prompt(), 'tools', { value: [], enumerable: false });
  const symbolic = { ...prompt(), [Symbol('synthetic')]: true };
  for (const invalid of [nested, accessor, hidden, symbolic]) {
    await assert.rejects(async () => kit.generate(invalid as Request), error =>
      error instanceof LocalAgentKitError && !error.message.includes('forbidden getter'));
  }
  assert.equal(getterInvoked, 0);
  const invalidCall = { signal: {}, timeout: 3 } as never;
  await assert.rejects(kit.generate(prompt(), invalidCall), code('invalid_options'));
  await assert.rejects(kit.discover(invalidCall), code('invalid_options'));
  await assert.rejects(kit.listModels(invalidCall), code('invalid_options'));
});

test('closing while a consumer is suspended at its first delta cancels the held iterator', { timeout: 2000 }, async t => {
  const kit = await createLocalAgentKit({ maxConcurrent: 1 });
  t.after(() => kit.close());
  const caller = new AbortController();
  const iterator = kit.stream(prompt(), { signal: caller.signal })[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value?.type, 'delta');
  await kit.close();
  assert.equal(getEventListeners(caller.signal, 'abort').length, 0);
  await assert.rejects(iterator.next(), code('sdk_closed'));
});

test('explicit local runtime uses the reviewed provider factory and returns only validated text, finish reason and real fixture usage', async t => {
  fixtureMode = 'ok'; requests.length = 0; closedResponses = 0;
  t.after(() => { fixtureMode = undefined; requests.length = 0; });
  const kit = await createLocalAgentKit({ providers: { ollamaLocal: true }, maxOutputChars: 1024 });
  t.after(() => kit.close());
  assert.equal(requests.length, 0, 'construction must not probe the daemon');
  const models = await kit.listModels();
  assert.deepEqual(models.map(model => model.id).sort(), [...modelIds, localId].sort());
  assert.equal(models.find(model => model.id === localId)?.simulated, false);
  assert.ok(requests.every(call => call.path !== '/api/chat'));
  const request = { ...prompt(localId), temperature: .4, top_p: .8, max_tokens: 48, frequency_penalty: .1, presence_penalty: -.1, seed: 21 };
  const usage = { promptTokens: 7, completionTokens: 3, totalTokens: 10 };
  assert.deepEqual(await kit.generate(request), { model: localId, text: localText, simulated: false, finishReason: 'stop', usage });
  fixtureMode = 'length';
  const streamed = await collect(kit, request);
  assert.equal(streamed.text, localText);
  assert.deepEqual(streamed.terminal, { type: 'done', model: localId, simulated: false, finishReason: 'length', usage });
  const chats = requests.filter(call => call.path === '/api/chat');
  assert.equal(chats.length, 2);
  for (const chat of chats) {
    assert.deepEqual(chat.body, {
      model: alias + ':local', messages: request.messages, stream: true, think: false, truncate: false, shift: false,
      options: { temperature: .4, top_p: .8, num_predict: 48, frequency_penalty: .1, presence_penalty: -.1, seed: 21 },
    });
  }
  assert.ok(closedResponses > 0);
  fixtureMode = 'blocked';
  await assert.rejects(kit.generate(request));
  assert.equal(requests.filter(call => call.path === '/api/chat').length, 2, 'live policy failure must prevent another prompt');
  assert.deepEqual((await kit.listModels()).map(model => model.id).sort(), modelIds);
});

test('invalid local terminal/output never turns partial text into a successful completion or falls back', async t => {
  fixtureMode = 'partial'; requests.length = 0;
  t.after(() => { fixtureMode = undefined; requests.length = 0; });
  const kit = await createLocalAgentKit({ providers: { ollamaLocal: true }, maxOutputChars: 1024 });
  t.after(() => kit.close());
  for (const mode of ['partial', 'wrongModel', 'oversize'] as const) {
    fixtureMode = mode;
    const observed: StreamEvent[] = [];
    await assert.rejects(kit.generate(prompt(localId)));
    await assert.rejects(async () => {
      for await (const event of kit.stream(prompt(localId))) observed.push(event);
    });
    assert.ok(!observed.some(event => event.type === 'done'), 'failed local stream cannot report success');
    if (mode !== 'oversize') assert.ok(observed.some(event => event.type === 'delta'), 'partial text was received before failure');
  }
  assert.equal(requests.filter(call => call.path === '/api/chat').length, 6);
  assert.equal((await kit.generate(prompt())).simulated, true);
});

test('SDK nested provider config rejects getters, symbols, hidden or unknown fields without invoking them', async t => {
  let getterInvoked = 0;
  const getterProviders = { get ollamaLocal() { getterInvoked++; return true; } };
  const getterAttestation = {
    get modelAlias() { getterInvoked++; return 'fiction'; },
    trustedLocalSingleModel: true as const,
  };
  const getLocal = {
    modelAlias: 'fiction',
    get trustedLocalSingleModel() { getterInvoked++; return true; },
  };
  const hiddenProvider = Object.defineProperty({}, 'workbuddy', { value: true, enumerable: false });
  const hiddenAttestation = Object.defineProperty({
    modelAlias: 'fiction', trustedLocalSingleModel: true,
  }, 'url', { value: 'https://example.invalid', enumerable: false });
  for (const providers of [
    getterProviders, { llamacppLocal: getterAttestation }, { mlxLocal: getLocal },
    { [Symbol('synthetic')]: true }, hiddenProvider, { unsupported: true },
    { llamacppLocal: { modelAlias: 'fiction', trustedLocalSingleModel: true, [Symbol('synthetic')]: true } },
    { mlxLocal: hiddenAttestation },
    { mlxLocal: { modelAlias: 'fiction', trustedLocalSingleModel: true, credential: 'synthetic-test-credential' } },
  ]) {
    await assert.rejects(async () => createLocalAgentKit({ providers } as Options), code('invalid_options'));
  }
  assert.equal(getterInvoked, 0);
  const mutable = { ollamaLocal: false };
  const creating = createLocalAgentKit({ providers: mutable });
  mutable.ollamaLocal = true;
  const kit = await creating;
  t.after(() => kit.close());
  assert.deepEqual((await kit.listModels()).map(model => model.id).sort(), modelIds);
  assert.equal(requests.length, 0);
});

test('metadata admission shares four slots across discover/listModels; cancellation and close release pending provider probes', { timeout: 3500 }, async t => {
  fixtureMode = 'ok';
  stallStatus = true;
  requests.length = 0;
  cancelledStatus = 0;
  const kit = await createLocalAgentKit({ providers: { ollamaLocal: true } });
  t.after(async () => {
    await kit.close();
    fixtureMode = undefined;
    stallStatus = false;
    requests.length = 0;
  });
  const controllers = Array.from({ length: 4 }, () => new AbortController());
  const pending = controllers.map((controller, index) => index % 2 === 0
    ? kit.discover({ signal: controller.signal }) : kit.listModels({ signal: controller.signal }));
  // Observe rejection early even if an assertion or provider failure occurs.
  pending.forEach(work => { void work.catch(() => {}); });
  for (let wait = 0; stalledStatus.size < 4 && wait < 100; wait++) await sleep(5);
  assert.equal(stalledStatus.size, 4);
  await assert.rejects(kit.listModels(), code('metadata_busy'));
  await assert.rejects(kit.discover(), code('metadata_busy'));
  assert.equal(requests.length, 4, 'the rejected callers may not start another transport');
  const cancelled = assert.rejects(pending[0]!, code('cancelled'));
  controllers[0]!.abort();
  await cancelled;
  assert.equal(stalledStatus.size, 3);
  assert.equal(cancelledStatus, 1);
  assert.equal(getEventListeners(controllers[0]!.signal, 'abort').length, 0);

  // A subsequent caller may reuse the cancelled slot; existing stalled
  // probes remain separate and cannot leak into or poison this catalog.
  stallStatus = false;
  assert.deepEqual((await kit.listModels()).map(model => model.id).sort(), [...modelIds, localId].sort());
  assert.ok(requests.every(call => call.path !== '/api/chat'));
  const stopped = pending.slice(1).map(work => assert.rejects(work, code('sdk_closed')));
  await kit.close();
  await Promise.all(stopped);
  assert.equal(stalledStatus.size, 0);
  assert.equal(cancelledStatus, 4);
  for (const controller of controllers) assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  await assert.rejects(kit.listModels(), code('sdk_closed'));
});
