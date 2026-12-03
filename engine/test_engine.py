# -*- coding: utf-8 -*-
"""引擎系统验证套件: 钉死引擎正确性 (新API: 持久状态 + 构成矩阵 + 事件流)"""
import numpy as np
from engine import Engine

eng = Engine()
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(f"  [{'✓' if ok else '✗'}] {name}  {detail}")

P = eng.codes.index('2512')   # 程序员
A = eng.codes.index('2411')   # 会计
L = eng.codes.index('2611')   # 律师
T = eng.codes.index('8332')   # 卡车司机

def fresh():
    return eng.init_state(eng.C0)

def totals(state):
    return sum(state['held']), sum(state['pool'].values()), state['chairs'].sum()

print("="*60)
print("1. 人数守恒恒等式 (Σheld + Σpool ≡ ΣEMP, 跨多场景)")
print("="*60)
scenarios = [
    ('程序员30%', {P: 0.30}), ('程序员50%', {P: 0.50}), ('会计30%', {A: 0.30}),
    ('多职业冲击', {P: 0.3, A: 0.3, eng.codes.index('4110'): 0.2}),
    ('小冲击1%', {P: 0.01}), ('大冲击90%', {P: 0.90}),
]
for name, shock in scenarios:
    st = fresh()
    eng.apply_shock(st, shock)
    eng.step(st)
    h, p, ch = totals(st)
    check(f"守恒[{name}]", abs(h + p - eng.EMPsum) < 1, f"held{h/1e6:.2f}M pool{p/1e6:.3f}M")

print("\n" + "="*60)
print("2. 失业=消灭 (闭链: 稳态失业增量≡被消灭的椅子)")
print("="*60)
st = fresh(); p0 = sum(st['pool'].values())
eng.apply_shock(st, {P: 0.30}); eng.step(st)
h, p, ch = totals(st)
check("失业增量≡消灭", abs((p - p0) - 0.30 * eng.EMP[P]) < max(1, 0.3 * eng.EMP[P] * 0.001),
      f"消灭{0.3*eng.EMP[P]/1e6:.3f}M 失业增量{(p-p0)/1e6:.3f}M")

print("\n" + "="*60)
print("3. 构成矩阵守恒 (Σcomp[b]≡held[b]; 全市场来源合计≡ΣEMP)")
print("="*60)
ok1 = all(abs(sum(st['comp'][b].values()) - st['held'][b]) < 1 for b in range(eng.N))
src = {}
for b in range(eng.N):
    for o, q in st['comp'][b].items(): src[o] = src.get(o, 0) + q
for o, q in st['pool'].items(): src[o] = src.get(o, 0) + q
ok2 = all(abs(src.get(o, 0) - eng.EMP[o]) < 1 for o in range(eng.N))
check("逐职业构成守恒", ok1, "")
check("来源总量守恒", ok2, "")

print("\n" + "="*60)
print("4. 资格硬门槛 (一票否决, 稀缺不买通)")
print("="*60)
eng.compute_c(eng.C0)
check("律师进不了卡车司机", not eng.elig[L, T], "体力三维不过")
check("程序员可去岗位=17", int(eng.elig[P].sum()) == 17, f"实际{int(eng.elig[P].sum())}")
check("会计师可去岗位=31", int(eng.elig[A].sum()) == 31, f"实际{int(eng.elig[A].sum())}")

print("\n" + "="*60)
print("5. 确定性 (同输入同输出)")
print("="*60)
s1, s2 = fresh(), fresh()
eng.apply_shock(s1, {P: 0.30}); eng.step(s1)
eng.apply_shock(s2, {P: 0.30}); eng.step(s2)
check("两次运行一致", abs(sum(s1['pool'].values()) - sum(s2['pool'].values())) < 1e-6, "")

print("\n" + "="*60)
print("6. 单调性 (更大冲击→更多失业; 更高AI→更多消灭)")
print("="*60)
sa, sb = fresh(), fresh()
eng.apply_shock(sa, {P: 0.10}); eng.step(sa)
eng.apply_shock(sb, {P: 0.50}); eng.step(sb)
check("冲击↑失业↑", sum(sb['pool'].values()) >= sum(sa['pool'].values()),
      f"{sum(sa['pool'].values())/1e6:.2f}M → {sum(sb['pool'].values())/1e6:.2f}M")
check("AI↑消灭↑", eng.l3(eng.C0 + 0.5).sum() >= eng.l3(eng.C0).sum(), "")

print("\n" + "="*60)
print("7. 边界情形")
print("="*60)
st = fresh()
p0 = sum(st['pool'].values())   # 基线池 = c0时已全覆盖职业(4个)
st2 = fresh(); eng.apply_shock(st2, {P: 0.0}); eng.step(st2)
check("基线=现状全就业(仅全覆盖职业除外)", abs(st['chairs'].sum() - (eng.EMPsum - p0)) < 1,
      f"基线失业{p0/1e6:.3f}M(4个全覆盖职业)")
