/* LocalAgentKit demo console. No telemetry, third-party assets or persistent credentials. */
(() => {
  'use strict';
  const words = {
    zh: {
      page: 'LocalAgentKit · 本地工作台', skip: '跳到主要内容', local: '本机工作区', eyebrow: '本地网关 / 管理控制台',
      title: '本地 Agent 工作台', lead: '发现本机候选 Agent，通过模拟模型验证应用接入流程。', application: '应用', mock: '模拟 Agent',
      connection: '连接', unlock: '连接本地服务', keyHelp: '使用终端显示的本机管理员密钥，不是厂商 API Key。密钥只留在当前页面；其他应用使用单独生成的密钥。', localKey: '本机管理员密钥',
      keyPlaceholder: '粘贴本机管理员密钥', connectedPlaceholder: '本次连接已验证', offline: '未连接', online: '已连接', loading: '连接中',
      connect: '连接并发现', refresh: '刷新目录', disconnect: '断开', parameters: '连接应用', baseLabel: '服务地址 / Base URL', copy: '复制',
      selectedModel: '当前试用模拟模型 ID', runMode: '运行模式', demoOnly: '仅模拟 · 不消耗额度', discovery: '发现', catalog: '模拟模型',
      catalogHelp: '相同名称可能来自不同 Agent。选择模型时，请以带来源的 ID 为准。', verify: '验证', test: '试发一条消息',
      testHelp: '只调用选定的模拟模型，不切换账号或付费渠道。', chooseModel: '选择模型', message: '消息',
      promptPlaceholder: '例如：用一句话介绍你自己。', send: '发送模拟请求', cancel: '取消', reply: '返回结果', footer: '本机运行 · 纯文本演示 · 无外部资源',
      emptyHead: '还没有加载目录', emptyBody: '在上方输入本地密钥，点击「连接并发现」。发现模型不会生成内容。', noneHead: '没有发现 Agent',
      noneBody: '确认本机服务已启用模拟适配器，然后刷新目录。', noModels: '当前没有可试用的模拟模型。', chooseLater: '连接后可选择模型', idle: '模拟回复会显示在这里。',
      ready: '就绪', not_installed: '未安装', not_signed_in: '未登录', unknown: '状态未知', catalog_error: '目录读取失败',
      metadata: '模拟数据 · 会员：未核实 · 赠送积分：未核实', gated: '未开放真实调用', unknownRate: '倍率未知', rate: ' 倍积分',
      auth: '密钥无效或已失效。请核对本机访问密钥并重新连接。', forbidden: '服务拒绝了当前页面。请使用本机终端显示的 127.0.0.1 地址打开。',
      network: '无法连接本机服务。请确认它仍在运行，然后重试。', protocol: '响应与此演示版不兼容。请确认打开的是 LocalAgentKit 本机服务。',
      localOnly: '请使用终端显示的 127.0.0.1 地址打开本页。', loaded: '发现完成。模拟模型可用于验证应用的接入参数；本机候选 Agent 只供查看。',
      offlineNote: '已断开，当前页面中的访问密钥已清除。', inProgress: '正在等待模拟回复…', cancelled: '请求已取消，未自动重试。',
      timedOut: '模拟请求超时，未自动重试。可选择 Echo 模型重试。', noOutput: '模拟模型没有返回文本。可选择 Echo 模型重试。',
      badRequest: '服务未接受这个文本请求。请检查模型和消息后重试。', missing: '所选模型不可用，请刷新目录。', busy: '本机服务忙，请稍后手动重试。',
      failed: '本机服务返回错误。未重试，也未切换模型。', copied: '已复制', noCopy: '复制失败，请选中相应值后手动复制。',
      modeBadge: '模拟模式', integrationGuide: '复制服务地址，并为应用单独生成绑定模型的密钥。', appKey: 'API Key（应用密钥）', appKeyValue: '在下方生成独立应用密钥',
      securityTip: '仅限本机 127.0.0.1。浏览器应用默认禁止跨域；可信本机网页需要明确配置来源白名单，并使用独立应用密钥。请勿共享管理员密钥。模拟请求不消耗厂商额度。',
      candidates: '本机候选 Agent', discoveryOnly: '仅探测', candidateHelp: '只在当前服务的 PATH（系统命令搜索目录）中检查命令是否存在，不启动程序、不读取账户、不产生额度消费。找到命令不代表已登录。',
      candidateEmpty: '尚未探测本机命令', candidateEmptyNote: '连接后查看已注册候选的本机命令探测结果，不会验证或读取真实账号。',
      candidateNone: '此版本没有返回候选 Agent', candidateNoneNote: '仅供模拟验证，不会据此判断本机软件是否安装。',
      pathLabel: '命令发现', pathFound: '已找到命令', pathMissing: '当前 PATH 未发现', pathUnknown: '未知 · 未确认',
      authUnknown: '登录状态未知（未检查）', membershipUnknown: '会员 / 赠送积分 / 倍率：均未核实',
      blocked: '调用未开放', policyLabel: '原因', provider_terms_unverified: '厂商是否允许统一转接尚未核实。',
      isolation_unverified: '纯文本隔离与工具禁用尚未验证。', upstream_terms_unverified: '所连接的上游模型使用条款尚未核实。',
      integration_pending: '本地连接尚未启用，或接入条件未确认。', genericPolicy: '当前仅探测，真实生成暂未开放。', mockAccess: '模拟调用',
      modeLocal: '本地推理可选', modeLocalPending: '本地连接已启用', localModelTitle: '显式启用的本地推理模型', configuredLocal: '已启用本地连接', localModelGuide: '手动选择已就绪的本机模型后可发送纯文本请求。它会使用本机端点和计算资源；网关不会自动切换模型或账号。',
      localModelLabel: '当前试用本地模型 ID', localRate: '本机算力', localEmpty: '暂无符合条件的本机模型', localEmptyBody: '启用本地连接不代表模型就绪。请确认对应本地服务和模型已准备好，再刷新目录。',
      localWarning: '此操作将调用实际本地推理端点，可能占用 CPU、GPU 和内存。请确认要发送的文本适合在本机处理。',
      localTestHelp: '只通过你选择的本地模型对应端点发送请求。不会自动调用其他账号、会员权益或付费 API。', localSend: '进行本地推理',
      localProgress: '正在等待本机模型回复…', localIdle: '本机模型返回的文本将显示在这里。', localTimedOut: '本地推理超时，没有自动重试。', localNoOutput: '本机模型没有返回文本；请检查对应本地服务。',
      localSecurityTip: '仅限本机 127.0.0.1。浏览器应用默认禁止跨域；可信本机网页需要明确配置来源白名单和独立应用密钥。勿共享管理员密钥。本地推理会使用计算资源，网关不自动切换账号。',
      localCandidateHelp: 'PATH 只读探测不启动程序、不读取账户。已显式开启的本地推理连接另外检查对应本机模型目录；不会代替你安装、登录或下载模型。',
      discoveryConfigured: '只读发现 / 本地连接', localCatalogReady: '本机模型可用', localNoAccount: '无需登录厂商账户',
      localMembership: '网关不使用会员或赠送积分；本机端点', localPolicyReason: '已通过本机模型目录与纯文本调用所需条件检查。', localPendingReason: '本地连接已开启，但可用模型尚未确认。请检查对应本机服务后刷新。',
      localLoaded: '发现完成。默认模拟模型；可手动选择已就绪的本地推理模型。',
      selectPrompt: '请选择模型',
      runtimeTitle: '运行诊断', runtimeNote: '当前服务进程的汇总请求计数（模拟 / 本地推理），非积分或账单；不保存请求正文。手动刷新后更新。',
      runtimeRefresh: '刷新状态', runtimeVersion: '服务版本', runtimeUptime: '已运行', runtimeTimeouts: '超时设置',
      runtimeActive: '进行中', runtimeAccepted: '已接收', runtimeSucceeded: '已成功', runtimeFailed: '已失败', runtimeCancelled: '已取消', runtimeBusy: '繁忙拒绝',
      runtimeIdle: '空闲', runtimeTotal: '总时限', durationSecond: ' 秒', durationMinute: ' 分', durationHour: ' 小时', durationDay: ' 天',
      clientTitle:'应用密钥', clientIntro:'为各应用生成独立、单模型、限时访问密钥。不要将管理员密钥交给应用。',
      clientConnectFirst:'请先连接管理员密钥，再选择应用需要的模型。', clientChoose:'应用绑定模型', clientTtl:'有效期', clientHour:'1 小时', clientDay:'24 小时', clientWeek:'7 天',
      clientCreate:'生成应用密钥', clientScope:'请手动选择模型。生成密钥不发起推理；使用该密钥的应用可访问选定模型，直到过期或撤销。',
      clientLocalWarning:'拿到此密钥的应用可以调用实际本地推理端点，占用 CPU、GPU 和内存。',
      clientIssued:'新应用密钥（仅本次显示）', clientSecretNote:'请复制到受信任的本机应用，不要分享。列表无法再次取得明文；断开、退出或清除即从本页移除。清除后可继续生成其他密钥。',
      clientCopyKey:'复制密钥', clientHideKey:'隐藏', clientRevealKey:'显示', clientBound:'绑定模型 ID', clientExpires:'到期时间', clientCreated:'创建时间',
      clientClearKey:'清除本页明文（不撤销）', clientExisting:'已有应用密钥', clientListNote:'显示密钥元数据与本机限额快照，不返回明文。请求计数不是厂商积分；手动刷新后更新。',
      clientListLoad:'加载列表', clientListRefresh:'刷新列表', clientListEmpty:'暂无应用密钥', clientListNotLoaded:'尚未查询列表', clientListNotLoadedNote:'点击加载列表，查看当前进程已有的应用密钥。',
      clientChooseFirst:'请选择要绑定的模型。', clientCreating:'正在生成密钥…', clientListLoading:'正在加载…', clientRevoking:'正在撤销…',
      clientCreatedOk:'应用密钥已生成。请妥善保管本次明文；不会保存到浏览器存储。', clientListOk:'应用密钥列表已更新。',
      clientRevoke:'撤销', clientRevokeQuestion:'确认撤销此应用密钥？该应用的新请求将失效，使用此密钥的在途请求将被取消。', clientConfirmRevoke:'确认撤销', clientKeep:'保留',
      clientRevoked:'已撤销此应用密钥。', clientExpired:'已到期', clientKeyCleared:'已清除本页面明文，不影响该密钥在到期或撤销前的使用。',
      clientKeyCopied:'已复制到剪贴板，请仅粘贴到受信任的本机应用。', clientCopyFailed:'复制失败；请显示并手动复制。', clientClearBefore:'先复制并清除上一个密钥的明文，再生成新密钥。',
      clientCreateUncertain:'无法确认生成结果。请刷新列表核对；本次不会自动重试。', clientDeleteUncertain:'无法确认撤销结果。请刷新列表核对；本次不会自动重试。',
      adminRequired:'需要本机管理员密钥；应用专用密钥不能进入管理台。', keyNotFound:'该密钥不存在或已被撤销。请刷新列表。', keyLimit:'本机应用密钥数量已达上限。请核对已有密钥。',
      clientModelUnavailable:'绑定模型当前不可用，请刷新目录后重新选择。', clientFeatureUnavailable:'当前服务不支持此管理接口。', clientResponseInvalid:'应用密钥列表响应格式不兼容。',
      originLabel:'本机浏览器应用', originNone:'跨域关闭（0 个本机来源）', originEnabled:'已启用 {n} 个本机来源', originGuide:'在服务配置中管理；本页不展示具体来源。',
      experimental:'实验性', candidateTotal:'候选来源', candidateReadyCount:'本地推理就绪', candidateFoundCount:'PATH 已找到', candidateBlockedCount:'调用未开放',
      jumpModels:'查看可用模型 ↓', searchLabel:'搜索候选', searchPlaceholder:'名称或来源 ID', categoryLabel:'类别', statusLabel:'状态',
      categoryLocal:'本地推理工具', categoryCLI:'Agent / CLI 候选', filterAll:'全部', filterReady:'本地模型就绪', filterReset:'清除筛选', filterMore:'显示更多', filterLess:'收起列表',
      filterNone:'没有匹配的候选', filterNoneNote:'更换关键词或清除筛选即可查看所有候选。', filterResults:'显示 {shown} / {matches} 个匹配候选',
      localAttestedReason:'用户已确认可信的直连本机服务，并通过单模型接口检查；未独立核实所有启动参数。',
      localAttestedWarning:'此端点依赖你的直连本机服务确认，请自行确保服务启动参数安全。',
      apiProtocol:'API 协议', chatApi:'Chat Completions', responsesApi:'Responses',
      chatProtocolHelp:'Chat Completions：仅纯文本，独立请求。', responsesProtocolHelp:'Responses：仅无状态纯文本。store=false，不保存响应；暂不支持工具、图片、文件或继续历史响应。',
      responsesUnavailable:'当前服务未声明支持 Responses。', retrieveSupported:'支持单模型查询。',
      responsesCompleted:'Responses 已完成', responsesIncomplete:'Responses 未完成 · 可能为部分文本', responsesOutputLimit:'Responses 未完成 · 达到输出限制', responsesFiltered:'Responses 未完成 · 内容过滤',
      responsesIncompleteNoText:'本次响应未完成，未返回可展示的文本。没有自动重试。', responsesInvalid:'Responses 返回了不符合预期的状态或数据。未自动重试。',
      policyTitle:'高级设置 · 本机调用限额', policyDefault:'默认：并发 2 · 每分钟 60', policyCustom:'已自定义', policyEnable:'自定义此应用的本机限额',
      policyHelp:'只限制本机网关接收的请求，与会员权益、厂商积分或费用无关。不开启则使用服务默认设置。',
      clientPolicyLabel:'应用备注（可选）', policyLabelPlaceholder:'例如：本地写作工具', policyLabelHelp:'最多 48 字符，不要填写账户、密钥或其他隐私信息。',
      policyConcurrent:'并发请求上限', policyRate:'每分钟请求上限', policyTotal:'总请求上限（可选）', policyTokens:'单次输出 token 上限（可选）',
      policyUnlimited:'留空不设单独上限', budgetUnset:'未设单独上限', budgetAccepted:'本地已接收', budgetRemaining:'剩余总请求数', budgetActive:'当前并发', budgetWindow:'近一分钟请求',
      budgetConcurrent:'并发上限', budgetRate:'每分钟上限', budgetTotal:'总请求上限', budgetTokens:'输出 token 上限', budgetUnitRequests:' 次',
      budgetNote:'本机网关的请求计数与配置限制，不是成功次数、实际 token、会员权益或厂商积分。',
      invalidPolicy:'本机限额设置无效，请检查备注长度及各项整数范围。', clientConcurrencyLimit:'该应用已达到本机并发请求上限，没有自动重试。',
      clientRateLimit:'该应用已达到本机每分钟请求上限，请稍后手动重试。', clientBudgetExhausted:'该应用配置的本机总请求次数已用完，没有自动重试。',
      selectDesc: '选择模型', total: '目录', emptyKey: '请先输入本地访问密钥。', emptyPrompt: '请先输入消息。', demo: '模拟', authLabel: '认证',
    },
    en: {
      page: 'LocalAgentKit · Local console', skip: 'Skip to content', local: 'Local workspace', eyebrow: 'LOCAL GATEWAY / CONSOLE',
      title: 'Local agent console', lead: 'Discover candidate agents on this machine and verify your connection with a simulated model.', application: 'App', mock: 'Mock agent',
      connection: 'CONNECT', unlock: 'Connect your gateway', keyHelp: 'Use the local administrator key from your terminal, not a provider API key. The key stays in this page; other apps get their own keys.', localKey: 'Local administrator key',
      keyPlaceholder: 'Paste your local administrator key', connectedPlaceholder: 'Authenticated for this connection', offline: 'Not connected', online: 'Connected', loading: 'Connecting',
      connect: 'Connect & discover', refresh: 'Refresh catalog', disconnect: 'Disconnect', parameters: 'Connect your app', baseLabel: 'Service address / Base URL', copy: 'Copy',
      selectedModel: 'Selected mock test model ID', runMode: 'Operating mode', demoOnly: 'Simulation · no credits used', discovery: 'DISCOVER', catalog: 'Mock models',
      catalogHelp: 'Different agents can use the same display name. Choose by the source-prefixed model ID.', verify: 'VERIFY', test: 'Try a message',
      testHelp: 'Only the selected mock model is called. No account switching or paid fallback.', chooseModel: 'Model', message: 'Message',
      promptPlaceholder: 'For example: introduce yourself in one sentence.', send: 'Send test request', cancel: 'Cancel', reply: 'Response', footer: 'Local runtime · text-only demo · no external assets',
      emptyHead: 'The catalog is not loaded yet', emptyBody: 'Enter your local key above and select “Connect & discover”. Discovery does not generate content.',
      noneHead: 'No agents found', noneBody: 'Check that the gateway has demo adapters enabled, then refresh the catalog.', noModels: 'No mock models are available.',
      chooseLater: 'Connect to choose a model', idle: 'The mock response will appear here.', ready: 'Ready', not_installed: 'Not installed',
      not_signed_in: 'Not signed in', unknown: 'Unknown', catalog_error: 'Catalog read failed',
      metadata: 'Simulated · membership: unverified · bonus credits: unverified', gated: 'Live generation disabled', unknownRate: 'Rate unknown', rate: '× credits',
      auth: 'The local access key is invalid or expired. Check the key and reconnect.', forbidden: 'This page was refused. Open the 127.0.0.1 address from your terminal.',
      network: 'Cannot reach the local gateway. Check that it is running and try again.', protocol: 'Unexpected demo response. Check that this page is served by LocalAgentKit.',
      localOnly: 'Open this page from the 127.0.0.1 address shown in your terminal.', loaded: 'Discovery complete. Use a mock model to verify application settings; local candidates are read-only.',
      offlineNote: 'Disconnected. The local access key has been cleared from this page.', inProgress: 'Waiting for a simulated response…', cancelled: 'Request cancelled. It was not retried.',
      timedOut: 'The simulation timed out. It was not retried. Select an Echo model to try again.', noOutput: 'No text was returned. Choose an Echo model to try again.',
      badRequest: 'The gateway rejected this text request. Check the model and message.', missing: 'This model is unavailable. Refresh the catalog.', busy: 'The gateway is busy. Try again manually.',
      failed: 'The gateway returned an error. No retry or model switch was attempted.', copied: 'Copied', noCopy: 'Copy failed. Select the displayed value and copy it manually.',
      modeBadge: 'Simulation mode', integrationGuide: 'Copy the service address and create a model-scoped key for each application.', appKey: 'API key (application key)', appKeyValue: 'Create a separate application key below',
      securityTip: '127.0.0.1 only. Browser cross-origin access is off by default; a trusted local browser app needs an explicit origin allowance and its own application key. Never share the administrator key. Simulations consume no provider credits.',
      candidates: 'Local agent candidates', discoveryOnly: 'Discovery only', candidateHelp: 'Checks command availability on this gateway’s PATH only. No programs are launched, no accounts are inspected, and no credits are used. A command on PATH does not prove sign-in.',
      candidateEmpty: 'Local commands not checked yet', candidateEmptyNote: 'Connect to see command discovery for registered candidates. Account state is not accessed or verified.',
      candidateNone: 'No candidates returned in this build', candidateNoneNote: 'This is a simulated preview, not a determination of installed software.',
      pathLabel: 'Command discovery', pathFound: 'Command found', pathMissing: 'Not found on current PATH', pathUnknown: 'Unknown · unconfirmed',
      authUnknown: 'Sign-in unknown (not checked)', membershipUnknown: 'Membership / bonus credits / rates: unverified',
      blocked: 'Not enabled', policyLabel: 'Reason', provider_terms_unverified: 'Provider terms for gateway use are not yet verified.',
      isolation_unverified: 'Text-only isolation and tool restrictions are not yet verified.', upstream_terms_unverified: 'The upstream model provider’s terms are not yet verified.',
      integration_pending: 'The local connection is not enabled, or its integration requirements are unconfirmed.', genericPolicy: 'Discovery only. Live generation is not enabled.', mockAccess: 'MOCK ACCESS',
      modeLocal: 'Local inference available', modeLocalPending: 'Local connection enabled', localModelTitle: 'Enabled local inference models', configuredLocal: 'Local connection enabled', localModelGuide: 'Manually choose a ready local model for text inference. It uses the local endpoint and machine resources; the gateway does not switch models or accounts automatically.',
      localModelLabel: 'Selected local test model ID', localRate: 'Local compute', localEmpty: 'No eligible local model', localEmptyBody: 'Enabling a local connection does not mean models are ready. Check the corresponding local service and models, then refresh.',
      localWarning: 'This action calls a real local inference endpoint and may use CPU, GPU and memory. Check that your text is suitable for local processing.',
      localTestHelp: 'Requests go only to the selected local model endpoint. No automatic fallback to subscription benefits, paid APIs or other accounts.', localSend: 'Run local inference',
      localProgress: 'Waiting for the local model…', localIdle: 'Text returned by the local model will appear here.', localTimedOut: 'Local inference timed out. No retry was attempted.', localNoOutput: 'No text was returned by the local model. Check the corresponding local service.',
      localSecurityTip: '127.0.0.1 only. Browser cross-origin access is off by default; trusted local browser apps need an explicit origin allowance and an application key. Never share the administrator key. Local inference uses compute resources, without automatic account fallback.',
      localCandidateHelp: 'Read-only PATH discovery launches no programs and inspects no accounts. Explicitly enabled local inference connections also check their local model catalogs, without installing, signing in or downloading models.',
      discoveryConfigured: 'Discovery / local connection', localCatalogReady: 'Local models available', localNoAccount: 'No provider login required',
      localMembership: 'Gateway uses no membership or bonus credits; local endpoint', localPolicyReason: 'The checks required for a local model catalog and text-only inference passed.', localPendingReason: 'The local connection is enabled, but eligible models are unconfirmed. Check the corresponding local service and refresh.',
      localLoaded: 'Discovery complete. The default is a mock model; ready local inference models can be selected manually.',
      selectPrompt: 'Choose a model',
      runtimeTitle: 'Runtime', runtimeNote: 'Aggregate request counts for this service process (mock / local inference), not credits or billing. Request content is not stored. Refresh manually for new values.',
      runtimeRefresh: 'Refresh status', runtimeVersion: 'Service version', runtimeUptime: 'Uptime', runtimeTimeouts: 'Timeouts',
      runtimeActive: 'Active', runtimeAccepted: 'Accepted', runtimeSucceeded: 'Succeeded', runtimeFailed: 'Failed', runtimeCancelled: 'Cancelled', runtimeBusy: 'Busy rejected',
      runtimeIdle: 'Idle', runtimeTotal: 'Total', durationSecond: 's', durationMinute: 'm', durationHour: 'h', durationDay: 'd',
      clientTitle:'Application keys', clientIntro:'Create separate, single-model, time-limited access keys. Do not give applications the administrator key.',
      clientConnectFirst:'Connect with the administrator key first, then choose the application’s model.', clientChoose:'Bound application model', clientTtl:'Validity', clientHour:'1 hour', clientDay:'24 hours', clientWeek:'7 days',
      clientCreate:'Create app key', clientScope:'Choose a model explicitly. Creating a key does not run inference; its holder can access that model until expiry or revocation.',
      clientLocalWarning:'An app holding this key can call the real local inference endpoint, using CPU, GPU and memory.',
      clientIssued:'New application key (shown for this issuance only)', clientSecretNote:'Copy it into a trusted local app; never share it. The list cannot reveal the plaintext again. Disconnecting, leaving, or clearing removes it from this page. Clear to create another key.',
      clientCopyKey:'Copy key', clientHideKey:'Hide', clientRevealKey:'Show', clientBound:'Bound model ID', clientExpires:'Expires', clientCreated:'Created',
      clientClearKey:'Clear plaintext (not revoke)', clientExisting:'Existing application keys', clientListNote:'Key metadata and local limit snapshots only; plaintext is never returned. Request counts are not provider credits. Refresh manually for new values.',
      clientListLoad:'Load list', clientListRefresh:'Refresh list', clientListEmpty:'No application keys', clientListNotLoaded:'List not loaded', clientListNotLoadedNote:'Load the list to view this service process’s application keys.',
      clientChooseFirst:'Choose the model to bind.', clientCreating:'Creating key…', clientListLoading:'Loading…', clientRevoking:'Revoking…',
      clientCreatedOk:'Application key created. Keep this one-time plaintext safe; it is not saved in browser storage.', clientListOk:'Application keys updated.',
      clientRevoke:'Revoke', clientRevokeQuestion:'Revoke this key? New requests from the app will be rejected, and in-flight requests using the key will be cancelled.', clientConfirmRevoke:'Confirm revoke', clientKeep:'Keep',
      clientRevoked:'Application key revoked.', clientExpired:'Expired', clientKeyCleared:'Plaintext cleared from this page. The key remains usable until expiry or revocation.',
      clientKeyCopied:'Copied to clipboard. Paste it only into a trusted local app.', clientCopyFailed:'Copy failed. Reveal the key and copy it manually.', clientClearBefore:'Copy and clear the existing plaintext before creating a new key.',
      clientCreateUncertain:'The creation result could not be confirmed. Refresh the list to check; no automatic retry was made.', clientDeleteUncertain:'Revocation could not be confirmed. Refresh the list to check; no automatic retry was made.',
      adminRequired:'The local administrator key is required; application keys cannot access this console.', keyNotFound:'This key does not exist or was revoked. Refresh the list.', keyLimit:'The local key limit has been reached. Check existing keys.',
      clientModelUnavailable:'The bound model is unavailable. Refresh the catalog and choose again.', clientFeatureUnavailable:'This service does not support the management endpoint.', clientResponseInvalid:'The application key list response is incompatible.',
      originLabel:'Local browser apps', originNone:'Cross-origin disabled (0 local origins)', originEnabled:'{n} local origins allowed', originGuide:'Managed in service configuration; exact origins are not shown here.',
      experimental:'Experimental', candidateTotal:'Candidates', candidateReadyCount:'Local inference ready', candidateFoundCount:'Found on PATH', candidateBlockedCount:'Not enabled',
      jumpModels:'View usable models ↓', searchLabel:'Find candidates', searchPlaceholder:'Name or source ID', categoryLabel:'Category', statusLabel:'Status',
      categoryLocal:'Local inference tools', categoryCLI:'Agent / CLI candidates', filterAll:'All', filterReady:'Local model ready', filterReset:'Clear filters', filterMore:'Show more', filterLess:'Collapse list',
      filterNone:'No matching candidates', filterNoneNote:'Try another search or clear filters to view every candidate.', filterResults:'Showing {shown} of {matches} matching candidates',
      localAttestedReason:'The user confirmed a trusted direct local service, and the single-model interface check passed. All launch arguments were not independently verified.',
      localAttestedWarning:'This endpoint relies on your confirmation of a direct local service; make sure its launch arguments are safe.',
      apiProtocol:'API protocol', chatApi:'Chat Completions', responsesApi:'Responses',
      chatProtocolHelp:'Chat Completions: standalone, text-only requests.', responsesProtocolHelp:'Responses: stateless text only. store=false; responses are not stored. No tools, images, files, or continuation of prior responses.',
      responsesUnavailable:'This service has not declared Responses support.', retrieveSupported:'Single-model retrieval is available.',
      responsesCompleted:'Responses completed', responsesIncomplete:'Responses incomplete · possible partial text', responsesOutputLimit:'Responses incomplete · output limit reached', responsesFiltered:'Responses incomplete · content filtering',
      responsesIncompleteNoText:'This response is incomplete and contains no displayable text. It was not retried.', responsesInvalid:'Responses returned an unexpected status or data. It was not retried.',
      policyTitle:'Advanced · local request limits', policyDefault:'Default: 2 concurrent · 60/min', policyCustom:'Customized', policyEnable:'Customize this application’s local limits',
      policyHelp:'Limits requests accepted by this local gateway only, not membership benefits, provider credits or charges. Leaving this off uses service defaults.',
      clientPolicyLabel:'Application note (optional)', policyLabelPlaceholder:'For example: local writing tool', policyLabelHelp:'Up to 48 characters. Do not enter accounts, keys, or other private details.',
      policyConcurrent:'Concurrent request limit', policyRate:'Requests per minute', policyTotal:'Total request limit (optional)', policyTokens:'Output token limit per request (optional)',
      policyUnlimited:'Leave blank for no separate limit', budgetUnset:'No separate limit', budgetAccepted:'Local accepted', budgetRemaining:'Remaining total requests', budgetActive:'Active requests', budgetWindow:'Requests in last minute',
      budgetConcurrent:'Concurrent limit', budgetRate:'Per-minute limit', budgetTotal:'Total request limit', budgetTokens:'Output token limit', budgetUnitRequests:' requests',
      budgetNote:'Local gateway request counts and configured limits, not successes, actual tokens, membership benefits or provider credits.',
      invalidPolicy:'The local policy is invalid. Check the note length and integer ranges.', clientConcurrencyLimit:'This application reached its local concurrency limit. It was not retried.',
      clientRateLimit:'This application reached its local per-minute request limit. Try again manually later.', clientBudgetExhausted:'This application exhausted its configured local total request budget. It was not retried.',
      selectDesc: 'Select model', total: 'Catalog', emptyKey: 'Enter your local access key first.', emptyPrompt: 'Enter a message first.', demo: 'Demo', authLabel: 'Auth',
    },
  };
  const $ = (id) => document.getElementById(id);
  const node = (tag, text, className) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (className) n.className = className;
    return n;
  };
  let lang = /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';
  const t = (key) => words[lang][key] || '';
  const local = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const state = { key: '', agents: [], localInferenceEnabled: false, localInferenceProviders: [], clientOriginsCount: null, candidateSearch: '', candidateCategory:'all', candidateStatus:'all', candidateVisible:8, runtime: null, limits: null, apiProtocol:'chat', responsesEnabled:false, modelRetrieveEnabled:false, responseStatus:'', responseReason:'', clientPoliciesAvailable:false, clientPolicyEnabled:false, clientModel: '', clientItems: null, clientIssued: null, clientReveal: false, clientPending: null, clientConfirm: null, clientNotice: '', clientNoticeError: false, selected: '', scan: null, test: null, connection: '', result: 'idle', output: '', resultError: false, connectError: false };
  const mockModels = () => state.agents.filter(a => a.status === 'ready' && a.simulated === true).flatMap(a =>
    a.models.filter(m => m.simulated === true && m.agentId === a.id && m.id.startsWith(a.id + ':')));
  // UI routing stays fail-closed. In v0.4 LM Studio, Jan and other
  // candidate tools are discovery-only; LM Link boundaries are not verified.
  const localCandidateIds = new Set(['ollama','lmstudio','llamacpp','koboldcpp','mlx']);
  const localCategory = a => a.category==='local-runtime' || (a.category!=='agent-cli' && localCandidateIds.has(a.id));
  const localPolicyReasonById = new Map([['ollama','local_inference_verified'],['llamacpp','local_operator_attested'],['mlx','local_operator_attested']]);
  const providerLabel = id => ({ollama:'Ollama',lmstudio:'LM Studio',llamacpp:'llama.cpp',jan:'Jan',koboldcpp:'KoboldCpp',mlx:'MLX-LM v2'})[id] || id;
  const eligibleLocal = (a) => state.localInferenceEnabled === true && localPolicyReasonById.has(a.id) &&
    state.localInferenceProviders.includes(a.id) && a.simulated === false && a.status === 'ready' &&
    a.policy?.state === 'local_only' && a.policy.reasonCode === localPolicyReasonById.get(a.id) &&
    a.authStatus === 'not_required' && a.capabilities?.generation === true && a.capabilities.tools === false;
  const localModelsFor = a => eligibleLocal(a) ? a.models.filter(m=>m.simulated===false && m.agentId===a.id && m.id.startsWith(a.id+':')) : [];
  const localModels = () => state.agents.flatMap(localModelsFor);
  const models = () => [...mockModels(), ...localModels()];
  const localChoice = id => localModels().find(m=>m.id===id);
  const isLocal = () => Boolean(localChoice(state.selected));
  const attested = id => localPolicyReasonById.get(localChoice(id)?.agentId)==='local_operator_attested';
  const localReady = a => localModelsFor(a).length>0;
  function originCount(raw) {
    if (!Array.isArray(raw) || raw.length>8 || raw.some(v=>typeof v!=='string'||!/^http:\/\/(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(v))) return null;
    return new Set(raw).size;
  }
  function localGroups(select) {
    const mockGroup = node('optgroup'); mockGroup.label = t('catalog');
    for (const m of mockModels()) mockGroup.append(opt(m.id,m.name+' · '+m.id));
    if (mockGroup.children.length) select.append(mockGroup);
    for (const a of state.agents.filter(localReady)) {
      const group=node('optgroup'); group.label=t('categoryLocal')+' · '+providerLabel(a.id)+(a.id==='mlx'?' · '+t('experimental'):'');
      for(const m of localModelsFor(a)) group.append(opt(m.id,m.name+' · '+m.id));
      if (group.children.length) select.append(group);
    }
  }
  function choose(id) {
    if (!models().some(m => m.id === id) || id === state.selected) return;
    state.selected = id;
    show('result','idle');
    render();
  }
  const statuses = ['ready','not_installed','not_signed_in','unknown','catalog_error'];
  const opt = (value, title) => { const o = node('option', title); o.value = value; return o; };
  const emptyBox = (title, note) => { const box = node('div', null, 'empty'); box.append(node('strong', t(title)), node('p', t(note))); return box; };
  const show = (place, key, error = false) => {
    state[place] = key;
    state[place === 'connection' ? 'connectError' : 'resultError'] = error;
    if (place === 'result') {state.output='';state.responseStatus='';state.responseReason='';}
  };
  function setLanguage(next) {
    lang = next;
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
    document.title = t('page');
    document.querySelectorAll('[data-i]').forEach(n => { n.textContent = t(n.dataset.i); });
    document.querySelectorAll('[data-ph]').forEach(n => { n.placeholder = t(n.dataset.ph); });
    $('zh').setAttribute('aria-pressed', String(next === 'zh'));
    $('en').setAttribute('aria-pressed', String(next === 'en'));
    render();
  }
  function renderCandidates() {
    const host = $('candidate-list');
    host.replaceChildren();
    const candidates = state.key ? state.agents.filter(a => a.simulated === false) : [];
    const readyCount = candidates.filter(localReady).length;
    $('candidate-overview').hidden = !candidates.length;
    $('candidate-filters').hidden = !candidates.length;
    $('candidate-footer').hidden = !candidates.length;
    if (!candidates.length) {
      host.append(state.key ? emptyBox('candidateNone','candidateNoneNote') : emptyBox('candidateEmpty','candidateEmptyNote'));
      return;
    }
    $('candidate-total').textContent=numberText(candidates.length);
    $('candidate-local-ready').textContent=numberText(readyCount);
    $('candidate-found').textContent=numberText(candidates.filter(a=>a.installStatus==='found').length);
    $('candidate-blocked').textContent=numberText(candidates.length-readyCount);
    if($('candidate-search').value!==state.candidateSearch)$('candidate-search').value=state.candidateSearch;
    $('candidate-category').value=state.candidateCategory;
    $('candidate-status').value=state.candidateStatus;
    $('candidate-reset').disabled=!state.candidateSearch && state.candidateCategory==='all' && state.candidateStatus==='all';
    const query=state.candidateSearch.trim().toLocaleLowerCase();
    const filtered=candidates.filter(a=>{
      if(query && !((a.name+' '+a.id).toLocaleLowerCase().includes(query)))return false;
      if(state.candidateCategory!=='all' && ((state.candidateCategory==='local')!==localCategory(a)))return false;
      switch(state.candidateStatus){
        case 'ready': return localReady(a);
        case 'blocked': return !localReady(a);
        case 'found': return a.installStatus==='found';
        case 'not_found': return a.installStatus==='not_found';
        case 'unknown': return a.installStatus!=='found' && a.installStatus!=='not_found';
        case 'error': return a.status==='catalog_error';
        default:return true;
      }
    }).sort((a,b)=>Number(localReady(b))-Number(localReady(a)));
    const visible=filtered.slice(0,state.candidateVisible);
    $('candidate-results').textContent=t('filterResults').replace('{shown}',numberText(visible.length)).replace('{matches}',numberText(filtered.length));
    $('candidate-more').hidden=filtered.length<=8;
    $('candidate-more').dataset.hasMore=String(visible.length<filtered.length);
    $('candidate-more').textContent=t(visible.length<filtered.length?'filterMore':'filterLess');
    if (!visible.length) {host.append(emptyBox('filterNone','filterNoneNote'));return;}
    const icons = {workbuddy:'W',codex:'Cx',opencode:'Oc',ollama:'O',lmstudio:'LM',llamacpp:'L',jan:'J',koboldcpp:'K','claude-code':'C','gemini-cli':'G','qwen-code':'Q','kimi-code':'Ki','cursor-cli':'Cu','grok-build':'Gr','github-copilot':'GH',aider:'A',goose:'Go','kiro-cli':'K',amp:'Am',cline:'Cl','continue-cli':'Cn','trae-agent':'T',mlx:'MLX'};
    const reasons = ['provider_terms_unverified','isolation_unverified','upstream_terms_unverified','integration_pending'];
    for (const a of visible) {
      const card=node('article',null,'candidate-card');card.dataset.providerId=a.id;
      const title=node('div',null,'candidate-heading');
      const icon=node('div',Object.hasOwn(icons,a.id)?icons[a.id]:'◇','candidate-icon');
      icon.setAttribute('aria-hidden','true');
      const names=node('div',null,'candidate-title');
      names.append(node('h3',a.name),node('code',a.id));
      title.append(icon,names);
      const path=a.installStatus==='found'?'pathFound':a.installStatus==='not_found'?'pathMissing':'pathUnknown';
      const availability=node('p',null,'candidate-availability');
      availability.append(node('span',t('pathLabel')+' · ','availability-label'),node('span',t(path),a.installStatus==='found'?'command-found':''));
      const allowed=localReady(a);
      const configured=state.localInferenceProviders.includes(a.id);
      const reasonKey=allowed?(a.policy.reasonCode==='local_operator_attested'?'localAttestedReason':'localPolicyReason'):configured?'localPendingReason':reasons.includes(a.policy?.reasonCode)?a.policy.reasonCode:'genericPolicy';
      const policy=node('div',null,'candidate-policy');
      policy.append(node('span',t(allowed?'localCatalogReady':'blocked'),'badge '+(allowed?'ready':'blocked')),node('p',t('policyLabel')+': '+t(reasonKey)));
      card.append(title,node('p',t(localCategory(a)?'categoryLocal':'categoryCLI')+(a.id==='mlx'?' · '+t('experimental'):''),'candidate-type'),availability,
        node('p',t(allowed?'localNoAccount':'authUnknown'),'candidate-meta'),node('p',t(allowed?'localMembership':'membershipUnknown'),'candidate-meta'));
      if(a.status==='catalog_error')card.append(node('p',t('catalog_error'),'candidate-meta is-error'));
      card.append(policy);host.append(card);
    }
  }
  function modelChoice(m, testable, localModel = false) {
    const row = node('li'), btn = node('button', null, 'choice');
    btn.type = 'button'; btn.dataset.modelId = m.id;
    btn.disabled = !testable || Boolean(state.scan || state.test || state.clientPending);
    btn.setAttribute('aria-pressed', String(m.id === state.selected));
    btn.setAttribute('aria-label', t('selectDesc') + ': ' + m.id);
    const shownRate = localModel ? t('localRate') : (typeof m.multiplier === 'number' && Number.isFinite(m.multiplier) && m.multiplier >= 0 ? m.multiplier + t('rate') : t('unknownRate'));
    btn.append(node('strong', m.name), node('code', m.id), node('span', shownRate, 'rate'));
    btn.addEventListener('click', () => { if (!btn.disabled) choose(m.id); });
    row.append(btn);
    return row;
  }
  function restoreModelFocus(host, activeChoice) {
    if (activeChoice) Array.from(host.querySelectorAll('.choice')).find(el => el.dataset.modelId === activeChoice && !el.disabled)?.focus({preventScroll:true});
  }
  function renderLocalModels() {
    const section=$('local-model-section'), host=$('local-model-list');
    const activeChoice=host.contains(document.activeElement)?document.activeElement.dataset.modelId:null;
    section.hidden=!state.key||!state.localInferenceEnabled;
    host.replaceChildren();
    if(section.hidden)return;
    const groups=state.agents.filter(localReady);
    if(!groups.length){host.append(emptyBox('localEmpty','localEmptyBody'));return;}
    for(const a of groups){
      const group=node('section',null,'local-model-group'), list=node('ul',null,'models');
      group.append(node('h4',providerLabel(a.id)+(a.id==='mlx'?' · '+t('experimental'):'')));
      for(const m of localModelsFor(a))list.append(modelChoice(m,true,true));
      if(a.policy.reasonCode==='local_operator_attested')group.append(node('p',t('localAttestedWarning'),'candidate-meta'));
      group.append(list);host.append(group);
    }
    restoreModelFocus(host,activeChoice);
  }
  function renderCatalog() {
    const host = $('agents');
    const activeChoice = host.contains(document.activeElement) ? document.activeElement.dataset.modelId : null;
    host.replaceChildren();
    const simulated = state.agents.filter(a=>a.simulated === true);
    if (!state.key || !simulated.length) {
      host.append(state.key ? emptyBox('noneHead','noneBody') : emptyBox('emptyHead','emptyBody'));
      return;
    }
    const testable = new Set(mockModels().map(m => m.id));
    for (const a of simulated) {
      const box = node('article', null, 'agent');
      const header = node('div', null, 'agent-name');
      header.append(node('h3', a.name), node('span', t(a.status), 'badge ' + (a.status === 'ready' ? 'ready' : '')));
      box.append(header, node('p', a.simulated ? t('metadata') : t('gated'), 'agent-meta'));
      if (!a.models.length) { box.append(node('p', t('noModels'), 'agent-meta')); }
      else {
        const list = node('ul', null, 'models');
        for (const m of a.models.filter(m => m.simulated === true)) list.append(modelChoice(m,testable.has(m.id)));
        box.append(list);
      }
      host.append(box);
    }
    restoreModelFocus(host, activeChoice);
  }
  const runtimeKeys = ['active','accepted','succeeded','failed','cancelled','busy'];
  function validRuntime(raw) {
    if (!raw || typeof raw.version !== 'string' || !raw.version.trim() || raw.version.length > 128 ||
        !Number.isFinite(raw.uptimeSeconds) || raw.uptimeSeconds < 0 || !raw.requests ||
        !runtimeKeys.every(k => Number.isSafeInteger(raw.requests[k]) && raw.requests[k] >= 0)) return null;
    return {version:raw.version,uptimeSeconds:raw.uptimeSeconds,requests:Object.fromEntries(runtimeKeys.map(k=>[k,raw.requests[k]]))};
  }
  function validLimits(raw) {
    if (!raw || !Number.isSafeInteger(raw.idleTimeoutMs) || raw.idleTimeoutMs <= 0 ||
        !Number.isSafeInteger(raw.totalTimeoutMs) || raw.totalTimeoutMs <= 0) return null;
    return {idleTimeoutMs:raw.idleTimeoutMs,totalTimeoutMs:raw.totalTimeoutMs};
  }
  function numberText(value, fractionDigits = 0) {
    return new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US',{maximumFractionDigits:fractionDigits}).format(value);
  }
  function uptimeText(seconds) {
    let remainder = Math.floor(seconds), pieces=[];
    for (const [unit, size] of [['durationDay',86400],['durationHour',3600],['durationMinute',60],['durationSecond',1]]) {
      const value = Math.floor(remainder/size);
      remainder %= size;
      if (value || (size === 1 && !pieces.length)) pieces.push(numberText(value)+t(unit));
      if (pieces.length === 2) break;
    }
    return pieces.join(' ');
  }
  function renderRuntime() {
    const data = state.key ? state.runtime : null;
    $('runtime-section').hidden = !data;
    $('runtime-refresh').disabled = !data || Boolean(state.scan || state.test || state.clientPending);
    $('runtime-version').textContent = data ? data.version : '';
    $('runtime-uptime').textContent = data ? uptimeText(data.uptimeSeconds) : '';
    for (const k of runtimeKeys) $('runtime-'+k).textContent = data ? numberText(data.requests[k]) : '';
    const limits = data ? state.limits : null;
    $('runtime-limits').hidden = !limits;
    $('runtime-timeouts').textContent = limits ? t('runtimeIdle')+' '+numberText(limits.idleTimeoutMs/1000,3)+t('durationSecond')+' · '+t('runtimeTotal')+' '+numberText(limits.totalTimeoutMs/1000,3)+t('durationSecond') : '';
  }
  function clientNotice(key, error = false) {
    state.clientNotice = key;
    state.clientNoticeError = error;
  }
  const policyFields=['policy-label','policy-concurrent','policy-rate','policy-total','policy-tokens'];
  const boundedInt=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
  const safePolicyLabel=value=>typeof value==='string'&&value.length<=96&&Array.from(value).length<=48&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
  function parseClientPolicy(raw) {
    if(!raw||!(raw.label===null||safePolicyLabel(raw.label))||
       !boundedInt(raw.maxConcurrent,1,8)||!boundedInt(raw.maxRequestsPerMinute,1,120)||
       !(raw.maxRequestsTotal===null||boundedInt(raw.maxRequestsTotal,1,10000))||
       !(raw.maxOutputTokens===null||boundedInt(raw.maxOutputTokens,1,65536)))return null;
    return {label:raw.label,maxConcurrent:raw.maxConcurrent,maxRequestsPerMinute:raw.maxRequestsPerMinute,maxRequestsTotal:raw.maxRequestsTotal,maxOutputTokens:raw.maxOutputTokens};
  }
  function parseClientUsage(raw) {
    if(!raw||!['accepted','active','requestsInWindow'].every(k=>Number.isSafeInteger(raw[k])&&raw[k]>=0)||
      !(raw.remainingTotal===null||Number.isSafeInteger(raw.remainingTotal)&&raw.remainingTotal>=0))return null;
    return {accepted:raw.accepted,active:raw.active,requestsInWindow:raw.requestsInWindow,remainingTotal:raw.remainingTotal};
  }
  function resetPolicyForm() {
    state.clientPolicyEnabled=false;
    $('client-policy-enabled').checked=false;
    $('policy-label').value='';
    $('policy-concurrent').value='2';
    $('policy-rate').value='60';
    $('policy-total').value='';
    $('policy-tokens').value='';
    $('client-policy').open=false;
  }
  function formPolicy() {
    if(!state.clientPoliciesAvailable||!state.clientPolicyEnabled)return undefined;
    const maxConcurrent=Number($('policy-concurrent').value),maxRequestsPerMinute=Number($('policy-rate').value);
    const label=$('policy-label').value.trim(),total=$('policy-total').value.trim(),tokens=$('policy-tokens').value.trim();
    if(!boundedInt(maxConcurrent,1,8)||!boundedInt(maxRequestsPerMinute,1,120)||!safePolicyLabel(label)||
      (total&&!boundedInt(Number(total),1,10000))||(tokens&&!boundedInt(Number(tokens),1,65536)))throw new DisplayError('invalidPolicy');
    return {maxConcurrent,maxRequestsPerMinute,...(label?{label}:{}),...(total?{maxRequestsTotal:Number(total)}:{}),...(tokens?{maxOutputTokens:Number(tokens)}:{})};
  }
  function renderBudget(client,host,showNote=true) {
    host.replaceChildren();
    const policy=client?.policy,usage=client?.usage;
    if(!policy&&!usage)return false;
    const budget=node('div',null,'client-budget');
    const add=(metric,name,value,warning=false)=>{
      const chip=node('span',null,warning?'budget-empty':'');chip.dataset.metric=metric;
      chip.append(node('span',t(name)),node('b',value));budget.append(chip);
    };
    if(usage){
      add('accepted','budgetAccepted',numberText(usage.accepted));
      const remaining=usage.remainingTotal===null?t('budgetUnset'):numberText(usage.remainingTotal)+(policy?.maxRequestsTotal!=null?' / '+numberText(policy.maxRequestsTotal):'');
      add('remainingTotal','budgetRemaining',remaining,usage.remainingTotal===0);
      add('active','budgetActive',numberText(usage.active)+(policy?' / '+numberText(policy.maxConcurrent):''));
      add('requestsInWindow','budgetWindow',numberText(usage.requestsInWindow)+(policy?' / '+numberText(policy.maxRequestsPerMinute):''));
    }else if(policy){
      add('maxConcurrent','budgetConcurrent',numberText(policy.maxConcurrent));
      add('maxRequestsPerMinute','budgetRate',numberText(policy.maxRequestsPerMinute));
      add('maxRequestsTotal','budgetTotal',policy.maxRequestsTotal===null?t('budgetUnset'):numberText(policy.maxRequestsTotal));
    }
    if(policy)add('maxOutputTokens','budgetTokens',policy.maxOutputTokens===null?t('budgetUnset'):numberText(policy.maxOutputTokens));
    host.append(budget);
    if(showNote)host.append(node('p',t('budgetNote'),'client-budget-note'));
    return true;
  }
  function parseClient(raw) {
    if (!raw || typeof raw.id !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(raw.id) ||
        typeof raw.modelId !== 'string' || !raw.modelId || raw.modelId.length > 256 ||
        typeof raw.createdAt !== 'string' || typeof raw.expiresAt !== 'string' ||
        !Number.isFinite(Date.parse(raw.createdAt)) || !Number.isFinite(Date.parse(raw.expiresAt)) ||
        Date.parse(raw.expiresAt) <= Date.parse(raw.createdAt)) return null;
    return {id:raw.id,modelId:raw.modelId,createdAt:raw.createdAt,expiresAt:raw.expiresAt,policy:parseClientPolicy(raw.policy),usage:parseClientUsage(raw.usage)};
  }
  function clientTime(iso) {
    return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso));
  }
  function clientAllowed() {
    return Boolean(state.key && !state.scan && !state.test && !state.clientPending);
  }
  function renderClientKeys() {
    const connected = Boolean(state.key), canAct = clientAllowed(), choices = models();
    if (!choices.some(m=>m.id===state.clientModel)) state.clientModel = '';
    $('client-offline').hidden = connected;
    const select = $('client-model');
    select.replaceChildren(opt('',t('selectPrompt')));
    localGroups(select);
    select.value = state.clientModel; select.disabled = !canAct || !choices.length || Boolean(state.clientIssued);
    $('client-ttl').disabled = !canAct || Boolean(state.clientIssued);
    $('client-create').disabled = !canAct || !state.clientModel || Boolean(state.clientIssued);
    $('client-policy').hidden=!connected||!state.clientPoliciesAvailable;
    $('client-policy-enabled').disabled=!canAct||!state.clientPoliciesAvailable||Boolean(state.clientIssued);
    $('client-policy-enabled').checked=state.clientPolicyEnabled;
    $('policy-indicator').textContent=t(state.clientPolicyEnabled?'policyCustom':'policyDefault');
    for(const id of policyFields)$(id).disabled=!canAct||!state.clientPoliciesAvailable||!state.clientPolicyEnabled||Boolean(state.clientIssued);
    $('client-local-warning').hidden = !localChoice(state.clientModel);
    $('client-local-warning').textContent=t('clientLocalWarning')+(attested(state.clientModel)?' '+t('localAttestedWarning'):'');
    $('client-list-load').disabled = !canAct;
    $('client-list-load').textContent = t(state.clientItems===null ? 'clientListLoad' : 'clientListRefresh');
    const issued = connected ? state.clientIssued : null;
    $('client-issued').hidden = !issued;
    $('client-secret').textContent = issued ? (state.clientReveal ? issued.key : '••••••••••••') : '';
    $('client-issued-model').textContent = issued?.client.modelId || '';
    $('client-issued-expires').textContent = issued ? clientTime(issued.client.expiresAt) : '';
    const budgetHost=$('client-issued-budget');
    budgetHost.hidden=!renderBudget(issued?.client,budgetHost);
    if(issued?.client.policy?.label && !budgetHost.hidden)budgetHost.prepend(node('p',issued.client.policy.label,'client-label'));
    $('client-hide-key').textContent = t(state.clientReveal?'clientHideKey':'clientRevealKey');
    for (const id of ['client-copy-key','client-copy-model','client-hide-key','client-clear-key']) $(id).disabled = !issued;
    $('client-feedback').textContent = t(state.clientNotice);
    $('client-feedback').classList.toggle('is-error',state.clientNoticeError);
    const host = $('client-list');
    host.replaceChildren();
    if (!connected || state.clientItems===null) {
      host.append(emptyBox('clientListNotLoaded','clientListNotLoadedNote'));
      return;
    }
    if (!state.clientItems.length) { host.append(node('p',t('clientListEmpty'),'client-guide')); return; }
    for (const client of state.clientItems) {
      const row = node('article',null,'client-row');
      const info = node('div',null,'client-row-info');
      if(client.policy?.label)info.append(node('p',client.policy.label,'client-label'));
      info.append(node('strong',client.modelId),node('code',client.id),
        node('p',t('clientCreated')+' '+clientTime(client.createdAt)+' · '+t('clientExpires')+' '+clientTime(client.expiresAt),'client-row-dates'));
      if (Date.parse(client.expiresAt) <= Date.now()) info.append(node('p',t('clientExpired'),'agent-meta'));
      const budgetHost=node('div');
      if(renderBudget(client,budgetHost,false))info.append(budgetHost);
      row.append(info);
      const revoke = node('button',t('clientRevoke'),'client-danger');
      revoke.type = 'button'; revoke.disabled = !canAct;
      revoke.setAttribute('aria-label',t('clientRevoke')+' · '+client.modelId+' · '+client.id);
      revoke.addEventListener('click',()=>{
        if (!clientAllowed()) return;
        state.clientConfirm=client.id;
        renderClientKeys();
        host.querySelector('.client-confirm-yes')?.focus();
      });
      row.append(revoke);
      if (state.clientConfirm===client.id) {
        const box=node('div',null,'client-confirmation');
        box.setAttribute('role','group');
        box.setAttribute('aria-label',t('clientRevokeQuestion'));
        const yes=node('button',t('clientConfirmRevoke'),'client-danger client-confirm-yes');
        yes.type='button';yes.disabled=!canAct;
        yes.addEventListener('click',()=>revokeClient(client.id));
        const no=node('button',t('clientKeep'),'secondary');
        no.type='button';no.disabled=!canAct;
        no.addEventListener('click',()=>{state.clientConfirm=null;renderClientKeys();$('client-list-load').focus();});
        box.append(node('p',t('clientRevokeQuestion')),yes,no);
        row.append(box);
      }
      host.append(row);
    }
  }
  async function manageClients(kind, action) {
    if (!clientAllowed()) return;
    const controller = new AbortController(), key=state.key;
    state.clientPending=controller;
    clientNotice(kind==='issue'?'clientCreating':kind==='revoke'?'clientRevoking':'clientListLoading');
    render();
    try {
      const result = await action.fetch(key,controller.signal);
      if (state.clientPending!==controller) return;
      action.apply(result);
    } catch(e) {
      if (state.clientPending!==controller) return;
      const code = e instanceof DisplayError ? e.message : kind==='issue'?'clientCreateUncertain':kind==='revoke'?'clientDeleteUncertain':'network';
      if (code==='auth'||code==='adminRequired') {
        forget(); show('connection',code,true); render(); return;
      }
      clientNotice(code,true);
    } finally {
      if (state.clientPending===controller) state.clientPending=null;
      render();
    }
  }
  function revokeClient(id) {
    if (state.clientConfirm!==id || !state.clientItems?.some(c=>c.id===id)) return;
    void manageClients('revoke',{
      fetch:(key,signal)=>request('/api/clients/'+encodeURIComponent(id),key,signal,undefined,'DELETE'),
      apply:data=>{
        if (data?.revoked!==true) throw new DisplayError('clientDeleteUncertain');
        state.clientConfirm=null;
        state.clientItems=state.clientItems?.filter(c=>c.id!==id) || [];
        if (state.clientIssued?.client.id===id) { state.clientIssued=null;state.clientReveal=false; }
        clientNotice('clientRevoked');
      }
    });
  }
  function renderProtocol() {
    const protocol=$('api-protocol'), connected=Boolean(state.key);
    protocol.replaceChildren(opt('chat',t('chatApi')));
    if(state.responsesEnabled)protocol.append(opt('responses',t('responsesApi')));
    if(!state.responsesEnabled)state.apiProtocol='chat';
    protocol.value=state.apiProtocol;
    protocol.disabled=!connected||!state.responsesEnabled||Boolean(state.scan||state.test||state.clientPending);
    const help=state.apiProtocol==='responses'?'responsesProtocolHelp':'chatProtocolHelp';
    $('api-protocol-help').textContent=t(help)+(connected&&!state.responsesEnabled?' '+t('responsesUnavailable'):'')+(connected&&state.modelRetrieveEnabled?' '+t('retrieveSupported'):'');
    const badge=$('response-status');
    badge.hidden=!state.responseStatus;
    badge.className='badge '+(state.responseStatus==='completed'?'ready':state.responseStatus==='incomplete'?'blocked':'');
    const message=state.responseStatus==='completed'?'responsesCompleted':state.responseReason==='max_output_tokens'?'responsesOutputLimit':state.responseReason==='content_filter'?'responsesFiltered':'responsesIncomplete';
    badge.textContent=state.responseStatus?t(message):'';
  }
  function parseResponses(data) {
    if(!data || !['completed','incomplete'].includes(data.status) || !Array.isArray(data.output))throw new DisplayError('responsesInvalid');
    const textBlocks=[];
    for(const item of data.output){
      if(item?.type!=='message'||(item.role!==undefined&&item.role!=='assistant')||!Array.isArray(item.content))continue;
      const pieces=item.content.filter(part=>part?.type==='output_text'&&typeof part.text==='string').map(part=>part.text);
      if(pieces.length)textBlocks.push(pieces.join(''));
    }
    return {status:data.status,reason:typeof data.incomplete_details?.reason==='string'?data.incomplete_details.reason:'',text:textBlocks.join('\n')};
  }
  function render() {
    const connected = Boolean(state.key), scanning = Boolean(state.scan), testing = Boolean(state.test), managing=Boolean(state.clientPending), usable = models(), localSelected = isLocal();
    $('mode-label').textContent = t(state.localInferenceEnabled ? (localModels().length ? 'modeLocal' : 'modeLocalPending') : 'modeBadge');
    $('route-destination').textContent = localSelected ? providerLabel(localChoice(state.selected).agentId) : t('mock');
    $('security-tip-text').textContent = t(state.localInferenceEnabled ? 'localSecurityTip' : 'securityTip');
    $('origin-summary').hidden=!connected||state.clientOriginsCount===null;
    $('origin-count').textContent=state.clientOriginsCount===null?'':state.clientOriginsCount===0?t('originNone'):t('originEnabled').replace('{n}',numberText(state.clientOriginsCount));
    $('discovery-mode').textContent = t(state.localInferenceEnabled ? 'discoveryConfigured' : 'discoveryOnly');
    $('candidate-help').textContent = t(state.localInferenceEnabled ? 'localCandidateHelp' : 'candidateHelp');
    $('model-label').textContent = t(localSelected ? 'localModelLabel' : 'selectedModel');
    $('test-help').textContent = t(localSelected ? 'localTestHelp' : 'testHelp');
    $('local-warning').hidden = !localSelected;
    $('local-warning').textContent=t('localWarning')+(attested(state.selected)?' '+t('localAttestedWarning'):'');
    $('send').textContent = t(localSelected ? 'localSend' : 'send');
    $('key').readOnly = connected; $('key').disabled = scanning; $('key').required = !connected;
    $('key').placeholder = t(connected ? 'connectedPlaceholder' : 'keyPlaceholder');
    $('load').textContent = t(scanning ? 'loading' : connected ? 'refresh' : 'connect');
    $('load').disabled = scanning || testing || Boolean(state.clientPending) || !local;
    $('disconnect').hidden = !connected && !scanning;
    $('state-label').textContent = t(scanning ? 'loading' : connected ? 'online' : 'offline');
    $('connection-state').classList.toggle('connected', connected);
    $('connection-message').textContent = !local ? t('localOnly') : t(state.connection);
    $('connection-message').classList.toggle('is-error', !local || state.connectError);
    $('base-url').textContent = local ? location.origin + '/v1' : '—';
    $('copy-base').disabled = !local;
    $('copy-base').setAttribute('aria-label', t('copy')+' · '+t('baseLabel'));
    $('current-model').textContent = state.selected || '—';
    $('copy-model').disabled = !state.selected;
    $('copy-model').setAttribute('aria-label', t('copy')+' · '+t(localSelected ? 'localModelLabel' : 'selectedModel'));
    $('catalog-count').hidden = !connected;
    $('catalog-count').textContent = String(mockModels().length);
    renderCandidates();
    renderCatalog();
    renderLocalModels();
    renderRuntime();
    renderClientKeys();
    renderProtocol();
    const sel = $('test-model');
    sel.replaceChildren();
    if (!usable.length) sel.append(opt('', t(connected ? 'noModels' : 'chooseLater')));
    else {
      if (!state.selected) sel.append(opt('',t('selectPrompt')));
      localGroups(sel);
    }
    sel.value = state.selected;
    sel.disabled = !usable.length || scanning || testing || managing;
    $('prompt').disabled = !state.selected || scanning || testing || managing;
    $('send').disabled = !state.selected || scanning || testing || managing;
    $('cancel').hidden = !testing;
    $('result-text').textContent = state.output || t(localSelected && state.result === 'idle' ? 'localIdle' : state.result);
    $('result-text').classList.toggle('is-error', state.resultError);
  }
  function forget() {
    state.scan?.abort(); state.test?.abort(); state.clientPending?.abort();
    Object.assign(state, { key: '', agents: [], localInferenceEnabled: false, localInferenceProviders: [], clientOriginsCount: null, candidateSearch:'', candidateCategory:'all', candidateStatus:'all', candidateVisible:8, runtime: null, limits: null, apiProtocol:'chat', responsesEnabled:false, modelRetrieveEnabled:false, responseStatus:'', responseReason:'', clientPoliciesAvailable:false, clientPolicyEnabled:false, clientModel: '', clientItems: null, clientIssued: null, clientReveal: false, clientPending: null, clientConfirm: null, clientNotice: '', clientNoticeError: false, selected: '', scan: null, test: null, connection: 'offlineNote', connectError: false, result: 'idle', resultError: false, output: '' });
    $('key').value = ''; $('prompt').value = ''; $('copy-feedback').textContent = ''; $('client-ttl').value='86400'; $('candidate-search').value=''; $('candidate-category').value='all'; $('candidate-status').value='all'; resetPolicyForm();
  }
  function problem(status, code) {
    if(code==='client_concurrency_limit')return 'clientConcurrencyLimit';
    if(code==='client_rate_limit')return 'clientRateLimit';
    if(code==='client_budget_exhausted')return 'clientBudgetExhausted';
    if(code==='invalid_policy')return 'invalidPolicy';
    if (code==='admin_required') return 'adminRequired';
    if (code==='key_not_found') return 'keyNotFound';
    if (code==='key_limit') return 'keyLimit';
    if (status === 401) return 'auth';
    if (status === 403) return 'forbidden';
    if (status === 408 || status === 504 || /timeout/i.test(code)) return 'timedOut';
    if (/empty|no_output|no_content/i.test(code)) return 'noOutput';
    if (status === 404) return 'missing';
    if (status === 429 || status === 503) return 'busy';
    if (status === 400 || status === 422) return 'badRequest';
    return 'failed';
  }
  class DisplayError extends Error {}
  async function request(path, key, signal, body, method = body ? 'POST' : 'GET') {
    if (!local) throw new DisplayError('localOnly');
    const options = { method, signal, credentials: 'omit', cache: 'no-store', redirect: 'error', mode:'same-origin',
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' } };
    if (body) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
    const r = await fetch(path, options);
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      const code = String(data?.error?.code || '');
      const management = path === '/api/clients' || path.startsWith('/api/clients/');
      if (management && code==='agent_unavailable') throw new DisplayError('clientModelUnavailable');
      if (management && r.status===404 && code!=='key_not_found') throw new DisplayError('clientFeatureUnavailable');
      throw new DisplayError(problem(r.status,code));
    }
    return data;
  }
  function validCatalog(data) {
    const validMode = data?.simulatedOnly === true && (data.localInferenceEnabled === false || data.localInferenceEnabled === undefined) ||
      data?.simulatedOnly === false && data.localInferenceEnabled === true;
    return validMode && Array.isArray(data.agents) && data.agents.every(a => a && typeof a.name === 'string' &&
      typeof a.id === 'string' && typeof a.simulated === 'boolean' && statuses.includes(a.status) && Array.isArray(a.models) &&
      a.models.every(m => m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.agentId === 'string' && typeof m.simulated === 'boolean'));
  }
  $('connect-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (state.scan || state.test || state.clientPending || !local) return;
    const key = state.key || $('key').value.trim();
    if (!key) { show('connection','emptyKey',true); render(); return; }
    const controller = new AbortController();
    state.scan = controller; show('connection',''); render();
    try {
      const data = await request('/api/status', key, controller.signal);
      if (state.scan !== controller) return;
      if (!validCatalog(data)) throw new DisplayError('protocol');
      const firstConnection = !state.key;
      state.key = key; $('key').value = ''; state.agents = data.agents;
      state.localInferenceEnabled = data.localInferenceEnabled === true;
      state.localInferenceProviders=state.localInferenceEnabled && Array.isArray(data.localInferenceProviders)?
        [...new Set(data.localInferenceProviders.filter(id=>typeof id==='string'&&localPolicyReasonById.has(id)))]:[];
      state.clientOriginsCount=originCount(data.clientOrigins);
      const oldProtocol=state.apiProtocol;
      state.responsesEnabled=data.apiCapabilities?.responses===true;
      state.modelRetrieveEnabled=data.apiCapabilities?.modelRetrieve===true;
      state.clientPoliciesAvailable=data.apiCapabilities?.clientPolicies===true;
      if(!state.clientPoliciesAvailable)resetPolicyForm();
      if (!state.responsesEnabled) state.apiProtocol='chat';
      if(oldProtocol!==state.apiProtocol)show('result','idle');
      state.runtime = validRuntime(data.runtime);
      state.limits = validLimits(data.limits);
      const previous = state.selected;
      if (!models().some(m => m.id === previous)) {
        const candidates=mockModels();
        state.selected = firstConnection ? (candidates.find(m=>m.id==='demo:echo') || candidates[0])?.id || '' : '';
      }
      if (state.selected !== previous) show('result','idle');
      show('connection',state.localInferenceEnabled ? 'localLoaded' : 'loaded');
    } catch (e) {
      if (state.scan !== controller) return;
      forget(); show('connection', e instanceof DisplayError ? e.message : 'network', true);
    } finally {
      if (state.scan === controller) state.scan = null;
      render();
    }
  });
  $('candidate-search').addEventListener('input',()=>{
    state.candidateSearch=$('candidate-search').value.slice(0,100);state.candidateVisible=8;renderCandidates();
  });
  $('candidate-category').addEventListener('change',()=>{
    state.candidateCategory=$('candidate-category').value;state.candidateVisible=8;renderCandidates();
  });
  $('candidate-status').addEventListener('change',()=>{
    state.candidateStatus=$('candidate-status').value;state.candidateVisible=8;renderCandidates();
  });
  $('candidate-reset').addEventListener('click',()=>{
    Object.assign(state,{candidateSearch:'',candidateCategory:'all',candidateStatus:'all',candidateVisible:8});renderCandidates();
    $('candidate-search').focus();
  });
  $('candidate-more').addEventListener('click',()=>{
    // After the last page, a compact view can be restored.
    state.candidateVisible=$('candidate-more').dataset.hasMore==='true'?state.candidateVisible+8:8;
    renderCandidates();
  });
  $('client-model').addEventListener('change',()=>{
    if (state.clientIssued || !clientAllowed()) return;
    const picked=$('client-model').value;
    state.clientModel=models().some(m=>m.id===picked)?picked:'';
    renderClientKeys();
  });
  $('client-policy-enabled').addEventListener('change',()=>{
    if(!clientAllowed()||!state.clientPoliciesAvailable||state.clientIssued)return;
    state.clientPolicyEnabled=$('client-policy-enabled').checked;
    renderClientKeys();
  });
  $('client-create-form').addEventListener('submit',event=>{
    event.preventDefault();
    if (!clientAllowed()) return;
    if (state.clientIssued) {clientNotice('clientClearBefore',true);renderClientKeys();return;}
    const modelId=state.clientModel,ttlSeconds=Number($('client-ttl').value);
    if (!models().some(m=>m.id===modelId)||![3600,86400,604800].includes(ttlSeconds)) {
      clientNotice('clientChooseFirst',true);renderClientKeys();return;
    }
    let policy;
    try {policy=formPolicy();}catch {clientNotice('invalidPolicy',true);renderClientKeys();return;}
    const body={modelId,ttlSeconds,...(policy===undefined?{}:{policy})};
    void manageClients('issue',{
      fetch:(key,signal)=>request('/api/clients',key,signal,body),
      apply:data=>{
        const client=parseClient(data?.client);
        if (!client || client.modelId!==modelId || typeof data?.key!=='string' || data.key.length<24 || data.key.length>512)
          throw new DisplayError('clientCreateUncertain');
        state.clientIssued={client,key:data.key};
        state.clientReveal=$('client-keys').open;
        if (state.clientItems!==null) state.clientItems=[client,...state.clientItems.filter(c=>c.id!==client.id)];
        clientNotice('clientCreatedOk');
      }
    });
  });
  $('client-list-load').addEventListener('click',()=>{
    if (!clientAllowed()) return;
    state.clientConfirm=null;
    void manageClients('list',{
      fetch:(key,signal)=>request('/api/clients',key,signal),
      apply:data=>{
        if (!Array.isArray(data?.clients)||data.clients.length>4096) throw new DisplayError('clientResponseInvalid');
        const clients=data.clients.map(parseClient);
        if (clients.some(c=>!c)||new Set(clients.map(c=>c.id)).size!==clients.length) throw new DisplayError('clientResponseInvalid');
        state.clientItems=clients;clientNotice('clientListOk');
      }
    });
  });
  $('client-hide-key').addEventListener('click',()=>{
    if (!state.clientIssued) return;
    state.clientReveal=!state.clientReveal; renderClientKeys();
  });
  $('client-clear-key').addEventListener('click',()=>{
    state.clientIssued=null;state.clientReveal=false;
    clientNotice('clientKeyCleared');renderClientKeys();$('client-model').focus();
  });
  $('client-keys').addEventListener('toggle',()=>{
    if (!$('client-keys').open && state.clientReveal) {state.clientReveal=false;renderClientKeys();}
  });
  for (const [buttonId,which] of [['client-copy-key','key'],['client-copy-model','model']]) {
    $(buttonId).addEventListener('click',async()=>{
      const issued=state.clientIssued;if(!issued)return;
      try {
        await navigator.clipboard.writeText(which==='key'?issued.key:issued.client.modelId);
        if(state.clientIssued!==issued)return;
        clientNotice(which==='key'?'clientKeyCopied':'copied');
      } catch { if(state.clientIssued!==issued)return;clientNotice('clientCopyFailed',true); }
      renderClientKeys();
    });
  }
  $('runtime-refresh').addEventListener('click', () => { if (state.key && !state.scan && !state.test) $('connect-form').requestSubmit(); });
  $('disconnect').addEventListener('click', () => { forget(); render(); $('key').focus(); });
  $('test-model').addEventListener('change', () => choose($('test-model').value));
  $('api-protocol').addEventListener('change',()=>{
    if(!state.key||state.scan||state.test||state.clientPending)return;
    const protocol=$('api-protocol').value;
    if(protocol!=='chat' && !(protocol==='responses'&&state.responsesEnabled))return;
    if(state.apiProtocol!==protocol){state.apiProtocol=protocol;show('result','idle');render();}
  });
  $('test-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!state.key || state.scan || state.test || state.clientPending || !models().some(m => m.id === state.selected)) return;
    const msg = $('prompt').value.trim();
    if (!msg) { show('result','emptyPrompt',true); render(); return; }
    const controller = new AbortController();
    const localSelected = isLocal(),protocol=state.apiProtocol;
    if(protocol==='responses'&&!state.responsesEnabled)return;
    state.test = controller; show('result',localSelected ? 'localProgress' : 'inProgress'); render();
    try {
      if(protocol==='responses'){
        const data=await request('/v1/responses',state.key,controller.signal,{model:state.selected,input:msg,store:false,stream:false});
        if(state.test!==controller)return;
        const reply=parseResponses(data);
        if(reply.status==='completed'&&!reply.text.trim())throw new DisplayError('noOutput');
        state.responseStatus=reply.status;
        state.responseReason=reply.reason;
        state.output=reply.text.trim()?reply.text:'';
        state.result=reply.status==='incomplete'&&!state.output?'responsesIncompleteNoText':'';
        state.resultError=false;
      }else{
        const data = await request('/v1/chat/completions', state.key, controller.signal,
          {model:state.selected, messages:[{role:'user',content:msg}], stream:false});
        if (state.test !== controller) return;
        const reply = data?.choices?.[0]?.message?.content;
        if (typeof reply !== 'string' || !reply.trim()) throw new DisplayError('noOutput');
        state.output = reply; state.result = '';
      }
    } catch (e) {
      if (state.test !== controller) return;
      const code = e instanceof DisplayError ? e.message : 'network';
      if (code === 'auth') { forget(); show('connection','auth',true); }
      show('result',localSelected && code === 'timedOut' ? 'localTimedOut' : localSelected && code === 'noOutput' ? 'localNoOutput' : code,true);
    } finally {
      if (state.test === controller) state.test = null;
      render();
    }
  });
  $('cancel').addEventListener('click', () => { const pending = state.test; state.test = null; pending?.abort(); show('result','cancelled'); render(); $('send').focus(); });
  for (const [buttonId, targetId] of [['copy-base','base-url'],['copy-model','current-model']]) {
    $(buttonId).addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($(targetId).textContent);
        $(buttonId).textContent = t('copied'); $('copy-feedback').textContent = t('copied');
        setTimeout(() => { $(buttonId).textContent = t('copy'); }, 1500);
      } catch { show('connection','noCopy',true); render(); }
    });
  }
  $('zh').addEventListener('click', () => setLanguage('zh'));
  $('en').addEventListener('click', () => setLanguage('en'));
  window.addEventListener('pagehide', () => { forget(); render(); });
  setLanguage(lang);
})();
