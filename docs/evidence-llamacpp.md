# llama.cpp 本地单模型技术证据 / Direct local llama.cpp evidence

Research snapshot: 2026-12-31. Upstream official [v1.3.0 release](https://github.com/ggml-org/llama.cpp/releases/tag/v1.3.0) (tag commit f1abd29), [MIT licence](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/LICENSE). The integration calls published HTTP interfaces; it does not incorporate upstream implementation or redistribute model weights. A model's own license must be checked separately.

## Trust boundary / 信任边界

This adapter is **opt-in operator-attested local inference**, not independently certified provider isolation. A loopback response does not establish the executable's provenance, remote RPC configuration, model file contents, or whether an absolute-looking path is a network mount. Neither the request nor the returned usage proves it was free. Do not enable it if the daemon is not trusted and controlled by the user.

必须由操作者确认：自己从官方来源取得并运行的单模型直连 daemon、模型 GGUF 已在本机磁盘、该模型的许可允许使用；无路由、代理、RPC 远端计算、隧道、外部模型下载、工具/MCP、其他客户端历史或持久提示缓存、调试正文日志。不要依赖一个模型目录来推断这些安全条件。LocalAgentKit 不安装、启动、下载或配置上游服务。

Example of the **operator's** direct launch configuration, only after the user verifies their binary and local model license. This example is documentation, not a command executed during tests. Clear inherited LLAMA_ARG_*, credentials and other externally configured flags first. Use an absolute local-disk GGUF path and one safe public alias; the adapter cannot inspect or validate arbitrary local files.

```sh
llama-server --host 127.0.0.1 --port 8080 \
  --model /absolute/local/model.gguf --alias local-text \
  --offline --no-ui --no-agent --no-ui-mcp-proxy --no-slots \
  --no-mmproj --no-context-shift --no-prefill-assistant \
  --no-cache-prompt --cache-ram 0 --log-disable
```

Never add router/service-mode (including `llama serve`), --rpc, --connect, --models-dir, model/preset download, slot-save, cache-disk, custom server tools/MCP, log-file/log-prompts, foreign network disks or an authenticated upstream service. This preview cannot submit upstream secrets. The official [server documentation](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/README.md) describes these options, including the modern default port (9931); 8080 is an explicit LocalAgentKit restriction. In particularly sensitive uses, independently restrict upstream network egress and test the process, not just the API. No such process-control or network-isolation test occurred here.

After operator confirmation the local configuration needs both an exact matching alias and explicit `trustedLocalSingleModel: true`. If not configured, or metadata cannot be validated, the provider remains unavailable. Policy is `local_only/local_operator_attested`; never describe it as verified binary or process isolation.

## Protocol checks / 接口校验

The gateway only connects by direct HTTP to 127.0.0.1:8080. It does not follow redirects, inherit an HTTP proxy, forward application credentials, accept an arbitrary URL, request router autoload, or download anything.

- Discovery requests unqueried GET /props, then GET /v1/models, then GET /props again. In the pinned release's [direct implementation](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/server-context.cpp#L5545-L5650), direct props can omit role, while the [router implementation](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/server-models.cpp#L2393-L2421) declares router role with a placeholder model. Never pass a model query to props. Only accept an awake direct model, one exact explicitly configured path-free alias, syntactically absolute GGUF path, text-only modalities, inactive CORS proxy, UI, mutable props, slots and metrics. The sole direct catalog entry must agree with props and report text input/output, context size, model size and owner. Reject unknown or conflicting metadata, additional aliases/models and explicit unsafe server/remote hints. Internal paths and raw metadata/errors never leave the adapter.
- Generation rechecks both metadata views before forwarding any text. Uses only POST /v1/chat/completions with validated ordered plain text messages, exact model, one choice, streaming and terminal usage requested. Supported numbers: temperature, top_p, frequency_penalty, presence_penalty, max_tokens and seed. Default max_tokens = 4096; maximum 65536. No tool or media input, user-supplied response schema, conversation resume, remote URLs or arbitrary upstream fields. Prompt cache reuse and reasoning are disabled in the controlled request. The operator's no-cache/no-log startup settings remain necessary.
- Decode bounded SSE bytes preserving Unicode. Fail on mismatched model/build/ID, unsupported choices, structured tool/reasoning data, malformed or inconsistent usage, nonzero cached prompt tokens, missing stop/length terminal event, missing usage/end-of-stream marker, redirect, non-200 or unexpected media type. The usage object comes only from real upstream counters, never a fabricated token value. See upstream [stream finalization](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/server-task.cpp#L570-L629) and [count serialization](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/server-task.cpp#L479-L485). Cancellation closes the HTTP connection; no conversation ID used to keep disconnected work running, consistent with [upstream development documentation](https://github.com/ggml-org/llama.cpp/blob/v1.3.0/tools/server/README-dev.md). Byte bounds, idle/total deadlines and caller cancellation are enforced locally; comments/heartbeats cannot extend idle time.

## Evidence status / 证据状态

Only synthetic in-memory response fixtures tested: 11 cases including happy-path stream, split UTF-8, actual terminal counters in the fixture, mismatched/unsafe metadata, no fallback, unauthorized model, malformed frames, tools/reasoning rejection, redirects, size bounds, idle and cancellation. No real llama-server or model was started or inspected. Exact live build flags, actual device/GGUF execution, model licence, OS egress isolation and end-to-end live integration remain for explicit owner-controlled validation. Other llama.cpp versions and router layouts are deliberately not assumed compatible.
