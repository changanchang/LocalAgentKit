import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createLlamaCppLocalAdapter, type LlamaCppResponse, type LlamaCppTransport } from '../src/core/llamacpp-local.ts';
import type { AgentAdapter, GenerationInput, GenerationResult } from '../src/core/types.ts';

const model = 'local-text-model';
const modelId = 'llamacpp:' + model;
const build = 'synthetic-v1.3.0';
const privatePath = '/synthetic/private-model-path/model.gguf';
const props = () => ({
  model_alias: model, model_path: privatePath, build_info: build,
  is_sleeping: false, cors_proxy_enabled: false, endpoint_props: false, endpoint_slots: false, endpoint_metrics: false, ui: false, total_slots: 1,
  modalities: { vision: false, video: false, audio: false }, default_generation_settings: { n_ctx: 4096 },
});
const catalog = () => ({
  object: 'list',
  data: [{
    id: model, aliases: [model], object: 'model', owned_by: 'llamacpp',
    architecture: { input_modalities: ['text'], output_modalities: ['text'] },
    meta: { n_ctx: 4096, size: 4_000_000 },
  }],
  models: [{ name: model, model, type: 'model', capabilities: ['completion'] }],
});
const input = (): GenerationInput => ({
  model: { id: modelId, agentId: 'llamacpp', name: model, simulated: false, multiplier: null },
  messages: [{ role: 'user', content: 'Synthetic only: 你好' }],
});
const base = { model, system_fingerprint: build, object: 'chat.completion.chunk', id: 'chatcmpl-fixture' };
const choice = (delta: unknown, finish_reason: null | string = null) => ({ ...base, choices: [{ index: 0, delta, finish_reason }] });
const usage = { ...base, choices: [], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15, prompt_tokens_details: { cached_tokens: 0 } } };
const events = [choice({ role: 'assistant', content: null }), choice({ content: '你好🌱' }), choice({}, 'stop'), usage, '[DONE]'];
function frames(values: unknown[]): Buffer {
  return Buffer.from(': heartbeat\r\n\r\n' + values.map(value => 'data: ' + (typeof value === 'string' ? value : JSON.stringify(value)) + '\r\n\r\n').join(''));
}
type Route = Parameters<LlamaCppTransport>[0];
type Override = (route: Route, body: Record<string, unknown> | undefined, signal: AbortSignal, call: number) => LlamaCppResponse | undefined;

function fixture(override?: Override) {
  const calls: { route: Route; body: Record<string, unknown> | undefined }[] = [];
  let closed = 0;
  const dataResponse = (data: unknown, status = 200): LlamaCppResponse => {
    const bytes = Buffer.from(JSON.stringify(data));
    return fromBuffer(bytes, 'application/json', status);
  };
  const fromBuffer = (bytes: Buffer, contentType: string, status = 200): LlamaCppResponse => {
    const iterable = async function* () { for (let i = 0; i < bytes.length; i += 3) yield bytes.subarray(i, i + 3); };
    return { status, contentType, bytes: iterable(), close() { closed++; } };
  };
  const transport: LlamaCppTransport = async (route, body, signal) => {
    signal.throwIfAborted();
    calls.push({ route, body });
    const changed = override?.(route, body, signal, calls.length);
    if (changed) return changed;
    if (route === '/props') return dataResponse(props());
    if (route === '/v1/models') return dataResponse(catalog());
    return fromBuffer(frames(events), 'text/event-stream; charset=utf-8');
  };
  return { transport, calls, closed: () => closed, dataResponse, fromBuffer };
}
function adapter(transport: LlamaCppTransport, limits: { idleTimeoutMs?: number; totalTimeoutMs?: number; maxRequestBytes?: number } = {}): AgentAdapter {
  return createLlamaCppLocalAdapter({ modelAlias: model, trustedLocalSingleModel: true, transport, ...limits });
}
async function collect(ad: AgentAdapter, req = input(), signal = new AbortController().signal) {
  const it = ad.generate(req, signal)[Symbol.asyncIterator]();
  const chunks: string[] = [];
  for (;;) {
    const n = await it.next();
    if (n.done) return { text: chunks.join(''), result: n.value as GenerationResult };
    chunks.push(n.value);
  }
}
function jsonResponse(value: unknown, status = 200): LlamaCppResponse {
  return { status, contentType: 'application/json', bytes: (async function* () { yield Buffer.from(JSON.stringify(value)); })(), close() {} };
}
function streamResponse(value: Buffer, status = 200): LlamaCppResponse {
  return { status, contentType: 'text/event-stream', bytes: (async function* () { yield value; })(), close() {} };
}

