import { plain } from './inline';
import type { Block, Inline, Step } from './types';

export function slugify(text: string, maxLength = 60): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length <= maxLength) return slug;
  return slug.slice(0, slug.lastIndexOf('-', maxLength) || maxLength);
}

/** Hands out each id once: `close-the-valve`, then `close-the-valve-2`. */
export function createSlugger() {
  const used = new Set<string>();
  return (wanted: string) => {
    const base = wanted || 'section';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };
}

export const headingSlug = (c: Inline[]) => slugify(plain(c));

/** A step is named by its bold opening words, or by its first 6 words. */
export function stepSlug(step: Pick<Step, 'blocks'>): string {
  const first = step.blocks.find((block) => block.type === 'para');
  if (first?.type !== 'para') return 'step';
  const lead = first.c[0];
  if (lead?.t === 'strong') return slugify(plain(lead.c));
  return slugify(plain(first.c).split(/\s+/).slice(0, 6).join(' ')) || 'step';
}

/** Visits every block in reading order, including the ones inside others. */
export function walk(blocks: Block[], visit: (block: Block) => void): void {
  for (const block of blocks) {
    visit(block);
    switch (block.type) {
      case 'list':
        for (const item of block.items) walk(item, visit);
        break;
      case 'steps':
        if (block.figure) visit(block.figure);
        for (const step of block.items) walk(step.blocks, visit);
        break;
      case 'note':
      case 'details':
        walk(block.blocks, visit);
        break;
      case 'tabs':
        for (const item of block.items) walk(item.blocks, visit);
        break;
    }
  }
}

/**
 * Gives every heading, step, paragraph, and row an id. Ids the writer fixed
 * with `{#id}` are kept; the rest come from the words, so they're the same on
 * every render.
 */
export function assignIds(blocks: Block[]): Block[] {
  const unique = createSlugger();
  const fixed = new Set<object>();
  walk(blocks, (block) => {
    if (block.type === 'heading' && block.id) {
      block.id = unique(block.id);
      fixed.add(block);
    }
    if (block.type === 'steps')
      for (const step of block.items)
        if (step.id) {
          step.id = unique(step.id);
          fixed.add(step);
        }
  });
  const counts: Record<string, number> = {};
  const next = (prefix: string) =>
    `${prefix}${(counts[prefix] = (counts[prefix] ?? 0) + 1)}`;
  walk(blocks, (block) => {
    switch (block.type) {
      case 'heading':
        if (!fixed.has(block)) block.id = unique(headingSlug(block.c));
        break;
      case 'steps':
        block.id = next('steps');
        for (const step of block.items)
          if (!fixed.has(step)) step.id = unique(stepSlug(step));
        break;
      case 'table':
        block.id = next('table');
        block.rows.forEach((row, index) => (row.id = `${block.id}-r${index + 1}`));
        break;
      case 'tabs':
        block.id = next('tabs');
        block.items.forEach((item, index) => (item.id = `${block.id}-${index + 1}`));
        break;
      default:
        block.id = next(block.type === 'para' ? 'p' : block.type);
    }
  });
  return blocks;
}
