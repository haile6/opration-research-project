"""
Ethiopian Electric Power (EEP) Grid & Substation Load Allocation Optimization
Course: Operations Research and Optimization (Stat4092)
Institution: Debre Berhan University, College of Computing, Department of Data Science
"""

from __future__ import annotations

import copy
import json
from math import factorial
from typing import Any, Dict, List, Tuple

import numpy as np
from scipy.optimize import linprog, minimize


DEFAULT_EEP_DATASET: Dict[str, Any] = {
    # Chapter 2: Linear Programming (Industrial Power Allocation Mix)
    "lp_parameters": {
        "sources_generation": ["Hydro Power Block (MWh)", "Wind Farm Block (MWh)"],
        "economic_value_per_mwh": [3500.0, 2800.0],
        "resources": {
            "turbine_capacity_hours": {
                "available": 180.0,
                "consumption_rate": [1.5, 2.0],
            },
            "transmission_corridor_capacity_mwh": {
                "available": 300.0,
                "consumption_rate": [2.0, 1.0],
            },
        },
    },
    # Chapter 3: Transportation Problem (Grid Power Routing Logistics)
    "transportation_parameters": {
        "sources": ["Generation Plant A", "Generation Plant B", "Generation Plant C"],
        "destinations": ["Industrial Zone 1", "Industrial Zone 2", "Industrial Zone 3"],
        "supply": [90.0, 110.0, 100.0],
        "demand": [80.0, 120.0, 100.0],
        "unit_transmission_loss_cost_etb": [
            [15.0, 25.0, 45.0],
            [20.0, 18.0, 35.0],
            [40.0, 30.0, 20.0],
        ],
    },
    # Chapter 4: Queuing Theory (Substation Fault Management M/M/s)
    "queuing_parameters": {
        "arrival_rate_lambda": 15.0,
        "service_rate_mu": 6.0,
        "crew_hourly_wage_etb": 400.0,
        "grid_downtime_penalty_etb_per_hr": 2000.0,
        "min_allowable_servers": 3,
        "max_servers_evaluate": 7,
    },
    # Chapter 5: Game Theory (Peak-Load Pricing Competition)
    "game_theory_parameters": {
        "strategy_labels_eep": ["Flat Tariff Rate", "Dynamic Time-of-Use Pricing"],
        "strategy_labels_industry": ["Constant Shift Production", "Load Shifting to Off-Peak"],
        "payoff_matrix": [
            [6.0, 2.0],
            [5.0, 7.0],
        ],
    },
    # Chapter 6: Nonlinear Optimization / KKT (Generator Fuel-Cost Allocation)
    "kkt_parameters": {
        "total_system_load_mwh": 100.0,
        "target_generator_1_mwh": 55.0,
        "target_generator_2_mwh": 45.0,
        "gen1_min": 20.0,
        "gen1_max": 80.0,
        "gen2_min": 20.0,
        "gen2_max": 80.0,
        "emission_limit": 40.0,
    },
}


