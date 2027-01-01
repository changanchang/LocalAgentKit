import type { RuntimeConfig } from './config.ts';
import type { AgentAdapter } from './core/index.ts';

/** Explicit, reviewed factories only. No runtime loading of arbitrary modules,
 * binaries or URLs. Construction does not contact any daemon. */
export async function createConfiguredLocalAdapters(config:RuntimeConfig):Promise<AgentAdapter[]> {
  const out:AgentAdapter[]=[];
  const limits={idleTimeoutMs:config.idleTimeoutMs,totalTimeoutMs:config.totalTimeoutMs,maxRequestBytes:config.maxBodyBytes};
  if(config.providers.ollamaLocal)out.push((await import('./core/ollama-local.ts')).createOllamaLocalAdapter(limits));
  if(config.providers.llamacppLocal)out.push((await import('./core/llamacpp-local.ts')).createLlamaCppLocalAdapter({...limits,...config.providers.llamacppLocal}));
  // The MLX factory is registered only after its separately reviewed protocol implementation.
  if(config.providers.mlxLocal)out.push((await import('./core/mlx-local.ts')).createMlxLocalAdapter({...limits,...config.providers.mlxLocal}));
  return out;
}
