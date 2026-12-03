# AI-Musical-Chairs-and-OOPS-Index
🪑 AI shock → chairs disappear → everyone re-competes → wages clear. Zero-knob engine simulating labor market chain reactions, from job displacement to reallocation contests. 📊 Home of the upcoming OOPS Index — occupation-level unemployment risk under AI progress. Engine first, index dropping soon. Watch this repo. 👀

---

**A zero-free-parameter engine that simulates the chain reactions of AI shocks on the labor market.**

**Authors**: Ruixi Jiang (姜睿曦), Dorothy Song (宋椿泥)

[中文 README](README.zh-CN.md)

---

This project models the labor market as a game of musical chairs. When AI improves,
chairs disappear and everyone re-competes for those that remain: an AI shock destroys
positions, displaced workers bid for surviving ones, wages adjust until the market
clears, and every chain of moves must end with someone sitting down.

**This project has three parts:**

- **The engine** (`engine/`, `model/`) — a zero-free-parameter model of the labor
  market: 403 occupations in a nine-dimension capability space, AI capability advancing
  against each occupation's requirements, positions disappearing as coverage grows, and
  the displaced re-competing for surviving chairs round by round (hard eligibility
  gates, scarcity-weighted bidding, displacement defense, wage adjustment) until the
  market settles. Built on OECD, Balam/ADI, ILO, and BLS data.
- **The dashboard** (`docs/`) — a playable instrument built on the same engine,
  deliberately entertaining (treemap, injections, a silicon-based-life news ticker,
  and an ending). It builds intuition and travels well; a professionally-oriented
  analytical dashboard will follow as the analysis matures (see [oops/](oops/OOPS.md)).
- **The OOPS Index** (`oops/`) — the index the engine is built to power: for every
  occupation, how likely it is to survive to the end of the AI era, computed from the
  engine's dynamics. Methodology: [OOPS.md](oops/OOPS.md); first edition awaits new data.

![The dashboard: 403 occupations, sized by live job counts, colored by wage](assets/dashboard.png)

## How it works

**Capability requirements and automation.** Every occupation has capability
requirements (nine dimensions). The closer AI's capabilities approach an occupation's
requirements, the higher the occupation's L3 automation rate. As automation rises,
positions in each occupation keep shrinking.

**Re-competition of the displaced.** The displaced do not disappear. They enter the
labor market and bid for the positions that remain. Competition proceeds round by round:

1. **Vacancies open.** All unfilled positions are open for bidding. The unemployed may
   bid for any position, with no direction restriction.
2. **Eligibility is a hard gate.** Every capability the position requires must be met by
   the bidder plus AI assistance. Fail any one and you are out; strength in other
   dimensions cannot compensate. A lawyer bidding to drive trucks fails on the three
   physical dimensions and is out.
3. **The scarce win.** Qualified bidders are scored by effective capability beyond the
   job's requirements × the capability's importance to the job × its scarcity; the
   highest score wins. Incumbents defend their chairs: a challenger must strictly
   outscore the incumbent to take over; ties go to the incumbent.
4. **Wages adjust.** Vacancies that no one can fill see wages rise round by round to
   attract bidders; positions with excess bidders see wages fall. Wage changes reshape
   the next round of bidding.
5. **Chained refilling.** Whoever wins a new position vacates their old one, and it must
   be refilled by an unemployed worker in the same round. Positions are never left
   empty, and never destroyed except by automation.
6. **Round-by-round convergence.** Each round changes wages, incumbency, and the
   unemployment pool. This repeats until no one can improve their situation by moving,
   and the market reaches a steady state.

**Everything is connected.** AI's capability is globally shared. Any single dimension's
improvement shrinks every occupation's capability gap at once; automation rates,
positions, wages, and workforce composition are all recomputed. The model has **zero
free parameters**: only conditions (logic rules) and quantities (computed from data).

**Model documentation: [MODEL.md](model/MODEL.md) (English) · [MODEL.zh-CN.md](model/MODEL.zh-CN.md) (中文) · LaTeX source: `model_en.tex` / `model.tex`**

