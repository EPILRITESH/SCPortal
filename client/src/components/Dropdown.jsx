// One dropdown for the whole portal (same look as the Looker Studio report):
//  • Dropdown       – pick one value, with a search box for long lists
//  • MultiDropdown  – Looker filter: tick boxes, record count, "ONLY", search
//  • DateRange      – Looker "Select date range": start + end calendars, Cancel / Apply
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Search, Check, X } from 'lucide-react';

const norm = (o) => (typeof o === 'string' || typeof o === 'number' ? { value: String(o), label: String(o) } : { ...o, value: String(o.value) });

/** floating panel under the button; stays on screen, closes on outside click / Esc */
function usePopup(over = false, alignRight = false) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const pop = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current.getBoundingClientRect();
      const w = Math.max(r.width, pop.current?.offsetWidth || 0);
      const h = pop.current?.offsetHeight || 300;
      const top = over ? Math.max(4, Math.min(r.top, window.innerHeight - h - 8)) : r.bottom + 4 + h > window.innerHeight && r.top - 4 - h > 0 ? r.top - 4 - h : r.bottom + 4;
      const left = alignRight ? r.right - w : r.left;
      setPos({ top, left: Math.max(4, Math.min(left, window.innerWidth - w - 8)), minWidth: r.width });
    };
    place();
    const t = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { cancelAnimationFrame(t); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, over, alignRight]);
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (!btn.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const panel = (children, cls = '') => open && createPortal(
    <div ref={pop} style={{ position: 'fixed', zIndex: 1000, ...(pos || { visibility: 'hidden' }) }}
      className={`overflow-hidden rounded-md border border-slate-400 bg-[#cfd1f0] text-[13px] shadow-xl ${cls}`}>{children}</div>, document.body);
  return { open, setOpen, btn, panel };
}

