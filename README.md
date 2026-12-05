# Ethiopian Electric Power (EEP) Grid & Substation Load Allocation Optimization

**Course:** Operations Research and Optimization (Stat4092)  
**Institution:** Debre Berhan University, College of Computing, Department of Data Science  
**Project Track:** Project 3 – Electric Power Grid & Substation Load Allocation Optimization  

## Project Structure
- `solver.py` — Integrated Python Operations Research solver (Chapters 2–6: LP, Transportation, $M/M/s$ Queuing, 2×2 Game Theory, Nonlinear Dispatch & KKT verification).
- `test_solver.py` — Unit test suite verifying optimality, duality, Erlang-C / Little's Law, Nash equilibrium indifference, and KKT conditions.
- `server.py` — Local HTTP server serving the interactive dashboard and `/api/defaults`, `/api/solve` endpoints.
- `static/` — Interactive web UI (`index.html`, `styles.css`, `app.js`).

## How to Run

### 1. Run the Python Solver
```bash
python solver.py
```

### 2. Run Unit Tests
```bash
python test_solver.py
```

### 3. Launch the Interactive Web Dashboard
```bash
python server.py
```
Then open **http://127.0.0.1:8050** in your browser.
