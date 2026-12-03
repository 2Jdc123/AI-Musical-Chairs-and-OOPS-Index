# Model Documentation

*A capability-space assignment model of the labor market under AI progress. Zero free parameters: the model consists of conditions (logical rules) and quantities (computed from data).*

This document describes the model, the data pipeline that feeds it, and — just as importantly — its limitations and the data we are waiting for. 中文版本见 [MODEL.zh-CN.md](MODEL.zh-CN.md). LaTeX paper source: `model_en.tex`.

---

## 1. Data: sources, processing, and transformations

The model is built from four public research datasets, linked through a chain of occupational crosswalks into a single occupation-level table (`ISCO08_research_table.csv`, 403 ISCO-08 unit groups).

### 1.1 Capability requirements — OECD AI Capability Indicators

- **Source**: OECD, *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations* (AI and Future of Skills project, 2026).
- **Contribution used**: the nine-dimension capability framework (language, social interaction, problem solving, creativity, metacognition, knowledge memory, vision, manipulation, robotics) and per-occupation capability *requirements*, plus the baseline AI capability assessment $c_0 = (3,2,2,3,2,3,3,2,2)$.
- **Processing**: the OECD workbook covers 879 O\*NET occupations. We (i) mapped O\*NET-SOC codes to ISCO-08 unit groups through the crosswalk chain in §1.4; (ii) **averaged** capability vectors when several O\*NET occupations merge into one ISCO group; (iii) dropped residual catch-all groups (e.g. "other …" categories) whose contents are not interpretable as labor-market units, yielding **433 civilian ISCO groups**, of which **403** have complete valid data.

### 1.2 Baseline automation (L3) and global employment — Balam / ADI

- **Source**: Balam Labs, *The Delegation Divide: An Open Index of AI-Agent Delegability across Occupations and Countries* (ADI, 2026).
- **Contributions used**: (i) task-level automation assessments — 18,796 tasks rated on automation levels L1/L2/L3, aggregated to each occupation's **baseline technical delegability** $L_i^0$ (the L3 share); (ii) **global employment estimates** per ISCO occupation (`empleo_mundial`); (iii) the O\*NET-2019 ↔ ISCO-08 bridge used in §1.4.
- **Why ADI employment instead of our own estimate**: we initially built a global employment estimate ourselves (ILO two-digit totals × US within-group shares, in the spirit of the WEF *Rise of Global Digital Jobs 2024* report, p.15 [8]). We adopted ADI's figures instead, as they are constructed with an authoritative, documented methodology and are directly consistent with the L3 assessments. ADI's employment is global but rests on a US-based occupational classification; this is a known structural assumption (§6).
- **Processing**: L3 shares anchored per occupation; employments used as $N_i$.

### 1.3 Wages and access barriers — BLS

- **Wages**: U.S. BLS OEWS (May 2024), mean annual wage, mapped SOC → ISCO-08. **US wage levels are applied to the global labor market** — a strong structural assumption (§6).
- **Access barrier** $B_i$: the barrier scores in the research table, used only to exempt high-barrier occupations from displacement (rule R4).

### 1.4 The crosswalk chain

```
O*NET-SOC  ──(O*NET official 2010→2019 crosswalk)──▶  O*NET-SOC 2019
           ──(Balam bridge_onet19_to_isco)─────────▶  ISCO-08
2010 SOC   ──(BLS ISCO↔SOC crosswalk, via World Bank
              reproducibility package 2025)────────▶  ISCO-08 / OEWS wages
```

When several source occupations map to one ISCO unit, their capability vectors and wages are averaged; employment is taken from ADI at the ISCO level, so no double counting arises.

---

## 2. Environment

**Capability space.** Each occupation $i \in \{1,\dots,n\}$ is a nine-dimensional requirement vector $v_i \in \mathbb{R}^9_+$; the AI agent is a vector $c \in \mathbb{R}^9_+$ in the same space. Technology–occupation relationships reduce to vector comparisons.

**Occupation attributes.** Exogenous employment $N_i \in \mathbb{R}_+$, baseline wage $w_i^0 \in \mathbb{R}_+$, access barrier $B_i \in [0,1]$.

**Skill proxy.** A worker's skills are proxied by the capability requirements of their **occupation of origin** and do not change with reallocation (perfect-sorting steady state, in the assignment-model sense of Sattinger 1993 [9]). Bidding, eligibility, and scarcity supply are all computed from the origin-occupation capability.