function SearchBox({ value, onChange }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-400/50 px-3 py-2">
      <Search className="h-4 w-4 text-slate-600" />
      <input autoFocus className="w-full bg-transparent text-[13px] outline-none placeholder:text-slate-600" placeholder="Type to search" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/**
 * Single choice. value / onChange(value) / options (strings or {value,label}).
 * allowCustom: the typed text can be used as a new value. size 'sm' = inside a sheet cell.
 */
export function Dropdown({ value, onChange, options = [], placeholder = '— select —', allowCustom, clearable = true, size, variant, className = '', disabled, title, style }) {
  const { open, setOpen, btn, panel } = usePopup();
  const [q, setQ] = useState('');
  const opts = options.map(norm);
  const cur = opts.find((o) => o.value === String(value ?? ''));
  const shown = q ? opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : opts;
  const pick = (v) => { setOpen(false); setQ(''); if (v !== String(value ?? '')) onChange(v); };
  const sm = size === 'sm';
  return (
    <>
      <button type="button" ref={btn} disabled={disabled} title={title} style={style} onClick={() => setOpen(!open)}
        className={variant === 'tb' ? `tb-ctl tb-dd ${className}` : variant === 'dk' ? `dk-ctl dk-dd ${value ? 'dk-set' : ''} ${className}` : `flex w-full items-center justify-between gap-1 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${sm
          ? 'h-[22px] rounded border border-slate-400 bg-white px-1.5 text-[12px] hover:border-indigo-600'
          : 'min-h-[38px] rounded-md border border-slate-500 bg-white px-3 py-1.5 text-sm shadow-sm hover:border-indigo-600 focus:ring-2 focus:ring-indigo-100'} ${open ? 'border-indigo-600' : ''} ${className}`}>
        <span className={`truncate ${cur || value ? '' : variant === 'tb' || variant === 'dk' ? 'text-[#111]' : sm ? 'text-slate-400' : 'text-slate-600'}`}>{cur?.label ?? (value ? String(value) : placeholder)}</span>
        <ChevronDown className={`shrink-0 text-slate-600 ${sm ? 'h-3 w-3' : 'h-4 w-4'}`} />
      </button>
      {panel(
        <div className="w-full min-w-[12rem] max-w-[24rem]">
          {(opts.length > 7 || allowCustom) && <SearchBox value={q} onChange={setQ} />}
          <div className="max-h-72 overflow-y-auto py-1">
            {clearable && value && !q && <button type="button" className="block w-full px-3 py-1.5 text-left italic text-slate-600 hover:bg-[#b9bce8]" onClick={() => pick('')}>— clear —</button>}
            {shown.map((o) => (
              <button type="button" key={o.value} onClick={() => pick(o.value)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#b9bce8] ${o.value === String(value ?? '') ? 'font-semibold' : ''}`}>
                <Check className={`h-3.5 w-3.5 shrink-0 ${o.value === String(value ?? '') ? 'text-indigo-700' : 'invisible'}`} />
                <span className="truncate">{o.label}</span>{o.hint && <span className="ml-auto whitespace-nowrap pl-3 text-xs text-slate-600">{o.hint}</span>}
              </button>
            ))}
            {allowCustom && q && !opts.some((o) => o.label.toUpperCase() === q.toUpperCase()) && (
              <button type="button" className="block w-full px-3 py-1.5 text-left text-indigo-800 hover:bg-[#b9bce8]" onClick={() => pick(q.toUpperCase())}>Use “{q.toUpperCase()}”</button>
            )}
            {!shown.length && !(allowCustom && q) && <div className="px-3 py-2 text-slate-600">No match</div>}
          </div>
        </div>,
      )}
    </>
  );
}

/** Looker filter: label button; ticked values (empty = all); counts = { value: number }. The list opens over the button. */
export function MultiDropdown({ label, values, onChange, options, counts = {}, className = '' }) {
  const { open, setOpen, btn, panel } = usePopup(true);
  const [q, setQ] = useState('');
  const opts = options.map(norm);
  const all = !values.length;
  const isOn = (v) => all || values.includes(v);
  const shown = q ? opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : opts;
  const toggle = (v) => {
    const cur = all ? opts.map((o) => o.value) : values;
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    onChange(next.length === opts.length ? [] : next);
  };
  const text = all ? label : values.length === 1 ? opts.find((o) => o.value === values[0])?.label || values[0] : `${label} (${values.length})`;
  const box = (on) => <span className="grid h-[16px] w-[16px] shrink-0 place-items-center">{on ? <Check className="h-[15px] w-[15px] stroke-[2.5] text-[#333]" /> : <span className="h-[12px] w-[12px] rounded-[2px] border border-[#555]" />}</span>;
  return (
    <>
      <button type="button" ref={btn} onClick={() => setOpen(!open)} className={`lk-box lk-filter ${!all ? 'lk-on' : ''} ${className}`}>
        <span className="truncate">{text}</span><span className="lk-caret">▾</span>
      </button>
      {panel(
        <div className="lk-pop w-[300px]">
          <div className="lk-pop-head">
            <button type="button" onClick={() => onChange(all ? ['__none__'] : [])}>{box(all)}</button>
            <button type="button" className="flex-1 truncate text-left" onClick={() => setOpen(false)}>{label}</button>
            <span className="lk-pop-rc">Record Count</span>
          </div>
          <div className="lk-pop-search"><Search className="h-[14px] w-[14px]" />
            <input autoFocus placeholder="Type to search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="lk-pop-list">
            {shown.map((o) => (
              <div key={o.value} className="lk-pop-item group">
                <button type="button" onClick={() => toggle(o.value)}>{box(isOn(o.value))}</button>
                <button type="button" onClick={() => toggle(o.value)} className="lk-pop-name truncate text-left uppercase" title={o.label}>{o.label}</button><span className="flex-1" />
                <button type="button" onClick={() => onChange([o.value])} className="lk-only hidden group-hover:block">ONLY</button>
                <span className="w-9 text-right group-hover:hidden">{counts[o.value] ?? ''}</span>
              </div>
            ))}
            {!shown.length && <div className="px-4 py-2">No match</div>}
          </div>
        </div>,
        '!rounded-none !border-0 !bg-transparent !shadow-[0_2px_8px_rgba(0,0,0,.35)]',
      )}
    </>
  );
}

// ---------- date range ----------
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const show = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };

function Calendar({ title, month, setMonth, value, onPick, from, to }) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = ymd(new Date());
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const go = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  return (
    <div className="w-56">
      <div className="mb-1 text-center text-xs font-semibold">{title}</div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#444]">{MON[month.getMonth()]} {month.getFullYear()} ▾</span>
        <span className="flex"><button type="button" className="rounded p-0.5 hover:bg-black/10" onClick={() => go(-1)}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" className="rounded p-0.5 hover:bg-black/10" onClick={() => go(1)}><ChevronRight className="h-4 w-4" /></button></span>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px]">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="border-b border-slate-200 py-0.5 text-[9px] text-slate-500">{d}</div>)}
        <div className="col-span-7 py-1 text-left text-[10px] text-slate-500">{MON[month.getMonth()]}</div>
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const s = ymd(new Date(month.getFullYear(), month.getMonth(), d));
          const inRange = from && to && s >= from && s <= to;
          return (
            <button type="button" key={i} onClick={() => onPick(s)}
              className={`m-0.5 rounded-full py-0.5 ${s === value ? 'bg-[#3949ab] font-semibold text-white' : inRange ? 'bg-[#c5c8ec]' : 'hover:bg-black/10'} ${s === today && s !== value ? 'ring-1 ring-slate-700' : ''}`}>{d}</button>
          );
        })}
      </div>
    </div>
  );
}

