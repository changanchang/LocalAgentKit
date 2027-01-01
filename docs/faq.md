# FAQ / 常见问题

[Overview](../README.md) · [Compatibility](compatibility.md) · [Usage](usage.md) · [SDK](sdk.md)

### Can I use this with software I already have? / 能接入已有软件吗？

Yes, if your local application accepts a custom OpenAI-compatible base URL and uses the supported text API. Use the standalone gateway. If you develop your own Node.js backend, you can embed the SDK directly. See the [examples](examples.md). Neither route grants vendor permission or turns subscriptions into generic API credits.

只要软件允许填 OpenAI 兼容地址，且只使用已支持的文本接口，就可以尝试网关；自研 Node.js 后端可以使用 SDK。接入模式不会改变厂商授权范围。

### Do I need a model, an API key or a paid plan for my first run? / 第一次体验需要模型、API Key 或会员吗？

No vendor account, model or runtime dependency is required for the built-in deterministic demo. You need Node.js 22.18+ and the source archive or checkout. The gateway creates a temporary **local** access key on launch; the SDK needs no LocalAgentKit bearer key. The demo is not AI-generated text. Real local model inference requires a trusted separately configured runtime and an appropriately licensed model.

内置演示无需模型、厂商账号或会员，只需 Node.js。网关会生成临时本机密钥；SDK 不需要该密钥。真实推理要另行配置本地服务及合规模型。

### Why do I see an Agent but have no model to choose? / 检测到 Agent 为什么不能生成？

Discovery checks exact executable-name candidates on the process PATH. It cannot infer the product identity, account, usage entitlement or callable model. WorkBuddy, Codex, OpenCode and other account-based generation stay blocked until the specific integration is permitted and isolation is verified. See the [compatibility matrix](compatibility.md).

检测只确认 PATH 中的候选文件，不代表已登录或获得调用权限。账号型 Agent 在授权和隔离确认前不开放生成。

### Can I use an existing membership or free quota? / 能用已有会员和免费额度吗？

That is a project goal only where the vendor permits the exact integration and safe isolation can be established. It is **not** a capability of the current alpha. A plan purchase, installed CLI, or open-source license alone does not grant generic API access. LocalAgentKit does not promise free tokens, resell plans, export tokens, automate logins or bypass quotas.

这是未来在厂商明确许可、隔离验证通过时才考虑的目标，不是当前版本功能。不会承诺免费额度、转售会员、读取令牌或绕过用量限制。

### Does it work offline? / 可以离线使用吗？

The mock flow can run offline. The reviewed optional adapters connect to fixed loopback addresses; Ollama needs explicit server-side cloud-disabled confirmation, while llama.cpp and MLX require trusted single-model operator attestations. Your daemon and operating system remain separate trust boundaries. LocalAgentKit is not an OS sandbox and does not certify that an arbitrary daemon is offline.

模拟演示可离线运行。真实本地推理有独立启用和信任条件；本工具不是系统级沙盒，也不保证任意本地进程都不会联网。

### What data does LocalAgentKit retain? / 会保存提示词吗？

The project does not persist prompts, generated text or vendor auth data. The gateway keeps bounded in-memory application key hashes and aggregate local request counters. The host app or a separately configured model daemon can have its own data handling and logs. Keep the gateway loopback-only and never share its administrator key.

LocalAgentKit 不持久化正文、回复和厂商登录凭据；本机应用或模型服务可能有各自的日志。不要将网关开放公网或分享管理员密钥。

### Does the SDK replace the AI runtime? / 内嵌 SDK 会代替本地模型服务吗？

No. It removes the LocalAgentKit HTTP hop; optional runtimes still handle model computation using their own local transport. Use the SDK in a trusted Node.js backend, not a browser. Your application must authorize callers and exact model IDs. See [SDK](sdk.md).

SDK 去掉的是 LocalAgentKit 独立 HTTP 服务这一跳，模型仍由所选本地推理服务执行。SDK 运行于可信 Node.js 后端，宿主自行管理用户权限。

### Why doesn't my app pass its connection test? / 为什么应用的连接测试失败？

Some applications require more than a basic model list and plain-text completion. The current alpha explicitly rejects unsupported tools, files, embeddings, multimodal input and native structured-output features. Check your app's requirements and the [API compatibility](compatibility.md). If in doubt, report a fictional reproduction, not private prompts or headers.

有的应用连接测试还要求结构化输出、工具或向量接口，当前 Alpha 明确不支持这些能力。欢迎使用虚构输入和脱敏错误提交最小复现。

### Where can I contribute? / 怎样参与开发？

See [Contributing](../CONTRIBUTING.md), the [roadmap](roadmap.md), and [open an issue](https://github.com/changanchang/LocalAgentKit/issues/new/choose). Translations, redacted reproducible bugs, documented SDK examples and official integration evidence are welcome.

欢迎贡献中文及其他语言文档、可复现的脱敏问题、SDK 示例和厂商官方授权证据。
