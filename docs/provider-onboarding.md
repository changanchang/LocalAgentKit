# Provider onboarding / 新增 Agent 准入

An adapter being technically executable is not authorization. Do not add a universal allow-real switch. Default candidates expose only PATH evidence and no model IDs. Expand the registry only through separately reviewed explicit policy gates.

## Admission checklist
1. Identify official provider SDK/CLI/API version and permitted application/plan-specific usage, with exact official terms/docs and review date. Personal subscription, gifted quota, and zero rate are not identical; never imply access to all models or free usage. Do not extract session tokens, reverse private APIs, evade limits, share accounts or route around quotas.
2. Confirm the provider permits the intended single-user local integration for this purpose, especially a generic text API rather than an internal programming agent. If ambiguous, keep the account adapter closed.
3. Prove effective no-tool isolation (files, shell, MCP, plugins, hooks, config, embedding context, session reuse). Read-only alone is insufficient; absence of tool parameters is not proof a CLI cannot execute tools. Require a verifiable supported mechanism.
4. Use exact source-qualified model IDs; separate installation, login, catalog, entitlement and request permission. Do not run generation during scan, or silently fallback on busy/permission/budget errors.
5. Implement a cancellable request-scoped adapter with bounded metadata/body/output and redacted errors. Test disconnect during discovery and generation, malformed frames, timeout, empty response, stale model, policy change, no tools, and independent simultaneous requests using synthetic fixtures.
6. Run real synthetic-prompt smoke only after the user authorizes potential quota consumption and provider permission is verified. Report actual token/count information only when sourced from the provider. No user prompt or secret retention by default.

## Current readiness
| Provider | Official interface | Blocker |
| --- | --- | --- |
| WorkBuddy / CodeBuddy Code | SDK supports programmatic embedding and local CLI login | Generic third-party text relay/plan permission + complete tool/extension isolation unverified |
| Codex | noninteractive CLI / documented API | generic plan relay rights and no-file-read/tool isolation unverified |
| OpenCode | documented server API | specific upstream plan rights + configuration/session/tool isolation |
| Ollama local | official direct local inference API | explicit user opt-in and verified live cloud-disabled/local model; real-daemon test not yet performed |

For WorkBuddy, an example question to ask the provider: “Does my personal plan allow a single-user app running only on 127.0.0.1 to expose an OpenAI-compatible plain text gateway via the official SDK, including use from non-coding applications, with no account sharing, resale, quota circumvention or credential export? Which documented options disable all built-in tools, MCP, plugins/hooks and file/context access?” Request the applicable region/plan scope in writing. Until confirmed, leave generation disabled.

Implementations are independent and original. Any future third-party code must be separately reviewed and its notices preserved.
