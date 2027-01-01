import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { AgentRegistry, createDemoAdapters, RegistryError } from '../src/core/index.ts';
import type { AgentAdapter, AgentDiscovery, DiscoveryStatus, RegistryErrorCode } from '../src/core/index.ts';

const errorCode = (value: RegistryErrorCode) => (error: unknown) =>
  error instanceof RegistryError && error.code === value;
const fixture = (id: string, status: DiscoveryStatus = 'ready'): AgentDiscovery => ({
  id, name: id, status, simulated: true,
  models: [{ id: id + ':local', name: 'Echo', agentId: id, simulated: true, multiplier: null }],
});
const stub = (id: string, scan: AgentAdapter['discover']): AgentAdapter => ({
  id, discover: scan,
  async *generate() { throw new Error('Discovery must never generate'); },
});
async function run(registry: AgentRegistry, id: string, text: string) {
  const { adapter, model } = await registry.resolve(id);
  const parts: string[] = [];
  for await (const chunk of adapter.generate({ model, messages: [{ role: 'user', content: text }] }, new AbortController().signal)) {
    parts.push(chunk);
  }
  return parts;
}

test('discovery and route resolution never charge or generate; same names keep distinct source IDs', async () => {
  const registry = new AgentRegistry(createDemoAdapters());
  const report = await registry.discover();
  const echoes = report.flatMap(row => row.models).filter(row => row.name === 'Echo');
  assert.deepEqual(echoes.map(row => [row.id, row.multiplier]), [['demo:echo', 0], ['studio:echo', null]]);
  assert.ok(report.every(row => row.simulated && row.status === 'ready'));
  assert.ok(report.every(row => row.membership === null && row.grantedCredits === null));
  assert.equal((await registry.resolve('studio:echo')).adapter.id, 'studio');
  await assert.rejects(registry.resolve('Echo'), errorCode('invalid_model_id'));

  let otherScans = 0;
  const selective = new AgentRegistry([stub('a', async () => fixture('a')), stub('b', async () => { otherScans++; return fixture('b'); })]);
  await selective.resolve('a:local');
  assert.equal(otherScans, 0);
});

test('discovery isolates upstream failure and withholds stale models on every unavailable state', async () => {
  const modes = ['not_installed', 'not_signed_in', 'unknown', 'catalog_error'] as const;
  const adapters = modes.map((status, n) => stub('source-' + n, async () => fixture('source-' + n, status)));
  adapters.push({ ...stub('broken', async () => { throw new Error('SENSITIVE TEST MARKER'); }), simulated: true });
  adapters.push(stub('healthy', async () => fixture('healthy')));
  const registry = new AgentRegistry(adapters);
  const report = await registry.discover();
  assert.deepEqual(report.map(row => row.status), [...modes, 'catalog_error', 'ready']);
  assert.ok(report.slice(0, -1).every(row => row.models.length === 0));
  assert.ok(!JSON.stringify(report).includes('SENSITIVE'));
  assert.equal(report.find(row => row.id === 'broken')?.simulated, true);
  await assert.rejects(registry.resolve('source-0:local'), errorCode('agent_unavailable'));
});

test('malformed identity, duplicate IDs and malformed multipliers fail closed without cross-provider routing', async () => {
  const changes: Array<(row: AgentDiscovery) => void> = [
    row => { row.id = 'other'; },
    row => { row.models[0]!.id = 'other:local'; },
    row => { row.models[0]!.agentId = 'other'; },
    row => { row.models[0]!.simulated = false; },
    row => { row.models.push({ ...row.models[0]! }); },
    row => { row.models[0]!.multiplier = NaN; },
    row => { row.models[0]!.multiplier = -1; },
  ];
  for (const change of changes) {
    const registry = new AgentRegistry([stub('a', async () => { const row = fixture('a'); change(row); return row; })]);
    assert.equal((await registry.discover())[0]?.status, 'catalog_error');
    await assert.rejects(registry.resolve('a:local'), errorCode('agent_unavailable'));
  }
  assert.throws(() => new AgentRegistry([...createDemoAdapters(), ...createDemoAdapters()]), TypeError);
  for (const invalid of ['', 'Echo', ':m', 'a:', 'a:two words', 'a:\nname']) {
    await assert.rejects(new AgentRegistry([]).resolve(invalid), errorCode('invalid_model_id'));
  }
  await assert.rejects(new AgentRegistry(createDemoAdapters()).resolve('studio:missing'), errorCode('model_not_found'));
  await assert.rejects(new AgentRegistry(createDemoAdapters()).resolve('absent:echo'), errorCode('model_not_found'));
});

