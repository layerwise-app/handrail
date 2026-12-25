import { safeHref } from '~/markdown/inline';

/**
 * Cleans HTML from Google Docs, Word, or any page down to the words and their
 * structure. Everything not listed here is dropped: scripts, styles, event
 * handlers, frames, forms, and pictures that live on other sites.
 */
const keep = new Set([
  'P', 'BR', 'H2', 'H3', 'UL', 'OL', 'LI', 'STRONG', 'EM', 'CODE', 'PRE', 'A',
  'TABLE', 'TBODY', 'TR', 'TH', 'TD'
]);
const drop = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SELECT',
  'TEXTAREA', 'SVG', 'MATH', 'LINK', 'META', 'TITLE', 'TEMPLATE', 'NOSCRIPT', 'IMG',
  'PICTURE', 'VIDEO', 'AUDIO', 'CANVAS', 'BASE', 'HEAD'
]);
const blockTags = /^(P|H2|H3|UL|OL|LI|PRE|TABLE|TBODY|TR|TH|TD|DIV|SECTION|ARTICLE|BLOCKQUOTE)$/;

const renamed: Record<string, string> = {
  H1: 'H2', H4: 'H3', H5: 'H3', H6: 'H3', B: 'STRONG', I: 'EM', TT: 'CODE', KBD: 'CODE'
};

export function cleanPastedHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = doc.createElement('div');

  const children = (from: Element, to: Element) => {
    for (const child of [...from.childNodes]) visit(child, to);
  };

  const visit = (node: ChildNode, to: Element) => {
    if (node.nodeType === 3) {
      to.appendChild(doc.createTextNode((node.textContent ?? '').replace(/[\s\u00a0]+/g, ' ')));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as HTMLElement;
    const tag = element.tagName.toUpperCase();
    if (drop.has(tag) || tag.includes(':')) return;
    const style = (element.getAttribute('style') ?? '').toLowerCase();
    if (/display:\s*none|mso-hide:\s*all/.test(style)) return;

    // Word writes lists as paragraphs with a list style and a typed-out bullet.
    if (/mso-list:(?!\s*ignore)/.test(style) && tag === 'P') {
      const typed = element.querySelector('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]');
      const isOrdered = /^\s*[\da-z]+[.)]/i.test(typed?.textContent ?? '');
      typed?.remove();
      const listTag = isOrdered ? 'OL' : 'UL';
      let list = to.lastElementChild;
      if (list?.tagName !== listTag) {
        list = doc.createElement(listTag);
        to.appendChild(list);
      }
      const item = doc.createElement('li');
      list.appendChild(item);
      children(element, item);
      return;
    }
    if (/mso-list:\s*ignore/.test(style)) return;

    const name = renamed[tag] ?? tag;
    // Google Docs wraps everything in <b style="font-weight:normal">.
    const isPlainBold = name === 'STRONG' && /font-weight:\s*(normal|[1-4]00)/.test(style);
    const wrap: string[] = [];
    if (keep.has(name) && !isPlainBold) wrap.push(name);
    // Docs mark bold and italic with styles on a span.
    if (tag === 'SPAN') {
      if (/font-weight:\s*(bold|[6-9]00)/.test(style) && !to.closest('strong,h2,h3,th')) wrap.push('STRONG');
      if (/font-style:\s*italic/.test(style) && !to.closest('em')) wrap.push('EM');
      if (/font-family:[^;]*(courier|consolas|mono)/.test(style) && !to.closest('code,pre')) wrap.push('CODE');
    }
    if (name === 'PRE') {
      const pre = doc.createElement('pre');
      pre.textContent = element.textContent;
      to.appendChild(pre);
      return;
    }

    let target = to;
    for (const item of wrap) {
      const next = doc.createElement(item);
      if (item === 'A') {
        const href = safeHref(unwrapRedirect(element.getAttribute('href') ?? ''));
        if (!href) continue;
        next.setAttribute('href', href);
      }
      target.appendChild(next);
      target = next;
    }
    // A plain <div> still ends a line, but only when it holds text itself.
    if (!wrap.length && blockTags.test(tag) && ![...element.children].some((child) => blockTags.test(child.tagName))) {
      const line = doc.createElement('p');
      target.appendChild(line);
      target = line;
    }
    children(element, target);
  };
  children(doc.body, out);

  for (const empty of [...out.querySelectorAll('p,h2,h3,li,strong,em,a')].reverse())
    if (!empty.textContent?.trim() && !empty.querySelector('br')) empty.remove();
  return out.innerHTML;
}

/** Docs links go through google.com/url?q=…; keep where they really lead. */
function unwrapRedirect(href: string): string {
  try {
    const url = new URL(href);
    if (/(^|\.)google\.com$/.test(url.hostname) && url.pathname === '/url')
      return url.searchParams.get('q') ?? href;
  } catch {
    // Not an absolute address. It's checked next.
  }
  return href;
}

/** Whether pasted plain text is Markdown, so its marks become real blocks. */
export const looksLikeMarkdown = (text: string) =>
  /^(#{1,3} |[-*] |\d+\. |```|:::|\|.+\||> )/m.test(text) ||
  /\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)|`[^`\n]+`/.test(text);
