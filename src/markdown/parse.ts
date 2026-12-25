import { assignIds } from './ids';
import { parseInline } from './inline';
import {
  sampleLanguages,
  type Block,
  type Callout,
  type Figure,
  type NoteKind,
  type SampleLanguage,
  type Step
} from './types';

/** Markdown with a few additions, described in the README under "Writing". */
export function parseMarkdown(source: string): Block[] {
  return assignIds(parseBlocks(source.replace(/\r\n?/g, '\n').split('\n')));
}

const directive = /^:::([a-z]+)\s*(.*)$/;
const imageLine = /^!\[((?:\\.|[^\]\\])*)\]\(([^\s)]+)(?:\s+"((?:\\.|[^"\\])*)")?\)$/;
const calloutLine = /^@(\d+)\s+(\S+)\s+(.+)$/;
const listLine = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;
const attributes = /\s*\{((?:#[\w-]+|parts=[\d,]+)(?:\s+(?:#[\w-]+|parts=[\d,]+))*)\}\s*$/;

const unescape = (value: string) => value.replace(/\\(.)/g, '$1');

function takeAttributes(line: string) {
  const match = attributes.exec(line);
  if (!match) return { text: line, id: '', parts: [] as number[] };
  const id = /#([\w-]+)/.exec(match[1]!)?.[1] ?? '';
  const parts = /parts=([\d,]+)/.exec(match[1]!)?.[1] ?? '';
  return {
    text: line.slice(0, match.index),
    id,
    parts: parts.split(',').filter(Boolean).map(Number)
  };
}

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => parseInline(cell.trim()));

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const info = trimmed.slice(3).trim();
      const body: string[] = [];
      for (i++; i < lines.length && lines[i]!.trim() !== '```'; i++)
        body.push(lines[i]!);
      i++;
      const [lang = '', ...title] = info.split(/\s+/);
      blocks.push({
        type: 'code',
        id: '',
        lang,
        ...(title.length ? { title: title.join(' ') } : {}),
        v: body.join('\n')
      });
      continue;
    }

    const open = directive.exec(trimmed);
    if (open) {
      const [body, next] = takeDirective(lines, i);
      i = next;
      blocks.push(...readDirective(open[1]!, open[2]!.trim(), body));
      continue;
    }

    const heading = /^(#{2,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const { text, id } = takeAttributes(heading[2]!);
      blocks.push({
        type: 'heading',
        id,
        level: heading[1]!.length as 2 | 3,
        c: parseInline(text)
      });
      i++;
      continue;
    }

    const image = imageLine.exec(trimmed);
    if (image) {
      const callouts: Callout[] = [];
      for (i++; i < lines.length; i++) {
        const callout = calloutLine.exec(lines[i]!.trim());
        if (!callout) break;
        callouts.push(readCallout(callout));
      }
      blocks.push({
        type: 'figure',
        id: '',
        src: image[2]!,
        alt: unescape(image[1]!),
        ...(image[3] ? { caption: unescape(image[3]) } : {}),
        callouts
      });
      continue;
    }

    if (
      trimmed.startsWith('|') &&
      /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? '')
    ) {
      const head = splitRow(trimmed);
      const rows = [];
      for (i += 2; i < lines.length && lines[i]!.trim().startsWith('|'); i++) {
        const cells = splitRow(lines[i]!);
        while (cells.length < head.length) cells.push([]);
        rows.push({ id: '', cells: cells.slice(0, head.length) });
      }
      blocks.push({ type: 'table', id: '', head, rows });
      continue;
    }

    if (listLine.test(line)) {
      const [items, ordered, next] = takeList(lines, i);
      i = next;
      blocks.push({
        type: 'list',
        id: '',
        ordered,
        items: items.map((item) => parseBlocks(item))
      });
      continue;
    }

    const text: string[] = [];
    for (; i < lines.length; i++) {
      const current = lines[i]!;
      if (!current.trim()) break;
      if (text.length && startsBlock(current)) break;
      text.push(current.trim());
    }
    const c = parseInline(text.join('\n'));
    if (c.length) blocks.push({ type: 'para', id: '', c });
  }
  return blocks;
}

function startsBlock(line: string): boolean {
  const trimmed = line.trim();
  return (
    /^(#{2,3}\s|```|:::|\|)/.test(trimmed) ||
    imageLine.test(trimmed) ||
    listLine.test(line)
  );
}

/** Lines between `:::name` and its own `:::`, counting the ones nested inside. */
function takeDirective(lines: string[], start: number): [string[], number] {
  let depth = 1;
  let inCode = false;
  let i = start + 1;
  // These hold nothing, so they have no closing line.
  if (/^:::(endpoint|lights|check)\b/.test(lines[start]!.trim()))
    return [[], start + 1];
  for (; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed.startsWith('```')) inCode = !inCode;
    if (inCode) continue;
    if (trimmed === ':::') {
      if (--depth === 0) break;
    } else if (
      directive.test(trimmed) &&
      !/^:::(endpoint|lights|check)\b/.test(trimmed)
    )
      depth++;
  }
  return [lines.slice(start + 1, i), i + 1];
}

