import { request } from 'node:http';
import { RegistryError } from './errors.ts';
import type { AgentAdapter, AgentDiscovery, AgentModel, GenerationInput, GenerationResult } from './types.ts';

const id = 'ollama';
const docsURL = 'https://docs.ollama.com/api/introduction';
const metadataLimit = 4 * 1024 * 1024;
const streamLimit = 2 * 1024 * 1024;
const lineLimit = 256 * 1024;
const maxCatalogSize = 128;
const discoveryMs = 10_000;
const decoder = new TextDecoder('utf-8', { fatal: true });
type Obj = Record<string, unknown>;
type Path = '/api/status' | '/api/tags' | '/api/show' | '/api/chat';

export interface OllamaResponse {
  status: number;
  contentType: string;
  bytes: AsyncIterable<Uint8Array>;
  close(): void;
}
export type OllamaTransport = (path: Path, body: Obj | undefined, signal: AbortSignal) => Promise<OllamaResponse>;
export interface OllamaLocalOptions {
  transport?: OllamaTransport;
  idleTimeoutMs?: number;
  totalTimeoutMs?: number;
  maxRequestBytes?: number;
}
type RequestLimits = Required<Omit<OllamaLocalOptions, 'transport'>>;
function integerLimit(value: number | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid Ollama local request limit.');
  return value;
}
function limitsFor(options?: OllamaLocalOptions): RequestLimits {
  const limits = {
    idleTimeoutMs: integerLimit(options?.idleTimeoutMs, 30_000, 1000, 180_000),
    totalTimeoutMs: integerLimit(options?.totalTimeoutMs, 120_000, 1000, 900_000),
    maxRequestBytes: integerLimit(options?.maxRequestBytes, 256 * 1024, 4096, 1_048_576),
  };
  if (limits.totalTimeoutMs < limits.idleTimeoutMs) throw new RangeError('Total timeout must be at least the idle timeout.');
  return limits;
}

function bad(): Error { return new Error('Local Ollama response was unavailable or invalid.'); }
class LocalHttpError extends Error {
  readonly status: number;
  constructor(status: number) { super('Local Ollama request did not succeed.'); this.status = status; }
}
function object(x: unknown): x is Obj { return typeof x === 'object' && x !== null && !Array.isArray(x); }
function isWellFormedText(x: unknown): x is string {
  // In Unicode regex mode valid surrogate pairs are code points outside this
  // range. A match therefore means a lone surrogate, not a valid emoji.
  return typeof x === 'string' && !/[\uD800-\uDFFF]/u.test(x);
}
function withDeadline(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const deadline = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}
function isLocalName(x: unknown): x is string {
  // Keep v1 conservative: no registry/host path, digest, implicit endpoint,
  // or source selector. Route only exact IDs with an explicit installed tag.
  return typeof x === 'string' && x.length <= 120 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*:[A-Za-z0-9][A-Za-z0-9._-]*$/.test(x) &&
    !/(?:^|:)cloud(?:$|[.-])/i.test(x) && !/-(?:cloud)(?::|$)/i.test(x) && !/:local$/i.test(x);
}
function hasRemote(x: Obj): boolean {
  return ['remote_host', 'remote_model'].some(k => Object.hasOwn(x, k) && x[k] !== '');
}
function json(bytes: Buffer): Obj {
  try {
    const parsed: unknown = JSON.parse(decoder.decode(bytes));
    if (!object(parsed) || Object.hasOwn(parsed, 'error')) throw bad();
    return parsed;
  } catch { throw bad(); }
}

/** The production transport never accepts a configurable URL, follows a
 * redirect, inherits an HTTP proxy/agent, or forwards caller authorization. */
function directTransport(limits: RequestLimits): OllamaTransport { return (path, body, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) { reject(signal.reason); return; }
  if (!['/api/status', '/api/tags', '/api/show', '/api/chat'].includes(path)) { reject(bad()); return; }
  const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  if (payload && payload.length > limits.maxRequestBytes) { reject(bad()); return; }
  const req = request({
    protocol: 'http:', hostname: '127.0.0.1', port: 11434, path,
    method: payload === undefined ? 'GET' : 'POST', agent: false,
    signal, maxHeaderSize: 16 * 1024,
    headers: payload === undefined ? { accept: 'application/json' } : {
      accept: 'application/json, application/x-ndjson',
      'content-type': 'application/json',
      'content-length': payload.length,
    },
  }, res => resolve({
    status: res.statusCode ?? 0, contentType: res.headers['content-type'] ?? '',
    bytes: res,
    close() { res.destroy(); req.destroy(); },
  }));
  req.on('error', () => reject(signal.aborted ? signal.reason : bad()));
  req.setTimeout(path === '/api/chat' ? limits.idleTimeoutMs : discoveryMs, () => req.destroy(bad()));
  req.end(payload);
}); }

