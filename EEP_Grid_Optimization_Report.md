# Operations Research & Optimization Technical Report
## Electric Power Grid & Substation Load Allocation Optimization (EEP)

**Course:** Operations Research and Optimization (Stat4092)  
**Program:** B.Sc. in Data Science (4th Year)  
**Institution:** Debre Berhan University, College of Computing, Department of Data Science  
**Case Organization:** Ethiopian Electric Power (EEP)  

---

## Executive Summary

Ethiopian Electric Power (EEP) operates a national generation and transmission network integrating hydroelectric plants, wind farms, regional substations, and industrial zones. Using Python (`scipy.optimize`, `numpy`, and exact analytical queuing/game-theoretic solvers), all five Operations Research modules were modeled, solved, and verified against optimality and feasibility criteria.

| Chapter | OR Methodology | Optimal Decision | Optimal Objective | Key Operational Insight |
| :--- | :--- | :--- | :--- | :--- |
| **Ch. 2** | Linear Programming (HiGHS) | Hydro = **120.0 MWh**, Wind = **0.0 MWh** | **420,000.00 ETB** | Turbine capacity (180 hrs) is the sole bottleneck; shadow price = 2,333.33 ETB/hr |
| **Ch. 3** | Balanced Transportation | 4 active corridors (300 MWh total) | **5,430.00 ETB** | Direct Plant→Zone pairing minimizes line losses; Plant B→Zone 2 carries 110 MWh |
| **Ch. 4** | $M/M/s$ Queuing Theory | **$s^* = 5$ maintenance crews** | **7,260.74 ETB/hr** | Saves **5,961.73 ETB/hr** vs. $s=3$ by cutting wait time from 14.04 min to 0.52 min |
| **Ch. 5** | 2×2 Game Theory | EEP: **(33.33%, 66.67%)**, Ind.: **(83.33%, 16.67%)** | **$V^* = 5.3333$** | No pure saddle point; EEP should favor Dynamic Time-of-Use pricing 2/3 of the time |
| **Ch. 6** | Nonlinear Dispatch & KKT | $P_1^* = \mathbf{80.0\text{ MWh}}$, $P_2^* = \mathbf{20.0\text{ MWh}}$ | **9,500.00 ETB** | Saves **600.00 ETB** (5.94%) over target (55/45) while keeping emissions at 39.80 < 40.0 |

---

## 1. Chapter 2: Linear Programming — Industrial Power Allocation Mix

### 1.1 Mathematical Formulation
Let $x_1$ be the Hydro Power Block allocation (MWh) and $x_2$ be the Wind Farm Block allocation (MWh).

$$\max Z = 3500 x_1 + 2800 x_2$$

Subject to:
$$1.5 x_1 + 2.0 x_2 \le 180 \quad \text{(Turbine Capacity Hours)}$$
$$2.0 x_1 + 1.0 x_2 \le 300 \quad \text{(Transmission Corridor Capacity, MWh)}$$
$$x_1, x_2 \ge 0$$

### 1.2 Computed Output
- **Optimal Generation Mix:** $x_1^* = 120.0\text{ MWh}$ (Hydro), $x_2^* = 0.0\text{ MWh}$ (Wind)
- **Maximum Economic Value:** $Z^* = 420,000.00\text{ ETB}$
- **Feasible Region Corner Points:**
  - $(0, 0) \implies 0.00\text{ ETB}$
  - $(120, 0) \implies 420,000.00\text{ ETB}$ *(Optimal)*
  - $(0, 90) \implies 252,000.00\text{ ETB}$
- **Constraint & Shadow Price Analysis:**
  - **Turbine Capacity:** Used $180.0 / 180.0\text{ hrs}$, Slack $= 0.0\text{ hrs}$ (**Binding**), Shadow Price $= 2,333.33\text{ ETB/hr}$
  - **Transmission Corridor:** Used $240.0 / 300.0\text{ MWh}$, Slack $= 60.0\text{ MWh}$ (**Non-binding**), Shadow Price $= 0.00\text{ ETB/MWh}$

