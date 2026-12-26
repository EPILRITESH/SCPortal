// Daily backup. The standalone Apps Script job (backup/google-apps-script.gs) calls GET /api/backup/export
// with header X-Backup-Key every day and writes each tab into the separate backup sheet (never the FMS sheet).
// Passwords, secrets and uploaded file bytes are never exported.
import { Router } from 'express';
import config from '../../project.config.js';
import { all, setting, setSetting } from '../db.js';
import { stepsOf } from '../fms.js';
import { SALES_TABS } from '../sheet.js';

const r = Router();
const MAX = 45000; // Google Sheets: 50,000 characters per cell
const cell = (v) => (v == null ? '' : typeof v === 'string' && v.length > MAX ? `${v.slice(0, MAX)}… [cut]` : v);

const stepFields = (p) => p.steps.flatMap((s) => s.fields || []);

export async function backupTabs() {
  const tabs = {};
  const steps = await stepsOf();
  const users = Object.fromEntries((await all('SELECT id, name FROM users')).map((u) => [u.id, u.name]));
  for (const p of config.processes) {
    const recs = await all('SELECT * FROM records WHERE process=? ORDER BY id', p.key);
    const codes = Object.fromEntries((await all('SELECT id, code FROM records')).map((x) => [x.id, x.code]));
    tabs[p.label] = {
      columns: ['Code', 'Status', 'Stage', ...p.fields.map((f) => f.label), ...stepFields(p).map((f) => f.label), 'Created at', 'Closed at'],
      rows: recs.map((x) => {
        const f = JSON.parse(x.fields || '{}');
        return [x.code, x.status, x.stage, ...p.fields.map((d) => cell(d.type === 'record' ? codes[f[d.key]] || f[d.key] : f[d.key])), ...stepFields(p).map((d) => f[d.key]), x.created_at, x.closed_at].map(cell);
      }),
    };
    const ps = steps.filter((s) => s.process === p.key);
    const insts = await all(`SELECT si.*, r.code FROM step_instances si JOIN records r ON r.id=si.record_id WHERE r.process=? ORDER BY r.id, si.id`, p.key);
    tabs[`${p.label} – Steps`] = {
      columns: ['Code', 'Step no', 'Step', 'Planned', 'Actual', 'State', 'Status / Result', 'Remark', 'Delay (hours)', 'Done by', 'Step fields'],
      rows: insts.map((i) => {
        const s = ps.find((x) => x.code === i.step_code);
        return [i.code, s?.no, s?.name || i.step_code, i.planned_at, i.actual_at, i.state, i.result, i.remark, i.delay_hours, users[i.done_by] || '', i.data].map(cell);
      }),
    };
  }
  tabs['Activity Log'] = { columns: ['Time', 'Record', 'Action', 'Detail', 'By'],
    rows: (await all('SELECT a.*, r.code FROM activity a LEFT JOIN records r ON r.id=a.record_id ORDER BY a.id')).map((a) => [a.created_at, a.code, a.action, a.detail, users[a.user_id] || ''].map(cell)) };
  tabs.Masters = { columns: ['Type', 'Name', 'Active'], rows: (await all('SELECT * FROM masters ORDER BY type, name')).map((m) => [m.type, m.name, m.active]) };
  tabs.Users = { columns: ['Name', 'Login', 'Email', 'Phone', 'Role', 'Active'], rows: (await all('SELECT * FROM users ORDER BY id')).map((u) => [u.name, u.login, u.email, u.phone, u.role, u.active].map(cell)) };
  // SC Portal tables
  const codeOf = Object.fromEntries((await all('SELECT id, code FROM records')).map((x) => [x.id, x.code]));
  tabs['Follow-up History'] = { columns: ['Code', 'Step', 'Follow-up no', 'Planned', 'Done at', 'Next date', 'Result', 'Remark', 'By'],
    rows: (await all('SELECT * FROM step_followups ORDER BY record_id, step_code, followup_no')).map((x) => [codeOf[x.record_id], x.step_code, x.followup_no, x.planned_at, x.done_at, x.next_date, x.result, x.remark, users[x.user_id] || ''].map(cell)) };
  tabs['Step-4 Sales (calculated)'] = { columns: ['Code', 'Window from', 'Window to', 'SO qty', 'SO amount', 'SO numbers', 'First sale date', 'Open order amt', 'Cut-reel amt', 'Cancel amt', 'Amount', 'Net amount', 'Remark', 'Source'],
    rows: (await all('SELECT * FROM enquiry_sales ORDER BY record_id')).map((x) => [codeOf[x.record_id], x.window_from, x.window_to, x.so_qty, x.so_amount, x.so_numbers, x.so_date, x.open_amount, x.cutreel_amount, x.cancel_amount, x.amount, x.net_amount, x.remark, x.source].map(cell)) };
  // ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0 – every sheet column (typed + formula)
  for (const [kind, t] of Object.entries(SALES_TABS)) {
    tabs[t.title] = { columns: t.cols.map((c) => c.label),
      rows: (await all('SELECT cols FROM sales_rows WHERE kind=? ORDER BY doc_date, id', kind)).map((x) => { const c = JSON.parse(x.cols || '{}'); return t.cols.map((d) => cell(c[d.col])); }) };
  }
  tabs.Dealers = { columns: ['Dealer', 'Type', 'Location', 'Contact no', 'Email', 'Contact person', 'Local/Export', 'Dream client', 'Active'],
    rows: (await all('SELECT * FROM dealers ORDER BY name')).map((x) => [x.name, x.type, x.location, x.contact_no, x.email, x.contact_person, x.market, x.dream, x.active].map(cell)) };
  tabs.Holidays = { columns: ['Date', 'Name'], rows: (await all('SELECT * FROM holidays ORDER BY date')).map((h) => [h.date, h.name]) };
  tabs['SCOT – calling status'] = { columns: ['Consignee', 'Date', 'Status', 'Remark', 'Updated at', 'By'],
    rows: (await all('SELECT * FROM scot_calls ORDER BY consignee_key, date')).map((x) => [x.consignee_key, x.date, x.status, x.remark, x.updated_at, x.updated_by].map(cell)) };
  tabs['SCOT – remarks'] = { columns: ['Consignee', 'Remarks', 'Updated at', 'By'], rows: (await all('SELECT * FROM scot_notes ORDER BY consignee_key')).map((x) => [x.consignee_key, x.remarks, x.updated_at, x.updated_by].map(cell)) };
  const CALL_COLS = ['id', 'call_date', 'call_at', 'caller_name', 'dealer', 'consignee', 'status', 'feedback', 'scot_code', 'shade', 'qc_complaint', 'next_date', 'updation', 'enquiry_id'];
  tabs['CRR calls'] = { columns: CALL_COLS, rows: (await all('SELECT * FROM calls ORDER BY id')).map((x) => CALL_COLS.map((c) => cell(x[c]))) };
  tabs['OPEN ORDER – typed RECO / DIRECT CANCEL'] = { columns: ['UID', 'RECO QTY', 'DIRECT CANCEL QTY', 'DISPATCH QTY', 'Updated at', 'By'],
    rows: (await all('SELECT * FROM open_order_manual ORDER BY uid')).map((x) => [x.uid, x.reco, x.direct_cancel, x.dispatch, x.updated_at, x.updated_by].map(cell)) };
  return tabs;
}

r.get('/backup/export', async (req, res) => {
  const key = await setting('backup_key', '');
  if (!key || req.headers['x-backup-key'] !== key) return res.status(401).json({ error: 'Invalid backup key' });
  const tables = await backupTabs();
  const at = new Date().toISOString();
  // remembered so Settings → Backup can show when the backup job last took the data
  await setSetting('backup_last', JSON.stringify({ at, tables: Object.keys(tables).length, rows: Object.values(tables).reduce((n, t) => n + t.rows.length, 0) }));
  res.json({ app: config.app.name, generated_at: at, emails: config.backup.emails, tables });
});

export default r;
