// ============================================================
// 看板前端: 纯播放器, 不含任何模型逻辑
// 引擎输出 (state + history) -> 时间轴 -> 渲染/动画/图表
// ============================================================
let eng, state;
let occ, canvas, ctx, tooltip, poolEl, jobsEl;
let W, H;
let dots = [], groupRects = [];
let timeline = [];      // {kind:'init'|'adjust'|'round', label, held, w, chairs, l3, flows, pool, round}
let dispIdx = 0;        // 当前展示的timeline下标
let animating = false;
let pending = [];       // 调整队列 {label, fn}
let ended = false;
let runId = 0;          // 动画代际: reset时递增, 使残留动画帧失效
let operations = [];    // 操作日志: 每步调整及宏观结果(导出用)
let popOcc = null;      // 弹窗职业
let lang = 'en';        // 默认英语
let zhTitles = {};      // ISCO代码 -> 中文职业名

// 职业名(按语言)
function ttl(i) {
  return lang === 'zh' && zhTitles[eng.codes[i]] ? zhTitles[eng.codes[i]] : eng.titles[i];
}

const T = {
  zh: {
    dims: ['语言','社会','解决','创造','元认','知识','视觉','操作','机器'],
    groups: { '1':'管理者','2':'专业人员','3':'技术辅助人员','4':'文员','5':'服务销售人员','6':'农林牧渔','7':'手工艺技工','8':'机械操作装配','9':'初级职业' },
    search: '检索', reset: '重置', export: '导出数据',
    refill: '失业再就业', promo: '晋升', displace: '挤占', recomp: '重竞聘',
    jobs: '岗位数量', wage: '薪资', origins: '来源构成', noflow: '本轮无流动',
    req: '能力需求', inj: '替代注入',
    reqd: '职业要求', incb: '在职(人+AI)', ai: 'AI',
    dimsShort: ['语言','社会','解决','创造','元认','知识','视觉','操作','机器'],
    msg: {
      total: (dim, d, n) => `记录：AI 的${dim}提升 ${d > 0 ? '+' : ''}${d.toFixed(1)}，${n}人被硅基生命夺走了工作`,
      dead: (t, c) => `观测：${t}（${c}）已被硅基生命整体接管`,
      deadN: n => `观测：${n} 个职业被硅基生命整体接管`,
      warn50: (t, p) => `预警：${t} 的 L3 已达 ${p}%，硅基生命可接管其半数工作`,
      warn80: (t, p) => `预警：${t} 的 L3 已达 ${p}%，仅余少数工作人类可做`,
      invert: (t, r, dim, v) => `记录：${t} 的岗位替代率累计 ${r}，AI 将${dim}提升至 ${v}`,
      flow: (n, a, b) => `注：${n}名${a}正在与${b}竞争岗位`,
      pred: (a, b) => `注：前${a}正在挤占${b}的岗位`,
      grp: (g, p) => `预警：${g}行业整体 L3 已达 ${p}%`,
      mismatch: t => `观测：${t} 存在空缺岗位，但无人能胜任`,
      native: t => `观测：${t} 的在岗者中，原住民已不足半数`,
      longing: (n, t) => `记录：${n}名${t}正在渴望一份工作`,
      longingN: n => `另有 ${n} 个职业各有超 500 万人失业`,
      maxed: dim => `记录：AI 的${dim}已达上限，人类在此维度再无优势`,
      devTaken: '观测：硅基生命取代了所有自己的开发者，开始自我进化',
      devHint: '点击继续',
      end: '终局：硅基生命接管了所有工作',
    },
    end: 'Oops——我们一不小心来到了硅基时代',
    recapTitle: '复盘 · 你的操作',
    recapLine: r => `${fmtN(r.destroyed)}岗位消失 · 失业池 ${fmtN(r.pool)}${r.dead ? ` · ${r.dead}个职业消失` : ''}`,
    endNote: '根据美国劳工统计局《致命职业伤害普查》（CFOI，2024 年）统计：伐木工的致命工伤率为每 10 万人 110.4，渔业工人 88.8，屋顶工 48.7——而全职业平均仅为 3.3。这些岗位的消失，意味着这些死亡不再发生。这或许是这场模拟唯一温柔的注脚，但它的前提值得反复强调：技术替人类承担了危险，而不是替人类决定了方向。AI 存在的意义，是服务人类、创造更美好的世界，而不是取代人类。',
  },
  en: {
    dims: ['Language','Social','Solving','Creative','Meta','Knowledge','Vision','Manual','Machine'],
    groups: { '1':'Managers','2':'Professionals','3':'Technicians','4':'Clerks','5':'Services & sales','6':'Agriculture','7':'Craft workers','8':'Machine operators','9':'Elementary' },
    search: 'Search', reset: 'Reset', export: 'Export data',
    refill: 'Rehire', promo: 'Promotion', displace: 'Displacement', recomp: 'Recompetition',
    jobs: 'Jobs', wage: 'Wage', origins: 'Origins', noflow: 'No flows this round',
    req: 'Capability requirements', inj: 'Replace',
    reqd: 'Required', incb: 'Incumbents+AI', ai: 'AI',
    dimsShort: ['Lang','Soc','Solve','Creat','Meta','Know','Vis','Man','Mach'],
    msg: {
      total: (dim, d, n) => `Logged: AI ${dim} rose ${d > 0 ? '+' : ''}${d.toFixed(1)} — ${n} jobs taken by silicon-based life`,
      dead: (t, c) => `Observed: ${t} (${c}) fully taken over by silicon-based life`,
      deadN: n => `Observed: ${n} occupations fully taken over by silicon-based life`,
      warn50: (t, p) => `Warning: ${t} L3 reached ${p}% — half of the work now delegable`,
      warn80: (t, p) => `Warning: ${t} L3 reached ${p}% — little left for humans`,
      invert: (t, r, dim, v) => `Logged: ${t} replacement rate now ${r}; AI raised ${dim} to ${v}`,
      flow: (n, a, b) => `Note: ${n} former ${a} now competing with ${b} for jobs`,
      pred: (a, b) => `Note: former ${a} displacing ${b}`,
      grp: (g, p) => `Warning: ${g} group L3 reached ${p}%`,
      mismatch: t => `Observed: ${t} has vacancies no one can fill`,
      native: t => `Observed: natives are now a minority among ${t} incumbents`,
      longing: (n, t) => `Logged: ${n} former ${t} are longing for a job`,
      longingN: n => `${n} more occupations each have over 5M unemployed`,
      maxed: dim => `Logged: AI ${dim} maxed out — humans hold no edge in this dimension`,
      devTaken: 'Observed: silicon-based life has replaced all of its own developers and begun self-evolution',
      devHint: 'click to continue',
      end: 'Terminal: silicon-based life has taken every job',
    },
    end: "Oops — we've accidentally arrived at the silicon age",
    recapTitle: 'Recap · your moves',
    recapLine: r => `${fmtN(r.destroyed)} jobs gone · pool ${fmtN(r.pool)}${r.dead ? ` · ${r.dead} occupations extinct` : ''}`,
    endNote: 'Per the U.S. Bureau of Labor Statistics Census of Fatal Occupational Injuries (CFOI, 2024): loggers die on the job at 110.4 per 100,000 workers, fishing workers at 88.8, roofers at 48.7 — against an all-occupation average of 3.3. The disappearance of these jobs means these deaths no longer happen. Perhaps that is the only gentle footnote of this simulation — but its premise bears repeating: technology shouldering humanity\'s dangers is not the same as technology choosing humanity\'s direction. AI exists to serve humanity and build a better world, not to replace it.',
  }
};
const GROUPS = ['1','2','3','4','5','6','7','8','9'];
const APP_VERSION = '23';
// AI开发者职业(ISCO): 取代全部即触发"自我进化"事件
const DEV_OCCS = ['1330','2511','2512','2513','2514','2521','2522','2523','3511','3512','3513','3514'];

