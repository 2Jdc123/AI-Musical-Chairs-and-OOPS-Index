# The OOPS Index: Methodology Proposal

*Occupational Obsolescence & Peril Score — a dynamical competitiveness index over the iterated labor-market model.*

**Status: design document.** The index is not yet computable end-to-end; §9 states which components are ready and which await new data. 中文版本: [OOPS.zh-CN.md](OOPS.zh-CN.md). Notation is shared with the engine documentation, [MODEL.md](../model/MODEL.md).

---

## 1. Motivation

The labor-market engine is an **iterated model**: a shock enters, and the market re-allocates over multiple rounds — bidding, displacement, wage adjustment — until it settles. Existing AI-exposure indices are static snapshots of one round that never happens again. OOPS is built to exploit the iterated structure directly: it measures each occupation's **competitiveness as a functional of the market-state trajectory**, tracks it across rounds, and reads the terminal value at the steady state.

Three requirements follow:

1. **Dynamic**: competitiveness evolves over rounds, not fixed at publication.
2. **Structural**: every ingredient is read from the engine's state — tournament scores, origin composition, wage tâtonnement — not from external ratings.
3. **Attributable**: a competitiveness change must decompose into technology, competition, and price layers.

## 2. The market as a dynamical system

**State.** At round $r$: $x_r = (H_r, W_r, P_r, M_r)$ — incumbency $H_r \in \mathbb{R}_+^n$, wages $W_r \in \mathbb{R}_+^n$, unemployment pool $P_r = \{a \mapsto p_a\}$, and the origin-composition matrix $M_r = (\mathrm{comp}[i][o])$ with $\sum_o \mathrm{comp}[i][o] = H_{i,r}$.

**Transition.** $x_{r+1} = F(x_r, c_r)$, the engine's round map (rules R1–R9: eligibility gate, scarcity-weighted tournaments, displacement defense, wage tâtonnement, closed chains). Capability $c_r$ evolves on a stated path $c_r = c(r)$.

**Convergence.** Under the closed-chain rule, $x_r \to x^*$ in finitely many rounds (MODEL.md §5). All terminal quantities below are evaluated at $x^*$ and are therefore well-defined.

## 3. The competitiveness functional

**Definition 3.1.** For occupation $i$ at round $r$, with $c_r$ the current capability:

$$\mathcal{C}_i(x_r) \;=\; o_i(r)\;\cdot\;\rho_i(r)\;\cdot\;\bigl(1 - \tau_i(r)\bigr)\;\cdot\;\exp\bigl(\lambda_w\, \pi_i(r) + \lambda_\varphi\, \varphi_i(r)\bigr)$$

with the five factors defined in §3.1–§3.5 and convention $\lambda_w = \lambda_\varphi = 1$ (sensitivity reported). The multiplicative core means any fatal weakness zeroes the score; the exponential terms modulate by price and flow.

### 3.1 Retention $o_i(r)$

$$o_i(r) = \frac{\mathrm{comp}[i][i](r)}{H_i(r)} \in [0,1]$$

the share of occupation $i$'s chairs still held by its own natives. The continuous form of "people death": $o_i = 1$ means untouched, $o_i < 1/2$ means the occupation survives in name but no longer belongs to its people.

### 3.2 Defense $\rho_i(r)$

From the tournament structure (R3–R4). The bid of challenger $a$ for occupation $i$ is $s_{ai}(r) = \sum_k \max(v_a, c_r)[k]\,\omega_{ik}\,(1-\sigma_{ik}(r))$; the incumbent defense is $s_{ii}(r)$. With challenger masses from the pool:

$$D_i(r) = \sum_{a \in P_r} \mathbb{1}\{s_{ai}(r) \le s_{ii}(r)\}\, p_a, \qquad A_i(r) = \sum_{a \in P_r} \mathbb{1}\{s_{ai}(r) > s_{ii}(r)\}\, p_a$$

$$\rho_i(r) = \frac{D_i(r)}{D_i(r) + A_i(r)} \in [0,1] \quad (\rho_i = 1 \text{ if } P_r = \emptyset)$$

the mass of challengers the occupation repels over the total challenger mass. Defense is **endogenous**: it composes capability structure ($\max(v_a, c)$), dimension importance ($\omega$), and scarcity ($1-\sigma$), and it strengthens mechanically when the occupation's own people are strong relative to the pool.

