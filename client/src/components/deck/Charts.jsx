// Charts of the old report: grouped bars on a log scale (SCOT TYPES BY MONTHS) and the sales funnel.
import { int } from './lib.js';

export const SCOT_COLOURS = { PF: '#12b5cb', NO: '#f9ab00', ORD: '#1a73e8', NP: '#e52592', PR: '#e8710a', PD: '#7cb342', PI: '#24a9e0', PQC: '#d6487e' };

/** groups: [{ label, values: { PF: 216, … } }], series: ['PF', …] */
export function BarsLog({ groups, series, width = 640, height = 230 }) {
  const L = 34; const T = 30; const B = 26; const R = 6;
  const W = width - L - R; const H = height - T - B;
  const max = Math.max(1, ...groups.flatMap((g) => series.map((s) => g.values[s] || 0)));
  const top = 10 ** Math.ceil(Math.log10(max));
  // 0 sits one step below 1 (like Looker's log axis)
  const y = (v) => { const lv = v <= 0 ? -0.35 : Math.log10(v); return T + H - ((lv + 0.35) / (Math.log10(top) + 0.35)) * H; };
  const ticks = [0, 1, 5, 10, 50, 100, 500, 1000, 5000].filter((t) => t <= top);
  const gw = W / Math.max(1, groups.length); const bw = Math.min(10, (gw - 10) / series.length);
  return (
    <svg width={width} height={height} className="dk-svg">
      {series.map((s, i) => (
        <g key={s} transform={`translate(${L + 8 + i * 44},10)`}><rect width="10" height="7" fill={SCOT_COLOURS[s]} /><text x="13" y="7" fontSize="8">{s}</text></g>
      ))}
      {ticks.map((t) => <g key={t}><line x1={L} x2={L + W} y1={y(t)} y2={y(t)} stroke="#e0e0e0" /><text x={L - 6} y={y(t) + 3} fontSize="9" textAnchor="end">{t}</text></g>)}
      {[2, 3, 4, 6, 7, 8, 9, 20, 30, 40, 60, 70, 80, 90, 200, 300, 400].filter((t) => t <= top).map((t) => <line key={t} x1={L} x2={L + W} y1={y(t)} y2={y(t)} stroke="#f2f2f2" />)}
      {groups.map((g, gi) => {
        const x0 = L + gi * gw + (gw - bw * series.length) / 2;
        return (
          <g key={g.label}>
            {series.map((s, si) => {
              const v = g.values[s] || 0; if (!v) return null;
              const x = x0 + si * bw; const yy = y(v);
              return <g key={s}><rect x={x} y={yy} width={bw - 1} height={T + H - yy} fill={SCOT_COLOURS[s]} /><text x={x + bw / 2} y={yy - 2} fontSize="9" textAnchor="middle">{v}</text></g>;
            })}
            <text x={L + gi * gw + gw / 2} y={height - 8} fontSize="9" textAnchor="middle">{g.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

const FUNNEL = ['#1a73e8', '#12b5cb', '#e8710a', '#e52592', '#7cb342'];
/** steps: [{ label, value }] – widths by share of the first step */
export function Funnel({ steps, width = 300, rowH = 46 }) {
  const first = steps[0]?.value || 0;
  const w = (v) => (first ? Math.max(0.12, v / first) : 0.12) * (width - 20);
  return (
    <div className="dk-funnel">
      {steps.map((s, i) => {
        const top = w(s.value); const bot = w(steps[i + 1]?.value ?? s.value * 0.85);
        const pct = first ? Math.round((s.value / first) * 100) : 0;
        return (
          <div key={s.label} className="relative" style={{ height: rowH, width: width + 120 }}>
            <svg width={width} height={rowH}>
              <polygon points={`${(width - top) / 2},0 ${(width + top) / 2},0 ${(width + bot) / 2},${rowH - 2} ${(width - bot) / 2},${rowH - 2}`} fill={FUNNEL[i % FUNNEL.length]} />
            </svg>
            <div className="dk-funnel-lab" style={{ background: FUNNEL[i % FUNNEL.length], left: (width + top) / 2 + 6 }}>{pct}% ({int(s.value)})<br />{s.label}</div>
          </div>
        );
      })}
    </div>
  );
}
