/* ==========================================================================
   metrics.js — Multi-Asset (Futures / Stocks & ETFs / Options) Analytics Engine
   ========================================================================== */
(function () {
  const FUTURES_MONTH_CODES = "FGHJKMNQUVXZ";
  const KNOWN_FUTURES_ROOTS = new Set([
    "ES", "MES", "NQ", "MNQ", "YM", "MYM", "RTY", "M2K",
    "CL", "MCL", "GC", "MGC", "SI", "SIL", "HG", "NG",
    "ZB", "ZN", "ZF", "ZT", "6E", "M6E", "6J", "6B", "6A", "6C",
    "ZC", "ZS", "ZW", "HE", "LE", "VX", "MBT", "MET"
  ]);

  const GRADE_SCORE = { "A+": 100, "A": 94, "A-": 89, "B+": 84, "B": 78, "B-": 72, "C": 62, "D": 48, "F": 30 };

  function scoreToGrade(score) {
    if (score >= 97) return "A+";
    if (score >= 92) return "A";
    if (score >= 87) return "A-";
    if (score >= 81) return "B+";
    if (score >= 75) return "B";
    if (score >= 68) return "B-";
    if (score >= 56) return "C";
    return "D";
  }

  function parseOptionSymbol(sym) {
    const clean = String(sym || "").trim().toUpperCase();
    // OCC style: AAPL261218C00220000 or SPY 261218C605 or SPY 12/18/26 605C
    let m = clean.match(/^([A-Z]{1,6})\s*(\d{6})([CP])(\d{8})$/);
    if (m) {
      const yy = m[2].slice(0, 2), mm = m[2].slice(2, 4), dd = m[2].slice(4, 6);
      return {
        underlying: m[1],
        expiration: `20${yy}-${mm}-${dd}`,
        optionType: m[3] === "C" ? "Call" : "Put",
        strike: parseInt(m[4], 10) / 1000
      };
    }
    m = clean.match(/^([A-Z]{1,6})\s+(\d{6})([CP])(\d+(?:\.\d+)?)$/);
    if (m) {
      const yy = m[2].slice(0, 2), mm = m[2].slice(2, 4), dd = m[2].slice(4, 6);
      return {
        underlying: m[1],
        expiration: `20${yy}-${mm}-${dd}`,
        optionType: m[3] === "C" ? "Call" : "Put",
        strike: parseFloat(m[4])
      };
    }
    m = clean.match(/^([A-Z]{1,6})\s+(\d{4}-\d{2}-\d{2})\s+(\d+(?:\.\d+)?)\s*([CP]|CALL|PUT)$/);
    if (m) {
      return {
        underlying: m[1],
        expiration: m[2],
        optionType: m[4].startsWith("C") ? "Call" : "Put",
        strike: parseFloat(m[3])
      };
    }
    return null;
  }

  function getRootSymbol(symbol, assetClass) {
    const raw = String(symbol || "").trim().toUpperCase().replace(/^\//, "");
    if (!raw) return "";
    const opt = parseOptionSymbol(raw);
    if (opt) return opt.underlying;
    if (assetClass === "option") {
      return raw.split(/\s+/)[0];
    }
    // Futures contract e.g. ESZ6, MNQH26, NQ 03-26, ESZ2026
    const spaced = raw.match(/^([A-Z0-9]{1,4})\s+\d{2}-\d{2}$/);
    if (spaced && KNOWN_FUTURES_ROOTS.has(spaced[1])) return spaced[1];
    const fut = raw.match(/^([A-Z0-9]{1,4})([FGHJKMNQUVXZ])(\d{1,4})$/);
    if (fut && (KNOWN_FUTURES_ROOTS.has(fut[1]) || assetClass === "futures")) {
      return fut[1];
    }
    return raw.split(/\s+/)[0];
  }

  function detectAssetClass(symbol, settings) {
    const raw = String(symbol || "").trim().toUpperCase();
    if (!raw) return "futures";
    if (parseOptionSymbol(raw) || /\b(CALL|PUT)\b/.test(raw)) return "option";
    const cleaned = raw.replace(/^\//, "");
    const root = getRootSymbol(cleaned, "futures");
    if (raw.startsWith("/") || KNOWN_FUTURES_ROOTS.has(root)) return "futures";
    if (settings && settings.instruments && settings.instruments[root]) {
      return settings.instruments[root].assetClass || "futures";
    }
    return "stock";
  }

  function getInstrumentConfig(trade, settings) {
    const assetClass = trade.assetClass || detectAssetClass(trade.symbol, settings);
    const root = trade.rootSymbol || getRootSymbol(trade.symbol, assetClass);
    const inst = (settings && settings.instruments && (settings.instruments[root] || settings.instruments[trade.symbol])) || null;
    if (assetClass === "option") {
      return {
        assetClass: "option",
        root,
        pointValue: inst ? Number(inst.pointValue) : 100,
        commissionPerUnit: inst ? Number(inst.commission) : 1.30,
        defaultRisk: inst ? Number(inst.defaultRisk) : null
      };
    }
    if (assetClass === "stock") {
      return {
        assetClass: "stock",
        root,
        pointValue: inst ? Number(inst.pointValue) : 1,
        commissionPerUnit: inst ? Number(inst.commission) : 0,
        defaultRisk: inst ? Number(inst.defaultRisk) : (settings ? Number(settings.fallbackRisk || 2) : 2)
      };
    }
    return {
      assetClass: "futures",
      root,
      pointValue: inst ? Number(inst.pointValue) : 50,
      commissionPerUnit: inst ? Number(inst.commission) : (settings ? Number(settings.fallbackCommission || 0) : 0),
      defaultRisk: inst ? Number(inst.defaultRisk) : (settings ? Number(settings.fallbackRisk || 4) : 4)
    };
  }

  function toDateKey(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function enrichTrade(raw, settings) {
    const assetClass = raw.assetClass || detectAssetClass(raw.symbol, settings);
    const cfg = getInstrumentConfig({ ...raw, assetClass }, settings);
    const dir = String(raw.side || "Long").toLowerCase().startsWith("s") ? -1 : 1;
    const qty = Math.max(0, Number(raw.qty) || 0);
    const ep = Number(raw.entryPrice) || 0;
    const xp = Number(raw.exitPrice) || 0;
    const points = (xp - ep) * dir;
    const grossPnl = points * qty * cfg.pointValue;
    const commission = raw.commission !== null && raw.commission !== undefined && raw.commission !== ""
      ? Math.abs(Number(raw.commission))
      : cfg.commissionPerUnit * qty;
    const netPnl = grossPnl - commission;

    let riskUnits = raw.initialRisk !== null && raw.initialRisk !== undefined && raw.initialRisk !== ""
      ? Math.abs(Number(raw.initialRisk))
      : cfg.defaultRisk;

    // For options with no explicit stop risk, default to entry premium (for Long) or 1.00/contract
    if ((riskUnits === null || riskUnits === undefined || !riskUnits) && assetClass === "option") {
      riskUnits = dir === 1 ? Math.max(ep, 0.5) : Math.max(ep * 1.5, 1);
    }
    const riskDollars = riskUnits && qty ? riskUnits * qty * cfg.pointValue : 0;
    const rMultiple = riskDollars > 0 ? netPnl / riskDollars : null;

    const entryMs = new Date(raw.entryTime).getTime();
    const exitMs = new Date(raw.exitTime || raw.entryTime).getTime();
    const durationSec = !isNaN(entryMs) && !isNaN(exitMs) ? Math.max(0, Math.round((exitMs - entryMs) / 1000)) : 0;

    return {
      ...raw,
      assetClass,
      rootSymbol: cfg.root,
      side: dir === 1 ? "Long" : "Short",
      qty,
      entryPrice: ep,
      exitPrice: xp,
      pointValue: cfg.pointValue,
      points,
      grossPnl,
      commission,
      netPnl,
      riskUnits: riskUnits || null,
      riskDollars,
      rMultiple,
      durationSec,
      dateKey: toDateKey(raw.entryTime),
      exitDateKey: toDateKey(raw.exitTime || raw.entryTime)
    };
  }

  function getCurrencySymbol(settings) {
    if (!settings) return "$";
    if (settings.currency === "OTHER") return settings.customCurrencySymbol || "$";
    const found = (window.TJStorage.CURRENCIES || []).find((c) => c.code === settings.currency);
    return found ? found.symbol : "$";
  }

  function formatMoney(val, settings, opts = {}) {
    const sym = getCurrencySymbol(settings);
    const n = Number(val) || 0;
    const abs = Math.abs(n);
    const decimals = opts.decimals !== undefined ? opts.decimals : 2;
    const str = abs.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (n < 0) return `-${sym}${str}`;
    if (opts.plus && n > 0) return `+${sym}${str}`;
    return `${sym}${str}`;
  }

  function formatR(val, opts = {}) {
    if (val === null || val === undefined || !isFinite(val)) return "—";
    const n = Number(val);
    const sign = n > 0 && opts.plus !== false ? "+" : "";
    return `${sign}${n.toFixed(2)}R`;
  }

  function formatDuration(sec) {
    if (!sec || sec < 1) return "< 1m";
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const remS = sec % 60;
    if (mins < 60) return remS ? `${mins}m ${remS}s` : `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (hrs < 24) return remM ? `${hrs}h ${remM}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return remH ? `${days}d ${remH}h` : `${days}d`;
  }

  function formatTimeShort(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function formatDatePretty(dateKey) {
    if (!dateKey) return "";
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  function formatDateShort(dateKey) {
    if (!dateKey) return "";
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" });
  }

  function getDateRangeBounds(rangeKey, customFrom, customTo) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (rangeKey === "all") return { from: null, to: null };
    if (rangeKey === "today") return { from: todayStart, to: todayEnd };
    if (rangeKey === "week") {
      const dow = todayStart.getDay();
      const start = new Date(todayStart);
      start.setDate(start.getDate() - dow);
      return { from: start, to: todayEnd };
    }
    if (rangeKey === "month") {
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: todayEnd };
    }
    if (rangeKey === "last_month") {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { from: start, to: end };
    }
    if (rangeKey === "30d") {
      const start = new Date(todayStart);
      start.setDate(start.getDate() - 29);
      return { from: start, to: todayEnd };
    }
    if (rangeKey === "90d") {
      const start = new Date(todayStart);
      start.setDate(start.getDate() - 89);
      return { from: start, to: todayEnd };
    }
    if (rangeKey === "ytd") {
      return { from: new Date(now.getFullYear(), 0, 1), to: todayEnd };
    }
    if (rangeKey === "custom") {
      const from = customFrom ? new Date(customFrom + "T00:00:00") : null;
      const to = customTo ? new Date(customTo + "T23:59:59.999") : null;
      return { from, to };
    }
    return { from: null, to: null };
  }

  function filterTrades(enrichedTrades, filters) {
    const { from, to } = getDateRangeBounds(filters.range, filters.from, filters.to);
    return enrichedTrades.filter((t) => {
      const dt = new Date(t.entryTime);
      if (from && dt < from) return false;
      if (to && dt > to) return false;
      if (filters.account && (t.account || "Default") !== filters.account) return false;
      if (filters.asset && t.assetClass !== filters.asset) return false;
      if (filters.symbol && t.rootSymbol !== filters.symbol) return false;
      if (filters.setup === "__none__" && t.setupId) return false;
      if (filters.setup && filters.setup !== "__none__" && t.setupId !== filters.setup) return false;
      return true;
    });
  }

  function groupByDay(trades) {
    const map = new Map();
    const sorted = [...trades].sort((a, b) => new Date(a.entryTime) - new Date(b.entryTime));
    sorted.forEach((t) => {
      if (!map.has(t.dateKey)) map.set(t.dateKey, []);
      map.get(t.dateKey).push(t);
    });
    return map;
  }

  function computeKPIs(trades) {
    const count = trades.length;
    let netPnl = 0, grossPnl = 0, fees = 0;
    let wins = 0, losses = 0, flat = 0;
    let grossWin = 0, grossLoss = 0;
    let rSum = 0, rCount = 0;
    let followedCount = 0, reviewedPlanCount = 0;

    trades.forEach((t) => {
      netPnl += t.netPnl;
      grossPnl += t.grossPnl;
      fees += t.commission;
      if (t.netPnl > 0.005) { wins++; grossWin += t.netPnl; }
      else if (t.netPnl < -0.005) { losses++; grossLoss += Math.abs(t.netPnl); }
      else { flat++; }
      if (t.rMultiple !== null && isFinite(t.rMultiple)) {
        rSum += t.rMultiple;
        rCount++;
      }
      if (t.followedPlan === true || t.followedPlan === false) {
        reviewedPlanCount++;
        if (t.followedPlan) followedCount++;
      }
    });

    const winRate = count ? (wins / count) * 100 : 0;
    const avgWin = wins ? grossWin / wins : 0;
    const avgLoss = losses ? grossLoss / losses : 0;
    const avgWinLoss = avgLoss > 0 ? avgWin / avgLoss : (avgWin > 0 ? 3 : 0);
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? Infinity : 0);
    const expectancy = count ? netPnl / count : 0;
    const avgR = rCount ? rSum / rCount : 0;

    // Daily stats
    const dayMap = groupByDay(trades);
    const days = [];
    let dayWins = 0, dayLosses = 0, dayFlat = 0;
    dayMap.forEach((list, dateKey) => {
      const dNet = list.reduce((s, x) => s + x.netPnl, 0);
      const dR = list.reduce((s, x) => s + (x.rMultiple || 0), 0);
      if (dNet > 0.005) dayWins++;
      else if (dNet < -0.005) dayLosses++;
      else dayFlat++;
      days.push({ dateKey, netPnl: dNet, netR: dR, count: list.length, trades: list });
    });
    days.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    const tradingDays = days.length;
    const dayWinRate = tradingDays ? (dayWins / tradingDays) * 100 : 0;

    // Max drawdown & recovery
    let peak = 0, cum = 0, maxDD = 0;
    let peakR = 0, cumR = 0, maxDDR = 0;
    const dailyCum = [];
    days.forEach((d) => {
      cum += d.netPnl;
      cumR += d.netR;
      if (cum > peak) peak = cum;
      if (cumR > peakR) peakR = cumR;
      const dd = peak - cum;
      const ddR = peakR - cumR;
      if (dd > maxDD) maxDD = dd;
      if (ddR > maxDDR) maxDDR = ddR;
      dailyCum.push({ dateKey: d.dateKey, netPnl: d.netPnl, cumPnl: cum, netR: d.netR, cumR });
    });

    const recoveryFactor = maxDD > 0 ? Math.max(0, netPnl / maxDD) : (netPnl > 0 ? 4 : 0);
    const disciplineRate = reviewedPlanCount ? (followedCount / reviewedPlanCount) * 100 : 50;

    // Edge score (0 - 100 across 6 axes)
    const clamp = (v) => Math.max(0, Math.min(100, v));
    const axes = [
      { label: "Win %", value: clamp((winRate / 70) * 100) },
      { label: "Profit factor", value: clamp((Math.min(profitFactor === Infinity ? 3 : profitFactor, 3) / 2.5) * 100) },
      { label: "Avg win/loss", value: clamp((Math.min(avgWinLoss, 3) / 2.2) * 100) },
      { label: "Recovery", value: clamp((Math.min(recoveryFactor, 4) / 3) * 100) },
      { label: "Day win %", value: clamp((dayWinRate / 85) * 100) },
      { label: "Discipline", value: clamp(disciplineRate) }
    ];
    const edgeScore = count ? Math.round(axes.reduce((s, a) => s + a.value, 0) / axes.length) : 0;

    return {
      count,
      netPnl,
      netR: rSum,
      grossPnl,
      fees,
      wins,
      losses,
      flat,
      grossWin,
      grossLoss,
      winRate,
      avgWin,
      avgLoss,
      avgWinLoss,
      profitFactor,
      expectancy,
      avgR,
      tradingDays,
      dayWins,
      dayLosses,
      dayFlat,
      dayWinRate,
      maxDD,
      maxDDR,
      recoveryFactor,
      disciplineRate,
      followedCount,
      reviewedPlanCount,
      days,
      dailyCum,
      edgeAxes: axes,
      edgeScore
    };
  }

  function computeCalendarMonth(trades, year, month) {
    // month is 0-indexed
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const startDow = first.getDay();
    const totalCells = Math.ceil((startDow + last.getDate()) / 7) * 7;

    const dayMap = groupByDay(trades);
    const todayKey = toDateKey(new Date().toISOString());
    const weeks = [];
    let currentWeek = [];

    for (let i = 0; i < totalCells; i++) {
      const dt = new Date(year, month, 1 - startDow + i);
      const key = toDateKey(dt.toISOString());
      const inMonth = dt.getMonth() === month;
      const list = dayMap.get(key) || [];
      const netPnl = list.reduce((s, t) => s + t.netPnl, 0);
      const netR = list.reduce((s, t) => s + (t.rMultiple || 0), 0);
      const wins = list.filter((t) => t.netPnl > 0.005).length;
      const winPct = list.length ? Math.round((wins / list.length) * 100) : 0;
      const graded = list.filter((t) => t.grade && GRADE_SCORE[t.grade]);
      const avgGrade = graded.length
        ? scoreToGrade(graded.reduce((s, t) => s + GRADE_SCORE[t.grade], 0) / graded.length)
        : "";

      currentWeek.push({
        dateKey: key,
        dayNum: dt.getDate(),
        inMonth,
        isToday: key === todayKey,
        count: list.length,
        netPnl,
        netR,
        winPct,
        grade: avgGrade
      });

      if (currentWeek.length === 7) {
        const wTrades = currentWeek.filter((c) => c.inMonth).reduce((s, c) => s + c.count, 0);
        const wNet = currentWeek.filter((c) => c.inMonth).reduce((s, c) => s + c.netPnl, 0);
        const wR = currentWeek.filter((c) => c.inMonth).reduce((s, c) => s + c.netR, 0);
        const wDays = currentWeek.filter((c) => c.inMonth && c.count > 0).length;
        weeks.push({ days: currentWeek, count: wTrades, netPnl: wNet, netR: wR, activeDays: wDays });
        currentWeek = [];
      }
    }
    return weeks;
  }

  function computeOverview32(trades, settings) {
    const kpi = computeKPIs(trades);
    const sorted = [...trades].sort((a, b) => new Date(a.entryTime) - new Date(b.entryTime));
    let maxWinStreak = 0, maxLossStreak = 0, curW = 0, curL = 0;
    let bestTrade = 0, worstTrade = 0;
    let winDur = 0, lossDur = 0, allDur = 0;
    let totalQty = 0;
    let cum = 0, peak = 0;
    const byTradeCum = [];
    const byTradeDD = [];

    sorted.forEach((t, idx) => {
      if (t.netPnl > 0.005) { curW++; curL = 0; maxWinStreak = Math.max(maxWinStreak, curW); winDur += t.durationSec; }
      else if (t.netPnl < -0.005) { curL++; curW = 0; maxLossStreak = Math.max(maxLossStreak, curL); lossDur += t.durationSec; }
      else { curW = 0; curL = 0; }
      if (t.netPnl > bestTrade) bestTrade = t.netPnl;
      if (t.netPnl < worstTrade) worstTrade = t.netPnl;
      allDur += t.durationSec;
      totalQty += t.qty;
      cum += t.netPnl;
      if (cum > peak) peak = cum;
      byTradeCum.push({ label: `#${idx + 1}`, value: cum, trade: t });
      byTradeDD.push({ label: `#${idx + 1}`, value: -(peak - cum), trade: t });
    });

    const dayPnls = kpi.days.map((d) => d.netPnl);
    const bestDay = dayPnls.length ? Math.max(...dayPnls) : 0;
    const worstDay = dayPnls.length ? Math.min(...dayPnls) : 0;
    const avgDailyPnl = kpi.tradingDays ? kpi.netPnl / kpi.tradingDays : 0;
    const avgTradesPerDay = kpi.tradingDays ? kpi.count / kpi.tradingDays : 0;
    const winDays = kpi.days.filter((d) => d.netPnl > 0.005);
    const lossDays = kpi.days.filter((d) => d.netPnl < -0.005);
    const avgWinDay = winDays.length ? winDays.reduce((s, d) => s + d.netPnl, 0) / winDays.length : 0;
    const avgLossDay = lossDays.length ? lossDays.reduce((s, d) => s + d.netPnl, 0) / lossDays.length : 0;
    const longs = trades.filter((t) => t.side === "Long");
    const shorts = trades.filter((t) => t.side === "Short");

    const stats = [
      ["Total net P&L", formatMoney(kpi.netPnl, settings, { plus: true }), kpi.netPnl >= 0 ? "pos" : "neg"],
      ["Total gross P&L", formatMoney(kpi.grossPnl, settings, { plus: true }), kpi.grossPnl >= 0 ? "pos" : "neg"],
      ["Total commissions / fees", formatMoney(-kpi.fees, settings), "neg"],
      ["Total net R", formatR(kpi.netR), kpi.netR >= 0 ? "pos" : "neg"],
      ["Total trades", String(kpi.count)],
      ["Winning trades", String(kpi.wins), "pos"],
      ["Losing trades", String(kpi.losses), "neg"],
      ["Breakeven trades", String(kpi.flat)],
      ["Trade win %", `${kpi.winRate.toFixed(1)}%`],
      ["Profit factor", kpi.profitFactor === Infinity ? "∞" : kpi.profitFactor.toFixed(2)],
      ["Expectancy / trade", formatMoney(kpi.expectancy, settings, { plus: true }), kpi.expectancy >= 0 ? "pos" : "neg"],
      ["Average R-multiple", formatR(kpi.avgR), kpi.avgR >= 0 ? "pos" : "neg"],
      ["Average winning trade", formatMoney(kpi.avgWin, settings), "pos"],
      ["Average losing trade", formatMoney(-kpi.avgLoss, settings), "neg"],
      ["Avg win / avg loss ratio", kpi.avgWinLoss.toFixed(2)],
      ["Largest winning trade", formatMoney(bestTrade, settings, { plus: true }), "pos"],
      ["Largest losing trade", formatMoney(worstTrade, settings), "neg"],
      ["Max consecutive wins", String(maxWinStreak)],
      ["Max consecutive losses", String(maxLossStreak)],
      ["Max drawdown", formatMoney(-kpi.maxDD, settings), "neg"],
      ["Recovery factor", kpi.recoveryFactor.toFixed(2)],
      ["Trading days", String(kpi.tradingDays)],
      ["Winning days", `${kpi.dayWins} (${kpi.dayWinRate.toFixed(1)}%)`, "pos"],
      ["Losing days", String(kpi.dayLosses), "neg"],
      ["Average daily P&L", formatMoney(avgDailyPnl, settings, { plus: true }), avgDailyPnl >= 0 ? "pos" : "neg"],
      ["Average winning day", formatMoney(avgWinDay, settings, { plus: true }), "pos"],
      ["Average losing day", formatMoney(avgLossDay, settings), "neg"],
      ["Best trading day", formatMoney(bestDay, settings, { plus: true }), "pos"],
      ["Worst trading day", formatMoney(worstDay, settings), "neg"],
      ["Avg trades / day", avgTradesPerDay.toFixed(1)],
      ["Average hold duration", formatDuration(kpi.count ? Math.round(allDur / kpi.count) : 0)],
      ["Avg winner / loser hold", `${formatDuration(kpi.wins ? Math.round(winDur / kpi.wins) : 0)} / ${formatDuration(kpi.losses ? Math.round(lossDur / kpi.losses) : 0)}`],
      ["Long / Short split", `${longs.length} L / ${shorts.length} S`],
      ["Plan adherence", kpi.reviewedPlanCount ? `${kpi.disciplineRate.toFixed(1)}% (${kpi.followedCount}/${kpi.reviewedPlanCount})` : "Not reviewed"]
    ];

    return { stats, byTradeCum, byTradeDD };
  }

  function computeBreakdown(trades, keyFn) {
    const groups = new Map();
    trades.forEach((t) => {
      const keys = keyFn(t);
      const arr = Array.isArray(keys) ? keys : [keys];
      arr.forEach((k) => {
        if (k === null || k === undefined || k === "") return;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(t);
      });
    });

    const rows = [];
    groups.forEach((list, label) => {
      const k = computeKPIs(list);
      rows.push({
        label,
        trades: k.count,
        winPct: k.winRate,
        netPnl: k.netPnl,
        avgTrade: k.expectancy,
        profitFactor: k.profitFactor,
        avgR: k.avgR,
        netR: k.netR
      });
    });
    return rows;
  }

  function computeDisciplineHeatmap26(allTrades) {
    // 26 weeks x 5 weekdays (Mon-Fri)
    const dayMap = groupByDay(allTrades);
    const today = new Date();
    // Find Monday of current week
    const dow = today.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const curMon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMon);
    const startMon = new Date(curMon);
    startMon.setDate(startMon.getDate() - 25 * 7);

    const rows = [[], [], [], [], []]; // Mon..Fri
    for (let w = 0; w < 26; w++) {
      for (let d = 0; d < 5; d++) {
        const dt = new Date(startMon);
        dt.setDate(startMon.getDate() + w * 7 + d);
        const key = toDateKey(dt.toISOString());
        const list = dayMap.get(key) || [];
        let status = "none";
        let followed = 0, reviewed = 0;
        if (list.length) {
          list.forEach((t) => {
            if (t.followedPlan === true) { followed++; reviewed++; }
            else if (t.followedPlan === false) { reviewed++; }
          });
          if (reviewed === 0) status = "unrev";
          else if (followed === reviewed && reviewed === list.length) status = "all";
          else if (followed / reviewed >= 0.5) status = "most";
          else status = "broke";
        }
        rows[d].push({
          dateKey: key,
          count: list.length,
          followed,
          reviewed,
          netPnl: list.reduce((s, t) => s + t.netPnl, 0),
          status
        });
      }
    }

    // Compute clean-day streak (consecutive trading days ending most recent where all reviewed trades followed plan)
    const dayKeys = Array.from(dayMap.keys()).sort().reverse();
    let streak = 0;
    for (const dk of dayKeys) {
      const list = dayMap.get(dk);
      const rev = list.filter((t) => t.followedPlan === true || t.followedPlan === false);
      if (rev.length && rev.every((t) => t.followedPlan === true)) {
        streak++;
      } else {
        break;
      }
    }
    return { rows, streak };
  }

  window.TJMetrics = {
    parseOptionSymbol,
    getRootSymbol,
    detectAssetClass,
    getInstrumentConfig,
    toDateKey,
    enrichTrade,
    getCurrencySymbol,
    formatMoney,
    formatR,
    formatDuration,
    formatTimeShort,
    formatDatePretty,
    formatDateShort,
    getDateRangeBounds,
    filterTrades,
    groupByDay,
    computeKPIs,
    computeCalendarMonth,
    computeOverview32,
    computeBreakdown,
    computeDisciplineHeatmap26
  };
})();
