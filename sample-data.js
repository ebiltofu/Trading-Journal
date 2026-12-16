/* ==========================================================================
   sample-data.js — Multi-Asset Sample Generator & Curated Reading List
   ========================================================================== */
(function () {
  const READING_LIST = [
    {
      section: "Mindset & discipline",
      books: [
        {
          id: "bk_zone",
          title: "Trading in the Zone",
          author: "Mark Douglas",
          blurb: "The foundational playbook on thinking in probabilities, removing emotional attachment to any single trade, and executing consistently.",
          coverBg: "linear-gradient(145deg, #1d3557, #457b9d)",
          url: "https://www.amazon.com/s?k=Trading+in+the+Zone+Mark+Douglas"
        },
        {
          id: "bk_mental",
          title: "The Mental Game of Trading",
          author: "Jared Tendler",
          blurb: "A systematic, root-cause framework for diagnosing tilt, greed, fear, and overconfidence so you can fix leaks permanently.",
          coverBg: "linear-gradient(145deg, #2d6a4f, #52b788)",
          url: "https://www.amazon.com/s?k=The+Mental+Game+of+Trading+Jared+Tendler"
        },
        {
          id: "bk_best_loser",
          title: "Best Loser Wins",
          author: "Tom Hougaard",
          blurb: "Why cutting losers fast and pressing winners is counterintuitive to human wiring — and how elite traders train themselves to invert it.",
          coverBg: "linear-gradient(145deg, #7f1d1d, #dc2626)",
          url: "https://www.amazon.com/s?k=Best+Loser+Wins+Tom+Hougaard"
        },
        {
          id: "bk_playbook",
          title: "The PlayBook",
          author: "Mike Bellafiore",
          blurb: "How proprietary desk traders archive their best A+ setups, review tape daily, and build repeatable edge through deliberate journaling.",
          coverBg: "linear-gradient(145deg, #312e81, #6d5dfc)",
          url: "https://www.amazon.com/s?k=The+PlayBook+Mike+Bellafiore"
        }
      ]
    },
    {
      section: "Price action & volume",
      books: [
        {
          id: "bk_brooks",
          title: "Reading Price Charts Bar by Bar",
          author: "Al Brooks",
          blurb: "Deep technical guide to institutional price action, pullbacks, breakouts, and trading ranges on intraday index futures and stocks.",
          coverBg: "linear-gradient(145deg, #0f172a, #334155)",
          url: "https://www.amazon.com/s?k=Reading+Price+Charts+Bar+by+Bar+Al+Brooks"
        },
        {
          id: "bk_dalton",
          title: "Mind Over Markets",
          author: "James F. Dalton",
          blurb: "Essential introduction to Market Profile, Auction Market Theory, value areas, and recognizing trend vs. balanced sessions.",
          coverBg: "linear-gradient(145deg, #4c1d95, #8b5cf6)",
          url: "https://www.amazon.com/s?k=Mind+Over+Markets+James+Dalton"
        },
        {
          id: "bk_coulling",
          title: "A Complete Guide to Volume Price Analysis",
          author: "Anna Coulling",
          blurb: "How to pair volume anomalies with candle structure to spot accumulation, distribution, and genuine breakouts across all timeframes.",
          coverBg: "linear-gradient(145deg, #065f46, #0d9488)",
          url: "https://www.amazon.com/s?k=Complete+Guide+to+Volume+Price+Analysis+Anna+Coulling"
        }
      ]
    },
    {
      section: "Options & market structure",
      books: [
        {
          id: "bk_natenberg",
          title: "Option Volatility and Pricing",
          author: "Sheldon Natenberg",
          blurb: "The institutional desk standard on Greeks, implied vs. realized volatility, skew, and structuring risk-defined option positions.",
          coverBg: "linear-gradient(145deg, #92400e, #d97706)",
          url: "https://www.amazon.com/s?k=Option+Volatility+and+Pricing+Sheldon+Natenberg"
        },
        {
          id: "bk_sinclair",
          title: "Positional Option Trading",
          author: "Euan Sinclair",
          blurb: "Practical guide to harvesting variance risk premium, sizing positions with Kelly discipline, and managing tail risk in options.",
          coverBg: "linear-gradient(145deg, #1e3a8a, #2563eb)",
          url: "https://www.amazon.com/s?k=Positional+Option+Trading+Euan+Sinclair"
        }
      ]
    },
    {
      section: "Stories from the pros",
      books: [
        {
          id: "bk_wizards",
          title: "Market Wizards",
          author: "Jack D. Schwager",
          blurb: "Timeless interviews with top futures, equities, and macro traders highlighting risk management, patience, and personal process.",
          coverBg: "linear-gradient(145deg, #581c87, #a21caf)",
          url: "https://www.amazon.com/s?k=Market+Wizards+Jack+Schwager"
        },
        {
          id: "bk_reminiscences",
          title: "Reminiscences of a Stock Operator",
          author: "Edwin Lefèvre",
          blurb: "A century-old classic that still reads like yesterday's tape — covering sizing, sitting tight on winners, and respecting the market.",
          coverBg: "linear-gradient(145deg, #7c2d12, #ea580c)",
          url: "https://www.amazon.com/s?k=Reminiscences+of+a+Stock+Operator"
        },
        {
          id: "bk_how_not",
          title: "How Not To Lose",
          author: "D. Rozier",
          blurb: "Focused on surviving drawdowns, protecting mental capital, and cutting out the unforced errors that quietly erase a trader's edge.",
          coverBg: "linear-gradient(145deg, #15152a, #6d5dfc)",
          url: "https://www.amazon.com/s?k=How+Not+To+Lose+trading"
        }
      ]
    }
  ];

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateSampleData() {
    const rand = mulberry32(20261216);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const now = new Date();

    // Collect recent weekdays going back ~45 calendar days
    const weekdays = [];
    for (let i = 0; i < 48; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) weekdays.push(d);
    }
    weekdays.reverse(); // chronological

    const trades = [];
    const journals = {};

    const specs = [
      // Futures
      { assetClass: "futures", account: "Apex-50K", symbol: "ESZ6", base: 6040, tick: 0.25, risk: 4, qtyRange: [1, 2], setup: "pb_vwap" },
      { assetClass: "futures", account: "Apex-50K", symbol: "MNQH6", base: 21450, tick: 0.25, risk: 16, qtyRange: [2, 5], setup: "pb_orb" },
      // Stocks
      { assetClass: "stock", account: "Schwab-Margin", symbol: "NVDA", base: 142.5, tick: 0.05, risk: 1.5, qtyRange: [100, 200], setup: "pb_orb" },
      { assetClass: "stock", account: "Schwab-Margin", symbol: "AAPL", base: 238.0, tick: 0.05, risk: 1.2, qtyRange: [80, 150], setup: "pb_vwap" },
      { assetClass: "stock", account: "Schwab-Margin", symbol: "AMD", base: 136.0, tick: 0.05, risk: 1.4, qtyRange: [100, 180], setup: "pb_range_fade" },
      // Options
      { assetClass: "option", account: "Schwab-Options", symbol: "SPY 261218C605", underlying: "SPY", optionType: "Call", strike: 605, expiration: "2026-12-18", optionStrategy: "Long Call", base: 3.40, tick: 0.05, risk: 0.85, qtyRange: [2, 5], setup: "pb_opt_momo" },
      { assetClass: "option", account: "Schwab-Options", symbol: "QQQ 261218P515", underlying: "QQQ", optionType: "Put", strike: 515, expiration: "2026-12-18", optionStrategy: "CSP", base: 2.65, tick: 0.05, risk: 0.70, qtyRange: [2, 4], setup: "pb_opt_momo" },
      { assetClass: "option", account: "Schwab-Options", symbol: "NVDA 261218C145", underlying: "NVDA", optionType: "Call", strike: 145, expiration: "2026-12-18", optionStrategy: "Long Call", base: 4.10, tick: 0.05, risk: 0.95, qtyRange: [2, 4], setup: "pb_opt_momo" }
    ];

    const moods = ["Great", "Good", "Good", "Neutral", "Tired", "Stressed"];
    const winEmotions = ["Calm", "Confident", "Calm", "Confident"];
    const lossEmotions = ["FOMO", "Hesitant", "Frustrated", "Calm", "Bored"];
    const mistakesPool = ["Early entry", "Chased entry", "Cut winner early", "Off-plan setup", "Overtrading", "Moved stop"];
    const prePlans = [
      "Bias bullish above overnight VWAP. Wait for clean opening range break or first pullback to VWAP before sizing in.",
      "Balanced session expected ahead of macro data. Fade extremes at prior day high/low only with absorption confirmation.",
      "Watch NVDA and SPY leadership off the open. Keep risk capped at 1R per trade and stop trading after 2 consecutive losses.",
      "Focus on patience during the first 10 minutes. Take only A+ Playbook triggers and avoid mid-range chop."
    ];
    const postReviews = [
      "Executed the playbook well today. Let winners reach target instead of micromanaging on the 1-minute chart.",
      "Solid discipline overall. One early entry cost a small scratch, but honored the stop without hesitation.",
      "Caught clean momentum off the open and protected gains into lunch chop. Good day to walk away early.",
      "Felt a bit impatient midday — reviewing the B- setups reinforced why waiting for VWAP confirmation pays."
    ];

    // Pick ~24 active trading days from the recent 34 weekdays
    const activeDays = weekdays.filter((_, idx) => idx % 4 !== 1 || idx > weekdays.length - 6);

    activeDays.forEach((dayDate, dayIdx) => {
      const numTrades = 2 + Math.floor(rand() * 3); // 2-4 trades per active day
      const dateKey = window.TJMetrics.toDateKey(dayDate.toISOString());
      let curHour = 9;
      let curMin = 34 + Math.floor(rand() * 14);

      for (let t = 0; t < numTrades; t++) {
        const sp = pick(specs);
        const side = sp.optionStrategy === "CSP" ? "Short" : (rand() > 0.38 ? "Long" : "Short");
        const qty = sp.qtyRange[0] + Math.floor(rand() * (sp.qtyRange[1] - sp.qtyRange[0] + 1));

        // Realistic ~60% win rate with positive expectancy
        const isWin = rand() < 0.61;
        const followed = isWin ? (rand() < 0.88) : (rand() < 0.52);
        const isUnreviewed = dayIdx === activeDays.length - 1 && t === numTrades - 1;

        const rFactor = isWin
          ? (0.75 + rand() * 1.95)
          : -(0.45 + rand() * 0.95);

        const move = Math.round((rFactor * sp.risk) / sp.tick) * sp.tick;
        const drift = (rand() - 0.5) * sp.base * 0.015;
        const entryPrice = Math.max(sp.tick * 5, Number((Math.round((sp.base + drift) / sp.tick) * sp.tick).toFixed(2)));
        const dir = side === "Long" ? 1 : -1;
        const exitPrice = Math.max(sp.tick, Number((entryPrice + move * dir).toFixed(2)));

        const entryDt = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), curHour, curMin, Math.floor(rand() * 55));
        const holdMins = sp.assetClass === "futures" ? (2 + Math.floor(rand() * 24)) : (8 + Math.floor(rand() * 95));
        const exitDt = new Date(entryDt.getTime() + holdMins * 60000);
        curMin += holdMins + 12 + Math.floor(rand() * 28);
        while (curMin >= 60) { curMin -= 60; curHour++; }
        if (curHour >= 15) { curHour = 14; curMin = 40; }

        const grade = isUnreviewed
          ? ""
          : followed
            ? pick(["A+", "A", "A", "A-", "B+"])
            : pick(["B", "B-", "C"]);

        const mistakes = isUnreviewed || followed
          ? []
          : [pick(mistakesPool)];

        const emotion = isUnreviewed
          ? ""
          : (isWin ? pick(winEmotions) : pick(lossEmotions));

        const setupId = isUnreviewed ? "" : sp.setup;

        trades.push({
          id: `sample_tr_${dayIdx}_${t}`,
          account: sp.account,
          assetClass: sp.assetClass,
          symbol: sp.symbol,
          rootSymbol: sp.underlying || window.TJMetrics.getRootSymbol(sp.symbol, sp.assetClass),
          side,
          qty,
          entryTime: entryDt.toISOString(),
          exitTime: exitDt.toISOString(),
          entryPrice,
          exitPrice,
          commission: sp.assetClass === "stock" ? 0 : null,
          initialRisk: sp.risk,
          optionType: sp.optionType || "",
          strike: sp.strike || "",
          expiration: sp.expiration || "",
          optionStrategy: sp.optionStrategy || "",
          setupId,
          rulesMet: followed ? [0, 1, 2] : [0],
          followedPlan: isUnreviewed ? null : followed,
          grade,
          mistakes,
          emotion,
          notes: isUnreviewed
            ? ""
            : (isWin
              ? "Clean trigger at planned level; held calmly into target zone."
              : (followed ? "Valid setup, stopped cleanly at invalidation — good loss." : "Entered slightly early before candle confirmation.")),
          screenshots: [],
          executions: [
            { time: entryDt.toISOString(), side: side === "Long" ? "Buy" : "Sell", qty, price: entryPrice, orderId: `ORD-${1000 + dayIdx * 10 + t}A` },
            { time: exitDt.toISOString(), side: side === "Long" ? "Sell" : "Buy", qty, price: exitPrice, orderId: `ORD-${1000 + dayIdx * 10 + t}B` }
          ],
          isSample: true
        });
      }

      journals[dateKey] = {
        mood: pick(moods),
        prePlan: pick(prePlans),
        postReview: pick(postReviews),
        screenshots: [],
        updatedAt: dayDate.toISOString(),
        isSample: true
      };
    });

    return { trades, journals };
  }

  window.TJSample = {
    READING_LIST,
    generateSampleData
  };
})();
