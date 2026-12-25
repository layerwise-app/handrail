import { useState } from 'react';
import type { BlockOf, SampleLanguage } from '~/markdown/types';
import { copyText } from './Guide';

const languageNames: Record<string, string> = {
  curl: 'curl',
  javascript: 'JavaScript',
  python: 'Python',
  json: 'JSON',
  text: 'Text',
  bash: 'Shell'
};

const token =
  /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|((?:^|\s)#[^\n]*|(?:^|\s)\/\/[^\n]*)|\b(const|let|await|for|of|in|new|return|import|with|as|if|print|true|false|null|True|False|curl)\b/g;

/** Just enough color: strings in teal, comments quiet, keywords bold. */
function Highlighted({ code }: { code: string }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const match of code.matchAll(token)) {
    if (match.index > at) out.push(code.slice(at, match.index));
    out.push(
      <span key={match.index} className={match[1] ? 'q' : match[2] ? 'c' : 'w'}>
        {match[0]}
      </span>
    );
    at = match.index + match[0].length;
  }
  out.push(code.slice(at));
  return <code>{out}</code>;
}

function CopyButton({ text }: { text: string }) {
  const [isCopied, setIsCopied] = useState(false);
  return (
    <button
      type='button'
      className='small-button'
      onClick={() =>
        void copyText(text).then(() => {
          setIsCopied(true);
          setTimeout(() => setIsCopied(false), 1800);
        })
      }
    >
      <span aria-live='polite'>{isCopied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

export function CodeBlock({ block }: { block: BlockOf<'code'> }) {
  return (
    <div className='code' id={block.id}>
      <div className='code-head'>
        <span>{block.title ?? languageNames[block.lang] ?? (block.lang || 'Code')}</span>
        <CopyButton text={block.v} />
      </div>
      <pre tabIndex={0}>
        <Highlighted code={block.v} />
      </pre>
    </div>
  );
}

export const LANG_KEY = 'handrail-lang';

function chooseLanguage(lang: SampleLanguage) {
  document.documentElement.dataset.lang = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Private windows may refuse. The choice still holds for this page.
  }
}

/** The same request in 3 languages. The choice applies to every sample, and is remembered. */
export function Samples({ block }: { block: BlockOf<'samples'> }) {
  return (
    <div className='code' id={block.id}>
      <div className='code-head'>
        <div className='lang-list' role='group' aria-label={`${block.title ?? 'Sample'} in`}>
          {block.items.map((item) => (
            <button
              key={item.lang}
              type='button'
              data-lang={item.lang}
              onClick={() => chooseLanguage(item.lang)}
            >
              {languageNames[item.lang]}
            </button>
          ))}
        </div>
      </div>
      {block.items.map((item) => (
        <div key={item.lang} className='sample relative' data-lang={item.lang}>
          <pre tabIndex={0} aria-label={`${block.title ?? 'Sample'} in ${languageNames[item.lang]}`}>
            <Highlighted code={item.v} />
          </pre>
          <div className='absolute -top-[2.375rem] right-1.5'>
            <CopyButton text={item.v} />
          </div>
        </div>
      ))}
    </div>
  );
}
