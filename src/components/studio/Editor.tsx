import { Extension, type Editor as TipTap } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Suggestion } from '@tiptap/suggestion';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { safeHref } from '~/markdown/inline';
import { parseMarkdown } from '~/markdown/parse';
import { writeMarkdown } from '~/markdown/write';
import type { Assets, MediaInfo } from '~/server/public';
import { fromDoc, toDoc, type Node } from '~/studio/doc';
import { cleanPastedHtml, looksLikeMarkdown } from '~/studio/paste';
import { uploadPicture } from '~/studio/picture';
import { Icon } from '../Icon';
import { AssetContext } from '../reader/Figure';
import { messageOf, useStudio } from './context';
import { insertItems, type InsertItem } from './insert';
import { views } from './nodes';
import { MediaContext } from './PicturePicker';
import { baseExtensions } from './schema';

type Menu = { items: InsertItem[]; at: number; left: number; top: number; pick: (item: InsertItem) => void };

/** Writes on the page as readers see it. Hands back Markdown on every change. */
export function Editor({
  body,
  assets,
  links,
  isDev,
  onChange
}: {
  body: string;
  assets: Assets;
  links: { path: string; title: string; isPublished: boolean }[];
  isDev: boolean;
  onChange: (markdown: string) => void;
}) {
  const { notify, isDemo } = useStudio();
  const [added, setAdded] = useState<Record<string, MediaInfo>>({});
  const addMedia = useCallback(
    (id: string, info: MediaInfo) => setAdded((current) => ({ ...current, [id]: info })),
    []
  );
  const allAssets = useMemo(
    () => ({ drawings: assets.drawings, media: { ...assets.media, ...added } }),
    [assets, added]
  );
  const [menu, setMenu] = useState<Menu | null>(null);
  const menuRef = useRef<Menu | null>(null);
  menuRef.current = menu;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const slash = useMemo(
    () =>
      Extension.create({
        name: 'slash',
        addProseMirrorPlugins() {
          return [
            Suggestion<InsertItem>({
              editor: this.editor,
              pluginKey: new PluginKey('slash'),
              char: '/',
              allow: ({ state, range }) => {
                const parent = state.doc.resolve(range.from).parent;
                return parent.type.name === 'paragraph';
              },
              items: ({ query, editor }) => insertItems(editor, isDev, query),
              command: ({ editor, range, props }) => props.run(editor, range),
              render: () => {
                const show = (props: {
                  items: InsertItem[];
                  command: (item: InsertItem) => void;
                  clientRect?: (() => DOMRect | null) | null;
                }) => {
                  const rect = props.clientRect?.();
                  setMenu(
                    props.items.length && rect
                      ? {
                          items: props.items,
                          at: 0,
                          left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)),
                          // Above the line when there's no room below.
                          top: rect.bottom + 340 > window.innerHeight ? Math.max(8, rect.top - 336) : rect.bottom + 6,
                          pick: props.command
                        }
                      : null
                  );
                };
                return {
                  onStart: show,
                  onUpdate: show,
                  onExit: () => setMenu(null),
                  onKeyDown: ({ event }) => {
                    const open = menuRef.current;
                    if (!open) return false;
                    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
                    if (move) {
                      setMenu({ ...open, at: (open.at + move + open.items.length) % open.items.length });
                      return true;
                    }
                    if (event.key === 'Enter' || event.key === 'Tab') {
                      open.pick(open.items[open.at]!);
                      return true;
                    }
                    if (event.key === 'Escape') {
                      setMenu(null);
                      return true;
                    }
                    return false;
                  }
                };
              }
            })
          ];
        }
      }),
    [isDev]
  );

  const addFiles = async (editor: TipTap, files: File[], at?: number) => {
    if (isDemo) return notify('This is the demo, so pictures can’t be added.');
    for (const file of files) {
      notify(`Saving ${file.name}`);
      try {
        const { id, ...info } = await uploadPicture(file);
        addMedia(id, info);
        const node = { type: 'figure', attrs: { src: `media:${id}`, alt: '' } };
        if (at === undefined) editor.chain().focus().insertContent(node).run();
        else editor.chain().focus().insertContentAt(at, node).run();
        notify('Picture added. Say what it shows in the alt text.');
      } catch (error) {
        notify(messageOf(error));
      }
    }
  };

  const editorRef = useRef<TipTap | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [...baseExtensions(views), slash],
    content: toDoc(parseMarkdown(body)),
    editorProps: {
      attributes: {
        class: 'ed prose',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Article text'
      },
      transformPastedHTML: (html) => (html.includes('data-pm-slice') ? html : cleanPastedHtml(html)),
      handlePaste: (_, event) => {
        const current = editorRef.current;
        const data = event.clipboardData;
        if (!current || !data) return false;
        const files = [...data.files].filter((file) => file.type.startsWith('image/'));
        // Word sends a picture of the text along with the text itself.
        if (files.length && !data.getData('text/html').trim()) {
          void addFiles(current, files);
          return true;
        }
        const text = data.getData('text/plain');
        if (data.getData('text/html') || current.isActive('codeBlock') || !looksLikeMarkdown(text)) return false;
        const blocks = parseMarkdown(text.replace(/^# /gm, '## '));
        return current.chain().focus().insertContent(toDoc(blocks).content!).run();
      },
      handleDrop: (view, event, _slice, isMoved) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith('image/'));
        if (isMoved || !files.length || !editorRef.current) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void addFiles(editorRef.current, files, at);
        return true;
      }
    },
    onUpdate: ({ editor: current }) =>
      onChangeRef.current(writeMarkdown(fromDoc(current.getJSON() as Node)))
  });
  editorRef.current = editor;

  if (!editor) return <div className='ed prose' aria-busy='true' style={{ minHeight: '24rem' }} />;
  return (
    <AssetContext value={allAssets}>
      <MediaContext value={addMedia}>
        <Toolbar editor={editor} links={links} isDev={isDev} />
        <EditorContent editor={editor} />
        {menu ? <InsertMenu menu={menu} onHover={(at) => setMenu({ ...menu, at })} /> : null}
      </MediaContext>
    </AssetContext>
  );
}

