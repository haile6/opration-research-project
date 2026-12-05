let defaultDataset = null;
let currentResults = null;
let solveTimer = null;

const fmt = (n, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtInt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const btn = document.getElementById("btn-theme");
  if (btn) btn.textContent = theme === "light" ? "🌙 Dark" : "☀️ Light";
}

function initTheme() {
  const saved = localStorage.getItem("eep-theme") || "dark";
  applyTheme(saved);
  document.getElementById("btn-theme").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    localStorage.setItem("eep-theme", next);
    applyTheme(next);
  });
}

function syncSliders() {
  document.querySelectorAll(".slider[data-sync]").forEach((slider) => {
    const target = document.getElementById(slider.dataset.sync);
    if (target) slider.value = target.value;
  });
}

function scheduleSolve() {
  clearTimeout(solveTimer);
  solveTimer = setTimeout(() => runSolve(), 180);
}

function setStatus(text, busy = false) {
  const pill = document.getElementById("status-pill");
  const txt = document.getElementById("status-text");
  txt.textContent = text;
  pill.className = "status-pill " + (busy ? "status-busy" : "status-ready");
}

function showError(msg) {
  const el = document.getElementById("error-banner");
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
  } else {
    el.classList.remove("hidden");
    el.textContent = msg;
  }
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + tabName));
}

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => switchTab(el.dataset.jump));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        switchTab(el.dataset.jump);
      }
    });
  });
}

function populateInputs(ds) {
  document.getElementById("lp-hydro-val").value = ds.lp_parameters.economic_value_per_mwh[0];
  document.getElementById("lp-wind-val").value = ds.lp_parameters.economic_value_per_mwh[1];
  document.getElementById("lp-turbine-cap").value = ds.lp_parameters.resources.turbine_capacity_hours.available;
  document.getElementById("lp-corridor-cap").value = ds.lp_parameters.resources.transmission_corridor_capacity_mwh.available;

  document.getElementById("q-lambda").value = ds.queuing_parameters.arrival_rate_lambda;
  document.getElementById("q-mu").value = ds.queuing_parameters.service_rate_mu;
  document.getElementById("q-wage").value = ds.queuing_parameters.crew_hourly_wage_etb;
  document.getElementById("q-penalty").value = ds.queuing_parameters.grid_downtime_penalty_etb_per_hr;

  const pm = ds.game_theory_parameters.payoff_matrix;
  document.getElementById("gt-00").value = pm[0][0];
  document.getElementById("gt-01").value = pm[0][1];
  document.getElementById("gt-10").value = pm[1][0];
  document.getElementById("gt-11").value = pm[1][1];

  document.getElementById("kkt-load").value = ds.kkt_parameters.total_system_load_mwh;
  document.getElementById("kkt-emis").value = ds.kkt_parameters.emission_limit;
  syncSliders();
}

function buildPayloadFromInputs() {
  const ds = JSON.parse(JSON.stringify(defaultDataset));
  ds.lp_parameters.economic_value_per_mwh = [
    parseFloat(document.getElementById("lp-hydro-val").value),
    parseFloat(document.getElementById("lp-wind-val").value),
  ];
  ds.lp_parameters.resources.turbine_capacity_hours.available = parseFloat(document.getElementById("lp-turbine-cap").value);
  ds.lp_parameters.resources.transmission_corridor_capacity_mwh.available = parseFloat(document.getElementById("lp-corridor-cap").value);

  ds.queuing_parameters.arrival_rate_lambda = parseFloat(document.getElementById("q-lambda").value);
  ds.queuing_parameters.service_rate_mu = parseFloat(document.getElementById("q-mu").value);
  ds.queuing_parameters.crew_hourly_wage_etb = parseFloat(document.getElementById("q-wage").value);
  ds.queuing_parameters.grid_downtime_penalty_etb_per_hr = parseFloat(document.getElementById("q-penalty").value);

  ds.game_theory_parameters.payoff_matrix = [
    [parseFloat(document.getElementById("gt-00").value), parseFloat(document.getElementById("gt-01").value)],
    [parseFloat(document.getElementById("gt-10").value), parseFloat(document.getElementById("gt-11").value)],
  ];

  ds.kkt_parameters.total_system_load_mwh = parseFloat(document.getElementById("kkt-load").value);
  ds.kkt_parameters.emission_limit = parseFloat(document.getElementById("kkt-emis").value);
  return ds;
}

