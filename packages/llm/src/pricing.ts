/**
 * Forge LLM prices in micro-USD per token (= USD per million tokens). Source: Forge LLM pricing page,
 * read 2026-12-18. Update when Atlassian changes prices.
 */
export const PRICE_MICROS_PER_TOKEN: Readonly<Record<string, { input: number; output: number }>> = {
  'claude-haiku-5-5': { input: 0.5, output: 2.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
};

const FALLBACK = { input: 5, output: 25 }; // unknown model: assume the most expensive

/** Crude but conservative: about 3.5 characters per token. Reservations only need to be an upper bound. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3.5);

export function costMicros(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICE_MICROS_PER_TOKEN[model] ?? FALLBACK;
  return Math.ceil(inputTokens * p.input + outputTokens * p.output);
}
