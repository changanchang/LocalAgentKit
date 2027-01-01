import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MetadataGate, MetadataGateError, withMetadataReauthentication } from '../src/http/metadata-gate.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fixture(opts: ConstructorParameters<typeof MetadataGate<string>>[1] = {}) {
  const calls: Array<{id: string;signal: AbortSignal;job: ReturnType<typeof deferred<string>>}> = [];
  const gate = new MetadataGate<string>((id, signal) => {
    const job = deferred<string>();
    calls.push({ id, signal, job });
    return job.promise;
  }, opts);
  const tick = () => new Promise<void>(resolve => setImmediate(resolve));
  return { calls, gate, tick };
}

test('coalesces exact IDs across callers, with independent providers and no result cache', async () => {
  const { calls, gate, tick } = fixture();
  const a = gate.resolve('ollama:model:latest');
  const b = gate.resolve('ollama:model:latest');
  const c = gate.resolve('llamacpp:model');
  const d = gate.resolve('mlx:model');
  await tick();
  assert.deepEqual(calls.map(x => x.id), ['ollama:model:latest', 'llamacpp:model', 'mlx:model']);
  calls.forEach(x => x.job.resolve(x.id));
  assert.deepEqual(await Promise.all([a,b,c,d]), ['ollama:model:latest', 'ollama:model:latest','llamacpp:model','mlx:model']);
  const fresh = gate.resolve('ollama:model:latest');
  await tick();
  assert.equal(calls.length, 4);
  calls[3].job.resolve('freshly checked');
  assert.equal(await fresh, 'freshly checked');
});

test('bounds both distinct active probes and joined waiters, without a queue', async () => {
  const { calls, gate, tick } = fixture({maxInFlight: 2, maxWaiters: 3});
  const a = gate.resolve('demo:a');
  const b = gate.resolve('demo:b');
  await assert.rejects(gate.resolve('demo:c'), MetadataGateError);
  const joined = gate.resolve('demo:a');
  await assert.rejects(gate.resolve('demo:a'), { code: 'metadata_busy' });
  await tick();
  assert.equal(calls.length, 2);
  calls[0].job.resolve('a');
  assert.equal(await a, 'a');
  assert.equal(await joined, 'a');
  const c = gate.resolve('demo:c');
  await tick();
  calls[1].job.resolve('b');
  calls[2].job.resolve('c');
  assert.deepEqual(await Promise.all([b,c]), ['b','c']);
});

test('caller abort detaches only that waiter; last waiter aborts upstream', async () => {
  const { calls, gate, tick } = fixture({maxInFlight: 1, maxWaiters: 2});
  const ca = new AbortController(), cb = new AbortController();
  const a = gate.resolve('demo:a', ca.signal), b = gate.resolve('demo:a', cb.signal);
  await tick();
  assert.equal(calls.length, 1);
  const ra = new Error('caller A left');
  ca.abort(ra);
  await assert.rejects(a, e => e === ra);
  assert.equal(calls[0].signal.aborted, false);
  // Capacity released for another waiter.
  const cc = new AbortController();
  const c = gate.resolve('demo:a', cc.signal);
  const rb = new Error('caller B left');
  cb.abort(rb);
  await assert.rejects(b, e => e === rb);
  assert.equal(calls[0].signal.aborted, false);
  const rc = new Error('last caller left');
  cc.abort(rc);
  await assert.rejects(c, e => e === rc);
  assert.equal(calls[0].signal.reason, rc);
  // This deliberately uncancellable fixture has not settled. Even the same ID
  // may not replace it, and a fresh ID cannot bypass the occupied slot.
  await assert.rejects(gate.resolve('demo:a'), MetadataGateError);
  await assert.rejects(gate.resolve('demo:b'), MetadataGateError);
  calls[0].job.reject(rc);
  await tick();
  const retry = gate.resolve('demo:a');
  await tick();
  assert.equal(calls.length, 2);
  calls[1].job.resolve('retried');
  assert.equal(await retry, 'retried');
});