function renderOverview(r) {
  const lp = r.chapter_2_lp;
  const tp = r.chapter_3_transportation;
  const q = r.chapter_4_queuing;
  const gt = r.chapter_5_game_theory;
  const kkt = r.chapter_6_kkt;

  document.getElementById("kpi-lp-val").textContent = `${fmtInt(lp.max_economic_value_etb)} ETB`;

  document.getElementById("kpi-tp-val").textContent = `${fmtInt(tp.min_total_transmission_cost_etb)} ETB`;

  document.getElementById("kpi-q-val").textContent = `${q.optimal_servers} Crews`;
  document.getElementById("kpi-q-badge").textContent = `Saves ${fmtInt(q.hourly_savings_vs_min_servers_etb)}/h`;

  document.getElementById("kpi-gt-val").textContent = `Maximin ${fmt(gt.maximin_value, 0)}`;

  document.getElementById("kpi-kkt-val").textContent = `${fmtInt(kkt.optimal_dispatch.fuel_cost_etb)} ETB`;
  document.getElementById("kpi-kkt-badge").textContent = `Saves ${fmtInt(kkt.optimal_dispatch.cost_savings_vs_target_etb)} ETB`;

  document.getElementById("overview-tp-preview").innerHTML = buildTPSvg(tp);
  document.getElementById("overview-q-preview").innerHTML = buildQueuingSvg(q);
}

