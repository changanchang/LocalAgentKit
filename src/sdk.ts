/**
 * In-process, server-side Node SDK. No listener, admin key, credential lookup
 * or configuration file discovery. The host application is the trust boundary;
 * do not give this object to untrusted code.
 */
import { ConfigError, parseConfig, type RuntimeConfig } from './config.ts';
import { AgentRegistry, RegistryError, createDemoAdapters, createDiscoveryAdapters } from './core/index.ts';
import type { AgentDiscovery, AgentModel, GenerationResult } from './core/types.ts';
import { GenerationPolicyError, isAuthorizedRoute, normalizeTerminal, prepareGenerationParameters, validateTextPiece } from './core/generation-policy.ts';
import { createConfiguredLocalAdapters } from './local-runtimes.ts';
import { ChatRequestError, fitUtf8Prefix, parseChatRequest, type ParsedChatRequest } from './http/chat-request.ts';

/** These settings are instance-scoped. Only explicitly reviewed providers exist. */
export type LocalAgentKitOptions = Partial<Pick<RuntimeConfig, 'idleTimeoutMs' | 'totalTimeoutMs' | 'maxConcurrent' | 'maxBodyBytes' | 'maxOutputChars'>> & {
  providers?: Partial<RuntimeConfig['providers']>;
};
export interface LocalAgentKitCallOptions { signal?: AbortSignal }
export interface LocalAgentKitMessage {
  role: 'system' | 'developer' | 'user' | 'assistant';
  content: string | readonly { type: 'text'; text: string }[];
}
export interface LocalAgentKitRequest {
  model: string;
  messages: readonly LocalAgentKitMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  seed?: number;
}
export interface LocalAgentKitUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}
export interface LocalAgentKitResult {
  model: string;
  text: string;
  simulated: boolean;
  finishReason: 'stop' | 'length';
  usage: LocalAgentKitUsage | null;
}
export type LocalAgentKitStreamEvent =
  | { type: 'delta'; text: string }
  | ({ type: 'done' } & Omit<LocalAgentKitResult, 'text'>);
export type LocalAgentKitModel = AgentModel;
export type LocalAgentKitDiscovery = AgentDiscovery;

export interface LocalAgentKit {
  discover(options?: LocalAgentKitCallOptions): Promise<LocalAgentKitDiscovery[]>;
  listModels(options?: LocalAgentKitCallOptions): Promise<LocalAgentKitModel[]>;
  generate(request: LocalAgentKitRequest, options?: LocalAgentKitCallOptions): Promise<LocalAgentKitResult>;
  stream(request: LocalAgentKitRequest, options?: LocalAgentKitCallOptions): AsyncIterableIterator<LocalAgentKitStreamEvent>;
  /** Cancel every in-flight operation and wait for generation iterator cleanup. */
  close(): Promise<void>;
}

/** Stable, redacted failure; no provider response, prompt or stack cause. */
export class LocalAgentKitError extends Error {
  readonly code: string;
  readonly status: number;
  readonly param: string | null;
  constructor(status: number, code: string, message: string, param: string | null = null) {
    super(message);
    this.name = 'LocalAgentKitError';
    this.code = code;
    this.status = status;
    this.param = param;
  }
}
const sdkFields = new Set(['providers','idleTimeoutMs','totalTimeoutMs','maxConcurrent','maxBodyBytes','maxOutputChars']);
const requestFields = new Set(['model','messages','temperature','top_p','max_tokens','max_completion_tokens','frequency_penalty','presence_penalty','seed']);
const callFields = new Set(['signal']);
const providerFields = new Set(['ollamaLocal','llamacppLocal','mlxLocal']);
const attestationFields = new Set(['modelAlias','trustedLocalSingleModel']);
const maxMetadataConcurrent = 4;
const tooLarge = () => new LocalAgentKitError(413,'request_too_large','Request body exceeds the local limit.');
const closedError = () => new LocalAgentKitError(503,'sdk_closed','LocalAgentKit instance is closed.');
const cancelled = () => new LocalAgentKitError(499,'cancelled','Local operation was cancelled.');
const badRequest = () => new LocalAgentKitError(400,'invalid_request','Expected a JSON-compatible request object.');
const invalidOption = () => new LocalAgentKitError(400,'invalid_options','Unsupported SDK option.');

