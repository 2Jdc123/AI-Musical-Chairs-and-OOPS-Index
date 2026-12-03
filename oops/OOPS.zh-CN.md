# OOPS 指数：方法论文档

*Occupational Obsolescence & Peril Score，职业危机指数——定义在迭代劳动力市场模型之上的动态竞争力指数。*

**状态：设计文档。** 指数目前无法端到端计算；§9 明确列出哪些组件已就绪、哪些在等待新数据。English version: [OOPS.md](OOPS.md)。记号与引擎文档 [MODEL.zh-CN.md](../model/MODEL.zh-CN.md) 一致。

---

## 一、动机

劳动力市场引擎是一个**迭代模型**：冲击进入后，市场在多轮竞标、挤占、工资调整中重新配置，直至收敛。现有的 AI 暴露度指数都是某个静态截面的快照，而那个截面在模型里只出现一次。OOPS 的设计直接利用迭代结构：把每个行业的**竞争力定义为市场状态轨迹上的泛函**，逐轮追踪，并在稳态读取终值。

由此产生三个要求：

1. **动态**：竞争力随轮次演化，不是发布时冻结的快照。
2. **结构内生**：每个成分都从引擎状态读出——锦标赛分数、来源构成、工资试探法——不依赖外部评分。
3. **可归因**：竞争力的变化必须能分解到技术、竞争、价格三个层。

## 二、作为动力系统的市场

**状态.** 第 $r$ 轮：$x_r = (H_r, W_r, P_r, M_r)$——在岗 $H_r \in \mathbb{R}_+^n$、工资 $W_r \in \mathbb{R}_+^n$、失业池 $P_r = \{a \mapsto p_a\}$、来源构成矩阵 $M_r = (\mathrm{comp}[i][o])$，满足 $\sum_o \mathrm{comp}[i][o] = H_{i,r}$。

**转移.** $x_{r+1} = F(x_r, c_r)$，即引擎的轮次映射（规则 R1–R9：资格硬门槛、稀缺加权锦标赛、防御挤占、工资试探法、闭链）。能力 $c_r$ 沿声明的路径 $c_r = c(r)$ 演化。

**收敛.** 闭链规则下 $x_r \to x^*$ 在有限轮内达到（MODEL 文档 §5）。下文所有终态量都在 $x^*$ 取值，因此良定义。

## 三、竞争力泛函

**定义 3.1.** 对职业 $i$ 在第 $r$ 轮、当前能力 $c_r$ 下：

$$\mathcal{C}_i(x_r) \;=\; o_i(r)\;\cdot\;\rho_i(r)\;\cdot\;\bigl(1 - \tau_i(r)\bigr)\;\cdot\;\exp\bigl(\lambda_w\, \pi_i(r) + \lambda_\varphi\, \varphi_i(r)\bigr)$$

五个因子见 §3.1–§3.5，约定 $\lambda_w = \lambda_\varphi = 1$（另附灵敏度分析）。乘法核心意味着任何致命短板都会将分数清零；指数项以价格和流量做调节。

### 3.1 留存 $o_i(r)$

$$o_i(r) = \frac{\mathrm{comp}[i][i](r)}{H_i(r)} \in [0,1]$$

职业 $i$ 的椅子仍由其原住民持有的比例。"人之死"的连续度量：$o_i = 1$ 为未受影响，$o_i < 1/2$ 为职业名存实亡。

### 3.2 防御 $\rho_i(r)$

来自锦标赛结构（R3–R4）。挑战者 $a$ 对职业 $i$ 的竞标分为 $s_{ai}(r) = \sum_k \max(v_a, c_r)[k]\,\omega_{ik}\,(1-\sigma_{ik}(r))$，在职防御为 $s_{ii}(r)$。以失业池质量计：

$$D_i(r) = \sum_{a \in P_r} \mathbb{1}\{s_{ai}(r) \le s_{ii}(r)\}\, p_a, \qquad A_i(r) = \sum_{a \in P_r} \mathbb{1}\{s_{ai}(r) > s_{ii}(r)\}\, p_a$$

$$\rho_i(r) = \frac{D_i(r)}{D_i(r) + A_i(r)} \in [0,1] \quad (P_r = \emptyset \text{ 时 } \rho_i = 1)$$

