# Phase 2 checkpoint / 第二阶段交付

Baseline 0.2.0-alpha.1 · 2026-12-31

- WorkBuddy, Codex, OpenCode and Ollama command candidates read-only; no CLI execution. Actual service PATH at the time showed codebuddy/codex/opencode candidate found, ollama not found; all account authentication and entitlement unknown. This does not prove installation outside PATH.
- Local-only Ollama integration: explicit config, fixed trusted localhost transport, live cloud-disabled policy and exact installed local completion models, local source selectors, no prompts on discovery, no model auto-download/account data/tools/context shifting, redacted failure. Synthetic HTTP transport and browser fixture validated; no real Ollama service, model, install or account call.
- Developer/system/user/assistant text, common LangChain fields, deterministic mock byte limit, no fabricated usage, real terminal counts when available. Actual isolated ChatOpenAI 1.8.5 invoke + stream + length-limit smoke 3/3, zero external network, no original application execution or modification.
- Config and aggregate runtime diagnostics, real browser default/synthetic local paths with 320/390/768/1280 px.
- Stage baseline: 60 tests passed, strict TypeScript and syntax checks; actual CLI startup/auth/shutdown tested with synthetic key/default mode. Cross-OS CI draft present but not run, Mac only verified.

The exact actual provider terms and tool-isolation gates for WorkBuddy, Codex and OpenCode remain unverified. Keep closed; see provider-onboarding.md. Official Ollama source v0.40.26 reviewed; a real user model requires the user opt in, trust the local daemon and disable logging. No assumption of free credits or entitlement.
