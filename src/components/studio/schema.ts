import {
  Extension,
  mergeAttributes,
  Node,
  textblockTypeInputRule,
  wrappingInputRule,
  type AnyExtension
} from '@tiptap/core';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TextSelection } from '@tiptap/pm/state';
import type { NodeViewRenderer } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { safeHref } from '~/markdown/inline';

/*
 * The editor's blocks, 1 for each block a page can show. `block` fits anywhere;
 * `section` blocks hold others and can't sit inside a step, a note, or a list.
 */

/** Our own attributes travel as JSON, so copying between articles keeps them. */
const jsonAttribute = (name: string, fallback: unknown) => ({
  default: fallback,
  keepOnSplit: false,
  parseHTML: (element: HTMLElement) => {
    try {
      return JSON.parse(element.getAttribute(`data-${name}`) ?? '') as unknown;
    } catch {
      return fallback;
    }
  },
  renderHTML: (attributes: Record<string, unknown>) => ({
    [`data-${name}`]: JSON.stringify(attributes[name])
  })
});

type Views = Partial<Record<string, NodeViewRenderer>>;

function box(
  name: string,
  options: {
    group?: string;
    content?: string;
    attributes?: Record<string, unknown>;
    className?: string;
    isDefining?: boolean;
  },
  views: Views
) {
  return Node.create({
    name,
    ...(options.group ? { group: options.group } : {}),
    ...(options.content ? { content: options.content } : { atom: true }),
    defining: options.isDefining ?? Boolean(options.content),
    draggable: !options.content,
    addAttributes: () =>
      Object.fromEntries(
        Object.entries(options.attributes ?? {}).map(([key, value]) => [key, jsonAttribute(key, value)])
      ),
    parseHTML: () => [{ tag: `div[data-block="${name}"]` }],
    renderHTML: ({ HTMLAttributes }) => {
      const attributes = mergeAttributes(HTMLAttributes, {
        'data-block': name,
        ...(options.className ? { class: options.className } : {})
      });
      return options.content ? ['div', attributes, 0] : ['div', attributes];
    },
    ...(views[name] ? { addNodeView: () => views[name]! } : {})
  });
}

const HeadingIds = Extension.create({
  name: 'headingIds',
  addGlobalAttributes: () => [
    { types: ['heading'], attributes: { id: jsonAttribute('id', '') } }
  ]
});

