import { request } from 'node:http';
import { RegistryError } from './errors.ts';
import type { AgentAdapter, AgentDiscovery, AgentModel, GenerationInput, GenerationResult } from './types.ts';

// Only the reviewed, experimental upstream server_v2 protocol, NOT the
// dynamically loading mlx_lm.server. Device-level restrictions require the
// operator's explicit attestation. See docs/evidence-mlx.md.
const provider = 'mlx';
const docsURL = 'https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER_V2.md';
const fixedPort = 8081;
const metadataLimit = 64 * 1024;
const streamLimit = 2 * 1024 * 1024;
const eventLimit = 256 * 1024;
const probeMs = 10_000;
type Obj = Record<string, unknown>;
type Route = '/health' | '/v1/models' | '/v1/chat/completions';

export interface MlxResponse {
  status: number;
  contentType: string;
  bytes: AsyncIterable<Uint8Array>;
  close(): void;
}
/** In-process synthetic transports only. No URL or address from API clients. */
export type MlxTransport = (route: Route, body: Obj | undefined, signal: AbortSignal) => Promise<MlxResponse>;
export interface MlxLocalOptions {
  modelAlias: string;
  /** Explicit operator attestation of inspected upstream server_v2, already
   * loaded trusted local-only model directory, offline single machine, no
   * remote code, plugins, templates, adapters, prompt cache or debug logs. */
  trustedLocalSingleModel: true;
  idleTimeoutMs?: number;
  totalTimeoutMs?: number;
  maxRequestBytes?: number;
  transport?: MlxTransport;
}
type Limits = { idleTimeoutMs: number; totalTimeoutMs: number; maxRequestBytes: number };

function bad(): Error { return new Error('Local MLX response was unavailable or invalid.'); }
function obj(x: unknown): x is Obj { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function keys(x: Obj, allowed: readonly string[]): boolean { return Object.keys(x).every(k => allowed.includes(k)); }
function text(x: unknown): x is string { return typeof x === 'string' && !/[\uD800-\uDFFF]/u.test(x); }
function alias(x: unknown): x is string {
  return typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(x);
}
function count(x: unknown): x is number { return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0; }
function limit(n: number | undefined, fallback: number, min: number, max: number) {
  if (n === undefined) return fallback;
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new RangeError('Invalid MLX local request limit.');
  return n;
}
function limitsFor(options: MlxLocalOptions): Limits {
  const limits = {
    idleTimeoutMs: limit(options.idleTimeoutMs, 30_000, 1000, 180_000),
    totalTimeoutMs: limit(options.totalTimeoutMs, 120_000, 1000, 900_000),
    maxRequestBytes: limit(options.maxRequestBytes, 256 * 1024, 4096, 1_048_576),
  };
  if (limits.totalTimeoutMs < limits.idleTimeoutMs) throw new RangeError('Total timeout must be at least the idle timeout.');
  return limits;
}
function mime(x: string) { return x.split(';')[0]?.trim().toLowerCase(); }
function budget(signal: AbortSignal, ms: number) { return AbortSignal.any([signal, AbortSignal.timeout(ms)]); }

function direct(limits: Limits): MlxTransport {
  return (route, body, signal) => new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const chat = route === '/v1/chat/completions';
    if ((!chat && route !== '/health' && route !== '/v1/models') || chat !== (body !== undefined)) {
      reject(bad()); return;
    }
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    if (payload && payload.byteLength > limits.maxRequestBytes) { reject(bad()); return; }
    // Plain node:http, new connection: no proxy environment, credentials,
    // arbitrary URLs, redirect following, or external headers.
    const req = request({
      protocol: 'http:', hostname: '127.0.0.1', port: fixedPort, path: route,
      method: chat ? 'POST' : 'GET', agent: false, signal, maxHeaderSize: 16 * 1024,
      headers: chat ? {
        accept: 'text/event-stream', 'content-type': 'application/json', 'content-length': payload!.length,
      } : { accept: 'application/json' },
    }, res => resolve({
      status: res.statusCode ?? 0, contentType: res.headers['content-type'] ?? '',
      bytes: res, close() { res.destroy(); req.destroy(); },
    }));
    req.on('error', () => reject(signal.aborted ? signal.reason : bad()));
    req.setTimeout(chat ? limits.idleTimeoutMs : probeMs, () => req.destroy(bad()));
    req.end(payload);
  });
}
function parseJson(value: string): Obj {
  try {
    const result: unknown = JSON.parse(value);
    if (!obj(result) || Object.hasOwn(result, 'error')) throw bad();
    return result;
  } catch { throw bad(); }
}
async function readJson(transport: MlxTransport, route: '/health' | '/v1/models', signal: AbortSignal): Promise<Obj> {
  signal.throwIfAborted();
  const response = await transport(route, undefined, signal);
  try {
    if (response.status !== 200 || mime(response.contentType) !== 'application/json') throw bad();
    const parts: Buffer[] = [];
    let size = 0;
    for await (const bytes of response.bytes) {
      signal.throwIfAborted();
      if (!(bytes instanceof Uint8Array) || (size += bytes.byteLength) > metadataLimit) throw bad();
      parts.push(Buffer.from(bytes));
    }
    signal.throwIfAborted();
    return parseJson(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(parts,size)));
  } finally { response.close(); }
}

