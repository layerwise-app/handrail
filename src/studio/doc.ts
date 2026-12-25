import type { Block, Callout, Figure, Inline, SampleLanguage } from '~/markdown/types';
import { merge } from '~/markdown/inline';

/**
 * The editor's document and ours. The editor works on ProseMirror JSON; pages
 * and storage work on blocks. Both directions keep every word.
 */
export type Mark = { type: string; attrs?: Record<string, unknown> };
export type Node = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
  marks?: Mark[];
  text?: string;
};

export function toDoc(blocks: Block[]): Node {
  const content = blocks.map(blockToNode);
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

const inside = (blocks: Block[]): Node[] =>
  blocks.length ? blocks.map(blockToNode) : [{ type: 'paragraph' }];

function blockToNode(block: Block): Node {
  switch (block.type) {
    case 'heading':
      return {
        type: 'heading',
        attrs: { level: block.level, id: block.id },
        content: inlineToNodes(block.c)
      };
    case 'para':
      return { type: 'paragraph', content: inlineToNodes(block.c) };
    case 'list':
      return {
        type: block.ordered ? 'orderedList' : 'bulletList',
        content: block.items.map((item) => ({
          type: 'listItem',
          content:
            item[0]?.type === 'para' ? inside(item) : [{ type: 'paragraph' }, ...item.map(blockToNode)]
        }))
      };
    case 'steps':
      return {
        type: 'steps',
        content: [
          ...(block.figure ? [figureToNode(block.figure)] : []),
          ...(block.items.length
            ? block.items.map((step) => ({
                type: 'step',
                attrs: { id: step.id, parts: step.parts },
                content: inside(step.blocks)
              }))
            : [{ type: 'step', content: [{ type: 'paragraph' }] }])
        ]
      };
    case 'figure':
      return figureToNode(block);
    case 'note':
      return {
        type: 'note',
        attrs: { kind: block.kind, title: block.title ?? '' },
        content: inside(block.blocks)
      };
    case 'details':
      return {
        type: 'details',
        attrs: { title: block.title },
        content: inside(block.blocks)
      };
    case 'tabs':
      return {
        type: 'tabs',
        content: block.items.map((item) => ({
          type: 'tab',
          attrs: { label: item.label },
          content: inside(item.blocks)
        }))
      };
    case 'table': {
      const row = (cells: Inline[][], type: string): Node => ({
        type: 'tableRow',
        content: cells.map((cell) => ({
          type,
          content: [{ type: 'paragraph', content: inlineToNodes(cell) }]
        }))
      });
      return {
        type: 'table',
        content: [
          row(block.head, 'tableHeader'),
          ...block.rows.map((item) => row(item.cells, 'tableCell'))
        ]
      };
    }
    case 'code':
      return {
        type: 'codeBlock',
        attrs: { language: block.lang, title: block.title ?? '' },
        content: block.v ? [{ type: 'text', text: block.v }] : []
      };
    case 'samples':
      return { type: 'samples', attrs: { title: block.title ?? '', items: block.items } };
    case 'endpoint':
      return { type: 'endpoint', attrs: { method: block.method, path: block.path } };
    case 'lights':
      return { type: 'lights' };
    case 'check':
      return { type: 'check', attrs: { name: block.name } };
  }
}

const figureToNode = (figure: Figure): Node => ({
  type: 'figure',
  attrs: {
    src: figure.src,
    alt: figure.alt,
    caption: figure.caption ?? '',
    callouts: figure.callouts
  }
});

function inlineToNodes(nodes: Inline[], marks: Mark[] = []): Node[] {
  return nodes.flatMap((node): Node[] => {
    const marked = marks.length ? { marks } : {};
    switch (node.t) {
      case 'text':
        return node.v ? [{ type: 'text', text: node.v, ...marked }] : [];
      case 'br':
        return [{ type: 'hardBreak' }];
      case 'code':
        return [{ type: 'text', text: node.v, marks: [...marks, { type: 'code' }] }];
      case 'strong':
        return inlineToNodes(node.c, [...marks, { type: 'bold' }]);
      case 'em':
        return inlineToNodes(node.c, [...marks, { type: 'italic' }]);
      case 'link':
        return inlineToNodes(node.c, [...marks, { type: 'link', attrs: { href: node.href } }]);
    }
  });
}

/** Reads the editor's document back into blocks. */
export function fromDoc(doc: Node): Block[] {
  const seen = new Set<string>();
  // Splitting a step or heading copies its id. The first one keeps it.
  const ownId = (value: unknown) => {
    const id = typeof value === 'string' ? value : '';
    if (!id || seen.has(id)) return '';
    seen.add(id);
    return id;
  };

  const all = (nodes: Node[] = []): Block[] => nodes.flatMap(one);
  const one = (node: Node): Block[] => {
    const attrs = node.attrs ?? {};
    const string = (name: string) => String(attrs[name] ?? '').replace(/\s+/g, ' ').trim();
    switch (node.type) {
      case 'heading': {
        const c = nodesToInline(node.content);
        return c.length
          ? [{ type: 'heading', id: ownId(attrs.id), level: attrs.level === 3 ? 3 : 2, c }]
          : [];
      }
      case 'paragraph': {
        const c = nodesToInline(node.content);
        return c.length ? [{ type: 'para', id: '', c }] : [];
      }
      case 'bulletList':
      case 'orderedList': {
        const items = (node.content ?? []).map((item) => all(item.content)).filter((item) => item.length);
        return items.length
          ? [{ type: 'list', id: '', ordered: node.type === 'orderedList', items }]
          : [];
      }
      case 'steps': {
        const figure = all(node.content?.filter((child) => child.type === 'figure'))[0];
        const items = (node.content ?? [])
          .filter((child) => child.type === 'step')
          .map((child) => ({
            id: ownId(child.attrs?.id),
            parts: (child.attrs?.parts as number[] | undefined) ?? [],
            blocks: all(child.content)
          }))
          .filter((step) => step.blocks.length);
        if (!items.length) return figure ? [figure] : [];
        return [
          { type: 'steps', id: '', ...(figure?.type === 'figure' ? { figure } : {}), items }
        ];
      }
      case 'figure':
        return attrs.src
          ? [
              {
                type: 'figure',
                id: '',
                src: String(attrs.src),
                alt: string('alt'),
                ...(string('caption') ? { caption: string('caption') } : {}),
                callouts: ((attrs.callouts as Callout[] | undefined) ?? []).map((callout) => ({
                  ...callout,
                  label: callout.label.replace(/\s+/g, ' ').trim() || `Part ${callout.n}`
                }))
              }
            ]
          : [];
      case 'note': {
        const blocks = all(node.content);
        if (!blocks.length && !string('title')) return [];
        const kind = attrs.kind === 'warning' || attrs.kind === 'side' ? attrs.kind : 'note';
        return [
          { type: 'note', id: '', kind, ...(string('title') ? { title: string('title') } : {}), blocks }
        ];
      }
      case 'details':
        return [
          { type: 'details', id: '', title: string('title') || 'More', blocks: all(node.content) }
        ];
      case 'tabs':
        return [
          {
            type: 'tabs',
            id: '',
            items: (node.content ?? []).map((tab, i) => ({
              id: '',
              label: String(tab.attrs?.label ?? '').trim() || `Tab ${i + 1}`,
              blocks: all(tab.content)
            }))
          }
        ];
      case 'table': {
        const rows = (node.content ?? []).map((row) =>
          (row.content ?? []).map((cell) =>
            merge(
              (cell.content ?? []).flatMap((child, i) => [
                ...(i ? [{ t: 'text', v: ' ' } as const] : []),
                ...nodesToInline(child.content)
              ])
            )
          )
        );
        const [head = [], ...body] = rows;
        return [
          { type: 'table', id: '', head, rows: body.map((cells) => ({ id: '', cells })) }
        ];
      }
      case 'codeBlock':
        return [
          {
            type: 'code',
            id: '',
            lang: string('language').replaceAll(' ', '') || 'text',
            ...(string('title') ? { title: string('title') } : {}),
            v: (node.content ?? []).map((child) => child.text ?? '').join('')
          }
        ];
      case 'samples':
        return [
          {
            type: 'samples',
            id: '',
            ...(string('title') ? { title: string('title') } : {}),
            items: ((attrs.items as { lang: SampleLanguage; v: string }[]) ?? []).filter(
              (item) => item.v.trim()
            )
          }
        ];
      case 'endpoint':
        return [
          {
            type: 'endpoint',
            id: '',
            method: string('method') || 'GET',
            path: string('path').replaceAll(' ', '') || '/'
          }
        ];
      case 'lights':
        return [{ type: 'lights', id: '' }];
      case 'check':
        return attrs.name ? [{ type: 'check', id: '', name: string('name') }] : [];
      default:
        return all(node.content);
    }
  };
  return all(doc.content);
}

const markOrder = ['link', 'bold', 'italic'];

function nodesToInline(nodes: Node[] = []): Inline[] {
  const read = (list: { node: Node; marks: Mark[] }[]): Inline[] => {
    const out: Inline[] = [];
    for (let i = 0; i < list.length; ) {
      const { node, marks } = list[i]!;
      if (!marks.length) {
        const isCode = node.marks?.some((mark) => mark.type === 'code');
        if (node.type === 'hardBreak') out.push({ t: 'br' });
        else if (isCode) out.push({ t: 'code', v: node.text ?? '' });
        else out.push({ t: 'text', v: node.text ?? '' });
        i++;
        continue;
      }
      // Everything next to it with the same outer mark goes inside 1 node.
      const outer = marks[0]!;
      let end = i;
      while (end < list.length && list[end]!.marks.some((mark) => isSame(mark, outer))) end++;
      const c = read(
        list.slice(i, end).map((item) => ({
          node: item.node,
          marks: item.marks.filter((mark) => !isSame(mark, outer))
        }))
      );
      if (outer.type === 'link') out.push({ t: 'link', href: String(outer.attrs?.href), c });
      else out.push(...hugWords(outer.type === 'bold' ? 'strong' : 'em', c));
      i = end;
    }
    return merge(out);
  };
  const trimmed = read(
    nodes.map((node) => ({
      node,
      marks: (node.marks ?? [])
        .filter((mark) => markOrder.includes(mark.type))
        .sort((a, b) => markOrder.indexOf(a.type) - markOrder.indexOf(b.type))
    }))
  );
  // Breaks and spaces at the end of a line say nothing.
  while (trimmed.at(-1)?.t === 'br') trimmed.pop();
  const last = trimmed.at(-1);
  if (last?.t === 'text') {
    last.v = last.v.trimEnd();
    if (!last.v) trimmed.pop();
  }
  const first = trimmed[0];
  if (first?.t === 'text') {
    first.v = first.v.trimStart();
    if (!first.v) trimmed.shift();
  }
  return trimmed;
}

const isSame = (a: Mark, b: Mark) => a.type === b.type && a.attrs?.href === b.attrs?.href;

/** Moves spaces out of bold and italic: `**this** ` reads back, `**this **` doesn't. */
function hugWords(t: 'strong' | 'em', c: Inline[]): Inline[] {
  const first = c[0];
  const last = c.at(-1);
  let before = '';
  let after = '';
  if (first?.t === 'text') {
    before = /^\s*/.exec(first.v)![0];
    first.v = first.v.slice(before.length);
  }
  if (last?.t === 'text') {
    after = /\s*$/.exec(last.v)![0];
    last.v = last.v.slice(0, last.v.length - after.length);
  }
  const inner = c.filter((node) => node.t !== 'text' || node.v);
  return [
    ...(before ? [{ t: 'text', v: before } as const] : []),
    ...(inner.length ? [{ t, c: inner } as const] : []),
    ...(after ? [{ t: 'text', v: after } as const] : [])
  ];
}
