import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {createGateway} from '../src/http/server.ts';
import {AgentRegistry,type AgentAdapter} from '../src/core/index.ts';
import type {ClientKeyInfo,ClientKeyPolicyInput} from '../src/http/client-keys.ts';

async function fixture(options:Parameters<typeof createGateway>[0]={}) {
  const gateway=createGateway({port:0,...options});
  const base='http://127.0.0.1:'+await gateway.start();
  const call=(path:string,key=gateway.key,method='GET',body?:object)=>fetch(base+path,{
    method,headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})
  });
  async function issue(modelId:string,policy?:ClientKeyPolicyInput):Promise<{key:string;client:ClientKeyInfo}> {
    const r=await call('/api/clients',gateway.key,'POST',{modelId,ttlSeconds:300,...(policy===undefined?{}:{policy})});
    assert.equal(r.status,201);return r.json();
  }
  async function clients():Promise<ClientKeyInfo[]> {
    const r=await call('/api/clients');assert.equal(r.status,200);
    return (await r.json()).clients;
  }
  async function info(id:string):Promise<ClientKeyInfo> {
    const row=(await clients()).find(c=>c.id===id);
    assert.ok(row,'key metadata should remain listed');
    return row;
  }
  async function inactive(id:string):Promise<ClientKeyInfo> {
    for(let i=0;i<100;i++){
      const row=await info(id);
      if(row.usage.active===0)return row;
      await sleep(5);
    }
    throw new Error('Client activity did not release');
  }
  const chat=(key:string,model='demo:echo',extra:object={})=>call('/v1/chat/completions',key,'POST',{
    model,messages:[{role:'user',content:'Synthetic test'}],...extra
  });
  const responses=(key:string,model='demo:echo',extra:object={})=>call('/v1/responses',key,'POST',{
    model,input:'Synthetic test',store:false,...extra
  });
  return {gateway,call,issue,clients,info,inactive,chat,responses};
}
async function error(response:Response,status:number,code:string) {
  assert.equal(response.status,status);
  assert.equal((await response.json()).error.code,code);
}

test('HTTP client policy issuance validates all policy fields; list contains immutable-compatible public metadata only',async t=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const invalid:unknown[]=[
    null,[],{label:'line\nbreak'},{label:'归'.repeat(49)},{label:'a\u202Eb'},
    {maxConcurrent:0},{maxConcurrent:9},{maxConcurrent:1.5},
    {maxRequestsPerMinute:121},{maxRequestsTotal:10001},{maxOutputTokens:65537},
    {maxOutputTokens:null},{maxRequestsTotal:'10'},{extra:'must-not-be-exposed'}
  ];
  for(const policy of invalid){
    const r=await f.call('/api/clients',f.gateway.key,'POST',{modelId:'demo:echo',policy});
    assert.equal(r.status,400);
    const payload=await r.json();
    assert.equal(payload.error.code,'invalid_policy');
    assert.equal(payload.error.param,'policy');
    assert.doesNotMatch(JSON.stringify(payload),/must-not-be-exposed/);
  }
  assert.deepEqual(await f.clients(),[]);
  const policy={label:'小说客户端 🐈',maxConcurrent:1,maxRequestsPerMinute:10,maxRequestsTotal:20,maxOutputTokens:50};
  const a=await f.issue('demo:echo',policy);
  const b=await f.issue('studio:echo');
  assert.deepEqual(a.client.policy,policy);
  assert.deepEqual(a.client.usage,{accepted:0,active:0,requestsInWindow:0,remainingTotal:20});
  assert.deepEqual(b.client.policy,{label:null,maxConcurrent:2,maxRequestsPerMinute:60,maxRequestsTotal:null,maxOutputTokens:null});
  const listed=await f.clients();
  assert.deepEqual(listed,[a.client,b.client]);
  const publicMetadata=JSON.stringify(listed);
  assert.ok(!publicMetadata.includes(a.key)&&!publicMetadata.includes(b.key));
  assert.doesNotMatch(publicMetadata,/"(?:hash|key|recent|deadline)"\s*:/);
  assert.deepEqual(Object.keys(listed[0]!.usage),['accepted','active','requestsInWindow','remainingTotal']);
  await error(await f.call('/api/clients',a.key),403,'admin_required');
});

