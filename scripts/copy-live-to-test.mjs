// Make the TEST database a fresh copy of LIVE (live is only read, never changed).
//   npm run test:reset-data
// The export file is written to the system temp folder and deleted afterwards (it holds customer data: never commit it).
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
const dir = mkdtempSync(path.join(tmpdir(), 'sc-copy-'));
const file = path.join(dir, 'live.sql');
try {
  run(`npx wrangler d1 export epil-sc-portal --remote --output "${file}"`);
  // drop every table in TEST first, then load the copy
  const tables = [...readFileSync(file, 'utf8').matchAll(/^CREATE TABLE (?:IF NOT EXISTS )?["`]?(\w+)/gm)].map((m) => m[1]);
  const drop = path.join(dir, 'drop.sql');
  writeFileSync(drop, ['PRAGMA defer_foreign_keys = true;', ...tables.reverse().map((t) => `DROP TABLE IF EXISTS "${t}";`)].join('\n'));
  run(`npx wrangler d1 execute DB --env test --remote --file "${drop}" -y`);
  run(`npx wrangler d1 execute DB --env test --remote --file "${file}" -y`);
  console.log('TEST database is now a copy of LIVE.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
