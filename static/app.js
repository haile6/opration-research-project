let defaultDataset = null;
let currentResults = null;

const fmt = (n, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtInt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });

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
  document.getElementById("kpi-lp-mix").textContent = `Hydro ${fmt(lp.optimal_hydro_mwh, 1)} MWh · Wind ${fmt(lp.optimal_wind_mwh, 1)} MWh`;

  document.getElementById("kpi-tp-val").textContent = `${fmtInt(tp.min_total_transmission_cost_etb)} ETB`;
  document.getElementById("kpi-tp-sub").textContent = `${fmtInt(tp.total_mwh_routed)} MWh routed across ${tp.active_routes.length} corridors`;

  document.getElementById("kpi-q-val").textContent = `${q.optimal_servers} Crews (s*)`;
  document.getElementById("kpi-q-badge").textContent = `Saves ${fmtInt(q.hourly_savings_vs_min_servers_etb)}/hr`;
  document.getElementById("kpi-q-sub").textContent = `${fmt(q.optimal_metrics.total_hourly_cost_etb)} ETB/hr · ρ = ${fmt(q.optimal_metrics.utilization_rho * 100, 0)}%`;

  document.getElementById("kpi-gt-val").textContent = `${fmt(gt.equilibrium_game_value, 4)}`;
  document.getElementById("kpi-gt-sub").textContent = gt.has_saddle_point ? "Pure Saddle Point" : `Mixed Nash (${fmt(gt.eep_mixed_strategy[0]*100,1)}% / ${fmt(gt.eep_mixed_strategy[1]*100,1)}%)`;

  document.getElementById("kpi-kkt-val").textContent = `${fmt(kkt.optimal_dispatch.fuel_cost_etb)} ETB`;
  document.getElementById("kpi-kkt-badge").textContent = `Saves ${fmtInt(kkt.optimal_dispatch.cost_savings_vs_target_etb)} ETB`;
  document.getElementById("kpi-kkt-sub").textContent = `G1 ${fmt(kkt.optimal_dispatch.g1_mwh,1)} · G2 ${fmt(kkt.optimal_dispatch.g2_mwh,1)} MWh`;

  document.getElementById("overview-tp-preview").innerHTML = buildTPSvg(tp);
  document.getElementById("overview-q-preview").innerHTML = buildQueuingSvg(q);
}

