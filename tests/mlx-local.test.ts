import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createMlxLocalAdapter } from '../src/core/mlx-local.ts';
import type { MlxResponse,MlxTransport } from '../src/core/mlx-local.ts';
import type { GenerationInput } from '../src/core/types.ts';

const alias='lak-mlx-model';
const card={id:alias,object:'model',created:1234,owned_by:'mlx-lm',max_model_len:8192};
const catalogue={object:'list',data:[card]};
type Call={route:Parameters<MlxTransport>[0];body:Parameters<MlxTransport>[1];signal:AbortSignal};
function reply(value:unknown,opts:{status?:number;type?:string;bytes?:Uint8Array[];close?:()=>void}={}):MlxResponse {
  const bytes=opts.bytes??[Buffer.from(JSON.stringify(value))];
  return {status:opts.status??200,contentType:opts.type??'application/json',
    bytes:(async function*(){yield* bytes;})(),close:opts.close??(()=>{})};
}
function chunk(delta:object,finish_reason:unknown=null,extra:object={}) {
  return {id:'chatcmpl-synthetic',object:'chat.completion.chunk',model:alias,created:999,
    choices:[{index:0,delta,finish_reason}],usage:null,...extra};
}
const first=chunk({role:'assistant',content:''});
const final=chunk({},'stop');
const usage=chunk({},null,{choices:[],usage:{prompt_tokens:7,completion_tokens:2,total_tokens:9,prompt_tokens_details:{cached_tokens:0}}});
function stream(frames:unknown[],close?:()=>void){
  const bytes=Buffer.from(frames.map(x=>typeof x==='string'?x.endsWith('\n\n')?x:'data: '+x+'\n\n':'data: '+JSON.stringify(x)+'\n\n').join(''));
  return reply(null,{type:'text/event-stream; charset=utf-8',bytes:[...bytes].map(x=>Buffer.from([x])),close});
}
function fixture(handler?:(c:Call)=>MlxResponse|Promise<MlxResponse>|undefined) {
  const calls:Call[]=[];
  const transport:MlxTransport=async(route,body,signal)=>{
    signal.throwIfAborted();const call={route,body,signal};calls.push(call);
    const custom=await handler?.(call);if(custom)return custom;
    switch(route){
      case '/health':return reply({status:'ok'});
      case '/v1/models':return reply(catalogue);
      case '/v1/chat/completions':return stream([first,': keepalive\n\n',chunk({reasoning:'private thought',reasoning_content:'private thought'}),chunk({content:'你🐈好'}),final,usage,'[DONE]']);
    }
  };
  return {calls,adapter:createMlxLocalAdapter({modelAlias:alias,trustedLocalSingleModel:true,transport})};
}
function input(parameters?:GenerationInput['parameters']):GenerationInput {
  return {model:{id:'mlx:'+alias,name:alias,agentId:'mlx',simulated:false,multiplier:null},
    messages:[{role:'system',content:'system'},{role:'user',content:'synthetic'}],parameters};
}
async function complete(f:ReturnType<typeof fixture>,value=input(),signal=new AbortController().signal) {
  const iterator=f.adapter.generate(value,signal)[Symbol.asyncIterator]();let output='';
  while(true){const n=await iterator.next();if(n.done)return{output,result:n.value};output+=n.value;}
}