function plain(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

/** Reject accessors, symbols, non-enumerable options and unknown fields. */
function checkedFields(value: unknown, fields: ReadonlySet<string>, fail: () => Error): asserts value is Record<string,unknown> {
  if (!plain(value)) throw fail();
  for (const key of Reflect.ownKeys(value)) {
    const d = Object.getOwnPropertyDescriptor(value,key);
    if (typeof key !== 'string' || !fields.has(key) || !d?.enumerable || !('value' in d)) throw fail();
  }
}
function optionSnapshot(options: unknown): RuntimeConfig {
  checkedFields(options,sdkFields,invalidOption);
  const copy = {...options};
  if (copy.providers !== undefined) {
    checkedFields(copy.providers,providerFields,invalidOption);
    const providers = {...copy.providers};
    for (const name of ['llamacppLocal','mlxLocal'] as const) {
      const local = providers[name];
      if (local !== undefined && local !== false) {
        checkedFields(local,attestationFields,invalidOption);
        providers[name] = {...local};
      }
    }
    copy.providers = providers;
  }
  return parseConfig(copy);
}
function readSignal(options: unknown): AbortSignal | undefined {
  if (options === undefined) return undefined;
  checkedFields(options,callFields,invalidOption);
  const signal = options.signal;
  if (signal !== undefined && !(signal instanceof AbortSignal)) throw invalidOption();
  return signal;
}

/** Snapshot data before routing: never invoke a request's getters/toJSON. */
function requestSnapshot(request: unknown, byteLimit: number): ParsedChatRequest {
  checkedFields(request,requestFields,() => new LocalAgentKitError(400,'unsupported_or_invalid_parameter','Only the SDK text request fields are supported.','request'));
  // Early bound recursion/allocation (and avoid walking an arbitrary cyclic
  // object). Exact wire-size accounting follows on the validated snapshot.
  let budget = byteLimit;
  function charge(n: number) { budget -= n; if (budget < 0) throw tooLarge(); }
  function copy(value: unknown, depth: number): unknown {
    if (depth > 8) throw badRequest();
    if (typeof value === 'string') { charge(Buffer.byteLength(value,'utf8')); return value; }
    if (value === null || typeof value === 'boolean' || value === undefined) { charge(1); return value; }
    if (typeof value === 'number') { if (!Number.isFinite(value)) throw badRequest(); charge(1); return value; }
    if (Array.isArray(value)) {
      charge(value.length);
      if (Object.getPrototypeOf(value) !== Array.prototype || Reflect.ownKeys(value).length !== value.length + 1) throw badRequest();
      const out: unknown[] = [];
      for (let i = 0; i < value.length; i++) {
        const d = Object.getOwnPropertyDescriptor(value,String(i));
        if (!d?.enumerable || !('value' in d) || d.value === undefined) throw badRequest();
        out.push(copy(d.value,depth+1));
      }
      return out;
    }
    if (!plain(value)) throw badRequest();
    const out: Record<string,unknown> = Object.create(null);
    for (const key of Reflect.ownKeys(value)) {
      const d = Object.getOwnPropertyDescriptor(value,key);
      if (typeof key !== 'string' || !d?.enumerable || !('value' in d)) throw badRequest();
      charge(Buffer.byteLength(key,'utf8')+1);
      out[key] = copy(d.value,depth+1);
    }
    return out;
  }
  const snapshot = copy(request,0);
  if (Buffer.byteLength(JSON.stringify(snapshot),'utf8') > byteLimit) throw tooLarge();
  return parseChatRequest(snapshot);
}

function normalize(error: unknown): LocalAgentKitError {
  if (error instanceof LocalAgentKitError) return error;
  if (error instanceof ChatRequestError || error instanceof GenerationPolicyError)
    return new LocalAgentKitError(error.status,error.code,error.message,error.param);
  if (error instanceof RegistryError) {
    if (error.code === 'invalid_model_id' || error.code === 'model_not_found')
      return new LocalAgentKitError(404,'model_not_found','Select an exact model ID from listModels().','model');
    return new LocalAgentKitError(503,'agent_unavailable','The selected agent is unavailable. No other model was tried.','model');
  }
  // Adapters also use redacted local-runtime failures. Never copy messages.
  if (typeof error === 'object' && error !== null && 'code' in error &&
      (error.code === 'local_inference_unavailable' || error.code === 'ollama_unavailable'))
    return new LocalAgentKitError(503,'local_inference_unavailable','Local-runtime verification failed. No request was rerouted.','model');
  return new LocalAgentKitError(500,'internal_error','Local operation failed. No other account or model was tried.');
}

/** Bound caller waiting without treating a late provider result as success. */
async function abortRace<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  let onAbort: () => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort',onAbort,{once:true});
    if (signal.aborted) onAbort();
  });
  try {
    const value = await Promise.race([work,interrupted]);
    signal.throwIfAborted();
    return value;
  } finally { signal.removeEventListener('abort',onAbort); }
}