async function init() {
  occ = await (await fetch('occupations.json')).json();
  const l3b = await (await fetch('l3base.json')).json();
  zhTitles = await (await fetch('titles_zh.json')).json();
  eng = new Engine(occ, l3b);
  canvas = document.getElementById('cv');
  ctx = canvas.getContext('2d');
  tooltip = document.getElementById('tip');
  poolEl = document.getElementById('pool');
  jobsEl = document.getElementById('jobs');
  resize();
  window.addEventListener('resize', resize);
  buildControls();
  buildPicker();
  document.getElementById('langBtn').textContent = lang === 'zh' ? 'EN' : '中';
  document.getElementById('modeBtn').title = T[lang].search;
  document.getElementById('resetBtn').title = T[lang].reset;
  document.getElementById('exportBtn').title = T[lang].export;
  document.getElementById('modeBtn').addEventListener('click', togglePicker);
  document.getElementById('langBtn').addEventListener('click', toggleLang);
  document.getElementById('resetBtn').addEventListener('click', reset);
  document.getElementById('bgmBtn').addEventListener('click', toggleMute);
  document.getElementById('exportBtn').addEventListener('click', exportSession);
  document.getElementById('endExport').addEventListener('click', exportSession);
  document.getElementById('endReset').addEventListener('click', reset);
  document.getElementById('popClose').addEventListener('click', closePop);
  const tk = document.getElementById('ticker');
  tk.addEventListener('mouseenter', () => tickerPaused = true);
  tk.addEventListener('mouseleave', () => tickerPaused = false);
  document.getElementById('tickerTrack').addEventListener('click', e => {
    const m = e.target.closest('.tmsg');
    if (m && m.dataset.occ != null) openPop(+m.dataset.occ);
  });
  canvas.addEventListener('mousemove', onHover);
  canvas.addEventListener('mouseleave', () => tooltip.style.display = 'none');
  canvas.addEventListener('click', onCanvasClick);
  document.getElementById('chJobs').addEventListener('mousemove', onChartHover);
  document.getElementById('chWage').addEventListener('mousemove', onChartHover);
  reset();
}

function resize() {
  W = canvas.width = canvas.clientWidth * devicePixelRatio;
  H = canvas.height = canvas.clientHeight * devicePixelRatio;
  if (timeline.length) showEntry(dispIdx);
}

// ---------------- 时间轴 ----------------
function snapEntry(kind, label, flows) {
  return {
    kind, label: label || '',
    held: state.held.slice(), w: state.w.slice(),
    chairs: state.chairs.slice(), l3: eng.l3(state.c),
    flows: flows || [], pool: eng._poolTotal(state.pool), round: state.round,
  };
}

function reset() {
  runId++;
  msgQueue = [];
  operations = [];
  const dm = document.getElementById('devModal');
  dm.classList.remove('show'); dm.style.display = 'none';
  const track = document.getElementById('tickerTrack');
  track.innerHTML = '';
  document.getElementById('ticker').classList.remove('on');
  tickerRunning = false;
  bgmStop();
  bgm1Played = false;   // 重置解锁氛围层
  // 终局画面复位
  const end = document.getElementById('end');
  end.classList.remove('dim');
  end.style.display = 'none';
  const stage = document.getElementById('endStage');
  stage.classList.remove('rolling');
  stage.style.transform = '';
  document.getElementById('endText').classList.remove('show');
  document.getElementById('endNote').classList.remove('show');

  document.getElementById('endReset').classList.remove('show');
  document.getElementById('endExport').classList.remove('show');
  state = eng.initState(eng.c0);
  timeline = [snapEntry('init')];
  dispIdx = 0;
  pending = [];
  animating = false;
  ended = false;
  popOcc = null;
  document.getElementById('end').style.display = 'none';
  document.getElementById('pop').style.display = 'none';
  document.getElementById('injlist').innerHTML = '';
  document.getElementById('injbox').classList.remove('has');
  selOcc = null;
  document.body.classList.remove('picker-open');
  syncDimVals();
  layout();
  showEntry(0);
}

// ---------------- 顶部滚动消息条(新闻频道式) ----------------
let msgQueue = [], trackX = 0, tickerRunning = false, tickerPaused = false, lastT = 0;

function pushMsg(html, occ) {
  msgQueue.push({ html, occ });
  if (!tickerRunning) startTicker();
}

function startTicker() {
  tickerRunning = true;
  lastT = 0;
  trackX = window.innerWidth;
  document.getElementById('ticker').classList.add('on');
  requestAnimationFrame(tickerStep);
}

function appendMsg() {
  const m = msgQueue.shift();
  const track = document.getElementById('tickerTrack');
  const s = document.createElement('span');
  s.className = 'tmsg' + (m.occ != null ? ' link' : '');
  s.textContent = m.html;
  if (m.occ != null) s.dataset.occ = m.occ;
  track.appendChild(s);
  const sep = document.createElement('span');
  sep.className = 'tsep'; sep.textContent = '▪';
  track.appendChild(sep);
}

function tickerStep(t) {
  const tk = document.getElementById('ticker');
  const track = document.getElementById('tickerTrack');
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
  lastT = t;
  if (!tickerPaused) trackX -= 100 * dt;
  // 队首消息滚入视野前补货
  while (msgQueue.length && trackX + track.scrollWidth < window.innerWidth + 160) appendMsg();
  track.style.transform = `translateX(${trackX}px)`;
  if (!msgQueue.length && trackX + track.scrollWidth < 0) {
    track.innerHTML = '';
    tk.classList.remove('on');
    tickerRunning = false; lastT = 0;
    return;
  }
  requestAnimationFrame(tickerStep);
}

