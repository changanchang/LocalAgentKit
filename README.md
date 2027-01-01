# LocalAgentKit

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE) [![CI](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml/badge.svg)](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml)

**Local-first agent gateway · 本地 Agent 统一网关**

An independent, local OpenAI-compatible text gateway for capabilities a user is **explicitly authorized** to use. Version 0.5.0-alpha.1 defaults to simulated models and read-only discovery of 23 candidate providers. Three separately gated local runtimes (Ollama, llama.cpp, experimental MLX-LM server v2) can be explicitly configured. All subscription/account agent execution remains blocked. No free-credit or subscription entitlement is inferred.

LocalAgentKit 让支持自定义模型地址的 AI 应用接入经授权的本机模型能力。默认仅模拟调用；支持 23 个候选 Agent/本地运行时的 PATH 命令检测（不执行、不读取账号配置、不证明已登录或有额度）。Ollama、llama.cpp、实验性 MLX-LM v2 可显式配置本地推理；真实会员账号暂不开放，不自动换账号或走付费渠道。

![LocalAgentKit Chinese dashboard preview with synthetic data](docs/images/dashboard-preview.png)

> **Alpha preview:** the default demo works without model credentials. This release does not proxy personal vendor subscriptions or promise free inference. Real local runtimes require deliberate setup and separate verification.

## Quick start / 快速开始

Requires Node.js 22.18+ (24 LTS recommended). No runtime dependencies or build step.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Open **http://127.0.0.1:8318/**. Copy the per-run local access key from your terminal, connect, choose **demo:echo**, try a text request. Restart rotates the auto-generated key. If the port is occupied: `npm start -- --port 8319`. Ctrl+C stops the local process.

Mac 也可双击项目内的 `start.command`；Linux/Windows 启动脚本已提供，异系统实机验收仍待完成。将终端显示的本地访问密钥粘贴到管理页面（不要发给别人），界面可切换中文/英文。连接后可检查候选 Agent、复制 Base URL 和模型 ID、试发请求、取消或断开。运行诊断仅展示进程内累计次数，不保存正文或账号/用量数据。

For noninteractive startup supply a dedicated `LAK_ACCESS_KEY` environment variable of at least 24 characters; it is not printed. Do not write it into config, a repository or shared logs. Using interactive terminals avoids persisting a key.

## Supported providers / 提供方

| Provider | Default | Available generation |
| --- | --- | --- |
| Demo / Studio | Ready, simulated | Deterministic echo and diagnostic fixtures |
| WorkBuddy / CodeBuddy Code | PATH-only candidate | Blocked pending explicit authorization and tool/config isolation |
| Codex | PATH-only candidate | Blocked pending authorized text-only isolation and plan rights |
| OpenCode | PATH-only candidate | Blocked pending per-upstream authorization and isolation |
| Ollama | PATH-only candidate | Optional local-only, after explicit config and live gate |
| llama.cpp | PATH-only candidate | Optional direct single-model local daemon, explicit operator attestation |
| MLX-LM server v2 | PATH-only candidate | Experimental; explicit operator attestation and pinned v2 protocol |
| Other 17 candidates | PATH only | Blocked; see [provider matrix](docs/provider-matrix.md) |

**23 candidates do not mean 23 working integrations.** Three opt-in local protocol adapters are implemented and tested with synthetic servers; real-model hardware acceptance is still pending. All membership gateways remain disabled separately. Full catalog includes Claude Code, Gemini CLI, Qwen Code, Kimi Code, Cursor CLI, Grok Build, GitHub Copilot, Aider, Goose, Kiro CLI, Amp, LM Studio, Jan, Cline, Continue CLI, TRAE Agent and KoboldCpp.

A PATH match is evidence of a candidate executable, not OS installation, binary provenance, login, entitlement or pricing. Missing PATH candidate may still be installed outside the current environment. No candidate CLI is executed.

### Optional Ollama local inference / 可选的本地推理

Only use a trusted official Ollama server under your own control. LocalAgentKit neither installs nor runs Ollama, pulls models, signs in, modifies its configuration, nor contacts a real daemon in default mode.