async function health(transport: MlxTransport, signal: AbortSignal) {
  const state = await readJson(transport, '/health', signal);
  if (!keys(state,['status']) || state.status !== 'ok') throw new RegistryError('agent_unavailable');
}
interface Card { created: number; context: number }
async function catalog(transport: MlxTransport, expected: string, signal: AbortSignal): Promise<Card> {
  const listing = await readJson(transport, '/v1/models', signal);
  if (!keys(listing,['object','data']) || listing.object !== 'list' ||
      !Array.isArray(listing.data) || listing.data.length !== 1) throw bad();
  const item = listing.data[0];
  // This is the reviewed upstream server_v2 ModelCard, as opposed to v1
  // cached-Hub listings. It is not cryptographic runtime authentication.
  if (!obj(item) || !keys(item,['object','id','created','owned_by','max_model_len']) ||
      item.object !== 'model' || item.owned_by !== 'mlx-lm' || item.id !== expected ||
      !count(item.created) || item.created < 1 ||
      !count(item.max_model_len) || item.max_model_len < 2 || item.max_model_len > 2147483647) throw bad();
  return { created: item.created, context: item.max_model_len };
}
async function verify(transport: MlxTransport, expected: string, signal: AbortSignal): Promise<Card> {
  await health(transport, signal);
  const before = await catalog(transport, expected, signal);
  await health(transport, signal);
  const after = await catalog(transport, expected, signal);
  if (before.created !== after.created || before.context !== after.context) throw bad();
  return after;
}
function info(expected: string): AgentModel {
  return {id:provider+':'+expected, agentId:provider, name:expected, simulated:false, multiplier:null};
}
function blocked(): AgentDiscovery {
  return {
    id:provider,name:'MLX LM (experimental)',status:'unknown',simulated:false,category:'local-runtime',
    installStatus:'unknown', authStatus:'unknown',
    policy:{state:'blocked',reasonCode:'isolation_unverified',docsURL},
    capabilities:{discovery:'local-api',generation:false,streaming:false,cancellation:false,tools:false},
    models:[],membership:null,grantedCredits:null,
    note:'Requires an operator-attested offline, single-machine server_v2 with an exact local model alias.',
  };
}

