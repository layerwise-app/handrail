/** The document model. Markdown is what's stored; this is what pages, search, and the editor read. */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

/** `at` is percent of the picture. A named part of a drawing knows its own place. */
export type Callout = {
  n: number;
  label: string;
  part?: string;
  at?: [number, number];
};

export type Figure = {
  type: 'figure';
  id: string;
  /** `drawing:name`, `photo:name`, or `media:id`. */
  src: string;
  alt: string;
  caption?: string;
  callouts: Callout[];
};

export type Step = { id: string; parts: number[]; blocks: Block[] };

export type NoteKind = 'note' | 'warning' | 'side';

export const sampleLanguages = ['curl', 'javascript', 'python'] as const;
export type SampleLanguage = (typeof sampleLanguages)[number];

export type Block =
  | { type: 'heading'; id: string; level: 2 | 3; c: Inline[] }
  | { type: 'para'; id: string; c: Inline[] }
  | { type: 'list'; id: string; ordered: boolean; items: Block[][] }
  | { type: 'steps'; id: string; figure?: Figure; items: Step[] }
  | Figure
  | {
      type: 'note';
      id: string;
      kind: NoteKind;
      title?: string;
      blocks: Block[];
    }
  | {
      type: 'table';
      id: string;
      head: Inline[][];
      rows: { id: string; cells: Inline[][] }[];
    }
  | {
      type: 'tabs';
      id: string;
      items: { id: string; label: string; blocks: Block[] }[];
    }
  | { type: 'details'; id: string; title: string; blocks: Block[] }
  | { type: 'code'; id: string; lang: string; title?: string; v: string }
  | {
      type: 'samples';
      id: string;
      title?: string;
      items: { lang: SampleLanguage; v: string }[];
    }
  | { type: 'endpoint'; id: string; method: string; path: string }
  /** The table of light patterns, from src/content/lights.ts. */
  | { type: 'lights'; id: string }
  /** A short interactive check, from src/content/checks.ts. */
  | { type: 'check'; id: string; name: string };

export type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>;