### 1.3 Expert Interpretation
Hydro power dominates wind on both economic value per MWh ($3,500 > 2,800\text{ ETB}$) and turbine-hour efficiency ($1.5 < 2.0\text{ hrs/MWh}$). Consequently, Hydro yields $3,500 / 1.5 = 2,333.33\text{ ETB}$ per turbine hour compared to Wind's $2,800 / 2.0 = 1,400.00\text{ ETB}$ per turbine hour. Every additional turbine hour added to the system increases total industrial economic value by **2,333.33 ETB**, whereas expanding transmission corridor capacity beyond $300\text{ MWh}$ yields zero marginal gain until turbine capacity is expanded.

---

## 2. Chapter 3: Transportation Problem — Grid Power Routing Logistics

### 2.1 Mathematical Formulation
Let $x_{ij} \ge 0$ denote power (MWh) transmitted from Generation Plant $i \in \{A, B, C\}$ to Industrial Zone $j \in \{1, 2, 3\}$ with unit transmission loss cost $c_{ij}$:

$$\min Z = \sum_{i=1}^{3} \sum_{j=1}^{3} c_{ij} x_{ij}$$

Subject to balanced supply $[90, 110, 100]$ and demand $[80, 120, 100]$ (Total $= 300\text{ MWh}$).

### 2.2 Computed Output
- **Minimum Total Transmission Loss Cost:** **5,430.00 ETB**
- **Optimal Routing Schedule:**
  - **Generation Plant A $\to$ Industrial Zone 1:** $80.0\text{ MWh}$ @ $15.0\text{ ETB/MWh} = 1,200.00\text{ ETB}$
  - **Generation Plant A $\to$ Industrial Zone 2:** $10.0\text{ MWh}$ @ $25.0\text{ ETB/MWh} = 250.00\text{ ETB}$
  - **Generation Plant B $\to$ Industrial Zone 2:** $110.0\text{ MWh}$ @ $18.0\text{ ETB/MWh} = 1,980.00\text{ ETB}$
  - **Generation Plant C $\to$ Industrial Zone 3:** $100.0\text{ MWh}$ @ $20.0\text{ ETB/MWh} = 2,000.00\text{ ETB}$

### 2.3 Expert Interpretation
The network exhibits strong regional affinity: Plant A serves all of Zone 1 ($80\text{ MWh}$) at the lowest corridor cost ($15\text{ ETB/MWh}$) and sends its remaining $10\text{ MWh}$ to Zone 2. Plant B dedicates its entire $110\text{ MWh}$ capacity to Zone 2 ($18\text{ ETB/MWh}$), and Plant C dedicates its entire $100\text{ MWh}$ to Zone 3 ($20\text{ ETB/MWh}$). High-loss cross-regional corridors (e.g., Plant A $\to$ Zone 3 at $45\text{ ETB/MWh}$ and Plant C $\to$ Zone 1 at $40\text{ ETB/MWh}$) are completely avoided.

---

## 3. Chapter 4: Queuing Theory ($M/M/s$) — Substation Fault Management

### 3.1 System Parameters & Stability
- Mean fault arrival rate: $\lambda = 15.0\text{ faults/hr}$
- Mean service rate per crew: $\mu = 6.0\text{ faults/hr}$
- Offered traffic intensity: $a = \lambda / \mu = 2.5\text{ Erlangs}$
- Stability condition ($\rho = \lambda / (s\mu) < 1$): requires $s \ge 3$ crews
- Hourly crew wage: $C_w = 400.00\text{ ETB/hr}$; Grid downtime penalty: $C_d = 2,000.00\text{ ETB/hr}$ per active fault

### 3.2 Computed Erlang-C Sweep

