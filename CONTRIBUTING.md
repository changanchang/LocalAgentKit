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