function takeList(
  lines: string[],
  start: number
): [string[][], boolean, number] {
  const first = listLine.exec(lines[start]!)!;
  const indent = first[1]!.length;
  const ordered = /\d/.test(first[2]!);
  const items: string[][] = [];
  let width = 0;
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    const match = listLine.exec(line);
    if (match && match[1]!.length === indent) {
      if (/\d/.test(match[2]!) !== ordered) break;
      width = indent + match[2]!.length + 1;
      items.push([match[3]!]);
      continue;
    }
    if (!line.trim()) {
      const next = lines.slice(i + 1).find((candidate) => candidate.trim());
      if (next === undefined) break;
      const nextItem = listLine.exec(next);
      const continues =
        /^\s*/.exec(next)![0].length >= Math.min(width, indent + 2) ||
        (nextItem?.[1]!.length === indent &&
          /\d/.test(nextItem[2]!) === ordered);
      if (!continues) break;
      items.at(-1)!.push('');
      continue;
    }
    const lead = /^\s*/.exec(line)![0].length;
    if (lead < indent + 2) {
      if (startsBlock(line)) break;
      items.at(-1)!.push(line.trim());
    } else items.at(-1)!.push(line.slice(Math.min(lead, width)));
  }
  return [items, ordered, i];
}

function readCallout([, n, place, label]: RegExpExecArray): Callout {
  const at = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/.exec(place!);
  return at
    ? {
        n: Number(n),
        at: [clampPercent(Number(at[1])), clampPercent(Number(at[2]))],
        label: label!.trim()
      }
    : { n: Number(n), part: place!, label: label!.trim() };
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));

function readDirective(name: string, info: string, body: string[]): Block[] {
  switch (name) {
    case 'steps':
      return readSteps(body);
    case 'note':
    case 'warning':
    case 'side':
      return [
        {
          type: 'note',
          id: '',
          kind: name satisfies NoteKind,
          ...(info ? { title: info } : {}),
          blocks: parseBlocks(body)
        }
      ];
    case 'details':
      return [
        {
          type: 'details',
          id: '',
          title: info || 'More',
          blocks: parseBlocks(body)
        }
      ];
    case 'tabs': {
      const items: { id: string; label: string; lines: string[] }[] = [];
      for (const line of body) {
        const label = /^==\s+(.+)$/.exec(line.trim());
        if (label) items.push({ id: '', label: label[1]!, lines: [] });
        else items.at(-1)?.lines.push(line);
      }
      return [
        {
          type: 'tabs',
          id: '',
          items: items.map(({ id, label, lines }) => ({
            id,
            label,
            blocks: parseBlocks(lines)
          }))
        }
      ];
    }
    case 'samples': {
      const items = parseBlocks(body).flatMap((block) =>
        block.type === 'code' && isSampleLanguage(block.lang)
          ? [{ lang: block.lang, v: block.v }]
          : []
      );
      return [
        { type: 'samples', id: '', ...(info ? { title: info } : {}), items }
      ];
    }
    case 'endpoint': {
      const [method = 'GET', path = '/'] = info.split(/\s+/);
      return [{ type: 'endpoint', id: '', method, path }];
    }
    case 'lights':
      return [{ type: 'lights', id: '' }];
    case 'check':
      return [{ type: 'check', id: '', name: info }];
    // An unknown name loses its fence, never its words.
    default:
      return parseBlocks(body);
  }
}

const isSampleLanguage = (lang: string): lang is SampleLanguage =>
  (sampleLanguages as readonly string[]).includes(lang);

function readSteps(body: string[]): Block[] {
  const start = body.findIndex((line) => /^\d+[.)]\s/.test(line));
  const figure = parseBlocks(start < 0 ? body : body.slice(0, start)).find(
    (block): block is Figure => block.type === 'figure'
  );
  const items: Step[] =
    start < 0
      ? []
      : takeList(body, start)[0].map((lines) => {
          // The attributes close the step's first paragraph.
          const blank = lines.findIndex((line) => !line.trim());
          const last = (blank < 0 ? lines.length : blank) - 1;
          const at = lines.findIndex(
            (line, index) => index <= last && attributes.test(line)
          );
          const { text, id, parts } = takeAttributes(lines[at] ?? '');
          const rest = lines.map((line, index) => (index === at ? text : line));
          return { id, parts, blocks: parseBlocks(rest) };
        });
  return [{ type: 'steps', id: '', ...(figure ? { figure } : {}), items }];
}
