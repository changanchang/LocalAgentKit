import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ClientKeyStore, ClientKeyError } from '../src/http/client-keys.ts';
import type { ClientKeyErrorCode, ClientKeyPolicyInput } from '../src/http/client-keys.ts';

const tick = Date.parse('2027-01-01T00:00:00Z');
const isError = (code: ClientKeyErrorCode) => (error: unknown) =>
  error instanceof ClientKeyError && error.code === code;

test('one exact model ID per credential; raw token alone authenticates and no plaintext or hash is listed', () => {
  const store = new ClientKeyStore({ now: () => tick });
  const first = store.issue('demo:echo');
  const second = store.issue('ollama:qwen:7b', 300);
  assert.match(first.key, /^lak_client_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.key, second.key);
  assert.notEqual(first.client.id, second.client.id);
  assert.equal(first.client.modelId, 'demo:echo');
  assert.equal(second.client.modelId, 'ollama:qwen:7b');
  assert.equal(first.client.createdAt, new Date(tick).toISOString());
  assert.equal(first.client.expiresAt, new Date(tick + 86_400_000).toISOString());
  assert.deepEqual(store.authenticate(first.key), first.client);
  assert.deepEqual(store.authenticate(second.key), second.client);
  assert.equal(store.authenticate('Bearer ' + first.key), null);
  assert.equal(store.authenticate(first.key + 'x'), null);
  assert.equal(store.authenticate('lak_' + first.key.slice('lak_client_'.length)), null);
  assert.equal(store.authenticate('lak_client_' + 'a'.repeat(43)), null);
  assert.equal(store.authenticate(first.key.slice(0, -1) + (first.key.endsWith('A') ? 'B' : 'A')), null);
  const listing = store.list();
  assert.deepEqual(listing, [first.client, second.client]);
  assert.deepEqual(Object.keys(listing[0]!), ['id', 'modelId', 'createdAt', 'expiresAt','policy','usage']);
  assert.deepEqual(first.client.policy, {label:null,maxConcurrent:2,maxRequestsPerMinute:60,maxRequestsTotal:null,maxOutputTokens:null});
  assert.deepEqual(first.client.usage,{accepted:0,active:0,requestsInWindow:0,remainingTotal:null});
  const serialized = JSON.stringify(listing);
  assert.ok(!serialized.includes(first.key));
  assert.ok(!serialized.includes(createHash('sha256').update(first.key).digest('hex')));
  assert.equal(JSON.stringify(store), '{}');
});

test('revoking a client key never disables a different key or reuses a prior secret', () => {
  const store = new ClientKeyStore();
  const first = store.issue('demo:echo');
  const sameModel = store.issue('demo:echo');
  assert.equal(store.revoke(first.key), false); // Raw key is not a management ID.
  assert.equal(store.revoke('missing'), false);
  assert.equal(store.revoke(first.client.id), true);
  assert.equal(store.revoke(first.client.id), false);
  assert.equal(store.authenticate(first.key), null);
  assert.deepEqual(store.authenticate(sameModel.key), sameModel.client);
  const replacement = store.issue('demo:echo');
  assert.notEqual(first.client.id, replacement.client.id);
  assert.notEqual(first.key, replacement.key);
  assert.deepEqual(store.list(), [sameModel.client, replacement.client]);
});

test('expiry is strict at the deadline, frees capacity, and cannot be resurrected by a backwards clock', () => {
  let now = tick;
  const store = new ClientKeyStore({ now: () => now, maxKeys: 1 });
  const first = store.issue('demo:echo', 300);
  now += 299_999;
  assert.deepEqual(store.authenticate(first.key), first.client);
  assert.throws(() => store.issue('studio:echo', 604800), isError('key_limit'));
  now++;
  assert.equal(store.authenticate(first.key), null);
  assert.equal(store.revoke(first.client.id), false);
  assert.deepEqual(store.list(), []);
  now -= 60_000;
  assert.equal(store.authenticate(first.key), null);
  const second = store.issue('studio:echo', 604800);
  assert.equal(second.client.createdAt, new Date(tick + 300_000).toISOString());
  assert.equal(second.client.expiresAt, new Date(tick + 300_000 + 604_800_000).toISOString());
  assert.notEqual(second.key, first.key);
});