/** from / to are 'YYYY-MM-DD' or ''; onChange(from, to) – Looker "Select date range" */
const LM = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (s) => (s ? `${LM[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}` : '');
export function DateRange({ from, to, onChange, label = 'Select date range', className = '', variant, long }) {
  const { open, setOpen, btn, panel } = usePopup(false, true);
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const [ma, setMa] = useState(new Date());
  const [mb, setMb] = useState(new Date());
  const [mode, setMode] = useState('auto');
  useEffect(() => {
    if (!open) return;
    setA(from); setB(to); setMode(from || to ? 'custom' : 'auto');
    setMa(from ? new Date(`${from}T00:00`) : new Date()); setMb(to ? new Date(`${to}T00:00`) : new Date());
  }, [open, from, to]);
  const preset = (m) => {
    setMode(m);
    const e = new Date(); const s0 = new Date();
    if (m === 'auto') { setA(''); setB(''); return; }
    if (m === 'today') { /* same day */ } else if (m === 'yesterday') { s0.setDate(s0.getDate() - 1); e.setDate(e.getDate() - 1); }
    else if (m === '7') s0.setDate(s0.getDate() - 6); else if (m === '30') s0.setDate(s0.getDate() - 29);
    else if (m === 'month') s0.setDate(1); else return;
    setA(ymd(s0)); setB(ymd(e)); setMa(new Date(s0)); setMb(new Date(e));
  };
  return (
    <>
      <button type="button" ref={btn} onClick={() => setOpen(!open)} className={variant === 'tb' ? `tb-ctl tb-dd ${className}` : `lk-box lk-date ${from || to ? 'lk-on' : ''} ${className}`}>
        <span className="truncate">{from || to ? `${(long ? longDate : show)(from) || '…'} - ${(long ? longDate : show)(to) || '…'}` : label}</span>{variant === 'tb' ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-600" /> : <span className="lk-caret">▾</span>}
      </button>
      {panel(
        <div className="lk-cal w-[460px] text-[11px]">
          <div className="lk-cal-head">
            <select className="lk-cal-auto" value={mode} onChange={(e) => preset(e.target.value)}>
              <option value="auto">Auto date range</option><option value="custom">Custom</option><option value="today">Today</option>
              <option value="yesterday">Yesterday</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="month">This month</option>
            </select>
          </div>
          <div className="flex gap-6 px-4 pt-2">
            <Calendar title="Start Date" month={ma} setMonth={setMa} value={a} from={a} to={b} onPick={(s1) => { setMode('custom'); setA(s1); if (b && s1 > b) setB(s1); }} />
            <Calendar title="End Date" month={mb} setMonth={setMb} value={b} from={a} to={b} onPick={(s1) => { setMode('custom'); setB(s1); if (a && s1 < a) setA(s1); }} />
          </div>
          <div className="flex justify-end gap-2 px-3 pb-3 pt-2">
            <button type="button" className="rounded px-3 py-1 font-medium hover:bg-black/5" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="rounded-full bg-[#e0e0e0] px-4 py-1 font-medium hover:bg-white" onClick={() => { onChange(a, b); setOpen(false); }}>Apply</button>
          </div>
        </div>,
        '!rounded-[3px] !border-0 !bg-white !shadow-[0_2px_10px_rgba(0,0,0,.35)]',
      )}
    </>
  );
}