test('factory requires attestation and simple exact alias, and never connects until invoked',()=>{
  for(const name of ['','../model','http://host/model','a/b','a:tag','.hidden','model.gguf']) {
    assert.throws(()=>createMlxLocalAdapter({modelAlias:name,trustedLocalSingleModel:true}),TypeError);
  }
  assert.throws(()=>createMlxLocalAdapter({modelAlias:alias,trustedLocalSingleModel:false as true}),TypeError);
  assert.throws(()=>createMlxLocalAdapter({modelAlias:alias,trustedLocalSingleModel:true,idleTimeoutMs:10}),RangeError);
  const f=fixture();assert.equal(f.calls.length,0);
});
test('v2 policy and exact catalogue are verified twice; no generation, accounts or raw metadata',async()=>{
  const f=fixture();const d=await f.adapter.discover();
  assert.equal(d.status,'ready');assert.equal(d.policy?.state,'local_only');assert.equal(d.policy?.reasonCode,'local_operator_attested');
  assert.equal(d.models[0]?.id,'mlx:'+alias);assert.equal(d.models[0]?.multiplier,null);assert.equal(d.membership,null);
  assert.deepEqual(f.calls.map(c=>c.route),['/health','/v1/models','/health','/v1/models']);
});
test('official v1 cache list, llama.cpp, malformed/remote/changed model rows, and unhealthy daemon never permit a prompt',async()=>{
  for(const list of [
    {object:'list',data:[{id:alias,object:'model',created:1234}]}, // pinned v1 lacks owned_by and max_model_len
    {object:'list',data:[{...card,owned_by:'llamacpp'}]},
    {object:'list',data:[{...card,id:'other'}]},{object:'list',data:[card,card]},
    {object:'list',data:[{...card,remote_host:'example'}]},
    {object:'list',data:[{...card,max_model_len:undefined}]},
    {object:'list',data:[{...card,created:0}]},
  ]){
    const f=fixture(c=>c.route==='/v1/models'?reply(list):undefined);
    assert.equal((await f.adapter.discover()).policy?.state,'blocked');await assert.rejects(complete(f));
    assert.ok(f.calls.every(c=>c.route!=='/v1/chat/completions'));
  }
  for(const value of [reply({status:'stalled'}),reply({status:'ok'},{status:302}),reply({status:'ok',remote:true})]){
    const f=fixture(c=>c.route==='/health'?value:undefined);
    assert.equal((await f.adapter.discover()).status,'unknown');await assert.rejects(complete(f));
    assert.ok(f.calls.every(c=>c.route==='/health'));
  }
  let calls=0;const changed=fixture(c=>c.route==='/v1/models'?reply({object:'list',data:[{...card,created:1234+(calls++)}]}):undefined);
  await assert.rejects(complete(changed));assert.ok(changed.calls.every(c=>c.route!=='/v1/chat/completions'));
});
test('request uses only exact alias, stateless text and supported bounded sampling; SSE emits Unicode and real usage, no thinking',async()=>{
  const f=fixture();assert.deepEqual(await complete(f,input({temperature:.5,topP:.8,maxOutputTokens:16,frequencyPenalty:.2,presencePenalty:-.4})),
    {output:'你🐈好',result:{finishReason:'stop',usage:{promptTokens:7,completionTokens:2}}});
  const body=f.calls.at(-1)?.body;
  assert.deepEqual(body,{model:alias,messages:input().messages,stream:true,n:1,stream_options:{include_usage:true},response_format:{type:'text'},
    temperature:.5,top_p:.8,max_tokens:16,frequency_penalty:.2,presence_penalty:-.4,frequency_context_size:8192,presence_context_size:8192});
});
test('choice model, request id, finish, tool, media and DONE boundaries fail closed',async()=>{
  for(const frames of [
    [first,chunk({content:'visible'}),'[DONE]'],
    [first,chunk({content:'visible'}),final],
    [first,chunk({content:'visible'},'tool_calls'),'[DONE]'],
    [first,chunk({tool_calls:[{type:'function'}]}),'[DONE]'],
    [first,chunk({images:['x']}),'[DONE]'],
    [first,chunk({content:'text'},null,{model:'other'}),final,'[DONE]'],
    [first,chunk({content:'text'},null,{id:'chatcmpl-other'}),final,'[DONE]'],
    [first,chunk({content:'text'}),final,usage,usage,'[DONE]'],
    [first,chunk({reasoning:'silent'}),final,'[DONE]'],
    [first,chunk({content:'text'}),{error:{message:'provider-secret'}} ,'[DONE]'],
  ]) {
    let closed=false;
    const f=fixture(c=>c.route==='/v1/chat/completions'?stream(frames,()=>{closed=true}):undefined);
    await assert.rejects(complete(f),(err:unknown)=>err instanceof Error&&!err.message.includes('provider-secret'));
    assert.equal(closed,true);
  }
  const limited=fixture(c=>c.route==='/v1/chat/completions'?stream([first,chunk({content:'partial'},'length'),chunk({},null,{choices:[],usage:{prompt_tokens:4,completion_tokens:-9,total_tokens:4}}),'[DONE]']):undefined);
  assert.deepEqual(await complete(limited),{output:'partial',result:{finishReason:'length'}});
});
test('input cannot specify remote model, tools, media or post-first system message; unsupported seed rejected',async()=>{
  const cases:GenerationInput[]=[input({seed:4,temperature:.5}),input({topP:0})];
  const remote=input();remote.model.id='mlx:other';cases.push(remote);
  const media=input();Object.assign(media.messages[1]!,{images:['fake']});cases.push(media);
  const system=input();system.messages.push({role:'system',content:'extra'});cases.push(system);
  const invalid=input();invalid.messages[1]!.content='\ud800';cases.push(invalid);
  const tools=input();Object.assign(tools,{tools:[{}]});cases.push(tools);
  for(const value of cases){const f=fixture();await assert.rejects(complete(f,value));assert.equal(f.calls.length,0);}
  const enabled=fixture();await complete(enabled,input({seed:5,temperature:0}));assert.equal(enabled.calls.at(-1)?.body?.seed,5);
});
test('oversize SSE and malformed Unicode/JSON or redirect are rejected',async()=>{
  for(const response of [
    reply(null,{status:302,type:'text/event-stream'}),
    reply(null,{type:'text/event-stream',bytes:[Buffer.alloc(300*1024,65)]}),
    reply(null,{type:'text/event-stream',bytes:[Buffer.from([0xff,10,10])]}),
    reply(null,{type:'text/event-stream',bytes:[Buffer.from('data: malformed\n\n')]}),
  ]){
    const f=fixture(c=>c.route==='/v1/chat/completions'?response:undefined);
    await assert.rejects(complete(f));
  }
});
test('consumer abort and iterator return close resources; no session reused',{timeout:1000},async()=>{
  let closed=0;
  const f=fixture(c=>c.route==='/v1/chat/completions'?{
    status:200,contentType:'text/event-stream',
    bytes:(async function*(){
      yield Buffer.from('data: '+JSON.stringify(first)+'\n\ndata: '+JSON.stringify(chunk({content:'text'}))+'\n\n');
      await sleep(5000,undefined,{signal:c.signal});
    })(),close(){closed++;}
  }:undefined);
  const ctl=new AbortController();const iterator=f.adapter.generate(input(),ctl.signal)[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value,'text');
  const pending=iterator.next();ctl.abort();await assert.rejects(pending);assert.equal(closed,1);
  const another=f.adapter.generate(input(),new AbortController().signal)[Symbol.asyncIterator]();
  await another.next();await another.return?.();assert.equal(closed,2);
});
