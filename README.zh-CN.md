# AI Musical Chairs: a labor market engine

**一个零自由参数的劳动力市场引擎，模拟 AI 冲击在劳动力市场上的连锁反应。**

**作者**：姜睿曦 (Ruixi Jiang)、宋椿泥 (Dorothy Song)

[English README](README.md)

---

本项目将劳动力市场建模为一场抢椅子游戏：当 AI 进步，椅子消失，
所有人重新争抢剩下的椅子。AI 冲击消灭岗位，被释放的劳动者竞标幸存的职位，
工资不断调整直至市场出清，而每一次连锁移动都必须以有人坐下收尾。

**本项目由三部分组成：**

- **引擎**（`engine/`、`model/`）：零自由参数的劳动力市场模型。403 个职业置于
  九维能力空间，AI 能力逼近各职业要求，覆盖越广岗位消失越多；被替代者逐轮再竞争
  （资格硬门槛、稀缺加权竞标、挤占防御、工资调节），直至市场收敛。建立在 OECD、
  Balam/ADI、ILO、BLS 数据之上。
- **看板**（`docs/`）：同一引擎之上的可玩仪器，刻意保留了娱乐属性（树图、替代注入、
  硅基生命滚动条与终局）。它负责建立直觉与传播；随着分析深入，将另行设计专业的
  数据分析看板（见 [oops/](oops/OOPS.zh-CN.md)）。
- **OOPS 指数**（`oops/`）：引擎要驱动的指数——测算每个职业在 AI 时代"活到最后"的
  可能性，由引擎动态计算。方法论文档：[OOPS.zh-CN.md](oops/OOPS.zh-CN.md)；首版数据等待中。

![看板全景：403 个职业，面积=实时岗位数，颜色=工资](assets/dashboard.png)

## 模型如何运作

**能力要求与自动化。** 每种职业都有对应的能力要求（九项）。AI 的能力越靠近一个
职业的能力要求，这个职业的 L3（自动化率）就越高。伴随自动化率升高，各个职业
的岗位不断减少。

**失业者的再竞争。** 被替代的人不会消失。他们进入劳动力市场，竞聘仍然存在的
岗位。竞争一轮一轮地进行，每一轮按如下方式发生：

1. **空位开放**：所有未被填补的岗位公开竞聘。失业者可以竞聘任何岗位，不设方向限制。
2. **资格是硬门槛**：岗位要求的每一项能力，竞聘者本人加上 AI 的协助都必须达到。
   任何一项不达标，直接出局，不可由其它维度的优势弥补。律师竞聘卡车司机，体力
   三项不合格，直接出局。
3. **稀缺者胜出**：通过资格的竞聘者，按"超出岗位要求的有效能力 × 该能力对岗位的
   重要性 × 该能力的稀缺程度"打分，分高者得。在职者同样参与防御：挑战者必须严格
   强于在职者才能取而代之，平分则在职者留任。
4. **工资调节**：始终无人能填的空位，工资逐轮上调以吸引竞聘者；竞聘者过多的岗位，
   工资逐轮下调。工资变动改变下一轮的竞聘格局。
5. **连锁回填**：任何人赢得新岗位，他原来的岗位立刻空出，且必须被失业者当场回填。
   岗位不会空置，也不会消失。
6. **逐轮收敛**：每一轮都改变工资、在岗构成与失业池。如此往复，直到没有任何一方
   能通过移动改善处境，市场达到稳态。

**牵一发而动全身。** AI 的能力是全局共享的。任何一个维度提升，所有职业的能力缺口
同步缩小，自动化率、岗位数、工资与人员构成全部重新计算。模型**零自由参数**：
只有条件（逻辑规则）与计算量（由数据导出）。

**模型说明文档：[MODEL.zh-CN.md](model/MODEL.zh-CN.md)（中文）· [MODEL.md](model/MODEL.md)（English）· LaTeX 源文件：`model.tex` / `model_en.tex`**

## 看板

探索模型的交互式仪器：403 职业树图、能力调节、替代注入，以及一个把市场
演化播报为"硅基生命接管"的新闻滚动条（配有专属配乐）：