const codeBlock = (views: Views) =>
  Node.create({
    name: 'codeBlock',
    group: 'block',
    content: 'text*',
    marks: '',
    code: true,
    defining: true,
    addAttributes: () => ({ language: jsonAttribute('language', 'text'), title: jsonAttribute('title', '') }),
    parseHTML: () => [{ tag: 'pre', preserveWhitespace: 'full' }],
    renderHTML: ({ HTMLAttributes }) => ['pre', HTMLAttributes, ['code', 0]],
    addInputRules() {
      return [
        textblockTypeInputRule({
          find: /^```([a-z]*)[\s\n]$/,
          type: this.type,
          getAttributes: (match) => ({ language: match[1] || 'text' })
        })
      ];
    },
    addKeyboardShortcuts() {
      return {
        // Enter twice at the end leaves the code.
        Enter: ({ editor }) => {
          const { $from, empty } = editor.state.selection;
          if (!empty || $from.parent.type !== this.type) return false;
          const isAtEnd = $from.parentOffset === $from.parent.nodeSize - 2;
          if (!isAtEnd || !$from.parent.textContent.endsWith('\n\n')) return false;
          return editor
            .chain()
            .command(({ tr }) => {
              tr.delete($from.pos - 2, $from.pos);
              return true;
            })
            .exitCode()
            .run();
        }
      };
    },
    ...(views.codeBlock ? { addNodeView: () => views.codeBlock! } : {})
  });

const Step = Node.create({
  name: 'step',
  content: 'paragraph block*',
  defining: true,
  addAttributes: () => ({ id: jsonAttribute('id', ''), parts: jsonAttribute('parts', []) }),
  parseHTML: () => [{ tag: 'li[data-block="step"]', priority: 60 }],
  renderHTML: ({ HTMLAttributes }) => [
    'li',
    mergeAttributes(HTMLAttributes, { 'data-block': 'step', class: 'step' }),
    ['span', { class: 'balloon', contenteditable: 'false' }],
    ['div', { class: 'step-text' }, 0]
  ],
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.depth < 3 || $from.node(-1).type !== this.type) return false;
        const step = $from.node(-1);
        const steps = $from.node(-2);
        const isLast = $from.index(-2) === steps.childCount - 1;
        if (step.childCount === 1 && !step.textContent) {
          // Enter on an empty last step ends the list, as in any list.
          if (!isLast || steps.childCount < 2) return true;
          return editor.commands.command(({ tr, dispatch }) => {
            if (!dispatch) return true;
            tr.delete($from.before(-1), $from.after(-1));
            const after = tr.mapping.map($from.after(-2));
            tr.insert(after, editor.schema.nodes.paragraph!.create());
            tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
            return true;
          });
        }
        return editor.commands.splitListItem('step');
      },
      // Another paragraph in the same step.
      'Mod-Enter': ({ editor }) => editor.isActive('step') && editor.commands.splitBlock()
    };
  }
});

const Steps = Node.create({
  name: 'steps',
  group: 'section',
  content: 'figure? step+',
  defining: true,
  parseHTML: () => [{ tag: 'ol[data-block="steps"]', priority: 60 }],
  renderHTML: ({ HTMLAttributes }) => [
    'ol',
    mergeAttributes(HTMLAttributes, { 'data-block': 'steps', class: 'ed-steps steps' }),
    0
  ]
});

const boxes = (views: Views) => [
  box('figure', {
    group: 'block',
    attributes: { src: '', alt: '', caption: '', callouts: [] }
  }, views),
  box('note', {
    group: 'block',
    content: 'block+',
    attributes: { kind: 'note', title: '' }
  }, views),
  box('details', {
    group: 'section',
    content: '(block | section)+',
    attributes: { title: '' }
  }, views),
  box('tabs', { group: 'section', content: 'tab+' }, views),
  box('tab', {
    content: '(block | section)+',
    attributes: { label: '' },
    className: 'tab-panel'
  }, views),
  box('samples', {
    group: 'section',
    attributes: { title: '', items: [] }
  }, views),
  box('endpoint', {
    group: 'section',
    attributes: { method: 'GET', path: '/v1/' }
  }, views),
  box('lights', { group: 'section' }, views),
  box('check', { group: 'section', attributes: { name: '' } }, views)
];

/** Everything but the parts that need a browser. Tests use it without views. */
export function baseExtensions(views: Views = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      document: false,
      heading: { levels: [2, 3] },
      blockquote: false,
      horizontalRule: false,
      strike: false,
      underline: false,
      codeBlock: false,
      code: { HTMLAttributes: { spellcheck: 'false' } },
      dropcursor: { color: 'var(--signal)', width: 3 },
      link: {
        openOnClick: false,
        autolink: false,
        HTMLAttributes: { target: null, rel: null, class: null },
        isAllowedUri: (url) => Boolean(url && safeHref(url))
      }
    }),
    Node.create({ name: 'doc', topNode: true, content: '(block | section)+' }),
    HeadingIds,
    codeBlock(views),
    Steps,
    Step,
    ...boxes(views),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader.extend({ content: 'paragraph' }),
    TableCell.extend({ content: 'paragraph' }),
    Extension.create({
      name: 'noteRule',
      addInputRules() {
        return [
          wrappingInputRule({
            find: /^:::(note|warning|side)\s$/,
            type: this.editor.schema.nodes.note!,
            getAttributes: (match) => ({ kind: match[1] })
          })
        ];
      }
    }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === 'heading' ? 'Heading' : 'Write, or type / for steps, pictures, and more',
      includeChildren: false
    })
  ];
}
