/**
 * EPIL SC Portal – daily backup (standalone Google Apps Script project, NOT inside any sheet).
 *
 * Where the backup goes (a separate place, never the FMS-31 CRR Google Sheet):
 *   Google Drive folder "EPIL SC Portal – Backup"
 *     ├─ "EPIL SC Portal – Backup (live)"   → one tab per portal table, overwritten every day (latest copy)
 *     └─ "Daily copies"                      → "EPIL SC Portal Backup YYYY-MM-DD.xlsx", one per day, kept KEEP_DAYS days
 *
 * Every day at BACKUP_HOUR (IST):
 *   1. Downloads all portal data from <portal>/api/backup/export (protected by the backup key).
 *   2. Writes it into the backup sheet, saves the dated .xlsx copy, deletes copies older than KEEP_DAYS.
 *   3. Adds a row to the "Backup Log" tab and emails backup.emails (project.config.js); "Backup FAILED" mail on error.
 *
 * Safety: the script refuses to write into the FMS-31 CRR sheet (or any sheet that has an "FMS - 31 CRR" tab),
 * and only ever deletes tabs it created itself.
 *
 * One-time setup:
 *   1. https://script.google.com → New project → name it "EPIL SC Portal – Backup job" → paste this file.
 *   2. Fill BACKUP_SHEET_ID and COPIES_FOLDER_ID (from the Drive links) – or leave them empty and the script
 *      creates the folder + sheet itself on the first run.
 *   3. Project Settings → Script properties → Add: BACKUP_KEY = <key from portal Settings → Backup>.
 *      (The key is kept in Script properties, never in this file / never in git.)
 *   4. Select "setup" → Run → allow access. Then "runBackup" → Run once to test.
 */
const PORTAL_URL = 'https://epil-sc-portal.epil.workers.dev/api/backup/export';
const BACKUP_SHEET_ID = '';      // "EPIL SC Portal – Backup (live)" sheet id
const COPIES_FOLDER_ID = '';     // "Daily copies" folder id
const BACKUP_HOUR = 19;          // 7 PM IST
const KEEP_DAYS = 60;
const TZ = 'Asia/Kolkata';
const FOLDER_NAME = 'EPIL SC Portal – Backup';
// the working FMS sheet – the backup must never be written here
const FORBIDDEN_SHEET_IDS = ['1NmuHziYv6xf7w_HFIVxKnZ-Fearj-_WTDLiys7Gi3ic'];

/** Run once: checks the key + target, creates the daily trigger (replaces an older one). */
function setup() {
  key_();
  const ss = sheet_();
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'runBackup').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('runBackup').timeBased().everyDays(1).atHour(BACKUP_HOUR).nearMinute(0).inTimezone(TZ).create();
  Logger.log(`Daily backup set for ${BACKUP_HOUR}:00 (${TZ}) into ${ss.getUrl()}`);
}

function key_() {
  const k = PropertiesService.getScriptProperties().getProperty('BACKUP_KEY');
  if (!k) throw new Error('Add the script property BACKUP_KEY (portal Settings → Backup → Show backup key).');
  return k;
}

function root_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

/** the dedicated backup spreadsheet (never the FMS sheet) */
function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = BACKUP_SHEET_ID || props.getProperty('BACKUP_SHEET_ID');
  let ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create(`${FOLDER_NAME} (live)`);
    DriveApp.getFileById(ss.getId()).moveTo(root_());
    props.setProperty('BACKUP_SHEET_ID', ss.getId());
  }
  if (FORBIDDEN_SHEET_IDS.indexOf(ss.getId()) >= 0 || ss.getSheetByName('FMS - 31 CRR')) {
    throw new Error(`Refusing to write the backup into "${ss.getName()}" – that is the working FMS sheet. Use the separate backup sheet.`);
  }
  return ss;
}

function copies_() {
  if (COPIES_FOLDER_ID) return DriveApp.getFolderById(COPIES_FOLDER_ID);
  const root = root_();
  const it = root.getFoldersByName('Daily copies');
  return it.hasNext() ? it.next() : root.createFolder('Daily copies');
}

