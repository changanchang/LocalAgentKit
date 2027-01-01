import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {createGateway} from '../src/http/server.ts';
import {AgentRegistry,type AgentAdapter} from '../src/core/index.ts';
async function fixture(options:Parameters<typeof createGateway>[0]={}){
  const gateway=createGateway({port:0,...options});
  const base='http://127.0.0.1:'+await gateway.start();
  const call=(path:string,key=gateway.key,method='GET',body?:object)=>fetch(base+path,{method,headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const post=(body:object,key=gateway.key)=>call('/v1/responses',key,'POST',body);
  return {gateway,base,call,post};
}
const request=(model='demo:echo',stream=false)=>({model,input:'你好 Responses',stream,store:false});
function events(s:string){
  return s.trim().split('\n\n').map(frame=>{
    const [event,...data]=frame.split('\n');
    assert.match(event!,/^event: /);assert.ok(data.length);
    const value=JSON.parse(data.map(line=>line.replace(/^data: /,'')).join('\n'));
    assert.equal(value.type,event!.slice(7));return value;
  });
}
test('Responses plain text object, no persistence, explicit capabilities',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const status=await (await f.call('/api/status')).json();
  assert.deepEqual(status.apiCapabilities,{chatCompletions:true,responses:true,modelRetrieve:true,clientPolicies:true});
  const response=await f.post(request());assert.equal(response.status,200);
  const r=await response.json();
  assert.equal(r.object,'response');assert.match(r.id,/^resp_/);assert.equal(r.model,'demo:echo');assert.equal(r.status,'completed');
  assert.equal(r.store,false);assert.equal(r.usage,null);
  assert.equal(r.output[0].content[0].type,'output_text');assert.equal(r.output[0].content[0].text,'[Demo: demo] Echo: 你好 Responses');
  assert.equal((await f.call('/v1/responses/'+r.id)).status,404,'stateless API must not persist responses');
});
test('Responses SSE has ordered named events and one terminal, no chat DONE marker',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const r=await f.post(request('studio:echo',true));assert.equal(r.status,200);
  const body=await r.text();assert.doesNotMatch(body,/\[DONE\]/);
  const rows=events(body);assert.equal(rows[0].type,'response.created');assert.equal(rows.at(-1).type,'response.completed');
  assert.deepEqual(rows.map(x=>x.sequence_number),rows.map((_,i)=>i));
  assert.equal(rows.filter(x=>x.type==='response.completed').length,1);
  const text=rows.filter(x=>x.type==='response.output_text.delta').map(x=>x.delta).join('');
  assert.equal(text,'[Demo: studio] Echo: 你好 Responses');
  assert.equal(rows.at(-1).response.output[0].content[0].text,text);assert.equal(rows.at(-1).response.usage,null);
});
test('Responses limit becomes incomplete not fabricated token usage; stateful/multimodal/tool requests rejected',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const r=await f.post({...request(),max_output_tokens:5});assert.equal(r.status,200);
  const result=await r.json();assert.equal(result.status,'incomplete');assert.equal(result.incomplete_details.reason,'max_output_tokens');
  assert.equal(Buffer.byteLength(result.output[0].content[0].text),5);assert.equal(result.usage,null);
  for(const body of [{...request(),store:true},{...request(),previous_response_id:'resp_test'},{...request(),tools:[{type:'web_search'}]},{...request(),input:[{role:'user',content:[{type:'input_image',image_url:'data:fake'}]}]}]){
    const fail=await f.post(body);assert.equal(fail.status,400);assert.ok((await fail.json()).error);
  }
});
test('Responses application key scope, cancellation and post-header failure without text replay',async(t)=>{
  let generated=0;
  const adapter:AgentAdapter={id:'fixture',simulated:true,async discover(){return{id:'fixture',name:'Fixture',status:'ready',simulated:true,models:[{id:'fixture:one',name:'One',agentId:'fixture',simulated:true,multiplier:null}]};},async *generate(_,signal){
    generated++;yield 'first';await sleep(50,undefined,{signal});throw new Error('secret upstream detail');
  }};
  const f=await fixture({registry:new AgentRegistry([adapter])});t.after(()=>f.gateway.close());
  const issued=await (await f.call('/api/clients',f.gateway.key,'POST',{modelId:'fixture:one'})).json();
  const denied=await f.post(request('studio:echo'),issued.key);assert.equal(denied.status,403);assert.equal(generated,0);
  const r=await f.post(request('fixture:one',true),issued.key);assert.equal(r.status,200);
  const text=await r.text();const rows=events(text);assert.equal(rows.at(-1).type,'response.failed');assert.deepEqual(rows.at(-1).response.output,[]);
  assert.equal(rows.filter(x=>x.type==='response.completed').length,0);assert.doesNotMatch(text,/secret upstream detail|\[DONE\]/);
  assert.equal(generated,1);
});
