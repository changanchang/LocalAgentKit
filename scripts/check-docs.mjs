// Lightweight repository documentation contract check; no network or dependencies.
import { readFile, access } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const locales = ['zh-CN', 'zh-TW', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de'];
const localized = locales.map(locale => `docs/i18n/README.${locale}.md`);
const guides = ['README.md', ...localized, 'docs/usage.md', 'docs/sdk.md', 'docs/roadmap.md', 'docs/i18n/TRANSLATING.md', 'docs/examples.md', 'docs/compatibility.md', 'docs/faq.md', 'docs/index.html'];
const entry = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const errors = [];
let checkedLinks = 0;

for (const name of guides) {
  const path = resolve(root, name);
  const body = await readFile(path, 'utf8');
  const prose = body.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  const references = [
    ...Array.from(prose.matchAll(/\]\(([^)\s]+)\)/g), match => match[1]),
    ...Array.from(prose.matchAll(/\b(?:href|src)="([^"]+)"/g), match => match[1])
  ];
  for (const raw of references) {
    if (/^(?:https?:|mailto:|#)/i.test(raw)) continue;
    const [target, anchor] = raw.split('#', 2);
    const [file, query] = target.split('?', 2);
    if (!file && name === 'docs/index.html' && /^(lang=en|lang=zh)$/.test(query ?? '') && !anchor) {
      checkedLinks++;
      continue;
    }
    const decoded = decodeURIComponent(file);
    const destination = resolve(dirname(path), decoded);
    const rel = relative(root, destination);
    if (!file || isAbsolute(decoded) || rel.startsWith('..') || isAbsolute(rel)) {
      errors.push(`${name}: unsafe local link ${raw}`);
      continue;
    }
    try {
      await access(destination);
      checkedLinks++;
      if (anchor) {
        const text = await readFile(destination, 'utf8');
        const simple = decodeURIComponent(anchor);
        const headings = text.match(/^#{1,6}\s+.+$/gm) ?? [];
        const slug = value => value.toLowerCase().replace(/^#+\s+/, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
        if (!text.includes(`id="${simple}"`) && !headings.some(value => slug(value) === simple)) {
          errors.push(`${name}: missing anchor ${raw}`);
        }
      }
    } catch {
      errors.push(`${name}: broken local link ${raw}`);
    }
  }

  if (name === 'README.md' || localized.includes(name)) {
    for (const required of ['demo:echo', '127.0.0.1:8318/v1', '/v1/chat/completions', '23', entry.version, 'npm start', 'Apache-2.0']) {
      if (!body.includes(required)) errors.push(`${name}: missing current contract ${required}`);
    }
    for (const other of ['README.md', ...localized]) {
      if (other === name) continue;
      const expected = name === 'README.md' ? other : other === 'README.md' ? '../../README.md' : other.split('/').at(-1);
      if (!body.includes(`](${expected})`)) errors.push(`${name}: missing language link ${expected}`);
    }
  }
}

for (const required of ['docs/usage.md', 'docs/sdk.md', 'docs/i18n/', 'docs/roadmap.md', 'docs/images/', 'examples/', 'docs/examples.md', 'docs/compatibility.md', 'docs/faq.md', 'docs/index.html', 'docs/site.css', 'docs/site.js']) {
  if (!entry.files.includes(required)) errors.push(`Source distribution excludes ${required}`);
}
const providerSource = await readFile(resolve(root, 'src/core/providers.ts'), 'utf8');
const candidateIds = [...providerSource.matchAll(/\{ id: '([^']+)', category: '/g)].map(match => match[1]);
const compatibility = await readFile(resolve(root, 'docs/compatibility.md'), 'utf8');
const documentedIds = [...compatibility.matchAll(/^\| [^|]+ \| `([^`]+)` \| PATH \|/gm)].map(match => match[1]);
if (candidateIds.length !== 23 || documentedIds.length !== candidateIds.length || new Set(documentedIds).size !== candidateIds.length || candidateIds.some(id => !documentedIds.includes(id))) {
  errors.push('Compatibility center has drifted from the closed provider catalog.');
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Documentation checked: ${localized.length + 1} languages, ${checkedLinks} relative links, distribution and ${candidateIds.length}-candidate catalog contracts.`);
}
