import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { request } from 'node:http';
import { createGateway } from '../src/http/server.ts';
import { AgentRegistry, type AgentAdapter } from '../src/core/index.ts';
const payload=(model='demo:echo',stream=false)=>({model,messages:[{role:'user',content:'你好 LocalAgentKit'}],stream});

async function fixture(options: Parameters<typeof createGateway>[0] = {}) {
  const gateway=createGateway({port:0,...options});
  const port=await gateway.start();
  const root='http://127.0.0.1:'+port;
  const key=gateway.key;
  const headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'};
  const get=(path:string,extra:Record<string,string>={})=>fetch(root+path,{headers:{...headers,...extra}});
  const post=(body:unknown,extra:Record<string,string>={},signal?:AbortSignal)=>fetch(root+'/v1/chat/completions',{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body),signal});
  return {gateway,root,key,port,headers,get,post};
}
const errorCode=async(res:Response)=>(await res.json()).error.code;
test('loopback, generated key, model catalog, source routing and text completion',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  assert.match(f.key,/^lak_[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(f.gateway.server.address(),{address:'127.0.0.1',family:'IPv4',port:f.port});
  const status=await (await f.get('/api/status')).json();
  assert.equal(status.simulatedOnly,true);
  assert.equal(status.baseUrl,f.root+'/v1');
  assert.ok(status.agents.flatMap((a:any)=>a.models).filter((m:any)=>m.name==='Echo').length===2);
  const catalog=await (await f.get('/v1/models')).json();
  assert.deepEqual(catalog.data.map((m:any)=>m.id).sort(),['demo:delay','demo:echo','demo:empty','studio:echo']);
  const result=await (await f.post(payload('studio:echo'))).json();
  assert.equal(result.object,'chat.completion');assert.equal(result.model,'studio:echo');
  assert.equal(result.choices[0].message.content,'[Demo: studio] Echo: 你好 LocalAgentKit');
  assert.equal(result.choices[0].finish_reason,'stop');
  assert.equal('usage' in result,false);
});
test('SSE reconstructs identical text, role, stop and DONE',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const r=await f.post(payload('demo:echo',true));
  assert.equal(r.status,200);assert.match(r.headers.get('content-type')!,/^text\/event-stream/);
  const lines=(await r.text()).trim().split('\n\n').map(s=>s.replace(/^data: /,''));
  assert.equal(lines.pop(),'[DONE]');
  const chunks=lines.map(l=>JSON.parse(l));
  assert.equal(chunks[0].choices[0].delta.role,'assistant');assert.equal(chunks.at(-1).choices[0].finish_reason,'stop');
  assert.equal(chunks.map(c=>c.choices[0].delta.content??'').join(''),'[Demo: demo] Echo: 你好 LocalAgentKit');
  assert.equal(new Set(chunks.map(c=>c.id)).size,1);
});
test('auth, cross-origin, cross-site, and DNS rebinding guards',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  assert.equal((await fetch(f.root+'/v1/models')).status,401);
  assert.equal(await errorCode(await f.get('/api/status',{Authorization:'Bearer wrong'})),'invalid_api_key');
  assert.equal(await errorCode(await f.get('/v1/models',{Origin:'https://example.org'})),'invalid_origin');
  assert.equal(await errorCode(await f.get('/v1/models',{Origin:'null'})),'invalid_origin');
  assert.equal(await errorCode(await f.get('/v1/models',{'Sec-Fetch-Site':'cross-site'})),'invalid_origin');
  const good=await f.get('/v1/models',{Origin:f.root});
  assert.equal(good.status,200);assert.equal(good.headers.get('access-control-allow-origin'),null);
  const hostStatus=await new Promise<number>((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:f.port,path:'/v1/models',headers:{Host:'evil.example:'+f.port,Authorization:'Bearer '+f.key}},res=>{res.resume();resolve(res.statusCode!);});
    req.on('error',reject);req.end();
  });
  assert.equal(hostStatus,403);
  const preflight=await fetch(f.root+'/v1/models',{method:'OPTIONS',headers:{Origin:'https://example.org'}});
  assert.equal(preflight.status,403);assert.equal(preflight.headers.get('access-control-allow-origin'),null);
});
test('validation and unsupported features return OpenAI-shaped errors',async(t)=>{
  const f=await fixture({maxBodyBytes:1024});t.after(()=>f.gateway.close());
  for(const body of [
    {...payload(),tools:[]},{...payload(),response_format:{type:'json_object'}},{...payload(),messages:[{role:'user',content:[{type:'image_url'}]}]},
    {...payload(),messages:[{role:'tool',content:'x'}]},{...payload(),messages:[{role:'user',content:' '}]},{...payload(),stream:'yes'}
  ]) {
    const r=await f.post(body);assert.equal(r.status,400);assert.ok((await r.json()).error.param);
  }
  assert.equal((await f.post(payload('demo:missing'))).status,404);
  assert.equal((await f.post({...payload(),messages:[{role:'user',content:'x'.repeat(2000)}]})).status,413);
  const malformed=await fetch(f.root+'/v1/chat/completions',{method:'POST',headers:f.headers,body:'{'});
  assert.equal(await errorCode(malformed),'invalid_json');
  assert.equal((await f.post(payload(),{'Content-Type':'text/plain'})).status,415);
});
test('empty output and idle timeout are failures before SSE headers',async(t)=>{
  const f=await fixture({idleTimeoutMs:100,totalTimeoutMs:500});t.after(()=>f.gateway.close());
  for(const stream of [false,true]){
    const empty=await f.post(payload('demo:empty',stream));assert.equal(empty.status,502);assert.equal(await errorCode(empty),'empty_output');
    const delayed=await f.post(payload('demo:delay',stream));assert.equal(delayed.status,504);assert.equal(await errorCode(delayed),'idle_timeout');
  }
  assert.equal((await f.post(payload())).status,200);
});
function customAdapter(fn:AgentAdapter['generate'],simulated=true):AgentAdapter {
  return {id:'test',async discover(){return{id:'test',name:'Test',status:'ready',simulated,models:[{id:'test:example',agentId:'test',name:'Test',simulated,multiplier:null}]};},generate:fn};
}
test('total timeout after SSE begins sends error, no fake success',async(t)=>{
  const adapter=customAdapter(async function*(_,signal){yield 'first';await sleep(1_000,undefined,{signal});yield 'second';});
  const f=await fixture({registry:new AgentRegistry([adapter]),totalTimeoutMs:90,idleTimeoutMs:500});t.after(()=>f.gateway.close());
  const r=await f.post(payload('test:example',true));assert.equal(r.status,200);
  const s=await r.text();assert.match(s,/first/);assert.match(s,/total_timeout/);assert.doesNotMatch(s,/\[DONE\]/);assert.doesNotMatch(s,/"finish_reason":"stop"/);
});
test('disconnect aborts adapter, slot becomes available, no fallback',async(t)=>{
  let stopped=false, started=false;
  const adapter=customAdapter(async function*(_,signal){
    started=true;try {yield 'first';await sleep(10000,undefined,{signal});yield 'late';}finally {stopped=signal.aborted;}
  });
  const f=await fixture({registry:new AgentRegistry([adapter]),maxConcurrent:1});t.after(()=>f.gateway.close());
  const ctl=new AbortController();
  const response=await f.post(payload('test:example',true),{},ctl.signal);assert.equal(response.status,200);assert.ok(started);
  const busy=await f.post(payload('test:example',true));assert.equal(busy.status,429);
  ctl.abort();
  for(let i=0;i<60&&!stopped;i++)await sleep(15);
  assert.ok(stopped,'adapter must receive disconnect cancellation');
  const ctl2=new AbortController();
  const next=await f.post(payload('test:example',true),{},ctl2.signal);assert.equal(next.status,200);ctl2.abort();
});
test('real adapters excluded from model list and cannot generate',async(t)=>{
  let called=false;const adapter=customAdapter(async function*(){called=true;yield 'real';},false);
  const f=await fixture({registry:new AgentRegistry([adapter])});t.after(()=>f.gateway.close());
  assert.deepEqual((await (await f.get('/v1/models')).json()).data,[]);
  const r=await f.post(payload('test:example'));assert.equal(r.status,503);assert.equal(await errorCode(r),'agent_unavailable');assert.equal(called,false);
});
test('static dashboard safe headers and no arbitrary filesystem paths',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  // Static assets may be authored separately; check after integration.
  const r=await fetch(f.root+'/');
  assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy')!,/frame-ancestors 'none'/);
  assert.equal((await fetch(f.root+'/HANDOFF.md')).status,404);
  assert.equal((await fetch(f.root+'/src/main.ts')).status,404);
});

