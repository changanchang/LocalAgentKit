/**
 * Metadata-only concurrency gate. Share a currently running exact-ID probe,
 * never serve a cached catalog or use this gate to authorize generation.
 * Callers must authenticate and check their own model scope before joining.
 */
export class MetadataGateError extends Error {
  readonly code = 'metadata_busy';
  constructor() {
    super('Local model metadata slots are busy. Retry manually.');
    this.name = 'MetadataGateError';
  }
}

type Resolver<T> = (id: string, signal: AbortSignal) => Promise<T>;
type Waiter<T> = { succeed: (value: T) => void; fail: (reason: unknown) => void };
type Entry<T> = { controller: AbortController; waiters: Set<Waiter<T>> };
type Outcome<T> = { ok: true; value: T } | { ok: false; reason: unknown };

export type MetadataGateOptions = {
  /** Service lifetime, not an individual HTTP request. */
  signal?: AbortSignal;
  /** Maximum distinct exact-model probes physically in flight. */
  maxInFlight?: number;
  /** Global maximum number of requests waiting, including coalesced ones. */
  maxWaiters?: number;
};

function positiveLimit(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError('Invalid metadata ' + label);
  return value;
}

export class MetadataGate<T> {
  readonly #resolver: Resolver<T>;
  readonly #signal?: AbortSignal;
  readonly #maxInFlight: number;
  readonly #maxWaiters: number;
  readonly #entries = new Map<string, Entry<T>>();
  #waiting = 0;

  constructor(resolver: Resolver<T>, options: MetadataGateOptions = {}) {
    this.#resolver = resolver;
    this.#signal = options.signal;
    this.#maxInFlight = positiveLimit(options.maxInFlight ?? 4, 'slot limit');
    this.#maxWaiters = positiveLimit(options.maxWaiters ?? 32, 'waiter limit');
    const stop = () => {
      for (const entry of this.#entries.values()) {
        // Service shutdown does not depend on an underlying resolver
        // honoring cancellation. Reject and detach all waiting callers.
        entry.controller.abort(this.#signal?.reason);
        for (const waiter of entry.waiters) waiter.fail(this.#signal?.reason);
      }
    };
    this.#signal?.addEventListener('abort', stop, { once: true });
  }

  async resolve(id: string, callerSignal?: AbortSignal): Promise<T> {
    this.#signal?.throwIfAborted();
    callerSignal?.throwIfAborted();
    if (this.#waiting >= this.#maxWaiters) throw new MetadataGateError();

    let entry = this.#entries.get(id);
    if (!entry) {
      if (this.#entries.size >= this.#maxInFlight) throw new MetadataGateError();
      entry = { controller: new AbortController(), waiters: new Set() };
      this.#entries.set(id, entry);
      this.#start(id, entry);
    } else if (entry.controller.signal.aborted) {
      // A cancelled probe still owns its slot until the resolver settles.
      // Do not attach to it or start replacement work to evade the bound.
      throw new MetadataGateError();
    }
    return this.#join(entry, callerSignal);
  }

  #start(id: string, entry: Entry<T>) {
    // Defer to a microtask so the first caller joins before synchronous
    // resolution/throw; if all callers disappear meanwhile, no call occurs.
    const task = Promise.resolve().then(() => {
      entry.controller.signal.throwIfAborted();
      return this.#resolver(id, entry.controller.signal);
    });
    void task.then(
      value => this.#finish(id, entry, { ok: true, value }),
      reason => this.#finish(id, entry, { ok: false, reason }),
    );
  }

  #finish(id: string, entry: Entry<T>, outcome: Outcome<T>) {
    // No TTL result cache: the next request must check current state again.
    if (this.#entries.get(id) === entry) this.#entries.delete(id);
    for (const waiter of entry.waiters) {
      if (outcome.ok) waiter.succeed(outcome.value);
      else waiter.fail(outcome.reason);
    }
  }

  #join(entry: Entry<T>, signal?: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
      let pending = true;
      const detach = () => {
        if (!pending) return false;
        pending = false;
        signal?.removeEventListener('abort', onAbort);
        entry.waiters.delete(waiter);
        this.#waiting--;
        return true;
      };
      const waiter: Waiter<T> = {
        succeed: value => { if (detach()) resolve(value); },
        fail: reason => { if (detach()) reject(reason); },
      };
      const onAbort = () => {
        waiter.fail(signal?.reason);
        if (!entry.waiters.size) entry.controller.abort(signal?.reason);
      };
      entry.waiters.add(waiter);
      this.#waiting++;
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
  }
}

/**
 * Recheck a scoped credential after metadata settles, including on failure.
 * If a key was revoked/expired mid-probe, auth errors take precedence over
 * resolver errors. Never consume another caller's authorization result.
 */
export async function withMetadataReauthentication<T>(
  work: () => Promise<T>,
  reauthenticate: () => void,
): Promise<T> {
  try {
    return await work();
  } finally {
    reauthenticate();
  }
}
