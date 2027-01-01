// A small writing client, not a text-generation benchmark. Node.js 22.18+.
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { embeddedPreview, gatewayPreview } from './scene-transports.mjs';

const copy = {
  en: {
    heading: 'Scene card', labels: ['Setting', 'Goal', 'Turn'], title: 'The last crossing',
    fields: ['A ferry pier after the last boat', 'Lin must deliver a letter before dawn', 'The lighthouse replies in Morse code'],
    note: 'Transport receipt (simulated echo, not generated prose)',
    edit: 'Press Enter to keep each value. Use fictional details only.',
  },
  zh: {
    heading: '场景卡', labels: ['地点', '目标', '转折'], title: '末班渡船',
    fields: ['末班船驶离后的渡口', '林舟必须在天亮前送出一封信', '对岸的灯塔突然用摩尔斯电码回应'],
    note: '接入回执（模拟回显，不是模型创作）', edit: '直接回车保留原值。请只输入虚构内容。',
  },
};
const usage = 'node examples/scene-card.mjs [sdk|gateway] [--lang en|zh] [--edit] [--json]';
const help = usage + '\nBuild a fictional scene card; demo:echo only. No model download or vendor account.\n';
class InputError extends Error {}
const { values, positionals } = (() => {
  try {
    return parseArgs({ allowPositionals: true, options: {
      lang: { type: 'string', default: 'en' }, edit: { type: 'boolean' },
      json: { type: 'boolean' }, help: { type: 'boolean' },
    } });
  } catch { return { values: {}, positionals: ['invalid'] }; }
})();

async function edit(fields, labels, intro) {
  if (!process.stdin.isTTY) throw new InputError('--edit requires an interactive terminal.');
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    process.stderr.write(intro + '\n');
    for (let i = 0; i < fields.length; i++) {
      const answer = (await rl.question(labels[i] + ' [' + fields[i] + ']: ')).trim();
      if (!answer) continue;
      if (Array.from(answer).length > 48 || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(answer)) {
        throw new InputError('Use 1–48 visible characters per field.');
      }
      fields[i] = answer;
    }
  } finally { rl.close(); }
}

async function main() {
  if (values.help) { process.stdout.write(help); return; }
  const mode = positionals[0] ?? 'sdk';
  if (positionals.length > 1 || !['sdk', 'gateway'].includes(mode) || !Object.hasOwn(copy, values.lang ?? '')) {
    throw new InputError(usage);
  }
  const t = copy[values.lang];
  const fields = [...t.fields];
  if (values.edit) await edit(fields, t.labels, t.edit);
  const brief = fields.map((value, i) => t.labels[i] + ': ' + value).join('\n');
  const request = {
    model: 'demo:echo', messages: [{ role: 'user', content: brief }], max_tokens: 1024,
  };
  const receipt = mode === 'sdk' ? await embeddedPreview(request) : await gatewayPreview(request);
  // This fixture has an exact, documented response. Never synthesize it on error.
  if (receipt.text !== '[Demo: demo] Echo: ' + brief) throw new Error('Incomplete receipt');
  const card = { title: t.title, setting: fields[0], goal: fields[1], turn: fields[2] };
  const markdown = '# ' + t.heading + ' · ' + t.title + '\n\n' +
    fields.map((v, i) => '- **' + t.labels[i] + ':** ' + v).join('\n') +
    '\n\n**' + t.note + '** · ' + mode + ' / demo:echo\n\n' +
    receipt.text.split('\n').map(s => '> ' + s).join('\n') + '\n';
  process.stdout.write(values.json ? JSON.stringify({ mode, card, receipt }, null, 2) + '\n' : markdown);
}
try { await main(); }
catch (error) {
  // No bearer key, input, proxy response or raw exceptions in diagnostics.
  console.error(error instanceof InputError ? error.message : 'Scene card failed; no completed card was exported.');
  process.exitCode = 1;
}
