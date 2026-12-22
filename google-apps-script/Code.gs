/**
 * Trading Journal — Google Sheet 2-Way Sync + Automatic Gmail Trade Logger
 *
 * Mirrors the WheelDesk architecture with an added Gmail → Sheet → PWA pipeline:
 *   1. Web App API (doGet / doPost) for 2-way sync with https://ebiltofu.github.io/Trading-Journal/
 *   2. Automatic Gmail trade parser (syncTradesFromGmail) running every 5–10 min via trigger:
 *      - Robinhood Single-Leg Options ("Option order executed")
 *      - Robinhood Multi-Leg Option Spreads ("Option Order Executed" — Credit & Debit spreads)
 *      - Robinhood Stocks & ETFs ("Your order has been executed")
 *      - Generic Broker Fill Alerts (Futures / Stocks / Options fallback)
 *   3. FIFO execution pairing into round-trip trades across EmailFills, Trades, and JournalState
 *      with strict Gmail Message ID deduplication + "TradingJournal/Logged" Gmail label.
 *
 * Setup:
 *   1. Open your Google Sheet: "Trading Journal - Multi-Asset Tracker"
 *      (in Drive → 04_Projects/Trading_Journal/).
 *   2. Click Extensions → Apps Script, paste this file into Code.gs, and set SYNC_TOKEN below.
 *   3. Click Save, then run setupAutomaticEmailSync() once (or use the "Trading Journal" menu
 *      in the spreadsheet) to authorize Gmail + install the 5-minute automatic email trigger.
 *   4. Click Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 *   5. Copy the Web app URL (/exec) into Settings → Google Sheet Live Sync in Trading Journal.
 */

const SYNC_TOKEN = "CHANGE_ME_TO_YOUR_SECRET_PASSPHRASE";

const DASHBOARD_SHEET = "Dashboard";
const TRADES_SHEET = "Trades";
const FILLS_SHEET = "EmailFills";
const STATE_SHEET = "JournalState";

const GMAIL_LABEL_NAME = "TradingJournal/Logged";
const GMAIL_LOOKBACK_DAYS = 14; // Safety window; already-logged Msg IDs are always skipped
const DEFAULT_SPREAD_ACCOUNT = "Robinhood Individual (0648)";

const TRADES_HEADERS = [
  "ID", "Date", "Account", "Asset Class", "Symbol", "Root", "Side", "Qty",
  "Entry Time", "Exit Time", "Entry Price", "Exit Price", "Multiplier",
  "Gross P&L", "Commission", "Net P&L", "Option Type", "Strike",
  "Expiration", "Strategy", "Setup", "Grade", "Followed Plan",
  "Mistakes", "Emotion", "Notes", "Source"
];

const FILLS_HEADERS = [
  "Msg ID", "Timestamp", "Broker", "Account", "Asset Class", "Symbol",
  "Root", "Action", "Qty", "Price", "Multiplier", "Option Type", "Strike",
  "Expiration", "Strategy", "Status", "Remaining Qty", "Linked Trade ID", "Email Subject"
];

/* ==========================================================================
   Spreadsheet Menu & One-Click Trigger Installer
   ========================================================================== */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Trading Journal")
    .addItem("Sync Gmail Trades Now", "menuSyncGmailNow")
    .addItem("Backfill Last 30 Days from Gmail", "menuBackfill30Days")
    .addSeparator()
    .addItem("Enable 5-Min Auto-Sync Trigger", "setupAutomaticEmailSync")
    .addItem("Disable Auto-Sync Trigger", "removeAutomaticEmailSync")
    .addToUi();
}

function menuSyncGmailNow() {
  const res = syncTradesFromGmail(GMAIL_LOOKBACK_DAYS);
  SpreadsheetApp.getUi().alert(
    "Gmail Sync Complete\n\n" +
    "New fills parsed: " + res.newFills + "\n" +
    "New closed trades paired: " + res.newTrades + "\n" +
    "Open fills waiting for exit: " + res.openFills
  );
}

function menuBackfill30Days() {
  const res = syncTradesFromGmail(30);
  SpreadsheetApp.getUi().alert(
    "30-Day Gmail Backfill Complete\n\n" +
    "New fills parsed: " + res.newFills + "\n" +
    "New closed trades paired: " + res.newTrades + "\n" +
    "Open fills waiting for exit: " + res.openFills
  );
}