// ---------------- BGM (两级: 氛围/终局) ----------------
let bgm1 = null, bgm2 = null, bgmUnlocked = false, bgmMuted = false, bgm1Played = false;

function unlockAudio() {
  if (bgmUnlocked) return;
  bgmUnlocked = true;
  bgm1 = document.getElementById('bgm1v');
  bgm2 = document.getElementById('bgm2v');
}
document.addEventListener('click', unlockAudio);

function fadeTo(el, v, steps = 20) {
  if (!el) return;
  const dv = (v - el.volume) / steps;
  let n = 0;
  const timer = setInterval(() => {
    el.volume = Math.max(0, Math.min(1, el.volume + dv));
    if (++n >= steps) clearInterval(timer);
  }, 60);
}

function bgmAmbient() {   // 氛围层: 开发者全灭事件 (全局仅一次, 播放一遍不循环)
  if (!bgmUnlocked || bgmMuted || !bgm1 || !bgm2) return;
  if (bgm1Played) return;
  if (!bgm2.paused) return;              // 终局层优先
  bgm1Played = true;
  bgm1.loop = false;
  bgm1.play().catch(() => {});
  fadeTo(bgm1, 0.25);
}

let bgmStartT = 0;
function bgmFinale() {    // 终局层: 全灭 (播放一遍, 滚动与其时长对齐)
  if (!bgmUnlocked || !bgm2) return;
  if (bgm1) bgm1.pause();
  bgm2.loop = false;
  bgmStartT = performance.now();
  if (!bgmMuted) { bgm2.play().catch(() => {}); fadeTo(bgm2, 0.5); }
}

function bgmStop() {
  if (bgm1) { bgm1.pause(); bgm1.volume = 0; }
  if (bgm2) { bgm2.pause(); bgm2.volume = 0; }
}

function toggleMute() {
  bgmMuted = !bgmMuted;
  document.getElementById('bgmBtn').textContent = bgmMuted ? '🔇' : '🔊';
  if (bgmMuted) {
    if (bgm1) bgm1.pause();
    if (bgm2) bgm2.pause();
    return;
  }
  // 恢复: 按当前状态重评(不重置bgm1Played; 已播完的不重播)
  if (ended) bgmFinale();
  else if (bgm1Played && bgm1 && !bgm1.ended) { bgm1.play().catch(() => {}); fadeTo(bgm1, 0.25); }
}

// 开发者全灭弹窗: 硅基生命开始自我进化 (点击或6秒后消失)
function showDevModal() {
  const m = document.getElementById('devModal');
  document.getElementById('devModalText').textContent = T[lang].msg.devTaken;
  document.getElementById('devModalHint').textContent = T[lang].msg.devHint;
  m.style.display = 'flex';
  requestAnimationFrame(() => m.classList.add('show'));
  const dismiss = () => {
    m.classList.remove('show');
    setTimeout(() => { m.style.display = 'none'; }, 800);
  };
  m.onclick = dismiss;
  clearTimeout(showDevModal._t);
  showDevModal._t = setTimeout(dismiss, 6000);
}

// 调整后生成消息: 按优先级排序, 单次最多5条
function emitMessages(meta, pCh, pL3, pC, pShare, pPool, hist) {
  const M = T[lang].msg;
  const msgs = [];
  const newL3 = eng.l3(state.c);
  // 维度变化(取变化最大的一维)
  let dimK = -1, dimD = 0;
  for (let k = 0; k < 9; k++) {
    const d = state.c[k] - pC[k];
    if (Math.abs(d) > Math.abs(dimD)) { dimD = d; dimK = k; }
  }
  const destroyed = pCh.reduce((a, b) => a + b, 0) - state.chairs.reduce((a, b) => a + b, 0);
  // 行业团灭
  const dead = [];
  for (let i = 0; i < eng.N; i++) if (state.chairs[i] < 1 && pCh[i] >= 1) dead.push(i);
  // 重大事件: 硅基生命取代全部开发者 -> 自我进化 (最高优先级, 触发bgm1)
  const devNow = DEV_OCCS.every(c => state.chairs[eng.idx[c]] < 1);
  const devPrev = DEV_OCCS.every(c => pCh[eng.idx[c]] < 1);
  if (devNow && !devPrev) {
    msgs.push({ p: 0, html: M.devTaken });
    showDevModal();
    bgmAmbient();
  }
  // 总量/反解
  if (meta.kind === 'inject') {
    msgs.push({ p: 3, html: M.invert(ttl(meta.occ), Math.round(repRate(meta.occ)*100) + '%', T[lang].dims[dimK], state.c[dimK].toFixed(1)) });
  } else if (destroyed > 1 && dimK >= 0 && dimD > 0) {
    msgs.push({ p: 3, html: M.total(T[lang].dims[dimK], dimD, fmtN(destroyed)) });
  }
  for (const i of dead.slice(0, 2)) msgs.push({ p: 1, occ: i, html: M.dead(ttl(i), eng.codes[i]) });
  if (dead.length > 2) msgs.push({ p: 1, html: M.deadN(dead.length) });
  // 500万失业(穿越触发, 最多单播2条)
  const crossed = [];
  for (const o in state.pool) {
    const was = pPool[o] || 0;
    if (was < 5e6 && state.pool[o] >= 5e6) crossed.push(+o);
  }
  for (const o of crossed.slice(0, 2)) msgs.push({ p: 2, occ: o, html: M.longing(fmtN(state.pool[o]), ttl(o)) });
  if (crossed.length > 2) msgs.push({ p: 2, html: M.longingN(crossed.length - 2) });
  // L3 预警 (破50/破80, 最多2条)
  let warn = 0;
  for (let i = 0; i < eng.N && warn < 2; i++) {
    if (pL3[i] < 0.5 && newL3[i] >= 0.5) { msgs.push({ p: 2, occ: i, html: M.warn50(ttl(i), (newL3[i]*100).toFixed(1)) }); warn++; }
    else if (pL3[i] < 0.8 && newL3[i] >= 0.8) { msgs.push({ p: 2, occ: i, html: M.warn80(ttl(i), (newL3[i]*100).toFixed(1)) }); warn++; }
  }
  // 行业整体预警
  for (const g of GROUPS) {
    let num0 = 0, num1 = 0, den = 0;
    for (let i = 0; i < eng.N; i++) if (eng.GRP[i][0] === g) { num0 += eng.EMP[i] * pL3[i]; num1 += eng.EMP[i] * newL3[i]; den += eng.EMP[i]; }
    if (den > 0 && num0 / den < 0.5 && num1 / den >= 0.5) {
      msgs.push({ p: 2, html: M.grp(T[lang].groups[g], (num1 / den * 100).toFixed(1)) });
      break;
    }
  }
  // 反客为主 (原住民占比跌破50%, 最多1条)
  for (let b = 0; b < eng.N; b++) {
    if (state.held[b] < 1e4 || pShare[b] < 0.5) continue;
    const now = (state.comp[b][b] || 0) / state.held[b];
    if (now < 0.5) { msgs.push({ p: 2, occ: b, html: M.native(ttl(b)) }); break; }
  }
  // 最大单笔流动 + 高打低
  let big = null, pred = null;
  for (const h of hist) {
    for (const [a, b, t, ty] of h.flows) {
      if (!big || t > big[2]) big = [a, b, t];
      if (ty === 'displace' && eng.wage0[a] > 1.5 * eng.wage0[b] && (!pred || t > pred[2])) pred = [a, b, t];
    }
  }
  if (pred) msgs.push({ p: 4, occ: pred[1], html: M.pred(ttl(pred[0]), ttl(pred[1])) });
  if (big && big[2] > 1e5) msgs.push({ p: 4, occ: big[1], html: M.flow(fmtN(big[2]), ttl(big[0]), ttl(big[1])) });
  // 有岗无人
  for (const b of (state.mismatch || []).slice(0, 1)) {
    msgs.push({ p: 2, occ: b, html: M.mismatch(ttl(b)) });
  }
  // 能力满格
  for (let k = 0; k < 9; k++) {
    if (pC[k] < 5 && state.c[k] >= 5) { msgs.push({ p: 2, html: M.maxed(T[lang].dims[k]) }); break; }
  }
  msgs.sort((a, b) => a.p - b.p);
  for (const m of msgs.slice(0, 5)) pushMsg(m.html, m.occ);
  return { destroyed: Math.max(0, destroyed), dead: dead.length };
}

