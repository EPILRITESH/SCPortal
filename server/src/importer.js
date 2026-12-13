// Fast bulk import of the old FMS-31 sheet (thousands of rows in a few D1 batches).
// row: { code, status, stage, created_at, closed_at, fields:{...},
//        steps:{ M1:{ planned_at, actual_at, result, data, follow_ups } },
//        followups:[{ step_code, followup_no, planned_at, done_at, next_date, result, remark }] }
// Rows whose code already exists are skipped, so the same file can be sent again safely.
import { all, batch, now, httpError } from './db.js';
import { process_, stepsOf, cleanFields, titleOf } from './fms.js';

export async function fastImport(procKey, rows) {
  const proc = process_(procKey);
  const steps = await stepsOf(proc.key);
  const stepKeys = steps.flatMap((s) => s.fields.map((f) => f.key));
  const codes = rows.map((r) => r.code).filter(Boolean);
  if (codes.length !== rows.length) throw httpError(400, 'Every imported row needs its sheet code');
  const existing = new Set((await all('SELECT code FROM records WHERE process=? AND code IN (SELECT value FROM json_each(?))', proc.key, JSON.stringify(codes))).map((r) => r.code));
  const t = now();
  const list = [];
  const errors = [];
  let created = 0;
  const rid = '(SELECT id FROM records WHERE process=? AND code=?)';
  for (const [i, row] of rows.entries()) {
    if (existing.has(row.code)) continue;
    let fields;
    try { fields = await cleanFields(proc, row.fields || {}); } catch (e) { errors.push({ row: i + 1, code: row.code, error: e.message }); continue; }
    // values captured by the steps (SCOT type, lead assigned to …) live in the record too
    for (const k of stepKeys) if (row.fields?.[k] != null && row.fields[k] !== '') fields[k] = row.fields[k];
    created++;
    list.push([`INSERT INTO records(process, code, title, status, stage, fields, created_at, updated_at, closed_at) VALUES(?,?,?,?,?,?,?,?,?)`,
      proc.key, row.code, titleOf(proc, fields), row.status || 'Open', row.stage || null, JSON.stringify(fields), row.created_at || t, t, row.closed_at || null]);
    for (const s of steps) {
      const h = row.steps?.[s.code];
      if (!h) continue;
      const state = h.state || (h.actual_at ? 'done' : 'pending');
      list.push([`INSERT INTO step_instances(record_id, step_code, planned_at, actual_at, state, result, remark, data, delay_hours, follow_ups, created_at) VALUES(${rid},?,?,?,?,?,?,?,?,?,?)`,
        proc.key, row.code, s.code, h.planned_at || null, h.actual_at || null, state, h.result || null, h.remark || 'Imported from sheet',
        h.data ? JSON.stringify(h.data) : null, h.delay_hours ?? null, h.follow_ups || 0, t]);
    }
    for (const f of row.followups || []) {
      list.push([`INSERT INTO step_followups(record_id, step_code, followup_no, planned_at, done_at, next_date, result, remark, created_at) VALUES(${rid},?,?,?,?,?,?,?,?)`,
        proc.key, row.code, f.step_code, f.followup_no, f.planned_at || null, f.done_at, f.next_date || null, f.result || 'Next Follow-up', f.remark || 'Imported from sheet', t]);
    }
    list.push([`INSERT INTO activity(record_id, action, detail, created_at) VALUES(${rid},?,?,?)`, proc.key, row.code, `${proc.noun} imported`, 'From Google Sheet FMS-31', t]);
  }
  await batch(list);
  return { created, skipped: rows.length - created - errors.length, errors };
}
