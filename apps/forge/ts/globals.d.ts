// Minimal runtime globals available in the Forge Node runtime (no @types/node dependency).
declare const process: { env: Record<string, string | undefined> };
declare const crypto: { randomUUID(): string };
declare const console: { log(...args: unknown[]): void };
