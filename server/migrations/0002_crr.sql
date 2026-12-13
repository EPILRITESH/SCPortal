-- SC Portal (FMS-31 CRR) additions.

-- Every follow-up cycle of a step (sheet kept only the first one in the Data tab; here nothing is lost)
CREATE TABLE IF NOT EXISTS step_followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL,
  step_code TEXT NOT NULL,
  followup_no INTEGER NOT NULL,
  planned_at TEXT,          -- when this cycle was due
  done_at TEXT NOT NULL,    -- when the doer updated it
  next_date TEXT,           -- the next follow-up date chosen
  result TEXT,
  remark TEXT,
  data TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fu_record ON step_followups(record_id, step_code);

-- Dealer master with details (sheet: CLIENT DETAILS)
CREATE TABLE IF NOT EXISTS dealers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  type TEXT,            -- category: DEALER / DIRECT / ...
  location TEXT,
  contact_no TEXT,
  email TEXT,
  contact_person TEXT,
  market TEXT,          -- LOCAL / EXPORT
  dream INTEGER NOT NULL DEFAULT 0,  -- New DC Sheet (dream client)
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT
);

-- Step-4 sales data (sheet tabs ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0)
-- kind: so | open | cutreel | cancel ; one table, uploaded from ERP exports
CREATE TABLE IF NOT EXISTS sales_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  doc_no TEXT,          -- SO number / order no
  doc_date TEXT,        -- YYYY-MM-DD
  dealer TEXT,
  consignee TEXT,
  consignee_key TEXT,   -- normalised consignee for matching
  qty REAL,             -- kg
  amount REAL,          -- rupees
  inward_qty REAL,      -- open order: inward
  dispatch_qty REAL,    -- open order: dispatched (I+J)
  item TEXT,
  extra TEXT,           -- JSON of other columns
  row_key TEXT NOT NULL,  -- de-duplication key
  batch TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(kind, row_key)
);
CREATE INDEX IF NOT EXISTS idx_sales_match ON sales_rows(kind, consignee_key, doc_date);
CREATE INDEX IF NOT EXISTS idx_sales_doc ON sales_rows(kind, doc_no);

-- Calculated Step-4 per enquiry (refreshed after each upload / enquiry edit)
CREATE TABLE IF NOT EXISTS enquiry_sales (
  record_id INTEGER PRIMARY KEY,
  window_from TEXT,
  window_to TEXT,
  so_qty REAL, so_amount REAL, so_numbers TEXT, so_date TEXT,
  open_amount REAL, open_inward REAL, open_dispatch REAL,
  cutreel_amount REAL,
  cancel_amount REAL,
  amount REAL,           -- sheet AG waterfall (SO, else open order, else cut-reel)
  net_amount REAL,       -- SO + cut-reel − cancel
  remark TEXT,           -- SALE DONE / NOT SALE
  source TEXT,           -- SO / OPEN ORDER / CUT-REEL / C7-D7
  computed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_es_remark ON enquiry_sales(remark);
