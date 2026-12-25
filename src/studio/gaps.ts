import { isStopword, stem, words } from '~/search/text';
import type { Gap } from './types';

type Row = {
  query: string;
  count: number;
  results: number;
  clicks: number;
  lastAt: number;
};

/**
 * Groups searches that ask for the same thing. Each query becomes a sorted set
 * of stems, with every synonym replaced by the first word of its group, so
 * "faucet dripping" and "tap drips" land together.
 */
export function groupGaps(rows: Row[], synonyms: string[][]): Gap[] {
  const canonical = synonyms.map((group) =>
    group.map((entry) => words(entry).map(stem).join(' '))
  );
  const meaning = (query: string) => {
    let text = ` ${words(query)
      .filter((word) => !isStopword(word))
      .map(stem)
      .join(' ')} `;
    for (const group of canonical)
      for (const entry of group.slice(1))
        text = text.replaceAll(` ${entry} `, ` ${group[0]} `);
    return [...new Set(text.trim().split(' '))].sort().join(' ') || query;
  };
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = meaning(row.query);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()]
    .map((group): Gap => {
      const sorted = [...group].sort((a, b) => b.count - a.count);
      return {
        label: sorted[0]!.query,
        queries: sorted.map(({ query, count }) => ({ query, count })),
        count: sorted.reduce((sum, row) => sum + row.count, 0),
        reason: sorted.some((row) => row.results === 0) ? 'nothing' : 'ignored',
        lastAt: Math.max(...sorted.map((row) => row.lastAt))
      };
    })
    .sort(
      (a, b) =>
        Number(b.reason === 'nothing') - Number(a.reason === 'nothing') ||
        b.count - a.count
    );
}