type Iterator = AsyncIterator<string,GenerationResult | void>;
interface Operation {
  signal: AbortSignal;
  abort(reason: LocalAgentKitError): void;
  cleanup(): Promise<boolean>;
  setIterator(iterator: Iterator): void;
  setProbe(probe: Promise<unknown>): void;
  resetIdle(): void;
  assertActive(): void;
}

/**
 * Explicit factories only; no injectable adapter, custom endpoint/CLI,
 * administrator key, file path or automatic provider routing.
 */
export async function createLocalAgentKit(options: LocalAgentKitOptions = {}): Promise<LocalAgentKit> {
  let config: RuntimeConfig;
  try {
    config = optionSnapshot(options);
  } catch (error) {
    if (error instanceof ConfigError) throw new LocalAgentKitError(400,'invalid_options',error.message);
    throw normalize(error);
  }
  let local: Awaited<ReturnType<typeof createConfiguredLocalAdapters>>;
  let localAdapters: Map<string,(typeof local)[number]>;
  let registry: AgentRegistry;
  try {
    local = await createConfiguredLocalAdapters(config);
    localAdapters = new Map(local.map(adapter => [adapter.id,adapter]));
    registry = new AgentRegistry([
      ...createDemoAdapters(),
      ...createDiscoveryAdapters().filter(adapter => !localAdapters.has(adapter.id)),
      ...local,
    ], { localInferenceAdapters: local, discoveryTimeoutMs: local.length ? 10_000 : 3000 });
  } catch {
    throw new LocalAgentKitError(500,'initialization_failed','Unable to initialize the reviewed local SDK runtime.');
  }
  const operations = new Set<Operation>();
  let active = 0;
  let metadataActive = 0;
  let closed = false;
  let closing: Promise<void> | undefined;

  function begin(caller: AbortSignal | undefined, generation: boolean): Operation {
    if (closed) throw closedError();
    if (caller?.aborted) throw cancelled();
    if (generation && active >= config.maxConcurrent)
      throw new LocalAgentKitError(429,'local_busy','All local SDK slots are busy. Retry manually.');
    if (!generation && metadataActive >= maxMetadataConcurrent)
      throw new LocalAgentKitError(429,'metadata_busy','Local model metadata slots are busy. Retry manually.');
    const ctl = new AbortController();
    let iterator: Iterator | undefined;
    let probe: Promise<unknown> | undefined;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let total: ReturnType<typeof setTimeout> | undefined;
    let cleaning: Promise<boolean> | undefined;
    const stop = () => ctl.abort(cancelled());
    // Explicitly close even when the consumer abandoned a generator suspended
    // at a delta. A concurrency slot remains reserved until return settles.
    const onAbort = () => { void cleanup(); };

    function cleanup(): Promise<boolean> {
      if (cleaning) return cleaning;
      clearTimeout(idle);
      clearTimeout(total);
      cleaning = Promise.resolve().then(async () => {
        let ok = true;
        try {
          if (iterator?.return) await iterator.return();
          // Hold the metadata slot until the underlying registry probe, not
          // merely an abortRace waiter, has settled.
          if (probe) await probe.catch(()=>{});
        }
        catch { ok = false; }
        finally {
          caller?.removeEventListener('abort',stop);
          ctl.signal.removeEventListener('abort',onAbort);
          operations.delete(op);
          if (generation) active--; else metadataActive--;
        }
        return ok;
      });
      return cleaning;
    }
    const op: Operation = {
      signal: ctl.signal,
      abort: reason => ctl.abort(reason),
      cleanup,
      setIterator(value) { ctl.signal.throwIfAborted(); iterator = value; },
      setProbe(value) { probe = value; },
      resetIdle() {
        ctl.signal.throwIfAborted();
        if (!generation) return;
        clearTimeout(idle);
        idle = setTimeout(() => ctl.abort(new LocalAgentKitError(504,'idle_timeout','No model output within the idle time limit.')),config.idleTimeoutMs);
      },
      assertActive() {
        ctl.signal.throwIfAborted();
        if (closed) throw closedError();
        if (caller?.aborted) throw cancelled();
      },
    };
    operations.add(op);
    if (generation) active++; else metadataActive++;
    ctl.signal.addEventListener('abort',onAbort,{once:true});
    caller?.addEventListener('abort',stop,{once:true});
    if (caller?.aborted) stop();
    if (generation && !ctl.signal.aborted) {
      total = setTimeout(() => ctl.abort(new LocalAgentKitError(504,'total_timeout','Generation exceeded the total time limit.')),config.totalTimeoutMs);
      op.resetIdle();
    }
    return op;
  }

  async function discover(options?: LocalAgentKitCallOptions): Promise<LocalAgentKitDiscovery[]> {
    const op = begin(readSignal(options),false);
    try {
      const probe = registry.discover(op.signal);
      op.setProbe(probe);
      const catalog = await abortRace(probe,op.signal);
      op.assertActive();
      return catalog;
    } catch (error) {
      throw normalize(op.signal.aborted ? op.signal.reason : error);
    } finally { await op.cleanup(); }
  }
  async function listModels(options?: LocalAgentKitCallOptions): Promise<LocalAgentKitModel[]> {
    return (await discover(options)).flatMap(agent => agent.models);
  }

  async function* run(input: ParsedChatRequest, caller: AbortSignal | undefined, started: (operation: Operation) => void): AsyncIterableIterator<LocalAgentKitStreamEvent> {
    const op = begin(caller,true);
    started(op);
    let complete = false;
    try {
      const {adapter,model} = await abortRace(registry.resolve(input.model,op.signal),op.signal);
      op.assertActive();
      if (!isAuthorizedRoute(localAdapters,adapter,model))
        throw new LocalAgentKitError(403,'real_agent_disabled','This real account or model is not authorized by LocalAgentKit.','model');
      const parameters = prepareGenerationParameters(input,model);
      const iterator = adapter.generate({model,messages:input.messages,parameters},op.signal)[Symbol.asyncIterator]();
      op.setIterator(iterator);
      let remainingBytes = model.simulated ? input.maxOutputBytes : undefined;
      let outputLength = 0;
      let visible = false;
      let prefix = '';
      let terminal: ReturnType<typeof normalizeTerminal> = {finishReason:'stop',usage:null};
      while (true) {
        op.assertActive();
        const next = await abortRace(Promise.resolve(iterator.next()),op.signal);
        op.assertActive();
        if (next.done) { terminal = normalizeTerminal(next.value,!model.simulated); break; }
        let piece = validateTextPiece(next.value);
        if (!piece.length) continue;
        let truncated = false;
        if (remainingBytes !== undefined) {
          const fit = fitUtf8Prefix(piece,remainingBytes);
          remainingBytes -= fit.bytes;
          piece = fit.text;
          truncated = fit.truncated;
        }
        outputLength += piece.length;
        if (outputLength > config.maxOutputChars)
          throw new LocalAgentKitError(502,'output_limit','Local output size limit exceeded.');
        if (piece.trim()) op.resetIdle();
        if (!visible) {
          prefix += piece;
          visible = !!piece.trim();
          if (visible) { yield {type:'delta',text:prefix}; prefix = ''; }
        } else if (piece) yield {type:'delta',text:piece};
        if (truncated) { terminal={finishReason:'length',usage:null}; break; }
      }
      // Match gateway empty handling: a deliberate length cap may yield no
      // visible characters; all other empty/whitespace responses are failures.
      if (!visible && terminal.finishReason !== 'length')
        throw new LocalAgentKitError(502,'empty_output','Selected adapter returned no visible text.');
      op.assertActive();
      if (prefix) yield {type:'delta',text:prefix};
      op.assertActive();
      if (!await op.cleanup()) throw new LocalAgentKitError(502,'cleanup_failed','Local generation cleanup failed.');
      op.assertActive();
      complete = true;
      yield {type:'done',model:model.id,simulated:model.simulated,...terminal};
    } catch (error) {
      throw normalize(op.signal.aborted ? op.signal.reason : error);
    } finally {
      // Covers exceptions and for-await break/return. An already completed
      // request needs no cancellation and has released its slot before done.
      if (!complete) op.abort(cancelled());
      await op.cleanup();
    }
  }

  function stream(request: LocalAgentKitRequest, options?: LocalAgentKitCallOptions): AsyncIterableIterator<LocalAgentKitStreamEvent> {
    // Keep all admission and parsing errors on the async iterator's error
    // path. Snapshot immediately so later mutation cannot change routing.
    try {
      if (closed) throw closedError();
      const caller = readSignal(options);
      if (caller?.aborted) throw cancelled();
      let operation: Operation | undefined;
      const iterator = run(requestSnapshot(request,config.maxBodyBytes),caller,op=>{operation=op;});
      // Async-generator return() normally queues behind a pending next().
      // Cancel the provider first so an explicit iterator return never has
      // to wait for a slow first token (or a slow inter-token interval).
      return {
        next: () => iterator.next(),
        return(value?: unknown) { operation?.abort(cancelled()); return iterator.return!(value); },
        throw(error?: unknown) { operation?.abort(cancelled()); return iterator.throw!(error); },
        [Symbol.asyncIterator]() { return this; },
      };
    } catch (error) {
      const failure = normalize(error);
      return (async function* (): AsyncIterableIterator<LocalAgentKitStreamEvent> { throw failure; })();
    }
  }
  async function generate(request: LocalAgentKitRequest, options?: LocalAgentKitCallOptions): Promise<LocalAgentKitResult> {
    let text = '';
    let done: Omit<LocalAgentKitResult,'text'> | undefined;
    for await (const event of stream(request,options)) {
      if (event.type === 'delta') text += event.text;
      else {
        const {type: _type,...summary} = event;
        done = summary;
      }
    }
    if (!done) throw new LocalAgentKitError(502,'invalid_output','Generation did not complete.');
    return {...done,text};
  }
  function close(): Promise<void> {
    if (closing) return closing;
    closed = true;
    const pending = [...operations];
    for (const op of pending) op.abort(closedError());
    closing = Promise.all(pending.map(op=>op.cleanup())).then(()=>{});
    return closing;
  }
  return Object.freeze({discover,listModels,generate,stream,close});
}
