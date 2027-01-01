# Changelog

## 0.6.1-alpha.1 — product overview and example application
- Reorganized nine-language quickstarts around the two integration paths, with a real simulated dashboard tour and refreshed original project artwork.
- Added the bilingual Scene Card example with both direct SDK and temporary scoped-key HTTP gateway paths, verified through the executable CLI in English and Chinese.
- Added compatibility center for all 23 discovery candidates, bilingual FAQ, documentation portal and contributor starter tasks. No provider admission or API behavior changed.

## 0.6.0-alpha.1 — standalone gateway + embedded SDK
- In-process Node.js / TypeScript API for explicitly authorized model access, no LocalAgentKit HTTP listener; compiled ESM and declarations.
- HTTP and SDK share route, parameter, terminal and text validation; default simulated operation and real-account gates unchanged.
- SDK lifecycle, cancellation and resource limits; isolated consumer package smoke test. Updated nine-language overview and SDK usage.

## 0.5.0-alpha.1 — first public source preview
- Apache-2.0 source release; GitHub repository with bilingual documentation and CI configuration.
- Independent application request budgets: concurrency, rolling attempts, total attempts, optional output limit and label; bilingual controls and process-only counters.
- Bounded metadata probes, explicit port conflict validation, generation and catalog scope revalidation.

## 0.4.0-alpha.1 — development checkpoint
- 23 candidate providers; official evidence matrix and source-qualified catalog.
- Two additional explicit opt-in local adapters: llama.cpp direct single model, experimental MLX-LM server v2. All account providers, LM Studio and KoboldCpp remain blocked.
- Stateless text-only Responses API, named streaming events, exact model retrieval, open SDK synthetic compatibility tests.
- Bilingual catalog filters, categories and multiple local-runtime sections.

## 0.3.0-alpha.1 — local unpublished preview (2026-12-31)
- Independent model-scoped application keys: admin-only issuance/list/revoke, default 24h lifetime, explicit expiry, max 32 active keys. SHA-256 digests in memory only, one-time plaintext display; scoped model list and completion validation; cancellation on revoke/expiry.
- Bilingual application access management console, copyable credentials, explicit revocation confirmation.
- Optional exact loopback browser origin allowlist (default empty), scoped keys only, admin CORS prohibited.
- Hardened key lifecycle, fail-closed provider discovery, cancellation before and during generation, startup CLI checks and cross-platform test entry.

## 0.2.0-alpha.1
- Read-only PATH detection of WorkBuddy/Codex/OpenCode/Ollama; separate install/auth/policy/capability states. Unapproved account adapters cannot discover or generate.
- Opt-in official Ollama local-only route, live disabled-cloud validation, installed local text model gate, no tools, no hidden provider fallback; synthetic transport verified only.
- Plain-text LangChain ChatOpenAI compatible request fields, chunk parsing, honest mock byte limits and real terminal usage when available.
- Bounded explicit configuration, process-only diagnostic counters, bilingual provider console and launcher scripts; reproducible dev checks and unexecuted cross-OS CI draft.

## 0.1.0-alpha.1
- Independent local TypeScript gateway, deterministic mock adapters, OpenAI-shaped models/chat and SSE, bearer auth, loopback security, responsive bilingual dashboard.