test('bounded scans cancel their individual signal and do not block a healthy adapter', async () => {
  let cancelled = false;
  const registry = new AgentRegistry([
    stub('slow', async signal => new Promise<AgentDiscovery>((_, reject) => {
      signal?.addEventListener('abort', () => { cancelled = true; reject(new Error('cancelled')); }, { once: true });
    })), stub('ok', async () => fixture('ok')),
  ], { discoveryTimeoutMs: 25 });
  assert.deepEqual((await registry.discover()).map(row => row.status), ['catalog_error', 'ready']);
  assert.equal(cancelled, true);
});

test('adapter snapshots are separate; concurrent requests never share messages or routing', async () => {
  const reg = new AgentRegistry(createDemoAdapters());
  const first = await reg.discover();
  first[0]!.models[0]!.name = 'incorrect';
  assert.equal((await reg.resolve('demo:echo')).model.name, 'Echo');
  const [left, right] = await Promise.all([run(reg, 'demo:echo', '甲🐈'), run(reg, 'studio:echo', '乙🐕')]);
  assert.equal(left.join(''), '[Demo: demo] Echo: 甲🐈');
  assert.equal(right.join(''), '[Demo: studio] Echo: 乙🐕');
  assert.ok(left.length > 1);
});

test('empty-output fixture emits zero data and never substitutes a different route', async () => {
  assert.deepEqual(await run(new AgentRegistry(createDemoAdapters()), 'demo:empty', 'unused'), []);
});

test('abort while waiting for the first chunk or before starting immediately releases the iterator', {timeout: 1000}, async () => {
  const { adapter, model } = await new AgentRegistry(createDemoAdapters()).resolve('demo:delay');
  for (const preAbort of [false, true]) {
    const controller = new AbortController();
    if (preAbort) controller.abort();
    const iterator = adapter.generate({ model, messages: [] }, controller.signal)[Symbol.asyncIterator]();
    const result = iterator.next();
    if (!preAbort) controller.abort();
    await assert.rejects(result, (error: unknown) => error instanceof Error && error.name === 'AbortError');
    assert.equal((await iterator.next()).done, true);
  }
});

test('cancellation between chunks and early iterator return do not poison subsequent calls', async () => {
  const reg = new AgentRegistry(createDemoAdapters());
  const { adapter, model } = await reg.resolve('demo:echo');
  const controller = new AbortController();
  const iter = adapter.generate({ model, messages: [] }, controller.signal)[Symbol.asyncIterator]();
  assert.equal((await iter.next()).done, false);
  controller.abort();
  await assert.rejects(iter.next(), (error: unknown) => error instanceof Error && error.name === 'AbortError');
  const another = adapter.generate({ model, messages: [] }, new AbortController().signal)[Symbol.asyncIterator]();
  await another.next();
  await another.return?.();
  assert.equal((await another.next()).done, true);
  assert.ok((await run(reg, 'demo:echo', 'ok')).join('').endsWith('ok'));
});

test('parent discovery cancellation propagates to all in-flight adapters and is not a catalog error', { timeout: 1000 }, async () => {
  const controller = new AbortController();
  const reason = new Error('client cancelled');
  const launched: AbortSignal[] = [];
  let releaseStarted!: () => void;
  const started = new Promise<void>(resolve => { releaseStarted = resolve; });
  function slow(id: string) {
    return stub(id, signal => new Promise<AgentDiscovery>((_, reject) => {
      assert.ok(signal);
      launched.push(signal);
      if (launched.length === 2) releaseStarted();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
  }
  const registry = new AgentRegistry([slow('a'), slow('b')], { discoveryTimeoutMs: 10_000 });
  const pending = registry.discover(controller.signal);
  await started;
  controller.abort(reason);
  await assert.rejects(pending, (error: unknown) => error === reason);
  assert.equal(launched.length, 2);
  assert.ok(launched.every(signal => signal.aborted && signal.reason === reason));
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  await assert.rejects(registry.discover(controller.signal), (error: unknown) => error === reason);
  assert.equal(launched.length, 2);
});

test('cancelled resolve aborts its selected metadata probe; successful resolution removes parent listeners', { timeout: 1000 }, async () => {
  const controller = new AbortController();
  let active: AbortSignal | undefined;
  let otherScans = 0;
  let begin!: () => void;
  const started = new Promise<void>(resolve => { begin = resolve; });
  const registry = new AgentRegistry([
    stub('slow', signal => new Promise<AgentDiscovery>((_, reject) => {
      active = signal;
      assert.ok(signal);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      begin();
    })),
    stub('healthy', async () => { otherScans++; return fixture('healthy'); }),
  ], { discoveryTimeoutMs: 10_000 });
  const pending = registry.resolve('slow:local', controller.signal);
  await started;
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error === controller.signal.reason);
  assert.equal(active?.aborted, true);
  assert.equal(otherScans, 0);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  const fresh = new AbortController();
  assert.equal((await registry.resolve('healthy:local', fresh.signal)).model.id, 'healthy:local');
  assert.equal(getEventListeners(fresh.signal, 'abort').length, 0);
  assert.equal(otherScans, 1);
});
