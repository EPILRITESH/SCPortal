#!/usr/bin/env python3
"""
Convert the Google Sheet "FMS-31 (CRR VER: 3)" (downloaded as .xlsx) into JSON files for the SC Portal.

    python3 scripts/migrate-sheet.py "FMS-31 (CRR VER 3).xlsx" migration-data/

Writes (keep them out of git – they hold customer data):
    enquiries.json   rows for POST /api/import-crr   (codes, steps M1/L2/N3, follow-up history)
    dealers.json     rows for POST /api/dealers      (CLIENT DETAILS + every dealer used in enquiries)
    sales-so.json / sales-open.json / sales-cutreel.json / sales-cancel.json  rows for POST /api/sales/upload
    masters.json     extra drop-down values seen in the sheet
    report.txt       counts to reconcile with the sheet
Mapping is documented in docs/CRR-FMS31-ANALYSIS.md (section "Data migration").
"""
import sys, json, os, collections, datetime as dt
import openpyxl

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
wb = openpyxl.load_workbook(src, read_only=True, data_only=True)


def col(letter):
    n = 0
    for ch in letter:
        n = n * 26 + ord(ch) - 64
    return n - 1


def s(v):
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    t = str(v).strip()
    return t or None


def ts(v):
    """datetime → 'YYYY-MM-DD HH:MM:SS' (sheet times are already IST)."""
    if isinstance(v, dt.datetime):
        return v.replace(microsecond=0).strftime('%Y-%m-%d %H:%M:%S')
    if isinstance(v, dt.date):
        return v.strftime('%Y-%m-%d 00:00:00')
    if isinstance(v, str):
        for f in ('%d/%m/%Y %H:%M:%S', '%d/%m/%Y', '%Y-%m-%d %H:%M:%S', '%Y-%m-%d'):
            try:
                return dt.datetime.strptime(v.strip(), f).strftime('%Y-%m-%d %H:%M:%S')
            except ValueError:
                pass
    return None


def day(v):
    t = ts(v)
    return t[:10] if t else None


def num(v):
    try:
        return float(v) if v not in (None, '') else None
    except (TypeError, ValueError):
        return None


def at19(d):
    return f'{d} 19:00:00' if d else None


# ---- Data tab: every step update (used to repair code collisions + follow-up history) ----
STEP = {'Step-1 (MEETING)': 'M1', 'Step-2 (LEAD ASSIGN TO)': 'L2', 'Step-3 (NEGOTIATION )': 'N3', 'Step-4 (FOLLOW UP)': 'FU'}
log = collections.defaultdict(list)
for r in wb['Data'].iter_rows(min_row=3, values_only=True):
    code, step, t = s(r[0]), STEP.get(r[1]), ts(r[2])
    if code and step and t:
        log[(code, step)].append({'t': t, 'next': day(r[4]), 'remark': s(r[5])})
for v in log.values():
    v.sort(key=lambda x: x['t'])

# ---- ECS form: section-2 fields by code ----
ecs = {}
for r in wb['CRR - ECS FORM'].iter_rows(min_row=3, values_only=True):
    c = s(r[2])
    if c:
        ecs[c] = {'so_number': s(r[11]), 'shade': s(r[12]), 'bf_gsm_size_reels': s(r[13]), 'crm_activity': s(r[14]), 'delivery_date': day(r[15])}