async function readJson(transport: OllamaTransport, path: Path, body: Obj | undefined, signal: AbortSignal): Promise<Obj> {
  signal.throwIfAborted();
  const response = await transport(path, body, signal);
  try {
    if (response.status !== 200) throw new LocalHttpError(response.status);
    if (response.contentType.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw bad();
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of response.bytes) {
      signal.throwIfAborted();
      if (!(chunk instanceof Uint8Array) || (size += chunk.byteLength) > metadataLimit) throw bad();
      chunks.push(Buffer.from(chunk));
    }
    signal.throwIfAborted();
    return json(Buffer.concat(chunks, size));
  } finally { response.close(); }
}

async function requireCloudDisabled(transport: OllamaTransport, signal: AbortSignal) {
  // v0.40.26 exposes this experimental read-only server status. A missing
  // endpoint, old schema, or setting not confirmed by the live daemon blocks
  // inference; a client-side env var alone proves nothing.
  const result = await readJson(transport, '/api/status', undefined, signal);
  if (!object(result.cloud) || result.cloud.disabled !== true ||
      !['env', 'config', 'both'].includes(String(result.cloud.source)) ||
      typeof result.cloud.source !== 'string') {
    throw new RegistryError('agent_unavailable');
  }
}

async function installedLocalNames(transport: OllamaTransport, signal: AbortSignal): Promise<string[]> {
  const catalog = await readJson(transport, '/api/tags', undefined, signal);
  if (!Array.isArray(catalog.models) || catalog.models.length > maxCatalogSize) throw bad();
  const seen = new Set<string>();
  for (const item of catalog.models) {
    if (!object(item) || typeof item.model !== 'string' || typeof item.name !== 'string' || item.name !== item.model) throw bad();
    if (!isLocalName(item.name) || hasRemote(item) ||
        typeof item.size !== 'number' || !Number.isSafeInteger(item.size) || item.size <= 0 ||
        typeof item.digest !== 'string' || !/^[0-9a-f]{64}$/i.test(item.digest) || /^0+$/.test(item.digest)) continue;
    if (seen.has(item.name)) throw bad();
    seen.add(item.name);
  }
  return [...seen];
}
async function supportsLocalChat(transport: OllamaTransport, name: string, signal: AbortSignal): Promise<boolean> {
  if (!isLocalName(name)) return false;
  // :local is a source selector separate from the installed tag. Do not fall
  // back without it on any failure. Even a remote alias is rejected by the
  // upstream server (in addition to its independently disabled-cloud policy).
  try {
    const result = await readJson(transport, '/api/show', { model: name + ':local' }, signal);
    if (!Array.isArray(result.capabilities) || result.capabilities.some(x => typeof x !== 'string')) throw bad();
    // The native server prepends a model's baked-in MESSAGE history to
    // each chat request. Reject it rather than carrying saved conversations
    // into another application. Absent/empty is the upstream empty encoding;
    // malformed and nonempty fields are both unsafe. Never forward metadata.
    const emptyHistory = !Object.hasOwn(result, 'messages') ||
      (Array.isArray(result.messages) && result.messages.length === 0);
    return !hasRemote(result) && emptyHistory && result.capabilities.includes('completion');
  } catch (error) {
    // A vanished or disallowed model does not hide other independently verified
    // models. Never retry the same model without the explicit local selector.
    if (error instanceof LocalHttpError && (error.status === 403 || error.status === 404)) return false;
    throw error;
  }
}
function modelInfo(name: string): AgentModel {
  return { id: id + ':' + name, agentId: id, name, simulated: false, multiplier: null };
}
function blocked(): AgentDiscovery {
  return {
    id, name: 'Ollama', status: 'unknown', simulated: false, models: [], installStatus: 'unknown',
    authStatus: 'unknown', policy: { state: 'blocked', reasonCode: 'isolation_unverified', docsURL },
    capabilities: { discovery: 'local-api', generation: false, streaming: false, cancellation: false, tools: false },
    membership: null, grantedCredits: null,
    note: 'Requires a reachable local Ollama server with cloud disabled and verifiable local text models.',
  };
}

