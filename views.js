/* ==========================================================================
   views.js — All 13 View Renderers (Dashboard, Daily Journal, Trade Log,
              9-Tab Reports, Playbook, Progress Tracker, Notebook,
              Reading List, Settings, and 4 Screenshot Folders)
   ========================================================================== */
(function () {
  const esc = (s) =>
    String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function assetTag(assetClass) {
    if (assetClass === "option") return `<span class="tag tag-asset tag-option">OPT</span>`;
    if (assetClass === "stock") return `<span class="tag tag-asset tag-stock">STK</span>`;
    return `<span class="tag tag-asset tag-futures">FUT</span>`;
  }

  function sideTag(side) {
    return side === "Short"
      ? `<span class="tag tag-short">SHORT</span>`
      : `<span class="tag tag-long">LONG</span>`;
  }

  function unitToggle(key, activeUnit) {
    return `
      <div class="pill-toggle" data-unit-toggle="${key}">
        <button type="button" class="${activeUnit === "$" ? "active" : ""}" data-unit="$">$</button>
        <button type="button" class="${activeUnit === "R" ? "active" : ""}" data-unit="R">R</button>
      </div>
    `;
  }

  /* ========================================================================
     1. DASHBOARD (#dashboard)
     ======================================================================== */
  function renderDashboard(ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const C = window.TJCharts;
    const s = state.settings;

    if (!state.trades.length) {
      return `
        <div class="card empty-hero">
          <div style="font-size:34px;margin-bottom:8px;">📈</div>
          <h2>Import your first trades</h2>
          <p>Log Futures, Stocks/ETFs, or Options manually or drop a broker CSV export. Everything stays 100% private in your browser (with optional Google Sheet sync).</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" data-action="open-add">+ Import or add trades</button>
            <button type="button" class="btn" data-action="load-sample">Explore with sample data</button>
          </div>
        </div>
      `;
    }

    const kpi = M.computeKPIs(filtered);
    const uNet = ui.units.kpiNet || "$";
    const uCum = ui.units.cum || "$";
    const uDaily = ui.units.daily || "$";
    const uRecent = ui.units.recent || "$";
    const uCal = ui.units.cal || "$";

    const netValStr = uNet === "R" ? M.formatR(kpi.netR) : M.formatMoney(kpi.netPnl, s);
    const netCls = (uNet === "R" ? kpi.netR : kpi.netPnl) >= 0 ? "pos" : "neg";
    const pfDisplay = kpi.profitFactor === Infinity ? "∞" : kpi.profitFactor.toFixed(2);
    const winRatioPct = (kpi.avgWin + kpi.avgLoss) > 0 ? (kpi.avgWin / (kpi.avgWin + kpi.avgLoss)) * 100 : 50;

    // Recent trades (latest 10)
    const recent = [...filtered].sort((a, b) => new Date(b.entryTime) - new Date(a.entryTime)).slice(0, 10);

    // Calendar month
    const calYear = ui.calYear;
    const calMonth = ui.calMonth;
    const calLabel = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const weeks = M.computeCalendarMonth(ctx.allEnriched, calYear, calMonth);

    return `
      <!-- Top KPI Row -->
      <section class="g-kpi">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Net P&amp;L</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="kpi-count-pill">${kpi.count}</span>
              ${unitToggle("kpiNet", uNet)}
            </div>
          </div>
          <div>
            <div class="kpi-val ${netCls}">${netValStr}</div>
            <div class="kpi-sub">Gross ${M.formatMoney(kpi.grossPnl, s)} · Fees ${M.formatMoney(kpi.fees, s)}</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Trade win %</span></div>
          <div class="kpi-body">
            <div>
              <div class="kpi-val">${kpi.winRate.toFixed(1)}%</div>
              <div class="kpi-sub">Expectancy ${M.formatMoney(kpi.expectancy, s)}</div>
            </div>
            ${C.renderSemiGauge(kpi.wins, kpi.flat, kpi.losses)}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Profit factor</span></div>
          <div class="kpi-body">
            <div>
              <div class="kpi-val">${pfDisplay}</div>
              <div class="kpi-sub">Avg ${M.formatR(kpi.avgR)}</div>
            </div>
            ${C.renderRingGauge(kpi.grossWin, kpi.grossLoss)}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Day win %</span></div>
          <div class="kpi-body">
            <div>
              <div class="kpi-val">${kpi.dayWinRate.toFixed(1)}%</div>
              <div class="kpi-sub">${kpi.tradingDays} trading day${kpi.tradingDays === 1 ? "" : "s"}</div>
            </div>
            ${C.renderSemiGauge(kpi.dayWins, kpi.dayFlat, kpi.dayLosses)}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Avg win / avg loss</span></div>
          <div class="kpi-body" style="align-items:flex-end;">
            <div class="kpi-val">${kpi.avgWinLoss.toFixed(2)}</div>
            <div class="ratio-bar-wrap">
              <div class="ratio-bar">
                <div class="ratio-win" style="width:${winRatioPct.toFixed(1)}%"></div>
                <div class="ratio-loss" style="width:${(100 - winRatioPct).toFixed(1)}%"></div>
              </div>
              <div class="ratio-labels">
                <span class="pos">${M.formatMoney(kpi.avgWin, s, { decimals: 0 })}</span>
                <span class="neg">${M.formatMoney(-kpi.avgLoss, s, { decimals: 0 })}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Middle Charts Row -->
      <section class="g-dash">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Edge score</h2>
            <span class="muted" style="font-size:12px;">0–100</span>
          </div>
          <div class="chart-box chart-box-radar"><canvas id="ch-radar"></canvas></div>
          <div class="edge-score-foot">
            <div class="edge-score-num">${kpi.edgeScore}</div>
            <div class="edge-bar"><div class="edge-marker" style="left:${kpi.edgeScore}%"></div></div>
            <div class="edge-ticks"><span>0</span><span>100</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Daily net cumulative P&amp;L</h2>
            ${unitToggle("cum", uCum)}
          </div>
          <div class="chart-box"><canvas id="ch-cum"></canvas></div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Net daily P&amp;L</h2>
            ${unitToggle("daily", uDaily)}
          </div>
          <div class="chart-box"><canvas id="ch-daily"></canvas></div>
        </div>
      </section>

      <!-- Bottom Row: Recent Trades & Monthly Calendar -->
      <section class="g-dash2">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Recent trades</h2>
            <div style="display:flex;align-items:center;gap:10px;">
              ${unitToggle("recent", uRecent)}
              <a href="#trades" style="font-size:12.5px;font-weight:600;">View all</a>
            </div>
          </div>
          <div class="tbl-wrap">
            <table class="tbl tbl-compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th class="num">${uRecent === "R" ? "Net R" : "Net P&L"}</th>
                </tr>
              </thead>
              <tbody>
                ${recent.length ? recent.map((t) => {
                  const val = uRecent === "R" ? M.formatR(t.rMultiple) : M.formatMoney(t.netPnl, s, { plus: true });
                  const cls = (uRecent === "R" ? (t.rMultiple || 0) : t.netPnl) >= 0 ? "pos" : "neg";
                  return `
                    <tr class="clickable" data-open-trade="${esc(t.id)}">
                      <td class="muted">${M.formatDateShort(t.dateKey)}</td>
                      <td><span class="sym-cell">${assetTag(t.assetClass)} <strong title="${esc(t.symbol)}">${esc(t.symbol)}</strong></span></td>
                      <td>${sideTag(t.side)}</td>
                      <td class="num ${cls}" style="font-weight:700;">${val}</td>
                    </tr>
                  `;
                }).join("") : `<tr><td colspan="4" class="muted" style="text-align:center;padding:24px;">No trades match current filters.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div class="cal-nav">
              <button type="button" class="btn btn-xs" data-cal-nav="-1" aria-label="Previous month">&lsaquo;</button>
              <span class="cal-month-label">${esc(calLabel)}</span>
              <button type="button" class="btn btn-xs" data-cal-nav="1" aria-label="Next month">&rsaquo;</button>
              <button type="button" class="btn btn-xs" data-cal-nav="today">This month</button>
            </div>
            ${unitToggle("cal", uCal)}
          </div>
          <div class="cal-grid">
            ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
            <div class="cal-dow cal-dow-week">Week</div>
            ${weeks.map((wk, wIdx) => {
              const cells = wk.days.map((c) => {
                const cls = [
                  "cal-cell",
                  c.inMonth ? "" : "out",
                  c.count ? "has-trades" : "",
                  c.count && c.netPnl > 0.005 ? "win" : "",
                  c.count && c.netPnl < -0.005 ? "loss" : "",
                  c.isToday ? "today" : ""
                ].filter(Boolean).join(" ");
                const pnlTxt = uCal === "R" ? M.formatR(c.netR) : M.formatMoney(c.netPnl, s, { decimals: 0, plus: true });
                return `
                  <div class="${cls}" ${c.count ? `data-jump-day="${c.dateKey}"` : ""}>
                    <div class="cal-cell-top">
                      <span class="cal-day-num">${c.dayNum}</span>
                      ${c.grade ? `<span class="cal-grade">${c.grade}</span>` : ""}
                    </div>
                    ${c.count ? `
                      <div>
                        <div class="cal-pnl ${c.netPnl >= 0 ? "pos" : "neg"}">${pnlTxt}</div>
                        <div class="cal-meta">${c.count} tr · ${c.winPct}%</div>
                      </div>
                    ` : ""}
                  </div>
                `;
              }).join("");
              const wPnlTxt = uCal === "R" ? M.formatR(wk.netR) : M.formatMoney(wk.netPnl, s, { decimals: 0, plus: true });
              const wCell = `
                <div class="cal-week">
                  <span class="cal-week-lbl">W${wIdx + 1}</span>
                  ${wk.count ? `<div class="cal-pnl ${wk.netPnl >= 0 ? "pos" : "neg"}">${wPnlTxt}</div><div class="cal-meta">${wk.activeDays}d</div>` : `<span class="muted">—</span>`}
                </div>
              `;
              return cells + wCell;
            }).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function mountDashboardCharts(ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const C = window.TJCharts;
    if (!state.trades.length) return;

    const kpi = M.computeKPIs(filtered);
    const s = state.settings;
    const uCum = ui.units.cum || "$";
    const uDaily = ui.units.daily || "$";

    C.drawRadar(document.getElementById("ch-radar"), kpi.edgeAxes);

    const cumPts = kpi.dailyCum.map((d) => ({
      label: M.formatDateShort(d.dateKey),
      value: uCum === "R" ? d.cumR : d.cumPnl
    }));
    C.drawAreaLine(document.getElementById("ch-cum"), cumPts, {
      formatVal: (v) => uCum === "R" ? M.formatR(v) : M.formatMoney(v, s, { decimals: 0 })
    });

    const dailyBars = kpi.dailyCum.map((d) => ({
      label: M.formatDateShort(d.dateKey),
      value: uDaily === "R" ? d.netR : d.netPnl
    }));
    C.drawBar(document.getElementById("ch-daily"), dailyBars, {
      formatVal: (v) => uDaily === "R" ? M.formatR(v) : M.formatMoney(v, s, { decimals: 0 })
    });
  }

  /* ========================================================================
     2. DAILY JOURNAL (#journal)
     ======================================================================== */
  function renderJournal(ctx) {
    const { state, filtered } = ctx;
    const M = window.TJMetrics;
    const C = window.TJCharts;
    const s = state.settings;
    const pbMap = new Map(state.playbooks.map((p) => [p.id, p.name]));

    const dayMap = M.groupByDay(filtered);
    // Include journal-only dates that exist in state.journals within date range
    const { from, to } = M.getDateRangeBounds(ctx.filters.range, ctx.filters.from, ctx.filters.to);
    Object.keys(state.journals || {}).forEach((dk) => {
      const dt = new Date(dk + "T12:00:00");
      if ((!from || dt >= from) && (!to || dt <= to)) {
        if (!dayMap.has(dk)) dayMap.set(dk, []);
      }
    });

    const dayKeys = Array.from(dayMap.keys()).sort().reverse();
    const todayKey = M.toDateKey(new Date().toISOString());
    const moods = ["Great", "Good", "Neutral", "Tired", "Stressed", "Tilted"];

    return `
      <div class="card journal-bar">
        <div><strong>${dayKeys.length} day${dayKeys.length === 1 ? "" : "s"}</strong> <span class="muted">in view</span></div>
        <div class="journal-bar-right">
          <input type="date" id="j-new-date" class="f-input" value="${todayKey}" aria-label="Journal date" />
          <button type="button" class="btn btn-primary btn-sm" data-action="new-journal-day">+ Journal entry</button>
        </div>
      </div>

      ${!dayKeys.length ? `<div class="card" style="text-align:center;padding:36px;"><p class="muted">No trading days or journal entries in this range. Add trades or create a journal entry above.</p></div>` : ""}

      ${dayKeys.map((dk) => {
        const list = dayMap.get(dk) || [];
        const k = M.computeKPIs(list);
        const j = state.journals[dk] || { mood: "", prePlan: "", postReview: "", screenshots: [] };
        const totalQty = list.reduce((sum, t) => sum + t.qty, 0);
        const pfTxt = k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2);
        const planTxt = k.reviewedPlanCount ? `${k.followedCount}/${k.reviewedPlanCount} (${Math.round(k.disciplineRate)}%)` : "—";

        return `
          <article class="card day-card" id="day-${dk}" data-day-card="${dk}">
            <div class="day-head">
              <div class="day-head-left">
                <span class="day-date-title">${M.formatDatePretty(dk)}</span>
                <span class="day-pnl-big ${k.netPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(k.netPnl, s, { plus: true })}</span>
              </div>
              <select class="f-select" data-journal-field="mood" data-day="${dk}" aria-label="Mood for ${dk}">
                <option value="">Mood…</option>
                ${moods.map((m) => `<option value="${m}" ${j.mood === m ? "selected" : ""}>${m}</option>`).join("")}
              </select>
            </div>

            <div class="day-overview">
              <div class="day-spark">${C.renderSparkline(list)}</div>
              <div class="day-stats-grid">
                <div class="mini-stat"><div class="mini-stat-lbl">Total trades</div><div class="mini-stat-val">${k.count}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Winners / losers</div><div class="mini-stat-val"><span class="pos">${k.wins}</span> / <span class="neg">${k.losses}</span></div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Win %</div><div class="mini-stat-val">${k.winRate.toFixed(1)}%</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Profit factor</div><div class="mini-stat-val">${pfTxt}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Gross P&amp;L</div><div class="mini-stat-val ${k.grossPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(k.grossPnl, s)}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Commissions</div><div class="mini-stat-val neg">${M.formatMoney(-k.fees, s)}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Qty traded</div><div class="mini-stat-val">${totalQty}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Followed plan</div><div class="mini-stat-val">${planTxt}</div></div>
              </div>
            </div>

            ${list.length ? `
              <div class="tbl-wrap">
                <table class="tbl">
                  <thead>
                    <tr>
                      <th>Open</th><th>Symbol</th><th>Side</th><th class="num">Qty</th>
                      <th class="num">Move</th><th class="num">R</th><th class="num">Net P&amp;L</th>
                      <th>Setup</th><th>Plan</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list.map((t) => `
                      <tr class="clickable" data-open-trade="${esc(t.id)}">
                        <td class="muted">${M.formatTimeShort(t.entryTime)}</td>
                        <td>${assetTag(t.assetClass)} <strong>${esc(t.symbol)}</strong></td>
                        <td>${sideTag(t.side)}</td>
                        <td class="num">${t.qty}</td>
                        <td class="num ${t.points >= 0 ? "pos" : "neg"}">${t.points >= 0 ? "+" : ""}${t.points.toFixed(2)}</td>
                        <td class="num ${(t.rMultiple || 0) >= 0 ? "pos" : "neg"}">${M.formatR(t.rMultiple)}</td>
                        <td class="num ${t.netPnl >= 0 ? "pos" : "neg"}" style="font-weight:700;">${M.formatMoney(t.netPnl, s, { plus: true })}</td>
                        <td>${esc(pbMap.get(t.setupId) || "—")}</td>
                        <td>${t.followedPlan === true ? '<span class="pos">✓</span>' : t.followedPlan === false ? '<span class="neg">✗</span>' : '<span class="muted">—</span>'}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            ` : ""}

            <div>
              <div class="kpi-label" style="margin-bottom:8px;">Pre-market screenshots</div>
              <div class="shot-strip" data-shot-drop="journal:${dk}">
                ${(j.screenshots || []).map((imgId) => `
                  <div class="shot-thumb" data-lightbox-id="${esc(imgId)}">
                    <img data-img-id="${esc(imgId)}" alt="Pre-market chart" />
                    <button type="button" class="shot-del" data-del-shot="journal:${dk}:${esc(imgId)}" aria-label="Remove screenshot">&times;</button>
                  </div>
                `).join("")}
                <label class="shot-add-box">
                  <input type="file" accept="image/*" multiple hidden data-upload-shot="journal:${dk}" />
                  + Add screenshot
                </label>
              </div>
            </div>

            <div class="day-notes-grid">
              <label class="field">
                <span>Pre-market plan</span>
                <textarea data-journal-field="prePlan" data-day="${dk}" placeholder="Key levels, catalysts, bias, and A+ triggers…">${esc(j.prePlan || "")}</textarea>
              </label>
              <label class="field">
                <span>Post-session review</span>
                <textarea data-journal-field="postReview" data-day="${dk}" placeholder="What went well, what slipped, and one focus for tomorrow…">${esc(j.postReview || "")}</textarea>
              </label>
            </div>
          </article>
        `;
      }).join("")}
    `;
  }

  /* ========================================================================
     3. TRADE LOG (#trades)
     ======================================================================== */
  function renderTrades(ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const s = state.settings;
    const pbMap = new Map(state.playbooks.map((p) => [p.id, p.name]));

    let rows = [...filtered];
    if (ui.tradeFilter === "wins") rows = rows.filter((t) => t.netPnl > 0.005);
    else if (ui.tradeFilter === "losses") rows = rows.filter((t) => t.netPnl < -0.005);
    else if (ui.tradeFilter === "review") rows = rows.filter((t) => !t.setupId || t.followedPlan === null || !t.grade);
    else if (ui.tradeFilter === "broke") rows = rows.filter((t) => t.followedPlan === false);

    if (ui.tradeSearch) {
      const q = ui.tradeSearch.toLowerCase();
      rows = rows.filter((t) =>
        (t.symbol || "").toLowerCase().includes(q) ||
        (t.notes || "").toLowerCase().includes(q) ||
        (pbMap.get(t.setupId) || "").toLowerCase().includes(q) ||
        (t.mistakes || []).some((m) => m.toLowerCase().includes(q))
      );
    }

    // Sorting
    const { col, dir } = ui.tradeSort;
    const mul = dir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (col === "entryTime") return (new Date(a.entryTime) - new Date(b.entryTime)) * mul;
      if (col === "symbol") return a.symbol.localeCompare(b.symbol) * mul;
      if (col === "qty") return (a.qty - b.qty) * mul;
      if (col === "points") return (a.points - b.points) * mul;
      if (col === "rMultiple") return ((a.rMultiple || -999) - (b.rMultiple || -999)) * mul;
      if (col === "netPnl") return (a.netPnl - b.netPnl) * mul;
      if (col === "durationSec") return (a.durationSec - b.durationSec) * mul;
      return 0;
    });

    const k = M.computeKPIs(rows);
    const u = ui.units.tradeLog || "$";
    const arrow = (c) => (col === c ? (dir === "asc" ? " ↑" : " ↓") : "");

    return `
      <section class="g-kpi">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Net P&amp;L</span>${unitToggle("tradeLog", u)}</div>
          <div class="kpi-val ${(u === "R" ? k.netR : k.netPnl) >= 0 ? "pos" : "neg"}">${u === "R" ? M.formatR(k.netR) : M.formatMoney(k.netPnl, s)}</div>
        </div>
        <div class="kpi-card"><div class="kpi-label">Trades</div><div class="kpi-val">${k.count}</div></div>
        <div class="kpi-card"><div class="kpi-label">Win %</div><div class="kpi-val">${k.winRate.toFixed(1)}%</div></div>
        <div class="kpi-card"><div class="kpi-label">Profit factor</div><div class="kpi-val">${k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Avg R</div><div class="kpi-val ${k.avgR >= 0 ? "pos" : "neg"}">${M.formatR(k.avgR)}</div></div>
      </section>

      <div class="card">
        <div class="seg-bar" style="margin-bottom:14px;">
          <div class="seg-group">
            ${[
              ["all", "All"],
              ["wins", "Winners"],
              ["losses", "Losers"],
              ["review", "Needs review"],
              ["broke", "Broke plan"]
            ].map(([val, lbl]) => `<button type="button" class="seg-btn ${ui.tradeFilter === val ? "active" : ""}" data-trade-filter="${val}">${lbl}</button>`).join("")}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="search" id="trade-search" class="f-input" placeholder="Search symbol, setup, notes…" value="${esc(ui.tradeSearch || "")}" style="min-width:200px;" />
            <button type="button" class="btn btn-sm" data-action="export-csv">Export CSV</button>
          </div>
        </div>

        <div class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th class="sortable" data-sort="entryTime">Date / Open${arrow("entryTime")}</th>
                <th class="sortable" data-sort="symbol">Symbol${arrow("symbol")}</th>
                <th>Side</th>
                <th class="num sortable" data-sort="qty">Qty${arrow("qty")}</th>
                <th class="num">Entry</th>
                <th class="num">Exit</th>
                <th class="num sortable" data-sort="points">Move${arrow("points")}</th>
                <th class="num sortable" data-sort="rMultiple">R${arrow("rMultiple")}</th>
                <th class="num sortable" data-sort="netPnl">Net P&amp;L${arrow("netPnl")}</th>
                <th class="num sortable" data-sort="durationSec">Duration${arrow("durationSec")}</th>
                <th>Setup</th>
                <th>Mistakes</th>
                <th>Grade</th>
                <th>Plan</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((t) => `
                <tr class="clickable" data-open-trade="${esc(t.id)}">
                  <td class="muted">${M.formatDateShort(t.dateKey)} ${M.formatTimeShort(t.entryTime)}</td>
                  <td>${assetTag(t.assetClass)} <strong>${esc(t.symbol)}</strong></td>
                  <td>${sideTag(t.side)}</td>
                  <td class="num">${t.qty}</td>
                  <td class="num">${t.entryPrice.toFixed(2)}</td>
                  <td class="num">${t.exitPrice.toFixed(2)}</td>
                  <td class="num ${t.points >= 0 ? "pos" : "neg"}">${t.points >= 0 ? "+" : ""}${t.points.toFixed(2)}</td>
                  <td class="num ${(t.rMultiple || 0) >= 0 ? "pos" : "neg"}">${M.formatR(t.rMultiple)}</td>
                  <td class="num ${t.netPnl >= 0 ? "pos" : "neg"}" style="font-weight:700;">${M.formatMoney(t.netPnl, s, { plus: true })}</td>
                  <td class="num muted">${M.formatDuration(t.durationSec)}</td>
                  <td>${esc(pbMap.get(t.setupId) || "—")}</td>
                  <td>${(t.mistakes || []).length ? `<span class="tag tag-short">${esc(t.mistakes[0])}${t.mistakes.length > 1 ? ` +${t.mistakes.length - 1}` : ""}</span>` : "—"}</td>
                  <td>${t.grade ? `<span class="tag tag-grade">${esc(t.grade)}</span>` : "—"}</td>
                  <td>${t.followedPlan === true ? '<span class="pos">✓</span>' : t.followedPlan === false ? '<span class="neg">✗</span>' : '<span class="muted">—</span>'}</td>
                </tr>
              `).join("") : `<tr><td colspan="14" class="muted" style="text-align:center;padding:28px;">No trades match your current filter.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     4. REPORTS — 9 Sub-Tabs (#reports)
     ======================================================================== */
  function renderBreakdownTable(rows, settings) {
    const M = window.TJMetrics;
    return `
      <div class="tbl-wrap" style="margin-top:12px;">
        <table class="tbl">
          <thead>
            <tr>
              <th>Category</th>
              <th class="num">Trades</th>
              <th class="num">Win %</th>
              <th class="num">Net P&amp;L</th>
              <th class="num">Avg / trade</th>
              <th class="num">Profit factor</th>
              <th class="num">Avg R</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length ? rows.map((r) => `
              <tr>
                <td><strong>${esc(r.label)}</strong></td>
                <td class="num">${r.trades}</td>
                <td class="num">${r.winPct.toFixed(1)}%</td>
                <td class="num ${r.netPnl >= 0 ? "pos" : "neg"}" style="font-weight:700;">${M.formatMoney(r.netPnl, settings, { plus: true })}</td>
                <td class="num ${r.avgTrade >= 0 ? "pos" : "neg"}">${M.formatMoney(r.avgTrade, settings, { plus: true })}</td>
                <td class="num">${r.profitFactor === Infinity ? "∞" : r.profitFactor.toFixed(2)}</td>
                <td class="num ${r.avgR >= 0 ? "pos" : "neg"}">${M.formatR(r.avgR)}</td>
              </tr>
            `).join("") : `<tr><td colspan="7" class="muted" style="text-align:center;padding:20px;">No data in selected range.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  function getReportData(tab, ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const pbMap = new Map(state.playbooks.map((p) => [p.id, p.name]));

    if (tab === "setups") {
      return {
        primary: M.computeBreakdown(filtered, (t) => pbMap.get(t.setupId) || "No setup tagged").sort((a, b) => b.netPnl - a.netPnl)
      };
    }
    if (tab === "mistakes") {
      return {
        primary: M.computeBreakdown(filtered, (t) => (t.mistakes && t.mistakes.length ? t.mistakes : ["No mistakes"])).sort((a, b) => a.netPnl - b.netPnl),
        secondary: M.computeBreakdown(filtered, (t) => t.followedPlan === true ? "Followed plan" : t.followedPlan === false ? "Broke plan" : "Not reviewed")
      };
    }
    if (tab === "daytime") {
      const dowNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const byDow = M.computeBreakdown(filtered, (t) => dowNames[new Date(t.entryTime).getDay()]);
      byDow.sort((a, b) => dowNames.indexOf(a.label) - dowNames.indexOf(b.label));

      const winMins = ui.timeBucket || 30;
      const byTime = M.computeBreakdown(filtered, (t) => {
        const d = new Date(t.entryTime);
        const totalM = d.getHours() * 60 + d.getMinutes();
        const b = Math.floor(totalM / winMins) * winMins;
        const hh = String(Math.floor(b / 60)).padStart(2, "0");
        const mm = String(b % 60).padStart(2, "0");
        return `${hh}:${mm}`;
      });
      byTime.sort((a, b) => a.label.localeCompare(b.label));
      return { primary: byDow, secondary: byTime };
    }
    if (tab === "duration") {
      const order = ["< 1 min", "1–3 min", "3–5 min", "5–10 min", "10–20 min", "20–60 min", "1–4 hrs", "> 4 hrs"];
      const rows = M.computeBreakdown(filtered, (t) => {
        const m = t.durationSec / 60;
        if (m < 1) return "< 1 min";
        if (m < 3) return "1–3 min";
        if (m < 5) return "3–5 min";
        if (m < 10) return "5–10 min";
        if (m < 20) return "10–20 min";
        if (m < 60) return "20–60 min";
        if (m < 240) return "1–4 hrs";
        return "> 4 hrs";
      });
      rows.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
      return { primary: rows };
    }
    if (tab === "side") {
      return { primary: M.computeBreakdown(filtered, (t) => t.side) };
    }
    if (tab === "symbols") {
      const assetLabels = { futures: "Futures", stock: "Stocks & ETFs", option: "Options" };
      return {
        primary: M.computeBreakdown(filtered, (t) => t.rootSymbol || t.symbol).sort((a, b) => b.netPnl - a.netPnl),
        secondary: M.computeBreakdown(filtered, (t) => t.account || "Default").sort((a, b) => b.netPnl - a.netPnl),
        tertiary: M.computeBreakdown(filtered, (t) => assetLabels[t.assetClass] || t.assetClass)
      };
    }
    if (tab === "rmult") {
      const order = ["< -2R", "-2R to -1R", "-1R to 0R", "0R to 1R", "1R to 2R", "2R to 3R", "> 3R"];
      const rows = M.computeBreakdown(filtered.filter((t) => t.rMultiple !== null), (t) => {
        const r = t.rMultiple;
        if (r < -2) return "< -2R";
        if (r < -1) return "-2R to -1R";
        if (r < 0) return "-1R to 0R";
        if (r < 1) return "0R to 1R";
        if (r < 2) return "1R to 2R";
        if (r < 3) return "2R to 3R";
        return "> 3R";
      });
      rows.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
      return { primary: rows };
    }
    if (tab === "emotions") {
      return {
        primary: M.computeBreakdown(filtered, (t) => t.emotion || "Untagged").sort((a, b) => b.netPnl - a.netPnl)
      };
    }
    return {};
  }

  function renderReports(ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const s = state.settings;
    const tabs = [
      ["overview", "Overview"],
      ["setups", "Setups"],
      ["mistakes", "Mistakes"],
      ["daytime", "Day & time"],
      ["duration", "Duration"],
      ["side", "Long vs short"],
      ["symbols", "Symbols"],
      ["rmult", "R-multiples"],
      ["emotions", "Emotions"]
    ];
    const active = ui.reportTab || "overview";

    let body = "";
    if (active === "overview") {
      const ov = M.computeOverview32(filtered, s);
      body = `
        <div class="g-2col">
          <div class="card">
            <div class="card-head"><h2 class="card-title">Cumulative P&amp;L by trade</h2></div>
            <div class="chart-box chart-box-tall"><canvas id="rep-ch-1"></canvas></div>
          </div>
          <div class="card">
            <div class="card-head"><h2 class="card-title">Drawdown</h2></div>
            <div class="chart-box chart-box-tall"><canvas id="rep-ch-2"></canvas></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2 class="card-title">Statistics</h2><span class="muted">${filtered.length} trades</span></div>
          <div class="stats-2col">
            ${ov.stats.map(([lbl, val, cls]) => `<div class="stat-row"><span>${lbl}</span><strong class="${cls || ""}">${val}</strong></div>`).join("")}
          </div>
        </div>
      `;
    } else if (active === "daytime") {
      const data = getReportData("daytime", ctx);
      const bucket = ui.timeBucket || 30;
      body = `
        <div class="card">
          <div class="card-head"><h2 class="card-title">By day of week</h2></div>
          <div class="chart-box"><canvas id="rep-ch-1"></canvas></div>
          ${renderBreakdownTable(data.primary, s)}
        </div>
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">By entry time</h2>
            <div class="pill-toggle" data-time-bucket>
              ${[15, 30, 60].map((m) => `<button type="button" class="${bucket === m ? "active" : ""}" data-bucket="${m}">${m === 60 ? "1 hour" : `${m} min`}</button>`).join("")}
            </div>
          </div>
          <div class="chart-box"><canvas id="rep-ch-2"></canvas></div>
          ${renderBreakdownTable(data.secondary, s)}
        </div>
      `;
    } else if (active === "mistakes") {
      const data = getReportData("mistakes", ctx);
      body = `
        <div class="card">
          <div class="card-head"><h2 class="card-title">Performance by mistake</h2></div>
          <div class="chart-box"><canvas id="rep-ch-1"></canvas></div>
          ${renderBreakdownTable(data.primary, s)}
        </div>
        <div class="card">
          <div class="card-head"><h2 class="card-title">Followed plan vs broke plan</h2></div>
          <div class="chart-box"><canvas id="rep-ch-2"></canvas></div>
          ${renderBreakdownTable(data.secondary, s)}
        </div>
      `;
    } else if (active === "symbols") {
      const data = getReportData("symbols", ctx);
      body = `
        <div class="card">
          <div class="card-head"><h2 class="card-title">By asset class</h2></div>
          ${renderBreakdownTable(data.tertiary, s)}
        </div>
        <div class="card">
          <div class="card-head"><h2 class="card-title">By instrument</h2></div>
          <div class="chart-box"><canvas id="rep-ch-1"></canvas></div>
          ${renderBreakdownTable(data.primary, s)}
        </div>
        <div class="card">
          <div class="card-head"><h2 class="card-title">By account</h2></div>
          <div class="chart-box"><canvas id="rep-ch-2"></canvas></div>
          ${renderBreakdownTable(data.secondary, s)}
        </div>
      `;
    } else {
      const titles = {
        setups: "Performance by setup",
        duration: "By hold time",
        side: "Long vs short",
        rmult: "Distribution by R-multiple",
        emotions: "By emotion at entry"
      };
      const data = getReportData(active, ctx);
      body = `
        <div class="card">
          <div class="card-head"><h2 class="card-title">${titles[active]}</h2></div>
          <div class="chart-box chart-box-tall"><canvas id="rep-ch-1"></canvas></div>
          ${renderBreakdownTable(data.primary, s)}
        </div>
      `;
    }

    return `
      <div class="report-tabs">
        ${tabs.map(([k, lbl]) => `<button type="button" class="report-tab ${active === k ? "active" : ""}" data-report-tab="${k}">${lbl}</button>`).join("")}
      </div>
      ${body}
    `;
  }

  function mountReportCharts(ctx) {
    const { state, filtered, ui } = ctx;
    const M = window.TJMetrics;
    const C = window.TJCharts;
    const s = state.settings;
    const active = ui.reportTab || "overview";
    const fmt = (v) => M.formatMoney(v, s, { decimals: 0 });

    if (active === "overview") {
      const ov = M.computeOverview32(filtered, s);
      C.drawAreaLine(document.getElementById("rep-ch-1"), ov.byTradeCum, { formatVal: fmt });
      C.drawAreaLine(document.getElementById("rep-ch-2"), ov.byTradeDD, { formatVal: fmt, drawdown: true });
      return;
    }

    const data = getReportData(active, ctx);
    const toBars = (rows) =>
      (rows || []).map((r) => ({
        label: r.label,
        value: active === "rmult" ? r.trades : r.netPnl,
        sub: `${r.trades} trades · ${r.winPct.toFixed(0)}% win`
      }));

    if (data.primary) {
      C.drawBar(document.getElementById("rep-ch-1"), toBars(data.primary), {
        formatVal: active === "rmult" ? (v) => `${Math.round(v)} tr` : fmt
      });
    }
    if (data.secondary) {
      C.drawBar(document.getElementById("rep-ch-2"), toBars(data.secondary), { formatVal: fmt });
    }
  }

  /* ========================================================================
     5. PLAYBOOK (#playbook)
     ======================================================================== */
  function renderPlaybook(ctx) {
    const { state, allEnriched } = ctx;
    const M = window.TJMetrics;
    const s = state.settings;

    return `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <strong>${state.playbooks.length} setups</strong>
          <span class="muted"> — define your rules and track all-time edge per strategy.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="new-setup">+ New setup</button>
      </div>

      <section class="playbook-grid">
        ${state.playbooks.map((pb) => {
          const list = allEnriched.filter((t) => t.setupId === pb.id);
          const k = M.computeKPIs(list);
          return `
            <article class="card" data-pb-card="${esc(pb.id)}">
              <div class="card-head" style="align-items:flex-start;">
                <div>
                  <h2 class="card-title" style="font-size:16px;">${esc(pb.name)}</h2>
                  <p class="muted" style="margin:4px 0 0;font-size:12.5px;">${esc(pb.description || "No description yet.")}</p>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                  <button type="button" class="btn btn-xs" data-pb-edit="${esc(pb.id)}">Edit</button>
                  <button type="button" class="btn btn-xs" data-pb-dup="${esc(pb.id)}">Duplicate</button>
                  <button type="button" class="btn btn-xs" data-pb-view="${esc(pb.id)}">View trades</button>
                  <button type="button" class="btn btn-xs btn-danger" data-pb-del="${esc(pb.id)}">Delete</button>
                </div>
              </div>

              <div class="setup-stats-6">
                <div class="mini-stat"><div class="mini-stat-lbl">Net R</div><div class="mini-stat-val ${k.netR >= 0 ? "pos" : "neg"}">${M.formatR(k.netR)}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Trades</div><div class="mini-stat-val">${k.count}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Win %</div><div class="mini-stat-val">${k.winRate.toFixed(0)}%</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">PF</div><div class="mini-stat-val">${k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2)}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">Expect.</div><div class="mini-stat-val ${k.expectancy >= 0 ? "pos" : "neg"}">${M.formatMoney(k.expectancy, s, { decimals: 0 })}</div></div>
                <div class="mini-stat"><div class="mini-stat-lbl">W / L</div><div class="mini-stat-val">${k.avgWinLoss.toFixed(2)}</div></div>
              </div>

              <div style="font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);margin-top:8px;">RULES</div>
              <div class="rules-list">
                ${(pb.rules || []).map((rule, idx) => `
                  <div class="rule-item">
                    <input type="text" value="${esc(rule)}" data-pb-rule-edit="${esc(pb.id)}" data-rule-idx="${idx}" />
                    <button type="button" class="btn btn-xs" data-pb-rule-move="${esc(pb.id)}:${idx}:-1" title="Move up">&uarr;</button>
                    <button type="button" class="btn btn-xs" data-pb-rule-move="${esc(pb.id)}:${idx}:1" title="Move down">&darr;</button>
                    <button type="button" class="btn btn-xs" data-pb-rule-del="${esc(pb.id)}:${idx}" title="Delete rule">&times;</button>
                  </div>
                `).join("")}
                <input type="text" class="f-input" style="width:100%;margin-top:4px;" placeholder="+ Add a rule and press Enter" data-pb-rule-add="${esc(pb.id)}" />
              </div>
            </article>
          `;
        }).join("")}
      </section>
    `;
  }

  /* ========================================================================
     6. PROGRESS TRACKER (#progress)
     ======================================================================== */
  function renderProgress(ctx) {
    const { state, filtered, allEnriched } = ctx;
    const M = window.TJMetrics;
    const s = state.settings;

    const k = M.computeKPIs(filtered);
    const followedTrades = filtered.filter((t) => t.followedPlan === true);
    const brokeTrades = filtered.filter((t) => t.followedPlan === false);
    const unrevTrades = filtered.filter((t) => t.followedPlan === null);
    const followedPnl = followedTrades.reduce((sum, t) => sum + t.netPnl, 0);
    const brokePnl = brokeTrades.reduce((sum, t) => sum + t.netPnl, 0);

    const hm = M.computeDisciplineHeatmap26(allEnriched);
    const dows = ["Mon", "Tue", "Wed", "Thu", "Fri"];

    return `
      <section class="g-kpi">
        <div class="kpi-card">
          <div class="kpi-label">Followed plan</div>
          <div class="kpi-val">${k.reviewedPlanCount ? k.disciplineRate.toFixed(1) + "%" : "—"}</div>
          <div class="kpi-sub">${k.followedCount} of ${k.reviewedPlanCount} reviewed</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Clean-day streak</div>
          <div class="kpi-val pos">${hm.streak}</div>
          <div class="kpi-sub">Consecutive disciplined days</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Net P&amp;L — followed plan</div>
          <div class="kpi-val ${followedPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(followedPnl, s, { plus: true })}</div>
          <div class="kpi-sub">${followedTrades.length} trades</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Net P&amp;L — broke plan</div>
          <div class="kpi-val ${brokePnl >= 0 ? "pos" : "neg"}">${M.formatMoney(brokePnl, s, { plus: true })}</div>
          <div class="kpi-sub">${brokeTrades.length} trades</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Not reviewed yet</div>
          <div class="kpi-val">${unrevTrades.length}</div>
          <div class="kpi-sub">${unrevTrades.length ? `<a href="#trades" data-action="review-unreviewed">Review them &rarr;</a>` : "All caught up!"}</div>
        </div>
      </section>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Discipline heatmap — last 26 weeks</h2>
          <span class="muted" style="font-size:12px;">Click any trading day to open Daily Journal</span>
        </div>
        <div class="heatmap-wrap">
          <div class="heatmap-grid">
            ${dows.map((d, rIdx) => {
              const cells = hm.rows[rIdx].map((c) => {
                const cls = c.status === "none" ? "hm-cell" : `hm-cell clickable hm-${c.status}`;
                const tip = c.count
                  ? `${c.dateKey}: ${c.count} trade(s), ${c.followed}/${c.reviewed} followed, ${M.formatMoney(c.netPnl, s, { plus: true })}`
                  : `${c.dateKey}: No trades`;
                return `<div class="${cls}" title="${esc(tip)}" ${c.count ? `data-jump-day="${c.dateKey}"` : ""}></div>`;
              }).join("");
              return `<div class="hm-dow">${d}</div>${cells}`;
            }).join("")}
          </div>
        </div>
        <div class="hm-legend">
          <span class="hm-legend-item"><span class="hm-swatch" style="background:var(--win-strong);"></span>All followed</span>
          <span class="hm-legend-item"><span class="hm-swatch" style="background:#eab308;"></span>Mostly followed</span>
          <span class="hm-legend-item"><span class="hm-swatch" style="background:var(--loss-strong);"></span>Mostly broke</span>
          <span class="hm-legend-item"><span class="hm-swatch" style="background:#94a3b8;"></span>Not reviewed</span>
          <span class="hm-legend-item"><span class="hm-swatch" style="background:var(--border-2);"></span>No trades</span>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Cumulative P&amp;L: followed plan vs all trades</h2>
        </div>
        <div class="chart-box chart-box-tall"><canvas id="ch-prog-dual"></canvas></div>
      </div>
    `;
  }

  function mountProgressCharts(ctx) {
    const { state, filtered } = ctx;
    const M = window.TJMetrics;
    const C = window.TJCharts;
    const sorted = [...filtered].sort((a, b) => new Date(a.entryTime) - new Date(b.entryTime));
    let cumAll = 0, cumFol = 0;
    const labels = [], serFol = [], serAll = [];
    sorted.forEach((t, i) => {
      cumAll += t.netPnl;
      if (t.followedPlan === true) cumFol += t.netPnl;
      labels.push(`#${i + 1}`);
      serAll.push(cumAll);
      serFol.push(cumFol);
    });
    C.drawDualLine(document.getElementById("ch-prog-dual"), labels, serFol, serAll, {
      labelA: "Followed plan",
      labelB: "All trades",
      formatVal: (v) => M.formatMoney(v, state.settings, { decimals: 0 })
    });
  }

  /* ========================================================================
     7. NOTEBOOK (#notebook)
     ======================================================================== */
  function renderNotebook(ctx) {
    const { state, ui } = ctx;
    const notes = [...state.notes].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    const active = notes.find((n) => n.id === ui.activeNoteId) || notes[0] || null;
    if (active) ui.activeNoteId = active.id;

    return `
      <div class="notebook-layout">
        <div class="card" style="display:flex;flex-direction:column;">
          <button type="button" class="btn btn-primary btn-sm" style="width:100%;" data-action="new-note">+ New note</button>
          <div class="note-list">
            ${notes.length ? notes.map((n) => `
              <button type="button" class="note-item ${active && active.id === n.id ? "active" : ""}" data-select-note="${esc(n.id)}">
                <div class="note-item-title">${esc(n.title || "Untitled note")}</div>
                <div class="note-item-date">${new Date(n.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>
              </button>
            `).join("") : `<p class="muted" style="font-size:12.5px;text-align:center;margin-top:18px;">No notes yet.</p>`}
          </div>
        </div>

        <div class="card">
          ${active ? `
            <input type="text" id="note-title" class="note-title-input" value="${esc(active.title)}" placeholder="Note title…" data-note-id="${esc(active.id)}" />
            <textarea id="note-body" class="note-body-input" placeholder="Write market observations, weekly reviews, psychology takeaways…" data-note-id="${esc(active.id)}">${esc(active.body || "")}</textarea>
            <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border-2);padding-top:10px;margin-top:8px;">
              <span class="muted" id="note-save-status" style="font-size:12px;">Saved automatically</span>
              <button type="button" class="btn btn-xs btn-danger" data-del-note="${esc(active.id)}">Delete note</button>
            </div>
          ` : `<div style="text-align:center;padding:80px 20px;" class="muted">Create a note to get started.</div>`}
        </div>
      </div>
    `;
  }

  /* ========================================================================
     8. READING LIST (#reading)
     ======================================================================== */
  function renderReading(ctx) {
    const { state } = ctx;
    const prog = state.readingProgress || {};
    const sections = window.TJSample.READING_LIST;
    const readCount = Object.values(prog).filter(Boolean).length;
    const totalBooks = sections.reduce((sum, sec) => sum + sec.books.length, 0) + (state.customBooks || []).length;

    return `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <strong>Trading Reading List</strong>
          <span class="muted"> — ${readCount} of ${totalBooks} completed</span>
        </div>
        <form id="custom-book-form" style="display:flex;gap:6px;flex-wrap:wrap;">
          <input type="text" id="cb-title" class="f-input" placeholder="Add a book title…" required style="width:190px;" />
          <input type="text" id="cb-author" class="f-input" placeholder="Author" style="width:140px;" />
          <button type="submit" class="btn btn-sm">+ Add book</button>
        </form>
      </div>

      ${sections.map((sec) => `
        <section class="reading-section">
          <h2>${esc(sec.section)}</h2>
          <div class="book-grid">
            ${sec.books.map((b) => {
              const done = !!prog[b.id];
              return `
                <article class="card book-card">
                  <div class="book-cover" style="background:${b.coverBg};">
                    <div class="book-cover-title">${esc(b.title)}</div>
                    <div class="book-cover-author">${esc(b.author)}</div>
                  </div>
                  <div class="book-info">
                    <h3>${esc(b.title)}</h3>
                    <div class="book-author">${esc(b.author)}</div>
                    <p class="book-blurb">${esc(b.blurb)}</p>
                    <div class="book-actions">
                      <button type="button" class="btn btn-xs ${done ? "btn-primary" : ""}" data-toggle-book="${esc(b.id)}">${done ? "✓ Finished" : "Mark read"}</button>
                      <a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600;">View on Amazon &nearr;</a>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        </section>
      `).join("")}

      ${(state.customBooks || []).length ? `
        <section class="reading-section">
          <h2>My custom books</h2>
          <div class="book-grid">
            ${state.customBooks.map((b) => {
              const done = !!prog[b.id];
              return `
                <article class="card book-card">
                  <div class="book-cover" style="background:linear-gradient(145deg,#312e81,#6d5dfc);">
                    <div class="book-cover-title">${esc(b.title)}</div>
                    <div class="book-cover-author">${esc(b.author || "")}</div>
                  </div>
                  <div class="book-info">
                    <h3>${esc(b.title)}</h3>
                    <div class="book-author">${esc(b.author || "Personal pick")}</div>
                    <div class="book-actions" style="margin-top:12px;">
                      <button type="button" class="btn btn-xs ${done ? "btn-primary" : ""}" data-toggle-book="${esc(b.id)}">${done ? "✓ Finished" : "Mark read"}</button>
                      <button type="button" class="btn btn-xs btn-danger" data-del-book="${esc(b.id)}">Remove</button>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        </section>
      ` : ""}
    `;
  }

  /* ========================================================================
     9. SETTINGS (#config)
     ======================================================================== */
  function renderConfig(ctx) {
    const { state } = ctx;
    const s = state.settings;
    const syncCfg = window.TJStorage.loadSyncConfig();
    const instEntries = Object.entries(s.instruments || {});
    const execCount = state.trades.reduce((sum, t) => sum + ((t.executions && t.executions.length) || 2), 0);
    const dayCount = new Set(state.trades.map((t) => window.TJMetrics.toDateKey(t.entryTime))).size;
    const folderImgs = Object.values(state.folders || {}).reduce((sum, arr) => sum + arr.length, 0);

    return `
      <!-- Instruments & Risk -->
      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Commissions, multipliers &amp; risk by instrument</h2>
            <p class="muted" style="margin:3px 0 0;font-size:12.5px;">Used automatically when importing or logging trades without explicit commission or risk. Options default to 100× multiplier; Stocks default to 1×.</p>
          </div>
        </div>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Asset class</th>
                <th>Commission $ (round-turn)</th>
                <th>Default risk (pts / $)</th>
                <th>$ per point / multiplier</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${instEntries.map(([sym, cfg]) => `
                <tr>
                  <td><strong>${esc(sym)}</strong></td>
                  <td>
                    <select class="f-select" style="height:30px;" data-inst="${esc(sym)}" data-inst-field="assetClass">
                      <option value="futures" ${cfg.assetClass === "futures" ? "selected" : ""}>Futures</option>
                      <option value="stock" ${cfg.assetClass === "stock" ? "selected" : ""}>Stock / ETF</option>
                      <option value="option" ${cfg.assetClass === "option" ? "selected" : ""}>Option</option>
                    </select>
                  </td>
                  <td><input type="number" step="0.01" class="f-input" style="height:30px;width:110px;" value="${cfg.commission}" data-inst="${esc(sym)}" data-inst-field="commission" /></td>
                  <td><input type="number" step="0.05" class="f-input" style="height:30px;width:110px;" value="${cfg.defaultRisk}" data-inst="${esc(sym)}" data-inst-field="defaultRisk" /></td>
                  <td><input type="number" step="0.5" class="f-input" style="height:30px;width:110px;" value="${cfg.pointValue}" data-inst="${esc(sym)}" data-inst-field="pointValue" /></td>
                  <td><button type="button" class="btn btn-xs" data-del-inst="${esc(sym)}">&times;</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>

        <form id="add-inst-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center;">
          <input type="text" id="ni-sym" class="f-input" placeholder="Symbol (e.g. SPY, NQ)" style="width:150px;" required />
          <select id="ni-asset" class="f-select">
            <option value="futures">Futures</option>
            <option value="stock">Stock / ETF</option>
            <option value="option">Option</option>
          </select>
          <input type="number" step="0.01" id="ni-comm" class="f-input" placeholder="Comm $" style="width:95px;" value="0" />
          <input type="number" step="0.05" id="ni-risk" class="f-input" placeholder="Risk" style="width:95px;" value="2" />
          <input type="number" step="0.5" id="ni-pv" class="f-input" placeholder="$/pt" style="width:95px;" value="1" />
          <button type="submit" class="btn btn-sm">+ Add instrument</button>
        </form>

        <div class="form-grid-2" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-2);">
          <label class="field">
            <span>Fallback commission $</span>
            <input type="number" step="0.01" id="cfg-fb-comm" value="${s.fallbackCommission}" />
          </label>
          <label class="field">
            <span>Fallback default risk</span>
            <input type="number" step="0.1" id="cfg-fb-risk" value="${s.fallbackRisk}" />
          </label>
        </div>
      </div>

      <!-- Currency & Tags -->
      <div class="g-2col">
        <div class="card">
          <div class="card-head"><h2 class="card-title">Currency</h2></div>
          <label class="field">
            <span>Account currency</span>
            <select id="cfg-currency">
              ${window.TJStorage.CURRENCIES.map((c) => `<option value="${c.code}" ${s.currency === c.code ? "selected" : ""}>${c.label}</option>`).join("")}
            </select>
          </label>
          <label class="field ${s.currency === "OTHER" ? "" : "hidden"}" id="cfg-custom-cur-wrap" style="margin-top:10px;">
            <span>Custom currency symbol</span>
            <input type="text" id="cfg-custom-cur" value="${esc(s.customCurrencySymbol || "$")}" maxlength="6" />
          </label>
        </div>

        <div class="card">
          <div class="card-head"><h2 class="card-title">Install as App (PWA)</h2></div>
          <p class="muted" style="margin:0;font-size:13px;line-height:1.55;">
            <strong>iPad / iPhone (Safari):</strong> Tap <strong>Share &rarr; Add to Home Screen</strong> to launch full-screen offline.<br/>
            <strong>Desktop (Chrome / Edge):</strong> Click the install icon in the address bar.<br/>
            All data is cached offline automatically via the Service Worker.
          </p>
        </div>
      </div>

      <div class="g-2col">
        <div class="card">
          <div class="card-head"><h2 class="card-title">Mistake tags</h2><span class="muted" style="font-size:12px;">One per line</span></div>
          <label class="field">
            <textarea id="cfg-mistakes" rows="7">${esc((s.mistakeTags || []).join("\n"))}</textarea>
          </label>
        </div>
        <div class="card">
          <div class="card-head"><h2 class="card-title">Emotion tags</h2><span class="muted" style="font-size:12px;">One per line</span></div>
          <label class="field">
            <textarea id="cfg-emotions" rows="7">${esc((s.emotionTags || []).join("\n"))}</textarea>
          </label>
        </div>
      </div>

      <!-- Optional Google Sheet & Gmail Live Sync (WheelDesk-style) -->
      <div class="card" id="sync-section">
        <div class="card-head">
          <div>
            <h2 class="card-title">Google Sheet &amp; Gmail Auto-Sync</h2>
            <p class="muted" style="margin:3px 0 0;font-size:12.5px;">Sync trades, journals, playbooks, and auto-logged Gmail broker fills across iPad &amp; Desktop via Google Apps Script (<code>google-apps-script/Code.gs</code>). Leave blank to stay 100% browser-local.</p>
          </div>
        </div>
        <div class="form-grid-2">
          <label class="field">
            <span>Apps Script Web App URL (ends with /exec)</span>
            <input type="url" id="sync-url" value="${esc(syncCfg.url || "")}" placeholder="https://script.google.com/macros/s/…/exec" />
          </label>
          <label class="field">
            <span>Sync Passphrase (SYNC_TOKEN)</span>
            <input type="password" id="sync-token" value="${esc(syncCfg.token || "")}" placeholder="Your private passphrase" />
          </label>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center;">
          <button type="button" class="btn btn-primary btn-sm" data-action="sync-save-pull">Save &amp; Pull from Sheet</button>
          <button type="button" class="btn btn-sm" data-action="sync-gmail-now">Sync Gmail Now</button>
          <button type="button" class="btn btn-sm" data-action="sync-push">Push Local to Sheet</button>
          <button type="button" class="btn btn-sm" data-action="sync-disconnect">Disconnect</button>
          <span class="muted" style="font-size:12px;margin-left:auto;">
            ${syncCfg.lastSyncedAt ? `Last synced: ${new Date(syncCfg.lastSyncedAt).toLocaleString()}` : "Not connected"}
          </span>
        </div>
      </div>

      <!-- Your Data -->
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Your data</h2>
          <span class="muted" style="font-size:12.5px;">${execCount} executions · ${state.trades.length} trades · ${dayCount} days · ${folderImgs} folder images</span>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-sm" data-action="backup-json">Export backup (JSON)</button>
          <label class="btn btn-sm" style="cursor:pointer;">
            Restore backup
            <input type="file" id="restore-json-input" accept=".json,application/json" hidden />
          </label>
          <button type="button" class="btn btn-sm" data-action="export-csv">Export trades (CSV)</button>
          <button type="button" class="btn btn-sm" data-action="load-sample">Load sample data</button>
        </div>
        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-2);display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <input type="text" id="delete-confirm-input" class="f-input" placeholder='Type DELETE to wipe all local data' style="width:260px;" />
          <button type="button" class="btn btn-sm btn-danger" data-action="delete-all">Delete all data</button>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     10. SCREENSHOT FOLDERS (#wins-trades, #wins-entries, #losing-trades, #losing-entries)
     ======================================================================== */
  const FOLDER_META = {
    "wins-trades": { title: "Winning Trades", desc: "Archive clean winning trade charts to reinforce your A+ visual templates." },
    "wins-entries": { title: "Winning Entries", desc: "Save precision entry / footprint / tape screenshots from your best fills." },
    "losing-trades": { title: "Losing Trades", desc: "Review losing trade charts to separate good losses from avoidable mistakes." },
    "losing-entries": { title: "Losing Entries", desc: "Capture rushed or off-plan entries so you spot and stop them faster." }
  };

  function renderFolder(folderKey, ctx) {
    const { state, ui } = ctx;
    const meta = FOLDER_META[folderKey] || { title: "Folder", desc: "" };
    const sortDir = ui.folderSort || "newest";
    const items = [...((state.folders && state.folders[folderKey]) || [])];
    items.sort((a, b) => sortDir === "newest"
      ? new Date(b.createdAt) - new Date(a.createdAt)
      : new Date(a.createdAt) - new Date(b.createdAt));

    return `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <strong>${items.length} screenshot${items.length === 1 ? "" : "s"}</strong>
          <span class="muted"> — ${esc(meta.desc)} Paste with <code>Ctrl/Cmd+V</code> or drag images anywhere below.</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <select id="folder-sort" class="f-select">
            <option value="newest" ${sortDir === "newest" ? "selected" : ""}>Newest</option>
            <option value="oldest" ${sortDir === "oldest" ? "selected" : ""}>Oldest</option>
          </select>
          <label class="btn btn-primary btn-sm" style="cursor:pointer;">
            + Add images
            <input type="file" accept="image/*" multiple hidden data-folder-upload="${folderKey}" />
          </label>
        </div>
      </div>

      <div class="dropzone" id="folder-dropzone" data-folder-drop="${folderKey}" style="padding:18px;">
        <div class="dropzone-title">Drop chart screenshots here, paste from clipboard (Ctrl/Cmd+V), or drag onto any sidebar folder</div>
      </div>

      ${items.length ? `
        <div class="gallery-grid">
          ${items.map((it) => `
            <article class="gal-card">
              <div class="gal-img-wrap" data-lightbox-folder="${folderKey}" data-lightbox-id="${esc(it.imageId)}">
                <img data-img-id="${esc(it.imageId)}" alt="${esc(it.caption || meta.title)}" />
              </div>
              <div class="gal-meta">
                <input type="text" class="gal-cap" value="${esc(it.caption || "")}" placeholder="Add a caption…" data-folder-cap="${folderKey}:${esc(it.id)}" />
                <div class="gal-foot">
                  <span>${new Date(it.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
                  <button type="button" class="btn btn-xs btn-danger" data-folder-del="${folderKey}:${esc(it.id)}">Delete</button>
                </div>
              </div>
            </article>
          `).join("")}
        </div>
      ` : `<div class="card" style="text-align:center;padding:40px;"><p class="muted">No screenshots in <strong>${esc(meta.title)}</strong> yet.</p></div>`}
    `;
  }

  /* ========================================================================
     TRADE DETAILS SLIDE-OVER DRAWER
     ======================================================================== */
  function renderTradeDrawer(trade, state, navInfo) {
    const M = window.TJMetrics;
    const s = state.settings;
    const t = M.enrichTrade(trade, s);
    const pb = state.playbooks.find((p) => p.id === t.setupId) || null;
    const grades = ["A+", "A", "A-", "B+", "B", "B-", "C", "D"];

    return `
      <div class="drawer-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${sideTag(t.side)}
          ${assetTag(t.assetClass)}
          <strong style="font-size:16px;">${esc(t.symbol)}</strong>
          <span class="muted" style="font-size:12.5px;">${M.formatDatePretty(t.dateKey)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button type="button" class="btn btn-xs" id="dr-prev" ${navInfo.prevId ? `data-open-trade="${esc(navInfo.prevId)}"` : "disabled"} title="Previous trade">&lsaquo;</button>
          <button type="button" class="btn btn-xs" id="dr-next" ${navInfo.nextId ? `data-open-trade="${esc(navInfo.nextId)}"` : "disabled"} title="Next trade">&rsaquo;</button>
          <button type="button" class="icon-btn-plain" id="dr-close" aria-label="Close">&times;</button>
        </div>
      </div>

      <div class="drawer-hero">
        <div>
          <div class="kpi-label">Net P&amp;L</div>
          <div class="drawer-pnl ${t.netPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(t.netPnl, s, { plus: true })}</div>
        </div>
        <div style="text-align:right;">
          <div class="kpi-label">R-multiple</div>
          <div style="font-size:20px;font-weight:800;" class="${(t.rMultiple || 0) >= 0 ? "pos" : "neg"}">${M.formatR(t.rMultiple)}</div>
        </div>
      </div>

      <div class="drawer-metrics-9">
        <div class="mini-stat"><div class="mini-stat-lbl">${t.assetClass === "futures" ? "Points" : "Move"}</div><div class="mini-stat-val ${t.points >= 0 ? "pos" : "neg"}">${t.points >= 0 ? "+" : ""}${t.points.toFixed(2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">R-multiple</div><div class="mini-stat-val">${M.formatR(t.rMultiple)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">${t.assetClass === "stock" ? "Shares" : "Contracts"}</div><div class="mini-stat-val">${t.qty}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Avg entry</div><div class="mini-stat-val">${t.entryPrice.toFixed(2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Avg exit</div><div class="mini-stat-val">${t.exitPrice.toFixed(2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Duration</div><div class="mini-stat-val">${M.formatDuration(t.durationSec)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Gross P&amp;L</div><div class="mini-stat-val">${M.formatMoney(t.grossPnl, s)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Commission</div><div class="mini-stat-val neg">${M.formatMoney(-t.commission, s)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">Account</div><div class="mini-stat-val">${esc(t.account || "Main")}</div></div>
      </div>

      ${t.assetClass === "option" && (t.optionType || t.strike || t.expiration || t.optionStrategy) ? `
        <div class="mini-stat" style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;">
          ${t.optionType ? `<span><strong>Type:</strong> ${esc(t.optionType)}</span>` : ""}
          ${t.strike ? `<span><strong>Strike:</strong> ${esc(t.strike)}</span>` : ""}
          ${t.expiration ? `<span><strong>Exp:</strong> ${esc(t.expiration)}</span>` : ""}
          ${t.optionStrategy ? `<span><strong>Strategy:</strong> ${esc(t.optionStrategy)}</span>` : ""}
        </div>
      ` : ""}

      <label class="field">
        <span>Setup</span>
        <select id="dr-setup" data-dr-field="setupId">
          <option value="">No setup tagged</option>
          ${state.playbooks.map((p) => `<option value="${esc(p.id)}" ${t.setupId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
        </select>
      </label>

      ${pb && pb.rules && pb.rules.length ? `
        <div>
          <div class="kpi-label">Setup rules met</div>
          <div class="check-list">
            ${pb.rules.map((r, idx) => `
              <label class="check-item">
                <input type="checkbox" data-dr-rule="${idx}" ${(t.rulesMet || []).includes(idx) ? "checked" : ""} />
                <span>${esc(r)}</span>
              </label>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="form-grid-2">
        <div class="field">
          <span>Followed my plan?</span>
          <div class="plan-btns">
            <button type="button" class="plan-btn yes ${t.followedPlan === true ? "active" : ""}" data-dr-plan="true">Yes</button>
            <button type="button" class="plan-btn no ${t.followedPlan === false ? "active" : ""}" data-dr-plan="false">No</button>
          </div>
        </div>
        <label class="field">
          <span>Grade</span>
          <select id="dr-grade" data-dr-field="grade">
            <option value="">—</option>
            ${grades.map((g) => `<option value="${g}" ${t.grade === g ? "selected" : ""}>${g}</option>`).join("")}
          </select>
        </label>
      </div>

      <div>
        <div class="kpi-label" style="margin-bottom:6px;">Mistakes</div>
        <div class="chip-wrap">
          ${(s.mistakeTags || []).map((m) => `
            <button type="button" class="chip ${(t.mistakes || []).includes(m) ? "active" : ""}" data-dr-mistake="${esc(m)}">${esc(m)}</button>
          `).join("")}
        </div>
      </div>

      <div class="form-grid-2">
        <label class="field">
          <span>Emotion at entry</span>
          <select id="dr-emotion" data-dr-field="emotion">
            <option value="">—</option>
            ${(s.emotionTags || []).map((em) => `<option value="${esc(em)}" ${t.emotion === em ? "selected" : ""}>${esc(em)}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>Initial risk (${t.assetClass === "futures" ? "points" : t.assetClass === "option" ? "$ / contract" : "$ / share"})</span>
          <input type="number" step="0.05" id="dr-risk" data-dr-field="initialRisk" value="${t.initialRisk !== null && t.initialRisk !== undefined ? t.initialRisk : ""}" placeholder="${t.riskUnits || ""}" />
        </label>
      </div>

      <label class="field">
        <span>Notes</span>
        <textarea id="dr-notes" rows="4" data-dr-field="notes" placeholder="Execution review, market context, emotions…">${esc(t.notes || "")}</textarea>
      </label>

      <div>
        <div class="kpi-label" style="margin-bottom:8px;">Chart screenshots <span class="muted" style="font-weight:400;">(paste with Ctrl/Cmd+V or drop)</span></div>
        <div class="shot-strip" data-shot-drop="trade:${esc(t.id)}">
          ${(t.screenshots || []).map((imgId) => `
            <div class="shot-thumb" data-lightbox-id="${esc(imgId)}">
              <img data-img-id="${esc(imgId)}" alt="Trade chart" />
              <button type="button" class="shot-del" data-del-shot="trade:${esc(t.id)}:${esc(imgId)}" aria-label="Remove screenshot">&times;</button>
            </div>
          `).join("")}
          <label class="shot-add-box">
            <input type="file" accept="image/*" multiple hidden data-upload-shot="trade:${esc(t.id)}" />
            + Add chart
          </label>
        </div>
      </div>

      ${(t.executions && t.executions.length) ? `
        <div>
          <div class="kpi-label" style="margin-bottom:6px;">Executions</div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Time</th><th>Side</th><th class="num">Qty</th><th class="num">Price</th><th>Order #</th></tr></thead>
              <tbody>
                ${t.executions.map((ex) => `
                  <tr>
                    <td class="muted">${M.formatTimeShort(ex.time)}</td>
                    <td>${esc(ex.side)}</td>
                    <td class="num">${ex.qty}</td>
                    <td class="num">${Number(ex.price).toFixed(2)}</td>
                    <td class="muted">${esc(ex.orderId || "—")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      <div style="border-top:1px solid var(--border-2);padding-top:14px;display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-sm btn-danger" data-delete-trade="${esc(t.id)}">Delete trade</button>
      </div>
    `;
  }

  window.TJViews = {
    FOLDER_META,
    renderDashboard,
    mountDashboardCharts,
    renderJournal,
    renderTrades,
    renderReports,
    mountReportCharts,
    renderPlaybook,
    renderProgress,
    mountProgressCharts,
    renderNotebook,
    renderReading,
    renderConfig,
    renderFolder,
    renderTradeDrawer
  };
})();
