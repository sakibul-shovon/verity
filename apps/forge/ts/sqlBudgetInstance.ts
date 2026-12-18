import type { BucketCaps } from '@verity/llm';
import type { Env } from './env.js';
import { SqlBudget } from './sqlBudget.js';

export const sqlBudget = (env: Env, caps: BucketCaps): SqlBudget => new SqlBudget(env, caps);