test('active key count is bounded to 32 with distinct random IDs and tokens', () => {
  const store = new ClientKeyStore();
  const issued = Array.from({ length: 32 }, () => store.issue('demo:echo'));
  assert.equal(store.list().length, 32);
  assert.equal(new Set(issued.map(item => item.client.id)).size, 32);
  assert.equal(new Set(issued.map(item => item.key)).size, 32);
  assert.throws(() => store.issue('demo:echo'), isError('key_limit'));
  const old = issued[10]!;
  assert.equal(store.revoke(old.client.id), true);
  const replacement = store.issue('demo:echo');
  assert.ok(issued.every(item => item.key !== replacement.key));
  assert.equal(store.list().length, 32);
  for (const bad of [0, -1, 1.5, 33, NaN, Infinity]) {
    assert.throws(() => new ClientKeyStore({ maxKeys: bad }), RangeError);
  }
});

test('reject invalid model and lifetime inputs before issuing or exposing arbitrary caller data', () => {
  const store = new ClientKeyStore();
  for (const field of ['', 'Echo', ':echo', 'demo:', 'Demo:echo', 'demo:with space', 'demo:echo\n', 'demo:foo\u0000bar',
    'a'.repeat(49) + ':m', 'demo:' + 'a'.repeat(193)]) {
    assert.throws(() => store.issue(field), isError('invalid_model_id'));
  }
  for (const ttl of [0, 299, 604801, -1, 302.5, NaN, Infinity]) {
    assert.throws(() => store.issue('demo:echo', ttl), isError('invalid_ttl'));
  }
  assert.throws(() => store.issue('demo:echo', null as unknown as number), isError('invalid_ttl'));
  assert.throws(() => store.issue('demo:echo', '300' as unknown as number), isError('invalid_ttl'));
  assert.deepEqual(store.list(), []);
  assert.ok(store.issue('demo:echo', 300).key);
  assert.ok(store.issue('demo:echo', 604800).key);
});

test('caller metadata mutations never change the stored authorization or listing', () => {
  const store = new ClientKeyStore({ now: () => tick });
  const { client, key } = store.issue('demo:echo');
  const authenticated = store.authenticate(key)!;
  assert.ok(Object.isFrozen(client));
  assert.ok(Object.isFrozen(authenticated));
  assert.ok(Object.isFrozen(authenticated.policy));
  assert.ok(Object.isFrozen(authenticated.usage));
  assert.notEqual(client.policy,authenticated.policy);
  assert.notEqual(client.usage,authenticated.usage);
  assert.throws(()=>Object.assign(authenticated.policy,{maxConcurrent:8}),TypeError);
  assert.throws(()=>Object.assign(authenticated.usage,{accepted:99}),TypeError);
  assert.notEqual(client, authenticated);
  assert.notEqual(store.list()[0], client);
  assert.throws(() => Object.assign(client, { modelId: 'studio:echo' }), TypeError);
  assert.throws(() => Object.assign(authenticated, { expiresAt: '2099-01-01T00:00:00Z' }), TypeError);
  const listing = store.list();
  listing.pop();
  assert.deepEqual(store.list(), [client]);
  assert.deepEqual(store.authenticate(key), client);
});

test('faulty clock fails closed without retaining indefinitely reusable credentials', () => {
  let now = tick;
  const store = new ClientKeyStore({ now: () => now });
  const old = store.issue('demo:echo');
  now = NaN;
  assert.throws(() => store.authenticate(old.key), /Client key clock is unavailable/);
  now = tick;
  assert.equal(store.authenticate(old.key), null);
  assert.deepEqual(store.list(), []);
});


test('a wall-clock leap then rollback does not freeze newly issued key lifetimes', () => {
  let wall = tick;
  let mono = 0;
  const store = new ClientKeyStore({ now: () => wall, monotonicNow: () => mono });
  const earlier = store.issue('demo:echo', 300);
  wall += 86_400_000;
  mono += 10;
  const newer = store.issue('studio:echo', 300);
  assert.equal(store.authenticate(earlier.key), null);
  assert.equal(store.remainingMs(newer.client.id), 300_000);
  wall = tick;
  mono += 250;
  assert.equal(store.remainingMs(newer.client.id), 299_750);
  assert.deepEqual(store.authenticate(newer.key), newer.client);
  mono += 299_749;
  assert.equal(store.remainingMs(newer.client.id), 1);
  mono++;
  assert.equal(store.remainingMs(newer.client.id), null);
  assert.equal(store.authenticate(newer.key), null);
  assert.deepEqual(store.list(), []);
});

