import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const tokenPrefix = 'lak_client_';
const tokenPattern = /^lak_client_[A-Za-z0-9_-]{43}$/;
const modelPattern = /^[a-z][a-z0-9-]{0,47}:[A-Za-z0-9][A-Za-z0-9._:/+-]{0,191}$/;
const maxActive = 32;
const defaultTTL = 86_400;
const minTTL = 300;
const maxTTL = 604_800;
const requestWindowMs = 60_000;
const policyFields = new Set(['label','maxConcurrent','maxRequestsPerMinute','maxRequestsTotal','maxOutputTokens']);
const unsafeLabel = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

export interface ClientKeyPolicyInput {
  label?: string;
  maxConcurrent?: number;
  maxRequestsPerMinute?: number;
  maxRequestsTotal?: number;
  maxOutputTokens?: number;
}

export interface ClientKeyPolicy {
  readonly label: string | null;
  readonly maxConcurrent: number;
  readonly maxRequestsPerMinute: number;
  readonly maxRequestsTotal: number | null;
  readonly maxOutputTokens: number | null;
}

export interface ClientKeyUsage {
  readonly accepted: number;
  readonly active: number;
  readonly requestsInWindow: number;
  readonly remainingTotal: number | null;
}

export interface ClientKeyInfo {
  readonly id: string;
  readonly modelId: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly policy: ClientKeyPolicy;
  readonly usage: ClientKeyUsage;
}

export type ClientKeyErrorCode =
  | 'key_limit' | 'invalid_ttl' | 'invalid_model_id' | 'invalid_policy'
  | 'client_key_expired' | 'client_concurrency_limit' | 'client_rate_limit' | 'client_budget_exhausted';
export class ClientKeyError extends Error {
  readonly code: ClientKeyErrorCode;
  constructor(code: ClientKeyErrorCode) {
    const messages: Record<ClientKeyErrorCode, string> = {
      key_limit: 'The active client key limit has been reached. Revoke an unused key before creating another.',
      invalid_ttl: 'Client key lifetime must be an integer between 300 and 604800 seconds.',
      invalid_model_id: 'Choose an exact source-qualified model ID.',
      invalid_policy: 'Client policy contains unsupported or out-of-range values.',
      client_key_expired: 'The client key is no longer active.',
      client_concurrency_limit: 'The client key has reached its active request limit.',
      client_rate_limit: 'The client key has reached its rolling one-minute request limit.',
      client_budget_exhausted: 'The client key has exhausted its total local request budget.',
    };
    super(messages[code]);
    this.name = 'ClientKeyError';
    this.code = code;
  }
}

interface Entry {
  readonly info: Omit<ClientKeyInfo, 'usage'>;
  readonly deadline: number;
  accepted: number;
  active: number;
  /** Accepted timestamps only; bounded by the per-key minute cap. */
  readonly recent: number[];
}

