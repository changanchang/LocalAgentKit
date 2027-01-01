import { RegistryError } from './errors.ts';
import { describeBlockedProvider, isPathOnlyDiscoveryAdapter, localInferencePolicyFor, isLocalInferenceProviderId } from './providers.ts';
import type { AgentAdapter, AgentDiscovery, AgentModel, DiscoveryStatus } from './types.ts';

const sourcePattern = /^[a-z][a-z0-9-]{0,47}$/;
const modelPattern = /^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,191}$/;
const statuses = new Set<DiscoveryStatus>(['ready', 'not_installed', 'not_signed_in', 'unknown', 'catalog_error']);
const unsafeText = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

function label(value: unknown, max = 128): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max && !unsafeText.test(value);
}

function splitModelId(value: unknown): [string, string] {
  if (typeof value !== 'string') throw new RegistryError('invalid_model_id');
  const separator = value.indexOf(':');
  const source = value.slice(0, separator);
  const model = value.slice(separator + 1);
  if (separator < 1 || !sourcePattern.test(source) || !modelPattern.test(model)) {
    throw new RegistryError('invalid_model_id');
  }
  return [source, model];
}

function validLocalModel(id: string, model: AgentModel): boolean {
  const localId = model.id.slice(id.length + 1);
  if (id === 'ollama') {
    return localId.length <= 120 &&
      /^[A-Za-z0-9][A-Za-z0-9._-]*:[A-Za-z0-9][A-Za-z0-9._-]*$/.test(localId) &&
      !/(?:^|:)cloud(?:$|[.-])/i.test(localId) && !/-cloud(?::|$)/i.test(localId) && !/:local$/i.test(localId) &&
      model.name === localId;
  }
  if (id === 'llamacpp' || id === 'mlx') {
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(localId) && model.name === localId;
  }
  return false;
}

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** A failed opted-in local probe is different from merely finding a CLI. */
function blockedProjection(id: string, localInferenceAllowed: boolean): AgentDiscovery | undefined {
  const candidate = describeBlockedProvider(id);
  if (!candidate || !localInferenceAllowed || !isLocalInferenceProviderId(id)) return candidate;
  return {
    ...candidate,
    policy: { state: 'blocked', reasonCode: 'isolation_unverified', docsURL: candidate.policy!.docsURL },
    capabilities: { discovery: 'local-api', generation: false, streaming: false, cancellation: false, tools: false },
  };
}

function validateDiscovery(id: string, data: AgentDiscovery, localInferenceAllowed: boolean): AgentDiscovery {
  if (!data || data.id !== id || !label(data.name) || !statuses.has(data.status) ||
      typeof data.simulated !== 'boolean' || !Array.isArray(data.models) || data.models.length > 4096) {
    throw new Error('Invalid catalog');
  }
  const candidate = blockedProjection(id, localInferenceAllowed);
  const localReason = localInferenceAllowed ? localInferencePolicyFor(id) : undefined;
  const installStatus = data.installStatus === 'found' || data.installStatus === 'not_found' ? data.installStatus : 'unknown';
  if (candidate && !localReason) {
    // Providers are always blocked in the default/path-only registry. Neither
    // an executable nor a mutable or malformed reported catalog grants a route.
    return { ...candidate, installStatus };
  }
  if (candidate && localReason) {
    const policy = data.policy;
    const caps = data.capabilities;
    if (data.simulated || data.status !== 'ready' || data.authStatus !== 'not_required' ||
        policy?.state !== 'local_only' || policy.reasonCode !== localReason ||
        policy.docsURL !== candidate.policy!.docsURL || caps?.discovery !== 'local-api' ||
        caps.generation !== true || caps.streaming !== true || caps.cancellation !== true ||
        caps.tools !== false || data.models.length === 0) {
      return candidate;
    }
  } else if (!data.simulated || data.policy !== undefined) {
    // All other non-simulated adapters are off until a reviewed, explicit
    // integration path is added. No general "enable account" switch.
    throw new Error('Provider not enabled');
  }
  const seen = new Set<string>();
  const models: AgentModel[] = [];
  // A cached or stale catalog must not make an unavailable route selectable.
  if (data.status === 'ready') {
    for (const model of data.models) {
      if (!model || model.agentId !== id || splitModelId(model.id)[0] !== id ||
          seen.has(model.id) || !label(model.name) || model.simulated !== data.simulated ||
          (model.multiplier !== null && (!validNumber(model.multiplier) || localInferenceAllowed)) ||
          (localInferenceAllowed && !validLocalModel(id, model))) {
        throw new Error('Invalid model');
      }
      seen.add(model.id);
      models.push({ id: model.id, name: model.name, agentId: id, simulated: model.simulated, multiplier: model.multiplier });
    }
  }
  if (candidate && localReason) {
    // Build a trusted public projection from known metadata, never upstream
    // note/entitlement/authentication payloads. Local inference has no claimed
    // provider membership or cost multiplier.
    return {
      ...candidate,
      status: 'ready',
      installStatus,
      authStatus: 'not_required',
      policy: { state: 'local_only', reasonCode: localReason, docsURL: candidate.policy!.docsURL },
      capabilities: { discovery: 'local-api', generation: true, streaming: true, cancellation: true, tools: false },
      models,
    };
  }
  const safe: AgentDiscovery = { id, name: data.name, status: data.status, simulated: data.simulated, models };
  if (label(data.entitlement)) safe.entitlement = data.entitlement;
  if (label(data.note, 240)) safe.note = data.note;
  if (data.membership === null || label(data.membership)) safe.membership = data.membership;
  if (data.grantedCredits === null || validNumber(data.grantedCredits)) safe.grantedCredits = data.grantedCredits;
  return safe;
}

