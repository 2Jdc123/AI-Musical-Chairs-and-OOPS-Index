// ============================================================
// 零自由参数劳动力市场引擎 (JS版, 与engine.py镜像一致)
// ------------------------------------------------------------
// API 契约 (看板只依赖以下方法, 改内部实现不得改签名):
//   new Engine(occ, l3base)
//     occ:     occupations.json  {occs:[{code,title,d,emp,wage,B,grp}], c0}
//     l3base:  l3base.json       {L3b:[403]}  Balam基线L3
//   l3(c)            -> [403] 各职业技术可交付率
//   l3one(i, c)      -> 单职业L3
//   invert(targets, cBase) -> c   反解: targets={职业i: 目标L3}
//   initState(c)     -> state     从基线初始化市场状态
//   applyC(state, newC)    -> {evicted, shocked}   能力调整(椅子随L3增减)
//   applyShock(state, {i: frac}) -> {evicted, shocked} 直接消灭 frac*EMP 椅子
//   step(state, maxRounds) -> history[]  演化至稳态, 返回每轮快照
//
// state = { c, chairs[403], held[403], w[403], pool:{origin:qty},
//           comp:[{origin:qty}], shocked:[i], round }
// history entry = { round, held, w, flows:[[a,b,t,type]], pool, chairsTotal }
//   type: 'refill'(失业再就业) 'promo'(在职晋升) 'displace'(挤占) 'recomp'(重竞聘)
// 恒等式: Σheld + Σpool ≡ ΣEMP (人数守恒)
// ============================================================
class Engine {
  constructor(occ, l3base) {
    this.N = occ.occs.length;
    this.codes = occ.occs.map(o => o.code);
    this.titles = occ.occs.map(o => o.title);
    this.D = occ.occs.map(o => o.d);          // 403×9 能力需求
    this.EMP = occ.occs.map(o => o.emp);
    this.wage0 = occ.occs.map(o => o.wage);
    this.B = occ.occs.map(o => o.B);
    this.GRP = occ.occs.map(o => o.grp);
    this.c0 = occ.c0;
    this.L3b = l3base.L3b;
    this.EMPsum = this.EMP.reduce((a, b) => a + b, 0);
    this.idx = {}; this.codes.forEach((c, i) => this.idx[c] = i);
    // L3桥接: 基线锚定Balam实测, 覆盖进程线性插值, 全覆盖=100% (公理)
    this.gap0 = this.D.map(v => v.map((x, k) => Math.max(0, x - this.c0[k])));
    this.S0 = this.gap0.map(g => g.reduce((a, b) => a + b, 0));
  }

  // L3_i(c) = L3b_i + (1-L3b_i) * 覆盖进程_i(c)
  // 覆盖进程 = 已补缺口总量 / 初始缺口总量 (每维封顶于初始缺口, 零参数)
  closureOne(i, c) {
    let red = 0;
    for (let k = 0; k < 9; k++) {
      red += Math.min(Math.max(0, c[k] - this.c0[k]), this.gap0[i][k]);
    }
    return this.S0[i] > 1e-9 ? red / this.S0[i] : 1;
  }

  l3one(i, c) {
    const cl = this.closureOne(i, c);
    return this.L3b[i] + (1 - this.L3b[i]) * cl;
  }

  l3(c) {
    const out = new Array(this.N);
    for (let i = 0; i < this.N; i++) out[i] = this.l3one(i, c);
    return out;
  }

  // 岗位消灭 = EMP × 覆盖进程: c0时为零(现状全就业), 全覆盖时全部消灭
  closure(c) {
    const out = new Array(this.N);
    for (let i = 0; i < this.N; i++) out[i] = this.closureOne(i, c);
    return out;
  }

