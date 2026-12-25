import { gzipSync } from 'node:zlib';
import { beforeAll, expect, test } from 'vitest';
import type { Engine } from '~/search/engine';
import { getEngine, getIndexJson } from '~/server/store';
import { start } from './helpers';

/** What people type, the article that answers it, and words from the right line. */
const questions: [string, string, RegExp][] = [
  ['water is slow', 'slow-water-flow', /./],
  ['fuacet sensor wont pair', 'sensor-not-connecting', /./],
  ['orange light blinking', 'light-patterns', /amber/i],
  ['how often change filter', 'when-to-change-your-filter', /12 months/],
  ['replace cartrige', 'replace-the-main-cartridge', /./],
  ['red light flashing fast', 'light-patterns', /leak/i],
  ['prefilter how long does it last', 'when-to-change-your-filter', /6 months/],
  ['refund how many days', 'return-something', /60 days|5 business days/],
  ['shipping to alaska', 'shipping-times-and-costs', /Alaska/],
  ['wifi 5ghz', 'connect-to-wifi', /2\.4 GHz/],
  ['battery type sensor', 'replace-the-sensor-battery', /CR2032/],
  ['does it remove lead', 'what-tidewell-removes', /lead/i],
  ['faucet too thick for clamp', 'fit-the-tap-sensor', /liner|1\.4/i],
  ['puddle under sink', 'leaks-and-drips', /./],
  ['reset to factory settings', 'factory-reset', /./],
  ['cancel my order', 'track-or-change-an-order', /cancel/i],
  ['warrenty how long', 'warranty-coverage', /years/],
  ['cloudy water', 'cloudy-or-odd-taste', /cloudy|air/i],
  ['flush after new filter', 'flush-a-new-filter', /./],
  ['add my family to the app', 'share-with-your-household', /./],
  ['turn off notifications', 'change-notifications', /./],
  ['blue ring hose', 'connect-the-hoses', /blue.ring/i],
  ['winter cabin freezing', 'going-away-and-winter', /freez|32|40/i],
  ['price of o-ring', 'order-replacement-parts', /O-ring/],
  ['api rate limit', 'events-and-errors', /60/]
];

let engine: Engine;
beforeAll(async () => {
  await start();
  engine = await getEngine();
});

test('The right paragraph comes first for at least 23 of 25 questions', () => {
  const missed = questions.flatMap(([query, slug, words]) => {
    const hit = engine.search(query).hits[0];
    const line = `${hit?.record.h ?? ''} ${hit?.record.t} ${JSON.stringify(hit?.record.c ?? '')}`;
    return hit?.article.p.endsWith(`/${slug}`) && words.test(line)
      ? []
      : [`${query} → ${hit?.article.p}#${hit?.record.i}: ${line.slice(0, 120)}`];
  });
  if (missed.length) console.info(missed.join('\n'));
  expect(missed.length).toBeLessThanOrEqual(2);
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
