import { Queue } from '@forge/events';

/** Ingestion queue. One job per source; concurrency 1 per source avoids duplicate work (PLAN T10). */
const queue = new Queue({ key: 'ingest' });

export async function enqueue(refs: string[], tag: string): Promise<void> {
  for (let i = 0; i < refs.length; i += 50) {
    const part = refs.slice(i, i + 50);
    await queue.push(
      part.map((ref) => ({ body: { ref, tag }, concurrency: { key: ref, limit: 1 } })),
    );
  }
}
