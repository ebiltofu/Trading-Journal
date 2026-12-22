# Trading Journal — Free, Private & Offline-Ready PWA

A zero-dependency, offline-first trading journal for **Futures, Stocks & ETFs, and Options** — built as a pure static web app ready for **GitHub Pages**, iPad Home Screen installation, and optional **Google Sheet Live Sync**.

---

## Features

- **Multi-Asset Support**: Track **Futures** (`ES`, `MES`, `NQ`, `MNQ`, `YM`, `RTY`, `CL`, `GC`, etc. with customizable point multipliers & round-turn commissions), **Stocks & ETFs** (shares & dollar P&L), and **Options** (100× contract multiplier, Calls/Puts, strike, expiration & strategy tags).
- **Dashboard (`#dashboard`)**: 5 KPI cards with `$` / `R` toggles and SVG gauges, 6-axis **Edge Score** radar chart (`0–100`), Daily Cumulative & Net Daily P&L canvas charts with interactive tooltips, Recent Trades table, and Monthly P&L Calendar with Week totals and auto-computed Day Grades.
- **Daily Journal (`#journal`)**: Per-day cards with intraday equity sparkline, 8-metric summary, mood tracker, pre-market screenshots (drop/paste/upload), pre-market plan, and post-session review.
- **Trade Log & Slide-Over Drawer (`#trades`)**: Searchable, sortable 14-column log with quick filters (`All`, `Winners`, `Losers`, `Needs review`, `Broke plan`) and a slide-over detail drawer featuring Playbook rule checklists, plan adherence, letter grades, mistake chips, emotion tagging, chart screenshots, and execution fills.
- **9-Tab Reports (`#reports`)**: Overview (34 statistics + Cumulative P&L & Drawdown charts), Setups, Mistakes, Day & Time (`15m` / `30m` / `1h` buckets), Duration, Long vs Short, Symbols & Asset Classes, R-Multiples, and Emotions.
- **Playbook (`#playbook`)**: Create, edit, duplicate, and track all-time performance per setup with inline reorderable rules.
- **Progress Tracker (`#progress`)**: Discipline KPIs, Clean-Day Streak, clickable **26-Week Discipline Heatmap**, and Followed-Plan vs All-Trades equity comparison chart.
- **Notebook (`#notebook`)** & **Reading List (`#reading`)**: Auto-saving personal trading notes and curated reading list with read tracking and custom book additions.
- **4 Screenshot Folders**: **Winning Trades**, **Winning Entries**, **Losing Trades**, and **Losing Entries** — stored privately in IndexedDB with drag-and-drop onto sidebar links, `Ctrl/Cmd+V` clipboard paste, editable captions, and full-screen lightbox viewer.
- **Multi-Broker CSV Import**: Auto-detects paired trades or FIFO-pairs raw executions from Rithmic R Trader Pro, NinjaTrader 8, Tradovate, TopstepX / ProjectX, thinkorswim (Schwab), IBKR / Robinhood / Fidelity, plus a saved custom column mapper and duplicate detection.
- **Light & Dark Mode + Backup/Restore**: Full JSON backup/restore (including screenshots) and CSV trade export.

---

## Host on GitHub Pages

1. Push this repository to GitHub (`ebiltofu/Trading-Journal`).
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select **`main`** and **`/ (root)`**, then click **Save**.
5. Your live PWA URL will be available at:
   `https://ebiltofu.github.io/Trading-Journal/`

## Install on iPad / iPhone / Desktop

- **iPad / iPhone (Safari)**: Open your GitHub Pages URL, wait 2 seconds for **`Offline Ready ✓`**, then tap **Share → Add to Home Screen**.
- **Desktop (Chrome / Edge)**: Click the install icon in the address bar.

## Google Sheet + Automatic Gmail Trade Logging (WheelDesk Style)

Your dedicated Google Sheet lives in Google Drive under **`04_Projects/Trading_Journal/`**:
- **Sheet**: [Trading Journal - Multi-Asset Tracker](https://docs.google.com/spreadsheets/d/1JvwjBQBttakPfYA9MdzNPdVkraokMULpUYs0BtflTjE/edit)
- **Tabs**: `Dashboard` (live formulas), `Trades` (2-way synced round-trip trades), `EmailFills` (raw Gmail executions & open fills), and `JournalState` (full PWA sync payload).

### One-Time Setup (2 minutes)

1. Open [Trading Journal - Multi-Asset Tracker](https://docs.google.com/spreadsheets/d/1JvwjBQBttakPfYA9MdzNPdVkraokMULpUYs0BtflTjE/edit) and click **Extensions → Apps Script**.
2. Delete any starter code in `Code.gs` and paste the entire contents of [`google-apps-script/Code.gs`](./google-apps-script/Code.gs).
3. Replace `SYNC_TOKEN` near the top with your own private passphrase (e.g. `"my-journal-2026-pass"`), then click **Save** (`Ctrl+S` / `Cmd+S`).
4. **Enable Automatic 5-Min Gmail Sync**: In the Apps Script toolbar, select `setupAutomaticEmailSync` from the function dropdown and click **Run** → **Review permissions** → approve Gmail & Sheets access for your Google account.
   - *(You can also trigger syncs anytime from the new **Trading Journal** menu inside the Google Sheet.)*
5. **Deploy Web App for iPad & Desktop PWA Sync**: Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(protected by your private `SYNC_TOKEN` passphrase)*
   - Click **Deploy** and copy the `/exec` Web app URL.
6. Open your live Trading Journal (`https://ebiltofu.github.io/Trading-Journal/`), go to **Settings → Google Sheet & Gmail Auto-Sync**, paste the `/exec` URL and passphrase, and click **Save & Pull from Sheet**.

From then on:
- Every 5 minutes, new **Robinhood** trade emails (single-leg options, multi-leg spreads like SPXW Credit Spreads, and stocks/ETFs) are parsed automatically, paired FIFO into completed trades, labeled `TradingJournal/Logged` in Gmail, and written to your Sheet.
- Whenever you open the Trading Journal PWA on iPad or Desktop, it automatically pulls new Gmail-logged trades (and clicking the sidebar **`Sheet Synced ✓`** pill checks Gmail on demand!).

