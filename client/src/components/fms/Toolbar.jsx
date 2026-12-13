// One toolbar for every FMS-31 tab: same height, box, font and spacing for search, filters and buttons.
import { Search } from 'lucide-react';
import { Dropdown } from '../Dropdown.jsx';

/** filters on the left, buttons (right) on the right – one line */
export function Toolbar({ children, right }) {
  return (
    <div className="tb">
      <div className="tb-left">{children}</div>
      {right && <div className="tb-right">{right}</div>}
    </div>
  );
}

export function TbSearch({ value, onChange, placeholder = 'Search', width = 240 }) {
  return (
    <label className="tb-ctl tb-search" style={{ width }}>
      <Search className="h-3.5 w-3.5 shrink-0 text-slate-700" />
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** month filter (value YYYY-MM, '' = all months): this month back 36 months */
export function TbMonth({ value, onChange, width = 150 }) {
  const d = new Date(); const opts = [];
  for (let i = 0; i < 36; i++) {
    const y = d.getFullYear(); const m = d.getMonth();
    opts.push({ value: `${y}-${String(m + 1).padStart(2, '0')}`, label: `${MON[m]} ${y}` });
    d.setMonth(m - 1, 1);
  }
  return <Dropdown variant="tb" className="" value={value} onChange={onChange} placeholder="All months" options={opts} style={{ width }} />;
}

export function TbButton({ icon: I, children, primary, onClick, title, disabled }) {
  return (
    <button type="button" title={title} disabled={disabled} onClick={onClick} className={`tb-ctl tb-btn ${primary ? 'tb-primary' : ''}`}>
      {I && <I className="h-3.5 w-3.5" />}{children}
    </button>
  );
}

/** a few options side by side (like tabs), the chosen one highlighted */
export function TbSegment({ value, onChange, options }) {
  return (
    <div className="tb-seg">
      {options.map((o) => <button type="button" key={o.value} onClick={() => onChange(o.value)} className={value === o.value ? 'on' : ''}>{o.label}</button>)}
    </div>
  );
}

export const TbNote = ({ children }) => <span className="tb-note">{children}</span>;
