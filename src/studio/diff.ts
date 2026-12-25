export type Change = { type: 'same' | 'added' | 'removed'; text: string };
export type LineChange =
  | { type: 'same' | 'added' | 'removed'; text: string }
  | { type: 'changed'; words: Change[] };

/** The shortest edit from a to b, by longest common subsequence. */
function lcs(a: string[], b: string[]): Change[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  const same = (list: string[]): Change[] => list.map((text) => ({ type: 'same', text }));
  const middle: Change[] = [];
  const width = y.length + 1;
  const table = new Uint32Array((x.length + 1) * width);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      table[i * width + j] =
        x[i] === y[j]
          ? table[(i + 1) * width + j + 1]! + 1
          : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!);
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      middle.push({ type: 'same', text: x[i++]! });
      j++;
    } else if (j >= y.length || (i < x.length && table[(i + 1) * width + j]! >= table[i * width + j + 1]!))
      middle.push({ type: 'removed', text: x[i++]! });
    else middle.push({ type: 'added', text: y[j++]! });
  }
  return [...same(a.slice(0, start)), ...middle, ...same(end ? a.slice(-end) : [])];
}

/** Lines that changed, with the words that changed inside them. */
export function compare(before: string, after: string): LineChange[] {
  const lines = (text: string) => text.split('\n').filter((line) => line.trim());
  const out: LineChange[] = [];
  const changes = lcs(lines(before), lines(after));
  for (let i = 0; i < changes.length; ) {
    if (changes[i]!.type === 'same') {
      out.push(changes[i++]!);
      continue;
    }
    const removed: string[] = [];
    const added: string[] = [];
    for (; i < changes.length && changes[i]!.type !== 'same'; i++)
      (changes[i]!.type === 'removed' ? removed : added).push(changes[i]!.text);
    const pairs = Math.min(removed.length, added.length);
    for (let n = 0; n < pairs; n++) {
      const words = lcs(removed[n]!.split(/(\s+)/), added[n]!.split(/(\s+)/));
      const kept = words.filter((word) => word.type === 'same' && word.text.trim()).length;
      // Lines with little in common read better as 2 lines.
      if (kept * 3 >= words.filter((word) => word.text.trim()).length)
        out.push({ type: 'changed', words });
      else
        out.push(
          { type: 'removed', text: removed[n]! },
          { type: 'added', text: added[n]! }
        );
    }
    for (const text of removed.slice(pairs)) out.push({ type: 'removed', text });
    for (const text of added.slice(pairs)) out.push({ type: 'added', text });
  }
  return out;
}