test('requires explicit operator trust and a path-free exact alias', () => {
  const f = fixture();
  assert.throws(() => createLlamaCppLocalAdapter({ modelAlias: model, trustedLocalSingleModel: false as true, transport: f.transport }));
  for (const unsafe of ['https://server/model', '../model', 'model.gguf', 'vendor/model', 'a:b', ' alias', '']) {
    assert.throws(() => createLlamaCppLocalAdapter({ modelAlias: unsafe, trustedLocalSingleModel: true, transport: f.transport }));
  }
  assert.equal(f.calls.length, 0);
});

test('direct v1.3 metadata verifies one model without disclosing model path or build', async () => {
  const f = fixture();
  const result = await adapter(f.transport).discover();
  assert.equal(result.status, 'ready');
  assert.equal(result.policy?.state, 'local_only');
  assert.equal(result.policy?.reasonCode, 'local_operator_attested');
  assert.deepEqual(result.models, [input().model]);
  assert.deepEqual(f.calls.map(c => c.route), ['/props', '/v1/models', '/props']);
  assert.ok(f.calls.every(c => c.body === undefined));
  assert.equal(f.closed(), 3);
  assert.ok(!JSON.stringify(result).includes(privatePath));
  assert.ok(!JSON.stringify(result).includes(build));
});

test('rejects router, unknown/remote path, sleeping, tunnel, multimodal and mutable/server-tool markers', async () => {
  const variants = [
    { role: 'router', model_path: 'none' }, { role: 'proxy' }, { model_path: 'https://models.example/model.gguf' },
    { model_path: '../model.gguf' }, { model_path: '//remote/share/model.gguf' },
    { model_path: '\\\\server\\share\\model.gguf' }, { model_path: '/synthetic/../model.gguf' },
    { model_alias: 'another' }, { is_sleeping: true }, { cors_proxy_enabled: true },
    { endpoint_props: true }, { endpoint_slots: true }, { endpoint_metrics: true }, { ui: true }, { connect_code: 'synthetic-nonempty' },
    { rpc_servers: ['synthetic-remote'] }, { remote_model: 'alias' }, { tools_enabled: true },
    { mcp_servers: { fixture: {} } }, { cache_disk: '/synthetic/path' }, { modalities: { vision: true, video: false, audio: false } },
  ];
  for (const patch of variants) {
    const f = fixture(route => route === '/props' ? jsonResponse({ ...props(), ...patch }) : undefined);
    const ad = adapter(f.transport);
    const result = await ad.discover();
    assert.equal(result.status, 'unknown');
    assert.deepEqual(result.models, []);
    assert.equal(result.policy?.state, 'blocked');
    await assert.rejects(() => collect(ad), { code: 'agent_unavailable' });
    assert.ok(!f.calls.some(c => c.route === '/v1/chat/completions'));
  }
});

test('rejects multiple/mismatched model entries and changes in direct metadata between probes', async () => {
  const variants = [
    { ...catalog(), data: [...catalog().data, ...catalog().data] },
    { ...catalog(), data: [{ ...catalog().data[0], owned_by: 'proxy' }] },
    { ...catalog(), data: [{ ...catalog().data[0], aliases: [model, 'fallback'] }] },
    { ...catalog(), data: [{ ...catalog().data[0], architecture: { input_modalities: ['text'], output_modalities: ['audio'] } }] },
    { ...catalog(), data: [{ ...catalog().data[0], meta: { n_ctx: 2, size: 5 } }] },
  ];
  for (const result of variants) {
    const f = fixture(route => route === '/v1/models' ? jsonResponse(result) : undefined);
    assert.deepEqual((await adapter(f.transport).discover()).models, []);
  }
  const changed = fixture((route, _body, _signal, call) => route === '/props' && call === 3 ? jsonResponse({ ...props(), model_path: '/different/file.gguf' }) : undefined);
  assert.equal((await adapter(changed.transport).discover()).status, 'unknown');
});

