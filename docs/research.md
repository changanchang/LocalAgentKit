# Reference & provider-policy review / 参考与合规核验

Reviewed 2026-12-31. These are architecture references, not incorporated code or assets.

| Reference | Verified revision/license | Use in LocalAgentKit |
| --- | --- | --- |
| [AI-Novel-Writing-Assistant](https://github.com/ExplosiveCoderflome/AI-Novel-Writing-Assistant) | AGPL-3.0 (reviewed separately; no code incorporated) | Learn source-qualified routing, independent auth/catalog/entitlement state and timeout/cancel separation; no code copied. |
| [Cligent](https://github.com/sublang-ai/cligent/tree/84c1e518a039204ed9f97ad131310648608e37eb) | 84c1e51, Apache-2.0 | Runtime readiness, model discovery and asynchronous normalized stream; do not share SDK sessions across calls or add a heavy execution dependency. |
| [OpenDesign](https://github.com/zabbrotechnologies/opendesign/tree/affce81d1248fc49344294525057e17712487639) | affce81, Apache-2.0 | Adapter definitions/registry/shared stream, clear local status hierarchy, original UI inspired by visual simplicity. [Adapter contract](https://github.com/zabbrotechnologies/opendesign/blob/affce81d1248fc49344294525057e17712487639/docs/agent-adapters.md). |

## Real provider gate

No provider is enabled; discovery of mock fixtures does not run a CLI. Neither catalog presence nor a subscription is proof of API authorization, zero incremental cost, or quota. Unknown multiplier remains null. No private API reverse engineering, credential extraction, automatic fallback or quota avoidance.

- **WorkBuddy / CodeBuddy Code** (first candidate): [official SDK](https://www.codebuddy.ai/docs/cli/sdk), [mainland SDK](https://www.codebuddy.cn/docs/cli/sdk), [permissions](https://www.codebuddy.cn/docs/cli/sdk-permissions), [terms](https://www.codebuddy.ai/document/term). SDK documents embedded use and existing login. Disabling built-in tools alone does not disable MCP; configuration/extension/hook isolation needs a separate proof. Terms constrain transfer, sublicensing and unauthorized use. Not established that the specific plan/region permits arbitrary third-party model gateway use. Remains blocked pending confirmation.
- **Codex**: [noninteractive mode](https://developers.openai.com/codex/noninteractive/), [using Codex with ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan), [terms](https://openai.com/policies/terms-of-use/). Supported automation is not blanket permission to expose an account through a generic API or avoid usage limits. Read-only sandbox is not a no-file-read guarantee. Remains blocked until authorized method and strict isolation are verified.
- **OpenCode**: [server API](https://opencode.ai/docs/server/), [providers](https://opencode.ai/docs/providers/). Local server functionality does not grant all upstream provider rights. Verify the specific provider account, authorization, tools/config and session isolation. Remains blocked.

Before adding a real provider, document its supported official SDK/CLI version, permitted embedding/usage for that customer plan, supported text-only execution and cancellation, no credential copying, billing/credit metadata provenance, handling of log/error redaction, and a user-approved narrowly scoped smoke test. If any hard gate fails, keep the adapter disabled.


## Phase 2: official local Ollama API, not a subscription relay
- [Official FAQ](https://docs.ollama.com/faq): cloud can be disabled on the server process. Review was pinned to [Ollama v0.40.26](https://github.com/ollama/ollama/releases/tag/v0.40.26).
- [status/handler](https://github.com/ollama/ollama/blob/v0.40.26/server/routes.go), [policy](https://github.com/ollama/ollama/blob/v0.40.26/internal/cloud/policy.go), [local source references](https://github.com/ollama/ollama/blob/v0.40.26/internal/modelref/modelref.go), [model list](https://github.com/ollama/ollama/blob/v0.40.26/server/model_list.go), [API types](https://github.com/ollama/ollama/blob/v0.40.26/api/types.go): live cloud-disabled status + exact installed model + explicit local source + completion capability. Missing or malformed status, remote alias, unknown finish/unsupported model, or failure blocks. No fallback.
- [Request logging](https://github.com/ollama/ollama/blob/v0.40.26/server/inference_request_log.go): the daemon may log request bodies if its own request-debug setting is enabled; user must disable it before private content. Gateway does not inspect/write vendor config. A local process masquerading as trusted Ollama cannot be authenticated solely by this HTTP protocol.
- WorkBuddy SDK, Codex and OpenCode remain independently blocked. The official discovery of a command on PATH gives no proof of authorized generic subscription/API usage.
