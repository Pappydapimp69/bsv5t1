// Colossus: checks for what changed after 0afee66 (2026-12-01), written by an independent tester from the stated intent:
// the first day's Build menu opens on the tab of the building the tracked goal needs and marks it; the first-day log
// (save.dayLog, last 5; Pause > First day log, with copy); quarrymen and woodcutters walk to their own spot at the outcrop
// or a tree 70-520 paces away, work and carry back, with a work pose for each workplace kind (3D WORK_POSE, 2D WORK_POSE2);
// houses are named "House"; the villa's town-colour marker floats above its roof; the Quarry is not greyed out away from
// an outcrop; the placement overlay tests at most 60 cells a frame; the first day's hints name the right control on
// touch, pad and keys; with cards off, a chapter opens with a one-line message; the first card says the match's premise.
// Run: node tests/firstday2.js            (every check)
//      node tests/firstday2.js --mutate   (also breaks the code on purpose, once per entry in MUTATIONS, and confirms the
//                                           matching checks fail; --only=<text>[|<text>...] and --shard=i/n pick some of the breaks)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const ROOT = path.resolve(__dirname, '..');

// checks that fail on purpose-built behaviour the tester judged a bug (reported, not weakened); listed so the run says so
const KNOWN_BUGS = ['buildMenuMarkEndsWhenBuilt', 'dayLogStallSpansLoan', 'dayLogShowsStallInProgress', 'lookHintPadNamesA', 'goalNamesFollowDevice'];

