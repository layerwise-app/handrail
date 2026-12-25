import { useMemo } from 'react';
import { compare } from '~/studio/diff';
import type { ArticleDraft } from '~/studio/types';

const asText = (draft: Pick<ArticleDraft, 'title' | 'summary' | 'body'>) =>
  `${draft.title}\n${draft.summary}\n${draft.body}`;

/** What changed between 2 copies, word by word. Long runs without changes are folded. */
export function Compare({
  before,
  after
}: {
  before: Pick<ArticleDraft, 'title' | 'summary' | 'body'>;
  after: Pick<ArticleDraft, 'title' | 'summary' | 'body'>;
}) {
  const lines = useMemo(() => compare(asText(before), asText(after)), [before, after]);
  if (lines.every((line) => line.type === 'same'))
    return <p className='st-diff'>Both copies say the same.</p>;
  const isNear = (at: number) =>
    lines.slice(Math.max(0, at - 1), at + 2).some((line) => line.type !== 'same');
  return (
    <div className='st-diff'>
      {lines.map((line, i) => {
        if (line.type === 'changed')
          return (
            <p key={i} className='changed'>
              {line.words.map((word, n) =>
                word.type === 'same' ? (
                  word.text
                ) : word.type === 'added' ? (
                  <ins key={n}>{word.text}</ins>
                ) : (
                  <del key={n}>{word.text}</del>
                )
              )}
            </p>
          );
        if (line.type === 'added') return <p key={i} className='changed'><ins>{line.text}</ins></p>;
        if (line.type === 'removed') return <p key={i} className='changed'><del>{line.text}</del></p>;
        if (isNear(i)) return <p key={i}>{line.text}</p>;
        return isNear(i - 1) || i === 0 ? (
          <p key={i} className='fold'>
            …
          </p>
        ) : null;
      })}
    </div>
  );
}
