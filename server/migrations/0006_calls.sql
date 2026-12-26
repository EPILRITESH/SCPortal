-- CRR WebApp blueprint T4: every call made to a party (the old CRR weekly sheet + SCOT calling cells).
CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_date TEXT NOT NULL,          -- YYYY-MM-DD
  call_at TEXT NOT NULL,            -- when it was saved (IST)
  caller_id INTEGER,
  caller_name TEXT,
  consignee_key TEXT NOT NULL,
  dealer TEXT,
  consignee TEXT,
  status TEXT NOT NULL,             -- Connected / Busy / No answer / WhatsApp sent
  feedback TEXT,
  scot_code TEXT,                   -- PF / PR / NP / NO
  shade TEXT,
  qc_complaint TEXT,
  next_date TEXT,                   -- next follow-up date (needed when there is no enquiry)
  updation TEXT,                    -- later update on the same call
  enquiry_id INTEGER,               -- CRR enquiry raised from this call
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_calls_party ON calls(consignee_key, call_date);
CREATE INDEX IF NOT EXISTS idx_calls_date ON calls(call_date);