- 面积=实时岗位数，颜色=工资，按 ISCO 大行业分区
- 九维 AI 能力调节；每次调整都在上次状态之上继续演化
- 按职业注入岗位替代率：覆盖进程 κ 精确上升注入份额，能力缺口按规则同步收缩，全市场联动重算
- 职业面板：能力雷达图（职业要求 / 在职+AI / AI）、岗位与薪资历史、来源构成
- 会话数据导出（JSON）

![职业面板与能力雷达图](assets/panel.png)

![冲击传导：人员流动、工资下跌、来源流入](assets/action.png)

```bash
cd docs
python -m http.server 8765
# 打开 http://127.0.0.1:8765/index.html
```

看板同时部署于 GitHub Pages（链接见仓库主页顶部）。

## 思考：AI 不只是替代职业，它在民主化

凡被 AI 覆盖的能力维度，都不再稀缺。模型把这一点写进了规则：劳动者的有效
能力是 `max(人, AI)`。AI 抬高所有人的地板，而每个维度的稀缺权重随 AI 供给
的增加而下降。"少数人会做"曾经带来的溢价，正一个维度一个维度地蒸发。

剩下的劳动力市场里，人类的竞争不再基于"你会什么"，而是基于"AI 还不会什么"。
技能稀有度不是被缓慢稀释的，它是被逐岗搏杀的，而且搏杀在数据中清晰可见：
工资在动，在职者在被挤占，每一把椅子的来源都在易主。

本仓库就是观察这场搏杀的仪器。

## 展望

本项目的长期目标，是建立一个面向 AI 技术持续民主化时代的动态劳动力市场模型。
当前的看板刻意保留了娱乐属性，它是建立直觉的仪器。随着分析工作深入
（见 [oops/](oops/OOPS.zh-CN.md)），我们将在同一引擎之上专门设计专业度更强的
数据分析看板。

## 快速开始（引擎）

```bash
python engine/test_engine.py   # 验证套件：守恒、资格、持续状态、事件流
```

```python
from engine import Engine

eng = Engine()
state = eng.init_state(eng.C0)                       # 持续演化的市场状态
eng.apply_shock(state, {eng.codes.index('2512'): 0.30})  # ISCO 2512（程序员）30% 冲击
history = eng.step(state)                            # 演化至稳态，逐轮快照
state['pool']    # 失业池（按来源职业）
state['comp']    # 各职业在岗者的来源构成
```

市场状态是持续的：每次 `apply_shock` / `apply_c` 都在上次状态之上演化
（工资、在岗、失业池、来源构成都保留），连续冲击会复利式叠加。
JavaScript 镜像（`docs/engine.js`）与 Python 引擎逐位一致（对拍脚本 `docs/parity.js`）。

## 架构：引擎与看板互通

看板与引擎完全互通：浏览器中运行的是 Python 引擎的 JavaScript 镜像，经逐位
对拍验证一致（`docs/parity.js`）。两侧共享稳定的 API 契约（见各引擎文件头部
注释），因此引擎、看板、文档、数据都可以独立更新。对拍套件与 28 项测试
负责维护各部分之间的一致性。

## 仓库内容

- `docs/` —— 交互式看板
- `engine/` —— 模拟引擎（`engine.py`，规则 R1–R9）、验证套件（`test_engine.py`）、`export_data.py`（从数据档案重新生成 `docs/occupations.json` 与 `docs/l3base.json`）
- `model/` —— 模型说明文档：`MODEL.zh-CN.md` / `MODEL.md`（渲染版），`model.tex` / `model_en.tex`（论文源文件）
- `data/` —— `ISCO08_research_table.csv`（职业层输入）、`bidirectional_engine.pkl`（能力需求、就业、Balam 基线 L3）、`adi_*.csv`（ADI《Delegation Divide》就业估计）
- `crosswalk/` —— BALAM 职业分类转换表构建（O*NET ↔ ISCO-08）
- `oops/` —— OOPS 指数方法论文档（[OOPS.zh-CN.md](oops/OOPS.zh-CN.md) · [OOPS.md](oops/OOPS.md)）
- `assets/` —— README 使用的看板演示图

## 数据来源

