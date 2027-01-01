# Phase 6 / 第六阶段：双模式集成

Version 0.6.0-alpha.1.

- Standalone HTTP gateway remains available for existing OpenAI-compatible clients, with its existing per-application key and request policies.
- The separately exported, in-process Node.js/TypeScript SDK removes the LocalAgentKit HTTP hop. It uses the same provider registry, reviewed factories, text request parser, route/parameter/output policy, exact model IDs and no fallback. A trusted host must authenticate and authorize its own callers.
- Compiled ESM JavaScript and TypeScript declarations install from the local package archive with no runtime dependencies and no source TypeScript stripping. GitHub release distribution only; package is private to prevent accidental registry publication.
- SDK discovery is independently bounded; generation supports text, streaming, cancellation, idle/total timeouts, byte limits, concurrent limits and shutdown. No automatic config/credential discovery, arbitrary CLI/URL/adapter injection or HTTP server. Real model daemon transport remains separate. All membership providers remain blocked.
- Local verification: 168/168 automated tests, including 16 standalone SDK groups with synthetic providers, strict typecheck, nine-language document links, build and isolated offline consumer installation. Synthetic usage and all errors are explicit; no real membership quota was consumed.
- Real local runtime hardware, complete downstream application workflows, vendor authorization and independent security review remain separate release gates.

[SDK guide](sdk.md) · [Gateway usage](usage.md) · [Security](../SECURITY.md)
