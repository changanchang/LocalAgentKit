import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, chmod, rm, access, symlink } from 'node:fs/promises';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentRegistry, createDiscoveryAdapters, createDemoAdapters, describeBlockedProvider, RegistryError, isLocalInferenceProviderId } from '../src/core/index.ts';
import type { AgentAdapter, AgentDiscovery } from '../src/core/index.ts';

function unavailable(error: unknown): boolean {
  return error instanceof RegistryError && error.code === 'agent_unavailable';
}

const windows = process.platform === 'win32';
const exe = (command: string) => windows ? command + '.cmd' : command;
const fixturePrefix = fileURLToPath(new URL('../.provider-fixture-', import.meta.url));
const pathCandidates = [
  ['workbuddy','codebuddy'], ['codex','codex'], ['opencode','opencode'], ['ollama','ollama'],
  ['claude-code','claude'], ['gemini-cli','gemini'], ['qwen-code','qwen'], ['kimi-code','kimi'],
  ['cursor-cli','cursor-agent'], ['grok-build','grok'], ['github-copilot','copilot'],
  ['aider','aider'], ['goose','goose'], ['kiro-cli','kiro-cli'], ['amp','amp'],
  ['lmstudio','lms'], ['llamacpp','llama-server'], ['jan','jan'], ['cline','cline'],
  ['continue-cli','cn'], ['trae-agent','trae-cli'], ['mlx','mlx_lm.server_v2'],
  ['koboldcpp', windows ? 'koboldcpp' : process.platform === 'darwin' ? 'koboldcpp-mac-arm64'
    : process.platform === 'linux' ? 'koboldcpp-linux-x64' : undefined],
] as const;
const localRuntimes = ['ollama','lmstudio','llamacpp','mlx','koboldcpp'];

test('PATH probing checks regular executable candidates without ever running them or exposing a path', async t => {
  const directory = await mkdtemp(fixturePrefix);
  t.after(() => rm(directory, { recursive: true, force: true }));
  const marker = join(directory, 'executed-secret-marker');
  const script = windows ? '@echo ran>"' + marker + '"' : '#!/bin/sh\nprintf ran > "' + marker + '"\n';
  const candidate = join(directory, exe('codebuddy'));
  await writeFile(candidate, script);
  await chmod(candidate, 0o700);
  const notExecutable = join(directory, windows ? 'codex.txt' : 'codex');
  await writeFile(notExecutable, script);
  await chmod(notExecutable, 0o600);
  await mkdir(join(directory, exe('opencode')));
  const reg = new AgentRegistry([...createDemoAdapters(), ...createDiscoveryAdapters({ path: directory })]);
  const rows = await reg.discover();
  const providers = rows.filter(row => !row.simulated);
  assert.deepEqual(providers.map(row => [row.id, row.installStatus]), pathCandidates.map(([id,command]) =>
    [id, id==='workbuddy' ? 'found' : command ? 'not_found' : 'unknown']));
  assert.ok(providers.every(row => row.status === 'unknown' && row.authStatus === 'unknown'));
  assert.ok(providers.every(row => row.models.length === 0 && row.policy?.state === 'blocked' && row.capabilities?.generation === false));
  assert.ok(providers.every(row => row.membership === null && row.grantedCredits === null));
  assert.ok(!JSON.stringify(rows).includes(directory));
  assert.ok(!JSON.stringify(rows).includes('executed-secret-marker'));
  await assert.rejects(access(marker), (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT');
  await assert.rejects(reg.resolve('workbuddy:any'), unavailable);
  assert.equal((await reg.resolve('demo:echo')).adapter.id, 'demo');
});

test('an incomplete, missing or invalid PATH stays unknown; no unsupported desktop-only install assumption', async t => {
  const directory = await mkdtemp(fixturePrefix);
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const path of [null, '', 'relative-only', directory + delimiter, directory + delimiter + 'relative-only']) {
    const rows = await new AgentRegistry(createDiscoveryAdapters({ path })).discover();
    assert.ok(rows.every(row => row.installStatus === 'unknown' && row.authStatus === 'unknown' && row.status === 'unknown'));
  }
  const rows = await new AgentRegistry(createDiscoveryAdapters({ path: directory, includeOllama: false })).discover();
  assert.deepEqual(rows.map(row => row.id), pathCandidates.filter(([id])=>id!=='ollama').map(([id])=>id));
  assert.ok(rows.every(row => (row.installStatus === 'not_found' ||
    (row.id==='koboldcpp' && !pathCandidates.at(-1)![1] && row.installStatus==='unknown')) && row.status === 'unknown'));
});

test('symbolic link target can be a regular executable; loops are unknown rather than a false-negative', { skip: windows }, async t => {
  const directory = await mkdtemp(fixturePrefix);
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'target'), '#!/bin/sh\nexit 99\n');
  await chmod(join(directory, 'target'), 0o700);
  await symlink('target', join(directory, 'codex'));
  await symlink('opencode', join(directory, 'opencode'));
  const rows = await new AgentRegistry(createDiscoveryAdapters({ path: directory })).discover();
  assert.equal(rows.find(row => row.id === 'codex')?.installStatus, 'found');
  assert.equal(rows.find(row => row.id === 'opencode')?.installStatus, 'unknown');
});

