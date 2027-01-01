# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**把你的 AI 应用接到一个本机文本 API。** 只要应用能设置 OpenAI 兼容地址，就能先用模拟模型检查连接，再按需接入自己管理的本地推理服务。第一次运行不需要下载模型，也不用厂商 API 密钥。

> **v0.6.0-alpha.1** · 23 个是 PATH 中的候选检测项，不是 23 个已接通的模型。检测不会运行 CLI，不验证登录、额度或会员权益。WorkBuddy、Codex 等订阅账号目前不能用于生成。

## 两种接入模式

已安装的 AI 应用可以使用独立 HTTP 网关；如果你在开发 Node.js / TypeScript 后端，也可以直接导入嵌入式 SDK，在同一个进程中调用 `generate` 和 `stream`，无需单独启动 LocalAgentKit 服务。SDK 和网关共用模型授权及适配器，真实会员账号仍未开放；宿主应用需要自行负责认证和权限控制。

[查看 SDK 安装与代码示例](../sdk.md)

在自己的后端项目目录中安装发布包（不需要全局安装）：

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.0-alpha.1/localagentkit-0.6.0-alpha.1.tgz
```

```js
import { createLocalAgentKit } from "localagentkit";
const kit = await createLocalAgentKit();
try {
  const out = await kit.generate({ model: "demo:echo", messages: [{ role: "user", content: "Hello" }] });
  console.log(out.text); // [Demo: demo] Echo: Hello
} finally { await kit.close(); }
```

## 快速开始

需要 Git 和 Node.js 22.18 或以上版本。启动不需要安装项目依赖或构建。

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. 终端不要关闭。在浏览器打开 **http://127.0.0.1:8318/**，输入终端显示的本次管理员密钥，连接管理台。该密钥不要交给其他应用。
2. 选中模拟模型 `demo:echo`，发送 **`你好`**

预期回复：**`[Demo: demo] Echo: 你好`**。这是本机回显，不是模型推理，不消耗会员额度。

<details><summary>查看管理台截图（模拟数据）</summary>

![查看管理台截图（模拟数据）](../images/dashboard-preview.png)

</details>

## 连接你的应用

在管理台的「应用密钥」中明确选择 `demo:echo`，点击「生成应用密钥」，复制只显示一次的密钥。然后在受信任的本机应用中填写：

| 字段 | 值 |
| --- | --- |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 刚生成的应用密钥，不是管理员密钥或厂商密钥 |
| Model ID | `demo:echo`（必须与密钥授权的模型完全一致） |

也可以在第二个终端（Bash 或 zsh）中执行以下示例，在提示后粘贴应用密钥。输入不会回显。

```sh
{
  printf '应用密钥: '
  IFS= read -rs LAK_KEY; printf '\n'
  printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- http://127.0.0.1:8318/v1/chat/completions \
    -H 'Content-Type: application/json' \
    -d '{"model":"demo:echo","messages":[{"role":"user","content":"你好"}]}'
  unset LAK_KEY
}
```

查看返回 JSON 的 `choices[0].message.content`。应用密钥默认有效 24 小时，可独立设置并发及请求限额。撤销会取消该密钥进行中的生成；重启网关后，所有应用密钥失效。

## 哪些功能可以使用？

纯文本 Chat Completions、无状态 Responses、SSE 流式输出、模型列表和单模型应用授权。暂不支持工具调用、结构化响应、图片、文件和嵌入向量。

Ollama 需要网关验证服务端已关闭云端功能；llama.cpp 和实验性 MLX-LM server v2 要求使用者确认是可信的本机单模型服务。三种适配器均为显式启用，只通过了模拟服务的协议测试，尚待真实模型与硬件验收。不会自动下载、启动或切换模型。

## 遇到问题

- 端口已占用：用 `npm start -- --port 8319` 启动，同时修改浏览器地址和应用的 Base URL。
- 401 或无权使用模型：重新签发已过期、撤销或因重启失效的密钥；检查模型 ID 是否带有正确的来源前缀。
- 只在本机使用；不要把端口暴露到公网。网关不持久化请求正文；真实推理服务的日志仍需单独检查。

管理台目前只有中文和英文。其他语言仅提供文档翻译。

[完整使用指南](../usage.md) · [候选列表](../provider-matrix.md) · [后续计划](../roadmap.md) · [安全与私密报告](../../SECURITY.md) · [参与贡献](../../CONTRIBUTING.md) · [Apache-2.0 许可证](../../LICENSE)
