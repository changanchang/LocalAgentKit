import { randomUUID } from 'node:crypto';
import type { GenerationResult } from '../core/types.ts';

/**
 * Stateless text-only subset of the Responses API's wire objects/events.
 * Official reference: https://developers.openai.com/api/reference/resources/responses/streaming-events
 * The HTTP caller owns authorization, output limits, cancellation, and writes:
 * do not call complete() after a timeout, abort, or adapter error. No IDs are
 * persisted or registered for subsequent requests. Sampling is request
 * metadata, not an assertion of the backend's effective settings.
 */
export interface ResponsesOutputOptions {
  model: string;
  id?: string;
  messageId?: string;
  createdAt?: number;
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
}

/** Only actual aggregate counts are available from the core. Cache/reasoning
 * breakdowns are unknown and deliberately not invented. */
export interface ResponseUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}
interface OutputText {
  type: 'output_text';
  text: string;
  annotations: never[];
  logprobs: never[];
}
interface OutputMessage {
  id: string;
  type: 'message';
  role: 'assistant';
  status: 'in_progress' | 'completed' | 'incomplete';
  content: OutputText[];
}
interface SafeFailure {
  code: string;
  message: string;
}
type Status = 'in_progress' | 'completed' | 'incomplete' | 'failed';
type FinishReason = GenerationResult['finishReason'];
type RawUsage = GenerationResult['usage'];

export interface ResponsesObject {
  id: string;
  object: 'response';
  created_at: number;
  completed_at: number | null;
  model: string;
  status: Status;
  error: SafeFailure | null;
  incomplete_details: { reason: 'max_output_tokens' } | null;
  output: OutputMessage[];
  usage: ResponseUsage | null;
  temperature: number | null;
  top_p: number | null;
  max_output_tokens: number | null;
  instructions: null;
  previous_response_id: null;
  background: false;
  store: false;
  tools: never[];
  tool_choice: 'none';
  parallel_tool_calls: false;
  max_tool_calls: null;
  reasoning: null;
  text: { format: { type: 'text' } };
  truncation: 'disabled';
  metadata: Record<string, never>;
}

type ResponsePayload =
  | { type: 'response.created' | 'response.in_progress' | 'response.completed' | 'response.incomplete' | 'response.failed'; response: ResponsesObject }
  | { type: 'response.output_item.added' | 'response.output_item.done'; item: OutputMessage; output_index: 0 }
  | { type: 'response.content_part.added' | 'response.content_part.done'; part: OutputText; item_id: string; output_index: 0; content_index: 0 }
  | { type: 'response.output_text.delta'; delta: string; item_id: string; output_index: 0; content_index: 0; logprobs: never[] }
  | { type: 'response.output_text.done'; text: string; item_id: string; output_index: 0; content_index: 0; logprobs: never[] };
export type ResponsesEvent = ResponsePayload & { sequence_number: number };

interface Identity {
  id: string;
  messageId: string;
  model: string;
  createdAt: number;
  temperature: number | null;
  topP: number | null;
  maxOutputTokens: number | null;
}
function identity(opts: Readonly<ResponsesOutputOptions>): Identity {
  const createdAt = opts.createdAt ?? Math.floor(Date.now() / 1000);
  const id = opts.id ?? 'resp_' + randomUUID();
  const messageId = opts.messageId ?? 'msg_' + randomUUID();
  if (!/^resp_[A-Za-z0-9_-]{1,128}$/.test(id) || !/^msg_[A-Za-z0-9_-]{1,128}$/.test(messageId) ||
      !Number.isSafeInteger(createdAt) || createdAt < 0 ||
      typeof opts.model !== 'string' || opts.model.length === 0 || opts.model.length > 241 || !opts.model.isWellFormed()) {
    throw new TypeError('Invalid response identity.');
  }
  const temperature = opts.temperature ?? null;
  const topP = opts.topP ?? null;
  const maxOutputTokens = opts.maxOutputTokens ?? null;
  if ((temperature !== null && (!Number.isFinite(temperature) || temperature < 0 || temperature > 2)) ||
      (topP !== null && (!Number.isFinite(topP) || topP < 0 || topP > 1)) ||
      (maxOutputTokens !== null && (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1))) {
    throw new TypeError('Invalid response sampling metadata.');
  }
  return { id, messageId, model: opts.model, createdAt, temperature, topP, maxOutputTokens };
}
function usageObject(usage: RawUsage): ResponseUsage | null {
  if (!usage || !Number.isSafeInteger(usage.promptTokens) || usage.promptTokens < 0 ||
      !Number.isSafeInteger(usage.completionTokens) || usage.completionTokens < 0 ||
      !Number.isSafeInteger(usage.promptTokens + usage.completionTokens)) return null;
  return {
    input_tokens: usage.promptTokens, output_tokens: usage.completionTokens,
    total_tokens: usage.promptTokens + usage.completionTokens,
  };
}
function textPart(text: string): OutputText {
  if (typeof text !== 'string' || !text.isWellFormed()) throw new TypeError('Invalid response text.');
  return { type: 'output_text', text, annotations: [], logprobs: [] };
}
function message(id: Identity, status: OutputMessage['status'], content: OutputText[]): OutputMessage {
  return { id: id.messageId, type: 'message', role: 'assistant', status, content };
}
function finishStatus(reason: FinishReason): 'completed' | 'incomplete' {
  if (reason === 'length') return 'incomplete';
  if (reason === 'stop') return 'completed';
  throw new TypeError('Invalid response completion reason.');
}
function response(id: Identity, status: Status, output: OutputMessage[], usage?: RawUsage, error: SafeFailure | null = null): ResponsesObject {
  return {
    id: id.id, object: 'response', created_at: id.createdAt, model: id.model, status,
    // The API documents this as the successful completion timestamp.
    completed_at: status === 'completed' ? Math.max(id.createdAt, Math.floor(Date.now() / 1000)) : null,
    output, error, incomplete_details: status === 'incomplete' ? { reason: 'max_output_tokens' } : null,
    usage: status === 'completed' || status === 'incomplete' ? usageObject(usage) : null,
    temperature: id.temperature, top_p: id.topP, max_output_tokens: id.maxOutputTokens,
    // Instructions are normalized into ordinary request messages. Never echo
    // system instructions, submitted history, or arbitrary request extensions.
    instructions: null, previous_response_id: null, background: false, store: false,
    tools: [], tool_choice: 'none', parallel_tool_calls: false, max_tool_calls: null,
    reasoning: null, text: { format: { type: 'text' } }, truncation: 'disabled', metadata: {},
  };
}

