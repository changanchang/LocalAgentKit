// Test the actual local install, not a source-tree import. All generated files,
// npm settings/cache and the consumer are disposable; no account or daemon is used.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
// npm supplies the JS CLI path on all supported OSes, including Windows. Calling
// it with this Node executable avoids invoking a shell or resolving npm on PATH.
const npmCli = process.env.npm_execpath;
assert(npmCli, 'Run npm run check:package.');
const scratch = mkdtempSync(join(tmpdir(), 'localagentkit-package-'));
try {
  const consumer = join(scratch, 'consumer');
  const userConfig = join(scratch, 'npm-user-config');
  const globalConfig = join(scratch, 'npm-global-config');
  mkdirSync(consumer);
  writeFileSync(userConfig, '');
  writeFileSync(globalConfig, '');
  writeFileSync(join(consumer, 'package.json'), '{"name":"localagentkit-smoke","private":true,"type":"module"}\n');

  // Do not inherit user credentials, npm auth configuration, NODE_OPTIONS,
  // NODE_PATH, provider environment variables or proxy settings.
  const env = {
    PATH: dirname(process.execPath), HOME: scratch, USERPROFILE: scratch,
    APPDATA: scratch, LOCALAPPDATA: scratch, TMPDIR: scratch, TMP: scratch, TEMP: scratch,
    CI: 'true',
    npm_config_userconfig: userConfig,
    npm_config_globalconfig: globalConfig,
    npm_config_cache: join(scratch, 'npm-cache'),
    npm_config_registry: 'http://127.0.0.1:9',
    npm_config_offline: 'true', npm_config_ignore_scripts: 'true',
    npm_config_audit: 'false', npm_config_fund: 'false',
  };
  // The small set of Windows process variables are needed for an ordinary
  // process launch on Windows. They contain system paths, not account settings.
  for (const key of ['SystemRoot', 'WINDIR', 'ComSpec', 'PATHEXT']) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  function runNode(args, label, { cwd = scratch, childEnv = env } = {}) {
    const result = spawnSync(process.execPath, args, {
      cwd, env: childEnv, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
      timeout: 120_000, shell: false,
    });
    if (result.error) throw new Error(`${label}: ${result.error.message}`);
    assert.equal(result.status, 0, `${label} failed:\n${result.stderr}\n${result.stdout}`);
    return result.stdout;
  }

  // Pack the already compiled SDK from outside its checkout, with no lifecycle
  // hooks, under the isolated npm configuration. Never publish to a registry.
  const packed = JSON.parse(runNode([npmCli, 'pack', repo, '--json', '--offline', '--ignore-scripts', '--pack-destination', scratch], 'npm pack'));
  assert.equal(packed.length, 1);
  assert.equal(packed[0].name, 'localagentkit');
  assert.equal(basename(packed[0].filename), packed[0].filename);
  const paths = packed[0].files.map(file => file.path);
  for (const required of ['package.json', 'LICENSE', 'dist/sdk.js', 'dist/sdk.d.ts', 'examples/scene-card.mjs', 'examples/scene-transports.mjs', 'docs/examples.md', 'docs/compatibility.md', 'docs/faq.md', 'docs/index.html', 'docs/site.css', 'docs/site.js', 'docs/images/quickstart.gif']) {
    assert(paths.includes(required), `Required package file missing: ${required}`);
  }
  // Check the known local-only records and common sensitive file names. This is
  // a packaging regression guard, not a substitute for reviewing published files.
  const privatePath = /(?:^|\/)(?:\.git|\.github|node_modules|\.localagentkit|\.npmrc|\.env(?:\.[^/]+)?|\.DS_Store|HANDOFF\.md|config\.local\.json|local-acceptance-[^/]+\.md|[^/]+\.(?:log|pem|key|p12|pfx))(?=\/|$)/i;
  assert.deepEqual(paths.filter(path => privatePath.test(path)), [], 'Local/private files must not enter the package.');
  const tarball = join(scratch, packed[0].filename);
  runNode([npmCli, 'install', tarball, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock', '--no-save'], 'Offline tarball install', { cwd: consumer });

  const modules = join(consumer, 'node_modules');
  const installed = join(modules, 'localagentkit');
  const metadata = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.deepEqual(Object.keys(metadata[field] ?? {}), [], `Unexpected runtime dependency in ${field}.`);
  }
  assert.deepEqual(readdirSync(modules).filter(name => !name.startsWith('.')), ['localagentkit']);

  const fixture = join(consumer, 'smoke.mjs');
  writeFileSync(fixture, `import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { Server, Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
let unexpectedIO = 0;
const forbidden = () => { unexpectedIO++; throw new Error('Unexpected network access or listener'); };
globalThis.fetch = forbidden;
Server.prototype.listen = forbidden;
Socket.prototype.connect = forbidden;
const expectedEntry = realpathSync(fileURLToPath(new URL('./node_modules/localagentkit/dist/sdk.js', import.meta.url)));
assert.equal(realpathSync(fileURLToPath(import.meta.resolve('localagentkit'))), expectedEntry);
const { createLocalAgentKit } = await import('localagentkit');
const kit = await createLocalAgentKit();
try {
  const models = await kit.listModels();
  assert(Array.isArray(models));
  assert(models.some(model => model.id === 'demo:echo' && model.simulated === true));
  const result = await kit.generate({model:'demo:echo',messages:[{role:'user',content:'synthetic package verification'}]});
  assert.equal(result.text, '[Demo: demo] Echo: synthetic package verification');
  assert.equal(result.model, 'demo:echo');
  assert.equal(result.simulated, true);
  assert.equal(result.finishReason, 'stop');
} finally {
  await kit.close();
}
assert.equal(unexpectedIO, 0);
`);
  // Disable Node's type stripping to prove that .js exports and their complete
  // runtime import graph do not need the source TS files or a transpiler.
  const noStrip = process.allowedNodeEnvironmentFlags.has('--no-strip-types') ? '--no-strip-types' : '--no-experimental-strip-types';
  runNode([noStrip, fixture], 'Installed ESM SDK smoke test', { cwd: consumer, childEnv: { ...env, PATH: scratch } });

  // The repo's *development* TS compiler checks the installed declaration graph
  // from the isolated consumer. Nothing is installed for the consumer but the SDK.
  const typed = join(consumer, 'smoke.mts');
  writeFileSync(typed, `import { createLocalAgentKit } from 'localagentkit';
const kit = await createLocalAgentKit();
const models = await kit.listModels();
const id: string = models[0].id;
const result = await kit.generate({model:'demo:echo',messages:[{role:'user',content:'synthetic declaration check'}]});
const text: string = result.text;
const simulated: boolean = result.simulated;
// @ts-expect-error The result is typed; a text result is not a number.
const invalid: number = result.text;
await kit.close();
`);
  runNode([join(repo, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '--strict', '--target', 'ES2024', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--types', 'node', '--typeRoots', join(repo, 'node_modules', '@types'), typed], 'Installed TypeScript SDK declarations', { cwd: consumer });
  console.log(`Package smoke check passed (${paths.length} packaged files; offline install, ESM, declarations, mock generation).`);
} finally {
  // This exact directory was created by mkdtemp above, never a user/project path.
  rmSync(scratch, { recursive: true, force: true });
}
