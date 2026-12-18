import { BlockCollector, type Block } from './blocks.js';

/** Atlassian Document Format to blocks (Confluence v2 `atlas_doc_format`, Jira descriptions). */

export interface AdfNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

function inlineText(node: AdfNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return ' ';
  if (node.type === 'mention' || node.type === 'emoji') {
    const t = node.attrs?.['text'] ?? node.attrs?.['shortName'];
    return typeof t === 'string' ? t : '';
  }
  if (node.type === 'inlineCard') {
    const u = node.attrs?.['url'];
    return typeof u === 'string' ? u : '';
  }
  return (node.content ?? []).map(inlineText).join('');
}

function walk(node: AdfNode, c: BlockCollector): void {
  switch (node.type) {
    case 'heading': {
      const level = node.attrs?.['level'];
      c.heading(typeof level === 'number' ? level : 2, inlineText(node));
      return;
    }
    case 'paragraph':
    case 'codeBlock':
    case 'blockquote':
      c.push(inlineText(node));
      return;
    case 'tableRow': {
      c.push((node.content ?? []).map(inlineText).join(' | '));
      return;
    }
    default:
      for (const child of node.content ?? []) walk(child, c);
  }
}

export function adfToBlocks(doc: AdfNode): Block[] {
  const c = new BlockCollector();
  walk(doc, c);
  return c.blocks;
}

/** Flatten an ADF doc to plain text (Jira summary/description input to A2). */
export function adfToText(doc: AdfNode): string {
  return adfToBlocks(doc)
    .map((b) => b.text)
    .join('\n');
}