async function runChecks(root, page, page3d, phone) {
  const out = {};
  // ---- 1 · the first day's Build menu: the tab of the tracked goal's building, and the item marked
  Object.assign(out, await page.evaluate(() => {
    const o = {}, notes = [];
    const day = seed => { save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; S.t = OPENING.len + 2; S.monsters = []; return S; };
    const tick = () => __col.step(1);
    const look = tab => { if (tab !== undefined) buildTab = tab; openBuild(); const sel = (menu.items.find(i => i.tab && i.sel) || {}).label, marked = menu.items.filter(i => !i.tab && /^▸ Your first-day goal/.test(i.sub || '')).map(i => i.label.split(' – ')[0]); closeMenu(); return {tab: buildTab, sel, marked: marked.join()}; };
    let S = day(3), h = S.you, t = S.towns[h.town]; tick(); h.crystals += 1; tick();
    const want = {house: ['Housing', 'House'], woodcutter: ['Industry', 'Woodcutter'], well: ['Water and safety', 'Well'], farm: ['Food', 'Farm'], granary: ['Food', 'Granary'], bazaar: ['Food', 'Bazaar'], carpenter: ['Industry', 'Carpenter']};
    const seen = {}; let ok = true;
    const order = ['charter', 'house', 'rent', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'look', 'grow', 'overseer', 'carpenter'];
    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      if (want[id]) { const tr = (tutTracked() || {}).id, r = look('Expansion'); seen[id] = tr + '>' + r.tab + '/' + r.sel + '/' + r.marked; if (tr !== id || r.tab !== want[id][0] || r.sel !== want[id][0] || r.marked !== want[id][1]) ok = false; }
      S.tut.done_[id] = S.t; tick();
      if (id === 'house') S.builds.push({k: 'house', x: t.x + t.r + 170, y: t.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 1, food: 30, water: 30, lvl: 1});
    }
    o.buildMenuOpensOnGoalTab = ok; o._buildMenu = seen;
    // a tracked goal that is not a building: the menu keeps the tab you used last and marks nothing
    S.tut.done_.carpenter = S.t; tick(); const trF = (tutTracked() || {}).id, rF = look('Military');
    o.buildMenuNoMarkForOtherGoals = trF === 'furniture' && rF.tab === 'Military' && rF.marked === '';
    // a tab you pick yourself still opens, unmarked
    S = day(4); h = S.you; t = S.towns[h.town]; tick(); h.crystals += 1; tick(); S.tut.done_.charter = S.t; tick();
    openBuild('Expansion'); const pick = {sel: (menu.items.find(i => i.tab && i.sel) || {}).label, marked: menu.items.some(i => /first-day goal/.test(i.sub || ''))}; closeMenu();
    o.buildMenuOtherTabsStillOpen = pick.sel === 'Expansion' && !pick.marked;
    // the giant chapter: a tracked barracks (N) opens Military
    for (const id of ['house', 'rent', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'look', 'grow', 'overseer', 'carpenter', 'furniture', 'villa', 'harvest']) { S.tut.open[id] = S.tut.open[id] || S.t; S.tut.done_[id] = S.t; }
    tick(); S.tut.track = 'barracks'; const rB = look('Housing'); o.buildMenuBarracksInGiantChapter = S.tut.ch === 2 && (tutTracked() || {}).id === 'barracks' && rB.tab === 'Military' && rB.marked === 'Barracks';
    // after the first day: no focus, no mark
    tutFinish(); const rA = look('Food'); o.buildMenuPlainAfterDay = !tutActive() && rA.tab === 'Food' && rA.marked === '';
    // (judged a bug) once the goal's building stands and the goal waits for its workers, the menu should not mark the
    // building again as "Your first-day goal": a second woodcutter would waste gold and stone
    S = day(5); h = S.you; t = S.towns[h.town]; tick(); h.crystals += 1; tick();
    for (const id of ['charter', 'house', 'rent', 'job']) S.tut.done_[id] = S.t; tick();
    S.builds.push({k: 'house', x: t.x + t.r + 170, y: t.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 1, food: 30, water: 30, lvl: 1});
    const before = look('Housing');
    S.builds.push({k: 'woodcutter', x: t.x - 300, y: t.y, town: h.town, owner: h.id, cd: 0, settlementId: t.id, staff: 0, present: 0}); tick();
    const after = look('Housing'), trW = tutTracked() || {};
    o.buildMenuMarkEndsWhenBuilt = before.marked === 'Woodcutter' && trW.id === 'woodcutter' && after.marked === '';
    o._markAfterBuilt = trW.name + ' / marked: ' + after.marked;
    o._notes1 = notes; return o;
  }));
  // ---- 2 · the first-day log
  Object.assign(out, await page.evaluate(async () => {
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    const day = seed => { save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; S.tut.logHeadless = 1; S.t = OPENING.len + 2; S.monsters = []; return S; };
    const tick = () => __col.step(1);
    const last = () => (save.dayLog || [])[(save.dayLog || []).length - 1];
    save.dayLog = [];
    let S = day(3), h = S.you, t = S.towns[h.town]; tick();
    S.t = 60; h.crystals += 1; tick();
    S.t = 100; takeQuest(h, 'charter'); tick();
    S.t = 250; S.builds.push({k: 'house', x: t.x + t.r + 170, y: t.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 1, food: 30, water: 30, lvl: 1}); tick();
    const r1 = JSON.parse(JSON.stringify(last() || {}));
    o.dayLogRecordsGoals = r1.seed === 3 && r1.ch === 1 && !r1.finished && r1.done && r1.done.crystal === 60 && r1.done.charter === 100 && r1.done.house === 250 && r1.t === 250;
    o.dayLogLongestStall = r1.gap === 150 && r1.gapAt === 'house';
    o._log1 = r1;
    // Pause > First day log: the times, each goal by name, the longest stretch; a copy button that copies that text
    openPause(); const inPause = menu.items.find(i => i.label === 'First day log'); closeMenu();
    const keep = save.dayLog; save.dayLog = []; openPause(); const noneWhenEmpty = !menu.items.some(i => i.label === 'First day log'); closeMenu(); save.dayLog = keep;
    o.dayLogInPause = !!inPause && noneWhenEmpty;
    if (inPause) inPause.act();
    const body = menu && menu.title === 'First day log' ? menu.body : '';
    o.dayLogShowsTimes = /1:00 .*Pick up the glowing crystal|1:00 .*Bank the crystal/.test(body) && /1:40 .*A town of our own/.test(body) && /4:10 .*house/i.test(body) && /Longest stretch without progress: 2:30 \(ended by: house\)/.test(body);
    let copied = null; const cb0 = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: s => { copied = s; return Promise.resolve(); }}});
    const cp = menu && menu.items.find(i => /^Copy/.test(i.label)); if (cp) cp.act(); await wait(20);
    delete navigator.clipboard; if (cb0) Object.defineProperty(Navigator.prototype, 'clipboard', cb0);
    o.dayLogCopies = !!cp && copied === dayLogText(last()) && /Longest stretch without progress: 2:30/.test(copied || '');
    closeMenu();
    // (judged a bug) a stall the elders end with a loan is still one stall: the woodcutter came 281 s after the last goal
    // (the log's own lines say +4:41), but the loan at 180 s resets the count, so the longest stretch reads 2:30
    for (const id of ['rent', 'job']) S.tut.done_[id] = S.t; tick();
    const lp = S.tut.lastProgress; h.gold = 0; S.t = lp + 181; tick(); const lent = Object.values(S.tut.lent || {}).reduce((a, b) => a + b, 0);
    S.t = lp + 281; S.builds.push({k: 'woodcutter', x: t.x - 300, y: t.y, town: h.town, owner: h.id, cd: 0, settlementId: t.id, staff: 1, present: 1}); tick();
    const r2 = JSON.parse(JSON.stringify(last() || {}));
    o.dayLogStallSpansLoan = lent === C.COST.woodcutter && r2.done && r2.done.woodcutter === Math.round(lp + 281) && r2.gap >= 280;
    o._log2 = {lent, gap: r2.gap, gapAt: r2.gapAt, woodcutterAt: r2.done && r2.done.woodcutter, lastGoalBefore: Math.round(lp)};
    // (judged a bug) a stall still going on when the log is opened (or the day abandoned) is not in it: 400 s after the
    // charter (still before 10:00) the log says "chapter 1 at 1:40" and its longest stretch is the 0:40 before the charter
    S = day(6); h = S.you; tick(); S.t = 60; h.crystals += 1; tick(); S.t = 100; takeQuest(h, 'charter'); tick();
    S.t = 500; tick(); openDayLog(); const b3 = menu ? menu.body : ''; closeMenu();
    const m3 = /Longest stretch without progress: (\d+):(\d\d)/.exec(b3), st3 = m3 ? +m3[1] * 60 + +m3[2] : 0;
    o.dayLogShowsStallInProgress = S.tut.ch === 1 && st3 >= 395; o._log3 = {now: Math.round(S.t), shown: b3.split('\n')[0].replace(/^.*<pre[^>]*>/, ''), longest: m3 && m3[0]};
    // finished by the knee: finished, not skipped; Skip: skipped at its time
    S = day(4); h = S.you; tick(); h.crystals += 1; tick(); for (const id of ['chain', 'climb', 'knee']) S.tut.open[id] = S.t; S.tut.done_.knee = S.t; tick();
    const rk = JSON.parse(JSON.stringify(last() || {}));
    S = day(5); tick(); S.t = 300; tutFinish(); const rs = JSON.parse(JSON.stringify(last() || {}));
    o.dayLogMarksFinished = rk.seed === 4 && rk.finished && rk.skipped == null && /finished at/.test(dayLogText(rk)) && rs.seed === 5 && rs.finished && rs.skipped === 300 && /skipped at 5:00/.test(dayLogText(rs));
    // the last five days stay
    save.dayLog = [];
    for (const seed of [21, 22, 23, 24, 25, 26]) { S = day(seed); tick(); h = S.you; h.crystals += 1; tick(); await wait(3); }
    o.dayLogKeepsFive = save.dayLog.length === 5 && save.dayLog.map(r => r.seed).join() === '22,23,24,25,26' && new Set(save.dayLog.map(r => r.id)).size === 5;
    o._five = save.dayLog.map(r => r.seed).join();
    // a headless sim (tests, autoplay) writes nothing unless asked
    const n0 = save.dayLog.length; save.firstDay = 0; start('human', 27, true); closeMenu(); S = __col.S; S.headless = true; S.t = OPENING.len + 2; tick(); S.you.crystals += 1; tick();
    o.dayLogQuietHeadless = save.dayLog.length === n0 && save.dayLog.every(r => r.seed !== 27);
    return o;
  }));
  // ---- 3 · workers at the trees and the outcrop; drawn count; work poses
  Object.assign(out, await page.evaluate(() => {
    const o = {}; const S = __col.newGame('human', 3), h = S.you, t = S.towns[h.town];
    const trees0 = S.trees, yard = {x: t.x + 900, y: t.y + 900};
    // synthetic trees around a yard: 40 (too near), 150, 300, 450 (in reach), 600, 900 (too far)
    const at = (d, a) => ({x: yard.x + Math.cos(a) * d, y: yard.y + Math.sin(a) * d, r: 20});
    S.trees = [at(40, 0), at(150, 1), at(300, 2), at(450, 3), at(600, 4), at(900, 5)];
    const wc = {k: 'woodcutter', x: yard.x, y: yard.y, town: h.town, settlementId: t.id, cd: 0, staff: 3, present: 3};
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    const per = [[], [], []]; let counts = true;
    for (let s = 0; s < 80; s += .25) { const sp = workerSpots(wc, s); if (sp.length !== 3) counts = false; sp.forEach((p, i) => per[i].push({...p, s})); }
    const treeOf = p => S.trees.find(r => Math.abs(dist(p, r) - (r.r + 12)) < 1.5);
    const spotOf = i => { const w = per[i].filter(p => p.work === 'axe'); const s0 = w[0]; return s0 && w.every(p => dist(p, s0) < 1) ? s0 : null; };
    const spots = [0, 1, 2].map(spotOf), trees = spots.map(p => p && treeOf(p));
    const phases = per.map(ps => ({walkOut: ps.some(p => p.walk && !p.carry), work: ps.some(p => p.work === 'axe'), carryBack: ps.some(p => p.walk && p.carry === 'log'), atYard: ps.some(p => dist(p, yard) < 30)}));
    // carrying, the worker comes back: distance to the yard falls through the carry phase
    const back = per.every(ps => { const c = ps.filter(p => p.walk && p.carry === 'log'); return c.length > 2 && dist(c[0], yard) > dist(c[c.length - 1], yard); });
    o.woodcuttersWalkToTrees = counts && spots.every(Boolean) && trees.every(Boolean) && new Set(spots.map(p => Math.round(p.x) + ',' + Math.round(p.y))).size === 3 && phases.every(p => p.walkOut && p.work && p.carryBack && p.atYard) && back;
    o.treesWithinReach = trees.every(r => r && dist(r, yard) > 70 && dist(r, yard) < 520);
    o._trees = trees.map(r => r && Math.round(dist(r, yard)));
    // no tree in reach: the crew works at the yard, every one of them drawn
    S.trees = [at(40, 0), at(600, 4)];
    const wc2 = {k: 'woodcutter', x: yard.x, y: yard.y, town: h.town, settlementId: t.id, cd: 0, staff: 3, present: 3};
    let atYard = true; for (let s = 0; s < 40; s += .5) { const sp = workerSpots(wc2, s); if (sp.length !== 3 || sp.some(p => dist(p, yard) > 90)) atYard = false; }
    o.noTreeInReachWorksAtYard = atYard;
    S.trees = trees0;
    // quarrymen at the outcrop: picks at its edge, stone carried back
    const q = S.quarries[0], qy = {x: q.x + q.r + 160, y: q.y};
    const qb = {k: 'quarry', x: qy.x, y: qy.y, town: h.town, settlementId: t.id, cd: 0, staff: 8, present: 8};
    let qc = true, qWork = 0, qWorkAtEdge = 0, qCarry = 0, qPoses = new Set();
    for (let s = 0; s < 40; s += .5) { const sp = workerSpots(qb, s); if (sp.length !== 8) qc = false; for (const p of sp) { if (p.work) { qWork++; qPoses.add(p.work); if (Math.abs(dist(p, q) - (q.r + 16)) < 1.5) qWorkAtEdge++; } if (p.carry) { qCarry++; qPoses.add('carry:' + p.carry); } } }
    o.quarrymenAtOutcrop = qc && qWork > 0 && qWorkAtEdge === qWork && qCarry > 0 && [...qPoses].sort().join() === 'carry:stone,pick';
    o._quarry = {qWork, qWorkAtEdge, qCarry, poses: [...qPoses].join()};
    // drawn = present, for every crew size, at the yard and out at the trees alike
    let eq = true; S.trees = [at(150, 1), at(300, 2), at(450, 3)];
    for (const k of ['woodcutter', 'quarry']) for (let n = 0; n <= C.JOBS[k]; n++) { const b = {k, x: k === 'quarry' ? qy.x : yard.x, y: k === 'quarry' ? qy.y : yard.y, town: h.town, settlementId: t.id, cd: 0, staff: n, present: n}; for (const s of [0, 3.3, 17, 31, 39]) if (workerSpots(b, s).length !== n) eq = false; }
    S.trees = trees0;
    o.drawnWorkersEqualPresent = eq;
    // each workplace kind has its work pose in the 2D table
    o.posesCoverEveryJob = Object.keys(C.JOBS).every(k => typeof WORK_POSE2[k] === 'string' && WORK_POSE2[k].length > 0) && WORK_POSE2.woodcutter === 'axe' && WORK_POSE2.quarry === 'pick' && WORK_POSE2.farm === 'hoe' && WORK_POSE2.carpenter === 'saw';
    o._poses2 = JSON.stringify(WORK_POSE2); o._jobs = Object.keys(C.JOBS).join();
    return o;
  }));
  // the 3D table (inside the render closure, read from the source) matches the 2D one, and both views know every pose
  {
    const r3 = fs.readFileSync(path.join(root, 'src/render3d.js'), 'utf8'), v2 = fs.readFileSync(path.join(root, 'src/view2d.js'), 'utf8');
    const m = /const WORK_POSE=(\{[^}]*\})/.exec(r3); let p3 = null; try { p3 = m && Function('return ' + m[1])(); } catch (e) { p3 = null; }
    const p2 = JSON.parse(out._poses2 || '{}'), jobs = (out._jobs || '').split(',');
    out.workPose3dMatches2d = !!p3 && JSON.stringify(Object.entries(p3).sort()) === JSON.stringify(Object.entries(p2).sort()) && jobs.every(k => p3[k]);
    const poses = [...new Set(Object.values(p2))].filter(p => p !== 'hammer'); // hammer is each view's default branch
    out.everyPoseAnimated = poses.length >= 7 && poses.every(p => r3.includes("P==='" + p + "'") && v2.includes("pose==='" + p + "'"));
    out._poses3 = p3 ? JSON.stringify(p3) : 'not found';
  }
  // the 2D fallback draws each kind's tool in real frames (the sim frozen behind a menu so the crew stays put)
  Object.assign(out, await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    save.firstDay = 1; start('human', 3, false); closeMenu(); skipFilm(); const S = __col.S, h = S.you, t = S.towns[h.town]; S.monsters = [];
    const poses = []; const w0 = workTool2d; workTool2d = function (p, hp, pose) { poses.push(pose); return w0.apply(this, arguments); };
    const keep = S.builds.slice(), got = {}, q = S.quarries.slice().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    for (const k of Object.keys(C.JOBS)) {
      S.builds.length = 0; const x = k === 'quarry' ? q.x + q.r + 160 : h.x + 90, y = k === 'quarry' ? q.y : h.y;
      if (k === 'quarry') { h.x = x - 60; h.y = y; S.cam.x = h.x; S.cam.y = h.y; }
      S.builds.push({k, x, y, town: h.town, settlementId: t.id, cd: 0, staff: C.JOBS[k], present: C.JOBS[k]});
      poses.length = 0; openMenu({title: 'test', items: [{label: 'x', act: () => {}}]}); const t0 = performance.now(); await wait(120);
      while (!poses.length && performance.now() - t0 < 3000) await wait(40); await wait(80); closeMenu();
      got[k] = [...new Set(poses)].sort().join('+');
    }
    workTool2d = w0; S.builds.length = 0; S.builds.push(...keep);
    const ok = Object.keys(C.JOBS).every(k => (got[k] || '').split('+').includes(WORK_POSE2[k]));
    return {toolsDrawnIn2D: ok, _tools2d: got};
  }));
  // ---- 4 · "House" in menus; the villa's marker above its roof
  Object.assign(out, await page.evaluate(() => {
    const o = {}; save.firstDay = 1; start('human', 3, false); closeMenu(); const S = __col.S; S.headless = true; const h = S.you, t = S.towns[h.town];
    h.gold = 999; giveStock(t, 'wood', 500); giveStock(t, 'stone', 500);
    openBuild('Housing'); const hl = (menu.items.find(i => /^House –/.test(i.label)) || {}).label; closeMenu();
    S.headless = false; const said = []; const t0 = toast; toast = s => { said.push(s); return t0(s); };
    startPlacing(h, 'house'); const ctx = humanCtx(h); cancelPlacing(h, true); startPlacing(h, 'outpost'); const ctxO = humanCtx(h); cancelPlacing(h, true);
    toast = t0; S.headless = true;
    o.houseNamedHouse = bName({k: 'house'}) === 'House' && !!hl && /^House: /.test(said[0] || '') && ctx.X.l === 'Place House' && /choose House \(/.test(tutGoal('house').hint) && bName({k: 'outpost'}) === 'Outpost' && ctxO.X.l === 'Place Outpost';
    o._names = [hl, said[0], ctx.X.l, ctxO.X.l].join(' | ');
    // drawHouse with recording stubs (B and XC/XD centre on z; RF is the cone roof): the town-colour box floats clear above
    // every part of the house under it, and the villa's sits over its roof
    const COL = '#123457', top = {}, mark = {};
    for (const L of [1, 2, 3]) {
      const parts = []; const XC0 = XC, XD0 = XD;
      XC = (x, y, z, r, hh) => parts.push({x, y, top: z + hh / 2, r}); XD = (x, y, z, r, hh) => parts.push({x, y, top: z + hh, r});
      const B = (x, y, z, w, hh, d, col) => (col === COL ? (mark[L] = {x, y, bottom: z - hh / 2}) : parts.push({x, y, top: z + hh / 2, hw: w / 2, hd: d / 2}));
      const RF = (x, y, z, r, hh) => parts.push({x, y, top: z + hh / 2, r, roof: 1});
      try { drawHouse({k: 'house', x: 0, y: 0, lvl: L, occ: 2, food: 30, water: 30, furn: 10}, 0, B, RF, COL); } finally { XC = XC0; XD = XD0; }
      const m = mark[L], under = m ? parts.filter(p => (p.r != null ? Math.hypot(m.x - p.x, m.y - p.y) <= p.r : Math.abs(m.x - p.x) <= p.hw && Math.abs(m.y - p.y) <= p.hd)) : [];
      top[L] = under.length ? Math.max(...under.map(p => p.top)) : null;
      if (m) m.overRoof = under.some(p => p.roof);
    }
    o.villaMarkerAboveRoof = !!mark[3] && top[3] != null && mark[3].bottom > top[3] && mark[3].overRoof;
    o.houseMarkersAboveRoofs = [1, 2].every(L => mark[L] && top[L] != null && mark[L].bottom > top[L]);
    o._marker = JSON.stringify({top, mark});
    return o;
  }));
  // ---- 5 · the Quarry is not greyed out away from an outcrop; the spot is refused there; the overlay greens its edge
  Object.assign(out, await page.evaluate(() => {
    const o = {}; save.firstDay = 1; start('human', 3, false); closeMenu(); const S = __col.S; S.headless = true; const h = S.you, t = S.towns[h.town]; S.monsters = [];
    h.gold = 999; for (const r of ['wood', 'stone', 'food']) giveStock(t, r, 1000);
    const far = {x: t.x + 250, y: t.y}; h.x = far.x; h.y = far.y; const why = canBuild(h, 'quarry');
    openBuild('Industry'); const qi = menu.items.find(i => /^Quarry/.test(i.label)); closeMenu();
    const g0 = h.gold; startPlacing(h, 'quarry'); const ctxWhy = humanCtx(h).X.why; humanAct(h, 'X');
    o.quarryNotGreyedAwayFromOutcrop = /outcrop/.test(why || '') && !!qi && !qi.why && ctxWhy === why && !h.job && h.placing === 'quarry' && h.gold === g0;
    let cells = []; for (let i = 0; i < 30; i++) cells = placeCells(h, 'quarry');
    const near = c => S.quarries.some(q => Math.hypot(c.x - q.x, c.y - q.y) < q.r + 200);
    o.quarryOverlayGreenAtOutcrop = cells.some(c => c.ok) && cells.filter(c => c.ok).every(c => !canBuildAt(h, 'quarry', c.x, c.y)) && cells.filter(c => !c.ok).every(c => !!canBuildAt(h, 'quarry', c.x, c.y));
    o._quarryCells = cells.length + ' cells, ' + cells.filter(c => c.ok).length + ' green, near an outcrop: ' + cells.filter(near).length;
    cancelPlacing(h, true);
    // a reason that holds anywhere still greys it: wood
    for (const u of linked(t)) u.wood = 0; openBuild('Industry'); const qw = menu.items.find(i => /^Quarry/.test(i.label)); closeMenu();
    o.quarryGreyedWithoutWood = !!qw && /^Need \d+ more wood/.test(qw.why || '');
    return o;
  }));
  // ---- 6 · the placement overlay tests at most 60 cells a frame, in turn, and ends up right everywhere
  Object.assign(out, await page.evaluate(() => {
    const o = {}; save.firstDay = 1; start('human', 3, false); closeMenu(); const S = __col.S; S.headless = true; const h = S.you, t = S.towns[h.town]; S.monsters = [];
    h.gold = 999; for (const r of ['wood', 'stone', 'food']) giveStock(t, r, 1000);
    // a grown town: several hundred cells
    t.r += 500; h.x = t.x; h.y = t.y; startPlacing(h, 'farm');
    let calls = 0; const c0 = canBuildAt; canBuildAt = function () { calls++; return c0.apply(this, arguments); };
    const per = []; let cells = [], first = null;
    for (let i = 0; i < 40; i++) { calls = 0; cells = placeCells(h, 'farm'); per.push(calls); if (!first) first = cells.slice(); }
    canBuildAt = c0;
    const total = placeGrid ? placeGrid.cells.length : 0;
    o.overlayAtMost60PerFrame = total > 120 && per.every(n => n <= 60) && first.length <= 60 && first.every(c => typeof c.ok === 'boolean');
    o.overlayCoversAllInTurn = cells.length === total && cells.every(c => c.ok === (!canBuildAt(h, 'farm', c.x, c.y) || whyNotSpot(canBuildAt(h, 'farm', c.x, c.y))));
    o._overlay = {total, perCall: [...new Set(per)].join(), firstShown: first.length};
    // the town grows: the grid is laid again to its new edge; another kind: laid again too
    const R0 = Math.min(1800, ringR(t)), far0 = Math.max(...placeGrid.cells.map(c => Math.hypot(c.x - t.x, c.y - t.y)));
    t.r += 200; placeCells(h, 'farm'); const far1 = Math.max(...placeGrid.cells.map(c => Math.hypot(c.x - t.x, c.y - t.y)));
    o.overlayRelaidWhenTownGrows = Math.min(1800, ringR(t)) > R0 + 40 && far1 > far0 + 40;
    placeCells(h, 'well'); o.overlayRelaidForOtherKind = placeGrid.k === 'well';
    cancelPlacing(h, true); t.r -= 700;
    return o;
  }));
  // in real frames: the cells tested between two frames (every canBuildAt away from the ghost's own spot), in the 2D view
  // (which draws the overlay since 96c165e) and, when Three.js loads, in the 3D view
  const perFrame = async (pg, tag) => pg.evaluate(async tag => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if (tag === '3D' && !window.THREE) return {['_overlayFrames' + tag]: 'Three.js did not load; not measured'};
    save.firstDay = 1; start('human', 3, false); closeMenu(); skipFilm(); const S = __col.S, h = S.you, t = S.towns[h.town]; S.monsters = []; h.gold = 999; t.r += 500;
    let frame = 0, live = true; const tickF = () => { frame++; if (live) requestAnimationFrame(tickF); }; requestAnimationFrame(tickF);
    const per = {}; const c0 = canBuildAt; canBuildAt = function (hh, k, x, y) { const g = placeSpot(h); if (Math.hypot(x - g.x, y - g.y) > 1) per[frame] = (per[frame] || 0) + 1; return c0.apply(this, arguments); };
    startPlacing(h, 'farm'); const t0 = performance.now(), sum = () => Object.values(per).reduce((a, b) => a + b, 0), grid = () => (placeGrid ? placeGrid.cells.length : 1e9);
    await wait(1200); while ((tag === '3D' ? Object.keys(per).length < 3 : sum() < grid()) && performance.now() - t0 < 8000) await wait(100); canBuildAt = c0; live = false; const total = placeGrid ? placeGrid.cells.length : 0; cancelPlacing(h, true); t.r -= 500;
    const counts = Object.values(per);
    // (the 3D view renders slowly in a headless browser, so there it is the cap that is checked, not the full sweep)
    return {['overlayAtMost60PerFrame' + tag]: counts.length > 1 && Math.max(...counts) <= 60 && (tag === '3D' || counts.reduce((a, b) => a + b, 0) >= total), ['_overlayFrames' + tag]: 'frames ' + counts.length + ', max cells tested in a frame ' + Math.max(0, ...counts) + ', grid ' + total + ', G3 ' + G3.active};
  }, tag);
  Object.assign(out, await perFrame(page, '2D'));
  if (page3d) Object.assign(out, await perFrame(page3d, '3D'));
  // ---- 7 · first-day hints name the right control; placing says tap Place on touch; the cards-off line; the premise
  Object.assign(out, await page.evaluate(() => {
    const o = {}; const d0 = device;
    save.firstDay = 0; save.noFly = 1; start('human', 3, true); closeMenu(); const S = __col.S; S.headless = true; S.t = OPENING.len + 2; const h = S.you, t = S.towns[h.town]; S.monsters = [];
    const H = {}; for (const d of ['keys', 'pad', 'touch']) { device = d; H[d] = {look: tutGoal('look').hint, lookN: tutGoal('look').name, ov: tutGoal('overseer').hint, ovN: tutGoal('overseer').name}; }
    o.lookHintPerDevice = /Press U/.test(H.keys.look) && /press J/.test(H.keys.look) && /Press Back/.test(H.pad.look) && !/Press U|press J/.test(H.pad.look) && /In the Hall, choose Look over the town/.test(H.touch.look) && !/Press U|press J|Press Back/.test(H.touch.look);
    o.overseerHintPerDevice = /press H/.test(H.keys.ov) && /press Y/.test(H.pad.ov) && !/press H/.test(H.pad.ov) && /tap Overseer/.test(H.touch.ov) && !/press [HY]/.test(H.touch.ov);
    // (judged a bug) on a pad you cannot tap: the town view looks with pad A, but the pad's look hint says "tap your house"
    o.lookHintPadNamesA = !/\btap\b/.test(H.pad.look) && /\bA\b/.test(H.pad.look);
    // (judged a bug) the goal names in the journal still name keyboard keys on touch and pad: "(U)", "(U, then H)"
    o.goalNamesFollowDevice = ['pad', 'touch'].every(d => !/\(U\)|\(U, then H\)/.test(H[d].lookN + ' ' + H[d].ovN));
    o._hints = H;
    // the controls the touch hints name exist: the Hall's Look over the town, the town view's Overseer button
    device = 'touch'; h.x = t.x; h.y = t.y; openTown(t, 'Hall'); const lk = menu && menu.items.find(i => /^Look over the town/.test(i.label)); if (lk) lk.act(); const tv = !!townView; closeMenu();
    const yb = townView ? humanCtx(h).Y.l : ''; if (townView) toggleTownView();
    o.touchControlsNamedExist = !!lk && tv && yb === 'Overseer';
    // placing: touch says tap Place (the button reads Place <building>) and Cancel; pad X and B; keys L and K
    S.headless = false; const said = []; const t0 = toast; toast = s => { said.push(s); return t0(s); }; const P = {};
    for (const d of ['touch', 'pad', 'keys']) { device = d; said.length = 0; startPlacing(h, 'well'); P[d] = {msg: said[0] || '', X: humanCtx(h).X.l, B: humanCtx(h).B.l}; cancelPlacing(h, true); }
    toast = t0; S.headless = true; device = d0;
    o.placingSaysTheControl = /tap Place; Cancel stops/.test(P.touch.msg) && /^Place /.test(P.touch.X) && P.touch.B === 'Cancel' && /press X to build; B cancels/.test(P.pad.msg) && /press L to build; K cancels/.test(P.keys.msg);
    o._placing = P;
    // cards off: each chapter opens with one short line, the chapter and its first needed goal, not the story
    const lines = []; const an0 = announce; announce = s => { lines.push(s); return an0(s); };
    save.noFly = 1; save.firstDay = 0; start('human', 8, true); closeMenu(); const S2 = __col.S; S2.headless = false; S2.t = OPENING.len + 2; S2.monsters = []; const h2 = S2.you;
    const step = () => { __col.step(1); if (S2.tut.cardDue) openTutorialCard(); };
    step(); h2.crystals += 1; step();
    for (const id of ['charter', 'house', 'rent', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'look', 'grow', 'overseer', 'carpenter', 'furniture', 'villa', 'harvest']) { S2.tut.open[id] = S2.tut.open[id] || S2.t; S2.tut.done_[id] = S2.t; }
    step(); announce = an0; S2.headless = true;
    const card = lines.filter(s => /^(Morning|Chapter \d)/.test(s));
    o.cardsOffOneLine = card.length === 3 && card[0] === 'Morning. ' + tutGoal('crystal').name + '.' && card[1] === 'Chapter 1: Your town. ' + tutGoal('charter').name + '.' && card[2] === 'Chapter 2: The giant. ' + tutGoal('chain').name + '.' && card.every(s => s.length < 90 && !CHAPTERS.some(c => s.includes(c.story)));
    o._cards = card;
    // cards on: the card keeps the story, and the first one says the match's premise
    save.noFly = 0; save.firstDay = 0; start('human', 8, true); closeMenu(); const S3 = __col.S; S3.headless = false; S3.t = OPENING.len + 2; __col.step(1); openTutorialCard();
    const body = menu ? menu.body || '' : ''; closeMenu(); S3.headless = true; save.noFly = 1;
    o.firstCardSaysPremise = body.includes(CHAPTERS[0].story) && /dusk/.test(CHAPTERS[0].story) && /judge/.test(CHAPTERS[0].story) && /fell it/.test(CHAPTERS[0].story) && /rent buys the kits/.test(CHAPTERS[1].story);
    return o;
  }));
  // on a 360-px phone the cards-off line stays short: far smaller than the story it replaced
  if (phone) Object.assign(out, await phone.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    device = 'touch'; save.firstDay = 0; save.noFly = 1; start('human', 3, true); closeMenu(); skipFilm(); const S = __col.S, h = S.you; S.monsters = []; S.t = Math.max(S.t, OPENING.len + 2);
    await wait(400); feed.length = 0; await wait(80); h.crystals += 1;
    const fe = document.getElementById('feed'), find = () => [...fe.children].find(c => /^Chapter 1: Your town\./.test(c.textContent)); const t0 = performance.now();
    while (!find() && performance.now() - t0 < 5000) await wait(50); await wait(60); const line = find();
    const hLine = line ? line.getBoundingClientRect().height : 0;
    feed.length = 0; toast('Chapter 1: Your town. ' + CHAPTERS[1].story); await wait(150); const hStory = fe.firstElementChild ? fe.firstElementChild.getBoundingClientRect().height : 0;
    const lh = parseFloat(getComputedStyle(fe.firstElementChild || fe).lineHeight) || 16;
    return {cardsOffLineShortOnPhone: hLine > 0 && hLine <= 4 * lh + 8 && hStory > 8 * lh, _phoneLine: Math.round(hLine) + ' px (story ' + Math.round(hStory) + ' px, line ' + lh + ' px, feed ' + Math.round(fe.getBoundingClientRect().width) + ' px wide)'};
  }));
  return out;
}

