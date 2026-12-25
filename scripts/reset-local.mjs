// Empties the help center's tables in the local database, so the next page you
// open adds the sample from src/content again. Accounts stay. The published
// site is never touched.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const folder = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
const file = existsSync(folder)
  ? readdirSync(folder).find((name) => name.endsWith('.sqlite') && name !== 'metadata.sqlite')
  : undefined;
if (!file) {
  console.log('There’s no local database yet. Open the site once to make it.');
  process.exit();
}
const database = new DatabaseSync(join(folder, file));
database.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE');
for (const table of [
  'search_open', 'search', 'feedback', 'article_view', 'presence', 'redirect',
  'version', 'article', 'section', 'synonym', 'change', 'counter', 'meta'
])
  database.exec(`DELETE FROM "${table}"`);
database.exec('COMMIT');
database.close();
console.log('Done. The next page you open adds the sample again.');
