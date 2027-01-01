import { stat, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { RegistryError } from './errors.ts';
import type { AgentAdapter, AgentDiscovery, AgentPolicyReason, ProviderCategory, LocalInferenceReason, GenerationInput, GenerationResult, InstallStatus } from './types.ts';

/**
 * Closed candidates only. Public documentation identifies these command names;
 * neither matching a name nor a file's execute bit authenticates its binary.
 */
const windows = process.platform === 'win32';
const koboldCommands = process.platform === 'darwin' ? ['koboldcpp-mac-arm64']
  : windows ? ['koboldcpp', 'koboldcpp-oldpc']
  : process.platform === 'linux' ? ['koboldcpp-linux-x64', 'koboldcpp-linux-x64-nocuda', 'koboldcpp-linux-x64-oldpc']
  : [];

// All names below are documented official CLI commands / release filenames.
// Matching an executable never authenticates its provenance. In particular,
// legacy aliases do not imply current login or valid subscription.
const providers = [
  { id: 'workbuddy', category: 'agent-cli', name: 'WorkBuddy / CodeBuddy Code', command: 'codebuddy',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://www.codebuddy.ai/docs/cli/sdk' },
  { id: 'codex', category: 'agent-cli', name: 'Codex', command: 'codex',
    reasonCode: 'isolation_unverified', docsURL: 'https://developers.openai.com/codex/noninteractive/' },
  { id: 'opencode', category: 'agent-cli', name: 'OpenCode', command: 'opencode',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://opencode.ai/docs/server/' },
  { id: 'ollama', category: 'local-runtime', name: 'Ollama', command: 'ollama',
    reasonCode: 'integration_pending', docsURL: 'https://docs.ollama.com/api/introduction' },
  { id: 'claude-code', category: 'agent-cli', name: 'Claude Code', command: 'claude',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://code.claude.com/docs/en/setup' },
  { id: 'gemini-cli', category: 'agent-cli', name: 'Gemini CLI', command: 'gemini',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://geminicli.com/docs/get-started/installation/' },
  { id: 'qwen-code', category: 'agent-cli', name: 'Qwen Code', command: 'qwen',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://qwenlm.github.io/qwen-code-docs/en/users/quickstart/' },
  { id: 'kimi-code', category: 'agent-cli', name: 'Kimi Code CLI', command: 'kimi',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://www.kimi.com/code/docs/en/kimi-code-cli/reference/kimi-command.html' },
  // A generic executable called "agent" is too ambiguous. The specific
  // official legacy alias remains documented in the migration guide.
  { id: 'cursor-cli', category: 'agent-cli', name: 'Cursor CLI (legacy)', command: 'cursor-agent',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://docs.grok.com/build/whats-new' },
  { id: 'grok-build', category: 'agent-cli', name: 'Grok Build CLI', command: 'grok',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://docs.grok.com/build/overview' },
  { id: 'github-copilot', category: 'agent-cli', name: 'GitHub Copilot CLI', command: 'copilot',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli' },
  { id: 'aider', category: 'agent-cli', name: 'Aider', command: 'aider',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://aider.chat/docs/install.html' },
  { id: 'goose', category: 'agent-cli', name: 'Goose', command: 'goose',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://block.github.io/goose/' },
  { id: 'kiro-cli', category: 'agent-cli', name: 'Kiro CLI', command: 'kiro-cli',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://kiro.dev/docs/cli/installation/' },
  { id: 'amp', category: 'agent-cli', name: 'Amp', command: 'amp',
    reasonCode: 'provider_terms_unverified', docsURL: 'https://ampcode.com/docs/cli' },
  { id: 'lmstudio', category: 'local-runtime', name: 'LM Studio', command: 'lms',
    reasonCode: 'integration_pending', docsURL: 'https://lmstudio.ai/docs/developer' },
  { id: 'llamacpp', category: 'local-runtime', name: 'llama.cpp', command: 'llama-server',
    reasonCode: 'integration_pending', docsURL: 'https://github.com/ggml-org/llama.cpp/tree/master/tools/server' },
  // Jan Desktop does not bundle the current Jan Agent CLI.
  { id: 'jan', category: 'agent-cli', name: 'Jan Agent CLI', command: 'jan',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://docs.jan.ai/agent/quickstart' },
  { id: 'cline', category: 'agent-cli', name: 'Cline CLI', command: 'cline',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://docs.cline.bot/getting-started/installing-cline' },
  { id: 'continue-cli', category: 'agent-cli', name: 'Continue CLI', command: 'cn',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://docs.continue.dev/cli/quickstart' },
  { id: 'trae-agent', category: 'agent-cli', name: 'TRAE Agent', command: 'trae-cli',
    reasonCode: 'upstream_terms_unverified', docsURL: 'https://github.com/bytedance/trae-agent' },
  // Upstream v2 documents a distinct console script in pyproject.toml.
  // Do not mistake the separate v1 server or generic Python for v2.
  { id: 'mlx', category: 'local-runtime', name: 'MLX-LM v2 (experimental)', command: 'mlx_lm.server_v2',
    reasonCode: 'integration_pending', docsURL: 'https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER_V2.md' },
  // Release names vary by platform. Do not search downloads/application folders.
  { id: 'koboldcpp', category: 'local-runtime', name: 'KoboldCpp', command: koboldCommands,
    reasonCode: 'integration_pending', docsURL: 'https://github.com/LostRuins/koboldcpp' },
] as const satisfies ReadonlyArray<{
  id: string; category: ProviderCategory; name: string; command: string | readonly string[];
  reasonCode: AgentPolicyReason; docsURL: string;
}>;

/** Only explicitly reviewed local integrations; PATH-only/cloud candidates have no execution gate. */
export type LocalInferenceProviderId = 'ollama' | 'llamacpp' | 'mlx';
export function localInferencePolicyFor(id: string): LocalInferenceReason | undefined {
  switch (id) {
    case 'ollama': return 'local_inference_verified';
    case 'llamacpp': case 'mlx': return 'local_operator_attested';
    default: return undefined;
  }
}
export function isLocalInferenceProviderId(id: string): id is LocalInferenceProviderId {
  return localInferencePolicyFor(id) !== undefined;
}

const maxEntries = 256;
const maxEntryLength = 4096;
// Identity brand, not a caller-supplied capability flag. Registry discovery
// may automatically invoke only these known, pure PATH-only candidates.
const pathOnlyAdapters = new WeakSet<AgentAdapter>();
export function isPathOnlyDiscoveryAdapter(adapter: AgentAdapter): boolean {
  return pathOnlyAdapters.has(adapter);
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

/**
 * Check exact candidate filenames only, not directory contents, executable
 * bytes, vendor config, or login state. Never run a candidate, including
 * --version/--help. No shell/process/network API is used.
 */
async function probePath(command: string | readonly string[], path: string | null, signal?: AbortSignal): Promise<InstallStatus> {
  signal?.throwIfAborted();
  if (!path) return 'unknown';
  const dirs = path.split(delimiter);
  let incomplete = dirs.length > maxEntries;
  const seen = new Set<string>();
  const commands = typeof command === 'string' ? [command] : command;
  if (commands.length === 0) return 'unknown';
  const files = windows ? commands.flatMap(name => [name + '.exe', name + '.cmd']) : commands;
  for (const raw of dirs.slice(0, maxEntries)) {
    signal?.throwIfAborted();
    const dir = windows && raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
    // Empty/relative PATH entries resolve against arbitrary CWDs. Do not
    // inspect them. On Windows only local drive-qualified paths are probed.
    if (!dir || dir.length > maxEntryLength || !isAbsolute(dir) ||
        (windows && !/^[A-Za-z]:[\\/]/.test(dir))) {
      incomplete = true;
      continue;
    }
    if (seen.has(dir)) continue;
    seen.add(dir);
    for (const file of files) {
      signal?.throwIfAborted();
      const location = join(dir, file);
      try {
        const info = await stat(location);
        signal?.throwIfAborted();
        if (!info.isFile()) continue;
      } catch (error) {
        signal?.throwIfAborted();
        const code = errorCode(error);
        if (code !== 'ENOENT' && code !== 'ENOTDIR') incomplete = true;
        continue;
      }
      try {
        // Unix X_OK checks execute permission; on Windows the extension and
        // file-existence check is all this stage claims. No binary validation.
        await access(location, windows ? constants.F_OK : constants.X_OK);
        signal?.throwIfAborted();
        return 'found';
      } catch (error) {
        signal?.throwIfAborted();
        const code = errorCode(error);
        // A regular file without Unix execute permission is not a candidate.
        // Other failures (including disappearance between checks) are unknown.
        if (windows || code !== 'EACCES') incomplete = true;
      }
    }
  }
  return incomplete ? 'unknown' : 'not_found';
}

/** Returns fresh static metadata, so failed scans cannot drop the policy gate. */
export function describeBlockedProvider(id: string, installStatus: InstallStatus = 'unknown'): AgentDiscovery | undefined {
  const info = providers.find(row => row.id === id);
  if (!info) return undefined;
  return {
    id,
    category: info.category,
    name: info.name,
    status: 'unknown',
    simulated: false,
    installStatus,
    authStatus: 'unknown',
    policy: { state: 'blocked', reasonCode: info.reasonCode, docsURL: info.docsURL },
    capabilities: { discovery: 'path-only', generation: false, streaming: false, cancellation: false, tools: false },
    models: [],
    membership: null,
    grantedCredits: null,
  };
}

export interface DiscoveryAdapterOptions {
  /** For deterministic tests; null denotes no PATH. Omit to use service PATH. */
  path?: string | null;
  includeOllama?: boolean;
}

/**
 * Register candidates with no generation implementation. The model registry
 * also enforces their gate even if a candidate reports an invalid catalog.
 */
export function createDiscoveryAdapters(options?: DiscoveryAdapterOptions): AgentAdapter[] {
  return providers.filter(row => row.id !== 'ollama' || options?.includeOllama !== false).map(info => {
    const adapter: AgentAdapter = Object.freeze({
      id: info.id,
      simulated: false,
      async discover(signal?: AbortSignal): Promise<AgentDiscovery> {
        const path = options?.path === undefined ? process.env.PATH ?? null : options.path;
        const result = await probePath(info.command, path, signal);
        return describeBlockedProvider(info.id, result)!;
      },
      async *generate(_input: GenerationInput, _signal: AbortSignal): AsyncIterable<string, GenerationResult | void> {
        throw new RegistryError('agent_unavailable');
      },
    });
    pathOnlyAdapters.add(adapter);
    return adapter;
  });
}