async function openGame(browser, root, opts = {}) {
  const page = await browser.newPage(opts.phone ? {viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true} : {});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (!opts.three) await page.route('**/three.min.js', r => r.abort());
  else if (process.env.COLOSSUS_THREE) await page.route('**/three.min.js', r => r.fulfill({path: process.env.COLOSSUS_THREE, contentType: 'text/javascript'}));
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.waitForFunction(() => window.__col);
  return {page, errors};
}
async function runAll(browser, root) {
  const a = await openGame(browser, root), b = await openGame(browser, root, {three: true}), c = await openGame(browser, root, {phone: true});
  let r; try { r = await runChecks(root, a.page, b.page, c.page); } finally { await a.page.close(); await b.page.close(); await c.page.close(); }
  return {r, errors: [...a.errors, ...b.errors, ...c.errors]};
}

// the deliberate breaks: file, text to find (exactly once), replacement, and the checks that must then fail
const MUTATIONS = [
  ['src/menus-town.js', 'else if(need)buildTab=buildTabOf(need);', '', ['buildMenuOpensOnGoalTab', 'buildMenuBarracksInGiantChapter']],
  ['src/menus-town.js', "sub:(k===need?'\\u25b8 Your first-day goal \\u00b7 ':'')+sub", 'sub:sub', ['buildMenuOpensOnGoalTab', 'buildMenuBarracksInGiantChapter']],
  ['src/menus-town.js', 'const need=tutActive()&&(tutTracked()||{}).bk;', "const need=tutActive()&&(tutTracked()||{}).bk||'house';", ['buildMenuNoMarkForOtherGoals']],
  ['src/tutorial.js', 'T.done_[g.id]=S.t;T.lastProgress=S.t;tutLogSave();', 'T.done_[g.id]=S.t;T.lastProgress=S.t;', ['dayLogRecordsGoals']],
  ['src/tutorial.js', 'if(S.t-T.lastProgress>(T.maxGap||0)){T.maxGap=S.t-T.lastProgress;T.maxGapAt=g.id}', '', ['dayLogLongestStall']],
  ['src/tutorial.js', 'save.dayLog=L.slice(-5)', 'save.dayLog=L', ['dayLogKeepsFive']],
  ['src/tutorial.js', 'S.tut.done=true;tutLogSave();', 'S.tut.done=true;', ['dayLogMarksFinished']],
  ['src/tutorial.js', 'S.headless&&!S.tut.logHeadless', 'false', ['dayLogQuietHeadless']],
  ['src/menus.js', "...((save.dayLog||[]).length?[{label:'First day log'", "...(0?[{label:'First day log'", ['dayLogInPause']],
  ['src/tutorial.js', 'navigator.clipboard.writeText(txt)', "navigator.clipboard.writeText('')", ['dayLogCopies']],
  ['src/rpg/economy.js', "else if((b.k==='quarry'||b.k==='woodcutter')&&resSpots(b).length){out.push(fetchPos(b,i,n,t))}", '', ['woodcuttersWalkToTrees', 'quarrymenAtOutcrop']],
  ['src/rpg/economy.js', 'return d>70&&d<520', 'return d>0&&d<2000', ['treesWithinReach', 'noTreeInReachWorksAtYard']],
  ['src/rpg/economy.js', "work:b.k==='quarry'?'pick':'axe'", "work:'hammer'", ['woodcuttersWalkToTrees', 'quarrymenAtOutcrop']],
  ['src/rpg/economy.js', 'const n=Math.max(0,(crewOf(b)||0)-(b.out?1:0))', 'const n=Math.max(1,(crewOf(b)||0)-(b.out?1:0))', ['drawnWorkersEqualPresent']],
  ['src/view2d.js', "carpenter:'saw',", '', ['posesCoverEveryJob', 'workPose3dMatches2d', 'toolsDrawnIn2D']],
  ['src/render3d.js', "quarry:'pick',", "quarry:'axe',", ['workPose3dMatches2d']],
  ['src/view2d.js', 'if(pose)workTool2d(p,hp,pose,S.t+i*.37)', '', ['toolsDrawnIn2D']],
  ['src/rpg/economy.js', "b.k==='house'?'House':", '', ['houseNamedHouse']],
  ['src/rpg/economy.js', 'if(L>=3)B(x-8,y,z+62,6,6,6,col);', 'if(L>=3)B(x-8,y,z+38,6,6,6,col);', ['villaMarkerAboveRoof']],
  ['src/menus-town.js', 'why:(w=>whyNotSpot(w)?w:null)(canBuild(h,k,placement))', 'why:(w=>w&&/gold|wood|stone|food|crystal|Finish|Only|room for/.test(w)?w:null)(canBuild(h,k,placement))', ['quarryNotGreyedAwayFromOutcrop']],
  ['src/rpg/labour.js', 'const whyNotSpot=w=>!!w&&/^(Need \\d+ more |Finish your current build|Only town heroes)/.test(w);', 'const whyNotSpot=w=>!!w&&/^(Need \\d+ more |Finish your current build|Only town heroes)|stone/.test(w);', ['quarryNotGreyedAwayFromOutcrop', 'quarryOverlayGreenAtOutcrop']],
  ['src/rpg/labour.js', 'for(let n=0;n<60&&G.cells.length;n++)', 'for(let n=0;n<G.cells.length;n++)', ['overlayAtMost60PerFrame', 'overlayAtMost60PerFrame2D', 'overlayAtMost60PerFrame3D']],
  ['src/rpg/labour.js', '||Math.abs(placeGrid.R-Math.min(1800,ringR(t)))>40', '', ['overlayRelaidWhenTownGrows']],
  ['src/rpg/labour.js', 'return G.cells.filter(q=>q.ok!=null)', 'return G.cells', ['overlayAtMost60PerFrame']],
  ['src/tutorial.js', "device==='touch'?'In the Hall, choose Look over the town'", "device==='touch!'?'In the Hall, choose Look over the town'", ['lookHintPerDevice']],
  ['src/tutorial.js', "device==='touch'?'tap Overseer'", "device==='touch!'?'tap Overseer'", ['overseerHintPerDevice']],
  ['src/rpg/labour.js', "(device==='touch'?'tap Place; Cancel stops.':", "(device==='touch!'?'tap Place; Cancel stops.':", ['placingSaysTheControl']],
  ['src/tutorial.js', "if(!S.headless){const g0=gs.find(g=>!g.side)||gs[0];announce((T.ch?'Chapter '+T.ch+': ':'')+C2.name+(g0?'. '+g0.name+'.':''))}", "if(!S.headless)announce((T.ch?'Chapter '+T.ch+': ':'')+C2.name+'. '+C2.story);", ['cardsOffOneLine', 'cardsOffLineShortOnPhone']],
  ['src/tutorial.js', 'and at dusk it will judge them: fell it, or win its favour, and Ashville wins. ', '', ['firstCardSaysPremise']],
];

