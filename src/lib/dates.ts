import { config } from '~/handrail.config';

const day = new Intl.DateTimeFormat(config.locale, {
  dateStyle: 'long',
  timeZone: 'UTC'
});
const short = new Intl.DateTimeFormat(config.locale, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC'
});

/** May 14, 2026 */
export const longDate = (value: number | string) =>
  day.format(new Date(typeof value === 'string' ? `${value}T12:00:00Z` : value));
export const shortDate = (value: number | string) =>
  short.format(new Date(typeof value === 'string' ? `${value}T12:00:00Z` : value));

/** "3 minutes ago", or the date once it's more than a week. */
export function ago(value: number, now = Date.now()): string {
  const minutes = Math.round((now - value) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  if (days < 8) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return shortDate(value);
}
