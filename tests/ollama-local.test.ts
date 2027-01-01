import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createOllamaLocalAdapter } from '../src/core/ollama-local.ts';
import type { OllamaResponse, OllamaTransport } from '../src/core/ollama-local.ts';
import type { GenerationInput } from '../src/core/types.ts';

const status = { cloud: { disabled: true, source: 'env' } };
const name = 'tiny-demo:latest';
const tag = (model = name, extra = {}) => ({ name: model, model, size: 123, digest: 'a'.repeat(64), ...extra });
const info = { capabilities: ['completion'], details: { format: 'gguf' } };
type Call = { path: Parameters<OllamaTransport>[0]; body: Parameters<OllamaTransport>[1]; signal: AbortSignal };

function reply(value: unknown, opts: { code?: number; type?: string; onClose?: () => void; bytes?: Uint8Array[] } = {}): OllamaResponse {
  const bytes = opts.bytes ?? [Buffer.from(JSON.stringify(value))];
  return {
    status: opts.code ?? 200, contentType: opts.type ?? 'application/json',
    bytes: (async function* () { yield* bytes; })(),
    close: opts.onClose ?? (() => {}),
  };
}
function event(content: string, done = false, extra = {}) {
  return { model: name + ':local', done, message: { role: 'assistant', content }, ...extra };
}
function stream(events: unknown[], onClose?: () => void) {
  const bytes = Buffer.from(events.map(x => JSON.stringify(x)).join('\n') + '\n');
  // Deliberately split all bytes, including a multibyte CJK character.
  return reply(null, { type: 'application/x-ndjson', bytes: [...bytes].map(x => Buffer.from([x])), onClose });
}
function fake(handler?: (call: Call) => OllamaResponse | Promise<OllamaResponse> | undefined) {
  const calls: Call[] = [];
  const transport: OllamaTransport = async (path, body, signal) => {
    signal.throwIfAborted();
    const call = { path, body, signal };
    calls.push(call);
    const custom = await handler?.(call);
    if (custom) return custom;
    switch (path) {
      case '/api/status': return reply(status);
      case '/api/tags': return reply({ models: [tag()] });
      case '/api/show': return reply(info);
      case '/api/chat': return stream([event('你好'), event(' world', true, { done_reason: 'stop', prompt_eval_count: 7, eval_count: 3 })]);
    }
  };
  return { calls, adapter: createOllamaLocalAdapter({ transport }) };
}
function input(parameters?: GenerationInput['parameters']): GenerationInput {
  return { model: { id: 'ollama:' + name, agentId: 'ollama', name, simulated: false, multiplier: null },
    messages: [{ role: 'system', content: 'text' }, { role: 'user', content: 'test only' }], parameters };
}
async function complete(f: ReturnType<typeof fake>, value = input(), signal = new AbortController().signal) {
  const iter = f.adapter.generate(value, signal)[Symbol.asyncIterator]();
  let text = '';
  while (true) {
    const entry = await iter.next();
    if (entry.done) return { text, result: entry.value };
    text += entry.value;
  }
}

test('local discovery proves daemon state and source, excludes remote IDs and exposes no account or fake multiplier', async () => {
  const f = fake(c => {
    if (c.path === '/api/tags') return reply({models: [
      tag(), tag('qwen:32b-cloud'), tag('gemma:cloud'), tag('alias:latest', { remote_host: 'example.test' }),
      tag('alias2:latest', { remote_model: 'cloud-model' }), tag('broken:latest',{size:0}), tag('missing-digest:latest',{digest:'x'}), tag('a.b/thing:latest'), tag('embedding:latest'), tag('vanished:latest'),
    ]});
    if (c.path === '/api/show' && c.body?.model === 'embedding:latest:local') return reply({capabilities: ['embedding']});
    if (c.path === '/api/show' && c.body?.model === 'vanished:latest:local') return reply({}, { code:404 });
  });
  const result = await f.adapter.discover();
  assert.equal(result.status, 'ready');
  assert.equal(result.policy?.state, 'local_only');
  assert.equal(result.authStatus, 'not_required');
  assert.equal(result.simulated, false);
  assert.equal(result.models.length, 1);
  assert.equal(result.models[0]?.id, 'ollama:' + name);
  assert.equal(result.models[0]?.multiplier, null);
  assert.equal(result.membership, null);
  assert.ok(f.calls.every(c => c.path !== '/api/chat'));
  assert.deepEqual(f.calls.filter(c => c.path === '/api/show').map(c => c.body?.model), [name + ':local', 'embedding:latest:local', 'vanished:latest:local']);
});

