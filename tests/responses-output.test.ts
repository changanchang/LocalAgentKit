import test from 'node:test';
import assert from 'node:assert/strict';
import { createResponseObject, ResponsesOutput, formatResponseEvent, type ResponsesEvent } from '../src/http/responses-output.ts';

const options = { model: 'demo:echo', id: 'resp_fixture', messageId: 'msg_fixture', createdAt: 1_700_000_001, temperature: 0, topP: 0.8, maxOutputTokens: 32 };

test('non-stream response uses exact model, one assistant output_text, request options, no stored state', () => {
  const value = createResponseObject(options, '小说\n⭐', 'stop');
  assert.equal(value.id, options.id);
  assert.equal(value.object, 'response');
  assert.equal(value.created_at, options.createdAt);
  assert.equal(value.model, options.model);
  assert.equal(value.status, 'completed');
  assert.ok(value.completed_at! >= options.createdAt);
  assert.equal(value.error, null);
  assert.equal(value.incomplete_details, null);
  assert.deepEqual(value.output, [{
    id: options.messageId, type: 'message', role: 'assistant', status: 'completed',
    content: [{ type: 'output_text', text: '小说\n⭐', annotations: [], logprobs: [] }],
  }]);
  assert.equal(value.usage, null);
  assert.equal(value.temperature, 0);
  assert.equal(value.top_p, 0.8);
  assert.equal(value.max_output_tokens, 32);
  assert.equal(value.store, false);
  assert.equal(value.background, false);
  assert.equal(value.previous_response_id, null);
  assert.equal(value.instructions, null);
  assert.deepEqual(value.tools, []);
  assert.equal(value.tool_choice, 'none');
  assert.equal(value.parallel_tool_calls, false);
  assert.equal(value.truncation, 'disabled');
  assert.deepEqual(value.text, { format: { type: 'text' } });
  assert.equal(Object.hasOwn(value, 'output_text'), false); // SDK convenience getter, not a wire field
});

test('usage exposes real aggregate values only; no token estimate or fake cache or reasoning counts', () => {
  const actual = createResponseObject(options, 'x', 'stop', { promptTokens: 7, completionTokens: 13 });
  assert.deepEqual(actual.usage, { input_tokens: 7, output_tokens: 13, total_tokens: 20 });
  assert.deepEqual(createResponseObject(options, 'x', 'stop', { promptTokens: 0, completionTokens: 0 }).usage, { input_tokens: 0, output_tokens: 0, total_tokens: 0 });
  for (const bad of [
    { promptTokens: 0, completionTokens: -1 }, { promptTokens: 1.5, completionTokens: 1 },
    { promptTokens: Number.MAX_SAFE_INTEGER, completionTokens: 1 }, { promptTokens: NaN, completionTokens: 3 },
    { promptTokens: 2, completionTokens: Infinity },
  ]) assert.equal(createResponseObject(options, 'x', 'stop', bad).usage, null);
});

test('budget stop is incomplete rather than successful completion', () => {
  const value = createResponseObject(options, 'a', 'length');
  assert.equal(value.status, 'incomplete');
  assert.deepEqual(value.incomplete_details, { reason: 'max_output_tokens' });
  assert.equal(value.completed_at, null);
  assert.equal(value.output[0]?.status, 'incomplete');
  assert.equal(value.output[0]?.content[0]?.text, 'a');
});

function responseFrom(event: ResponsesEvent) {
  assert.ok('response' in event);
  return event.response;
}
test('stream emits ordered response + message lifecycle, deltas and consistent final snapshot', () => {
  const stream = new ResponsesOutput(options);
  const begun = stream.start();
  const events = [...begun, ...stream.delta('森'), ...stream.delta(''), ...stream.delta('林🍃\n'), ...stream.complete('stop', { promptTokens: 2, completionTokens: 3 })];
  assert.deepEqual(events.map(e => e.type), [
    'response.created', 'response.in_progress', 'response.output_item.added',
    'response.content_part.added', 'response.output_text.delta', 'response.output_text.delta',
    'response.output_text.done', 'response.content_part.done', 'response.output_item.done', 'response.completed',
  ]);
  assert.deepEqual(events.map(e => e.sequence_number), events.map((_, i) => i));
  assert.equal(responseFrom(begun[0]!).status, 'in_progress');
  assert.deepEqual(responseFrom(begun[0]!).output, []);
  assert.equal(responseFrom(begun[0]!).completed_at, null);
  assert.equal(responseFrom(begun[0]!).usage, null);
  for (const e of events) {
    if ('item_id' in e) assert.equal(e.item_id, options.messageId);
    if ('item' in e) assert.equal(e.item.id, options.messageId);
    if ('output_index' in e) assert.equal(e.output_index, 0);
    if ('content_index' in e) assert.equal(e.content_index, 0);
    if ('response' in e) {
      assert.equal(e.response.id, options.id);
      assert.equal(e.response.model, options.model);
      assert.equal(e.response.created_at, options.createdAt);
    }
  }
  const final = responseFrom(events.at(-1)!);
  assert.equal(final.status, 'completed');
  assert.equal(final.output[0]?.content[0]?.text, '森林🍃\n');
  assert.deepEqual(final.usage, { input_tokens: 2, output_tokens: 3, total_tokens: 5 });
  const done = events.find(e => e.type === 'response.output_text.done')!;
  assert.equal(done.text, '森林🍃\n');
  const partDone = events.find(e => e.type === 'response.content_part.done')!;
  assert.ok('part' in partDone);
  assert.deepEqual(partDone.part, final.output[0]?.content[0]);
  const itemDone = events.find(e => e.type === 'response.output_item.done')!;
  assert.ok('item' in itemDone);
  assert.deepEqual(itemDone.item, final.output[0]);
});

