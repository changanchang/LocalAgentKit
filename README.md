<div align="center">

<img alt="LocalAgentKit — one core, two integration modes" src="docs/images/hero.svg" width="900">

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-2176ae.svg)](LICENSE)
[![Cross-platform CI](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml/badge.svg)](https://github.com/changanchang/LocalAgentKit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/changanchang/LocalAgentKit?include_prereleases&label=release)](https://github.com/changanchang/LocalAgentKit/releases)
[![GitHub stars](https://img.shields.io/github/stars/changanchang/LocalAgentKit?style=flat)](https://github.com/changanchang/LocalAgentKit/stargazers)

**English** · [简体中文](docs/i18n/README.zh-CN.md) · [繁體中文](docs/i18n/README.zh-TW.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [Español](docs/i18n/README.es.md) · [Português (Brasil)](docs/i18n/README.pt-BR.md) · [Français](docs/i18n/README.fr.md) · [Deutsch](docs/i18n/README.de.md)

[Quick start](#quick-start) · [Connect an app](#connect-an-app) · [Embedded SDK](#embedded-sdk) · [Provider status](#provider-status) · [Documentation](#documentation) · [Roadmap](docs/roadmap.md) · [Releases](https://github.com/changanchang/LocalAgentKit/releases)

</div>

# LocalAgentKit

**A local-first, permission-aware AI Agent toolkit: an OpenAI-compatible gateway and an embeddable Node.js/TypeScript SDK.** Use the gateway with existing AI applications, or import the SDK directly into a trusted backend. Both use the shared model registry and reviewed adapters without silently switching providers.

No runtime dependencies. No vendor login required for the built-in demo. The dashboard is available in English and Simplified Chinese, with documentation in nine languages.

> [!IMPORTANT]
> **Alpha preview · v0.6.0-alpha.1.** Default mode uses deterministic simulated models, not AI inference. Three opt-in local-runtime adapters are implemented and verified with synthetic servers; real hardware/model acceptance is pending. WorkBuddy, Codex, OpenCode and other account-based Agent generation remains disabled pending provider permission and isolation. No free API or transferable subscription entitlement is promised.

## Two integration modes

| Mode | Standalone HTTP gateway | Embedded SDK |
| --- | --- | --- |
| Choose for | Existing AI apps in any language | Your own trusted Node.js/TypeScript backend |
| Interface | OpenAI-compatible HTTP / SSE | Direct in-process async API |
| LocalAgentKit server | Required | **Not required** |
| Access controls | Model-scoped application keys and budgets | Host application authentication + SDK resource limits |

Both use the same provider policy and local adapters. Embedding removes the gateway HTTP hop, not the selected daemon's transport or vendor permission requirements. [Why and how to use each mode →](docs/sdk.md)

## Why LocalAgentKit?

| For | What it gives you today |
| --- | --- |
| App users | One local base URL, a clear catalog, a demo that needs no provider credentials |
| Developers | Chat Completions and stateless Responses, text streaming, an exact model ID and reproducible integration fixtures |
| Local-model owners | Separate opt-ins for reviewed Ollama, llama.cpp and experimental MLX-LM v2 protocols |
| Agent integrators | A documented, fail-closed admission policy and a modular adapter interface for future authorized providers |

<details>
<summary><b>See the dashboard</b> · simulated example data</summary>

<img src="docs/images/dashboard-preview.png" alt="LocalAgentKit dashboard with simulated model catalog, application-key policies and a Responses API example" width="760">

</details>

## Quick start

**Requires [Node.js](https://nodejs.org/) 22.18+** (24 LTS recommended), plus Git if you are cloning. No Docker, vendor API key, model download, build step or `npm install` is needed for the demo.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Alternatively, extract the [source archive](https://github.com/changanchang/LocalAgentKit/releases) and run the included launcher: `start.command` on macOS, `./start.sh` on Linux, or `start.bat` on Windows.

1. Open **[http://127.0.0.1:8318/](http://127.0.0.1:8318/)**.
2. Copy the local administrator key from your terminal into the dashboard; choose **Connect & discover**.
3. Select `demo:echo` and send `Hello`. The expected output is `[Demo: demo] Echo: Hello`, a simulated result, not a model response.

Keep the terminal running. Stop with Ctrl+C. If port 8318 is occupied, use `npm start -- --port 8319` and open the corresponding local URL. Restart invalidates the default generated administrator key and all application keys.

## Connect an app

After connecting in the dashboard, go to **Application keys**, choose `demo:echo` as the bound model, and click **Create app key**. Copy the new key once; never give applications the administrator key.

| Client setting | Value |
| --- | --- |
| Provider type | OpenAI-compatible |
| Base URL | `http://127.0.0.1:8318/v1` |
| API key | Your newly issued application key |
| Model | `demo:echo` |

For example, in Bash or Zsh, enter your **demo:echo** application key at the prompt. The header is passed to curl over stdin, not through the command arguments.

```sh
printf 'Application key: '
read -rs LAK_KEY
printf '\n'

printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl --fail-with-body -H @- \
  http://127.0.0.1:8318/v1/models

printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl --fail-with-body -H @- \
  -H "Content-Type: application/json" \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Hello, LocalAgentKit!"}]}' \
  http://127.0.0.1:8318/v1/chat/completions

unset LAK_KEY
```

<details>
<summary>Windows PowerShell example</summary>

```powershell
# Use PowerShell 7.2+ to mask input.
$key = Read-Host 'Application key' -MaskInput
$headers = @{ Authorization = "Bearer $key" }
$body = @{ model = 'demo:echo'; messages = @(@{ role = 'user'; content = 'Hello, LocalAgentKit!' }) } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Uri 'http://127.0.0.1:8318/v1/chat/completions' -Method Post -Headers $headers -ContentType 'application/json' -Body $body
Remove-Variable key, headers
```

</details>

### API compatibility

| Endpoint | Current alpha |
| --- | --- |
| `GET /v1/models`, `GET /v1/models/{id}` | Exact ready model catalog; application scope enforced |
| `POST /v1/chat/completions` | Text messages, single response or SSE stream |
| `POST /v1/responses` | Stateless text input, named SSE events or single response, `store: false` |
| Tools, structured response formats, embeddings, images, audio, stateful retrieval | Not implemented; fails explicitly |

The official OpenAI JavaScript SDK and LangChain ChatOpenAI passed isolated **plain-text simulated** tests. This does not guarantee full compatibility with any application or workflow. [Detailed API examples, limits and CORS setup →](docs/usage.md#application-api)

## Embedded SDK

Developing an app yourself? Use LocalAgentKit as a library instead of starting another service. Install the compiled SDK archive from the [Alpha release](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.0-alpha.1) or build it from source; see the [SDK guide](docs/sdk.md).

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
try {
  const result = await kit.generate({
    model: 'demo:echo',
    messages: [{ role: 'user', content: 'Hello from my app' }],
  });
  console.log(result.text);
} finally {
  await kit.close();
}
```

Direct async generation and streaming, discovery, exact model IDs and cancellation are supported. No LocalAgentKit listener or bearer key is created. Your application must enforce its own caller authorization; SDK configuration belongs to trusted startup code. Node.js 22.18+ and ESM only. The public npm registry is not used. All account-based Agent generation remains blocked in both modes.

## Provider status

| Provider | Discovery | Generation status |
| --- | --- | --- |
| Built-in Demo & Studio | Ready | **Simulated**, no provider account |
| Ollama | PATH candidate | **Opt-in local adapter**, cloud-disabled and model checks; synthetic tested |
| llama.cpp | PATH candidate | **Opt-in local adapter**, single-model operator attestation; synthetic tested |
| MLX-LM server v2 | PATH candidate | **Experimental opt-in adapter**, reviewed v2 protocol only; synthetic tested |
| WorkBuddy / CodeBuddy Code, Codex, OpenCode | PATH candidate | **Blocked** until applicable permission and isolation are established |
| 17 other candidates | PATH candidate | **Discovery only**, not callable |

**23 real-provider candidates ≠ 23 working integrations.** A PATH hit does not establish installation integrity, login, model availability or entitlement. Discovery never executes the candidate CLI. The project does not extract vendor tokens, transfer subscriptions across accounts, bypass quotas, or route to other providers automatically.

Before using a real local runtime, read the [optional local setup](docs/usage.md#local-runtimes) and [provider evidence matrix](docs/provider-matrix.md). You must control and trust the daemon/model; the gateway does not install software or download model weights.

## Privacy and controls

- Loopback-only listener, authenticated requests, exact Host checks, cross-origin denied by default.
- Separate model-scoped application keys with expiry, revocation, concurrency, rate, and optional total-request/output limits.
- No prompt/response body storage in LocalAgentKit, no hidden provider fallback; runtime counters are local attempts, not provider billing.
- No tools, commands, file access, or MCP via the supported text endpoints. Local runtime behavior is a separate trust boundary.

Read [SECURITY.md](SECURITY.md) before exposing any additional local integration. **Do not expose the gateway publicly.**

## Documentation

| Resource | What's inside |
| --- | --- |
| [Embedded SDK](docs/sdk.md) | Build/install, async generation, streaming, cancellation and host policy |
| [Detailed usage](docs/usage.md) | All local runtime setup, API examples, limits, CORS and diagnostics |
| [Architecture](docs/architecture.md) | Registry, adapters, request lifecycle, policy and credentials |
| [Provider matrix](docs/provider-matrix.md) | Candidate catalog, terms, isolation evidence and current blockers |
| [Roadmap](docs/roadmap.md) | Released functionality vs proposed work |
| [Contributing](CONTRIBUTING.md) | Development setup, tests and adapter rules |
| [Translations](docs/i18n/TRANSLATING.md) | Locale index and consistency checklist |
| [Changelog](CHANGELOG.md) | Alpha milestones |

## Contributing

We welcome reproducible bug reports, documentation translations and adapter evidence. For a source contribution:

```sh
npm ci --ignore-scripts
npm run verify
```

The initial public source commit passed all six CI combinations (Windows/macOS/Linux × Node 22/24). Current results are available in CI. See [CI](https://github.com/changanchang/LocalAgentKit/actions). Submit a [bug report](https://github.com/changanchang/LocalAgentKit/issues/new/choose) with synthetic fixtures only; report security issues through [private vulnerability reporting](https://github.com/changanchang/LocalAgentKit/security/advisories/new).

If this direction is useful to you, consider starring the repository and sharing reproducible use cases. Please do not share credentials, private prompts or account material.

## License

[Apache License 2.0](LICENSE) · [NOTICE](NOTICE). This license applies to LocalAgentKit source code, not provider accounts, model weights or vendor services. This is an independent project; no vendor endorsement is implied.
