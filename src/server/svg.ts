/**
 * Makes an uploaded SVG safe by rebuilding it: only known drawing elements and
 * attributes are written back, so scripts, event handlers, links, styles, and
 * outside references have nowhere to hide. Returns null when it isn't an SVG.
 */
const elements = new Set(
  'svg g a defs title desc path rect circle ellipse line polyline polygon text tspan clippath mask pattern lineargradient radialgradient stop use symbol marker'.split(
    ' '
  )
);
const names: Record<string, string> = {
  // A link keeps what's drawn inside it, and leads nowhere.
  a: 'g',
  clippath: 'clipPath',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient'
};
const attributes = new Set(
  'viewbox width height x y x1 y1 x2 y2 cx cy r rx ry fx fy d points transform fill fill-rule fill-opacity clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity id clip-path mask offset stop-color stop-opacity gradientunits gradienttransform spreadmethod patternunits patterncontentunits patterntransform preserveaspectratio font-family font-size font-weight font-style text-anchor dominant-baseline letter-spacing dx dy rotate textlength markerwidth markerheight refx refy orient markerunits marker-start marker-mid marker-end href color display visibility vector-effect paint-order maskunits maskcontentunits clippathunits role aria-label'.split(
    ' '
  )
);
const camel: Record<string, string> = Object.fromEntries(
  [
    'viewBox',
    'gradientUnits',
    'gradientTransform',
    'spreadMethod',
    'patternUnits',
    'patternContentUnits',
    'patternTransform',
    'preserveAspectRatio',
    'textLength',
    'markerWidth',
    'markerHeight',
    'refX',
    'refY',
    'markerUnits',
    'maskUnits',
    'maskContentUnits',
    'clipPathUnits'
  ].map((name) => [name.toLowerCase(), name])
);

function decode(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => char(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, code: string) => char(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
const char = (code: number) =>
  code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';

const encode = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function safeValue(name: string, raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const value = decode(raw).replace(/[\u0000-\u001f]/g, ' ').trim();
  if (name === 'href') return /^#[\w-]+$/.test(value) ? value : null;
  if (/url\s*\(/i.test(value))
    return /^url\(\s*['"]?#[\w-]+['"]?\s*\)$/i.test(value) ? value : null;
  if (/(javascript|data|vbscript)\s*:|expression\s*\(|@import/i.test(value))
    return null;
  return value;
}

const declarations = (css: string): [string, string][] =>
  css.split(';').flatMap((rule): [string, string][] => {
    const at = rule.indexOf(':');
    return at < 0 ? [] : [[rule.slice(0, at).trim().toLowerCase(), rule.slice(at + 1)]];
  });

/** What `<style>` says about single classes. Other selectors are left out. */
function classRules(text: string): Map<string, [string, string][]> {
  const rules = new Map<string, [string, string][]>();
  for (const [, css] of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi))
    for (const [, selectors, body] of css!.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for (const selector of selectors!.replace(/<!\[CDATA\[/g, '').split(',')) {
        const name = /^\s*\.([\w-]+)\s*$/.exec(selector)?.[1];
        if (name) rules.set(name, [...declarations(body!), ...(rules.get(name) ?? [])]);
      }
  return rules;
}

export function cleanSvg(source: string): string | null {
  const text = source
    .replace(/^\uFEFF/, '')
    .replace(/<!--[\s\S]*?(-->|$)/g, '')
    .replace(/<\?[\s\S]*?(\?>|$)/g, '')
    .replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\]\s*)?>/gi, '');
  const token =
    /<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?|\s*\/(?!>)|[^\s>/]+)*)\s*(\/?)>|<|[^<]+/g;
  const classes = classRules(text);
  let out = '';
  /** Names of the open elements; '' marks one that's being dropped. */
  const open: { name: string; kept: boolean }[] = [];
  let dropping = 0;
  let hasRoot = false;
  for (const match of text.matchAll(token)) {
    const [whole, close, rawName, rawAttributes = '', selfClose] = match;
    if (!rawName) {
      if (whole.startsWith('<') || dropping) continue;
      const parent = open.at(-1)?.name;
      if (parent && ['text', 'tspan', 'title', 'desc'].includes(parent))
        out += encode(decode(whole));
      continue;
    }
    const name = rawName.toLowerCase().replace(/^svg:/, '');
    if (close) {
      const at = open.map((item) => item.name).lastIndexOf(name);
      if (at < 0) continue;
      while (open.length > at) {
        const item = open.pop()!;
        if (!item.kept) dropping--;
        else if (!dropping) out += `</${names[item.name] ?? item.name}>`;
      }
      continue;
    }
    const kept =
      elements.has(name) && (hasRoot ? name !== 'svg' || open.length > 0 : name === 'svg');
    if (!kept || dropping) {
      if (!selfClose) {
        open.push({ name, kept });
        if (!kept) dropping++;
      }
      continue;
    }
    out += `<${names[name] ?? name}`;
    if (!hasRoot) out += ' xmlns="http://www.w3.org/2000/svg"';
    hasRoot = true;
    const seen = new Set<string>();
    const written = [...rawAttributes.matchAll(
      /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
    )].map(([, key, double, single, bare]): [string, string] => [
      key!.toLowerCase().replace(/^xlink:/, ''),
      double ?? single ?? bare ?? ''
    ]);
    // `style="fill:red"` and `.a{fill:red}` become `fill="red"`, so files from
    // Inkscape and Illustrator keep their look. Styles win over attributes.
    const valueOf = (name: string) => written.find(([key]) => key === name)?.[1] ?? '';
    const pairs = [
      ...declarations(decode(valueOf('style'))),
      ...valueOf('class').split(/\s+/).reverse().flatMap((name) => classes.get(name) ?? []),
      ...written
    ];
    for (const [attribute, raw] of pairs) {
      if (!attributes.has(attribute) || seen.has(attribute)) continue;
      const value = safeValue(attribute, raw);
      if (value === null) continue;
      seen.add(attribute);
      out += ` ${camel[attribute] ?? attribute}="${encode(value)}"`;
    }
    if (selfClose) out += '/>';
    else {
      out += '>';
      open.push({ name, kept: true });
    }
  }
  while (open.length) {
    const item = open.pop()!;
    if (!item.kept) dropping--;
    else if (!dropping) out += `</${names[item.name] ?? item.name}>`;
  }
  return hasRoot ? out : null;
}
