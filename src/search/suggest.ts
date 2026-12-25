import type { Engine, SearchHit } from './engine';

const breaks = /[.,;:!?\n]+|\b(?:after|when|since|but|and|because|while|then|so|now)\b/i;

/**
 * Articles that may answer a message. People describe 2 or 3 things at once
 * ("it drips after I changed the filter"), so each part gets its best answer
 * before the whole message fills what's left.
 */
export function suggest(engine: Engine, message: string, limit = 3): SearchHit[] {
  // The end of a long message says the most about what's wrong now.
  const recent = message.trim().split(/\s+/).slice(-30).join(' ');
  const parts = recent
    .split(breaks)
    .map((part) => part.trim())
    .filter((part) => part.includes(' '))
    .slice(-3);
  const hits = [
    ...(parts.length > 1 ? parts.flatMap((part) => engine.search(`${part} `, 1).hits) : []),
    ...engine.search(`${recent} `, limit).hits
  ];
  const seen = new Set<string>();
  return hits
    .filter((hit) => !seen.has(hit.article.p) && seen.add(hit.article.p))
    .slice(0, limit);
}
