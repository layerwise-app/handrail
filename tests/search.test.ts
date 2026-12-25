import { gzipSync } from 'node:zlib';
import { beforeAll, expect, test } from 'vitest';
import { markText, type Engine, type SearchHit } from '~/search/engine';
import { stem, words } from '~/search/text';
import { getEngine, getIndexJson } from '~/server/store';
import { start } from './helpers';

/**
 * What people type, the article that answers it, where in it they land, and
 * words from that line. "start" is the top of the article; "row" and "text" are
 * a table row and a paragraph; a number is a step.
 */
const questions: [string, string, 'start' | 'row' | 'text' | number, RegExp][] = [
  ['water is slow', 'slow-water-flow', 'start', /./],
  ['fuacet sensor wont pair', 'sensor-not-connecting', 'start', /./],
  ['orange light blinking', 'light-patterns', 'row', /amber/i],
  ['how often change filter', 'when-to-change-your-filter', 'start', /12 months/],
  ['replace cartrige', 'replace-the-main-cartridge', 'start', /./],
  ['red light flashing fast', 'light-patterns', 'row', /leak/i],
  ['prefilter how long does it last', 'when-to-change-your-filter', 'start', /6 months/],
  ['refund how many days', 'return-something', 'text', /60 days|5 business days/],
  ['shipping to alaska', 'shipping-times-and-costs', 'row', /Alaska/],
  ['wifi 5ghz', 'connect-to-wifi', 'start', /2\.4 GHz/],
  ['battery type sensor', 'replace-the-sensor-battery', 'start', /CR2032/],
  ['does it remove lead', 'what-tidewell-removes', 'start', /lead/i],
  ['faucet too thick for clamp', 'which-tap-do-i-have', 'row', /liner/i],
  ['puddle under sink', 'leaks-and-drips', 'text', /under the sink/],
  ['reset to factory settings', 'factory-reset', 'start', /./],
  ['cancel my order', 'track-or-change-an-order', 'start', /cancel/i],
  ['warrenty how long', 'warranty-coverage', 'start', /years/],
  ['cloudy water', 'cloudy-or-odd-taste', 'start', /cloudy|air/i],
  ['flush after new filter', 'flush-a-new-filter', 'start', /./],
  ['add my family to the app', 'share-with-your-household', 'start', /./],
  ['turn off notifications', 'change-notifications', 'text', /turn off/],
  ['blue ring hose', 'connect-the-hoses', 3, /blue.ring/i],
  ['winter cabin freezing', 'going-away-and-winter', 'start', /freez|32|40/i],
  ['price of o-ring', 'order-replacement-parts', 'row', /O-ring/],
  ['api rate limit', 'events-and-errors', 'text', /60/],
  // The whole task: from its first step, never from the middle.
  ['replace filter', 'replace-the-main-cartridge', 'start', /./],
  ['how do i replace the filter', 'replace-the-main-cartridge', 'start', /./],
  ['change cartridge', 'replace-the-main-cartridge', 'start', /./],
  ['install', 'install-the-filter-unit', 'start', /./],
  // Words about 1 step still land there.
  ['O-ring groove', 'clean-the-sensor-and-housing', 3, /groove for the O-ring/],
  ['loosen the housing', 'replace-the-main-cartridge', 3, /wrench/]
];

const landing = (hit: SearchHit | undefined) =>
  !hit ? 'nothing' : !hit.record.i ? 'start' : (hit.record.n ?? (hit.record.k === 'r' ? 'row' : 'text'));

let engine: Engine;
beforeAll(async () => {
  await start();
  engine = await getEngine();
});

test('Every question opens the right article at the right place', () => {
  const missed = questions.flatMap(([query, slug, place, words]) => {
    const hit = engine.search(query).hits[0];
    const line = `${hit?.record.h ?? ''} ${hit?.record.t}`;
    return hit?.article.p.endsWith(`/${slug}`) && landing(hit) === place && words.test(line)
      ? []
      : [`${query} → ${hit?.article.p}, ${landing(hit)}: ${line.slice(0, 120)}`];
  });
  expect(missed).toEqual([]);
});

test('A title opens its article at the start', () => {
  for (const { t, p } of engine.index.articles) {
    const [hit] = engine.search(t).hits;
    expect([hit?.article.p, landing(hit)], t).toEqual([p, 'start']);
  }
});

/** Letters and digits only, so "Wi-Fi", "wi fi", and "wifi" compare as equal. */
const bare = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
/** Everything a reader sees of a result, and its section. */
const shown = ({ article, record }: SearchHit) =>
  bare([article.t, article.d, article.s, article.p, record.h, record.c, record.t].join(' '));

