import { request } from 'node:http';
import { RegistryError } from './errors.ts';
import type { AgentAdapter, AgentDiscovery, AgentModel, GenerationInput, GenerationResult } from './types.ts';

const provider = 'llamacpp';
const docsURL = 'https://github.com/ggml-org/llama.cpp/tree/master/tools/server';
const metadataBytes = 4 * 1024 * 1024;
const streamBytes = 2 * 1024 * 1024;
const eventBytes = 256 * 1024;
const probeMs = 10_000;
type Obj = Record<string, unknown>;
type Route = '/props' | '/v1/models' | '/v1/chat/completions';

export interface LlamaCppResponse {
  status: number;
  contentType: string;
  bytes: AsyncIterable<Uint8Array>;
  close(): void;
}

/** For offline in-process fixtures only. No network destination is a runtime option. */
export type LlamaCppTransport = (route: Route, body: Obj | undefined, signal: AbortSignal) => Promise<LlamaCppResponse>;

export interface LlamaCppLocalOptions {
  modelAlias: string;
  /** Operator attestation: the independently managed official direct daemon is trusted,
   * local-only and started without external compute, tunnels, agents, tools or prompt
   * persistence. The HTTP metadata cannot verify those process-level settings. */
  trustedLocalSingleModel: true;
  transport?: LlamaCppTransport;
  idleTimeoutMs?: number;
  totalTimeoutMs?: number;
  maxRequestBytes?: number;
}

type Limits = { idleTimeoutMs: number; totalTimeoutMs: number; maxRequestBytes: number };
function invalid(): Error { return new Error('Local llama.cpp response was unavailable or invalid.'); }
function obj(value: unknown): value is Obj { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function wellFormed(value: unknown): value is string { return typeof value === 'string' && !/[\uD800-\uDFFF]/u.test(value); }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0; }
function count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0; }
function singletonText(value: unknown): boolean { return Array.isArray(value) && value.length === 1 && value[0] === 'text'; }
function alias(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(value) && !/\.gguf$/i.test(value);
}
function limit(value: number | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid llama.cpp local request limit.');
  return value;
}
function checkedLimits(options: LlamaCppLocalOptions): Limits {
  const result = {
    idleTimeoutMs: limit(options.idleTimeoutMs, 30_000, 50, 180_000),
    totalTimeoutMs: limit(options.totalTimeoutMs, 120_000, 50, 900_000),
    maxRequestBytes: limit(options.maxRequestBytes, 256 * 1024, 4096, 1048576),
  };
  if (result.totalTimeoutMs < result.idleTimeoutMs) throw new RangeError('Local total timeout must cover the idle limit.');
  return result;
}
function mime(value: string): string { return value.split(';', 1)[0]!.trim().toLowerCase(); }
function deadline(signal: AbortSignal, ms: number): AbortSignal { return AbortSignal.any([signal, AbortSignal.timeout(ms)]); }

/** Purely syntactic evidence, not a filesystem attestation. Reject URLs,
 * relative paths, UNC/device paths, dot components and alternate streams. */