function inputBody(input: GenerationInput, expected: string, limits: Limits): Obj {
  if (Object.keys(input).some(k=>!['model','messages','parameters'].includes(k)) ||
      !Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > 128) throw bad();
  const messages = input.messages.map(m => {
    if (!obj(m) || !keys(m,['role','content']) || !['system','user','assistant'].includes(m.role) || !text(m.content)) throw bad();
    return {role:m.role,content:m.content};
  });
  if (!messages.some(m => m.role==='user' && m.content.trim()) ||
      messages.some((m,i)=>m.role==='system' && i!==0)) throw bad();
  const body: Obj = {
    model:expected,messages,stream:true,n:1,stream_options:{include_usage:true},
    response_format:{type:'text'},
  };
  if (input.parameters !== undefined) {
    if (!obj(input.parameters)) throw bad();
    for (const [k,v] of Object.entries(input.parameters)) {
      if (v === undefined) continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) throw bad();
      switch(k) {
        case 'temperature': if(v<0||v>2)throw bad(); body.temperature=v;break;
        case 'topP': if(v<=0||v>1)throw bad();body.top_p=v;break;
        case 'maxOutputTokens': if(!Number.isSafeInteger(v)||v<1||v>65536)throw bad();body.max_tokens=v;break;
        case 'frequencyPenalty': if(v < -2||v>2)throw bad();body.frequency_penalty=v;break;
        case 'presencePenalty': if(v < -2||v>2)throw bad();body.presence_penalty=v;break;
        // Upstream v2 rejects seed at nonzero temperature. There is no
        // effective stochastic-seed support in the reviewed release.
        case 'seed': if(!Number.isSafeInteger(v)||v<0||v>2147483647||input.parameters.temperature!==0)throw bad();body.seed=v;break;
        default:throw bad();
      }
    }
  }
  body.temperature ??= 0;
  if (Buffer.byteLength(JSON.stringify(body)) > limits.maxRequestBytes) throw bad();
  return body;
}
function contextualize(body: Obj, card: Card, limits: Limits) {
  const max = body.max_tokens ?? Math.min(4096, Math.max(1, Math.floor(card.context / 2)));
  if (typeof max !== 'number' || max >= card.context) throw bad();
  body.max_tokens=max;
  // The upstream native parameter default window is only 20 tokens.
  if (body.frequency_penalty !== undefined) body.frequency_context_size=card.context;
  if (body.presence_penalty !== undefined) body.presence_context_size=card.context;
  if (Buffer.byteLength(JSON.stringify(body)) > limits.maxRequestBytes) throw bad();
}

/** Strict subset of SSE emitted by the pinned server_v2: single data line,
 * blank event terminator, optional keepalive comment. No arbitrary events. */
async function* events(response: MlxResponse, signal: AbortSignal): AsyncGenerator<string> {
  if (response.status!==200 || mime(response.contentType)!=='text/event-stream') throw bad();
  let parts: Buffer[] = [];
  let lineLen=0, total=0, eventData: string|undefined;
  function append(bytes: Buffer) { lineLen+=bytes.length; if(lineLen>eventLimit)throw bad(); if(bytes.length)parts.push(bytes); }
  for await (const chunk of response.bytes) {
    signal.throwIfAborted();
    if (!(chunk instanceof Uint8Array) || (total+=chunk.byteLength)>streamLimit)throw bad();
    const bytes=Buffer.from(chunk);
    let start=0;
    for(let i=bytes.indexOf(10,start);i!==-1;i=bytes.indexOf(10,start)) {
      append(bytes.subarray(start,i));start=i+1;
      const line=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,lineLen)).replace(/\r$/,'');
      lineLen=0;parts=[];
      if(line==='') {
        if(eventData!==undefined){const data=eventData;eventData=undefined;yield data;}
      } else if(line===': keepalive') {
        if(eventData!==undefined)throw bad();
      } else if(line.startsWith('data: ')) {
        if(eventData!==undefined)throw bad();
        eventData=line.slice(6);
      } else throw bad();
    }
    append(bytes.subarray(start));
  }
  signal.throwIfAborted();
  if(lineLen || eventData!==undefined)throw bad();
}
function counts(value: unknown): GenerationResult['usage'] {
  if (!obj(value) || !count(value.prompt_tokens) || !count(value.completion_tokens) || !count(value.total_tokens) ||
      value.prompt_tokens+value.completion_tokens!==value.total_tokens) return undefined;
  return {promptTokens:value.prompt_tokens,completionTokens:value.completion_tokens};
}