function chatBody(input: GenerationInput, name: string, maxRequestBytes: number): Obj {
  if (Object.keys(input).some(key => !['model', 'messages', 'parameters'].includes(key))) throw bad();
  if (!Array.isArray(input.messages) || input.messages.length === 0 || input.messages.length > 128) throw bad();
  const messages = input.messages.map(m => {
    if (!object(m) || Object.keys(m).some(k => k !== 'role' && k !== 'content') ||
        !['system', 'user', 'assistant'].includes(m.role) || !isWellFormedText(m.content)) throw bad();
    return { role: m.role, content: m.content };
  });
  if (!messages.some(m => m.role === 'user' && m.content.trim())) throw bad();
  const options: Obj = {};
  if (input.parameters !== undefined) {
    if (!object(input.parameters)) throw bad();
    for (const [key, value] of Object.entries(input.parameters)) {
      if (value === undefined) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) throw bad();
      switch (key) {
        case 'temperature': if (value < 0 || value > 2) throw bad(); options.temperature = value; break;
        case 'topP': if (value < 0 || value > 1) throw bad(); options.top_p = value; break;
        case 'maxOutputTokens': if (!Number.isSafeInteger(value) || value <= 0 || value > 65536) throw bad(); options.num_predict = value; break;
        case 'frequencyPenalty': if (value < -2 || value > 2) throw bad(); options.frequency_penalty = value; break;
        case 'presencePenalty': if (value < -2 || value > 2) throw bad(); options.presence_penalty = value; break;
        case 'seed': if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647) throw bad(); options.seed = value; break;
        default: throw bad();
      }
    }
  }
  // In particular, don't silently discard the first chapters or middle of
  // the prompt if the context is too small. Report the provider's failure.
  const body: Obj = { model: name + ':local', messages, stream: true, think: false, truncate: false, shift: false };
  if (Object.keys(options).length) body.options = options;
  if (Buffer.byteLength(JSON.stringify(body)) > maxRequestBytes) throw bad();
  return body;
}
async function* ndjson(response: OllamaResponse, signal: AbortSignal): AsyncGenerator<Obj> {
  // Native /api/chat returns one JSON object per line. Bound both pending
  // line bytes and response bytes; preserve UTF-8 across arbitrary TCP splits.
  if (response.status !== 200 || response.contentType.split(';')[0]?.trim().toLowerCase() !== 'application/x-ndjson') throw bad();
  let parts: Buffer[] = [];
  let lineBytes = 0;
  let total = 0;
  const append = (piece: Buffer) => {
    lineBytes += piece.length;
    if (lineBytes > lineLimit) throw bad();
    if (piece.length) parts.push(piece);
  };
  for await (const chunk of response.bytes) {
    signal.throwIfAborted();
    if (!(chunk instanceof Uint8Array) || (total += chunk.byteLength) > streamLimit) throw bad();
    const bytes = Buffer.from(chunk);
    let start = 0;
    for (let next = bytes.indexOf(10, start); next !== -1; next = bytes.indexOf(10, start)) {
      append(bytes.subarray(start, next));
      if (lineBytes) yield json(Buffer.concat(parts, lineBytes));
      parts = [];
      lineBytes = 0;
      start = next + 1;
    }
    append(bytes.subarray(start));
  }
  signal.throwIfAborted();
  if (lineBytes) yield json(Buffer.concat(parts, lineBytes));
}
function validCount(x: unknown): x is number {
  return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
}
/**
 * Opt-in adapter factory. Caller must register it explicitly. A supplied
 * transport is only for in-process synthetic tests; no external request can
 * change the production transport or its destination.
 */
