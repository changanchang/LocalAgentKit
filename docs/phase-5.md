# Phase 5 / 第五阶段：应用独立限额与可靠性

Local unpublished preview 0.5.0-alpha.1.

- Single-model independent application keys now have explicit label, concurrent slots, rolling minute attempts, optional lifetime attempt budget and per-request output limit. Defaults: 2 concurrent, 60/min, no lifetime or additional output cap. Existing global resource limits remain in effect.
- Accept and count attempts atomically after parsing/scope/output cap checks, before upstream model resolution. No automatic retry, refund or switching providers. Release the per-key active slot only when the cooperative generation iterator settles. Revocation/expiry/disconnect cancel generation.
- No content history or provider billing inference. Policy counters and bounded rolling timestamps exist only in process memory; label optional and validated; keys stored as SHA-256 digests. An admitted failure consumes a local request budget slot.
- Shared budget across Chat and Responses. Mock output is a conservative UTF-8 byte cap; real runtime receives token parameter, upstream enforcement is a separate trust boundary.
- Exact-ID metadata probes are coalesced only while in flight; at most four distinct probes and 32 waiting calls, no catalog cache. Disconnect detaches a caller, final waiter cancels; reauthenticate on success and failure. Generation authorization remains independent. Gateway port cannot collide with an enabled fixed local runtime.
- Bilingual dashboard advanced policy options are capability-negotiated; old servers still work. Displays local aggregate counts, not membership status or remaining vendor credits; scope checks and output defaults tested through synthetic HTTP and browser.
- Remaining release gates: provider-specific account permissions and isolation, real runtime validation on supported hardware, actual OS acceptance on Windows/Linux, final open-source license and release decision. No public deployment or repo publication performed.
