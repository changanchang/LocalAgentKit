import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../src/http/server.ts';
import { createOllamaLocalAdapter, type OllamaTransport } from '../src/core/ollama-local.ts';
import { createLlamaCppLocalAdapter, type LlamaCppTransport } from '../src/core/llamacpp-local.ts';
import { createMlxLocalAdapter, type MlxTransport } from '../src/core/mlx-local.ts';

type Provider = 'ollama' | 'llamacpp' | 'mlx';
const providers = ['ollama', 'llamacpp', 'mlx'] as const;
const sharedAlias = 'combined-text';
const installedTag = sharedAlias + ':latest';
const ids = {
  ollama: 'ollama:' + installedTag,
  llamacpp: 'llamacpp:' + sharedAlias,
  mlx: 'mlx:' + sharedAlias,
};
const prompt = [{role:'system',content:'Synthetic test only'}, {role:'user',content:'你好'}];
const parameters = {temperature:0,top_p:0.8,max_tokens:16,frequency_penalty:0.2,presence_penalty:-0.1,seed:7};
const expected = {
  ollama: { text:'Ollama 本地', finish:'length', usage:{prompt_tokens:10, completion_tokens:2, total_tokens:12} },
  llamacpp: { text:'llama.cpp 本地', finish:'stop', usage:{prompt_tokens:11, completion_tokens:3, total_tokens:14} },
  mlx: { text:'MLX 本地', finish:'length', usage:{prompt_tokens:12, completion_tokens:4, total_tokens:16} },
};
type Call = {provider:Provider;route:string;body:Record<string,unknown>|undefined};
function fixtures() {
  const calls:Call[]=[];
  const alive:Record<Provider,boolean>={ollama:true,llamacpp:true,mlx:true};
  const chatFails:Record<Provider,boolean>={ollama:false,llamacpp:false,mlx:false};
  let partialLlamaFailure=false;
  const record=(provider:Provider,route:string,body:Record<string,unknown>|undefined,signal:AbortSignal)=>{
    signal.throwIfAborted();
    calls.push({provider,route,body});
  };
  function response(value:Buffer,contentType:string,status=200) {
    return {status,contentType,bytes:(async function*(){
      // Simulate unpredictable network chunking across multibyte text.
      for(let i=0;i<value.length;i+=5)yield value.subarray(i,i+5);
    })(),close(){}};
  }
  const json=(value:unknown,status=200)=>response(Buffer.from(JSON.stringify(value)),'application/json',status);
  const ndjson=(rows:unknown[])=>response(Buffer.from(rows.map(row=>JSON.stringify(row)).join('\n')+'\n'),'application/x-ndjson');
  const sse=(rows:unknown[])=>response(Buffer.from(rows.map(row=>'data: '+(row==='[DONE]'?row:JSON.stringify(row))+'\n\n').join('')),'text/event-stream');
  const ollama:OllamaTransport=async(route,body,signal)=>{
    record('ollama',route,body,signal);
    if(route==='/api/status')return json({cloud:{disabled:alive.ollama,source:'env'}});
    if(route==='/api/tags')return json({models:[{name:installedTag,model:installedTag,digest:'e'.repeat(64),size:100}]});
    if(route==='/api/show'){assert.equal(body?.model,installedTag+':local');return json({capabilities:['completion']});}
    assert.equal(route,'/api/chat');
    if(chatFails.ollama)return json({error:'synthetic-only error'},503);
    return ndjson([
      {model:installedTag+':local',done:false,message:{role:'assistant',content:'Ollama '}},
      {model:installedTag+':local',done:true,done_reason:'length',prompt_eval_count:10,eval_count:2,message:{role:'assistant',content:'本地'}},
    ]);
  };
  const build='fixture-build-1';
  const hiddenPath='/synthetic/hidden-model-path/model.gguf';
  const llama:LlamaCppTransport=async(route,body,signal)=>{
    record('llamacpp',route,body,signal);
    if(route==='/props')return json({
      ...(alive.llamacpp?{}:{role:'router'}),
      model_alias:sharedAlias,model_path:hiddenPath,build_info:build,
      is_sleeping:false,cors_proxy_enabled:false,endpoint_props:false,endpoint_slots:false,endpoint_metrics:false,ui:false,total_slots:1,
      modalities:{vision:false,video:false,audio:false},default_generation_settings:{n_ctx:8192},
    });
    if(route==='/v1/models')return json({object:'list',data:[{
      id:sharedAlias,aliases:[sharedAlias],object:'model',owned_by:'llamacpp',
      architecture:{input_modalities:['text'],output_modalities:['text']},meta:{n_ctx:8192,size:100},
    }]});
    assert.equal(route,'/v1/chat/completions');
    if(chatFails.llamacpp)return json({error:'synthetic-only error'},503);
    const base={id:'chatcmpl-llama-fixture',model:sharedAlias,object:'chat.completion.chunk',system_fingerprint:build};
    const one=(delta:object,finish_reason:string|null=null)=>({...base,choices:[{index:0,delta,finish_reason}]});
    if(partialLlamaFailure)return sse([one({role:'assistant',content:null}),one({content:'partial-fixture-only'})]);
    return sse([
      one({role:'assistant',content:null}),one({content:'llama.cpp '}),one({content:'本地'}),one({},'stop'),
      {...base,choices:[],usage:{...expected.llamacpp.usage,prompt_tokens_details:{cached_tokens:0}}},'[DONE]',
    ]);
  };
  const mlx:MlxTransport=async(route,body,signal)=>{
    record('mlx',route,body,signal);
    if(route==='/health')return json({status:alive.mlx?'ok':'not-ready'});
    if(route==='/v1/models')return json({object:'list',data:[{id:sharedAlias,object:'model',created:1234,owned_by:'mlx-lm',max_model_len:8192}]});
    assert.equal(route,'/v1/chat/completions');
    if(chatFails.mlx)return json({error:'synthetic-only error'},503);
    const base={id:'chatcmpl-mlx-fixture',model:sharedAlias,object:'chat.completion.chunk',created:1234,usage:null};
    const one=(delta:object,finish_reason:string|null=null)=>({...base,choices:[{index:0,delta,finish_reason}]});
    return sse([
      one({role:'assistant',content:''}),one({content:'MLX '}),one({content:'本地'}),one({},'length'),
      {...base,choices:[],usage:expected.mlx.usage},'[DONE]',
    ]);
  };
  const adapters=[
    createOllamaLocalAdapter({transport:ollama}),
    createLlamaCppLocalAdapter({modelAlias:sharedAlias,trustedLocalSingleModel:true,transport:llama}),
    createMlxLocalAdapter({modelAlias:sharedAlias,trustedLocalSingleModel:true,transport:mlx}),
  ];
  const generated=(provider?:Provider)=>calls.filter(c=>(!provider||provider===c.provider)&&(c.route==='/api/chat'||c.route==='/v1/chat/completions'));
  return {adapters,calls,generated,disable:(provider:Provider)=>{alive[provider]=false;},failChat:(provider:Provider)=>{chatFails[provider]=true;},failLlamaAfterText:()=>{partialLlamaFailure=true;},hiddenPath};
}
async function gateway(useLocal=true) {
  const fixture=fixtures();
  const app=createGateway({port:0,...(useLocal?{localInferenceAdapters:fixture.adapters}:{})});
  const port=await app.start(),root='http://127.0.0.1:'+port;
  const call=(path:string,method='GET',body?:unknown,key=app.key)=>{
    if(!path.startsWith('/')||path.startsWith('//'))throw new Error('Fixture must use gateway-relative path');
    return fetch(root+path,{
      method,redirect:'error',headers:{Authorization:'Bearer '+key,...(body!==undefined?{'Content-Type':'application/json'}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    });
  };
  const completion=(id:string,stream=false,key=app.key)=>call('/v1/chat/completions','POST',{
    model:id,messages:prompt,...parameters,stream,...(stream?{stream_options:{include_usage:true}}:{}),
  },key);
  const issue=async(id:string)=>{
    const r=await call('/api/clients','POST',{modelId:id});
    assert.equal(r.status,201);
    return await r.json() as {client:{id:string;modelId:string};key:string};
  };
  const responses=(id:string,stream=false,key=app.key)=>call('/v1/responses','POST',{
    model:id,instructions:prompt[0]!.content,input:prompt[1]!.content,
    temperature:0,top_p:0.8,seed:7,max_output_tokens:16,store:false,stream,
  },key);
  return {fixture,app,call,completion,issue,responses};
}
type Gateway=Awaited<ReturnType<typeof gateway>>;
const retrieve=(id:string)=>'/v1/models/'+encodeURIComponent(id);
async function modelIds(g:Gateway,key?:string):Promise<string[]> {
  const r=await g.call('/v1/models','GET',undefined,key);
  assert.equal(r.status,200);
  const json=await r.json();
  return json.data.map((m:{id:string})=>m.id).sort();
}
async function assertReply(g:Gateway,provider:Provider,stream:boolean,key?:string){
  const r=await g.completion(ids[provider],stream,key);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('x-localagentkit-mode'),'local-inference');
  assert.equal(r.headers.get('x-localagentkit-output-limit'),null);
  const result=expected[provider];
  if(!stream){
    const payload=await r.json();
    assert.equal(payload.model,ids[provider]);
    assert.equal(payload.choices[0].message.content,result.text);
    assert.equal(payload.choices[0].finish_reason,result.finish);
    assert.deepEqual(payload.usage,result.usage);
  }else{
    assert.match(r.headers.get('content-type')!,/^text\/event-stream/);
    const rows=(await r.text()).trim().split('\n\n').map(line=>line.replace(/^data: /,''));
    assert.equal(rows.pop(),'[DONE]');
    const chunks=rows.map(row=>JSON.parse(row));
    assert.ok(chunks.every(chunk=>chunk.model===ids[provider]));
    assert.equal(new Set(chunks.map(chunk=>chunk.id)).size,1);
    assert.equal(chunks[0].choices[0].delta.role,'assistant');
    assert.equal(chunks.map(chunk=>chunk.choices[0]?.delta?.content??'').join(''),result.text);
    assert.equal(chunks.at(-2).choices[0].finish_reason,result.finish);
    assert.deepEqual(chunks.at(-1).choices,[]);
    assert.deepEqual(chunks.at(-1).usage,result.usage);
  }
}

test('default gateway lists simulation only and never contacts unconfigured local transport',async(t)=>{
  const g=await gateway(false);t.after(()=>g.app.close());
  assert.equal(g.fixture.calls.length,0);
  assert.deepEqual(await modelIds(g),['demo:delay','demo:echo','demo:empty','studio:echo']);
  const status=await (await g.call('/api/status')).json();
  assert.equal(status.simulatedOnly,true);assert.equal(status.localInferenceEnabled,false);
  for(const provider of providers){
    const agent=status.agents.find((a:{id:string})=>a.id===provider);
    assert.equal(agent.category,'local-runtime');assert.equal(agent.policy.state,'blocked');
    assert.deepEqual(agent.models,[]);
    assert.equal((await g.completion(ids[provider])).status,503);
  }
  assert.equal(g.fixture.calls.length,0);
});
test('simultaneous reviewed providers retain their policy, same alias stays source-qualified, list and retrieve are exact',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  assert.equal(g.fixture.calls.length,0);
  const status=await (await g.call('/api/status')).json();
  assert.equal(status.localInferenceEnabled,true);assert.equal(status.simulatedOnly,false);
  assert.deepEqual([...status.localInferenceProviders].sort(),[...providers].sort());
  for(const provider of providers){
    const agent=status.agents.find((a:{id:string})=>a.id===provider);
    assert.equal(agent.status,'ready');assert.equal(agent.category,'local-runtime');
    assert.equal(agent.authStatus,'not_required');assert.equal(agent.policy.state,'local_only');
    assert.equal(agent.policy.reasonCode,provider==='ollama'?'local_inference_verified':'local_operator_attested');
    assert.equal(agent.membership,null);assert.equal(agent.grantedCredits,null);
    assert.deepEqual(agent.models.map((m:{id:string})=>m.id),[ids[provider]]);
    assert.equal(agent.models[0].multiplier,null);
    assert.deepEqual(agent.capabilities,{discovery:'local-api',generation:true,streaming:true,cancellation:true,tools:false});
  }
  const llama=status.agents.find((a:{id:string})=>a.id==='llamacpp');
  const mlx=status.agents.find((a:{id:string})=>a.id==='mlx');
  assert.equal(llama.models[0].name,mlx.models[0].name);
  assert.notEqual(llama.models[0].id,mlx.models[0].id);
  assert.ok(!JSON.stringify(status).includes(g.fixture.hiddenPath));
  for(const id of ['lmstudio','koboldcpp','codex','workbuddy','claude-code']){
    const a=status.agents.find((a:{id:string})=>a.id===id);
    assert.equal(a.policy.state,'blocked');assert.deepEqual(a.models,[]);
    assert.equal(a.category,['lmstudio','koboldcpp'].includes(id)?'local-runtime':'agent-cli');
  }
  assert.deepEqual(await modelIds(g),['demo:delay','demo:echo','demo:empty','studio:echo',...Object.values(ids)].sort());
  for(const provider of providers){
    const r=await g.call(retrieve(ids[provider]));
    assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{id:ids[provider],object:'model',created:0,owned_by:provider});
  }
  assert.equal((await g.call(retrieve(sharedAlias))).status,404);
  assert.equal((await g.call(retrieve('llamacpp:other'))).status,404);
  assert.equal((await g.call('/v1/models/%zz')).status,400);
  assert.equal(g.fixture.generated().length,0,'discovery and retrieve must never generate');
});

