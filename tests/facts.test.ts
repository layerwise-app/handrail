import { expect, test } from 'vitest';
import { checks } from '~/content/checks';
import { lightPatterns } from '~/content/lights';
import { sampleArticles, sampleChanges } from '~/server/sample';

/** The Tidewell fact sheet. Every article has to agree with it. */
const parts: Record<string, { name: RegExp; price?: number }> = {
  'TW-100': { name: /filter unit|unit/i },
  'TW-C1': { name: /cartridge/i, price: 58 },
  'TW-P1': { name: /pre-filter/i, price: 16 },
  'TW-O1': { name: /o-ring/i, price: 4 },
  'TW-H24': { name: /hose/i, price: 22 },
  'TW-U5': { name: /power/i, price: 18 },
  'TW-L1': { name: /probe/i, price: 14 },
  'TW-B1': { name: /bracket/i, price: 12 },
  'TW-A12': { name: /adapter/i, price: 9 },
  'TW-W1': { name: /wrench/i, price: 8 },
  'TW-A38': { name: /connector/i, price: 7 }
};
const texts = [
  ...sampleArticles().map((item) => ({ slug: item.slug, text: `${item.title}\n${item.summary}\n${item.body}` })),
  ...sampleChanges().map((item) => ({ slug: `changelog/${item.slug}`, text: `${item.title}\n${item.summary}\n${item.body}` })),
  { slug: 'checks', text: JSON.stringify(checks, null, 1) },
  { slug: 'lights', text: JSON.stringify(lightPatterns, null, 1) }
];
const lines = texts.flatMap(({ slug, text }) => text.split('\n').map((line) => ({ slug, line })));
const sentences = lines.flatMap(({ slug, line }) => line.split(/(?<=[.!?|])\s+/).map((text) => ({ slug, text })));

test('There are 42 articles of 150 to 700 words, 6 developer pages, and 12 changelog entries', () => {
  const articles = sampleArticles();
  const help = articles.filter((item) => item.section !== 'developers');
  expect([help.length, articles.length - help.length, sampleChanges().length]).toEqual([42, 6, 12]);
  for (const { slug, body } of help) {
    const count = body.replace(/^@\d.*$|:::\w*|\{[^}]*\}|\]\([^)]*\)/gm, ' ').match(/[\p{L}\d][\p{L}\d’'.-]*/gu)!.length;
    // Light tables and checks add words that aren't in the file.
    expect(count + (/:::(lights|check)/.test(body) ? 100 : 0), slug).toBeGreaterThanOrEqual(150);
    expect(count, slug).toBeLessThanOrEqual(700);
  }
});

test('Part numbers exist, and stand next to the right name and price', () => {
  for (const { slug, line } of lines) {
    const found = [...line.matchAll(/\bTW-[A-Z]?\d+\b/g)].map((match) => match[0]);
    for (const number of found) expect(Object.keys(parts), `${slug}: ${line}`).toContain(number);
    if (new Set(found).size !== 1) continue;
    const part = parts[found[0]!]!;
    const prices = [...line.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
    if (part.price && prices.length === 1) expect(prices[0], `${slug}: ${line}`).toBe(part.price);
  }
});

test('Filter life is the same everywhere', () => {
  for (const { slug, text } of sentences) {
    const where = `${slug}: ${text}`;
    const isPre = /pre-filter/i.test(text);
    const isMain = /cartridge/i.test(text);
    if (isPre === isMain) continue;
    const life = [...text.matchAll(/\b(\d+) (months|gallons)\b/g)].filter(() => /every|last|life|after|or/i.test(text));
    for (const [, amount, unit] of life) {
      if (/left|storage|older|away|within|flush/i.test(text)) continue;
      expect(`${amount} ${unit}`, where).toMatch(isPre ? /^(6 months|400 gallons)$/ : /^(12 months|800 gallons)$/);
    }
  }
});

test('Numbers that appear in several articles agree', () => {
  const agree = (find: RegExp, value: RegExp, allowed: RegExp) => {
    let count = 0;
    for (const { slug, text } of sentences) {
      if (!find.test(text)) continue;
      for (const match of text.match(new RegExp(value, 'g')) ?? []) {
        count++;
        expect(match, `${slug}: ${text}`).toMatch(allowed);
      }
    }
    return count;
  };
  expect(agree(/bluetooth/i, /\d+ feet/, /^30 feet$/)).toBeGreaterThan(1);
  // "Most city water is 40 to 80 psi" is about the city, not about Tidewell.
  expect(agree(/^(?!Most city water).*\bpsi\b/i, /\d+ (?:to \d+ )?psi/, /^(30 to 85|30|85) psi$/)).toBeGreaterThan(1);
  expect(agree(/factory|reset everything/i, /\d+ seconds/, /^(10|40) seconds$/)).toBeGreaterThan(1);
  expect(agree(/(return|refund)/i, /\d+ days/, /^(60|5|3|7|10|30) days$/)).toBeGreaterThan(1);
  expect(agree(/shut|closes the valve|leak/i, /within \d+ seconds/, /^within 5 seconds$/)).toBeGreaterThan(0);
  expect(agree(/base of the tap|above the base/i, /\d+ inches/, /^2 inches$/)).toBeGreaterThan(0);
  const table = lines.filter(({ line }) => /^\| (lead|chlorine)/i.test(line)).map(({ line }) => line);
  expect(table.join('\n')).toMatch(/lead.*99%/i);
  expect(table.join('\n')).toMatch(/chlorine.*97%/i);
});