- **能力框架与 AI 暴露度** —— OECD（2026）[1]
- **职业分类** —— ILO ISCO-08（2012）[2]
- **O*NET 转换表** —— O*NET Center（2019）[3]
- **ISCO ↔ SOC 转换表** —— 美国 BLS，经世界银行复现包（2025）获取 [4]
- **就业估计与基线 L3** —— Balam Labs，ADI（2026）[5]
- **工资** —— 美国 BLS OEWS（2024 年 5 月）[6]

每当任一来源更新，我们将重新运行模型并重新发布；每次数据刷新以版本化
GitHub Release 发布，对应一个可复现的数据快照。

## 参考文献

1. OECD. *The OECD AI Exposure Measure: Mapping the OECD AI Capability Indicators to Occupations*. OECD Publishing, 2026. https://www.oecd.org/en/about/projects/artificial-intelligence-and-future-of-skills.html
2. ILO. *International Standard Classification of Occupations 2008 (ISCO-08): Structure, Group Definitions and Correspondence Tables*. International Labour Office, Geneva, 2012.
3. O*NET Center. *O*NET-SOC 2010 to O*NET-SOC 2019 Crosswalk*. National Center for O*NET Development, 2019.
4. U.S. Bureau of Labor Statistics. *Crosswalk between the International Standard Classification of Occupations (ISCO-08) and the 2010 Standard Occupational Classification (SOC)*（`ISCO_SOC_Crosswalk.xls`），经世界银行复现包《The Exposure of Workers to Artificial Intelligence in Low- and Middle-Income Countries》（2025）获取。
5. Balam Labs. *The Delegation Divide: An Open Index of AI-Agent Delegability across Occupations and Countries*（ADI），2026。底层文件：`salidas/indice_isco_detalle.csv`（字段 `empleo_mundial`）。
6. U.S. Bureau of Labor Statistics. *Occupational Employment and Wage Statistics (OEWS)*，2024 年 5 月，平均年薪。
7. U.S. Bureau of Labor Statistics. *Census of Fatal Occupational Injuries (CFOI)*，2024（2026 年 2 月发布）。
8. Bruls, M., Huizing, K., & van Wijk, J. J. "Squarified Treemaps." *Proceedings of the Joint Eurographics and IEEE TCVG Symposium on Visualization*, 33–42, 2000.（看板布局算法。）

## 局限性

- **L3–失业–能力这一环无法从数据识别**：截面中没有处于中等或高自动化水平的职业
  （基线 L3 最大约 0.65），能力→自动化的响应无法拟合，桥接是显式假设。所有涉及
  能力变化的结果都是**约定规则下的情景分析，而非拟合预测**。
- **美国中心结构应用于全球市场**：全球就业基于美国职业分类，工资为美国 OEWS
  水平应用于全世界。
- **完美分选技能代理**（技能锚定来源职业）、**无岗位创造**、**局部均衡**
  （产品需求外生）。
- **能力评分粒度粗**：0–5 专家评分，微小差异不具意义。
- 我们正在等待 ADI（Balam）的纵向新波次以直接识别 L3 响应。详见
  [MODEL.zh-CN.md §6](model/MODEL.zh-CN.md) 与 [OOPS.zh-CN.md §9](oops/OOPS.zh-CN.md)。

## 参与贡献

这个项目还有许多未完成的环节，欢迎加入：

- **数据**：任务级自动化的时序测量、更新的就业与工资数据。L3 与失业之间的环节
  正等待新数据识别。
- **研究讨论**：L3–失业–能力的响应形式、覆盖桥接假设的检验、OOPS 指数的设计。
  欢迎在 Issues 中讨论。
- **代码**：引擎与看板的改进。请注意 Python 与 JavaScript 双引擎需保持逐位一致，
  提交前请通过测试套件与对拍脚本。

## 引用

如果您在研究中使用了本引擎、看板或数据，请引用：

```bibtex
@misc{jiang2026aimusicalchairs,
  title  = {AI Musical Chairs: a labor market engine},
  author = {Jiang, Ruixi and Song, Dorothy},
  year   = {2026},
  note   = {Working paper and software},
  url    = {https://github.com/2Jdc123/AI-Musical-Chairs-and-OOPS-Index}
}
```

## 许可证

MIT（代码）。数据文件保留其原始来源的许可条款。
