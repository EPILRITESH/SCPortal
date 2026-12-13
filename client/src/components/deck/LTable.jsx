// Looker Studio table as the old SC - CRR DECK drew it: coloured header, black row lines, heat-map columns,
// grand total row, "1 - 100 / 126 < >" pager, click a header to sort.
import { useMemo, useState } from 'react';
import { mix, C } from './lib.js';

const HEAD = { green: C.head, yellow: C.yellow, light: C.headLight, none: '#fff' };

export function Title({ children, className = '' }) {
  return <div className={`dk-title ${className}`}>{children}</div>;
}

/**
 * cols: [{ key, label, w, align, get(row)→value, fmt(value,row)→text, heat: colour, fill: colour, bold, nosort, color }]
 * groups: [[{ label, span, align }]] extra header rows above the column labels (pivot tables)
 */
export default function LTable({
  title, cols, rows, total, rowNum = false, pageSize = 100, height, head = 'green', band, groups, boxed = true, sort: sort0,
  blankRepeats = [], className = '', fontSize = 12, headSize, wrapHead = true, style, bandBg, bandAlign, dense,
}) {
  const [sort, setSort] = useState(sort0 || null);
  const [page, setPage] = useState(0);
  const val = (c, r) => (c.get ? c.get(r) : r[c.key]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const c = cols.find((x) => x.key === sort.key);
    const k = (r) => (!c ? r[sort.key] : c.sortVal ? c.sortVal(r) : val(c, r));
    return [...rows].sort((a, b) => {
      const x = k(a); const y = k(b);
      const n = typeof x === 'number' || typeof y === 'number' ? (x ?? -Infinity) - (y ?? -Infinity) : String(x ?? '').localeCompare(String(y ?? ''));
      return sort.dir === 'asc' ? n : -n;
    });
  }, [rows, sort, cols]);
  const range = useMemo(() => {
    const m = {};
    for (const c of cols) {
      if (!c.heat) continue;
      const v = rows.map((r) => val(c, r)).filter((x) => typeof x === 'number' && Number.isFinite(x));
      m[c.key] = v.length ? [Math.min(...v), Math.max(...v)] : [0, 0];
    }
    return m;
  }, [rows, cols]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pg = Math.min(page, pages - 1);
  const shown = sorted.slice(pg * pageSize, pg * pageSize + pageSize);
  const bg = (c, r) => {
    if (c.fill) return typeof c.fill === 'function' ? c.fill(r) : c.fill;
    if (!c.heat) return undefined;
    const v = val(c, r); if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
    const [lo, hi] = range[c.key];
    return mix(c.heat, hi === lo ? (v ? 0.85 : 0.08) : 0.08 + 0.92 * ((v - lo) / (hi - lo)));
  };
  const text = (c, r) => { const v = val(c, r); return c.fmt ? c.fmt(v, r) : v ?? ''; };
  const al = (c) => c.align || 'left';
  const clickSort = (c) => { if (c.nosort) return; setPage(0); setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 'desc' ? 'asc' : 'desc' })); };

  return (
    <div className={`dk-block ${className}`} style={style}>
      {title && <Title>{title}</Title>}
      <div className={`dk-table ${boxed ? 'dk-boxed' : ''} ${dense ? 'dk-dense' : ''}`} style={{ fontSize }}>
        <div className="dk-scroll" style={{ maxHeight: height }}>
          <table>
            <colgroup>{rowNum && <col style={{ width: 34 }} />}{cols.map((c) => <col key={c.key} style={{ width: c.w }} />)}</colgroup>
            <thead>
              {band && <tr><th colSpan={cols.length + (rowNum ? 1 : 0)} className="dk-band" style={{ background: bandBg, textAlign: bandAlign }}><span className="dk-band-t">{band}</span></th></tr>}
              {(groups || []).map((g, i) => (
                <tr key={i} className="dk-group">
                  {rowNum && <th style={{ background: HEAD[head] }} />}
                  {g.map((x, j) => <th key={j} colSpan={x.span || 1} style={{ background: HEAD[head], textAlign: x.align || 'right' }}>{x.label}</th>)}
                </tr>
              ))}
              <tr>
                {rowNum && <th style={{ background: HEAD[head] }} />}
                {cols.map((c) => (
                  <th key={c.key} onClick={() => clickSort(c)} style={{ background: c.headBg || HEAD[head], textAlign: al(c), whiteSpace: wrapHead ? 'normal' : 'nowrap', fontSize: headSize || fontSize - 1, cursor: c.nosort ? 'default' : 'pointer' }}>
                    {c.label}{sort?.key === c.key && <span className="dk-arrow">{sort.dir === 'asc' ? ' ▲' : ' ▼'}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i}>
                  {rowNum && <td className="dk-num">{pg * pageSize + i + 1}.</td>}
                  {cols.map((c) => {
                    const blank = blankRepeats.includes(c.key) && i > 0 && val(c, shown[i - 1]) === val(c, r);
                    return <td key={c.key} style={{ textAlign: al(c), background: bg(c, r), fontWeight: c.bold ? 700 : undefined, color: c.color }} className={blankRepeats.includes(c.key) ? 'dk-grouped' : ''}>{blank ? '' : text(c, r)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
            {total && (
              <tfoot>
                <tr>
                  {rowNum && <td />}
                  {cols.map((c) => <td key={c.key} style={{ textAlign: al(c) }}>{total[c.key] ?? ''}</td>)}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {sorted.length > 0 && (
          <div className="dk-pager">
            <span>{pg * pageSize + 1} - {Math.min(sorted.length, (pg + 1) * pageSize)} / {sorted.length}</span>
            <button type="button" disabled={pg === 0} onClick={() => setPage(pg - 1)}>‹</button>
            <button type="button" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>›</button>
          </div>
        )}
        {!sorted.length && <div className="dk-empty">No data</div>}
      </div>
    </div>
  );
}