def solve_linear_programming(lp_params: Dict[str, Any]) -> Dict[str, Any]:
    """Solve Chapter 2: Linear Programming for industrial power allocation mix."""
    c = np.array(lp_params["economic_value_per_mwh"], dtype=float)
    resources = lp_params["resources"]
    resource_names = list(resources.keys())

    A_ub = np.array([resources[r]["consumption_rate"] for r in resource_names], dtype=float)
    b_ub = np.array([resources[r]["available"] for r in resource_names], dtype=float)

    res = linprog(
        -c,
        A_ub=A_ub,
        b_ub=b_ub,
        bounds=[(0.0, None), (0.0, None)],
        method="highs",
    )
    if not res.success:
        raise RuntimeError(f"LP optimization failed: {res.message}")

    x_opt = res.x
    z_opt = float(-res.fun)
    usage = A_ub @ x_opt
    slack = b_ub - usage

    # Shadow prices (marginal value per unit of resource): -marginals from HiGHS minimization
    shadow_prices = [float(-m) for m in res.ineqlin.marginals]

    # Compute corner points of the feasible region for 2D visualization
    lines = [
        (A_ub[0, 0], A_ub[0, 1], b_ub[0]),
        (A_ub[1, 0], A_ub[1, 1], b_ub[1]),
        (1.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
    ]
    candidates: List[Tuple[float, float]] = [(0.0, 0.0)]
    for i in range(len(lines)):
        for j in range(i + 1, len(lines)):
            a1, b1, c1 = lines[i]
            a2, b2, c2 = lines[j]
            det = a1 * b2 - a2 * b1
            if abs(det) > 1e-12:
                px = (c1 * b2 - c2 * b1) / det
                py = (a1 * c2 - a2 * c1) / det
                if px >= -1e-9 and py >= -1e-9:
                    if (A_ub[0, 0] * px + A_ub[0, 1] * py <= b_ub[0] + 1e-7) and (
                        A_ub[1, 0] * px + A_ub[1, 1] * py <= b_ub[1] + 1e-7
                    ):
                        candidates.append((max(0.0, float(px)), max(0.0, float(py))))

    # Deduplicate and sort counter-clockwise around centroid
    unique_pts: List[Tuple[float, float]] = []
    for pt in candidates:
        if not any(abs(pt[0] - u[0]) < 1e-6 and abs(pt[1] - u[1]) < 1e-6 for u in unique_pts):
            unique_pts.append(pt)
    if unique_pts:
        cx = sum(p[0] for p in unique_pts) / len(unique_pts)
        cy = sum(p[1] for p in unique_pts) / len(unique_pts)
        unique_pts.sort(key=lambda p: np.arctan2(p[1] - cy, p[0] - cx))

    corner_points = [
        {
            "hydro_mwh": round(p[0], 4),
            "wind_mwh": round(p[1], 4),
            "objective_etb": round(float(c[0] * p[0] + c[1] * p[1]), 2),
        }
        for p in unique_pts
    ]

    return {
        "sources": lp_params["sources_generation"],
        "optimal_hydro_mwh": round(float(x_opt[0]), 6),
        "optimal_wind_mwh": round(float(x_opt[1]), 6),
        "max_economic_value_etb": round(z_opt, 4),
        "constraints": [
            {
                "name": name,
                "available": float(b_ub[idx]),
                "used": round(float(usage[idx]), 6),
                "slack": round(float(slack[idx]), 6),
                "binding": bool(abs(slack[idx]) < 1e-6),
                "shadow_price_etb": round(shadow_prices[idx], 4),
            }
            for idx, name in enumerate(resource_names)
        ],
        "corner_points": corner_points,
    }


def solve_transportation(tp_params: Dict[str, Any]) -> Dict[str, Any]:
    """Solve Chapter 3: Balanced Transportation Problem for grid power routing."""
    sources = tp_params["sources"]
    destinations = tp_params["destinations"]
    supply = np.array(tp_params["supply"], dtype=float)
    demand = np.array(tp_params["demand"], dtype=float)
    cost_matrix = np.array(tp_params["unit_transmission_loss_cost_etb"], dtype=float)

    n_src, n_dst = cost_matrix.shape
    if abs(supply.sum() - demand.sum()) > 1e-6:
        raise ValueError(
            f"Transportation problem must be balanced: supply={supply.sum()}, demand={demand.sum()}"
        )

    c = cost_matrix.flatten()
    A_eq = []
    b_eq = []

    # Supply constraints
    for i in range(n_src):
        row = np.zeros((n_src, n_dst))
        row[i, :] = 1.0
        A_eq.append(row.flatten())
        b_eq.append(supply[i])

    # Demand constraints
    for j in range(n_dst):
        row = np.zeros((n_src, n_dst))
        row[:, j] = 1.0
        A_eq.append(row.flatten())
        b_eq.append(demand[j])

    res = linprog(
        c,
        A_eq=np.array(A_eq),
        b_eq=np.array(b_eq),
        bounds=[(0.0, None)] * (n_src * n_dst),
        method="highs",
    )
    if not res.success:
        raise RuntimeError(f"Transportation optimization failed: {res.message}")

    alloc = res.x.reshape((n_src, n_dst))
    total_cost = float(res.fun)

    routes = []
    for i in range(n_src):
        for j in range(n_dst):
            if alloc[i, j] > 1e-6:
                routes.append(
                    {
                        "from": sources[i],
                        "to": destinations[j],
                        "mwh": round(float(alloc[i, j]), 4),
                        "unit_cost_etb": float(cost_matrix[i, j]),
                        "route_cost_etb": round(float(alloc[i, j] * cost_matrix[i, j]), 4),
                    }
                )

    # Heuristic baselines: North-West Corner & Least-Cost
    def _northwest_corner(sup: np.ndarray, dem: np.ndarray, costs: np.ndarray) -> float:
        s_rem, d_rem = sup.copy(), dem.copy()
        i = j = 0
        total = 0.0
        while i < len(s_rem) and j < len(d_rem):
            qty = min(s_rem[i], d_rem[j])
            total += qty * costs[i, j]
            s_rem[i] -= qty
            d_rem[j] -= qty
            if s_rem[i] <= 1e-9:
                i += 1
            else:
                j += 1
        return round(float(total), 4)

    def _least_cost(sup: np.ndarray, dem: np.ndarray, costs: np.ndarray) -> float:
        s_rem, d_rem = sup.copy(), dem.copy()
        total = 0.0
        cells = sorted(
            ((costs[i, j], i, j) for i in range(len(sup)) for j in range(len(dem))),
            key=lambda x: x[0],
        )
        for c_ij, i, j in cells:
            if s_rem[i] > 1e-9 and d_rem[j] > 1e-9:
                qty = min(s_rem[i], d_rem[j])
                total += qty * c_ij
                s_rem[i] -= qty
                d_rem[j] -= qty
        return round(float(total), 4)

    methods_comparison = [
        {"method": "North-West Corner", "total_cost_etb": _northwest_corner(supply, demand, cost_matrix)},
        {"method": "Least-Cost", "total_cost_etb": _least_cost(supply, demand, cost_matrix)},
        {"method": "Exact LP (HiGHS)", "total_cost_etb": round(total_cost, 4)},
    ]

    return {
        "sources": sources,
        "destinations": destinations,
        "supply": [float(s) for s in supply],
        "demand": [float(d) for d in demand],
        "total_mwh_routed": float(supply.sum()),
        "unit_cost_matrix": cost_matrix.tolist(),
        "allocation_matrix": [[round(float(val), 4) for val in row] for row in alloc],
        "active_routes": routes,
        "methods_comparison": methods_comparison,
        "min_total_transmission_cost_etb": round(total_cost, 4),
    }


def _erlang_c_metrics(lam: float, mu: float, s: int, wage: float, penalty: float) -> Dict[str, Any]:
    """Compute exact M/M/s queuing performance metrics and hourly cost."""
    rho = lam / (s * mu)
    if rho >= 1.0:
        raise ValueError(f"System unstable for s={s}: rho={rho:.4f} >= 1")

    a = lam / mu  # Offered traffic intensity in Erlangs
    sum_terms = sum((a**n) / factorial(n) for n in range(s))
    last_term = ((a**s) / factorial(s)) * (1.0 / (1.0 - rho))
    p0 = 1.0 / (sum_terms + last_term)
    p_wait = last_term * p0

    lq = p_wait * rho / (1.0 - rho)
    ls = lq + a
    wq = lq / lam
    ws = wq + (1.0 / mu)

    crew_cost = s * wage
    downtime_cost = lq * penalty
    total_hourly_cost = crew_cost + downtime_cost

    return {
        "servers_s": s,
        "utilization_rho": round(rho, 6),
        "p0_idle_prob": round(p0, 6),
        "p_wait_erlang_c": round(p_wait, 6),
        "lq_avg_queue": round(lq, 6),
        "ls_avg_in_system": round(ls, 6),
        "wq_avg_wait_hours": round(wq, 6),
        "wq_avg_wait_minutes": round(wq * 60.0, 4),
        "ws_avg_system_hours": round(ws, 6),
        "ws_avg_system_minutes": round(ws * 60.0, 4),
        "crew_cost_etb_hr": round(crew_cost, 2),
        "downtime_cost_etb_hr": round(downtime_cost, 2),
        "total_hourly_cost_etb": round(total_hourly_cost, 2),
    }


def solve_queuing(q_params: Dict[str, Any]) -> Dict[str, Any]:
    """Solve Chapter 4: M/M/s Substation Fault Management Queuing Optimization."""
    lam = float(q_params["arrival_rate_lambda"])
    mu = float(q_params["service_rate_mu"])
    wage = float(q_params["crew_hourly_wage_etb"])
    penalty = float(q_params["grid_downtime_penalty_etb_per_hr"])
    min_s = max(int(q_params["min_allowable_servers"]), int(np.floor(lam / mu)) + 1)
    max_s = max(int(q_params.get("max_servers_evaluate", 8)), min_s + 4)

    evaluations = [
        _erlang_c_metrics(lam, mu, s, wage, penalty) for s in range(min_s, max_s + 1)
    ]
    optimal = min(evaluations, key=lambda row: row["total_hourly_cost_etb"])
    baseline = next(row for row in evaluations if row["servers_s"] == min_s)

    return {
        "arrival_rate_lambda": lam,
        "service_rate_mu": mu,
        "traffic_intensity_erlangs": round(lam / mu, 4),
        "min_stable_servers": min_s,
        "optimal_servers": optimal["servers_s"],
        "optimal_metrics": optimal,
        "baseline_metrics": baseline,
        "hourly_savings_vs_min_servers_etb": round(
            baseline["total_hourly_cost_etb"] - optimal["total_hourly_cost_etb"], 2
        ),
        "server_sweep": evaluations,
    }


def solve_game_theory(gt_params: Dict[str, Any]) -> Dict[str, Any]:
    """Solve Chapter 5: Two-Player Zero-Sum Game Theory (Peak-Load Pricing)."""
    eep_labels = gt_params["strategy_labels_eep"]
    ind_labels = gt_params["strategy_labels_industry"]
    M = np.array(gt_params["payoff_matrix"], dtype=float)

    row_mins = M.min(axis=1)
    col_maxs = M.max(axis=0)
    maximin_val = float(row_mins.max())
    minimax_val = float(col_maxs.min())
    maximin_idx = int(np.argmax(row_mins))
    minimax_idx = int(np.argmin(col_maxs))

    has_saddle_point = abs(maximin_val - minimax_val) < 1e-9

    if has_saddle_point:
        p = [1.0 if i == maximin_idx else 0.0 for i in range(M.shape[0])]
        q = [1.0 if j == minimax_idx else 0.0 for j in range(M.shape[1])]
        game_value = maximin_val
    else:
        # 2x2 mixed-strategy Nash equilibrium
        a, b = M[0, 0], M[0, 1]
        c, d = M[1, 0], M[1, 1]
        denom = (a - b - c + d)
        if abs(denom) < 1e-12:
            raise RuntimeError("Degenerate 2x2 payoff matrix without unique mixed equilibrium.")
        p1 = (d - c) / denom
        q1 = (d - b) / denom
        p1 = float(np.clip(p1, 0.0, 1.0))
        q1 = float(np.clip(q1, 0.0, 1.0))
        p = [round(p1, 6), round(1.0 - p1, 6)]
        q = [round(q1, 6), round(1.0 - q1, 6)]
        game_value = float((a * d - b * c) / denom)

    return {
        "eep_strategies": eep_labels,
        "industry_strategies": ind_labels,
        "payoff_matrix": M.tolist(),
        "row_minimums": [float(v) for v in row_mins],
        "col_maximums": [float(v) for v in col_maxs],
        "maximin_value": maximin_val,
        "minimax_value": minimax_val,
        "has_saddle_point": has_saddle_point,
        "eep_mixed_strategy": p,
        "industry_mixed_strategy": q,
        "equilibrium_game_value": round(game_value, 6),
    }


def solve_kkt_nonlinear(kkt_params: Dict[str, Any]) -> Dict[str, Any]:
    """Solve Chapter 6: Nonlinear Generator Fuel-Cost Optimization & KKT Verification."""
    total_load = float(kkt_params["total_system_load_mwh"])
    target_g1 = float(kkt_params["target_generator_1_mwh"])
    target_g2 = float(kkt_params["target_generator_2_mwh"])
    g1_min = float(kkt_params.get("gen1_min", 20.0))
    g1_max = float(kkt_params.get("gen1_max", 80.0))
    g2_min = float(kkt_params.get("gen2_min", 20.0))
    g2_max = float(kkt_params.get("gen2_max", 80.0))
    emission_limit = float(kkt_params.get("emission_limit", 40.0))

    def fuel_cost(p: np.ndarray) -> float:
        p1, p2 = float(p[0]), float(p[1])
        return (0.12 * p1**2 + 80.0 * p1) + (0.08 * p2**2 + 115.0 * p2)

    def total_emissions(p: np.ndarray) -> float:
        p1, p2 = float(p[0]), float(p[1])
        return (0.20 * p1 + 0.003 * p1**2) + (0.20 * p2 + 0.0015 * p2**2)

    def grad_cost(p: np.ndarray) -> np.ndarray:
        p1, p2 = float(p[0]), float(p[1])
        return np.array([0.24 * p1 + 80.0, 0.16 * p2 + 115.0])

    def grad_emissions(p: np.ndarray) -> np.ndarray:
        p1, p2 = float(p[0]), float(p[1])
        return np.array([0.20 + 0.006 * p1, 0.20 + 0.003 * p2])

    constraints = [
        {"type": "eq", "fun": lambda p: p[0] + p[1] - total_load, "jac": lambda p: np.array([1.0, 1.0])},
        {"type": "ineq", "fun": lambda p: emission_limit - total_emissions(p), "jac": lambda p: -grad_emissions(p)},
    ]
    bounds = [(g1_min, g1_max), (g2_min, g2_max)]
    x0 = np.array([np.clip(target_g1, g1_min, g1_max), np.clip(target_g2, g2_min, g2_max)])

    res = minimize(
        fuel_cost,
        x0,
        jac=grad_cost,
        method="SLSQP",
        bounds=bounds,
        constraints=constraints,
        options={"maxiter": 1000, "ftol": 1e-9, "disp": False},
    )
    if not res.success:
        raise RuntimeError(f"KKT nonlinear optimization failed: {res.message}")

    opt_p = res.x
    opt_cost = fuel_cost(opt_p)
    opt_emis = total_emissions(opt_p)

    target_p = np.array([target_g1, target_g2])
    target_cost = fuel_cost(target_p)
    target_emis = total_emissions(target_p)

    # Full KKT multipliers including active box bounds:
    # grad_f + lambda_eq * grad_h + mu_emis * grad_e + nu_upper * e_upper - nu_lower * e_lower = 0
    gf = grad_cost(opt_p)
    gh = np.array([1.0, 1.0])
    ge = grad_emissions(opt_p)

    # Identify active inequality constraints (emission + box bounds)
    tol = 1e-5
    active_ineq_grads: List[np.ndarray] = []
    active_ineq_names: List[str] = []

    emis_active = (emission_limit - opt_emis) <= tol
    if emis_active:
        active_ineq_grads.append(ge)
        active_ineq_names.append("emission_limit")

    if opt_p[0] - g1_min <= tol:
        active_ineq_grads.append(np.array([-1.0, 0.0]))
        active_ineq_names.append("gen1_min")
    if g1_max - opt_p[0] <= tol:
        active_ineq_grads.append(np.array([1.0, 0.0]))
        active_ineq_names.append("gen1_max")
    if opt_p[1] - g2_min <= tol:
        active_ineq_grads.append(np.array([0.0, -1.0]))
        active_ineq_names.append("gen2_min")
    if g2_max - opt_p[1] <= tol:
        active_ineq_grads.append(np.array([0.0, 1.0]))
        active_ineq_names.append("gen2_max")

    if not active_ineq_grads:
        lambda_eq = float(-np.mean(gf))
        ineq_multipliers: Dict[str, float] = {}
        stationarity_vec = gf + lambda_eq * gh
    else:
        # Solve min || [gh, G_active] @ [lambda_eq, mu_active] + gf ||^2
        # subject to mu_active >= 0
        from scipy.optimize import lsq_linear

        A_kkt = np.column_stack([gh] + active_ineq_grads)
        lb = [-np.inf] + [0.0] * len(active_ineq_grads)
        ub = [np.inf] * (1 + len(active_ineq_grads))
        kkt_fit = lsq_linear(A_kkt, -gf, bounds=(lb, ub))
        lambda_eq = float(kkt_fit.x[0])
        ineq_multipliers = {
            name: round(float(val), 6)
            for name, val in zip(active_ineq_names, kkt_fit.x[1:])
        }
        stationarity_vec = gf + A_kkt @ kkt_fit.x

    mu_emission = ineq_multipliers.get("emission_limit", 0.0)
    stationarity_norm = float(np.linalg.norm(stationarity_vec))
    primal_load_err = float(abs(opt_p[0] + opt_p[1] - total_load))
    emission_violation = float(max(0.0, opt_emis - emission_limit))
    dual_violation = float(max(0.0, -min([0.0] + list(ineq_multipliers.values()))))
    comp_slackness = float(abs(mu_emission * (opt_emis - emission_limit)))

    # Generate dispatch cost curve over P1 in [max(g1_min, total_load-g2_max), min(g1_max, total_load-g2_min)]
    p1_low = max(g1_min, total_load - g2_max)
    p1_high = min(g1_max, total_load - g2_min)
    curve_points = []
    for p1_val in np.linspace(p1_low, p1_high, 25):
        p2_val = total_load - p1_val
        pt = np.array([p1_val, p2_val])
        curve_points.append(
            {
                "p1_mwh": round(float(p1_val), 2),
                "p2_mwh": round(float(p2_val), 2),
                "cost_etb": round(fuel_cost(pt), 2),
                "emissions": round(total_emissions(pt), 4),
                "feasible_emissions": bool(total_emissions(pt) <= emission_limit + 1e-6),
            }
        )

    return {
        "total_system_load_mwh": total_load,
        "emission_limit": emission_limit,
        "target_dispatch": {
            "g1_mwh": target_g1,
            "g2_mwh": target_g2,
            "g1_cost_etb": round(0.12 * target_g1**2 + 80.0 * target_g1, 2),
            "g2_cost_etb": round(0.08 * target_g2**2 + 115.0 * target_g2, 2),
            "fuel_cost_etb": round(target_cost, 2),
            "emissions": round(target_emis, 4),
        },
        "optimal_dispatch": {
            "g1_mwh": round(float(opt_p[0]), 4),
            "g2_mwh": round(float(opt_p[1]), 4),
            "g1_cost_etb": round(0.12 * float(opt_p[0])**2 + 80.0 * float(opt_p[0]), 2),
            "g2_cost_etb": round(0.08 * float(opt_p[1])**2 + 115.0 * float(opt_p[1]), 2),
            "fuel_cost_etb": round(opt_cost, 2),
            "emissions": round(opt_emis, 4),
            "cost_savings_vs_target_etb": round(target_cost - opt_cost, 2),
        },
        "kkt_conditions": {
            "lambda_equality_multiplier": round(lambda_eq, 6),
            "mu_emission_multiplier": round(mu_emission, 6),
            "active_inequality_multipliers": ineq_multipliers,
            "emission_constraint_binding": bool(abs(opt_emis - emission_limit) < 1e-4),
            "stationarity_residual": round(stationarity_norm, 10),
            "primal_load_error": round(primal_load_err, 10),
            "emission_violation": round(emission_violation, 10),
            "dual_feasibility_violation": round(dual_violation, 10),
            "complementary_slackness": round(comp_slackness, 10),
        },
        "dispatch_curve": curve_points,
    }


def solve_all(dataset: Dict[str, Any] | None = None) -> Dict[str, Any]:
    """Run all 5 Operations Research chapters and return structured results."""
    data = copy.deepcopy(DEFAULT_EEP_DATASET)
    if dataset:
        for key, val in dataset.items():
            if key in data and isinstance(val, dict):
                data[key].update(val)

    return {
        "chapter_2_lp": solve_linear_programming(data["lp_parameters"]),
        "chapter_3_transportation": solve_transportation(data["transportation_parameters"]),
        "chapter_4_queuing": solve_queuing(data["queuing_parameters"]),
        "chapter_5_game_theory": solve_game_theory(data["game_theory_parameters"]),
        "chapter_6_kkt": solve_kkt_nonlinear(data["kkt_parameters"]),
    }


if __name__ == "__main__":
    results = solve_all()
    print(json.dumps(results, indent=2))
