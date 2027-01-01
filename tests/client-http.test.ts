import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {createGateway} from '../src/http/server.ts';
import {AgentRegistry,type AgentAdapter} from '../src/core/index.ts';
async function testGateway(options:Parameters<typeof createGateway>[0]={}){
  const app=createGateway({port:0,...options});
  const port=await app.start(),url='http://127.0.0.1:'+port;
  function call(path:string,key=app.key,method='GET',body?:object){
    return fetch(url+path,{method,headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  }
  async function issue(modelId:string,ttlSeconds=86400){
    const r=await call('/api/clients',app.key,'POST',{modelId,ttlSeconds});
    assert.equal(r.status,201);return r.json();
  }
  const prompt=(model:string,stream=false)=>({model,messages:[{role:'user',content:'test only'}],stream});
  return {app,call,issue,prompt};
}

test('per-application keys reveal secret once, list and invoke only exact scope; admin-only management',async(t)=>{
  const g=await testGateway();t.after(()=>g.app.close());
  const a=await g.issue('demo:echo'),b=await g.issue('studio:echo');
  assert.match(a.key,/^lak_client_/);assert.notEqual(a.key,b.key);
  const list=await (await g.call('/api/clients')).json();
  assert.deepEqual(list.clients.map((c:any)=>c.modelId).sort(),['demo:echo','studio:echo']);
  assert.ok(!JSON.stringify(list).includes(a.key));assert.ok(!JSON.stringify(list).includes(b.key));
  const models=await (await g.call('/v1/models',a.key)).json();assert.deepEqual(models.data.map((m:any)=>m.id),['demo:echo']);
  const denied=await g.call('/v1/chat/completions',a.key,'POST',g.prompt('studio:echo'));
  assert.equal(denied.status,403);assert.equal((await denied.json()).error.code,'model_scope_denied');
  const realDenied=await g.call('/v1/chat/completions',a.key,'POST',g.prompt('ollama:other:latest'));
  assert.equal(realDenied.status,403);assert.equal((await realDenied.json()).error.code,'model_scope_denied');
  assert.equal((await g.call('/v1/chat/completions',a.key,'POST',g.prompt('demo:echo'))).status,200);
  assert.equal((await g.call('/api/status',a.key)).status,403);
  assert.equal((await g.call('/api/clients',a.key)).status,403);
  assert.equal((await g.call('/api/clients',a.key,'POST',{modelId:'demo:echo'})).status,403);
  assert.equal((await g.call('/api/clients/'+b.client.id,a.key,'DELETE')).status,403);
  assert.equal((await g.call('/api/clients/'+a.client.id,g.app.key,'DELETE')).status,200);
  assert.equal((await g.call('/v1/models',a.key)).status,401);
  assert.equal((await g.call('/v1/models',b.key)).status,200);
  assert.equal((await g.call('/api/clients/'+a.client.id,g.app.key,'DELETE')).status,404);
});
test('cannot mint keys for blocked providers or invalid lifetime',async(t)=>{
  const g=await testGateway();t.after(()=>g.app.close());
  for(const id of ['workbuddy:fake','codex:fake','opencode:fake','ollama:fake:latest']){
    const r=await g.call('/api/clients',g.app.key,'POST',{modelId:id});assert.equal(r.status,503);
  }
  for(const body of [{modelId:'demo:echo',ttlSeconds:1},{modelId:'demo:echo',ttlSeconds:'86400'},{modelId:'demo:echo',secret:'synthetic'}]){
    assert.equal((await g.call('/api/clients',g.app.key,'POST',body)).status,400);
  }
  assert.deepEqual((await (await g.call('/api/clients')).json()).clients,[]);
});
test('revocation cancels in-flight scoped stream and does not cancel another key',async(t)=>{
  let cancelled=0;
  const adapter:AgentAdapter={id:'test',simulated:true,async discover(){return{id:'test',name:'Test',status:'ready',simulated:true,models:[{id:'test:example',agentId:'test',name:'Example',simulated:true,multiplier:null}]};},async *generate(_,signal){
    try{yield 'first';await sleep(300,undefined,{signal});yield 'second';}finally{if(signal.aborted)cancelled++;}
  }};
  const g=await testGateway({registry:new AgentRegistry([adapter])});t.after(()=>g.app.close());
  const a=await g.issue('test:example'),b=await g.issue('test:example');
  const reqA=await g.call('/v1/chat/completions',a.key,'POST',g.prompt('test:example',true));
  const reqB=await g.call('/v1/chat/completions',b.key,'POST',g.prompt('test:example',true));
  assert.equal(reqA.status,200);assert.equal(reqB.status,200);
  await g.call('/api/clients/'+a.client.id,g.app.key,'DELETE');
  const [sa,sb]=await Promise.all([reqA.text(),reqB.text()]);
  assert.match(sa,/client_key_revoked/);assert.doesNotMatch(sa,/\[DONE\]/);assert.match(sb,/second/);assert.match(sb,/\[DONE\]/);
  assert.equal(cancelled,1);
  assert.equal((await g.call('/v1/chat/completions',a.key,'POST',g.prompt('test:example'))).status,401);
});
test('optional explicit loopback browser allowlist is restricted to model-scoped keys, never admin endpoints',async(t)=>{
  const origin='http://localhost:5173';
  const g=await testGateway({clientOrigins:[origin]});t.after(()=>g.app.close());
  const a=await g.issue('demo:echo'),port=(g.app.server.address() as {port:number}).port,url='http://127.0.0.1:'+port;
  const pre=await fetch(url+'/v1/chat/completions',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type','Sec-Fetch-Site':'cross-site'}});
  assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);assert.equal(pre.headers.get('access-control-allow-credentials'),null);
  const headers={Origin:origin,Authorization:'Bearer '+a.key,'Content-Type':'application/json','Sec-Fetch-Site':'cross-site'};
  const r=await fetch(url+'/v1/chat/completions',{method:'POST',headers,body:JSON.stringify(g.prompt('demo:echo'))});assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);
  const master=await fetch(url+'/v1/models',{headers:{...headers,Authorization:'Bearer '+g.app.key}});assert.equal(master.status,403);assert.equal((await master.json()).error.code,'client_key_required');
  assert.equal((await fetch(url+'/api/status',{headers})).status,403);
  assert.equal((await fetch(url+'/api/clients',{headers:{...headers,Authorization:'Bearer '+g.app.key}})).status,403);
  const evil=await fetch(url+'/v1/models',{headers:{...headers,Origin:'http://evil.invalid:5173'}});assert.equal(evil.status,403);assert.equal(evil.headers.get('access-control-allow-origin'),null);
  const pna=await fetch(url+'/v1/models',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET','Access-Control-Request-Private-Network':'true'}});assert.equal(pna.status,403);
  const extra=await fetch(url+'/v1/models',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,x-arbitrary'}});assert.equal(extra.status,403);
});
test('model retrieve endpoint observes same exact application-key scope',async(t)=>{
  const g=await testGateway();t.after(()=>g.app.close());
  const issued=await g.issue('studio:echo');
  const allowed=await g.call('/v1/models/'+encodeURIComponent('studio:echo'),issued.key);
  assert.equal(allowed.status,200);assert.equal((await allowed.json()).id,'studio:echo');
  assert.equal((await g.call('/v1/models/'+encodeURIComponent('demo:echo'),issued.key)).status,403);
  assert.equal((await g.call('/v1/models/'+encodeURIComponent('demo:does-not-exist'))).status,404);
  assert.equal((await g.call('/v1/models/'+encodeURIComponent('claude-code:account-model'))).status,503);
});