test('synthetic blocked adapter status remains blocked, direct generation rejects, no apparent fallback', async () => {
  const adapter = createDiscoveryAdapters({ path: null })[0]!;
  const generated = adapter.generate({
    model: { id: 'workbuddy:fake', name: 'fake', agentId: 'workbuddy', simulated: false, multiplier: 0 },
    messages: [],
  }, new AbortController().signal);
  await assert.rejects(generated[Symbol.asyncIterator]().next(), unavailable);
});

const localCatalog = (): AgentDiscovery => ({
  ...describeBlockedProvider('ollama')!,
  status: 'ready',
  authStatus: 'not_required',
  policy: { state: 'local_only', reasonCode: 'local_inference_verified', docsURL: 'https://docs.ollama.com/api/introduction' },
  capabilities: { discovery: 'local-api', generation: true, streaming: true, cancellation: true, tools: false },
  models: [{ id: 'ollama:fixture:latest', name: 'fixture:latest', agentId: 'ollama', simulated: false, multiplier: null }],
});
function localStub(scan: () => AgentDiscovery = localCatalog): AgentAdapter {
  return { id: 'ollama', simulated: false, async discover() { return scan(); }, async *generate() {} };
}
test('only exact explicitly opted-in Ollama instance can expose verified local catalog, not a claimed local policy', async () => {
  let scans = 0;
  const local = localStub(() => { scans++; return localCatalog(); });
  const noOptIn = new AgentRegistry([local]);
  const blocked = (await noOptIn.discover())[0]!;
  assert.equal(blocked.models.length, 0);
  assert.equal(blocked.policy?.reasonCode, 'integration_pending');
  assert.equal(blocked.capabilities?.discovery, 'path-only');
  await assert.rejects(noOptIn.resolve('ollama:fixture:latest'), unavailable);
  assert.equal(scans, 0); // Even discovery must not touch an accidentally registered real daemon.

  assert.throws(() => new AgentRegistry([local], { localInferenceAdapter: localStub() }), TypeError);
  const enabled = new AgentRegistry([local], { localInferenceAdapter: local });
  assert.equal((await enabled.discover())[0]?.policy?.state, 'local_only');
  assert.equal((await enabled.resolve('ollama:fixture:latest')).adapter, local);
  assert.equal(scans, 2);
});

test('explicit local adapter fails closed on blocked/unverified policy, mismatched source/multiplier, or untrusted docs URL', async () => {
  const invalid: Array<(row: AgentDiscovery) => void> = [
    row => { row.authStatus = 'unknown'; },
    row => { row.policy = describeBlockedProvider('ollama')!.policy; },
    row => { row.policy!.docsURL = 'https://example.invalid/secret/path'; },
    row => { row.capabilities!.generation = false; },
    row => { row.models[0]!.id = 'codex:fixture'; },
    row => { row.models[0]!.multiplier = 0; },
    row => { row.simulated = true; },
  ];
  for (const update of invalid) {
    const local = localStub(() => { const row = localCatalog(); update(row); return row; });
    const reg = new AgentRegistry([local], { localInferenceAdapter: local });
    const result = (await reg.discover())[0]!;
    assert.equal(result.models.length, 0);
    assert.equal(result.policy?.state, 'blocked');
    assert.equal(result.policy?.reasonCode, 'isolation_unverified');
    assert.deepEqual(result.capabilities, { discovery: 'local-api', generation: false, streaming: false, cancellation: false, tools: false });
    assert.equal(result.authStatus, 'unknown');
    assert.ok(!JSON.stringify(result).includes('example.invalid'));
    await assert.rejects(reg.resolve('ollama:fixture:latest'), unavailable);
  }
});