export function createMlxLocalAdapter(options: MlxLocalOptions): AgentAdapter {
  if (!options || options.trustedLocalSingleModel!==true || !alias(options.modelAlias))throw new TypeError('MLX requires an explicitly attested server_v2 and an exact non-path model alias.');
  const limits=limitsFor(options), expected=options.modelAlias;
  const transport=options.transport??direct(limits);
  return {
    id:provider,simulated:false,
    async discover(external?: AbortSignal): Promise<AgentDiscovery> {
      const cleanup=new AbortController();
      const signal=budget(AbortSignal.any(external?[external,cleanup.signal]:[cleanup.signal]),probeMs);
      try {
        await verify(transport,expected,signal);
        return {
          id:provider,name:'MLX LM (experimental)',category:'local-runtime',status:'ready',simulated:false,
          installStatus:'unknown',authStatus:'not_required',
          policy:{state:'local_only',reasonCode:'local_operator_attested',docsURL},
          capabilities:{discovery:'local-api',generation:true,streaming:true,cancellation:true,tools:false},
          models:[info(expected)],membership:null,grantedCredits:null,
          note:'Operator-attested local server_v2; one model protocol verified, process-level settings not independently attested.',
        };
      } catch { external?.throwIfAborted();return blocked(); }
      finally{cleanup.abort();}
    },
    async *generate(input: GenerationInput, external: AbortSignal): AsyncGenerator<string,GenerationResult> {
      const cleanup=new AbortController();
      const signal=budget(AbortSignal.any([external,cleanup.signal]),limits.totalTimeoutMs);
      let response:MlxResponse|undefined;
      try {
        signal.throwIfAborted();
        if(input.model.agentId!==provider||input.model.id!==provider+':'+expected||input.model.simulated!==false)
          throw new RegistryError('model_not_found');
        const body=inputBody(input,expected,limits);
        const card=await verify(transport,expected,budget(signal,probeMs));
        contextualize(body,card,limits);
        response=await transport('/v1/chat/completions',body,signal);
        let requestId:string|undefined,created:number|undefined,role=false;
        let terminal:GenerationResult|undefined,done=false,visible=false,usageSeen=false;
        for await(const event of events(response,signal)) {
          if(done)throw bad();
          if(event==='[DONE]') {
            if(!terminal || !visible || !role)throw bad();
            done=true;continue;
          }
          const value=parseJson(event);
          if(!keys(value,['object','model','id','created','choices','usage'])||
             value.object!=='chat.completion.chunk'||value.model!==expected||
             typeof value.id!=='string'||!/^chatcmpl-[A-Za-z0-9_-]{1,80}$/.test(value.id)||
             !count(value.created)||value.created<1||!Array.isArray(value.choices))throw bad();
          if(requestId===undefined){requestId=value.id;created=value.created;}
          if(requestId!==value.id||created!==value.created)throw bad();
          if(value.choices.length===0) {
            if(!terminal || usageSeen || !Object.hasOwn(value,'usage'))throw bad();
            usageSeen=true;
            const usage=counts(value.usage);if(usage)terminal.usage=usage;
            continue;
          }
          if(terminal||value.choices.length!==1||
             (value.usage!==undefined&&value.usage!==null))throw bad();
          const choice=value.choices[0];
          if(!obj(choice)||!keys(choice,['index','delta','finish_reason','logprobs'])||
              choice.index!==0||!obj(choice.delta)||(choice.logprobs!==undefined&&choice.logprobs!==null))throw bad();
          const delta=choice.delta;
          if(!keys(delta,['role','content','reasoning','reasoning_content','tool_calls'])||
              (delta.tool_calls!==undefined&&delta.tool_calls!==null&&(!Array.isArray(delta.tool_calls)||delta.tool_calls.length!==0))||
              (delta.role!==undefined&&delta.role!==null&&delta.role!=='assistant')||
              (delta.content!==undefined&&delta.content!==null&&!text(delta.content)))throw bad();
          if(delta.role==='assistant') {
            if(role)throw bad();
            role=true;
          }
          if(!role)throw bad();
          if(choice.finish_reason==='stop'||choice.finish_reason==='length')terminal={finishReason:choice.finish_reason};
          else if(choice.finish_reason!==null)throw bad();
          if(typeof delta.content==='string'&&delta.content.length) {
            if(delta.content.trim())visible=true;
            yield delta.content;
          }
        }
        signal.throwIfAborted();
        if(!done||!terminal||!visible)throw bad();
        return terminal;
      } catch(error) {
        external.throwIfAborted();
        if(error instanceof RegistryError)throw error;
        throw bad();
      } finally {cleanup.abort();response?.close();}
    },
  };
}
