import type { TextMessage } from '../core/types.ts';

// This module parses the deliberately limited Chat Completions subset. A
// deterministic simulated adapter does not sample or tokenize generated text.
export class ChatRequestError extends Error {
  readonly status = 400;
  readonly code: 'invalid_request' | 'unsupported_or_invalid_parameter';
  readonly param: string | null;
  constructor(
    code: 'invalid_request' | 'unsupported_or_invalid_parameter',
    message: string,
    param: string | null = null,
  ) {
    super(message);
    this.name = 'ChatRequestError';
    this.code = code;
    this.param = param;
  }
}

export interface MockSamplingOptions {
  temperature?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  seed?: number;
}

export interface ParsedChatRequest {
  model: string;
  messages: TextMessage[];
  stream: boolean;
  /** Validated request metadata only: deterministic preview does not sample. */
  sampling: MockSamplingOptions;
  /**
   * Preview-only conservative byte budget of the same numerical size as the
   * requested token cap. The HTTP writer must enforce this limit on all
   * visible UTF-8 output and report finish_reason "length" if truncated.
   * This is NOT a tokenizer, token estimate, or provider usage guarantee.
   */
  maxOutputBytes?: number;
  maxTokenParameter?: 'max_tokens' | 'max_completion_tokens';
  /** Request for standard usage shape. Counts remain unavailable (null). */
  includeUsage: boolean;
}

const supported = new Set([
  'model', 'messages', 'stream', 'temperature', 'top_p', 'frequency_penalty',
  'presence_penalty', 'max_tokens', 'max_completion_tokens', 'n', 'stream_options', 'seed',
]);

const explicitlyUnsupported: Record<string, string> = {
  tools: 'Tool calls are not supported in the text-only preview.',
  tool_choice: 'Tool calls are not supported in the text-only preview.',
  parallel_tool_calls: 'Tool calls are not supported in the text-only preview.',
  functions: 'Function calls are not supported in the text-only preview.',
  function_call: 'Function calls are not supported in the text-only preview.',
  response_format: 'Structured response_format is not supported. Request plain text only.',
  reasoning_effort: 'The simulated preview does not have a reasoning effort setting.',
  modalities: 'The preview supports text only, not audio or image modalities.',
  audio: 'Audio is not supported in the text-only preview.',
  stop: 'Custom stop sequences are not supported in this preview.',
  logprobs: 'Token log probabilities are unavailable in the simulated preview.',
  top_logprobs: 'Token log probabilities are unavailable in the simulated preview.',
  logit_bias: 'Token bias is unavailable in the simulated preview.',
};

function fail(param: string, message: string): never {
  throw new ChatRequestError('unsupported_or_invalid_parameter', message, param);
}

function dictionary(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function own(value: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(value, key) ? value[key] : undefined;
}

function optionalNumber(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    fail(field, 'Provide a finite number between ' + min + ' and ' + max + '.');
  }
  return value;
}

function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'boolean') fail(field, 'Provide a boolean.');
  return value;
}

function optionalBudget(value: unknown, field: string): number | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    fail(field, 'Provide a positive integer output limit.');
  }
  return value;
}

function parseMessage(value: unknown, index: number): TextMessage {
  const path = 'messages.' + index;
  if (!dictionary(value)) fail(path, 'Message must be an object.');
  // Unknown message keys (including tool_calls, refusal, tool_call_id, etc.)
  // cannot change the semantics by being silently dropped.
  if (Object.keys(value).some(key => key !== 'role' && key !== 'content')) {
    fail(path, 'Only message role and text content are supported; tools, names and other message options are unsupported.');
  }
  const sourceRole = own(value, 'role');
  // The current core has one instruction role. developer is explicitly an
  // alias for system here, not a distinct or higher privilege. Message order
  // and all caller-supplied text are preserved, and neither can grant tools.
  const role = sourceRole === 'developer' ? 'system' : sourceRole;
  if (role !== 'system' && role !== 'user' && role !== 'assistant') {
    fail(path + '.role', 'Only system, developer (system alias), user and assistant roles are supported.');
  }
  const content = own(value, 'content');
  if (typeof content === 'string') return { role, content };
  if (!Array.isArray(content)) fail(path + '.content', 'Use a string or an array of text blocks.');

  const text: string[] = [];
  for (let i = 0; i < content.length; i++) {
    const part = content[i];
    const partPath = path + '.content.' + i;
    if (!dictionary(part) || own(part, 'type') !== 'text' || typeof own(part, 'text') !== 'string') {
      fail(partPath, 'Only text blocks are supported; images, files, audio and tools are unsupported.');
    }
    if (Object.keys(part).some(key => key !== 'type' && key !== 'text')) {
      fail(partPath, 'Text block metadata is unsupported.');
    }
    text.push(own(part, 'text') as string);
  }
  // A content array is one message. Concatenate in order without adding text
  // or trimming whitespace; callers retain exact control of separators.
  return { role, content: text.join('') };
}