function absoluteGguf(value: unknown): value is string {
  if (!wellFormed(value) || value.length > 4096 || !/\.gguf$/i.test(value) ||
      /[\u0000-\u001F\u007F-\u009F?#]/u.test(value)) return false;
  let rest: string;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    rest = value.slice(1);
  } else if (/^[A-Za-z]:[\\/]/.test(value)) {
    rest = value.slice(3);
  } else return false;
  if (rest.includes(':')) return false;
  const pieces = rest.split(/[\\/]/);
  return pieces.every(name => name.length > 0 && name !== '.' && name !== '..');
}

function unsafeMetadata(value: Obj): boolean {
  // Any positive evidence of a router, proxy, remote model, tunnel, tools or
  // server MCP is incompatible with the narrowly attested direct daemon.
  // Do not infer disabled features from an absent undocumented field.
  for (const key of ['remote_host', 'remote_model', 'rpc_servers', 'rpc', 'model_url', 'hf_repo',
    'connect_code', 'server_connect_code', 'connect', 'mcp_servers', 'mcp_servers_config', 'mcp_servers_json',
    'tools', 'tools_enabled', 'agent', 'cache_disk', 'log_prompts_dir',
    'models_autoload', 'max_instances', 'forwarded_to', 'status', 'path']) {
    if (!Object.hasOwn(value, key)) continue;
    const entry = value[key];
    if (entry === false || entry === null || entry === '' || (Array.isArray(entry) && !entry.length)) continue;
    return true;
  }
  return false;
}

function directTransport(limits: Limits): LlamaCppTransport {
  return (route, body, signal) => new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const chat = route === '/v1/chat/completions';
    if ((!chat && route !== '/props' && route !== '/v1/models') || chat !== (body !== undefined)) {
      reject(invalid()); return;
    }
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    if (payload && payload.byteLength > limits.maxRequestBytes) { reject(invalid()); return; }
    // A plain HTTP request never follows redirects or consults a proxy. It is
    // deliberately not driven by an application-provided URL, headers or key.
    const req = request({
      protocol: 'http:', hostname: '127.0.0.1', port: 8080, path: route,
      method: chat ? 'POST' : 'GET', agent: false, signal, maxHeaderSize: 16 * 1024,
      headers: chat ? {
        accept: 'text/event-stream', 'content-type': 'application/json', 'content-length': payload!.byteLength,
      } : { accept: 'application/json' },
    }, res => resolve({
      status: res.statusCode ?? 0, contentType: res.headers['content-type'] ?? '',
      bytes: res, close() { res.destroy(); req.destroy(); },
    }));
    req.once('error', () => reject(signal.aborted ? signal.reason : invalid()));
    req.setTimeout(chat ? limits.idleTimeoutMs : probeMs, () => req.destroy(invalid()));
    req.end(payload);
  });
}

function parseJson(text: string): Obj {
  try {
    const value: unknown = JSON.parse(text);
    if (!obj(value) || Object.hasOwn(value, 'error')) throw invalid();
    return value;
  } catch { throw invalid(); }
}

async function readJson(transport: LlamaCppTransport, route: '/props' | '/v1/models', signal: AbortSignal): Promise<Obj> {
  signal.throwIfAborted();
  const response = await transport(route, undefined, signal);
  try {
    if (response.status !== 200 || mime(response.contentType) !== 'application/json') throw invalid();
    const parts: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of response.bytes) {
      signal.throwIfAborted();
      if (!(chunk instanceof Uint8Array) || (bytes += chunk.byteLength) > metadataBytes) throw invalid();
      parts.push(Buffer.from(chunk));
    }
    signal.throwIfAborted();
    return parseJson(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts, bytes)));
  } finally { response.close(); }
}
interface VerifiedProps { build: string; path: string; context: number; }

/** Official v1.3.0 direct /props has no role; router /props (with no query)
 * supplies role=router and a dummy model. New or ambiguous layouts fail closed. */
function verifiedProps(value: Obj, expected: string): VerifiedProps {
  if ((Object.hasOwn(value, 'role') && value.role !== 'model') || unsafeMetadata(value) ||
      value.model_alias !== expected || !absoluteGguf(value.model_path) ||
      value.is_sleeping !== false || value.cors_proxy_enabled !== false || value.endpoint_props !== false ||
      value.endpoint_slots !== false || value.endpoint_metrics !== false || value.ui !== false || !positive(value.total_slots) ||
      !obj(value.modalities) || Object.keys(value.modalities).length !== 3 ||
      value.modalities.vision !== false || value.modalities.video !== false || value.modalities.audio !== false ||
      !obj(value.default_generation_settings) || !positive(value.default_generation_settings.n_ctx) ||
      !wellFormed(value.build_info) || !value.build_info.length || value.build_info.length > 256 ||
      /[\u0000-\u001F\u007F-\u009F]/u.test(value.build_info)) throw invalid();
  // Never forward full metadata (paths, chat templates, build strings or
  // unrelated settings). The path is used only within a single verification.
  return { build: value.build_info, path: value.model_path, context: value.default_generation_settings.n_ctx };
}

