/* ==========================================================================
   app.js — Router, Event Delegation, Modals, Drawer, Lightbox, PWA & Sync
   ========================================================================== */
(function () {
  const ROUTE_TITLES = {
    dashboard: "Dashboard",
    journal: "Daily Journal",
    trades: "Trade Log",
    reports: "Reports",
    playbook: "Playbook",
    progress: "Progress Tracker",
    notebook: "Notebook",
    reading: "Reading List",
    config: "Settings",
    "wins-trades": "Winning Trades",
    "wins-entries": "Winning Entries",
    "losing-trades": "Losing Trades",
    "losing-entries": "Losing Entries"
  };

  const FILTER_ROUTES = new Set(["dashboard", "journal", "trades", "reports", "progress"]);
  const FOLDER_ROUTES = new Set(["wins-trades", "wins-entries", "losing-trades", "losing-entries"]);

  let state = window.TJStorage.loadState();

  const now = new Date();
  const ui = {
    route: "dashboard",
    filters: { range: "month", from: "", to: "", account: "", asset: "", symbol: "", setup: "" },
    units: { kpiNet: "$", cum: "$", daily: "$", recent: "$", cal: "$", tradeLog: "$" },
    calYear: now.getFullYear(),
    calMonth: now.getMonth(),
    tradeFilter: "all",
    tradeSearch: "",
    tradeSort: { col: "entryTime", dir: "desc" },
    reportTab: "overview",
    timeBucket: 30,
    activeNoteId: null,
    folderSort: "newest",
    drawerTradeId: null,
    manualAsset: "futures",
    pendingImport: null,
    pendingMapper: null,
    modalSetupRules: [],
    lightbox: { list: [], index: 0 }
  };

  /* ---------- Utilities ---------- */
  function toast(msg) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function downloadFile(filename, text, mime = "text/plain") {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function persist(opts) {
    window.TJStorage.saveState(state, opts);
  }

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    const ico = document.getElementById("theme-icon");
    if (ico) ico.innerHTML = isDark ? "&#9728;" : "&#9790;";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0f0f1a" : "#15152a");
  }

  function getEnrichedContext() {
    const M = window.TJMetrics;
    const allEnriched = state.trades.map((t) => M.enrichTrade(t, state.settings));
    const filtered = M.filterTrades(allEnriched, ui.filters);
    return { state, allEnriched, filtered, filters: ui.filters, ui };
  }

  function syncFilterOptions() {
    const M = window.TJMetrics;
    const allEnriched = state.trades.map((t) => M.enrichTrade(t, state.settings));
    const accounts = Array.from(new Set(allEnriched.map((t) => t.account || "Default"))).sort();
    const symbols = Array.from(new Set(allEnriched.map((t) => t.rootSymbol).filter(Boolean))).sort();

    const acctEl = document.getElementById("f-account");
    const symEl = document.getElementById("f-symbol");
    const setEl = document.getElementById("f-setup");

    if (acctEl) {
      acctEl.innerHTML = `<option value="">All accounts</option>` +
        accounts.map((a) => `<option value="${a}" ${ui.filters.account === a ? "selected" : ""}>${a}</option>`).join("");
    }
    if (symEl) {
      symEl.innerHTML = `<option value="">All symbols</option>` +
        symbols.map((s) => `<option value="${s}" ${ui.filters.symbol === s ? "selected" : ""}>${s}</option>`).join("");
    }
    if (setEl) {
      setEl.innerHTML = `<option value="">All setups</option>` +
        state.playbooks.map((p) => `<option value="${p.id}" ${ui.filters.setup === p.id ? "selected" : ""}>${p.name}</option>`).join("") +
        `<option value="__none__" ${ui.filters.setup === "__none__" ? "selected" : ""}>No setup tagged</option>`;
    }

    const rangeEl = document.getElementById("f-range");
    if (rangeEl) rangeEl.value = ui.filters.range;
    const customWrap = document.getElementById("f-custom-dates");
    if (customWrap) customWrap.classList.toggle("hidden", ui.filters.range !== "custom");
  }

  function updateFolderBadges() {
    FOLDER_ROUTES.forEach((fk) => {
      const badge = document.getElementById(`badge-${fk}`);
      if (badge) badge.textContent = String((state.folders && state.folders[fk] && state.folders[fk].length) || 0);
    });
  }

  function updateSampleBanner() {
    const banner = document.getElementById("sample-banner");
    if (!banner) return;
    const hasSample = state.hasSampleData || state.trades.some((t) => t.isSample);
    banner.classList.toggle("hidden", !hasSample);
  }

  function updateSyncPill() {
    const cfg = window.TJStorage.loadSyncConfig();
    const dot = document.getElementById("sheet-dot");
    const txt = document.getElementById("sheet-pill-text");
    if (!dot || !txt) return;
    if (!cfg.url || !cfg.token) {
      dot.className = "status-dot muted";
      txt.textContent = "Sync: Local Only";
    } else if (cfg.pendingSync) {
      dot.className = "status-dot warn";
      txt.textContent = navigator.onLine ? "Syncing…" : "Pending sync (offline)";
    } else {
      dot.className = "status-dot ok";
      txt.textContent = "Sheet Synced ✓";
    }
  }

  async function hydrateImages(rootEl) {
    const imgs = (rootEl || document).querySelectorAll("img[data-img-id]");
    for (const img of imgs) {
      const id = img.getAttribute("data-img-id");
      if (!id) continue;
      const url = await window.TJStorage.getImage(id);
      if (url) img.src = url;
    }
  }

  /* ---------- Render Current Route ---------- */
  function render(opts = {}) {
    const hash = (location.hash || "#dashboard").replace(/^#/, "").split("?")[0];
    ui.route = ROUTE_TITLES[hash] ? hash : "dashboard";

    // Sidebar active state
    document.querySelectorAll(".nav-link").forEach((a) => {
      a.classList.toggle("active", a.dataset.route === ui.route);
    });

    // Title & filter visibility
    const titleEl = document.getElementById("page-title");
    if (titleEl) titleEl.textContent = ROUTE_TITLES[ui.route];
    const filterBar = document.getElementById("global-filters");
    if (filterBar) filterBar.classList.toggle("hidden", !FILTER_ROUTES.has(ui.route));

    syncFilterOptions();
    updateFolderBadges();
    updateSampleBanner();
    updateSyncPill();

    const ctx = getEnrichedContext();
    const root = document.getElementById("content");
    const V = window.TJViews;

    if (ui.route === "dashboard") root.innerHTML = V.renderDashboard(ctx);
    else if (ui.route === "journal") root.innerHTML = V.renderJournal(ctx);
    else if (ui.route === "trades") root.innerHTML = V.renderTrades(ctx);
    else if (ui.route === "reports") root.innerHTML = V.renderReports(ctx);
    else if (ui.route === "playbook") root.innerHTML = V.renderPlaybook(ctx);
    else if (ui.route === "progress") root.innerHTML = V.renderProgress(ctx);
    else if (ui.route === "notebook") root.innerHTML = V.renderNotebook(ctx);
    else if (ui.route === "reading") root.innerHTML = V.renderReading(ctx);
    else if (ui.route === "config") root.innerHTML = V.renderConfig(ctx);
    else if (FOLDER_ROUTES.has(ui.route)) root.innerHTML = V.renderFolder(ui.route, ctx);

    // Mount charts after DOM layout
    requestAnimationFrame(() => {
      if (ui.route === "dashboard") V.mountDashboardCharts(ctx);
      else if (ui.route === "reports") V.mountReportCharts(ctx);
      else if (ui.route === "progress") V.mountProgressCharts(ctx);
      hydrateImages(root);
    });

    if (opts.scrollToId) {
      setTimeout(() => {
        const target = document.getElementById(opts.scrollToId);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }

    // Keep open drawer synchronized if open
    if (ui.drawerTradeId && !opts.skipDrawer) {
      openTradeDrawer(ui.drawerTradeId, { silent: true });
    }
  }

  /* ---------- Trade Details Drawer ---------- */
  function openTradeDrawer(tradeId, opts = {}) {
    const trade = state.trades.find((t) => t.id === tradeId);
    if (!trade) { closeTradeDrawer(); return; }
    ui.drawerTradeId = tradeId;

    // Prev / Next among currently filtered (or all) trades sorted newest first
    const ctx = getEnrichedContext();
    const list = (ctx.filtered.length ? ctx.filtered : ctx.allEnriched)
      .slice()
      .sort((a, b) => new Date(b.entryTime) - new Date(a.entryTime));
    const idx = list.findIndex((t) => t.id === tradeId);
    const navInfo = {
      prevId: idx > 0 ? list[idx - 1].id : null,
      nextId: idx >= 0 && idx < list.length - 1 ? list[idx + 1].id : null
    };

    const drawer = document.getElementById("trade-drawer");
    const backdrop = document.getElementById("drawer-backdrop");
    const inner = document.getElementById("drawer-content");
    inner.innerHTML = window.TJViews.renderTradeDrawer(trade, state, navInfo);
    drawer.classList.remove("hidden");
    backdrop.classList.remove("hidden");
    hydrateImages(inner);
  }

  function closeTradeDrawer() {
    ui.drawerTradeId = null;
    document.getElementById("trade-drawer").classList.add("hidden");
    document.getElementById("drawer-backdrop").classList.add("hidden");
  }

  /* ---------- Modals ---------- */
  function openAddModal(tab = "import") {
    document.getElementById("add-modal").classList.remove("hidden");
    switchAddTab(tab);
    renderBrokerGuide("rithmic");
    // Prefill manual entry timestamps to today
    const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    const et = new Date(nowLocal.getTime() - 15 * 60000).toISOString().slice(0, 19);
    const xt = nowLocal.toISOString().slice(0, 19);
    const etEl = document.getElementById("m-et");
    const xtEl = document.getElementById("m-xt");
    if (etEl && !etEl.value) etEl.value = et;
    if (xtEl && !xtEl.value) xtEl.value = xt;
    updateManualAssetUI();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  }

  function switchAddTab(tab) {
    document.querySelectorAll("[data-add-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.addTab === tab);
    });
    document.getElementById("add-tab-import").classList.toggle("hidden", tab !== "import");
    document.getElementById("add-tab-manual").classList.toggle("hidden", tab !== "manual");
  }

  function renderBrokerGuide(brokerKey) {
    document.querySelectorAll("#broker-guide-tabs .pill-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.broker === brokerKey);
    });
    const body = document.getElementById("broker-guide-body");
    if (body) body.innerHTML = window.TJImporters.BROKER_GUIDES[brokerKey] || "";
  }

  function updateManualAssetUI() {
    const asset = ui.manualAsset;
    document.querySelectorAll("#m-asset-seg .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.asset === asset);
    });
    document.getElementById("m-option-fields").classList.toggle("hidden", asset !== "option");
    document.getElementById("m-qty-label").textContent = asset === "stock" ? "Shares" : "Contracts";
    document.getElementById("m-sym-label").textContent = asset === "option" ? "Underlying / Option Symbol" : "Symbol";
    document.getElementById("m-sym").placeholder = asset === "futures" ? "ESZ6" : asset === "stock" ? "NVDA" : "SPY";
    document.getElementById("m-ep").placeholder = asset === "futures" ? "6025.50" : asset === "stock" ? "142.50" : "3.40";
    document.getElementById("m-xp").placeholder = asset === "futures" ? "6031.25" : asset === "stock" ? "145.80" : "4.85";
    document.getElementById("m-risk-label").textContent =
      asset === "futures" ? "Initial risk (points, optional)" :
      asset === "option" ? "Initial risk ($ / contract, optional)" :
      "Initial risk ($ / share, optional)";
    updateManualPreview();
  }

  function updateManualPreview() {
    const prev = document.getElementById("m-pnl-preview");
    const sym = document.getElementById("m-sym").value.trim().toUpperCase();
    const ep = parseFloat(document.getElementById("m-ep").value);
    const xp = parseFloat(document.getElementById("m-xp").value);
    const qty = parseFloat(document.getElementById("m-qty").value);
    if (!sym || isNaN(ep) || isNaN(xp) || isNaN(qty) || qty <= 0) {
      prev.classList.add("hidden");
      return;
    }
    const commRaw = document.getElementById("m-comm").value.trim();
    const riskRaw = document.getElementById("m-risk").value.trim();
    const enriched = window.TJMetrics.enrichTrade({
      assetClass: ui.manualAsset,
      symbol: sym,
      side: document.getElementById("m-side").value,
      qty,
      entryPrice: ep,
      exitPrice: xp,
      commission: commRaw !== "" ? parseFloat(commRaw) : null,
      initialRisk: riskRaw !== "" ? parseFloat(riskRaw) : null,
      entryTime: document.getElementById("m-et").value || new Date().toISOString(),
      exitTime: document.getElementById("m-xt").value || new Date().toISOString()
    }, state.settings);

    const M = window.TJMetrics;
    prev.classList.remove("hidden");
    prev.innerHTML = `
      <span>Preview (${enriched.pointValue}× multiplier · Fees ${M.formatMoney(enriched.commission, state.settings)})</span>
      <strong class="${enriched.netPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(enriched.netPnl, state.settings, { plus: true })} (${M.formatR(enriched.rMultiple)})</strong>
    `;
  }

  /* ---------- CSV Import Processing ---------- */
  function processCSVTexts(texts) {
    const acctOverride = document.getElementById("imp-account").value.trim();
    const defaultAsset = document.getElementById("imp-asset-default").value;
    const allFresh = [];
    let totalSkipped = 0;

    for (const txt of texts) {
      const res = window.TJImporters.parseTradesFromCSV(txt, state, { accountOverride: acctOverride, defaultAsset });
      if (res.error) { toast(res.error); return; }
      if (res.needsMapping) {
        ui.pendingMapper = { text: txt, headers: res.headers, sampleRow: res.sampleRow };
        renderColumnMapper(res.headers, res.sampleRow);
        return;
      }
      allFresh.push(...res.trades);
      totalSkipped += res.skipped;
    }

    document.getElementById("imp-mapper").classList.add("hidden");
    ui.pendingImport = allFresh;
    renderImportPreview(allFresh, totalSkipped);
  }

  function renderColumnMapper(headers, sampleRow) {
    const box = document.getElementById("imp-mapper");
    const opts = `<option value="-1">— Skip —</option>` +
      headers.map((h, i) => `<option value="${i}">${h}${sampleRow[i] ? ` (e.g. ${sampleRow[i].slice(0, 18)})` : ""}</option>`).join("");

    box.classList.remove("hidden");
    box.innerHTML = `
      <div style="font-weight:700;margin-bottom:6px;">Map CSV columns (saved for future imports)</div>
      <div class="form-grid-2" style="margin-bottom:10px;">
        <label class="field"><span>CSV format</span>
          <select id="map-mode">
            <option value="paired">Paired trades (Entry &amp; Exit per row)</option>
            <option value="executions">Individual fills / executions (FIFO paired)</option>
          </select>
        </label>
        <label class="field"><span>Symbol *</span><select id="map-symbol">${opts}</select></label>
        <label class="field"><span>Side (Long/Short or Buy/Sell)</span><select id="map-side">${opts}</select></label>
        <label class="field"><span>Quantity *</span><select id="map-qty">${opts}</select></label>
        <label class="field"><span>Entry / Fill Time *</span><select id="map-et">${opts}</select></label>
        <label class="field"><span>Entry / Fill Price *</span><select id="map-ep">${opts}</select></label>
        <label class="field" id="map-xt-wrap"><span>Exit Time</span><select id="map-xt">${opts}</select></label>
        <label class="field" id="map-xp-wrap"><span>Exit Price</span><select id="map-xp">${opts}</select></label>
        <label class="field"><span>Commission (optional)</span><select id="map-comm">${opts}</select></label>
        <label class="field"><span>Account (optional)</span><select id="map-acct">${opts}</select></label>
      </div>
      <div class="row-end">
        <button type="button" class="btn btn-primary btn-sm" id="btn-apply-map">Apply &amp; preview</button>
      </div>
    `;
  }

  function renderImportPreview(trades, skipped) {
    const box = document.getElementById("imp-preview");
    const M = window.TJMetrics;
    box.classList.remove("hidden");
    if (!trades.length) {
      box.innerHTML = `<div class="muted">No new trades found (${skipped} duplicate${skipped === 1 ? "" : "s"} skipped).</div>`;
      return;
    }
    const sample = trades.slice(0, 6).map((t) => M.enrichTrade(t, state.settings));
    const totalPnl = trades.reduce((sum, t) => sum + M.enrichTrade(t, state.settings).netPnl, 0);
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <strong>${trades.length} new trade${trades.length === 1 ? "" : "s"} ready</strong>
          ${skipped ? `<span class="muted"> (${skipped} duplicate${skipped === 1 ? "" : "s"} skipped)</span>` : ""}
          · Net P&amp;L <strong class="${totalPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(totalPnl, state.settings, { plus: true })}</strong>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-confirm-import">Import ${trades.length} trade${trades.length === 1 ? "" : "s"}</button>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Date</th><th>Symbol</th><th>Side</th><th class="num">Qty</th><th class="num">Entry</th><th class="num">Exit</th><th class="num">Net P&amp;L</th></tr></thead>
          <tbody>
            ${sample.map((t) => `
              <tr>
                <td class="muted">${M.formatDateShort(t.dateKey)}</td>
                <td><strong>${t.symbol}</strong></td>
                <td>${t.side}</td>
                <td class="num">${t.qty}</td>
                <td class="num">${t.entryPrice.toFixed(2)}</td>
                <td class="num">${t.exitPrice.toFixed(2)}</td>
                <td class="num ${t.netPnl >= 0 ? "pos" : "neg"}">${M.formatMoney(t.netPnl, state.settings, { plus: true })}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      ${trades.length > 6 ? `<div class="muted" style="font-size:12px;margin-top:6px;">Showing first 6 of ${trades.length} trades…</div>` : ""}
    `;
  }

  /* ---------- Playbook Setup Modal ---------- */
  function openSetupModal(pbId) {
    const existing = pbId ? state.playbooks.find((p) => p.id === pbId) : null;
    document.getElementById("setup-modal-title").textContent = existing ? "Edit setup" : "New setup";
    document.getElementById("s-id").value = existing ? existing.id : "";
    document.getElementById("s-name").value = existing ? existing.name : "";
    document.getElementById("s-desc").value = existing ? (existing.description || "") : "";
    ui.modalSetupRules = existing ? [...(existing.rules || [])] : [];
    renderModalSetupRules();
    document.getElementById("setup-modal").classList.remove("hidden");
  }

  function renderModalSetupRules() {
    const list = document.getElementById("s-rules-list");
    list.innerHTML = ui.modalSetupRules.map((r, i) => `
      <div class="rule-item" style="margin-bottom:6px;">
        <input type="text" value="${r.replace(/"/g, "&quot;")}" data-modal-rule-idx="${i}" />
        <button type="button" class="btn btn-xs" data-modal-rule-del="${i}">&times;</button>
      </div>
    `).join("");
  }

  /* ---------- Screenshots & Folders Helpers ---------- */
  async function addFilesToTarget(target, files) {
    const imgs = Array.from(files || []).filter((f) => f.type && f.type.startsWith("image/"));
    if (!imgs.length) return;
    for (const file of imgs) {
      const dataUrl = await window.TJStorage.fileToDataUrl(file);
      const imageId = await window.TJStorage.saveImage(dataUrl);
      if (target.startsWith("journal:")) {
        const dk = target.slice(8);
        if (!state.journals[dk]) state.journals[dk] = { mood: "", prePlan: "", postReview: "", screenshots: [] };
        state.journals[dk].screenshots = state.journals[dk].screenshots || [];
        state.journals[dk].screenshots.push(imageId);
      } else if (target.startsWith("trade:")) {
        const tid = target.slice(6);
        const tr = state.trades.find((x) => x.id === tid);
        if (tr) {
          tr.screenshots = tr.screenshots || [];
          tr.screenshots.push(imageId);
        }
      } else if (FOLDER_ROUTES.has(target)) {
        state.folders[target] = state.folders[target] || [];
        state.folders[target].push({
          id: window.TJStorage.uid("fimg"),
          imageId,
          caption: file.name ? file.name.replace(/\.[^.]+$/, "") : "",
          createdAt: new Date().toISOString()
        });
      }
    }
    persist();
    toast(`Added ${imgs.length} screenshot${imgs.length === 1 ? "" : "s"}`);
    if (target.startsWith("trade:")) openTradeDrawer(target.slice(6));
    else render();
  }

  /* ---------- Lightbox ---------- */
  async function openLightbox(items, startIndex = 0) {
    if (!items || !items.length) return;
    ui.lightbox = { list: items, index: startIndex };
    await showLightboxSlide();
    document.getElementById("lightbox").classList.remove("hidden");
  }

  async function showLightboxSlide() {
    const { list, index } = ui.lightbox;
    const cur = list[index];
    if (!cur) return;
    const url = await window.TJStorage.getImage(cur.imageId);
    document.getElementById("lb-img").src = url || "";
    document.getElementById("lb-caption").textContent = cur.caption || "";
    document.getElementById("lb-prev").classList.toggle("hidden", list.length < 2);
    document.getElementById("lb-next").classList.toggle("hidden", list.length < 2);
  }

  /* ---------- Event Wiring ---------- */
  function wireGlobalEvents() {
    window.addEventListener("hashchange", () => render());

    // Resize redraw charts
    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const ctx = getEnrichedContext();
        if (ui.route === "dashboard") window.TJViews.mountDashboardCharts(ctx);
        else if (ui.route === "reports") window.TJViews.mountReportCharts(ctx);
        else if (ui.route === "progress") window.TJViews.mountProgressCharts(ctx);
      }, 150);
    });

    // Mobile sidebar toggle
    const side = document.getElementById("sidebar");
    const sideBack = document.getElementById("side-backdrop");
    const closeSide = () => { side.classList.remove("open"); sideBack.classList.remove("open"); };
    document.getElementById("btn-open-side").addEventListener("click", () => {
      side.classList.add("open");
      sideBack.classList.add("open");
    });
    document.getElementById("btn-close-side").addEventListener("click", closeSide);
    sideBack.addEventListener("click", closeSide);
    side.addEventListener("click", (e) => {
      if (e.target.closest(".nav-link")) closeSide();
    });

    // Sidebar folder drag-and-drop
    document.querySelectorAll(".folder-drop").forEach((link) => {
      link.addEventListener("dragover", (e) => { e.preventDefault(); link.classList.add("drag-over"); });
      link.addEventListener("dragleave", () => link.classList.remove("drag-over"));
      link.addEventListener("drop", async (e) => {
        e.preventDefault();
        link.classList.remove("drag-over");
        await addFilesToTarget(link.dataset.folder, e.dataTransfer.files);
      });
    });

    // Topbar buttons & filters
    document.getElementById("btn-add-trades").addEventListener("click", () => { closeSide(); openAddModal("import"); });
    document.getElementById("btn-theme").addEventListener("click", () => {
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
      applyTheme(state.settings.theme);
      persist();
      render();
    });
    document.getElementById("btn-screenshot").addEventListener("click", () => window.print());
    document.getElementById("sheet-sync-pill").addEventListener("click", async () => {
      const cfg = window.TJStorage.loadSyncConfig();
      if (cfg.url && cfg.token && navigator.onLine) {
        toast("Syncing Gmail & Google Sheet…");
        try {
          if (cfg.pendingSync) await window.TJStorage.pushToSheet(state);
          const res = await window.TJStorage.pullFromSheet(state, { syncGmail: true });
          state = res.state;
          const g = res.gmailSummary;
          if (g && (g.newTrades || g.newFills)) {
            toast(`Synced ✓ (+${g.newTrades} trade${g.newTrades === 1 ? "" : "s"}, ${g.newFills} fill${g.newFills === 1 ? "" : "s"} from Gmail)`);
          } else {
            toast("Sheet & Gmail up to date ✓");
          }
          render();
        } catch (err) {
          toast("Sync error: " + err.message);
        }
        return;
      }
      location.hash = "#config";
      setTimeout(() => {
        const el = document.getElementById("sync-section");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 80);
    });
    document.getElementById("btn-remove-sample").addEventListener("click", () => {
      state.trades = state.trades.filter((t) => !t.isSample);
      Object.keys(state.journals).forEach((k) => { if (state.journals[k].isSample) delete state.journals[k]; });
      state.hasSampleData = false;
      persist();
      toast("Sample data removed");
      render();
    });

    // Global filters
    document.getElementById("f-range").addEventListener("change", (e) => {
      ui.filters.range = e.target.value;
      render();
    });
    document.getElementById("f-from").addEventListener("change", (e) => { ui.filters.from = e.target.value; render(); });
    document.getElementById("f-to").addEventListener("change", (e) => { ui.filters.to = e.target.value; render(); });
    document.getElementById("f-account").addEventListener("change", (e) => { ui.filters.account = e.target.value; render(); });
    document.getElementById("f-asset").addEventListener("change", (e) => { ui.filters.asset = e.target.value; render(); });
    document.getElementById("f-symbol").addEventListener("change", (e) => { ui.filters.symbol = e.target.value; render(); });
    document.getElementById("f-setup").addEventListener("change", (e) => { ui.filters.setup = e.target.value; render(); });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bg) => {
      bg.addEventListener("click", (e) => { if (e.target === bg) bg.classList.add("hidden"); });
    });
    document.getElementById("drawer-backdrop").addEventListener("click", closeTradeDrawer);

    // Add Trades Modal tabs & broker guide
    document.querySelectorAll("[data-add-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchAddTab(btn.dataset.addTab));
    });
    document.getElementById("broker-guide-tabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-broker]");
      if (btn) renderBrokerGuide(btn.dataset.broker);
    });

    // CSV dropzone & file input
    const dropzone = document.getElementById("csv-dropzone");
    const fileInput = document.getElementById("csv-file-input");
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
    dropzone.addEventListener("drop", async (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
      const files = Array.from(e.dataTransfer.files || []);
      const texts = await Promise.all(files.map((f) => f.text()));
      if (texts.length) processCSVTexts(texts);
    });
    fileInput.addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      const texts = await Promise.all(files.map((f) => f.text()));
      if (texts.length) processCSVTexts(texts);
      fileInput.value = "";
    });
    document.getElementById("btn-read-pasted").addEventListener("click", () => {
      const txt = document.getElementById("csv-paste-input").value.trim();
      if (!txt) { toast("Paste CSV text first"); return; }
      processCSVTexts([txt]);
    });

    // Dynamic buttons inside Add Modal (column mapper + confirm import)
    document.getElementById("add-tab-import").addEventListener("click", (e) => {
      if (e.target.id === "btn-apply-map" && ui.pendingMapper) {
        const mode = document.getElementById("map-mode").value;
        const v = (id) => parseInt(document.getElementById(id).value, 10);
        const map = mode === "paired"
          ? { mode, symbol: v("map-symbol"), side: v("map-side"), qty: v("map-qty"), entryTime: v("map-et"), exitTime: v("map-xt"), entryPrice: v("map-ep"), exitPrice: v("map-xp"), commission: v("map-comm"), account: v("map-acct"), assetClass: -1 }
          : { mode, symbol: v("map-symbol"), side: v("map-side"), qty: v("map-qty"), time: v("map-et"), price: v("map-ep"), commission: v("map-comm"), account: v("map-acct"), orderId: -1 };
        state.settings.columnMap = {
          headersKey: ui.pendingMapper.headers.map(window.TJImporters.normHeader).join("|"),
          map
        };
        persist();
        const res = window.TJImporters.parseTradesFromCSV(ui.pendingMapper.text, state, {
          customMap: map,
          accountOverride: document.getElementById("imp-account").value.trim(),
          defaultAsset: document.getElementById("imp-asset-default").value
        });
        if (res.error) { toast(res.error); return; }
        ui.pendingImport = res.trades;
        renderImportPreview(res.trades, res.skipped);
      }
      if (e.target.id === "btn-confirm-import" && ui.pendingImport && ui.pendingImport.length) {
        state.trades.push(...ui.pendingImport);
        const count = ui.pendingImport.length;
        ui.pendingImport = null;
        document.getElementById("imp-preview").classList.add("hidden");
        document.getElementById("csv-paste-input").value = "";
        persist();
        closeModal("add-modal");
        toast(`Imported ${count} trade${count === 1 ? "" : "s"}`);
        render();
      }
    });

    // Manual trade entry
    document.getElementById("m-asset-seg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-asset]");
      if (btn) { ui.manualAsset = btn.dataset.asset; updateManualAssetUI(); }
    });
    document.getElementById("add-tab-manual").addEventListener("input", updateManualPreview);
    document.getElementById("add-tab-manual").addEventListener("change", updateManualPreview);
    document.getElementById("add-tab-manual").addEventListener("submit", (e) => {
      e.preventDefault();
      const assetClass = ui.manualAsset;
      let sym = document.getElementById("m-sym").value.trim().toUpperCase();
      const optType = document.getElementById("m-opt-type").value;
      const optStrike = document.getElementById("m-opt-strike").value.trim();
      const optExp = document.getElementById("m-opt-exp").value;
      const optStrat = document.getElementById("m-opt-strat").value;
      const rootSym = window.TJMetrics.getRootSymbol(sym, assetClass);

      if (assetClass === "option" && optStrike && !/\d+[CP]/.test(sym)) {
        const expShort = optExp ? optExp.replace(/-/g, "").slice(2) : "";
        sym = `${rootSym}${expShort ? " " + expShort : ""} ${optStrike}${optType === "Put" ? "P" : "C"}`.trim();
      }

      const qty = parseFloat(document.getElementById("m-qty").value);
      const ep = parseFloat(document.getElementById("m-ep").value);
      const xp = parseFloat(document.getElementById("m-xp").value);
      const et = new Date(document.getElementById("m-et").value).toISOString();
      const xt = new Date(document.getElementById("m-xt").value).toISOString();
      const commRaw = document.getElementById("m-comm").value.trim();
      const riskRaw = document.getElementById("m-risk").value.trim();
      const side = document.getElementById("m-side").value;

      const trade = {
        id: window.TJStorage.uid("tr"),
        account: document.getElementById("m-acct").value.trim() || "Main",
        assetClass,
        symbol: sym,
        rootSymbol: rootSym,
        side,
        qty,
        entryTime: et,
        exitTime: xt,
        entryPrice: ep,
        exitPrice: xp,
        commission: commRaw !== "" ? Math.abs(parseFloat(commRaw)) : null,
        initialRisk: riskRaw !== "" ? Math.abs(parseFloat(riskRaw)) : null,
        optionType: assetClass === "option" ? optType : "",
        strike: assetClass === "option" ? optStrike : "",
        expiration: assetClass === "option" ? optExp : "",
        optionStrategy: assetClass === "option" ? optStrat : "",
        setupId: "",
        rulesMet: [],
        followedPlan: null,
        grade: "",
        mistakes: [],
        emotion: "",
        notes: "",
        screenshots: [],
        executions: [
          { time: et, side: side === "Long" ? "Buy" : "Sell", qty, price: ep, orderId: "MANUAL-1" },
          { time: xt, side: side === "Long" ? "Sell" : "Buy", qty, price: xp, orderId: "MANUAL-2" }
        ]
      };
      state.trades.push(trade);
      persist();
      e.target.reset();
      document.getElementById("m-qty").value = "1";
      closeModal("add-modal");
      toast(`Saved ${sym} trade`);
      render();
    });

    // Playbook setup modal
    document.getElementById("s-rule-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const val = e.target.value.trim();
        if (val) {
          ui.modalSetupRules.push(val);
          e.target.value = "";
          renderModalSetupRules();
        }
      }
    });
    document.getElementById("s-rules-list").addEventListener("input", (e) => {
      const idx = e.target.dataset.modalRuleIdx;
      if (idx !== undefined) ui.modalSetupRules[Number(idx)] = e.target.value;
    });
    document.getElementById("s-rules-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-modal-rule-del]");
      if (del) {
        ui.modalSetupRules.splice(Number(del.dataset.modalRuleDel), 1);
        renderModalSetupRules();
      }
    });
    document.getElementById("setup-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("s-id").value;
      const name = document.getElementById("s-name").value.trim();
      const description = document.getElementById("s-desc").value.trim();
      const pendingRule = document.getElementById("s-rule-input").value.trim();
      if (pendingRule) ui.modalSetupRules.push(pendingRule);
      const rules = ui.modalSetupRules.map((r) => r.trim()).filter(Boolean);
      if (id) {
        const pb = state.playbooks.find((p) => p.id === id);
        if (pb) { pb.name = name; pb.description = description; pb.rules = rules; }
      } else {
        state.playbooks.push({ id: window.TJStorage.uid("pb"), name, description, rules });
      }
      document.getElementById("s-rule-input").value = "";
      persist();
      closeModal("setup-modal");
      toast(id ? "Setup updated" : "Setup added to Playbook");
      render();
    });

    // Lightbox controls & Keyboard shortcuts
    document.getElementById("lb-close").addEventListener("click", () => document.getElementById("lightbox").classList.add("hidden"));
    document.getElementById("lightbox").addEventListener("click", (e) => {
      if (e.target.id === "lightbox") document.getElementById("lightbox").classList.add("hidden");
    });
    document.getElementById("lb-prev").addEventListener("click", () => {
      ui.lightbox.index = (ui.lightbox.index - 1 + ui.lightbox.list.length) % ui.lightbox.list.length;
      showLightboxSlide();
    });
    document.getElementById("lb-next").addEventListener("click", () => {
      ui.lightbox.index = (ui.lightbox.index + 1) % ui.lightbox.list.length;
      showLightboxSlide();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.getElementById("lightbox").classList.add("hidden");
        closeModal("add-modal");
        closeModal("setup-modal");
        closeTradeDrawer();
      } else if (!document.getElementById("lightbox").classList.contains("hidden")) {
        if (e.key === "ArrowLeft") document.getElementById("lb-prev").click();
        if (e.key === "ArrowRight") document.getElementById("lb-next").click();
      }
    });

    // Clipboard Paste (Ctrl/Cmd+V) for screenshots
    document.addEventListener("paste", async (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (const it of items) {
        if (it.type && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (!files.length) return;
      if (ui.drawerTradeId) {
        await addFilesToTarget(`trade:${ui.drawerTradeId}`, files);
      } else if (FOLDER_ROUTES.has(ui.route)) {
        await addFilesToTarget(ui.route, files);
      } else if (ui.route === "journal") {
        const firstDay = document.querySelector("[data-day-card]");
        if (firstDay) await addFilesToTarget(`journal:${firstDay.dataset.dayCard}`, files);
      }
    });

    // Delegated Drawer Events
    const drawerEl = document.getElementById("trade-drawer");
    drawerEl.addEventListener("click", async (e) => {
      if (e.target.id === "dr-close") { closeTradeDrawer(); return; }
      const openBtn = e.target.closest("[data-open-trade]");
      if (openBtn && !openBtn.disabled) { openTradeDrawer(openBtn.dataset.openTrade); return; }

      const trade = state.trades.find((t) => t.id === ui.drawerTradeId);
      if (!trade) return;

      const planBtn = e.target.closest("[data-dr-plan]");
      if (planBtn) {
        const val = planBtn.dataset.drPlan === "true";
        trade.followedPlan = trade.followedPlan === val ? null : val;
        persist();
        render();
        return;
      }

      const mChip = e.target.closest("[data-dr-mistake]");
      if (mChip) {
        const tag = mChip.dataset.drMistake;
        trade.mistakes = trade.mistakes || [];
        const i = trade.mistakes.indexOf(tag);
        if (i >= 0) trade.mistakes.splice(i, 1);
        else trade.mistakes.push(tag);
        persist();
        render();
        return;
      }

      const delShot = e.target.closest("[data-del-shot]");
      if (delShot) {
        e.stopPropagation();
        const [, tid, imgId] = delShot.dataset.delShot.split(":");
        trade.screenshots = (trade.screenshots || []).filter((id) => id !== imgId);
        await window.TJStorage.deleteImage(imgId);
        persist();
        openTradeDrawer(tid);
        return;
      }

      const lb = e.target.closest("[data-lightbox-id]");
      if (lb) {
        const list = (trade.screenshots || []).map((id) => ({ imageId: id, caption: `${trade.symbol} (${trade.dateKey || ""})` }));
        const idx = Math.max(0, list.findIndex((x) => x.imageId === lb.dataset.lightboxId));
        openLightbox(list, idx);
        return;
      }

      const delTrade = e.target.closest("[data-delete-trade]");
      if (delTrade) {
        if (!confirm("Delete this trade permanently?")) return;
        const delId = delTrade.dataset.deleteTrade;
        state.trades = state.trades.filter((t) => t.id !== delId);
        state.deletedTradeIds = state.deletedTradeIds || [];
        if (!state.deletedTradeIds.includes(delId)) state.deletedTradeIds.push(delId);
        persist();
        closeTradeDrawer();
        toast("Trade deleted");
        render();
      }
    });

    drawerEl.addEventListener("change", async (e) => {
      const trade = state.trades.find((t) => t.id === ui.drawerTradeId);
      if (!trade) return;
      if (e.target.dataset.uploadShot) {
        await addFilesToTarget(e.target.dataset.uploadShot, e.target.files);
        return;
      }
      if (e.target.dataset.drRule !== undefined) {
        const idx = Number(e.target.dataset.drRule);
        trade.rulesMet = trade.rulesMet || [];
        if (e.target.checked && !trade.rulesMet.includes(idx)) trade.rulesMet.push(idx);
        if (!e.target.checked) trade.rulesMet = trade.rulesMet.filter((x) => x !== idx);
        persist();
        return;
      }
      const field = e.target.dataset.drField;
      if (field) {
        if (field === "initialRisk") {
          const v = e.target.value.trim();
          trade.initialRisk = v === "" ? null : Math.abs(parseFloat(v));
        } else {
          trade[field] = e.target.value;
          if (field === "setupId") trade.rulesMet = [];
        }
        persist();
        render();
      }
    });

    drawerEl.addEventListener("input", (e) => {
      if (e.target.dataset.drField === "notes") {
        const trade = state.trades.find((t) => t.id === ui.drawerTradeId);
        if (trade) { trade.notes = e.target.value; persist(); }
      }
    });

    drawerEl.addEventListener("dragover", (e) => {
      if (e.target.closest("[data-shot-drop]")) e.preventDefault();
    });
    drawerEl.addEventListener("drop", async (e) => {
      const drop = e.target.closest("[data-shot-drop]");
      if (drop) {
        e.preventDefault();
        await addFilesToTarget(drop.dataset.shotDrop, e.dataTransfer.files);
      }
    });

    /* ---------- Delegated Main Content Events ---------- */
    const content = document.getElementById("content");

    content.addEventListener("click", async (e) => {
      // Action buttons
      const actEl = e.target.closest("[data-action]");
      if (actEl) {
        const act = actEl.dataset.action;
        if (act === "open-add") { openAddModal("import"); return; }
        if (act === "load-sample") {
          const sample = window.TJSample.generateSampleData();
          state.trades = [...state.trades.filter((t) => !t.isSample), ...sample.trades];
          state.journals = { ...sample.journals, ...state.journals };
          state.hasSampleData = true;
          ui.filters.range = "month";
          persist();
          toast("Loaded multi-asset sample data (Futures, Stocks & Options)");
          render();
          return;
        }
        if (act === "new-journal-day") {
          const dk = document.getElementById("j-new-date").value;
          if (!dk) return;
          if (!state.journals[dk]) state.journals[dk] = { mood: "", prePlan: "", postReview: "", screenshots: [], updatedAt: new Date().toISOString() };
          ui.filters.range = "all";
          persist();
          render({ scrollToId: `day-${dk}` });
          return;
        }
        if (act === "export-csv") {
          const csv = window.TJImporters.exportTradesCSV(state.trades, state.settings, state.playbooks);
          downloadFile(`trading-journal-trades-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
          toast("Exported trades CSV");
          return;
        }
        if (act === "new-setup") { openSetupModal(null); return; }
        if (act === "review-unreviewed") {
          ui.tradeFilter = "review";
          location.hash = "#trades";
          return;
        }
        if (act === "new-note") {
          const n = { id: window.TJStorage.uid("note"), title: "Untitled note", body: "", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          state.notes.unshift(n);
          ui.activeNoteId = n.id;
          persist();
          render();
          return;
        }
        if (act === "backup-json") {
          const json = await window.TJStorage.exportBackupJSON(state);
          downloadFile(`trading-journal-backup-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json");
          toast("Exported full JSON backup (with screenshots)");
          return;
        }
        if (act === "delete-all") {
          const val = (document.getElementById("delete-confirm-input").value || "").trim();
          if (val !== "DELETE") { toast('Type DELETE in the box to confirm'); return; }
          await window.TJStorage.clearAllImages();
          state = window.TJStorage.createEmptyState();
          persist();
          toast("All local data deleted");
          render();
          return;
        }
        if (act === "sync-save-pull") {
          const url = document.getElementById("sync-url").value.trim();
          const token = document.getElementById("sync-token").value.trim();
          if (!url || !token) { toast("Enter both Apps Script URL and passphrase"); return; }
          window.TJStorage.saveSyncConfig({ url, token, lastSyncedAt: null, pendingSync: false });
          updateSyncPill();
          try {
            const res = await window.TJStorage.pullFromSheet(state);
            state = res.state;
            toast(`Connected and synced ${state.trades.length} trade${state.trades.length === 1 ? "" : "s"} from Google Sheet ✓`);
            render();
          } catch (err) {
            toast("Sync error: " + err.message);
          }
          return;
        }
        if (act === "sync-gmail-now") {
          const url = document.getElementById("sync-url").value.trim();
          const token = document.getElementById("sync-token").value.trim();
          if (!url || !token) { toast("Enter both Apps Script URL and passphrase first"); return; }
          window.TJStorage.saveSyncConfig({ ...window.TJStorage.loadSyncConfig(), url, token });
          toast("Checking Gmail for new broker fills…");
          try {
            const res = await window.TJStorage.pullFromSheet(state, { syncGmail: true });
            state = res.state;
            const g = res.gmailSummary;
            toast(g
              ? `Gmail synced ✓ (${g.newFills} new fill${g.newFills === 1 ? "" : "s"}, ${g.newTrades} paired trade${g.newTrades === 1 ? "" : "s"}, ${g.openFills} open)`
              : "Gmail synced ✓");
            render();
          } catch (err) {
            toast("Gmail sync error: " + err.message);
          }
          return;
        }
        if (act === "sync-push") {
          const url = document.getElementById("sync-url").value.trim();
          const token = document.getElementById("sync-token").value.trim();
          if (url && token) window.TJStorage.saveSyncConfig({ ...window.TJStorage.loadSyncConfig(), url, token });
          try {
            await window.TJStorage.pushToSheet(state);
            toast("Pushed local journal to Google Sheet ✓");
            render();
          } catch (err) {
            toast("Push error: " + err.message);
          }
          return;
        }
        if (act === "sync-disconnect") {
          window.TJStorage.saveSyncConfig({ url: "", token: "", lastSyncedAt: null, pendingSync: false });
          updateSyncPill();
          toast("Disconnected Google Sheet sync (local data kept)");
          render();
          return;
        }
      }

      // Unit toggles ($ / R)
      const unitBtn = e.target.closest("[data-unit-toggle] button");
      if (unitBtn) {
        const key = unitBtn.closest("[data-unit-toggle]").dataset.unitToggle;
        ui.units[key] = unitBtn.dataset.unit;
        render();
        return;
      }

      // Calendar navigation
      const calBtn = e.target.closest("[data-cal-nav]");
      if (calBtn) {
        const v = calBtn.dataset.calNav;
        if (v === "today") {
          const d = new Date();
          ui.calYear = d.getFullYear();
          ui.calMonth = d.getMonth();
        } else {
          const dt = new Date(ui.calYear, ui.calMonth + Number(v), 1);
          ui.calYear = dt.getFullYear();
          ui.calMonth = dt.getMonth();
        }
        render();
        return;
      }

      // Jump to day in Daily Journal
      const dayEl = e.target.closest("[data-jump-day]");
      if (dayEl) {
        const dk = dayEl.dataset.jumpDay;
        ui.filters.range = "all";
        location.hash = "#journal";
        setTimeout(() => render({ scrollToId: `day-${dk}` }), 30);
        return;
      }

      // Open trade drawer
      const trEl = e.target.closest("[data-open-trade]");
      if (trEl) { openTradeDrawer(trEl.dataset.openTrade); return; }

      // Trade log filter & sort
      const tfBtn = e.target.closest("[data-trade-filter]");
      if (tfBtn) { ui.tradeFilter = tfBtn.dataset.tradeFilter; render(); return; }
      const sortTh = e.target.closest("[data-sort]");
      if (sortTh) {
        const c = sortTh.dataset.sort;
        ui.tradeSort = ui.tradeSort.col === c
          ? { col: c, dir: ui.tradeSort.dir === "desc" ? "asc" : "desc" }
          : { col: c, dir: "desc" };
        render();
        return;
      }

      // Reports tabs & time buckets
      const repBtn = e.target.closest("[data-report-tab]");
      if (repBtn) { ui.reportTab = repBtn.dataset.reportTab; render(); return; }
      const bktBtn = e.target.closest("[data-bucket]");
      if (bktBtn) { ui.timeBucket = Number(bktBtn.dataset.bucket); render(); return; }

      // Playbook buttons
      const pbEdit = e.target.closest("[data-pb-edit]");
      if (pbEdit) { openSetupModal(pbEdit.dataset.pbEdit); return; }
      const pbDup = e.target.closest("[data-pb-dup]");
      if (pbDup) {
        const orig = state.playbooks.find((p) => p.id === pbDup.dataset.pbDup);
        if (orig) {
          state.playbooks.push({ ...orig, id: window.TJStorage.uid("pb"), name: orig.name + " (Copy)", rules: [...(orig.rules || [])] });
          persist();
          toast("Duplicated setup");
          render();
        }
        return;
      }
      const pbView = e.target.closest("[data-pb-view]");
      if (pbView) {
        ui.filters.setup = pbView.dataset.pbView;
        location.hash = "#trades";
        return;
      }
      const pbDel = e.target.closest("[data-pb-del]");
      if (pbDel) {
        if (!confirm("Delete this setup from Playbook?")) return;
        state.playbooks = state.playbooks.filter((p) => p.id !== pbDel.dataset.pbDel);
        persist();
        render();
        return;
      }
      const ruleMove = e.target.closest("[data-pb-rule-move]");
      if (ruleMove) {
        const [pbId, idxStr, dirStr] = ruleMove.dataset.pbRuleMove.split(":");
        const pb = state.playbooks.find((p) => p.id === pbId);
        const i = Number(idxStr), d = Number(dirStr);
        if (pb && pb.rules && i + d >= 0 && i + d < pb.rules.length) {
          [pb.rules[i], pb.rules[i + d]] = [pb.rules[i + d], pb.rules[i]];
          persist();
          render();
        }
        return;
      }
      const ruleDel = e.target.closest("[data-pb-rule-del]");
      if (ruleDel) {
        const [pbId, idxStr] = ruleDel.dataset.pbRuleDel.split(":");
        const pb = state.playbooks.find((p) => p.id === pbId);
        if (pb && pb.rules) { pb.rules.splice(Number(idxStr), 1); persist(); render(); }
        return;
      }

      // Notebook buttons
      const selNote = e.target.closest("[data-select-note]");
      if (selNote) { ui.activeNoteId = selNote.dataset.selectNote; render(); return; }
      const delNote = e.target.closest("[data-del-note]");
      if (delNote) {
        if (!confirm("Delete this note?")) return;
        state.notes = state.notes.filter((n) => n.id !== delNote.dataset.delNote);
        ui.activeNoteId = state.notes[0] ? state.notes[0].id : null;
        persist();
        render();
        return;
      }

      // Reading list
      const togBook = e.target.closest("[data-toggle-book]");
      if (togBook) {
        const id = togBook.dataset.toggleBook;
        state.readingProgress[id] = !state.readingProgress[id];
        persist();
        render();
        return;
      }
      const delBook = e.target.closest("[data-del-book]");
      if (delBook) {
        state.customBooks = (state.customBooks || []).filter((b) => b.id !== delBook.dataset.delBook);
        persist();
        render();
        return;
      }

      // Settings instrument delete
      const delInst = e.target.closest("[data-del-inst]");
      if (delInst) {
        delete state.settings.instruments[delInst.dataset.delInst];
        persist();
        render();
        return;
      }

      // Journal screenshot delete
      const delShot = e.target.closest("[data-del-shot]");
      if (delShot) {
        e.stopPropagation();
        const [kind, dk, imgId] = delShot.dataset.delShot.split(":");
        if (kind === "journal" && state.journals[dk]) {
          state.journals[dk].screenshots = (state.journals[dk].screenshots || []).filter((id) => id !== imgId);
          await window.TJStorage.deleteImage(imgId);
          persist();
          render();
        }
        return;
      }

      // Folder screenshot delete
      const delFolderImg = e.target.closest("[data-folder-del]");
      if (delFolderImg) {
        const [fk, itemId] = delFolderImg.dataset.folderDel.split(":");
        const arr = state.folders[fk] || [];
        const found = arr.find((x) => x.id === itemId);
        if (found) await window.TJStorage.deleteImage(found.imageId);
        state.folders[fk] = arr.filter((x) => x.id !== itemId);
        persist();
        render();
        return;
      }

      // Lightbox open from Journal or Folder
      const lbEl = e.target.closest("[data-lightbox-id]");
      if (lbEl) {
        const fk = lbEl.dataset.lightboxFolder;
        if (fk) {
          const list = (state.folders[fk] || []).map((x) => ({ imageId: x.imageId, caption: x.caption }));
          const idx = Math.max(0, list.findIndex((x) => x.imageId === lbEl.dataset.lightboxId));
          openLightbox(list, idx);
        } else {
          openLightbox([{ imageId: lbEl.dataset.lightboxId, caption: "Pre-market screenshot" }], 0);
        }
      }
    });

    // Content inputs & changes
    content.addEventListener("input", (e) => {
      if (e.target.id === "trade-search") {
        ui.tradeSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const input = document.getElementById("trade-search");
        if (input) { input.focus(); input.setSelectionRange(pos, pos); }
        return;
      }
      if (e.target.dataset.journalField && e.target.tagName === "TEXTAREA") {
        const dk = e.target.dataset.day;
        if (!state.journals[dk]) state.journals[dk] = { mood: "", prePlan: "", postReview: "", screenshots: [] };
        state.journals[dk][e.target.dataset.journalField] = e.target.value;
        state.journals[dk].updatedAt = new Date().toISOString();
        persist();
        return;
      }
      if (e.target.id === "note-title" || e.target.id === "note-body") {
        const nid = e.target.dataset.noteId;
        const n = state.notes.find((x) => x.id === nid);
        if (n) {
          if (e.target.id === "note-title") {
            n.title = e.target.value;
            const itemTitle = document.querySelector(`[data-select-note="${nid}"] .note-item-title`);
            if (itemTitle) itemTitle.textContent = n.title || "Untitled note";
          } else {
            n.body = e.target.value;
          }
          n.updatedAt = new Date().toISOString();
          persist();
          const st = document.getElementById("note-save-status");
          if (st) st.textContent = "Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
        return;
      }
      if (e.target.dataset.folderCap) {
        const [fk, itemId] = e.target.dataset.folderCap.split(":");
        const found = (state.folders[fk] || []).find((x) => x.id === itemId);
        if (found) { found.caption = e.target.value; persist(); }
      }
    });

    content.addEventListener("change", async (e) => {
      if (e.target.dataset.journalField === "mood") {
        const dk = e.target.dataset.day;
        if (!state.journals[dk]) state.journals[dk] = { mood: "", prePlan: "", postReview: "", screenshots: [] };
        state.journals[dk].mood = e.target.value;
        persist();
        return;
      }
      if (e.target.dataset.uploadShot) {
        await addFilesToTarget(e.target.dataset.uploadShot, e.target.files);
        return;
      }
      if (e.target.dataset.folderUpload) {
        await addFilesToTarget(e.target.dataset.folderUpload, e.target.files);
        return;
      }
      if (e.target.id === "folder-sort") {
        ui.folderSort = e.target.value;
        render();
        return;
      }
      if (e.target.dataset.pbRuleEdit) {
        const pb = state.playbooks.find((p) => p.id === e.target.dataset.pbRuleEdit);
        const idx = Number(e.target.dataset.ruleIdx);
        if (pb && pb.rules) { pb.rules[idx] = e.target.value; persist(); }
        return;
      }
      if (e.target.dataset.inst) {
        const sym = e.target.dataset.inst;
        const field = e.target.dataset.instField;
        if (state.settings.instruments[sym]) {
          state.settings.instruments[sym][field] = field === "assetClass" ? e.target.value : (parseFloat(e.target.value) || 0);
          persist();
        }
        return;
      }
      if (e.target.id === "cfg-fb-comm") { state.settings.fallbackCommission = parseFloat(e.target.value) || 0; persist(); return; }
      if (e.target.id === "cfg-fb-risk") { state.settings.fallbackRisk = parseFloat(e.target.value) || 0; persist(); return; }
      if (e.target.id === "cfg-currency") {
        state.settings.currency = e.target.value;
        persist();
        render();
        return;
      }
      if (e.target.id === "cfg-custom-cur") { state.settings.customCurrencySymbol = e.target.value || "$"; persist(); return; }
      if (e.target.id === "cfg-mistakes") {
        state.settings.mistakeTags = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
        persist();
        toast("Saved mistake tags");
        return;
      }
      if (e.target.id === "cfg-emotions") {
        state.settings.emotionTags = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
        persist();
        toast("Saved emotion tags");
        return;
      }
      if (e.target.id === "restore-json-input" && e.target.files && e.target.files[0]) {
        try {
          const text = await e.target.files[0].text();
          state = await window.TJStorage.restoreBackupJSON(text);
          applyTheme(state.settings.theme);
          toast("Backup restored successfully");
          render();
        } catch (err) {
          toast("Restore failed: " + err.message);
        }
      }
    });

    content.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.dataset.pbRuleAdd) {
        e.preventDefault();
        const val = e.target.value.trim();
        if (!val) return;
        const pb = state.playbooks.find((p) => p.id === e.target.dataset.pbRuleAdd);
        if (pb) {
          pb.rules = pb.rules || [];
          pb.rules.push(val);
          persist();
          render();
        }
      }
    });

    content.addEventListener("submit", (e) => {
      if (e.target.id === "add-inst-form") {
        e.preventDefault();
        const sym = document.getElementById("ni-sym").value.trim().toUpperCase();
        if (!sym) return;
        state.settings.instruments[sym] = {
          assetClass: document.getElementById("ni-asset").value,
          commission: parseFloat(document.getElementById("ni-comm").value) || 0,
          defaultRisk: parseFloat(document.getElementById("ni-risk").value) || 1,
          pointValue: parseFloat(document.getElementById("ni-pv").value) || 1
        };
        persist();
        toast(`Saved instrument ${sym}`);
        render();
      }
      if (e.target.id === "custom-book-form") {
        e.preventDefault();
        const title = document.getElementById("cb-title").value.trim();
        const author = document.getElementById("cb-author").value.trim();
        if (!title) return;
        state.customBooks = state.customBooks || [];
        state.customBooks.push({ id: window.TJStorage.uid("bk"), title, author });
        persist();
        toast(`Added "${title}"`);
        render();
      }
    });

    // Drag-and-drop inside content (Journal pre-market shots & Folder gallery dropzone)
    content.addEventListener("dragover", (e) => {
      const target = e.target.closest("[data-shot-drop], [data-folder-drop]");
      if (target) { e.preventDefault(); target.classList.add("drag-over"); }
    });
    content.addEventListener("dragleave", (e) => {
      const target = e.target.closest("[data-shot-drop], [data-folder-drop]");
      if (target) target.classList.remove("drag-over");
    });
    content.addEventListener("drop", async (e) => {
      const target = e.target.closest("[data-shot-drop], [data-folder-drop]");
      if (target) {
        e.preventDefault();
        target.classList.remove("drag-over");
        const key = target.dataset.shotDrop || target.dataset.folderDrop;
        await addFilesToTarget(key, e.dataTransfer.files);
      }
    });

    // Online listener: flush pending Google Sheet sync
    window.addEventListener("online", () => {
      const cfg = window.TJStorage.loadSyncConfig();
      if (cfg.url && cfg.token && cfg.pendingSync) {
        window.TJStorage.pushToSheet(state).then(() => toast("Synced offline edits to Google Sheet ✓")).catch(() => {});
      }
    });
  }

  /* ---------- Service Worker Registration ---------- */
  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("./sw.js").then(() => {
      const txt = document.getElementById("store-status-text");
      if (txt) txt.textContent = "Offline Ready ✓ · Private in browser";
    }).catch(() => {});
  }

  /* ---------- Auto-Sync on Startup ---------- */
  async function autoSyncOnStartup() {
    const cfg = window.TJStorage.loadSyncConfig();
    if (!cfg.url || !cfg.token || !navigator.onLine) return;
    try {
      if (cfg.pendingSync) await window.TJStorage.pushToSheet(state);
      const prevCount = state.trades.length;
      const res = await window.TJStorage.pullFromSheet(state);
      state = res.state;
      render();
      if (state.trades.length > prevCount) {
        const diff = state.trades.length - prevCount;
        toast(`Synced +${diff} new trade${diff === 1 ? "" : "s"} from Google Sheet ✓`);
      }
    } catch {
      // Offline or transient network error — keep using local cache
    }
  }

  /* ---------- Bootstrap ---------- */
  window.TJApp = { updateSyncPill, render };

  applyTheme(state.settings.theme || "light");
  wireGlobalEvents();
  registerServiceWorker();
  if (!location.hash) location.hash = "#dashboard";
  render();
  autoSyncOnStartup();
})();
