// Colossus: checks for the owner's requests of 2026-12-01 (RULES 26-30, DESIGN-tutorial.md), written from the stated
// intent, not from the code's comments: the first day's town chapter, the overseer helper and the hungry-house line,
// Board quests that pay wood and stone, the build menu's purpose tabs, build times for every building, no house limit for
// the player, and placing a building with a ghost (walk or pan, X builds, B cancels, the green/red overlay, the reach).
// Run: node tests/owner-1201.js            (every check)
//      node tests/owner-1201.js --mutate   (also breaks the code on purpose, once per check group, and confirms the
//                                           matching checks fail; the broken copies live in a temp folder;
//                                           --only=<text>[|<text>...] runs only the breaks whose text or check names match)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const ROOT = path.resolve(__dirname, '..');
// checks a tester judged to find a bug (reported, not weakened); still failures, listed apart in the summary
const KNOWN_BUGS = ['eldersBringGoldAndMaterialsTogether'];

// ---- the checks. Each returns {name: true|false}; a false is a broken rule. Notes go in out._notes.
async function runChecks(page, page3d) {
  const out = {};
  // 1 · the first day (headless rule checks)
  Object.assign(out, await page.evaluate(() => {
    const o = {}, notes = [];
    const day = seed => { save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; S.t = OPENING.len + 2; S.monsters = S.monsters.filter(m => Math.hypot(m.x - S.you.x, m.y - S.you.y) > 900); return S; };
    const secs = s => __col.step(Math.max(1, Math.round(s / C.DT)));
    const TOWN = ['charter', 'roads', 'house', 'taxes', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'look', 'grow', 'overseer', 'carpenter', 'furniture', 'villa'];
    const LAND = ['shrine', 'rest', 'discover', 'map'];
    const GIANT = ['chain', 'climb', 'knee', 'barracks', 'soldier', 'order'];
    let S = day(3), h = S.you; secs(.2);
    const mine = () => S.builds.filter(b => b.town === h.town).length;
    o.morningCrystalFirst = S.tut.ch === 0 && tutGoals().map(g => g.id).join() === 'crystal';
    const g0 = h.gold, b0 = mine();
    h.crystals += 1; secs(.2);
    const openIds = () => tutGoals().map(g => g.id);
    o.townChapterAfterCrystal = S.tut.ch === 1 && CHAPTERS[1].name === 'Your town';
    o.onlyCharterAtFirst = TOWN.filter(id => tutOpen(id)).join() === 'charter';
    o.landGoalsOpenAsSide = LAND.every(id => tutOpen(id) && tutGoal(id).side);
    o.noGiantGoalsInTown = GIANT.every(id => !S.tut.open[id]);
    o.lightOnCharter = (tutTracked() || {}).id === 'charter';
    // one after another: each town goal opens only when the one before is done (forced done here, to walk the order)
    // (since ed4b6ea the Board's wolf job is not in the chain: it opens with the first taxes and runs beside it; checked below)
    const CHAIN = TOWN.filter(id => id !== 'job'); let jobWithTaxes = null;
    let seq = true, harvestWithFarm = false, harvestNeverLight = true, firstBad = '';
    for (let i = 0; i < CHAIN.length; i++) {
      const id = CHAIN[i], next = CHAIN[i + 1];
      if (!tutOpen(id) || (next && S.tut.open[next])) { seq = false; firstBad = firstBad || id; }
      if (S.tut.open.harvest && !S.tut.done_.harvest && (tutTracked() || {}).id === 'harvest') harvestNeverLight = false;
      S.tut.done_[id] = S.t; secs(.2);
      if (id === 'taxes') jobWithTaxes = tutOpen('job') && tutOpen('woodcutter') && !S.tut.done_.job;
      if (id === 'house') { const p = tutSpot(h, 0, 0); S.builds.push({k: 'house', x: p.x, y: p.y, town: h.town, owner: h.id, cd: 0, settlementId: h.town, occ: 0, food: 0, water: 0, lvl: 1}); }
      if (id === 'farm') { harvestWithFarm = !!S.tut.open.harvest && !S.tut.done_.harvest; const p = tutFarmSpot(h); S.builds.push({k: 'farm', x: p.x, y: p.y, town: h.town, owner: h.id, cd: 0, settlementId: h.town}); }
      if (S.tut.ch !== 1) { seq = false; firstBad = firstBad || id + '(chapter ended early)'; break; }
    }
    o.townGoalsOneAfterAnother = seq; if (!seq) notes.push('sequence broke at ' + firstBad);
    o.jobOpensWithTaxesBesideChain = jobWithTaxes === true;
    if (!S.tut.done_.job) { S.tut.open.job = S.tut.open.job || S.t; S.tut.done_.job = S.t; secs(.2); }
    o.harvestAppearsWithFarm = harvestWithFarm;
    o.harvestNeverHoldsLight = harvestNeverLight;
    o.harvestIsTracked = S.tut.ch === 1 && tutOpen('harvest'); // all other town goals done, harvest still needed
    o.noFreeGoldOrBuildings = h.gold === g0 && mine() === b0 + 2; // + the house and farm this check placed
    // land goals optional: with every town goal done and no land goal done, the giant chapter opens
    S.tut.done_.harvest = S.t; secs(.2);
    o.landGoalsNeverGate = S.tut.ch === 2 && LAND.every(id => !S.tut.done_[id]);
    o.giantGoalsInChapter2 = tutOpen('chain') && tutOpen('barracks') && !!tutGoal('barracks').side && tutGoal('chain').ch === 2;
    // barracks, soldier, order optional: the knee ends the day without them
    S.tut.done_.chain = S.t; secs(.2); S.tut.done_.climb = S.t; secs(.2); S.tut.done_.knee = S.t; secs(.2);
    o.barracksOptional = !tutActive() && !S.tut.done_.barracks;
    // the town chapter is required until 10:00 of the match (C.TUT_TOWN_EXIT, intent changed 2026-12-01 on 252e9d8): with
    // every town goal but one done, chapter 1 stays open up to then; at 10:00 the giant chapter opens and the town goals
    // left stay in the journal as optional ones
    S = day(4); h = S.you; secs(.2); h.crystals += 1; secs(.2);
    for (const id of TOWN.concat('harvest', LAND)) if (id !== 'villa') { S.tut.open[id] = S.tut.open[id] || S.t; S.tut.done_[id] = S.t; }
    secs(.5); const stillTown = S.tut.ch === 1;
    // waves, world events and the wealth raid on your town stay off while chapter 1 runs (here 6:00 to 9:50, past the old
    // 8:00 hold), and the chains stay closed; at 10:00 they come back
    let fired = 0; const we0 = worldEvent; worldEvent = function () { fired++; return we0.apply(this, arguments); };
    const raids = []; const sr0 = startRaid; startRaid = function (tt) { if (tt && tt.i === h.town) raids.push(Math.round(S.t)); return sr0.apply(this, arguments); };
    S.t = 360; S.towns[h.town].houses = 4; secs(230);
    o.townChapterRequired = stillTown && S.tut.ch === 1 && S.t < C.TUT_TOWN_EXIT && C.TUT_TOWN_EXIT === 600;
    o.wavesOffInTownChapter = S.tut.ch === 1 && (S.waves || []).every(w => w.n === 0);
    o.worldEventsOffInTownChapter = fired === 0;
    o.noWealthRaidInTownChapter = S.tut.ch === 1 && raids.length === 0;
    S.humans.find(x => x !== h).horn = 1; o.chainsShutBefore1200 = S.tut.ch === 1 && !chainsOpen();
    secs(15);
    o.giantChapterAt10 = S.tut.ch === 2 && Math.abs((S.tut.exitT || 0) - C.TUT_TOWN_EXIT) < 1 && tutOpen('chain') && tutOpen('barracks');
    save.qOpen = 1; const jOpen = tutJournal(h); save.qOpen = 0;
    o.leftTownGoalsStayOptional = tutOpen('villa') && (tutTracked() || {}).id === 'chain' && /class="jg old" data-goal="villa"/.test(jOpen);
    o.chainsOpenInGiantChapter = chainsOpen();
    secs(60);
    o.wavesAndRaidsAfterTownChapter = ((S.waves || []).some(w => w.n > 0) || nightLock()) && raids.length > 0 && raids[0] >= C.TUT_TOWN_EXIT;
    worldEvent = we0; startRaid = sr0;
    // the old tail of the rule: in chapter 1 the chains would also open at 1200 s
    S.tut.ch = 1; S.t = 1300; o.chainsOpenAfter1200 = chainsOpen(); S.tut.ch = 2;
    // the giant chapter opens at 10:00 even with most of the town undone; a goal finished after that still counts
    S = day(8); h = S.you; secs(.2); h.crystals += 1; secs(.2); S.t = 595; secs(1); const before10 = S.tut.ch === 1; secs(5);
    const at10 = S.tut.ch === 2 && tutOpen('charter'); takeQuest(h, 'charter'); secs(.2);
    o.giantChapterAt10Regardless = before10 && at10 && !!S.tut.done_.charter && S.tut.ch === 2;
    // a building goal short of wood or stone says what it lacks (journal, collapsed and open); after 3 minutes stuck the
    // elders bring exactly that into the store, once a chapter (tutMatNeed, T.lentMat)
    S = day(7); h = S.you; let tw = S.towns[h.town]; secs(.2); h.crystals += 1; secs(.2);
    for (const id of ['charter', 'roads', 'house', 'taxes', 'job']) S.tut.done_[id] = S.t;
    S.builds.push({k: 'house', x: tw.x + tw.r + 170, y: tw.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: tw.id, occ: 1, food: 30, water: 30, lvl: 1}); secs(.2);
    const setStock = (k, n) => { for (const u of linked(tw)) u[k] = 0; tw[k] = n; };
    const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const matNeed = C.RES_COST.woodcutter.stone; setStock('stone', matNeed - 10); h.gold = 999;
    save.qOpen = 0; const jc = strip(tutJournal(h)); save.qOpen = 1; const jo = strip(tutJournal(h)); save.qOpen = 0;
    setStock('stone', matNeed); const jEnough = strip(tutJournal(h));
    o.journalShowsMaterialNeed = (tutTracked() || {}).id === 'woodcutter' && /Build a woodcutter \(need 10 stone\)/.test(jc) && /Build a woodcutter \(need 10 stone\)/.test(jo) && !/\(need/.test(jEnough);
    o._journalNeed = jc;
    setStock('stone', matNeed - 10); S.tut.lastProgress = S.t; S.t += 170; secs(.1); const matEarly = stockOf(tw, 'stone') === matNeed - 10;
    S.t += 15; secs(.1); const matBrought = stockOf(tw, 'stone') === matNeed && (S.tut.lentMat || {})[1] && S.tut.lentMat[1].stone === 10;
    // (a second 3-minute stall, still before 10:00 so the woodcutter is still the town chapter's goal)
    setStock('stone', 0); S.tut.lastProgress = S.t; S.t += 200; secs(.1); const matOnce = S.tut.ch === 1 && S.t < C.TUT_TOWN_EXIT && (tutTracked() || {}).id === 'woodcutter' && stockOf(tw, 'stone') === 0;
    o.eldersBringMaterials = matEarly && matBrought;
    o.eldersBringMaterialsOnce = matOnce;
    o._eldersMat = {matEarly, matBrought, matOnce, lentMat: JSON.stringify(S.tut.lentMat || {})};
    // nothing is brought for a building that already stands, nor when nothing is missing
    S = day(9); h = S.you; tw = S.towns[h.town]; secs(.2); h.crystals += 1; secs(.2);
    for (const id of ['charter', 'roads', 'house', 'taxes', 'job']) S.tut.done_[id] = S.t;
    S.builds.push({k: 'house', x: tw.x + tw.r + 170, y: tw.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: tw.id, occ: 1, food: 30, water: 30, lvl: 1});
    S.builds.push({k: 'woodcutter', x: tw.x - 300, y: tw.y, town: h.town, owner: h.id, cd: 0, settlementId: tw.id, staff: 0, present: 0}); secs(.2);
    setStock('stone', 0); h.gold = 999; const jBuilt = strip(tutJournal(h)); S.tut.lastProgress = S.t; S.t += 200; secs(.1);
    o.noMaterialsForStandingBuilding = !/\(need/.test(jBuilt) && stockOf(tw, 'stone') === 0 && !(S.tut.lentMat || {})[1];
    // (judged a bug) stuck for both gold and stone: after 3 minutes both helps should come; the materials reset the
    // count, so the gold comes only 3 minutes later
    S = day(10); h = S.you; tw = S.towns[h.town]; secs(.2); h.crystals += 1; secs(.2);
    for (const id of ['charter', 'roads', 'house', 'taxes', 'job']) S.tut.done_[id] = S.t;
    S.builds.push({k: 'house', x: tw.x + tw.r + 170, y: tw.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: tw.id, occ: 1, food: 30, water: 30, lvl: 1}); secs(.2);
    setStock('stone', 0); h.gold = tw.gold = 0; S.tut.lastProgress = S.t; S.t += 185; secs(.1);
    o.eldersBringGoldAndMaterialsTogether = stockOf(tw, 'stone') === matNeed && h.gold === C.COST.woodcutter;
    o._eldersBoth = {stone: stockOf(tw, 'stone'), gold: h.gold, lent: JSON.stringify(S.tut.lent), lentMat: JSON.stringify(S.tut.lentMat || {})};
    // the stuck loan: 3 minutes without progress lends the gap to the cheapest open building goal, once a chapter
    S = day(5); h = S.you; secs(.2); h.crystals += 1; secs(.2); S.tut.done_.charter = S.t; S.tut.done_.roads = S.t; S.tut.done_.house = S.t; secs(.2);
    h.gold = S.towns[h.town].gold = 0; S.tut.lastProgress = S.t; S.t += 170; secs(.1); const early = h.gold === 0;
    S.t += 20; secs(.1); const want = Math.min(...tutGoals().filter(g => g.cost).map(g => g.cost()));
    o.stuckLoanAfter3Min = early && h.gold === want && want === C.COST.taxoffice;
    h.gold = 0; S.t += 400; secs(.1); o.stuckLoanOnce = h.gold === 0;
    // goal checks end in something visible
    S = day(6); h = S.you; secs(.2); h.crystals += 1; secs(.2); S.tut.done_.charter = S.t; S.tut.done_.roads = S.t; secs(.2);
    const t = S.towns[h.town];
    const house = {k: 'house', x: t.x + t.r + 170, y: t.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 0, food: 0, water: 0, lvl: 1};
    S.builds.push(house); house.occ = 0; secs(.1); const emptyHouseNotDone = !S.tut.done_.house;
    house.occ = 1; secs(.1); o.houseGoalNeedsSettlers = emptyHouseNotDone && !!S.tut.done_.house;
    const wc = {k: 'woodcutter', x: house.x - 260, y: house.y, town: h.town, owner: h.id, cd: 0, settlementId: t.id};
    S.tut.done_.taxes = S.t; S.tut.done_.job = S.t; secs(.2);
    S.builds.push(wc); wc.staff = 0; wc.present = 0; __col.step(1); wc.present = 0; wc.staff = 0; __col.step(1); const wcNo = !S.tut.done_.woodcutter;
    for (let i = 0; i < 4; i++) { wc.present = 1; wc.staff = 1; __col.step(1); } o.woodcutterNeedsWorker = wcNo && !!S.tut.done_.woodcutter;
    o._notes = notes;
    return o;
  }));
  // 1 · the look and overseer goals, and 2 · the overseer helper, with real keys
  Object.assign(out, await page.evaluate(async () => {
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    save.firstDay = 0; save.noFly = 1; start('human', 7, true); closeMenu(); skipFilm(); const S = __col.S, h = S.you; S.t = Math.max(S.t, OPENING.len + 2);
    S.monsters = []; const t = S.towns[h.town];
    const house = {k: 'house', x: t.x + t.r + 170, y: t.y + 40, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 2, food: 0, water: 0, lvl: 1, hungry: 10};
    S.builds.push(house);
    for (const id of ['crystal', 'charter', 'roads', 'house', 'taxes', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar']) { S.tut.open[id] = S.t; S.tut.done_[id] = S.t; }
    S.tut.ch = 1; await wait(200);
    o.lookGoalOpen = tutOpen('look');
    const key = async c => { window.dispatchEvent(new KeyboardEvent('keydown', {code: c})); window.dispatchEvent(new KeyboardEvent('keyup', {code: c})); await wait(120); };
    await key('KeyU'); o.uOpensTownView = !!townView;
    townView.x = house.x; townView.y = house.y; await key('KeyJ');
    const body = menu ? menu.body || '' : '';
    o.hungryLineInHousePanel = /Hungry/.test(body) && new RegExp('a settler leaves in ' + (C.HUNGER_LEAVE - 10) + ' s').test(body);
    closeMenu(); await wait(300);
    o.lookGoalDoneByTap = !!S.tut.done_.look;
    house.food = 30; inspectAt(house); o.noHungryLineWhenFed = !!menu && !/Hungry/.test(menu.body || ''); closeMenu(); house.food = 0;
    // the overseer opens with H in the town view
    S.tut.done_.grow = S.t; await wait(300); o.overseerGoalOpen = tutOpen('overseer');
    await key('KeyH'); o.hOpensOverseer = !!menu && /Overseer/.test(menu.title || '');
    o.overseerListsLacks = !!menu && /no water/.test(menu.body || '') && /hungry/.test(menu.body || '');
    closeMenu(); await wait(300); o.overseerGoalDoneByH = !!S.tut.done_.overseer;
    // pad Y opens it too (a stub gamepad with button 3 pressed)
    const pad = {buttons: Array.from({length: 17}, (_, i) => ({pressed: i === 3, value: i === 3 ? 1 : 0})), axes: [0, 0, 0, 0]};
    const gp0 = navigator.getGamepads; navigator.getGamepads = () => [pad]; await wait(150); navigator.getGamepads = () => []; await wait(150); navigator.getGamepads = gp0;
    o.padYOpensOverseer = !!menu && /Overseer/.test(menu.title || '');
    closeMenu(); await key('KeyU'); o.uLeavesTownView = !townView;
    // the pushed warnings are unchanged: silent for one thirsty house, spoken for two; never in the first day's first 480 s
    const said = []; const an0 = announce; announce = s => { said.push(s); return an0(s); };
    S.warned = {}; S.tut.done = true; for (const b of S.builds) if (b.k === 'house' && b.town === h.town) { b.water = 30; b.food = 30; }
    house.water = 0; house.food = 30; overseer(); const one = said.filter(s => /Overseer/.test(s)).length;
    const h2 = {...house, x: house.x + 60, water: 0, food: 30}; S.builds.push(h2); overseer(); const two = said.filter(s => /Overseer/.test(s)).length;
    S.warned = {}; S.tut.done = false; const t0 = S.t; S.t = 300; overseer(); const early = said.filter(s => /Overseer/.test(s)).length; S.t = t0;
    announce = an0; o.pushedWarningsUnchanged = one === 0 && two === 1 && early === 1;
    return o;
  }));
  // 3 · Board quests pay half as gold, a quarter each as wood and stone at the bazaar's buying price, plus 25 of the scarcer
  Object.assign(out, await page.evaluate(() => {
    const o = {}; const S = __col.newGame('human', 9); const h = S.you, t = firstTown(h.town); S.tut = null;
    const st = k => stockOf(t, k);
    takeQuest(h, 'charter');
    const g0 = h.gold, w0 = st('wood'), s0 = st('stone'), sc = scarcer(t);
    S.builds.push({k: 'house', x: t.x + t.r + 170, y: t.y, town: h.town, owner: h.id, cd: 0, settlementId: t.id, occ: 0, food: 0, water: 0, lvl: 1});
    stepQuests();
    const old = 30, wPer = C.BUY.wood / C.BUY_N, sPer = C.BUY.stone / C.BUY_N;
    const wantG = Math.round(old / 2), wantW = Math.round(old / 4 / wPer) + (sc === 'wood' ? 25 : 0), wantS = Math.round(old / 4 / sPer) + (sc === 'stone' ? 25 : 0);
    o.questStepPaysHalfGold = h.gold - g0 === wantG;
    o.questStepPaysWoodAndStone = Math.round(st('wood') - w0) === wantW && Math.round(st('stone') - s0) === wantS;
    o._quest = {gold: h.gold - g0, wood: Math.round(st('wood') - w0), stone: Math.round(st('stone') - s0), want: [wantG, wantW, wantS], scarcer: sc};
    // the last step: the full reward split the same way, without the 25
    const q = h.quests.find(x => x.id === 'charter'); q.i = QUESTS.charter.steps.length - 1; t.lvl = 2;
    const g1 = h.gold, w1 = st('wood'), s1 = st('stone'); stepQuests();
    const R = QUESTS.charter.reward;
    o.questRewardSplit = q.done && h.gold - g1 === Math.round(R / 2) && Math.round(st('wood') - w1) === Math.round(R / 4 / wPer) && Math.round(st('stone') - s1) === Math.round(R / 4 / sPer);
    return o;
  }));
  // 4 · the build menu's purpose tabs; tutorial hints name the tab
  Object.assign(out, await page.evaluate(() => {
    const o = {}; save.firstDay = 1; start('human', 3, false); closeMenu(); const S = __col.S; S.headless = true; const h = S.you; h.gold = 999;
    openBuild(); const tabs = menu.items.filter(i => i.tab).map(i => i.label); closeMenu();
    o.buildTabsInOrder = tabs.join('|') === 'Housing|Food|Water and safety|Industry|Military|Expansion';
    const where = {}; for (const tab of tabs) { openBuild(tab); for (const it of menu.items) if (!it.tab && / – /.test(it.label)) (where[it.label.split(' – ')[0]] = where[it.label.split(' – ')[0]] || []).push(tab); closeMenu(); }
    const want = {'Housing zone': 'Housing', 'Tax collector': 'Housing', Farm: 'Food', Granary: 'Food', Bazaar: 'Food', Well: 'Water and safety', 'Fire station': 'Water and safety', Woodcutter: 'Industry', Quarry: 'Industry', Carpenter: 'Industry', Watchtower: 'Military', Barracks: 'Military', 'Found an outpost': 'Expansion'};
    o.buildingsInPurposeTabs = Object.entries(want).every(([n, tab]) => (where[n] || []).join() === tab);
    o.everyBuildingInOneTab = Object.values(where).every(v => v.length === 1) && Object.keys(want).every(n => where[n]);
    o._tabs = where;
    const goals = ['house', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'carpenter', 'barracks'], kOf = {bazaar: 'market'};
    const bad = goals.filter(id => { const g = tutGoal(id), k = kOf[id] || id, tab = (BUILD_TABS.find(([, ks]) => ks.includes(k)) || ['(no tab)'])[0]; return !g.hint.includes(tab); });
    o.tutorialHintsNameTab = bad.length === 0; o._hintsWithoutTab = bad;
    return o;
  }));
  // 5 · build times, 6 · no house limit, 7 · placement (headless parts)
  Object.assign(out, await page.evaluate(() => {
    const o = {}, notes = []; save.firstDay = 1; start('human', 3, false); closeMenu(); const S = __col.S; S.headless = true; const h = S.you, t = S.towns[h.town];
    S.monsters = []; const secs = s => __col.step(Math.max(1, Math.round(s / C.DT)));
    const rich = () => { h.gold = 5000; for (const r of ['wood', 'stone', 'food']) giveStock(t, r, 2000); };
    const spot = (k, avoid) => { for (let d = 120; d < 1600; d += 40) for (let a = 0; a < 6.28; a += .25) { const x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < 120) continue; if (!canBuildAt(h, k, x, y)) return {x, y}; } return null; };
    // 5 · every building takes time to go up
    const kinds = ['house', 'taxoffice', 'farm', 'market', 'well', 'woodcutter', 'quarry', 'granary', 'carpenter', 'firehouse', 'tower', 'barracks', 'smithy', 'stable'];
    const times = {}, instant = [];
    for (const k of kinds) {
      rich(); const p = spot(k); if (!p) { notes.push('no spot for ' + k); continue; }
      h.x = p.x; h.y = p.y; h.tx = h.ty = null;
      const site = buildSite(k,p), finished = () => S.builds.some(b => b.k === k && b.owner === h.id && b.x === site.x && b.y === site.y);
      if (!build(h, k)) { notes.push('build refused ' + k + ': ' + canBuild(h, k)); continue; }
      secs(.5); if (finished()) instant.push(k);
      let s = .5; while (h.job && s < 40) { secs(.25); s += .25; }
      times[k] = s; if (!finished()) notes.push(k + ' never finished');
    }
    o.noInstantBuildings = !notes.length && instant.length === 0 && Object.keys(times).length === kinds.length && Object.values(times).every(s => s >= 3.5);
    o._buildTimes = times; o._instant = instant;
    // 6 · no limit on houses for the player
    const cap = 3 + 2 * (lv(t) - 1); let built = 0;
    for (let i = 0; i < cap + 3; i++) { rich(); const p = spot('house'); if (!p) break; h.x = p.x; h.y = p.y; if (build(h, 'house')) { secs(8); built++; } }
    const nH = S.builds.filter(b => b.k === 'house' && b.town === h.town).length;
    o.noHouseLimitForPlayer = built === cap + 3 && nH > cap;
    o._houses = {oldCap: cap, built, nH};
    // 7 · choosing in the menu does not build; walking carries the ghost; X builds at the ghost; B cancels
    rich(); let p = spot('well'); h.x = p.x; h.y = p.y; const g0 = h.gold, n0 = S.builds.length;
    openBuild('Water and safety'); const wellItem = menu.items.find(i => /^Well/.test(i.label)); wellItem.act();
    o.chooseDoesNotBuild = h.placing === 'well' && !h.job && h.gold === g0 && S.builds.length === n0 && !menu;
    const to = spot('well', p); h.tx = to.x; h.ty = to.y; secs(6);
    o.walkingKeepsGhost = h.placing === 'well' && Math.hypot(h.x - p.x, h.y - p.y) > 40;
    const ghost = placeSpot(h); humanAct(h, 'X');
    o.xBuildsAtGhost = !!h.job && h.job.k === 'well' && Math.hypot(h.job.x - ghost.x, h.job.y - ghost.y) < 1 && !h.placing;
    secs(6);
    rich(); h.x = t.x + ringR(t) + 400; h.y = t.y; h.tx = h.ty = null; openBuild('Housing'); menu.items.find(i => /^Housing zone/.test(i.label)).act();
    const g1 = h.gold; humanAct(h, 'X'); o.badSpotRefused = !h.job && h.placing === 'house' && h.gold === g1;
    humanAct(h, 'B'); o.bCancels = !h.placing && !h.job && h.gold === g1; toggleTownView();
    // menu items stay enabled when only the spot is wrong (standing outside the build area, far from water and stone)
    rich(); openBuild(); const off = []; for (const [tab] of BUILD_TABS) { openBuild(tab); for (const it of menu.items) if (!it.tab && /gold/.test(it.label) && it.why) off.push(it.label.split(' – ')[0] + ': ' + it.why); } closeMenu();
    o.menuEnabledWhenOnlySpotWrong = off.length === 0; o._disabled = off;
    h.gold = t.gold = 0; openBuild('Housing'); o.menuDisabledWithoutGold = !!menu.items.find(i => /^Tax collector/.test(i.label)).why && !menu.items.find(i => /^Housing zone/.test(i.label)).why; closeMenu(); rich();
    // the overlay: cells inside the settlement, green exactly where it can be built (money aside)
    h.x = t.x; h.y = t.y; startPlacing(h, 'farm'); const cells = placeCells(h, 'farm');
    const inside = cells.every(c => withinLimits(t, c.x, c.y)), both = cells.some(c => c.ok) && cells.some(c => !c.ok);
    const agree = cells.filter((c, i) => i % 7 === 0).every(c => c.ok === !canBuildAt(h, 'farm', c.x, c.y));
    o.overlayCellsInsideSettlement = cells.length > 20 && inside;
    o.overlayGreenWhereBuildable = both && agree;
    // a green cell really builds
    const g = cells.find(c => c.ok); h.x = g.x; h.y = g.y; humanAct(h, 'X'); o.greenCellBuilds = !!h.job && h.job.k === 'farm'; secs(8);
    // the ghost's reach: the well's and the bazaar's service rings, drawn round the ghost
    const rings = []; const rr0 = rangeRing; rangeRing = (x, y, r) => rings.push([x, y, r]);
    const fake = (x, y) => ({x, y});
    startPlacing(h, 'well'); placeOverlay(fake); const wellRing = rings.some(r => r[2] === C.WELL_R && r[0] === h.x);
    rings.length = 0; startPlacing(h, 'market'); placeOverlay(fake); const bazRing = rings.some(r => r[2] === C.BAZAAR_R && r[0] === h.x);
    rangeRing = rr0; cancelPlacing(h, true);
    o.ghostShowsWellReach = wellRing; o.ghostShowsBazaarReach = bazRing;
    o._notes2 = notes;
    return o;
  }));
  // 7 · placement with the real keys: L builds and K cancels on foot; in the town view the ghost is the view's middle,
  // L builds there, pad X too; the overlay is drawn in real frames
  Object.assign(out, await page.evaluate(async () => {
    const o = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    save.firstDay = 1; start('human', 3, false); closeMenu(); skipFilm(); const S = __col.S, h = S.you, t = S.towns[h.town]; S.monsters = [];
    const rich = () => { h.gold = 5000; for (const r of ['wood', 'stone', 'food']) giveStock(t, r, 2000); };
    const spot = (k, avoid) => { for (let d = 150; d < 1600; d += 40) for (let a = 0; a < 6.28; a += .25) { const x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < 150) continue; if (!canBuildAt(h, k, x, y)) return {x, y}; } return null; };
    const key = async c => { window.dispatchEvent(new KeyboardEvent('keydown', {code: c})); await wait(80); window.dispatchEvent(new KeyboardEvent('keyup', {code: c})); await wait(150); };
    rich(); const hall=housingTile(t),end={x:hall.x+2*BUILD_TILE,y:hall.y};startPlacing(h,'road');
    townView.x=hall.x;townView.y=hall.y;confirmPlacing(h);townView.x=end.x;townView.y=end.y;confirmPlacing(h);
    let p=tutHousingSpot(h);h.x=p.x;h.y=p.y;h.tx=h.ty=null;townView.x=p.x;townView.y=p.y;startPlacing(h,'house');
    await key('KeyK'); o.kCancels = !h.placing && !h.job;
    startPlacing(h, 'house'); await key('KeyL'); await key('KeyL');
    o.lBuildsOnFoot = !h.placing && (!!h.order?.zone || !!h.housingQueue?.length || h.job?.k==='house');
    for (let i = 0; i < 100 && !housesOf(t).length; i++) __col.step(30);
    // the town view: pan, L builds in the middle of the view
    rich(); if(!townView)toggleTownView(); p = spot('well', h); townView.x = p.x; townView.y = p.y; startPlacing(h, 'well');
    const builtAt = (k, q) => S.builds.some(b => b.k === k && Math.hypot(b.x - q.x, b.y - q.y) < 33); // the hero builds where he stops, within 32 paces of the ghost
    const walkBuild = (k, q) => { for (let i = 0; i < 120 && !builtAt(k, q); i++) __col.step(30); return builtAt(k, q); };
    await key('KeyL');
    o.townViewLBuildsAtViewMiddle = !h.placing && !!h.order && h.order.k === 'well' && Math.hypot(h.order.x - p.x, h.order.y - p.y) < 1 && walkBuild('well', p);
    rich(); p = buildSite('woodcutter',spot('woodcutter', h)); townView.x = p.x; townView.y = p.y; startPlacing(h, 'woodcutter');
    const pad = {buttons: Array.from({length: 17}, (_, i) => ({pressed: i === 2, value: i === 2 ? 1 : 0})), axes: [0, 0, 0, 0]};
    const gp0 = navigator.getGamepads; navigator.getGamepads = () => [pad]; await wait(150); navigator.getGamepads = () => []; await wait(150); navigator.getGamepads = gp0;
    o.padXBuildsInTownView = !h.placing && !!h.order && h.order.k === 'woodcutter' && walkBuild('woodcutter', p);
    if (townView) toggleTownView();
    return o;
  }));
  // 7 · with Three.js loaded, the ghost, overlay and reach are drawn in real frames (the 2D fallback is checked and reported)
  if (page3d) Object.assign(out, await page3d.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    save.firstDay = 1; start('human', 3, false); closeMenu(); skipFilm(); const S = __col.S, h = S.you; S.monsters = []; h.gold = 999;
    const rings = []; const rr0 = rangeRing; rangeRing = function (x, y, r) { rings.push(r); return rr0.apply(this, arguments); };
    startPlacing(h, 'well'); await wait(600); rangeRing = rr0; cancelPlacing(h, true);
    return {overlayDrawnIn3D: !!window.THREE && rings.includes(C.WELL_R)};
  }));
  Object.assign(out, await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    save.firstDay = 1; start('human', 3, false); closeMenu(); skipFilm(); const S = __col.S, h = S.you; S.monsters = []; h.gold = 999;
    let drawn = 0; const po = placeOverlay; placeOverlay = function () { drawn++; return po.apply(this, arguments); };
    startPlacing(h, 'well'); await wait(600); placeOverlay = po; cancelPlacing(h, true);
    return {overlayDrawnIn2DFallback: drawn > 0};
  }));
  // 6 · foragers can exceed the old age cap, but count unoccupied places and pending builds
  Object.assign(out, await page.evaluate(() => {
    const S = __col.newGame('human', 22), t = S.towns[1]; t.heroHouse = true; t.wood = 1000;
    const folk = S.humans.filter(h => h.town === t.i && isForager(h)), h = folk[0];
    h.gold = 1000;
    for (let i = 0; i < 4; i++) {
      const house = {k: 'house', town: t.i, settlementId: t.id, x: t.x + 70 * i, y: t.y};
      houseInit(house); house.occ = occCap(house); S.builds.push(house);
    }
    t.houses = 4;
    const started = folkBuildHouse(h, t), pending = !needsHousing(t);
    h.job = null; housesOf(t)[0].occ -= 3;
    return {botsPaceHouses: lv(t) === 1 && started && pending && !folkBuildHouse(h, t)};
  }));
  return out;
}