  // 反解: 从cBase出发单调上调AI能力, 使 targets={职业i: 目标L3} 全部达标
  // 贪心选维(收益-2倍过冲惩罚), 步长由粗到细; 仍未达标的按覆盖公理直接全覆盖
  invert(targets, cBase) {
    const c = cBase.slice();
    for (const st of [0.4, 0.2, 0.1, 0.05, 0.02]) {
      for (let iter = 0; iter < 150; iter++) {
        let worst = -1, worstGap = 0.004;
        for (const i in targets) {
          const short = targets[i] - this.l3one(+i, c);
          if (short > worstGap) { worstGap = short; worst = +i; }
        }
        if (worst < 0) break;
        const cur = this.l3one(worst, c), T = targets[worst];
        let bestK = -1, bestScore = 1e-6;
        for (let k = 0; k < 9; k++) {
          if (c[k] >= 5) continue;
          const c2 = c.slice(); c2[k] = Math.min(5, c[k] + st);
          const nl = this.l3one(worst, c2);
          const score = (Math.min(nl, T) - cur) - 2 * Math.max(0, nl - T);
          if (score > bestScore) { bestScore = score; bestK = k; }
        }
        if (bestK < 0) break;
        c[bestK] = Math.min(5, c[bestK] + st);
      }
    }
    for (const i in targets) {
      if (targets[i] - this.l3one(+i, c) > 0.004) {
        for (let k = 0; k < 9; k++) if (c[k] < this.D[i][k]) c[k] = Math.min(5, this.D[i][k]);
      }
    }
    return c;
  }

  // c 依赖量: eff, sigma, omega, scoreM, defend, elig
  computeC(c) {
    const N = this.N;
    this.eff = this.D.map(v => v.map((x, k) => Math.max(x, c[k])));
    this.sigma = [];
    for (let j = 0; j < N; j++) {
      const row = [];
      for (let k = 0; k < 9; k++) {
        let s = 0;
        for (let i = 0; i < N; i++) if (this.eff[i][k] >= this.D[j][k] - 1e-9) s += this.EMP[i];
        row.push(s / this.EMPsum);
      }
      this.sigma.push(row);
    }
    this.omega = this.D.map(v => { const s = v.reduce((a, b) => a + b, 0); return v.map(x => x / s); });
    this.scoreM = [];
    this.defendArr = new Array(N);
    for (let i = 0; i < N; i++) {
      const row = new Array(N);
      for (let j = 0; j < N; j++) {
        let s = 0;
        for (let k = 0; k < 9; k++) s += this.eff[i][k] * this.omega[j][k] * (1 - this.sigma[j][k]);
        row[j] = s;
      }
      this.scoreM.push(row);
      this.defendArr[i] = row[i];
    }
    this.elig = [];
    for (let i = 0; i < N; i++) {
      const row = new Array(N);
      for (let j = 0; j < N; j++) {
        let ok = true;
        for (let k = 0; k < 9; k++) if (this.eff[i][k] < this.D[j][k] - 1e-9) { ok = false; break; }
        row[j] = ok;
      }
      this.elig.push(row);
    }
  }

  // ---------------- 市场状态 ----------------
  initState(c) {
    const cl = this.closure(c);
    const chairs = this.EMP.map((e, i) => e * (1 - cl[i]));
    const state = {
      c: c.slice(), chairs, held: chairs.slice(), w: this.wage0.slice(),
      pool: {}, comp: [], shocked: [], round: 0, mismatch: [],
    };
    for (let i = 0; i < this.N; i++) {
      state.comp.push(chairs[i] > 1e-9 ? { [i]: chairs[i] } : {});
      const elim = this.EMP[i] - chairs[i];
      if (elim > 1) { state.pool[i] = elim; if (elim > 1e4) state.shocked.push(i); }
    }
    return state;
  }

  // 能力调整: 椅子数随覆盖进程变化. c升则消灭+逐出; c回落则重开空位
  applyC(state, newC) {
    const cl = this.closure(newC);
    let evicted = 0;
    const shocked = [];
    for (let i = 0; i < this.N; i++) {
      const nc = Math.max(0, this.EMP[i] * (1 - cl[i]));
      const delta = nc - state.chairs[i];
      if (delta < -1e-9) {
        const ev = Math.max(0, state.held[i] - nc);
        if (ev > 1e-9) { this._evict(state, i, ev); evicted += ev; }
        if (ev > 1e4) shocked.push(i);
      }
      state.chairs[i] = nc;
    }
    state.c = newC.slice();
    state.shocked = shocked;
    return { evicted, shocked };
  }

  // 直接冲击: 消灭 frac*EMP 个椅子
  applyShock(state, shockMap) {
    let evicted = 0;
    const shocked = [];
    for (const i in shockMap) {
      const destroy = shockMap[i] * this.EMP[i];
      const nc = Math.max(0, state.chairs[i] - destroy);
      const ev = Math.max(0, state.held[i] - nc);
      if (ev > 1e-9) { this._evict(state, i, ev); evicted += ev; }
      if (ev > 1e4) shocked.push(+i);
      state.chairs[i] = nc;
    }
    state.shocked = shocked;
    return { evicted, shocked };
  }

