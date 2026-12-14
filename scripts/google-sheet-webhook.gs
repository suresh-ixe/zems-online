/**
 * Google Apps Script — one row per registration in a spreadsheet.
 *
 * 1. Create a Google Sheet with headers in row 1 (see HEADER row below).
 * 2. Extensions → Apps Script → paste this file → Save.
 * 3. Project Settings → Script properties → add WEBHOOK_SECRET = a long random string.
 * 4. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * 5. Copy the web app URL → wrangler secret put GOOGLE_SHEET_WEBHOOK_URL
 * 6. wrangler secret put GOOGLE_SHEET_WEBHOOK_SECRET (same secret as step 3)
 */

var HEADER = [
  "Submitted at",
  "Type",
  "Name",
  "Gender",
  "Period of Work",
  "Section of Work",
  "Subject",
  "Batch",
  "Friends",
  "Current Status",
  "Status Details",
  "Marital Status",
  "Phone",
  "Email",
  "Guests",
  "Extra People",
  "T-shirt",
  "Food",
  "Accommodation",
  "Donation",
  "Amount Paid",
  "Transaction ID",
  "Testimonial",
];

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var expected = PropertiesService.getScriptProperties().getProperty("WEBHOOK_SECRET");
    if (!expected || data.secret !== expected) {
      return out({ ok: false, error: "unauthorized" });
    }

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADER);
    }

    sheet.appendRow([
      data.submittedAt || new Date().toISOString(),
      data.registrationType || "",
      data.name || "",
      data.gender || "",
      data.workPeriod || "",
      data.workSection || "",
      data.subject || "",
      data.batch || "",
      data.friends || "",
      data.currentStatus || "",
      data.statusDetails || "",
      data.maritalStatus || "",
      data.phone || "",
      data.email || "",
      data.guests || "",
      data.extraPeopleDetails || "",
      data.tshirtSize || "",
      data.food || "",
      data.accommodation || "",
      data.donation !== undefined ? data.donation : "",
      data.amountPaid !== undefined ? data.amountPaid : "",
      data.transactionId || "",
      data.testimonial || "",
    ]);

    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}