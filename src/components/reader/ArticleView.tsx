import { Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { longDate } from '~/lib/dates';
import type { Block } from '~/markdown/types';
import type { ArticlePage, ContentsSection } from '~/server/public';
import { Blocks } from './Blocks';
import { AssetContext } from './Figure';
import { AnswerForm } from './Forms';
import { SmartLink } from './Inline';
import { headingsOf, OnThisPage, Rail, useCurrentHeading } from './Rail';

export function ArticleView({
  article,
  contents
}: {
  article: ArticlePage;
  contents: ContentsSection[];
}) {
  const headings = useMemo(() => headingsOf(article.blocks), [article.blocks]);
  const isDev = article.kind === 'developer';
  const sections = contents.filter((section) => section.kind === article.kind);
  const flat = sections.flatMap((section) => section.articles);
  const at = flat.findIndex((item) => item.slug === article.slug);
  const previous = flat[at - 1];
  const next = at >= 0 ? flat[at + 1] : undefined;

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetch('/api/view', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ article: article.id })
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [article.id]);

  return (
    <div className='reader'>
      <Rail
        contents={contents}
        sectionId={article.section.id}
        slug={article.slug}
        headings={headings}
      />
      <article className={`article ${isDev ? 'dev' : ''}`}>
        <header className='article-head'>
          <p className='crumbs'>
            <Link to='/' hash={isDev ? 'contents' : article.section.id}>
              {article.section.title}
            </Link>
          </p>
          <h1 className='title'>{article.title}</h1>
          <p className='lede'>{article.summary}</p>
          <div className='article-meta'>
            <span>Changed {longDate(article.changedAt)}</span>
            <a href={`${article.path}.md`}>Read as Markdown</a>
            <button type='button' className='js-only print-button' onClick={() => window.print()}>
              Print
            </button>
          </div>
        </header>
        <SmallOnThisPage headings={headings} />
        <AssetContext value={article.assets}>
          {isDev ? (
            <DevBody blocks={article.blocks} />
          ) : (
            <div className='article-body prose'>
              <Blocks blocks={article.blocks} />
            </div>
          )}
        </AssetContext>
        <div className='article-foot'>
          <AnswerForm articleId={article.id} path={article.path} />
          {article.related.length ? (
            <section className='related'>
              <h2>Related</h2>
              <ul>
                {article.related.map((item) => (
                  <li key={item.path}>
                    <SmartLink href={item.path}>
                      <strong>{item.title}</strong>
                      <span>{item.summary}</span>
                    </SmartLink>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <nav className='pager' aria-label='Previous and next'>
            {previous ? (
              <SmartLink href={previous.path}>
                <small>Previous</small>
                {previous.title}
              </SmartLink>
            ) : null}
            {next ? (
              <SmartLink href={next.path} className='next'>
                <small>Next</small>
                {next.title}
              </SmartLink>
            ) : null}
          </nav>
        </div>
      </article>
    </div>
  );
}

function SmallOnThisPage({ headings }: { headings: ReturnType<typeof headingsOf> }) {
  const current = useCurrentHeading(headings);
  const [isOpen, setIsOpen] = useState(false);
  if (headings.length < 2) return null;
  return (
    <details
      className='details on-page-small'
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary>On this page</summary>
      <OnThisPage headings={headings} current={current} onPick={() => setIsOpen(false)} />
    </details>
  );
}

/** Words on the left, the code they describe on the right. */
function DevBody({ blocks }: { blocks: Block[] }) {
  const rows: Block[][] = [[]];
  for (const block of blocks) {
    if (block.type === 'heading' && block.level === 2) rows.push([]);
    rows.at(-1)!.push(block);
  }
  return (
    <div className='prose'>
      {rows
        .filter((row) => row.length)
        .map((row) => {
          const isCode = (block: Block) => block.type === 'code' || block.type === 'samples';
          const code = row.filter(isCode);
          return (
            <section key={row[0]!.id} className='dev-row'>
              <div className='dev-text'>
                <Blocks blocks={row.filter((block) => !isCode(block))} />
              </div>
              {code.length ? (
                <div className='dev-code'>
                  <Blocks blocks={code} />
                </div>
              ) : null}
            </section>
          );
        })}
    </div>
  );
}