SHADES = {'GOLDEN', 'NATURAL', 'CADBURY'}
stats = collections.Counter()
masters = collections.defaultdict(set)
rows = []
dealers_used = {}
for r in wb['FMS - 31 CRR'].iter_rows(min_row=9, values_only=True):
    g = lambda L: r[col(L)] if col(L) < len(r) else None
    code = s(g('C'))
    if not code or not code.startswith('CRR'):
        continue
    enq = day(g('B'))
    if not enq:
        stats['skipped: no enquiry date'] += 1
        continue
    stats['enquiries'] += 1
    e2 = ecs.get(code, {})
    fields = {
        'enquiry_date': enq, 'dealer': s(g('D')), 'consignee': s(g('E')), 'requirement': num(g('F')) or 10,
        'quality': s(g('J')) or 'ALL BF / GSM', 'erf': s(g('K')) or 'SC1', 'lhb': s(g('L')) or 'CHANDANI',
        'type': s(g('I')) or 'CRR', 'source': s(g('M')) or 'SCOT', 'category': s(g('G')), 'location': s(g('H')),
        'shade': e2.get('shade') if (e2.get('shade') or '').upper() in SHADES else None,
        'crm_activity': e2.get('crm_activity'), 'so_number': e2.get('so_number'), 'bf_gsm_size_reels': e2.get('bf_gsm_size_reels'),
        'delivery_date': e2.get('delivery_date'), 'only_s1_date': day(g('BA')), 'c7d7_sales': s(g('BO')) if s(g('BO')) in ('YES', 'NO') else None,
        # captured by the steps
        'scot_type': s(g('R')), 'runs': s(g('S')), 'lead_assigned_to': s(g('T')), 'scot_type_3': s(g('AC')),
        'next_followup_date': day(g('AB')),
    }
    if fields['shade']:
        fields['shade'] = fields['shade'].upper()
    if not fields['dealer'] or not fields['consignee']:
        stats['skipped: dealer/consignee missing'] += 1
        stats['enquiries'] -= 1
        continue
    dealers_used[fields['dealer'].upper()] = {'type': fields['category'], 'location': fields['location']}
    fields['dealer'] = fields['dealer'].upper()
    for k, m in (('scot_type', 'scot'), ('scot_type_3', 'scot'), ('runs', 'runs'), ('lead_assigned_to', 'lead_person'), ('lhb', 'lhb')):
        if fields[k]:
            masters[m].add(fields[k])

    floor = (dt.date.fromisoformat(enq) - dt.timedelta(days=1)).isoformat()

    def actual(key, sheet_value):
        """Sheet actual, unless it is an old enquiry with the same code (then the first Data row after the enquiry)."""
        t = ts(sheet_value)
        if t and t[:10] >= floor:
            return t
        later = [x['t'] for x in log.get((code, key), []) if x['t'][:10] >= floor]
        if t:
            stats[f'{key}: actual repaired (code reused)'] += 1
        return later[0] if later else None

    steps = {}
    hist = []
    status, stage, closed = 'Open', None, None
    m1p = ts(g('N')) or at19(enq)
    m1a = actual('M1', g('O'))
    scot = (fields['scot_type'] or '').upper()

    def delay(p, a):
        if not (p and a):
            return None
        h = (dt.datetime.fromisoformat(a) - dt.datetime.fromisoformat(p)).total_seconds() / 3600
        return round(max(0, h), 1)

    if not m1a:
        steps['M1'] = {'planned_at': m1p}
        stage = 'Meeting'
    else:
        stats['M1 done'] += 1
        if scot == 'NO':
            steps['M1'] = {'planned_at': m1p, 'actual_at': m1a, 'result': 'Done – No Order (NO)', 'delay_hours': delay(m1p, m1a), 'data': {'scot_type': 'NO', 'runs': fields['runs']}}
            status, stage, closed = 'Closed', 'Done – No Order (NO)', m1a
        else:
            steps['M1'] = {'planned_at': m1p, 'actual_at': m1a, 'result': 'Done', 'delay_hours': delay(m1p, m1a), 'data': {'scot_type': fields['scot_type'], 'runs': fields['runs']}}
            l2p = ts(g('U')) or at19(m1a[:10])
            l2a = actual('L2', g('V'))
            if not l2a:
                steps['L2'] = {'planned_at': l2p}
                stage = 'Lead Assign'
            else:
                stats['L2 done'] += 1
                steps['L2'] = {'planned_at': l2p, 'actual_at': l2a, 'result': 'Assigned', 'delay_hours': delay(l2p, l2a), 'data': {'lead_assigned_to': fields['lead_assigned_to']}}
                fu = [x for x in log.get((code, 'FU'), []) if x['t'][:10] >= floor]
                n3p = ts(g('Y')) or (at19(fu[-1]['next']) if fu and fu[-1]['next'] else at19(l2a[:10]))
                n3a = actual('N3', g('Z'))
                prev = at19(l2a[:10])
                for i, x in enumerate(fu, 1):
                    hist.append({'step_code': 'N3', 'followup_no': i, 'planned_at': prev, 'done_at': x['t'], 'next_date': at19(x['next']), 'remark': x['remark']})
                    prev = at19(x['next']) or prev
                stats['follow-up history rows'] += len(hist)
                if not n3a:
                    steps['N3'] = {'planned_at': n3p, 'follow_ups': len(hist)}
                    stage = 'Negotiation / Follow-up'
                else:
                    stats['N3 done'] += 1
                    steps['N3'] = {'planned_at': n3p, 'actual_at': n3a, 'result': 'Negotiation Done', 'delay_hours': delay(n3p, n3a), 'follow_ups': len(hist),
                                   'data': {'scot_type_3': fields['scot_type_3'], 'next_followup_date': fields['next_followup_date']}}
                    status, stage, closed = 'Closed', 'Negotiation Done', n3a
    rows.append({'code': code, 'status': status, 'stage': stage, 'created_at': ts(g('A')), 'closed_at': closed, 'fields': fields, 'steps': steps, 'followups': hist})
    stats[f'status {status}'] += 1