export function createOllamaLocalAdapter(options?: OllamaLocalOptions): AgentAdapter {
  const limits = limitsFor(options);
  const transport = options?.transport ?? directTransport(limits);
  return {
    id, simulated: false,
    async discover(externalSignal?: AbortSignal): Promise<AgentDiscovery> {
      const cleanup = new AbortController();
      const signal = withDeadline(AbortSignal.any(externalSignal ? [externalSignal, cleanup.signal] : [cleanup.signal]), discoveryMs);
      try {
        await requireCloudDisabled(transport, signal);
        const names = await installedLocalNames(transport, signal);
        const supported: string[] = [];
        // Bound concurrent metadata calls. No generation, pull, auth or config
        // endpoint is touched, and full metadata never leaves this process.
        for (let i = 0; i < names.length; i += 4) {
          const batch = names.slice(i, i + 4);
          const result = await Promise.all(batch.map(async name => await supportsLocalChat(transport, name, signal)));
          batch.forEach((name, n) => { if (result[n]) supported.push(name); });
        }
        await requireCloudDisabled(transport, signal);
        return {
          id, name: 'Ollama', status: 'ready', simulated: false,
          models: supported.map(modelInfo), installStatus: 'unknown', authStatus: 'not_required',
          policy: { state: 'local_only', reasonCode: 'local_inference_verified', docsURL },
          capabilities: { discovery: 'local-api', generation: true, streaming: true, cancellation: true, tools: false },
          note: 'Local-only inference. Only installed, explicit local text models are listed.',
          membership: null, grantedCredits: null,
        };
      } catch {
        externalSignal?.throwIfAborted();
        return blocked();
      } finally {
        // A single malformed response must release the other in-flight probes.
        cleanup.abort();
      }
    },
    async *generate(input: GenerationInput, externalSignal: AbortSignal): AsyncGenerator<string, GenerationResult> {
      const cleanup = new AbortController();
      const signal = withDeadline(AbortSignal.any([externalSignal, cleanup.signal]), limits.totalTimeoutMs);
      let response: OllamaResponse | undefined;
      try {
        signal.throwIfAborted();
        if (input.model.agentId !== id || input.model.simulated !== false || !input.model.id.startsWith(id + ':')) throw new RegistryError('model_not_found');
        const name = input.model.id.slice(id.length + 1);
        if (!isLocalName(name)) throw new RegistryError('model_not_found');
        // Validate all caller data before metadata requests. Re-verify only
        // the selected model and live cloud policy just before sending text.
        const body = chatBody(input, name, limits.maxRequestBytes);
        const probeSignal = withDeadline(signal, discoveryMs);
        await requireCloudDisabled(transport, probeSignal);
        if (!(await installedLocalNames(transport, probeSignal)).includes(name) ||
            !await supportsLocalChat(transport, name, probeSignal)) throw new RegistryError('model_not_found');
        await requireCloudDisabled(transport, probeSignal);
        signal.throwIfAborted();
        response = await transport('/api/chat', body, signal);
        let final: GenerationResult | undefined;
        let visible = false;
        for await (const event of ndjson(response, signal)) {
          // A provider must neither switch models nor surface tools/image data.
          if (final || hasRemote(event) || (event.model !== name && event.model !== name + ':local') ||
              typeof event.done !== 'boolean' || !object(event.message) ||
              event.message.role !== 'assistant' || !isWellFormedText(event.message.content) ||
              Object.hasOwn(event.message, 'images') || Object.hasOwn(event, 'images') || Object.hasOwn(event, 'tool_calls') ||
              (Object.hasOwn(event.message, 'tool_calls') && (!Array.isArray(event.message.tool_calls) || event.message.tool_calls.length !== 0))) throw bad();
          if (event.done) {
            if (event.done_reason !== 'stop' && event.done_reason !== 'length') throw bad();
            final = { finishReason: event.done_reason };
            if (validCount(event.prompt_eval_count) && validCount(event.eval_count)) {
              final.usage = { promptTokens: event.prompt_eval_count, completionTokens: event.eval_count };
            }
          }
          // Never forward internal thinking traces or other response fields.
          if (event.message.content.trim()) visible = true;
          if (event.message.content.length) yield event.message.content;
        }
        signal.throwIfAborted();
        // HTTP 200 is not success without a terminal frame and visible text.
        if (!final || !visible) throw bad();
        return final;
      } catch (error) {
        externalSignal.throwIfAborted();
        if (error instanceof RegistryError) throw error;
        throw bad();
      } finally { cleanup.abort(); response?.close(); }
    },
  };
}