function renderLP(lp) {
  const binding = lp.constraints.find((c) => c.binding);
  document.getElementById("lp-insight-box").innerHTML = binding
    ? `<strong>Bottleneck:</strong> ${binding.name.replaceAll("_", " ")} (+<strong>${fmt(binding.shadow_price_etb, 2)} ETB</strong> per extra unit)`
    : `All limits have spare capacity.`;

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
    grid += `<line x1="${sx(xv)}" y1="${padT}" x2="${sx(xv)}" y2="${H - padB}" stroke="#1e293b" stroke-width="1"/>`;
    grid += `<text x="${sx(xv)}" y="${H - padB + 16}" fill="#64748b" font-size="10" text-anchor="middle">${fmtInt(xv)}</text>`;
    grid += `<line x1="${padL}" y1="${sy(yv)}" x2="${W - padR}" y2="${sy(yv)}" stroke="#1e293b" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${sy(yv) + 3}" fill="#64748b" font-size="10" text-anchor="end">${fmtInt(yv)}</text>`;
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
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#475569" stroke-width="1.5"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#475569" stroke-width="1.5"/>
      <polygon points="${polyPts}" fill="url(#lpGrad)" stroke="#10b981" stroke-width="2.2"/>
      ${lp.corner_points.map((p) => `<circle cx="${sx(p.hydro_mwh)}" cy="${sy(p.wind_mwh)}" r="4.5" fill="#93c5fd" stroke="#0f172a" stroke-width="1.5"/>`).join("")}
      <circle cx="${ox}" cy="${oy}" r="7.5" fill="#f59e0b" stroke="#fff" stroke-width="2"/>
      <rect x="${Math.min(ox - 10, W - 185)}" y="${oy - 34}" width="165" height="22" rx="6" fill="#0f172a" stroke="#f59e0b"/>
      <text x="${Math.min(ox - 10, W - 185) + 82}" y="${oy - 19}" fill="#fbbf24" font-size="10.5" font-weight="bold" text-anchor="middle">Optimal (${fmt(lp.optimal_hydro_mwh,0)}, ${fmt(lp.optimal_wind_mwh,0)}) · ${fmtInt(lp.max_economic_value_etb)} ETB</text>
      <text x="${(padL + W - padR) / 2}" y="${H - 8}" fill="#94a3b8" font-size="11" text-anchor="middle">Hydro Power Block (MWh)</text>
      <text x="15" y="${(padT + H - padB) / 2}" fill="#94a3b8" font-size="11" transform="rotate(-90 15 ${(padT + H - padB) / 2})" text-anchor="middle">Wind Farm Block (MWh)</text>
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
        badges += `<rect x="${bx - 34}" y="${by - 10}" width="68" height="19" rx="9" fill="#0f172a" stroke="#3b82f6" stroke-width="1"/>`;
        badges += `<text x="${bx}" y="${by + 3}" fill="#e2e8f0" font-size="10" font-weight="700" text-anchor="middle">${fmtInt(mwh)} MWh</text>`;
      }
    });
  });

  const nodes = srcY.map((y, i) => `
    <rect x="16" y="${y - 22}" width="118" height="44" rx="10" fill="#0f172a" stroke="#10b981" stroke-width="1.6"/>
    <text x="75" y="${y - 3}" fill="#34d399" font-size="11.5" font-weight="700" text-anchor="middle">${tp.sources[i].replace("Generation ", "")}</text>
    <text x="75" y="${y + 13}" fill="#94a3b8" font-size="10" text-anchor="middle">Supply: ${tp.supply[i]} MWh</text>
  `).join("") + dstY.map((y, j) => `
    <rect x="366" y="${y - 22}" width="118" height="44" rx="10" fill="#0f172a" stroke="#f59e0b" stroke-width="1.6"/>
    <text x="425" y="${y - 3}" fill="#fbbf24" font-size="11.5" font-weight="700" text-anchor="middle">${tp.destinations[j].replace("Industrial ", "")}</text>
    <text x="425" y="${y + 13}" fill="#94a3b8" font-size="10" text-anchor="middle">Demand: ${tp.demand[j]} MWh</text>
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
    .map((rt) => `<tr><td>${rt.from}</td><td>${rt.to}</td><td>${fmt(rt.mwh,1)}</td><td>${fmt(rt.unit_cost_etb,1)} ETB</td><td><strong>${fmt(rt.route_cost_etb,2)} ETB</strong></td></tr>`)
    .join("");

  document.getElementById("tp-network-chart").innerHTML = buildTPSvg(tp);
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
    grid += `<line x1="${padL}" y1="${sy(cv)}" x2="${W - padR}" y2="${sy(cv)}" stroke="#1e293b"/>`;
    grid += `<text x="${padL - 8}" y="${sy(cv) + 3}" fill="#64748b" font-size="10" text-anchor="end">${fmtInt(cv)}</text>`;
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
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#475569"/>
      <line x1="${sx(optIdx)}" y1="${padT}" x2="${sx(optIdx)}" y2="${H - padB}" stroke="#f59e0b" stroke-dasharray="4 3" stroke-width="1.3"/>
      <path d="${areaTotal}" fill="url(#qArea)"/>
      <path d="${pathCrew}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-dasharray="5 3"/>
      <path d="${pathDown}" fill="none" stroke="#f43f5e" stroke-width="2" stroke-dasharray="5 3"/>
      <path d="${pathTotal}" fill="none" stroke="#10b981" stroke-width="3"/>
      ${sweep.map((r, i) => `
        <circle cx="${sx(i)}" cy="${sy(r.total_hourly_cost_etb)}" r="${r.servers_s === q.optimal_servers ? 6.5 : 4}" fill="${r.servers_s === q.optimal_servers ? "#f59e0b" : "#10b981"}" stroke="#0f172a" stroke-width="1.5"/>
        <text x="${sx(i)}" y="${H - padB + 16}" fill="${r.servers_s === q.optimal_servers ? "#fbbf24" : "#94a3b8"}" font-size="11" font-weight="${r.servers_s === q.optimal_servers ? "700" : "500"}" text-anchor="middle">s=${r.servers_s}</text>
      `).join("")}
      <text x="${W - padR}" y="16" fill="#94a3b8" font-size="10.5" text-anchor="end"><tspan fill="#10b981">● Total</tspan>  <tspan fill="#3b82f6">--- Crew</tspan>  <tspan fill="#f43f5e">--- Downtime</tspan></text>
    </svg>`;
}

