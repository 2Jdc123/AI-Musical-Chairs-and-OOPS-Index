# 模型说明文档

*基于能力空间的职业配置模型：AI 技术进步下的劳动力市场。零自由参数——模型 = 条件（逻辑规则）+ 计算量（由数据导出）。*

本文档说明模型本身、喂养模型的数据处理管线，以及——同等重要的——模型的局限性与我们正在等待的数据。English version: [MODEL.md](MODEL.md)。LaTeX 论文源文件：`model.tex`。

---

## 一、数据：来源、处理与转化

模型由四个公开研究数据集构建，通过职业分类转换表链条连接成一张职业层底稿（`ISCO08_research_table.csv`，403 个 ISCO-08 单元组）。

### 1.1 能力需求 —— OECD 人工智能能力指标

- **来源**：OECD，《The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations》（AI and Future of Skills 项目，2026）。
- **使用的贡献**：九维能力框架（语言、社会互动、问题解决、创造力、元认知、知识记忆、视觉、操作、机器人智能）、分职业的能力**需求**评分，以及 AI 能力基线 $c_0 = (3,2,2,3,2,3,3,2,2)$。
- **处理**：OECD 工作簿覆盖 879 个 O\*NET 职业。我们 (i) 经 §1.4 的转换链映射到 ISCO-08 单元组；(ii) 多个 O\*NET 职业合并入同一 ISCO 组时，能力向量**取平均**；(iii) 剔除内容无法解释为劳动力市场单元的杂项兜底组（"其他……"类），得到 **433 个民用 ISCO 组**，其中 **403** 个数据完整有效。

### 1.2 基线自动化水平（L3）与全球就业 —— Balam / ADI

- **来源**：Balam Labs，《The Delegation Divide: An Open Index of AI-Agent Delegability across Occupations and Countries》（ADI，2026）。
- **使用的贡献**：(i) 任务级自动化评估——18,796 项任务的 L1/L2/L3 自动化等级，聚合为各职业的**基线技术可交付率** $L_i^0$（L3 份额）；(ii) 分 ISCO 职业的**全球就业估计**（`empleo_mundial`）；(iii) §1.4 使用的 O\*NET-2019 ↔ ISCO-08 桥接表。
- **为什么采用 ADI 就业数而非自行估计**：我们最初曾自行构建全球就业估计（ILO 两位码总量 × 美国组内结构，思路参考 WEF《The Rise of Global Digital Jobs 2024》第 15 页 [8]），后改用 ADI 数据——其方法论权威、文档完备，且与 L3 评估天然一致。ADI 的就业是全球口径，但建立在美国职业分类之上；这是一项已知的结构性假设（见 §6）。
- **处理**：L3 份额逐职业锚定；就业数作为 $N_i$。

### 1.3 工资与准入屏障 —— 美国劳工统计局（BLS）

- **工资**：BLS OEWS（2024 年 5 月）平均年薪，经 SOC → ISCO-08 映射。**美国工资水平被应用于全球市场**——这是一项强结构性假设（见 §6）。
- **准入屏障** $B_i$：底稿中的屏障得分，仅用于豁免高屏障职业被挤占（规则 R4）。

### 1.4 分类转换链

```
O*NET-SOC  ──(O*NET 官方 2010→2019 转换表)──▶  O*NET-SOC 2019
           ──(Balam bridge_onet19_to_isco)──▶  ISCO-08
2010 SOC   ──(BLS ISCO↔SOC 转换表, 经世界银行
              复现包 2025)─────────────────▶  ISCO-08 / OEWS 工资
```

多个来源职业映射到同一 ISCO 单元时，能力向量与工资取平均；就业直接采用 ADI 的 ISCO 层数据，不产生重复计数。

---

## 二、环境

**能力空间.** 每种职业 $i \in \{1,\dots,n\}$ 表征为九维能力需求向量 $v_i \in \mathbb{R}^9_+$；AI 为同一空间中的向量 $c \in \mathbb{R}^9_+$。技术与职业的关系转化为向量比较。

**职业属性.** 外生就业规模 $N_i \in \mathbb{R}_+$、基准工资 $w_i^0 \in \mathbb{R}_+$、准入屏障 $B_i \in [0,1]$。

