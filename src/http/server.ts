import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AgentRegistry, createDemoAdapters, createDiscoveryAdapters, isLocalInferenceProviderId, type AgentAdapter, type AgentModel, type GenerationInput, type GenerationResult } from '../core/index.ts';
import { ChatRequestError, parseChatRequest, fitUtf8Prefix } from './chat-request.ts';
import { parseResponsesRequest } from './responses-request.ts';
import { ResponsesOutput, createResponseObject, formatResponseEvent, type ResponsesEvent, type ResponsesOutputOptions } from './responses-output.ts';
import { MetadataGate, MetadataGateError, withMetadataReauthentication } from './metadata-gate.ts';
import { VERSION } from '../version.ts';
import { parseClientOrigins } from '../config.ts';
import { ClientKeyStore, ClientKeyError, parsePolicy, type ClientKeyPolicyInput, type ClientKeyInfo } from './client-keys.ts';

export const defaults = { port: 8318, idleTimeoutMs: 30_000, totalTimeoutMs: 120_000, maxConcurrent: 4, maxBodyBytes: 256 * 1024, maxOutputChars: 64 * 1024 };
type Limits = Omit<typeof defaults, 'port'>;
type Options = Partial<Limits> & { port?: number; key?: string; registry?: AgentRegistry; localInferenceAdapter?: AgentAdapter;localInferenceAdapters?:readonly AgentAdapter[];clientOrigins?:readonly string[] };
type AuthContext={kind:'admin'}|{kind:'client';info:ClientKeyInfo};

class ApiError extends Error {
  status: number; code: string; param: string | null;
  constructor(status: number, code: string, message: string, param: string | null = null) {
    super(message); this.status = status; this.code = code; this.param = param;
  }
}

const securityHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const staticFiles: Record<string, [string, string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
};

function errorPayload(e: ApiError) {
  return { error: { message: e.message, type: e.status >= 500 ? 'server_error' : e.status === 401 ? 'authentication_error' : e.status === 429 ? 'rate_limit_error' : 'invalid_request_error', param: e.param, code: e.code } };
}
function normalize(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if(e instanceof MetadataGateError)return new ApiError(429,e.code,e.message);
  if(e instanceof ChatRequestError)return new ApiError(e.status,e.code,e.message,e.param);
  if(e instanceof ClientKeyError)return new ApiError(['key_limit','client_concurrency_limit','client_rate_limit','client_budget_exhausted'].includes(e.code)?429:e.code==='client_key_expired'?401:400,e.code,e.message,e.code==='invalid_ttl'?'ttlSeconds':e.code==='invalid_model_id'?'modelId':e.code==='invalid_policy'?'policy':null);
  const code = typeof e === 'object' && e !== null && 'code' in e ? e.code : '';
  if (code === 'model_not_found' || code === 'invalid_model_id') return new ApiError(404,'model_not_found','Model ID not found. Select an exact ID from /v1/models.','model');
  if (code === 'local_inference_unavailable' || code === 'ollama_unavailable') return new ApiError(503,'local_inference_unavailable','Local-runtime verification failed. No request was rerouted.','model');
  if (code === 'agent_unavailable') return new ApiError(503,'agent_unavailable','The selected agent is unavailable. No other account or model was tried.','model');
  return new ApiError(500,'internal_error','Local generation failed. No other account or model was tried.');
}
function json(res: ServerResponse, status: number, payload: unknown) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}
function validKey(given: string | undefined, expected: string) {
  if (!given || !given.startsWith('Bearer ')) return false;
  const actual = Buffer.from(given.slice(7)), target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}
function unauthorized(): ApiError { return new ApiError(401,'invalid_api_key','Provide the local access key as Authorization: Bearer <key>.'); }
function failParam(param: string, message: string): never { throw new ApiError(400,'unsupported_or_invalid_parameter',message,param); }