## The dashboard

An interactive instrument for exploring the model: treemap of 403 occupations,
capability controls, injection, and a news ticker that narrates the market as a
silicon-based-life takeover (with a matching soundtrack):

- Area = live job count, color = wage, grouped by ISCO major group
- 9-dimension AI capability controls; every adjustment evolves the market from its previous state
- Inject job-replacement rates per occupation: coverage progress κ rises by exactly the injected share, capability gaps contract by rule, and the whole market re-computes
- Occupation panels: capability radar (required / incumbents+AI / AI), job & wage histories, origin composition
- Session data export (JSON)

![Occupation panel and capability radar](assets/panel.png)

![A shock propagating: flows, falling wages, origin inflows](assets/action.png)

```bash
cd docs
python -m http.server 8765
# open http://127.0.0.1:8765/index.html
```

The dashboard is also deployed on GitHub Pages (see the link at the top of the repository page).

## Thesis: AI doesn't just take jobs. It democratizes.

Every capability dimension AI covers stops being scarce. The model encodes this
literally: a worker's effective capability is `max(worker, AI)`, so AI lifts everyone's
floor, and the scarcity weight of each dimension falls as AI's supply of it grows.
The premium that once came from *being one of the few who could* evaporates,
dimension by dimension.

What remains is a labor market where humans compete not on what they know, but on
what AI still cannot do. Skill scarcity is not eroded gradually; it is fought over,
position by position, and the fighting is visible in the data: wages move, incumbents
are displaced, and the origin of every chair changes hands.

This repository is the instrument for watching it happen.

## Outlook

The long-term goal of this project is a dynamic labor-market model for the era of
continuous AI-driven skill democratization. The current dashboard is deliberately
playful, an instrument for building intuition. As the analysis matures
(see [oops/](oops/OOPS.md)), we will design a dedicated, professionally-oriented
analytical dashboard on top of the same engine.

## Quickstart (engine)

```bash
python engine/test_engine.py   # verification suite: conservation, eligibility, persistence, events
```

```python
from engine import Engine

eng = Engine()
state = eng.init_state(eng.C0)                       # persistent market state
eng.apply_shock(state, {eng.codes.index('2512'): 0.30})  # 30% shock to ISCO 2512
history = eng.step(state)                            # evolve to steady state, per-round snapshots
state['pool']    # unemployment pool (by origin occupation)
state['comp']    # origin composition of current holders, per occupation
```

The market state is persistent: each `apply_shock` / `apply_c` builds on the previous
state (wages, holdings, pool, origin composition), so sequential shocks compound.
A JavaScript mirror (`docs/engine.js`) is bit-for-bit consistent with the Python engine
(`docs/parity.js`).

## Architecture: engine ↔ dashboard interop

The dashboard and the engine are fully interoperable: the browser runs a JavaScript
mirror of the Python engine, verified bit-for-bit consistent (`docs/parity.js`). Both
sides share a stable API contract (documented at the top of each engine file), so the
engine, the dashboard, the documentation, and the data can each be updated
independently. The parity suite and the 28-check test suite guard consistency
across parts.

## What's in this repository

- `docs/` — the interactive dashboard
- `engine/` — the simulation engine (`engine.py`, rules R1–R9), verification suite (`test_engine.py`), and `export_data.py` (regenerates `docs/occupations.json` + `docs/l3base.json` from the data archive)
- `model/` — model documentation: `MODEL.md` / `MODEL.zh-CN.md` (rendered), `model_en.tex` / `model.tex` (paper source)
- `data/` — `ISCO08_research_table.csv` (occupation-level inputs), `bidirectional_engine.pkl` (capability requirements, employment, Balam baseline L3), `adi_*.csv` (ADI *Delegation Divide* employment estimates)
- `crosswalk/` — BALAM crosswalk construction (O*NET ↔ ISCO-08)
- `oops/` — OOPS Index methodology ([OOPS.md](oops/OOPS.md) · [OOPS.zh-CN.md](oops/OOPS.zh-CN.md))
- `assets/` — dashboard screenshots used in this README

## Data sources

