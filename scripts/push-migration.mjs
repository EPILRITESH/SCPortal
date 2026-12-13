// Send the JSON made by scripts/migrate-sheet.py to a running portal (local or live).
//   PORTAL_URL=https://<portal> PORTAL_LOGIN=admin PORTAL_PASSWORD=... node scripts/push-migration.mjs migration-data
// The password is read from the environment only – never write it in this file.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'migration-data';
const URL_ = (process.env.PORTAL_URL || 'http://localhost:4000').replace(/\/$/, '');
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
let token = '';
async function api(method, p, body) {
  for (let tries = 1; ; tries++) {
    const r = await fetch(URL_ + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    if (tries >= 3 || r.status < 500) throw new Error(`${method} ${p}: ${r.status} ${j.error || ''}`);
    await new Promise((res) => setTimeout(res, 2000 * tries));
  }
}

token = (await api('POST', '/api/auth/login', { login: process.env.PORTAL_LOGIN || 'admin', password: process.env.PORTAL_PASSWORD })).token;

// start clean: removes the CRR enquiries, steps and sales rows already in the portal
if (process.env.RESET === '1') console.log('reset', await api('POST', '/api/import-crr/reset', { confirm: 'DELETE ALL CRR DATA' }));

const masters = read('masters.json');
for (const [type, names] of Object.entries(masters)) await api('POST', '/api/masters', { type, names });
console.log('masters', Object.fromEntries(Object.entries(masters).map(([k, v]) => [k, v.length])));

const dealers = read('dealers.json');
console.log('dealers', await api('POST', '/api/dealers', { rows: dealers }));

const enq = read('enquiries.json');
let created = 0; const errors = [];
for (let i = 0; i < enq.length; i += 250) {
  const x = await api('POST', '/api/import-crr', { rows: enq.slice(i, i + 250) });
  created += x.created; errors.push(...x.errors);
  process.stdout.write(`\renquiries ${Math.min(i + 250, enq.length)}/${enq.length}`);
}
console.log(`\nenquiries created ${created}, errors ${errors.length}`, errors.slice(0, 5));

for (const kind of ['so', 'open', 'cutreel', 'cancel']) {
  const rows = read(`sales-${kind}.json`);
  const x = await api('POST', `/api/fms/sales/${kind}/bulk`, { rows, mode: 'replace', file: 'Google Sheet migration' });
  console.log(kind, { received: x.received, added: x.added, errors: x.error_count, first: x.errors[0] });
}
console.log('done');
