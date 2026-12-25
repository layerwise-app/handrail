import { useEffect, useRef, useState } from 'react';
import { lightPatterns, patternLabel } from '~/content/lights';
import { plain } from '~/markdown/inline';
import type { Block, BlockOf } from '~/markdown/types';
import { Lamp, Trace } from '../device/Light';
import { Icon } from '../Icon';
import { CheckView } from './Check';
import { CodeBlock, Samples } from './Code';
import { FigureView } from './Figure';
import { Guide } from './Guide';
import { Inline, SmartLink } from './Inline';

export function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block) => <BlockView key={block.id} block={block} />);
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading': {
      const Heading = `h${block.level}` as const;
      return (
        <Heading id={block.id}>
          <Inline nodes={block.c} />
        </Heading>
      );
    }
    case 'para':
      return (
        <p id={block.id}>
          <Inline nodes={block.c} />
        </p>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List id={block.id}>
          {block.items.map((item, i) => (
            <li key={i}>
              <Blocks blocks={item} />
            </li>
          ))}
        </List>
      );
    }
    case 'steps':
      return <Guide block={block} />;
    case 'figure':
      return <FigureView figure={block} />;
    case 'note':
      return block.kind === 'side' ? (
        <aside className='side stack' id={block.id}>
          <Blocks blocks={block.blocks} />
        </aside>
      ) : (
        <div className={`note ${block.kind}`} id={block.id} role='note'>
          {block.title || block.kind === 'warning' ? (
            <p className='note-title'>
              {block.kind === 'warning' ? <Icon name='warning' /> : null}
              {block.title ?? 'Warning'}
            </p>
          ) : null}
          <Blocks blocks={block.blocks} />
        </div>
      );
    case 'table':
      return <TableView block={block} />;
    case 'tabs':
      return <Tabs block={block} />;
    case 'details':
      return (
        <details className='details' id={block.id}>
          <summary>{block.title}</summary>
          <div className='details-body'>
            <Blocks blocks={block.blocks} />
          </div>
        </details>
      );
    case 'code':
      return <CodeBlock block={block} />;
    case 'samples':
      return <Samples block={block} />;
    case 'endpoint':
      return (
        <p className='endpoint' id={block.id}>
          <b>{block.method}</b> <span>{block.path}</span>
        </p>
      );
    case 'lights':
      return <LightTable />;
    case 'check':
      return <CheckView id={block.id} name={block.name} />;
  }
}

function TableView({ block }: { block: BlockOf<'table'> }) {
  const labels = block.head.map(plain);
  const hasHead = labels.some(Boolean);
  // Wide tables become a list of cards on a phone; 2 columns still fit.
  const isWide = labels.length > 2;
  return (
    <div className='table-box' tabIndex={isWide ? undefined : 0}>
      <table id={block.id} className={isWide ? 'stack-table' : undefined}>
        {hasHead ? (
          <thead>
            <tr>
              {block.head.map((cell, i) => (
                <th key={i} scope='col'>
                  <Inline nodes={cell} />
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {block.rows.map((row) => (
            <tr key={row.id} id={row.id}>
              {row.cells.map((cell, i) => (
                <td key={i} data-label={labels[i]}>
                  <Inline nodes={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LightTable() {
  return (
    <div className='table-box'>
      <table className='stack-table'>
        <thead>
          <tr>
            <th scope='col' className='w-60'>
              Light
            </th>
            <th scope='col'>What it means</th>
            <th scope='col'>What to do</th>
          </tr>
        </thead>
        <tbody>
          {lightPatterns.map((pattern) => (
            <tr key={pattern.id} id={`light-${pattern.id}`}>
              <td>
                <div className='light-cell'>
                  <Lamp color={pattern.color} rhythm={pattern.rhythm} />
                  <span>{patternLabel(pattern)}</span>
                  <Trace color={pattern.color} rhythm={pattern.rhythm} />
                </div>
              </td>
              <td data-label='What it means'>{pattern.meaning}</td>
              <td data-label='What to do'>
                {pattern.action}{' '}
                <SmartLink href={`/help/${pattern.article}`}>{pattern.linkLabel}</SmartLink>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tabs({ block }: { block: BlockOf<'tabs'> }) {
  const [chosen, setChosen] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  // A search result can be inside a tab that isn't showing.
  useEffect(() => {
    const element = root.current!;
    const reveal = (event: Event) => {
      const at = [...element.querySelectorAll(':scope > .tab-panel')].findIndex((panel) =>
        panel.contains(event.target as Node)
      );
      if (at >= 0) setChosen(at);
    };
    element.addEventListener('reveal', reveal);
    return () => element.removeEventListener('reveal', reveal);
  }, []);
  const move = (event: React.KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const next = (chosen + by + block.items.length) % block.items.length;
    setChosen(next);
    root.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus();
  };
  return (
    <div className='tabs' id={block.id} ref={root}>
      <div className='tab-list' role='tablist' onKeyDown={move}>
        {block.items.map((item, i) => (
          <button
            key={item.id}
            type='button'
            role='tab'
            id={`${item.id}-tab`}
            aria-controls={item.id}
            aria-selected={i === chosen}
            tabIndex={i === chosen ? 0 : -1}
            onClick={() => setChosen(i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {block.items.map((item, i) => (
        <div
          key={item.id}
          id={item.id}
          role='tabpanel'
          aria-labelledby={`${item.id}-tab`}
          hidden={i !== chosen}
          className='tab-panel'
        >
          <Blocks blocks={item.blocks} />
        </div>
      ))}
    </div>
  );
}
