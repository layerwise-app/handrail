/** Words that carry no meaning in a question typed in a hurry. */
const stopwords = new Set(
  'a after an and are as at be been before but by can cant could did do does dont for from had has have how i if in into is it its just me my of on or our should so that the their them then there these they this to was we were what when where which who why will with would you your'.split(
    ' '
  )
);

export const isStopword = (word: string) => stopwords.has(word);

/** Lowercase, without accents, and with every kind of hyphen as a plain one. */
const plainText = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[\u2010-\u2015]/g, '-');

/** Lowercase words and part numbers, without accents: `TW-C1` stays 1 word. */
export function words(text: string): string[] {
  return (
    plainText(text)
      // Also halfway through typing it: "wi-f".
      .replace(/\bwi[\s-]f(?=i|$)/g, 'wif')
      // "5ghz" and "5 GHz" are the same 2 words.
      .replace(/(?<![a-z-])(\d+)([a-z]{2,})/g, '$1 $2')
      .match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []
  ).flatMap((word) =>
    // Split "under-sink" and "24-inch", but keep part numbers such as "tw-c1"
    // together, so "TW-C1" and "twc1" are the same word.
    /^[a-z]+(-[a-z]*)*\d/.test(word) ? [word.replaceAll('-', '')] : word.split('-')
  );
}

/**
 * Words with a hyphen that `words` splits, written together: "pre-filter" gives
 * "prefilter" and its parts. "Wi-Fi" and "TW-C1" are 1 word already, so they
 * aren't here.
 */
export function compounds(text: string): { joined: string; parts: string[] }[] {
  return (plainText(text).match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) ?? []).flatMap((word) => {
    const parts = words(word);
    return parts.length > 1 ? [{ joined: parts.join(''), parts }] : [];
  });
}

const irregular: Record<string, string> = {
  leaves: 'leaf',
  ran: 'run',
  running: 'run',
  runs: 'run',
  batteries: 'battery',
  bought: 'buy',
  sent: 'send',
  lit: 'light',
  broke: 'break',
  broken: 'break',
  frozen: 'freez',
  froze: 'freez',
  children: 'child'
};

/** A light stemmer: plurals, -ing, and -ed. Rough is fine; both sides use it. */
export function stem(word: string): string {
  if (irregular[word]) return irregular[word];
  if (word.length < 4 || /\d/.test(word)) return word;
  let out = word;
  if (/(ss|x|ch|sh)es$/.test(out)) out = out.slice(0, -2);
  else if (out.endsWith('ies') && out.length > 4) out = `${out.slice(0, -3)}y`;
  else if (/[^suai]s$/.test(out)) out = out.slice(0, -1);
  if (out.length > 5 && /[^aeio]ly$/.test(out)) out = out.slice(0, -2);
  if (out.length > 5 && out.endsWith('ing')) out = undouble(out.slice(0, -3));
  else if (out.length > 4 && out.endsWith('ed')) out = undouble(out.slice(0, -2));
  if (out.length > 4 && out.endsWith('e')) out = out.slice(0, -1);
  return out;
}

const undouble = (value: string) =>
  /([bdgmnprt])\1$/.test(value) ? value.slice(0, -1) : value;

/**
 * Edits between 2 words, with swapped neighbors counted once. Stops at `max`.
 * With `prefix`, letters left over at the end of `target` are free.
 */
export function distance(
  source: string,
  target: string,
  max: number,
  prefix = false
): number {
  if (source.length - target.length > max) return max + 1;
  if (!prefix && target.length - source.length > max) return max + 1;
  const columns = Math.min(target.length, source.length + max);
  let before: number[] = [];
  let previous = Array.from({ length: columns + 1 }, (_, i) => i);
  for (let i = 1; i <= source.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= columns; j++) {
      const same = source[i - 1] === target[j - 1];
      let cost = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (same ? 0 : 1)
      );
      if (
        i > 1 &&
        j > 1 &&
        source[i - 1] === target[j - 2] &&
        source[i - 2] === target[j - 1]
      )
        cost = Math.min(cost, before[j - 2]! + 1);
      current.push(cost);
      if (cost < best) best = cost;
    }
    if (best > max) return max + 1;
    before = previous;
    previous = current;
  }
  return prefix ? Math.min(...previous) : previous[columns]!;
}

/** How many typos a word this long may hold. */
export const allowedTypos = (length: number) =>
  length < 4 ? 0 : length < 8 ? 1 : 2;
