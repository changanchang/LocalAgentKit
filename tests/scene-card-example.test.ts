// End-to-end: execute the command the reader copies, not an imported mock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cli = fileURLToPath(new URL('../examples/scene-card.mjs', import.meta.url));
function run(...args: string[]) {
  const env: Record<string,string> = { PATH: '' };
  // The exercise uses only Node and built-ins; omit provider credentials and config.
  if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8', timeout: 30_000, shell: false, env, input: '',
  });
  assert.ifError(result.error);
  assert.doesNotMatch(result.stdout + result.stderr, /lak_(?:client_)?[A-Za-z0-9_-]{30,}/);
  return result;
}
for (const lang of ['en', 'zh']) {
  test('Scene Card CLI: both real transports return the same simulated ' + lang + ' card', () => {
    const outputs = ['sdk', 'gateway'].map(mode => {
      const r = run(mode, '--lang', lang, '--json');
      assert.equal(r.status, 0, r.stderr);
      const output = JSON.parse(r.stdout);
      assert.equal(output.mode, mode);
      assert.equal(output.receipt.model, 'demo:echo');
      assert.equal(output.receipt.simulated, true);
      for (const field of ['setting', 'goal', 'turn']) {
        assert.equal(typeof output.card[field], 'string');
        assert.ok(output.receipt.text.includes(output.card[field]));
      }
      assert.ok(output.receipt.text.startsWith('[Demo: demo] Echo: '));
      return output;
    });
    assert.deepEqual(outputs[0].card, outputs[1].card);
    assert.deepEqual(outputs[0].receipt, outputs[1].receipt);
  });
}
test('Scene Card source quickstart emits Markdown and never implies AI-authored prose', () => {
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^# Scene card · The last crossing/);
  assert.match(r.stdout, /simulated echo, not generated prose/);
});
test('Scene Card rejects unknown modes or noninteractive editing without exporting a partial card', () => {
  for (const args of [['unavailable'], ['--lang', 'other'], ['sdk', '--edit']]) {
    const r = run(...args);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
  }
});