  // 从职业b逐出qty人(按当前构成等比例), 进入失业池(按来源)
  _evict(state, b, qty) {
    const hb = state.held[b];
    if (hb <= 1e-9 || qty <= 1e-9) return;
    const compB = state.comp[b];
    for (const o in compB) {
      const q = qty * compB[o] / hb;
      compB[o] -= q; if (compB[o] < 1e-9) delete compB[o];
      state.pool[o] = (state.pool[o] || 0) + q;
    }
    state.held[b] -= qty;
  }

  // 失业池中来源为o的t人被聘入b
  _hire(state, o, b, t) {
    state.pool[o] -= t; if (state.pool[o] < 1e-6) delete state.pool[o];
    const compB = state.comp[b] || (state.comp[b] = {});
    compB[o] = (compB[o] || 0) + t;
    state.held[b] += t;
  }

  // 竞标: cands = Map(key -> [能力索引, 数量])
  // 失业者: key=来源o, 能力=eff[o]; 在职者: key=src*N+o, 能力=eff[o] (来源口径)
  _tourney(b, cands, room) {
    let tot = 0; for (const [, v] of cands) tot += v[1];
    if (tot <= 1e-9 || room <= 1e-9) return [];
    const mean = new Array(9).fill(0);
    for (const [, v] of cands) for (let k = 0; k < 9; k++) mean[k] += this.eff[v[0]][k] * v[1];
    for (let k = 0; k < 9; k++) mean[k] /= tot;
    const sc = [];
    for (const [key, v] of cands) {
      let s = 0;
      for (let k = 0; k < 9; k++) s += this.omega[b][k] * (1 - this.sigma[b][k]) * (this.eff[v[0]][k] - mean[k]);
      sc.push([s, key]);
    }
    sc.sort((x, y) => y[0] - x[0]);
    const out = [];
    for (const [s, key] of sc) {
      if (room <= 1e-9) break;
      const t = Math.min(cands.get(key)[1], room);
      if (t > 1e-9) { out.push([key, t]); room -= t; }
    }
    return out;
  }

  // 在职者按来源精确移动: 来源o的人从a到b
  _moveOrigin(state, a, o, b, t) {
    const compA = state.comp[a];
    if (!compA[o]) return 0;
    t = Math.min(t, compA[o]);
    if (t <= 1e-9) return 0;
    compA[o] -= t; if (compA[o] < 1e-9) delete compA[o];
    const compB = state.comp[b] || (state.comp[b] = {});
    compB[o] = (compB[o] || 0) + t;
    state.held[a] -= t;
    state.held[b] += t;
    return t;
  }

