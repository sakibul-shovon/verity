/** Injected environment: time and ids, so pipeline code stays deterministic in tests. */
export interface Env {
  now(): string;
  uuid(): string;
}

export const systemEnv: Env = {
  now: () => new Date().toISOString(),
  uuid: () => crypto.randomUUID(),
};
