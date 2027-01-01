# Contributing / 贡献指南

This is an independent alpha under Apache-2.0. Contributions are welcome under the same license; do not submit code or assets you cannot license.

- Node.js 22.18+; use `npm ci --ignore-scripts` to install pinned **development-only** dependencies.
- Run `npm run verify` for strict types, syntax, multilingual document checks, HTTP/SDK tests, compiled SDK build and an isolated offline package install.
- Each adapter must have a unique source ID; discovery is non-generative; generation returns request-scoped text pieces and cooperates with cancellation.
- Use fake accounts/fixtures only. Do not include credentials, private prompts, project files from other repositories, logs or provider account records.
- Add tests for failures, cancellation and exact model selection. Keep error messages redacted; no automatic fallback. Preserve the account-provider closed gates and exact opt-in, cloud-disabled local Ollama gate.
- Any future real adapter requires a provider authorization/terms record and proof that tools, file access, commands, MCP, hooks, plugins, and shared sessions are disabled reliably. Document limitations and new dependencies.
- No copied AGPL implementation or third-party asset without verified license and compliance. Keep the dashboard bilingual and accessible.

所有新增适配器应遵循独立会话、明确来源、取消优先和最小权限。使用模拟数据测试，禁止提交密钥或隐私数据。

## Good first contributions / 新贡献者可以从这里开始

| Starter task | Acceptance |
| --- | --- |
| Translate or polish a quick start | Follow the [language checklist](docs/i18n/TRANSLATING.md); test the fictional demo commands. |
| Reproduce a client compatibility issue | Include release, client version, synthetic request and redacted result; distinguish plain text from unsupported features. |
| Improve first-run instructions | Test one supplied launcher in a clean environment and report precisely what worked. |
| Add an example for a new app | Keep it opt-in and mock-first; demonstrate the exact supported API surface without account access. |
| Document an adapter candidate | Cite the official SDK, permitted usage scope and isolation controls in the [provider evidence](docs/provider-matrix.md). Discovery alone is not a callable adapter. |

Check [Issues](https://github.com/changanchang/LocalAgentKit/issues) and the [roadmap](docs/roadmap.md) before starting a change. Use a small, focused pull request with test steps. Please submit security reports privately through the link in [SECURITY.md](SECURITY.md), not public issues.
