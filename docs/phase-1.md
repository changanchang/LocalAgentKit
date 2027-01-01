# Phase 1 checkpoint / 第一阶段交付

Date: 2026-12-31 · 0.1.0-alpha.1 (local unpublished preview)

## Delivered
- Independent Git working directory, original HANDOFF.md preserved, no commits/remotes created and no sibling project edits.
- Mock adapter registry with exact source-qualified model IDs, status validation, discovery timeouts, cancellation and redacted failures.
- Demo Agent and Studio Simulator: demo:echo and studio:echo share a display name and route independently; demo:empty and demo:delay exercise no-output, timeouts and cancellation.
- Loopback gateway: authenticated status and model listing, bounded text-only completions (non-streamed and SSE), cancellation, Host/Origin protection, no arbitrary CORS, real-generation gate.
- Original bilingual responsive management UI with memory-only local key, model selection, copyable connection details and manual simulated test.
- Zero runtime dependencies. Pinned TypeScript and Node types for development; npm lockfile. Local macOS start.command launcher.

## Verified on the user's Mac
- Node 22.23.1: strict TypeScript check passed; syntax check passed; 20/20 Node automated tests passed.
- Actual headless Chrome against a temporary loopback instance: initial page made no API calls, bad key feedback, authenticated discovery, two agents/four models, EN switch and Studio routing, empty result, idle timeout, cancellation, disconnect clears page key. No uncaught JS exceptions or horizontal overflow at 1280/768/390/320 px. No real account calls. Test server closed.
- The referenced AI-Novel-Writing-Assistant repository was not modified.

## User acceptance
Open start.command in Finder or execute npm start from an interactive project terminal. Navigate to http://127.0.0.1:8318/ and enter only the new local gateway key shown in that terminal. Try two Echo IDs, switch language, try diagnostics, cancel and disconnect. See README for curl. Service is not left running by development tests.

## Remaining
Actual install/login/model discovery and generation through official WorkBuddy, Codex, OpenCode are not enabled. Verify provider terms and isolation first, then ask before any real quota-bearing test. Track membership/bonus and rate independently; never promise free usage or fall back to a paid account. Add explicit semantics for optional OpenAI chat fields needed by client SDKs, real adapter process-tree cleanup and verified cross-platform behavior. No claim of current compatibility with the novel assistant's ChatOpenAI client. License selection (suggest Apache-2.0), public release, desktop bundle, post-release security reporting and wider integration remain pending.
