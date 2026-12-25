import { lightPatterns, patternLabel } from '~/content/lights';
import { checks } from '~/content/checks';
import { blockText } from '~/markdown/write';
import { plain } from '~/markdown/inline';
import type { Block, Inline } from '~/markdown/types';

/**
 * 1 findable line of an article: a paragraph, a step, or a table row.
 * Keys are short because the whole index travels to the browser.
 */
export type SearchRecord = {
  /** Anchor on the page. */
  i: string;
  /** p paragraph, s step, r table row, h heading alone, c code, f figure. */
  k: 'p' | 's' | 'r' | 'h' | 'c' | 'f';
  /** The heading this line sits under. */
  h?: string;
  /** Text, with table cells split by tabs. */
  t: string;
  /** Step number. */
  n?: number;
  /** Column names, for a table row. */
  c?: string;
};

const cells = (row: Inline[][]) => row.map(plain).join('\t');

export function buildRecords(blocks: Block[]): SearchRecord[] {
  const out: SearchRecord[] = [];
  let heading: string | undefined;
  let headingUsed = true;
  let pending: SearchRecord | undefined;

  const add = (record: SearchRecord) => {
    if (!record.t.trim()) return;
    out.push(heading ? { ...record, h: heading } : record);
    headingUsed = true;
  };
  const closeHeading = () => {
    if (!headingUsed && pending) out.push(pending);
  };

  const visit = (list: Block[]) => {
    for (const block of list) {
      switch (block.type) {
        case 'heading':
          closeHeading();
          heading = plain(block.c);
          headingUsed = false;
          pending = { i: block.id, k: 'h', t: heading, h: heading };
          break;
        case 'para':
          add({ i: block.id, k: 'p', t: plain(block.c) });
          break;
        case 'list':
          add({ i: block.id, k: 'p', t: block.items.map((item) => item.map(blockText).join(' ')).join(' · ') });
          break;
        case 'steps':
          block.items.forEach((step, index) =>
            add({
              i: step.id,
              k: 's',
              n: index + 1,
              t: step.blocks.map(blockText).join(' ')
            })
          );
          break;
        case 'table':
          for (const row of block.rows)
            add({ i: row.id, k: 'r', c: cells(block.head), t: cells(row.cells) });
          break;
        case 'lights':
          for (const pattern of lightPatterns)
            add({
              i: `light-${pattern.id}`,
              k: 'r',
              c: 'Light\tWhat it means\tWhat to do',
              t: `${patternLabel(pattern)} light\t${pattern.meaning}\t${pattern.action}`
            });
          break;
        case 'check': {
          const check = checks[block.name];
          if (check) add({ i: block.id, k: 'p', t: `${check.title} ${check.intro}` });
          break;
        }
        case 'note':
          if (block.title && !block.blocks.length)
            add({ i: block.id, k: 'p', t: block.title });
          visit(block.blocks);
          break;
        case 'details': {
          const [first] = block.blocks;
          if (first?.type === 'para') {
            add({ i: first.id, k: 'p', t: `${block.title} ${plain(first.c)}` });
            visit(block.blocks.slice(1));
          } else {
            add({ i: block.id, k: 'p', t: block.title });
            visit(block.blocks);
          }
          break;
        }
        case 'tabs':
          for (const item of block.items) visit(item.blocks);
          break;
        case 'code':
          add({ i: block.id, k: 'c', t: block.v.slice(0, 240) });
          break;
        case 'endpoint':
          add({ i: block.id, k: 'c', t: `${block.method} ${block.path}` });
          break;
      }
    }
  };
  visit(blocks);
  closeHeading();
  return out;
}