// 导出当前session全量数据 (粒度A: 单文件JSON)
function exportSession() {
  const r2 = x => Math.round(x * 100) / 100;
  const data = {
    meta: {
      app: 'AI Labor Market Dashboard',
      version: APP_VERSION,
      exported: new Date().toISOString(),
      model: 'zero-free-parameter capability-space assignment model',
      l3_formula: 'L3_i(c) = L3b_i + (1 - L3b_i) * closure_i(c); closure = share of initial capability gap closed',
      chairs_formula: 'chairs_i(c) = EMP_i * (1 - closure_i(c)); baseline c0 = full employment',
      c0: eng.c0,
      n_occupations: eng.N,
      data_sources: {
        capability_requirements: 'OECD AI Capability Indicators (9 dimensions)',
        l3_baseline: 'Balam ADI task-level assessment (L3 share)',
        wages: 'US BLS OEWS May 2024, mean annual wage',
        employment: 'ADI global occupation employment estimates',
      },
    },
    codes: eng.codes,
    titles: eng.titles,
    operations,
    timeline: timeline.map(e => ({
      kind: e.kind,
      label: e.label || undefined,
      round: e.round,
      pool: Math.round(e.pool),
      chairs: e.chairs.map(Math.round),
      held: e.held.map(Math.round),
      w: e.w.map(r2),
      l3: e.l3.map(x => +x.toFixed(4)),
      flows: e.flows.length ? e.flows.map(f => [f[0], f[1], Math.round(f[2]), f[3]]) : undefined,
    })),
    final_state: {
      c: state.c,
      chairs: state.chairs.map(Math.round),
      held: state.held.map(Math.round),
      w: state.w.map(r2),
      pool: Object.fromEntries(Object.entries(state.pool).map(([k, v]) => [k, Math.round(v)])),
      comp: state.comp.map(c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v)]))),
      mismatch: state.mismatch,
      round: state.round,
    },
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  const ts = new Date(), pad = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = `market-session-${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}-${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// 调整入口: 所有改变市场的操作都走这里 (队列保证顺序执行, 基于上次状态)
function queueAdjust(label, fn, meta) {
  if (ended) return;
  pending.push({ label, fn, meta: meta || { kind: 'dim' } });
  if (!animating) processNext();
}

function processNext() {
  const item = pending.shift();
  if (!item) { animating = false; return; }
  animating = true;
  // 前置状态快照(消息生成用)
  const pCh = state.chairs.slice();
  const pL3 = eng.l3(state.c);
  const pC = state.c.slice();
  const pShare = state.held.map((h, b) => h > 1e4 ? (state.comp[b][b] || 0) / h : 1);
  const pPool = { ...state.pool };
  const res = item.fn();                        // 引擎状态演化
  if (res === false) { processNext(); return; } // 无效果调整, 跳过
  syncDimVals();                                // 能力数值同步(含反解结果)
  timeline.push(snapEntry('adjust', item.label));
  const isEgg = eng._sum(state.chairs) < 1;     // 全灭彩蛋(严格版)
  const hist = isEgg ? [] : eng.step(state);
  const adjEntry = timeline[timeline.length - 1];   // 刚推入的adjust条目
  for (const h of hist) {
    timeline.push({
      kind: 'round', label: '', round: h.round,
      held: h.held, w: h.w, chairs: adjEntry.chairs, l3: adjEntry.l3,   // 演化中不变, 共享adjust切片
      flows: h.flows, pool: h.pool,
    });
  }
  const stats = emitMessages(item.meta, pCh, pL3, pC, pShare, pPool, hist);
  operations.push({
    seq: operations.length + 1,
    time: new Date().toISOString(),
    kind: item.meta.kind,
    label: item.label,
    params: item.meta.kind === 'inject'
      ? { occ: eng.codes[item.meta.occ], rate: item.meta.rate }
      : { dim: item.meta.k, delta: item.meta.delta },
    c_before: pC.map(x => +x.toFixed(2)),
    c_after: state.c.slice().map(x => +x.toFixed(2)),
    destroyed: stats.destroyed,
    dead: stats.dead,
    pool: eng._poolTotal(state.pool),
  });
  if (isEgg) {
    timeline.push(snapEntry('round', '', []));
    pushMsg(T[lang].msg.end);
    animateNew(() => showEnd());
    return;
  }
  animateNew(processNext);
}

// 终局: ①Oops淡入定格 ②渐暗+独白 ③Oops淡出, 独白+复盘向上滚动(时长对齐bgm2) ④重置按钮
function showEnd() {
  const myRun = runId;
  ended = true;
  animating = false;
  pending = [];
  bgmFinale();
  buildRecap();
  const end = document.getElementById('end');
  const et = document.getElementById('endText');
  const en = document.getElementById('endNote');
  const stage = document.getElementById('endStage');
  // 独白归位(上次滚动可能并入了stage)
  if (en.parentElement !== end) end.insertBefore(en, stage);
  stage.classList.remove('rolling');
  stage.style.transform = '';
  et.textContent = T[lang].end;
  en.textContent = T[lang].endNote;
  end.style.display = 'block';
  requestAnimationFrame(() => end.classList.add('dim'));
  setTimeout(() => { if (myRun === runId) et.classList.add('show'); }, 400);
  setTimeout(() => { if (myRun === runId) en.classList.add('show'); }, 2400);
  setTimeout(() => { if (myRun === runId) et.classList.remove('show'); }, 4600);   // Oops淡出
  setTimeout(() => { if (myRun === runId) rollCredits(); }, 5800);
}

function buildRecap() {
  const el = document.getElementById('endRecap');
  let html = `<div class="recap-title">${T[lang].recapTitle}</div>`;
  operations.forEach((r, i) => {
    html += `<div class="recap-row"><span class="recap-label">${i + 1}. ${r.label}</span><span class="recap-val">${T[lang].recapLine(r)}</span></div>`;
  });
  html += `<div class="recap-fin">${T[lang].msg.end}</div>`;
  el.innerHTML = html;
}

function rollCredits() {
  const stage = document.getElementById('endStage');
  const note = document.getElementById('endNote');
  const myRun = runId;
  // 从独白当前位置无缝起滚(不跳变, 只滚一遍)
  const startY = note.getBoundingClientRect().top;
  stage.prepend(note);
  stage.classList.add('rolling');
  const endY = -(stage.scrollHeight + 40);
  // 滚动时长 = bgm2剩余时长 (对齐音乐结束); 元数据未就绪时用实测值134.4s
  const elapsed = bgmStartT ? (performance.now() - bgmStartT) / 1000 : 0;
  const bgmDur = (bgm2 && isFinite(bgm2.duration) && bgm2.duration > 1) ? bgm2.duration : 134.4;
  const dur = Math.max(8000, (bgmDur - elapsed - 0.5) * 1000);
  const t0 = performance.now();
  function frame(t) {
    if (myRun !== runId) return;
    const p = Math.min(1, (t - t0) / dur);
    const y = startY + (endY - startY) * p;
    stage.style.transform = `translateX(-50%) translateY(${y}px)`;
    if (p < 1) requestAnimationFrame(frame);
    else {
      document.getElementById('endReset').classList.add('show');
      document.getElementById('endExport').classList.add('show');
    }
  }
  requestAnimationFrame(frame);
}

// ---------------- 布局 (方格面积 ∝ 当前岗位数) ----------------
// Squarified treemap 算法: Bruls, Huizing & van Wijk (2000), "Squarified Treemaps"
function squarify(items, x, y, w, h) {
  const total = items.reduce((a, d) => a + d.value, 0);
  if (total <= 0) return [];
  const scale = (w * h) / total;
  const areas = items.map(d => ({ i: d.i, area: d.value * scale }));
  const rects = [];
  squarifyRec(areas, x, y, w, h, rects);
  return rects;
}
function squarifyRec(items, x, y, w, h, rects) {
  if (items.length === 0) return;
  if (items.length === 1) { rects.push({ i: items[0].i, x, y, w, h }); return; }
  const side = Math.min(w, h);
  let row = [items[0]], rest = items.slice(1);
  let best = worstRatio(row, side);
  while (rest.length > 0) {
    const newRow = row.concat(rest[0]);
    const ratio = worstRatio(newRow, side);
    if (ratio <= best) { row = newRow; rest = rest.slice(1); best = ratio; }
    else break;
  }
  const rowArea = row.reduce((a, d) => a + d.area, 0);
  if (w >= h) {
    const rowW = rowArea / h;
    let cy = y;
    for (const d of row) { const dh = d.area / rowW; rects.push({ i: d.i, x, y: cy, w: rowW, h: dh }); cy += dh; }
    squarifyRec(rest, x + rowW, y, w - rowW, h, rects);
  } else {
    const rowH = rowArea / w;
    let cx = x;
    for (const d of row) { const dw = d.area / rowH; rects.push({ i: d.i, x: cx, y, w: dw, h: rowH }); cx += dw; }
    squarifyRec(rest, x, y + rowH, w, h - rowH, rects);
  }
}
function worstRatio(row, side) {
  const sum = row.reduce((a, d) => a + d.area, 0);
  let max = 0;
  for (const d of row) {
    const r = Math.max((side * side * d.area) / (sum * sum), (sum * sum) / (side * side * d.area));
    if (r > max) max = r;
  }
  return max;
}

function layout() {
  const e = timeline[dispIdx];
  if (!e) return;
  const railH = 64 * devicePixelRatio;
  const groups = {};
  for (let i = 0; i < eng.N; i++) {
    if (e.chairs[i] < 1) continue;               // 岗位归零的职业消失
    const g = eng.GRP[i][0];
    if (!groups[g]) groups[g] = { g, value: 0, items: [] };
    groups[g].value += e.chairs[i];
    groups[g].items.push({ i, value: e.chairs[i] });
  }
  const garr = Object.values(groups).sort((a, b) => b.value - a.value);
  const grects = squarify(garr.map(g => ({ i: g.g, value: g.value })), 0, 0, W, H - railH);
  groupRects = grects.map(gr => ({ ...gr, g: gr.i }));
  dots = [];
  const pad = 3 * devicePixelRatio;
  for (const gr of grects) {
    const g = groups[gr.i];
    const ix = gr.x + pad, iy = gr.y + pad, iw = gr.w - 2 * pad, ih = gr.h - 2 * pad;
    g.items.sort((a, b) => b.value - a.value);
    const orects = squarify(g.items, ix, iy, iw, ih);
    for (const r of orects) dots.push({ x: r.x, y: r.y, w: r.w, h: r.h, i: r.i, grp: gr.i });
  }
}

// ---------------- 渲染 ----------------
function wageColor(w, wmin, wmax) {
  const t = Math.max(0, Math.min(1, (Math.log(w) - Math.log(wmin)) / (Math.log(wmax) - Math.log(wmin))));
  const r = Math.round(45 + t * 205), g = Math.round(95 + (1 - Math.abs(t - 0.5) * 2) * 55), b = Math.round(205 - t * 175);
  return `rgb(${r},${g},${b})`;
}

function drawFrame(e) {
  if (!e) return;
  ctx.clearRect(0, 0, W, H);
  const wmin = Math.min(...eng.wage0), wmax = Math.max(...eng.wage0);
  for (const d of dots) {
    ctx.fillStyle = wageColor(e.w[d.i], wmin, wmax);
    ctx.globalAlpha = 0.92;
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.lineWidth = 1; ctx.strokeStyle = '#0e0f12';
    ctx.strokeRect(d.x, d.y, d.w, d.h);
  }
  ctx.globalAlpha = 1;
  // 行业区块边界 + 名称 + 加权L3
  ctx.lineWidth = 3 * devicePixelRatio; ctx.strokeStyle = '#0e0f12';
  for (const gr of groupRects) {
    ctx.strokeRect(gr.x, gr.y, gr.w, gr.h);
    let num = 0, den = 0;
    for (let i = 0; i < eng.N; i++) if (eng.GRP[i][0] === gr.g) { num += eng.EMP[i] * e.l3[i]; den += eng.EMP[i]; }
    if (den > 0 && gr.w > 90 * devicePixelRatio && gr.h > 30 * devicePixelRatio) {
      ctx.fillStyle = 'rgba(232,232,234,0.55)';
      ctx.font = `${10 * devicePixelRatio}px sans-serif`;
      ctx.fillText(`${T[lang].groups[gr.g]} ${(num / den * 100).toFixed(1)}%`, gr.x + 6 * devicePixelRatio, gr.y + 14 * devicePixelRatio);
    }
  }
  // 计数器
  poolEl.textContent = (e.pool / 1e6).toFixed(2) + 'M';
  jobsEl.textContent = (e.chairs.reduce((a, b) => a + b, 0) / 1e6).toFixed(1) + 'M';
}

function showEntry(idx) {
  dispIdx = idx;
  const e = timeline[idx];
  layout();
  drawFrame(e);
  if (popOcc !== null) drawPop();
}

// ---------------- 动画 ----------------
function animateNew(done) {
  const myRun = runId;
  const start = dispIdx + 1;
  let idx = start;
  const dotByI = {};
  function playEntry() {
    if (myRun !== runId) return;               // 已被reset作废
    if (idx >= timeline.length) { showEntry(timeline.length - 1); done(); return; }
    const e = timeline[idx];
    const prev = timeline[idx - 1];
    const relayout = e.chairs !== prev.chairs;
    if (relayout) { dispIdx = idx; layout(); }
    // 粒子
    const particles = [];
    for (const [a, b, q] of e.flows) {
      const da = dotByI[a] || dots.find(d => d.i === a), db = dotByI[b] || dots.find(d => d.i === b);
      if (!da || !db) continue;
      dotByI[a] = da; dotByI[b] = db;
      const ax = da.x + da.w / 2, ay = da.y + da.h / 2, bx = db.x + db.w / 2, by = db.y + db.h / 2;
      const n = Math.max(1, Math.min(10, Math.round(Math.log10(q + 1) * 2.5)));
      for (let k = 0; k < n; k++) {
        particles.push({ x: ax, y: ay, tx: bx, ty: by, t: -k * 0.08, sp: 0.03 + Math.random() * 0.025 });
      }
    }
    let f = 0;
    const dur = 18;
    function step() {
      if (myRun !== runId) return;             // 已被reset作废
      f++;
      drawFrame(e);
      let alive = false;
      for (const p of particles) {
        p.t += p.sp;
        if (p.t < 0) { alive = true; continue; }
        if (p.t >= 1) continue;
        alive = true;
        const s = p.t * p.t * (3 - 2 * p.t);
        ctx.beginPath(); ctx.arc(p.x + (p.tx - p.x) * s, p.y + (p.ty - p.y) * s, 2 * devicePixelRatio, 0, 7);
        ctx.fillStyle = '#fff'; ctx.fill();
      }
      if (f >= dur && !alive) { idx++; dispIdx = idx - 1; playEntry(); return; }
      if (f < dur * 2.5) requestAnimationFrame(step);
      else { idx++; dispIdx = idx - 1; playEntry(); }
    }
    dispIdx = idx;
    step();
  }
  if (start >= timeline.length) { done(); return; }
  playEntry();
}

// ---------------- 控制 ----------------
let curC = [];
function buildControls() {
  const rail = document.getElementById('sliders');
  rail.innerHTML = '';
  const names = T[lang].dims;
  if (!curC.length) curC = eng.c0.slice();
  for (let k = 0; k < 9; k++) {
    const grp = document.createElement('div');
    grp.className = 'dim-ctrl';
    grp.innerHTML =
      `<div class="dim-label">${names[k]}</div>` +
      `<div class="dim-row">` +
      `<button class="dim-btn" data-k="${k}" data-d="-1">−</button>` +
      `<div class="dim-val" id="val${k}">${curC[k].toFixed(1)}</div>` +
      `<button class="dim-btn" data-k="${k}" data-d="1">+</button>` +
      `</div>`;
    rail.appendChild(grp);
  }
  rail.querySelectorAll('.dim-btn').forEach(b => b.addEventListener('click', onDimBtn));
}

function syncDimVals() {
  curC = state ? state.c.slice() : eng.c0.slice();
  for (let k = 0; k < 9; k++) {
    const el = document.getElementById('val' + k);
    if (el) el.textContent = curC[k].toFixed(1);
  }
}

function onDimBtn(e) {
  if (ended) return;
  const k = parseInt(e.currentTarget.dataset.k);
  const d = parseInt(e.currentTarget.dataset.d);
  // 以显示值为基准(队列FIFO, 显示值即执行顺序), 快速连点可累加
  const el = document.getElementById('val' + k);
  const base = parseFloat(el.textContent);
  // 钳到 [c0, 5]: 反解产生的非0.5倍数(如4.6)也能继续调到边界
  const nv = Math.min(5, Math.max(eng.c0[k], Math.round((base + d * 0.5) * 10) / 10));
  if (Math.abs(nv - base) < 1e-9) return;
  el.textContent = nv.toFixed(1);
  const delta = nv - base;
  // 执行时按增量施加, 不覆盖其它调整的维度
  queueAdjust(`${T[lang].dims[k]} ${delta > 0 ? '+' : ''}${delta.toFixed(1)}`, () => {
    const nv2 = Math.min(5, Math.max(eng.c0[k], Math.round((state.c[k] + delta) * 10) / 10));
    if (Math.abs(nv2 - state.c[k]) < 1e-9) return false;   // 无变化, 跳过
    const newC = state.c.slice();
    newC[k] = nv2;
    eng.applyC(state, newC);
  }, { kind: 'dim', k, delta });
}

function toggleLang() {
  lang = lang === 'zh' ? 'en' : 'zh';
  document.getElementById('langBtn').textContent = lang === 'zh' ? 'EN' : '中';
  document.getElementById('modeBtn').title = T[lang].search;
  document.getElementById('resetBtn').title = T[lang].reset;
  document.getElementById('exportBtn').title = T[lang].export;
  // 清空滚动条: 旧语言消息不再残留, 新消息按新语言生成
  msgQueue = [];
  document.getElementById('tickerTrack').innerHTML = '';
  buildControls();
  buildPicker();
  if (pickerGroup) selectGroup(pickerGroup);
  if (ended) {
    document.getElementById('endText').textContent = T[lang].end;
    document.getElementById('endNote').textContent = T[lang].endNote;
    buildRecap();
  }
  showEntry(dispIdx);
  if (popOcc !== null) drawPop();
}

// ---------------- 检索面板 ----------------
let pickerGroup = null, selOcc = null;

function togglePicker() {
  if (ended) return;
  document.body.classList.toggle('picker-open');
}

function buildPicker() {
  const gl = document.getElementById('glist');
  gl.innerHTML = '';
  for (const g of GROUPS) {
    const d = document.createElement('div');
    d.className = 'g-item' + (g === pickerGroup ? ' on' : ''); d.dataset.g = g;
    d.textContent = T[lang].groups[g];
    d.addEventListener('click', () => selectGroup(g));
    gl.appendChild(d);
  }
}

function selectGroup(g) {
  pickerGroup = g;
  document.querySelectorAll('.g-item').forEach(e => e.classList.toggle('on', e.dataset.g === g));
  const ol = document.getElementById('olist');
  ol.innerHTML = '';
  const items = [];
  for (let i = 0; i < eng.N; i++) if (eng.GRP[i][0] === g) items.push(i);
  items.sort((a, b) => eng.EMP[b] - eng.EMP[a]);
  for (const i of items) {
    const d = document.createElement('div');
    d.className = 'o-item' + (i === selOcc ? ' on' : '');
    d.innerHTML = `<span class="ocode">${eng.codes[i]}</span>${ttl(i)}<span class="orate">${repRate(i) > 0.001 ? Math.round(repRate(i)*100) + '%' : ''}</span>`;
    d.addEventListener('click', () => { selOcc = i; selectGroup(g); renderInjbox(); openPop(i); });
    ol.appendChild(d);
  }
}

function renderInjbox() {
  const box = document.getElementById('injbox');
  const list = document.getElementById('injlist');
  list.innerHTML = '';
  if (selOcc === null) { box.classList.remove('has'); return; }
  box.classList.add('has');
  const r = document.createElement('div');
  r.className = 'inj-row';
  const kap = repRate(selOcc);
  r.innerHTML = `<span>${ttl(selOcc)}</span><span class="irate">${Math.round(kap*100)}%</span>`;
  if (kap < 1 - 1e-9) {
    const b = document.createElement('button');
    b.className = 'dim-btn'; b.style.width = 'auto'; b.style.padding = '0 8px';
    b.textContent = '+10%';
    b.addEventListener('click', () => injectOcc(selOcc));
    r.appendChild(b);
  }
  list.appendChild(r);
}

// ---------------- 悬停 ----------------
function onHover(e) {
  const rect = canvas.getBoundingClientRect();
  if (e.clientY - rect.top > rect.height - 70) { tooltip.style.display = 'none'; return; }
  const x = (e.clientX - rect.left) * devicePixelRatio, y = (e.clientY - rect.top) * devicePixelRatio;
  let best = null;
  for (const d of dots) {
    if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) { best = d; break; }
  }
  if (best) {
    const en = timeline[dispIdx];
    tooltip.style.display = 'block';
    tooltip.style.left = (e.clientX + 12) + 'px';
    tooltip.style.top = (e.clientY + 12) + 'px';
    tooltip.innerHTML = `<b>${ttl(best.i)}</b><br>L3 ${(en.l3[best.i]*100).toFixed(1)}% | $${(en.w[best.i]/1000).toFixed(0)}k | ${fmtN(en.chairs[best.i])}`;
  } else tooltip.style.display = 'none';
}

function fmtN(v) {
  if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  return Math.round(v) + '';
}

// 九维雷达图
function drawRadar(cv, series, labels) {
  const c2 = cv.getContext('2d');
  const w = cv.width = cv.clientWidth * devicePixelRatio;
  const h = cv.height = cv.clientHeight * devicePixelRatio;
  c2.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  const R = Math.min(w, h) / 2 - 26 * devicePixelRatio;
  const n = 9, vmax = 5;
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const pt = (i, r) => [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))];
  // 网格环 + 轴
  for (let ring = 1; ring <= 5; ring++) {
    c2.beginPath();
    for (let i = 0; i <= n; i++) { const [x, y] = pt(i % n, R * ring / 5); i === 0 ? c2.moveTo(x, y) : c2.lineTo(x, y); }
    c2.strokeStyle = 'rgba(58,61,68,0.6)'; c2.lineWidth = 1; c2.stroke();
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, R);
    c2.beginPath(); c2.moveTo(cx, cy); c2.lineTo(x, y);
    c2.strokeStyle = 'rgba(58,61,68,0.6)'; c2.stroke();
    const [lx, ly] = pt(i, R + 13 * devicePixelRatio);
    c2.fillStyle = '#9a9da5'; c2.font = `${9 * devicePixelRatio}px sans-serif`;
    c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.fillText(labels[i], lx, ly);
  }
  // 数据边界
  for (const s of series) {
    c2.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      const [x, y] = pt(k, R * Math.min(s.values[k], vmax) / vmax);
      i === 0 ? c2.moveTo(x, y) : c2.lineTo(x, y);
    }
    c2.closePath();
    c2.globalAlpha = 0.12; c2.fillStyle = s.color; c2.fill();
    c2.globalAlpha = 1; c2.strokeStyle = s.color; c2.lineWidth = 1.5 * devicePixelRatio; c2.stroke();
  }
}

// ---------------- 职业弹窗 ----------------
function onCanvasClick(e) {
  if (ended) return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * devicePixelRatio, y = (e.clientY - rect.top) * devicePixelRatio;
  for (const d of dots) {
    if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) { openPop(d.i); return; }
  }
}

function openPop(i) {
  popOcc = i;
  tooltip.style.display = 'none';
  document.getElementById('pop').style.display = 'block';
  drawPop();
}

// 替代率 = 实际覆盖进程κ (含全局联动, 非手动点击计数)
function repRate(i) { return eng.closureOne(i, state.c); }

// 注入岗位替代(面板与检索面板共用)
// 规则: κ_i += x (封顶1: 已替代95% +10% -> 100%), 未满足维缺口统一缩小, 已满足维不动
function injectOcc(i) {
  if (ended) return;
  const kap = repRate(i);
  if (kap >= 1 - 1e-9) return;   // 已完全替代, 不可再注入
  queueAdjust(`${ttl(i)} +10%`, () => {
    eng.inject(state, i, 0.1);
  }, { kind: 'inject', occ: i });
  if (popOcc === i) drawPop();
  if (pickerGroup) selectGroup(pickerGroup);
  renderInjbox();
}

function closePop() {
  popOcc = null;
  document.getElementById('pop').style.display = 'none';
}

function drawPop() {
  const i = popOcc;
  if (i === null) return;
  document.getElementById('popTitle').textContent = `${eng.codes[i]} ${ttl(i)}`;
  document.getElementById('reqLabel').textContent = T[lang].req;
  document.getElementById('chJobsLabel').textContent = T[lang].jobs;
  document.getElementById('chWageLabel').textContent = T[lang].wage;
  document.getElementById('compLabel').textContent = T[lang].origins;
  // 能力雷达: 职业要求 / 在职(max人,AI) / AI 三条边界
  const compI = state.comp[i] || {};
  const totI = Object.values(compI).reduce((a, b) => a + b, 0);
  const series = [{ values: eng.D[i], color: '#4a7dbf' }];
  if (totI > 1e-9) {
    const inc = new Array(9).fill(0);
    for (const o in compI) {
      for (let k = 0; k < 9; k++) inc[k] += Math.max(eng.D[o][k], state.c[k]) * compI[o];
    }
    series.push({ values: inc.map(v => v / totI), color: '#ff9500' });
  }
  series.push({ values: state.c.slice(), color: '#ff3b30' });
  drawRadar(document.getElementById('radar'), series, T[lang].dimsShort);
  document.getElementById('radarLegend').innerHTML =
    `<span><i style="background:#4a7dbf"></i>${T[lang].reqd}</span>` +
    (totI > 1e-9 ? `<span><i style="background:#ff9500"></i>${T[lang].incb}</span>` : '') +
    `<span><i style="background:#ff3b30"></i>${T[lang].ai}</span>`;
  // 替代注入 (显示实际替代率κ, 完全替代后不再显示按钮)
  const kap = repRate(i);
  const injEl = document.getElementById('popInj');
  injEl.innerHTML = `<span class="inj-label">${T[lang].inj}</span><span class="irate">${Math.round(kap*100)}%</span>`;
  if (kap < 1 - 1e-9) {
    const b = document.createElement('button');
    b.className = 'dim-btn'; b.style.width = 'auto'; b.style.padding = '0 8px';
    b.textContent = '+10%';
    b.addEventListener('click', () => injectOcc(i));
    injEl.appendChild(b);
  }
  // 折线
  drawChart('chJobs', timeline.map(e => e.chairs[i]), v => fmtN(v));
  drawChart('chWage', timeline.map(e => e.w[i]), v => '$' + (v / 1000).toFixed(0) + 'k');
  // 来源构成 (占比<0.1%的微量流动显示为 <0.1%)
  const comp = state.comp[i] || {};
  const tot = Object.values(comp).reduce((a, b) => a + b, 0);
  const rows = Object.entries(comp).sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById('compList').innerHTML = tot > 1e-9
    ? rows.map(([o, q]) => {
        const share = q / tot * 100;
        const pct = share < 0.1 ? '&lt;0.1%' : share.toFixed(1) + '%';
        return `<div class="comp-row"><span class="comp-name">${ttl(o)}</span><span class="comp-pct">${pct}</span></div>`;
      }).join('')
    : '';
}

function drawChart(cid, series, fmt) {
  const cv = document.getElementById(cid);
  const c2 = cv.getContext('2d');
  const w = cv.width = cv.clientWidth * devicePixelRatio;
  const h = cv.height = cv.clientHeight * devicePixelRatio;
  c2.clearRect(0, 0, w, h);
  if (series.length === 0) return;
  const mn = Math.min(...series), mx = Math.max(...series);
  const pad = 4 * devicePixelRatio;
  const span = mx - mn || 1;
  const px = idx => pad + (w - 2 * pad) * (series.length > 1 ? idx / (series.length - 1) : 0.5);
  const py = v => h - pad - (h - 2 * pad) * (v - mn) / span;
  // 调整事件竖线
  c2.strokeStyle = 'rgba(255,149,0,0.35)';
  c2.lineWidth = 1;
  timeline.forEach((e, idx) => {
    if (e.kind === 'adjust') {
      c2.beginPath(); c2.moveTo(px(idx), 0); c2.lineTo(px(idx), h); c2.stroke();
    }
  });
  // 折线
  c2.strokeStyle = '#d8dade'; c2.lineWidth = 1.5 * devicePixelRatio;
  c2.beginPath();
  series.forEach((v, idx) => { idx === 0 ? c2.moveTo(px(idx), py(v)) : c2.lineTo(px(idx), py(v)); });
  c2.stroke();
  // 极值标签
  c2.fillStyle = '#9a9da5'; c2.font = `${9 * devicePixelRatio}px sans-serif`;
  c2.fillText(fmt(mx), 2 * devicePixelRatio, 9 * devicePixelRatio);
  c2.fillText(fmt(mn), 2 * devicePixelRatio, h - 2 * devicePixelRatio);
}

function onChartHover(e) {
  if (popOcc === null || timeline.length === 0) return;
  const cv = e.currentTarget;
  const rect = cv.getBoundingClientRect();
  const frac = (e.clientX - rect.left) / rect.width;
  const idx = Math.max(0, Math.min(timeline.length - 1, Math.round(frac * (timeline.length - 1))));
  const en = timeline[idx];
  const i = popOcc;
  const lines = [`#${en.round}${en.kind === 'adjust' ? ' | ' + en.label : ''}`];
  // 工资变化
  if (idx > 0) {
    const dw = en.w[i] / timeline[idx - 1].w[i] - 1;
    if (Math.abs(dw) > 1e-6) lines.push(`${T[lang].wage} ${dw > 0 ? '+' : ''}${(dw * 100).toFixed(1)}%`);
  }
  // 流动事件
  const fl = en.flows.filter(f => f[0] === i || f[1] === i);
  for (const [a, b, t, ty] of fl.slice(0, 6)) {
    if (b === i) lines.push(`+${fmtN(t)} ← ${ttl(a)} (${T[lang][ty]})`);
    else lines.push(`−${fmtN(t)} → ${ttl(b)} (${T[lang][ty]})`);
  }
  if (fl.length === 0 && en.kind === 'round') lines.push(T[lang].noflow);
  const ev = document.getElementById('popEvents');
  ev.innerHTML = lines.map(l => `<div>${l}</div>`).join('');
  ev.style.display = 'block';
}

init();