test('three exact routes preserve generation parameters, finish reasons and real fixture usage without fallback',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  for(const provider of providers){
    await assertReply(g,provider,false);
    await assertReply(g,provider,true);
    assert.equal(g.fixture.generated(provider).length,2);
  }
  assert.equal(g.fixture.generated().length,6);
  for(const call of g.fixture.generated()){
    const body=call.body!;
    assert.deepEqual(body.messages,prompt);
    assert.equal(body.stream,true);
    assert.ok(!Object.hasOwn(body,'tools'));
    if(call.provider==='ollama'){
      assert.equal(body.model,installedTag+':local');
      assert.deepEqual(body.options,{temperature:0,num_predict:16,top_p:0.8,frequency_penalty:0.2,presence_penalty:-0.1,seed:7});
    }else{
      assert.equal(body.model,sharedAlias);
      assert.equal(body.temperature,0);assert.equal(body.top_p,0.8);
      assert.equal(body.max_tokens,16);assert.equal(body.frequency_penalty,0.2);assert.equal(body.presence_penalty,-0.1);assert.equal(body.seed,7);
      assert.deepEqual(body.stream_options,{include_usage:true});
      if(call.provider==='llamacpp')assert.equal(body.cache_prompt,false);
      else{assert.equal(body.frequency_context_size,8192);assert.equal(body.presence_context_size,8192);}
    }
  }
});
test('one runtime policy failure and one generation failure do not reroute or disable healthy providers',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  g.fixture.disable('llamacpp');
  assert.equal((await g.completion(ids.llamacpp)).status,503);
  assert.equal((await g.call(retrieve(ids.llamacpp))).status,503);
  const catalog=await modelIds(g);
  assert.ok(!catalog.includes(ids.llamacpp));assert.ok(catalog.includes(ids.ollama)&&catalog.includes(ids.mlx));
  assert.equal(g.fixture.generated().length,0);
  g.fixture.failChat('mlx');
  const rejected=await g.completion(ids.mlx);
  assert.ok(rejected.status>=500);
  assert.doesNotMatch(JSON.stringify(await rejected.json()),/synthetic-only error/);
  assert.equal(g.fixture.generated('mlx').length,1);
  assert.equal(g.fixture.generated('ollama').length,0);
  assert.equal(g.fixture.generated('llamacpp').length,0);
  await assertReply(g,'ollama',false);
  assert.equal(g.fixture.generated('ollama').length,1);
});
test('application key scopes model retrieval and generation; equal aliases and policy-blocked candidates cannot acquire access',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  for(const provider of providers){
    const grant=await g.issue(ids[provider]);
    assert.equal(grant.client.modelId,ids[provider]);
    assert.deepEqual(await modelIds(g,grant.key),[ids[provider]]);
    const allowed=await g.call(retrieve(ids[provider]),'GET',undefined,grant.key);
    assert.equal(allowed.status,200);
    const previous=g.fixture.generated().length;
    for(const other of providers.filter(r=>r!==provider)){
      const denied=await g.completion(ids[other],false,grant.key);
      assert.equal(denied.status,403);assert.equal((await denied.json()).error.code,'model_scope_denied');
      assert.equal((await g.call(retrieve(ids[other]),'GET',undefined,grant.key)).status,403);
    }
    assert.equal(g.fixture.generated().length,previous);
    await assertReply(g,provider,false,grant.key);
    assert.equal(g.fixture.generated().length,previous+1);
    assert.equal((await g.call('/api/clients/'+grant.client.id,'DELETE')).status,200);
    assert.equal((await g.completion(ids[provider],false,grant.key)).status,401);
    assert.equal((await g.call(retrieve(ids[provider]),'GET',undefined,grant.key)).status,401);
  }
  const previous=g.fixture.generated().length;
  for(const id of ['lmstudio:fake','koboldcpp:fake','workbuddy:fake','codex:fake','claude-code:fake','opencode:fake']){
    const denied=await g.completion(id);
    assert.equal(denied.status,503);assert.equal((await denied.json()).error.code,'agent_unavailable');
    assert.equal((await g.call(retrieve(id))).status,503);
    assert.equal((await g.call('/api/clients','POST',{modelId:id})).status,503);
  }
  assert.equal(g.fixture.generated().length,previous);
});