即"挡住的挑战者质量 ÷ 全部挑战质量"。防御是**内生的**：它由能力结构（$\max(v_a, c)$）、维度重要性（$\omega$）与稀缺性（$1-\sigma$）复合而成，并随本职业者在池中的相对强弱机械变化。

### 3.3 技术压力 $\tau_i(r)$

$$\tau_i(r) = \kappa_i(c_r) \in [0,1]$$

AI 对职业 $i$ 能力要求的覆盖进程（MODEL 文档 §3）。$1 - \tau_i$ 是岗位本身的幸存份额。注意 L2 的管线角色：ADI 可辅助份额 $A_i^0$ 不直接进入 $\mathcal{C}_i$，它决定 $\tau_i$ 沿路径增长的速率（§7）。

### 3.4 工资溢价 $\pi_i(r)$

$$\pi_i(r) = \ln w_i(r) - \frac{1}{n}\sum_{j=1}^{n} \ln w_j(r)$$

该职业对数工资相对市场均值的位置（工资试探法 R7 之下）。溢价上升意味着市场在抬价抢人——空位持续且申请者稀缺；溢价下降意味着竞争过剩。

### 3.5 净吸引力 $\varphi_i(r)$

$$\varphi_i(r) = \mathrm{clamp}\!\left( \frac{\mathrm{inflow}_i(r) - \mathrm{outflow}_i(r)}{H_i(r)},\; -1,\; 1 \right) \in [-1,1]$$

单位在岗的净流入：回填流入减去晋升/挤占流出，取自引擎的带类型流量台账。$\varphi_i > 0$ 表示该职业在吸引人流入；$\varphi_i < 0$ 表示正在失血。

## 四、性质

**命题 4.1（有界性）.** $\mathcal{C}_i(x_r) \in [0, e^{\lambda_w \bar\pi + \lambda_\varphi}]$，且终值分数

$$\mathrm{OOPS}_i = 100 \times \bigl(1 - \mathcal{C}_i(x^*)\bigr) \in [0, 100]$$

在按下式归一化时良定义（约定以轨迹峰值归一：$\mathrm{OOPS}_i = 100\,\bigl(1 - \mathcal{C}_i(x^*) / \max_r \mathcal{C}_i(x_r)\bigr)$，即测量从峰值竞争力的损失）。

*证明.* $o_i, \rho_i, 1-\tau_i \in [0,1]$ 由构造保证（§3.1–3.3）；$\pi_i$ 有界，因为试探法每轮以固定比率调工资且轮次有限；$\varphi_i \in [-1,1]$ 由钳制保证。乘积有界；归一化终值落于 $[0,1]$。$\square$

**命题 4.2（方向性）.** 在其它因子固定时，$\mathcal{C}_i$ 关于 $\tau_i$ 与任一挑战者质量 $A_i$ 单调不增；关于 $o_i$、$D_i$、$w_i$ 与净流入单调不减。

*证明.* 由各因子单调性立得。$\square$

## 五、轨迹、终值与死亡序列

**轨迹.** $\{\mathcal{C}_i(x_r)\}_{r=0}^{R}$ 是职业 $i$ 的竞争力曲线：谁在崩塌、谁在受益、拐点发生在哪一轮。

**终值 OOPS.** 定义 4.1 的归一化终值，取值 $[0,100]$，测量峰值到终态的竞争力损失。

**死亡序列（导出）.** 按 $\mathcal{C}_i(x_r)$ 首次跌破声明下限 $\epsilon$（约定 $\epsilon = 0.1$）的轮次 $r_i^{\dagger}$ 排序，即为**死亡序列**；MODEL 文档中"椅子之死"与"人之死"两种读法在同一轨迹上各就其位：前者是 $\tau_i \to 1$，后者是 $o_i < 1/2$。

## 六、归因分解

逐轮变化按层分解（对数泛函的离散全导数）：

$$\Delta \ln \mathcal{C}_i(r) = \underbrace{\Delta \ln(1-\tau_i)}_{\text{技术层}} + \underbrace{\Delta \ln \rho_i + \Delta \ln o_i}_{\text{竞争层}} + \underbrace{\lambda_w \Delta \pi_i + \lambda_\varphi \Delta \varphi_i}_{\text{价格层}}$$

