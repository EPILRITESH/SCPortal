-- H1 SCOT Sheet: the typed parts (daily calling status per consignee, remarks). Everything else on the sheet is worked out.
CREATE TABLE IF NOT EXISTS scot_calls (
  consignee_key TEXT NOT NULL,
  date TEXT NOT NULL,          -- YYYY-MM-DD (the date column of the sheet)
  status TEXT,                 -- Calling / PF / NP / NO / ORD / PR / PI / PD / PQC or a short note
  remark TEXT,                 -- what was said on the call (REMARKS col AA shows the latest)
  updated_at TEXT, updated_by TEXT,
  PRIMARY KEY (consignee_key, date)
);
CREATE INDEX IF NOT EXISTS idx_scot_calls_date ON scot_calls(date);
CREATE TABLE IF NOT EXISTS scot_notes (
  consignee_key TEXT PRIMARY KEY,
  remarks TEXT,                -- col AB Remarks (typed)
  updated_at TEXT, updated_by TEXT
);
