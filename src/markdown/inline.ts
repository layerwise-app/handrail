import type { Inline } from './types';

/** Links a page may hold. Anything else, such as `javascript:`, becomes plain text. */
export function safeHref(href: string): string | null {
  const value = href.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
  if (/^(\/(?!\/)|#)/.test(value)) return value;
  return null;
}

const escapable = /[\\`*[\]{}()#+\-.!|_:@>~]/;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let text = '';
  const flush = () => {
    if (text) out.push({ t: 'text', v: text });
    text = '';
  };
  let i = 0;
  while (i < source.length) {
    const char = source[i]!;
    if (char === '\\' && source[i + 1] === '\n') {
      flush();
      out.push({ t: 'br' });
      i += 2;
      continue;
    }
    if (char === '\\' && escapable.test(source[i + 1] ?? '')) {
      text += source[i + 1];
      i += 2;
      continue;
    }
    if (char === '`') {
      const end = source.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: 'code', v: source.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (char === '*') {
      const mark = source.startsWith('**', i) ? '**' : '*';
      const end = closing(source, i + mark.length, mark);
      if (end > i + mark.length && !/\s/.test(source[i + mark.length]!)) {
        flush();
        out.push({
          t: mark === '**' ? 'strong' : 'em',
          c: parseInline(source.slice(i + mark.length, end))
        });
        i = end + mark.length;
        continue;
      }
    }
    if (char === '[') {
      const end = closing(source, i + 1, ']');
      if (end > i && source[end + 1] === '(') {
        const close = source.indexOf(')', end + 2);
        if (close > 0) {
          const c = parseInline(source.slice(i + 1, end));
          const href = safeHref(source.slice(end + 2, close));
          flush();
          if (href) out.push({ t: 'link', href, c });
          else out.push(...c);
          i = close + 1;
          continue;
        }
      }
    }
    text += char === '\n' ? ' ' : char;
    i++;
  }
  flush();
  return merge(out);
}

function closing(source: string, from: number, mark: string): number {
  for (let i = from; i < source.length; i++) {
    if (source[i] === '\\') {
      i++;
      continue;
    }
    if (source[i] === '`') {
      const end = source.indexOf('`', i + 1);
      if (end > 0) i = end;
      continue;
    }
    if (mark === ']' && source[i] === '[') {
      const inner = closing(source, i + 1, ']');
      if (inner > 0) i = inner;
      continue;
    }
    if (mark === '*' && source.startsWith('**', i)) {
      const inner = closing(source, i + 2, '**');
      if (inner > 0) i = inner + 1;
      else i++;
      continue;
    }
    if (source.startsWith(mark, i)) return i;
  }
  return -1;
}

/** Joins neighboring text so equal documents always look equal. */
export function merge(nodes: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const node of nodes) {
    const last = out.at(-1);
    if (node.t === 'text' && last?.t === 'text')
      out[out.length - 1] = { t: 'text', v: last.v + node.v };
    else out.push(node);
  }
  return out;
}

const escapeText = (value: string) =>
  value.replace(/[\\`*[\]{}|]/g, (char) => `\\${char}`);

export function writeInline(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      switch (node.t) {
        case 'text':
          return escapeText(node.v);
        case 'code':
          return `\`${node.v.replaceAll('`', "'")}\``;
        case 'strong':
          return `**${writeInline(node.c)}**`;
        case 'em':
          return `*${writeInline(node.c)}*`;
        case 'link':
          return `[${writeInline(node.c)}](${node.href.replaceAll(')', '%29')})`;
        case 'br':
          return '\\\n';
      }
    })
    .join('');
}

export function plain(nodes: Inline[]): string {
  return nodes
    .map((node) =>
      node.t === 'text' || node.t === 'code'
        ? node.v
        : node.t === 'br'
          ? ' '
          : plain(node.c)
    )
    .join('');
}