check("零冲击→无新增失业", sum(st2['pool'].values()) <= p0 + 1,
      f"{sum(st2['pool'].values())/1e6:.3f}M ≤ 基线{p0/1e6:.3f}M")

print("\n" + "="*60)
print("8. L3桥接 (基线锚定/覆盖公理/单调)")
print("="*60)
OO = eng.codes.index('4110')
c1 = eng.C0.copy(); c1[2] += 0.3
check("基线锚定Balam", abs(eng._l3i(OO, eng.C0) - eng.L3b[OO]) < 1e-9, f"{eng._l3i(OO, eng.C0):.1%}")
check("补缺口L3上升", eng._l3i(OO, c1) > eng._l3i(OO, eng.C0), f"{eng._l3i(OO, eng.C0):.1%}→{eng._l3i(OO, c1):.1%}")
check("全覆盖→L3=100%", abs(eng._l3i(OO, eng.D[OO]) - 1.0) < 1e-9, "")

print("\n" + "="*60)
print("9. 持续状态 (第二次冲击建立在第一次的市场上)")
print("="*60)
st = fresh()
eng.apply_shock(st, {P: 0.10}); eng.step(st)
w_after_first = st['w'].copy()
pool_after_first = sum(st['pool'].values())
eng.apply_shock(st, {P: 0.10}); eng.step(st)
check("状态延续(工资不重置)", not np.allclose(st['w'], eng.wage0), "工资保持演化结果")
check("状态延续(失业累计)", sum(st['pool'].values()) > pool_after_first,
      f"{pool_after_first/1e6:.3f}M → {sum(st['pool'].values())/1e6:.3f}M")
# 注入规则: κ_i 精确 += x, 直接效应(职业i岗位)精确 = x·EMP_i, L3 = L3b + (1-L3b)(κ+x)
# 注: c全局移动, 其它职业经桥接联动消灭(牵一发而动全身), 故总失业池增量 >> 直接效应
st2 = fresh()
k0 = eng._closurei(P, st2['c'])
chairsP0 = st2['chairs'][P]
pool0 = sum(st2['pool'].values())
eng.inject(st2, P, 0.3)
k1 = eng._closurei(P, st2['c'])
check("注入后κ精确+x", abs(k1 - k0 - 0.3) < 1e-9, f"κ {k0:.3f} → {k1:.3f}")
check("注入直接效应=x·EMP(职业i岗位)", abs((chairsP0 - st2['chairs'][P]) - 0.3 * eng.EMP[P]) < 1,
      f"程序员岗位 -{(chairsP0 - st2['chairs'][P])/1e6:.3f}M = 0.3×{eng.EMP[P]/1e6:.2f}M")
check("全局联动(总失业>直接效应)", sum(st2['pool'].values()) - pool0 > 0.3 * eng.EMP[P],
      f"总失业增量 {(sum(st2['pool'].values()) - pool0)/1e6:.1f}M (含其它职业联动)")
l3_expect = eng.L3b[P] + (1 - eng.L3b[P]) * k1
check("注入后L3=桥接值", abs(eng._l3i(P, st2['c']) - l3_expect) < 1e-9,
      f"L3 {eng._l3i(P, st2['c']):.3f} (例: 基线20%时 +10%→28%)")
eng.step(st2)
check("inject后守恒", abs(sum(st2['held']) + sum(st2['pool'].values()) - eng.EMPsum) < 1, "")
# 连续注入: 缺口复合缩小, κ线性累计
eng.inject(st2, P, 0.2)
check("连续注入κ累计", abs(eng._closurei(P, st2['c']) - k0 - 0.5) < 1e-9,
      f"κ = {eng._closurei(P, st2['c']):.3f} (0.3+0.2)")
check("连续注入L3线性", abs(eng._l3i(P, st2['c']) - (eng.L3b[P] + (1 - eng.L3b[P]) * (k0 + 0.5))) < 1e-9, "")

print("\n" + "="*60)
print("10. 事件流 (类型标签齐全)")
print("="*60)
st = fresh(); eng.apply_shock(st, {P: 0.30})
hist = eng.step(st)
types = set(f[3] for h in hist for f in h['flows'])
check("含displace事件", 'displace' in types, f"类型: {sorted(types)}")
check("快照字段齐全", all(k in hist[0] for k in ['round','held','w','flows','pool','chairs_total']), "")
# 能力回落重开空位 -> refill事件
eng.inject(st, P, 0.3)
eng.apply_c(st, eng.C0)
hist2 = eng.step(st)
types2 = set(f[3] for h in hist2 for f in h['flows'])
check("空位重开含refill事件", 'refill' in types2, f"类型: {sorted(types2)}")

print("\n" + "="*60)
passed = sum(1 for _, ok, _ in results if ok)
print(f"结果: {passed}/{len(results)} 通过")
print("="*60)