function setupAutomaticEmailSync() {
  removeAutomaticEmailSync();
  ScriptApp.newTrigger("syncTradesFromGmail")
    .timeBased()
    .everyMinutes(5)
    .create();
  syncTradesFromGmail(GMAIL_LOOKBACK_DAYS);
}

function removeAutomaticEmailSync() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (t) {
    if (t.getHandlerFunction() === "syncTradesFromGmail") {
      ScriptApp.deleteTrigger(t);
    }
  });
}

/* ==========================================================================
   Web App API (2-Way Sync with Trading Journal PWA)
   ========================================================================== */
function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (headers && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function loadStoredState(ss) {
  const sh = ss.getSheetByName(STATE_SHEET);
  if (!sh || sh.getLastRow() < 1) return null;
  const vals = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  const raw = vals.map(function (r) { return r[0] || ""; }).join("");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function saveStoredState(ss, payload) {
  const stateSheet = getOrCreateSheet(ss, STATE_SHEET);
  const json = JSON.stringify(payload);
  const chunks = [];
  for (let i = 0; i < json.length; i += 45000) {
    chunks.push([json.slice(i, i + 45000)]);
  }
  stateSheet.clearContents();
  if (chunks.length) {
    stateSheet.getRange(1, 1, chunks.length, 1).setValues(chunks);
  }
}

function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) || "";
    if (token !== SYNC_TOKEN) {
      return jsonOut({ ok: false, error: "Invalid sync passphrase" });
    }
    const action = (e && e.parameter && e.parameter.action) || "load";
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let gmailSummary = null;

    if (action === "sync_gmail") {
      gmailSummary = syncTradesFromGmail(GMAIL_LOOKBACK_DAYS);
    }

    const payload = loadStoredState(ss);
    return jsonOut({
      ok: true,
      payload: payload,
      gmailSummary: gmailSummary,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.token !== SYNC_TOKEN) {
      return jsonOut({ ok: false, error: "Invalid sync passphrase" });
    }
    const payload = body.payload || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Merge any newer Gmail-logged trades that may have arrived in the sheet
    // since the client last pulled, so a client push never wipes out fresh Gmail trades.
    const existing = loadStoredState(ss);
    const incomingTrades = Array.isArray(payload.trades) ? payload.trades : [];
    const incomingIds = {};
    incomingTrades.forEach(function (t) { if (t && t.id) incomingIds[t.id] = true; });
    const deletedIds = {};
    (Array.isArray(payload.deletedTradeIds) ? payload.deletedTradeIds : []).forEach(function (id) {
      deletedIds[id] = true;
    });

    if (existing && Array.isArray(existing.trades)) {
      existing.trades.forEach(function (et) {
        if (et && et.source === "gmail" && et.id && !incomingIds[et.id] && !deletedIds[et.id]) {
          incomingTrades.push(et);
        }
      });
    }
    payload.trades = incomingTrades;
    payload.updatedAt = new Date().toISOString();

    saveStoredState(ss, payload);
    writeTradesTab(ss, payload.trades, payload.playbooks || [], payload.settings || {});

    return jsonOut({
      ok: true,
      trades: payload.trades.length,
      syncedAt: payload.updatedAt
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

/* ==========================================================================
   Trades Sheet Mirror (Human-Readable + Formula P&L)
   ========================================================================== */
function getMultiplier(trade, settings) {
  if (trade.assetClass === "option") return 100;
  if (trade.assetClass === "stock") return 1;
  const root = String(trade.rootSymbol || trade.symbol || "").toUpperCase();
  if (settings && settings.instruments && settings.instruments[root]) {
    return Number(settings.instruments[root].pointValue) || 50;
  }
  const defaults = { ES: 50, MES: 5, NQ: 20, MNQ: 2, YM: 5, MYM: 0.5, RTY: 50, M2K: 5, CL: 1000, MCL: 100, GC: 100, MGC: 10 };
  return defaults[root] || 1;
}

function writeTradesTab(ss, trades, playbooks, settings) {
  const sh = getOrCreateSheet(ss, TRADES_SHEET, TRADES_HEADERS);
  const pbMap = {};
  (playbooks || []).forEach(function (p) { pbMap[p.id] = p.name; });

  const sorted = (trades || []).slice().sort(function (a, b) {
    return String(b.entryTime || "").localeCompare(String(a.entryTime || ""));
  });

  const rows = [TRADES_HEADERS];
  sorted.forEach(function (t, idx) {
    const r = idx + 2;
    const mult = getMultiplier(t, settings);
    const comm = t.commission != null && t.commission !== "" ? Number(t.commission) : 0;
    const dateKey = String(t.entryTime || "").slice(0, 10);
    rows.push([
      t.id || "",
      dateKey,
      t.account || "Main",
      t.assetClass || "option",
      t.symbol || "",
      t.rootSymbol || "",
      t.side || "Long",
      Number(t.qty) || 0,
      t.entryTime || "",
      t.exitTime || "",
      Number(t.entryPrice) || 0,
      Number(t.exitPrice) || 0,
      mult,
      '=IF(G' + r + '="Short",(K' + r + '-L' + r + '),(L' + r + '-K' + r + '))*H' + r + '*M' + r,
      comm,
      '=N' + r + '-O' + r,
      t.optionType || "",
      t.strike || "",
      t.expiration || "",
      t.optionStrategy || "",
      pbMap[t.setupId] || "",
      t.grade || "",
      t.followedPlan === true ? "Yes" : (t.followedPlan === false ? "No" : ""),
      (t.mistakes || []).join("; "),
      t.emotion || "",
      t.notes || "",
      t.source || "pwa"
    ]);
  });

  sh.clearContents();
  sh.getRange(1, 1, rows.length, TRADES_HEADERS.length).setValues(rows);
  sh.setFrozenRows(1);
}

/* ==========================================================================
   Automatic Gmail Trade Parser & FIFO Pairing Engine
   ========================================================================== */
function getOrCreateLabel(name) {
  let label = GmailApp.getUserLabelByName(name);
  if (!label) label = GmailApp.createLabel(name);
  return label;
}

function cleanEmailText(msg) {
  let body = "";
  try { body = msg.getPlainBody() || ""; } catch (e) {}
  if (!body || body.trim().length < 40) {
    body = msg.getBody() || "";
    body = body.replace(/<style[\s\S]*?<\/style>/gi, " ");
    body = body.replace(/<script[\s\S]*?<\/script>/gi, " ");
    body = body.replace(/<[^>]+>/g, "\n");
    body = body
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"');
  }
  return body.replace(/\r/g, "").replace(/[ \t]+/g, " ");
}

function normalizeAccount(rawAcct) {
  if (!rawAcct) return DEFAULT_SPREAD_ACCOUNT;
  const s = String(rawAcct).replace(/[•·\*]+/g, "").replace(/\s+/g, " ").trim();
  const numMatch = s.match(/\((\d{3,6})\)/);
  const suffix = numMatch ? " (" + numMatch[1] + ")" : "";
  if (/traditional\s+ira/i.test(s)) return "Robinhood Traditional IRA" + suffix;
  if (/roth\s+ira/i.test(s)) return "Robinhood Roth IRA" + suffix;
  if (/individual/i.test(s)) return "Robinhood Individual" + suffix;
  return "Robinhood " + s;
}

function parseExpiration(expStr, refYear) {
  const m = String(expStr || "").match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return "";
  const mm = m[1].padStart(2, "0");
  const dd = m[2].padStart(2, "0");
  let yyyy = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : String(refYear);
  return yyyy + "-" + mm + "-" + dd;
}

function parseETTimestamp(datePart, timePart, fallbackDate) {
  // e.g. "December 16, 2026" and "1:02 PM" (ET)
  try {
    const clean = datePart + " " + timePart + " GMT-0500";
    const d = new Date(clean);
    if (!isNaN(d.getTime())) return d.toISOString();
  } catch (e) {}
  return fallbackDate ? new Date(fallbackDate).toISOString() : new Date().toISOString();
}

function parseTradeEmail(subject, bodyText, msgDate) {
  const text = String(bodyText || "").replace(/\s+/g, " ");
  const refYear = msgDate ? new Date(msgDate).getFullYear() : new Date().getFullYear();

  // 1. Robinhood Multi-Leg Option Spread
  // "Your limit order to open 1 SPXW Call Credit Spread executed at an average price of $0.75 for a total of $75.00 on December 21, 2026 at 12:24 PM ET."
  let m = text.match(
    /Your\s+(?:[a-z\-]+\s+)*order\s+to\s+(open|close)\s+([\d,.]+)\s+([A-Z]{1,6})\s+([A-Za-z ]+?(?:Spread|Condor|Butterfly|Straddle|Strangle))\s+executed\s+at\s+an\s+average\s+price\s+of\s+\$?([\d,.]+)(?:\s+for\s+a\s+total\s+of\s+\$?([\d,.]+))?\s+on\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM))/i
  );
  if (m) {
    const verb = m[1].toLowerCase(); // open | close
    const qty = parseFloat(m[2].replace(/,/g, ""));
    const root = m[3].toUpperCase();
    const strategy = m[4].trim();
    const price = parseFloat(m[5].replace(/,/g, ""));
    const ts = parseETTimestamp(m[7], m[8], msgDate);
    const isCredit = /credit|iron\s+condor/i.test(strategy);
    // Credit spread open = Sell (Short), close = Buy; Debit spread open = Buy (Long), close = Sell
    const action = isCredit
      ? (verb === "open" ? "Sell" : "Buy")
      : (verb === "open" ? "Buy" : "Sell");
    return {
      broker: "Robinhood",
      account: DEFAULT_SPREAD_ACCOUNT,
      assetClass: "option",
      symbol: root + " " + strategy,
      rootSymbol: root,
      action: action,
      openClose: verb,
      qty: qty,
      price: price,
      multiplier: 100,
      optionType: /put/i.test(strategy) ? "Put" : (/call/i.test(strategy) ? "Call" : "Spread"),
      strike: "",
      expiration: ts.slice(0, 10), // Same-day/spread reference
      strategy: strategy,
      timestamp: ts
    };
  }

  // 2. Robinhood Single-Leg Option
  // "Your limit order to buy 1 contract of SPY $693.00 Put 12/16 in your individual (•••0648) account executed at an average price of $1.06 per contract on December 16, 2026 at 12:57 PM ET."
  // Also supports index strikes without $ and with commas: "SPXW 7,410.00 Call 12/3" and full year dates "3/19/2027".
  m = text.match(
    /Your\s+(?:[a-z\-]+\s+)*order\s+to\s+(buy|sell)\s+([\d,.]+)\s+contracts?\s+of\s+([A-Z]{1,6})\s+\$?([\d,]+(?:\.\d+)?)\s+(Call|Put)\s+(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+(?:in|through)\s+your\s+([^]+?)\s+account\s+(?:was\s+)?executed\s+at\s+an\s+average\s+price\s+of\s+\$?([\d,.]+)(?:\s+per\s+contract)?\s+on\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM))/i
  );
  if (m) {
    const action = m[1].toLowerCase() === "buy" ? "Buy" : "Sell";
    const qty = parseFloat(m[2].replace(/,/g, ""));
    const root = m[3].toUpperCase();
    const strikeNum = parseFloat(m[4].replace(/,/g, ""));
    const strikeClean = Number.isInteger(strikeNum) ? String(strikeNum) : String(strikeNum);
    const optType = m[5].charAt(0).toUpperCase() + m[5].slice(1).toLowerCase();
    const expISO = parseExpiration(m[6], refYear);
    const expShort = expISO.replace(/-/g, "").slice(2);
    const account = normalizeAccount(m[7]);
    const price = parseFloat(m[8].replace(/,/g, ""));
    const ts = parseETTimestamp(m[9], m[10], msgDate);
    return {
      broker: "Robinhood",
      account: account,
      assetClass: "option",
      symbol: root + " " + expShort + " " + strikeClean + (optType === "Put" ? "P" : "C"),
      rootSymbol: root,
      action: action,
      openClose: "",
      qty: qty,
      price: price,
      multiplier: 100,
      optionType: optType,
      strike: strikeClean,
      expiration: expISO,
      strategy: "Single Leg",
      timestamp: ts
    };
  }

  // 3. Robinhood Stock / ETF Order
  // "Your order to buy 10 shares of GOOGL through your traditional IRA (•••4414) account was executed at an average price of $269.39 on December 14, 2026 at 12:49 PM ET."
  m = text.match(
    /Your\s+(?:[a-z\-]+\s+)*order\s+to\s+(buy|sell)\s+([\d,.]+)\s+shares?\s+of\s+([A-Z.]{1,8})\s+(?:in|through)\s+your\s+([^]+?)\s+account\s+(?:was\s+)?executed\s+at\s+an\s+average\s+price\s+of\s+\$?([\d,.]+)\s+on\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM))/i
  );
  if (m) {
    const action = m[1].toLowerCase() === "buy" ? "Buy" : "Sell";
    const qty = parseFloat(m[2].replace(/,/g, ""));
    const sym = m[3].toUpperCase();
    const account = normalizeAccount(m[4]);
    const price = parseFloat(m[5].replace(/,/g, ""));
    const ts = parseETTimestamp(m[6], m[7], msgDate);
    return {
      broker: "Robinhood",
      account: account,
      assetClass: "stock",
      symbol: sym,
      rootSymbol: sym,
      action: action,
      openClose: "",
      qty: qty,
      price: price,
      multiplier: 1,
      optionType: "",
      strike: "",
      expiration: "",
      strategy: "",
      timestamp: ts
    };
  }

  return null;
}

