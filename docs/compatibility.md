# Compatibility / 兼容性中心

[Project overview](../README.md) · [Try an example](examples.md) · [Setup](usage.md) · [SDK](sdk.md) · [Evidence](provider-matrix.md)

**Current release: v0.6.1-alpha.1.** A provider appearing in the discovery list does not mean LocalAgentKit can call it. In both modes the same reviewed policy controls generation. No account-backed Agent generation is enabled today.

**如何阅读：** “PATH” 只检测预设文件名，不运行程序、不读账号、不确定登录状态或可用额度。模拟模式不调用真实模型；本地适配器需用户明确启用，并遵守完整的本机运行条件。尚未完成真实模型与硬件验收。

## Generation capabilities / 生成能力

| Capability | HTTP gateway | Embedded SDK |
| --- | --- | --- |
| Discover candidates | Admin dashboard; PATH-only | `discover()`; PATH-only |
| List eligible models | `/v1/models`, exact model lookup | `listModels()` |
| Plain text | Chat Completions, stateless Responses | `generate()` |
| Streaming text | SSE | `stream()` async iterator |
| Cancel | Disconnect, revocation, time limits | AbortSignal, close, time limits |
| Model selection | Exact ID, application-scoped key | Exact ID, host-owned authorization |
| Provider usage | Only valid upstream counts if available; simulated usage null | Same; not subscription billing |
| Tools, images, audio, embeddings, native JSON schema, persistent sessions | Not supported | Not supported |

## Provider status / 提供方状态

Default: two built-in simulated sources (Demo and Studio), four deterministic mock models. Real local adapters are opt-in, not automatically active. The following is the complete 23-candidate catalog, not a list of supported real providers.

| Provider | Exact discovery ID | Discovery | Model catalog / text & stream |
| --- | --- | --- | --- |
| Ollama | `ollama` | PATH | Opt-in; synthetic-tested, cloud disabled and local model checks required |
| llama.cpp | `llamacpp` | PATH | Opt-in; synthetic-tested, trusted single local model attestation required |
| MLX-LM v2 | `mlx` | PATH | Experimental opt-in; synthetic-tested, v2 protocol + operator attestation |
| WorkBuddy / CodeBuddy Code | `workbuddy` | PATH | Blocked; permission and isolation unverified |
| Codex | `codex` | PATH | Blocked; permission and isolation unverified |
| OpenCode | `opencode` | PATH | Blocked; upstream permission and isolation unverified |
| Claude Code | `claude-code` | PATH | Discovery only; not callable |
| Gemini CLI | `gemini-cli` | PATH | Discovery only; not callable |
| Qwen Code | `qwen-code` | PATH | Discovery only; not callable |
| Kimi Code | `kimi-code` | PATH | Discovery only; not callable |
| Cursor CLI (legacy) | `cursor-cli` | PATH | Discovery only; not callable |
| Grok Build CLI | `grok-build` | PATH | Discovery only; not callable |
| GitHub Copilot CLI | `github-copilot` | PATH | Discovery only; not callable |
| Aider | `aider` | PATH | Discovery only; not callable |
| Goose | `goose` | PATH | Discovery only; not callable |
| Kiro CLI | `kiro-cli` | PATH | Discovery only; not callable |
| Amp | `amp` | PATH | Discovery only; not callable |
| LM Studio | `lmstudio` | PATH | Discovery only; local routing not verified |
| Jan Agent CLI | `jan` | PATH | Discovery only; not callable |
| Cline CLI | `cline` | PATH | Discovery only; not callable |
| Continue CLI | `continue-cli` | PATH | Discovery only; not callable |
| TRAE Agent | `trae-agent` | PATH | Discovery only; not callable |
| KoboldCpp | `koboldcpp` | PATH | Discovery only; local routing not verified |

Provider names identify interoperability candidates only. They imply neither endorsement nor contractual permission. See [reviewed local setup](usage.md#local-runtimes), [provider evidence](provider-matrix.md), and [onboarding checklist](provider-onboarding.md) for details and conditions. No private login material is read or transferred.

## Client and platform testing / 客户端及平台验证

| Client or platform | Verified scope | Not yet established |
| --- | --- | --- |
| LocalAgentKit dashboard | Browser demo, scoped key workflow | Real-model hardware acceptance |
| Own Node.js application | Compiled ESM tarball installed offline and called with type declarations | Browser/other-language native SDK |
| OpenAI JavaScript SDK 7.62.0 | Isolated synthetic text Responses requests and streaming | Full OpenAI API compatibility |
| LangChain ChatOpenAI 1.8.5 | Isolated synthetic invocation, streaming, output limit | Whole novel-writing application and structured-output workflows |
| macOS, Windows, Ubuntu; Node 22/24 | Automated CI matrix; [current runs](https://github.com/changanchang/LocalAgentKit/actions) | Desktop installer and real inference acceptance on every OS |

**想适配新应用？** Start with the plain-text [application API](usage.md#application-api) and fictional inputs. If the client requires native structured responses, file handling, or tools, the current alpha is not a drop-in replacement. See [examples](examples.md) and [roadmap](roadmap.md). Share a minimal, redacted reproduction via [Issues](https://github.com/changanchang/LocalAgentKit/issues/new/choose).
