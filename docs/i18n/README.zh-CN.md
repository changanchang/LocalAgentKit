# LocalAgentKit

**把本机的 AI 能力，接到你正在用或正在做的应用里。** 现成的文本应用可以填一个 OpenAI 兼容地址；自己的 Node.js 后端可以直接调用 SDK。两种方式都由你选定模型。如果它不能处理请求，LocalAgentKit 会报错，不会把内容转给另一家服务。

[**试跑演示**](#快速开始) · [**在项目中嵌入 SDK**](#内嵌-sdk) · [**看接入示例**](../examples.md) · [**下载**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

[English](../../README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

<img src="../images/hero.svg" alt="LocalAgentKit：现有应用走本机网关，自研后端可嵌入 SDK" width="760">

**当前是 v0.6.1-alpha.1。** 第一次试用无需厂商账号，也不必下载模型：内置演示会原样回显输入。三个可选本地推理适配器已通过模拟服务测试，尚待真实模型验收。WorkBuddy、Codex 等会员账号未开放生成。[查看支持状态 ↓](#支持状态)

## 两种接入模式

| 你的情况 | 怎么选 | 需要做什么 |
| --- | --- | --- |
| 已有聊天或写作客户端，设置里能填自定义模型地址 | [本机网关](#连接你的应用) | 在客户端填写地址、应用密钥和模型 ID。受支持的纯文本请求不必改客户端代码。 |
| 你在开发自己的 Node.js / TypeScript 后端 | [内嵌 SDK](#内嵌-sdk) | 直接调用库函数，不用另外运行 LocalAgentKit 网关；由你的应用负责用户身份和权限。 |

**用同一个写作小程序，试出两种模式的区别。** [场景卡示例](../examples.md)把虚构的地点、目标和转折整理成 Markdown。在源码目录执行下面两行，对比输出的接入回执：第一行在进程内调用 SDK；第二行临时启动网关，给这个请求签发一把专用密钥。

```sh
node examples/scene-card.mjs sdk --lang zh
node examples/scene-card.mjs gateway --lang zh
```

两次回执都来自 `demo:echo`，不是模型创作的小说。这验证的是接入方式，不是第三方小说助手的完整流程。依赖向量检索的知识库也超出当前支持范围。

## 快速开始

先装好 **[Node.js](https://nodejs.org/) 22.18 或更高版本**。装有 Git 的电脑直接运行：

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

不需要构建、Docker 或 `npm install`。不用 Git 也行：下载[发布页](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)中的 **Source code** 并解压，macOS 打开 `start.command`，Windows 打开 `start.bat`，Linux 执行 `./start.sh`。这些是启动脚本，不是桌面安装包。

1. 保持终端开启，打开 **[本机管理台](http://127.0.0.1:8318/)**。粘贴终端显示的**本机管理员密钥**，点「连接并发现」。
2. 选择 `demo:echo`，输入 `你好`，点「发送模拟请求」。成功时会看到 **`[Demo: demo] Echo: 你好`**。
3. 收到回显表示连接已打通，**不是大模型在回答**。要使用自己的真实模型，先看[本地推理服务配置](../usage.md#local-runtimes)。

![管理台操作演示，使用模拟数据](../images/quickstart.gif)

[查看管理台静态截图](../images/dashboard-preview.png) · [运行接入示例](../examples.md) · [排查端口、密钥或权限问题](../usage.md)

## 连接你的应用

保持网关运行。在管理台的「应用密钥」中选定 `demo:echo`，为客户端生成一把专用密钥，签发时复制。**不要把管理员密钥填进其他应用。**

| 客户端设置 | 填什么 |
| --- | --- |
| 提供方类型 | OpenAI 兼容 |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 刚生成的应用密钥，不是厂商密钥 |
| Model ID | `demo:echo` |

支持列出已授权模型，以及通过 `/v1/chat/completions`、无状态 `/v1/responses` 获取一次性或流式文本。OpenAI JavaScript SDK 与 LangChain ChatOpenAI 已通过独立的**模拟文本测试**。暂不支持工具调用、原生结构化输出、向量嵌入或多模态输入。[查看 HTTP 调用示例和范围](../usage.md#application-api)

## 内嵌 SDK

在受信任的 Node.js 22.18+ 后端中使用 ESM。以下命令安装 GitHub 发布页的预编译包，不从 npm 公共包仓库取包：

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.1-alpha.1/localagentkit-0.6.1-alpha.1.tgz
```

保存为 `hello.mjs`，运行 `node hello.mjs`：

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
try {
  const reply = await kit.generate({
    model: 'demo:echo',
    messages: [{ role: 'user', content: '你好' }],
  });
  console.log(reply.text); // [Demo: demo] Echo: 你好
} finally {
  await kit.close();
}
```

这段代码不会打开 HTTP 监听端口。两种模式使用相同的模型 ID 和提供方准入规则。[查看流式返回、取消和本地模型配置](../sdk.md)

## 支持状态

| 来源 | 可发现什么 | 文本生成和流式输出 | 目前的验证依据 |
| --- | --- | --- | --- |
| 内置 Demo、Studio | 就绪的模拟模型 | **模拟可用** | 确定性回显及流式行为，无需账号 |
| Ollama | 配置后通过检查的本地模型 | **手动启用** | 模拟服务；必须确认云功能已关闭，且模型来源为本机 |
| llama.cpp | 一个明确配置的本地模型 | **手动启用** | 模拟服务；使用者须确认是可信的本机单模型进程 |
| MLX-LM server v2 | 一个明确配置的本地模型 | **实验性** | 模拟服务；仅针对已审查的 v2 协议，须由使用者确认运行条件 |
| WorkBuddy、Codex、OpenCode 等账号型 Agent | 仅检查 PATH 中的候选命令名 | **未开放** | 具体用途授权和安全隔离尚未确认 |

目录包含 **23 个候选提供方，不是 23 个可调用的接入**。发现命令不等于已登录、已获授权或有可用额度；探测也不会执行这些命令。[完整候选列表和验证依据](../provider-matrix.md)

## 隐私与参与

网关只监听本机回环地址，请勿暴露到公网。每个客户端的密钥可单独设限、到期和撤销。LocalAgentKit 不持久化提示词或回复；自己启用的模型服务可能有独立的日志设置。[安全说明](../../SECURITY.md)

预览版的管理台支持简体中文和英文。想参与，可以用虚构输入复现一个启动问题、核对翻译，或补充一个提供方的公开授权依据。请不要提交密钥、账号材料或私人提示词。

[完整兼容矩阵](../compatibility.md) · [常见问题](../faq.md) · [完整用法](../usage.md) · [架构](../architecture.md) · [路线图](../roadmap.md) · [更新记录](../../CHANGELOG.md) · [贡献指南](../../CONTRIBUTING.md) · [Apache-2.0](../../LICENSE)

[双语文档站源码](../index.html)可在下载源码后使用浏览器本地打开，不会启动网关或连接模型提供方。
