/** The small `key: value` header at the top of an exported file. */
export function readFrontmatter(source: string): {
  data: Record<string, string>;
  body: string;
} {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return { data: {}, body: source };
  const data: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at < 1) continue;
    const raw = line.slice(at + 1).trim();
    data[line.slice(0, at).trim()] = /^".*"$/.test(raw)
      ? (JSON.parse(raw) as string)
      : raw;
  }
  return { data, body: source.slice(match[0].length).replace(/^\n+/, '') };
}

export function writeFrontmatter(
  data: Record<string, string | number | undefined>,
  body: string
): string {
  const lines = Object.entries(data)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => {
      const text = String(value);
      return `${key}: ${/^["\s]|[\n]|\s$/.test(text) ? JSON.stringify(text) : text}`;
    });
  return `---\n${lines.join('\n')}\n---\n\n${body}`;
}
