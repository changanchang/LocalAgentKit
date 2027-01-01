import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResponsesRequest } from '../src/http/responses-request.ts';
import { ChatRequestError } from '../src/http/chat-request.ts';

const req = (opts: Record<string, unknown> = {}) => ({ model: 'demo:echo', input: 'A你\n好', ...opts });
function bad(o: unknown, param: string | null) {
  assert.throws(() => parseResponsesRequest(o), (e: unknown) => {
    assert.ok(e instanceof ChatRequestError);
    assert.equal(e.status, 400);
    assert.equal(e.param, param);
    return true;
  });
}

test('Responses: minimal stateless request preserves exact input, no fake usage', () => {
  assert.deepEqual(parseResponsesRequest(req()), {
    model: 'demo:echo', messages: [{ role: 'user', content: 'A你\n好' }],
    stream: false, sampling: {}, includeUsage: false,
  });
  assert.deepEqual(parseResponsesRequest(req({store:false, tools:[], include:[], background:false,
    parallel_tool_calls:true, tool_choice:'auto', truncation:'disabled', text:{format:{type:'text'}},
    metadata:{}, conversation:null, previous_response_id:null, instructions:'', stream:null,
  })), parseResponsesRequest(req()));
});

test('Responses: ordered bilingual plain text blocks, literal assistant output replay and instructions', () => {
  const fields = parseResponsesRequest(req({ instructions:'系统\n', stream:true, seed:0,
    max_output_tokens:27, temperature:0, top_p:1, input:[
      {role:'developer',content:[{type:'input_text',text:'z'}]},
      {type:'message',role:'user',content:[{type:'input_text',text:' ab'},{type:'input_text',text:'cd\n'}]},
      {type:'message',role:'assistant',id:'msg_synthetic',status:'completed',content:[
        {type:'output_text',text:'first',annotations:[],logprobs:[]},
      ]}, { role:'user',content:'最后' },
    ],
  }));
  assert.deepEqual(fields.messages, [
    {role:'system',content:'系统\n'}, {role:'system',content:'z'}, {role:'user',content:' abcd\n'},
    {role:'assistant',content:'first'},{role:'user',content:'最后'},
  ]);
  assert.deepEqual(fields.sampling,{seed:0,temperature:0,top_p:1});
  assert.equal(fields.maxOutputBytes,27); assert.equal(fields.stream,true);
});

test('Responses: reject state, generation tools, lookup, structured text, and unsupported features', () => {
  for (const [key,val] of Object.entries({
    store:true, background:true, previous_response_id:'resp_1', conversation:{id:'conv'},
    tools:[{type:'web_search'}], tool_choice:'required', include:['message.output_text.logprobs'],
    parallel_tool_calls:'yes', truncation:'auto', metadata:{synthetic:'tag'},
  })) bad(req({[key]:val}),key);
  bad(req({ store:null }), 'store');
  bad(req({text:{format:{type:'json_schema',schema:{}}}}),'text.format');
  bad(req({text:{verbosity:'high'}}),'text'); bad(req({instructions:{text:'x'}}),'instructions');
  for (const spec of [{reasoning:{}},{messages:[]},{stream_options:{include_usage:true}},
    {frequency_penalty:0},{max_tokens:1},{prompt:{id:'test'}},{n:2}]) bad(req(spec),'request');
});

test('Responses: reject non-text, active/referenced output items and unknown nested data', () => {
  const msg = (part:unknown, role='user') => ({role,content:[part]});
  for (const val of [{type:'input_image',image_url:'https://example.invalid'},
    {type:'input_file',file_id:'file_synthetic'}, {type:'text',text:'chat form'},
    {type:'input_audio',data:'data'}, {type:'input_text',text:'a',tags:[]},
    {type:'output_text',text:'answer'}]) bad(req({input:[msg(val)]}),'input.0.content.0');
  bad(req({input:[{type:'item_reference',id:'msg_x'}]}),'input.0.role');
  bad(req({input:[{type:'function_call',role:'assistant',content:'x'}]}),'input.0.type');
  bad(req({input:[{role:'user',content:'x',name:'hidden'}]}),'input.0');
  bad(req({input:[{type:'message',role:'assistant',status:'in_progress',content:'old'}]}),'input.0.status');
  bad(req({input:[msg({type:'output_text',text:'x',annotations:[{type:'url_citation'}]},'assistant')]}),'input.0.content.0.annotations');
});

test('Responses: range and null semantics shared with chat; strict request and message count', () => {
  for (const k of ['temperature','top_p','seed','max_output_tokens']) {
    for (const v of ['1',NaN,Infinity]) bad(req({[k]:v}),k);
  }
  for (const n of [-1,2.1]) bad(req({temperature:n}),'temperature');
  for (const n of [-1,1.1]) bad(req({top_p:n}),'top_p');
  for (const n of [-1,1.5,2147483648]) bad(req({seed:n}),'seed');
  for (const n of [0,-1,1.2,Number.MAX_SAFE_INTEGER+1]) bad(req({max_output_tokens:n}),'max_output_tokens');
  const parsed = parseResponsesRequest(req({max_output_tokens:null,seed:null,temperature:null,top_p:null,instructions:null}));
  assert.equal(parsed.maxOutputBytes,undefined); assert.deepEqual(parsed.sampling,{});
  bad(req({input:' \t'}),'input'); bad(req({input:[]}),'input'); bad(req({input:null}),'input');
  bad(req({input:[{role:'assistant',content:'no user'}]}),'input');
  const full=Array.from({length:128},()=>({role:'user',content:'x'}));
  assert.equal(parseResponsesRequest(req({input:full})).messages.length,128);
  bad(req({input:full,instructions:'x'}),'input'); bad(req({input:[...full,full[0]]}),'input');
  bad(null,null); bad([],null); bad(req({stream:1}),'stream'); bad(req({model:''}),'model');
});

test('Responses: unknown keys are not reflected and metadata/prototype pollution are not accepted', () => {
  const body=JSON.parse('{"model":"demo:echo","input":"x","__proto__":{"nested":"synthetic-secret"}}');
  assert.throws(()=>parseResponsesRequest(body),e=>{
    assert.ok(e instanceof ChatRequestError); assert.equal(e.param,'request');
    assert.doesNotMatch(JSON.stringify(e)+e.message,/__proto__|synthetic-secret/); return true;
  });
  bad(Object.create({model:'demo:echo',input:'x'}),null);
});
