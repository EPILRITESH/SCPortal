// Shared helpers for the FMS-31 sheet tabs: cell formatting like Google Sheets, CSV export, reading Excel / CSV / PDF / pasted rows.

/** 2026-04-01 18:37:13 → 01/04/2026 18:37:13 ; 2026-04-01 → 01/04/2026 */
export function sheetDate(v) {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return v ?? '';
  return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}:${m[6] || '00'}` : ''}`;
}
const DATE_COLS = new Set(['A', 'B', 'N', 'O', 'U', 'V', 'Y', 'Z', 'AB', 'BA', 'BF', 'BG', 'BL', 'BN']);
const MONEY_COLS = new Set(['AG', 'AW', 'AY', 'AZ', 'BH', 'BI', 'BJ', 'BK']);
export function fmsCell(col, v) {
  if (v == null || v === '') return '';
  if (DATE_COLS.has(col)) return sheetDate(v);
  if (MONEY_COLS.has(col) || ['AF', 'AH', 'AI', 'AJ'].includes(col)) {
    const n = Number(v);
    return Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: col === 'AF' ? 5 : 2 }) : v;
  }
  return String(v);
}
export function salesCell(colDef, v) {
  if (v == null || v === '') return '';
  if (colDef.type === 'date') return sheetDate(v);
  if (colDef.type === 'number') { const n = Number(v); return Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v; }
  return String(v);
}

export function downloadCsv(name, header, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

function parseDelimited(text, sep) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
/** text copied from Excel / Google Sheets (tab separated) or a CSV */
export const parsePasted = (text) => parseDelimited(text, text.includes('\t') ? '\t' : ',');

const cellOut = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

/** PDF report → rows: words on the same line form a row, a wide gap starts a new cell. Check the preview before uploading. */
async function readPdf(file) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const rows = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const items = (await (await doc.getPage(p)).getTextContent()).items.filter((i) => i.str.trim());
    const lines = [];
    for (const it of items) {
      const y = Math.round(it.transform[5]);
      let line = lines.find((l) => Math.abs(l.y - y) <= 2);
      if (!line) { line = { y, items: [] }; lines.push(line); }
      line.items.push({ x: it.transform[4], w: it.width, s: it.str });
    }
    lines.sort((a, b) => b.y - a.y);
    for (const l of lines) {
      l.items.sort((a, b) => a.x - b.x);
      const cells = []; let end = -1e9;
      for (const it of l.items) {
        if (it.x - end > 8 || !cells.length) cells.push(it.s.trim()); else cells[cells.length - 1] += ` ${it.s.trim()}`;
        end = it.x + it.w;
      }
      rows.push(cells);
    }
  }
  return rows;
}

/** Excel (.xlsx / old .xls from the ERP), CSV or PDF → array of rows (arrays of cells) */
export async function readTableFile(file) {
  if (/\.pdf$/i.test(file.name)) return readPdf(file);
  if (/\.(csv|txt|tsv)$/i.test(file.name)) return parsePasted(await file.text());
  if (/\.xls$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }).map((r) => r.map(cellOut));
  }
  const { default: readXlsx } = await import('read-excel-file');
  return (await readXlsx(file)).map((r) => r.map(cellOut));
}

export const normHead = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9%]/g, '');
