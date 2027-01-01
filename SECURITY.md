# Security / 安全

LocalAgentKit is a local, default-simulated preview, not a general-purpose public proxy. Run only on 127.0.0.1; never forward it to a public network. The local administrator bearer key is a capability for the whole process. Prefer independently generated model-scoped application keys for external local clients; each one expires, can be revoked, and cannot access management endpoints. The store keeps only the SHA-256 hash plus model/expiry and bounded application policy/usage metadata; no plaintext key persists after the issue response. Do not save it in project files, URLs, public logs or shared screenshots. Restart to rotate an automatically generated key.

Gateway rejects other Host values, cross-origin requests by default, unauthenticated API use, unsupported tools and unapproved account adapter generation. Request bodies and output are bounded; disconnect cancels discovery and generation. Aggregate process diagnostics are not provider billing statistics and never retain prompts or response text.

Only explicitly configured local Ollama (cloud-disabled verification), llama.cpp and experimental MLX-LM server v2 (operator-attested single-model direct daemon protocol gates) are eligible. Attestation is not proof of offline operation. The user must trust the official local daemon and installed model; local HTTP cannot independently authenticate a malicious process impersonating the daemon. Disable daemon request debug logging before private content. LocalAgentKit does not read or modify vendor config and never extracts provider credentials. Third-party runtime behavior is a separate trust boundary. Per-key request budgets count admitted requests, not provider usage or billing; local real output caps depend on verified upstream option handling. Metadata probe deduplication and limits protect the local gateway; generation always performs independent checks.

Please use GitHub’s [private vulnerability reporting](https://github.com/changanchang/LocalAgentKit/security/advisories/new) for suspected security issues, with a synthetic minimal reproduction. Do not open public issues containing vulnerabilities, private keys, access tokens, session data or real account material.

若发现漏洞，请使用虚构数据构造最小复现，不要公开任何认证信息。暂不支持网络公开部署。

Optional explicitly allowed local HTTP browser origins may access only exact v1 endpoints with scoped application keys, never management endpoints or administrator credentials. No CORS credentials or public origins; untrusted local origins remain a risk, so leave the allowlist empty unless necessary.

## Embedded SDK trust boundary

The in-process SDK does not start an HTTP listener, create bearer keys or enforce CORS. The host application must authenticate and authorize its own callers, restrict exact model IDs and keep startup provider configuration trusted. Resource bounds and the shared provider gates still apply. The SDK is not a sandbox for arbitrary same-process code; do not expose it directly to untrusted browser or remote requests. Local daemon privacy and operator attestation remain separate trust boundaries.