test('explicit local provider scan exceptions and untrusted diagnostic metadata retain a safe local-api gate', async () => {
  const failing = localStub(() => { throw new Error('private /path/token'); });
  const malformed = localStub(() => ({
    ...localCatalog(), status: 'unknown', note: '/private/path',
    authStatus: 'signed_in', membership: 'private account', grantedCredits: 123,
  }));
  for (const local of [failing, malformed]) {
    const registry = new AgentRegistry([local], { localInferenceAdapter: local });
    const row = (await registry.discover())[0]!;
    assert.equal(row.policy?.state, 'blocked');
    assert.equal(row.policy?.reasonCode, 'isolation_unverified');
    assert.equal(row.policy?.docsURL, 'https://docs.ollama.com/api/introduction');
    assert.equal(row.capabilities?.discovery, 'local-api');
    assert.equal(row.capabilities?.generation, false);
    assert.equal(row.authStatus, 'unknown');
    assert.equal(row.membership, null);
    assert.equal(row.grantedCredits, null);
    assert.deepEqual(row.models, []);
    assert.ok(!JSON.stringify(row).includes('private'));
    await assert.rejects(registry.resolve('ollama:fixture:latest'), unavailable);
  }
});

test('unapproved known account adapters are never discovered, regardless of claimed metadata', async () => {
  let scans = 0;
  const adapters: AgentAdapter[] = pathCandidates.map(([id]) => ({
    id, simulated: false,
    async discover() { scans++; throw new Error('could touch a real account'); },
    async *generate() { throw new Error('not authorized'); },
  }));
  const registry = new AgentRegistry(adapters);
  const rows = await registry.discover();
  assert.ok(rows.every(row => row.policy?.state === 'blocked' && row.capabilities?.discovery === 'path-only' && row.models.length === 0));
  for (const adapter of adapters) await assert.rejects(registry.resolve(adapter.id + ':test'), unavailable);
  assert.equal(scans, 0);
});

test('all 23 documented candidate commands are detected without executing them; public categories and docs match', async t => {
  const directory = await mkdtemp(fixturePrefix);
  t.after(() => rm(directory, { recursive: true, force: true }));
  const marker = join(directory, 'must-not-run');
  const script = windows ? '@echo ran>"' + marker + '"' : '#!/bin/sh\nprintf ran > "' + marker + '"\n';
  for (const [,command] of pathCandidates) {
    if (command) await writeFile(join(directory, exe(command)), script, { mode: 0o700 });
  }
  const registry = new AgentRegistry(createDiscoveryAdapters({ path: directory }));
  const rows = await registry.discover();
  assert.equal(rows.length, 23);
  assert.deepEqual(rows.map(row=>row.id), pathCandidates.map(([id])=>id));
  assert.ok(rows.every((row,i) => row.installStatus === (pathCandidates[i]![1] ? 'found' : 'unknown')));
  assert.ok(rows.every(row=>row.category === (localRuntimes.includes(row.id) ? 'local-runtime' : 'agent-cli')));
  assert.ok(rows.every(row=>row.policy?.state==='blocked' && row.policy.docsURL.startsWith('https://') &&
    row.authStatus==='unknown' && row.models.length===0 && row.capabilities?.generation===false));
  assert.ok(!JSON.stringify(rows).includes(directory));
  await assert.rejects(access(marker), (error: unknown) => (error as NodeJS.ErrnoException).code==='ENOENT');
  for (const row of rows) await assert.rejects(registry.resolve(row.id+':fake'), unavailable);
});