async function openGame(browser, root, three) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (!three) await page.route('**/three.min.js', r => r.abort());
  // with Three.js: from the CDN, or from a local copy named by COLOSSUS_THREE (for machines whose browser cannot reach it)
  else if (process.env.COLOSSUS_THREE) await page.route('**/three.min.js', r => r.fulfill({path: process.env.COLOSSUS_THREE, contentType: 'text/javascript'}));
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.waitForFunction(() => window.__col);
  return {page, errors};
}

// the deliberate breaks: file, text to find (exactly once), replacement, and the checks that must then fail
const MUTATIONS = [
  // (texts updated for later commits: goals carry bk since b8f43ca, the gold loan line has a twin for materials since 252e9d8,
  // the overlay tests cells in turn since dc00f16, the menu greys with whyNotSpot since 1d375d2)
  ['src/tutorial.js', "{id:'woodcutter',bk:'woodcutter',ch:1,appear:tutAfter('taxes')", "{id:'woodcutter',bk:'woodcutter',ch:1,appear:tutAfter('job')", ['townGoalsOneAfterAnother', 'jobOpensWithTaxesBesideChain']],
  ['src/tutorial.js', "{id:'job',ch:1,appear:tutAfter('taxes')", "{id:'job',ch:1,start:true", ['onlyCharterAtFirst']],
  ['src/tutorial.js', "{id:'shrine',ch:1,start:true,side:true", "{id:'shrine',ch:1,start:true", ['landGoalsOpenAsSide', 'landGoalsNeverGate']],
  ['src/tutorial.js', "{id:'barracks',bk:'barracks',ch:2,start:true", "{id:'barracks',bk:'barracks',ch:1,start:true", ['noGiantGoalsInTown']],
  ['src/tutorial.js', "if(T.done_.knee){tutFinish()", "if(T.done_.knee&&T.done_.barracks){tutFinish()", ['barracksOptional']],
  ['src/tutorial.js', "const req=gs.find(g=>", "const req=gs.slice().reverse().find(g=>", ['harvestNeverHoldsLight']],
  ['src/tutorial.js', "{id:'harvest',ch:1,appear:tutAfter('farm')", "{id:'harvest',ch:1,appear:tutAfter('villa')", ['harvestAppearsWithFarm']],
  ['src/tutorial.js', "need:'all',rule:", "need:3,rule:", ['townChapterRequired']],
  ['src/tutorial.js', "S.tut.cardDue=true}", "S.tut.cardDue=true;h.gold+=40}", ['noFreeGoldOrBuildings']],
  ['src/tutorial.js', "if(S.t-T.lastProgress>180&&!T.lent[T.ch])", "if(S.t-T.lastProgress>120&&!T.lent[T.ch])", ['stuckLoanAfter3Min']],
  // the town chapter's 10:00 limit, the goals left over, the materials in the journal and from the elders (252e9d8)
  ['src/tutorial.js', "C.TUT_TOWN_EXIT=600;", "C.TUT_TOWN_EXIT=300;", ['townChapterRequired']],
  ['src/tutorial.js', "if(T.ch===1&&S.t>=C.TUT_TOWN_EXIT&&!T.exitT)", "if(T.ch===1&&S.t>=C.TUT_TOWN_EXIT*2&&!T.exitT)", ['giantChapterAt10', 'giantChapterAt10Regardless', 'wavesAndRaidsAfterTownChapter']],
  ['src/tutorial.js', "return FIRST_DAY.filter(g=>S.tut.open[g.id]&&!S.tut.done_[g.id])}", "return FIRST_DAY.filter(g=>S.tut.open[g.id]&&!S.tut.done_[g.id]&&(g.ch>=S.tut.ch||g.side))}", ['leftTownGoalsStayOptional', 'giantChapterAt10Regardless']],
  ['src/tutorial.js', "return m?'(need '+matTxt(m)+')':''}", "return''}", ['journalShowsMaterialNeed']],
  ['src/tutorial.js', "if(m){const t=firstTown(h.town);for(const k in m)giveStock(t,k,m[k]);", "if(0){const t=firstTown(h.town);for(const k in m)giveStock(t,k,m[k]);", ['eldersBringMaterials']],
  ['src/tutorial.js', "if(S.t-T.lastProgress>180&&!(T.lentMat||{})[T.ch])", "if(S.t-T.lastProgress>180)", ['eldersBringMaterialsOnce']],
  ['src/tutorial.js', "if(S.t-T.lastProgress>180&&!(T.lentMat||{})[T.ch])", "if(S.t-T.lastProgress>120&&!(T.lentMat||{})[T.ch])", ['eldersBringMaterials']],
  ['src/tutorial.js', "m=g&&g.bk&&!tutHas(h,g.bk)?tutMatNeed(h,g.bk):null", "m=g&&g.bk?tutMatNeed(h,g.bk):null", ['noMaterialsForStandingBuilding']],
  // the three fixes of 96c165e
  ['src/folk.js', "&&!(S.you&&i===S.you.town&&tutChapter()<2)", "", ['noWealthRaidInTownChapter']],
  ['src/view2d.js', "try{placeOverlay(proj)}catch(e){}", "", ['overlayDrawnIn2DFallback']],
  ['src/tutorial.js', "get hint(){return tutBuildHint('barracks',", "get hint(){return'Press Build and choose Barracks.'+(", ['tutorialHintsNameTab']],
  ['src/tutorial.js', "return tutHouses(h).some(b=>b.occ>0)", "return tutHouses(h).length>0", ['houseGoalNeedsSettlers']],
  ['src/tutorial.js', "(crewOf(b)||0)>0)}},", "true)}},", ['woodcutterNeedsWorker']],
  ['src/folk.js', "if(tutChapter()<2){W.next", "if(tutChapter()<2&&S.t<480){W.next", ['wavesOffInTownChapter']],
  ['src/rpg/world.js', "if(tutChapter()<2)S.wevT", "if(tutChapter()<2&&S.t<480)S.wevT", ['worldEventsOffInTownChapter']],
  ['src/giant.js', "if(tutChapter()<2&&S.t<1200)return false", "if(tutChapter()<2)return false", ['chainsOpenAfter1200']],
  ['src/giant.js', "if(tutChapter()<2&&S.t<1200)return false", "if(tutChapter()<3&&S.t<1200)return false", ['chainsOpenInGiantChapter']],
  ['src/input.js', "if(townView&&!e.repeat&&e.code==='KeyH'){openOverseer();e.preventDefault();return}", "", ['hOpensOverseer', 'overseerGoalDoneByH']],
  ['src/rpg/economy.js', "if(slot==='Y'){openOverseer();return true}", "", ['padYOpensOverseer']],
  ['src/rpg/economy.js', "if(townView&&S.tut)S.tut.looked=b.k;", "", ['lookGoalDoneByTap']],
  ['src/rpg/economy.js', "+(b.occ&&b.food<=0?row('Hungry'", "+(0?row('Hungry'", ['hungryLineInHousePanel']],
  ['src/rpg/economy.js', "if((a.k!=='water'&&a.k!=='food'||a.n>=2)&&say", "if(say", ['pushedWarningsUnchanged']],
  ['src/rpg/questlog.js', "return{gold:Math.round(v/2),", "return{gold:v,", ['questStepPaysHalfGold', 'questRewardSplit']],
  ['src/rpg/questlog.js', "giveStock(tt,'wood',pay.wood);", "", ['questStepPaysWoodAndStone', 'questRewardSplit']],
  ['src/menus-town.js', "['Water and safety',['well','firehouse']]", "['Water and safety',['firehouse']]", ['buildingsInPurposeTabs', 'everyBuildingInOneTab']],
  ['src/menus-town.js', "['Industry',['woodcutter','quarry','carpenter']],['Military'", "['Military'", ['buildTabsInOrder']],
  ['src/tutorial.js', "'Press Build, open '+buildTabOf(k)+' and choose '", "'Press Build and choose '", ['tutorialHintsNameTab']],
  ['src/town.js', "const buildTime=k=>BUILD_TIME[k]||6;", "const buildTime=k=>BUILD_TIME[k]||0;", ['noInstantBuildings']],
  ['src/humans.js', "  // no limit on houses (owner, 2026-12-01)", "  if(k==='house'){const t=nearestOwn(h.town,h.x,h.y);if(t&&(t.houses||0)>=3+2*(lv(t)-1))return'no room for more houses'}\n  //", ['noHouseLimitForPlayer']],
  ['src/folk.js', "if(!t.heroHouse||!needsHousing(t)||", "if(!t.heroHouse||", ['botsPaceHouses']],
  ['src/menus-town.js', "act:()=>startPlacing(h,k)});", "act:()=>{if(build(h,k))closeMenu()}});", ['chooseDoesNotBuild']],
  ['src/rpg/labour.js', "if(slot==='B'){cancelPlacing(h);return true}", "", ['bCancels']],
  ['src/rpg/labour.js', "if(why){sayTo(h,why);sfx('warn',true);return true}\n  if(build(h,k))", "if(build(h,k))", []],
  ['src/input.js', "if(townView&&!e.repeat&&e.code==='KeyL'){if(S.you&&S.you.placing)confirmPlacing(S.you);else openBuild();", "if(townView&&!e.repeat&&e.code==='KeyL'){openBuild();", ['townViewLBuildsAtViewMiddle']],
  ['src/input.js', "else if(townView&&i===2){if(S.you&&S.you.placing)confirmPlacing(S.you);else openBuild()}", "else if(townView&&i===2){openBuild()}", ['padXBuildsInTownView']],
  ['src/rpg/labour.js', "q.ok=!why||whyNotSpot(why)", "q.ok=true||whyNotSpot(why)", ['overlayGreenWhereBuildable']],
  ['src/rpg/labour.js', "const placeReach=k=>k==='well'?C.WELL_R:", "const placeReach=k=>k==='well'?0:", ['ghostShowsWellReach']],
  ['src/rpg/labour.js', "try{placeOverlay(typeof p3", "try{0&&placeOverlay(typeof p3", ['overlayDrawnIn3D']],
  ['src/menus-town.js', "why:(w=>whyNotSpot(w)?w:null)(canBuild(h,k,placement,k==='house'))", "why:canBuild(h,k,placement)", ['menuEnabledWhenOnlySpotWrong']],
];

