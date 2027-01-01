import { ChatRequestError, parseChatRequest, type ParsedChatRequest } from './chat-request.ts';

// Stateless, single-text-output Responses subset. Never resolves stored IDs,
// tool messages, handles, files, or remote URLs. No provider I/O in this module.
const fields = new Set([
  'model', 'input', 'instructions', 'stream', 'store', 'background',
  'temperature', 'top_p', 'seed', 'max_output_tokens', 'text', 'tools',
  'tool_choice', 'parallel_tool_calls', 'previous_response_id', 'conversation',
  'include', 'truncation', 'metadata',
]);
const roles = new Set(['system', 'developer', 'assistant', 'user']);
type Obj = Record<string, unknown>;
function object(value: unknown): value is Obj {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function read(o: Obj, k: string): unknown { return Object.hasOwn(o, k) ? o[k] : undefined; }
function only(o: Obj, names: readonly string[]): boolean {
  return Object.keys(o).every(key => names.includes(key));
}
function fail(path: string, detail: string): never {
  throw new ChatRequestError('unsupported_or_invalid_parameter', detail, path);
}
function emptyList(value: unknown): boolean { return Array.isArray(value) && value.length === 0; }

function textMessage(value: unknown, index: number) {
  const p = 'input.' + index;
  if (!object(value)) fail(p, 'Provide a self-contained text message object.');
  const role = read(value, 'role');
  if (typeof role !== 'string' || !roles.has(role)) fail(p + '.role', 'Use a text message role.');
  const t = read(value, 'type');
  if (Object.hasOwn(value, 'type') && t !== 'message') fail(p + '.type', 'Only self-contained messages are supported, not references or tool items.');
  // An output message from an earlier request may be replayed as literal
  // history. Its id never triggers a lookup. No partial/generated tool items.
  const replay = role === 'assistant' && t === 'message';
  if (!only(value, replay ? ['type', 'role', 'content', 'id', 'status'] : ['type', 'role', 'content'])) {
    fail(p, 'Unsupported message fields. Send plain text history only.');
  }
  if (Object.hasOwn(value, 'id') && (typeof value.id !== 'string' || !value.id || value.id.length > 256)) {
    fail(p + '.id', 'An optional replay ID must be a bounded nonempty string.');
  }
  if (Object.hasOwn(value, 'status') && value.status !== 'completed') {
    fail(p + '.status', 'Only completed output messages can be replayed.');
  }
  const content = read(value, 'content');
  if (typeof content === 'string') return { role, content };
  if (!Array.isArray(content)) fail(p + '.content', 'Use string content or an array of text parts.');
  const parts: string[] = [];
  for (let j = 0; j < content.length; j++) {
    const part = content[j], loc = p + '.content.' + j;
    if (!object(part)) fail(loc, 'Expected a text part.');
    const kind = read(part, 'type');
    const output = role === 'assistant' && kind === 'output_text';
    if ((!output && kind !== 'input_text') || typeof read(part, 'text') !== 'string') {
      fail(loc, 'Only input_text or assistant output_text is supported.');
    }
    if (!only(part, output ? ['type', 'text', 'annotations', 'logprobs'] : ['type', 'text'])) {
      fail(loc, 'Unsupported text part fields.');
    }
    if (output) {
      for (const key of ['annotations', 'logprobs']) {
        if (Object.hasOwn(part, key) && !emptyList(read(part, key))) fail(loc + '.' + key, 'Only empty replay annotations or logprobs are supported.');
      }
    }
    parts.push(read(part, 'text') as string);
  }
  return { role, content: parts.join('') };
}

/**
 * Convert to the existing chat request contract without widening its authority.
 * Optional scalar null for sampling, budget, instructions, etc. means omitted.
 * In particular store:true *and* store:null are refused; omitted means false
 * here (unlike a hosted API). Counts are not estimated. seed is a nonstandard,
 * validated LocalAgentKit extension shared with its Chat Completions parser.
 */
export function parseResponsesRequest(value: unknown): ParsedChatRequest {
  if (!object(value)) throw new ChatRequestError('invalid_request', 'Expected a JSON object.');
  for (const key of Object.keys(value)) {
    // An unrecognized key might itself contain private data. Don't reflect it.
    if (!fields.has(key)) fail('request', 'Unsupported parameter for the stateless text Responses subset.');
  }
  if (Object.hasOwn(value, 'store') && read(value, 'store') !== false) fail('store', 'Storage is disabled; omit store or set it to false.');
  for (const k of ['previous_response_id', 'conversation'] as const) {
    if (read(value, k) != null) fail(k, 'Stored conversations and response references are not supported.');
  }
  const bg = read(value, 'background');
  if (bg != null && bg !== false) fail('background', 'Background jobs are not supported.');
  for (const k of ['tools', 'include'] as const) {
    const v = read(value, k);
    if (v != null && !emptyList(v)) fail(k, 'Only an empty array is supported.');
  }
  const choice = read(value, 'tool_choice');
  if (choice != null && choice !== 'none' && choice !== 'auto') fail('tool_choice', 'Only no-tool requests are supported.');
  const parallel = read(value, 'parallel_tool_calls');
  // No tools are registerable: this boolean never authorizes tool calls.
  if (parallel != null && typeof parallel !== 'boolean') fail('parallel_tool_calls', 'Expected a boolean.');
  const trunc = read(value, 'truncation');
  if (trunc != null && trunc !== 'disabled') fail('truncation', 'Automatic removal of input is unsupported.');
  const meta = read(value, 'metadata');
  if (meta != null && (!object(meta) || Object.keys(meta).length !== 0)) fail('metadata', 'Metadata storage is unavailable.');
  const opt = read(value, 'text');
  if (opt != null) {
    if (!object(opt) || !only(opt, ['format'])) fail('text', 'Only plain text format is supported.');
    const fmt = read(opt, 'format');
    if (Object.hasOwn(opt, 'format') && (!object(fmt) || !only(fmt, ['type']) || read(fmt, 'type') !== 'text')) {
      fail('text.format', 'Use format type text. Structured output and schemas are unsupported.');
    }
  }
  const instructions = read(value, 'instructions');
  if (instructions != null && typeof instructions !== 'string') fail('instructions', 'Instructions must be plain text.');
  const hasInstructions = typeof instructions === 'string' && instructions.length > 0;
  const input = read(value, 'input');
  if (typeof input !== 'string' && !Array.isArray(input)) fail('input', 'Provide a string or an array of text messages.');
  if (Array.isArray(input) && (input.length === 0 || input.length + Number(hasInstructions) > 128)) {
    fail('input', 'Provide 1–128 text messages including instructions.');
  }
  const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(textMessage);
  if (hasInstructions) messages.unshift({ role: 'system', content: instructions });
  try {
    return parseChatRequest({
      model: read(value, 'model'), messages, stream: read(value, 'stream'),
      temperature: read(value, 'temperature'), top_p: read(value, 'top_p'),
      seed: read(value, 'seed'), max_completion_tokens: read(value, 'max_output_tokens'),
    });
  } catch (error) {
    if (error instanceof ChatRequestError && error.param === 'max_completion_tokens') {
      throw new ChatRequestError(error.code, error.message, 'max_output_tokens');
    }
    if (error instanceof ChatRequestError && error.param === 'messages') {
      throw new ChatRequestError(error.code, error.message, 'input');
    }
    throw error;
  }
}