test('remainingMs shares expiry, revoke and sub-millisecond monotonic accumulation', () => {
  let wall = tick;
  let mono = 0;
  const store = new ClientKeyStore({ now: () => wall, monotonicNow: () => mono });
  const first = store.issue('demo:echo', 300);
  const second = store.issue('studio:echo', 300);
  assert.equal(store.remainingMs(first.client.id), 300_000);
  mono += 0.25;
  assert.equal(store.remainingMs(first.client.id), 300_000);
  for (let n = 0; n < 39; n++) {
    mono += 0.25;
    assert.deepEqual(store.authenticate(first.key), first.client);
  }
  assert.equal(store.remainingMs(first.client.id), 299_990);
  assert.equal(store.remainingMs('not-a-key-id'), null);
  assert.equal(store.remainingMs(second.key), null);
  assert.equal(store.revoke(first.client.id), true);
  assert.equal(store.remainingMs(first.client.id), null);
  assert.equal(store.remainingMs(second.client.id), 299_990);

  // Independent monotonic clock failure invalidates active keys rather than
  // allowing a broken timer to retain a key indefinitely.
  wall++;
  mono = 0;
  assert.throws(() => store.remainingMs(second.client.id), /Client key clock is unavailable/);
  assert.equal(store.remainingMs(second.client.id), null);
});

test('anchor retains even tiny fractional monotonic intervals below epoch-number precision', () => {
  let mono = 0;
  const store = new ClientKeyStore({ now: () => tick, monotonicNow: () => mono });
  const first = store.issue('demo:echo', 300);
  for (let n = 1; n <= 12_000; n++) {
    mono = n / 10_000;
    store.remainingMs(first.client.id);
  }
  // 0.0001ms observations are individually smaller than the epoch float's
  // resolution, but after 1.2ms they must have advanced the whole-ms timer.
  assert.equal(store.remainingMs(first.client.id), 299_999);
});

test('client policies validate strictly, preserve safe Unicode, and are copied at issue time', () => {
  const store=new ClientKeyStore({now:()=>tick});
  const policy:ClientKeyPolicyInput={label:'小说客户端 🐈',maxConcurrent:8,maxRequestsPerMinute:120,maxRequestsTotal:10_000,maxOutputTokens:65_536};
  const {client,key}=store.issue('demo:echo',300,policy);
  assert.deepEqual(client.policy,policy);
  policy.maxConcurrent=1;
  policy.label='replacement';
  assert.equal(store.authenticate(key)?.policy.maxConcurrent,8);
  assert.equal(store.authenticate(key)?.policy.label,'小说客户端 🐈');
  assert.equal(store.issue('demo:echo',300,{label:'  '}).client.policy.label,null);
  assert.equal(store.issue('demo:echo',300,{label:'🐈'.repeat(48)}).client.policy.label?.length,96);
  const invalid:unknown[]=[
    null, [], {extra:'secret-value'}, {label:42}, {label:'x'.repeat(49)},
    {label:'🐈'.repeat(49)}, {label:'a\nb'}, {label:'a\u202Eb'},
    {label:'\ud800'}, {maxConcurrent:0}, {maxConcurrent:9},
    {maxRequestsPerMinute:0}, {maxRequestsPerMinute:121},
    {maxRequestsTotal:0}, {maxRequestsTotal:10001},
    {maxOutputTokens:0}, {maxOutputTokens:65537},
    {maxOutputTokens:null}, {maxRequestsTotal:'1'}, {maxConcurrent:1.5},
    {maxRequestsPerMinute:NaN},
  ];
  for(const value of invalid) {
    assert.throws(()=>store.issue('demo:echo',300,value as ClientKeyPolicyInput), isError('invalid_policy'));
  }
  assert.equal(store.list().length,3);
});

test('atomic admission counts only accepted attempts; release is idempotent and cannot refund rate or total',()=>{
  let now=tick;
  const store=new ClientKeyStore({now:()=>now});
  const first=store.issue('demo:echo',300,{maxConcurrent:1,maxRequestsPerMinute:2,maxRequestsTotal:3});
  const another=store.issue('demo:echo',300,{maxConcurrent:1,maxRequestsPerMinute:1,maxRequestsTotal:1});
  const firstRelease=store.beginRequest(first.client.id);
  assert.deepEqual(store.authenticate(first.key)?.usage,{accepted:1,active:1,requestsInWindow:1,remainingTotal:2});
  assert.throws(()=>store.beginRequest(first.client.id),isError('client_concurrency_limit'));
  const anotherRelease=store.beginRequest(another.client.id);
  assert.equal(store.authenticate(another.key)?.usage.active,1);
  firstRelease();
  firstRelease(); // release on both disconnect and finally is harmless
  assert.equal(store.authenticate(first.key)?.usage.active,0);
  const secondRelease=store.beginRequest(first.client.id);
  secondRelease();
  assert.deepEqual(store.authenticate(first.key)?.usage,{accepted:2,active:0,requestsInWindow:2,remainingTotal:1});
  now+=59_999;
  assert.throws(()=>store.beginRequest(first.client.id),isError('client_rate_limit'));
  assert.equal(store.authenticate(first.key)?.usage.accepted,2);
  now++;
  assert.equal(store.authenticate(first.key)?.usage.requestsInWindow,0);
  const thirdRelease=store.beginRequest(first.client.id);
  thirdRelease();
  assert.deepEqual(store.authenticate(first.key)?.usage,{accepted:3,active:0,requestsInWindow:1,remainingTotal:0});
  assert.throws(()=>store.beginRequest(first.client.id),isError('client_budget_exhausted'));
  anotherRelease();
  assert.throws(()=>store.beginRequest(another.client.id),isError('client_budget_exhausted'));
  assert.equal(store.authenticate(another.key)?.usage.accepted,1);
});

