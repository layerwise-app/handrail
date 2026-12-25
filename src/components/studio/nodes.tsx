import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, useEditorState, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { checks } from '~/content/checks';
import { sampleLanguages, type SampleLanguage } from '~/markdown/types';
import { Icon } from '../Icon';
import { Blocks } from '../reader/Blocks';
import { FigureNode } from './FigureNode';

/* How each block looks while it's being written: the reader's view, with fields where its words go. */

function NoteNode({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const kind = node.attrs.kind as string;
  return (
    <NodeViewWrapper className={kind === 'side' ? 'side ed-side' : `note ${kind}`}>
      <div className='ed-note-head' contentEditable={false}>
        {kind === 'warning' ? <Icon name='warning' /> : null}
        {kind === 'side' ? null : (
          <input
            className='ed-inline note-title'
            aria-label='Title'
            placeholder={kind === 'warning' ? 'Warning' : 'Title (optional)'}
            value={node.attrs.title as string}
            onChange={(event) => updateAttributes({ title: event.target.value })}
          />
        )}
        <span className='ed-tools'>
          <select
            aria-label='Kind of note'
            value={kind}
            onChange={(event) => updateAttributes({ kind: event.target.value })}
          >
            <option value='note'>Note</option>
            <option value='warning'>Warning</option>
            <option value='side'>Side note</option>
          </select>
          <button type='button' aria-label='Remove this note' onClick={deleteNode}>
            <Icon name='close' />
          </button>
        </span>
      </div>
      <NodeViewContent className='ed-flow' />
    </NodeViewWrapper>
  );
}

function DetailsNode({ node, updateAttributes, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper className='details ed-details'>
      <div className='ed-note-head' contentEditable={false}>
        <input
          className='ed-inline'
          aria-label='Question or title'
          placeholder='Question or title'
          value={node.attrs.title as string}
          onChange={(event) => updateAttributes({ title: event.target.value })}
        />
        <span className='ed-tools'>
          <button type='button' aria-label='Remove this part' onClick={deleteNode}>
            <Icon name='close' />
          </button>
        </span>
      </div>
      <NodeViewContent className='details-body ed-flow' />
    </NodeViewWrapper>
  );
}

function TabsNode({ node, editor, getPos, deleteNode }: NodeViewProps) {
  const [chosen, setChosen] = useState(0);
  const at = Math.min(chosen, node.childCount - 1);
  const placeOf = (index: number) => {
    let pos = getPos()! + 1;
    for (let i = 0; i < index; i++) pos += node.child(i).nodeSize;
    return pos;
  };
  const labels = useEditorState({
    editor,
    selector: () => JSON.stringify(node.children.map((tab) => tab.attrs.label as string))
  });
  return (
    <NodeViewWrapper className='tabs ed-tabs' data-active={at}>
      <div className='tab-list ed-note-head' contentEditable={false}>
        {(JSON.parse(labels) as string[]).map((label, i) =>
          i === at ? (
            <input
              key={i}
              className='ed-inline ed-tab-name'
              aria-label={`Name of tab ${i + 1}`}
              value={label}
              placeholder={`Tab ${i + 1}`}
              size={Math.max(5, label.length)}
              onChange={(event) =>
                editor.commands.command(({ tr }) => {
                  tr.setNodeAttribute(placeOf(i), 'label', event.target.value);
                  return true;
                })
              }
            />
          ) : (
            <button key={i} type='button' onClick={() => setChosen(i)}>
              {label || `Tab ${i + 1}`}
            </button>
          )
        )}
        <span className='ed-tools'>
          <button
            type='button'
            onClick={() => {
              editor.commands.insertContentAt(placeOf(node.childCount), {
                type: 'tab',
                attrs: { label: `Tab ${node.childCount + 1}` },
                content: [{ type: 'paragraph' }]
              });
              setChosen(node.childCount);
            }}
          >
            Add a tab
          </button>
          <button
            type='button'
            aria-label={node.childCount > 1 ? 'Remove this tab' : 'Remove the tabs'}
            onClick={() => {
              if (node.childCount === 1) return deleteNode();
              const from = placeOf(at);
              editor.commands.deleteRange({ from, to: from + node.child(at).nodeSize });
              setChosen(Math.max(0, at - 1));
            }}
          >
            <Icon name='close' />
          </button>
        </span>
      </div>
      <NodeViewContent className='ed-tab-body' />
    </NodeViewWrapper>
  );
}

const codeLanguages = ['text', 'json', 'bash', 'javascript', 'python'];

function CodeNode({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper className='code'>
      <div className='code-head' contentEditable={false}>
        <input
          className='ed-inline'
          aria-label='Title of this code'
          placeholder='Title (optional)'
          value={node.attrs.title as string}
          onChange={(event) => updateAttributes({ title: event.target.value })}
        />
        <select
          aria-label='Language'
          value={node.attrs.language as string}
          onChange={(event) => updateAttributes({ language: event.target.value })}
        >
          {[...new Set([...codeLanguages, node.attrs.language as string])].map((language) => (
            <option key={language}>{language}</option>
          ))}
        </select>
      </div>
      <pre spellCheck={false}>
        <NodeViewContent<'code'> as='code' />
      </pre>
    </NodeViewWrapper>
  );
}

function SamplesNode({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const items = node.attrs.items as { lang: SampleLanguage; v: string }[];
  const [lang, setLang] = useState<SampleLanguage>(items[0]?.lang ?? 'curl');
  const value = items.find((item) => item.lang === lang)?.v ?? '';
  return (
    <NodeViewWrapper className='code ed-samples'>
      <div className='code-head'>
        <div className='lang-list' role='group' aria-label='Language'>
          {sampleLanguages.map((item) => (
            <button key={item} type='button' aria-pressed={item === lang} onClick={() => setLang(item)}>
              {item === 'curl' ? 'curl' : item === 'python' ? 'Python' : 'JavaScript'}
            </button>
          ))}
        </div>
        <button type='button' className='small-button' onClick={deleteNode}>
          Remove
        </button>
      </div>
      <textarea
        className='ed-code'
        aria-label={`Sample in ${lang}`}
        spellCheck={false}
        rows={Math.max(3, value.split('\n').length)}
        value={value}
        onChange={(event) =>
          updateAttributes({
            items: sampleLanguages.flatMap((item) => {
              const v = item === lang ? event.target.value : items.find((other) => other.lang === item)?.v;
              return v ? [{ lang: item, v }] : [];
            })
          })
        }
      />
    </NodeViewWrapper>
  );
}

function EndpointNode({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper className='endpoint ed-endpoint'>
      <select
        aria-label='Method'
        value={node.attrs.method as string}
        onChange={(event) => updateAttributes({ method: event.target.value })}
      >
        {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => (
          <option key={method}>{method}</option>
        ))}
      </select>
      <input
        className='ed-inline'
        aria-label='Path'
        value={node.attrs.path as string}
        onChange={(event) => updateAttributes({ path: event.target.value })}
      />
    </NodeViewWrapper>
  );
}

function LightsNode({ selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className='ed-fixed' data-selected={selected || undefined} data-drag-handle=''>
      <div inert>
        <Blocks blocks={[{ type: 'lights', id: 'lights' }]} />
      </div>
    </NodeViewWrapper>
  );
}

function CheckNode({ node, updateAttributes, selected }: NodeViewProps) {
  const name = node.attrs.name as string;
  return (
    <NodeViewWrapper className='ed-fixed' data-selected={selected || undefined} data-drag-handle=''>
      <label className='ed-row'>
        <span>Check</span>
        <select
          className='input small'
          value={name}
          onChange={(event) => updateAttributes({ name: event.target.value })}
        >
          <option value=''>Choose one</option>
          {Object.entries(checks).map(([id, check]) => (
            <option key={id} value={id}>
              {check?.title}
            </option>
          ))}
        </select>
      </label>
      {name ? (
        <div inert>
          <Blocks blocks={[{ type: 'check', id: 'check', name }]} />
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

/** Lets fields inside a block work as fields: the editor leaves their events alone. */
const fields = {
  stopEvent: ({ event }: { event: Event }) => {
    const target = event.target as HTMLElement;
    if (event.type.startsWith('drag') || event.type === 'drop') return Boolean(target.closest?.('dialog'));
    return Boolean(target.closest?.('input, select, textarea, button, label, dialog'));
  }
};

export const views = {
  figure: ReactNodeViewRenderer(FigureNode, fields),
  note: ReactNodeViewRenderer(NoteNode, fields),
  details: ReactNodeViewRenderer(DetailsNode, fields),
  tabs: ReactNodeViewRenderer(TabsNode, fields),
  codeBlock: ReactNodeViewRenderer(CodeNode, fields),
  samples: ReactNodeViewRenderer(SamplesNode, fields),
  endpoint: ReactNodeViewRenderer(EndpointNode, fields),
  lights: ReactNodeViewRenderer(LightsNode, fields),
  check: ReactNodeViewRenderer(CheckNode, fields)
};
