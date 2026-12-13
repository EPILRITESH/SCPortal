// One dropdown for the whole portal (same look as the Looker Studio report):
//  • Dropdown       – pick one value, with a search box for long lists
//  • MultiDropdown  – Looker filter: tick boxes, record count, "ONLY", search
//  • DateRange      – Looker "Select date range": start + end calendars, Cancel / Apply
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Search, Check, X } from 'lucide-react';

const norm = (o) => (typeof o === 'string' || typeof o === 'number' ? { value: String(o), label: String(o) } : { ...o, value: String(o.value) });

/** floating panel under the button; stays on screen, closes on outside click / Esc */
function usePopup() {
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
      const top = r.bottom + 4 + h > window.innerHeight && r.top - 4 - h > 0 ? r.top - 4 - h : r.bottom + 4;
      setPos({ top, left: Math.max(4, Math.min(r.left, window.innerWidth - w - 8)), minWidth: r.width });
    };
    place();
    const t = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { cancelAnimationFrame(t); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);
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
export function Dropdown({ value, onChange, options = [], placeholder = '— select —', allowCustom, clearable = true, size, className = '', disabled, title }) {
  const { open, setOpen, btn, panel } = usePopup();
  const [q, setQ] = useState('');
  const opts = options.map(norm);
  const cur = opts.find((o) => o.value === String(value ?? ''));
  const shown = q ? opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : opts;
  const pick = (v) => { setOpen(false); setQ(''); if (v !== String(value ?? '')) onChange(v); };
  const sm = size === 'sm';
  return (
    <>
      <button type="button" ref={btn} disabled={disabled} title={title} onClick={() => setOpen(!open)}
        className={`flex w-full items-center justify-between gap-1 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${sm
          ? 'h-[22px] rounded border border-slate-400 bg-white px-1.5 text-[12px] hover:border-indigo-600'
          : 'min-h-[38px] rounded-md border border-slate-500 bg-white px-3 py-1.5 text-sm shadow-sm hover:border-indigo-600 focus:ring-2 focus:ring-indigo-100'} ${open ? 'border-indigo-600' : ''} ${className}`}>
        <span className={`truncate ${cur || value ? '' : sm ? 'text-slate-400' : 'text-slate-600'}`}>{cur?.label ?? (value ? String(value) : placeholder)}</span>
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

/** Looker filter: label button; ticked values (empty = all); counts = { value: number } */
export function MultiDropdown({ label, values, onChange, options, counts = {}, className = '' }) {
  const { open, setOpen, btn, panel } = usePopup();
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
  return (
    <>
      <button type="button" ref={btn} onClick={() => setOpen(!open)}
        className={`ls-box flex h-[38px] w-52 items-center justify-between gap-2 px-3 text-[12px] font-medium uppercase ${open ? 'bg-[#76b852]' : ''} ${!all ? 'ring-2 ring-indigo-600/60' : ''} ${className}`}>
        <span className="truncate">{text}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" />
      </button>
      {panel(
        <div className="w-72">
          <div className="flex items-center gap-2 border-b border-slate-400/50 px-3 py-2 font-semibold">
            <button type="button" onClick={() => onChange(all ? ['__none__'] : [])} className="grid h-4 w-4 place-items-center rounded-sm border border-slate-700 bg-white">{all && <Check className="h-3 w-3" />}</button>
            <span className="flex-1 truncate uppercase">{label}</span><span className="text-xs">Record Count</span>
          </div>
          <SearchBox value={q} onChange={setQ} />
          <div className="max-h-72 overflow-y-auto py-1">
            {shown.map((o) => (
              <div key={o.value} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-[#b9bce8]">
                <button type="button" onClick={() => toggle(o.value)} className="grid h-4 w-4 shrink-0 place-items-center rounded-sm border border-slate-700 bg-white">{isOn(o.value) && <Check className="h-3 w-3" />}</button>
                <button type="button" onClick={() => toggle(o.value)} className="flex-1 truncate text-left text-[12px] uppercase" title={o.label}>{o.label}</button>
                <button type="button" onClick={() => onChange([o.value])} className="hidden rounded bg-slate-300 px-2 py-0.5 text-[10px] font-semibold group-hover:block">ONLY</button>
                <span className="w-8 text-right text-[12px] group-hover:hidden">{counts[o.value] ?? ''}</span>
              </div>
            ))}
            {!shown.length && <div className="px-3 py-2 text-slate-600">No match</div>}
          </div>
          {!all && <button type="button" className="flex w-full items-center justify-center gap-1 border-t border-slate-400/50 py-1.5 text-xs font-semibold hover:bg-[#b9bce8]" onClick={() => { onChange([]); setOpen(false); }}><X className="h-3 w-3" />Reset</button>}
        </div>,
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
        <span className="text-xs font-semibold">{MON[month.getMonth()]} {month.getFullYear()}</span>
        <span className="flex"><button type="button" className="rounded p-0.5 hover:bg-[#b9bce8]" onClick={() => go(-1)}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" className="rounded p-0.5 hover:bg-[#b9bce8]" onClick={() => go(1)}><ChevronRight className="h-4 w-4" /></button></span>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px]">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="py-0.5 text-slate-600">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const s = ymd(new Date(month.getFullYear(), month.getMonth(), d));
          const inRange = from && to && s >= from && s <= to;
          return (
            <button type="button" key={i} onClick={() => onPick(s)}
              className={`m-0.5 rounded-full py-0.5 ${s === value ? 'bg-indigo-700 font-semibold text-white' : inRange ? 'bg-[#b9bce8]' : 'hover:bg-[#b9bce8]'} ${s === today && s !== value ? 'ring-1 ring-slate-700' : ''}`}>{d}</button>
          );
        })}
      </div>
    </div>
  );
}

/** from / to are 'YYYY-MM-DD' or ''; onChange(from, to) */
export function DateRange({ from, to, onChange, label = 'Select date range', className = '' }) {
  const { open, setOpen, btn, panel } = usePopup();
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const [ma, setMa] = useState(new Date());
  const [mb, setMb] = useState(new Date());
  useEffect(() => {
    if (!open) return;
    setA(from); setB(to);
    setMa(from ? new Date(`${from}T00:00`) : new Date()); setMb(to ? new Date(`${to}T00:00`) : new Date());
  }, [open, from, to]);
  const preset = (n) => { const e = new Date(); const s = new Date(); s.setDate(s.getDate() - n + 1); setA(ymd(s)); setB(ymd(e)); };
  return (
    <>
      <button type="button" ref={btn} onClick={() => setOpen(!open)}
        className={`ls-box flex h-[38px] min-w-[9.5rem] items-center justify-between gap-3 px-3 text-[12px] ${from || to ? 'ring-2 ring-indigo-600/60' : ''} ${className}`}>
        <span>{from || to ? `${show(from) || '…'} – ${show(to) || '…'}` : label}</span><ChevronDown className="h-3.5 w-3.5" />
      </button>
      {panel(
        <div className="p-3">
          <div className="mb-3 flex flex-wrap gap-1 text-[11px]">
            {[['Today', 1], ['Last 7 days', 7], ['Last 30 days', 30]].map(([t, n]) => <button type="button" key={t} className="rounded border border-slate-500 bg-white/60 px-2 py-0.5 hover:bg-white" onClick={() => preset(n)}>{t}</button>)}
            <button type="button" className="rounded border border-slate-500 bg-white/60 px-2 py-0.5 hover:bg-white" onClick={() => { setA(''); setB(''); }}>Auto date range (all)</button>
          </div>
          <div className="flex gap-4">
            <Calendar title="Start Date" month={ma} setMonth={setMa} value={a} from={a} to={b} onPick={(s) => { setA(s); if (b && s > b) setB(s); }} />
            <Calendar title="End Date" month={mb} setMonth={setMb} value={b} from={a} to={b} onPick={(s) => { setB(s); if (a && s < a) setA(s); }} />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="rounded px-3 py-1 text-xs font-semibold hover:bg-[#b9bce8]" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="rounded-full bg-slate-200 px-4 py-1 text-xs font-semibold hover:bg-white" onClick={() => { onChange(a, b); setOpen(false); }}>Apply</button>
          </div>
        </div>,
      )}
    </>
  );
}