| Crews ($s$) | Utilization ($\rho$) | $P_{\text{wait}}$ | Avg Queue ($L_q$) | Avg in System ($L_s$) | Wait $W_q$ (min) | Crew Cost (ETB/hr) | Downtime Cost (ETB/hr) | Total Cost (ETB/hr) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 3 | 83.3% | 70.22% | 3.511 | 6.011 | 14.04 | 1,200.00 | 12,022.47 | 13,222.47 |
| 4 | 62.5% | 31.99% | 0.533 | 3.033 | 2.13 | 1,600.00 | 6,066.19 | 7,666.19 |
| **5 ★** | **50.0%** | **13.04%** | **0.130** | **2.630** | **0.52** | **2,000.00** | **5,260.74** | **7,260.74** |
| 6 | 41.7% | 4.92% | 0.035 | 2.535 | 0.14 | 2,400.00 | 5,070.30 | 7,470.30 |

### 3.3 Expert Interpretation
Operating at the minimum stable staffing ($s = 3$) creates severe congestion: 70.22% of fault alerts wait in queue, averaging $14.04\text{ minutes}$ of queue delay and generating $12,022.47\text{ ETB/hr}$ in downtime penalties. Adding two additional crews ($s^* = 5$) increases labor cost by only $800\text{ ETB/hr}$ while slashing downtime penalties by $6,761.73\text{ ETB/hr}$—a **net savings of 5,961.73 ETB/hr (45.09% cost reduction)** and reducing average queue wait to just **31.3 seconds** ($0.52\text{ min}$). Beyond $s = 5$, marginal labor costs outweigh marginal downtime reductions.

---

## 4. Chapter 5: Game Theory — Peak-Load Pricing Competition

### 4.1 Payoff Matrix & Saddle Point Check
EEP (row player, maximizing grid stability/revenue index) vs. Industrial Consumers (column player, minimizing):

$$M = \begin{bmatrix} 6.0 & 2.0 \\ 5.0 & 7.0 \end{bmatrix}$$

- **Row Minimums:** $\min(6, 2) = 2.0$, $\min(5, 7) = 5.0 \implies \text{Maximin} = 5.0$
- **Column Maximums:** $\max(6, 5) = 6.0$, $\max(2, 7) = 7.0 \implies \text{Minimax} = 6.0$
- Since $\text{Maximin } (5.0) \neq \text{Minimax } (6.0)$, **no pure-strategy saddle point exists**.

### 4.2 Mixed-Strategy Nash Equilibrium
- **EEP Optimal Mix:**
  - Flat Tariff Rate: $p_1^* = 1/3 \approx \mathbf{33.33\%}$
  - Dynamic Time-of-Use Pricing: $p_2^* = 2/3 \approx \mathbf{66.67\%}$
- **Industrial Consumer Optimal Mix:**
  - Constant Shift Production: $q_1^* = 5/6 \approx \mathbf{83.33\%}$
  - Load Shifting to Off-Peak: $q_2^* = 1/6 \approx \mathbf{16.67\%}$
- **Equilibrium Game Value:** $V^* = 16/3 \approx \mathbf{5.3333}$

