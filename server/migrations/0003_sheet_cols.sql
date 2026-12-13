-- Same columns as the Google Sheet tabs: every sales row and every Step-4 result keeps its sheet columns (A, B, … / AE … BM) as JSON.
ALTER TABLE sales_rows ADD COLUMN cols TEXT;
ALTER TABLE enquiry_sales ADD COLUMN cols TEXT;