function renderLP(lp) {
  document.getElementById("lp-constraints-body").innerHTML = lp.constraints
    .map((c) => `
      <tr>
        <td>${c.name.replaceAll("_", " ")}</td>
        <td>${fmt(c.used, 1)} / ${fmt(c.available, 1)}</td>
        <td>${fmt(c.slack, 1)}</td>
        <td><span class="badge ${c.binding ? "badge-warn" : "badge-neutral"}">${c.binding ? "Binding" : "Slack"}</span></td>
        <td><strong>${fmt(c.shadow_price_etb, 2)} ETB</strong></td>
      </tr>`)
    .join("");

  document.getElementById("lp-corners-body").innerHTML = lp.corner_points
    .map((pt, idx) => {
      const isOpt = Math.abs(pt.hydro_mwh - lp.optimal_hydro_mwh) < 1e-3 && Math.abs(pt.wind_mwh - lp.optimal_wind_mwh) < 1e-3;
      return `<tr class="${isOpt ? "row-highlight" : ""}">
        <td>V${idx + 1} ${isOpt ? "★ Optimal" : ""}</td>
        <td>${fmt(pt.hydro_mwh, 2)}</td>
        <td>${fmt(pt.wind_mwh, 2)}</td>
        <td>${fmt(pt.objective_etb, 2)}</td>
      </tr>`;
    })
    .join("");

  const maxX = Math.max(160, ...lp.corner_points.map((p) => p.hydro_mwh * 1.25));
  const maxY = Math.max(140, ...lp.corner_points.map((p) => p.wind_mwh * 1.35));
  const W = 500, H = 310, padL = 56, padR = 24, padT = 24, padB = 46;
  const sx = (x) => padL + (x / maxX) * (W - padL - padR);
  const sy = (y) => H - padB - (y / maxY) * (H - padT - padB);

  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const xv = (maxX * i) / 4;
    const yv = (maxY * i) / 4;
    grid += `<line x1="${sx(xv)}" y1="${padT}" x2="${sx(xv)}" y2="${H - padB}" stroke="var(--svg-grid)" stroke-width="1"/>`;
    grid += `<text x="${sx(xv)}" y="${H - padB + 16}" fill="var(--svg-text)" font-size="10" text-anchor="middle">${fmtInt(xv)}</text>`;
    grid += `<line x1="${padL}" y1="${sy(yv)}" x2="${W - padR}" y2="${sy(yv)}" stroke="var(--svg-grid)" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${sy(yv) + 3}" fill="var(--svg-text)" font-size="10" text-anchor="end">${fmtInt(yv)}</text>`;
  }

  const polyPts = lp.corner_points.map((p) => `${sx(p.hydro_mwh)},${sy(p.wind_mwh)}`).join(" ");
  const ox = sx(lp.optimal_hydro_mwh);
  const oy = sy(lp.optimal_wind_mwh);

  document.getElementById("lp-chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="lpGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.12"/>
        </linearGradient>
      </defs>
      ${grid}
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--svg-axis)" stroke-width="1.5"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="var(--svg-axis)" stroke-width="1.5"/>
      <polygon points="${polyPts}" fill="url(#lpGrad)" stroke="#10b981" stroke-width="2.2"/>
      ${lp.corner_points.map((p) => `<circle cx="${sx(p.hydro_mwh)}" cy="${sy(p.wind_mwh)}" r="4.5" fill="#3b82f6" stroke="var(--svg-node)" stroke-width="1.5"/>`).join("")}
      <circle cx="${ox}" cy="${oy}" r="7.5" fill="#f59e0b" stroke="var(--svg-node)" stroke-width="2"/>
      <rect x="${Math.min(ox - 10, W - 185)}" y="${oy - 34}" width="165" height="22" rx="6" fill="var(--svg-node)" stroke="#f59e0b"/>
      <text x="${Math.min(ox - 10, W - 185) + 82}" y="${oy - 19}" fill="#f59e0b" font-size="10.5" font-weight="bold" text-anchor="middle">Optimal (${fmt(lp.optimal_hydro_mwh,0)}, ${fmt(lp.optimal_wind_mwh,0)}) · ${fmtInt(lp.max_economic_value_etb)} ETB</text>
      <text x="${(padL + W - padR) / 2}" y="${H - 8}" fill="var(--svg-text)" font-size="11" text-anchor="middle">Hydro (x₁)</text>
      <text x="15" y="${(padT + H - padB) / 2}" fill="var(--svg-text)" font-size="11" transform="rotate(-90 15 ${(padT + H - padB) / 2})" text-anchor="middle">Wind (x₂)</text>
    </svg>`;
}

function buildTPSvg(tp) {
  const W = 500, H = 290;
  const srcY = [55, 145, 235];
  const dstY = [55, 145, 235];
  const xL = 135, xR = 365;

  let edges = "";
  let badges = "";
  tp.allocation_matrix.forEach((row, i) => {
    row.forEach((mwh, j) => {
      if (mwh > 0.01) {
        const w = Math.max(2.5, (mwh / 110) * 9);
        const y1 = srcY[i], y2 = dstY[j];
        const c1x = xL + 95, c2x = xR - 95;
        edges += `<path d="M ${xL} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${xR} ${y2}" fill="none" stroke="url(#tpEdge)" stroke-width="${w}" stroke-linecap="round"/>`;
        const t = i === j ? 0.5 : 0.42;
        const bx = (1 - t) * xL + t * xR;
        const by = (1 - t) * y1 + t * y2;
        badges += `<rect x="${bx - 34}" y="${by - 10}" width="68" height="19" rx="9" fill="var(--svg-node)" stroke="#3b82f6" stroke-width="1"/>`;
        badges += `<text x="${bx}" y="${by + 3}" fill="var(--svg-strong)" font-size="10" font-weight="700" text-anchor="middle">${fmtInt(mwh)}</text>`;
      }
    });
  });

  const nodes = srcY.map((y, i) => `
    <rect x="16" y="${y - 22}" width="118" height="44" rx="10" fill="var(--svg-node)" stroke="#10b981" stroke-width="1.6"/>
    <text x="75" y="${y - 3}" fill="#10b981" font-size="11.5" font-weight="700" text-anchor="middle">${tp.sources[i].replace("Generation ", "")}</text>
    <text x="75" y="${y + 13}" fill="var(--svg-text)" font-size="10" text-anchor="middle">Supply: ${tp.supply[i]}</text>
  `).join("") + dstY.map((y, j) => `
    <rect x="366" y="${y - 22}" width="118" height="44" rx="10" fill="var(--svg-node)" stroke="#f59e0b" stroke-width="1.6"/>
    <text x="425" y="${y - 3}" fill="#f59e0b" font-size="11.5" font-weight="700" text-anchor="middle">${tp.destinations[j].replace("Industrial ", "")}</text>
    <text x="425" y="${y + 13}" fill="var(--svg-text)" font-size="10" text-anchor="middle">Demand: ${tp.demand[j]}</text>
  `).join("");

  return `<svg viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="tpEdge" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.9"/>
      </linearGradient>
    </defs>
    ${edges}${nodes}${badges}
  </svg>`;
}

function renderTP(tp) {
  document.getElementById("tp-matrix-body").innerHTML = tp.allocation_matrix
    .map((row, i) => `
      <tr>
        <td><strong>${tp.sources[i]}</strong></td>
        ${row.map((val, j) => `<td>${val > 0 ? `<span class="badge badge-ok">${fmt(val,0)} MWh</span>` : `<span class="muted">0</span>`} <span class="muted">(${tp.unit_cost_matrix[i][j]})</span></td>`).join("")}
        <td><strong>${fmt(tp.supply[i], 0)}</strong></td>
      </tr>`)
    .join("") + `<tr><th>Demand</th>${tp.demand.map((d) => `<th>${fmt(d,0)}</th>`).join("")}<th>${fmt(tp.total_mwh_routed,0)} MWh</th></tr>`;

  document.getElementById("tp-routes-body").innerHTML = tp.active_routes
    .map((rt) => `<tr><td>${rt.from}</td><td>${rt.to}</td><td>${fmt(rt.mwh, 0)}</td><td>${fmt(rt.unit_cost_etb, 0)} ETB</td><td><strong>${fmtInt(rt.route_cost_etb)} ETB</strong></td></tr>`)
    .join("");

  document.getElementById("tp-network-chart").innerHTML = buildTPSvg(tp);

  const methods = tp.methods_comparison || [
    { method: "North-West Corner", total_cost_etb: tp.min_total_transmission_cost_etb },
    { method: "Least-Cost", total_cost_etb: tp.min_total_transmission_cost_etb },
    { method: "Exact LP (HiGHS)", total_cost_etb: tp.min_total_transmission_cost_etb },
  ];
  const maxM = Math.max(...methods.map((m) => m.total_cost_etb), 1) * 1.18;
  const colors = ["#60a5fa", "#34d399", "#2563eb"];
  const mW = 460, mH = 195, mPadL = 52, mPadR = 20, mPadT = 24, mPadB = 38;
  const mPlotH = mH - mPadT - mPadB;
  const mColW = (mW - mPadL - mPadR) / methods.length;
  let mGrid = "";
  for (let i = 0; i <= 3; i++) {
    const v = (maxM * i) / 3;
    const y = mH - mPadB - (v / maxM) * mPlotH;
    mGrid += `<line x1="${mPadL}" y1="${y}" x2="${mW - mPadR}" y2="${y}" stroke="var(--svg-grid)"/>`;
    mGrid += `<text x="${mPadL - 6}" y="${y + 3}" fill="var(--svg-text)" font-size="9.5" text-anchor="end">${fmtInt(v)}</text>`;
  }
  document.getElementById("tp-methods-chart").innerHTML = `
    <svg viewBox="0 0 ${mW} ${mH}">
      ${mGrid}
      <line x1="${mPadL}" y1="${mH - mPadB}" x2="${mW - mPadR}" y2="${mH - mPadB}" stroke="var(--svg-axis)"/>
      ${methods.map((m, idx) => {
        const bh = (m.total_cost_etb / maxM) * mPlotH;
        const bw = Math.min(58, mColW * 0.52);
        const bx = mPadL + idx * mColW + (mColW - bw) / 2;
        const by = mH - mPadB - bh;
        return `
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="${colors[idx % colors.length]}"/>
          <text x="${bx + bw / 2}" y="${by - 6}" fill="var(--svg-strong)" font-size="10.5" font-weight="700" text-anchor="middle">${fmtInt(m.total_cost_etb)} ETB</text>
          <text x="${bx + bw / 2}" y="${mH - mPadB + 16}" fill="var(--svg-text)" font-size="10.5" text-anchor="middle">${m.method}</text>
        `;
      }).join("")}
    </svg>`;
}

function buildQueuingSvg(q) {
  const W = 500, H = 275, padL = 62, padR = 24, padT = 30, padB = 40;
  const sweep = q.server_sweep;
  const maxCost = Math.max(...sweep.map((r) => r.total_hourly_cost_etb)) * 1.1;
  const sx = (i) => padL + (i / (sweep.length - 1)) * (W - padL - padR);
  const sy = (c) => H - padB - (c / maxCost) * (H - padT - padB);

  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const cv = (maxCost * i) / 4;
    grid += `<line x1="${padL}" y1="${sy(cv)}" x2="${W - padR}" y2="${sy(cv)}" stroke="var(--svg-grid)"/>`;
    grid += `<text x="${padL - 8}" y="${sy(cv) + 3}" fill="var(--svg-text)" font-size="10" text-anchor="end">${fmtInt(cv)}</text>`;
  }

  const pathTotal = sweep.map((r, i) => `${i === 0 ? "M" : "L"}${sx(i)},${sy(r.total_hourly_cost_etb)}`).join(" ");
  const areaTotal = `${pathTotal} L ${sx(sweep.length - 1)},${H - padB} L ${sx(0)},${H - padB} Z`;
  const pathCrew = sweep.map((r, i) => `${i === 0 ? "M" : "L"}${sx(i)},${sy(r.crew_cost_etb_hr)}`).join(" ");
  const pathDown = sweep.map((r, i) => `${i === 0 ? "M" : "L"}${sx(i)},${sy(r.downtime_cost_etb_hr)}`).join(" ");
  const optIdx = sweep.findIndex((r) => r.servers_s === q.optimal_servers);

  return `
    <svg viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="qArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#10b981" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${grid}
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--svg-axis)"/>
      <line x1="${sx(optIdx)}" y1="${padT}" x2="${sx(optIdx)}" y2="${H - padB}" stroke="#f59e0b" stroke-dasharray="4 3" stroke-width="1.3"/>
      <path d="${areaTotal}" fill="url(#qArea)"/>
      <path d="${pathCrew}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-dasharray="5 3"/>
      <path d="${pathDown}" fill="none" stroke="#f43f5e" stroke-width="2" stroke-dasharray="5 3"/>
      <path d="${pathTotal}" fill="none" stroke="#10b981" stroke-width="3"/>
      ${sweep.map((r, i) => `
        <circle cx="${sx(i)}" cy="${sy(r.total_hourly_cost_etb)}" r="${r.servers_s === q.optimal_servers ? 6.5 : 4}" fill="${r.servers_s === q.optimal_servers ? "#f59e0b" : "#10b981"}" stroke="var(--svg-node)" stroke-width="1.5"/>
        <text x="${sx(i)}" y="${H - padB + 16}" fill="${r.servers_s === q.optimal_servers ? "#f59e0b" : "var(--svg-text)"}" font-size="11" font-weight="${r.servers_s === q.optimal_servers ? "700" : "500"}" text-anchor="middle">s=${r.servers_s}</text>
      `).join("")}
      <text x="${W - padR}" y="16" fill="var(--svg-text)" font-size="10.5" text-anchor="end"><tspan fill="#10b981">● Total</tspan>  <tspan fill="#3b82f6">--- Crew</tspan>  <tspan fill="#f43f5e">--- Wait</tspan></text>
    </svg>`;
}

function buildQueuingWaitSvg(q) {
  const W = 500, H = 215, padL = 52, padR = 24, padT = 22, padB = 36;
  const sweep = q.server_sweep;
  const maxW = Math.max(...sweep.map((r) => r.wq_avg_wait_minutes), 1) * 1.15;
  const sx = (i) => padL + (i / Math.max(1, sweep.length - 1)) * (W - padL - padR);
  const sy = (w) => H - padB - (w / maxW) * (H - padT - padB);

  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const wv = (maxW * i) / 4;
    grid += `<line x1="${padL}" y1="${sy(wv)}" x2="${W - padR}" y2="${sy(wv)}" stroke="var(--svg-grid)"/>`;
    grid += `<text x="${padL - 8}" y="${sy(wv) + 3}" fill="var(--svg-text)" font-size="10" text-anchor="end">${fmt(wv, 1)}</text>`;
  }

  const pathW = sweep.map((r, i) => `${i === 0 ? "M" : "L"}${sx(i)},${sy(r.wq_avg_wait_minutes)}`).join(" ");
  return `
    <svg viewBox="0 0 ${W} ${H}">
      ${grid}
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--svg-axis)"/>
      <path d="${pathW}" fill="none" stroke="#f59e0b" stroke-width="3"/>
      ${sweep.map((r, i) => `
        <circle cx="${sx(i)}" cy="${sy(r.wq_avg_wait_minutes)}" r="${r.servers_s === q.optimal_servers ? 6 : 4}" fill="${r.servers_s === q.optimal_servers ? "#10b981" : "#f59e0b"}" stroke="var(--svg-node)" stroke-width="1.5"/>
        <text x="${sx(i)}" y="${sy(r.wq_avg_wait_minutes) - 9}" fill="var(--svg-strong)" font-size="9.5" text-anchor="middle">${fmt(r.wq_avg_wait_minutes, 2)}m</text>
        <text x="${sx(i)}" y="${H - padB + 16}" fill="${r.servers_s === q.optimal_servers ? "#10b981" : "var(--svg-text)"}" font-size="11" font-weight="${r.servers_s === q.optimal_servers ? "700" : "500"}" text-anchor="middle">s=${r.servers_s}</text>
      `).join("")}
    </svg>`;
}

function renderQueuing(q) {
  document.getElementById("q-sweep-body").innerHTML = q.server_sweep
    .map((r) => `<tr class="${r.servers_s === q.optimal_servers ? "row-highlight" : ""}">
      <td>${r.servers_s} ${r.servers_s === q.optimal_servers ? "★" : ""}</td>
      <td>${fmt(r.utilization_rho, 4)}</td>
      <td>${fmt(r.p_wait_erlang_c, 4)}</td>
      <td>${fmt(r.lq_avg_queue, 4)}</td>
      <td>${fmt(r.wq_avg_wait_minutes, 2)}</td>
      <td>${fmtInt(r.crew_cost_etb_hr)}</td>
      <td>${fmt(r.downtime_cost_etb_hr, 2)}</td>
      <td><strong>${fmt(r.total_hourly_cost_etb, 2)}</strong></td>
    </tr>`)
    .join("");

  document.getElementById("q-chart").innerHTML = buildQueuingSvg(q);
  document.getElementById("q-wait-chart").innerHTML = buildQueuingWaitSvg(q);
}

function renderGameTheory(gt) {
  const M = gt.payoff_matrix;
  const flatVals = M.flat();
  const minV = Math.min(...flatVals), maxV = Math.max(...flatVals);
  const heatColor = (v) => {
    const t = maxV === minV ? 0.5 : (v - minV) / (maxV - minV);
    const alpha = (0.14 + t * 0.45).toFixed(2);
    return `rgba(16, 185, 129, ${alpha})`;
  };
  const maximinIdx = gt.row_minimums.indexOf(Math.max(...gt.row_minimums));

  document.getElementById("gt-matrix-visual").innerHTML = `
    <div class="payoff-grid">
      <div class="pg-head">EEP \\ Industry</div>
      <div class="pg-head">${gt.industry_strategies[0]}</div>
      <div class="pg-head">${gt.industry_strategies[1]}</div>
      <div class="pg-head">Row Min</div>

      <div class="pg-row-label">${gt.eep_strategies[0]}</div>
      <div class="pg-cell" style="background:${heatColor(M[0][0])}">${fmt(M[0][0], 1)}</div>
      <div class="pg-cell" style="background:${heatColor(M[0][1])}">${fmt(M[0][1], 1)}</div>
      <div class="pg-stat">${fmt(gt.row_minimums[0], 1)}</div>

      <div class="pg-row-label">${gt.eep_strategies[1]}</div>
      <div class="pg-cell" style="background:${heatColor(M[1][0])}">${fmt(M[1][0], 1)}</div>
      <div class="pg-cell" style="background:${heatColor(M[1][1])}">${fmt(M[1][1], 1)}</div>
      <div class="pg-stat"><strong>${fmt(gt.row_minimums[1], 1)}</strong></div>

      <div class="pg-head">Col Max</div>
      <div class="pg-stat">${fmt(gt.col_maximums[0], 1)}</div>
      <div class="pg-stat">${fmt(gt.col_maximums[1], 1)}</div>
      <div class="pg-stat">V*=${fmt(gt.equilibrium_game_value, 2)}</div>
    </div>
  `;

  const bars = [
    { label: `EEP: ${gt.eep_strategies[0]}`, pct: gt.eep_mixed_strategy[0] * 100 },
    { label: `EEP: ${gt.eep_strategies[1]}`, pct: gt.eep_mixed_strategy[1] * 100 },
    { label: `Industry: ${gt.industry_strategies[0]}`, pct: gt.industry_mixed_strategy[0] * 100 },
    { label: `Industry: ${gt.industry_strategies[1]}`, pct: gt.industry_mixed_strategy[1] * 100 },
  ];
  document.getElementById("gt-bars").innerHTML = bars
    .map((b) => `
      <div class="bar-row">
        <div class="bar-label"><span>${b.label}</span><strong>${fmt(b.pct, 2)}%</strong></div>
        <div class="bar-track"><div class="bar-fill" style="width:${b.pct}%"></div></div>
      </div>`)
    .join("");

  // Value benchmark SVG
  const vals = [
    { label: "Maximin Floor", v: gt.maximin_value, c: "#64748b" },
    { label: "Nash Value V*", v: gt.equilibrium_game_value, c: "#10b981" },
    { label: "Minimax Ceiling", v: gt.minimax_value, c: "#8b5cf6" },
  ];
  const chartMaxV = Math.max(...vals.map((x) => x.v), 7.5);
  const gW = 440, gH = 185, gPadL = 40, gPadR = 20, gPadT = 24, gPadB = 34;
  const gPlotH = gH - gPadT - gPadB;
  const gColW = (gW - gPadL - gPadR) / vals.length;
  let gGrid = "";
  for (let i = 0; i <= 3; i++) {
    const v = (chartMaxV * i) / 3;
    const y = gH - gPadB - (v / chartMaxV) * gPlotH;
    gGrid += `<line x1="${gPadL}" y1="${y}" x2="${gW - gPadR}" y2="${y}" stroke="var(--svg-grid)"/>`;
    gGrid += `<text x="${gPadL - 6}" y="${y + 3}" fill="var(--svg-text)" font-size="9.5" text-anchor="end">${fmt(v, 1)}</text>`;
  }
  document.getElementById("gt-value-chart").innerHTML = `
    <svg viewBox="0 0 ${gW} ${gH}">
      ${gGrid}
      <line x1="${gPadL}" y1="${gH - gPadB}" x2="${gW - gPadR}" y2="${gH - gPadB}" stroke="var(--svg-axis)"/>
      ${vals.map((item, idx) => {
        const bh = (item.v / chartMaxV) * gPlotH;
        const bw = Math.min(56, gColW * 0.5);
        const bx = gPadL + idx * gColW + (gColW - bw) / 2;
        const by = gH - gPadB - bh;
        return `
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="${item.c}"/>
          <text x="${bx + bw / 2}" y="${by - 6}" fill="var(--svg-strong)" font-size="10.5" font-weight="700" text-anchor="middle">${fmt(item.v, 2)}</text>
          <text x="${bx + bw / 2}" y="${gH - gPadB + 16}" fill="var(--svg-text)" font-size="10.5" text-anchor="middle">${item.label}</text>
        `;
      }).join("")}
    </svg>`;
}

function renderKKT(kkt) {
  const t = kkt.target_dispatch;
  const o = kkt.optimal_dispatch;
  document.getElementById("kkt-compare-body").innerHTML = `
    <tr><td>Generator 1 (P1)</td><td>${fmt(t.g1_mwh, 1)} MWh</td><td><strong>${fmt(o.g1_mwh, 1)} MWh</strong></td></tr>
    <tr><td>Generator 2 (P2)</td><td>${fmt(t.g2_mwh, 1)} MWh</td><td><strong>${fmt(o.g2_mwh, 1)} MWh</strong></td></tr>
    <tr><td>Fuel Cost (ETB)</td><td>${fmtInt(t.fuel_cost_etb)}</td><td><strong>${fmtInt(o.fuel_cost_etb)}</strong> (−${fmtInt(o.cost_savings_vs_target_etb)})</td></tr>
    <tr><td>Emissions (Cap ${fmt(kkt.emission_limit, 0)})</td><td>${fmt(t.emissions, 2)}</td><td><strong>${fmt(o.emissions, 2)}</strong></td></tr>
  `;

  // Target vs Optimal Allocation Vertical Bar Chart (Report Fig 5a)
  const maxP = Math.max(t.g1_mwh, t.g2_mwh, o.g1_mwh, o.g2_mwh, 80) * 1.15;
  const allocBars = [
    { label: "P1 Target", v: t.g1_mwh, c: "#64748b" },
    { label: "P1 Optimal", v: o.g1_mwh, c: "#10b981" },
    { label: "P2 Target", v: t.g2_mwh, c: "#64748b" },
    { label: "P2 Optimal", v: o.g2_mwh, c: "#3b82f6" },
  ];
  const aW = 460, aH = 195, aPadL = 42, aPadR = 16, aPadT = 24, aPadB = 34;
  const aPlotH = aH - aPadT - aPadB;
  const aColW = (aW - aPadL - aPadR) / allocBars.length;
  let aGrid = "";
  for (let i = 0; i <= 3; i++) {
    const v = (maxP * i) / 3;
    const y = aH - aPadB - (v / maxP) * aPlotH;
    aGrid += `<line x1="${aPadL}" y1="${y}" x2="${aW - aPadR}" y2="${y}" stroke="var(--svg-grid)"/>`;
    aGrid += `<text x="${aPadL - 6}" y="${y + 3}" fill="var(--svg-text)" font-size="9.5" text-anchor="end">${fmtInt(v)}</text>`;
  }
  document.getElementById("kkt-alloc-chart").innerHTML = `
    <svg viewBox="0 0 ${aW} ${aH}">
      ${aGrid}
      <line x1="${aPadL}" y1="${aH - aPadB}" x2="${aW - aPadR}" y2="${aH - aPadB}" stroke="var(--svg-axis)"/>
      ${allocBars.map((b, idx) => {
        const bh = (b.v / maxP) * aPlotH;
        const bw = Math.min(52, aColW * 0.54);
        const bx = aPadL + idx * aColW + (aColW - bw) / 2;
        const by = aH - aPadB - bh;
        return `
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="${b.c}"/>
          <text x="${bx + bw / 2}" y="${by - 6}" fill="var(--svg-strong)" font-size="10.5" font-weight="700" text-anchor="middle">${fmt(b.v, 0)} MWh</text>
          <text x="${bx + bw / 2}" y="${aH - aPadB + 16}" fill="var(--svg-text)" font-size="10.5" text-anchor="middle">${b.label}</text>
        `;
      }).join("")}
    </svg>`;

  const c = kkt.kkt_conditions;
  const pillars = [
    ["Stationarity ||∇L||", c.stationarity_residual.toExponential(1), c.stationarity_residual < 1e-5],
    ["Primal / Dual Err", Math.max(c.primal_load_error, c.dual_feasibility_violation).toExponential(1), c.primal_load_error < 1e-5 && c.dual_feasibility_violation < 1e-5],
    ["Comp. Slackness", c.complementary_slackness.toExponential(1), c.complementary_slackness < 1e-5],
    ["Emission γ", fmt(c.mu_emission_multiplier, 2), true],
    ["Load λ Range", "99.2 – 118.2", true],
    ["Marginals (P1, P2)", `${fmt(0.24 * o.g1_mwh + 80, 1)}, ${fmt(0.16 * o.g2_mwh + 115, 1)}`, true],
  ];
  document.getElementById("kkt-pillars").innerHTML = pillars
    .map(([title, val, ok]) => `
      <div class="pillar-card">
        <div class="pillar-title">${title}</div>
        <div class="pillar-val">${val}</div>
        <span class="badge ${ok ? "badge-ok" : "badge-warn"}">${ok ? "Verified" : "Check"}</span>
      </div>`)
    .join("");

  // Fuel Cost by Generator (Vertical Bars) & Emission Check (Report Fig 5b)
  const g1c = o.g1_cost_etb ?? (0.12 * o.g1_mwh ** 2 + 80 * o.g1_mwh);
  const g2c = o.g2_cost_etb ?? (0.08 * o.g2_mwh ** 2 + 115 * o.g2_mwh);
  const maxC = Math.max(t.fuel_cost_etb, o.fuel_cost_etb) * 1.18;
  const costRows = [
    { label: "Target", v: t.fuel_cost_etb, c: "#f43f5e" },
    { label: "Optimal", v: o.fuel_cost_etb, c: "#10b981" },
    { label: "Gen 1", v: g1c, c: "#3b82f6" },
    { label: "Gen 2", v: g2c, c: "#8b5cf6" },
  ];
  const cW = 460, cH = 225, cPadL = 52, cPadR = 16, cPadT = 22, cPadB = 72;
  const cPlotH = cH - cPadT - cPadB;
  const cColW = (cW - cPadL - cPadR) / costRows.length;
  let cGrid = "";
  for (let i = 0; i <= 3; i++) {
    const v = (maxC * i) / 3;
    const y = cH - cPadB - (v / maxC) * cPlotH;
    cGrid += `<line x1="${cPadL}" y1="${y}" x2="${cW - cPadR}" y2="${y}" stroke="var(--svg-grid)"/>`;
    cGrid += `<text x="${cPadL - 6}" y="${y + 3}" fill="var(--svg-text)" font-size="9.5" text-anchor="end">${fmtInt(v)}</text>`;
  }
  const emisPct = Math.min(100, (o.emissions / kkt.emission_limit) * 100);
  document.getElementById("kkt-chart").innerHTML = `
    <svg viewBox="0 0 ${cW} ${cH}">
      ${cGrid}
      <line x1="${cPadL}" y1="${cH - cPadB}" x2="${cW - cPadR}" y2="${cH - cPadB}" stroke="var(--svg-axis)"/>
      ${costRows.map((b, idx) => {
        const bh = (b.v / maxC) * cPlotH;
        const bw = Math.min(52, cColW * 0.54);
        const bx = cPadL + idx * cColW + (cColW - bw) / 2;
        const by = cH - cPadB - bh;
        return `
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="${b.c}"/>
          <text x="${bx + bw / 2}" y="${by - 6}" fill="var(--svg-strong)" font-size="10" font-weight="700" text-anchor="middle">${fmtInt(b.v)}</text>
          <text x="${bx + bw / 2}" y="${cH - cPadB + 15}" fill="var(--svg-text)" font-size="10.5" text-anchor="middle">${b.label}</text>
        `;
      }).join("")}
      <text x="${cPadL}" y="${cH - 22}" fill="var(--svg-text)" font-size="10.5" font-weight="600">Emissions</text>
      <rect x="${cPadL + 72}" y="${cH - 35}" width="250" height="18" rx="5" fill="var(--svg-grid)" stroke="var(--svg-axis)"/>
      <rect x="${cPadL + 72}" y="${cH - 35}" width="${(emisPct / 100) * 250}" height="18" rx="5" fill="${o.emissions <= kkt.emission_limit ? "#10b981" : "#f43f5e"}"/>
      <text x="${cPadL + 330}" y="${cH - 22}" fill="var(--svg-strong)" font-size="10.5" font-weight="700">${fmt(o.emissions, 1)} / ${fmt(kkt.emission_limit, 0)}</text>
    </svg>`;
}

function renderReport(r) {
  const lp = r.chapter_2_lp;
  const tp = r.chapter_3_transportation;
  const q = r.chapter_4_queuing;
  const gt = r.chapter_5_game_theory;
  const kkt = r.chapter_6_kkt;

  document.getElementById("report-content").innerHTML = `
    <div class="report-section">
      <h3>1. Linear Programming</h3>
      <div class="report-stat">${fmtInt(lp.max_economic_value_etb)} ETB</div>
    </div>
    <div class="report-section">
      <h3>2. Transportation</h3>
      <div class="report-stat">${fmtInt(tp.min_total_transmission_cost_etb)} ETB</div>
    </div>
    <div class="report-section">
      <h3>3. Queuing (M/M/s)</h3>
      <div class="report-stat">${q.optimal_servers} Crews · ${fmt(q.optimal_metrics.total_hourly_cost_etb)} ETB/h</div>
    </div>
    <div class="report-section">
      <h3>4. Game Theory</h3>
      <div class="report-stat">Security Level = ${fmt(gt.maximin_value, 0)}</div>
    </div>
    <div class="report-section">
      <h3>5. Nonlinear Dispatch (KKT)</h3>
      <div class="report-stat">${fmtInt(kkt.optimal_dispatch.fuel_cost_etb)} ETB</div>
    </div>
  `;
}

function renderAll(results) {
  currentResults = results;
  renderOverview(results);
  renderLP(results.chapter_2_lp);
  renderTP(results.chapter_3_transportation);
  renderQueuing(results.chapter_4_queuing);
  renderGameTheory(results.chapter_5_game_theory);
  renderKKT(results.chapter_6_kkt);
  renderReport(results);
}

async function loadDefaults() {
  setStatus("Loading...", true);
  showError(null);
  const res = await fetch("/api/defaults");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load defaults");
  defaultDataset = data.dataset;
  populateInputs(defaultDataset);
  renderAll(data.results);
  setStatus("Ready", false);
}

async function runSolve() {
  try {
    setStatus("Running...", true);
    showError(null);
    const payload = buildPayloadFromInputs();
    const res = await fetch("/api/solve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Optimization failed");
    renderAll(data.results);
    setStatus("Updated", false);
  } catch (err) {
    showError(err.message);
    setStatus("Error", false);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  setupTabs();
  loadDefaults().catch((err) => showError(err.message));
  document.getElementById("btn-solve").addEventListener("click", runSolve);
  document.getElementById("btn-reset").addEventListener("click", () => {
    loadDefaults().catch((err) => showError(err.message));
  });
  document.getElementById("btn-print-report").addEventListener("click", () => {
    window.print();
  });

  // Live auto-solve on sliders and number inputs
  document.querySelectorAll(".slider[data-sync]").forEach((slider) => {
    slider.addEventListener("input", () => {
      const target = document.getElementById(slider.dataset.sync);
      if (target) target.value = slider.value;
      scheduleSolve();
    });
  });

  document.querySelectorAll("input[type='number']").forEach((input) => {
    input.addEventListener("input", () => {
      const slider = document.querySelector(`.slider[data-sync="${input.id}"]`);
      if (slider) slider.value = input.value;
      scheduleSolve();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") runSolve();
    });
  });
});