test('scoped local output cap applies to Chat and Responses; over-cap and scope failures are not admitted',async t=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const a=await f.issue('demo:echo',{maxOutputTokens:5,maxRequestsTotal:4});
  await error(await f.chat(a.key,'studio:echo'),403,'model_scope_denied');
  await error(await f.responses(a.key,'studio:echo'),403,'model_scope_denied');
  await error(await f.chat(a.key,'demo:echo',{max_tokens:6}),400,'client_output_limit');
  await error(await f.responses(a.key,'demo:echo',{max_output_tokens:6}),400,'client_output_limit');
  await error(await f.chat(a.key,'demo:echo',{tools:[{type:'function'}]}),400,'unsupported_or_invalid_parameter');
  await error(await f.chat('not-a-valid-key'),401,'invalid_api_key');
  const models=await f.call('/v1/models',a.key);assert.equal(models.status,200);
  assert.deepEqual((await models.json()).data.map((m:{id:string})=>m.id),['demo:echo']);
  assert.deepEqual((await f.info(a.client.id)).usage,{accepted:0,active:0,requestsInWindow:0,remainingTotal:4});
  const chat=await f.chat(a.key);assert.equal(chat.status,200);
  assert.equal(chat.headers.get('x-localagentkit-client-output-limit'),'5');
  const answer=await chat.json();
  assert.equal(answer.choices[0].finish_reason,'length');
  assert.equal(Buffer.byteLength(answer.choices[0].message.content),5);
  const resp=await f.responses(a.key);assert.equal(resp.status,200);
  assert.equal(resp.headers.get('x-localagentkit-client-output-limit'),'5');
  const response=await resp.json();
  assert.equal(response.status,'incomplete');
  assert.equal(response.incomplete_details.reason,'max_output_tokens');
  assert.equal(response.max_output_tokens,5);
  assert.equal(Buffer.byteLength(response.output[0].content[0].text),5);
  const explicit=await f.chat(a.key,'demo:echo',{max_tokens:2,stream:true});assert.equal(explicit.status,200);
  const stream=await explicit.text();
  assert.match(stream,/"finish_reason":"length"/);
  assert.match(stream,/\[DONE\]/);
  const text=stream.split('\n\n').filter(x=>x.startsWith('data: {')).map(x=>JSON.parse(x.slice(6))).map(x=>x.choices?.[0]?.delta?.content??'').join('');
  assert.equal(Buffer.byteLength(text),2);
  const streamResp=await f.responses(a.key,'demo:echo',{stream:true});assert.equal(streamResp.status,200);
  const events=await streamResp.text();
  assert.match(events,/event: response.incomplete/);
  assert.doesNotMatch(events,/event: response.completed/);
  const rows=events.trim().split('\n\n').map(frame=>JSON.parse(frame.split('\n').find(line=>line.startsWith('data: '))!.slice(6)));
  const output=rows.filter(row=>row.type==='response.output_text.delta').map(row=>row.delta).join('');
  assert.equal(Buffer.byteLength(output),5);
  assert.deepEqual((await f.inactive(a.client.id)).usage,{accepted:4,active:0,requestsInWindow:4,remainingTotal:0});
});

test('Chat and Responses share per-key rate and total budgets, and independent keys do not interfere',async t=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const rate=await f.issue('demo:echo',{maxRequestsPerMinute:1,maxRequestsTotal:10});
  const budget=await f.issue('demo:echo',{maxRequestsPerMinute:10,maxRequestsTotal:1});
  const first=await f.chat(rate.key);assert.equal(first.status,200);await first.json();
  await f.inactive(rate.client.id);
  await error(await f.responses(rate.key),429,'client_rate_limit');
  assert.deepEqual((await f.info(rate.client.id)).usage,{accepted:1,active:0,requestsInWindow:1,remainingTotal:9});
  const second=await f.responses(budget.key);assert.equal(second.status,200);await second.json();
  await f.inactive(budget.client.id);
  await error(await f.chat(budget.key),429,'client_budget_exhausted');
  assert.deepEqual((await f.info(budget.client.id)).usage,{accepted:1,active:0,requestsInWindow:1,remainingTotal:0});
  // Read-only discovery and admin responses do not spend a client attempt.
  const catalog=await f.call('/v1/models',rate.key);assert.equal(catalog.status,200);await catalog.json();
  await f.clients();
  assert.equal((await f.info(rate.client.id)).usage.accepted,1);
});