/** Serialize a successful or output-budget-limited non-streaming result. */
export function createResponseObject(options: Readonly<ResponsesOutputOptions>, text: string, finishReason: FinishReason, usage?: RawUsage): ResponsesObject {
  const id = identity(options), status = finishStatus(finishReason);
  return response(id, status, [message(id, status, [textPart(text)])], usage);
}

/**
 * Per-request stream. start() once, delta(text) any number of times, then
 * exactly one complete() or fail(). Return ordinary data events, which the
 * caller writes with its own backpressure and cancellation handling.
 */
export class ResponsesOutput {
  readonly #id: Identity;
  #state: 'new' | 'started' | 'terminal' = 'new';
  #sequence = 0;
  #text = '';

  constructor(options: Readonly<ResponsesOutputOptions>) { this.#id = identity(options); }
  #event(payload: ResponsePayload): ResponsesEvent { return { ...payload, sequence_number: this.#sequence++ }; }
  #requireStarted() {
    if (this.#state !== 'started') throw new Error('Response stream is not active.');
  }

  start(): ResponsesEvent[] {
    if (this.#state !== 'new') throw new Error('Response stream already started.');
    this.#state = 'started';
    const id = this.#id;
    return [
      this.#event({ type: 'response.created', response: response(id, 'in_progress', []) }),
      this.#event({ type: 'response.in_progress', response: response(id, 'in_progress', []) }),
      this.#event({ type: 'response.output_item.added', output_index: 0, item: message(id, 'in_progress', []) }),
      this.#event({ type: 'response.content_part.added', output_index: 0, item_id: id.messageId, content_index: 0, part: textPart('') }),
    ];
  }
  delta(text: string): ResponsesEvent[] {
    this.#requireStarted();
    if (typeof text !== 'string' || !text.isWellFormed()) throw new TypeError('Invalid response text.');
    if (!text) return [];
    this.#text += text;
    return [this.#event({ type: 'response.output_text.delta', item_id: this.#id.messageId, output_index: 0, content_index: 0, delta: text, logprobs: [] })];
  }
  complete(finishReason: FinishReason, usage?: RawUsage): ResponsesEvent[] {
    this.#requireStarted();
    const status = finishStatus(finishReason);
    const id = this.#id, text = this.#text;
    const item = message(id, status, [textPart(text)]);
    const terminal = response(id, status, [item], usage);
    this.#state = 'terminal';
    this.#text = '';
    return [
      this.#event({ type: 'response.output_text.done', item_id: id.messageId, output_index: 0, content_index: 0, text, logprobs: [] }),
      this.#event({ type: 'response.content_part.done', item_id: id.messageId, output_index: 0, content_index: 0, part: textPart(text) }),
      this.#event({ type: 'response.output_item.done', output_index: 0, item }),
      this.#event({ type: status === 'completed' ? 'response.completed' : 'response.incomplete', response: terminal }),
    ];
  }
  /**
   * No normal done markers on failed generation. Supply only an already
   * sanitized public gateway error (never a raw Error/provider response).
   */
  fail(error?: SafeFailure): ResponsesEvent[] {
    this.#requireStarted();
    const failure: SafeFailure = error &&
      typeof error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(error.code) &&
      typeof error.message === 'string' && error.message.length > 0 && error.message.length <= 512 &&
      error.message.isWellFormed() && !/[\x00-\x1f\x7f]/.test(error.message) ?
      { code: error.code, message: error.message } :
      { code: 'server_error', message: 'Local generation failed. No other account or model was tried.' };
    // A delta can be serialized before the socket write is attempted. On
    // abort/revocation do not replay accumulated, possibly unwritten text.
    const terminal = response(this.#id, 'failed', [], undefined, failure);
    this.#state = 'terminal';
    this.#text = '';
    return [this.#event({ type: 'response.failed', response: terminal })];
  }
}

/** Responses emits named SSE events, not the Chat Completions [DONE] record. */
export function formatResponseEvent(event: ResponsesEvent): string {
  return 'event: ' + event.type + '\ndata: ' + JSON.stringify(event) + '\n\n';
}
