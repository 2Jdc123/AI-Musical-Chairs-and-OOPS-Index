# -*- coding: utf-8 -*-
"""
零自由参数劳动力市场引擎 (Python版, 与JS版引擎镜像一致)
============================================================
设计原则: 模型 = 条件(逻辑规则) + 计算量(数据导出). 无任何人工旋钮.

API 契约 (看板/测试只依赖以下方法, 改内部实现不得改签名):
  Engine(pkl, table)
  l3(c) / _l3i(i, c)      技术可交付率 (桥接公式)
  invert(targets, c_base) 反解AI能力
  init_state(c) -> state  从基线初始化市场状态
  apply_c(state, newC)    能力调整(椅子随L3增减)
  apply_shock(state, {i: frac})  直接消灭 frac*EMP 椅子
  step(state, max_rounds) -> history  演化至稳态, 每轮快照

state = dict(c, chairs, held, w, pool={origin:qty}, comp=[{origin:qty}], shocked, round)
history entry = dict(round, held, w, flows=[(a,b,t,type)], pool, chairs_total)
  type: 'refill'(失业再就业) 'promo'(在职晋升) 'displace'(挤占) 'recomp'(重竞聘)
恒等式: Σheld + Σpool ≡ ΣEMP (人数守恒)

规则(全部为条件或计算量):
  R1 资格(硬门槛): max(v_i, c) >= d_j  九维全过, 缺一即否决
  R2 稀缺(计算量): 供给份额 sigma_jk, 稀缺=1-sigma
  R3 打分(计算量): s_ij = sum_k max(v_i,c)[k] * omega_jk * (1-sigma_jk)
  R4 防御(条件): 挑战者须 s_ij > s_jj (严格, 平局在职者胜); 被逐的是origin=j的原主
  R5 重竞聘(条件): 受灾职业幸存椅, 候选=当前持有者+同两位组低薪合格在职者
  R6 流动(条件): 失业者投所有够得着的岗; 在职者只去工资更高处
  R7 工资(条件, tatonnement): 空位则涨, 申请超额则跌
  R8 闭链(条件): 重竞聘外部赢家须其原椅能被失业者回填
  R9 守恒(恒等式): 人数守恒; 稳态失业 ≡ 累计被消灭且未回填的椅子
"""
import numpy as np, joblib, os

def _find(name):
    """数据文件定位: 脚本所在目录 → 其下data/ → 上级data/ → 当前工作目录"""
    here = os.path.dirname(os.path.abspath(__file__))
    for p in [os.path.join(here, name), os.path.join(here, 'data', name),
              os.path.join(here, '..', 'data', name), name]:
        if os.path.exists(p): return p
    return name