- **Capability framework & AI exposure** — OECD (2026) [1]
- **Occupation classification** — ILO ISCO-08 (2012) [2]
- **O*NET crosswalk** — O*NET Center (2019) [3]
- **ISCO ↔ SOC crosswalk** — U.S. BLS, via the World Bank reproducibility package (2025) [4]
- **Employment estimates & baseline L3** — Balam Labs, ADI (2026) [5]
- **Wages** — U.S. BLS OEWS (May 2024) [6]

The model is re-run and re-released whenever a source updates; each refresh is published
as a versioned GitHub Release tied to a reproducible data snapshot.

## References

1. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026. https://www.oecd.org/en/about/projects/artificial-intelligence-and-future-of-skills.html
2. ILO. *International Standard Classification of Occupations 2008 (ISCO-08): Structure, Group Definitions and Correspondence Tables*. International Labour Office, Geneva, 2012.
3. O*NET Center. *O*NET-SOC 2010 to O*NET-SOC 2019 Crosswalk*. National Center for O*NET Development, 2019.
4. U.S. Bureau of Labor Statistics. *Crosswalk between the International Standard Classification of Occupations (ISCO-08) and the 2010 Standard Occupational Classification (SOC)* (`ISCO_SOC_Crosswalk.xls`). Accessed via the World Bank Reproducibility Package for *The Exposure of Workers to Artificial Intelligence in Low- and Middle-Income Countries*, 2025.
5. Balam Labs. *The Delegation Divide: An Open Index of AI-Agent Delegability across Occupations and Countries* (ADI), 2026. Underlying file: `salidas/indice_isco_detalle.csv` (field `empleo_mundial`).
6. U.S. Bureau of Labor Statistics. *Occupational Employment and Wage Statistics (OEWS)*, May 2024. Mean annual wage.
7. U.S. Bureau of Labor Statistics. *Census of Fatal Occupational Injuries (CFOI)*, 2024 (released February 2026).
8. Bruls, M., Huizing, K., & van Wijk, J. J. "Squarified Treemaps." *Proceedings of the Joint Eurographics and IEEE TCVG Symposium on Visualization*, 33–42, 2000. (Dashboard layout algorithm.)

## Limitations

- **The L3–unemployment–capability link is not identified.** The cross-section contains
  no occupation at intermediate or high automation (max baseline L3 ≈ 0.65), so the
  capability→automation response cannot be fitted; the bridge is an explicit assumption.
  All capability-change results are **scenario analysis under stated conventions,
  not fitted predictions**.
- **US-centric structures on a global market**: global employment uses a US-based
  occupational classification; wages are US OEWS levels applied worldwide.
- **Perfect-sorting skill proxy** (skills anchored to the occupation of origin),
  **no job creation**, **partial equilibrium** (product demand exogenous).
- **Coarse capability scores**: 0–5 expert ratings; small differences are not meaningful.
- We are waiting for a longitudinal ADI (Balam) wave to identify the L3 response
  directly. Details: [MODEL.md §6](model/MODEL.md) and [OOPS.md §9](oops/OOPS.md).

## Contributing

This project has open gaps, and contributions are welcome:

- **Data**: longitudinal task-level automation measurements, updated employment and
  wage data. The L3-to-unemployment link is waiting for new data to be identified.
- **Research discussion**: the form of the L3–unemployment–capability response, tests
  of the coverage-bridge assumption, the design of the OOPS Index. Open an Issue.
- **Code**: improvements to the engine and dashboard. The Python and JavaScript
  engines must stay bit-for-bit consistent; please run the test suite and the parity
  check before submitting.

## Citation

If you use this engine, the dashboard, or the data in your research, please cite:

```bibtex
@misc{jiang2026aimusicalchairs,
  title  = {AI Musical Chairs: a labor market engine},
  author = {Jiang, Ruixi and Song, Dorothy},
  year   = {2026},
  note   = {Working paper and software},
  url    = {https://github.com/2Jdc123/AI-Musical-Chairs-and-OOPS-Index}
}
```

## License

MIT (code). Data files retain the licenses of their original sources.