function responseEvents(body:string) {
  return body.trim().split('\n\n').map(frame=>{
    const [eventLine,...dataLines]=frame.split('\n');
    assert.match(eventLine!,/^event: response\./);
    const data=JSON.parse(dataLines.map(line=>line.replace(/^data: /,'')).join('\n'));
    assert.equal(data.type,eventLine!.slice('event: '.length));
    return data;
  });
}
test('Responses API maps all three runtime outputs to measured counts and completed/incomplete named events',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  for(const provider of providers){
    const result=expected[provider];
    const wantedStatus=result.finish==='stop'?'completed':'incomplete';
    const wantedUsage={input_tokens:result.usage.prompt_tokens,output_tokens:result.usage.completion_tokens,total_tokens:result.usage.total_tokens};
    const dataResponse=await g.responses(ids[provider]);
    assert.equal(dataResponse.status,200);
    assert.equal(dataResponse.headers.get('x-localagentkit-mode'),'local-inference');
    const data=await dataResponse.json();
    assert.equal(data.object,'response');assert.equal(data.model,ids[provider]);assert.equal(data.status,wantedStatus);
    assert.equal(data.store,false);assert.equal(data.previous_response_id,null);assert.equal(data.instructions,null);
    assert.deepEqual(data.usage,wantedUsage);
    assert.deepEqual(data.incomplete_details,wantedStatus==='completed'?null:{reason:'max_output_tokens'});
    assert.deepEqual(data.output.map((item:any)=>item.content.map((part:any)=>part.text)),[[result.text]]);
    const streaming=await g.responses(ids[provider],true);
    assert.equal(streaming.status,200);assert.match(streaming.headers.get('content-type')!,/^text\/event-stream/);
    const body=await streaming.text();
    assert.doesNotMatch(body,/\[DONE\]/);
    const events=responseEvents(body);
    assert.deepEqual(events.map(e=>e.sequence_number),events.map((_,i)=>i));
    assert.equal(events[0].type,'response.created');
    assert.equal(events.filter(e=>e.type==='response.output_text.delta').map(e=>e.delta).join(''),result.text);
    assert.equal(events.filter(e=>e.type==='response.output_text.done').length,1);
    assert.equal(events.at(-1).type,'response.'+wantedStatus);
    assert.equal(events.at(-1).response.status,wantedStatus);
    assert.equal(events.at(-1).response.model,ids[provider]);
    assert.deepEqual(events.at(-1).response.usage,wantedUsage);
    assert.deepEqual(events.at(-1).response.incomplete_details,wantedStatus==='completed'?null:{reason:'max_output_tokens'});
    assert.equal(events.at(-1).response.output[0].content[0].text,result.text);
    assert.equal(g.fixture.generated(provider).length,2);
  }
  assert.equal(g.fixture.generated().length,6);
  // Responses and Chat Completions share the adapter route; the external
  // Responses shape is never forwarded as an arbitrary upstream object.
  for(const {provider,body} of g.fixture.generated()){
    assert.deepEqual(body?.messages,prompt);
    assert.ok(!Object.hasOwn(body!,'input'));
    assert.ok(!Object.hasOwn(body!,'previous_response_id'));
    if(provider==='ollama')assert.equal((body!.options as any).num_predict,16);
    else assert.equal(body!.max_tokens,16);
  }
});