test('stream incomplete sends one truthful terminal, keeps exact partial text and unknown usage', () => {
  const stream = new ResponsesOutput(options);
  stream.start();
  stream.delta('abc');
  const end = stream.complete('length');
  assert.equal(end.at(-1)?.type, 'response.incomplete');
  assert.equal(end.filter(e => e.type === 'response.completed').length, 0);
  const final = responseFrom(end.at(-1)!);
  assert.equal(final.status, 'incomplete');
  assert.deepEqual(final.incomplete_details, { reason: 'max_output_tokens' });
  assert.equal(final.usage, null);
  assert.equal(final.output[0]?.status, 'incomplete');
  assert.equal(final.output[0]?.content[0]?.text, 'abc');
});

test('failed stream emits only a failed terminal, never replaying partial or unwritten text', () => {
  const stream = new ResponsesOutput(options);
  stream.start();
  const delta = stream.delta('partial');
  const failure = stream.fail({ code: 'idle_timeout', message: 'No model output within the idle time limit.' });
  assert.deepEqual(failure.map(e => e.type), ['response.failed']);
  assert.equal(failure[0]?.sequence_number, delta[0]!.sequence_number + 1);
  const failed = responseFrom(failure[0]!);
  assert.equal(failed.status, 'failed');
  assert.deepEqual(failed.error, { code: 'idle_timeout', message: 'No model output within the idle time limit.' });
  assert.equal(failed.completed_at, null);
  assert.equal(failed.incomplete_details, null);
  assert.equal(failed.usage, null);
  assert.deepEqual(failed.output, []);
  assert.ok(!JSON.stringify(failure).includes('partial'));
  assert.throws(() => stream.complete('stop'));
  assert.throws(() => stream.fail());
  assert.throws(() => stream.delta('after failure'));
});

test('SSE frames have official event names and a single JSON data line even with newline-like content', () => {
  const stream = new ResponsesOutput(options);
  stream.start();
  const event = stream.delta('第一行\n\nevent: response.completed\r\n第二行')[0]!;
  const frame = formatResponseEvent(event);
  assert.deepEqual(frame.split('\n'), [
    'event: response.output_text.delta', 'data: ' + JSON.stringify(event), '', '',
  ]);
  assert.deepEqual(JSON.parse(frame.split('\n')[1]!.slice(6)), event);
  const end = stream.complete('stop').map(formatResponseEvent).join('');
  assert.ok(!end.includes('data: [DONE]'));
});

test('serializer rejects double starts, pre-start sends and repeated terminal events', () => {
  const stream = new ResponsesOutput(options);
  assert.throws(() => stream.delta('before start'));
  assert.throws(() => stream.complete('stop'));
  assert.throws(() => stream.fail());
  stream.start();
  assert.throws(() => stream.start());
  stream.complete('stop');
  assert.throws(() => stream.delta('after done'));
  assert.throws(() => stream.complete('length'));
  assert.throws(() => stream.fail());
});

test('IDs are independently generated per request; unspecified effective metadata remains null', () => {
  const a = createResponseObject({ model: 'demo:echo' }, 'a', 'stop');
  const b = createResponseObject({ model: 'demo:echo' }, 'b', 'stop');
  assert.match(a.id, /^resp_/);
  assert.match(a.output[0]!.id, /^msg_/);
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.output[0]?.id, b.output[0]?.id);
  assert.equal(a.temperature, null);
  assert.equal(a.top_p, null);
  assert.equal(a.max_output_tokens, null);
});

test('invalid identity/metadata, malformed text, and malformed failure messages cannot manufacture a success', () => {
  assert.throws(() => new ResponsesOutput({ ...options, id: 'bad\nstream' }));
  assert.throws(() => new ResponsesOutput({ ...options, maxOutputTokens: 1.5 }));
  assert.throws(() => new ResponsesOutput({ ...options, temperature: NaN }));
  const stream = new ResponsesOutput(options);
  stream.start();
  assert.throws(() => stream.delta('\ud800'));
  const failure = responseFrom(stream.fail({ code: 'bad\ncode', message: 'raw\nsecret' })[0]!);
  assert.equal(failure.error?.code, 'server_error');
  assert.ok(!JSON.stringify(failure).includes('secret'));
});