test('admitted generation failure consumes total budget and releases concurrent slot',async t=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const a=await f.issue('demo:empty',{maxConcurrent:1,maxRequestsTotal:1});
  await error(await f.chat(a.key,'demo:empty'),502,'empty_output');
  assert.deepEqual((await f.inactive(a.client.id)).usage,{accepted:1,active:0,requestsInWindow:1,remainingTotal:0});
  await error(await f.responses(a.key,'demo:empty'),429,'client_budget_exhausted');
  assert.equal((await f.info(a.client.id)).usage.accepted,1);
});

test('per-client concurrency is cross-endpoint; revocation cancels only that client and keeps admitted count until removal',{timeout:5000},async t=>{
  let unblock!:()=>void;
  const gate=new Promise<void>(r=>{unblock=r;});
  let cancelled=0,finished=0;
  const adapter:AgentAdapter={
    id:'fixture',simulated:true,
    async discover(){return{id:'fixture',name:'Fixture',status:'ready',simulated:true,models:[{id:'fixture:one',name:'One',agentId:'fixture',simulated:true,multiplier:null}]};},
    async *generate(_,signal){
      try{
        yield 'first';
        await new Promise<void>((resolve,reject)=>{
          const stop=()=>{signal.removeEventListener('abort',stop);reject(signal.reason);};
          signal.addEventListener('abort',stop,{once:true});
          void gate.then(()=>{signal.removeEventListener('abort',stop);resolve();});
          if(signal.aborted)stop();
        });
        signal.throwIfAborted();
        yield 'second';
        finished++;
      }finally{if(signal.aborted)cancelled++;}
    },
  };
  const f=await fixture({registry:new AgentRegistry([adapter]),maxConcurrent:4});t.after(async()=>{unblock();await f.gateway.close();});
  const a=await f.issue('fixture:one',{maxConcurrent:1,maxRequestsTotal:5});
  const b=await f.issue('fixture:one',{maxConcurrent:1,maxRequestsTotal:5});
  const ra=await f.chat(a.key,'fixture:one',{stream:true});assert.equal(ra.status,200);
  assert.equal((await f.info(a.client.id)).usage.active,1);
  await error(await f.responses(a.key,'fixture:one'),429,'client_concurrency_limit');
  assert.deepEqual((await f.info(a.client.id)).usage,{accepted:1,active:1,requestsInWindow:1,remainingTotal:4});
  const rb=await f.responses(b.key,'fixture:one',{stream:true});assert.equal(rb.status,200);
  assert.equal((await f.info(b.client.id)).usage.active,1);
  const revoked=await f.call('/api/clients/'+a.client.id,f.gateway.key,'DELETE');assert.equal(revoked.status,200);await revoked.json();
  const before=await ra.text();
  assert.match(before,/client_key_revoked/);assert.doesNotMatch(before,/\[DONE\]/);
  assert.ok(!(await f.clients()).some(row=>row.id===a.client.id));
  await error(await f.chat(a.key,'fixture:one'),401,'invalid_api_key');
  assert.equal((await f.info(b.client.id)).usage.active,1);
  unblock();
  const after=await rb.text();
  assert.match(after,/event: response.completed/);assert.match(after,/second/);
  assert.deepEqual((await f.inactive(b.client.id)).usage,{accepted:1,active:0,requestsInWindow:1,remainingTotal:4});
  assert.equal(cancelled,1);assert.equal(finished,1);
});