**技能代理.** 劳动者技能以其**职业来源（origin）**的能力需求向量代理，不随再配置改变（完美分选稳态，配置模型意义上的 Sattinger 1993 [9]）。竞标、资格与稀缺供给均以来源职业能力计。

## 三、技术

**有效能力.** AI 协助不因准入屏障折减：资格判定取 $\tilde{c}_j = c$（劳动者自身持有其工作环境的系统权限）。屏障改在配置阶段生效（R4 豁免）。

**技术可交付率（L3）.** 记初始缺口 $g_i^0 = \max(v_i - c_0, 0)$、$S_i = \sum_k g_{ik}^0$，**覆盖进程**为

$$\kappa_i(c) = \begin{cases} \dfrac{\sum_k \min\big(\max(c_k - c_{0k},\, 0),\ g_{ik}^0\big)}{S_i}, & S_i > 0, \\[8pt] 1, & S_i = 0, \end{cases}$$

技术可交付率由基线实测值经覆盖进程桥接：

$$L_i(c) = L_i^0 + (1 - L_i^0)\,\kappa_i(c).$$

$c = c_0$ 时 $L_i = L_i^0$（锚定 ADI 实测）；全覆盖（$\kappa_i = 1$）时 $L_i = 1$（公理）。

**岗位减少.** $E_i(c) = \kappa_i(c) \cdot N_i$——基线处为零，全覆盖时全部消灭。

**为什么是桥接而非拟合的响应面.** 我们最初尝试在 403 个截面观测上*拟合* $L_3 = f(\text{能力缺口})$（梯度提升树（Friedman 2001 [10]）；随后是留一交叉验证带宽的 Nadaraya–Watson 核回归（Nadaraya 1964；Watson 1964 [11]））。两条路都因一个根本性原因失败（详见 §6.1）：截面中**不存在中等或高自动化水平的观测**（$L_i^0$ 最大约 0.65，中位数约 0），且能力覆盖与任务自动化之间仅有弱相关。因此桥接是**显式假设**，不是估计结果。

## 四、劳动力市场

| 规则 | 类型 | 内容 |
|------|------|------|
| R1 | 条件 | **资格**：$e_{ij}(c) = \mathbb{1}\{\max(v_i, c) \succeq v_j\}$（逐分量）。硬约束，不可跨维补偿。 |
| R2 | 计算量 | **稀缺**：$\sigma_{jk}(c) = \frac{\sum_i N_i \mathbb{1}\{\max(v_{ik}, c_k) \ge v_{jk}\}}{\sum_i N_i}$；$\rho_{jk} = 1 - \sigma_{jk}$。 |
| R3 | 计算量 | **竞标分数**：$s_{ij}(c) = \sum_k \max(v_{ik}, c_k)\,\omega_{jk}\,\rho_{jk}(c)$，$\omega_{jk} = v_{jk} / \sum_{k'} v_{jk'}$。 |
| R4 | 条件 | **防御**：在职者仅被严格更高分替代（$s_{ij} > s_{jj}$）；$B_j = 1$ 豁免。 |
| R5 | 条件 | **重竞聘**：受灾职业幸存椅重新竞标；落选者回岗无损。 |
| R6 | 条件 | **流动**：失业者可投所有够得着的岗位；在职者只去工资更高处。 |
| R7 | 条件 | **工资（tâtonnement）**：空位持续则涨，申请超额则跌。 |
| R8 | 条件 | **闭链**：任何腾空的椅子须同轮回填。 |
| R9 | 恒等式 | **守恒**：总就业不变；失业 ≡ 被消灭且未回填的岗位数。 |

## 五、均衡

**定义（稳态）.** $(h^*, p^*, w^*)$ 满足：(i) 出清 $h_i^* = N_i - E_i$ 对所有 $i$ 成立；(ii) 无进一步有利配置变动；(iii) $\sum_i p_i^* = \sum_i E_i$。

**命题（存量守恒恒等式）.** 在 R8–R9 下，$\sum_i p_i = \sum_i E_i(c)$。这是构造保证的会计恒等式——它将技术决定的总量效应与竞争决定的分配效应相分离。

**存在性.** 闭链规则下，配置变动单调逼近锦标赛均衡，稳态在有限轮内达到。

## 六、局限性与数据展望

### 6.1 L3–失业–AI 能力这一环无法识别（核心局限）

模型的关键行为链条——**实测自动化（L3）如何响应 AI 能力增长**——**无法用现有数据拟合**：

