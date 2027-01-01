# Phase 3 checkpoint / 第三阶段交付

Local unpublished version 0.3.0-alpha.1 · 2026-12-31.

## Added
- Per-application random access keys pinned to an exact model, admin-only management endpoints. TTL default 24h (5 min–7 days), max 32 active, SHA-256 hash in process memory; plaintext returned only at creation. Listing exposes metadata only. Client keys cannot reach management or another model, and revocation/expiry cancels in-flight generation.
- Bilingual key management UI: explicit model selection and issuance, hide/show/copy/clear one-time credential, explicit load/refresh metadata and confirmed revocation. No automatic requests to actual model during key creation; no clipboard or localStorage persistence by the gateway.
- Optional exact loopback origin allowlist (default deny) for trusted local browser clients, limited to v1 endpoints, scoped key, safe preflight headers. Administrator key and management endpoints never exposed cross-origin.
- Stable per-process aggregate counters; immutable key scope, monotonic+wall expiry handling, cancellation and independent session handling. Stronger gated local Ollama safety, including rejecting cloud aliases and baked-in chat history, preventing context shift/truncation, no developer tool execution or model download.
- Cross-platform launcher/test scripts, CI workflow with signed-release pinned official actions, package content allowlist. Remote CI and packaging publication not run.

## Verified
- Mac Node 22.23.1: 75/75 automated tests passed at final core/HTTP verification, strict TypeScript, JS/TS syntax checks. Includes CLI start/auth/shutdown, synthetic local Ollama traffic, cloud fail-closed, provider discovery cancellation, scope/expiry/revoke, separate keys, origin policy, no prompt/credential logs.
- Actual LangChain ChatOpenAI 1.8.5 isolated mock SDK application-key test 6/6: issue, scoped model listing, invoke/stream, other-model 403, revoked authentication 401. Network allowlist allowed only temporary loopback; no secret print, real model call or application execution.
- Real headless browser on Mac verified default Chinese/English dashboard, mock and synthetic Ollama UI, runtime diagnostics, explicit key issuing and revoke confirmation, no key storage, no overflow in 320/390/768/1280 px. Synthetic reference screenshot in docs/images/dashboard-preview.png. Browser clipboards were synthetic, not the user's system clipboard.
- The referenced AI-Novel-Writing-Assistant repository remained unchanged. No account configuration changed, no member credit used, no provider binary executed, no real Ollama daemon started/called, no external publication.

## User test
1. Double-click start.command or run npm start from interactive terminal, open dashboard and enter administrator key.
2. Select demo:echo or studio:echo, issue scoped application key, copy and configure an application with Base URL + exact model ID + that key. Revoke to verify 401 on further requests. Master key stays with dashboard.
3. Use optional local-only Ollama only after installing/trusting official daemon, disabling cloud and request debug logging yourself, and explicitly enabling in config. The system PATH did not contain an Ollama executable when checked. Real manual inference remains unverified.
4. Do not enable WorkBuddy/Codex/OpenCode account generation until explicit allowed-use and tools/config isolation evidence exists. No automatic paid fallback.

## Remaining gates
- Documented specific account-plan permission and safe official runtime for WorkBuddy/Codex/OpenCode, followed by user-authorized narrowly scoped real tests. CLI found does not imply permission.
- Actual Ollama live-model acceptance on a trusted local daemon, compatibility with more SDK clients/features, cross-platform CI execution, and owner-selected public open-source license/repository publishing. These are deliberately not claimed complete.

Additional actual headless browser check: second independent loopback origin with explicit allowlist passed real preflight and model-scoped demo GET/POST; the admin key was rejected, management access and an unconfigured origin were browser-blocked. No remote requests or real model calls.
