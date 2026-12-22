/* ==========================================================================
   storage.js — Private localStorage + IndexedDB media + JSON Backup + Sheet Sync
   ========================================================================== */
(function () {
  const STATE_KEY = "tj_state_v1";
  const SYNC_KEY = "tj_sync_cfg_v1";
  const IDB_NAME = "tj_media_db_v1";
  const IDB_STORE = "images";

  const CURRENCIES = [
    { code: "USD", symbol: "$", label: "USD ($)" },
    { code: "EUR", symbol: "€", label: "EUR (€)" },
    { code: "GBP", symbol: "£", label: "GBP (£)" },
    { code: "CAD", symbol: "CA$", label: "CAD (CA$)" },
    { code: "AUD", symbol: "A$", label: "AUD (A$)" },
    { code: "JPY", symbol: "¥", label: "JPY (¥)" },
    { code: "CHF", symbol: "CHF ", label: "CHF (CHF)" },
    { code: "NZD", symbol: "NZ$", label: "NZD (NZ$)" },
    { code: "SGD", symbol: "S$", label: "SGD (S$)" },
    { code: "HKD", symbol: "HK$", label: "HKD (HK$)" },
    { code: "INR", symbol: "₹", label: "INR (₹)" },
    { code: "MXN", symbol: "MX$", label: "MXN (MX$)" },
    { code: "BRL", symbol: "R$", label: "BRL (R$)" },
    { code: "SEK", symbol: "kr ", label: "SEK (kr)" },
    { code: "NOK", symbol: "kr ", label: "NOK (kr)" },
    { code: "ZAR", symbol: "R ", label: "ZAR (R)" },
    { code: "AED", symbol: "AED ", label: "AED (AED)" },
    { code: "OTHER", symbol: "$", label: "Other (custom symbol)" }
  ];

  const DEFAULT_INSTRUMENTS = {
    ES:  { assetClass: "futures", commission: 4.50, defaultRisk: 4,    pointValue: 50 },
    MES: { assetClass: "futures", commission: 1.24, defaultRisk: 4,    pointValue: 5 },
    NQ:  { assetClass: "futures", commission: 4.50, defaultRisk: 15,   pointValue: 20 },
    MNQ: { assetClass: "futures", commission: 1.24, defaultRisk: 15,   pointValue: 2 },
    YM:  { assetClass: "futures", commission: 4.50, defaultRisk: 25,   pointValue: 5 },
    MYM: { assetClass: "futures", commission: 1.24, defaultRisk: 25,   pointValue: 0.5 },
    RTY: { assetClass: "futures", commission: 4.50, defaultRisk: 6,    pointValue: 50 },
    M2K: { assetClass: "futures", commission: 1.24, defaultRisk: 6,    pointValue: 5 },
    CL:  { assetClass: "futures", commission: 4.90, defaultRisk: 0.25, pointValue: 1000 },
    MCL: { assetClass: "futures", commission: 1.40, defaultRisk: 0.25, pointValue: 100 },
    GC:  { assetClass: "futures", commission: 4.90, defaultRisk: 3,    pointValue: 100 },
    MGC: { assetClass: "futures", commission: 1.40, defaultRisk: 3,    pointValue: 10 }
  };

  const DEFAULT_MISTAKES = [
    "Off-plan setup",
    "Early entry",
    "Chased entry",
    "Moved stop",
    "Cut winner early",
    "Held loser too long",
    "Oversized",
    "Revenge trade",
    "Overtrading",
    "Traded against trend"
  ];

  const DEFAULT_EMOTIONS = [
    "Calm",
    "Confident",
    "Hesitant",
    "FOMO",
    "Fearful",
    "Frustrated",
    "Bored",
    "Greedy"
  ];

  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function defaultPlaybooks() {
    return [
      {
        id: "pb_vwap",
        name: "Pullback to VWAP",
        description: "Trend continuation entry on a controlled pullback into session VWAP with confirming order flow or candle rejection.",
        rules: [
          "Higher-timeframe trend is aligned with trade direction",
          "Price pulls back cleanly to VWAP / 9 EMA zone without heavy momentum",
          "Entry triggers on absorption or rejection close back in trend direction",
          "Stop placed beyond swing invalidation with >= 1.5R to prior high/low"
        ]
      },
      {
        id: "pb_range_fade",
        name: "Range Fade",
        description: "Mean-reversion fade at established session value area high/low or prior day extremes during balanced conditions.",
        rules: [
          "Market is balanced (flat VWAP, overlapping value)",
          "Failed breakout / sweep of range high or low",
          "Target mid-range or VWAP; scale half at 1R"
        ]
      },
      {
        id: "pb_orb",
        name: "Opening Range Breakout",
        description: "Momentum break and retest of the first 5- or 15-minute opening range with strong relative volume.",
        rules: [
          "Clear catalyst or directional gap from pre-market",
          "Clean break of ORH/ORL on above-average volume",
          "Wait for first pullback/retest or tight consolidation before entry"
        ]
      },
      {
        id: "pb_opt_momo",
        name: "Options Momentum / Wheel",
        description: "Liquid weekly/monthly options entries on index or mega-cap setups (long calls/puts on breakouts or short puts at key support).",
        rules: [
          "Liquid contract (tight bid-ask spread, high open interest)",
          "Defined max risk and invalidation level on the underlying chart",
          "Avoid buying elevated IV right before scheduled binary news"
        ]
      }
    ];
  }

  function createEmptyState() {
    return {
      version: 1,
      trades: [],
      journals: {},
      playbooks: defaultPlaybooks(),
      notes: [
        {
          id: "note_welcome",
          title: "Trading Rules & Pre-Market Checklist",
          body: "1. Mark overnight high/low, prior day value area, and key daily levels.\n2. Check scheduled economic releases (CPI, FOMC, Jobless Claims, ISM).\n3. Define max daily loss and max trade count before the bell.\n4. Only take A/B+ setups from the Playbook — no chasing.",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ],
      folders: {
        "wins-trades": [],
        "wins-entries": [],
        "losing-trades": [],
        "losing-entries": []
      },
      readingProgress: {},
      customBooks: [],
      settings: {
        currency: "USD",
        customCurrencySymbol: "$",
        fallbackCommission: 0,
        fallbackRisk: 2,
        instruments: JSON.parse(JSON.stringify(DEFAULT_INSTRUMENTS)),
        mistakeTags: [...DEFAULT_MISTAKES],
        emotionTags: [...DEFAULT_EMOTIONS],
        columnMap: null,
        theme: "light"
      },
      hasSampleData: false
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw);
      const base = createEmptyState();
      const merged = {
        ...base,
        ...parsed,
        journals: parsed.journals || {},
        playbooks: Array.isArray(parsed.playbooks) && parsed.playbooks.length ? parsed.playbooks : base.playbooks,
        notes: Array.isArray(parsed.notes) ? parsed.notes : base.notes,
        folders: { ...base.folders, ...(parsed.folders || {}) },
        readingProgress: parsed.readingProgress || {},
        customBooks: Array.isArray(parsed.customBooks) ? parsed.customBooks : [],
        settings: {
          ...base.settings,
          ...(parsed.settings || {}),
          instruments: {
            ...base.settings.instruments,
            ...((parsed.settings && parsed.settings.instruments) || {})
          }
        }
      };
      return merged;
    } catch (err) {
      console.error("Failed to load state:", err);
      return createEmptyState();
    }
  }

  let _syncTimer = null;

  function saveState(state, opts = {}) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save state:", err);
    }
    if (!opts.skipSync) {
      const cfg = loadSyncConfig();
      if (cfg.url && cfg.token) {
        cfg.pendingSync = true;
        saveSyncConfig(cfg);
        if (window.TJApp && window.TJApp.updateSyncPill) window.TJApp.updateSyncPill();
        clearTimeout(_syncTimer);
        _syncTimer = setTimeout(() => {
          if (navigator.onLine) {
            pushToSheet(state).catch(() => {});
          }
        }, 1200);
      }
    }
  }

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(SYNC_KEY);
      if (!raw) return { url: "", token: "", lastSyncedAt: null, pendingSync: false };
      return { url: "", token: "", lastSyncedAt: null, pendingSync: false, ...JSON.parse(raw) };
    } catch {
      return { url: "", token: "", lastSyncedAt: null, pendingSync: false };
    }
  }

  function saveSyncConfig(cfg) {
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify(cfg));
    } catch (err) {
      console.error("Failed to save sync config:", err);
    }
  }

  /* ---------- IndexedDB Image Store ---------- */
  let _dbPromise = null;
  const _imgCache = new Map();

  function openIDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return _dbPromise;
  }

  async function saveImage(dataUrl, existingId) {
    const id = existingId || uid("img");
    _imgCache.set(id, dataUrl);
    const db = await openIDB();
    if (!db) return id;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ id, dataUrl, createdAt: Date.now() });
      tx.oncomplete = () => resolve(id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getImage(id) {
    if (_imgCache.has(id)) return _imgCache.get(id);
    const db = await openIDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const val = req.result ? req.result.dataUrl : null;
        if (val) _imgCache.set(id, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    });
  }

  async function deleteImage(id) {
    _imgCache.delete(id);
    const db = await openIDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function getAllImages() {
    const db = await openIDB();
    if (!db) return {};
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const map = {};
        (req.result || []).forEach((row) => {
          map[row.id] = row.dataUrl;
          _imgCache.set(row.id, row.dataUrl);
        });
        resolve(map);
      };
      req.onerror = () => resolve({});
    });
  }

  async function clearAllImages() {
    _imgCache.clear();
    const db = await openIDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  function fileToDataUrl(file, maxDim = 1800) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read file"));
      reader.onload = () => {
        const src = reader.result;
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width <= maxDim && height <= maxDim) {
            resolve(src);
            return;
          }
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/webp", 0.86));
        };
        img.onerror = () => resolve(src);
        img.src = src;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Full JSON Backup / Restore (including screenshots) ---------- */
  async function exportBackupJSON(state) {
    const images = await getAllImages();
    return JSON.stringify(
      {
        app: "TradingJournal",
        exportedAt: new Date().toISOString(),
        state,
        images
      },
      null,
      2
    );
  }

  async function restoreBackupJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const incomingState = parsed.state || parsed;
    if (!incomingState || !Array.isArray(incomingState.trades)) {
      throw new Error("Invalid backup file format.");
    }
    if (parsed.images && typeof parsed.images === "object") {
      for (const [id, dataUrl] of Object.entries(parsed.images)) {
        await saveImage(dataUrl, id);
      }
    }
    const base = createEmptyState();
    const merged = {
      ...base,
      ...incomingState,
      settings: {
        ...base.settings,
        ...(incomingState.settings || {}),
        instruments: {
          ...base.settings.instruments,
          ...((incomingState.settings && incomingState.settings.instruments) || {})
        }
      },
      folders: { ...base.folders, ...(incomingState.folders || {}) }
    };
    saveState(merged);
    return merged;
  }

  /* ---------- Optional Google Sheets Apps Script Sync + Gmail Trigger ---------- */
  async function pushToSheet(state) {
    const cfg = loadSyncConfig();
    if (!cfg.url || !cfg.token) throw new Error("Google Sheet Sync is not configured.");
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: cfg.token,
        action: "save",
        payload: {
          trades: state.trades,
          deletedTradeIds: state.deletedTradeIds || [],
          journals: state.journals,
          playbooks: state.playbooks,
          notes: state.notes,
          settings: state.settings,
          updatedAt: new Date().toISOString()
        }
      })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Sync failed");
    cfg.lastSyncedAt = new Date().toISOString();
    cfg.pendingSync = false;
    saveSyncConfig(cfg);
    if (window.TJApp && window.TJApp.updateSyncPill) window.TJApp.updateSyncPill();
    return data;
  }

  async function pullFromSheet(currentState, opts = {}) {
    const cfg = loadSyncConfig();
    if (!cfg.url || !cfg.token) throw new Error("Google Sheet Sync is not configured.");
    const sep = cfg.url.includes("?") ? "&" : "?";
    const action = opts.syncGmail ? "sync_gmail" : "load";
    const res = await fetch(`${cfg.url}${sep}token=${encodeURIComponent(cfg.token)}&action=${action}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Pull failed");
    let nextState = currentState;
    if (data.payload) {
      nextState = {
        ...currentState,
        trades: Array.isArray(data.payload.trades) ? data.payload.trades : currentState.trades,
        deletedTradeIds: Array.isArray(data.payload.deletedTradeIds) ? data.payload.deletedTradeIds : (currentState.deletedTradeIds || []),
        journals: data.payload.journals || currentState.journals,
        playbooks: Array.isArray(data.payload.playbooks) && data.payload.playbooks.length ? data.payload.playbooks : currentState.playbooks,
        notes: Array.isArray(data.payload.notes) && data.payload.notes.length ? data.payload.notes : currentState.notes,
        settings: data.payload.settings ? { ...currentState.settings, ...data.payload.settings } : currentState.settings,
        hasSampleData: false
      };
      saveState(nextState, { skipSync: true });
    }
    cfg.lastSyncedAt = new Date().toISOString();
    cfg.pendingSync = false;
    saveSyncConfig(cfg);
    if (window.TJApp && window.TJApp.updateSyncPill) window.TJApp.updateSyncPill();
    return { state: nextState, gmailSummary: data.gmailSummary || null };
  }

  window.TJStorage = {
    CURRENCIES,
    DEFAULT_INSTRUMENTS,
    DEFAULT_MISTAKES,
    DEFAULT_EMOTIONS,
    uid,
    createEmptyState,
    loadState,
    saveState,
    loadSyncConfig,
    saveSyncConfig,
    saveImage,
    getImage,
    deleteImage,
    getAllImages,
    clearAllImages,
    fileToDataUrl,
    exportBackupJSON,
    restoreBackupJSON,
    pushToSheet,
    pullFromSheet
  };
})();
