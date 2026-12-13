# FMS-31 CRR (VER 3, 2025-26): analysis of the Google Sheets system

Study of the SC team's CRR enquiry FMS before converting it to an EPIL portal built from the master bundle.

| Item | Value |
|---|---|
| Workbook | `FMS-31 (CRR VER: 3)-2025-26` (Drive ID `1NmuHziYv6xf7w_HFIVxKnZ-Fearj-_WTDLiys7Gi3ic`, owner Ritesh Agarwal) |
| Intake form | `FMS SHEET 31 - VER-3 (CRR ECS Form)` → tab `CRR - ECS FORM` |
| Step form | `FMS-31 (CRR VER: 3)-2024-2025` (UID, Step-Code, Status) → tab `Data` |
| Doer dashboard | Looker Studio `FMS-31 (CRR VER: 3) 2024-2025` (table + "Click Here" per pending step) |
| Work instruction | WI-LG-008 v02, 18.08.26 (doer: SC Chandni) |
| Formula reference | "FMS-31 CRR formula template" (11 Dec 2026, @Mis) |
| Data studied | Excel export of the live file + live sheet read on 13 Dec 2026: 4,332 enquiries (01-Apr-2026 to 12-Dec-2026), 15,500 step-log rows, 3,654 SO lines, 235 open orders, 165 cut-reel bills, 3,100 cancel lines |

Contents: 1 Workbook map · 2 Forms · 3 Workflow (Steps 1–4) · 4 Step-4 sales logic · 5 Looker and reports · 6 Data mapping · 7 Masters · 8 Users and roles · 9 Backup · 10 Pain points · 11 Portal mapping · 12 Migration plan · 13 Open questions

---

## 1. Workbook map

33 tabs. Visible tabs in **bold**.

