import { describe, expect, it } from 'vitest';
import { adfToBlocks, adfToText } from '../src/convert/adf.js';
import { storageToBlocks } from '../src/convert/storage.js';

const STORAGE = `
<h1>Payments API</h1>
<p>Overview of the service.</p>
<h2>Limits</h2>
<p>The Payments API rate limit is <strong>100</strong> requests per minute &amp; no more.</p>
<ul><li>Timeout: 30&nbsp;seconds</li></ul>
<h2>Ownership</h2>
<table><tr><th>Team</th><td>Atlas</td></tr></table>
<h2>Limits</h2>
<p>Second Limits section.</p>
<ac:structured-macro ac:name="toc"><ac:parameter ac:name="x">y</ac:parameter></ac:structured-macro>
`;

describe('storage format conversion', () => {
  const blocks = storageToBlocks(STORAGE);

  it('splits into blocks with heading paths', () => {
    const rate = blocks.find((b) => b.text.includes('rate limit'));
    expect(rate?.headingPath).toEqual(['Payments API', 'Limits']);
    expect(rate?.text).toBe('The Payments API rate limit is 100 requests per minute & no more.');
  });

  it('decodes entities and keeps list items as separate blocks', () => {
    expect(blocks.some((b) => b.text === 'Timeout: 30 seconds')).toBe(true);
  });

  it('renders table rows as one block', () => {
    expect(blocks.some((b) => b.text.startsWith('Team |'))).toBe(true);
  });

  it('gives stable, unique ids even when a heading repeats', () => {
    const ids = blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(storageToBlocks(STORAGE).map((b) => b.id)).toEqual(ids);
  });

  it('drops toc macros and never emits empty blocks', () => {
    expect(blocks.every((b) => b.text.trim() !== '')).toBe(true);
    expect(blocks.some((b) => b.text.includes('y'))).toBe(true);
  });
});

describe('ADF conversion', () => {
  const doc = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Raise limit' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Raise the rate limit to ' },
          { type: 'text', text: '500 rpm', marks: [] },
          { type: 'text', text: '.' },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Update docs' }] }],
          },
        ],
      },
    ],
  };

  it('keeps headings as paths and joins inline text', () => {
    const blocks = adfToBlocks(doc);
    expect(blocks[0]).toMatchObject({
      headingPath: ['Raise limit'],
      text: 'Raise the rate limit to 500 rpm.',
    });
    expect(blocks[1]?.text).toBe('Update docs');
  });

  it('flattens to plain text', () => {
    expect(adfToText(doc)).toBe('Raise the rate limit to 500 rpm.\nUpdate docs');
  });

  it('survives empty or malformed documents', () => {
    expect(adfToBlocks({})).toEqual([]);
    expect(adfToText({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe('');
  });
});

describe('ADF inline nodes', () => {
  it('renders mentions, emoji, links and hard breaks as text', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'mention', attrs: { text: '@Atlas' } },
            { type: 'text', text: ' owns ' },
            { type: 'emoji', attrs: { shortName: ':rocket:' } },
            { type: 'hardBreak' },
            { type: 'inlineCard', attrs: { url: 'https://example.test/x' } },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Team' }] }],
                },
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Atlas' }] }],
                },
              ],
            },
          ],
        },
      ],
    };
    const blocks = adfToBlocks(doc);
    expect(blocks[0]?.text).toBe('@Atlas owns :rocket: https://example.test/x');
    expect(blocks[1]?.text).toBe('Team | Atlas');
  });
});
