import type { SearchRecord } from './records';
import { allowedTypos, distance, isStopword, stem, words } from './text';

export type IndexedArticle = {
  /** Path, such as /help/fit-the-tap-sensor. */
  p: string;
  t: string;
  d: string;
  /** Section title. */
  s: string;
};

export type SearchIndex = {
  v: string;
  articles: IndexedArticle[];
  /** The records of each article, in the same order as `articles`. */
  records: SearchRecord[][];
  synonyms: string[][];
};

export type SearchHit = {
  article: IndexedArticle;
  record: SearchRecord;
  score: number;
};

export type SearchResult = {
  hits: SearchHit[];
  /** Stemmed words that count as a match, for marking them in the text. */
  terms: Set<string>;
};

type Line = {
  article: number;
  record: SearchRecord;
  /** word -> how often */
  text: Map<string, number>;
  heading: Set<string>;
  /** Names of a table row's columns, such as "price". */
  columns: Set<string>;
  /** Stemmed words in order, for phrases. */
  run: string;
  headingRun: string;
  length: number;
};

type Expansion = Map<string, number>;

const stems = (text: string) => words(text).map(stem);
const runOf = (list: string[]) => ` ${list.join(' ')} `;

export type Engine = ReturnType<typeof createEngine>;

/** Builds an in-memory index. Used by the browser, the results page, and tests. */
export function createEngine(index: SearchIndex) {
  const lines: Line[] = [];
  const byTerm = new Map<string, Set<number>>();
  /** How many lines say a word themselves, not counting their article's title. */
  const said = new Map<string, number>();
  const titles = index.articles.map((article) => stems(article.t));
  // The address often holds a word the title leaves out, such as "winter".
  const titleSets = titles.map(
    (title, i) => new Set([...title, ...stems(index.articles[i]!.p.split('/').at(-1)!)])
  );
  const titleRuns = titles.map(runOf);
  const firstLine: number[] = [];
  /** "prefilter" -> "pre", "filter", for words the articles write with a hyphen. */
  const joined = new Map<string, string[]>();

  const note = (term: string, line: number) => {
    const found = byTerm.get(term);
    if (found) found.add(line);
    else byTerm.set(term, new Set([line]));
  };

  index.records.forEach((records, article) => {
    firstLine.push(lines.length);
    const summary: SearchRecord = {
      i: '',
      k: 'p',
      t: index.articles[article]!.d
    };
    for (const record of [summary, ...records]) {
      const at = lines.length;
      const list = stems(record.k === 'h' ? '' : record.t);
      const heading = record.h ? stems(record.h) : [];
      const columns = record.c ? stems(record.c) : [];
      const text = new Map<string, number>();
      for (const [word] of `${record.t} ${record.h ?? ''}`.toLowerCase().matchAll(/[a-z]+(?:-[a-z]+)+/g))
        joined.set(word.replaceAll('-', ''), word.split('-'));
      for (const term of list) text.set(term, (text.get(term) ?? 0) + 1);
      lines.push({
        article,
        record,
        text,
        heading: new Set(heading),
        columns: new Set(columns),
        run: runOf(list),
        headingRun: runOf(heading),
        length: list.length
      });
      for (const term of new Set([...text.keys(), ...heading])) {
        note(term, at);
        said.set(term, (said.get(term) ?? 0) + 1);
      }
      for (const term of columns) note(term, at);
      for (const term of titleSets[article]!) note(term, at);
    }
  });

  const idf = (term: string) =>
    Math.log(1 + lines.length / (1 + (said.get(term) ?? 0)));

  const groups = index.synonyms.map((group) =>
    group.map((entry) => stems(entry)).filter((entry) => entry.length)
  );

  // Synonyms count as known words, so "fuacet" gets to "faucet" and on to "tap".
  const vocabulary = [...new Set([...byTerm.keys(), ...groups.flat(2)])].sort();

  const cache = new Map<string, SearchResult>();

  /** Known words a typed word may stand for, each with how sure we are. */
  function expand(raw: string, isLast: boolean): Expansion {
    const out: Expansion = new Map();
    const put = (term: string, weight: number) => {
      if (weight > (out.get(term) ?? 0)) out.set(term, weight);
    };
    const term = stem(raw);
    if (vocabulary[lowerBound(vocabulary, term)] === term) put(term, 1);
    if (isLast || raw.length >= 3) {
      for (const root of new Set([raw, term]))
        for (let i = lowerBound(vocabulary, root); i < vocabulary.length; i++) {
          const word = vocabulary[i]!;
          if (!word.startsWith(root)) break;
          if (word !== term)
            put(word, (isLast ? 0.85 : 0.6) * (0.5 + (0.5 * root.length) / word.length));
        }
    }
    // 3 letters such as "drp" get 1 typo when they mean nothing as they are.
    const typos = raw.length === 3 && !out.size ? 1 : allowedTypos(raw.length);
    const sure = [...out.values()].some((weight) => weight >= 0.75);
    if (typos && !sure && !/\d/.test(raw)) {
      // Swapped letters are the likeliest slip: "fuac" is on its way to "faucet".
      const swaps = [...raw].slice(1).map(
        (_, i) => raw.slice(0, i) + raw[i + 1] + raw[i] + raw.slice(i + 2)
      );
      for (const word of vocabulary) {
        // People rarely get the first letter wrong; allow it on long words only.
        if (word[0] !== term[0] && (raw.length < 5 || word[1] !== term[1] && word[0] !== term[1]))
          continue;
        const whole = distance(term, word, typos);
        if (whole <= typos) put(word, 0.8 - 0.15 * whole);
        else if (isLast && raw.length >= 4) {
          const partial = distance(raw, word, typos, true);
          if (swaps.some((swap) => word.startsWith(swap))) put(word, 0.65);
          else if (partial <= typos) put(word, 0.55 - 0.15 * partial);
        }
      }
    }
    return out;
  }

  function search(input: string, limit = 8): SearchResult {
    const query = input.trim().slice(0, 120);
    const key = `${limit}:${input.slice(0, 121)}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const typed = words(
      // "How long", "how often": the answer is a number, not these words.
      query.replace(/\bhow (long|often|many|much|far|old|big)\b/gi, ' ').trim() || query
    ).flatMap((word) => joined.get(word) ?? [word]);
    const isOpen = !/\s$/.test(input);
    const meaningful = typed.filter((word, i) =>
      i === typed.length - 1 && isOpen && typed.length === 1 ? true : !isStopword(word)
    );
    const used = meaningful.length ? meaningful : typed;
    const terms = new Set<string>();
    const result: SearchResult = { hits: [], terms };
    if (!used.length) return result;

    const expansions = used.map((word, i) =>
      expand(word, isOpen && i === used.length - 1)
    );
    // Each typed word also stands for its synonyms, typos included.
    const known = expansions.map((expansion, i) => {
      const best = [...expansion].sort((a, b) => b[1] - a[1])[0];
      return best && best[1] >= 0.6 ? best[0] : stem(used[i]!);
    });
    /** Synonyms of 2 or more words. They count only where the words stand together. */
    const phrases: string[][][] = used.map(() => []);
    for (const group of groups)
      for (const entry of group) {
        const at = known.findIndex((_, i) =>
          entry.every((word, j) => known[i + j] === word || stem(used[i + j] ?? '') === word)
        );
        if (at < 0) continue;
        for (const other of group) {
          if (other === entry) continue;
          for (let i = at; i < at + entry.length; i++) {
            if (other.length > 1) phrases[i]!.push(other);
            else if (byTerm.has(other[0]!)) {
              // As sure as we are of the word it stands for.
              const sure = 0.9 * (expansions[i]!.get(known[i]!) ?? 1);
              if (sure > (expansions[i]!.get(other[0]!) ?? 0)) expansions[i]!.set(other[0]!, sure);
            }
          }
        }
      }

    // Words only the synonyms know have done their part.
    for (const expansion of expansions)
      for (const term of expansion.keys()) if (!byTerm.has(term)) expansion.delete(term);

    // `score` finds the article, with help from its title. `own` finds the line
    // in it, from the line's words alone. Rare words count for more in both.
    type Found = { score: number; matched: number; own: number; ownMatched: number; sure: number };
    const scores = new Map<number, Found>();
    const shares = expansions.map((expansion) => {
      const rarest = [...expansion].map(([term, sureness]) => sureness * idf(term));
      return rarest.length ? Math.max(...rarest) : Math.log(1 + lines.length) * 0.6;
    });
    /** How much of the search each article covers, over all its lines. */
    const reach: number[][] = [];
    const all = shares.reduce((sum, share) => sum + share, 0);
    expansions.forEach((expansion, i) => {
      const best = new Map<number, { score: number; own: number; sure: number; share: number }>();
      const put = (at: number, weight: number, sure: number, said: number, heading: number, title: number, share = 1) => {
        const previous = best.get(at);
        best.set(at, {
          score: Math.max(weight * (said + 1.1 * heading + 1.5 * title), previous?.score ?? 0),
          own: Math.max(weight * (said + 0.35 * heading), previous?.own ?? 0),
          sure: Math.max(sure, previous?.sure ?? 0),
          share: Math.max(share, previous?.share ?? 0)
        });
      };
      const saidIn = (line: Line, count: number) =>
        count ? (1.5 * count) / (count + 0.4 + (0.6 * line.length) / 28) : 0;
      for (const [term, sureness] of expansion) {
        if (sureness >= 0.4) terms.add(term);
        for (const at of byTerm.get(term) ?? []) {
          const line = lines[at]!;
          const count = line.text.get(term) ?? 0;
          const heading = Number(line.heading.has(term));
          const title = Number(titleSets[line.article]!.has(term));
          // The name of a column says little about 1 row.
          const isColumn = !count && !heading && !title;
          put(
            at,
            sureness * idf(term),
            sureness,
            saidIn(line, count) + (line.columns.has(term) ? 0.3 : 0),
            heading,
            title,
            isColumn ? 0.3 : 1
          );
        }
      }
      for (const words of phrases[i]!) {
        const run = runOf(words);
        const rarity = Math.max(...words.map(idf));
        for (const at of byTerm.get(words[0]!) ?? []) {
          const line = lines[at]!;
          const isIn = [line.run, line.headingRun, titleRuns[line.article]!].map((text) => text.includes(run));
          if (!isIn.includes(true)) continue;
          for (const word of words) terms.add(word);
          put(at, 0.9 * rarity, 0.9, saidIn(line, Number(isIn[0])), Number(isIn[1]), Number(isIn[2]));
        }
      }
      for (const [at, { score, own, sure, share }] of best) {
        const article = lines[at]!.article;
        const inArticle = (reach[article] ??= expansions.map(() => 0));
        inArticle[i] = Math.max(inArticle[i]!, shares[i]! * share);
        const total = scores.get(at) ?? { score: 0, matched: 0, own: 0, ownMatched: 0, sure: 0 };
        total.score += score;
        total.matched += shares[i]! * share;
        total.own += own;
        total.ownMatched += own ? shares[i]! * share : 0;
        total.sure = Math.max(total.sure, sure);
        scores.set(at, total);
      }
    });

    const phrase = runOf(known).slice(0, isOpen ? -1 : undefined);
    const isPhrase = known.length > 1;
    // The same words in a row, small ones included, as in "waiting to be paired".
    const exact = typed.length > used.length ? runOf(typed.map(stem)).slice(0, isOpen ? -1 : undefined) : '';
    const articles = new Map<number, { score: number; at: number; own: number }>();
    for (const [at, found] of scores) {
      // 1 vague match out of several words is a guess, not an answer.
      if (found.sure < 0.75 && found.matched < all * 0.99) continue;
      const line = lines[at]!;
      const isFirst = at === firstLine[line.article];
      const inArticle = reach[line.article]!.reduce((sum, share) => sum + share, 0);
      let score = found.score * ((found.matched + inArticle) / 2 / all) ** 2;
      let own = found.own * (found.ownMatched / all);
      const title = titleRuns[line.article]!;
      if (isPhrase) {
        if (title.includes(phrase)) score *= 1.6;
        if (line.headingRun.includes(phrase)) score *= 1.4;
        if (line.run.includes(phrase)) {
          score *= 1.5;
          own *= 1.5;
        }
      }
      if (exact && isPhrase) {
        if ([title, line.headingRun, line.run].some((run) => run.includes(exact)))
          score *= typed.length > 2 ? 6 : 2;
        if (line.run.includes(exact)) own *= 2;
      }
      if (title.startsWith(phrase)) score *= 1.15;
      if (line.record.k === 'c') {
        score *= 0.7;
        own *= 0.7;
      }
      if (line.record.k === 'h') own *= 0.6;
      // An article that only shares its title with the search is a weaker answer.
      if (!found.own) score *= isFirst ? 0.9 : 0.6;
      // When the title says it all, as in "warranty", the summary answers best.
      const isTitle = known.every((word) => titleSets[line.article]!.has(word));
      if (isFirst) own = isTitle ? own + 100 : own * 1.05 + 0.01;
      // Most people who search aren't here for the API.
      if (index.articles[line.article]!.p.startsWith('/developers/')) score *= 0.65;
      const best = articles.get(line.article);
      articles.set(line.article, {
        score: Math.max(score, best?.score ?? 0),
        ...(best && best.own >= own ? { at: best.at, own: best.own } : { at, own })
      });
    }

    const ranked = [...articles].sort((a, b) => b[1].score - a[1].score || a[0] - b[0]);
    const top = ranked[0]?.[1].score ?? 0;
    for (const [article, { score, at }] of ranked) {
      if (score < top * 0.12 || result.hits.length === limit) break;
      result.hits.push({ article: index.articles[article]!, record: lines[at]!.record, score });
    }
    if (cache.size > 200) cache.clear();
    cache.set(key, result);
    return result;
  }

  return { search, index };
}

function lowerBound(list: string[], value: string) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (list[middle]! < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Whether a word on the page is one of the words found. "Ring" isn't "O-ring". */
export function isMatch(piece: string, terms: Set<string>): boolean {
  const parts = words(piece).map(stem);
  return /^[a-z]-/i.test(piece) && parts.length > 1
    ? parts.every((word) => terms.has(word))
    : parts.some((word) => terms.has(word));
}

/** Splits text into runs, marking the words that matched the search. */
export function markText(
  text: string,
  terms: Set<string>
): { v: string; hit: boolean }[] {
  const out: { v: string; hit: boolean }[] = [];
  for (const piece of text.split(/([A-Za-z0-9À-ÿ]+(?:[-'’][A-Za-z0-9]+)*)/)) {
    if (!piece) continue;
    const hit = isMatch(piece, terms);
    const last = out.at(-1);
    if (last && last.hit === hit) last.v += piece;
    else out.push({ v: piece, hit });
  }
  return out;
}
