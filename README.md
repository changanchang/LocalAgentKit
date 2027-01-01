# LocalAgentKit

**Connect an app to the AI on your own machine.** Give an existing text app a local OpenAI-compatible address, or call the same adapters directly from your Node.js backend. Choose the model yourself: if it cannot serve the request, LocalAgentKit reports an error instead of sending your text somewhere else.

[**Try the demo**](#quick-start) · [**Embed the SDK**](#embedded-sdk) · [**See working examples**](docs/examples.md) · [**Download**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

**English** · [简体中文](docs/i18n/README.zh-CN.md) · [繁體中文](docs/i18n/README.zh-TW.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [Español](docs/i18n/README.es.md) · [Português (Brasil)](docs/i18n/README.pt-BR.md) · [Français](docs/i18n/README.fr.md) · [Deutsch](docs/i18n/README.de.md)

<img src="docs/images/hero.svg" alt="LocalAgentKit: an HTTP gateway for existing apps and an embedded SDK for your own backend" width="760">

[![CI](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml/badge.svg)](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-2176ae.svg)](LICENSE)

**In this alpha:** the built-in demo echoes your text without a model, an account or a provider key. Three optional local runtime adapters have passed simulated protocol tests. Subscription-backed agents, including WorkBuddy and Codex, are **not** available for generation. [See exactly what is supported ↓](#provider-status)

## Two ways to use it

| Your starting point | Choose | What changes in your app? |
| --- | --- | --- |
| “My chat or writing client lets me set a custom OpenAI base URL.” | [Standalone gateway](#connect-an-app) | Set a local URL, paste an app-scoped key and choose its model ID. No client code changes for supported text requests. |
| “I own the backend of this application.” | [Embedded SDK](#embedded-sdk) | Import a library in trusted Node.js code. No LocalAgentKit HTTP service or gateway key; your backend authorizes callers. |

**Try the same writing app both ways.** The [scene-card example](docs/examples.md) takes a fictional setting, goal and plot twist and prints a Markdown scene card. From a checkout, run the two commands below and compare the receipts. The SDK calls a function; the gateway version starts a temporary local service and issues a key for just this request.

```sh
node examples/scene-card.mjs sdk
node examples/scene-card.mjs gateway
```

Both receipts come from `demo:echo`. The example tests an integration, not an AI writer: it does not generate a story or validate another app’s full workflow. A knowledge base that needs embeddings is outside this alpha.

## Quick start

With **[Node.js](https://nodejs.org/) 22.18+** installed, run:

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

No build, Docker, model download or `npm install` is needed. Without Git, extract the **Source code** archive from the [release](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1) and run `start.command` (macOS), `start.bat` (Windows) or `./start.sh` (Linux). These are launch scripts, not desktop installers.

1. Open **[the local dashboard](http://127.0.0.1:8318/)**. Paste the **local administrator key** printed in your terminal and select **Connect & discover**.
2. Select `demo:echo`, type `Hello`, and send the test request. You should see **`[Demo: demo] Echo: Hello`**.
3. If you see that line, the connection works. It is a deterministic echo, **not** an LLM answer. To try your own model, read the [local runtime setup](docs/usage.md#local-runtimes) before enabling an adapter.

![LocalAgentKit demo walkthrough using simulated data](docs/images/quickstart.gif)

[Open the dashboard screenshot](docs/images/dashboard-preview.png) · [Runnable integration examples](docs/examples.md) · [Troubleshooting and limits](docs/usage.md)

## Connect an app

Keep the gateway running. In the dashboard, open **Application keys**, select `demo:echo` and create a key for the client. Copy it when shown; **do not give an application your administrator key**.

| Client setting | Enter |
| --- | --- |
| Provider | OpenAI-compatible |
| Base URL | `http://127.0.0.1:8318/v1` |
| API key | The new application key |
| Model ID | `demo:echo` |

Clients can list allowed models and request single or streamed text through `/v1/chat/completions` or stateless `/v1/responses`. Tools, native structured output, embeddings and multimodal inputs are not supported. OpenAI's JavaScript SDK and LangChain ChatOpenAI have passed isolated **simulated text** tests, not full third-party application certification. [HTTP examples and compatibility details →](docs/usage.md#application-api)

## Embedded SDK

Install the prebuilt release in a trusted **Node.js 22.18+ ESM backend**. This is a GitHub release asset, not a package published to the npm registry.

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.1-alpha.1/localagentkit-0.6.1-alpha.1.tgz
```

Save as `hello.mjs` and run `node hello.mjs`:

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
try {
  const reply = await kit.generate({
    model: 'demo:echo',
    messages: [{ role: 'user', content: 'Hello' }],
  });
  console.log(reply.text); // [Demo: demo] Echo: Hello
} finally {
  await kit.close();
}
```

Both modes use the same model IDs and provider rules. No HTTP listener is started by the SDK. [Stream, cancel and configure local providers →](docs/sdk.md)

## Provider status

| Source | What you can discover | Text & streaming | What has been checked |
| --- | --- | --- | --- |
| Built-in Demo & Studio | Ready model IDs | **Simulated**; no account | Deterministic responses and stream behavior |
| Ollama | Exact local models after opt-in and checks | **Opt-in** adapter | Synthetic server; requires cloud disabled and a verified local model |
| llama.cpp | One configured local model | **Opt-in** adapter | Synthetic server; operator must confirm a trusted single-model daemon |
| MLX-LM server v2 | One configured local model | **Experimental** adapter | Synthetic server; reviewed v2 protocol and operator confirmation only |
| Account-backed agents (e.g. WorkBuddy, Codex, OpenCode) | Known command names on PATH only | **Blocked** | Neither account entitlement nor sufficient isolation has been established |

There are **23 candidate providers in the discovery catalog, not 23 callable integrations**. A PATH match never launches a CLI or proves login or subscription rights. Real-model hardware acceptance is pending for the three optional adapters. [Full candidate list and evidence](docs/provider-matrix.md)

## Privacy and controls

- The gateway listens on loopback. Each external client gets a revocable key bound to one model, with its own expiry and limits. Do not expose the service to the internet.
- LocalAgentKit does not persist prompts or responses. A local model server is a separate process with its own logging settings.
- Neither mode extracts account tokens, borrows another user's plan, or silently substitutes a different provider. [Security and reporting](SECURITY.md)

## Documentation

[Compatibility matrix](docs/compatibility.md) · [FAQ](docs/faq.md) · [Usage and diagnostics](docs/usage.md) · [Examples](docs/examples.md) · [SDK reference](docs/sdk.md) · [Architecture](docs/architecture.md) · [Roadmap](docs/roadmap.md) · [Changelog](CHANGELOG.md)

The [documentation portal source](docs/index.html) can be opened locally in a browser (English / 简体中文). It is static and does not run the gateway or contact model providers.

**Ways to contribute:** reproduce a setup issue using fictional input, check a [translation](docs/i18n/TRANSLATING.md), or help document a provider's [admission requirements](docs/provider-onboarding.md). [Contribution guide](CONTRIBUTING.md) · [Report an issue](https://github.com/changanchang/LocalAgentKit/issues/new/choose). Please leave out keys, account details and private prompts.

[Apache-2.0](LICENSE) · [NOTICE](NOTICE). The license covers LocalAgentKit source, not third-party models, subscriptions or services. Independent project; no vendor endorsement is implied.
