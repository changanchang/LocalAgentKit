import type { AgentAdapter, AgentModel, GenerationParameters, GenerationResult } from './types.ts';
import type { ParsedChatRequest } from '../http/chat-request.ts';
import { isLocalInferenceProviderId } from './providers.ts';

/** The same route/output policy applies to both HTTP and embedded SDK callers. */
export class GenerationPolicyError extends Error {
  readonly status: number;
  readonly code: string;
  readonly param: string | null;
  constructor(status: number, code: string, param: string | null, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.param = param;
    this.name = 'GenerationPolicyError';
  }
}

export interface MeasuredUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/** Exact adapter identity and source-qualified model ID are required. */
export function isAuthorizedRoute(
  localAdapters: ReadonlyMap<string, AgentAdapter>,
  adapter: AgentAdapter,
  model: AgentModel,
): boolean {
  return model.simulated || (
    isLocalInferenceProviderId(model.agentId) &&
    localAdapters.get(model.agentId) === adapter &&
    !model.simulated && adapter.id === model.agentId &&
    model.id.startsWith(model.agentId + ':')
  );
}

export function prepareGenerationParameters(
  input: ParsedChatRequest,
  model: AgentModel,
  api: 'chat' | 'responses' = 'chat',
): GenerationParameters {
  const sampling = input.sampling;
  const parameters: GenerationParameters = {};
  if (sampling.temperature !== undefined) parameters.temperature = sampling.temperature;
  if (sampling.top_p !== undefined) parameters.topP = sampling.top_p;
  if (input.maxOutputBytes !== undefined) parameters.maxOutputTokens = input.maxOutputBytes;
  if (sampling.frequency_penalty !== undefined) parameters.frequencyPenalty = sampling.frequency_penalty;
  if (sampling.presence_penalty !== undefined) parameters.presencePenalty = sampling.presence_penalty;
  if (sampling.seed !== undefined) parameters.seed = sampling.seed;
  const invalid = (param: string, message: string): never => {
    throw new GenerationPolicyError(400, 'unsupported_or_invalid_parameter', param, message);
  };
  if (!model.simulated && parameters.maxOutputTokens !== undefined && parameters.maxOutputTokens > 65536) {
    invalid(api === 'responses' ? 'max_output_tokens' : input.maxTokenParameter ?? 'max_tokens',
      'Local model output token budget may not exceed 65536.');
  }
  if (!model.simulated && model.agentId === 'mlx') {
    if (parameters.seed !== undefined && parameters.temperature !== 0)
      invalid('seed', 'MLX-LM v2 requires explicit temperature=0 when seed is provided.');
    if (parameters.topP !== undefined && parameters.topP <= 0)
      invalid('top_p', 'MLX-LM v2 requires top_p > 0.');
    if (input.messages.filter(m => m.role === 'system').length > 1)
      invalid(api === 'responses' ? 'input' : 'messages', 'MLX-LM v2 supports at most one system instruction message.');
  }
  return parameters;
}

/** Unknown usage is null, never fabricated; a malformed terminal reason fails closed. */
export function normalizeTerminal(
  result: GenerationResult | void,
  realLocal: boolean,
): { finishReason: 'stop' | 'length'; usage: MeasuredUsage | null } {
  if (!realLocal) return { finishReason: 'stop', usage: null };
  if (!result || (result.finishReason !== 'stop' && result.finishReason !== 'length')) {
    throw new GenerationPolicyError(502, 'invalid_output', null, 'Local inference did not return a valid completion reason.');
  }
  const count = result.usage;
  const usage = count && Number.isSafeInteger(count.promptTokens) && count.promptTokens >= 0 &&
    Number.isSafeInteger(count.completionTokens) && count.completionTokens >= 0 &&
    Number.isSafeInteger(count.promptTokens + count.completionTokens)
    ? { promptTokens: count.promptTokens, completionTokens: count.completionTokens, totalTokens: count.promptTokens + count.completionTokens }
    : null;
  return { finishReason: result.finishReason, usage };
}

export function validateTextPiece(piece: unknown): string {
  if (typeof piece !== 'string' || !piece.isWellFormed())
    throw new GenerationPolicyError(502, 'invalid_output', null, 'Selected adapter returned unsupported output.');
  return piece;
}