async function readBody(req: IncomingMessage, limit: number, signal:AbortSignal): Promise<unknown> {
  if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new ApiError(415,'unsupported_media_type','Use Content-Type: application/json.');
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > limit) throw new ApiError(413,'request_too_large','Request body exceeds the local limit.');
  return new Promise((resolve,reject) => {
    let size = 0; const parts: Buffer[] = [];
    const timer=setTimeout(()=>{cleanup();req.resume();reject(new ApiError(408,'body_timeout','Request body was not received within the upload time limit.'));},15_000);
    timer.unref();
    function cleanup(){ clearTimeout(timer); signal.removeEventListener('abort',onSignal); req.off('data',onData); req.off('end',onEnd); req.off('error',onError); req.off('aborted',onAbort); }
    function onSignal(){cleanup();req.resume();reject(signal.reason);}
    function onData(chunk: Buffer) {
      size += chunk.length;
      if (size > limit) {
        cleanup(); req.resume(); reject(new ApiError(413,'request_too_large','Request body exceeds the local limit.')); return;
      }
      parts.push(chunk);
    }
    function onEnd() { cleanup(); try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { reject(new ApiError(400,'invalid_json','Request body is not valid JSON.')); } }
    function onError() { cleanup(); reject(new ApiError(400,'invalid_request','Request body could not be read.')); }
    function onAbort() { cleanup(); reject(new ApiError(499,'client_disconnected','Client disconnected.')); }
    req.on('data',onData); req.once('end',onEnd); req.once('error',onError); req.once('aborted',onAbort);
    signal.addEventListener('abort',onSignal,{once:true});if(signal.aborted)onSignal();
  });
}
function abortRace<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) { void p.catch(()=>{}); return Promise.reject(signal.reason); }
  return new Promise((resolve,reject)=>{
    const stop = () => reject(signal.reason);
    signal.addEventListener('abort',stop,{once:true});
    p.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
  });
}
async function writeFrame(res:ServerResponse,frame:string,signal:AbortSignal) {
  if(signal.aborted)throw signal.reason;
  if (!res.write(frame)) {
    await new Promise<void>((resolve,reject)=>{
      const done = ()=>{cleanup();resolve();}; const stopped=()=>{cleanup();reject(signal.reason);};
      const cleanup=()=>{res.off('drain',done);signal.removeEventListener('abort',stopped);};
      res.once('drain',done);signal.addEventListener('abort',stopped,{once:true});
      if(signal.aborted) stopped();
    });
  }
}
function writeSse(res:ServerResponse,data:object|string,signal:AbortSignal){
  const value=typeof data==='string'?data:JSON.stringify(data);
  return writeFrame(res,'data: '+value+'\n\n',signal);
}
export function createGateway(options: Options = {}) {
  const permittedOrigins=new Set(parseClientOrigins(options.clientOrigins));
  const specified=[...(options.localInferenceAdapters??[]),...(options.localInferenceAdapter?[options.localInferenceAdapter]:[])];
  const localAdapters=new Map<string,AgentAdapter>();
  for(const adapter of specified){
    if(!isLocalInferenceProviderId(adapter.id)||adapter.simulated!==false)throw new Error('Only reviewed, explicitly configured local-runtime adapters are supported.');
    if(localAdapters.has(adapter.id)&&localAdapters.get(adapter.id)!==adapter)throw new Error('Duplicate local-runtime adapter identity.');
    localAdapters.set(adapter.id,adapter);
  }
  const localInferenceProviders=[...localAdapters.keys()];
  const localInferenceEnabled=localAdapters.size>0;
  const registry = options.registry ?? new AgentRegistry([
    ...createDemoAdapters(),...createDiscoveryAdapters().filter(a=>!localAdapters.has(a.id)),
    ...localAdapters.values()
  ],localInferenceEnabled?{localInferenceAdapters:[...localAdapters.values()],discoveryTimeoutMs:10_000}:{});
  // Discovery metadata may be reused by concurrent status/list requests only.
  // resolve() and real generate() perform independent gate checks.
  const serviceStop=new AbortController();
  const metadata=new MetadataGate((id,signal)=>registry.resolve(id,signal),{signal:serviceStop.signal,maxInFlight:4,maxWaiters:32});
  let closed=false;
  let discoveryInFlight:ReturnType<AgentRegistry['discover']>|undefined;
  const discover=()=>{
    if(discoveryInFlight)return discoveryInFlight;
    const task=registry.discover(serviceStop.signal);discoveryInFlight=task;
    const clear=()=>{if(discoveryInFlight===task)discoveryInFlight=undefined;};
    void task.then(clear,clear);return task;
  };
  const key = options.key ?? 'lak_' + randomBytes(32).toString('base64url');
  if (key.length < 24) throw new Error('Local access key must be at least 24 characters.');
  const limits: Limits = {
    idleTimeoutMs: options.idleTimeoutMs ?? defaults.idleTimeoutMs,
    totalTimeoutMs: options.totalTimeoutMs ?? defaults.totalTimeoutMs,
    maxConcurrent: options.maxConcurrent ?? defaults.maxConcurrent,
    maxBodyBytes: options.maxBodyBytes ?? defaults.maxBodyBytes,
    maxOutputChars: options.maxOutputChars ?? defaults.maxOutputChars
  };
  if(Object.values(limits).some(v=>!Number.isSafeInteger(v)||v<=0)) throw new Error('Invalid gateway limits.');
  const port = options.port ?? defaults.port;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port.');
  let active = 0;
  const boot=performance.now();
  // Aggregate, process-scoped diagnostics only; no prompts, model IDs, key,
  // account names, timestamps per request, or provider usage assumptions.
  const counts={accepted:0,succeeded:0,failed:0,cancelled:0,busy:0};
  const runtime=()=>({version:VERSION,uptimeSeconds:Math.floor((performance.now()-boot)/1000),requests:{...counts,active}});
  const activeControllers = new Set<AbortController>();
  const clientStore=new ClientKeyStore();
  const generationByClient=new Map<string,Set<AbortController>>();
  let issuing=0;
  const canUse=(adapter:AgentAdapter,model:AgentModel)=>model.simulated || (
    localAdapters.get(model.agentId)===adapter&&!model.simulated&&adapter.id===model.agentId&&model.id.startsWith(model.agentId+':')
  );
  const authenticate=(header:string|undefined):AuthContext=>{
    if(validKey(header,key))return {kind:'admin'};
    if(header?.startsWith('Bearer ')){
      const info=clientStore.authenticate(header.slice(7));
      if(info)return {kind:'client',info};
    }
    throw unauthorized();
  };
  function rememberClient(id:string,ctl:AbortController) {
    let controllers=generationByClient.get(id);
    if(!controllers){controllers=new Set();generationByClient.set(id,controllers);}
    controllers.add(ctl);
    return ()=>{controllers.delete(ctl);if(!controllers.size)generationByClient.delete(id);};
  }
  async function withDisconnect<T>(res:ServerResponse,fn:(signal:AbortSignal)=>Promise<T>):Promise<T>{
    const ctl=new AbortController();
    const stop=()=>{if(!res.writableEnded)ctl.abort(new ApiError(499,'client_disconnected','Client disconnected.'));};
    res.once('close',stop);if(res.destroyed)stop();
    try{return await fn(ctl.signal);}finally{res.off('close',stop);}
  }

  function recheckMetadataAuth(auth:AuthContext|undefined,header:string|undefined){
    if(auth?.kind!=='client')return;
    const refreshed=authenticate(header);
    if(refreshed.kind!=='client'||refreshed.info.id!==auth.info.id)throw unauthorized();
  }

  async function completion(req: IncomingMessage, res: ServerResponse, auth:AuthContext, api:'chat'|'responses'='chat') {
    if (active >= limits.maxConcurrent){counts.busy++;throw new ApiError(429,'local_busy','All local gateway slots are busy. Retry manually.');}
    active++;counts.accepted++;
    const ctl = new AbortController(); activeControllers.add(ctl); const signal = ctl.signal;
    const unregister=auth.kind==='client'?rememberClient(auth.info.id,ctl):()=>{};
    let expiry:ReturnType<typeof setTimeout>|undefined;
    const assertKeyActive=()=>{
      signal.throwIfAborted();
      if(auth.kind==='client'){
        let remaining:number|null=null;
        try{remaining=clientStore.remainingMs(auth.info.id);}catch{/* fail closed below */}
        if(remaining===null){const error=new ApiError(401,'client_key_expired','Application key is no longer valid.');ctl.abort(error);throw error;}
      }
    };
    const checkExpiry=()=>{
      if(auth.kind!=='client'||signal.aborted)return;
      try{
        const remaining=clientStore.remainingMs(auth.info.id);
        if(remaining===null){ctl.abort(new ApiError(401,'client_key_expired','Application key expired or is unavailable.'));return;}
        // Effective monotonic clock comes from the credential store. Periodic
        // recheck also fails closed after wall-clock jumps or clock failure.
        expiry=setTimeout(checkExpiry,Math.min(remaining,1000));expiry.unref();
      }catch{ctl.abort(new ApiError(401,'client_key_expired','Application key validity cannot be verified.'));}
    };
    const disconnected = () => { if (!res.writableEnded) ctl.abort(new ApiError(499,'client_disconnected','Client disconnected.')); };
    res.once('close',disconnected);
    let iterator: AsyncIterator<string,GenerationResult|void> | undefined;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let total: ReturnType<typeof setTimeout> | undefined;
    let started = false;
    let responseWriter:ResponsesOutput|undefined;
    let releaseClient:()=>void=()=>{};
    try {
      checkExpiry();
      if(signal.aborted)throw signal.reason;
      const body=await readBody(req,limits.maxBodyBytes,signal);
      const input=api==='responses'?parseResponsesRequest(body):parseChatRequest(body);
      if (signal.aborted) throw signal.reason;
      if(auth.kind==='client'&&input.model!==auth.info.modelId)throw new ApiError(403,'model_scope_denied','This application key is restricted to one exact model ID.','model');
      if(auth.kind==='client'){
        const cap=auth.info.policy.maxOutputTokens;
        if(cap!==null){
          if(input.maxOutputBytes!==undefined&&input.maxOutputBytes>cap)throw new ApiError(400,'client_output_limit','Requested output exceeds this application key’s local output limit.',api==='responses'?'max_output_tokens':input.maxTokenParameter??'max_tokens');
          if(input.maxOutputBytes===undefined)input.maxOutputBytes=cap;
          res.setHeader('X-LocalAgentKit-Client-Output-Limit',String(cap));
        }
        releaseClient=clientStore.beginRequest(auth.info.id);
      }
      const startIdle = () => {
        clearTimeout(idle);
        idle = setTimeout(() => ctl.abort(new ApiError(504,'idle_timeout','No model output within the idle time limit.')),limits.idleTimeoutMs);
        idle.unref();
      };
      total = setTimeout(() => ctl.abort(new ApiError(504,'total_timeout','Generation exceeded the total time limit.')),limits.totalTimeoutMs);
      total.unref(); startIdle();
      const {adapter,model} = await abortRace(registry.resolve(input.model,signal),signal);
      const realLocal=!model.simulated && canUse(adapter,model);
      if(!canUse(adapter,model))throw new ApiError(403,'real_agent_disabled','This real account or model is not authorized by LocalAgentKit.','model');
      const parameters:NonNullable<GenerationInput['parameters']> = {};
      if(input.sampling.temperature!==undefined)parameters.temperature=input.sampling.temperature;
      if(input.sampling.top_p!==undefined)parameters.topP=input.sampling.top_p;
      if(input.maxOutputBytes!==undefined)parameters.maxOutputTokens=input.maxOutputBytes;
      if(input.sampling.frequency_penalty!==undefined)parameters.frequencyPenalty=input.sampling.frequency_penalty;
      if(input.sampling.presence_penalty!==undefined)parameters.presencePenalty=input.sampling.presence_penalty;
      if(input.sampling.seed!==undefined)parameters.seed=input.sampling.seed;
      if(realLocal&&parameters.maxOutputTokens!==undefined&&parameters.maxOutputTokens>65536)throw new ApiError(400,'unsupported_or_invalid_parameter','Local model output token budget may not exceed 65536.',api==='responses'?'max_output_tokens':input.maxTokenParameter??'max_tokens');
      if(realLocal&&model.agentId==='mlx'){
        if(parameters.seed!==undefined&&parameters.temperature!==0)throw new ApiError(400,'unsupported_or_invalid_parameter','MLX-LM v2 requires explicit temperature=0 when seed is provided.','seed');
        if(parameters.topP!==undefined&&parameters.topP<=0)throw new ApiError(400,'unsupported_or_invalid_parameter','MLX-LM v2 requires top_p > 0.','top_p');
        if(input.messages.filter(m=>m.role==='system').length>1)throw new ApiError(400,'unsupported_or_invalid_parameter','MLX-LM v2 supports at most one system instruction message.',api==='responses'?'input':'messages');
      }
      res.setHeader('X-LocalAgentKit-Mode',realLocal?'local-inference':'simulated');
      if(!realLocal){
        res.setHeader('X-LocalAgentKit-Sampling','deterministic-noop');
        res.setHeader('X-LocalAgentKit-Usage','unavailable');
        if(input.maxOutputBytes!==undefined)res.setHeader('X-LocalAgentKit-Output-Limit','preview-utf8-bytes');
      }
      assertKeyActive();
      iterator = adapter.generate({model,messages:input.messages,parameters},signal)[Symbol.asyncIterator]();
      const id = 'chatcmpl-'+randomUUID(), created = Math.floor(Date.now()/1000);
      const chunkBase = { id, object:'chat.completion.chunk', created, model:model.id, ...(input.includeUsage?{usage:null}:{}) };
      const responseOpts:ResponsesOutputOptions={model:model.id,createdAt:created,temperature:input.sampling.temperature,topP:input.sampling.top_p,maxOutputTokens:input.maxOutputBytes};
      if(api==='responses'&&input.stream)responseWriter=new ResponsesOutput(responseOpts);
      async function sendEvents(events:ResponsesEvent[]){for(const event of events)await writeFrame(res,formatResponseEvent(event),signal);}
      async function sendDelta(piece:string){
        if(responseWriter)await sendEvents(responseWriter.delta(piece));
        else await writeSse(res,{...chunkBase,choices:[{index:0,delta:{content:piece},finish_reason:null}]},signal);
      }
      let content = '', outputLength = 0, visible = false, truncated=false, finishReason:'stop'|'length'='stop';
      let remainingBytes=model.simulated?input.maxOutputBytes:undefined;
      let usage:{prompt_tokens:number;completion_tokens:number;total_tokens:number}|null=null;
      async function startStream(){
        if(started)return;
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});
        started=true;
        if(responseWriter)await sendEvents(responseWriter.start());
        else await writeSse(res,{...chunkBase,choices:[{index:0,delta:{role:'assistant'},finish_reason:null}]},signal);
      }
      while (true) {
        const n = await abortRace(iterator.next(),signal);
        assertKeyActive();
        if (n.done) {
          if(realLocal){
            const meta=n.value;
            if(!meta || (meta.finishReason!=='stop'&&meta.finishReason!=='length'))throw new ApiError(502,'invalid_output','Local inference did not return a valid completion reason.');
            finishReason=meta.finishReason;
            const count=meta.usage;
            if(count&&Number.isSafeInteger(count.promptTokens)&&count.promptTokens>=0&&Number.isSafeInteger(count.completionTokens)&&count.completionTokens>=0&&Number.isSafeInteger(count.promptTokens+count.completionTokens)){
              usage={prompt_tokens:count.promptTokens,completion_tokens:count.completionTokens,total_tokens:count.promptTokens+count.completionTokens};
            }
          }
          break;
        }
        if (typeof n.value !== 'string'||!n.value.isWellFormed()) throw new ApiError(502,'invalid_output','Selected adapter returned unsupported output.');
        if (!n.value.length) continue;
        let piece=n.value;
        if(remainingBytes!==undefined){
          const fit=fitUtf8Prefix(piece,remainingBytes);
          piece=fit.text;remainingBytes-=fit.bytes;truncated=fit.truncated;
          if(truncated)finishReason='length';
        }
        outputLength += piece.length;
        if (outputLength > limits.maxOutputChars) throw new ApiError(502,'output_limit','Local output size limit exceeded.');
        if(piece.trim()) { visible=true; startIdle(); }
        if (!input.stream || !started) content += piece;
        if (input.stream && visible && piece) {
          if (!started) {
            await startStream();
            await sendDelta(content);
            content='';
          } else await sendDelta(piece);
        }
        if(truncated)break;
      }
      if (!visible && finishReason!=='length') throw new ApiError(502,'empty_output','Selected adapter returned no visible text.');
      assertKeyActive();
      if(input.stream&&!started){await startStream();if(content)await sendDelta(content);}
      clearTimeout(idle);clearTimeout(total);
      const responseUsage=usage?{promptTokens:usage.prompt_tokens,completionTokens:usage.completion_tokens}:undefined;
      if (input.stream) {
        if(responseWriter)res.end(responseWriter.complete(finishReason,responseUsage).map(formatResponseEvent).join(''));
        else {
          const stop={...chunkBase,choices:[{index:0,delta:{},finish_reason:finishReason}]};
          const usageFrame=input.includeUsage?'data: '+JSON.stringify({...chunkBase,choices:[],usage})+'\n\n':'';
          res.end('data: '+JSON.stringify(stop)+'\n\n'+usageFrame+'data: [DONE]\n\n');
        }
      } else if(api==='responses')json(res,200,createResponseObject(responseOpts,content,finishReason,responseUsage));
      else json(res,200,{id,object:'chat.completion',created,model:model.id,choices:[{index:0,message:{role:'assistant',content},finish_reason:finishReason}],...(usage?{usage}:{})});
      counts.succeeded++;
    } catch (error) {
      const e=normalize(error);
      if(['client_disconnected','server_stopping','client_key_revoked','client_key_expired'].includes(e.code))counts.cancelled++;
      else counts.failed++;
      if(!ctl.signal.aborted) ctl.abort(e);
      if(res.destroyed || res.writableEnded) return;
      if(started) {
        // An already-started stream cannot change HTTP status. No successful stop/DONE on partial failure.
        if(responseWriter)res.end(responseWriter.fail({code:e.code,message:e.message}).map(formatResponseEvent).join(''));
        else res.end('data: '+JSON.stringify(errorPayload(e))+'\n\n');
      } else { if(e.status===413||e.status===408||!req.complete)res.setHeader('Connection','close'); json(res,e.status,errorPayload(e)); }
    } finally {
      clearTimeout(idle);clearTimeout(total);clearTimeout(expiry);
      res.off('close',disconnected);
      unregister();
      // Keep the concurrency slot until the cooperative iterator has released
      // its work. A future process adapter must enforce bounded termination.
      const release=()=>{activeControllers.delete(ctl);active--;releaseClient();};
      if(iterator?.return) {
        try { void Promise.resolve(iterator.return()).then(release,release); } catch { release(); }
      } else release();
    }
  }
  const server = createServer({maxHeaderSize:16*1024,requestTimeout:30_000,headersTimeout:10_000,keepAliveTimeout:5_000}, async (req,res) => {
    try {
      for (const [k,v] of Object.entries(securityHeaders)) res.setHeader(k,v);
      const address=server.address();
      const actualPort=typeof address==='object' && address ? address.port : port;
      const host='127.0.0.1:'+actualPort, baseUrl='http://'+host;
      // Reject arbitrary Host/Origin to prevent cross-site and DNS-rebinding access.
      if(req.headers.host!==host) throw new ApiError(403,'invalid_host','Use the configured 127.0.0.1 address.');
      const path=req.url ?? '';
      const origin=req.headers.origin;
      const crossOrigin=origin!==undefined&&origin!==baseUrl;
      const modelRetrieve=path.startsWith('/v1/models/')&&path.length>'/v1/models/'.length;
      const browserApi=path==='/v1/models'||modelRetrieve||path==='/v1/chat/completions'||path==='/v1/responses';
      const approvedCross=Boolean(crossOrigin&&browserApi&&permittedOrigins.has(origin!));
      if(crossOrigin&&!approvedCross)throw new ApiError(403,'invalid_origin','This browser origin is not explicitly approved.');
      if(req.headers['sec-fetch-site']==='cross-site'&&!approvedCross)throw new ApiError(403,'invalid_origin','Cross-site requests are disabled.');
      if(approvedCross){
        // Scope cross-origin access to an explicitly approved local browser and
        // model-restricted keys. Do not expose admin endpoints or cookies.
        res.setHeader('Access-Control-Allow-Origin',origin!);res.setHeader('Vary','Origin');
        if(req.method==='OPTIONS'){
          const wanted=path==='/v1/models'||modelRetrieve?'GET':'POST';
          const headers=String(req.headers['access-control-request-headers']??'').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean);
          if(req.headers['access-control-request-method']!==wanted||headers.some(h=>!['authorization','content-type','accept'].includes(h))||req.headers['access-control-request-private-network']!==undefined)throw new ApiError(403,'invalid_origin','Preflight method, headers or private network access not allowed.');
          res.setHeader('Access-Control-Allow-Methods',wanted);res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, Accept');res.setHeader('Access-Control-Max-Age','300');
          res.writeHead(204);res.end();return;
        }
      }
      if(req.method==='GET' && Object.hasOwn(staticFiles,path)) {
        const [name,mime]=staticFiles[path]!;
        const bytes=await readFile(new URL('../../public/'+name,import.meta.url));
        res.writeHead(200,{'Content-Type':mime});res.end(bytes);return;
      }
      let auth:AuthContext|undefined;
      if(path.startsWith('/v1/') || path.startsWith('/api/')) {
        try{auth=authenticate(req.headers.authorization);}catch(e){res.setHeader('WWW-Authenticate','Bearer');throw e;}
        if(approvedCross&&auth.kind!=='client')throw new ApiError(403,'client_key_required','Approved browser frontends must use their model-scoped application key.');
        if(path.startsWith('/api/')&&auth.kind!=='admin')throw new ApiError(403,'admin_required','Use the local administrator key for management endpoints.');
      }
      if(req.method==='GET' && path==='/api/status') {
        const agents=await discover();
        json(res,200,{agents,baseUrl:baseUrl+'/v1',limits:{idleTimeoutMs:limits.idleTimeoutMs,totalTimeoutMs:limits.totalTimeoutMs},simulatedOnly:!localInferenceEnabled,localInferenceEnabled,localInferenceProviders,runtime:runtime(),clientOrigins:[...permittedOrigins],apiCapabilities:{chatCompletions:true,responses:true,modelRetrieve:true,clientPolicies:true}});
      } else if(req.method==='GET' && path==='/api/clients'){
        json(res,200,{clients:clientStore.list()});
      } else if(req.method==='POST' && path==='/api/clients'){
        if(issuing>=2)throw new ApiError(429,'local_busy','Too many key creation requests. Retry manually.');
        issuing++;
        try{
          const issued=await withDisconnect(res,async signal=>{
            const v=await readBody(req,4096,signal);
            if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['modelId','ttlSeconds','policy'].includes(k)))throw new ApiError(400,'invalid_request','Use modelId, optional ttlSeconds and policy.');
            const p=v as Record<string,unknown>;
            if(typeof p.modelId!=='string'||p.modelId.length<1||p.modelId.length>241)throw new ApiError(400,'invalid_model_id','Choose an exact available model ID.','modelId');
            if(p.ttlSeconds!==undefined&&(typeof p.ttlSeconds!=='number'||!Number.isSafeInteger(p.ttlSeconds)||p.ttlSeconds<300||p.ttlSeconds>604800))throw new ApiError(400,'invalid_ttl','Key lifetime must be 300–604800 seconds.','ttlSeconds');
            parsePolicy(p.policy as ClientKeyPolicyInput|undefined);
            const selected=await registry.resolve(p.modelId,signal);signal.throwIfAborted();
            if(!canUse(selected.adapter,selected.model))throw new ApiError(403,'real_agent_disabled','The selected model is not authorized.','modelId');
            return clientStore.issue(selected.model.id,p.ttlSeconds as number|undefined,p.policy as ClientKeyPolicyInput|undefined);
          });
          json(res,201,issued);
        }finally{issuing--;}
      } else if(req.method==='DELETE' && /^\/api\/clients\/[A-Za-z0-9_-]{1,96}$/.test(path)){
        const id=path.slice('/api/clients/'.length);
        if(!clientStore.revoke(id))throw new ApiError(404,'key_not_found','Application key does not exist or has expired.');
        for(const ctl of generationByClient.get(id)??[])ctl.abort(new ApiError(403,'client_key_revoked','Application key was revoked.'));
        json(res,200,{revoked:true});
      } else if(req.method==='GET' && path==='/v1/models'){
        let models:AgentModel[]=[];
        if(auth?.kind==='client'){
          const selectedId=auth.info.modelId;
          try{
            const selected=await withMetadataReauthentication(()=>withDisconnect(res,signal=>metadata.resolve(selectedId,signal)),()=>recheckMetadataAuth(auth,req.headers.authorization));
            if(canUse(selected.adapter,selected.model))models=[selected.model];
          }catch(e){const err=normalize(e);if(err.code!=='agent_unavailable'&&err.code!=='model_not_found')throw err;}
          // Revalidate even if the catalog returned unavailable while probing.
          const refreshed=authenticate(req.headers.authorization);
          if(refreshed.kind!=='client'||refreshed.info.id!==auth.info.id)throw unauthorized();
        }else{
          const agents=await discover();
          models=agents.filter(a=>a.status==='ready'&&(a.simulated||(localAdapters.has(a.id)&&a.policy?.state==='local_only'&&a.authStatus==='not_required'&&a.capabilities?.generation===true))).flatMap(a=>a.models.filter(m=>m.agentId===a.id&&(a.simulated?m.simulated:!m.simulated&&localAdapters.has(m.agentId)&&m.id.startsWith(m.agentId+':'))));
        }
        json(res,200,{object:'list',data:models.map(m=>({id:m.id,object:'model',created:0,owned_by:m.agentId}))});
      } else if(req.method==='GET'&&modelRetrieve){
        let modelId:string;
        try{modelId=decodeURIComponent(path.slice('/v1/models/'.length));}catch{throw new ApiError(400,'invalid_model_id','Model ID must use valid URL encoding.','model');}
        if(!/^[a-z][a-z0-9-]{0,47}:[A-Za-z0-9][A-Za-z0-9._:/+-]{0,191}$/.test(modelId))throw new ApiError(404,'model_not_found','Choose an exact model ID from the catalog.','model');
        if(auth?.kind==='client'&&modelId!==auth.info.modelId)throw new ApiError(403,'model_scope_denied','This application key is restricted to one exact model ID.','model');
        const selected=await withMetadataReauthentication(()=>withDisconnect(res,signal=>metadata.resolve(modelId,signal)),()=>recheckMetadataAuth(auth,req.headers.authorization));
        if(!canUse(selected.adapter,selected.model))throw new ApiError(403,'real_agent_disabled','The requested model is not authorized.','model');
        json(res,200,{id:selected.model.id,object:'model',created:0,owned_by:selected.model.agentId});
      } else if(req.method==='POST' && (path==='/v1/chat/completions'||path==='/v1/responses')) {
        await completion(req,res,auth!,path==='/v1/responses'?'responses':'chat');
      } else if(modelRetrieve||['/api/status','/api/clients','/v1/models','/v1/chat/completions','/v1/responses'].includes(path)){
        throw new ApiError(405,'method_not_allowed','HTTP method not supported.');
      } else throw new ApiError(404,'not_found','Endpoint not found.');
    } catch(e) {
      if(!res.headersSent) { const err=normalize(e);if(req.method==='POST'&&!req.complete)res.setHeader('Connection','close');json(res,err.status,errorPayload(err)); }
      else if(!res.writableEnded)res.end();
    }
  });
  return {
    server,key,limits,port,
    async start(): Promise<number> { if(closed)throw new Error('Closed gateway cannot restart; create a new instance.');return new Promise((resolve,reject)=>{
      const onError=(e:Error)=>reject(e);server.once('error',onError);
      server.listen(port,'127.0.0.1',()=>{server.off('error',onError);const a=server.address(); if(!a||typeof a==='string')reject(new Error('Invalid listener'));else resolve(a.port);});
    });},
    async close(): Promise<void> {
      closed=true;
      serviceStop.abort(new ApiError(503,'server_stopping','Local service is stopping.'));
      for(const c of activeControllers)c.abort(new ApiError(503,'server_stopping','Local service is stopping.'));
      return new Promise(resolve=>{server.close(()=>resolve());server.closeAllConnections();});
    }
  };
}

