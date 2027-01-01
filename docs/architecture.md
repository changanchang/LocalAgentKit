# LocalAgentKit architecture / 技术架构

## ADR 001 — first milestone
Use Node.js >=22.18 (Node 24 LTS recommended), erasable TypeScript and ESM, built-in HTTP/crypto/test runner; no runtime dependencies, no global installs. The current Mac has Node 22.23.1. This avoids a desktop bundler, React, external services and heavyweight SDKs until the request lifecycle and provider-policy gates are proved. Static original HTML/CSS/JS dashboard is the phase-1 UI.

```text
AI application (explicit model ID + local key)
    │ 127.0.0.1 only
HTTP gateway ── validation/auth/SSE/cancellation/limits
    │
AgentRegistry ── discover + exact source:model resolution
    │
AgentAdapter ── typed status, catalog, async text stream, AbortSignal
    ├─ demo + studio (simulated only; same display name, distinct IDs)
    └─ future explicitly approved provider adapters (closed by default)
```

Discovery is read-only and independent of generation. Never infer authentication or entitlement from a catalog. Real provider enablement needs an official authorization and documented text-only isolation boundary, an explicit account choice and user-approved quota-bearing request. Even if an adapter is accidentally reported ready, this preview rejects non-simulated generation. No automatic fallback. No session reuse across applications. No arbitrary command, tool, file, network or MCP execution is supported by the mock.

## API boundary
Loopback IPv4 only; exact Host and same-origin checks; no CORS grants; per-process random bearer key, supplied by the user to each client; no key in URLs/storage or logs (startup terminal shows the new key once). Static dashboard public locally; API authenticated. Bounded bodies, concurrency, output, separate idle and total deadlines; disconnect cancels via AbortSignal. Only exact model IDs, text chat, non-stream/SSE. No usage counters fabricated. Only visible text resets idle timeout; a post-header failure terminates SSE with the error object, without a successful finish or [DONE].

## Future milestones
1. Verify WorkBuddy licensing + official endpoint/SDK behavior; independently validate read-only discovery, explicit auth, quotas, tool/plugin/hook isolation, separate working directory and session, reliable process-tree cancellation. Keep disabled if guarantees cannot be proven.
2. Repeat for Codex and OpenCode; separate providers, no cross-account routing; upstream policy and supported APIs per adapter.
3. Config UI, desktop distribution, credential handling using secure OS storage, versioned capability negotiation, streaming resilience, opt-in diagnostics (metadata only), CI and independent security review.
4. Consider richer settings/model policies only after permission, isolation and compatibility are validated.

## License
The prior AI-Novel-Writing-Assistant is AGPL-3.0. Study architecture only; do not copy implementation, assets or project data. Public references are cited separately. The source is licensed under Apache-2.0; vendor services and model licenses remain separate. Preserve third-party notices for any future incorporated Apache/MIT code or assets.


## ADR 002 — explicit local-only inference and closed account candidates (0.2)
The default registry adds four read-only PATH candidates without executing binaries. An explicit local config may substitute only the exact Ollama adapter instance; a local-only policy and verified catalog are necessary, and the gateway checks the same instance before real generation. The real transport is direct HTTP to 127.0.0.1:11434, server-cloud-disable status verified before discovery and generation, exact local tags/show followed by `:local` selector, no tools or arbitrary URL, no fallback. Ollama cloud and subscriptions are never enabled. Registry accepts parent AbortSignal so disconnect also aborts catalog work. Real account providers retain their closed policy gates.

Configuration is an explicitly supplied bounded non-symlink JSON file, not a vendor configuration file. It carries no secrets, provider endpoints, arbitrary executables or account data. The gateway applies validated common client fields and distinguishes mock byte limits / no sampling from real provider options and actual terminal counts. Runtime diagnostics are aggregate memory-only counters with no prompt, identity, key, or billing inference. The phase-1 statements above are the historical ADR, not an assertion that optional Ollama does not exist.

## ADR 003 — application-scoped access
The administrator terminal key manages the dashboard and retains backward-compatible API access. For external applications, issue a random per-model bearer token from an admin-authenticated endpoint only after resolving an eligible exact model. The store retains only SHA-256 digests and model/expiry/ID metadata; TTL 5 min–7 days (default 24h), 32 active keys, no permanence. Scope applies both list and completion before selected-adapter resolution. Revocation immediately aborts that client's in-flight generation; expiry is enforced against monotonic/wall effective time and checked synchronously at generation boundaries and periodically while waiting. Admin APIs require admin credentials, not scoped tokens. No plaintext credential appears in list, logs, config, or browser storage. The UI reveals a newly issued token only once.

Default all cross-origin requests are rejected. Optional exact, user-configured loopback browser origin allowlist applies only to v1 endpoints and scoped application keys, no administrator key, no wildcard, cookies, private-network grant or public sites. This makes a trusted local browser frontend possible without exposing management to arbitrary websites.

The GitHub CI draft specifies read-only repository permission, no credentials persisted by checkout, fixed official action commit hashes, Node 22/24 across platforms. This is local source only and has not run on remote CI.

## ADR 004 — multiple local runtimes and SDK compatibility
A static registry admits 23 PATH candidates; this is discovery only, not authorization. Fixed source IDs and an exact adapter-instance allowlist admit only Ollama verified local-only, llama.cpp and experimental MLX-LM v2 operator-attested local single-model runtimes. No arbitrary host/CLI/credentials and no automatic fallback or download. Each adapter has distinct transport and validation evidence. The Responses API shares the same request gate, generation iterator, cancellation, exact scope and usage validation as chat. Named events return one terminal status, no persistence, no task/previous IDs, no tool calls.

## ADR 005 — scoped application budgets
Each key has an immutable bounded policy and per-process counters. Admission atomically enforces concurrency, rolling monotonic minute and optional total attempts; an admitted attempt is counted even on failure or cancellation. Release occurs only when the generation iterator settles. Invalid request/scope/output cap denial precedes admission. Optional output cap is applied to generation (mock byte ceiling, real upstream tokens). No local accounting is interpreted as vendor credits. Separate metadata resolve deduplication is bounded and does not share or cache generation authorization. No persistent key or per-request content logs.

## ADR 006 — dual integration modes (0.6)
LocalAgentKit now has two documented integration edges: the standalone HTTP gateway for existing clients, and an asynchronous in-process ESM SDK for trusted Node.js/TypeScript hosts. Both use the same AgentRegistry, configured local factories, source-qualified model identity, request parser and shared generation-policy validation. Only the HTTP gateway exposes bearer keys, CORS and per-app admission budgets. The embedded SDK has request-level cancellation, lifecycle and local resource bounds, but cannot isolate arbitrary code inside its own host process; that application's owner must authorize external callers and choose configuration at trusted startup. No account-provider gate is weakened. Optional local runtimes continue to communicate with their fixed loopback daemon endpoints rather than becoming in-process model engines.