- 403 个截面观测只覆盖**当前**能力水平。实测 $L_i^0$ 中位数约 0.002、75 分位约 0.028、最大约 0.65——**没有任何职业处于中等或高自动化水平**。
- 截面上，能力缺口对 L3 变异的解释力有限（相关系数 −0.3 至 −0.5）。一些几乎被 AI 当前能力完全覆盖的职业，实测任务自动化仍然很低（如收银员：最大缺口 0.42，$L^0$ 仅 3.5%）——**能力覆盖 ≠ 任务自动化**，因为两个数据集测量的是不同构造（专家评定的能力要求 vs. 任务级自动化评估）。
- 因此，任何从能力增长到 L3 增长的反事实映射都是**超出数据支撑范围的外推**。线性覆盖桥接（§3）是最小的显式假设；我们测试过的 GBM 与核回归替代方案，要么完全无法外推（分段常数阶梯），要么被压平到截面均值。

**我们正在等待的数据**：ADI（Balam）任务级评估的**纵向新波次**——随着前沿 AI 能力进步，对 L1/L2/L3 份额的重新测量。两个及以上波次将首次使 L3–能力响应**可识别**：哪些维度的提升真正转化为任务自动化、转化率多少、职业间异质性如何。在此之前，所有涉及能力*变化*的结果都应被理解为桥接假设下的情景分析，而非拟合预测。

### 6.2 数据继承的结构性假设

- **美国中心结构应用于全球市场**：全球就业（ADI）建立在美国职业分类之上；工资为美国 OEWS 水平应用于全世界。两者都是文档完备的权威选择，但都将美国结构强加于非美国劳动力市场。
- **能力评分粒度粗**：$c_0$ 与 $v_i$ 为 0–5 分的专家评分，粒度有限，微小的能力差异不具意义。
- **技能代理**：完美分选且锚定来源职业；无干中学、无职业内技能差异。（我们已验证：在 `eff = max(技能, c)` 下，岗位技能积累是恒等操作——可积累的技能恰好是 AI 已覆盖的部分，因此该简化不扭曲竞争逻辑。）
- **无采用摩擦**：模型不含 λ（采用率）——可交付即视为立即可交付。L3 到失业的转换由构造保证（R9），不是估计出的行为响应。
- **局部均衡、无岗位创造**：产品需求外生；岗位总量单调不增；新职业从不出现。这驱动了模型的长期结论，也是未来工作中最值得放松的假设。
- **能力可比性**：九个维度被视为可比且可加，继承自 OECD 框架。

---

*引擎验证：`test_engine.py`（28 项检查：守恒、资格、持续状态、构成核算、事件完整性）。JS↔Python 逐位对拍：`docs/parity.js`。*

---

## 参考文献

1. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026.
2. ILO. *International Standard Classification of Occupations 2008 (ISCO-08)*. International Labour Office, Geneva, 2012.
3. O*NET Center. *O*NET-SOC 2010 to O*NET-SOC 2019 Crosswalk*. National Center for O*NET Development, 2019.
4. U.S. Bureau of Labor Statistics. *ISCO-08 ↔ 2010 SOC 转换表*（`ISCO_SOC_Crosswalk.xls`），经世界银行复现包获取，2025。
5. Balam Labs. *The Delegation Divide*（ADI），2026。底层文件：`salidas/indice_isco_detalle.csv`。
6. U.S. Bureau of Labor Statistics. *Occupational Employment and Wage Statistics (OEWS)*，2024 年 5 月。
7. U.S. Bureau of Labor Statistics. *Census of Fatal Occupational Injuries (CFOI)*，2024。
8. World Economic Forum. *The Rise of Global Digital Jobs 2024*. WEF 白皮书，2024。（全球就业估计的方法论参考。）
9. Sattinger, M. "Assignment Models of the Distribution of Earnings." *Journal of Economic Literature*, 31(2), 831–880, 1993.
10. Friedman, J. H. "Greedy Function Approximation: A Gradient Boosting Machine." *Annals of Statistics*, 29(5), 1189–1232, 2001.
11. Nadaraya, E. A. "On Estimating Regression." *Theory of Probability & Its Applications*, 9(1), 141–142, 1964; Watson, G. S. "Smooth Regression Analysis." *Sankhyā*, 26(4), 359–372, 1964.