### 4.3 Expert Interpretation
Because industrial consumers can exploit a predictable Flat Tariff by shifting or maintaining load to their advantage (dropping EEP's index to 2.0), EEP must deploy **Dynamic Time-of-Use Pricing two-thirds of the time**. This mixed strategy guarantees an expected grid stability/revenue index of **5.3333**, strictly outperforming the pure maximin floor of 5.0.

---

## 5. Chapter 6: Nonlinear Optimization & KKT — Generator Fuel-Cost Allocation

### 5.1 Mathematical Formulation
Minimize total quadratic fuel cost across Generator 1 ($P_1$) and Generator 2 ($P_2$):

$$\min C(P_1, P_2) = (0.12 P_1^2 + 80 P_1) + (0.08 P_2^2 + 115 P_2)$$

Subject to:
$$P_1 + P_2 = 100.0\text{ MWh}$$
$$E(P_1, P_2) = (0.20 P_1 + 0.003 P_1^2) + (0.20 P_2 + 0.0015 P_2^2) \le 40.0$$
$$20.0 \le P_1 \le 80.0, \quad 20.0 \le P_2 \le 80.0$$

### 5.2 Target vs. Optimal Dispatch

| Metric | Target Dispatch (55 / 45) | Optimal KKT Dispatch (80 / 20) | Improvement |
| :--- | :---: | :---: | :---: |
| Generator 1 ($P_1$) | 55.00 MWh | **80.00 MWh** | +25.00 MWh |
| Generator 2 ($P_2$) | 45.00 MWh | **20.00 MWh** | -25.00 MWh |
| Total Fuel Cost | 10,100.00 ETB | **9,500.00 ETB** | **-600.00 ETB (5.94% saved)** |
| Total Emissions | 32.1125 units | 39.8000 units | Within 40.0 limit |

### 5.3 Full KKT Optimality Verification
At $P^* = (80.0, 20.0)$, the emission constraint is strictly satisfied ($39.80 < 40.0$, so $\mu_{\text{emis}} = 0$), while the box bounds $P_1 \le 80$ and $P_2 \ge 20$ are active:
- **Equality Multiplier:** $\lambda_{\text{eq}} = -118.105561$
- **Emission Multiplier:** $\mu_{\text{emis}} = 0.000000$
- **Active Box-Bound Multipliers:** $\nu_1^+ = 18.905561$ ($P_1 \le 80$), $\nu_2^- = 0.094439$ ($P_2 \ge 20$)
- **Stationarity Residual ($\|\nabla \mathcal{L}\|$):** **$0.0$**
- **Primal Load Error:** **$0.0$**
- **Dual Feasibility & Complementary Slackness Violations:** **$0.0$**

### 5.4 Expert Interpretation
Generator 1 has a significantly lower linear fuel cost coefficient ($80\text{ ETB/MWh}$ vs. $115\text{ ETB/MWh}$). Even at its upper operating limit ($P_1 = 80\text{ MWh}$), its marginal fuel cost ($0.24(80) + 80 = 99.2\text{ ETB/MWh}$) remains strictly below Generator 2's marginal fuel cost at its lower limit ($0.16(20) + 115 = 118.2\text{ ETB/MWh}$). Therefore, economic dispatch pushes Generator 1 to full capacity ($80\text{ MWh}$) and Generator 2 to minimum stable load ($20\text{ MWh}$), saving **600.00 ETB per dispatch cycle** while remaining $0.20$ units below the environmental emission cap.

---

## 6. Strategic Recommendations for Ethiopian Electric Power (EEP)
1. **Prioritize Hydro Turbine Availability:** Since turbine hours carry a shadow price of **2,333.33 ETB/hr**, preventive maintenance scheduling should protect peak hydro turbine uptime before investing in additional transmission corridor expansion.
2. **Enforce Regional Corridor Affinity:** Maintain the Plant A $\to$ Zone 1, Plant B $\to$ Zone 2, and Plant C $\to$ Zone 3 dispatch structure to lock in the **5,430.00 ETB** minimum transmission loss floor.
3. **Standardize 5-Crew Substation Dispatch:** Staffing **5 repair crews** per regional fault cluster is the mathematically optimal trade-off between payroll and outage penalties, saving **5,961.73 ETB/hr** over a 3-crew baseline.
4. **Adopt Dynamic Time-of-Use Tariffs:** Transition from purely flat tariffs to a **66.7% Dynamic Time-of-Use** pricing regime to stabilize industrial peak demand.
5. **Shift Base Load Toward Generator 1:** Rebalance thermal/hydro dispatch from $(55, 45)$ to $(80, 20)$ MWh to capture a **5.94% fuel cost reduction** without breaching emission limits.
