// G0-15: does the Forge bundler accept TypeScript source files?
interface Pair { a: number; b: number }
export const addPair = (p: Pair): number => p.a + p.b;
