/* ==========================================================================
   charts.js — Crisp HiDPI HTML5 Canvas Charts & SVG Gauges (Zero dependencies)
   ========================================================================== */
(function () {
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function setupCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
    const w = Math.max(160, Math.floor(rect.width || 300));
    const h = Math.max(140, Math.floor(rect.height || 220));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function attachTooltip(canvas, getHit) {
    const parent = canvas.parentElement;
    if (!parent) return;
    let tip = parent.querySelector(".chart-tip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tip hidden";
      parent.appendChild(tip);
    }
    canvas.onmousemove = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const hit = getHit(x, y);
      if (!hit) {
        tip.classList.add("hidden");
        return;
      }
      tip.innerHTML = hit.html;
      tip.style.left = Math.max(46, Math.min(r.width - 46, hit.x)) + "px";
      tip.style.top = Math.max(28, hit.y) + "px";
      tip.classList.remove("hidden");
    };
    canvas.onmouseleave = () => tip.classList.add("hidden");
  }

  function niceTicks(minVal, maxVal, count = 5) {
    let lo = minVal, hi = maxVal;
    if (lo === hi) { lo -= 100; hi += 100; }
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
    const span = hi - lo || 1;
    const rawStep = span / count;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const frac = rawStep / pow10;
    let niceFrac = 1;
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 2.5) niceFrac = 2.5;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
    const step = niceFrac * pow10;
    const tMin = Math.floor(lo / step) * step;
    const tMax = Math.ceil(hi / step) * step;
    const ticks = [];
    for (let v = tMin; v <= tMax + step * 0.001; v += step) {
      ticks.push(Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(6)));
    }
    return { min: tMin, max: tMax, ticks };
  }

  /* ---------- 6-Axis Radar Chart (Edge Score) ---------- */
  function drawRadar(canvas, axes) {
    const s = setupCanvas(canvas);
    if (!s || !axes || !axes.length) return;
    const { ctx, w, h } = s;
    const gridCol = cssVar("--grid") || "#e4e6ef";
    const mutedCol = cssVar("--text-2") || "#55566b";
    const accent = cssVar("--accent") || "#6d5dfc";

    const cx = w / 2;
    const cy = h / 2 + 2;
    const radius = Math.max(36, Math.min(w / 2 - 76, h / 2 - 26));
    const n = axes.length;

    // Concentric polygons (25, 50, 75, 100%)
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1].forEach((lvl) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const x = cx + Math.cos(ang) * radius * lvl;
        const y = cy + Math.sin(ang) * radius * lvl;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    });

    // Spokes & labels
    ctx.font = '500 11px "Inter", system-ui, sans-serif';
    ctx.fillStyle = mutedCol;
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x2 = cx + Math.cos(ang) * radius;
      const y2 = cy + Math.sin(ang) * radius;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const cos = Math.cos(ang), sin = Math.sin(ang);
      const lx = cx + cos * (radius + 11);
      const ly = cy + sin * (radius + 11);
      ctx.textAlign = Math.abs(cos) < 0.2 ? "center" : cos > 0 ? "left" : "right";
      ctx.textBaseline = Math.abs(sin) < 0.2 ? "middle" : sin > 0 ? "top" : "bottom";
      ctx.fillText(axes[i].label, lx, ly);
    }

    // Data polygon
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const r = (Math.max(4, axes[i].value) / 100) * radius;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      pts.push({ x, y, label: axes[i].label, value: axes[i].value });
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = accent + "33";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Points
    ctx.fillStyle = accent;
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    attachTooltip(canvas, (mx, my) => {
      let best = null, bestD = 26;
      pts.forEach((p) => {
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < bestD) { bestD = d; best = p; }
      });
      if (!best) return null;
      return { x: best.x, y: best.y, html: `<strong>${best.label}</strong>: ${Math.round(best.value)} / 100` };
    });
  }

  /* ---------- Area / Line Chart ---------- */
  function drawAreaLine(canvas, points, opts = {}) {
    const s = setupCanvas(canvas);
    if (!s) return;
    const { ctx, w, h } = s;
    const gridCol = cssVar("--grid") || "#e4e6ef";
    const mutedCol = cssVar("--muted") || "#8a8ba0";
    const winCol = cssVar("--win-strong") || "#16a34a";
    const lossCol = cssVar("--loss-strong") || "#e5484d";
    const accent = cssVar("--accent") || "#6d5dfc";

    if (!points || !points.length) {
      ctx.fillStyle = mutedCol;
      ctx.font = '500 13px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("No data in selected range", w / 2, h / 2);
      return;
    }

    const pad = { l: 58, r: 16, t: 14, b: 28 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const vals = points.map((p) => p.value);
    const { min, max, ticks } = niceTicks(Math.min(...vals, 0), Math.max(...vals, 0), 4);
    const range = max - min || 1;
    const yFor = (v) => pad.t + ph - ((v - min) / range) * ph;
    const xFor = (i) => points.length === 1 ? pad.l + pw / 2 : pad.l + (i / (points.length - 1)) * pw;
    const fmt = opts.formatVal || ((v) => v.toFixed(0));

    // Grid & Y labels
    ctx.font = '500 11px "Inter", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ticks.forEach((tv) => {
      const y = yFor(tv);
      ctx.strokeStyle = tv === 0 ? mutedCol + "55" : gridCol;
      ctx.lineWidth = tv === 0 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillStyle = mutedCol;
      ctx.fillText(fmt(tv), pad.l - 8, y);
    });

    // X labels
    const step = Math.max(1, Math.ceil(points.length / 5));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = mutedCol;
    for (let i = 0; i < points.length; i += step) {
      ctx.fillText(points[i].label, xFor(i), h - pad.b + 8);
    }

    const lastVal = points[points.length - 1].value;
    const lineCol = opts.forceColor || (opts.drawdown ? lossCol : (lastVal >= 0 ? winCol : lossCol));
    const zeroY = yFor(0);

    // Area fill
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = xFor(i), y = yFor(p.value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(xFor(points.length - 1), zeroY);
    ctx.lineTo(xFor(0), zeroY);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    grad.addColorStop(0, lineCol + "38");
    grad.addColorStop(1, lineCol + "06");
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = xFor(i), y = yFor(p.value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Dots (when <= 35 points)
    if (points.length <= 35) {
      points.forEach((p, i) => {
        ctx.fillStyle = opts.drawdown ? lossCol : (p.value >= 0 ? winCol : lossCol);
        ctx.beginPath();
        ctx.arc(xFor(i), yFor(p.value), 3.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    attachTooltip(canvas, (mx) => {
      if (mx < pad.l - 10 || mx > w - pad.r + 10) return null;
      let idx = 0, bestD = Infinity;
      for (let i = 0; i < points.length; i++) {
        const d = Math.abs(xFor(i) - mx);
        if (d < bestD) { bestD = d; idx = i; }
      }
      const p = points[idx];
      return {
        x: xFor(idx),
        y: yFor(p.value),
        html: `<strong>${p.label}</strong><br>${fmt(p.value)}`
      };
    });
  }

  /* ---------- Dual Line Comparison Chart (Progress Tracker) ---------- */
  function drawDualLine(canvas, labels, seriesA, seriesB, opts = {}) {
    const s = setupCanvas(canvas);
    if (!s) return;
    const { ctx, w, h } = s;
    const gridCol = cssVar("--grid") || "#e4e6ef";
    const mutedCol = cssVar("--muted") || "#8a8ba0";
    const colA = cssVar("--win-strong") || "#16a34a";
    const colB = cssVar("--accent") || "#6d5dfc";

    if (!labels || !labels.length) {
      ctx.fillStyle = mutedCol;
      ctx.font = '500 13px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("No data in selected range", w / 2, h / 2);
      return;
    }

    const pad = { l: 58, r: 16, t: 26, b: 28 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const allVals = [...seriesA, ...seriesB, 0];
    const { min, max, ticks } = niceTicks(Math.min(...allVals), Math.max(...allVals), 4);
    const range = max - min || 1;
    const yFor = (v) => pad.t + ph - ((v - min) / range) * ph;
    const xFor = (i) => labels.length === 1 ? pad.l + pw / 2 : pad.l + (i / (labels.length - 1)) * pw;
    const fmt = opts.formatVal || ((v) => v.toFixed(0));

    // Legend top-right
    ctx.font = '600 11px "Inter", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = colA;
    ctx.fillRect(pad.l, 7, 12, 3);
    ctx.fillStyle = cssVar("--text-2") || "#555";
    ctx.fillText(opts.labelA || "Followed plan", pad.l + 17, 8);
    ctx.fillStyle = colB;
    ctx.fillRect(pad.l + 122, 7, 12, 3);
    ctx.fillStyle = cssVar("--text-2") || "#555";
    ctx.fillText(opts.labelB || "All trades", pad.l + 139, 8);

    // Grid
    ctx.font = '500 11px "Inter", system-ui, sans-serif';
    ctx.textAlign = "right";
    ticks.forEach((tv) => {
      const y = yFor(tv);
      ctx.strokeStyle = tv === 0 ? mutedCol + "55" : gridCol;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillStyle = mutedCol;
      ctx.fillText(fmt(tv), pad.l - 8, y);
    });

    const step = Math.max(1, Math.ceil(labels.length / 6));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = mutedCol;
    for (let i = 0; i < labels.length; i += step) {
      ctx.fillText(labels[i], xFor(i), h - pad.b + 8);
    }

    const drawPath = (arr, color, dashed) => {
      ctx.save();
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = xFor(i), y = yFor(v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    };
    drawPath(seriesB, colB, true);
    drawPath(seriesA, colA, false);

    attachTooltip(canvas, (mx) => {
      if (mx < pad.l - 10 || mx > w - pad.r + 10) return null;
      let idx = 0, bestD = Infinity;
      for (let i = 0; i < labels.length; i++) {
        const d = Math.abs(xFor(i) - mx);
        if (d < bestD) { bestD = d; idx = i; }
      }
      return {
        x: xFor(idx),
        y: Math.min(yFor(seriesA[idx]), yFor(seriesB[idx])),
        html: `<strong>${labels[idx]}</strong><br>${opts.labelA || "Followed"}: ${fmt(seriesA[idx])}<br>${opts.labelB || "All"}: ${fmt(seriesB[idx])}`
      };
    });
  }

  /* ---------- Bar Chart (Daily P&L & Report Breakdowns) ---------- */
  function drawBar(canvas, items, opts = {}) {
    const s = setupCanvas(canvas);
    if (!s) return;
    const { ctx, w, h } = s;
    const gridCol = cssVar("--grid") || "#e4e6ef";
    const mutedCol = cssVar("--muted") || "#8a8ba0";
    const winCol = cssVar("--win-strong") || "#16a34a";
    const lossCol = cssVar("--loss-strong") || "#e5484d";

    if (!items || !items.length) {
      ctx.fillStyle = mutedCol;
      ctx.font = '500 13px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("No data in selected range", w / 2, h / 2);
      return;
    }

    const pad = { l: 58, r: 14, t: 14, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const vals = items.map((d) => d.value);
    const { min, max, ticks } = niceTicks(Math.min(...vals, 0), Math.max(...vals, 0), 4);
    const range = max - min || 1;
    const yFor = (v) => pad.t + ph - ((v - min) / range) * ph;
    const zeroY = yFor(0);
    const fmt = opts.formatVal || ((v) => v.toFixed(0));

    ctx.font = '500 11px "Inter", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ticks.forEach((tv) => {
      const y = yFor(tv);
      ctx.strokeStyle = tv === 0 ? mutedCol + "55" : gridCol;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillStyle = mutedCol;
      ctx.fillText(fmt(tv), pad.l - 8, y);
    });

    const slotW = pw / items.length;
    const barW = Math.max(6, Math.min(36, slotW * 0.62));
    const rects = [];

    items.forEach((d, i) => {
      const cx = pad.l + slotW * i + slotW / 2;
      const x = cx - barW / 2;
      const yVal = yFor(d.value);
      const top = Math.min(zeroY, yVal);
      const bh = Math.max(2, Math.abs(yVal - zeroY));
      ctx.fillStyle = d.value >= 0 ? winCol : lossCol;

      // Rounded bar
      const r = Math.min(4, barW / 3, bh / 2);
      ctx.beginPath();
      ctx.roundRect(x, top, barW, bh, d.value >= 0 ? [r, r, 0, 0] : [0, 0, r, r]);
      ctx.fill();

      rects.push({ x, y: top, w: barW, h: bh, cx, item: d });
    });

    // X labels
    const maxLabels = Math.max(3, Math.floor(pw / 66));
    const step = Math.max(1, Math.ceil(items.length / maxLabels));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = mutedCol;
    for (let i = 0; i < items.length; i += step) {
      const lbl = items[i].label.length > 13 ? items[i].label.slice(0, 12) + "…" : items[i].label;
      ctx.fillText(lbl, rects[i].cx, h - pad.b + 8);
    }

    attachTooltip(canvas, (mx) => {
      if (mx < pad.l || mx > w - pad.r) return null;
      const idx = Math.floor((mx - pad.l) / slotW);
      if (idx < 0 || idx >= rects.length) return null;
      const r = rects[idx];
      const extra = r.item.sub ? `<br><span style="opacity:.8">${r.item.sub}</span>` : "";
      return {
        x: r.cx,
        y: r.item.value >= 0 ? r.y : r.y + r.h,
        html: `<strong>${r.item.label}</strong><br>${fmt(r.item.value)}${extra}`
      };
    });
  }

  /* ---------- SVG Gauges & Intraday Sparkline ---------- */
  function renderSemiGauge(wins, flat, losses) {
    const total = wins + flat + losses;
    const r = 30;
    const circ = Math.PI * r; // half circle arc length
    const wFrac = total ? wins / total : 0;
    const fFrac = total ? flat / total : 0;
    const lFrac = total ? losses / total : 0;

    const wLen = wFrac * circ;
    const fLen = fFrac * circ;
    const lLen = lFrac * circ;

    return `
      <div class="kpi-gauge">
        <svg viewBox="0 0 80 46" width="78" height="44" aria-hidden="true">
          <path d="M 10 40 A 30 30 0 0 1 70 40" fill="none" stroke="var(--border)" stroke-width="7" stroke-linecap="round"/>
          ${total ? `
            <path d="M 10 40 A 30 30 0 0 1 70 40" fill="none" stroke="var(--win-strong)" stroke-width="7"
              stroke-dasharray="${wLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="0"/>
            ${fLen > 0 ? `<path d="M 10 40 A 30 30 0 0 1 70 40" fill="none" stroke="var(--muted)" stroke-width="7"
              stroke-dasharray="${fLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-wLen).toFixed(1)}"/>` : ""}
            <path d="M 10 40 A 30 30 0 0 1 70 40" fill="none" stroke="var(--loss-strong)" stroke-width="7"
              stroke-dasharray="${lLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(wLen + fLen)).toFixed(1)}"/>
          ` : ""}
        </svg>
        <div class="gauge-counts">
          <span class="pos">${wins}</span>
          <span class="muted">${flat}</span>
          <span class="neg">${losses}</span>
        </div>
      </div>
    `;
  }

  function renderRingGauge(grossWin, grossLoss) {
    const total = grossWin + grossLoss;
    const r = 20;
    const circ = 2 * Math.PI * r;
    const wLen = total ? (grossWin / total) * circ : 0;
    const lLen = total ? (grossLoss / total) * circ : 0;
    return `
      <div class="kpi-gauge">
        <svg viewBox="0 0 54 54" width="52" height="52" aria-hidden="true">
          <circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--border)" stroke-width="6.5"/>
          ${total ? `
            <circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--win-strong)" stroke-width="6.5"
              stroke-dasharray="${wLen.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 27 27)"/>
            <circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--loss-strong)" stroke-width="6.5"
              stroke-dasharray="${lLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-wLen).toFixed(1)}" transform="rotate(-90 27 27)"/>
          ` : ""}
        </svg>
      </div>
    `;
  }

  function renderSparkline(trades) {
    if (!trades || !trades.length) {
      return `<span class="muted" style="font-size:12px;">No trades logged</span>`;
    }
    const sorted = [...trades].sort((a, b) => new Date(a.entryTime) - new Date(b.entryTime));
    const vals = [0];
    let cum = 0;
    sorted.forEach((t) => { cum += t.netPnl; vals.push(cum); });
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const w = 196, h = 86, pad = 8;
    const pts = vals.map((v, i) => {
      const x = pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
      const y = pad + (h - pad * 2) - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const zeroY = pad + (h - pad * 2) - ((0 - min) / span) * (h - pad * 2);
    const col = cum >= 0 ? "var(--win-strong)" : "var(--loss-strong)";
    const areaPts = `${pts[0].split(",")[0]},${zeroY.toFixed(1)} ${pts.join(" ")} ${pts[pts.length - 1].split(",")[0]},${zeroY.toFixed(1)}`;
    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" aria-hidden="true">
        <line x1="${pad}" y1="${zeroY.toFixed(1)}" x2="${w - pad}" y2="${zeroY.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <polygon points="${areaPts}" fill="${col}" opacity="0.16"/>
        <polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>
    `;
  }

  window.TJCharts = {
    drawRadar,
    drawAreaLine,
    drawDualLine,
    drawBar,
    renderSemiGauge,
    renderRingGauge,
    renderSparkline
  };
})();