/** In-memory routing only. No process-wide active model or account. */
export class AgentRegistry {
  readonly #adapters: ReadonlyMap<string, AgentAdapter>;
  readonly #discoveryTimeoutMs: number;
  readonly #localInferenceAdapters: ReadonlyMap<string, AgentAdapter>;

  constructor(adapters: AgentAdapter[], options: {
    discoveryTimeoutMs?: number;
    localInferenceAdapter?: AgentAdapter;
    localInferenceAdapters?: readonly AgentAdapter[];
  } = {}) {
    const entries = new Map<string, AgentAdapter>();
    for (const adapter of adapters) {
      if (!adapter || typeof adapter.id !== 'string' || !sourcePattern.test(adapter.id) || entries.has(adapter.id) ||
          typeof adapter.discover !== 'function' || typeof adapter.generate !== 'function') {
        throw new TypeError('Adapter IDs must be valid and unique; both adapter methods are required.');
      }
      entries.set(adapter.id, adapter);
    }
    this.#adapters = entries;
    if (options.localInferenceAdapters !== undefined && !Array.isArray(options.localInferenceAdapters)) {
      throw new TypeError('Local inference adapter opt-ins must be an array.');
    }
    const optedIn = new Map<string, AgentAdapter>();
    for (const adapter of [
      ...(options.localInferenceAdapter === undefined ? [] : [options.localInferenceAdapter]),
      ...(options.localInferenceAdapters ?? []),
    ]) {
      if (!adapter || !isLocalInferenceProviderId(adapter.id) ||
          entries.get(adapter.id) !== adapter || adapter.simulated !== false ||
          isPathOnlyDiscoveryAdapter(adapter)) {
        throw new TypeError('Local inference must opt in an exact, registered and reviewed execution adapter.');
      }
      // Legacy singular and new plural may identify the same instance.
      optedIn.set(adapter.id, adapter);
    }
    this.#localInferenceAdapters = optedIn;
    const budget = options.discoveryTimeoutMs ?? 3000;
    if (!Number.isSafeInteger(budget) || budget < 1 || budget > 120_000) throw new RangeError('Invalid discovery timeout.');
    this.#discoveryTimeoutMs = budget;
  }

  async #inspect(id: string, adapter: AgentAdapter, parentSignal?: AbortSignal): Promise<AgentDiscovery> {
    parentSignal?.throwIfAborted();
    const localInferenceAllowed = this.#localInferenceAdapters.get(id) === adapter;
    // Merely registering an unapproved real adapter must not touch a
    // daemon/account as a side effect of listing models. PATH-only adapters
    // are identified by their trusted factory identity, not claimed metadata.
    const blocked = blockedProjection(id, localInferenceAllowed);
    if (!localInferenceAllowed && !isPathOnlyDiscoveryAdapter(adapter)) {
      if (blocked) return blocked;
      if (adapter.simulated === false) return { id, name: id, status: 'catalog_error', simulated: false, models: [] };
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopParent: (() => void) | undefined;
    try {
      const interruption = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('Discovery deadline'));
        }, this.#discoveryTimeoutMs);
        if (parentSignal) {
          stopParent = () => {
            // Propagate real client cancellation to the adapter before
            // releasing its waiting caller. Never downgrade it to catalog error.
            controller.abort(parentSignal.reason);
            reject(parentSignal.reason);
          };
          parentSignal.addEventListener('abort', stopParent, { once: true });
          if (parentSignal.aborted) stopParent();
        }
      });
      // Defer to safely handle synchronous adapter throws without leaving a
      // simultaneously rejected interruption promise with no observer.
      const discovery = Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return adapter.discover(controller.signal);
      });
      const data = await Promise.race([discovery, interruption]);
      parentSignal?.throwIfAborted();
      return validateDiscovery(id, data, localInferenceAllowed);
    } catch {
      parentSignal?.throwIfAborted();
      // Only a redacted state crosses the boundary. Never expose provider
      // diagnostics, filesystem paths, environment strings, or prompt text.
      if (blocked) return { ...blocked, status: 'catalog_error' };
      return { id, name: id, status: 'catalog_error', simulated: adapter.simulated === true, models: [] };
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (stopParent) parentSignal?.removeEventListener('abort', stopParent);
    }
  }

  async discover(signal?: AbortSignal): Promise<AgentDiscovery[]> {
    signal?.throwIfAborted();
    return Promise.all(Array.from(this.#adapters, ([id, adapter]) => this.#inspect(id, adapter, signal)));
  }

  async resolve(modelId: string, signal?: AbortSignal): Promise<{ adapter: AgentAdapter; model: AgentModel }> {
    signal?.throwIfAborted();
    const [source] = splitModelId(modelId);
    const adapter = this.#adapters.get(source);
    if (!adapter) throw new RegistryError('model_not_found');
    const catalog = await this.#inspect(source, adapter, signal);
    signal?.throwIfAborted();
    if (catalog.status !== 'ready') throw new RegistryError('agent_unavailable');
    const model = catalog.models.find(entry => entry.id === modelId);
    if (!model) throw new RegistryError('model_not_found');
    return { adapter, model };
  }
}
