# Embedded Node.js / TypeScript SDK

[Project home](../README.md) · [Gateway usage](usage.md) · [Security](../SECURITY.md)

## Choose your integration mode

| | Standalone gateway | Embedded SDK |
| --- | --- | --- |
| Best for | An existing app with a custom OpenAI base URL | A developer who controls a trusted Node.js/TypeScript backend |
| Application call | HTTP at `127.0.0.1:8318/v1` | A direct asynchronous JavaScript function call |
| LocalAgentKit process | Separate running service | Library inside your application process |
| Credentials | Expiring model-scoped app keys | No LocalAgentKit bearer key; host owns its trust boundary |
| Interfaces | Chat Completions, stateless Responses, SSE | `discover`, `listModels`, `generate`, `stream`, `close` |
| Isolation | HTTP request and origin controls; application-key budgets | In-process resource limits; the host must authenticate/authorize its own callers |

Both modes use the same model registry, reviewed adapter factories and generation rules. The SDK removes the **LocalAgentKit HTTP hop**, not the selected runtime's own protocol. For example, optional Ollama still uses its explicitly configured local daemon. The SDK does not run model weights in Node, create a sandbox, expose a browser library, or grant AI subscription access.

## Install the prebuilt SDK

In a trusted Node.js backend project (not a browser frontend):

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.0-alpha.1/localagentkit-0.6.0-alpha.1.tgz
```

This archive is hosted by the project's [GitHub Alpha release](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.0-alpha.1), not npm. It includes compiled ESM JavaScript, type declarations, source and documentation.

## Build and install from source

Node.js 22.18+ (24 LTS recommended). ESM with JavaScript and TypeScript declarations. No runtime dependencies. The project is marked private to prevent accidental npm registry publication; build a local source package instead:

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm ci --ignore-scripts
npm run build:sdk
npm pack --ignore-scripts
```

In your own **Node.js backend** project:

```sh
npm install --ignore-scripts /path/to/LocalAgentKit/localagentkit-0.6.0-alpha.1.tgz
```

The archive requires no transpiler at runtime. Do not install a provider CLI or sign in just to test the SDK. The source repository's `npm start` remains the standalone gateway.

## Generate text directly

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
try {
  const models = await kit.listModels();
  console.log(models.map(model => model.id));

  const result = await kit.generate({
    model: 'demo:echo',
    messages: [{ role: 'user', content: 'Hello from an embedded app' }],
    max_tokens: 100,
  });

  console.log(result.text);
  // [Demo: demo] Echo: Hello from an embedded app
  console.log(result.simulated, result.finishReason, result.usage);
  // true, 'stop', null
} finally {
  await kit.close();
}
```

Default models are deterministic simulations, not AI inference. Choose an exact model ID, not a display name. On simulated models, the numeric output cap is a conservative UTF-8 byte ceiling, not a tokenizer or a usage estimate; usage is null. For a real local adapter, valid terminal counts are returned when available, and token limits depend on the selected upstream runtime.

## Stream and cancel

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
const controller = new AbortController();
try {
  for await (const event of kit.stream({
    model: 'demo:echo',
    messages: [{ role: 'user', content: 'Hello' }],
  }, { signal: controller.signal })) {
    if (event.type === 'delta') process.stdout.write(event.text);
    if (event.type === 'done') console.log('\n', event.finishReason);
  }
} finally {
  await kit.close();
}
```

Call `controller.abort()` to cancel. An unsuccessful stream throws rather than emitting a successful `done` event. Never retry automatically through a different provider. The caller must handle and discard an incomplete/failed output according to its workflow.

The request is the same limited text shape as Chat Completions: source-qualified `model`, `messages`, and optional `temperature`, `top_p`, `frequency_penalty`, `presence_penalty`, integer `seed`, and either `max_tokens` or `max_completion_tokens`. The SDK has separate `generate` and `stream` methods instead of an input `stream` flag. Tools, structured responses, files, audio, images, and session persistence remain unsupported.

## Optional local inference

Only for a trusted, appropriately configured daemon under your control. See [local runtime setup](usage.md#local-runtimes) first. For example, after setting up the official Ollama daemon with cloud disabled and a licensed installed text model:

```js
const kit = await createLocalAgentKit({
  providers: { ollamaLocal: true },
});
```

For llama.cpp and experimental MLX-LM server v2, the same explicit single-model attestations apply: `llamacppLocal: { modelAlias: 'my-model', trustedLocalSingleModel: true }` and `mlxLocal: { modelAlias: 'my-model', trustedLocalSingleModel: true }` respectively. Do not opt in unless the corresponding [evidence requirements](provider-matrix.md) are satisfied. All local adapters are tested against synthetic transports; real-hardware acceptance is pending. WorkBuddy, Codex, OpenCode and other account gateways remain blocked.

## Host application responsibility

- Import the SDK only into a trusted server-side Node process. It intentionally does not issue HTTP application keys or bind any listening socket. Your application is responsible for auth, per-user policy, and protecting its network routes.
- Do not let arbitrary external request bodies configure providers. Choose configuration at trusted application startup, then authorize exact model IDs for individual users yourself.
- The SDK enforces local input/output size, concurrent generation, four concurrent metadata calls, idle and total-time limits. It does not account for vendor credits.
- Close the instance when shutting down your application. No provider credentials, prompts or response bodies are persisted by the SDK. The daemon may have its own logs.

This is an alpha API, not a supported stable npm release; keep the installed package/version pinned.