## 3. Technology

**Effective capability.** AI assistance is not discounted by the access barrier: eligibility uses $\tilde{c}_j = c$ (the worker already holds access to their own work environment). The barrier operates at the assignment stage instead (R4 exemption).

**Technical delegability (L3).** With initial gap $g_i^0 = \max(v_i - c_0, 0)$ and $S_i = \sum_k g_{ik}^0$, the **coverage progress** is

$$\kappa_i(c) = \begin{cases} \dfrac{\sum_k \min\big(\max(c_k - c_{0k},\, 0),\ g_{ik}^0\big)}{S_i}, & S_i > 0, \\[8pt] 1, & S_i = 0, \end{cases}$$

and delegability is bridged from the measured baseline:

$$L_i(c) = L_i^0 + (1 - L_i^0)\,\kappa_i(c).$$

At $c = c_0$: $L_i = L_i^0$ (anchored to ADI's measurement). At full coverage ($\kappa_i = 1$): $L_i = 1$ (axiom).

**Position destruction.** $E_i(c) = \kappa_i(c) \cdot N_i$ — zero at baseline, complete at full coverage.

**Why a bridge and not a fitted response surface.** We first attempted to *fit* $L_3 = f(\text{capability gap})$ on the 403 cross-sectional observations (gradient-boosted trees (Friedman 2001 [10]); then Nadaraya–Watson kernel regression (Nadaraya 1964; Watson 1964 [11]) with cross-validated bandwidth). Both fail for a fundamental reason, detailed in §6.1: the cross-section contains **no observations at intermediate or high automation levels** (max $L_i^0 \approx 0.65$, median $\approx 0$), and capability coverage is only weakly associated with realized task automation. The bridge is therefore an **explicit assumption**, not an estimate.

## 4. Labor market

| Rule | Type | Content |
|------|------|---------|
| R1 | condition | **Eligibility**: $e_{ij}(c) = \mathbb{1}\{\max(v_i, c) \succeq v_j\}$ componentwise. Hard gate, no cross-dimension compensation. |
| R2 | quantity | **Scarcity**: $\sigma_{jk}(c) = \frac{\sum_i N_i \mathbb{1}\{\max(v_{ik}, c_k) \ge v_{jk}\}}{\sum_i N_i}$; $\rho_{jk} = 1 - \sigma_{jk}$. |
| R3 | quantity | **Bid score**: $s_{ij}(c) = \sum_k \max(v_{ik}, c_k)\,\omega_{jk}\,\rho_{jk}(c)$, $\omega_{jk} = v_{jk} / \sum_{k'} v_{jk'}$. |
| R4 | condition | **Defense**: incumbents displaced only by strictly higher scores ($s_{ij} > s_{jj}$); $B_j = 1$ exempt. |
| R5 | condition | **Re-bidding**: shocked occupations' surviving chairs re-contested; losers return unharmed. |
| R6 | condition | **Mobility**: unemployed apply anywhere eligible; employed move only to higher wages. |
| R7 | condition | **Wages (tâtonnement)**: rise with persistent vacancies, fall with excess applicants. |
| R8 | condition | **Closed chain**: any vacated chair must be refilled in the same round. |
| R9 | identity | **Conservation**: total employment constant; unemployment ≡ eliminated, unrefilled positions. |

## 5. Equilibrium

**Definition (steady state).** $(h^*, p^*, w^*)$ with (i) $h_i^* = N_i - E_i$ for all $i$; (ii) no further mutually beneficial reallocation; (iii) $\sum_i p_i^* = \sum_i E_i$.

**Proposition (stock conservation identity).** Under R8–R9, $\sum_i p_i = \sum_i E_i(c)$. An accounting identity by construction — it separates the technology-determined aggregate from the competition-determined distribution.

**Existence.** Under the closed-chain rule, reallocation monotonically approaches the tournament equilibrium; a steady state is reached in finitely many rounds.

## 6. Limitations and open data needs

### 6.1 The L3–unemployment–AI-capability link is not identified (the central limitation)

The model's key behavioral link — *how realized automation (L3) responds to AI capability growth* — **cannot be fitted from currently available data**:

- The 403 cross-sectional observations cover only the **current** capability level. Observed $L_i^0$ has median ≈ 0.002, 75th percentile ≈ 0.028, maximum ≈ 0.65 — **no occupation is observed at intermediate or high automation**.
- Across occupations, capability gaps explain only part of the L3 variation (correlations −0.3 to −0.5). Occupations almost fully covered by AI's current capabilities still show low task automation (e.g. cashiers: max gap 0.42, $L^0 = 3.5\%$) — **capability coverage ≠ task automation**, because the two datasets measure different constructs (expert-rated capability requirements vs. task-level automation assessment).
- Consequently, any counterfactual mapping from capability growth to L3 growth is an **extrapolation beyond the support of the data**. Our linear coverage bridge (§3) is the minimal explicit assumption; the GBM and kernel alternatives we tested either could not extrapolate at all (piecewise-constant staircases) or flattened to the cross-sectional mean.

**What we are waiting for.** A **longitudinal wave of the ADI (Balam) assessment** — a re-measurement of task-level L1/L2/L3 shares as frontier AI capability advances. Two or more waves would, for the first time, identify the L3–capability response directly: which dimensions' improvements actually convert into task automation, at what rate, and with what cross-occupation heterogeneity. Until then, all results involving capability *changes* should be read as scenario analysis under the bridge assumption, not as fitted predictions.

### 6.2 Structural assumptions inherited from the data

- **US-centric structures on a global market.** Global employment (ADI) is built on a US-based occupational classification; wages are US OEWS levels applied worldwide. Both are documented, authoritative choices, but they impose US structure on non-US labor markets.
- **Coarse capability scores.** $c_0$ and $v_i$ are expert ratings on a 0–5 scale with limited granularity; small capability differences are not meaningful.
- **Skill proxy.** Perfect sorting anchored at the origin occupation; no learning-by-doing, no within-occupation skill dispersion. (We verified that under `eff = max(skill, c)`, on-the-job skill acquisition is a no-op: acquirable skills are exactly those AI already covers, so this simplification does not distort the competition logic.)
- **No adoption friction.** The model contains no λ (adoption rate): delegable work is assumed delegable immediately. The L3-to-unemployment conversion is identity by construction (R9), not an estimated behavioral response.
- **Partial equilibrium, no job creation.** Product demand is exogenous; positions are monotonically non-increasing; new occupations never appear. This drives the model's long-run conclusions and is the strongest candidate for relaxation in future work.
- **Capability comparability.** Nine dimensions are treated as comparable and additive, inherited from the OECD framework.

---

*Engine verification: `test_engine.py` (28 checks: conservation, eligibility, persistence, composition accounting, event integrity). JS↔Python bit-parity: `docs/parity.js`.*

---

## References

1. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026.
2. ILO. *International Standard Classification of Occupations 2008 (ISCO-08)*. International Labour Office, Geneva, 2012.
3. O*NET Center. *O*NET-SOC 2010 to O*NET-SOC 2019 Crosswalk*. National Center for O*NET Development, 2019.
4. U.S. Bureau of Labor Statistics. *ISCO-08 ↔ 2010 SOC Crosswalk* (`ISCO_SOC_Crosswalk.xls`), via the World Bank Reproducibility Package, 2025.
5. Balam Labs. *The Delegation Divide* (ADI), 2026. Underlying file: `salidas/indice_isco_detalle.csv`.
6. U.S. Bureau of Labor Statistics. *Occupational Employment and Wage Statistics (OEWS)*, May 2024.
7. U.S. Bureau of Labor Statistics. *Census of Fatal Occupational Injuries (CFOI)*, 2024.
8. World Economic Forum. *The Rise of Global Digital Jobs 2024*. WEF White Paper, 2024. (Methodological reference for global employment estimation.)
9. Sattinger, M. "Assignment Models of the Distribution of Earnings." *Journal of Economic Literature*, 31(2), 831–880, 1993.
10. Friedman, J. H. "Greedy Function Approximation: A Gradient Boosting Machine." *Annals of Statistics*, 29(5), 1189–1232, 2001.
11. Nadaraya, E. A. "On Estimating Regression." *Theory of Probability & Its Applications*, 9(1), 141–142, 1964; Watson, G. S. "Smooth Regression Analysis." *Sankhyā*, 26(4), 359–372, 1964.