test('sliding rate window cannot be reset by a production wall jump or rollback',()=>{
  let wall=tick, mono=100;
  const store=new ClientKeyStore({now:()=>wall,monotonicNow:()=>mono});
  const {client,key}=store.issue('demo:echo',600,{maxRequestsPerMinute:1});
  store.beginRequest(client.id)();
  wall+=120_000;
  mono+=500;
  assert.throws(()=>store.beginRequest(client.id),isError('client_rate_limit'));
  wall=tick;
  mono+=59_499;
  assert.equal(store.authenticate(key)?.usage.requestsInWindow,1);
  assert.throws(()=>store.beginRequest(client.id),isError('client_rate_limit'));
  mono++;
  assert.equal(store.authenticate(key)?.usage.requestsInWindow,0);
  store.beginRequest(client.id)();
  assert.equal(store.authenticate(key)?.usage.accepted,2);
});

test('rate window retains only bounded accepted observations and list never reveals individual timestamps',()=>{
  let now=tick;
  const store=new ClientKeyStore({now:()=>now});
  const {client,key}=store.issue('demo:echo',300,{maxConcurrent:2,maxRequestsPerMinute:120});
  for(let i=0;i<120;i++) store.beginRequest(client.id)();
  assert.throws(()=>store.beginRequest(client.id),isError('client_rate_limit'));
  let row=store.list()[0]!;
  assert.deepEqual(row.usage,{accepted:120,active:0,requestsInWindow:120,remainingTotal:null});
  assert.deepEqual(Object.keys(row.usage),['accepted','active','requestsInWindow','remainingTotal']);
  assert.ok(!JSON.stringify(row).includes(key));
  now+=60_000;
  assert.equal(store.authenticate(key)?.usage.requestsInWindow,0);
  for(let i=0;i<120;i++) store.beginRequest(client.id)();
  row=store.list()[0]!;
  assert.equal(row.usage.accepted,240);
  assert.equal(row.usage.requestsInWindow,120);
});

test('expired or revoked keys cannot admit requests and stale release cannot affect a replacement',()=>{
  let now=tick;
  const store=new ClientKeyStore({now:()=>now,maxKeys:1});
  const first=store.issue('demo:echo',300,{maxConcurrent:1});
  const oldRelease=store.beginRequest(first.client.id);
  assert.equal(store.revoke(first.client.id),true);
  assert.throws(()=>store.beginRequest(first.client.id),isError('client_key_expired'));
  const next=store.issue('demo:echo',300,{maxConcurrent:1});
  const nextRelease=store.beginRequest(next.client.id);
  oldRelease();
  oldRelease();
  assert.equal(store.authenticate(next.key)?.usage.active,1);
  nextRelease();
  assert.equal(store.authenticate(next.key)?.usage.active,0);
  const inFlight=store.beginRequest(next.client.id);
  now+=300_000;
  assert.throws(()=>store.beginRequest(next.client.id),isError('client_key_expired'));
  inFlight();
  assert.equal(store.authenticate(next.key),null);
  assert.deepEqual(store.list(),[]);
});

test('admission clock fails closed and releases do not recreate a discarded key',()=>{
  let wall=tick, mono=100;
  const store=new ClientKeyStore({now:()=>wall,monotonicNow:()=>mono});
  const {client,key}=store.issue('demo:echo',300);
  const release=store.beginRequest(client.id);
  mono=99;
  assert.throws(()=>store.beginRequest(client.id),/Client key clock is unavailable/);
  release();
  wall++;
  assert.equal(store.authenticate(key),null);
  assert.throws(()=>store.beginRequest(client.id),isError('client_key_expired'));
});
