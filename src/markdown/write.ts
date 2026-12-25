import { createSlugger, headingSlug, stepSlug } from './ids';
import { plain, writeInline } from './inline';
import type { Block, Figure } from './types';

const indent = (text: string, by: string) =>
  text
    .split('\n')
    .map((line, index) => (index && line ? by + line : line))
    .join('\n');

const quote = (value: string) => value.replace(/[\\"]/g, '\\$&');
const bracket = (value: string) =>
  value.replace(/[\\\]]/g, '\\$&').replaceAll('\n', ' ');

/** A line of text that would read as a heading, list, or fence is escaped. */
const guard = (text: string) =>
  text
    .split('\n')
    .map((line) =>
      line
        .replace(/^(\s*)([#\-+|]|:::|==|@(?=\d))/, '$1\\$2')
        .replace(/^(\s*\d+)([.)]\s)/, '$1\\$2')
    )
    .join('\n');

/** Turns blocks back into Markdown. Parsing the result gives the same blocks. */
export function writeMarkdown(blocks: Block[]): string {
  // An id is written only when it differs from the one the words would give,
  // so a renamed step keeps its old link.
  const auto = createSlugger();
  const idFor = (id: string, slug: string) =>
    id && id !== auto(slug) ? `#${id}` : '';

  const figure = (block: Figure) =>
    [
      `![${bracket(block.alt)}](${block.src}${block.caption ? ` "${quote(block.caption)}"` : ''})`,
      ...block.callouts.map(
        (callout) =>
          `@${callout.n} ${callout.at ? callout.at.map((value) => Number(value.toFixed(1))).join(',') : callout.part} ${callout.label}`
      )
    ].join('\n');

  const write = (block: Block): string => {
    switch (block.type) {
      case 'heading': {
        const id = idFor(block.id, headingSlug(block.c));
        return `${'#'.repeat(block.level)} ${writeInline(block.c)}${id ? ` {${id}}` : ''}`;
      }
      case 'para':
        return guard(writeInline(block.c));
      case 'list':
        return block.items
          .map((item, index) => {
            const mark = block.ordered ? `${index + 1}. ` : '- ';
            return mark + indent(join(item, '\n'), ' '.repeat(mark.length));
          })
          .join('\n');
      case 'steps':
        return [
          ':::steps',
          ...(block.figure ? [figure(block.figure), ''] : []),
          ...block.items.map((step, index) => {
            const mark = `${index + 1}. `;
            const extra = [
              idFor(step.id, stepSlug(step)),
              step.parts.length ? `parts=${step.parts.join(',')}` : ''
            ]
              .filter(Boolean)
              .join(' ');
            const [first, ...rest] = step.blocks;
            const head = first ? write(first) : '';
            return (
              mark +
              head +
              (extra ? ` {${extra}}` : '') +
              (rest.length
                ? `\n\n   ${indent(join(rest, '\n\n'), '   ')}`
                : '')
            );
          }),
          ':::'
        ].join('\n');
      case 'figure':
        return figure(block);
      case 'note':
        return `:::${block.kind}${block.title ? ` ${block.title}` : ''}\n${join(block.blocks)}\n:::`;
      case 'details':
        return `:::details ${block.title}\n${join(block.blocks)}\n:::`;
      case 'tabs':
        return `:::tabs\n${block.items.map((item) => `== ${item.label}\n${join(item.blocks)}`).join('\n\n')}\n:::`;
      case 'table':
        return [
          `| ${block.head.map(writeInline).join(' | ')} |`,
          `|${block.head.map(() => ' --- |').join('')}`,
          ...block.rows.map(
            (row) => `| ${row.cells.map(writeInline).join(' | ')} |`
          )
        ].join('\n');
      case 'code':
        return `\`\`\`${[block.lang, block.title].filter(Boolean).join(' ')}\n${block.v}\n\`\`\``;
      case 'samples':
        return `:::samples${block.title ? ` ${block.title}` : ''}\n${block.items.map((item) => `\`\`\`${item.lang}\n${item.v}\n\`\`\``).join('\n\n')}\n:::`;
      case 'endpoint':
        return `:::endpoint ${block.method} ${block.path}`;
      case 'lights':
        return ':::lights';
      case 'check':
        return `:::check ${block.name}`;
    }
  };
  const join = (list: Block[], gap = '\n\n') => list.map(write).join(gap);
  return `${join(blocks)}\n`;
}

/** Plain text of everything a reader would see in these blocks. */
export function blockText(block: Block): string {
  switch (block.type) {
    case 'heading':
    case 'para':
      return plain(block.c);
    case 'list':
      return block.items.map((item) => item.map(blockText).join(' ')).join(' ');
    case 'steps':
      return block.items
        .map((item) => item.blocks.map(blockText).join(' '))
        .join(' ');
    case 'figure':
      return [block.caption, ...block.callouts.map((callout) => callout.label)]
        .filter(Boolean)
        .join(' ');
    case 'note':
    case 'details':
      return [block.title, ...block.blocks.map(blockText)]
        .filter(Boolean)
        .join(' ');
    case 'tabs':
      return block.items
        .map((item) => `${item.label} ${item.blocks.map(blockText).join(' ')}`)
        .join(' ');
    case 'table':
      return [block.head, ...block.rows.map((row) => row.cells)]
        .map((cells) => cells.map(plain).join(' '))
        .join(' ');
    case 'code':
      return block.v;
    case 'samples':
      return block.items.map((item) => item.v).join('\n');
    case 'endpoint':
      return `${block.method} ${block.path}`;
    default:
      return '';
  }
}