test('missing, false, ill-typed, redirected or unsupported policy fails closed before prompts', async () => {
  const statuses = [
    reply({}), reply({cloud: {disabled:true,source:'none'}}), reply({cloud: {disabled:'true',source:'env'}}),
    reply({cloud: {disabled:false,source:'none'}}), reply(status, {code:302}), reply(status, {code:404}),
  ];
  for (const unavailable of statuses) {
    const f = fake(c => c.path === '/api/status' ? unavailable : undefined);
    const d = await f.adapter.discover();
    assert.equal(d.policy?.state, 'blocked');
    assert.deepEqual(d.models, []);
    await assert.rejects(complete(f));
    assert.ok(f.calls.every(c => c.path === '/api/status'));
  }
});

test('show rejects a concealed remote alias, invalid metadata and unknown model rather than retrying without source', async () => {
  for (const shown of [
    {...info,remote_host:'https://some.invalid'}, {...info,remote_model:'alias'}, {capabilities:['embedding']}, {},
  ]) {
    const f = fake(c => c.path === '/api/show' ? reply(shown) : undefined);
    assert.deepEqual((await f.adapter.discover()).models, []);
    await assert.rejects(complete(f));
    assert.ok(f.calls.every(c => c.path !== '/api/chat'));
    assert.ok(f.calls.filter(c => c.path === '/api/show').every(c => c.body?.model === name + ':local'));
  }
  const f = fake(c => c.path === '/api/tags' ? reply({models: [tag('other:latest')]}) : undefined);
  await assert.rejects(complete(f));
  assert.ok(f.calls.every(c => c.path !== '/api/chat'));
});

test('baked-in Modelfile history never becomes a selectable model or reaches chat; normal system/template remains supported', async () => {
  for (const messages of [[{role:'user',content:'private previous dialogue'}], null, 'malformed']) {
    const f = fake(c => c.path === '/api/show' ? reply({ ...info, messages, system:'ordinary system prompt', template:'ordinary template' }) : undefined);
    const discovery = await f.adapter.discover();
    assert.deepEqual(discovery.models, []);
    assert.ok(!JSON.stringify(discovery).includes('private previous dialogue'));
    assert.ok(!JSON.stringify(discovery).includes('ordinary system prompt'));
    await assert.rejects(complete(f));
    assert.ok(f.calls.every(c => c.path !== '/api/chat'));
  }
  const f = fake(c => c.path === '/api/show' ? reply({...info,messages:[],system:'ordinary system prompt',template:'ordinary template'}) : undefined);
  const discovery = await f.adapter.discover();
  assert.equal(discovery.models.length,1);
  assert.ok(!JSON.stringify(discovery).includes('ordinary system prompt'));
  await complete(f);
});

test('parameters are mapped one-to-one; no tool, image, session, provider or auth field is sent; terminal counts and UTF8 preserved', async () => {
  const f = fake();
  const value = input({temperature: .4, topP: .8, maxOutputTokens: 48, frequencyPenalty: .1, presencePenalty: -.1, seed: 21});
  assert.deepEqual(await complete(f, value), {text: '你好 world', result: { finishReason: 'stop', usage: {promptTokens: 7, completionTokens: 3} } });
  assert.deepEqual(f.calls.map(c => c.path), ['/api/status','/api/tags','/api/show','/api/status','/api/chat']);
  assert.deepEqual(f.calls.at(-1)?.body, {
    model: name + ':local', messages: value.messages, stream: true, think: false, truncate:false, shift:false,
    options: {temperature: .4, top_p: .8, num_predict: 48, frequency_penalty: .1, presence_penalty: -.1, seed: 21},
  });
});

test('later cloud policy failure prevents prompt after previously successful discovery', async () => {
  let scans = 0;
  const f = fake(c => c.path === '/api/status' && ++scans >= 4 ? reply({cloud:{disabled:false,source:'none'}}) : undefined);
  assert.equal((await f.adapter.discover()).status, 'ready');
  await assert.rejects(complete(f));
  assert.ok(f.calls.every(c => c.path !== '/api/chat'));
});

