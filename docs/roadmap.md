# Roadmap / 路线图

This is a working list, not a release schedule. **Available** means implemented in the public alpha; **next** means a result we still need to verify. No provider permission, quota, delivery date or future feature is implied.

## Available in v0.6.1-alpha.1 / 已实现

| Area | What works | Boundary |
| --- | --- | --- |
| First run | Local dashboard, English/Chinese UI, deterministic demo sources, no runtime packages to install | Node.js 22.18+; demo output is not an LLM answer. |
| App integration | Model list/retrieve, text Chat Completions and stateless text Responses, streaming, cancellation and per-app limits | No tool calls, files, embeddings, persistent Responses history or native structured-output guarantee. |
| Embedded SDK | Direct in-process Node.js/TypeScript API, discovery, generation and streamed events, shared route policies, compiled ESM/declarations | Trusted backend only; application auth is the host’s responsibility. No vendor account access. |
| Discovery | Read-only PATH checks for 23 candidates, with distinct source IDs | Does not run their binaries or prove login, quota, authorization or model availability. |
| Local inference adapters | Opt-in Ollama; operator-attested llama.cpp; experimental MLX-LM server v2 | Local protocol paths tested against synthetic fixtures. No real-model acceptance claim. |
| Development | Apache-2.0 source and a Node 22/24 CI matrix on macOS, Ubuntu and Windows | CI is not an installer, GUI or hardware acceptance test. |

## Adoption / 体验与社区

- **Current:** nine-language README, bilingual dashboard, source launcher, downloadable compiled SDK, [compatibility center](compatibility.md), [FAQ](faq.md), a reproducible [example application](examples.md), and the bilingual documentation portal.
- **Next:** real client setup with a fully isolated test profile; verify one real local model; signed or reproducible platform packages with transparent installation and data boundaries; npm distribution only when release and naming decisions are settled.
- **Contribute:** [starter tasks](../CONTRIBUTING.md) and a documented adapter admission process. No date is promised for account-backed providers.

## Next verification gates / 下一步验收

1. **Check one complete downstream workflow.** Exercise the client’s own setup, text generation and output validation using fictional content. Record the first unsupported contract; do not treat an SDK smoke test as proof that an entire writing application works.
2. **Verify a real local model.** With an explicitly enabled, trusted runtime and a licensed model already installed, verify source identity, generation, cancellation, failure without fallback and truthful usage reporting. Record runtime and model versions and distinguish protocol evidence from operator attestation.
3. **Review account-backed agents individually.** WorkBuddy/CodeBuddy, Codex, OpenCode and other account routes remain blocked. Before a route can be enabled, establish permission for the exact use and plan, demonstrate text-only isolation and cancellation, and obtain consent for any quota-bearing test. See the [provider matrix](provider-matrix.md) and [admission checklist](provider-onboarding.md).
4. **Validate first-run experience across platforms.** Test a clean setup and launcher on each target OS. Desktop installers are not shipped. Improve documentation and add narrowly scoped integrations based on reproducible user reports.

中文摘要：当前版本可以运行本地模拟、检测候选程序并测试纯文本 API。下一步要验证的是使用方完整流程、真实本地模型和各平台启动体验。涉及会员的适配器还需获得具体用途的许可，并独立验证隔离与取消机制；不承诺上线日期或免费额度。

[Open a feature request](https://github.com/changanchang/LocalAgentKit/issues/new/choose) · [Contribute](../CONTRIBUTING.md) · [Security](../SECURITY.md)