function mutatedCopy(file, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colossus-mut-'));
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(dir, 'index.html'));
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), {recursive: true});
  const f = path.join(dir, file), s = fs.readFileSync(f, 'utf8'), n = s.split(from).length - 1;
  if (n !== 1) throw new Error('mutation text found ' + n + ' times in ' + file + ': ' + from.slice(0, 60));
  fs.writeFileSync(f, s.replace(from, to));
  return dir;
}

(async () => {
  const browser = await chromium.launch();
  let failed = false;
  try {
    const {page, errors} = await openGame(browser, ROOT);
    const {page: p3d, errors: e3d} = await openGame(browser, ROOT, true);
    const r = await runChecks(page, p3d); errors.push(...e3d); await p3d.close();
    const notes = Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith('_')));
    const bad = Object.entries(r).filter(([k, v]) => !k.startsWith('_') && v !== true).map(([k]) => k);
    console.log('notes:', JSON.stringify(notes));
    const known = bad.filter(k => KNOWN_BUGS.includes(k)), unexpected = bad.filter(k => !KNOWN_BUGS.includes(k));
    console.log((Object.keys(r).length - Object.keys(notes).length - bad.length) + ' passed; failed: ' + (unexpected.join(', ') || 'none') + (known.length ? '; failed, judged bugs (see the comment by each): ' + known.join(', ') : ''));
    if (errors.length) { console.log('page errors:', errors); failed = true; }
    if (bad.length) failed = true;
    await page.close();
    if (process.argv.includes('--mutate')) {
      let caught = 0;
      const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
      const shard = ((process.argv.find(a => a.startsWith('--shard=')) || '--shard=0/1').slice(8)).split('/').map(Number); // --shard=i/n runs every n-th break
      for (const [file, from, to, mustFail] of MUTATIONS.filter((m, i) => (!only || only.split('|').some(o => m[1].includes(o) || m[3].some(k => k.includes(o)))) && i % shard[1] === shard[0])) {
        const dir = mutatedCopy(file, from, to);
        const {page: mp, errors: me} = await openGame(browser, dir);
        const {page: mp3} = await openGame(browser, dir, true);
        let m; try { m = await runChecks(mp, mp3); } catch (e) { m = {_crash: e.message.slice(0, 120)}; }
        await mp.close(); await mp3.close(); fs.rmSync(dir, {recursive: true, force: true});
        const nowBad = Object.entries(m).filter(([k, v]) => !k.startsWith('_') && v !== true && !bad.includes(k)).map(([k]) => k);
        const ok = !!m._crash || mustFail.every(k => nowBad.includes(k)); // a crash in the checks counts as caught
        if (mustFail.length) { if (ok) caught++; else failed = true; }
        console.log((mustFail.length ? (ok ? 'caught ' : 'MISSED ') : 'no check expected ') + file + ' «' + from.slice(0, 50) + '» -> failing: ' + (nowBad.join(', ') || 'none') + (m._crash ? ' crash: ' + m._crash : '') + (me.length ? ' errors: ' + me[0].slice(0, 80) : ''));
      }
      console.log(caught + ' deliberate breaks caught in this run');
    }
  } finally { await browser.close(); }
  if (failed) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
