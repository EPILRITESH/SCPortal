// sheet-style read-only table used by the helper sheets
export const fmt = (v, d) => (v == null || v === '' ? '' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: typeof d === 'number' ? d : 2 }));
export const pctf = (v) => `${(Number(v || 0) * 100).toFixed(2)}%`;

/** plain sheet-style table: cols [{ k, label, num, f, w }] */
export function Grid({ cols, rows, total, height = '70vh', rowClass, rowKey }) {
  return (
    <div className="overflow-auto border border-slate-300 bg-white" style={{ maxHeight: height }}>
      <table className="border-separate border-spacing-0 text-[12px]">
        <thead className="sticky top-0 z-10"><tr>
          {cols.map((c) => <th key={c.k} style={{ minWidth: c.w }} className={`whitespace-nowrap border-b border-r border-slate-400 px-2 py-1.5 text-left text-[11px] font-bold ${c.typed ? 'bg-[#fff2cc]' : 'bg-[#d9ead3]'}`}>{c.label}</th>)}
        </tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={rowKey ? rowKey(r, i) : r.id ?? r.k ?? i} className={`odd:bg-[#eef4fc] hover:!bg-[#c9def7] ${rowClass?.(r) || ''}`}>
            {cols.map((c) => <td key={c.k} className={`whitespace-nowrap border-b border-r border-slate-200 px-2 py-1 ${c.num ? 'text-right tabular-nums' : ''}`}>{c.render ? c.render(r) : c.f ? c.f(r[c.k], r) : r[c.k] ?? ''}</td>)}
          </tr>
        ))}</tbody>
        {total && <tfoot className="sticky bottom-0"><tr>{cols.map((c) => <td key={c.k} className={`whitespace-nowrap border-t-2 border-slate-500 bg-slate-100 px-2 py-1 font-bold ${c.num ? 'text-right tabular-nums' : ''}`}>{total[c.k] ?? ''}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

