/** Shared block model for source conversion. PLAN §9.2 step 4, FR-2. */

export interface Block {
  /** Stable id: slug of the heading path plus an ordinal within that heading. */
  id: string;
  headingPath: string[];
  text: string;
}

export const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Collects blocks, tracking the heading stack and per-heading ordinals. */
export class BlockCollector {
  private readonly stack: { level: number; title: string }[] = [];
  private readonly counters = new Map<string, number>();
  readonly blocks: Block[] = [];

  heading(level: number, title: string): void {
    while (this.stack.length > 0 && (this.stack[this.stack.length - 1]?.level ?? 0) >= level)
      this.stack.pop();
    this.stack.push({ level, title: title.trim() });
  }

  push(text: string): void {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t === '') return;
    const path = this.stack.map((h) => h.title);
    const key = path.map(slug).join('/') || 'root';
    const n = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, n);
    this.blocks.push({ id: `${key}#${String(n)}`, headingPath: path, text: t });
  }
}