async function verify(transport: LlamaCppTransport, expected: string, signal: AbortSignal): Promise<VerifiedProps> {
  // Read the direct props without an alias query; supplying ?model can
  // activate a router. Both metadata views must agree, and then props must
  // still match. This is NOT a cryptographic daemon identity assertion.
  const before = verifiedProps(await readJson(transport, '/props', signal), expected);
  const catalog = await readJson(transport, '/v1/models', signal);
  if (catalog.object !== 'list' || unsafeMetadata(catalog) || !Array.isArray(catalog.data) || catalog.data.length !== 1) throw invalid();
  const entry = catalog.data[0];
  if (!obj(entry) || unsafeMetadata(entry) || entry.id !== expected || entry.object !== 'model' || entry.owned_by !== 'llamacpp' ||
      !Array.isArray(entry.aliases) || entry.aliases.length !== 1 || entry.aliases[0] !== expected ||
      !obj(entry.architecture) || !singletonText(entry.architecture.input_modalities) || !singletonText(entry.architecture.output_modalities) ||
      !obj(entry.meta) || entry.meta.n_ctx !== before.context || !positive(entry.meta.size)) throw invalid();
  // v1.3.0 also publishes this legacy projection; when present it cannot
  // declare a different model, type or capability.
  if (Object.hasOwn(catalog, 'models')) {
    if (!Array.isArray(catalog.models) || catalog.models.length !== 1) throw invalid();
    const legacy = catalog.models[0];
    if (!obj(legacy) || legacy.name !== expected || legacy.model !== expected ||
        legacy.type !== 'model' || !Array.isArray(legacy.capabilities) ||
        legacy.capabilities.length !== 1 || legacy.capabilities[0] !== 'completion') throw invalid();
  }
  const after = verifiedProps(await readJson(transport, '/props', signal), expected);
  if (after.path !== before.path || after.build !== before.build || after.context !== before.context) throw invalid();
  return after;
}
function modelInfo(expected: string): AgentModel {
  return { id: provider + ':' + expected, name: expected, agentId: provider, simulated: false, multiplier: null };
}
function blocked(): AgentDiscovery {
  return {
    id: provider, name: 'llama.cpp', status: 'unknown', simulated: false, models: [],
    installStatus: 'unknown', authStatus: 'unknown',
    policy: { state: 'blocked', reasonCode: 'isolation_unverified', docsURL },
    capabilities: { discovery: 'local-api', generation: false, streaming: false, cancellation: false, tools: false },
    membership: null, grantedCredits: null,
    note: 'Requires an operator-attested official direct text-only daemon with one exact model alias.',
  };
}

function chatBody(input: GenerationInput, expected: string, maxRequestBytes: number): Obj {
  if (Object.keys(input).some(k => !['model', 'messages', 'parameters'].includes(k)) ||
      !Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > 128) throw invalid();
  const messages = input.messages.map(message => {
    if (!obj(message) || Object.keys(message).some(k => k !== 'role' && k !== 'content') ||
        !['system', 'user', 'assistant'].includes(message.role) || !wellFormed(message.content)) throw invalid();
    return { role: message.role, content: message.content };
  });
  if (!messages.some(m => m.role === 'user' && m.content.trim())) throw invalid();
  // Bound default prediction, disallow persistent or resumed conversations,
  // do not enable tools, media, custom templates, inference routing or commands.
  const body: Obj = {
    model: expected, messages, stream: true, n: 1,
    stream_options: { include_usage: true }, max_tokens: 4096,
    cache_prompt: false, reasoning_effort: 'none', reasoning_format: 'deepseek',
    chat_template_kwargs: { enable_thinking: false }, prompt_hints: false,
    response_format: { type: 'text' },
  };
  if (input.parameters !== undefined) {
    if (!obj(input.parameters)) throw invalid();
    for (const [key, value] of Object.entries(input.parameters)) {
      if (value === undefined) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid();
      switch (key) {
        case 'temperature': if (value < 0 || value > 2) throw invalid(); body.temperature = value; break;
        case 'topP': if (value < 0 || value > 1) throw invalid(); body.top_p = value; break;
        case 'frequencyPenalty': if (value < -2 || value > 2) throw invalid(); body.frequency_penalty = value; break;
        case 'presencePenalty': if (value < -2 || value > 2) throw invalid(); body.presence_penalty = value; break;
        case 'maxOutputTokens': if (!positive(value) || value > 65536) throw invalid(); body.max_tokens = value; break;
        case 'seed': if (!count(value) || value > 2147483647) throw invalid(); body.seed = value; break;
        default: throw invalid();
      }
    }
  }
  if (Buffer.byteLength(JSON.stringify(body)) > maxRequestBytes) throw invalid();
  return body;
}

