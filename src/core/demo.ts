import { setTimeout as sleep } from 'node:timers/promises';
import { RegistryError } from './errors.ts';
import type { AgentAdapter, AgentDiscovery, AgentModel, GenerationInput, GenerationResult } from './types.ts';

interface Scenario {
  localId: string;
  name: string;
  multiplier: number | null;
  kind: 'echo' | 'empty' | 'delay';
}

function demo(id: string, title: string, scenarios: readonly Scenario[]): AgentAdapter {
  function describe(): AgentModel[] {
    return scenarios.map(row => ({
      id: id + ':' + row.localId, name: row.name, agentId: id, simulated: true, multiplier: row.multiplier,
    }));
  }
  return {
    id, simulated: true,
    async discover(signal?: AbortSignal): Promise<AgentDiscovery> {
      signal?.throwIfAborted();
      return {
        id, name: title, status: 'ready', simulated: true, models: describe(),
        membership: null, grantedCredits: null,
      };
    },
    async *generate(input: GenerationInput, signal: AbortSignal): AsyncIterable<string, GenerationResult | void> {
      signal.throwIfAborted();
      const row = scenarios.find(option => id + ':' + option.localId === input.model.id);
      if (!row || input.model.agentId !== id || input.model.simulated !== true) throw new RegistryError('model_not_found');
      if (row.kind === 'empty') return;
      // A fixture waits silently before the first chunk to exercise buffered
      // CLIs and timeout handling. No real model is ever selected.
      const interval = row.kind === 'delay' ? 2000 : 12;
      const last = input.messages.findLast(message => message.role === 'user')?.content ?? '';
      const chunks = ['[Demo: ' + id + '] ', 'Echo: ', Array.from(last).slice(0, 240).join('') || '…'];
      for (const chunk of chunks) {
        await sleep(interval, undefined, { signal });
        signal.throwIfAborted();
        yield chunk;
      }
    },
  };
}

/** Repeatable, offline fixtures; never scan PATH, read files or spawn a CLI. */
export function createDemoAdapters(): AgentAdapter[] {
  return [
    demo('demo', 'Demo Agent', [
      { localId: 'echo', name: 'Echo', multiplier: 0, kind: 'echo' },
      { localId: 'empty', name: 'Diagnostics · Empty', multiplier: null, kind: 'empty' },
      { localId: 'delay', name: 'Diagnostics · Delay', multiplier: null, kind: 'delay' },
    ]),
    demo('studio', 'Studio Simulator', [
      { localId: 'echo', name: 'Echo', multiplier: null, kind: 'echo' },
    ]),
  ];
}
