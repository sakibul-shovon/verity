import { BlockCollector, type Block } from './blocks.js';

/**
 * Confluence storage format (XHTML subset) to blocks. A small tokenizer, not a full parser:
 * it only needs block boundaries, headings and text. Macros other than text-bearing ones are dropped.
 */

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => {
    if (g.startsWith('#x')) return String.fromCodePoint(parseInt(g.slice(2), 16));
    if (g.startsWith('#')) return String.fromCodePoint(parseInt(g.slice(1), 10));
    return ENTITIES[g.toLowerCase()] ?? m;
  });
}

const BLOCK_TAGS = new Set([
  'p',
  'li',
  'tr',
  'div',
  'pre',
  'blockquote',
  'ac:task-body',
  'ac:rich-text-body',
  'br',
]);
const DROP = [
  'ac:parameter',
  'ac:structured-macro[^>]*ac:name="(?:toc|children|include|excerpt-include)"[^>]*',
];

export function storageToBlocks(xhtml: string): Block[] {
  const c = new BlockCollector();
  let src = xhtml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t: string) => t);
  for (const d of DROP)
    src = src.replace(new RegExp(`<(${d})[^>]*>[\\s\\S]*?</${d.split('[')[0] ?? ''}>`, 'gi'), ' ');

  const tag = /<\/?([a-zA-Z][\w:-]*)[^>]*?>/g;
  let buf = '';
  let heading: { level: number; text: string } | null = null;
  let last = 0;
  const flush = (): void => {
    if (heading) {
      c.heading(heading.level, decodeEntities(heading.text));
      heading = null;
    } else {
      c.push(decodeEntities(buf));
    }
    buf = '';
  };

  for (let m = tag.exec(src); m !== null; m = tag.exec(src)) {
    const text = src.slice(last, m.index);
    last = m.index + m[0].length;
    if (heading) heading.text += text;
    else buf += text;
    const name = (m[1] ?? '').toLowerCase();
    const closing = m[0].startsWith('</');
    const level = /^h([1-6])$/.exec(name)?.[1];
    if (level !== undefined) {
      if (!closing) {
        flush();
        heading = { level: Number(level), text: '' };
      } else flush();
    } else if (BLOCK_TAGS.has(name)) flush();
    else if (name === 'td' || name === 'th') buf += closing ? ' | ' : ' ';
  }
  const tail = src.slice(last);
  if (heading) heading.text += tail;
  else buf += tail;
  flush();
  return c.blocks;
}
