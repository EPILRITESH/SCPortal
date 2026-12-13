# EPIL SC Portal – FMS-31 CRR

Web portal that replaces the Google Sheet **FMS-31 (CRR VER: 3)**, its ECS Google Form, the step form and the Looker Studio doer dashboard.
Built on the EPIL master template (Express + React, Cloudflare Worker + D1, EPIL green theme).

| Sheet / Google tool | Portal |
|---|---|
| CRR – ECS FORM (Section 1 + 2) | **New Enquiry** form (dealer search, category/location auto from the dealer master) |
| FMS – 31 CRR, steps 1–3 (Planned / Actual / Status / Delay) | **FMS sheet** view + enquiry page; planned = enquiry/previous step date at 7 PM, Sunday + holidays off |
| Looker "Click Here" + step form → Data tab | **Looker – My Tasks** → *Click here* → result. Done in one place, by the logged-in user |
| Step-3 follow-up (Step-4 FOLLOW UP rows, only the first kept) | *Next Follow-up* re-plans Step-3 on the chosen date, **unlimited cycles, every cycle kept** (follow-up history) |
| SCOT = NO → no Step-2 | Choosing SCOT **NO** closes the enquiry automatically |
| Step-4 SELL DATA (AE–BK) from ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0 | **Sales Data** upload (Excel/CSV) → SALE DONE / NOT SALE, amount, SO no, qty for every enquiry (same 7-day consignee rule, configurable) |
| BOTTLENECK tabs, Looker pages | **Reports**: monthly plan vs actual, weekly register, SCOT mix, lead persons, dealers, rescue (overdue) list |
| CLIENT DETAILS, New DC Sheet | **Dealers** page, dream clients master |
| — | Daily Google Sheet backup (Apps Script), roles, activity log, CSV export |

Full study of the sheet, formulas, bugs found and the data mapping: [`docs/CRR-FMS31-ANALYSIS.md`](docs/CRR-FMS31-ANALYSIS.md).

## Roles
`admin` everything · `sc` Sales Coordinator – enquiries + steps 1–3 + dealers · `sales` S1/S2/OSR · `approver` · `mis` sales-data upload · `viewer` management, read-only.

## Run locally
```bash
npm install && npm run install:all
npm run dev:server        # API  http://localhost:4000  (first login admin / admin@123, password change forced)
npm run dev:client        # app  http://localhost:5173
```

## Move the old sheet data in
```bash
python3 -m pip install openpyxl
npm run migrate:sheet -- "FMS-31 (CRR VER 3).xlsx" migration-data     # writes JSON + report.txt (git-ignored)
PORTAL_URL=https://<portal> PORTAL_PASSWORD=<admin password> npm run migrate:push
```
Codes, steps, actual times, follow-up history, dealers and all four sales tabs are carried over. New enquiries continue from CRR-10000.

## Deploy (Cloudflare)
```bash
npx wrangler d1 create epil-sc-portal          # paste database_id into wrangler.jsonc
npx wrangler secret put JWT_SECRET
npx wrangler secret put ADMIN_PASSWORD          # first admin password (never commit it)
npm run deploy
```

## Backup
A separate, standalone Google Apps Script job (`backup/google-apps-script.gs`, created at script.google.com – not inside any sheet)
pulls `/api/backup/export` every day at 7 PM IST and writes it to a **dedicated backup file**, never to the FMS-31 CRR sheet:
- Drive folder "EPIL SC Portal – Backup" → sheet "EPIL SC Portal – Backup (live)" (latest copy, one tab per table + Backup Log)
- sub-folder "Daily copies" → `EPIL SC Portal Backup YYYY-MM-DD.xlsx`, kept 60 days
The backup key lives in the job's Script properties (BACKUP_KEY), never in the file or git. The job refuses to write into
the FMS sheet. Settings → Backup shows the links and when the last backup ran (red if older than a day).
Cloudflare D1 also keeps its own 30-day point-in-time history (Time Travel) of the portal database.
