# LM Studio — release gate / 接入判定

Date: 2026-12-31. Decision: **discovery candidate only (blocked)**. This is not an implemented inference adapter. No user daemon, account, files, or models were queried or changed.

## Confirmed through first-party sources

| Requirement | Evidence | Decision |
| --- | --- | --- |
| Public text inference API | [Developer REST overview](https://lmstudio.ai/docs/developer/rest) and [OpenAI compatibility](https://lmstudio.ai/docs/developer/openai-compat) document `POST /v1/chat/completions`. The default LM Studio server port is 1234. Chat Completions accepts a conversation and is stateless at the API layer; unlike the native chat endpoint, it does not support MCP execution. | Public API supported. Send only text messages, no tools or integrations, if later enabled. |
| Local inference is possible | [Offline Operation](https://lmstudio.ai/docs/app/offline) documents local downloaded models and offline server operation. | Local inference is possible; it is not the same as every request addressed to localhost being local. |
| Exact model inventory | [GET /api/v1/models](https://lmstudio.ai/docs/developer/rest/list) lists model keys, model file format, size, and loaded instance IDs and configuration. The documented rows contain no model/device locality field. | Local-looking metadata or a loaded instance ID is insufficient proof of local execution. |
| Remote routing | [Using LM Link via the REST API](https://lmstudio.ai/docs/developer/core/lmlink) documents transparent remote inference via localhost, including resolution to the preferred device for a model available on more than one device. [LM Link FAQ](https://lmstudio.ai/docs/lmlink/basics/faq) confirms it and describes user-operated LM Link shutdown. | Never substitute a network address, preferred-device assumption, or manual checkbox for a verified local-only route. |
| No implicit model loading | [Headless/JIT](https://lmstudio.ai/docs/developer/core/headless) and [Server Settings](https://lmstudio.ai/docs/developer/core/server/settings) document automatic on-demand load and unload behavior. An instance observed as loaded can disappear before inference. | REST does not provide a documented per-request no-load requirement or an authoritative read-only API gate for disabled JIT. |
| Read-only machine-verifiable policy | [lms link status](https://lmstudio.ai/docs/cli/link/link-status) documents JSON reporting, but the first-party [CLI implementation](https://github.com/lmstudio-ai/lms/blob/main/src/subcommands/link/status.ts) also queries peer and loaded-model information. Its [client bootstrap](https://github.com/lmstudio-ai/lms/blob/main/src/createClient.ts) can discover/start another app and use local CLI authentication. The [CLI README](https://github.com/lmstudio-ai/lms#local-app-selection) identifies only certain other status/stop commands as non-starting. The documented [server status](https://lmstudio.ai/docs/cli/serve/server-status) JSON exposes running state and port, not JIT or the actual device used for inference. | Do not run the CLI, inspect vendor config or authentication data, or send prompts to identify policy. No confirmed REST-only runtime gate. |

The vendor also publishes [Bionic's cloud/local/remote model distinction](https://lmstudio.ai/docs/bionic/models). Bionic is a separate app; its documented cloud options are not evidence that LM Studio's traditional REST endpoint uses cloud inference. The proven blocker above is LM Link's documented remote routing and JIT support, not speculation about cloud model support.

## Safe next step

A future adapter may be approved only after the vendor supplies a supported control that proves the selected running model is on this device, disallows remote fallback, and prevents implicit loading. A different transport may be worth investigating: the public SDK has loaded-model handles, but its documented model-by-key helper can load on demand ([Manage Models in Memory](https://lmstudio.ai/docs/typescript/manage-models/loading)). Verify the exact SDK version, local-device identity, immutable loaded-instance binding, no fallback/no autoload, stateless context, no tools, no credential collection, and cancellation before enabling. Do not call undocumented/private endpoints to fill gaps.

If accepted later: opt-in only; fixed official loopback port; no proxies, redirects, arbitrary URL, account sharing, authorization forwarding, model download/load, MCP or plugins. Recheck route immediately before sending user text, fail closed for stale/malformed/unknown metadata, omit unsupported usage metrics, perform all automated tests against synthetic responses and require separately authorized on-device acceptance.

## 中文结论

LM Studio 确实支持本机模型及 OpenAI 兼容 API，但 LM Link 可让相同本机接口透明调用其他设备。已加载、已下载和本机地址不能证明实际推理地点，也不能证明生成请求不会触发 JIT 自动加载。官方状态 CLI 默认还可能唤醒后台服务、复用认证并枚举其他设备。当前保留候选、禁止生成，不连接真实服务，不添加所谓“本机专用”但无法核验的适配器。后续需验证厂商明确提供的本机实例绑定、无自动加载、无远程回退机制。
