import { beforeAll, beforeEach, expect, test } from 'vitest';
import { db } from '~/db';
import { counter, feedback, search, searchOpen } from '~/db/schema';
import { config } from '~/handrail.config';
import { saveAnswer, saveMessage, saveSearch } from '~/server/forms';
import { emailsToday, sendMail } from '~/server/mail';
import { savableQuery } from '~/server/visitor';
import { groupGaps } from '~/studio/gaps';
import { ada, as, bySlug, form, request, start } from './helpers';
import { mail, outbox } from './worker';

const message = { name: 'Sam', email: 'sam@example.com', message: 'My tap drips.' };
beforeAll(start);
beforeEach(async () => {
  await db.delete(counter);
  await db.delete(feedback);
});

test('Searches with an email address, order number, phone number, or link aren’t saved', async () => {
  for (const query of [
    'sam@example.com', 'refund for sam@example.com', 'sam @ example.com', 'sam (at) example dot com',
    'sam at example dot com', 'TW12345678', 'order tw-12345678', 'tw 12345678', '12345678',
    '555-123-4567', '+1 (555) 123 4567', 'https://example.com/a', 'www.example.com', 'x', 'a'.repeat(90)
  ]) {
    expect(savableQuery(query), query).toBeNull();
    expect(await saveSearch({ query, results: 0 }, request()), query).toBe(false);
  }
  expect(await db.select().from(search)).toHaveLength(0);
  for (const query of ['tw-c1', '2.4 ghz', 'replace filter after 12 months', 'cr2032', '800 gallons'])
    expect(savableQuery(query), query).toBe(query);
});

test('A search is counted once, with what was opened and nothing about who', async () => {
  await saveSearch({ query: 'Descale  Filter', results: 0 }, request());
  await saveSearch({ query: 'descale filter', results: 0 }, request());
  await saveSearch({ query: 'slow water', results: 3 }, request());
  await saveSearch({ query: 'slow water', results: 3, opened: '/help/slow-water-flow#x', counted: true }, request());
  await saveSearch({ query: 'slow water', results: 3, opened: 'https://evil.test/' }, request());
  const rows = await db.select().from(search);
  expect(rows.find((row) => row.query === 'descale filter')).toMatchObject({ count: 2, results: 0, clicks: 0 });
  expect(rows.find((row) => row.query === 'slow water')).toMatchObject({ count: 2, clicks: 1 });
  expect(await db.select().from(searchOpen)).toMatchObject([{ target: '/help/slow-water-flow#x', count: 1 }]);
  expect(JSON.stringify(rows)).not.toContain('203.0.113.7');
  expect(JSON.stringify(await db.select().from(counter))).not.toContain('203.0.113.7');
});

test('A gap closes once a synonym makes the search find something', async () => {
  const call = as(ada);
  await saveSearch({ query: 'zorp', results: 0 }, request());
  expect((await call('listGaps')).map((gap) => gap.label)).toContain('zorp');
  await call('saveSynonym', { terms: ['cartridge', 'zorp'] });
  expect((await call('listGaps')).map((gap) => gap.label)).not.toContain('zorp');
});

test('Gaps with the same meaning are 1 row', () => {
  const row = { results: 0, clicks: 0, lastAt: 1 };
  const gaps = groupGaps(
    [
      { ...row, query: 'faucet dripping', count: 2 },
      { ...row, query: 'tap drips', count: 5 },
      { ...row, query: 'ice maker', count: 9 }
    ],
    [['tap', 'faucet']]
  );
  expect(gaps.map((gap) => [gap.label, gap.count])).toEqual([['ice maker', 9], ['tap drips', 7]]);
});

test('Messages are checked, saved, and emailed; a filled honeypot is dropped', async () => {
  const bad = await saveMessage(form({ name: '', email: 'nope', message: '' }), request());
  expect(Object.keys(bad.errors).sort()).toEqual(['email', 'message', 'name']);
  expect((await saveMessage(form({ ...message, website: 'http://spam' }), request())).ok).toBe(true);
  expect(await db.select().from(feedback)).toHaveLength(0);

  const before = outbox.length;
  expect((await saveMessage(form({ ...message, message: '<b>Hi</b>' }), request())).ok).toBe(true);
  expect(outbox.length).toBe(before + 1);
  expect(outbox.at(-1)!.html).not.toContain('<b>Hi');
  expect(await db.select().from(feedback)).toMatchObject([{ kind: 'message', emailed: true }]);
});

test('A message is saved even when email is down', async () => {
  mail.isDown = true;
  expect((await saveMessage(form(message), request())).ok).toBe(true);
  mail.isDown = false;
  expect(await db.select().from(feedback)).toMatchObject([{ text: 'My tap drips.', emailed: false }]);
});

test('A visitor can send 5 messages an hour', async () => {
  const results = [];
  for (let i = 0; i < 6; i++) results.push((await saveMessage(form(message), request())).ok);
  expect(results).toEqual([true, true, true, true, true, false]);
  const other = request('/', { headers: { 'cf-connecting-ip': '203.0.113.8' } });
  expect((await saveMessage(form(message), other)).ok).toBe(true);
});

test('No more than 100 emails go out in a day', async () => {
  const before = outbox.length;
  const results = await Promise.all(
    Array.from({ length: 105 }, () => sendMail({ to: 'a@example.com', subject: 'Hi', lines: ['Hi'] }))
  );
  expect(results.filter((result) => result.sent)).toHaveLength(config.limits.emailsPerDay);
  expect(outbox.length - before).toBe(100);
  expect(await emailsToday()).toBe(100);
});

test('A visitor has 1 answer for each article', async () => {
  const { id } = await bySlug('fit-the-tap-sensor');
  await saveAnswer(form({ article: id, answer: 'no' }), request());
  await saveAnswer(form({ article: id, answer: 'no', text: 'Which screw?' }), request());
  await saveAnswer(form({ article: id, answer: 'yes' }), request());
  expect(await db.select().from(feedback)).toMatchObject([{ isHelpful: true, text: 'Which screw?' }]);
  expect((await saveAnswer(form({ article: id, answer: 'maybe' }), request())).ok).toBe(false);
});
