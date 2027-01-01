import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChatRequestError, fitUtf8Prefix, parseChatRequest } from '../src/http/chat-request.ts';

const request = (overrides: Record<string, unknown> = {}) => ({
  model: 'demo:echo',
  messages: [{ role: 'user', content: 'hello' }],
  ...overrides,
});

function expectError(body: unknown, param: string | null) {
  assert.throws(() => parseChatRequest(body), (error: unknown) => {
    assert.ok(error instanceof ChatRequestError);
    assert.equal(error.status, 400);
    assert.equal(error.param, param);
    return true;
  });
}

test('minimal request retains exact source ID and defaults', () => {
  assert.deepEqual(parseChatRequest(request()), {
    model: 'demo:echo', messages: [{ role: 'user', content: 'hello' }],
    stream: false, sampling: {}, includeUsage: false,
  });
  const longestModel = 'a'.repeat(48) + ':' + 'x'.repeat(192);
  assert.equal(parseChatRequest(request({ model: longestModel })).model, longestModel);
  expectError(request({ model: longestModel + 'x' }), 'model');
});

test('text blocks concatenate exactly, preserving whitespace, message order and instruction semantics', () => {
  const input = request({
    messages: [
      { role: 'system', content: 'Global' },
      { role: 'developer', content: [{ type: 'text', text: '规则。' }] },
      { role: 'assistant', content: 'Old answer' },
      { role: 'user', content: [{ type: 'text', text: 'hello ' }, { type: 'text', text: '你\n好' }] },
    ],
  });
  assert.deepEqual(parseChatRequest(input).messages, [
    { role: 'system', content: 'Global' },
    { role: 'system', content: '规则。' },
    { role: 'assistant', content: 'Old answer' },
    { role: 'user', content: 'hello 你\n好' },
  ]);
});

test('the installed ChatOpenAI typical plain-stream request shape is accepted with honest preview metadata', () => {
  const parsed = parseChatRequest(request({
    stream: true, stream_options: { include_usage: true }, temperature: 0.7,
    top_p: 1, frequency_penalty: -0.5, presence_penalty: 0, n: 1, max_tokens: 4096,
  }));
  assert.equal(parsed.stream, true);
  assert.equal(parsed.includeUsage, true);
  assert.deepEqual(parsed.sampling, { temperature: 0.7, top_p: 1, frequency_penalty: -0.5, presence_penalty: 0 });
  assert.equal(parsed.maxOutputBytes, 4096);
  assert.equal(parsed.maxTokenParameter, 'max_tokens');
  const modern = parseChatRequest(request({ max_completion_tokens: 128 }));
  assert.equal(modern.maxOutputBytes, 128);
  assert.equal(modern.maxTokenParameter, 'max_completion_tokens');
});

test('null optional fields mean unspecified, not an implicit zero or promise of token usage', () => {
  assert.deepEqual(parseChatRequest(request({
    temperature: null, top_p: null, n: null, max_tokens: null, max_completion_tokens: null, stream: null, stream_options: null,
  })), parseChatRequest(request()));
  assert.equal(parseChatRequest(request({ stream: true, stream_options: { include_usage: false } })).includeUsage, false);
  assert.equal(parseChatRequest(request({ stream: true, stream_options: {} })).includeUsage, false);
});

test('unsupported, malformed or out-of-range request options are refused', () => {
  const variants: [Record<string, unknown>, string][] = [
    [{ temperature: 2.01 }, 'temperature'], [{ temperature: NaN }, 'temperature'],
    [{ top_p: -0.1 }, 'top_p'], [{ frequency_penalty: -2.1 }, 'frequency_penalty'],
    [{ presence_penalty: '1' }, 'presence_penalty'], [{ n: 2 }, 'n'], [{ n: '1' }, 'n'],
    [{ max_tokens: 0 }, 'max_tokens'], [{ max_tokens: -1 }, 'max_tokens'],
    [{ max_completion_tokens: 1.5 }, 'max_completion_tokens'],
    [{ max_tokens: Number.MAX_SAFE_INTEGER + 1 }, 'max_tokens'],
    [{ max_tokens: 20, max_completion_tokens: 20 }, 'max_completion_tokens'],
    [{ stream: 'true' }, 'stream'],
    [{ stream_options: { include_usage: true } }, 'stream_options'],
    [{ stream: true, stream_options: { include_usage: 'yes' } }, 'stream_options.include_usage'],
    [{ stream: true, stream_options: { extra: true } }, 'stream_options'],
    [{ tools: [] }, 'tools'], [{ response_format: { type: 'json_object' } }, 'response_format'],
    [{ function_call: 'auto' }, 'function_call'], [{ reasoning_effort: 'high' }, 'reasoning_effort'],
  ];
  for (const [overrides, param] of variants) expectError(request(overrides), param);
});

test('invalid messages, multimodal content and tool requests cannot be silently converted into text', () => {
  const variants: [unknown, string][] = [
    [[], 'messages'],
    [[{ role: 'tool', content: 'data' }], 'messages.0.role'],
    [[{ role: 'user', content: null }], 'messages.0.content'],
    [[{ role: 'user', content: [{ type: 'text', text: ' ' }] }], 'messages'],
    [[{ role: 'assistant', content: 'answer' }], 'messages'],
    [[{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://example.invalid' } }] }], 'messages.0.content.0'],
    [[{ role: 'user', content: [{ type: 'text', text: 'Text', cache_control: { type: 'ephemeral' } }] }], 'messages.0.content.0'],
    [[{ role: 'assistant', tool_calls: [], content: 'old' }], 'messages.0'],
  ];
  for (const [messages, param] of variants) expectError(request({ messages }), param);
  expectError(null, null);
  expectError([], null);
});

test('unknown request fields never echo a supplied key or value in the error', () => {
  assert.throws(() => parseChatRequest(request({ 'synthetic-private-key': 'synthetic-secret-value' })), error => {
    assert.ok(error instanceof ChatRequestError);
    assert.equal(error.param, 'request');
    assert.doesNotMatch(error.message + JSON.stringify(error), /synthetic-private-key|synthetic-secret-value/);
    return true;
  });
});

test('UTF-8 byte ceiling is exact without claiming token accounting or splitting characters', () => {
  assert.deepEqual(fitUtf8Prefix('A你好😀B', 4), { text: 'A你', bytes: 4, truncated: true });
  assert.deepEqual(fitUtf8Prefix('😀x', 3), { text: '', bytes: 0, truncated: true });
  assert.deepEqual(fitUtf8Prefix('😀x', 4), { text: '😀', bytes: 4, truncated: true });
  assert.deepEqual(fitUtf8Prefix('😀x', 5), { text: '😀x', bytes: 5, truncated: false });
  assert.deepEqual(fitUtf8Prefix('', 0), { text: '', bytes: 0, truncated: false });
  assert.throws(() => fitUtf8Prefix('x', -1), RangeError);
});

test('optional seed is bounded and integer only',()=>{
  const base={model:'demo:echo',messages:[{role:'user',content:'test'}]};
  assert.equal(parseChatRequest({...base,seed:123}).sampling.seed,123);
  for(const seed of [-1,1.5,2147483648,'1'])assert.throws(()=>parseChatRequest({...base,seed}),ChatRequestError);
});