const llamaCatalog = (): AgentDiscovery => ({
  ...describeBlockedProvider('llamacpp')!,
  status:'ready', authStatus:'not_required',
  policy:{state:'local_only', reasonCode:'local_operator_attested', docsURL:'https://github.com/ggml-org/llama.cpp/tree/master/tools/server'},
  capabilities:{discovery:'local-api', generation:true, streaming:true, cancellation:true, tools:false},
  models:[{id:'llamacpp:fixture-alias',name:'fixture-alias',agentId:'llamacpp',simulated:false,multiplier:null}],
});
function llamaStub(scan:()=>AgentDiscovery = llamaCatalog):AgentAdapter {
  return {id:'llamacpp',simulated:false,async discover(){return scan();},async *generate(){}};
}
test('plural and legacy singular opt-ins bind exact independently validated local instances', async()=>{
  let ollamaScans=0, llamaScans=0;
  const ollama=localStub(()=>{ollamaScans++;return localCatalog();});
  const llama=llamaStub(()=>{llamaScans++;return llamaCatalog();});
  let mlxScans=0;
  const mlx:AgentAdapter={id:'mlx',simulated:false,async discover(){
    mlxScans++;
    return {
      ...llamaCatalog(), id:'mlx', name:'MLX-LM v2 (experimental)',
      policy:{state:'local_only',reasonCode:'local_operator_attested',docsURL:'https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER_V2.md'},
      models:[{id:'mlx:trusted-alias',agentId:'mlx',name:'trusted-alias',simulated:false,multiplier:null}],
    };
  },async *generate(){}};
  const reg=new AgentRegistry([ollama,llama,mlx],{localInferenceAdapter:ollama,localInferenceAdapters:[ollama,llama,mlx]});
  const rows=await reg.discover();
  assert.deepEqual(rows.map(row=>[row.id,row.policy?.state,row.policy?.reasonCode,row.category]),[
    ['ollama','local_only','local_inference_verified','local-runtime'],
    ['llamacpp','local_only','local_operator_attested','local-runtime'],
    ['mlx','local_only','local_operator_attested','local-runtime'],
  ]);
  assert.equal((await reg.resolve('ollama:fixture:latest')).adapter,ollama);
  assert.equal(llamaScans,1);
  assert.equal((await reg.resolve('llamacpp:fixture-alias')).adapter,llama);
  assert.equal(ollamaScans,2);
  assert.equal(llamaScans,2);
  assert.equal((await reg.resolve('mlx:trusted-alias')).adapter,mlx);
  assert.equal(mlxScans,2);
  assert.throws(()=>new AgentRegistry([ollama,llama],{localInferenceAdapters:[llamaStub()]}),TypeError);
  assert.equal(isLocalInferenceProviderId('ollama'),true);
  assert.equal(isLocalInferenceProviderId('llamacpp'),true);
  assert.equal(isLocalInferenceProviderId('mlx'),true);
  for(const id of ['lmstudio','koboldcpp','codex','claude-code','unknown']){
    const unauthorized:AgentAdapter={id,simulated:false,async discover(){throw new Error('must not reach');},async *generate(){}};
    assert.equal(isLocalInferenceProviderId(id),false);
    assert.throws(()=>new AgentRegistry([unauthorized],{localInferenceAdapters:[unauthorized]}),TypeError);
  }
  const pathOnly=createDiscoveryAdapters({path:null}).find(adapter=>adapter.id==='ollama')!;
  assert.throws(()=>new AgentRegistry([pathOnly],{localInferenceAdapters:[pathOnly]}),TypeError);
});

test('a policy reason valid for one local runtime cannot unlock another; reject unreviewed aliases and raw labels', async()=>{
  const wrongLlama=llamaStub(()=>{
    const row=llamaCatalog();
    row.policy={state:'local_only',reasonCode:'local_inference_verified',docsURL:row.policy!.docsURL};
    return row;
  });
  const wrongOllama=localStub(()=>{
    const row=localCatalog();
    row.policy={state:'local_only',reasonCode:'local_operator_attested',docsURL:row.policy!.docsURL};
    return row;
  });
  const privateAlias=llamaStub(()=>{
    const row=llamaCatalog();
    row.models[0]!.id='llamacpp:private/path';
    row.models[0]!.name='private/path';
    return row;
  });
  const wrongCloud=localStub(()=>{
    const row=localCatalog();
    row.models[0]!.id='ollama:fixture:cloud';
    row.models[0]!.name='fixture:cloud';
    return row;
  });
  for(const a of [wrongLlama,wrongOllama,privateAlias,wrongCloud]){
    const reg=new AgentRegistry([a],{localInferenceAdapters:[a]});
    const row=(await reg.discover())[0]!;
    assert.equal(row.policy?.state,'blocked');
    assert.equal(row.policy?.reasonCode,'isolation_unverified');
    assert.deepEqual(row.models,[]);
    assert.ok(!JSON.stringify(row).includes('private'));
  }
  let scans=0;
  const llama=llamaStub(()=>{scans++;return llamaCatalog();});
  const noOptIn=new AgentRegistry([llama]);
  await assert.rejects(noOptIn.resolve('llamacpp:fixture-alias'),unavailable);
  assert.equal(scans,0);
});