# sheet remark for the rows that went through the `continue` path too
stats_remark = collections.Counter(s(r[col('AE')]) for r in wb['FMS - 31 CRR'].iter_rows(min_row=9, values_only=True) if s(r[col('C')]))
dupes = [c for c, n in collections.Counter(x['code'] for x in rows).items() if n > 1]
if dupes:
    print('WARNING duplicate codes:', dupes[:10])

json.dump(rows, open(os.path.join(out, 'enquiries.json'), 'w'), ensure_ascii=False)

# ---- dealers ----
dealers = {}
for r in wb['CLIENT DETAILS'].iter_rows(min_row=2, values_only=True):
    n = s(r[0])
    if n:
        dealers[n.upper()] = {'name': n.upper(), 'type': s(r[1]), 'location': s(r[2]), 'contact_no': s(r[3]), 'email': s(r[4]), 'contact_person': s(r[5]), 'market': s(r[6])}
for n, d in dealers_used.items():
    dealers.setdefault(n, {'name': n, 'type': d['type'], 'location': d['location']})
json.dump(list(dealers.values()), open(os.path.join(out, 'dealers.json'), 'w'), ensure_ascii=False)
masters['dream_client'] = {s(r[0]).upper() for r in wb['New DC Sheet'].iter_rows(min_row=2, values_only=True) if s(r[0])}
json.dump({k: sorted(v) for k, v in masters.items()}, open(os.path.join(out, 'masters.json'), 'w'), ensure_ascii=False)

# ---- sales tabs ----
def dump(kind, tab, fn):
    out_rows = []
    for r in wb[tab].iter_rows(min_row=2, values_only=True):
        x = fn(r)
        if x and x.get('doc_date'):
            out_rows.append(x)
    json.dump(out_rows, open(os.path.join(out, f'sales-{kind}.json'), 'w'), ensure_ascii=False)
    stats[f'sales {kind} rows'] = len(out_rows)
    stats[f'sales {kind} amount'] = round(sum(x.get('amount') or 0 for x in out_rows))

dump('so', 'ORDER SHEET SO', lambda r: {'doc_date': day(r[0]), 'doc_no': s(r[1]), 'dealer': s(r[2]), 'consignee': s(r[5]), 'qty': num(r[9]), 'amount': num(r[10])} if s(r[1]) else None)
dump('open', 'OPEN ORDER', lambda r: {'doc_date': day(r[0]), 'doc_no': s(r[2]) or s(r[1]), 'dealer': s(r[3]), 'consignee': s(r[4]), 'inward_qty': num(r[5]), 'dispatch_qty': num(r[10]), 'qty': num(r[13]), 'amount': num(r[14])} if s(r[4]) else None)
dump('cutreel', 'CUT-REEL', lambda r: {'doc_date': day(r[0]), 'dealer': s(r[1]), 'consignee': s(r[2]), 'doc_no': s(r[3]), 'qty': num(r[7]), 'amount': num(r[9])} if s(r[2]) else None)
dump('cancel', 'CANCEL S0', lambda r: {'doc_date': day(r[0]), 'doc_no': s(r[3]), 'qty': num(r[2]), 'amount': num(r[5]), 'item': s(r[4])} if s(r[3]) else None)

with open(os.path.join(out, 'report.txt'), 'w') as f:
    for k, v in sorted(stats.items()):
        f.write(f'{k}: {v}\n')
    f.write(f'sheet AE remark: {dict(stats_remark)}\n')
    f.write(f'dealers: {len(dealers)}\n')
print(open(os.path.join(out, 'report.txt')).read())
