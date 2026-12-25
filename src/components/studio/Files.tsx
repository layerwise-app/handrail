import { useState } from 'react';
import { readZip } from '~/server/zip';
import type { ImportPlan } from '~/studio/types';
import { Compare } from './Compare';
import { messageOf, useChange, useStudio } from './context';

type TextFile = { name: string; text: string };
const actions = { new: 'New draft', change: 'Changes', same: 'No changes', problem: 'Can’t import' };

async function readFiles(list: File[]): Promise<TextFile[]> {
  const out: TextFile[] = [];
  for (const file of list) {
    if (/\.zip$/i.test(file.name)) {
      for (const item of await readZip(new Uint8Array(await file.arrayBuffer())))
        // The changelog in an export is a copy to keep; articles come back in.
        if (item.name.endsWith('.md') && !item.name.startsWith('changelog/')) out.push(item);
    } else if (/\.(md|markdown|txt)$/i.test(file.name)) out.push({ name: file.name, text: await file.text() });
  }
  return out;
}

export function FilesScreen() {
  const { notify, call } = useStudio();
  const { run, isBusy } = useChange();
  const [files, setFiles] = useState<TextFile[]>([]);
  const [plan, setPlan] = useState<ImportPlan[] | null>(null);
  const [isReading, setIsReading] = useState(false);
  const count = plan?.filter((item) => item.action === 'new' || item.action === 'change').length ?? 0;

  const download = async () => {
    const result = await run('exportAll', undefined);
    if (!result.ok) return;
    const bytes = Uint8Array.from(atob(result.value.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = result.value.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    notify(`${result.value.name} is in your downloads`);
  };

  const preview = async (list: File[]) => {
    setIsReading(true);
    try {
      const found = await readFiles(list);
      if (!found.length) return notify('No Markdown files in there. Choose .md files, or a .zip of them.');
      setPlan(await call('previewImport', { files: found }));
      setFiles(found);
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setIsReading(false);
    }
  };

  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Import and export</h1>
          <p>Everything you write is Markdown, and it’s yours to take along.</p>
        </div>
      </header>
      <section className='st-section'>
        <h2>Export</h2>
        <p className='st-lead'>1 Markdown file for each article and changelog entry, drafts too, in a ZIP.</p>
        <button type='button' className='button' disabled={isBusy} onClick={() => void download()}>
          Download everything
        </button>
      </section>
      <section className='st-section'>
        <h2>Import</h2>
        <p className='st-lead'>
          Choose Markdown files or an exported ZIP. You see what would change first, and nothing is published: files
          become drafts.
        </p>
        <label className='button'>
          <input
            type='file'
            multiple
            accept='.md,.markdown,.txt,.zip'
            className='sr-only'
            onChange={(event) => {
              const list = [...(event.target.files ?? [])];
              event.target.value = '';
              void preview(list);
            }}
          />
          {isReading ? 'Reading…' : 'Choose files'}
        </label>
        {plan ? (
          <div className='st-plan'>
            <ul>
              {plan.map((item) => (
                <li key={item.file}>
                  <details className='details'>
                    <summary>
                      <span>
                        <strong>{item.title}</strong>
                        <span className='quiet'>
                          {item.file}. {item.message}
                        </span>
                      </span>
                      <span className={`tag ${item.action === 'new' ? 'on' : item.action === 'problem' ? 'dashed' : ''}`}>
                        {actions[item.action]}
                      </span>
                    </summary>
                    <Compare
                      before={{ title: item.title, summary: '', body: item.before }}
                      after={{ title: item.title, summary: '', body: item.after }}
                    />
                  </details>
                </li>
              ))}
            </ul>
            <div className='ed-row'>
              <button
                type='button'
                className='button primary'
                disabled={isBusy || !count}
                onClick={() =>
                  void run('applyImport', { files }).then((result) => {
                    if (!result.ok) return;
                    notify(`${result.value.added} added and ${result.value.changed} changed, as drafts`);
                    setPlan(null);
                  })
                }
              >
                {count ? `Import ${count} as drafts` : 'Nothing to import'}
              </button>
              <button type='button' className='button quiet' onClick={() => setPlan(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