function runBackup() {
  const stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
  const props = PropertiesService.getScriptProperties();
  let emails = [];
  let app = 'SC Portal';
  let ss = null;
  try {
    ss = sheet_();
    const res = UrlFetchApp.fetch(PORTAL_URL, { headers: { 'X-Backup-Key': key_() }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error(`Portal answered ${res.getResponseCode()}: ${res.getContentText().slice(0, 200)}`);
    const data = JSON.parse(res.getContentText());
    emails = data.emails || [];
    app = data.app || app;
    const names = Object.keys(data.tables);
    let total = 0;
    const counts = [];
    names.forEach((n) => {
      const t = data.tables[n];
      const sh = ss.getSheetByName(n) || ss.insertSheet(n);
      sh.clearContents();
      const values = [t.columns].concat(t.rows);
      const width = Math.max(1, t.columns.length);
      if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
      if (sh.getMaxRows() < values.length) sh.insertRowsAfter(sh.getMaxRows(), values.length - sh.getMaxRows());
      for (let i = 0; i < values.length; i += 5000) {
        const part = values.slice(i, i + 5000);
        sh.getRange(i + 1, 1, part.length, width).setValues(part);
      }
      sh.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#3949ab').setFontColor('#ffffff');
      sh.setFrozenRows(1);
      total += t.rows.length;
      counts.push(`${n}: ${t.rows.length}`);
    });
    // remove only tabs this script made earlier that are no longer in the backup
    const made = JSON.parse(props.getProperty('MADE_TABS') || '[]');
    made.filter((n) => names.indexOf(n) < 0).forEach((n) => { const sh = ss.getSheetByName(n); if (sh) ss.deleteSheet(sh); });
    props.setProperty('MADE_TABS', JSON.stringify(names));
    const blank = ss.getSheetByName('Sheet1');
    if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);
    SpreadsheetApp.flush();

    // dated .xlsx copy in "Daily copies" + clean-up of old copies
    const folder = copies_();
    const day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    const blob = UrlFetchApp.fetch(`https://docs.google.com/spreadsheets/d/${ss.getId()}/export?format=xlsx`, {
      headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
    }).getBlob().setName(`EPIL SC Portal Backup ${day}.xlsx`);
    const same = folder.getFilesByName(blob.getName());
    while (same.hasNext()) same.next().setTrashed(true); // re-run on the same day replaces that day's copy
    const copy = folder.createFile(blob);
    const cutoff = Date.now() - KEEP_DAYS * 864e5;
    const old = folder.getFiles();
    while (old.hasNext()) {
      const f = old.next();
      if (/ Backup \d{4}-\d{2}-\d{2}\.xlsx$/.test(f.getName()) && f.getDateCreated().getTime() < cutoff) f.setTrashed(true);
    }

    log_(ss, [stamp, 'Done', names.length, total, copy.getUrl(), counts.join(' · ')]);
    if (emails.length) {
      MailApp.sendEmail({
        to: emails.join(','),
        subject: `✅ ${app} backup done – ${stamp}`,
        htmlBody: `<p>The daily backup of ${app} is done.</p>
          <p><b>Time:</b> ${stamp} (IST)<br><b>Tabs:</b> ${names.length}<br><b>Total rows:</b> ${total}</p>
          <p><b>Live backup sheet:</b> <a href="${ss.getUrl()}">${ss.getName()}</a><br>
          <b>Today's copy:</b> <a href="${copy.getUrl()}">${copy.getName()}</a></p>
          <p style="color:#666">${counts.join(' · ')}</p>`,
      });
    }
  } catch (e) {
    const msg = String((e && e.message) || e);
    try { if (ss) log_(ss, [stamp, 'FAILED', '', '', '', msg]); } catch (ignore) { /* sheet not reachable */ }
    if (!emails.length) emails = [Session.getEffectiveUser().getEmail()];
    MailApp.sendEmail({
      to: emails.join(','),
      subject: `❌ ${app} backup FAILED – ${stamp}`,
      htmlBody: `<p>The daily backup could not be completed.</p><p><b>Reason:</b> ${msg}</p>`,
    });
    throw e;
  }
}

function log_(ss, row) {
  const sh = ss.getSheetByName('Backup Log') || ss.insertSheet('Backup Log', 0);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Backup time (IST)', 'Status', 'Tables', 'Total rows', 'Daily copy', 'Note']);
    sh.getRange(1, 1, 1, 6).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  sh.appendRow(row);
}
