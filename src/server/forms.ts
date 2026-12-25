import { and, eq, sql } from 'drizzle-orm';
import { db } from '~/db';
import {
  article,
  articleView,
  feedback,
  search,
  searchOpen
} from '~/db/schema';
import { config, team } from '~/handrail.config';
import { siteUrl } from '~/lib/site';
import { isEmail } from '~/studio/input';
import { sendMail } from './mail';
import { ensureReady } from './store';
import { HOUR, savableQuery, visitorKey, withinLimit } from './visitor';

export type FormResult = {
  ok: boolean;
  /** What went wrong, by field name. `form` is for the whole form. */
  errors: Record<string, string>;
};
const done: FormResult = { ok: true, errors: {} };
const failed = (errors: Record<string, string>): FormResult => ({ ok: false, errors });

const field = (form: FormData, name: string, max: number) =>
  String(form.get(name) ?? '')
    .trim()
    .slice(0, max + 1);

/** Hidden from people. Only a script that fills every field finds it. */
export const HONEYPOT = 'website';

export async function saveMessage(form: FormData, request: Request): Promise<FormResult> {
  if (!config.parts.contact) return failed({ form: 'The contact form is turned off.' });
  await ensureReady();
  const name = field(form, 'name', 80);
  const email = field(form, 'email', 254);
  const text = field(form, 'message', 4000);
  const errors: Record<string, string> = {};
  if (!name) errors.name = 'Enter your name.';
  else if (name.length > 80) errors.name = 'Use 80 characters or fewer.';
  if (!email) errors.email = 'Enter your email address so we can answer.';
  else if (!isEmail(email)) errors.email = 'Enter an email address like sam@example.com.';
  if (!text) errors.message = 'Tell us what’s happening.';
  else if (text.length > 4000) errors.message = 'Use 4,000 characters or fewer.';
  if (Object.keys(errors).length) return failed(errors);
  // A script gets a thank-you and nothing is saved.
  if (field(form, HONEYPOT, 200)) return done;

  const visitor = await visitorKey(request);
  if (!(await withinLimit(`message:${visitor}`, config.limits.messagesPerHour, HOUR)))
    return failed({
      form: `That’s ${config.limits.messagesPerHour} messages in 1 hour. Your earlier messages arrived; try again later.`
    });
  const query = savableQuery(field(form, 'query', 80)) ?? '';
  const [row] = await db
    .insert(feedback)
    .values({ kind: 'message', name, email, text, query, visitor })
    .returning({ id: feedback.id });

  // The message is safe now. Email is a convenience on top.
  const recipients = team.messageEmails.length ? team.messageEmails : team.ownerEmails;
  const results = await Promise.all(
    recipients.map((to) =>
      sendMail({
        to,
        subject: `New message from ${name}`,
        lines: [
          text,
          `From ${name}, ${email}.${query ? `\nThey searched for “${query}” first.` : ''}`
        ],
        action: { label: 'Open it in the studio', href: siteUrl('/dashboard/feedback') }
      })
    )
  );
  if (results.some((result) => result.sent))
    await db.update(feedback).set({ emailed: true }).where(eq(feedback.id, row!.id));
  return done;
}

export async function saveAnswer(form: FormData, request: Request): Promise<FormResult> {
  await ensureReady();
  const articleId = field(form, 'article', 60);
  const answer = field(form, 'answer', 3);
  const text = field(form, 'text', 500);
  if (answer !== 'yes' && answer !== 'no') return failed({ form: 'Choose yes or no.' });
  if (text.length > 500) return failed({ text: 'Use 500 characters or fewer.' });
  if (field(form, HONEYPOT, 200)) return done;
  // Only an article readers can open can be rated.
  const [found] = await db
    .select({ id: article.id })
    .from(article)
    .where(and(eq(article.id, articleId), sql`${article.publishedVersionId} is not null`));
  if (!found) return failed({ form: 'This article isn’t on the site anymore.' });
  const visitor = await visitorKey(request);
  if (!(await withinLimit(`answer:${visitor}`, config.limits.feedbackPerHour, HOUR)))
    return failed({ form: 'That’s a lot of answers in 1 hour. Try again later.' });
  // 1 answer for each visitor and article: a second one replaces the first.
  await db
    .insert(feedback)
    .values({
      kind: 'answer',
      articleId,
      isHelpful: answer === 'yes',
      text,
      visitor,
      status: text ? 'new' : 'done'
    })
    .onConflictDoUpdate({
      target: [feedback.kind, feedback.articleId, feedback.visitor],
      set: {
        isHelpful: answer === 'yes',
        text: sql`case when ${text} = '' then ${feedback.text} else ${text} end`,
        status: sql`case when ${text} = '' then ${feedback.status} else 'new' end`
      }
    });
  return done;
}

/** Counts a finished search. Returns whether it was saved. */
export async function saveSearch(input: unknown, request: Request): Promise<boolean> {
  const data = (input ?? {}) as Record<string, unknown>;
  const query = typeof data.query === 'string' ? savableQuery(data.query) : null;
  if (!query) return false;
  const results = Math.min(50, Math.max(0, Math.trunc(Number(data.results)) || 0));
  const target =
    typeof data.opened === 'string' && /^\/(help|developers)\/[\w-]+(#[\w-]*)?$/.test(data.opened)
      ? data.opened
      : null;
  await ensureReady();
  const visitor = await visitorKey(request);
  if (!(await withinLimit(`search:${visitor}`, config.limits.searchesPerHour, HOUR)))
    return false;
  const now = new Date();
  const clicks = target ? 1 : 0;
  // Opening a result after the search was already counted adds only the click.
  const count = data.counted === true ? 0 : 1;
  await db
    .insert(search)
    .values({ query, count: 1, results, clicks, firstAt: now, lastAt: now })
    .onConflictDoUpdate({
      target: search.query,
      set: {
        count: sql`${search.count} + ${count}`,
        results,
        clicks: sql`${search.clicks} + ${clicks}`,
        // Someone asked again and still found nothing: show it again.
        isHandled: sql`case when ${results} = 0 then 0 else ${search.isHandled} end`,
        lastAt: now
      }
    });
  if (target)
    await db
      .insert(searchOpen)
      .values({ query, target, count: 1 })
      .onConflictDoUpdate({
        target: [searchOpen.query, searchOpen.target],
        set: { count: sql`${searchOpen.count} + 1` }
      });
  return true;
}

export async function saveView(input: unknown, request: Request): Promise<void> {
  const id = (input as { article?: unknown } | null)?.article;
  if (typeof id !== 'string' || id.length > 60) return;
  const [found] = await db
    .select({ id: article.id })
    .from(article)
    .where(and(eq(article.id, id), sql`${article.publishedVersionId} is not null`));
  if (!found) return;
  const visitor = await visitorKey(request);
  const day = new Date().toISOString().slice(0, 10);
  // Reloading a page 10 times is still 1 view that day.
  if (!(await withinLimit(`view:${id}:${visitor}`, 1, 24 * HOUR))) return;
  await db
    .insert(articleView)
    .values({ articleId: id, day, count: 1 })
    .onConflictDoUpdate({
      target: [articleView.articleId, articleView.day],
      set: { count: sql`${articleView.count} + 1` }
    });
}
