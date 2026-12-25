import type { Editor } from '@tiptap/core';
import { NodeViewWrapper, useEditorState, type NodeViewProps } from '@tiptap/react';
import { useContext, useEffect, useRef, useState } from 'react';
import type { Callout, Figure } from '~/markdown/types';
import { Icon } from '../Icon';
import { AssetContext, Picture } from '../reader/Figure';
import { PicturePicker } from './PicturePicker';

/** Which steps use each part of the picture at `pos`, such as { 1: [1, 8] }. */
function readLinks(editor: Editor, pos: number | undefined) {
  if (pos === undefined || pos > editor.state.doc.content.size) return null;
  const place = editor.state.doc.resolve(pos);
  if (place.parent.type.name !== 'steps') return null;
  const links: Record<number, number[]> = {};
  let step = 0;
  place.parent.forEach((child) => {
    if (child.type.name !== 'step') return;
    step++;
    for (const n of child.attrs.parts as number[]) (links[n] ??= []).push(step);
  });
  return { links, count: step };
}

export function FigureNode({ node, editor, getPos, updateAttributes, selected, deleteNode }: NodeViewProps) {
  const assets = useContext(AssetContext);
  const { src, alt, caption, callouts } = node.attrs as {
    src: string;
    alt: string;
    caption: string;
    callouts: Callout[];
  };
  const [isEditing, setIsEditing] = useState(!alt);
  const [isPicking, setIsPicking] = useState(!src);
  const [pointed, setPointed] = useState<number | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const linksJson = useEditorState({
    editor,
    selector: ({ editor: current }) => JSON.stringify(readLinks(current, getPos()))
  });
  const inSteps = JSON.parse(linksJson) as ReturnType<typeof readLinks>;
  const stepsOf = (n: number) => inSteps?.links[n] ?? [];
  const shownFor = (n: number) => (inSteps ? stepsOf(n)[0] : n);

  const [scheme, name = ''] = src.split(':');
  const drawing = scheme === 'drawing' ? assets.drawings[name] : undefined;
  const freeParts = drawing
    ? Object.keys(drawing.parts).filter((part) => !callouts.some((callout) => callout.part === part))
    : [];

  const setCallouts = (next: Callout[]) => updateAttributes({ callouts: next });
  const change = (n: number, values: Partial<Callout>) =>
    setCallouts(callouts.map((callout) => (callout.n === n ? { ...callout, ...values } : callout)));

  /** Says which steps a part belongs to, by writing the number on each step. */
  const linkTo = (n: number, steps: number[]) => {
    const pos = getPos();
    if (pos === undefined) return;
    editor.commands.command(({ tr }) => {
      const place = tr.doc.resolve(pos);
      let at = place.start();
      let step = 0;
      place.parent.forEach((child) => {
        if (child.type.name === 'step') {
          step++;
          const others = (child.attrs.parts as number[]).filter((part) => part !== n);
          const parts = steps.includes(step) ? [...others, n].sort((a, b) => a - b) : others;
          tr.setNodeAttribute(at, 'parts', parts);
        }
        at += child.nodeSize;
      });
      return true;
    });
  };

  const add = (place: Pick<Callout, 'part' | 'at'>, label = '') => {
    const n = Math.max(0, ...callouts.map((callout) => callout.n)) + 1;
    setCallouts([...callouts, { n, label, ...place }]);
    // A new part goes with the first step that has none yet.
    if (inSteps) {
      const used = new Set(Object.values(inSteps.links).flat());
      const free = Array.from({ length: inSteps.count }, (_, i) => i + 1).find((step) => !used.has(step));
      if (free) linkTo(n, [free]);
    }
    setTimeout(
      () => box.current?.querySelector<HTMLInputElement>(`[data-callout="${n}"] input`)?.focus(),
      0
    );
  };
  const remove = (n: number) => {
    if (inSteps) linkTo(n, []);
    setCallouts(callouts.filter((callout) => callout.n !== n));
  };

  const percentAt = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = box.current!.querySelector('.figure-fit')!.getBoundingClientRect();
    const clamp = (value: number) => Math.round(Math.min(98, Math.max(2, value)) * 10) / 10;
    return [
      clamp(((event.clientX - rect.left) / rect.width) * 100),
      clamp(((event.clientY - rect.top) / rect.height) * 100)
    ];
  };

  useEffect(() => {
    if (!isPlacing) return;
    const stop = (event: KeyboardEvent) => event.key === 'Escape' && setIsPlacing(false);
    window.addEventListener('keydown', stop);
    return () => window.removeEventListener('keydown', stop);
  }, [isPlacing]);

  const makeSteps = () => {
    const pos = getPos();
    if (pos === undefined) return;
    const steps = callouts.length
      ? callouts.map((callout) => ({
          type: 'step',
          attrs: { parts: [callout.n] },
          content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: `${callout.label || `Part ${callout.n}`}.` }] }]
        }))
      : [{ type: 'step', content: [{ type: 'paragraph' }] }];
    editor
      .chain()
      .focus()
      .insertContentAt({ from: pos, to: pos + node.nodeSize }, { type: 'steps', content: [node.toJSON(), ...steps] })
      .run();
  };

  const figure: Figure = { type: 'figure', id: '', src, alt, callouts };
  return (
    <NodeViewWrapper
      as='figure'
      ref={box}
      className={`figure ed-figure ${scheme === 'drawing' ? '' : 'figure-photo'}`}
      data-selected={selected || undefined}
      data-drag-handle=''
    >
      <div className='figure-box' data-placing={isPlacing || undefined}>
        {src ? (
          <Picture
            figure={figure}
            isEager
            link={{
              lit: new Set(pointed === null ? [] : [pointed]),
              onPoint: setPointed,
              hrefFor: () => undefined,
              ...(inSteps ? { stepFor: (n: number) => shownFor(n) ?? 0 } : {})
            }}
          />
        ) : (
          <button type='button' className='ed-pick' onClick={() => setIsPicking(true)}>
            Choose a picture
          </button>
        )}
        {isEditing && src
          ? callouts.map((callout) =>
              callout.at ? (
                <button
                  key={callout.n}
                  type='button'
                  className='balloon pin ed-pin'
                  data-on={pointed === callout.n || undefined}
                  style={{ left: `${callout.at[0]}%`, top: `${callout.at[1]}%` }}
                  aria-label={`${callout.label || `Part ${callout.n}`}. Drag it, or move it with the arrow keys.`}
                  onFocus={() => setPointed(callout.n)}
                  onBlur={() => setPointed(null)}
                  onKeyDown={(event) => {
                    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
                    if (!move) return;
                    event.preventDefault();
                    const by = event.shiftKey ? 5 : 1;
                    const clamp = (value: number) => Math.min(98, Math.max(2, value));
                    change(callout.n, {
                      at: [clamp(callout.at![0] + move[0]! * by), clamp(callout.at![1] + move[1]! * by)]
                    });
                  }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.currentTarget.focus();
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId))
                      change(callout.n, { at: percentAt(event) });
                  }}
                >
                  {shownFor(callout.n) ?? '?'}
                </button>
              ) : null
            )
          : null}
        {isPlacing ? (
          <button
            type='button'
            className='ed-place'
            aria-label='Place the callout in the middle'
            onClick={(event) => {
              setIsPlacing(false);
              // A click from the keyboard has no place, so it starts in the middle.
              add({ at: event.detail === 0 ? [50, 50] : percentAt(event) });
            }}
          >
            <span>Click where the number goes</span>
          </button>
        ) : null}
      </div>
      {caption && !isEditing ? <figcaption>{caption}</figcaption> : null}
      <div className='ed-bar'>
        <button type='button' aria-expanded={isEditing} onClick={() => setIsEditing(!isEditing)}>
          {isEditing ? 'Done' : alt ? 'Edit picture and numbers' : 'Add alt text'}
        </button>
        {isEditing ? (
          <>
            <button type='button' onClick={() => setIsPicking(true)}>
              Change picture
            </button>
            <button type='button' onClick={deleteNode}>
              Remove
            </button>
          </>
        ) : null}
      </div>
      {isEditing ? (
        <div className='ed-panel'>
          <label className='field'>
            <span>Alt text</span>
            <input
              className='input'
              value={alt}
              placeholder='What the picture shows, for people who can’t see it'
              onChange={(event) => updateAttributes({ alt: event.target.value })}
            />
          </label>
          <label className='field'>
            <span>Caption</span>
            <input
              className='input'
              value={caption}
              onChange={(event) => updateAttributes({ caption: event.target.value })}
            />
          </label>
          <fieldset className='ed-callouts'>
            <legend>Numbers on the picture</legend>
            {callouts.length ? (
              <ul>
                {callouts.map((callout) => (
                  <li
                    key={callout.n}
                    data-callout={callout.n}
                    onMouseEnter={() => setPointed(callout.n)}
                    onMouseLeave={() => setPointed(null)}
                  >
                    <span className='balloon' data-on={pointed === callout.n || undefined}>
                      {shownFor(callout.n) ?? '?'}
                    </span>
                    <input
                      className='input'
                      aria-label={`Name of part ${callout.n}`}
                      placeholder='Name of this part'
                      value={callout.label}
                      onChange={(event) => change(callout.n, { label: event.target.value })}
                    />
                    {inSteps ? (
                      <StepsInput value={stepsOf(callout.n)} max={inSteps.count} onChange={(steps) => linkTo(callout.n, steps)} />
                    ) : null}
                    <button
                      type='button'
                      className='icon-button'
                      aria-label={`Remove ${callout.label || `part ${callout.n}`}`}
                      onClick={() => remove(callout.n)}
                    >
                      <Icon name='close' />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className='ed-row'>
              {src ? (
                <button type='button' className='button small quiet' onClick={() => setIsPlacing(true)}>
                  <Icon name='plus' /> Place a number
                </button>
              ) : null}
              {freeParts.length ? (
                <select
                  className='input small'
                  aria-label='Add a part of the drawing'
                  value=''
                  onChange={(event) =>
                    add({ part: event.target.value }, sentence(event.target.value))
                  }
                >
                  <option value=''>Add a drawn part</option>
                  {freeParts.map((part) => (
                    <option key={part} value={part}>
                      {sentence(part)}
                    </option>
                  ))}
                </select>
              ) : null}
              {!inSteps && src ? (
                <button type='button' className='button small quiet' onClick={makeSteps}>
                  Turn into steps
                </button>
              ) : null}
            </div>
          </fieldset>
        </div>
      ) : null}
      {isPicking ? (
        <PicturePicker
          onClose={() => {
            setIsPicking(false);
            if (!src) deleteNode();
          }}
          onPick={(picked) => {
            setIsPicking(false);
            setIsEditing(true);
            updateAttributes({
              src: picked.src,
              alt: picked.alt || alt,
              callouts: picked.src === src ? callouts : callouts.filter((callout) => callout.at)
            });
          }}
        />
      ) : null}
    </NodeViewWrapper>
  );
}

const sentence = (part: string) => part[0]!.toUpperCase() + part.slice(1).replaceAll('-', ' ');

function StepsInput({ value, max, onChange }: { value: number[]; max: number; onChange: (steps: number[]) => void }) {
  const text = value.join(', ');
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  const commit = () => {
    const steps = [...new Set((draft.match(/\d+/g) ?? []).map(Number))].filter((step) => step >= 1 && step <= max);
    setDraft(steps.join(', '));
    if (steps.join() !== value.join()) onChange(steps);
  };
  return (
    <label className='ed-steps-input'>
      <span>Step</span>
      <input
        className='input'
        inputMode='numeric'
        value={draft}
        placeholder='1'
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === 'Enter' && commit()}
      />
    </label>
  );
}
