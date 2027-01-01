/**
 * Adapter contract for text-only inference. Discovery MUST NOT generate
 * content, inspect credential stores, or make a billable request.
 */
export type DiscoveryStatus =
  | 'ready'
  | 'not_installed'
  | 'not_signed_in'
  | 'unknown'
  | 'catalog_error';

export interface AgentModel {
  /** Globally qualified ID. Display names are never routing keys. */
  id: string;
  name: string;
  agentId: string;
  simulated: boolean;
  /** A known zero is distinct from an absent or unknown multiplier. */
  multiplier: number | null;
}

export type InstallStatus = 'found' | 'not_found' | 'unknown';
export type AuthStatus = 'unknown' | 'not_signed_in' | 'signed_in' | 'not_required';
export type AgentPolicyReason = 'provider_terms_unverified' | 'isolation_unverified' | 'upstream_terms_unverified' | 'integration_pending';
export type ProviderCategory = 'agent-cli' | 'local-runtime';
export type LocalInferenceReason = 'local_inference_verified' | 'local_operator_attested';
export type AgentPolicy =
  | { state: 'blocked'; reasonCode: AgentPolicyReason; docsURL: string }
  | { state: 'local_only'; reasonCode: LocalInferenceReason; docsURL: string };
export interface AgentCapabilities {
  discovery: 'path-only' | 'local-api';
  generation: boolean;
  streaming: boolean;
  cancellation: boolean;
  tools: false;
}

export interface AgentDiscovery {
  id: string;
  category?: ProviderCategory;
  name: string;
  status: DiscoveryStatus;
  simulated: boolean;
  models: AgentModel[];
  /** PATH evidence only, never OS installation or binary provenance. */
  installStatus?: InstallStatus;
  authStatus?: AuthStatus;
  policy?: AgentPolicy;
  capabilities?: AgentCapabilities;
  /** Pre-sanitized, display-only metadata. Never supply credentials. */
  entitlement?: string;
  note?: string;
  /** Membership and granted credits never imply a model multiplier. */
  membership?: string | null;
  grantedCredits?: number | null;
}

export interface TextMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerationParameters {
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  seed?: number;
}

export interface GenerationInput {
  model: AgentModel;
  messages: TextMessage[];
  /** Optional validated client settings; adapters must reject unsupported real parameters. */
  parameters?: GenerationParameters;
}

/** Optional successful terminal summary supplied by an adapter with real measurements. */
export interface GenerationResult {
  finishReason: 'stop' | 'length';
  usage?: { promptTokens: number; completionTokens: number };
}

export interface AgentAdapter {
  readonly id: string;
  /** Declared identity for degraded discovery, when no catalog is available. */
  readonly simulated?: boolean;
  /** The optional signal allows bounded discovery of future adapters. */
  discover(signal?: AbortSignal): Promise<AgentDiscovery>;
  /**
   * Return fresh, ordered text pieces for this request only. The adapter
   * must release all request resources on abort and iterator return.
   * Model requests must not grant tools, file access, shell commands, MCP, or
   * a shared conversation. A future authorized CLI may serve as transport.
   */
  generate(input: GenerationInput, signal: AbortSignal): AsyncIterable<string, GenerationResult | void>;
}