test('Responses enforces scoped keys on equal alias providers and partial upstream failure never replays text',async(t)=>{
  const g=await gateway();t.after(()=>g.app.close());
  const grant=await g.issue(ids.llamacpp);
  assert.equal((await g.responses(ids.mlx,false,grant.key)).status,403);
  assert.equal((await g.responses(ids.ollama,true,grant.key)).status,403);
  assert.equal(g.fixture.generated().length,0);
  g.fixture.failLlamaAfterText();
  const partial=await g.responses(ids.llamacpp,true,grant.key);
  assert.equal(partial.status,200);
  const raw=await partial.text(),events=responseEvents(raw);
  assert.equal(events.filter(event=>event.type==='response.output_text.delta').map(event=>event.delta).join(''),'partial-fixture-only');
  assert.equal(raw.split('partial-fixture-only').length-1,1,'failure must not send accumulated text a second time');
  assert.ok(events.every(event=>!['response.output_text.done','response.content_part.done','response.output_item.done','response.completed','response.incomplete'].includes(event.type)));
  assert.equal(events.at(-1).type,'response.failed');
  assert.equal(events.at(-1).response.status,'failed');
  assert.deepEqual(events.at(-1).response.output,[]);
  assert.equal(events.at(-1).response.usage,null);
  assert.equal(g.fixture.generated('llamacpp').length,1);
  assert.equal(g.fixture.generated('mlx').length,0);assert.equal(g.fixture.generated('ollama').length,0);
  assert.equal((await g.responses(ids.llamacpp,false,grant.key)).status,500);
  assert.equal(g.fixture.generated('llamacpp').length,2);
  await g.call('/api/clients/'+grant.client.id,'DELETE');
  assert.equal((await g.responses(ids.llamacpp,false,grant.key)).status,401);
  assert.equal(g.fixture.generated('llamacpp').length,2);
  // A healthy independent provider can be called only by selecting its exact ID.
  const healthy=await g.responses(ids.mlx);
  assert.equal(healthy.status,200);assert.equal((await healthy.json()).model,ids.mlx);
  assert.equal(g.fixture.generated('mlx').length,1);
  assert.equal(g.fixture.generated('ollama').length,0);
});