/** Decode complete SSE frames with a strict per-frame and total byte budget.
 * Official ping comments never count as generation progress. */
async function* sse(response: LlamaCppResponse, signal: AbortSignal): AsyncGenerator<string> {
  if (response.status !== 200 || mime(response.contentType) !== 'text/event-stream') throw invalid();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = '';
  let fields: string[] = [];
  let frameSize = 0, total = 0;
  for await (const fragment of response.bytes) {
    signal.throwIfAborted();
    if (!(fragment instanceof Uint8Array) || (total += fragment.byteLength) > streamBytes) throw invalid();
    pending += decoder.decode(fragment, { stream: true });
    let end: number;
    while ((end = pending.indexOf('\n')) !== -1) {
      let line = pending.slice(0, end); pending = pending.slice(end + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      frameSize += Buffer.byteLength(line) + 1;
      if (frameSize > eventBytes) throw invalid();
      if (!line) {
        if (fields.length) yield fields.join('\n');
        fields = []; frameSize = 0;
      } else if (line.startsWith(':')) {
        // Comment heartbeat. It cannot carry content or extend idle time.
      } else if (line === 'data') {
        fields.push('');
      } else if (line.startsWith('data:')) {
        const data = line.slice(5);
        fields.push(data.startsWith(' ') ? data.slice(1) : data);
      } else throw invalid();
    }
    if (Buffer.byteLength(pending) + frameSize > eventBytes) throw invalid();
  }
  signal.throwIfAborted();
  pending += decoder.decode();
  // A partial last frame is not a completed response.
  if (pending.length || fields.length) throw invalid();
}

function validUsage(raw: unknown, maxTokens: number): GenerationResult['usage'] {
  if (!obj(raw) || !count(raw.prompt_tokens) || !count(raw.completion_tokens) ||
      raw.completion_tokens > maxTokens || !count(raw.total_tokens) ||
      raw.total_tokens !== raw.prompt_tokens + raw.completion_tokens) throw invalid();
  if (Object.hasOwn(raw, 'prompt_tokens_details')) {
    const detail = raw.prompt_tokens_details;
    if (!obj(detail) || !count(detail.cached_tokens) || detail.cached_tokens > raw.prompt_tokens) throw invalid();
    // A non-zero cache means the daemon used another request's prefix despite
    // the independent-request contract. Do not report successful completion.
    if (detail.cached_tokens !== 0) throw invalid();
  }
  return { promptTokens: raw.prompt_tokens, completionTokens: raw.completion_tokens };
}

/**
 * Fixed direct endpoint, explicit operator attestation, no startup/download,
 * no account login, no token credentials, no routing, no arbitrary paths.
 * Synthetic tests may inject a transport; user HTTP requests cannot do so.
 */
export function createLlamaCppLocalAdapter(options: LlamaCppLocalOptions): AgentAdapter {
  if (!options || options.trustedLocalSingleModel !== true || !alias(options.modelAlias)) {
    throw new Error('A trusted official local single-model daemon and exact path-free alias must be explicitly configured.');
  }
  const expected = options.modelAlias;
  const limits = checkedLimits(options);
  const transport = options.transport ?? directTransport(limits);
  return {
    id: provider, simulated: false,
    async discover(external?: AbortSignal): Promise<AgentDiscovery> {
      const cleanup = new AbortController();
      try {
        const signal = deadline(AbortSignal.any([cleanup.signal, ...(external ? [external] : [])]), probeMs);
        await verify(transport, expected, signal);
        return {
          id: provider, name: 'llama.cpp', status: 'ready', simulated: false,
          installStatus: 'unknown', authStatus: 'not_required', models: [modelInfo(expected)],
          policy: { state: 'local_only', reasonCode: 'local_operator_attested', docsURL },
          capabilities: { discovery: 'local-api', generation: true, streaming: true, cancellation: true, tools: false },
          membership: null, grantedCredits: null,
          note: 'Operator-attested official local daemon. Direct single-model metadata matched; process isolation is not independently verified.',
        };
      } catch {
        external?.throwIfAborted();
        return blocked();
      } finally { cleanup.abort(); }
    },
    async *generate(input: GenerationInput, external: AbortSignal): AsyncGenerator<string, GenerationResult> {
      const cleanup = new AbortController();
      const idleAbort = new AbortController();
      const signal = deadline(AbortSignal.any([cleanup.signal, idleAbort.signal, external]), limits.totalTimeoutMs);
      let idle: ReturnType<typeof setTimeout> | undefined;
      const refreshIdle = () => {
        clearTimeout(idle);
        idle = setTimeout(() => idleAbort.abort(invalid()), limits.idleTimeoutMs);
      };
      let response: LlamaCppResponse | undefined;
      try {
        signal.throwIfAborted();
        if (input.model.agentId !== provider || input.model.id !== provider + ':' + expected || input.model.simulated !== false) {
          throw new RegistryError('model_not_found');
        }
        const body = chatBody(input, expected, limits.maxRequestBytes);
        let proof: VerifiedProps;
        try { proof = await verify(transport, expected, deadline(signal, probeMs)); }
        catch { signal.throwIfAborted(); throw new RegistryError('agent_unavailable'); }
        signal.throwIfAborted();
        refreshIdle();
        response = await transport('/v1/chat/completions', body, signal);
        let finish: GenerationResult['finishReason'] | undefined;
        let usage: GenerationResult['usage'];
        let completionId: string | undefined;
        let visible = false, done = false;
        for await (const frame of sse(response, signal)) {
          if (done) throw invalid();
          if (frame === '[DONE]') {
            if (!finish || !usage) throw invalid();
            done = true; continue;
          }
          const event = parseJson(frame);
          if (event.object !== 'chat.completion.chunk' || event.model !== expected || event.system_fingerprint !== proof.build ||
              typeof event.id !== 'string' || !/^chatcmpl-[A-Za-z0-9_-]{1,128}$/.test(event.id) ||
              (completionId !== undefined && completionId !== event.id) || !Array.isArray(event.choices) ||
              unsafeMetadata(event) || Object.hasOwn(event, 'tool_calls') || Object.hasOwn(event, '__verbose')) throw invalid();
          completionId = event.id;
          if (event.choices.length === 0) {
            if (!finish || usage) throw invalid();
            usage = validUsage(event.usage, body.max_tokens as number); continue;
          }
          if (finish || usage || event.choices.length !== 1 || (Object.hasOwn(event, 'usage') && event.usage !== null)) throw invalid();
          const choice = event.choices[0];
          if (!obj(choice) || choice.index !== 0 || !obj(choice.delta) ||
              (choice.finish_reason !== null && choice.finish_reason !== 'stop' && choice.finish_reason !== 'length')) throw invalid();
          const delta = choice.delta;
          if (Object.keys(delta).some(k => !['content', 'role', 'reasoning_content'].includes(k)) ||
              (Object.hasOwn(delta, 'role') && delta.role !== 'assistant') ||
              (Object.hasOwn(delta, 'reasoning_content') && delta.reasoning_content !== null && delta.reasoning_content !== '') ||
              (Object.hasOwn(delta, 'content') && delta.content !== null && !wellFormed(delta.content))) throw invalid();
          if (choice.finish_reason !== null) {
            if (Object.keys(delta).length !== 0) throw invalid();
            finish = choice.finish_reason; continue;
          }
          if (typeof delta.content === 'string' && delta.content.length) {
            if (delta.content.trim()) { visible = true; refreshIdle(); }
            yield delta.content;
          }
        }
        signal.throwIfAborted();
        if (!done || !finish || !usage || (!visible && finish !== 'length')) throw invalid();
        return { finishReason: finish, usage };
      } catch (error) {
        external.throwIfAborted();
        if (error instanceof RegistryError) throw error;
        throw invalid();
      } finally {
        clearTimeout(idle);
        cleanup.abort();
        response?.close();
      }
    },
  };
}
