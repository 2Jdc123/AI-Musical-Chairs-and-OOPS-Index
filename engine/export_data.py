# -*- coding: utf-8 -*-
"""导出看板数据: occupations.json (全精度) + l3base.json (Balam基线L3)"""
import json, joblib, numpy as np, csv, io, os

def _find(name):
    here = os.path.dirname(os.path.abspath(__file__))
    for p in [os.path.join(here, name), os.path.join(here, 'data', name),
              os.path.join(here, '..', 'data', name), name]:
        if os.path.exists(p): return p
    return name

OUT = 'docs' if os.path.isdir('docs') else 'site'   # 看板目录(Publish=docs, 工作区=site)

E = joblib.load(_find('bidirectional_engine.pkl'))
D, EMP, codes = E['D'], E['EMP'], list(E['codes'])
C0 = E['C0'].astype(float)
L3b = E['L3_base'].astype(float)

rows = list(csv.reader(io.StringIO(open(_find('ISCO08_research_table.csv'),'rb').read().decode('utf-8-sig'))))
hdr, data = rows[0], rows[1:]
g = lambda h: hdr.index(h)
by = {r[0]: r for r in data}

occs = []
for i, code in enumerate(codes):
    r = by[code]
    occs.append({
        'code': code,
        'title': r[1],
        'd': [float(x) for x in D[i]],   # 全精度, 与pkl逐位一致
        'emp': float(EMP[i]),
        'wage': float(r[g('US Mean Annual Wage (USD, OEWS May 2024)')]),
        'B': float(r[g('Barrier: Access')]),
        'grp': code[:2],
    })
json.dump({'c0': [float(x) for x in C0], 'occs': occs},
          open(os.path.join(OUT, 'occupations.json'), 'w'), separators=(',', ':'))
json.dump({'L3b': [float(x) for x in L3b]},
          open(os.path.join(OUT, 'l3base.json'), 'w'), separators=(',', ':'))

print(f"导出: occupations.json ({len(occs)}职业, {os.path.getsize(os.path.join(OUT, 'occupations.json'))//1024}KB), "
      f"l3base.json ({os.path.getsize(os.path.join(OUT, 'l3base.json'))//1024}KB)")
