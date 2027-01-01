# Scene Card · 场景卡工作台

[English](#run-the-sample) · [简体中文](#体验场景卡) · [Project home](../README.md) · [SDK](sdk.md) · [Gateway](usage.md)

## Run the sample

Scene Card is a small writing client included in this repository. Give a scene a setting, a goal, and a twist. The client formats a Markdown card; LocalAgentKit passes the brief to `demo:echo` and returns a **simulated receipt** that the client checks before exporting. The author, not a model, supplies the story. Use this to prove a round trip, not to judge writing quality.

From a **source checkout containing the examples** with Node.js 22.18 or higher:

```sh
node examples/scene-card.mjs sdk
node examples/scene-card.mjs gateway
```

**Expected:** both print the same *The last crossing* scene card and the same echo of all three fields. Only the transport label changes. Neither needs a vendor login, a model download, `npm install`, a separate pre-started service, or an API key pasted into the shell.

| Choose | What this example actually does |
| --- | --- |
| `sdk` | Imports the SDK's source entry in your Node process, checks the simulated model catalog, and calls `generate`. No LocalAgentKit HTTP listener. In your own app, use the [compiled SDK package](sdk.md#install-the-prebuilt-sdk). |
| `gateway` | Starts the actual gateway on a temporary `127.0.0.1` port. A setup step creates an ephemeral key limited to **one generation on demo:echo**. The client uses that key to list models and call Chat Completions over HTTP. The listener and keys go away when the run finishes. No login or connection to an existing gateway. |

### Make a card of your own

```sh
node examples/scene-card.mjs sdk --edit
node examples/scene-card.mjs gateway --lang zh
node examples/scene-card.mjs sdk --json
```

`--edit` asks for your fictional setting, goal, and turn in an interactive terminal. Press Enter to keep the sample value; each field accepts up to 48 visible characters. Without this option, commands run unattended. By default nothing is written to disk. To keep a card, redirect stdout to **a new filename** (for example, append `> my-scene.md`); shell redirection can overwrite files. The text output differentiates the client-formatted card from the echoed receipt.

Source: [writing client](../examples/scene-card.mjs) · [two transports](../examples/scene-transports.mjs) · [end-to-end test](../tests/scene-card-example.test.ts).

### Connect an existing app instead

Start LocalAgentKit using the [gateway guide](usage.md). From its dashboard, issue a short-lived application key scoped to `demo:echo`. In a **trusted app running on the same machine** with configurable OpenAI-compatible **text Chat Completions**, set:

| Client field | Value |
| --- | --- |
| Provider / API type | OpenAI-compatible; plain text, no tools or structured formats |
| Base URL | `http://127.0.0.1:8318/v1` (change the port if you changed it at startup) |
| API key | The dedicated application key, **not** the administrator key or a vendor token |
| Model ID | `demo:echo` |

Send a fictional sentence. Success means it echoes the sentence with the demo prefix. That does **not** establish that a novel-writing assistant's outlining, schema checks, embeddings, or whole workflow will work. A cloud-hosted app's `127.0.0.1` is not your computer. Do not expose the gateway publicly to make it reachable. Browser-based local apps require the exact explicitly allowed origin; see [gateway CORS settings](usage.md).

**Verification scope:** Scene Card is a first-party executable integration example. The project has separately exercised ordinary text calls with the official OpenAI JS SDK and LangChain ChatOpenAI against simulated models. Neither is a claim of third-party app certification. Account-backed agents are not enabled by this example. [Provider status and evidence](provider-matrix.md).

## 体验场景卡

这是仓库自带的小型写作客户端，不是任何第三方小说助手。你提供地点、目标、转折，客户端排成 Markdown 场景卡，再通过 LocalAgentKit 把同一份简报交给 `demo:echo`。回执会重复原文，**不进行 AI 创作**。只有回执完整匹配，客户端才输出结果。

在含有 examples 目录的源码根目录运行，需要 Node.js 22.18 或以上：

```sh
node examples/scene-card.mjs sdk --lang zh
node examples/scene-card.mjs gateway --lang zh
```

两次都会出现《末班渡船》的场景卡和相同的模拟回执。SDK 模式直接调用本进程中的库；网关模式会在随机回环端口临时启动真实网关，为客户端签发一把仅可在 `demo:echo` 上生成一次的应用密钥，经 HTTP 完成调用后关闭。两种方式都不需要登录、下载模型、安装依赖或填写密钥。

在交互式终端中加 `--edit` 可逐项修改虚构细节；每项最多 48 个可见字符，直接回车沿用预设。加 `--json` 可查看程序可读的场景卡和回执。默认不会保存文件。若希望保留结果，可将标准输出重定向到**新的文件名**，避免覆盖已有文件。

**接入已有应用：** 使用普通模式启动网关，在控制台签发绑定 `demo:echo` 的应用密钥；在同机、支持自定义 OpenAI 兼容文本接口的可信应用里，填写基础地址 `http://127.0.0.1:8318/v1`、这把应用密钥和完整模型 ID `demo:echo`。不要填写管理员密钥。发送一句虚构文本并检查回显。浏览器应用需单独配置可信来源；云端应用里的回环地址不是你的电脑，不要因此把网关暴露到公网。

**验证范围：** 这里验证了本项目示例客户端的两条接入路径，不代表小说助手、聊天客户端或知识库产品的整套功能已经适配。模拟回显也不证明结构化输出、嵌入向量或真实会员额度可用。安装的 SDK 在自己的 Node.js 应用中应从 `localagentkit` 导入，详见[嵌入指南](sdk.md)。
