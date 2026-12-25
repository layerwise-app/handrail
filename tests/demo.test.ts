import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { demoCall } from '~/studio/demo';
import { ops, type OpName } from '~/studio/ops';
import { files, outbox, writes } from './worker';

const reads = ['overview', 'tree', 'getArticle', 'checkArticle', 'listVersions', 'getVersion', 'listChanges', 'getChange', 'listSynonyms', 'listGaps', 'listFeedback', 'listMedia', 'listPeople', 'getSettings', 'exportAll'];

test('The demo writes nothing, whatever is called', async () => {
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network in the demo'));
  const before = writes.length;
  const inputs: Partial<Record<OpName, unknown>> = {
    getArticle: { id: 'fit-the-tap-sensor' },
    checkArticle: { id: 'fit-the-tap-sensor' },
    listVersions: { id: 'fit-the-tap-sensor' },
    getVersion: { id: 'fit-the-tap-sensor:1' },
    getChange: { id: ((await demoCall('listChanges'))[0]!).id }
  };
  for (const name of Object.keys(ops) as OpName[]) {
    const run = (demoCall as (name: string, input: unknown) => Promise<unknown>)(name, inputs[name] ?? { id: 'fit-the-tap-sensor' });
    if (reads.includes(name)) await expect(run, name).resolves.toBeDefined();
    else await expect(run, name).rejects.toThrow('nothing is saved');
  }
  expect(network).not.toHaveBeenCalled();
  expect([writes.length - before, outbox.length, files.size]).toEqual([0, 0, 0]);
});

test('The demo has no way to reach the database', () => {
  for (const file of ['src/studio/demo.ts', 'src/routes/demo.tsx', 'src/routes/demo.$.tsx'])
    expect(readFileSync(file, 'utf8'), file).not.toMatch(/from '(~\/db|cloudflare:workers|~\/studio\/studio\.functions|~\/server\/(store|public|team|forms))/);
});
