/**
 * Lucy & Phi — RSVP receiver.
 *
 * Paste this whole file into the "Wedding RSVPs" Google Sheet:
 *   Extensions → Apps Script → replace everything in Code.gs → Save.
 * Then set SECRET below, run setup() once, and deploy as a Web app
 * (Execute as: Me · Who has access: Anyone). Full steps are in README.md.
 *
 * The website's server sends each RSVP here with the shared SECRET; anything
 * without it is ignored, so finding this URL is not enough to add rows.
 */

const SECRET = 'PASTE_RSVP_SCRIPT_SECRET_HERE';   // same value as RSVP_SCRIPT_SECRET in Cloudflare
const NOTIFY_EMAIL = 'Lucyliu910@gmail.com';      // who gets an email for every RSVP
const SHEET_NAME = 'RSVPs';

const KIDS_NAMES = "Kids' names";
const HEADERS = ['Received', 'Name(s)', 'Email', 'Attending', 'Adults (17+)', 'Kids (16 and under)', KIDS_NAMES,
                 'Booked trip?', 'Dietary needs', 'Song request', 'Note', 'Status'];

function doPost(e) {
  let payload;
  try {
    payload = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'bad request' });
  }
  if (!payload || payload.secret !== SECRET || SECRET === 'PASTE_RSVP_SCRIPT_SECRET_HERE') {
    return reply({ ok: false, error: 'unauthorized' });
  }

  const r = payload.rsvp || {};
  const yes = r.attending === 'yes';
  let isUpdate = false;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet_();

    // A guest who taps "Edit my response" sends a new RSVP. Keep every row,
    // but grey out and strike through their older rows so the newest one is
    // the one that counts.
    const last = sheet.getLastRow();
    if (last > 1 && r.email) {
      const emails = sheet.getRange(2, 3, last - 1, 1).getValues();
      const key = String(r.email).toLowerCase();
      emails.forEach(function (row, i) {
        if (String(row[0]).toLowerCase() === key) {
          isUpdate = true;
          const range = sheet.getRange(i + 2, 1, 1, HEADERS.length);
          range.setFontColor('#9A948C').setFontLine('line-through');
          sheet.getRange(i + 2, HEADERS.length).setValue('Replaced by a newer response');
        }
      });
    }

    sheet.appendRow([
      new Date(),
      cell_(r.name),
      cell_(r.email),
      yes ? 'Yes' : 'No',
      yes ? Number(r.adults) : '',
      yes ? Number(r.kids) : '',
      cell_(r.kidNames),
      cell_(r.booked),
      cell_(r.dietary),
      cell_(r.song),
      cell_(r.note),
      isUpdate ? 'Updated response' : '',
    ]);
    const newRow = sheet.getLastRow();
    sheet.getRange(newRow, 1, 1, HEADERS.length).setFontColor('#2B2B2E').setFontLine('none');
  } finally {
    lock.releaseLock();
  }

  // The row is saved even if the email fails (e.g. the daily mail quota).
  try {
    const subject = (isUpdate ? 'Updated RSVP: ' : 'RSVP: ') + r.name + (yes ? ' — attending' : ' — declined');
    const lines = [
      'Name(s): ' + r.name,
    ];
    if (r.kidNames) lines.push("Kids' names: " + r.kidNames);
    lines.push(
      'Email: ' + r.email,
      'Attending: ' + (yes ? 'Yes' : 'No')
    );
    if (yes) {
      lines.push('Adults (17+): ' + r.adults, 'Kids (16 and under): ' + r.kids,
                 'Booked trip?: ' + r.booked, 'Dietary needs: ' + (r.dietary || '—'),
                 'Song request: ' + (r.song || '—'));
    }
    lines.push('Note: ' + (r.note || '—'), '', 'All responses: ' + SpreadsheetApp.getActive().getUrl());
    MailApp.sendEmail({ to: NOTIFY_EMAIL, subject: subject, body: lines.join('\n'), replyTo: r.email });
  } catch (err) {
    console.error('Alert email failed: ' + err);
  }

  return reply({ ok: true });
}

/** Run once from the editor (select "setup" → Run). Creates the header row
 *  and asks Google for permission to edit the sheet and send email. */
function setup() {
  getSheet_();
  MailApp.getRemainingDailyQuota();
  console.log('Ready. Now deploy: Deploy → New deployment → Web app.');
}

function getSheet_() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#F2EADD');
    sheet.setFrozenRows(1);
    sheet.getRange('A:A').setNumberFormat('mmm d, yyyy h:mm am/pm');
    sheet.setColumnWidths(1, HEADERS.length, 160);
    sheet.setColumnWidth(HEADERS.indexOf('Note') + 1, 320);
    return sheet;
  }
  // Sheets made before guests named each person have no "Kids' names"
  // column: add it after the kids count, which shifts the older rows' later
  // cells along with it, so every row still lines up with the headers.
  const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (head.indexOf(KIDS_NAMES) === -1) {
    const after = head.indexOf('Kids (16 and under)') + 1;
    if (after > 0) {
      sheet.insertColumnAfter(after);
      sheet.getRange(1, after + 1).setValue(KIDS_NAMES).setFontWeight('bold').setBackground('#F2EADD');
      sheet.setColumnWidth(after + 1, 160);
    }
  }
  return sheet;
}

/** Text from guests: a leading = + - @ would make Sheets treat it as a formula. */
function cell_(v) {
  const s = v == null ? '' : String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