### 3.3 Technology pressure $\tau_i(r)$

$$\tau_i(r) = \kappa_i(c_r) \in [0,1]$$

the coverage progress of AI over occupation $i$'s requirements (MODEL.md §3). $1 - \tau_i$ is the surviving share of the job itself. Note the pipeline role of L2: the ADI augmentable share $A_i^0$ does not enter $\mathcal{C}_i$ directly — it governs how fast $\tau_i$ will grow along the path (§7).

### 3.4 Wage premium $\pi_i(r)$

$$\pi_i(r) = \ln w_i(r) - \frac{1}{n}\sum_{j=1}^{n} \ln w_j(r)$$

the occupation's log-wage position relative to the market mean, under the tâtonnement rule (R7). A rising premium means the market is bidding the occupation up — vacancies persist and applicants are scarce; a falling premium means excess competition.

### 3.5 Net attraction $\varphi_i(r)$

$$\varphi_i(r) = \mathrm{clamp}\!\left( \frac{\mathrm{inflow}_i(r) - \mathrm{outflow}_i(r)}{H_i(r)},\; -1,\; 1 \right) \in [-1,1]$$

net flow per incumbent: refill inflows minus promotion/displacement outflows, from the engine's typed flow ledger. $\varphi_i > 0$ means the occupation is attracting people; $\varphi_i < 0$ means it is bleeding them.

## 4. Properties

**Proposition 4.1 (boundedness).** $\mathcal{C}_i(x_r) \in [0, e^{\lambda_w \bar\pi + \lambda_\varphi}]$, and the terminal score

$$\mathrm{OOPS}_i = 100 \times \bigl(1 - \mathcal{C}_i(x^*)\bigr) \in [0, 100]$$

is well-defined whenever $\mathcal{C}_i$ is normalized by its supremum over the trajectory (convention: normalize by $\max_r \mathcal{C}_i(x_r)$, so that $\mathrm{OOPS}_i = 100\,(1 - \mathcal{C}_i(x^*) / \max_r \mathcal{C}_i(x_r))$ measures the loss from peak competitiveness).

*Proof.* $o_i, \rho_i, 1-\tau_i \in [0,1]$ by construction (§3.1–3.3); $\pi_i$ is bounded because tâtonnement moves wages by a fixed factor per round over finitely many rounds; $\varphi_i \in [-1,1]$ by the clamp. The product is bounded; the normalized terminal value lies in $[0,1]$. $\square$

**Proposition 4.2 (direction).** $\mathcal{C}_i$ is non-increasing in $\tau_i$ and in any challenger mass $A_i$ (holding all else fixed); it is non-decreasing in $o_i$, $D_i$, $w_i$, and net inflow.

*Proof.* Immediate from the monotonicity of each factor. $\square$

## 5. Trajectories, terminal value, and the death sequence

**Trajectory.** $\{\mathcal{C}_i(x_r)\}_{r=0}^{R}$ is the competitiveness curve of occupation $i$: who is collapsing, who is benefiting, and at which round the inflection occurs.

**Terminal OOPS.** $\mathrm{OOPS}_i$ (Proposition 4.1) is the peak-to-terminal competitiveness loss, in $[0,100]$.

**Death sequence (derived).** The ordering of occupations by the first round $r_i^{\dagger}$ at which $\mathcal{C}_i(x_r)$ falls below a stated floor $\epsilon$ (convention $\epsilon = 0.1$) is the **death sequence**; the two readings of MODEL.md's origin-share analysis are recovered as $\mathcal{C}_i$'s factors: chair death is $\tau_i \to 1$, people death is $o_i < 1/2$. Both are visible on the same trajectory.

## 6. Attribution decomposition

The per-round change decomposes into layers (discrete total derivative of the log-functional):

$$\Delta \ln \mathcal{C}_i(r) = \underbrace{\Delta \ln(1-\tau_i)}_{\text{technology}} + \underbrace{\Delta \ln \rho_i + \Delta \ln o_i}_{\text{competition}} + \underbrace{\lambda_w \Delta \pi_i + \lambda_\varphi \Delta \varphi_i}_{\text{price \& flow}}$$