test('strict text generation streams split UTF-8, preserves terminal usage and forwards only allowed parameters', async () => {
  const f = fixture();
  const req = input();
  req.parameters = { temperature: 0.7, topP: 0.8, maxOutputTokens: 20, frequencyPenalty: 0, presencePenalty: -0.2, seed: 7 };
  const result = await collect(adapter(f.transport), req);
  assert.equal(result.text, '你好🌱');
  assert.deepEqual(result.result, { finishReason: 'stop', usage: { promptTokens: 12, completionTokens: 3 } });
  assert.deepEqual(f.calls.map(c => c.route), ['/props', '/v1/models', '/props', '/v1/chat/completions']);
  const body = f.calls[3]!.body!;
  assert.equal(body.model, model); assert.equal(body.max_tokens, 20); assert.equal(body.stream, true);
  assert.equal(body.cache_prompt, false); assert.equal(body.reasoning_effort, 'none'); assert.equal(body.seed, 7);
  assert.deepEqual(body.stream_options, { include_usage: true });
  assert.deepEqual(body.messages, req.messages);
  assert.ok(!JSON.stringify(body).includes(privatePath));
  assert.equal(f.closed(), 4);
});
test('wrong model and unsafe inputs are refused before any metadata or chat request', async () => {
  const f = fixture();
  const ad = adapter(f.transport);
  await assert.rejects(() => collect(ad, { ...input(), model: { ...input().model, id: 'llamacpp:other' } }), { code: 'model_not_found' });
  for (const req of [
    { ...input(), parameters: { maxOutputTokens: 0 } },
    { ...input(), parameters: { seed: 1.5 } },
    { ...input(), parameters: { temperature: 3 } },
    { ...input(), parameters: { arbitrary_path: 'fixture' } } as unknown as GenerationInput,
    { ...input(), messages: [{ role: 'user', content: 'x', tools: [] }] } as unknown as GenerationInput,
    { ...input(), messages: [{ role: 'user', content: 'x'.repeat(10000) }] } as GenerationInput,
  ]) await assert.rejects(() => collect(adapter(f.transport, { maxRequestBytes: 4096 }), req));
  assert.equal(f.calls.length, 0);
});
test('redirects, malformed/missing terminal events and tool/reasoning output fail closed', async () => {
  const good = [...events];
  const badStreams = [
    good.slice(0, -1), good.filter(value => value !== usage),
    [choice({ content: 'x' }), choice({}, 'tool_calls'), usage, '[DONE]'],
    [choice({ tool_calls: [{ type: 'function' }] }), ...good],
    [choice({ reasoning_content: 'private synthetic field' }), ...good],
    [{ ...choice({ content: 'x' }), model: 'other' }, ...good],
    [{ ...choice({ content: 'x' }), system_fingerprint: 'different' }, ...good],
    [choice({ content: 'x' }), choice({}, 'stop'), choice({ content: 'late' }), usage, '[DONE]'],
    [choice({ content: 'x' }), choice({}, 'stop'), { ...usage, usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 999 } }, '[DONE]'],
    [choice({ content: 'x' }), choice({}, 'stop'), { ...usage, usage: { ...usage.usage, prompt_tokens_details: { cached_tokens: 2 } } }, '[DONE]'],
    [...good, choice({ content: 'after done' })],
  ];
  for (const stream of badStreams) {
    const f = fixture(route => route === '/v1/chat/completions' ? streamResponse(frames(stream)) : undefined);
    await assert.rejects(() => collect(adapter(f.transport)), error => {
      assert.match(String(error), /unavailable or invalid/);
      assert.ok(!String(error).includes('private synthetic field'));
      return true;
    });
  }
  for (const routeToBlock of ['/props', '/v1/models', '/v1/chat/completions']) {
    const f = fixture(route => route === routeToBlock ? jsonResponse({}, 302) : undefined);
    await assert.rejects(() => collect(adapter(f.transport)));
  }
});
test('length finish is accepted with actual usage; malformed or oversized SSE is rejected', async () => {
  const f = fixture(route => route === '/v1/chat/completions' ? streamResponse(frames([choice({}, 'length'), usage, '[DONE]'])) : undefined);
  assert.equal((await collect(adapter(f.transport))).result.finishReason, 'length');
  for (const raw of [
    Buffer.from('data: invalid-json\n\n'),
    Buffer.from('data: ' + 'x'.repeat(300000) + '\n\n'),
    Buffer.from('data: [DONE]'),
    Buffer.from([0xff, 0x0a]),
  ]) {
    const g = fixture(route => route === '/v1/chat/completions' ? streamResponse(raw) : undefined);
    await assert.rejects(() => collect(adapter(g.transport)));
  }
});