class Engine:
    def __init__(self, pkl=None, table=None):
        pkl = pkl or _find('bidirectional_engine.pkl')
        table = table or _find('ISCO08_research_table.csv')
        E = joblib.load(pkl)
        self.D, self.EMP, self.codes = E['D'].astype(float), E['EMP'].astype(float), list(E['codes'])
        self.C0 = E['C0'].astype(float)
        self.L3b = E['L3_base'].astype(float)
        self.N = len(self.codes)
        import csv, io
        rows = list(csv.reader(io.StringIO(open(table,'rb').read().decode('utf-8-sig'))))
        hdr, data = rows[0], rows[1:]
        g = lambda h: hdr.index(h)
        by = {r[0]: r for r in data}
        self.title = {r[0]: r[1] for r in data}
        self.wage0 = np.array([float(by[c][g('US Mean Annual Wage (USD, OEWS May 2024)')]) for c in self.codes])
        self.B_access = np.array([float(by[c][g('Barrier: Access')]) for c in self.codes])
        self.GRP = np.array([c[:2] for c in self.codes])
        self.EMPsum = self.EMP.sum()
        # L3桥接: 基线锚定Balam实测, 覆盖进程线性插值, 全覆盖=100% (公理)
        self.gap0 = np.clip(self.D - self.C0, 0, None)
        self.S0 = self.gap0.sum(axis=1)

    # L3_i(c) = L3b_i + (1-L3b_i) * 覆盖进程_i(c)
    # 覆盖进程 = 已补缺口总量 / 初始缺口总量 (每维封顶于初始缺口, 零参数)
    def _closurei(self, i, c):
        g0 = self.gap0[i]
        red = np.minimum(np.clip(np.asarray(c, float) - self.C0, 0, None), g0).sum()
        return float(red / self.S0[i]) if self.S0[i] > 1e-9 else 1.0

    def _l3i(self, i, c):
        cl = self._closurei(i, c)
        return float(self.L3b[i] + (1.0 - self.L3b[i]) * cl)

    def closure(self, c):
        red = np.minimum(np.clip(np.asarray(c, float) - self.C0, 0, None)[None, :], self.gap0)
        return np.where(self.S0 > 1e-9, red.sum(axis=1) / np.maximum(self.S0, 1e-9), 1.0)

    def l3(self, c):
        cl = self.closure(c)
        return self.L3b + (1.0 - self.L3b) * cl

    def invert(self, targets, c_base):
        """反解: 从c_base出发单调上调AI能力, 使 targets={职业索引: 目标L3} 全部达标.
        贪心选维(收益-2倍过冲惩罚), 步长由粗到细; 仍未达标的按覆盖公理直接全覆盖."""
        c = np.array(c_base, float)
        for st in [0.4, 0.2, 0.1, 0.05, 0.02]:
            for _ in range(150):
                worst, worst_gap = -1, 0.004
                for i, t in targets.items():
                    s = t - self._l3i(i, c)
                    if s > worst_gap: worst, worst_gap = i, s
                if worst < 0: break
                cur, T = self._l3i(worst, c), targets[worst]
                best_k, best_score = -1, 1e-6
                for k in range(9):
                    if c[k] >= 5: continue
                    c2 = c.copy(); c2[k] = min(5, c[k] + st)
                    nl = self._l3i(worst, c2)
                    score = (min(nl, T) - cur) - 2 * max(0, nl - T)
                    if score > best_score: best_score, best_k = score, k
                if best_k < 0: break
                c[best_k] = min(5, c[best_k] + st)
        for i, t in targets.items():
            if t - self._l3i(i, c) > 0.004:
                c = np.maximum(c, np.minimum(self.D[i], 5))
        return c

    # c 依赖量: eff, sigma, omega, scoreM, defend, elig
    def compute_c(self, c):
        N = self.N
        self.eff = np.maximum(self.D, c[None, :])
        self.sigma = np.zeros((N, 9))
        for j in range(N):
            for k in range(9):
                self.sigma[j, k] = self.EMP[self.eff[:, k] >= self.D[j, k] - 1e-9].sum() / self.EMPsum
        self.omega = self.D / self.D.sum(axis=1, keepdims=True)
        self.scoreM = np.zeros((N, N))
        for i in range(N):
            self.scoreM[i] = (self.eff[i][None, :] * self.omega * (1 - self.sigma)).sum(axis=1)
        self.defendArr = np.diag(self.scoreM).copy()
        self.elig = np.ones((N, N), bool)
        for i in range(N):
            self.elig[i] = (np.maximum(self.D[i], c)[None, :] >= self.D - 1e-9).all(axis=1)

    # ---------------- 市场状态 ----------------
    def init_state(self, c):
        cl = self.closure(c)
        chairs = self.EMP * (1 - cl)   # 岗位消灭 = EMP × 覆盖进程 (c0时为零)
        state = dict(c=np.array(c, float), chairs=chairs, held=chairs.copy(),
                     w=self.wage0.copy(), pool={}, comp=[], shocked=[], round=0, mismatch=[])
        for i in range(self.N):
            state['comp'].append({i: chairs[i]} if chairs[i] > 1e-9 else {})
            elim = self.EMP[i] - chairs[i]
            if elim > 1:
                state['pool'][i] = elim
                if elim > 1e4: state['shocked'].append(i)
        return state

    def apply_c(self, state, newC):
        """能力调整: 椅子数随覆盖进程变化. c升则消灭+逐出; c回落则重开空位"""
        cl = self.closure(newC)
        evicted, shocked = 0.0, []
        for i in range(self.N):
            nc = max(0.0, self.EMP[i] * (1 - cl[i]))
            delta = nc - state['chairs'][i]
            if delta < -1e-9:
                ev = max(0.0, state['held'][i] - nc)
                if ev > 1e-9:
                    self._evict(state, i, ev); evicted += ev
                if ev > 1e4: shocked.append(i)
            state['chairs'][i] = nc
        state['c'] = np.array(newC, float)
        state['shocked'] = shocked
        return dict(evicted=evicted, shocked=shocked)

    def apply_shock(self, state, shock_map):
        """直接冲击: 消灭 frac*EMP 个椅子"""
        evicted, shocked = 0.0, []
        for i, frac in shock_map.items():
            nc = max(0.0, state['chairs'][i] - frac * self.EMP[i])
            ev = max(0.0, state['held'][i] - nc)
            if ev > 1e-9:
                self._evict(state, i, ev); evicted += ev
            if ev > 1e4: shocked.append(i)
            state['chairs'][i] = nc
        state['shocked'] = shocked
        return dict(evicted=evicted, shocked=shocked)

    def _evict(self, state, b, qty):
        """从职业b逐出qty人(按当前构成等比例), 进入失业池(按来源)"""
        hb = state['held'][b]
        if hb <= 1e-9 or qty <= 1e-9: return
        compB = state['comp'][b]
        for o in list(compB):
            q = qty * compB[o] / hb
            compB[o] -= q
            if compB[o] < 1e-9: del compB[o]
            state['pool'][o] = state['pool'].get(o, 0) + q
        state['held'][b] -= qty

    def _hire(self, state, o, b, t):
        """失业池中来源为o的t人被聘入b"""
        state['pool'][o] -= t
        if state['pool'][o] < 1e-6: del state['pool'][o]
        compB = state['comp'][b]
        compB[o] = compB.get(o, 0) + t
        state['held'][b] += t

    def _move_origin(self, state, a, o, b, t):
        """在职者按来源精确移动: 来源o的人从a到b"""
        compA = state['comp'][a]
        if o not in compA: return 0.0
        t = min(t, compA[o])
        if t <= 1e-9: return 0.0
        compA[o] -= t
        if compA[o] < 1e-9: del compA[o]
        compB = state['comp'][b]
        compB[o] = compB.get(o, 0) + t
        state['held'][a] -= t
        state['held'][b] += t
        return t

    def _tourney(self, b, cands, room):
        """竞标: cands = {key: (能力索引, 数量)}
        失业者: key=来源o, 能力=eff[o]; 在职者: key=src*N+o, 能力=eff[o] (来源口径)"""
        tot = sum(v[1] for v in cands.values())
        if tot <= 1e-9 or room <= 1e-9: return []
        mean = np.zeros(9)
        for cap, q in cands.values(): mean += self.eff[cap] * q
        mean /= tot
        sc = {key: float((self.omega[b] * (1 - self.sigma[b]) * (self.eff[cap] - mean)).sum())
              for key, (cap, q) in cands.items()}
        out = []
        for key in sorted(sc, key=lambda k: -sc[k]):
            if room <= 1e-9: break
            t = min(cands[key][1], room)
            if t > 1e-9: out.append((key, t)); room -= t
        return out

    def step(self, state, max_rounds=200):
        """演化至稳态. 返回每轮快照(含重竞聘轮)"""
        N = self.N
        self.compute_c(state['c'])
        chairs, held, w, pool, comp = state['chairs'], state['held'], state['w'], state['pool'], state['comp']
        history = []

        # R5 重竞聘 (闭链): 受灾职业幸存椅重新竞标, 在职者按来源拆分(来源口径)
        if state['shocked']:
            flows = []
            for X in state['shocked']:
                if chairs[X] <= 1e4: continue
                cands = {}
                for o, q in comp[X].items(): cands[X * N + o] = (o, q)   # 防御方: X当前持有者按来源
                for a in range(N):
                    if a == X or self.GRP[a] != self.GRP[X]: continue
                    if self.wage0[a] >= self.wage0[X]: continue
                    for o, q in comp[a].items():
                        if self.elig[o, X]: cands[a * N + o] = (o, q)
                for key, t in self._tourney(X, cands, chairs[X]):
                    a, o = key // N, key % N
                    if a == X: continue   # 防御成功, 留任
                    bf = next((p for p in sorted(pool) if pool[p] > 1 and self.elig[p, a]), None)
                    if bf is None: continue
                    bt = min(t, pool[bf])
                    self._hire(state, bf, a, bt)          # bf失业者回填a
                    self._evict(state, X, bt)             # X当前持有者先被逐出
                    self._move_origin(state, a, o, X, bt) # a的origin=o在职者再晋升X
                    flows.append((bf, a, bt, 'refill'))
                    flows.append((a, X, bt, 'recomp'))
            if flows:
                state['round'] += 1
                history.append(dict(round=state['round'], held=held.copy(), w=w.copy(),
                                    flows=flows, pool=sum(pool.values()), chairs_total=chairs.sum()))
            state['shocked'] = []

        for r in range(max_rounds):
            moved = 0.0
            flows = []
            free = chairs - held
            # R7 工资
            for b in range(N):
                if free[b] > 1e-9:
                    app = sum(q for a, q in pool.items() if q > 1 and self.elig[a, b])
                    if app > 1e-9: w[b] *= 1.05
                else:
                    sk = sum(q for a, q in pool.items() if q > 1 and self.elig[a, b])
                    if sk > chairs[b]: w[b] *= 0.95
            # R6 空位竞标: 失业者优先(按来源), 无合格失业者则同组低薪在职者按来源拆分晋升
            orderW = np.argsort(-w, kind='stable')
            for b in orderW:
                fr = chairs[b] - held[b]
                if fr <= 1e-9: continue
                cands = {a: (a, pool[a]) for a in sorted(pool) if pool[a] > 1 and self.elig[a, b]}
                from_pool = len(cands) > 0
                if not from_pool:
                    for a in range(N):
                        if a == b or self.GRP[a] != self.GRP[b] or held[a] <= 1 or w[a] >= w[b]: continue
                        for o, q in comp[a].items():
                            if self.elig[o, b]: cands[a * N + o] = (o, q)
                if not cands: continue
                for key, t in self._tourney(b, cands, fr):
                    if from_pool:
                        self._hire(state, key, b, t); flows.append((key, b, t, 'refill'))
                    else:
                        a, o = key // N, key % N
                        self._move_origin(state, a, o, b, t); flows.append((a, b, t, 'promo'))
                    moved += t
            # R4 挤占: 挑战者得分严格超过在职防御则夺椅(只向下, 屏障职业豁免)
            for b in orderW:
                if self.B_access[b] >= 1.0: continue
                cands = []
                for a in sorted(pool):
                    q = pool[a]
                    if q <= 1 or w[a] <= w[b]: continue
                    if not self.elig[a, b]: continue
                    s = self.scoreM[a, b]
                    if s > self.defendArr[b]: cands.append((s, a))
                cands.sort(key=lambda x: -x[0])   # 稳定排序, 平分保持插入序(与JS一致)
                for s, a in cands:
                    inc = comp[b].get(b, 0.0)   # 在职防御 = 仍持有本岗的原主
                    take = min(pool.get(a, 0), inc)
                    if take <= 1e-9: continue
                    # b的原主(仅origin=b)被逐入池, 挑战者a入b
                    comp[b][b] -= take
                    if comp[b][b] < 1e-9: del comp[b][b]
                    pool[b] = pool.get(b, 0) + take
                    held[b] -= take
                    self._hire(state, a, b, take)
                    flows.append((a, b, take, 'displace'))
                    moved += take
            state['round'] += 1
            history.append(dict(round=state['round'], held=held.copy(), w=w.copy(),
                                flows=flows, pool=sum(pool.values()), chairs_total=chairs.sum()))
            if moved < 1e-6: break   # 收敛: 单轮流动不足百万分之一人
        # 结构性错配: 有空位(>1e3)但失业池与同组低薪在职者中均无合格候选
        state['mismatch'] = []
        for b in range(N):
            if chairs[b] - held[b] <= 1e3: continue
            ok = any(q > 1 and self.elig[a, b] for a, q in pool.items())
            if not ok:
                for a in range(N):
                    if a == b or self.GRP[a] != self.GRP[b] or held[a] <= 1 or w[a] >= w[b]: continue
                    if any(self.elig[o, b] for o in comp[a]): ok = True; break
            if not ok: state['mismatch'].append(b)
        return history
