import { sha256Hex } from '@verity/core';

/** Result cache keyed by content hash, so unchanged blocks never cost another call. PLAN §24. */

export interface LlmCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export const cacheKey = (
  tool: string,
  model: string,
  promptVersion: string,
  text: string,
): string => sha256Hex(`${tool}\n${model}\n${promptVersion}\n${text}`);

export class MemoryCache implements LlmCache {
  private readonly m = new Map<string, string>();
  get(key: string): Promise<string | null> {
    return Promise.resolve(this.m.get(key) ?? null);
  }
  set(key: string, value: string): Promise<void> {
    this.m.set(key, value);
    return Promise.resolve();
  }
  get size(): number {
    return this.m.size;
  }
}