1. Follow [Ollama's FAQ](https://docs.ollama.com/faq) to disable cloud **on the Ollama server process** (e.g. `OLLAMA_NO_CLOUD=1` or documented server setting), restart it yourself, and make sure only a local text model you chose is installed. Do not overwrite unrelated server configuration. Disable request debug logging (`OLLAMA_DEBUG_LOG_REQUESTS`) before submitting private content. LocalAgentKit itself does not save prompts; a daemon configured to log requests is a separate privacy boundary.
2. Copy `config.example.json` to `config.local.json` and set only `providers.ollamaLocal` to `true` (no account keys).
3. Start `npm start -- --config config.local.json`, connect and inspect the local catalog. The local-only section displays eligible exact IDs prefixed `ollama:`; select a model explicitly. Clicking the local test button requests actual computation on your machine, not a mock, membership allowance, or cloud API.
4. If server-side cloud state, installed model, source selector, completion capability, or model metadata cannot be verified, the route stays blocked. Do not relax the guard, auto-download a model, or retry without `:local`. Remove the config flag or restart without it to return to mock-only mode.

The protocol gates were reviewed against official Ollama v0.40.26. Direct HTTP goes only to 127.0.0.1:11434; status must confirm cloud disabled, tags/show must confirm exact installed local name and completion (reject models with pre-baked chat history), and show/chat use `:local`. No arbitrary URL, proxy, redirects, cloud alias, tools, model switching, automatic pull, silent context truncation/shifting, or token extraction. Do not replace a model while a request is being verified. Local CPU/GPU/RAM and model license still matter. The adapter was tested with synthetic transports, not a real user model. A malicious local process impersonating Ollama is outside this trust assumption.

### Optional llama.cpp and experimental MLX-LM / 可选单模型本地服务

These are operator-attested, not independently certified offline. Before enabling, start a trusted reviewed local model daemon yourself with a single installed model, no remote proxy/router/RPC/distributed execution, tools, downloads, remote code, credentials or request logging. Review the exact upstream and commands in [llama.cpp evidence](docs/evidence-llamacpp.md) and [MLX-LM evidence](docs/evidence-mlx.md). MLX support is for the reviewed **experimental server_v2** only, not the stable v1 command. If the upstream protocol or local trust conditions cannot be satisfied, leave the flags disabled.

Set the corresponding local config field to e.g. `{"modelAlias":"my-local-model","trustedLocalSingleModel":true}` only after that setup. Gateway endpoints are fixed 127.0.0.1:8080 (llama.cpp) and 127.0.0.1:8081 (MLX); no custom vendor URL. Select the exact `llamacpp:` or `mlx:` ID shown by the catalog, not a model file path. No automatic launch/download or fallbacks. The operator remains responsible for the daemon's actual offline behavior and model license. LM Studio and KoboldCpp are still blocked; see their evidence notes. 

## Application API / 应用接入

Use Base URL `http://127.0.0.1:8318/v1` and an exact model ID. For another application, **prefer an independent application key** from the dashboard rather than handing it the administrator key. Select the intended ready model, create a scoped key, copy it once and paste it into the app as its API key. The key can only list/invoke that model and cannot use management endpoints. Default lifetime 24 hours (5 minutes – 7 days), at most 32 active keys. Revocation cancels its in-flight generation and blocks future requests; restart invalidates all application keys. Keys are not persisted; the store retains only SHA-256 hashes, model/expiry metadata and bounded aggregate policy counters. Each key has its own defaults of two concurrent generations and 60 admitted generation attempts per rolling minute. Advanced settings can lower or set concurrency (1–8), rolling attempts (1–120), optional total attempts (1–10000), and optional output limit (1–65536). Attempts count after admission even if the upstream later fails or is cancelled; denied scope/invalid requests before admission do not count. This is local application protection, not provider credit, token accounting, or billing. Never paste a provider's real key into this interface.

应用接入时，推荐为每个应用生成独立密钥，而不是共享管理密钥。选中模型后在界面签发密钥，复制一次并保存到该应用。单模型授权，默认 24 小时，有效期内可撤销，撤销会取消在途生成。重启网关后所有应用密钥失效。高级设置支持独立备注、并发上限、每分钟请求数、总请求数及输出限制；用量仅为本地已接纳请求计数，非原厂会员余额或账单。

```sh
read -rs 'LAK_KEY?Local access key: ' # zsh; press Enter
export LAK_KEY
curl -sS http://127.0.0.1:8318/v1/models -H "Authorization: Bearer $LAK_KEY"
curl -sS http://127.0.0.1:8318/v1/chat/completions \
  -H "Authorization: Bearer $LAK_KEY" -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"你好"}],"temperature":0.5,"max_tokens":64}'
curl -N http://127.0.0.1:8318/v1/chat/completions \
  -H "Authorization: Bearer $LAK_KEY" -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Hello"}],"stream":true,"stream_options":{"include_usage":true}}'
unset LAK_KEY
```

| Endpoint | Support |
| --- | --- |
| GET /v1/models | Exact ready mock IDs and explicitly permitted local IDs |
| GET /v1/models/{id} | Exact source-qualified model lookup, scope enforced |
| POST /v1/responses | Stateless text-only input/instructions, SSE named events or single response; store=false |
| POST /v1/chat/completions | String or pure text blocks; system/developer (system alias), user, assistant; SSE or single completion |
| GET /api/status | Administrator catalog, policy, local limits, process-only aggregate diagnostics
| GET/POST /api/clients, DELETE /api/clients/:id | Administrator-only ephemeral model-scoped application key management |
| Stateful Responses/retrieve, embeddings, files, images, tools, audio, structured responses, custom stop, logprobs | Not implemented; explicit errors |

Supported optional chat fields: `temperature`, `top_p`, `frequency_penalty`, `presence_penalty`, nonnegative bounded `seed`, `n=1`, one of `max_tokens`/`max_completion_tokens`, and `stream_options.include_usage`. Text-array blocks concatenate in message order; developer is an explicit system alias, not a separate privileged role. No arbitrary provider options are passed. Sampling is a declared no-op on deterministic mock; mock token cap is a **conservative UTF-8 byte ceiling of the same numeric size**, not tokenization or a token usage estimate. Local adapters map supported settings to validated native options; real usage is returned only when valid terminal counts exist. The optional application output cap is passed to the selected real runtime; Ollama and MLX rely on upstream enforcement, not independent tokenization. llama.cpp checks reported terminal usage. A length finish may also reflect an upstream context limit. Missing counts are unknown, not zero. Stream usage requests receive a standard-shaped terminal usage frame with null when unavailable.

LangChain ChatOpenAI 1.8.5, as used by the sibling novel assistant, passed isolated mock invoke, stream and length-limit smoke tests. This is **plain-text SDK compatibility only**, not a claim that every novel assistant workflow (structured tools/JSON/embeddings) works. The original project was neither modified nor run. The official OpenAI JavaScript SDK 7.62.0 also passed isolated Responses text/create/stream/finalResponse/usage/error tests with synthetic loopback only. Stateful operations, tools, file inputs and background mode are not supported.

Before headers errors are OpenAI-shaped JSON. After SSE starts, a partial failure ends with one error data event (chat) or a single response.failed event (Responses), not a successful completion; Responses uses named events and does not emit [DONE]. Default limits: 15s upload, 30s generation idle, 120s total, 4 concurrent requests, 256 KiB body, bounded output. `config.example.json` shows adjustable bounded settings. Cancel via browser button, SDK AbortSignal, or Ctrl+C. No automatic fallback.

### Optional local browser frontend / 可选本机 Web 应用接入
Native clients and local backends do not need CORS. The default configuration rejects all cross-origin calls. If you own a trusted local browser frontend, explicitly add its exact origin (for example `"clientOrigins": ["http://127.0.0.1:5173"]`) to `config.local.json` and restart with that config. Only canonical HTTP localhost or 127.0.0.1 ports 1024–65535 are accepted. Only model list/retrieve, `/v1/chat/completions` and `/v1/responses` accept this configured origin with a **model-scoped application key**, never the admin key. Preflight permits Authorization/Content-Type/Accept only; no cookies, arbitrary headers, wildcard, public site or private-network-access grant. Do not whitelist untrusted local web servers. Browser SDKs with additional automatic headers may require a server-side integration.

默认禁止跨域；确需本机网页接入时，由你手动配置准确的本地来源，并使用独立应用密钥。不开放管理接口跨域，不开放远程站点，不使用通配符。

## Development and manual acceptance

`npm ci --ignore-scripts` installs pinned **development-only** TypeScript dependencies. Run `npm run verify` for strict types, syntax and tests.

- Verify bilingual console and exact IDs; model names may repeat.
- Test both Echo models, nonstream and stream, bad key, unsupported fields, `demo:empty`, `demo:delay` cancellation and runtime counts.
- Check that candidate discovery does not invoke a CLI and account providers stay disabled. All three opt-in local runtimes require separate manual acceptance against trusted daemons.
- See [architecture](docs/architecture.md), [research and policy](docs/research.md), [provider onboarding](docs/provider-onboarding.md), [phase 2 checkpoint](docs/phase-2.md), [phase 3 checkpoint](docs/phase-3.md), [phase 4](docs/phase-4.md), [phase 5](docs/phase-5.md), [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md).

## Security and licensing

Only loopback IPv4; authenticated API; invalid Host and cross-origin denied by default. A separately chosen local browser origin can access only v1 endpoints with a model-scoped application key; no admin CORS, wildcard or public origin. No secrets, prompts, response bodies or per-request records persisted by LocalAgentKit. Application key hashes, policy/expiry metadata and local aggregate counters exist only in the running process. Runtime counts are process-only, not billing data. Trust the local runtime, never proxy this service publicly, and keep the gateway key private. Provider account integrations remain blocked. This independent implementation does not copy AGPL source or design assets. Source code is licensed under [Apache-2.0](LICENSE); see [NOTICE](NOTICE). This license covers LocalAgentKit, not vendor subscriptions, models or services. LocalAgentKit is an independent alpha, not endorsed by the providers listed.
