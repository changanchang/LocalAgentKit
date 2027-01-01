import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {defaultConfig,parseConfig,parseCli,loadConfig,ConfigError,validateRuntimeConfigPorts} from '../src/config.ts';

test('defaults fail closed and config returned does not mutate defaults',()=>{
  const a=parseConfig();assert.equal(a.providers.ollamaLocal,false);assert.equal(a.port,8318);
  a.providers.ollamaLocal=true;assert.equal(parseConfig().providers.ollamaLocal,false);assert.equal(defaultConfig.providers.ollamaLocal,false);
});
test('explicit local-only option and bounded configuration, no secrets or extra provider fields',()=>{
  assert.equal(parseConfig({providers:{ollamaLocal:true}}).providers.ollamaLocal,true);
  for(const bad of [{host:'0.0.0.0'},{apiKey:'synthetic'},{providers:{codex:true}},{providers:{ollamaLocal:'true'}},{providers:{ollamaLocal:{host:'https://example.invalid'}}},{port:80},{maxConcurrent:9},{idleTimeoutMs:30000,totalTimeoutMs:1000},{maxOutputChars:0},{maxBodyBytes:10},null,[]]){
    assert.throws(()=>parseConfig(bad),ConfigError);
  }
});
test('CLI exact flags; config file read only when explicitly selected',async(t)=>{
  assert.deepEqual(parseCli(['--port','8319','--config','config.local.json']),{help:false,port:8319,configPath:'config.local.json'});
  assert.throws(()=>parseCli(['--host','0.0.0.0']),ConfigError);
  assert.throws(()=>parseCli(['--port','8319','--port','8320']),ConfigError);
  const d=await mkdtemp(join(tmpdir(),'lak-config-test-'));t.after(()=>rm(d,{recursive:true,force:true}));
  const p=join(d,'config.json');await writeFile(p,'{"port":8319,"providers":{"ollamaLocal":false}}');
  assert.equal((await loadConfig(p)).port,8319);assert.equal((await loadConfig()).port,8318);
  await writeFile(p,'{"secret":"synthetic"}');await assert.rejects(loadConfig(p),e=>e instanceof ConfigError && !e.message.includes('synthetic'));
  await writeFile(p,'x'.repeat(70000));await assert.rejects(loadConfig(p),ConfigError);
});
test('browser origins default deny; explicit canonical local origins only',()=>{
  assert.deepEqual(parseConfig().clientOrigins,[]);
  assert.deepEqual(parseConfig({clientOrigins:['http://127.0.0.1:5173','http://localhost:3000','http://localhost:3000']}).clientOrigins,['http://127.0.0.1:5173','http://localhost:3000']);
  for(const origin of ['*','https://evil.example','null','http://0.0.0.0:5173','http://localhost:80','http://localhost:05173','http://localhost:5173/','http://localhost:70000','http://localhost:5173@evil.example']){
    assert.throws(()=>parseConfig({clientOrigins:[origin]}));
  }
});

test('llama.cpp requires explicit operator attestation and exact nonpath alias',()=>{
  assert.equal(parseConfig().providers.llamacppLocal,false);
  const enabled=parseConfig({providers:{llamacppLocal:{modelAlias:'local-writing-q4',trustedLocalSingleModel:true}}});
  assert.deepEqual(enabled.providers.llamacppLocal,{modelAlias:'local-writing-q4',trustedLocalSingleModel:true});
  for(const bad of [true,{}, {modelAlias:'x',trustedLocalSingleModel:false}, {modelAlias:'/private/model.gguf',trustedLocalSingleModel:true}, {modelAlias:'https://remote.invalid',trustedLocalSingleModel:true}, {modelAlias:'x',trustedLocalSingleModel:true,host:'http://example.invalid'}])assert.throws(()=>parseConfig({providers:{llamacppLocal:bad}}),ConfigError);
  assert.throws(()=>parseConfig({providers:{lmstudioLocal:true}}),ConfigError);
});

test('gateway port never overlaps an enabled fixed local-runtime endpoint, including CLI overrides',()=>{
  const attested={modelAlias:'local',trustedLocalSingleModel:true};
  for(const [port,providers] of [[11434,{ollamaLocal:true}],[8080,{llamacppLocal:attested}],[8081,{mlxLocal:attested}]] as const){
    assert.throws(()=>parseConfig({port,providers}),ConfigError);
    const result=parseConfig({providers});result.port=port;
    assert.throws(()=>validateRuntimeConfigPorts(result),ConfigError);
    assert.equal(parseConfig({port}).port,port);
  }
});
