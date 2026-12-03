// JS/Python 对拍: 同一场景序列, 输出关键数值供比对
const fs = require('fs');
const occ = JSON.parse(fs.readFileSync('occupations.json'));
const l3b = JSON.parse(fs.readFileSync('l3base.json'));
eval(fs.readFileSync('engine.js', 'utf8') + '; global.Engine = Engine;');
const eng = new Engine(occ, l3b);

const P = eng.idx['2512'], A = eng.idx['2411'], L = eng.idx['2611'], T = eng.idx['8332'];
const st = eng.initState(eng.c0);
const out = {};
out.baseline = { pool: +eng._poolTotal(st.pool).toFixed(2), chairs: +eng._sum(st.chairs).toFixed(2) };

// 1. 程序员30%直接冲击
eng.applyShock(st, { [P]: 0.30 });
const h1 = eng.step(st);
out.shock = {
  pool: +eng._poolTotal(st.pool).toFixed(2),
  held: +eng._sum(st.held).toFixed(2),
  rounds: h1.length,
  types: [...new Set(h1.flatMap(h => h.flows.map(f => f[3])))].sort(),
  settledTop: Object.entries(st.pool).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, q]) => [eng.codes[i], +q.toFixed(0)]),
  mismatch: st.mismatch.map(b => eng.codes[b]),
};

// 2. 注入会计师+20% (反解能力并applyC)
const tgt = {}; tgt[A] = Math.min(1, eng.l3one(A, st.c) + 0.2);
const cNew = eng.invert(tgt, st.c);
out.invert = { c: cNew.map(x => +x.toFixed(2)), l3A: +eng.l3one(A, cNew).toFixed(4) };
eng.applyC(st, cNew);
const h2 = eng.step(st);
out.applyC = { pool: +eng._poolTotal(st.pool).toFixed(2), chairs: +eng._sum(st.chairs).toFixed(2), rounds: h2.length, mismatch: st.mismatch.map(b => eng.codes[b]) };

// 3. 守恒与构成
out.conservation = {
  people: +(eng._sum(st.held) + eng._poolTotal(st.pool)).toFixed(2),
  EMPsum: +eng.EMPsum.toFixed(2),
  compOk: st.held.every((h, b) => Math.abs(Object.values(st.comp[b]).reduce((a, v) => a + v, 0) - h) < 1),
};

// 4. 资格抽查
eng.computeC(eng.c0);
out.elig = { lawyerToTruck: eng.elig[L][T], progJobs: eng.elig[P].filter(x => x).length, acctJobs: eng.elig[A].filter(x => x).length };

// 5. L3抽查
out.l3 = { '4110': +eng.l3one(eng.idx['4110'], eng.c0).toFixed(4), '2512': +eng.l3one(P, eng.c0).toFixed(4) };

console.log(JSON.stringify(out, null, 1));