test('chunked body limit rejects uploads without Content-Length',async(t)=>{
  const f=await fixture({maxBodyBytes:1024});t.after(()=>f.gateway.close());
  const result=await new Promise<{status:number;body:string}>((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:f.port,path:'/v1/chat/completions',method:'POST',headers:f.headers},res=>{
      let body='';res.setEncoding('utf8');res.on('data',p=>body+=p);res.on('end',()=>resolve({status:res.statusCode!,body}));
    });req.on('error',reject);req.write('x'.repeat(600));req.end('y'.repeat(600));
  });
  assert.equal(result.status,413);assert.equal(JSON.parse(result.body).error.code,'request_too_large');
  assert.equal((await f.post(payload())).status,200);
});
test('client disconnect before first output reaches a waiting adapter',async(t)=>{
  let started=false,stopped=false;
  const adapter=customAdapter(async function*(_,signal){
    started=true;try{await sleep(10000,undefined,{signal});yield 'late';}finally{stopped=signal.aborted;}
  });
  const f=await fixture({registry:new AgentRegistry([adapter]),maxConcurrent:1});t.after(()=>f.gateway.close());
  const ctl=new AbortController();
  const pending=f.post(payload('test:example'),{},ctl.signal).catch(e=>e);
  for(let i=0;i<60&&!started;i++)await sleep(15);
  assert.ok(started);ctl.abort();const err=await pending;assert.equal(err.name,'AbortError');
  for(let i=0;i<60&&!stopped;i++)await sleep(15);
  assert.ok(stopped);
});
test('generation failure after partial data is a single error without stop, and the key does not leak',async(t)=>{
  const adapter=customAdapter(async function*(){yield 'prefix';throw new Error('synthetic private exception data');});
  const f=await fixture({registry:new AgentRegistry([adapter])});t.after(()=>f.gateway.close());
  const r=await f.post(payload('test:example',true));assert.equal(r.status,200);
  const s=await r.text();assert.match(s,/prefix/);assert.match(s,/internal_error/);
  assert.doesNotMatch(s,/synthetic private exception data|\[DONE\]|"finish_reason":"stop"/);assert.ok(!s.includes(f.key));
});
test('compatible SDK fields, simulated UTF-8 byte limit and no fabricated usage',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const status=await (await f.get('/api/status')).json();
  assert.equal(status.localInferenceEnabled,false);
  const candidates=status.agents.filter((a:any)=>!a.simulated);
  const candidateIds=candidates.map((a:any)=>a.id);
  for(const id of ['codex','ollama','opencode','workbuddy','claude-code','gemini-cli','github-copilot','llamacpp','lmstudio'])assert.ok(candidateIds.includes(id));
  assert.equal(new Set(candidateIds).size,candidateIds.length);
  assert.deepEqual(status.localInferenceProviders,[]);
  assert.ok(candidates.every((a:any)=>a.policy.state==='blocked'&&a.models.length===0&&a.authStatus==='unknown'));
  const r=await f.post({...payload(),temperature:0.7,top_p:0.9,frequency_penalty:0,presence_penalty:0,max_tokens:12,n:1});
  assert.equal(r.status,200);assert.equal(r.headers.get('x-localagentkit-output-limit'),'preview-utf8-bytes');assert.equal(r.headers.get('x-localagentkit-mode'),'simulated');
  const result=await r.json();assert.equal(Buffer.byteLength(result.choices[0].message.content),12);
  assert.equal(result.choices[0].finish_reason,'length');assert.equal('usage' in result,false);
  const sr=await f.post({...payload('demo:echo',true),max_completion_tokens:20,stream_options:{include_usage:true}});
  const lines=(await sr.text()).trim().split('\n\n').map(s=>s.replace(/^data: /,''));
  assert.equal(lines.pop(),'[DONE]');const chunks=lines.map(JSON.parse as (s:string)=>any);
  assert.equal(chunks.at(-1).usage,null);assert.deepEqual(chunks.at(-1).choices,[]);
  assert.equal(chunks.at(-2).choices[0].finish_reason,'length');assert.ok(chunks.every(c=>c.usage===null));
});
test('multibyte first output constrained by tiny simulated byte budget finishes length, not malformed text',async(t)=>{
  const adapter=customAdapter(async function*(){yield '你好';});
  const f=await fixture({registry:new AgentRegistry([adapter])});t.after(()=>f.gateway.close());
  const r=await f.post({...payload('test:example'),max_tokens:1});assert.equal(r.status,200);
  const data=await r.json();assert.equal(data.choices[0].message.content,'');assert.equal(data.choices[0].finish_reason,'length');
});
test('runtime diagnostics are in-memory aggregate counts, not message or credit logs',async(t)=>{
  const f=await fixture();t.after(()=>f.gateway.close());
  const initial=(await (await f.get('/api/status')).json()).runtime;
  assert.equal(initial.version,'0.5.0-alpha.1');assert.equal(initial.requests.accepted,0);
  assert.equal((await f.post(payload())).status,200);
  assert.equal((await f.post(payload('demo:empty'))).status,502);
  const status=await (await f.get('/api/status')).json();
  assert.equal(status.runtime.requests.accepted,2);
  assert.equal(status.runtime.requests.succeeded,1);assert.equal(status.runtime.requests.failed,1);
  assert.equal(status.runtime.requests.active,0);assert.equal(status.runtime.requests.cancelled,0);
  assert.ok(!JSON.stringify(status.runtime).includes('你好'));assert.ok(!JSON.stringify(status.runtime).includes(f.key));
});
