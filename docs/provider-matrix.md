# Provider evidence matrix / Agent 接入证据

核验日期：2026-12-31。范围：单个用户在自己的设备，通过 LocalAgentKit 的 OpenAI 兼容接口向任意应用（包括小说创作）提供纯文本输出。以下是官方公开材料，不是厂商对本项目的书面回复、也不是账户或计费测试。**发现程序 ≠ 已登录 ≠ 有可用额度 ≠ 获准把额度当通用 API 使用。** 不从工具的存在、开源许可证或“可自动化”推导服务授权。

## 产品与实现分开审查

| 产品 / 发现线索 | 已有的官方接口、代码许可 | 会员与隔离结论；本项目处理 |
|---|---|---|
| Claude Code / `claude` | [CLI](https://code.claude.com/docs/en/cli-reference) 有 print 模式、工具选择；[二进制/仓库许可](https://github.com/anthropics/claude-code/blob/main/LICENSE.md) 不是开源 SDK 授权。 | [最新合规说明](https://code.claude.com/docs/en/legal-and-compliance) 对在产品内运行**原版**规定商业条款、保留原有认证、每位终端用户直接认证及结算，并限制代付、转售或中介用量。这不是通用模型转发授权。不能笼统称“所有第三方集成都禁止”，也不能据此启用个人套餐。CLI 的工具过滤不自动排除项目指令、插件、钩子、会话。仅发现。 |
| Gemini CLI / `gemini` | [仓库 Apache-2.0](https://github.com/google-gemini/gemini-cli)；[headless](https://geminicli.com/docs/cli/headless/) 与[沙盒](https://geminicli.com/docs/cli/sandbox/)分开。 | [官方迁移公告](https://geminicli.com/) 指向 Antigravity；历史[条款按认证方式分列](https://geminicli.com/docs/resources/tos-privacy/)。不要把历史个人免费访问当现时权限，或自动切为 API key。沙盒或 headless 不证明无上下文、扩展或文件读取。仅发现。 |
| Qwen Code / `qwen` | [Apache-2.0](https://github.com/QwenLM/qwen-code)；[headless](https://github.com/QwenLM/qwen-code/blob/main/docs/users/features/headless.md)。 | [认证与服务条款](https://qwenlm.github.io/qwen-code-docs/en/users/support/tos-privacy/) 区分 Qwen 账户订阅、阿里云 Coding Plan 和 API；旧免费 OAuth 已于 **2026-04-15** 终止。不能视为接入任意写作应用的零价 API；未验证工具、MCP、指令和用户配置隔离。仅发现。 |
| Kimi Code / `kimi` | [当前 kimi-code 实现 MIT](https://github.com/MoonshotAI/kimi-code)，支持 ACP；同名旧 kimi-cli 与当前实现不可仅凭 PATH 区分。 | [官方使用规范](https://www.kimi.com/code/docs/en/kimi-code/community-guidelines.html) 明确个人**交互**，允许常用编程工具和 agent 框架，不涵盖非交互批处理。运行时本可读写文件、执行命令、联网，不把个人套餐暴露为无限定 API；有 API 需求应单独审核开放平台路线。仅发现。 |
| Cursor 旧 CLI / `cursor-agent`；Grok Build / `grok` | [Cursor CLI 原始公告](https://cursor.com/blog/cli)、[Grok CLI 变更](https://docs.grok.com/build/whats-new)、[当前 headless](https://docs.grok.com/build/cli/headless-scripting)；[Grok 仓库](https://github.com/xai-org/grok-build) 第一方代码 Apache-2.0，第三方组件另计；Cursor 产品依[自身条款](https://cursor.com/terms-of-service)。 | 旧文档已重定向；旧会员与新服务权限不能互推；避免探测无辨识度的 `agent`。新 CLI headless 会保存会话，[权限与沙盒亦不同](https://docs.grok.com/build/features/permissions)。[Grok API](https://cursor.com/terms/grok-api) 与个人编辑器额度分开。两者仅发现。 |
| GitHub Copilot CLI / `copilot` | [CLI 专用许可](https://github.com/github/copilot-cli/blob/main/LICENSE.md) 不授予模型服务权；[Microsoft Copilot SDK](https://github.com/microsoft/copilot-sdk) MIT，明确支持嵌入应用。 | 正规 SDK 是**最值得进一步验证**的会员候选，不等于 API 免费；见下节。仅发现，不将普通 `gh` 作为安装证明。 |
| Aider / `aider` | [Apache-2.0](https://github.com/Aider-AI/aider)，[脚本接口](https://aider.chat/docs/scripting.html)面向外部调用。 | Aider 可由用户选择上游模型，并不是一张自带模型额度的会员卡；会了解仓库、处理文件。不把其代码许可证当底层模型授权。对于用户自己的本地模型优先适配推理服务本身而非运行代码助手。仅发现。 |
| Goose / `goose` | [Apache-2.0](https://github.com/aaif-goose/goose)；[批处理任务](https://github.com/aaif-goose/goose/blob/main/documentation/docs/guides/running-tasks.md)、[扩展](https://github.com/aaif-goose/goose/blob/main/documentation/docs/getting-started/using-extensions.md)。 | 运行能力、扩展及上游 provider 各自独立；无证据支持由可执行文件推断模型、会话与会员。如果使用用户本地模型，应审核直接推理服务。仅发现。 |
| Kiro CLI / `kiro-cli` | [headless](https://kiro.dev/docs/cli/headless/)、[工作区信任与权限](https://kiro.dev/docs/cli/chat/security/)。 | CI/编程自动化不是通用模型 API。[AWS 服务条款 §50.14](https://aws.amazon.com/service-terms/)含数据处理和免费层输入保留相关约定。工作区不受信任并非禁止读取；未确认账户转接或当前二进制开放源码许可，不捆绑。仅发现。 |
| Amp / `amp` | [执行模式](https://ampcode.com/docs/cli/execute-mode)、[SDK](https://ampcode.com/docs/sdk)、[工具](https://ampcode.com/docs/tools)。 | [服务条款](https://ampcode.com/terms)对订阅额度转售有限制；商用 SDK/自动化支持不等于任意中转，也不意味着无工具/无会话。外部模型条款另计。仅发现，不分发二进制。 |

### GitHub/Microsoft Copilot SDK：什么已经得到证实？

- [官方 SDK FAQ](https://github.com/microsoft/copilot-sdk#faq) 写明可将 agent 嵌入应用，正常模式需 Copilot 订阅（含受限免费方案），调用计入用户的用量；BYOK 是另一条独立途径。个人使用适用[附加产品条款](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features)指向的[GitHub ToS §J](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#j-ai-features-training-and-your-data)。上述材料未明确例示“作为与所有下游无关的个人通用模型代理”，也没有针对小说写作 relay 的官方确认；没有找到不是明令禁止。若允许按照 SDK 的应用内代理架构使用，可作为独立、限目标的产品路线评估，不偷偷替换网关语义。
- [v2 / protocol 4 合约](https://github.com/microsoft/copilot-sdk/blob/main/docs/v2-breaking-changes.md)：客户端选 `mode: "empty"`；会话显式 `tools.availableTools: []`（不是省略字段）；`permissions.onRequest` 必须明确拒绝（遗漏是等待处理），`agents.includedBuiltinAgents: []`，不注册自定义 agents、MCP、skills、hooks 或 tools。关闭配置发现、清空显式 directories 来源；禁无限会话。v2 默认原生 runtime 进程内运行，不等于权限边界。
- [官方隔离文档](https://github.com/microsoft/copilot-sdk/blob/main/docs/setup/multi-tenancy.md)：无 `sessionFs` 的 empty 模式也可能使用宿主的持久化和历史授权。要求独立工作目录、逐请求临时/内存 SessionFS、无默认家目录发现、无宿主工具/命令、无会话恢复和内容日志；只能由官方认证链代表当前用户。不要在本项目读取/转存 CLI 登录令牌。
- 验证顺序：锁定兼容 SDK + runtime 版本 → 离线测试每次实际传入的配置、零工具事件和显式拒绝 → 用**合成**工作区/历史/配置标记验证无自动注入、读取、会话串扰、后台持久化或启动第三方进程 → 检查断开可取消 → 核实本计划及用途授权 → 用户另行同意可能计费后，才做最短真实调用。在这些条件齐备前不新建真实模型 ID。

### 其他发现项（非额度/可用模型）

| 发现线索 | 真实边界与来源 |
|---|---|
| Cline / `cline` | [仓库 Apache-2.0](https://github.com/cline/cline)，[官方变更](https://docs.cline.bot/joining-replit)：Cline 加入 Replit，账户停止新注册，现存 credits/ClinePass 仅至 2027-01-15；开源客户端与用户自选 provider 路线仍在。不能据程序名显示会员可用。 |
| Continue / `cn` | [官方 CLI](https://docs.continue.dev/cli/quickstart)、[headless](https://docs.continue.dev/cli/headless-mode)、[仓库 Apache-2.0](https://github.com/continuedev/continue)。命令较短，只报候选，不能证明登录/完成安装；用户选的云端模型与本地模型应独立审核。 |
| TRAE Agent / `trae-cli` | [项目 MIT](https://github.com/bytedance/trae-agent) 是可配置模型的工程 Agent，不等同于 TRAE IDE 订阅或账号。默认不作无工具的文本 Provider。 |
| KoboldCpp / 平台发行文件名 | [官方仓库](https://github.com/LostRuins/koboldcpp) 提供 GGUF 本地服务，项目主体 AGPL-3.0，附带组件许可另计；仅发现文件不代表对应端口上的服务、模型或绑定状态。API 互操作与复制/打包服务是不同问题；模型权重另有许可。 |
| Jan / `jan` | CLI 命中不证明 Jan Desktop 或本地推理服务在运行。核验独立的本地 endpoint、实际模型来源、禁止远程 fallback；[Jan 官方](https://jan.ai/)。 |

现有 WorkBuddy、Codex、OpenCode、Ollama 的范围见 [provider onboarding](provider-onboarding.md)。新增本地推理服务另有独立证据文件；它们不等于厂商会员转接。

## 探测规则 / Discovery rules

1. 只对预设 basename 作文件存在性/可执行性探测，区分未知与缺失。不同操作系统会有不同包装文件；不因名称相同断言发布者身份。不能运行 `--version`、登录命令或其它未知二进制来消除歧义。
2. 不读认证文件、用户配置、仓库内容或 PATH 全量清单；不连接账户，不在后台试模型；发现不会自动产生模型、价格、免费标记或消费额度。
3. 账户路由上架前需记录：哪一认证方式、哪类账户/地区、哪种下游应用/使用主体、哪版官方接口允许；另有完整无工具隔离、数据留存和按用户授权真实验收的证据。范围未知、版本变化、运行时无法执行隔离时，拒绝请求，不回退到付费/API key/其它账户。
4. 开源许可证管代码而非云服务或模型权重。本轮仅查阅链接，未复制上游实现、捆绑二进制、执行第三方 Agent、传送用户数据、或消费会员额度。