function renderQueuing(q) {
  const opt = q.optimal_metrics;
  document.getElementById("q-summary-box").innerHTML = `
    <strong>Best: ${q.optimal_servers} Crews</strong> · <strong>${fmt(opt.total_hourly_cost_etb)} ETB/hr</strong>
    (saves ${fmtInt(q.hourly_savings_vs_min_servers_etb)}/hr) · Wait ${fmt(opt.wq_avg_wait_minutes, 1)} min
  `;

  document.getElementById("q-sweep-body").innerHTML = q.server_sweep
    .map((r) => `<tr class="${r.servers_s === q.optimal_servers ? "row-highlight" : ""}">
      <td>${r.servers_s} ${r.servers_s === q.optimal_servers ? "★" : ""}</td>
      <td>${fmt(r.utilization_rho * 100, 1)}%</td>
      <td>${fmt(r.p_wait_erlang_c * 100, 1)}%</td>
      <td>${fmt(r.lq_avg_queue, 3)}</td>
      <td>${fmt(r.ls_avg_in_system, 3)}</td>
      <td>${fmt(r.wq_avg_wait_minutes, 2)}</td>
      <td>${fmt(r.ws_avg_system_minutes, 2)}</td>
      <td>${fmt(r.crew_cost_etb_hr, 0)}</td>
      <td>${fmt(r.downtime_cost_etb_hr, 0)}</td>
      <td><strong>${fmt(r.total_hourly_cost_etb, 2)}</strong></td>
    </tr>`)
    .join("");

  document.getElementById("q-chart").innerHTML = buildQueuingSvg(q);
}