test('individual cancellation does not affect another successful coalesced caller', async () => {
  const { calls, gate, tick } = fixture();
  const ctrl = new AbortController();
  const a = gate.resolve('demo:a', ctrl.signal), b = gate.resolve('demo:a');
  await tick();
  ctrl.abort();
  await assert.rejects(a, { name: 'AbortError' });
  assert.equal(calls[0].signal.aborted, false);
  calls[0].job.resolve('available');
  assert.equal(await b, 'available');
});

test('already aborted or synchronously disconnected requests never start a new probe', async () => {
  const { calls, gate, tick } = fixture();
  const a = new AbortController();
  a.abort();
  await assert.rejects(gate.resolve('demo:a', a.signal), { name: 'AbortError' });
  const b = new AbortController();
  const work = gate.resolve('demo:b', b.signal);
  b.abort();
  await assert.rejects(work, { name: 'AbortError' });
  await tick();
  assert.equal(calls.length, 0);
  const fresh = gate.resolve('demo:b');
  await tick();
  assert.equal(calls.length, 1);
  calls[0].job.resolve('available');
  assert.equal(await fresh, 'available');
});

test('service cancellation stops all distinct shared probes and immediately rejects their callers', async () => {
  const stop = new AbortController();
  const { calls, gate, tick } = fixture({signal: stop.signal});
  const a = gate.resolve('demo:a'), b = gate.resolve('demo:a'), c = gate.resolve('demo:b');
  await tick();
  const reason = new Error('server_stopping');
  stop.abort(reason);
  const results = await Promise.allSettled([a,b,c]);
  assert.ok(results.every(r => r.status === 'rejected' && r.reason === reason));
  assert.ok(calls.every(x => x.signal.reason === reason));
  await assert.rejects(gate.resolve('demo:c'), e => e === reason);
  calls.forEach(x => x.job.reject(reason));
  await tick();
});

test('failed or synchronous throws release slots and never cache rejection', async () => {
  const unavailable = new Error('catalog unavailable');
  let calls = 0;
  const gate = new MetadataGate<string>(() => {
    calls++;
    if(calls === 1) throw unavailable;
    return Promise.resolve('fresh');
  }, {maxInFlight:1});
  const a = gate.resolve('demo:a'), b = gate.resolve('demo:a');
  const results = await Promise.allSettled([a,b]);
  assert.ok(results.every(r => r.status === 'rejected' && r.reason === unavailable));
  assert.equal(calls, 1);
  assert.equal(await gate.resolve('demo:a'), 'fresh');
  assert.equal(calls, 2);
});

test('both success and failed retrieval reauthenticate before returning metadata or errors', async () => {
  let auth = true, checks = 0;
  const invalid = new Error('invalid_api_key'), unavailable = new Error('agent_unavailable');
  const check = () => { checks++; if(!auth) throw invalid; };
  assert.equal(await withMetadataReauthentication(async () => 'model', check), 'model');
  await assert.rejects(withMetadataReauthentication(async () => { throw unavailable; }, check), e => e === unavailable);
  const success = deferred<string>();
  const read1 = withMetadataReauthentication(() => success.promise, check);
  auth = false;
  success.resolve('model');
  await assert.rejects(read1, e => e === invalid);
  auth = true;
  const failed = deferred<string>();
  const read2 = withMetadataReauthentication(() => failed.promise, check);
  auth = false;
  failed.reject(unavailable);
  await assert.rejects(read2, e => e === invalid);
  assert.equal(checks, 4);
});

test('coalesced waiters each independently reauthenticate, including on shared failure', async () => {
  const {calls,gate,tick}=fixture();
  const invalid = new Error('invalid_api_key');
  const unavailable = new Error('agent_unavailable');
  let activeA=true;
  const a=withMetadataReauthentication(()=>gate.resolve('demo:a'),()=>{if(!activeA)throw invalid;});
  const b=withMetadataReauthentication(()=>gate.resolve('demo:a'),()=>{});
  await tick();
  activeA=false;
  calls[0].job.reject(unavailable);
  await assert.rejects(a,e=>e===invalid);
  await assert.rejects(b,e=>e===unavailable);
});

test('rejects invalid gate bounds', () => {
  for (const n of [0, -1, Infinity, NaN, 1.5]) {
    assert.throws(() => fixture({maxInFlight:n}), RangeError);
    assert.throws(() => fixture({maxWaiters:n}), RangeError);
  }
});
