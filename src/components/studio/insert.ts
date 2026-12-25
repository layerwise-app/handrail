import type { Editor, Range } from '@tiptap/core';

export type InsertItem = {
  name: string;
  hint: string;
  run: (editor: Editor, range?: Range) => void;
};

const paragraph = { type: 'paragraph' };

type Entry = {
  name: string;
  hint: string;
  words: string;
  /** Can't go inside a step, a note, a list, or a table. */
  isSection?: boolean;
  isDev?: boolean;
  content?: object;
  run?: (editor: Editor) => void;
};

const entries: Entry[] = [
  { name: 'Heading', hint: '## and a space', words: 'title h2', run: (editor) => editor.chain().focus().setNode('heading', { level: 2 }).run() },
  { name: 'Small heading', hint: '### and a space', words: 'subheading h3', run: (editor) => editor.chain().focus().setNode('heading', { level: 3 }).run() },
  {
    name: 'Steps',
    hint: 'Numbered steps, each with its own link',
    words: 'guide how to numbered',
    isSection: true,
    content: { type: 'steps', content: [{ type: 'step', content: [paragraph] }] }
  },
  {
    name: 'Steps with a picture',
    hint: 'Numbers on the picture lead to the steps',
    words: 'guide drawing callouts',
    isSection: true,
    content: {
      type: 'steps',
      content: [
        { type: 'figure', attrs: { src: '' } },
        { type: 'step', content: [paragraph] }
      ]
    }
  },
  { name: 'Picture or drawing', hint: 'Upload, or choose one', words: 'image photo figure callouts', content: { type: 'figure', attrs: { src: '' } } },
  { name: 'Note', hint: 'Something good to know', words: 'tip info box', content: { type: 'note', attrs: { kind: 'note' }, content: [paragraph] } },
  { name: 'Warning', hint: 'Something that can go wrong', words: 'danger caution', content: { type: 'note', attrs: { kind: 'warning' }, content: [paragraph] } },
  { name: 'Side note', hint: 'In the margin on a wide screen', words: 'aside margin', content: { type: 'note', attrs: { kind: 'side' }, content: [paragraph] } },
  { name: 'List', hint: '- and a space', words: 'bullets', run: (editor) => editor.chain().focus().toggleBulletList().run() },
  { name: 'Numbered list', hint: '1. and a space', words: 'ordered', run: (editor) => editor.chain().focus().toggleOrderedList().run() },
  { name: 'Table', hint: '3 columns to start', words: 'grid rows', run: (editor) => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  {
    name: 'Tabs',
    hint: '1 answer for each kind of reader',
    words: 'switch',
    isSection: true,
    content: {
      type: 'tabs',
      content: [
        { type: 'tab', attrs: { label: 'iPhone' }, content: [paragraph] },
        { type: 'tab', attrs: { label: 'Android' }, content: [paragraph] }
      ]
    }
  },
  { name: 'Collapsible part', hint: 'A question that opens', words: 'details faq accordion', isSection: true, content: { type: 'details', content: [paragraph] } },
  { name: 'Code', hint: '``` and a space', words: 'snippet', content: { type: 'codeBlock' } },
  { name: 'Light table', hint: 'Every light pattern', words: 'blink color', isSection: true, content: { type: 'lights' } },
  { name: 'Check', hint: 'A short interactive check', words: 'quiz question', isSection: true, content: { type: 'check' } },
  { name: 'Endpoint', hint: 'A method and a path', words: 'api', isSection: true, isDev: true, content: { type: 'endpoint' } },
  {
    name: 'Code samples',
    hint: 'curl, JavaScript, and Python',
    words: 'api request',
    isSection: true,
    isDev: true,
    content: { type: 'samples', attrs: { items: [{ lang: 'curl', v: 'curl ' }] } }
  }
];

/** What "/" offers here, best match first. */
export function insertItems(editor: Editor, isDev: boolean, query: string): InsertItem[] {
  const { $from } = editor.state.selection;
  const around = new Set(Array.from({ length: $from.depth + 1 }, (_, depth) => $from.node(depth).type.name));
  const isNested = ['step', 'note', 'listItem', 'tableRow'].some((name) => around.has(name));
  if (around.has('tableRow')) return [];
  const wanted = query.toLowerCase().trim();
  return entries
    .filter(
      (entry) =>
        !(entry.isSection && isNested) &&
        !(entry.isDev && !isDev) &&
        `${entry.name} ${entry.words}`.toLowerCase().includes(wanted)
    )
    .sort(
      (a, b) =>
        Number(b.name.toLowerCase().startsWith(wanted)) - Number(a.name.toLowerCase().startsWith(wanted))
    )
    .map(({ name, hint, content, run }) => ({
      name,
      hint,
      run: (current, range) => {
        if (range) current.chain().focus().deleteRange(range).run();
        if (run) return run(current);
        const from = current.state.selection.from;
        current.chain().focus().insertContent(content!).run();
        // Start writing inside what was added.
        const start = Math.max(0, from - 1);
        let target = -1;
        current.state.doc.nodesBetween(start, Math.min(current.state.doc.content.size, start + 60), (node, pos) => {
          if (target < 0 && pos >= start && node.isTextblock && !node.content.size) target = pos + 1;
          return target < 0;
        });
        if (target > 0) current.commands.setTextSelection(target);
      }
    }));
}
