/**
 * Trading Journal — Optional Google Sheet Live Sync (Google Apps Script)
 *
 * Setup:
 * 1. Create a Google Sheet and open Extensions → Apps Script.
 * 2. Paste this file into Code.gs and replace SYNC_TOKEN below with your passphrase.
 * 3. Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 * 4. Copy the Web app URL (/exec) into Settings → Google Sheet Live Sync in the app.
 */

const SYNC_TOKEN = "CHANGE_ME_TO_YOUR_SECRET_PASSPHRASE";
const STATE_SHEET_NAME = "JournalState";
const TRADES_SHEET_NAME = "Trades";

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function doGet(e) {
  const token = (e && e.parameter && e.parameter.token) || "";
  if (token !== SYNC_TOKEN) {
    return jsonOut({ ok: false, error: "Invalid sync passphrase" });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sh || sh.getLastRow() < 1) {
    return jsonOut({ ok: true, payload: null });
  }
  // Reassemble chunked JSON (Google Sheets cell limit is 50,000 chars)
  const vals = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  const raw = vals.map(function (r) { return r[0] || ""; }).join("");
  if (!raw) return jsonOut({ ok: true, payload: null });
  return jsonOut({ ok: true, payload: JSON.parse(raw) });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.token !== SYNC_TOKEN) {
      return jsonOut({ ok: false, error: "Invalid sync passphrase" });
    }
    const payload = body.payload || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Save full structured state in 45,000-char chunks inside JournalState tab
    const stateSheet = getOrCreateSheet(ss, STATE_SHEET_NAME);
    const json = JSON.stringify(payload);
    const chunks = [];
    for (let i = 0; i < json.length; i += 45000) {
      chunks.push([json.slice(i, i + 45000)]);
    }
    stateSheet.clearContents();
    if (chunks.length) {
      stateSheet.getRange(1, 1, chunks.length, 1).setValues(chunks);
    }

    // 2. Mirror trades into a human-readable Trades tab for easy spreadsheet inspection
    const trades = Array.isArray(payload.trades) ? payload.trades : [];
    const tradesSheet = getOrCreateSheet(ss, TRADES_SHEET_NAME);
    tradesSheet.clearContents();
    const header = [
      "ID", "Account", "Asset Class", "Symbol", "Side", "Qty",
      "Entry Time", "Exit Time", "Entry Price", "Exit Price",
      "Commission", "Option Type", "Strike", "Expiration",
      "Grade", "Followed Plan", "Mistakes", "Emotion", "Notes"
    ];
    const rows = [header];
    trades.forEach(function (t) {
      rows.push([
        t.id || "", t.account || "", t.assetClass || "", t.symbol || "", t.side || "", t.qty || 0,
        t.entryTime || "", t.exitTime || "", t.entryPrice || 0, t.exitPrice || 0,
        t.commission != null ? t.commission : "", t.optionType || "", t.strike || "", t.expiration || "",
        t.grade || "", t.followedPlan === true ? "Yes" : t.followedPlan === false ? "No" : "",
        (t.mistakes || []).join("; "), t.emotion || "", t.notes || ""
      ]);
    });
    tradesSheet.getRange(1, 1, rows.length, header.length).setValues(rows);

    return jsonOut({ ok: true, trades: trades.length, syncedAt: new Date().toISOString() });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
