# Phase 4 / 第四阶段：扩展候选与接口

Development checkpoint 0.4 (unpublished), superseded by 0.5.

- Catalog now discovers 23 official executable candidates on PATH without running them. Detection does not imply sign-in, account rights, pricing, executable trust or permission to run.
- Ollama verified cloud-disabled mode; optional llama.cpp direct single-model daemon and experimental MLX-LM server v2 are operator-attested, not independently proven offline. All three default off. Fixed loopback ports, distinct exact IDs, synthetic transport and multi-runtime HTTP tests.
- Evidence matrix records official references, commercial terms, authorization/implementation obstacles. LM Studio, KoboldCpp and all membership-account CLI inference remain blocked. No token scraping, client reverse engineering, unsupported API impersonation, or alternate-account fallback.
- GET exact model lookup; plain-text stateless OpenAI Responses endpoint with named SSE events, no storage/stateful retrieval/tools. Official OpenAI JS SDK synthetic smoke and LangChain plain-text compatibility independently verified, not full upstream application parity.
- Chinese/English dashboard categorization, filters, explicit real-runtime test actions, exact-source model selection. Synthetic browser tests at 320/390/768/1280px.
- Real provider daemons, paid subscriptions and remote CI not exercised. User-controlled daemons require separate manual acceptance.

See [provider matrix](provider-matrix.md), [llama.cpp](evidence-llamacpp.md), [MLX-LM](evidence-mlx.md), [LM Studio](evidence-lmstudio.md), [KoboldCpp](evidence-koboldcpp.md).