  // 演化至稳态. 返回每轮快照(含重竞聘轮)
  step(state, maxRounds = 200) {
    const N = this.N;
    this.computeC(state.c);
    const { chairs, held, w, pool, comp } = state;
    const history = [];

    // R5 重竞聘 (闭链): 受灾职业幸存椅重新竞标, 在职者按来源拆分(来源口径)
    if (state.shocked.length > 0) {
      const flows = [];
      for (const X of state.shocked) {
        if (chairs[X] <= 1e4) continue;
        const cands = new Map();
        for (const o in comp[X]) cands.set(X * N + (+o), [+o, comp[X][o]]);   // 防御方: X当前持有者按来源
        for (let a = 0; a < N; a++) {
          if (a === X || this.GRP[a] !== this.GRP[X]) continue;
          if (this.wage0[a] >= this.wage0[X]) continue;
          for (const o in comp[a]) if (this.elig[o][X]) cands.set(a * N + (+o), [+o, comp[a][o]]);
        }
        for (const [key, t] of this._tourney(X, cands, chairs[X])) {
          const a = Math.floor(key / N), o = key % N;
          if (a === X) continue;   // 防御成功, 留任
          let bf = null;
          for (const p in pool) if (pool[p] > 1 && this.elig[p][a]) { bf = +p; break; }
          if (bf === null) continue;
          const bt = Math.min(t, pool[bf]);
          // bf失业者回填a (refill), X当前持有者先被逐出, a的origin=o在职者再晋升X (recomp)
          this._hire(state, bf, a, bt);
          this._evict(state, X, bt);
          this._moveOrigin(state, a, o, X, bt);
          flows.push([bf, a, bt, 'refill']);
          flows.push([a, X, bt, 'recomp']);
        }
      }
      if (flows.length > 0) {
        state.round++;
        history.push({ round: state.round, held: held.slice(), w: w.slice(), flows, pool: this._poolTotal(pool), chairsTotal: this._sum(chairs) });
      }
      state.shocked = [];
    }

    for (let r = 0; r < maxRounds; r++) {
      let moved = 0;
      const flows = [];
      const free = chairs.map((c_, i) => c_ - held[i]);
      // R7 工资: 空位则涨, 竞争超额则跌
      for (let b = 0; b < N; b++) {
        if (free[b] > 1e-9) {
          let app = 0; for (const a in pool) if (pool[a] > 1 && this.elig[a][b]) app += pool[a];
          if (app > 1e-9) w[b] *= 1.05;
        } else {
          let sk = 0; for (const a in pool) if (pool[a] > 1 && this.elig[a][b]) sk += pool[a];
          if (sk > chairs[b]) w[b] *= 0.95;
        }
      }
      // R6 空位竞标: 失业者优先(按来源), 无合格失业者则同组低薪在职者按来源拆分晋升
      const orderW = [...Array(N).keys()].sort((a, b) => (w[b] - w[a]) || (a - b));
      for (const b of orderW) {
        const fr = chairs[b] - held[b];
        if (fr <= 1e-9) continue;
        const cands = new Map();
        for (const a in pool) if (pool[a] > 1 && this.elig[a][b]) cands.set(+a, [+a, pool[a]]);
        const fromPool = cands.size > 0;
        if (!fromPool) {
          for (let a = 0; a < N; a++) {
            if (a === b || this.GRP[a] !== this.GRP[b] || held[a] <= 1 || w[a] >= w[b]) continue;
            for (const o in comp[a]) if (this.elig[o][b]) cands.set(a * N + (+o), [+o, comp[a][o]]);
          }
        }
        if (cands.size === 0) continue;
        for (const [key, t] of this._tourney(b, cands, fr)) {
          if (fromPool) { this._hire(state, key, b, t); flows.push([key, b, t, 'refill']); }
          else {
            const a = Math.floor(key / N), o = key % N;
            this._moveOrigin(state, a, o, b, t); flows.push([a, b, t, 'promo']);
          }
          moved += t;
        }
      }
      // R4 挤占: 失业挑战者得分严格超过在职防御则夺椅(只向下, 屏障职业豁免)
      for (const b of orderW) {
        if (this.B[b] >= 1.0) continue;
        const cands = [];
        for (const a in pool) {
          if (pool[a] <= 1 || w[a] <= w[b]) continue;
          if (!this.elig[a][b]) continue;
          const s = this.scoreM[a][b];
          if (s > this.defendArr[b]) cands.push([s, +a]);
        }
        cands.sort((x, y) => y[0] - x[0]);
        for (const [s, a] of cands) {
          const inc = comp[b][b] || 0;   // 在职防御 = 仍持有本岗的原主
          const take = Math.min(pool[a], inc);
          if (take <= 1e-9) continue;
          // b的原主(仅origin=b)被逐入池, 挑战者a入b
          comp[b][b] -= take; if (comp[b][b] < 1e-9) delete comp[b][b];
          state.pool[b] = (state.pool[b] || 0) + take;
          state.held[b] -= take;
          this._hire(state, a, b, take);
          flows.push([a, b, take, 'displace']);
          moved += take;
        }
      }
      state.round++;
      history.push({ round: state.round, held: held.slice(), w: w.slice(), flows, pool: this._poolTotal(pool), chairsTotal: this._sum(chairs) });
      if (moved < 1e-6) break;   // 收敛: 单轮流动不足百万分之一人
    }
    // 结构性错配: 有空位(>1e3)但失业池与同组低薪在职者中均无合格候选
    state.mismatch = [];
    for (let b = 0; b < N; b++) {
      if (chairs[b] - held[b] <= 1e3) continue;
      let ok = false;
      for (const a in pool) if (pool[a] > 1 && this.elig[a][b]) { ok = true; break; }
      if (!ok) {
        for (let a = 0; a < N && !ok; a++) {
          if (a === b || this.GRP[a] !== this.GRP[b] || held[a] <= 1 || w[a] >= w[b]) continue;
          for (const o in comp[a]) if (this.elig[o][b]) { ok = true; break; }
        }
      }
      if (!ok) state.mismatch.push(b);
    }
    return history;
  }

  _poolTotal(pool) { let s = 0; for (const a in pool) s += pool[a]; return s; }
  _sum(arr) { let s = 0; for (const v of arr) s += v; return s; }
}
