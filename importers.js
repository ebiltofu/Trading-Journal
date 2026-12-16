/* ==========================================================================
   importers.js — Broker CSV Parsers, FIFO Execution Pairing, Mapper & Export
   ========================================================================== */
(function () {
  const BROKER_GUIDES = {
    rithmic: `<ol>
      <li>In <strong>R Trader Pro</strong>, open <strong>Order History</strong> or <strong>Completed Orders / Fills</strong>.</li>
      <li>Select your date range, right-click the table, and choose <strong>Export to CSV</strong>.</li>
      <li>Drop one or more exported CSV files below — fills are automatically paired FIFO into round-trip trades.</li>
    </ol>`,
    ninjatrader: `<ol>
      <li>In <strong>NinjaTrader 8</strong>, open <strong>Control Center → Executions</strong> (or <strong>Trade Performance → Trades</strong>).</li>
      <li>Right-click the grid and select <strong>Export…</strong> to save as <code>.csv</code>.</li>
      <li>Drop the file below — both Executions and Trades exports are supported automatically.</li>
    </ol>`,
    tradovate: `<ol>
      <li>In <strong>Tradovate</strong>, open <strong>Performance</strong> or <strong>Account Reports → Fills / Orders</strong>.</li>
      <li>Click <strong>Download CSV</strong> for your date range.</li>
      <li>Drop the file below — contracts, prices, timestamps, and commissions are mapped automatically.</li>
    </ol>`,
    topstep: `<ol>
      <li>In <strong>TopstepX / ProjectX</strong>, go to <strong>Trades</strong> or <strong>Executions</strong> in the left sidebar.</li>
      <li>Click the <strong>Export CSV</strong> button in the top-right corner of the table.</li>
      <li>Drop the CSV below — symbol, entry/exit times, prices, and fees are detected automatically.</li>
    </ol>`,
    tos: `<ol>
      <li>In <strong>thinkorswim (Charles Schwab)</strong>, open <strong>Monitor → Account Statement</strong>.</li>
      <li>Expand <strong>Trade History</strong> (supports Futures, Stocks, ETFs &amp; Options), click the menu icon, and choose <strong>Export to file…</strong>.</li>
      <li>Drop the CSV below — option strikes, expirations, calls/puts, equities, and futures are parsed automatically.</li>
    </ol>`,
    equity: `<ol>
      <li><strong>Interactive Brokers</strong>: Performance &amp; Reports → Flex Queries / Activity Statement → export Trades as CSV.</li>
      <li><strong>Robinhood / Fidelity / Webull</strong>: Account Statements / Activity History → export transactions as CSV.</li>
      <li>Drop the file below — if your broker uses custom column names, the one-time column mapper will appear and remember your mapping.</li>
    </ol>`,
    other: `<ol>
      <li>Export either <strong>paired round-trip trades</strong> (Symbol, Side, Qty, Entry Time, Entry Price, Exit Time, Exit Price) or <strong>individual fills</strong> (Symbol, Buy/Sell, Qty, Price, Time).</li>
      <li>Drop or paste the CSV below.</li>
      <li>Map your columns once — your mapping is remembered privately for every future import, and duplicate fills are skipped automatically.</li>
    </ol>`
  };

  function parseCSV(text) {
    const clean = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { field += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { field += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === ",") { row.push(field.trim()); field = ""; }
        else if (ch === "\n") {
          row.push(field.trim());
          if (row.some((c) => c !== "")) rows.push(row);
          row = []; field = "";
        } else if (ch !== "\r") {
          field += ch;
        }
      }
    }
    row.push(field.trim());
    if (row.some((c) => c !== "")) rows.push(row);
    return rows;
  }

  function cleanNum(v) {
    if (v === null || v === undefined) return NaN;
    const s = String(v).replace(/[$,%\s]/g, "").replace(/^\((.+)\)$/, "-$1");
    return parseFloat(s);
  }

  function parseTimestamp(v) {
    if (!v) return null;
    const s = String(v).trim();
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toISOString();
    // Handle MM/DD/YYYY HH:MM:SS
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?/);
    if (m) {
      const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
      const dt = new Date(`${yr}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}T${m[4] || "09:30:00"}`);
      if (!isNaN(dt.getTime())) return dt.toISOString();
    }
    return null;
  }

  function normHeader(h) {
    return String(h || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function findCol(normHeaders, candidates) {
    for (const cand of candidates) {
      const idx = normHeaders.indexOf(cand);
      if (idx !== -1) return idx;
    }
    for (const cand of candidates) {
      const idx = normHeaders.findIndex((h) => h.includes(cand));
      if (idx !== -1) return idx;
    }
    return -1;
  }

  function detectColumns(headers, savedMap) {
    const nh = headers.map(normHeader);
    // Check for paired trades format first
    const paired = {
      mode: "paired",
      symbol: findCol(nh, ["symbol", "contract", "instrument", "ticker", "contractname", "underlying"]),
      side: findCol(nh, ["side", "direction", "type", "marketpos", "position", "longshort"]),
      qty: findCol(nh, ["qty", "quantity", "contracts", "shares", "size", "volume"]),
      entryTime: findCol(nh, ["entrytime", "opentime", "boughtTimestamp".toLowerCase(), "enteredat", "entrydate", "opendate"]),
      exitTime: findCol(nh, ["exittime", "closetime", "soldTimestamp".toLowerCase(), "exitedat", "exitdate", "closedate"]),
      entryPrice: findCol(nh, ["entryprice", "buyprice", "openprice", "avgentry", "entry"]),
      exitPrice: findCol(nh, ["exitprice", "sellprice", "closeprice", "avgexit", "exit"]),
      commission: findCol(nh, ["commission", "commissions", "fees", "fee", "totalcommission"]),
      account: findCol(nh, ["account", "accountname", "acct"]),
      assetClass: findCol(nh, ["assetclass", "asset", "securitytype"])
    };

    if (paired.symbol >= 0 && paired.entryPrice >= 0 && paired.exitPrice >= 0 && paired.entryTime >= 0) {
      return paired;
    }

    // Check for executions/fills format
    const exec = {
      mode: "executions",
      symbol: findCol(nh, ["symbol", "contract", "instrument", "ticker", "product"]),
      side: findCol(nh, ["side", "buysell", "bs", "action", "type"]),
      qty: findCol(nh, ["qty", "quantity", "filledqty", "contracts", "shares", "size"]),
      price: findCol(nh, ["price", "avgfillprice", "fillprice", "execprice", "averageprice"]),
      time: findCol(nh, ["time", "timestamp", "filltime", "exectime", "datetime", "date", "completedtime"]),
      commission: findCol(nh, ["commission", "fee", "fees"]),
      account: findCol(nh, ["account", "accountname", "acct"]),
      orderId: findCol(nh, ["orderid", "executionid", "id", "execid", "fillid"])
    };

    if (exec.symbol >= 0 && exec.side >= 0 && exec.qty >= 0 && exec.price >= 0 && exec.time >= 0) {
      return exec;
    }

    // Try saved custom map if headers match
    if (savedMap && savedMap.headersKey === nh.join("|")) {
      return savedMap.map;
    }

    return null;
  }

  function makeFingerprint(t) {
    return [
      (t.account || "").toLowerCase(),
      (t.symbol || "").toUpperCase(),
      t.side,
      Number(t.qty),
      String(t.entryTime || "").slice(0, 19),
      Number(t.entryPrice).toFixed(4),
      Number(t.exitPrice).toFixed(4)
    ].join("|");
  }

  function pairExecutionsFIFO(executions, settings, defaultAsset, accountOverride) {
    const sorted = [...executions].sort((a, b) => new Date(a.time) - new Date(b.time));
    const queues = new Map(); // key: account|symbol -> open lots
    const trades = [];

    sorted.forEach((ex) => {
      const acct = accountOverride || ex.account || "Main";
      const key = `${acct}|${ex.symbol}`;
      if (!queues.has(key)) queues.set(key, []);
      const q = queues.get(key);
      let rem = ex.qty;

      while (rem > 1e-8 && q.length && q[0].dir !== ex.dir) {
        const open = q[0];
        const matched = Math.min(rem, open.rem);
        const side = open.dir === 1 ? "Long" : "Short";
        const assetClass = defaultAsset && defaultAsset !== "auto"
          ? defaultAsset
          : window.TJMetrics.detectAssetClass(ex.symbol, settings);
        const opt = window.TJMetrics.parseOptionSymbol(ex.symbol);
        const comm = (open.commPerUnit + ex.commPerUnit) * matched;

        trades.push({
          id: window.TJStorage.uid("tr"),
          account: acct,
          assetClass,
          symbol: ex.symbol,
          rootSymbol: window.TJMetrics.getRootSymbol(ex.symbol, assetClass),
          side,
          qty: matched,
          entryTime: open.time,
          exitTime: ex.time,
          entryPrice: open.price,
          exitPrice: ex.price,
          commission: comm > 0 ? Number(comm.toFixed(2)) : null,
          initialRisk: null,
          optionType: opt ? opt.optionType : "",
          strike: opt ? opt.strike : "",
          expiration: opt ? opt.expiration : "",
          optionStrategy: "",
          setupId: "",
          rulesMet: [],
          followedPlan: null,
          grade: "",
          mistakes: [],
          emotion: "",
          notes: "",
          screenshots: [],
          executions: [
            { time: open.time, side: open.dir === 1 ? "Buy" : "Sell", qty: matched, price: open.price, orderId: open.orderId || "" },
            { time: ex.time, side: ex.dir === 1 ? "Buy" : "Sell", qty: matched, price: ex.price, orderId: ex.orderId || "" }
          ]
        });

        open.rem -= matched;
        rem -= matched;
        if (open.rem <= 1e-8) q.shift();
      }

      if (rem > 1e-8) {
        q.push({ ...ex, rem });
      }
    });

    return trades;
  }

  function parseTradesFromCSV(csvText, state, opts = {}) {
    const rows = parseCSV(csvText);
    if (rows.length < 2) {
      return { error: "CSV must contain a header row and at least one data row." };
    }

    // Some broker exports (e.g. thinkorswim) have preface lines before the actual header
    let headerIdx = 0;
    for (let i = 0; i < Math.min(rows.length, 20); i++) {
      if (rows[i].length >= 4) {
        const test = detectColumns(rows[i], state.settings.columnMap);
        if (test) { headerIdx = i; break; }
      }
    }

    const headers = rows[headerIdx];
    const colMap = opts.customMap || detectColumns(headers, state.settings.columnMap);
    if (!colMap) {
      return { needsMapping: true, headers, sampleRow: rows[headerIdx + 1] || [], rows: rows.slice(headerIdx + 1) };
    }

    const dataRows = rows.slice(headerIdx + 1);
    const existingSet = new Set(state.trades.map(makeFingerprint));
    let parsedTrades = [];

    if (colMap.mode === "paired") {
      dataRows.forEach((r) => {
        const sym = (r[colMap.symbol] || "").trim().toUpperCase();
        if (!sym) return;
        const ep = cleanNum(r[colMap.entryPrice]);
        const xp = cleanNum(r[colMap.exitPrice]);
        const qty = Math.abs(cleanNum(r[colMap.qty]) || 1);
        const et = parseTimestamp(r[colMap.entryTime]);
        const xt = parseTimestamp(colMap.exitTime >= 0 ? r[colMap.exitTime] : r[colMap.entryTime]) || et;
        if (isNaN(ep) || isNaN(xp) || !et) return;

        const rawSide = colMap.side >= 0 ? String(r[colMap.side] || "").toLowerCase() : "long";
        const side = (rawSide.includes("short") || rawSide === "sell" || rawSide === "s") ? "Short" : "Long";
        const rawAsset = colMap.assetClass >= 0 ? String(r[colMap.assetClass] || "").toLowerCase() : "";
        let assetClass = opts.defaultAsset && opts.defaultAsset !== "auto" ? opts.defaultAsset : "";
        if (!assetClass) {
          if (rawAsset.includes("opt")) assetClass = "option";
          else if (rawAsset.includes("stock") || rawAsset.includes("eq") || rawAsset.includes("etf")) assetClass = "stock";
          else if (rawAsset.includes("fut")) assetClass = "futures";
          else assetClass = window.TJMetrics.detectAssetClass(sym, state.settings);
        }
        const opt = window.TJMetrics.parseOptionSymbol(sym);
        const comm = colMap.commission >= 0 ? cleanNum(r[colMap.commission]) : NaN;
        const acct = opts.accountOverride || (colMap.account >= 0 && r[colMap.account] ? r[colMap.account] : "Main");

        parsedTrades.push({
          id: window.TJStorage.uid("tr"),
          account: acct,
          assetClass,
          symbol: sym,
          rootSymbol: window.TJMetrics.getRootSymbol(sym, assetClass),
          side,
          qty,
          entryTime: et,
          exitTime: xt,
          entryPrice: ep,
          exitPrice: xp,
          commission: !isNaN(comm) ? Math.abs(comm) : null,
          initialRisk: null,
          optionType: opt ? opt.optionType : "",
          strike: opt ? opt.strike : "",
          expiration: opt ? opt.expiration : "",
          optionStrategy: "",
          setupId: "",
          rulesMet: [],
          followedPlan: null,
          grade: "",
          mistakes: [],
          emotion: "",
          notes: "",
          screenshots: [],
          executions: [
            { time: et, side: side === "Long" ? "Buy" : "Sell", qty, price: ep, orderId: "" },
            { time: xt, side: side === "Long" ? "Sell" : "Buy", qty, price: xp, orderId: "" }
          ]
        });
      });
    } else {
      const execs = [];
      dataRows.forEach((r) => {
        const sym = (r[colMap.symbol] || "").trim().toUpperCase();
        const price = cleanNum(r[colMap.price]);
        const qty = Math.abs(cleanNum(r[colMap.qty]));
        const time = parseTimestamp(r[colMap.time]);
        const rawSide = String(r[colMap.side] || "").toLowerCase();
        if (!sym || isNaN(price) || isNaN(qty) || qty <= 0 || !time) return;
        let dir = 0;
        if (rawSide.includes("buy") || rawSide === "b" || rawSide === "bot" || rawSide === "long") dir = 1;
        else if (rawSide.includes("sell") || rawSide === "s" || rawSide === "sld" || rawSide === "short") dir = -1;
        if (!dir) return;
        const comm = colMap.commission >= 0 ? Math.abs(cleanNum(r[colMap.commission]) || 0) : 0;
        execs.push({
          symbol: sym,
          dir,
          qty,
          price,
          time,
          commPerUnit: qty ? comm / qty : 0,
          account: colMap.account >= 0 ? r[colMap.account] : "",
          orderId: colMap.orderId >= 0 ? r[colMap.orderId] : ""
        });
      });
      parsedTrades = pairExecutionsFIFO(execs, state.settings, opts.defaultAsset, opts.accountOverride);
    }

    const fresh = [];
    let skipped = 0;
    parsedTrades.forEach((t) => {
      const fp = makeFingerprint(t);
      if (existingSet.has(fp)) {
        skipped++;
      } else {
        existingSet.add(fp);
        fresh.push(t);
      }
    });

    return { trades: fresh, skipped, mode: colMap.mode, headers };
  }

  function exportTradesCSV(trades, settings, playbooks) {
    const pbMap = new Map((playbooks || []).map((p) => [p.id, p.name]));
    const headers = [
      "Date", "Entry Time", "Exit Time", "Account", "Asset Class", "Symbol",
      "Option Type", "Strike", "Expiration", "Side", "Qty", "Entry Price",
      "Exit Price", "Points/Move", "Gross P&L", "Commission", "Net P&L",
      "R-Multiple", "Duration (s)", "Setup", "Grade", "Followed Plan",
      "Mistakes", "Emotion", "Notes"
    ];
    const esc = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(",")];
    trades.forEach((t) => {
      const e = window.TJMetrics.enrichTrade(t, settings);
      lines.push([
        e.dateKey, e.entryTime, e.exitTime, e.account || "", e.assetClass, e.symbol,
        e.optionType || "", e.strike || "", e.expiration || "", e.side, e.qty,
        e.entryPrice, e.exitPrice, e.points.toFixed(4), e.grossPnl.toFixed(2),
        e.commission.toFixed(2), e.netPnl.toFixed(2),
        e.rMultiple !== null ? e.rMultiple.toFixed(2) : "",
        e.durationSec, pbMap.get(e.setupId) || "", e.grade || "",
        e.followedPlan === true ? "Yes" : e.followedPlan === false ? "No" : "",
        (e.mistakes || []).join("; "), e.emotion || "", e.notes || ""
      ].map(esc).join(","));
    });
    return lines.join("\n");
  }

  window.TJImporters = {
    BROKER_GUIDES,
    parseCSV,
    parseTradesFromCSV,
    exportTradesCSV,
    normHeader
  };
})();