function InsertMenu({ menu, onHover }: { menu: Menu; onHover: (at: number) => void }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.children[menu.at]?.scrollIntoView({ block: 'nearest' });
  }, [menu.at]);
  return (
    <ul
      ref={list}
      className='ed-menu'
      role='listbox'
      aria-label='Add a block'
      style={{ left: menu.left, top: menu.top }}
    >
      {menu.items.map((item, i) => (
        <li
          key={item.name}
          role='option'
          aria-selected={i === menu.at}
          onMouseMove={() => i !== menu.at && onHover(i)}
          onMouseDown={(event) => {
            event.preventDefault();
            menu.pick(item);
          }}
        >
          <strong>{item.name}</strong>
          <small>{item.hint}</small>
        </li>
      ))}
    </ul>
  );
}

function Toolbar({
  editor,
  links,
  isDev
}: {
  editor: TipTap;
  links: { path: string; title: string; isPublished: boolean }[];
  isDev: boolean;
}) {
  const { notify } = useStudio();
  const [isLinking, setIsLinking] = useState(false);
  const [href, setHref] = useState('');
  const listId = useId();
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      isBold: current.isActive('bold'),
      isItalic: current.isActive('italic'),
      isCode: current.isActive('code'),
      isLink: current.isActive('link'),
      isTable: current.isActive('table'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo()
    })
  });

  const openLink = useCallback(() => {
    setHref((editor.getAttributes('link').href as string | undefined) ?? '');
    setIsLinking(true);
  }, [editor]);

  useEffect(() => {
    const dom = editor.view.dom;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        event.stopPropagation();
        openLink();
      }
    };
    dom.addEventListener('keydown', onKey);
    return () => dom.removeEventListener('keydown', onKey);
  }, [editor, openLink]);

  const apply = () => {
    const value = links.find((link) => link.title === href)?.path ?? href.trim();
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!value) chain.unsetLink().run();
    else {
      const address = safeHref(/^[\w-]+(\.[\w-]+)+/.test(value) ? `https://${value}` : value);
      if (!address) return notify('Enter an address that starts with https:// or /.');
      if (editor.state.selection.empty && !state.isLink) {
        const text = links.find((link) => link.path === address)?.title ?? address;
        chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href: address } }] }).run();
      } else chain.setLink({ href: address }).run();
    }
    setIsLinking(false);
  };

  const press = (isOn: boolean) => ({ type: 'button' as const, 'aria-pressed': isOn });
  return (
    <div className='ed-toolbar' role='toolbar' aria-label='Text'>
      {isLinking ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            setIsLinking(false);
            editor.commands.focus();
          }}
        >
          <input
            className='input small'
            autoFocus
            list={listId}
            aria-label='Link to'
            placeholder='An article title, or https://'
            value={href}
            onChange={(event) => setHref(event.target.value)}
          />
          <datalist id={listId}>
            {links.map((link) => (
              <option key={link.path} value={link.title}>
                {link.isPublished ? link.path : 'Draft'}
              </option>
            ))}
          </datalist>
          <button className='button small primary'>{href ? 'Link' : 'Remove link'}</button>
          <button type='button' className='button small quiet' onClick={() => setIsLinking(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <select
            className='input small'
            aria-label='Add a block'
            value=''
            onChange={(event) => {
              const item = insertItems(editor, isDev, '').find(({ name }) => name === event.target.value);
              item?.run(editor);
            }}
          >
            <option value=''>Add…</option>
            {insertItems(editor, isDev, '').map((item) => (
              <option key={item.name}>{item.name}</option>
            ))}
          </select>
          <button {...press(state.isBold)} onClick={() => editor.chain().focus().toggleBold().run()} aria-label='Bold'>
            <b>B</b>
          </button>
          <button {...press(state.isItalic)} onClick={() => editor.chain().focus().toggleItalic().run()} aria-label='Italic'>
            <i>I</i>
          </button>
          <button {...press(state.isCode)} onClick={() => editor.chain().focus().toggleCode().run()} aria-label='Code'>
            <code>{'<>'}</code>
          </button>
          <button {...press(state.isLink)} onClick={openLink} aria-label='Link'>
            <Icon name='link' />
          </button>
          {state.isTable ? (
            <span className='ed-table-tools'>
              <button type='button' onClick={() => editor.chain().focus().addRowAfter().run()}>
                Add row
              </button>
              <button type='button' onClick={() => editor.chain().focus().addColumnAfter().run()}>
                Add column
              </button>
              <button type='button' onClick={() => editor.chain().focus().deleteRow().run()}>
                Remove row
              </button>
              <button type='button' onClick={() => editor.chain().focus().deleteColumn().run()}>
                Remove column
              </button>
            </span>
          ) : null}
          <span className='ed-undo'>
            <button type='button' disabled={!state.canUndo} onClick={() => editor.chain().focus().undo().run()}>
              Undo
            </button>
            <button type='button' disabled={!state.canRedo} onClick={() => editor.chain().focus().redo().run()}>
              Redo
            </button>
          </span>
        </>
      )}
    </div>
  );
}
