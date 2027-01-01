import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseConfig,ConfigError} from '../src/config.ts';
import {createConfiguredLocalAdapters} from '../src/local-runtimes.ts';
test('runtime factory is explicit and defaults to zero local transports',async()=>{
  assert.deepEqual(await createConfiguredLocalAdapters(parseConfig()),[]);
  const config=parseConfig({providers:{ollamaLocal:true,llamacppLocal:{modelAlias:'writing',trustedLocalSingleModel:true},mlxLocal:{modelAlias:'mac-model',trustedLocalSingleModel:true}}});
  const adapters=await createConfiguredLocalAdapters(config);
  assert.deepEqual(adapters.map(a=>a.id),['ollama','llamacpp','mlx']);
  assert.ok(adapters.every(a=>a.simulated===false));
  // Construction makes no discovery calls or prompts.
});
test('MLX v2 requires reviewed alias and owner attestation, no arbitrary URL or legacy v1',()=>{
  assert.equal(parseConfig().providers.mlxLocal,false);
  for(const value of [true,{modelAlias:'a.b',trustedLocalSingleModel:true},{modelAlias:'/model',trustedLocalSingleModel:true},{modelAlias:'model',trustedLocalSingleModel:false},{modelAlias:'model',trustedLocalSingleModel:true,url:'http://127.0.0.1:8080'}]){
    assert.throws(()=>parseConfig({providers:{mlxLocal:value}}),ConfigError);
  }
});
