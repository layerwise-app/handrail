import { env } from 'cloudflare:workers';
import { sql } from 'drizzle-orm';
import { db } from '~/db';
import { counter } from '~/db/schema';
import { config } from '~/handrail.config';

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const dayKey = () => `email:${new Date().toISOString().slice(0, 10)}`;

/** Takes 1 of today's emails, or says there are none left. */
async function takeEmail(): Promise<boolean> {
  const [row] = await db
    .insert(counter)
    .values({
      key: dayKey(),
      count: 1,
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
    })
    .onConflictDoUpdate({
      target: counter.key,
      set: { count: sql`${counter.count} + 1` },
      setWhere: sql`${counter.count} < ${config.limits.emailsPerDay}`
    })
    .returning({ count: counter.count });
  return Boolean(row);
}

export async function emailsToday(): Promise<number> {
  const [row] = await db
    .select({ count: counter.count })
    .from(counter)
    .where(sql`${counter.key} = ${dayKey()}`);
  return row?.count ?? 0;
}

/** Sends 1 email to 1 person. Never throws: what caused it is already saved. */
export async function sendMail(input: {
  to: string;
  subject: string;
  /** Plain paragraphs; the HTML version is made from them. */
  lines: string[];
  action?: { label: string; href: string };
}): Promise<{ sent: boolean; reason?: string }> {
  try {
    if (!(await takeEmail()))
      return { sent: false, reason: 'daily_limit_reached' };
    const { error } = await env.EMAIL.send({
      to: input.to,
      subject: input.subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
      text: [
        ...input.lines,
        ...(input.action ? [`${input.action.label}: ${input.action.href}`] : [])
      ].join('\n\n'),
      html: layout(input)
    });
    if (!error) return { sent: true };
    console.warn(`[email] ${error.code} ${error.message}`);
    return { sent: false, reason: error.code };
  } catch (error) {
    console.warn('[email]', error);
    return { sent: false, reason: 'send_failed' };
  }
}

function layout({
  subject,
  lines,
  action
}: {
  subject: string;
  lines: string[];
  action?: { label: string; href: string };
}): string {
  const { paper, raised, ink, quiet, line, signal } = config.colors.light;
  const paragraph = (text: string) =>
    `<p style="margin:0 0 16px;white-space:pre-line">${escapeHtml(text)}</p>`;
  return `<!doctype html><html lang="en"><body style="margin:0;padding:32px 16px;background:${paper};color:${ink};font:16px/1.55 Verdana,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:${raised};border:1px solid ${line}"><tr><td style="padding:28px 28px 12px"><p style="margin:0 0 20px;padding-bottom:12px;border-bottom:2px solid ${ink};font:700 15px Georgia,serif">${escapeHtml(config.siteName)}</p><h1 style="margin:0 0 16px;font:700 22px/1.3 Georgia,serif">${escapeHtml(subject)}</h1>${lines.map(paragraph).join('')}${action ? `<p style="margin:24px 0"><a href="${escapeHtml(action.href)}" style="display:inline-block;padding:11px 18px;background:${signal};color:#ffffff;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="margin:0 0 16px;font-size:13px;color:${quiet};word-break:break-all">${escapeHtml(action.href)}</p>` : ''}</td></tr></table></body></html>`;
}
