-- Helper sheets in the portal (H4 OPEN ORDER, H5 ORDER SO).
-- OPEN ORDER - SHEET is worked out from INWARD QTY / SO MADE QTY / CANCEL QTY (sales_rows kinds inward, somade, cancelqty);
-- only the cells typed by hand in the old sheet are kept here: RECO QTY (I), DIRECT CANCEL QTY (J), DISPATCH QTY (K, export orders shipped without an SO line), per order (UID = consignee-party order no-order no).
CREATE TABLE IF NOT EXISTS open_order_manual (
  uid TEXT PRIMARY KEY,
  reco REAL,
  direct_cancel REAL,
  dispatch REAL,
  updated_at TEXT,
  updated_by TEXT
);