| Tab | Rows × cols | Role | Filled by |
|---|---|---|---|
| **FMS - 31 CRR** | 7,101 × 67 | Main step tracker, one row per enquiry | QUERY from ECS form (A–M), manual (R, S, T, BA, BO), formulas (rest) |
| **CRR - ECS FORM** | 4,475 × 27 | Intake form responses | Google Form + helper formulas (C, Q–U, W, X) |
| **Data** | 15,863 × 7 | Step-completion log | Step form responses (A–F) + key formula G |
| **ORDER SHEET SO** | 3,654 × 18 | Sales orders | Pasted from ERP (A–M) + formulas (N–R) |
| **OPEN ORDER** | 236 × 20 | Open/bulk orders | Pasted (A–O) + formulas (P–T) |
| CUT-REEL | 166 × 15 | Cut-reel bills | Pasted (A–J, L) + formulas (K, M, N) |
| CANCEL S0 | 3,100 × 11 | SO cancellations | Pasted (A–E, I) + formulas (F, G, H, J, K) |
| **DATA - ACTUAL** | 22,756 × 53 | One row per enquiry per step + weekly/monthly totals (MIS base) | Formulas only |
| BOTTLENECK (Dynamic)-M | 164 × 11 | Plan vs actual per step per month | Formulas over DATA - ACTUAL; plan numbers typed in formula |
| **BOTTLENECK (Static)-M** | 171 × 8 | Turnover target vs actual | Typed target + formula |
| **BOTTLENECK SHEET - STUDIO -(M)** | 229 × 12 | Looker Studio source for the bottleneck report | QUERY of the two Bottleneck tabs |
| **SC - WEEKLY REGISTER** | 4,332 × 9 | Date, enquiry, dealer, consignee, SCOT type, remark, week | QUERY of FMS |
| DB_Format | 1,243 × 24 | Doer pending-task list (Looker source) | SORT of 3 QUERYs driven by `Steps Directory` |
| Steps Directory | 4 × 6 | Step name, How, Step code, planned/actual range, query | Typed config |
| MEETING RESCUE SHEET / EXPORT … | 229 / 30 | Overdue Step-1 list (CRR / CRR EXPORT) | QUERY of FMS |
| NEGO RESCUE SHEET / EXPORT … | 2 / 2 | Overdue Step-3 list | QUERY of FMS |
| NP SUMMARY SHEET | 1,000 × 13 | Count of SCOT types per month per CRR-type, NP % | QUERY pivot of FMS |
| PF SUMMARY SHEET | 16 × 4 | PF count, PF sale done / not done per month | COUNTIFS on FMS |
| PR - DEALER GROWTH | 200 × 5 | Enquiries with SCOT = PR | QUERY of FMS |
| CLIENT DETAILS | 249 × 7 | Dealer master: type, location, contact, email, person, LOCAL/EXPORT | Typed |
| **New DC Sheet** | 50 × 1 | Dream-client consignee list | IMPORTRANGE from another file ("COPY PAST DC") |
| C7 LEADS SHEET | 20 × 5 | C7 leads per month (FMS-20) vs C7/D7 enquiries in FMS-31 | IMPORTRANGE + COUNTIFS |
| SC -C7 CRM ACTIVITY DATA | 2 × 10 | ECS rows with CRM Activity | QUERY (shows #N/A: no rows) |
| CRR COMMENT FORM | 155 × 9 | Call comments form (type of call, lead no., comment, call by) | Separate Google Form, **not linked to FMS** |
| PC CHACKLIST / DOER CHECK LIST | 18 × 1 | Checklists (text) | Typed |
| Holidays | 10 × 2 | Holiday dates for WORKDAY | **Empty** |
| Setup | 1 × 4 | "Install add-on to see BMP Formulas tab" | Text |
| Sheet73 / Sheet74 / Sheet76 | 1 × 1 | Empty | – |

External sources: `SCOT Sheet` (file `19rDp0l3…`, D:Q → last order date), DC file (`1aUnPZZ…`, COPY PAST DC), C7 lead file (`1XylnHU…`, C7 LEAD SUMMARY SHEET), and the MOC register `SC CRR (register) Weekly sheet (MOC)` (manual source, per WI).

### 1.1 How the tabs link

```
MOC weekly register (manual read) ──► ECS Google Form ──► CRR - ECS FORM ──QUERY A9──► FMS - 31 CRR (A–M)
                                                         ▲ CLIENT DETAILS (Q–U)          │
                                                                                         │ planned N/U/Y
Steps Directory ─► DB_Format (pending list) ─► Looker Studio "Click Here" ─► Step form ─► Data ─INDEX/MATCH─► FMS O/V/Z/AB
ERP / Looker export ─► ORDER SHEET SO · OPEN ORDER · CUT-REEL · CANCEL S0 ──SUMIFS/UID──► FMS AE–BK (Step-4)
SCOT Sheet (IMPORTRANGE) ─► FMS BL        New DC Sheet (IMPORTRANGE) ─► FMS AQ
FMS ─► DATA - ACTUAL ─► BOTTLENECK (Dynamic)-M ─► (Static)-M ─► BOTTLENECK SHEET - STUDIO ─► Looker Studio MIS
FMS ─► SC WEEKLY REGISTER · RESCUE sheets · NP / PF SUMMARY · PR DEALER GROWTH · OPEN ORDER!T (SC/S1 back-link)
```

---

## 2. Forms

### 2.1 Intake: FMS SHEET 31 - VER-3 (CRR ECS Form)

Logged in as `sc@epil.biz`. One submission per party called (WI step 4). Responses land in `CRR - ECS FORM` row 3 onward.

| Section | Field (form) | Options given by the team | Values actually in the data (4,332 rows) | Sheet column |
|---|---|---|---|---|
| 1 | Enquiry Date * | date | 01-Apr-26 … 12-Dec-26 | B |
| 1 | Dealer Name * | list of 218 dealers | 93 distinct; 6 not in CLIENT DETAILS (248 rows) | D |
| 1 | Consignee Name * | text | free text | E |
| 1 | Requirement * | qty | "10" default in almost all rows | F |
| 1 | Quality * | 16/18/20/22/24/28/35, ALL BF/GSM | 100% "ALL BF / GSM" | G |
| 1 | ERF | S1, S2, SC1, SC2, OSR1, OSR2 | SC1 4,203 · S1 119 · S2 10 | H |
| 1 | LHB | Chandani, Priyanka, John | 100% CHANDANI | K |
| 1 | Type | CRR, CRR EXPORT | CRR 4,253 · CRR EXPORT 79 | J |
| 1 | Source | SCOT, Phone, Email, WhatsApp, C7/D7, Export Calling, Other | SCOT 3,954 · C7/D7 249 · PHONE 129 | I |
| 2 | SO Number | text | 0 filled | L |
| 2 | Shade | Golden, Natural, Cadbury | 0 filled | M |
| 2 | BF/GSM/Size/Reels | text | 0 filled | N |
| 2 | CRM Activity | text | 0 filled | O |
| 2 | Delivery / Delivery Date | date | 0 filled | P |

Helper columns in the response tab: C `ENQUIRY NO.` = `"CRR-" & (last 4 digits of row above + 1)`; Q–U CATEGORY, LOCATION, CONTACT NO., EMAIL, CONTACT PERSON = VLOOKUP of Dealer in CLIENT DETAILS; W FY week; X month; Y Link and Z S1 enquiry Date (empty).

**Submission logic:** no validation beyond required fields; no duplicate check (WI says "never fill two forms for the same party on the same day" but nothing enforces it). If the row does not appear in FMS the doer clicks an **IMPORT DATA** button (Apps Script / BMP add-on) on the FMS tab.

**Enquiry number wraps:** the "+1 of last 4 digits" rule reached CRR-9999 on 06-Jun-2026 and restarted at CRR-0001 the same day. The step log still holds last year's CRR-0001…CRR-8792 (1,634 old codes), so MATCH can return last year's timestamp for this year's enquiry. 8 such wrong matches were found (e.g. CRR-9684, Step-1 actual 22-Jan-26 for a 22-May-26 enquiry).

### 2.2 Step form: FMS-31 (CRR VER: 3)-2024-2025

Opened only from the Looker "Click Here" link, prefilled: `…/viewform?usp=pp_url&entry.756291106=<CRR no>&entry.666276836=Step-1&entry.357269229=`.

| Field | Options | Data column |
|---|---|---|
| UID * | prefilled enquiry no. | A |
| Step-Code * | Step-1 (MEETING), Step-2 (LEAD ASSIGN TO), Step-3 (NEGOTIATION ), Step-4 (FOLLOW UP) | B |
| Status | Done | D |
| Next Follow up Date | date | E |
| Remark | text | F |
| (timestamp) | automatic | C |

Log volume: Step-1 5,946 rows / 4,981 codes (922 codes submitted more than once, up to 5×); Step-2 4,260 / 4,067; Step-3 3,882 / 3,759; Step-4 1,412 / 1,357 (1,388 carry a follow-up date, 50 codes have 2–3 follow-ups); 1,292 remarks. Duplicate submissions are common; FMS always takes the **first**.

### 2.3 Every place the form data is used

See §6 (data mapping). In short, Dealer and Consignee are the two most re-used fields (14 and 22 consumers); Enquiry Date drives every plan, week, month and sales window; Source/Type/ERF drive the rescue lists, Sales Person logic and the C7/D7 rule; Section 2 fields are not used anywhere except the (broken) C7 CRM tab.

---

## 3. Workflow

### 3.1 Header block (FMS rows 1–7)

| Row | Step-1 (N–S) | Step-2 (T–X) | Step-3 (Y–AD) | Step-4 (AE–AK) |
|---|---|---|---|---|
| 2 | Step-1 | Step-2 | Step-3 | Step-4 (+ "Step-4 (FOLLOW UP)" over AU) |
| 3 What | Step-1 (MEETING) | Step-2 (LEAD ASSIGN TO) | Step-3 (NEGOTIATION ) | SELL DATA |
| 4 Who | SC1/SC2 | SC1/SC2 | S1/S2/SC1/SC2 | – |
| 5 How | ZOOM Meeting | WHATSAPP / S1 | S1/WHATSAPP/EMAIL | GOOGLE SHEET |
| 6 When | 1 | SAME DAY | SAME DAY | 1 |

Row 3 text is a **lookup key**: `O = INDEX(Data!C, MATCH(C & N3, Data!G))`. Renaming a header breaks the step.

### 3.2 Planned-time formulas

| Step | Formula | Meaning | Weekend mask |
|---|---|---|---|
| 1 | `WORKDAY.INTL(INT(B),0,"0000001",Holidays)+19/24` | Enquiry date, 7:00 PM | Sun |
| 2 | `IF(R="NO","",IF(O="","",WORKDAY.INTL(INT(O),0,1,Holidays)+19:00))` | Step-1 actual date, 7:00 PM; none if SCOT = NO | Sat+Sun |
| 3 | `IF(AB<>"",AB,IF(V<>"",WORKDAY.INTL(INT(V),0,7,Holidays)+19:00,""))` | Follow-up date if any, else Step-2 actual date 7:00 PM | Fri+Sat |

TAT is 0 days everywhere, so the weekend masks never move a date (a Sunday enquiry is planned on Sunday). Holidays tab is empty.

Delay (Q, AD): `IF(actual="", INT(planned)-TODAY(), INT(planned)-INT(actual))` – whole days, negative = late. Step-2 delay (X) has no formula.

### 3.3 Step 1 – Meeting (planning, SCOT, Run)

1. Enquiry arrives from the form → N (planned) = enquiry date 19:00.
2. SC selects **SCOT TYPE** (R) exactly as the MOC "scot" column: ORD, NP, PF, PR, PD, PQC, NO, PQTY, GC, PI, ANO (data: PF 2,353 · NO 670 · ORD 588 · NP 497 · PR 127 · PD 61 · PI 30 · PQC 6).
3. SC selects **Runs** (S) from the MOC "feedback": GOLDEN, CRR EXPORT, OTHER, GC, CADBURY, 28 BF, SUPER DC, 22/24 BF, NATURAL grades, CUTREEL, MUHURAT.
4. Doer marks Done: Looker → Click Here → step form Step-1 → Data row → O (actual), P "Done", Q delay.

SCOT code meanings (WI): NP not picked · NO no order · PF positive, follow-up · PR price/rate issue (escalate to Aman Sir in "CRR SC 1 FOLLOWUP GROUP") · PI as per SCOT list · ORD order received.

### 3.4 Step 2 – Lead assignment

1. SC selects **LEAD ASSIGNED TO** (T): S1, S2, CHANDANI, MUSKAN, KAMINI, OSR1, OSR2 (data: CHANDANI 3,406 · blank 598 · S1 116 · MUSKAN 88 · OSR1 61 · KAMINI 51 · S2 12).
2. WI rule: PF / NP / ORD → CHANDANI · PR → S1 · NO → blank.
3. U (planned) appears once Step-1 is Done and SCOT ≠ NO.
4. Done via step form Step-2 → V, W.

### 3.5 Step 3 – Negotiation and follow-up loop

* Y (planned) = Step-2 actual date 19:00, **or** the Next Follow-up Date (AB) if one exists.
* Process A, negotiation done: step form Step-3 → Z (actual), AA "Done", AD delay.
* Process B, follow-up: step form **Step-4 (FOLLOW UP)** with a Next Follow-up Date → AB → Y moves to that date, AC = "PF".
* **Limitation of the sheet:** AB takes the *first* Step-4 row only, so the second and third follow-up dates are ignored; the loop is not really unlimited. Follow-up count and history are not kept on the FMS row (they exist only as extra Data rows). NEGO RESCUE lists rows where Y is set, AA blank, AB set and delay ≠ 0.

### 3.6 Step 4 – Sell data

Not a doer step. Calculated from four pasted sales tabs; see §4. The WI asks the doer only to check REMARK (SALE DONE green / NOT SALE red) and inform the buddy if an order came but REMARK still says NOT SALE.

### 3.7 What ends an enquiry

No explicit closed status. In practice: SCOT = NO (no Step-2/3), Step-3 Done, or REMARK = SALE DONE. Rescue sheets show what is overdue.

---

## 4. Step-4 sales logic (AE–BO)

### 4.1 Source tabs

| Tab | Pasted columns | Formula columns |
|---|---|---|
| ORDER SHEET SO | A Date, B So No., C Dealer, D bills, E NBD/CRR (dealer), F Consignee, G bills, H NBD/CRR (consignee), I Party P.O., J Quantity kg, K Amount, L Month, M Week ("WEEK-01/26") | N UID = Dealer-Consignee-M · O Rate = K/J · P LOCAL/EXPORT from CLIENT DETAILS · Q = CRR if E and H are CRR else NBD · R FY week ("WEEK-01") |
| OPEN ORDER | A Order date, B No., C Party order no., D Party, E Consignee, F Inward qty, G SO size received, H Cancel, I Reco, J Direct cancel, K Dispatch, L–N Pending, O AMT (×30) | P Month · Q FY week · R Year · S UID · T SC/S1 (looked up from FMS BB/BC → AX) |
| CUT-REEL | A Date, B Dealer, C Consignee, D Bill, E BF, F GSM, G Size, H Qty, I Rate, J Amount, L Week (typed, e.g. "WEEK-41") | K Month · M Year · N UID |
| CANCEL S0 | A Date, B SO no (number), C Cancel qty, D SC-SO number, E Reason, I Week (mostly blank) | F = C × K if C > 0 · G = "S" & 5 digits & "2526" · H Month · J Year · K Rate from SO (default 30) |

### 4.2 Matching methods

1. **Consignee + 7 days**: consignee = E and order date ≥ enquiry date and < enquiry date + 7 (for ERF = S1 the window starts at BA, ONLY S1 DATE). Used by AF, AG, AI; AW uses ≤ +7 (8 days).
2. **UID**: `PROPER(Dealer)-PROPER(Consignee)-PROPER(Week)` (BB), plus a "next week" UID (BC). Used by AH, AJ, BH, BI, BJ, BG.
3. **SO number**: consignee + Monday of enquiry week (BD) or of next week (BE) → SO no. → amount / cancel. Used by BJ fallback, BK, BG.

### 4.3 Columns

| Col | Header | Logic |
|---|---|---|
| AE | REMARK | `""` if AG = ""; NOT SALE if (Source = C7/D7 and BO = NO) [broken]; NOT SALE if AG = 0; else SALE DONE. Data: 1,060 SALE DONE / 3,272 NOT SALE |
| AF | ACTUAL ORDER QTY (MT) | Σ SO Quantity (method 1) / 1000 |
| AG | SO + OPEN ORDER AMT | Σ SO Amount (method 1); if 0 → Σ Open Order AMT; if 0 → Σ Cut-reel Amount |
| AH | TOTAL OPEN ORDER INWARD QTY | Σ Open Order F by UID BB, else BC |
| AI | OPEN ORDER DISPATCH QTY (SC/S1) | Σ Open Order I + J (method 1) |
| AJ | TOTAL OPEN ORDER DISPATCH QTY | Σ Open Order I + J by UID BB, else BC |
| AK | COMMENT FROM LINK | empty |
| AL–AP | Week range, FY week, Month, Year, CRR-TYPE (Runs else Source) | date helpers |
| AQ | Dream Clients | list from New DC Sheet, not row-linked |
| AR | Sales Person | ERF S1/S2 → ERF; SC cases → PRIYANKA or CHANDANI; else ERF or Lead (full rule in §11.4) |
| AS | ASSIGNED TO OTHER | S1/S2/OSR1/OSR2 if lead is one of them, else SC |
| AT | Month No. | FY month (Apr = 01) |
| AU / AV | Duplicate key / flag | consignee/week/AI for SALE DONE; OK or DUPLICATE |
| AW | SO AMT | Σ SO Amount, 8-day window |
| AX | SC / S1 - SALES | SC for CHANDANI/PRIYANKA/OTHER, S1 for S1 |
| AY / AZ | TOTAL SALES (W) / (M) | first row of week/month: Σ SO Amount by week (always 0, format mismatch) / by month |
| BA | ONLY S1 DATE | typed (69 rows) |
| BB / BC / BM | UID / next-week UID / Dealer-Week | keys |
| BD / BE / BF | SO no. this week / next week / next Monday | method 3 |
| BG | SO DATE | first matching date: Open Order → Cut-reel → SO → Cancel |
| BH / BI / BJ / BK | Cut-reel / Open order / SO / Cancel actual sales | UID or SO-no. sums |
| BL | LAST ORDER DATE | IMPORTRANGE SCOT Sheet D→Q by consignee |
| BN | PI/PQC/PD next follow-up date | empty |
| BO | C7/D7 SALES | typed YES/NO |

**Worked example – CRR-8794** (01-Apr-26, Daga Enterprises / Maheswari Packaging): SO S000842627 on 06-Apr-26, 451.08 kg, ₹14,209.02 is inside the window → AG 14,209.02, AE SALE DONE, AF 0.451, BD "-", BE S000842627, BJ 14,209.02, BG 06-Apr-26. SOs of 10-Apr (₹1,18,380) are outside the window and not counted.

**Conflict example – CRR-2784** (27-Nov-26, Royal Papers / M2R Corrugation): open order dated 26-Nov (one day before the enquiry) → AG 0, AE NOT SALE, but BI ₹60,00,000 (same week UID). DATA - ACTUAL/Looker counts ₹60 lakh while the register shows NOT SALE.

### 4.4 Step-4 status rule (as the sheet works today)

* **SALE DONE** = some SO / open order / cut-reel for the same consignee dated within 7 days from the enquiry date (or S1 date).
* **Sales value for MIS** = BH + BI + BJ − BK (DATA - ACTUAL AL = SO + cut-reel − cancel; open order is reported separately).
* **Step-4 actual date** in DATA - ACTUAL = BG (SO DATE).

---

## 5. Looker and reports

### 5.1 Looker Studio doer dashboard ("actual completion through Looker")

Looker Studio report `FMS-31 (CRR VER: 3) 2024-2025` (left menu also has Delegation 1, Checklist, Help Ticket, FMS-32). Source: **DB_Format**.

* Header: TOTAL ENQUIRY NO., date range (default today), filters Dealer, Consignee, Lead Assigned To, Step (MEETING / LEAD ASSIGN TO / NEGOTIATION / FOLLOW UP).
* Table: Planned, Enquiry No., Step, Dealer, Consignee, ERF, LHB, Lead Assigned To, **Click Here**.
* DB_Format A = SORT of 3 QUERYs (one per step, from `Steps Directory` F2:F4): rows where planned is set and actual is blank. E = prefilled step-form link. F "For PC" = Yes if planned < today. G–W enquiry details by lookup. X1 = NOW().
* **Looker itself records nothing.** Completion is the Google step form; Looker only lists pending rows and opens the form. The portal's "Looker – My Tasks + Click here" replaces all of this one-to-one.

### 5.2 Looker Studio MIS (bottleneck)

`DATA - ACTUAL` → `BOTTLENECK (Dynamic)-M` → `BOTTLENECK (Static)-M` → `BOTTLENECK SHEET - STUDIO -(M)` → Looker report.

| Step | Name in report | Monthly plan (typed in formula) | Actual |
|---|---|---|---|
| Step-0 | No. ECS Lead | 640 | count of enquiries in month (DATA - ACTUAL AE) |
| Step-1 | No. Meeting | 580 | Step-1 actuals in month |
| Step-2 | Lead Assigned To | – (excluded from Studio) | – |
| Step-3 | No. Negotiation | 568 | Step-3 actuals in month |
| Step-4 | Sale Done | 208 | Step-4 rows in month; amount = Σ SALES DONE (H) where U = OK |
| Step-5 | Turnover | ₹24,00,00,000 (typed per month) | Σ Step-4 sales amount of the month |

Example Nov-25: ECS leads 574 vs 640 (−10.31 %); turnover ₹10.07 Cr vs ₹24 Cr (−58.06 %).

### 5.3 Other reports (tabs)

| Report | Content | Consumer |
|---|---|---|
| SC - WEEKLY REGISTER | date, enquiry, dealer, consignee, SCOT type, remark, week | Weekly review |
| MEETING RESCUE (CRR / EXPORT) | Step-1 actual blank, with delay days (rows from 2,188 onward only) | Daily chase: currently ~228 + 8 rows |
| NEGO RESCUE (CRR / EXPORT) | Step-3 overdue with follow-up date | Daily chase |
| NP SUMMARY | Month × CRR-type × SCOT type counts, NP %, PL NP % | Management |
| PF SUMMARY | PF count, PF sale done / not done per month | Management |
| PR - DEALER GROWTH | SCOT = PR enquiries | Rate-issue follow-up |
| C7 LEADS SHEET | C7 leads (FMS-20) vs C7/D7 enquiries (FMS-31) per month | Lead conversion |
| DATA - ACTUAL totals | Weekly/monthly SO CRR/NBD, export CRR/NBD, open order amount and qty (inward, dispatch, SC, S1), cut-reel, cancel | Looker MIS |

### 5.4 KPIs to carry into the portal dashboard

Enquiries (Step-0) · Meetings done · Leads assigned · Negotiations done · Follow-ups pending / overdue · Sale done count and % · Sales amount (SO, open order, cut-reel, cancel, net) · Turnover vs target · SCOT type mix and NP % · PF conversion · On-time % and delay per step · Per sales person (AR) and SC / S1 split · Weekly (Mon–Sun FY week) and monthly views.

---

## 6. Data mapping: where every field is used

FMS column letters in brackets. "DA" = DATA - ACTUAL.

| Field | Origin | Used in |
|---|---|---|
| Timestamp | Form (A) | FMS A (sort key of the QUERY); FMS BB/BC/BM/BG tests `A<>""`; C7 CRM tab |
| Enquiry Date | Form (B) | FMS B → N planned; AL week range; AM FY week; AN month; AO year; AT FY month; AF/AG/AI/AW sales windows; BD/BF SO week; DA Step-0 date, J–L, V, AB–AF; Bottleneck Step-0; rescue sheets; weekly register; ECS W/X; C7 leads (month) |
| Enquiry No. | Form helper (C) | FMS C = unique key of everything: O/V/Z/AB lookups, DB_Format, Looker link, step form UID, DA A, DA lookups N–T/BA/F–I, weekly register, rescue, PR growth |
| Dealer Name | Form (D) | ECS Q–U lookup; FMS D; BB/BM UID; DB_Format; Looker filter; DA N; weekly register; rescue; PR growth; ORDER SHEET UID (via dealer on SO side); OPEN ORDER/CUT-REEL UID match; CLIENT DETAILS → category/location/LOCAL-EXPORT |
| Consignee Name | Form (E) | FMS E; AF/AG/AI/AW sums (consignee match); BB/BC UID; BD/BE SO lookup; BL last order date (SCOT Sheet); AU duplicate key; DB_Format; Looker filter; DA O and AG unique name; weekly register; rescue; PR growth; Dream-client list (by name) |
| Requirement | Form (F) | FMS F; BC (wrongly, inside next-week UID); DB_Format K |
| Category | CLIENT DETAILS → ECS Q | FMS G; DB_Format; DA P |
| Location | CLIENT DETAILS → ECS R | FMS H; DB_Format; DA Q |
| Type (CRR / CRR EXPORT) | Form (J) | FMS I; rescue sheets split CRR vs EXPORT; DA BA |
| Quality | Form (G) | FMS J; DB_Format |
| ERF | Form (H) | FMS K; AG/BA S1 window; AR sales person; AS; DB_Format; Looker column; DA R |
| LHB | Form (K) | FMS L; DB_Format; Looker column |
| Source | Form (I) | FMS M; AP CRR-TYPE (fallback); AE C7/D7 rule; rescue; DA S; C7 LEADS count (C7/D7); NP summary via AP |
| SO Number, Shade, BF/GSM/Size/Reels, CRM Activity, Delivery Date | Form (L–P) | Only `SC -C7 CRM ACTIVITY DATA` (no rows). Not in FMS. |
| Contact No., Email, Contact Person | CLIENT DETAILS → ECS S–U | Not used in FMS |
| SCOT TYPE | Manual (R) | U gate (NO stops Step-2); AR rule; DB_Format; NP SUMMARY; PF SUMMARY; PR DEALER GROWTH; weekly register |
| Runs | Manual (S) | AP CRR-TYPE → DA T, NP SUMMARY |
| Lead Assigned To | Manual (T) | AR, AS; DB_Format; Looker filter |
| Step actuals | Data (C) | O, V, Z → status, delay, next plan; DA B for Step-1/2/3; Bottleneck actuals; rescue |
| Next Follow-up Date | Data (E) | AB → Y plan, AC "PF", NEGO RESCUE, DB_Format U |
| ONLY S1 DATE | Manual (BA) | AG window for ERF S1 |
| C7/D7 SALES | Manual (BO) | AE (broken) |
| Sales tabs | Pasted | AE–AJ, AW, AY–AZ, BD–BK; DA F–I and all totals; Bottleneck Step-4/5; OPEN ORDER T |

---

## 7. Masters

| Master | Today | Portal |
|---|---|---|
| Dealers (218 per team; 248 rows in CLIENT DETAILS) | CLIENT DETAILS: name, type (DEALER/DIRECT/EXPORT/CUT REEL), location, contact, email, person, LOCAL/EXPORT | `dealers` master with these fields |
| Consignees | Free text in form | `consignees` master (name, linked dealer(s), dream-client flag, last order date) with type-ahead + "add new" |
| SCOT types | Dropdown (11 codes) | master with meaning text |
| Runs | Dropdown (~18) | master |
| ERF, LHB, Lead persons | Form/dropdown lists | users + master |
| Quality, Shade, Type, Source | Form options | masters |
| Holidays | Empty tab | Settings → Calendar & holidays |
| Dream clients | IMPORTRANGE list | flag on consignee (import from DC file) |

---

## 8. Users and roles

| Person / role | Does today | Portal role |
|---|---|---|
| SC – Chandani (doer, buddy, OSR) | Fills ECS form, SCOT/Runs, lead assign, marks Steps 1–3 Done, follow-ups, checks Step-4 | `sc` |
| Sales persons S1, S2, OSR1, OSR2, Muskan, Kamini, Priyanka | Receive leads, negotiate | `sales` (see own leads, update Step-3 / follow-ups) |
| Aman Sir Agarwal | Rate-issue (PR) decisions via WhatsApp group | `approver` (PR escalation queue) |
| MIS / Accounts | Paste ERP sales into 4 tabs | `mis` (sales upload) |
| Management | Looker reports | `viewer` (dashboard, reports) |
| Admin (Ritesh) | Owner | `admin` |

---

## 9. Backup

Today: Google Drive version history only; no scheduled copy; IMPORTRANGE files are single points of failure. Portal: the master-bundle standard (§05): D1 Time Travel 30 days, `npm run db:export` SQL dump, daily 7 PM Google-Sheet backup with dated .xlsx and email, plus raw sales uploads kept as files.

---

## 10. Pain points found in the sheet

1. Manual columns (R, S, T, BA, BO) sit beside a sorted QUERY spill: editing/deleting a form row shifts enquiries under the typed values.
2. Enquiry number wraps after 9999 and collides with last year's codes in the step log (8 wrong actuals found).
3. MATCH takes the first step-form row: duplicates (922 codes for Step-1) are hidden and only the first follow-up date counts – no real follow-up loop, no follow-up count.
4. BC next-week UID uses Consignee-Requirement instead of Dealer-Consignee → never matches.
5. Three different week formats ("WEEK-01", "WEEK-01/26", typed "WEEK-41") → AY always 0, UID matches miss, cut-reel weeks wrong.
6. Two different sale-matching methods give conflicting answers (CRR-2784: NOT SALE vs ₹60 lakh).
7. AE C7/D7 rule never fires (`M9=C7/D7` divides two cells).
8. CANCEL S0 rebuilds SO numbers with fixed suffix "2526"; this year's SOs end in "2627" → BK is always 0 and cancel rates fall back to 30.
9. X DELAY-2, AK, BN have no formula; Holidays empty; weekend masks differ per step and do nothing with TAT 0.
10. Fixed ranges: lookups stop at Data row 16,347 / 16,474 (log already 15,863); rescue sheets ignore FMS rows before 2,188.
11. O9/V9/Z9/AB9 contain #REF!; row 8 is a stray formula row.
12. Matching by names (dealer, consignee) – spelling variants break joins; 6 form dealers are not in the master.
13. DATA - ACTUAL has ~660,000 copied formula cells; FMS BD/BE run ~14,000 FILTER+SORTs → slow file.
14. Plans (640/580/568/208, ₹24 Cr) are typed inside formulas.
15. CRR COMMENT FORM and Section-2 form fields are collected but never used.

---

## 11. Portal mapping (proposal)

### 11.1 Records and screens

| Sheet | Portal |
|---|---|
| ECS form + FMS A–M | **New Enquiry** form (process `crr`, code `CRR-`), dealer/consignee pickers, duplicate warning (same dealer + consignee + date) |
| FMS sheet view | FMS sheet view (Planned / Actual / Status / Delay, sheet colours) |
| Looker + step form + Data | **Looker – My Tasks** with Click here window (result, step fields, remark) |
| Step-4 columns | **Sales** tab on each enquiry + **Sales Data** module (upload SO / Open Order / Cut-reel / Cancel) |
| Rescue sheets | Looker "Overdue" tab, filter by Type |
| Weekly register, NP/PF summary, PR growth, C7 leads | Reports page |
| DATA - ACTUAL + Bottleneck + Studio | Dashboard (plan vs actual per step per month, targets in Settings) + daily backup sheet "Steps" and "Sales" tabs for Looker Studio |
| CLIENT DETAILS, New DC Sheet | Masters |

### 11.2 Proposed step list

| Step | Code | Name | Doer | Planned (TAT) | Step fields | Results → next |
|---|---|---|---|---|---|---|
| 1 | M1 | Meeting | SC | Same day 7 PM from enquiry date (`days: 0`) | SCOT Type *, Runs | **Done** → Step 2 · **Done – NO (no order)** → close (stage "No Order") |
| 2 | L2 | Lead Assign | SC | Same day 7 PM from Step-1 actual | Lead Assigned To * | **Assigned** → Step 3 |
| 3 | N3 | Negotiation / Follow-up | Lead person (or SC) | Same day 7 PM from Step-2 actual; on re-plan = Next Follow-up Date | SCOT Type-3, Next Follow-up Date, Remark | **Negotiation Done** → Step 4 · **Next Follow-up** (requires date) → `replan` from the date, follow-up count +1, full history kept · **Close – Lost** → close |
| 4 | S4 | Sale | System (auto) | Window end = planned + 7 days (S1: from S1 date) | – | **Sale Done** (auto when a matched order arrives; actual = SO date) · **Not Sale** (auto at window end) |

Step-4 runs automatically after each sales upload and nightly (cron). An SC/admin can override with a reason (logged).

### 11.3 Step-4 in the portal: one matching rule

* Tables: `sales_orders`, `open_orders`, `cut_reels`, `so_cancels` (uploaded CSV/XLSX from the ERP export, de-duplicated by SO no. / bill no.).
* Match: same **dealer + consignee** (by master id, not text), order date in **[enquiry date (or S1 date), +7 days)** – the sheet's AG rule – with an optional "next week" grace configurable in Settings.
* Stored per enquiry: so_amount, so_qty_mt, open_order_amount, inward_qty, dispatch_qty, cut_reel_amount, cancel_amount, net_sale = SO + cut-reel − cancel, sale_date, matched order ids. SALE DONE = any matched SO / open order / cut-reel amount > 0.
* Cancel matched by full SO number (fixes the "2526" suffix bug).
* C7/D7 rule implemented as intended (Source = C7/D7 and C7/D7 Sales = NO → NOT SALE).

### 11.4 Rules kept from the sheet

* Sales Person (AR): ERF S1/S2 → ERF; else if Lead is PRIYANKA, or Lead in SC1/SC2/OSR1/OSR2, or (SCOT = NO and ERF SC1/SC2), or (ERF SC1/SC2 and Lead in S1/S2/OSR1/OSR2) → PRIYANKA if Lead = PRIYANKA else CHANDANI; else ERF if SCOT = NO or ERF = Lead, else Lead.
* SC / S1 split (AX), ASSIGNED TO OTHER (AS), CRR-TYPE (AP), FY week (Mon start; week 1 = week holding 1 April, shifted if 1 April is Fri–Sun), FY month (Apr = 01).
* Planned time 19:00; weekly off Sunday; holidays from Settings.

### 11.5 What changes on purpose (owner to approve)

Unique codes beyond 9999; every follow-up counted; Step-2 delay shown; one sales-matching rule (CRR-2784-type conflicts disappear); C7/D7 and cancel fixes; AY weekly total works. Numbers will differ from the sheet where the sheet was wrong; the migration report lists every difference.

---

## 12. Migration plan

1. Masters: CLIENT DETAILS → dealers; distinct consignees from ECS + sales tabs → consignees (dream-client flag from New DC Sheet).
2. Enquiries: 4,332 rows from FMS A–M + R, S, T, BA, BO, keeping codes (wrapped codes get a FY suffix only where they collide).
3. Step history: from `Data` (all rows, not only the first): Step-1/2/3 actuals; every Step-4 (FOLLOW UP) row → a follow-up instance with its date; remarks; the current waiting step with its planned time.
4. Sales: the four tabs as they are (3,654 / 235 / 165 / 3,100 rows), then run the matcher.
5. Reconcile: counts per SCOT type, per step done/pending, SALE DONE count and amount per month vs sheet; list every enquiry whose result changed and why.
6. Parallel run one week, then the sheet becomes view-only.

---

## 13. Open questions for the owner

1. Step-3 doer: SC (Chandani) for everyone, or the assigned lead person (S1, Muskan…)?
2. Step-4: keep the 7-day window from the enquiry date, or allow the next week too? Count open orders dated before the enquiry (CRR-2784 case)?
3. Should the sales data come from an ERP/Looker export upload (CSV/XLSX) daily, or can we connect to the ERP directly?
4. Enquiry codes after 9999: CRR-10000, CRR-10001… (recommended) or a FY prefix (CRR-2627-0001)?
5. Users: names and roles of everyone who will log in (SC, sales persons, Aman Sir, MIS, management).
6. Monthly targets (640 / 580 / 568 / 208 / ₹24 Cr) – still valid for 2026-27?
7. Section-2 form fields (SO no., shade, CRM activity, delivery) – keep as optional fields?
8. Link the CRR COMMENT FORM (call log) to enquiries in the portal?
9. Portal address: `epil-crr.epil.biz`?
