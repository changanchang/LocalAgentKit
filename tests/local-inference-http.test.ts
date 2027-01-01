import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from '../src/http/server.ts';
import {createOllamaLocalAdapter,type OllamaTransport,type OllamaResponse} from '../src/core/ollama-local.ts';

const name='lak-synthetic:latest';
function fake(){
  let disabled=true;const calls:{path:string,body:unknown}[]=[];
  function response(value:unknown,ndjson=false):OllamaResponse{
    const text=ndjson?(value as unknown[]).map(v=>JSON.stringify(v)).join('\n')+'\n':JSON.stringify(value);
    return {status:200,contentType:ndjson?'application/x-ndjson':'application/json',bytes:(async function*(){yield Buffer.from(text);})(),close(){}};
  }
  const transport:OllamaTransport=async(path,body,signal)=>{
    signal.throwIfAborted();calls.push({path,body});
    if(path==='/api/status')return response({cloud:{disabled,source:disabled?'env':'none'}});
    if(path==='/api/tags')return response({models:[{name,model:name,digest:'a'.repeat(64),size:100}]});
    if(path==='/api/show'){assert.equal(body?.model,name+':local');return response({capabilities:['completion']});}
    assert.equal(path,'/api/chat');
    assert.equal(body?.model,name+':local');assert.equal(Object.hasOwn(body!,'tools'),false);
    return response([
      {model:name+':local',done:false,message:{role:'assistant',content:'本地'}},
      {model:name+':local',done:true,done_reason:'length',prompt_eval_count:10,eval_count:2,message:{role:'assistant',content:'结果'}}
    ],true);
  };
  return {adapter:createOllamaLocalAdapter({transport}),calls,disable:()=>{disabled=false;}};
}
test('explicit official local transport gate through actual HTTP, no real service or account',async(t)=>{
  const f=fake(),app=createGateway({port:0,localInferenceAdapter:f.adapter});t.after(()=>app.close());
  const port=await app.start(),root='http://127.0.0.1:'+port,headers={Authorization:'Bearer '+app.key,'Content-Type':'application/json'};
  assert.equal(f.calls.length,0,'startup must not contact a provider');
  const status=await (await fetch(root+'/api/status',{headers})).json();
  assert.equal(status.localInferenceEnabled,true);assert.equal(status.simulatedOnly,false);
  const ollama=status.agents.find((a:any)=>a.id==='ollama');assert.equal(ollama.policy.state,'local_only');
  assert.equal(ollama.models[0].multiplier,null);
  assert.ok(!f.calls.some(c=>c.path==='/api/chat'),'discovery must not generate');
  const catalog=await (await fetch(root+'/v1/models',{headers})).json();
  assert.ok(catalog.data.some((m:any)=>m.id==='ollama:'+name));
  const body={model:'ollama:'+name,messages:[{role:'user',content:'synthetic only'}],temperature:0.3,max_tokens:2,frequency_penalty:0.1,seed:42};
  const post=(payload:unknown)=>fetch(root+'/v1/chat/completions',{method:'POST',headers,body:JSON.stringify(payload)});
  const r=await post(body);assert.equal(r.status,200);assert.equal(r.headers.get('x-localagentkit-mode'),'local-inference');assert.equal(r.headers.get('x-localagentkit-output-limit'),null);
  const json=await r.json();assert.equal(json.choices[0].message.content,'本地结果');assert.equal(json.choices[0].finish_reason,'length');
  assert.deepEqual(json.usage,{prompt_tokens:10,completion_tokens:2,total_tokens:12});
  const sent=f.calls.findLast(c=>c.path==='/api/chat')?.body as any;
  assert.deepEqual(sent.options,{temperature:0.3,num_predict:2,frequency_penalty:0.1,seed:42});
  const stream=await post({...body,stream:true,stream_options:{include_usage:true}});assert.equal(stream.status,200);
  const lines=(await stream.text()).trim().split('\n\n').map(s=>s.replace(/^data: /,''));
  assert.equal(lines.pop(),'[DONE]');const chunks=lines.map(JSON.parse as (s:string)=>any);
  assert.equal(chunks.at(-2).choices[0].finish_reason,'length');assert.equal(chunks.at(-1).usage.total_tokens,12);
  const chatCount=f.calls.filter(c=>c.path==='/api/chat').length;
  f.disable();
  const blocked=await post(body);assert.equal(blocked.status,503);
  assert.equal(f.calls.filter(c=>c.path==='/api/chat').length,chatCount,'cloud policy change must block prompting');
  assert.equal((await post({...body,model:'demo:echo'})).status,200,'mock remains available only when explicitly selected');
});
test('account candidate cannot be selected through HTTP even if executable exists',async(t)=>{
  const app=createGateway({port:0});t.after(()=>app.close());
  const port=await app.start(),headers={Authorization:'Bearer '+app.key,'Content-Type':'application/json'};
  for(const id of ['workbuddy:fake','codex:fake','opencode:fake','ollama:fake:latest']){
    const r=await fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{method:'POST',headers,body:JSON.stringify({model:id,messages:[{role:'user',content:'synthetic'}]})});
    assert.equal(r.status,503);
    assert.equal((await r.json()).error.code,'agent_unavailable');
  }
});
