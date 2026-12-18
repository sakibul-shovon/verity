import type { LlmCache } from '@verity/llm';
import { exec, select } from './sqlRepo.js';

export const sqlCache: LlmCache = {
  async get(key) {
    const [r] = await select('SELECT result_json FROM llm_cache WHERE cache_key = ?', [key]);
    return r ? String(r['result_json']) : null;
  },
  async set(key, value) {
    await exec(
      'INSERT INTO llm_cache (cache_key, result_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE result_json = ?',
      [key, value, value],
    );
  },
};