test('Every word in a title, section, heading, or part number finds a line that says it', () => {
  const { articles, records } = engine.index;
  const texts = [
    ...articles.flatMap((article) => [article.t, article.s]),
    ...records.flat().flatMap((record) => record.h ?? []),
    ...records.flat().flatMap((record) => record.t.match(/\b(?:TW|TS)-[A-Z]*\d+\b|\bCR2032\b/g) ?? [])
  ];
  const typed = new Set<string>();
  for (const word of texts.join(' ').split(/\s+/)) {
    const clean = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!clean) continue;
    typed.add(clean);
    // With the hyphen, with a space, and written together.
    if (clean.includes('-')) typed.add(clean.replaceAll('-', ' ')).add(clean.replaceAll('-', ''));
  }
  expect(typed.size).toBeGreaterThan(300);
  // "networks" may find "network": the same word, by its stem.
  const says = (hit: SearchHit, word: string) =>
    shown(hit).includes(bare(word)) || words(word).every((part) => shown(hit).includes(stem(part)));
  const missed = [...typed].flatMap((word) =>
    // Typed so far, and typed in full: the last word counts as cut short until a space.
    [word, `${word} `, word.toLowerCase()].filter(
      (query) => !engine.search(query).hits.slice(0, 3).some((hit) => says(hit, word))
    )
  );
  expect(missed).toEqual([]);
});

/** Single words customers type, and an article that has to be in the first 3. */
const customerWords: Record<string, RegExp> = {
  wifi: /connect-to-wifi/,
  'wi-fi': /connect-to-wifi/,
  'wi fi': /connect-to-wifi/,
  internet: /wifi/,
  bluetooth: /pair|sensor|app/,
  password: /wifi|app|household/,
  app: /app/,
  phone: /./,
  faucet: /tap/,
  spigot: /tap/,
  filter: /filter/,
  prefilter: /pre-filter/,
  cartridge: /cartridge/,
  oring: /order-replacement-parts|leaks/,
  'o ring': /order-replacement-parts|leaks/,
  twc1: /cartridge|filter|parts/,
  'tw c1': /cartridge|filter|parts/,
  undersink: /./,
  adapter: /half-inch/,
  hose: /hoses/,
  pipe: /hoses/,
  leak: /leaks/,
  leaking: /leaks/,
  drip: /leaks/,
  dripping: /leaks/,
  puddle: /leaks/,
  shutoff: /light-patterns|leaks/,
  'shut-off': /light-patterns|leaks/,
  slow: /slow-water/,
  pressure: /slow-water|before-you-install/,
  smell: /cloudy/,
  taste: /cloudy/,
  cloudy: /cloudy/,
  lead: /removes/,
  chlorine: /removes/,
  battery: /battery/,
  led: /light/,
  blinking: /light/,
  orange: /light|filter/,
  red: /light/,
  reset: /factory-reset/,
  pairing: /pair/,
  offline: /./,
  refund: /return/,
  shipping: /shipping/,
  delivery: /shipping/,
  tracking: /track/,
  warranty: /warranty/,
  broken: /warranty|./,
  recycle: /recycle/,
  freezing: /winter/,
  update: /update/,
  uninstall: /uninstall/
};

test('Common customer words, each typed alone, find their article', () => {
  expect(Object.keys(customerWords).length).toBeGreaterThanOrEqual(40);
  const missed = Object.entries(customerWords).flatMap(([word, path]) => {
    const top = engine.search(word).hits.slice(0, 3).map((hit) => hit.article.p);
    return top.some((p) => path.test(p)) ? [] : [`${word} → ${top.join(', ') || 'nothing'}`];
  });
  expect(missed).toEqual([]);
});

test('Wi-Fi keeps its results through every letter', () => {
  for (const query of ['w', 'wi', 'wi ', 'wi-', 'wi-f', 'wi f', 'wi-fi', 'wi fi', 'wif', 'WiFi', 'Wi\u2011Fi'])
    expect(engine.search(query).hits.length, query).toBeGreaterThan(0);
});

test('Words with a hyphen are marked however they were typed', () => {
  for (const [query, word] of [
    ['prefilter', 'Pre-filter'],
    ['oring', 'O-ring'],
    ['twc1', 'TW-C1'],
    ['wi fi', 'Wi-Fi']
  ] as const)
    expect(markText(word, engine.search(query).terms), query).toEqual([{ v: word, hit: true }]);
});

test('Results come from the first letter, and stay under 50 ms', () => {
  const typed = questions.flatMap(([query]) => Array.from(query, (_, i) => query.slice(0, i + 1)));
  let slowest = 0;
  for (const text of typed) {
    const start = performance.now();
    engine.search(text);
    slowest = Math.max(slowest, performance.now() - start);
  }
  expect(slowest).toBeLessThan(50);
  for (const letter of 'abcdfhilmnoprstw') expect(engine.search(letter).hits.length, letter).toBeGreaterThan(0);
});

test('Synonyms and plurals find the same first article', () => {
  for (const [one, other] of [
    ['fit the tap sensor', 'fit the faucet sensor'],
    ['amber light', 'orange light'],
    ['hose', 'hoses'],
    ['recycle filter', 'recycle filters']
  ] as const)
    expect(engine.search(other).hits[0]?.article.p, other).toBe(engine.search(one).hits[0]?.article.p);
});

test('Nonsense finds nothing', () => {
  for (const query of ['xylophone quartz', 'zzzzzz', '???', ''])
    expect(engine.search(query).hits, query).toHaveLength(0);
});

test('The index is under 150 KB compressed', async () => {
  expect(gzipSync(await getIndexJson()).length).toBeLessThan(150 * 1024);
});
