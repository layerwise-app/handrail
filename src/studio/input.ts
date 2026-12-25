/** Small checks for what the browser sends. Each throws a message a person can act on. */
export class InputError extends Error {}

type Fields = Record<string, unknown>;

export const fields = (input: unknown): Fields =>
  input && typeof input === 'object' && !Array.isArray(input)
    ? (input as Fields)
    : {};

export function text(
  input: unknown,
  name: string,
  { max = 200, min = 0 }: { max?: number; min?: number } = {}
): string {
  const value = fields(input)[name] ?? '';
  if (typeof value !== 'string') throw new InputError(`${name} must be text.`);
  const trimmed = max > 5000 ? value : value.trim();
  if (trimmed.length < min) throw new InputError(`Enter a ${name}.`);
  if (trimmed.length > max)
    throw new InputError(`Keep the ${name} under ${max.toLocaleString('en-US')} characters.`);
  return trimmed;
}

export function whole(input: unknown, name: string): number {
  const value = fields(input)[name];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw new InputError(`${name} must be a whole number.`);
  return value;
}

export function oneOf<const T extends string>(
  input: unknown,
  name: string,
  options: readonly T[]
): T {
  const value = fields(input)[name];
  if (!options.includes(value as T))
    throw new InputError(`${name} must be ${options.join(' or ')}.`);
  return value as T;
}

export function list(input: unknown, name: string, max = 500): unknown[] {
  const value = fields(input)[name];
  if (!Array.isArray(value)) throw new InputError(`${name} must be a list.`);
  if (value.length > max)
    throw new InputError(`Send ${max} or fewer ${name} at a time.`);
  return value;
}

export const isEmail = (value: string) =>
  value.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;.]+(\.[^\s@<>"',;.]+)+$/.test(value);