export function parseChatRequest(value: unknown): ParsedChatRequest {
  if (!dictionary(value)) throw new ChatRequestError('invalid_request', 'Expected a JSON object.');
  for (const key of Object.keys(value)) {
    if (supported.has(key)) continue;
    if (Object.hasOwn(explicitlyUnsupported, key)) {
      fail(key, explicitlyUnsupported[key]!);
    }
    // Never echo arbitrary keys or their values (they might include a secret).
    fail('request', 'Unsupported request parameter. See the preview API compatibility documentation.');
  }

  const model = own(value, 'model');
  if (typeof model !== 'string' || model.length < 1 || model.length > 241) {
    fail('model', 'Use an exact model ID from /v1/models.');
  }
  const stream = optionalBoolean(own(value, 'stream'), 'stream') ?? false;
  const rawMessages = own(value, 'messages');
  if (!Array.isArray(rawMessages) || rawMessages.length < 1 || rawMessages.length > 128) {
    fail('messages', 'Provide 1–128 text messages.');
  }
  const messages = rawMessages.map(parseMessage);
  if (!messages.some(message => message.role === 'user' && message.content.trim())) {
    fail('messages', 'At least one nonempty user text message is required.');
  }

  const sampling: MockSamplingOptions = {};
  for (const [field, min, max] of [
    ['temperature', 0, 2], ['top_p', 0, 1],
    ['frequency_penalty', -2, 2], ['presence_penalty', -2, 2],
  ] as const) {
    const valueNumber = optionalNumber(own(value, field), field, min, max);
    if (valueNumber !== undefined) sampling[field] = valueNumber;
  }
  const seed=own(value,'seed');
  if(seed!=null){
    if(typeof seed!=='number'||!Number.isSafeInteger(seed)||seed<0||seed>2147483647)fail('seed','Provide a nonnegative integer seed no greater than 2147483647.');
    sampling.seed=seed;
  }
  const n = own(value, 'n');
  if (n != null && n !== 1) fail('n', 'The preview supports exactly one choice (n=1).');

  const legacyBudget = optionalBudget(own(value, 'max_tokens'), 'max_tokens');
  const modernBudget = optionalBudget(own(value, 'max_completion_tokens'), 'max_completion_tokens');
  if (legacyBudget !== undefined && modernBudget !== undefined) {
    fail('max_completion_tokens', 'Use either max_tokens or max_completion_tokens, not both.');
  }
  const maxOutputBytes = legacyBudget ?? modernBudget;
  const maxTokenParameter = legacyBudget !== undefined ? 'max_tokens' : modernBudget !== undefined ? 'max_completion_tokens' : undefined;

  let includeUsage = false;
  const streamOptions = own(value, 'stream_options');
  if (streamOptions != null) {
    if (!stream) fail('stream_options', 'stream_options may only be used with stream=true.');
    if (!dictionary(streamOptions) || Object.keys(streamOptions).some(key => key !== 'include_usage')) {
      fail('stream_options', 'Only stream_options.include_usage is supported.');
    }
    includeUsage = optionalBoolean(own(streamOptions, 'include_usage'), 'stream_options.include_usage') ?? false;
  }
  return {
    model, messages, stream, sampling, includeUsage,
    ...(maxOutputBytes === undefined ? {} : { maxOutputBytes, maxTokenParameter }),
  };
}

/**
 * Return the longest prefix fitting a visible UTF-8 byte budget without
 * splitting a Unicode code point. Byte counts are transport measurements,
 * not token counts. Apply across streamed chunks using the remaining budget.
 */
export function fitUtf8Prefix(text: string, remainingBytes: number): { text: string; bytes: number; truncated: boolean } {
  if (!Number.isSafeInteger(remainingBytes) || remainingBytes < 0) {
    throw new RangeError('Invalid remaining byte budget.');
  }
  const allBytes = Buffer.byteLength(text, 'utf8');
  if (allBytes <= remainingBytes) return { text, bytes: allBytes, truncated: false };
  let bytes = 0;
  let end = 0;
  for (const character of text) {
    const size = Buffer.byteLength(character, 'utf8');
    if (bytes + size > remainingBytes) break;
    bytes += size;
    end += character.length;
  }
  return { text: text.slice(0, end), bytes, truncated: true };
}