function digest(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function parsePolicy(input: ClientKeyPolicyInput = {}): ClientKeyPolicy {
  if (typeof input !== 'object' || input === null || Array.isArray(input) ||
      (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null) ||
      Object.keys(input).some(key => !policyFields.has(key))) throw new ClientKeyError('invalid_policy');
  let label: string | null = null;
  if (input.label !== undefined) {
    if (typeof input.label !== 'string' || input.label.length > 96 ||
        Array.from(input.label).length > 48 || unsafeLabel.test(input.label)) {
      throw new ClientKeyError('invalid_policy');
    }
    label = input.label.trim() || null;
  }
  const bounded = (value: number | undefined, max: number, fallback: number | null): number | null => {
    if (value === undefined) return fallback;
    if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new ClientKeyError('invalid_policy');
    return value;
  };
  return Object.freeze({
    label,
    maxConcurrent: bounded(input.maxConcurrent, 8, 2)!,
    maxRequestsPerMinute: bounded(input.maxRequestsPerMinute, 120, 60)!,
    maxRequestsTotal: bounded(input.maxRequestsTotal, 10_000, null),
    maxOutputTokens: bounded(input.maxOutputTokens, 65_536, null),
  });
}

function snapshot(entry: Entry): ClientKeyInfo {
  const policy = Object.freeze({ ...entry.info.policy });
  const usage: ClientKeyUsage = Object.freeze({
    accepted: entry.accepted,
    active: entry.active,
    requestsInWindow: entry.recent.length,
    remainingTotal: policy.maxRequestsTotal === null ? null : policy.maxRequestsTotal - entry.accepted,
  });
  return Object.freeze({ ...entry.info, policy, usage });
}

/**
 * Ephemeral, one-model credentials. Plaintext exists only in the issue
 * result and in the caller-provided authentication argument; the store never
 * retains it. No disk persistence, environment access, logs, or account SDKs.
 */
export class ClientKeyStore {
  readonly #entries = new Map<string, Entry>();
  readonly #maxKeys: number;
  readonly #wallNow: () => number;
  readonly #monotonicNow: () => number;
  readonly #syntheticWallOnly: boolean;
  #anchor: { wall: number; monotonic: number; lastMonotonic: number } | undefined;

  constructor(opts: { maxKeys?: number; now?: () => number; monotonicNow?: () => number } = {}) {
    const maxKeys = opts.maxKeys ?? maxActive;
    if (!Number.isSafeInteger(maxKeys) || maxKeys < 1 || maxKeys > maxActive) {
      throw new RangeError('maxKeys must be an integer between 1 and 32.');
    }
    this.#maxKeys = maxKeys;
    if (opts.now !== undefined && typeof opts.now !== 'function') throw new TypeError('now must be a function.');
    if (opts.monotonicNow !== undefined && typeof opts.monotonicNow !== 'function') throw new TypeError('monotonicNow must be a function.');
    // Production uses independent wall and monotonic clocks. Supplying only a
    // synthetic wall clock preserves deterministic tests; tests exercising
    // real elapsed-time semantics inject both epoch-ms and monotonic-ms.
    this.#syntheticWallOnly = opts.now !== undefined && opts.monotonicNow === undefined;
    this.#wallNow = opts.now ?? Date.now;
    this.#monotonicNow = opts.monotonicNow ?? (opts.now ? () => 0 : () => performance.now());
  }

  #purgeExpired(): { now: number; rateNow: number } {
    let now: number, rateNow: number;
    try {
      const wall = this.#wallNow();
      const monotonic = this.#monotonicNow();
      const maxWall = 8_640_000_000_000_000 - maxTTL * 1000;
      if (!Number.isSafeInteger(wall) || wall < 0 || wall > maxWall ||
          !Number.isFinite(monotonic) || monotonic < 0 || monotonic > Number.MAX_SAFE_INTEGER ||
          (this.#anchor && monotonic < this.#anchor.lastMonotonic)) {
        throw new Error('Invalid clock');
      }
      // At each observation take max(wall, previousEffective + elapsedMono).
      // Re-anchor when wall runs ahead. This equivalent anchored calculation
      // keeps fractional elapsed time, avoiding repeated truncation or
      // rounding to a large epoch on every fast authentication call.
      const projected = this.#anchor ? this.#anchor.wall + (monotonic - this.#anchor.monotonic) : wall;
      now = Math.max(wall, projected);
      if (!Number.isFinite(now) || now > maxWall) throw new Error('Invalid effective clock');
      // A wall jump can shorten TTL, but cannot grant a fresh rate window
      // before 60 seconds of monotonic elapsed time in production.
      rateNow = this.#syntheticWallOnly ? now : monotonic;
      if (!this.#anchor || wall > projected) {
        this.#anchor = { wall, monotonic, lastMonotonic: monotonic };
      } else {
        this.#anchor.lastMonotonic = monotonic;
      }
    } catch {
      // Clock failure cannot leave an indefinitely valid key in memory.
      this.#entries.clear();
      this.#anchor = undefined;
      throw new Error('Client key clock is unavailable.');
    }
    for (const [hash, entry] of this.#entries) {
      if (now >= entry.deadline) {
        this.#entries.delete(hash);
      } else {
        while (entry.recent.length && entry.recent[0]! <= rateNow - requestWindowMs) entry.recent.shift();
      }
    }
    return { now, rateNow };
  }

  /** Existence/readiness of the chosen model is verified by the issuing API. */
  issue(exactModelId: string, ttlSeconds = defaultTTL, policyInput?: ClientKeyPolicyInput): { client: ClientKeyInfo; key: string } {
    // Represent issuance metadata in whole ISO milliseconds. Flooring here
    // can only shorten validity by <1ms; the internal clock retains fractions.
    const now = Math.floor(this.#purgeExpired().now);
    if (typeof exactModelId !== 'string' || !modelPattern.test(exactModelId)) {
      throw new ClientKeyError('invalid_model_id');
    }
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < minTTL || ttlSeconds > maxTTL) {
      throw new ClientKeyError('invalid_ttl');
    }
    const policy = parsePolicy(policyInput);
    if (this.#entries.size >= this.#maxKeys) throw new ClientKeyError('key_limit');

    let key: string, hash: string, id: string;
    do {
      key = tokenPrefix + randomBytes(32).toString('base64url');
      hash = digest(key);
    } while (this.#entries.has(hash));
    do {
      id = randomUUID();
    } while ([...this.#entries.values()].some(entry => entry.info.id === id));

    const deadline = now + ttlSeconds * 1000;
    const info = Object.freeze({
      id, modelId: exactModelId, createdAt: new Date(now).toISOString(), expiresAt: new Date(deadline).toISOString(), policy,
    });
    const entry: Entry = { info, deadline, accepted: 0, active: 0, recent: [] };
    this.#entries.set(hash, entry);
    return { client: snapshot(entry), key };
  }

  /** Raw bearer value only (do not pass the "Bearer " header prefix). */
  authenticate(givenBearerToken: string): ClientKeyInfo | null {
    this.#purgeExpired();
    if (typeof givenBearerToken !== 'string' || !tokenPattern.test(givenBearerToken)) return null;
    const entry = this.#entries.get(digest(givenBearerToken));
    return entry ? snapshot(entry) : null;
  }

  list(): ClientKeyInfo[] {
    this.#purgeExpired();
    return [...this.#entries.values()].map(snapshot);
  }

  /** Same effective clock as authentication; null after expiry or revocation. */
  remainingMs(id: string): number | null {
    const { now } = this.#purgeExpired();
    for (const entry of this.#entries.values()) {
      // Round a positive remainder UP so a caller's timeout cannot fire early.
      if (entry.info.id === id) return Math.ceil(entry.deadline - now);
    }
    return null;
  }

  /**
   * Admit one attempted request (including later failure/cancel). Synchronous
   * check-and-increment makes all three limits atomic across concurrent HTTP
   * requests in this process. The release never refunds rate/total usage.
   */
  beginRequest(id: string): () => void {
    const { rateNow } = this.#purgeExpired();
    const entry = [...this.#entries.values()].find(candidate => candidate.info.id === id);
    if (!entry) throw new ClientKeyError('client_key_expired');
    const policy = entry.info.policy;
    if (entry.active >= policy.maxConcurrent) throw new ClientKeyError('client_concurrency_limit');
    if (entry.recent.length >= policy.maxRequestsPerMinute) throw new ClientKeyError('client_rate_limit');
    if (policy.maxRequestsTotal !== null && entry.accepted >= policy.maxRequestsTotal) throw new ClientKeyError('client_budget_exhausted');
    entry.accepted++;
    entry.active++;
    entry.recent.push(rateNow);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.active--;
    };
  }

  revoke(id: string): boolean {
    this.#purgeExpired();
    for (const [hash, entry] of this.#entries) {
      if (entry.info.id === id) return this.#entries.delete(hash);
    }
    return false;
  }
}

