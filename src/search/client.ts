import { createEngine, isMatch, type Engine, type SearchIndex } from './engine';

let loading: Promise<Engine> | null = null;
let loadedVersion = '';
let engine: Engine | null = null;

/** Fetches the index once for each version of it, and builds the engine. */
export function loadEngine(version: string): Promise<Engine> {
  if (loading && loadedVersion === version) return loading;
  loadedVersion = version;
  loading = fetch(`/search-index.json?v=${version}`)
    .then((response) => {
      if (!response.ok) throw new Error(`Search index: ${response.status}`);
      return response.json() as Promise<SearchIndex>;
    })
    .then((index) => (engine = createEngine(index)))
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

export const currentEngine = () => engine;

/** Tells the server about a finished search. Failing is fine; nobody waits for it. */
export function reportSearch(report: {
  query: string;
  results: number;
  opened?: string;
  counted?: boolean;
}) {
  void fetch('/api/search', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(report)
  }).catch(() => {});
}

let arriving: Set<string> | null = null;
/** Remembers which words to mark on the page a result opens. */
export const markOnArrival = (terms: Set<string>) => {
  arriving = terms;
};

/** Scrolls to the line in the address, opens whatever hides it, and marks it. */
export function markLine(hash: string) {
  for (const old of document.querySelectorAll('.mark-target'))
    old.classList.remove('mark-target');
  CSS.highlights?.delete('found');
  const terms = arriving;
  arriving = null;
  const target = hash ? document.getElementById(decodeURIComponent(hash)) : null;
  if (!target) return;
  target.dispatchEvent(new Event('reveal', { bubbles: true }));
  for (let box = target.closest('details'); box; box = box.parentElement?.closest('details') ?? null)
    box.open = true;
  requestAnimationFrame(() => {
    const isSection = /^H[23]$/.test(target.tagName);
    if (target.closest('.article-body, .results, .change-list')) target.classList.add('mark-target');
    target.scrollIntoView({ block: 'start' });
    if (terms && CSS.highlights && !isSection) highlight(target, terms);
  });
}

function highlight(root: Element, terms: Set<string>) {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    for (const match of node.textContent!.matchAll(/[A-Za-z0-9À-ÿ]+(?:[-'’][A-Za-z0-9]+)*/g)) {
      if (!isMatch(match[0], terms)) continue;
      const range = new Range();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      ranges.push(range);
    }
  if (ranges.length) CSS.highlights.set('found', new Highlight(...ranges));
}