每一次竞争力变化都可归因：多少来自 AI 直接消灭岗位（技术层），多少来自挑战者与挤占（竞争层），多少来自工资与流量信号（价格层）。这种归因能力是动态指数相对于一切静态指数的结构性优势。

## 七、L2 管线

ADI 可辅助份额 $A_i^0$（字段 `adi_l2`）以**压力导数**的角色进入：沿参考路径 $c(t)$，L2 任务密集维度正被覆盖的职业，其 L2 任务最先毕业。形式上，期望压力路径为 $\tau_i(t) = \kappa_i(c(t))$，L2 份额调节"已覆盖缺口 → 实测自动化"的转化率（该转化率有待 §9 的数据到位后方可估计）。在此之前，$A_i^0$ 作为管线指示量与 OOPS 并列报告。

## 八、验证计划

1. **收敛效度**：OOPS 分数与排序对 ADI 自带五个外部暴露度指标（Eloundou β、Felten AIOE、Webb、Eisfeldt GenAI、AEI penetration）做相关分析；报告一致之处与刻意分歧之处（动态 vs 静态）。
2. **内部一致性**：轨迹的"椅子之死"读法（$\tau_i \to 1$）与桥接的闭式死亡阈值 $T_i$（MODEL 文档 §3）交叉校验。
3. **归因健全性**：层分解（§6）按构造必须加总等于总变化；出现归因残差即实现错误。
4. **外部验证（延期）**：ADI 新波次到位后检验预测轨迹与实测轨迹（§9）。

## 九、当前状态与数据依赖

**今天可计算**：完整的泛函 $\mathcal{C}_i$ 及其轨迹——所有因子都从引擎状态读出；L2 管线指示量 $A_i^0$。

**尚不可计算**：可交付率随时间转化为*实测*失业的环节。截面数据中没有任何职业处于中等或高自动化水平（$\max_i L_i^0 \approx 0.65$），L3→失业弹性无法拟合；引擎以 $\lambda = 1$ 为构造设定，能力桥接是显式假设（MODEL 文档 §6.1）。

**我们正在等待的数据**：ADI（Balam）任务级评估的**纵向新波次**——随前沿 AI 进步对 L1/L2/L3 份额的重新测量。两个及以上波次将直接识别压力路径 $\tau_i(t)$：哪些维度的提升把 L2 转化为 L3、速率多少、职业间异质性如何。届时轨迹从情景变为预测。

在此之前，任何已发布的 OOPS 数字都是**约定规则下的情景分析，而非拟合预测**。

## 十、与引擎的关系

OOPS 是劳动力市场引擎（`engine/`）之上的读出层：引擎提供状态 $x_r$、轮次映射 $F$ 与收敛性；OOPS 提供泛函 $\mathcal{C}_i$、轨迹分析、归因分解与终值合成分。引擎文档见 [MODEL.zh-CN.md](../model/MODEL.zh-CN.md)；本文档其余部分自足。

---

*作者：姜睿曦、宋椿泥。2026。工作文档；各组件将随数据到位分版本发布。*

---

## 参考文献

1. Eloundou, T., Manning, S., Mishkin, P., & Rock, D. "GPTs are GPTs: An Early Look at the Labor Market Impact Potential of Large Language Models." *Science*, 384(6702), 1306–1308, 2024.
2. Felten, E., Raj, M., & Seamans, R. "Occupational, Industry, and Geographic Exposure to Artificial Intelligence: A Novel Dataset and Its Potential Uses." *Strategic Management Journal*, 42(12), 2195–2217, 2021.
3. Webb, M. "The Impact of Artificial Intelligence on the Labor Market." Stanford University 工作论文, 2020.
4. Eisfeldt, A. L., Schubert, G., & Zhang, M. B. "Generative AI and Firm Values." NBER Working Paper 31222, 2023.
5. Anthropic. *Anthropic Economic Index*（AEI），2025 起；另见 Massenkoff, M., & McCrory, P. "Labor Market Impacts of AI: A New Measure and Early Evidence." Anthropic, 2026 年 3 月。（实测暴露度指标。）
6. Balam Labs. *The Delegation Divide*（ADI），2026。（基线 L3、L2 份额 `adi_l2` 及上述五个外部指标的来源。）
7. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026.
8. Jiang, R., & Song, C. *AI Musical Chairs: a labor market engine*（MODEL.zh-CN.md），2026。（底层引擎与能力桥接。）
