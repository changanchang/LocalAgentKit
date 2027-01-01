# MLX LM server_v2 — experimental, operator-attested local adapter

**2026-12-31:** Only a narrowly bounded experimental interface is implemented. The ordinary `mlx_lm.server` (including released v0.32.2) is **not supported**. No real daemon, model, account, model files, or configuration were queried or run. No installation or download was performed.

## Source review

Review the upstream [MLX LM repository](https://github.com/ml-explore/mlx-lm), [reviewed commit bd0c171d](https://github.com/ml-explore/mlx-lm/commit/bd0c171d51c5791b9640688ae23b915cf3fdf4b5), and its [MIT license](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/LICENSE). The adapter is independent TypeScript; it does not copy upstream implementation code. Model weight licenses are separate.

| Evidence | Gate / limitation |
| --- | --- |
| [SERVER_V2.md](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/SERVER_V2.md), [CLI registration](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/pyproject.toml), [CLI main](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/cli.py). | The experimental v2 CLI loads exactly one requested model before serving; unlike v1, its request model cannot load arbitrary files or repositories. This is newer than the [latest release v0.32.2](https://github.com/ml-explore/mlx-lm/releases/tag/v0.32.2); do not automatically install or upgrade. |
| [Model load code](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/utils.py). | Model startup may resolve a missing local path as a Hugging Face repository; custom tokenizer/architecture code can execute if trusted. Only an already-existing trusted local directory, offline environment, and no remote-code flags satisfy the attestation. |
| [v2 model route](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/openai/route.py), [request checks](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/openai/inputs.py), [health route](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/app.py) and [schema](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/openai/schema.py). | Require healthy state and one exact alias with v2's owned_by mlx-lm and known positive context length. Repeat health and catalogue to detect inconsistency. [v1 server](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server.py) lists cache models with ID/object/creation but not these v2 fields and permits requested model paths; do not route to v1. |
| [Streaming response and disconnect handling](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/http.py), [OpenAI output](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/api/openai/outputs.py). | The stateless chat endpoint builds each request from supplied messages and returns one response stream. Bound bytes, reject tools/metadata mismatch/error/incomplete finish, preserve valid stop/length and measured usage, do not forward reasoning. User text is never appended to a conversation handle. |
| [Generation configuration](https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/mlx_lm/server_v2/settings.py); CLI and SERVER_V2.md above. | The upstream server can run distributed and cache prompts, and debug logs can include prompts. No HTTP status proves these flags or process-level egress settings are disabled. This adapter reports **operator-attested**, not independent local isolation verification. |

## Manual setup prerequisites (not performed)

Before enabling, the operator must already possess the reviewed official v2 build and a licensed, trusted text model directory. The daemon must run on the same computer in an isolated, offline single-machine process, not `mlx.launch` or a distributed deployment. Verify the local model directory exists. Do not use remote repositories, remote code, unsafe Python model plugins, external compute, adapters, custom prompt/template history or tools. No token or vendor account is needed. Use non-debug logging, disable shared prompt cache, no tunnel, no remote network interface and no CORS.

For example, from a directory that contains an already-existing trusted local model subdirectory named `lak-mlx-model`, an operator who already has the reviewed v2 installed may manually start:

```sh
test -d lak-mlx-model &&
HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_IMPLICIT_TOKEN=1 \
mlx_lm.server_v2 --model lak-mlx-model --host 127.0.0.1 --port 8081 \
  --prompt-cache-size 0 --prompt-cache-bytes 0 --log-level WARNING
```

[HF Hub offline flags](https://huggingface.co/docs/huggingface_hub/main/package_reference/environment_variables) disable Hub traffic; they are not a general operating-system network sandbox. Keep the daemon offline independently (allow loopback only). The CLI example does not install v2, download/reconfigure models, or start it from LocalAgentKit. The daemon itself has only basic security checks; do not expose it remotely. Port 8081 is a fixed, intentional choice in LocalAgentKit to avoid collision with the separate llama.cpp adapter on port 8080. Other model aliases may use only ASCII alphanumerics, underscore and hyphen (1–96 characters, first character alphanumeric) and must be the exact pre-existing directory name.

Only after those prerequisites are manually confirmed should the operator opt in using the LocalAgentKit configuration: `"mlxLocal": {"modelAlias":"lak-mlx-model","trustedLocalSingleModel":true}`. Never infer local source or peer-device identity from this checkbox. API credentials sent to LocalAgentKit are not forwarded to the daemon. The adapter cannot authenticate a malicious service impersonating the approved daemon or prove that the operator has not changed its launch flags.

## Acceptance and limits

The provider ID is `mlx`, the selected model ID is `mlx:lak-mlx-model`. The public gate accepts only source-shaped server_v2 model and health responses; absent/unknown/multiple listings, wrong alias, remote-looking metadata, or unsupported protocol fail closed. A positive discovery result is not a completed inference acceptance test.

The adapter sends only text system/user/assistant messages, at most one initial system message, no tool schemas, images, files, agent session IDs, chat template settings or user-defined endpoints. Default deterministic temperature 0 and bounded token budget (at most 4096 by default) apply. Explicit max tokens must fit inside the declared context; upstream additionally checks the full rendered prompt. top_p must be strictly positive. Explicit seed is supported only for explicitly zero temperature, consistent with the reviewed v2 limitation. A 2 MiB wire response cap and a 256 KiB SSE event cap, caller deadlines and abort handle are additional safety bounds.

`tests/mlx-local.test.ts` is synthetic only. It proves v1/other response rejection, strict catalogue/alias, safe sampling, SSE, measured usage, context/history/tool boundary, cancellations, and resource limits without accessing an actual MLX process. Manual verification (after authorized setup) should begin with a short fictitious prompt using an independently loaded local model; test a complete answer, streaming, timeout, cancellation, and verify no non-loopback traffic or prompt logs. LocalAgentKit does not perform that real-runtime check automatically.

## 中文说明

这里只支持官方新实验性 server_v2，非普通动态加载 server；新协议只能服务一个启动时预加载的指定模型。操作者必须先确认信任的本地文本权重已存在、单机离线、禁止远程代码、插件、额外模板历史、共享 prompt cache 和 debug 日志，再显式启用。程序会重复校验健康状态和单一 v2 模型目录/别名，不能独立证明后台服务器确实离线或身份可信。自动化测试均为合成 transport；真实推理仍未验证。