Every competitiveness change is attributable: how much came from AI directly taking the job (technology layer), how much from challengers and displacement (competition layer), and how much from wage and flow signals (price layer). This attribution is the structural advantage of a dynamical index over any static one.

## 7. The L2 pipeline

The ADI augmentable share $A_i^0$ (field `adi_l2`) enters as the **pressure derivative**: along the reference path $c(t)$, the occupations whose L2 tasks graduate first are those whose L2-intensive dimensions are being covered now. Formally, the expected pressure path is $\tau_i(t) = \kappa_i(c(t))$ with the L2 share modulating the conversion of covered gaps into realized automation (a role that becomes estimable once §9's data arrives). Until then, $A_i^0$ is reported alongside OOPS as the pipeline indicator.

## 8. Validation plan

1. **Convergent validity.** Correlate OOPS scores and rankings against ADI's five external exposure measures (Eloundou β, Felten AIOE, Webb, Eisfeldt GenAI, AEI penetration); report agreement and deliberate disagreement (dynamic vs. static).
2. **Internal consistency.** The chair-death reading of the trajectory ($\tau_i \to 1$) cross-checks the closed-form death threshold $T_i$ of the bridge (MODEL.md §3).
3. **Attribution sanity.** Layer decomposition (§6) must sum to the total change by construction; residual misattribution indicates implementation error.
4. **External validation (deferred).** Predicted vs. realized trajectories once a second ADI wave exists (§9).

## 9. Current status and data dependencies

**Computable today**: the full functional $\mathcal{C}_i$ and its trajectories — every factor is read from the engine state; the L2 pipeline indicator $A_i^0$.

**Not yet computable**: the conversion of delegability into *realized* unemployment over time. The cross-section contains no occupation at intermediate or high automation ($\max_i L_i^0 \approx 0.65$), so the L3→unemployment elasticity cannot be fitted; the engine uses $\lambda = 1$ by construction, and the capability bridge is an explicit assumption (MODEL.md §6.1).

**What we are waiting for**: a longitudinal ADI (Balam) wave — re-measured L1/L2/L3 as frontier AI advances. Two or more waves identify the pressure path $\tau_i(t)$ directly: which dimensions' growth converts L2 into L3, at what rate, with what heterogeneity. Then trajectories become forecasts rather than scenarios.

Until then, any published OOPS numbers are **scenario analysis under stated conventions, not fitted predictions**.

## 10. Relationship to the engine

OOPS is a read-out layer over the labor-market engine (`engine/`): the engine provides the state $x_r$, the round map $F$, and convergence; OOPS provides the functional $\mathcal{C}_i$, its trajectory analysis, the attribution decomposition, and the composite terminal score. The engine is documented in [MODEL.md](../model/MODEL.md); this document is otherwise self-contained.

---

*Authors: Ruixi Jiang, Chunni Song. 2026. Working document; components will be versioned as data arrives.*

---

## References

1. Eloundou, T., Manning, S., Mishkin, P., & Rock, D. "GPTs are GPTs: An Early Look at the Labor Market Impact Potential of Large Language Models." *Science*, 384(6702), 1306–1308, 2024.
2. Felten, E., Raj, M., & Seamans, R. "Occupational, Industry, and Geographic Exposure to Artificial Intelligence: A Novel Dataset and Its Potential Uses." *Strategic Management Journal*, 42(12), 2195–2217, 2021.
3. Webb, M. "The Impact of Artificial Intelligence on the Labor Market." Stanford University working paper, 2020.
4. Eisfeldt, A. L., Schubert, G., & Zhang, M. B. "Generative AI and Firm Values." NBER Working Paper 31222, 2023.
5. Anthropic. *Anthropic Economic Index* (AEI), 2025– ; see also Massenkoff, M., & McCrory, P. "Labor Market Impacts of AI: A New Measure and Early Evidence." Anthropic, March 2026. (Observed-exposure measure.)
6. Balam Labs. *The Delegation Divide* (ADI), 2026. (Source of baseline L3, L2 shares `adi_l2`, and the five external measures above.)
7. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026.
8. Jiang, R., & Song, C. *AI Musical Chairs: a labor market engine* (MODEL.md), 2026. (The underlying engine and the capability bridge.)