test('disconnect and idle heartbeat cancellation close upstream and never finish successfully', async () => {
  let started = false, closed = false;
  const f = fixture((route, _body, signal) => {
    if (route !== '/v1/chat/completions') return undefined;
    return {
      status: 200, contentType: 'text/event-stream',
      bytes: (async function* () {
        started = true;
        while (true) {
          yield Buffer.from(': heartbeat\n\n');
          await sleep(10, undefined, { signal });
        }
      })(),
      close() { closed = true; },
    };
  });
  await assert.rejects(() => collect(adapter(f.transport, { idleTimeoutMs: 60, totalTimeoutMs: 1000 })));
  assert.ok(started && closed);
  const controller = new AbortController();
  closed = started = false;
  const pending = collect(adapter(f.transport, { idleTimeoutMs: 500, totalTimeoutMs: 1000 }), input(), controller.signal);
  const stop = setTimeout(() => controller.abort(new Error('synthetic cancellation')), 30);
  try { await assert.rejects(pending, /synthetic cancellation/); }
  finally { clearTimeout(stop); }
  assert.ok(started && closed);
});

test('total generation timeout is independent of visible output and iterator return closes a partial response', async () => {
  let closed = 0, emitted = 0;
  const f = fixture((route, _body, signal) => {
    if (route !== '/v1/chat/completions') return undefined;
    return {
      status: 200, contentType: 'text/event-stream',
      bytes: (async function* () {
        while (true) {
          emitted++;
          yield frames([choice({ content: 'piece' })]);
          await sleep(10, undefined, { signal });
        }
      })(),
      close() { closed++; },
    };
  });
  await assert.rejects(() => collect(adapter(f.transport, { idleTimeoutMs: 50, totalTimeoutMs: 110 })));
  assert.ok(emitted >= 2);
  assert.equal(closed, 1);
  const it = adapter(f.transport).generate(input(), new AbortController().signal)[Symbol.asyncIterator]();
  assert.equal((await it.next()).value, 'piece');
  await it.return?.();
  assert.equal(closed, 2);
});

test('unexpected metadata media type and byte overflow cannot make a runtime selectable', async () => {
  for (const response of [
    { status: 200, contentType: 'text/html', bytes: (async function* () { yield Buffer.from('{}'); })(), close() {} },
    { status: 200, contentType: 'application/json', bytes: (async function* () { yield Buffer.alloc(4 * 1024 * 1024 + 1); })(), close() {} },
  ]) {
    const f = fixture(route => route === '/props' ? response : undefined);
    const result = await adapter(f.transport).discover();
    assert.equal(result.status, 'unknown');
    assert.equal(result.models.length, 0);
    assert.deepEqual(f.calls.map(c => c.route), ['/props']);
  }
});