function renderGameTheory(gt) {
  const M = gt.payoff_matrix;
  document.getElementById("gt-matrix-visual").innerHTML = `
    <div class="payoff-grid">
      <div class="pg-head">EEP \\ Industry</div>
      <div class="pg-head">${gt.industry_strategies[0]}</div>
      <div class="pg-head">${gt.industry_strategies[1]}</div>
      <div class="pg-head">Row Min</div>

      <div class="pg-row-label">${gt.eep_strategies[0]}</div>
      <div class="pg-cell">${fmt(M[0][0], 1)}</div>
      <div class="pg-cell">${fmt(M[0][1], 1)}</div>
      <div class="pg-stat">${fmt(gt.row_minimums[0], 1)}</div>

      <div class="pg-row-label">${gt.eep_strategies[1]}</div>
      <div class="pg-cell">${fmt(M[1][0], 1)}</div>
      <div class="pg-cell">${fmt(M[1][1], 1)}</div>
      <div class="pg-stat">${fmt(gt.row_minimums[1], 1)}</div>

      <div class="pg-head">Col Max</div>
      <div class="pg-stat">${fmt(gt.col_maximums[0], 1)}</div>
      <div class="pg-stat">${fmt(gt.col_maximums[1], 1)}</div>
      <div class="pg-stat">V*=${fmt(gt.equilibrium_game_value, 2)}</div>
    </div>
  `;

  document.getElementById("gt-summary-box").innerHTML = `
    Maximin <strong>${fmt(gt.maximin_value, 2)}</strong> · Minimax <strong>${fmt(gt.minimax_value, 2)}</strong> ·
    ${gt.has_saddle_point ? "Pure Strategy" : "Mixed Nash"} · V* = <strong>${fmt(gt.equilibrium_game_value, 3)}</strong>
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
  const maxV = Math.max(...vals.map((x) => x.v), 7.5);
  document.getElementById("gt-value-chart").innerHTML = `
    <svg viewBox="0 0 440 130">
      ${vals.map((item, idx) => {
        const y = 20 + idx * 36;
        const bw = (item.v / maxV) * 240;
        return `
          <text x="115" y="${y + 15}" fill="#cbd5e1" font-size="11" text-anchor="end">${item.label}</text>
          <rect x="125" y="${y}" width="${bw}" height="22" rx="6" fill="${item.c}"/>
          <text x="${132 + bw}" y="${y + 15}" fill="#f8fafc" font-size="11" font-weight="700">${fmt(item.v, 3)}</text>
        `;
      }).join("")}
    </svg>`;
}

function renderKKT(kkt) {
  const t = kkt.target_dispatch;
  const o = kkt.optimal_dispatch;
  document.getElementById("kkt-compare-body").innerHTML = `
    <tr><td>Generator 1 (MWh)</td><td>${fmt(t.g1_mwh, 2)}</td><td><strong>${fmt(o.g1_mwh, 2)}</strong></td></tr>
    <tr><td>Generator 2 (MWh)</td><td>${fmt(t.g2_mwh, 2)}</td><td><strong>${fmt(o.g2_mwh, 2)}</strong></td></tr>
    <tr><td>Total Fuel Cost (ETB)</td><td>${fmt(t.fuel_cost_etb, 2)}</td><td><strong>${fmt(o.fuel_cost_etb, 2)}</strong> (Saves ${fmt(o.cost_savings_vs_target_etb, 2)})</td></tr>
    <tr><td>Emissions (Cap ${fmt(kkt.emission_limit,1)})</td><td>${fmt(t.emissions, 4)}</td><td>${fmt(o.emissions, 4)}</td></tr>
  `;

  const c = kkt.kkt_conditions;
  const pillars = [
    ["Stationarity ||∇L||", c.stationarity_residual.toExponential(1), c.stationarity_residual < 1e-5],
    ["Primal Load Error", c.primal_load_error.toExponential(1), c.primal_load_error < 1e-5],
    ["Dual Violation", c.dual_feasibility_violation.toExponential(1), c.dual_feasibility_violation < 1e-5],
    ["Comp. Slackness", c.complementary_slackness.toExponential(1), c.complementary_slackness < 1e-5],
    ["Equality λ", fmt(c.lambda_equality_multiplier, 3), true],
    ["Emission μ", fmt(c.mu_emission_multiplier, 3), true],
  ];
  document.getElementById("kkt-pillars").innerHTML = pillars
    .map(([title, val, ok]) => `
      <div class="pillar-card">
        <div class="pillar-title">${title}</div>
        <div class="pillar-val">${val}</div>
        <span class="badge ${ok ? "badge-ok" : "badge-warn"}">${ok ? "Verified" : "Check"}</span>
      </div>`)
    .join("");

  const pts = kkt.dispatch_curve;
  const W = 500, H = 300, padL = 62, padR = 24, padT = 28, padB = 44;
  const minP1 = pts[0].p1_mwh, maxP1 = pts[pts.length - 1].p1_mwh;
  const minC = Math.min(...pts.map((p) => p.cost_etb)) * 0.98;
  const maxC = Math.max(...pts.map((p) => p.cost_etb)) * 1.02;
  const sx = (p1) => padL + ((p1 - minP1) / Math.max(1, maxP1 - minP1)) * (W - padL - padR);
  const sy = (cost) => H - padB - ((cost - minC) / Math.max(1, maxC - minC)) * (H - padT - padB);

  let grid = "";
  for (let i = 0; i <= 4; i++) {
    const cv = minC + ((maxC - minC) * i) / 4;
    grid += `<line x1="${padL}" y1="${sy(cv)}" x2="${W - padR}" y2="${sy(cv)}" stroke="#1e293b"/>`;
    grid += `<text x="${padL - 8}" y="${sy(cv) + 3}" fill="#64748b" font-size="10" text-anchor="end">${fmtInt(cv)}</text>`;
    const pv = minP1 + ((maxP1 - minP1) * i) / 4;
    grid += `<text x="${sx(pv)}" y="${H - padB + 16}" fill="#64748b" font-size="10" text-anchor="middle">${fmt(pv, 0)} MWh</text>`;
  }

  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.p1_mwh)},${sy(p.cost_etb)}`).join(" ");
  document.getElementById("kkt-chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}">
      ${grid}
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#475569"/>
      <path d="${path}" fill="none" stroke="#3b82f6" stroke-width="3"/>
      <circle cx="${sx(t.g1_mwh)}" cy="${sy(t.fuel_cost_etb)}" r="6" fill="#f43f5e" stroke="#fff" stroke-width="1.5"/>
      <text x="${sx(t.g1_mwh)}" y="${sy(t.fuel_cost_etb) - 12}" fill="#fda4af" font-size="10.5" font-weight="600" text-anchor="middle">Target (${fmt(t.g1_mwh,0)}, ${fmtInt(t.fuel_cost_etb)})</text>
      <circle cx="${sx(o.g1_mwh)}" cy="${sy(o.fuel_cost_etb)}" r="7.5" fill="#10b981" stroke="#fff" stroke-width="2"/>
      <text x="${sx(o.g1_mwh) - 10}" y="${sy(o.fuel_cost_etb) - 14}" fill="#34d399" font-size="10.5" font-weight="700" text-anchor="end">Optimal (${fmt(o.g1_mwh,1)}, ${fmtInt(o.fuel_cost_etb)} ETB)</text>
      <text x="${(padL + W - padR) / 2}" y="${H - 8}" fill="#94a3b8" font-size="11" text-anchor="middle">Generator 1 Output P1 (MWh)</text>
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
      <h3>Task 1 · Power Mix (LP)</h3>
      <div class="report-stat">${fmtInt(lp.max_economic_value_etb)} ETB</div>
      <p>${fmt(lp.optimal_hydro_mwh, 1)} MWh Hydro + ${fmt(lp.optimal_wind_mwh, 1)} MWh Wind.</p>
    </div>
    <div class="report-section">
      <h3>Task 2 · Grid Routing</h3>
      <div class="report-stat">${fmtInt(tp.min_total_transmission_cost_etb)} ETB</div>
      <p>${fmtInt(tp.total_mwh_routed)} MWh routed across ${tp.active_routes.length} active corridors.</p>
    </div>
    <div class="report-section">
      <h3>Task 3 · Repair Crews (M/M/s)</h3>
      <div class="report-stat">${q.optimal_servers} Crews · ${fmt(q.optimal_metrics.total_hourly_cost_etb)} ETB/hr</div>
      <p>Saves ${fmtInt(q.hourly_savings_vs_min_servers_etb)} ETB/hr with ${fmt(q.optimal_metrics.wq_avg_wait_minutes, 1)} min average wait.</p>
    </div>
    <div class="report-section">
      <h3>Task 4 · Peak Pricing (Game)</h3>
      <div class="report-stat">V* = ${fmt(gt.equilibrium_game_value, 3)}</div>
      <p>Use ${gt.eep_strategies[0]} ${fmt(gt.eep_mixed_strategy[0] * 100, 0)}% and ${gt.eep_strategies[1]} ${fmt(gt.eep_mixed_strategy[1] * 100, 0)}%.</p>
    </div>
    <div class="report-section">
      <h3>Task 5 · Generator Dispatch (KKT)</h3>
      <div class="report-stat">${fmt(kkt.optimal_dispatch.fuel_cost_etb)} ETB</div>
      <p>G1 ${fmt(kkt.optimal_dispatch.g1_mwh, 1)} MWh + G2 ${fmt(kkt.optimal_dispatch.g2_mwh, 1)} MWh (saves ${fmtInt(kkt.optimal_dispatch.cost_savings_vs_target_etb)} ETB).</p>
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
  setupTabs();
  loadDefaults().catch((err) => showError(err.message));
  document.getElementById("btn-solve").addEventListener("click", runSolve);
  document.getElementById("btn-reset").addEventListener("click", () => {
    loadDefaults().catch((err) => showError(err.message));
  });
  document.getElementById("btn-print-report").addEventListener("click", () => {
    window.print();
  });
  document.querySelectorAll("input[type='number']").forEach((input) => {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") runSolve();
    });
  });
});