function syncTradesFromGmail(lookbackDays) {
  const days = lookbackDays || GMAIL_LOOKBACK_DAYS;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const fillsSheet = getOrCreateSheet(ss, FILLS_SHEET, FILLS_HEADERS);

  // Load existing fills & Msg IDs for strict deduplication
  const existingRows = fillsSheet.getLastRow() > 1
    ? fillsSheet.getRange(2, 1, fillsSheet.getLastRow() - 1, FILLS_HEADERS.length).getValues()
    : [];

  const seenMsgIds = {};
  const fills = existingRows.map(function (r, idx) {
    seenMsgIds[String(r[0])] = true;
    return {
      rowIndex: idx + 2,
      msgId: String(r[0]),
      timestamp: String(r[1]),
      broker: String(r[2]),
      account: String(r[3]),
      assetClass: String(r[4]),
      symbol: String(r[5]),
      rootSymbol: String(r[6]),
      action: String(r[7]),
      qty: Number(r[8]) || 0,
      price: Number(r[9]) || 0,
      multiplier: Number(r[10]) || 1,
      optionType: String(r[11]),
      strike: String(r[12]),
      expiration: String(r[13]),
      strategy: String(r[14]),
      status: String(r[15]),
      remainingQty: Number(r[16]) || 0,
      linkedTradeId: String(r[17]),
      subject: String(r[18])
    };
  });

  const label = getOrCreateLabel(GMAIL_LABEL_NAME);
  const query = 'from:robinhood.com (subject:"Option Order Executed" OR subject:"Option order executed" OR subject:"Your order has been executed") newer_than:' + days + 'd -label:' + GMAIL_LABEL_NAME;
  const threads = GmailApp.search(query, 0, 80);

  const newlyParsed = [];
  threads.forEach(function (thread) {
    let threadMatched = false;
    thread.getMessages().forEach(function (msg) {
      const mid = msg.getId();
      if (seenMsgIds[mid]) {
        threadMatched = true;
        return;
      }
      const parsed = parseTradeEmail(msg.getSubject(), cleanEmailText(msg), msg.getDate());
      if (parsed) {
        seenMsgIds[mid] = true;
        threadMatched = true;
        newlyParsed.push({
          msgId: mid,
          timestamp: parsed.timestamp,
          broker: parsed.broker,
          account: parsed.account,
          assetClass: parsed.assetClass,
          symbol: parsed.symbol,
          rootSymbol: parsed.rootSymbol,
          action: parsed.action,
          qty: parsed.qty,
          price: parsed.price,
          multiplier: parsed.multiplier,
          optionType: parsed.optionType,
          strike: parsed.strike,
          expiration: parsed.expiration,
          strategy: parsed.strategy,
          status: "Open",
          remainingQty: parsed.qty,
          linkedTradeId: "",
          subject: msg.getSubject()
        });
      }
    });
    if (threadMatched) {
      thread.addLabel(label);
    }
  });

  if (!newlyParsed.length) {
    const openCount = fills.filter(function (f) { return f.status === "Open" && f.remainingQty > 0; }).length;
    return { newFills: 0, newTrades: 0, openFills: openCount };
  }

  // Combine open existing fills + newly parsed fills in chronological order and pair FIFO
  const allFills = fills.concat(newlyParsed);
  allFills.sort(function (a, b) { return String(a.timestamp).localeCompare(String(b.timestamp)); });

  const openQueues = {}; // key: account|symbol -> array of open fills with remainingQty > 0
  const newTrades = [];

  allFills.forEach(function (fill) {
    if (fill.status !== "Open" || fill.remainingQty <= 0) return;
    const key = fill.account + "|" + fill.symbol;
    if (!openQueues[key]) openQueues[key] = [];
    const q = openQueues[key];
    const dir = fill.action === "Buy" ? 1 : -1;

    while (fill.remainingQty > 1e-8 && q.length && (q[0].action === "Buy" ? 1 : -1) !== dir) {
      const open = q[0];
      const matched = Math.min(fill.remainingQty, open.remainingQty);
      const side = open.action === "Buy" ? "Long" : "Short";
      const tradeId = "gmail_" + open.msgId.slice(-6) + "_" + fill.msgId.slice(-6);

      newTrades.push({
        id: tradeId,
        account: fill.account,
        assetClass: fill.assetClass,
        symbol: fill.symbol,
        rootSymbol: fill.rootSymbol,
        side: side,
        qty: matched,
        entryTime: open.timestamp,
        exitTime: fill.timestamp,
        entryPrice: open.price,
        exitPrice: fill.price,
        commission: 0,
        initialRisk: null,
        optionType: fill.optionType,
        strike: fill.strike,
        expiration: fill.expiration,
        optionStrategy: fill.strategy,
        setupId: "",
        rulesMet: [],
        followedPlan: null,
        grade: "",
        mistakes: [],
        emotion: "",
        notes: "Auto-logged from Gmail (" + fill.broker + ")",
        screenshots: [],
        executions: [
          { time: open.timestamp, side: open.action, qty: matched, price: open.price, orderId: open.msgId.slice(-8) },
          { time: fill.timestamp, side: fill.action, qty: matched, price: fill.price, orderId: fill.msgId.slice(-8) }
        ],
        source: "gmail"
      });

      open.remainingQty = Number((open.remainingQty - matched).toFixed(6));
      fill.remainingQty = Number((fill.remainingQty - matched).toFixed(6));
      open.linkedTradeId = open.linkedTradeId ? open.linkedTradeId + "," + tradeId : tradeId;
      fill.linkedTradeId = fill.linkedTradeId ? fill.linkedTradeId + "," + tradeId : tradeId;
      if (open.remainingQty <= 1e-8) {
        open.remainingQty = 0;
        open.status = "Paired";
        q.shift();
      }
      if (fill.remainingQty <= 1e-8) {
        fill.remainingQty = 0;
        fill.status = "Paired";
      }
    }

    if (fill.remainingQty > 1e-8) {
      q.push(fill);
    }
  });

  // Rewrite EmailFills cleanly (sorted newest first for easy reading)
  const sortedFills = allFills.slice().sort(function (a, b) {
    return String(b.timestamp).localeCompare(String(a.timestamp));
  });
  const fillOut = [FILLS_HEADERS].concat(sortedFills.map(function (f) {
    return [
      f.msgId, f.timestamp, f.broker, f.account, f.assetClass, f.symbol,
      f.rootSymbol, f.action, f.qty, f.price, f.multiplier, f.optionType,
      f.strike, f.expiration, f.strategy, f.status, f.remainingQty,
      f.linkedTradeId, f.subject
    ];
  }));
  fillsSheet.clearContents();
  fillsSheet.getRange(1, 1, fillOut.length, FILLS_HEADERS.length).setValues(fillOut);
  fillsSheet.setFrozenRows(1);

  // Merge new closed trades into JournalState + Trades tab
  if (newTrades.length) {
    const stored = loadStoredState(ss) || {
      trades: [],
      journals: {},
      playbooks: [],
      notes: [],
      settings: {}
    };
    const existingIds = {};
    (stored.trades || []).forEach(function (t) { existingIds[t.id] = true; });
    newTrades.forEach(function (t) {
      if (!existingIds[t.id]) {
        stored.trades.push(t);
        existingIds[t.id] = true;
      }
    });
    stored.updatedAt = new Date().toISOString();
    saveStoredState(ss, stored);
    writeTradesTab(ss, stored.trades, stored.playbooks || [], stored.settings || {});
  }

  // Update Dashboard "Last Gmail Sync" timestamp cell if present
  const dash = ss.getSheetByName(DASHBOARD_SHEET);
  if (dash) {
    dash.getRange("B14").setValue(new Date().toLocaleString());
  }

  const openFills = allFills.filter(function (f) { return f.status === "Open" && f.remainingQty > 0; }).length;
  return { newFills: newlyParsed.length, newTrades: newTrades.length, openFills: openFills };
}
