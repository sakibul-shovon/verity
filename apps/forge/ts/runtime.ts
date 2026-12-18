import { DEFAULT_CAPS, type LlmDeps } from '@verity/llm';
import { forgeClient } from '@verity/llm/forge';
import { systemEnv } from './env.js';
import type { PipelineDeps } from './pipeline.js';
import { forgeSources } from './forgeSources.js';
import { kvsSettings, llmOff, type Settings } from './settings.js';
import { sqlBudget } from './sqlBudgetInstance.js';
import { sqlCache } from './sqlCache.js';
import { sqlRepo } from './sqlRepo.js';

/** Production wiring: Forge SQL, Forge LLMs, Forge APIs. Created per invocation (stateless). */
export async function buildDeps(settingsOverride?: Settings): Promise<PipelineDeps> {
  const settings = settingsOverride ?? (await kvsSettings.load());
  const llm: LlmDeps = {
    client: forgeClient,
    budget: sqlBudget(systemEnv, DEFAULT_CAPS),
    cache: sqlCache,
    disabled: () => llmOff(settings),
  };
  return { repo: sqlRepo, sources: forgeSources, llm, settings, env: systemEnv };
}