function mutatedCopy(file, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colossus-fd2-'));
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(dir, 'index.html'));
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), {recursive: true});
  const f = path.join(dir, file), s = fs.readFileSync(f, 'utf8'), n = s.split(from).length - 1;
  if (n !== 1) throw new Error('mutation text found ' + n + ' times in ' + file + ': ' + from.slice(0, 60));
  fs.writeFileSync(f, s.replace(from, () => to));
  return dir;
}

(async () => {
  const browser = await chromium.launch();
  let failed = false;
  try {
    const {r, errors} = await runAll(browser, ROOT);
    const notes = Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith('_')));
    const bad = Object.entries(r).filter(([k, v]) => !k.startsWith('_') && v !== true).map(([k]) => k);
    console.log('notes:', JSON.stringify(notes));
    const unexpected = bad.filter(k => !KNOWN_BUGS.includes(k)), known = bad.filter(k => KNOWN_BUGS.includes(k));
    console.log((Object.keys(r).length - Object.keys(notes).length - bad.length) + ' passed; failed: ' + (unexpected.join(', ') || 'none') + (known.length ? '; failed, judged bugs (see the comments by each): ' + known.join(', ') : ''));
    if (errors.length) { console.log('page errors:', errors); failed = true; }
    if (bad.length) failed = true;
    if (process.argv.includes('--mutate')) {
      let caught = 0, missed = 0;
      const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
      const shard = ((process.argv.find(a => a.startsWith('--shard=')) || '--shard=0/1').slice(8)).split('/').map(Number);
      for (const [file, from, to, mustFail] of MUTATIONS.filter((m, i) => (!only || only.split('|').some(o => m[1].includes(o) || m[3].some(k => k.includes(o)))) && i % shard[1] === shard[0])) {
        const dir = mutatedCopy(file, from, to);
        let m, me = []; try { const x = await runAll(browser, dir); m = x.r; me = x.errors; } catch (e) { m = {_crash: e.message.slice(0, 120)}; }
        fs.rmSync(dir, {recursive: true, force: true});
        const nowBad = Object.entries(m).filter(([k, v]) => !k.startsWith('_') && v !== true && !bad.includes(k)).map(([k]) => k);
        const ok = mustFail.filter(k => r[k] === true).every(k => nowBad.includes(k)); // a check not run (no Three.js) or already failing is skipped
        if (ok) caught++; else { missed++; failed = true; }
        console.log((ok ? 'caught ' : 'MISSED ') + file + ' «' + from.slice(0, 50) + '» -> failing: ' + (nowBad.join(', ') || 'none') + (m._crash ? ' crash: ' + m._crash : '') + (me.length ? ' errors: ' + me[0].slice(0, 80) : ''));
      }
      console.log(caught + ' deliberate breaks caught, ' + missed + ' missed');
    }
  } finally { await browser.close(); }
  if (failed) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
