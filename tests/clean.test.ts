// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { parseMarkdown } from '~/markdown/parse';
import { cleanSvg } from '~/server/svg';
import { cleanPastedHtml } from '~/studio/paste';

const danger = /script|onload|onerror|onclick|javascript:|vbscript|data:text|<iframe|foreignobject|@import|expression\(|evil\.test/i;

test('Scripts and outside links are removed from SVG', () => {
  const attacks = [
    '<script>alert(1)</script>',
    '<SCRIPT xlink:href="https://evil.test/x.js"/>',
    '<g onload="alert(1)"><path d="M0 0"/></g>',
    "<path d='M0 0' ONCLICK = 'alert(1)'/>",
    '<a href="javascript:alert(1)"><text>x</text></a>',
    '<a xlink:href="java&#115;cript:alert(1)"><text>x</text></a>',
    '<image href="https://evil.test/a.png"/>',
    '<use href="https://evil.test/a.svg#x"/>',
    '<foreignObject><iframe></iframe></foreignObject>',
    '<style>@import url(https://evil.test/a.css);</style>',
    '<rect style="background:url(https://evil.test/a)"/>',
    '<animate attributeName="href" values="javascript:alert(1)"/>',
    '<set attributeName="onmouseover" to="alert(1)"/>',
    '<![CDATA[<script>alert(1)</script>]]>',
    '<!--><script>alert(1)</script>-->',
    '<g><script>alert(1)</g>',
    '<scr<script>ipt>alert(1)</scr</script>ipt>'
  ];
  for (const attack of attacks) {
    const clean = cleanSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" onload="x()">${attack}<circle r="4"/></svg>`);
    expect(clean ?? '', attack).not.toMatch(danger);
  }
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h9" stroke="#000"/></svg>';
  expect(cleanSvg(drawing)).toContain('M0 0h9');
  const exported = cleanSvg(
    '<svg viewBox="0 0 9 9"><style>.a,.b{fill:#377;background:url(//evil.test)}</style><a href="javascript:x()"><rect class="a" width="9" height="9" style="stroke:red"/></a></svg>'
  );
  expect(exported).toContain('<g><rect stroke="red" fill="#377" width="9" height="9"/></g>');
  expect(exported).not.toMatch(/evil|javascript|style/);
  expect(cleanSvg('<html><script>alert(1)</script></html>')).toBeNull();
});

test('Scripts are removed from pasted HTML', () => {
  const clean = cleanPastedHtml(`
    <p onclick="alert(1)">Hello <script>alert(1)</script><b>you</b></p>
    <a href="javascript:alert(1)">bad</a> <a href=" JaVaScRiPt:alert(1)">bad</a>
    <a href="https://example.com/a" onmouseover="alert(1)">good</a>
    <img src=x onerror=alert(1)><iframe></iframe>
    <svg onload=alert(1)><script>alert(1)</script></svg><style>p{}</style>
    <form action="https://evil.test"><input></form><object data="https://evil.test"></object>`);
  expect(clean).not.toMatch(danger);
  expect(clean).toContain('<strong>you</strong>');
  expect(clean).toContain('<a href="https://example.com/a">good</a>');
});

test('Google Docs and Word become clean headings, lists, and links', () => {
  const docs = cleanPastedHtml(
    '<b style="font-weight:normal" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-weight:400">Title</span></h1><p><span style="font-weight:700">Bold</span><span style="font-weight:400"> and </span><span style="font-style:italic;font-weight:400">leaning</span></p><ul><li><p><span>One</span></p></li></ul><p><a href="https://www.google.com/url?q=https://example.com/x&amp;sa=D"><span>link</span></a></p></b>'
  );
  expect(docs).toBe(
    '<h2>Title</h2><p><strong>Bold</strong> and <em>leaning</em></p><ul><li><p>One</p></li></ul><p><a href="https://example.com/x">link</a></p>'
  );
  const word = cleanPastedHtml(
    '<p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;</span></span>First</p><p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.</span>Second</p><p class=MsoNormal>After<o:p></o:p></p>'
  );
  expect(word).toBe('<ol><li>First</li><li>Second</li></ol><p>After</p>');
});

test('Markdown can’t carry a script either', () => {
  const blocks = JSON.stringify(
    parseMarkdown('[a](javascript:alert(1)) <script>x</script>\n\n[b](//evil.test) [c](data:text/html,x)')
  );
  expect(blocks).not.toMatch(/"href"/);
});
