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

## Optional: Cross-Device Google Sheet Sync

By default, all data stays 100% private in your browser (`localStorage` + `IndexedDB`). If you want to sync trades, journals, playbooks, and notes between iPad and Desktop (just like WheelDesk):

1. Create a new Google Sheet and open **Extensions → Apps Script**.
2. Paste the contents of [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) into `Code.gs` and set your own private `SYNC_TOKEN`.
3. Click **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*) and copy the `/exec` URL.
4. Open **Settings → Google Sheet Live Sync** in Trading Journal, paste the URL and passphrase, and click **Save & Pull from Sheet** (or **Push Local to Sheet**).