test('only complete stop/length frames succeed; tool calls, image, remote and provider errors fail and close', async () => {
  for (const events of [
    [event('partial')], [event('   ',true,{done_reason:'stop'})], [event('x', true)], [event('x', true, {done_reason:'unknown'})],
    [event('x',true,{done_reason:'stop'}), event('another')],
    [event('x',true,{done_reason:'stop', message: {role:'assistant',content:'x',tool_calls:[{function:{name:'read'}}]}})],
    [event('x',true,{done_reason:'stop', message: {role:'assistant',content:'x',images:['fake']}})],
    [event('x',true,{done_reason:'stop',remote_model:'x'})], [event('x',true,{done_reason:'stop',model:'other:latest'})],
    [{error:'test secret: must not surface'}],
  ]) {
    let closed = false;
    const f = fake(c => c.path === '/api/chat' ? stream(events, () => { closed = true; }) : undefined);
    await assert.rejects(complete(f), (e: unknown) => e instanceof Error && !e.message.includes('test secret'));
    assert.equal(closed, true);
  }
  const limited = fake(c => c.path === '/api/chat' ? stream([event('x',true,{done_reason:'length',prompt_eval_count:2,eval_count:1})]) : undefined);
  assert.deepEqual(await complete(limited), {text:'x',result:{finishReason:'length',usage:{promptTokens:2,completionTokens:1}}});
  const noCounts = fake(c => c.path === '/api/chat' ? stream([event('x',true,{done_reason:'stop',prompt_eval_count:-2,eval_count:1})]) : undefined);
  assert.deepEqual(await complete(noCounts), {text:'x',result:{finishReason:'stop'}});
});

test('network redirects, oversized lines and malformed UTF8/JSON are not accepted', async () => {
  for (const response of [
    reply(null,{type:'application/x-ndjson',code:302}),
    reply(null,{type:'application/x-ndjson',bytes:[Buffer.alloc(300 * 1024, 97)]}),
    reply(null,{type:'application/x-ndjson',bytes:[Buffer.from([0xff, 10])]}),
    reply(null,{type:'application/x-ndjson',bytes:[Buffer.from('invalid JSON\n')]}),
  ]) {
    const f = fake(c => c.path === '/api/chat' ? response : undefined);
    await assert.rejects(complete(f));
  }
});

test('input validation refuses nontext messages, unknown options, cloud and foreign model without any transport', async () => {
  const invalid: GenerationInput[] = [];
  const wrong = input(); wrong.model.id = 'ollama:thing:cloud'; invalid.push(wrong);
  const foreign = input(); foreign.model.agentId = 'else'; invalid.push(foreign);
  const image = input(); Object.assign(image.messages[1]!,{images:['fake']}); invalid.push(image);
  const arbitrary = input(); arbitrary.parameters = {temperature:0.4}; Object.assign(arbitrary.parameters,{num_gpu:5}); invalid.push(arbitrary);
  const badSeed = input({seed:0.5}); invalid.push(badSeed);
  const isolated = input(); isolated.messages[1]!.content = '\ud800'; invalid.push(isolated);
  for (const value of invalid) {
    const f = fake();
    await assert.rejects(complete(f,value));
    assert.equal(f.calls.length,0);
  }
});

test('factory validates bounded limits without opening a real connection', async () => {
  for (const options of [{idleTimeoutMs:0},{totalTimeoutMs:1000000},{maxRequestBytes:4095},{idleTimeoutMs:5000,totalTimeoutMs:1000}]) {
    assert.throws(() => createOllamaLocalAdapter(options),RangeError);
  }
  const calls: string[] = [];
  const adapter = createOllamaLocalAdapter({maxRequestBytes:4096, idleTimeoutMs:1000,totalTimeoutMs:2000, transport:async path => {
    calls.push(path); throw new Error('should not be called');
  }});
  const value = input(); value.messages[1]!.content = 'a'.repeat(4096);
  const it = adapter.generate(value,new AbortController().signal)[Symbol.asyncIterator]();
  await assert.rejects(it.next());
  assert.deepEqual(calls,[]);
});

test('aborting a running request or returning iterator releases synthetic transport without reusing a session', {timeout: 1000}, async () => {
  let closed = 0; let started!: () => void;
  const entered = new Promise<void>(r => { started = r; });
  const f = fake(c => c.path === '/api/chat' ? {
    status:200,contentType:'application/x-ndjson',
    bytes:(async function*() {
      started();
      yield Buffer.from(JSON.stringify(event('first')) + '\n');
      await sleep(5000,undefined,{signal:c.signal});
    })(),
    close(){closed++;}
  } : undefined);
  const ctl = new AbortController();
  const iter = f.adapter.generate(input(),ctl.signal)[Symbol.asyncIterator]();
  const first = iter.next();
  await entered; assert.equal((await first).value,'first');
  const pending = iter.next(); ctl.abort();
  await assert.rejects(pending);
  assert.equal(closed,1);
  const second = f.adapter.generate(input(),new AbortController().signal)[Symbol.asyncIterator]();
  await second.next();
  await second.return?.();
  assert.equal(closed,2);
});
