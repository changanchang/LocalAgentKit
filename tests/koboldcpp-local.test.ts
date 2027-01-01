import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentRegistry } from '../src/core/registry.ts';
import { RegistryError } from '../src/core/errors.ts';
import { createDiscoveryAdapters } from '../src/core/providers.ts';
import type { AgentAdapter } from '../src/core/types.ts';

const id = 'koboldcpp';
const modelId = 'koboldcpp:koboldcpp/story-model';
const unavailable = (error: unknown) => error instanceof RegistryError && error.code === 'agent_unavailable';

test('KoboldCpp discovery is PATH-only and never publishes even a caller-selected model', async () => {
  const candidate = createDiscoveryAdapters({ path: null }).find(row => row.id === id);
  assert.ok(candidate);
  const registry = new AgentRegistry([candidate]);
  const [row] = await registry.discover();
  assert.equal(row?.category, 'local-runtime');
  assert.equal(row.policy?.state, 'blocked');
  assert.equal(row.capabilities?.discovery, 'path-only');
  assert.equal(row.capabilities?.generation, false);
  assert.deepEqual(row.models, []);
  await assert.rejects(registry.resolve(modelId), unavailable);
});

test('a KoboldCpp-shaped adapter cannot grant itself a local route or even run discovery', async () => {
  let requests = 0;
  const adapter: AgentAdapter = {
    id, simulated: false,
    async discover() { requests++; throw new Error('no daemon request is allowed'); },
    async *generate() { requests++; throw new Error('no prompt is allowed'); },
  };
  assert.throws(() => new AgentRegistry([adapter], { localInferenceAdapters: [adapter] }), TypeError);
  const registry = new AgentRegistry([adapter]);
  await registry.discover();
  await assert.rejects(registry.resolve(modelId), unavailable);
  assert.equal(requests, 0);
});
