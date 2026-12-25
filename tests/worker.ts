import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** Stands in for `cloudflare:workers`: D1 on SQLite in memory, and mailbox and storage in arrays. */
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys = ON');
for (const folder of readdirSync('drizzle').sort())
  for (const statement of readFileSync(`drizzle/${folder}/migration.sql`, 'utf8').split('--> statement-breakpoint'))
    if (statement.trim()) sqlite.exec(statement);

/** Every statement that changed something, for tests that expect none. */
export const writes: string[] = [];
/** Every statement, for tests that count them. */
export const statements: string[] = [];
/** Set `matches` to make some statements fail, as a full or busy database would. */
export const fault: { matches?: (sql: string, values: SQLInputValue[]) => boolean } = {};

class Statement {
  constructor(
    private sql: string,
    private values: SQLInputValue[] = []
  ) {}
  bind(...values: SQLInputValue[]) {
    return new Statement(this.sql, values);
  }
  private run_(asArrays: boolean) {
    statements.push(this.sql);
    if (!/^\s*select/i.test(this.sql)) writes.push(this.sql);
    if (fault.matches?.(this.sql, this.values)) throw new Error('The database is busy');
    const statement = sqlite.prepare(this.sql);
    statement.setReturnArrays(asArrays);
    return statement.all(...this.values);
  }
  async all() {
    return { results: this.run_(false), success: true, meta: {} };
  }
  async run() {
    return this.all();
  }
  async raw() {
    return this.run_(true);
  }
  async first() {
    return this.run_(false)[0] ?? null;
  }
}

export type Mail = { to: string; subject: string; text: string; html: string };
export const outbox: Mail[] = [];
export const mail = { isDown: false };
export const files = new Map<string, { bytes: Uint8Array; contentType: string }>();

export const env = {
  BETTER_AUTH_URL: 'https://help.test',
  BETTER_AUTH_SECRET: 'a-secret-only-for-tests-0123456789',
  DB: {
    prepare: (sql: string) => new Statement(sql),
    async batch(statements: Statement[]) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.all());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  },
  EMAIL: {
    async send(message: Mail) {
      if (mail.isDown) return { data: null, error: { code: 'send_failed', message: 'Down' } };
      outbox.push(message);
      return { data: { id: String(outbox.length) }, error: null };
    }
  },
  STORAGE: {
    async put(key: string, bytes: Uint8Array, { contentType }: { contentType: string }) {
      files.set(key, { bytes, contentType });
    },
    async get(key: string) {
      const file = files.get(key);
      return file ? { body: file.bytes, contentType: file.contentType } : null;
    },
    async delete(keys: string[]) {
      for (const key of keys) files.delete(key);
    }
  }
};
