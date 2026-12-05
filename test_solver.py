"""
Comprehensive unit tests and mathematical verification for EEP Grid Optimization.
"""

import unittest
import numpy as np

from solver import (
    DEFAULT_EEP_DATASET,
    solve_all,
    solve_game_theory,
    solve_kkt_nonlinear,
    solve_linear_programming,
    solve_queuing,
    solve_transportation,
)


class TestEEPOptimization(unittest.TestCase):
    def setUp(self) -> None:
        self.results = solve_all(DEFAULT_EEP_DATASET)

    def test_chapter_2_lp_optimality_and_duality(self) -> None:
        lp = self.results["chapter_2_lp"]
        self.assertAlmostEqual(lp["optimal_hydro_mwh"], 120.0, places=5)
        self.assertAlmostEqual(lp["optimal_wind_mwh"], 0.0, places=5)
        self.assertAlmostEqual(lp["max_economic_value_etb"], 420000.0, places=4)

        # Verify constraints and complementary slackness
        c1, c2 = lp["constraints"]
        self.assertTrue(c1["binding"])
        self.assertAlmostEqual(c1["used"], 180.0, places=5)
        self.assertAlmostEqual(c1["slack"], 0.0, places=5)
        self.assertAlmostEqual(c1["shadow_price_etb"], 3500.0 / 1.5, places=3)

        self.assertFalse(c2["binding"])
        self.assertAlmostEqual(c2["used"], 240.0, places=5)
        self.assertAlmostEqual(c2["slack"], 60.0, places=5)
        self.assertAlmostEqual(c2["shadow_price_etb"], 0.0, places=5)

    def test_chapter_3_transportation_balance_and_cost(self) -> None:
        tp = self.results["chapter_3_transportation"]
        alloc = np.array(tp["allocation_matrix"])
        supply = np.array(tp["supply"])
        demand = np.array(tp["demand"])

        # Non-negativity and exact supply/demand satisfaction
        self.assertTrue(np.all(alloc >= -1e-7))
        np.testing.assert_allclose(alloc.sum(axis=1), supply, atol=1e-6)
        np.testing.assert_allclose(alloc.sum(axis=0), demand, atol=1e-6)

        # Optimal routing cost: 80*15 + 10*25 + 110*18 + 100*20 = 5430 ETB
        self.assertAlmostEqual(tp["min_total_transmission_cost_etb"], 5430.0, places=4)

    def test_chapter_4_queuing_erlang_c_and_littles_law(self) -> None:
        q = self.results["chapter_4_queuing"]
        self.assertEqual(q["optimal_servers"], 5)
        self.assertEqual(q["min_stable_servers"], 3)

        lam = q["arrival_rate_lambda"]
        mu = q["service_rate_mu"]
        for row in q["server_sweep"]:
            s = row["servers_s"]
            self.assertLess(row["utilization_rho"], 1.0)
            self.assertAlmostEqual(row["utilization_rho"], lam / (s * mu), places=5)
            # Little's Law checks: Lq = lambda * Wq, Ls = lambda * Ws
            self.assertAlmostEqual(row["lq_avg_queue"], lam * row["wq_avg_wait_hours"], places=4)
            self.assertAlmostEqual(row["ls_avg_in_system"], lam * row["ws_avg_system_hours"], places=4)
            self.assertAlmostEqual(
                row["total_hourly_cost_etb"],
                row["crew_cost_etb_hr"] + row["downtime_cost_etb_hr"],
                places=2,
            )

    def test_chapter_5_game_theory_mixed_nash_equilibrium(self) -> None:
        gt = self.results["chapter_5_game_theory"]
        self.assertFalse(gt["has_saddle_point"])
        self.assertAlmostEqual(gt["maximin_value"], 5.0, places=5)
        self.assertAlmostEqual(gt["minimax_value"], 6.0, places=5)

        p = np.array(gt["eep_mixed_strategy"])
        q = np.array(gt["industry_mixed_strategy"])
        M = np.array(gt["payoff_matrix"])

        self.assertAlmostEqual(p.sum(), 1.0, places=6)
        self.assertAlmostEqual(q.sum(), 1.0, places=6)
        self.assertAlmostEqual(p[0], 1.0 / 3.0, places=5)
        self.assertAlmostEqual(q[0], 5.0 / 6.0, places=5)
        self.assertAlmostEqual(gt["equilibrium_game_value"], 16.0 / 3.0, places=5)

        # Indifference check: p^T M = [V, V] and M q = [V, V]^T
        np.testing.assert_allclose(p @ M, [gt["equilibrium_game_value"]] * 2, atol=1e-4)
        np.testing.assert_allclose(M @ q, [gt["equilibrium_game_value"]] * 2, atol=1e-4)

    def test_chapter_6_kkt_optimality_and_conditions(self) -> None:
        kkt = self.results["chapter_6_kkt"]
        opt = kkt["optimal_dispatch"]
        cond = kkt["kkt_conditions"]

        self.assertAlmostEqual(opt["g1_mwh"] + opt["g2_mwh"], 100.0, places=6)
        self.assertAlmostEqual(opt["g1_mwh"], 80.0, places=4)
        self.assertAlmostEqual(opt["g2_mwh"], 20.0, places=4)
        self.assertAlmostEqual(opt["fuel_cost_etb"], 9500.0, places=2)
        self.assertLessEqual(opt["emissions"], kkt["emission_limit"])

        # Strict KKT checks
        self.assertAlmostEqual(cond["stationarity_residual"], 0.0, places=6)
        self.assertAlmostEqual(cond["primal_load_error"], 0.0, places=6)
        self.assertAlmostEqual(cond["emission_violation"], 0.0, places=6)
        self.assertAlmostEqual(cond["dual_feasibility_violation"], 0.0, places=6)
        self.assertAlmostEqual(cond["complementary_slackness"], 0.0, places=6)

    def test_custom_parameter_sensitivity(self) -> None:
        # Verify tightening emission limit makes emission constraint binding in KKT
        custom_kkt = solve_kkt_nonlinear(
            {
                "total_system_load_mwh": 100.0,
                "target_generator_1_mwh": 55.0,
                "target_generator_2_mwh": 45.0,
                "emission_limit": 35.0,
            }
        )
        self.assertTrue(custom_kkt["kkt_conditions"]["emission_constraint_binding"])
        self.assertGreater(custom_kkt["kkt_conditions"]["mu_emission_multiplier"], 0.0)
        self.assertAlmostEqual(custom_kkt["kkt_conditions"]["stationarity_residual"], 0.0, places=5)


if __name__ == "__main__":
    unittest.main(verbosity=2)
