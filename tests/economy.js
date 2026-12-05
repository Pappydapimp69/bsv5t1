// Colossus: the town economy (food, wood and stone, villagers at work, materials on buildings, ages) and the quest
// Board with its collapsible tracker. Run: node tests/economy.js
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/three.min.js', r => r.abort());
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForFunction(() => window.__col);
    const r = await page.evaluate(() => {
      const out = {};
      const run = (S, sec) => { const end = S.t + sec; while (S.t < end) __col.step(1); };
      // stockpiles and quarries
      let S = __col.newGame('human', 3), h = S.you, home = S.towns[h.town];
      out.startStock = S.towns.every(t => t.food === C.START_RES.food && t.wood === C.START_RES.wood && t.stone === C.START_RES.stone);
      out.quarries = S.towns.every(t => S.quarries.filter(q => q.town === t.i).length === 2) && S.quarries.every(q => !inSolid(q.x, q.y, 60));
      h.gold = 500; h.x = home.x + 260; h.y = home.y; const houseFood = home.food, st0 = home.stone;
      out.housePaysFoodAndStone = build(h, 'house') && home.food === houseFood-5 && home.stone===st0-5 && h.gold===500; stepJob(h, 10);
      home.food = 3; h.x = home.x - 260; out.noFoodNoHouse = canBuild(h, 'house') === 'Need 2 more food' && !build(h, 'house');
      home.food=houseFood;home.stone=st0;home.wood = 500;
      // settlers: a level 1 house holds 5 (owner); they walk in to it; nobody is trained or assigned
      const house = S.builds.find(b => b.k === 'house' && b.town === h.town); houseInit(house);
      out.startPop = S.towns.every(t => t.pop === C.HALL_POP) && occCap(house) === 5 && popCap(home) === C.HALL_POP + 5;
      S.monsters = []; S.events = []; run(S, 40);
      out.settlersArrive = house.occ > 0 && house.occ <= 5;
      out.noTraining = typeof queueVillager === 'undefined' && !/Train a villager/.test((openTown(home, 'Hall'), menu.items.map(i => i.label).join('|'))); closeMenu();
      // a house keeps food and water, 30 a level, starting at 30; every 10 s both drop by its occupants (owner)
      { const hb = {k: 'house', x: home.x + 900, y: home.y + 900, town: h.town, settlementId: home.id, cd: 0}; S.builds.push(hb); houseInit(hb); const start = hb.food === 30 && hb.water === 30 && houseMax(hb) === 30;
        hb.occ = 5; stepHouses(); out.houseNeeds = start && hb.food === 27.5 && hb.water === 25; hb.lvl = 2; out.storeGrows = houseMax(hb) === 60;
        // a house with water or food gone for long falls a level; with no food its settlers leave
        hb.water = 0; hb.food = 0; for (let k = 0; k < C.LACK_GRACE / 10; k++) stepHouses(); out.devolves = lv(hb) === 1;
        const occ0 = hb.occ; for (let k = 0; k < C.HUNGER_LEAVE / 10 + 1; k++) stepHouses(); out.hungerDrivesThemOut = hb.occ < occ0;
        S.builds = S.builds.filter(b => b !== hb); S.walkers = S.walkers.filter(w => w.k !== 'leaver'); }
      // placement: a woodcutter anywhere in town; a farm by water; a well not on high ground; a quarry by an outcrop
      const at = p => { h.x = p.x; h.y = p.y; h.job = null; };
      const spot = ok => { for (let r = home.r + 70; r < ringR(home) - 30; r += 40) for (let a = 0; a < 6.28; a += .3) { const p = {x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r}; at(p); if (ok(p)) return p; } return null; };
      const free = p => !S.builds.some(b => Math.hypot(b.x - p.x, b.y - p.y) < 60) && !inSolid(p.x, p.y, 40);
      out.woodcutterAnywhere = !!spot(p => free(p) && canBuild(h, 'woodcutter') === null);
      const dry = spot(p => free(p) && !nearRiver(p.x, p.y)); const lx = S.lakes.length, px = S.prints.length;
      if (dry) { S.lakes.push({...dry, r: 150}); S.prints.push({...dry, t: S.t - 5}); }
      out.farmNeedsRiver = !!dry && placeWhy(h, 'farm') === 'Build it beside a river' && !!spot(p => free(p) && nearRiver(p.x, p.y) && !canBuild(h, 'farm'));
      S.lakes.length = lx; S.prints.length = px;
      let high = null; for (let k = 0; k < 4000 && !high; k++) { const x = Math.random() * C.MAP, y = Math.random() * C.MAP; if (groundH(x, y) > C.MOUNTAIN_H + 20) high = {x, y}; }
      at(high); out.wellNotOnMountain = /high ground/.test(placeWhy(h, 'well') || '') && (at({x: home.x + home.r * .5, y: home.y}), placeWhy(h, 'well') == null);
      spot(p => free(p) && !outcropNear(p.x, p.y)); out.qWhy = placeWhy(h, 'quarry'); out.quarryNeedsOutcrop = out.qWhy === 'Build it beside a stone outcrop';
      // every bot site passes the player's placement rule (GPTBS fc6a998c), on three seeds
      { const bad = []; const keep = __col.S; for (const seed of [1, 2, 3]) { const G = __col.newGame('human', seed); for (const t of G.towns) { const hero = G.humans.find(x => x.hero && x.town === t.i) || G.you;
          for (const k of ['farm', 'well', 'quarry', 'woodcutter', 'granary', 'market']) { const p = botSite(t, k, () => .37); if (!p) { if (k !== 'quarry') bad.push(seed + ' ' + t.name + ' ' + k + ' no site'); continue; }
            const hx = hero.x, hy = hero.y, g = hero.gold; hero.x = p.x; hero.y = p.y; hero.gold = 999; hero.job = null; const why = canBuild(hero, k); hero.x = hx; hero.y = hy; hero.gold = g; if (why) bad.push(seed + ' ' + t.name + ' ' + k + ': ' + why); } } }
        out.botSiteFails = bad.join('; '); out.botSitesPass = !bad.length; S = __col.newGame('human', 3); h = S.you; home = S.towns[h.town]; S.monsters = []; S.events = []; }
      // the town bot: more than one house with no food gets another farm (up to one per three houses, plus one) even when
      // jobs outnumber settlers; before the fix the jobs gate came first and the towns ran on one farm and starved (2026-11-30)
      { const G = __col.newGame('human', 5), bt = G.towns[G.you.town]; G.monsters = []; G.events = []; bt.hall = 0;
        const put = (k, p) => { const b = {k, x: p.x, y: p.y, town: bt.i, settlementId: bt.id, cd: 0}; G.builds.push(b); return b; };
        const farmAt = () => put('farm', botSite(bt, 'farm', () => .5)); farmAt();
        for (const [k, dx, dy] of [['woodcutter', 300, 0], ['granary', -300, 0], ['market', 0, 300], ['well', 0, -300], ['firehouse', 300, 300], ['barracks', -300, 300], ['barracks', 300, -300]]) put(k, {x: bt.x + dx, y: bt.y + dy});
        const hs = []; for (let i = 0; i < 6; i++) { const b = put('house', {x: bt.x + Math.cos(i) * 200, y: bt.y + Math.sin(i) * 200}); houseInit(b); b.occ = 3; hs.push(b); }
        hs[0].food = 0; hs[1].food = 0; allocate(bt); const gateShut = bt.jobs - bt.pop > 4; const want1 = botWant(bt);
        out.hungryHousesGetFarm = gateShut && want1 === 'farm';
        farmAt(); allocate(bt); const want2 = botWant(bt); farmAt(); allocate(bt); const want3 = botWant(bt);
        out.farmCapThirdPlusOne = want2 === 'farm' && want3 !== 'farm';
        hs[1].food = 30; out.oneHungryNoFarm = botWant(bt) !== 'farm';
        out.botFarmWants = [gateShut, bt.jobs, bt.pop, want1, want2, want3].join(); S = __col.newGame('human', 3); h = S.you; home = S.towns[h.town]; S.monsters = []; S.events = []; }
      // ---- the town plays like Pharaoh (owner, 2026-11-30; RULES 21-24), written by an independent tester from the stated intent
      { const fresh = seed => { const G = __col.newGame('human', seed); G.monsters = []; G.events = []; G.walkers = []; G.people = []; const t = G.towns[G.you.town]; t.hall = 0; return [G, G.you, t]; };
        let [G, hh, tt] = fresh(7);
        const put = (k, dx, dy, extra) => { const b = {k, x: tt.x + dx, y: tt.y + dy, town: tt.i, settlementId: tt.id, cd: 0, ...extra}; G.builds.push(b); return b; };
        const setStock = (o) => { for (const k of ['food', 'wood', 'stone', 'furniture']) for (const u of linked(tt)) u[k] = 0; Object.assign(tt, o); };
        const served = b => { b.fedT = G.t; b.wateredT = G.t; };
        // RULE 21: nobody pays crystals to raise a house
        hh.x = tt.x + 60; hh.y = tt.y; hh.crystals = 999; const hc = put('house', 60, 0, {owner: hh.id}); houseInit(hc); hc.occ = 5;
        out.houseNoCrystalRaise = !!canUpgrade(hh, 'house', hc) && upgrade(hh, 'house', hc) === false && lv(hc) === 1 && hh.crystals === 999;
        // a served, half-stocked house grows after 20 s (two 10 s house ticks, not one), and its builders take the hut's wood
        // (RULES 21: 20 wood since 591e7d6; the brief to the tester said 30)
        const HUT_WOOD = 20;
        const solo = () => { G.builds = G.builds.filter(b => b.k !== 'house'); };
        solo(); const hg = put('house', 200, 0); houseInit(hg); hg.occ = 5; setStock({wood: 100, stone: 100});
        served(hg); stepHouses(); const after10 = lv(hg); served(hg); stepHouses();
        out.houseGrowsServed20s = after10 === 1 && lv(hg) === 2 && stockOf(tt, 'wood') === 100 - HUT_WOOD && stockOf(tt, 'stone') === 100;
        // not served by both a well carrier and a bazaar trader in the last 90 s: no growth, however full
        const run10 = (b, n, sv) => { for (let k = 0; k < n; k++) { G.t += 10; if (sv) sv(b); stepHouses(); b.food = houseMax(b); b.water = houseMax(b); } };
        solo(); const hn1 = put('house', 260, 80); houseInit(hn1); hn1.occ = 5; setStock({wood: 100}); run10(hn1, 6, null);
        const hn2 = put('house', 260, -80); houseInit(hn2); hn2.occ = 5; run10(hn2, 6, b => { b.wateredT = G.t; });
        const hn3 = put('house', 330, 0); houseInit(hn3); hn3.occ = 5; served(hn3); G.t += 95; run10(hn3, 3, null);
        out.noGrowthUnserved = lv(hn1) === 1 && lv(hn2) === 1 && lv(hn3) === 1 && stockOf(tt, 'wood') === 100;
        // served but under half stocked: no growth; no wood in store: no growth and nothing taken
        solo(); const hl = put('house', 400, 0); houseInit(hl); hl.occ = 5; setStock({wood: 100}); for (let k = 0; k < 4; k++) { served(hl); hl.food = 16; hl.water = 30; stepHouses(); }
        solo(); const hw = put('house', 400, 100); houseInit(hw); hw.occ = 5; setStock({wood: HUT_WOOD - 1}); for (let k = 0; k < 4; k++) { served(hw); hw.food = 30; hw.water = 30; stepHouses(); }
        out.growthNeedsHalfStockAndWood = lv(hl) === 1 && lv(hw) === 1 && stockOf(tt, 'wood') === HUT_WOOD - 1 && /wood/.test(hw.growWhy || '');
        // cottage to villa: 20 wood + 40 stone, and furniture in the house
        solo(); const hv = put('house', 500, 0, {lvl: 2}); houseInit(hv); hv.occ = 5; setStock({wood: 100, stone: 100}); hv.furn = 0;
        for (let k = 0; k < 4; k++) { served(hv); hv.food = 60; hv.water = 60; stepHouses(); } const noFurnStays = lv(hv) === 2 && stockOf(tt, 'stone') === 100;
        hv.furn = 10; for (let k = 0; k < 2; k++) { served(hv); hv.food = 60; hv.water = 60; stepHouses(); }
        out.villaNeedsFurnitureAndStone = noFurnStays && lv(hv) === 3 && stockOf(tt, 'wood') === 80 && stockOf(tt, 'stone') === 60;
        solo(); const hs40 = put('house', 500, 120, {lvl: 2}); houseInit(hs40); hs40.occ = 5; setStock({wood: 100, stone: 39}); for (let k = 0; k < 4; k++) { served(hs40); hs40.food = 60; hs40.water = 60; hs40.furn = 10; stepHouses(); }
        out.villaNeedsStone = lv(hs40) === 2 && stockOf(tt, 'stone') === 39 && stockOf(tt, 'wood') === 100;
        // a villa uses its furniture up and falls back to a cottage once it has had none for 30 s (not sooner)
        solo(); const vf = put('house', 600, 0, {lvl: 3}); houseInit(vf); vf.occ = 5; vf.furn = 10; setStock({}); const fu = []; for (let k = 0; k < 60 && vf.furn > 0; k++) { served(vf); vf.food = 90; vf.water = 90; stepHouses(); fu.push(vf.furn); }
        const usesUp = fu.length > 1 && fu[0] < 10 && vf.furn === 0; let ticks = 0; while (lv(vf) === 3 && ticks < 10) { served(vf); vf.food = 90; vf.water = 90; stepHouses(); ticks++; }
        // the tick it runs out counts as its first 10 s without
        out.villaFallsWithoutFurniture = usesUp && lv(vf) === 2 && ticks >= 2 && ticks <= 3; out.villaFallTicks = ticks;
        // a full villa of 9 empties 10 furniture in about 3 minutes (RULES 23, 2026-11-30 fix: it was about 22 s)
        solo(); const v9 = put('house', 600, 100, {lvl: 3}); houseInit(v9); v9.occ = 9; v9.furn = 10; let vt = 0; while (v9.furn > 0 && vt < 600) { served(v9); v9.food = 90; v9.water = 90; stepHouses(); vt += 10; }
        out.villaFurnitureAbout3Min = vt >= 150 && vt <= 220; out.villaFurnSecs = vt;
        // a house that fell back waits 90 s before it can grow again (RULES 21, 2026-11-30)
        solo(); const hr = put('house', 650, 0, {lvl: 2}); houseInit(hr); hr.occ = 5; setStock({wood: 100}); while (lv(hr) === 2) { hr.food = 0; hr.water = 60; stepHouses(); G.t += 10; }
        const fellAt = G.t; let regrew = null; while (G.t - fellAt < 150 && regrew == null) { served(hr); hr.food = 30; hr.water = 30; stepHouses(); if (lv(hr) === 2) regrew = G.t - fellAt; G.t += 10; }
        out.regrowWaits90s = regrew != null && regrew >= 90 && regrew <= 120; out.regrowSecs = regrew;
        // food or water out for long: a cottage falls back to a hut
        solo(); const hd = put('house', 700, 0, {lvl: 2}); houseInit(hd); hd.occ = 5; let dt0 = 0; while (lv(hd) === 2 && dt0 < 10) { hd.food = 0; hd.water = 60; stepHouses(); dt0++; }
        out.cottageFallsWhenHungry = lv(hd) === 1 && dt0 >= 3;
        // dust and a chime when a house grows; a crumble (dust) and a falling note when it falls back
        const sounds = [], sfx0 = sfx; sfx = (k, near) => { sounds.push(k + ':' + near); return sfx0(k, near); };
        solo(); hh.x = tt.x + 800; hh.y = tt.y; G.fx = []; const hx = put('house', 820, 0); houseInit(hx); hx.occ = 5; setStock({wood: 100}); served(hx); stepHouses(); served(hx); stepHouses();
        const upFx = lv(hx) === 2 && G.fx.filter(f => f.k === 'dust' && Math.hypot(f.x - hx.x, f.y - hx.y) < 60).length >= 3 && sounds.includes('evolve:true');
        G.fx = []; sounds.length = 0; for (let k = 0; k < 6 && lv(hx) === 2; k++) { hx.food = 0; stepHouses(); }
        const downFx = lv(hx) === 1 && G.fx.filter(f => f.k === 'dust').length >= 3 && sounds.includes('devolve:true'); sfx = sfx0;
        out.growAndFallFx = upFx && downFx;
        // end to end: a real well carrier and a real bazaar trader serve a house; it grows within a couple of minutes
        { [G, hh, tt] = fresh(8); const hz = put('house', 300, 0); houseInit(hz); hz.occ = 5; hz.food = 8; hz.water = 8; setStock({wood: 100});
          put('well', 150, 60, {staff: 2}); put('market', 150, -60, {staff: 4, store: 400}); let secs = 0;
          while (lv(hz) === 1 && secs < 180) { G.t += .1; secs += .1; stepWalkers(.1); if (Math.floor(G.t) !== Math.floor(G.t - .1)) dispatch(); if (Math.floor(G.t / 10) !== Math.floor((G.t - .1) / 10)) { stepHouses(); } }
          out.growsWithRealCarriers = lv(hz) === 2 && stockOf(tt, 'wood') === 100 - HUT_WOOD; out.realGrowSecs = Math.round(secs); }
        // RULE 22 through the foragers (2026-11-30 fix): their raise pays the same wood and stone, and past Village waits
        // for a well and a bazaar (RULES 24)
        { [G, hh, tt] = fresh(19); const fh = foragersIn(tt)[0]; const pool = c => { for (const u of linked(tt)) u.crystals = 0; tt.crystals = c; };
          pool(10); setStock({wood: 59, stone: 30}); const shortW = !folkRaiseTown(fh, tt) && lv(tt) === 1;
          pool(10); setStock({wood: 70, stone: 40}); const v1 = folkRaiseTown(fh, tt) && lv(tt) === 2 && stockOf(tt, 'wood') === 10 && stockOf(tt, 'stone') === 10 && poolOf(tt) === 6;
          pool(20); setStock({wood: 500, stone: 500}); const noWellBaz = !folkRaiseTown(fh, tt) && lv(tt) === 2; put('well', 100, 100); const wellOnly = !folkRaiseTown(fh, tt) && lv(tt) === 2;
          put('market', -100, 100); const both = folkRaiseTown(fh, tt) && lv(tt) === 3 && stockOf(tt, 'wood') === 380 && stockOf(tt, 'stone') === 420;
          out.foragerRaisePaysMaterials = shortW && v1; out.foragerRaiseNeedsWellBazaar = noWellBaz && wellOnly && both; out.folkRaise = [shortW, v1, noWellBaz, wellOnly, both].join();
          // the bot builds a well once it has two houses
          G.builds = G.builds.filter(b => b.town !== tt.i); put('woodcutter', 300, 0); const h1 = put('house', 200, 0); houseInit(h1); const oneH = botWant(tt) !== 'well'; const h2 = put('house', -200, 0); houseInit(h2);
          out.botWellAtTwoHouses = oneH && botWant(tt) === 'well';
          // the watchtower's first raise names the missing stone before the menu opens
          hh.crystals = 10; const twr = put('tower', 150, 150, {owner: hh.id}); hh.x = twr.x + 20; hh.y = twr.y; setStock({stone: 10}); const ut = upgradeTarget(hh);
          out.towerRaiseSaysStone = !!ut && /tower/.test(ut.label) && /Need 30 more stone/.test(ut.why || ''); out.towerWhy = ut && ut.why; }
        // RULE 22: town ages cost wood and stone plus half the old crystals; the materials are taken when the raise happens
        { [G, hh, tt] = fresh(9); hh.x = tt.x + 20000; hh.y = tt.y; const ages = [[60, 30, 4], [120, 80, 8], [200, 150, 14]]; const res = [];
          for (const [w, s, c] of ages) { const L = lv(tt);
            const tries = [[w - 1, s, c], [w, s - 1, c], [w, s, c - 1]].map(([a, b2, d]) => { setStock({wood: a, stone: b2}); hh.crystals = d; return !!canUpgrade(hh, 'town', tt) && !upgrade(hh, 'town', tt) && lv(tt) === L; });
            setStock({wood: w + 5, stone: s + 7}); hh.crystals = c; const okWhy = canUpgrade(hh, 'town', tt) === null && stockOf(tt, 'wood') === w + 5; const did = upgrade(hh, 'town', tt);
            res.push(tries.every(Boolean) && okWhy && did && lv(tt) === L + 1 && stockOf(tt, 'wood') === 5 && stockOf(tt, 'stone') === 7 && hh.crystals === 0); }
          out.townAgeCosts = res.every(Boolean); out.townAgeRes = res.join();
          // watchtower: 40 stone + 3 crystals, then 20 wood + 60 stone + 5 crystals
          const tw = put('tower', 120, 0, {owner: hh.id}); const tres = [];
          for (const [w, s, c] of [[0, 40, 3], [20, 60, 5]]) { const L = lv(tw);
            const tries = [[w, s - 1, c], [w, s, c - 1]].concat(w ? [[w - 1, s, c]] : []).map(([a, b2, d]) => { setStock({wood: a, stone: b2}); hh.crystals = d; return !upgrade(hh, 'tower', tw) && lv(tw) === L; });
            setStock({wood: w + 3, stone: s + 4}); hh.crystals = c; const did = upgrade(hh, 'tower', tw);
            tres.push(tries.every(Boolean) && did && lv(tw) === L + 1 && stockOf(tt, 'wood') === 3 && stockOf(tt, 'stone') === 4 && hh.crystals === 0); }
          out.towerRaiseCosts = tres.every(Boolean); out.towerRes = tres.join(); }
        // RULE 23: a carpenter employs 3 and costs 30 gold, 30 wood, 10 stone
        { [G, hh, tt] = fresh(10); const spotC = () => { for (let r = tt.r + 70; r < ringR(tt) - 30; r += 40) for (let a = 0; a < 6.28; a += .3) { hh.x = tt.x + Math.cos(a) * r; hh.y = tt.y + Math.sin(a) * r; hh.job = null; if (!G.builds.some(b => Math.hypot(b.x - hh.x, b.y - hh.y) < 70) && canBuild(hh, 'carpenter') === null) return true; } return false; };
          hh.gold = 30; setStock({wood: 30, stone: 10}); const found = spotC(); const built = found && build(hh, 'carpenter'); stepJob(hh, 30);
          const cb = G.builds.find(b => b.k === 'carpenter'); const paid = built && hh.gold === 0 && stockOf(tt, 'wood') === 0 && stockOf(tt, 'stone') === 0;
          hh.gold = 29; tt.gold = 0; setStock({wood: 30, stone: 10}); const poor = !build(hh, 'carpenter'); hh.gold = 30; setStock({wood: 29, stone: 10}); const noWood = !build(hh, 'carpenter');
          out.carpenterCost = paid && poor && noWood && C.JOBS.carpenter === 3 && !!cb;
          // 10 wood -> 10 furniture every 20 s with a full crew; at a third of the crew, a third as fast; nothing without 10 wood
          hh.x = tt.x + 20000; hh.y = tt.y; // away, so no overseer bonus
          const runC = (b, secs) => { for (let k = 0; k < secs * 10; k++) stepCarpenters(.1); };
          cb.present = 3; cb.cw = 0; setStock({wood: 100}); runC(cb, 19.5); const early = stockOf(tt, 'furniture'); runC(cb, 0.6);
          out.carpenterFullCrew20s = early === 0 && stockOf(tt, 'furniture') === 10 && stockOf(tt, 'wood') === 90;
          cb.present = 1; cb.cw = 0; setStock({wood: 100}); runC(cb, 59.5); const earlyPartialCrew = stockOf(tt, 'furniture'); runC(cb, .6);
          out.carpenterShortHanded = earlyPartialCrew === 0 && stockOf(tt, 'furniture') === 10;
          cb.present = 3; cb.cw = 0; setStock({wood: 9}); runC(cb, 60); out.carpenterNeedsWood = stockOf(tt, 'furniture') === 0 && stockOf(tt, 'wood') === 9;
          cb.present = 0; cb.cw = 0; setStock({wood: 100}); runC(cb, 60); out.carpenterNeedsCrew = stockOf(tt, 'furniture') === 0;
          // bazaar traders take up to 20 furniture with their food to cottages and villas (each keeps up to 10); leftovers go back
          G.builds = G.builds.filter(b => b === cb); G.walkers = [];
          const mk2 = put('market', 0, 300, {staff: 4, store: 300}); const hut = put('house', 120, 300); houseInit(hut); hut.occ = 5; hut.food = 0;
          const cot = put('house', 200, 300, {lvl: 2}); houseInit(cot); cot.occ = 5; cot.food = 0; cot.furn = 0; setStock({furniture: 35});
          dispatch(); const tr = G.walkers.find(w => w.k === 'food'); const took = !!tr && tr.furn === 20 && stockOf(tt, 'furniture') === 15;
          for (let k = 0; k < 4000 && G.walkers.includes(tr); k++) stepWalkers(.1);
          out.tradersCarryFurniture = took && cot.furn === 10 && !(hut.furn > 0) && stockOf(tt, 'furniture') === 25;
          // the resource bar shows furniture
          G.headless = false; hh.x = tt.x; hh.y = tt.y; setStock({wood: 50, furniture: 17}); paintRes(); const rbar = document.getElementById('res');
          out.furnitureInResBar = rbar.innerHTML.includes(RES_ICON.furniture) && /Furniture[^]*?17/.test(rbar.innerHTML); G.headless = true; }
        // RULE 4 (stated intent): a farm yields 150 a harvest
        { [G, hh, tt] = fresh(11); const fp2 = botSite(tt, 'farm', () => .5); const fm = put('farm', fp2.x - tt.x, fp2.y - tt.y, {present: 6}); for (let k = 0; k < 71; k++) stepFarms(1);
          const hv2 = G.walkers.find(w => w.k === 'harvest'); out.farmYield150 = !!hv2 && hv2.load === 150; }
        // RULE 24: the town bot
        { [G, hh, tt] = fresh(12); G.builds = G.builds.filter(b => b.settlementId !== tt.id && b.town !== tt.i);
          const farms = [put('farm', ...Object.values((p => ({x: p.x - tt.x, y: p.y - tt.y}))(botSite(tt, 'farm', () => .5))))];
          for (const [k, dx, dy] of [['woodcutter', 300, 0], ['granary', -300, 0], ['market', 0, 300], ['well', 0, -300], ['firehouse', 300, 300]]) put(k, dx, dy);
          const hs = []; for (let i = 0; i < 6; i++) { const b = put('house', Math.cos(i) * 200, Math.sin(i) * 200); houseInit(b); b.occ = 3; hs.push(b); }
          const addFarm = () => { const p = botSite(tt, 'farm', () => .5); farms.push(put('farm', p.x - tt.x, p.y - tt.y)); };
          setStock({food: 30, wood: 500, stone: 500}); allocate(tt); const want = () => botWant(tt);
          // a farm for every three houses ahead of hunger: 6 fed houses and 1 farm want a second farm; with 2 they do not
          const perThree = want() === 'farm'; addFarm(); allocate(tt); const perThreeMet = want() !== 'farm'; out.botFarmPerThreeHouses = perThree && perThreeMet;
          const fullNoFarm = perThreeMet; hs[0].food = 0; const oneHungryLowStore = want() === 'farm';
          setStock({food: 45, wood: 500, stone: 500}); const enoughStoreNo = want() !== 'farm';
          setStock({food: 30, wood: 500, stone: 500}); addFarm(); allocate(tt); const three = want() === 'farm'; addFarm(); allocate(tt); const four = want() !== 'farm';
          out.botFarmWhenStoreLow = fullNoFarm && oneHungryLowStore && enoughStoreNo; out.botFarmCapHalfPlusOne = three && four; out.botFarmCount = farms.length;
          hs[0].food = 30; setStock({food: 500, wood: 50, stone: 500}); const wcWant = want() === 'woodcutter'; setStock({food: 500, wood: 60, stone: 500}); const wc60 = want() !== 'woodcutter';
          setStock({food: 500, wood: 50, stone: 500}); put('woodcutter', -300, -300); const wc2 = want() !== 'woodcutter';
          out.botSecondWoodcutter = wcWant && wc60 && wc2;
          setStock({food: 500, wood: 500, stone: 500}); const noCot = want() !== 'carpenter'; hs[2].lvl = 2; const cotWant = want() === 'carpenter'; put('carpenter', -150, 250); const hasC = want() !== 'carpenter';
          out.botCarpenterAtCottage = noCot && cotWant && hasC;
          // a second bazaar when 80 food sits in store while 2 houses go hungry (4 farms here, so no farm rule comes first)
          setStock({food: 100, wood: 500, stone: 500}); hs[3].food = 0; const oneHungryNoBaz = want() !== 'market'; hs[4].food = 0; const twoHungryBaz = want() === 'market';
          setStock({food: 70, wood: 500, stone: 500}); const lowStoreNoBaz = want() !== 'market'; setStock({food: 100, wood: 500, stone: 500}); put('market', -250, 150); const hasTwo = want() !== 'market';
          out.botSecondBazaar = oneHungryNoBaz && twoHungryBaz && lowStoreNoBaz && hasTwo; hs[3].food = 30; hs[4].food = 30;
          // a quarry early when stone is under 60, even while jobs outnumber settlers; not before that once the gate is shut
          const qNear = S.quarries.some(q => Math.hypot(q.x - tt.x, q.y - tt.y) < C.WORK_REACH - 100); allocate(tt); const gate = () => { tt.jobs = (tt.pop || 0) + 10; };
          setStock({food: 500, wood: 500, stone: 50}); gate(); const qEarly = want() === 'quarry'; setStock({food: 500, wood: 500, stone: 70}); gate(); const qLater = want() !== 'quarry';
          out.botQuarryEarly = qNear && qEarly && qLater; }
        // RULE 6 (stated intent): the first-day goal and the Board quest say houses grow on their own
        // (2026-12-01: the first day's town chapter teaches the granary as its own goal before the house grows; the grow
        // goal names the well carrier, the bazaar trader and the 20 wood)
        { const g = FIRST_DAY.find(x => x.id === 'grow'), ids = FIRST_DAY.map(x => x.id); const st = QUESTS.charter.steps.find(s => /house/i.test(s.t) && /grow/i.test(s.t));
          out.firstDayHintNamesGranary = !!g && ids.indexOf('granary') >= 0 && ids.indexOf('granary') < ids.indexOf('grow') && /well/i.test(g.hint) && /bazaar/i.test(g.hint) && new RegExp(C.EVOLVE_COST[1].wood + ' wood').test(g.hint) && C.EVOLVE_COST[1].wood === 20;
          out.textSaysHousesGrow = !!g && /grows? by (themselves|itself)|grows? on (their|its) own/i.test(g.hint + ' ' + g.name) && !/crystal/i.test(g.hint) && !!st && !/crystal|raise/i.test(st.t); }
        S = __col.newGame('human', 3); h = S.you; home = S.towns[h.town]; S.monsters = []; S.events = []; }
      // a farm grows 60 s, harvests 10 s, only with workers; the harvest is carried to the granary (owner)
      const fp = botSite(home, 'farm', () => .5), farm = {k: 'farm', x: fp.x, y: fp.y, town: h.town, settlementId: home.id, cd: 0, staff: 6};
      const gran = {k: 'granary', x: home.x + 60, y: home.y + 60, town: h.town, settlementId: home.id, cd: 0, staff: 5}; S.builds.push(farm, gran);
      farm.staff = 0; stepFarms(30); const idle = !farm.grow; farm.staff = 6;
      for (let k = 0; k < 59; k++) stepFarms(1); const growing = farm.harvT == null && farm.grow > 58; stepFarms(1); const harvesting = farm.harvT === 0;
      for (let k = 0; k < 10; k++) stepFarms(1); const hw = S.walkers.find(w => w.k === 'harvest');
      out.farmCycle = idle && growing && harvesting && !!hw && hw.load === C.FARM_YIELD && farm.grow === 0 && Math.hypot(hw.tx - gran.x, hw.ty - gran.y) < 1;
      const f0 = home.food = 0; for (let k = 0; k < 2000 && S.walkers.includes(hw); k++) stepWalkers(.1); out.harvestReachesGranary = home.food === C.FARM_YIELD;
      // the granary carts 80 food to a bazaar; the bazaar's trader takes up to 100 to the houses near it (owner)
      const baz = {k: 'market', x: home.x - 80, y: home.y + 40, town: h.town, settlementId: home.id, cd: 0, staff: 4, store: 0}; S.builds.push(baz); home.food = 300;
      dispatch(); const cart = S.walkers.find(w => w.k === 'grain'); const sent = !!cart && cart.load === C.CARRY_GRAIN && Math.round(home.food) === 300 - C.CARRY_GRAIN;
      for (let k = 0; k < 2000 && S.walkers.includes(cart); k++) stepWalkers(.1); out.granaryToBazaar = sent && baz.store === C.CARRY_GRAIN;
      const hn = {k: 'house', x: baz.x + 300, y: baz.y, town: h.town, settlementId: home.id, cd: 0}; S.builds.push(hn); houseInit(hn); hn.occ = 5; hn.food = 0; hn.water = 0; baz.store = 200; baz.next = 0;
      dispatch(); const trader = S.walkers.find(w => w.k === 'food'); const tSent = !!trader && trader.load === C.CARRY_FOOD && baz.store === 100;
      for (let k = 0; k < 3000 && S.walkers.includes(trader); k++) stepWalkers(.1); out.bazaarFeeds = tSent && hn.food === houseMax(hn);
      const well = {k: 'well', x: hn.x - 150, y: hn.y + 60, town: h.town, settlementId: home.id, cd: 0, staff: 2}; S.builds.push(well); dispatch();
      const wc0 = S.walkers.find(w => w.k === 'water'); const wSent = !!wc0 && wc0.load === C.CARRY_WATER;
      for (let k = 0; k < 3000 && S.walkers.includes(wc0); k++) stepWalkers(.1); out.wellCarries = wSent && hn.water === houseMax(hn);
      // a house levels up only with food and water in it (owner). Houses now grow by themselves (RULE 21, 2026-11-30), so this
      // checks growth instead of the old paid raise: served but with no food it stays; with food it grows
      { home.wood = 500; stepHouses(); stepHouses(); out.deliveriesGrowHut = lv(hn) === 2;
        hn.lvl = 1; hn.good = 0; for (let k = 0; k < 3; k++) { hn.fedT = hn.wateredT = S.t; hn.food = 0; hn.water = houseMax(hn); stepHouses(); } const noFood = lv(hn) === 1;
        for (let k = 0; k < 2; k++) { hn.fedT = hn.wateredT = S.t; hn.food = houseMax(hn); hn.water = houseMax(hn); stepHouses(); } out.upgradeNeedsSupply = noFood && lv(hn) === 2; hn.lvl = 1; hn.food = Math.min(hn.food, 30); hn.water = Math.min(hn.water, 30); }
      // nobody walks about without a purpose: every walker is a newcomer, a leaver or a carrier with a load
      run(S, 60); out.noIdleWalkers = S.walkers.every(w => ['settler', 'leaver', 'water', 'food', 'grain', 'harvest'].includes(w.k));
      // workers are where they work: a staffed building shows its workers beside it
      out.workersAtWork = workerSpots({...farm, present: 1}, 1).length === 1 && workerSpots({...farm, present: 6}, 1).length === 6 && workerSpots({...gran, present: 0}, 1).length === 0 && workerSpots({...gran, present: 5, out: {}}, 1).length === 4 && workerSpots({...gran, present: 5}, 1).every(p => Math.hypot(p.x - gran.x, p.y - gran.y) < 70);
      // woodcutters and quarries: staffed from the settlers and productive only while staffed
      const wsite = spot(p => free(p) && canBuild(h, 'woodcutter') === null); out.woodcutterBuilt = build(h, 'woodcutter'); stepJob(h, 30);
      const q0 = S.quarries.find(q => q.town === h.town); at({x: q0.x + 120, y: q0.y}); out.quarryBuilt = build(h, 'quarry'); stepJob(h, 30);
      const wc = S.builds.find(b => b.k === 'woodcutter'), qy = S.builds.find(b => b.k === 'quarry');
      home.hall = 30; allocate(home); for (const p of S.people) if (p.job) { quit(p); } for (const p of S.people) if (p.tid === home.id && !p.job) { const b = [wc, qy].find(b => b.staff < 99 && S.people.filter(q => q.job === b).length < C.JOBS[b.k]); if (b) { p.job = b; p.st = 'work'; } } countPresent(); wc.staff = S.people.filter(p => p.job === wc).length; qy.staff = S.people.filter(p => p.job === qy).length;
      out.staffedFromSettlers = wc.present > 0 && qy.present > 0;
      const tick = () => { const w = home.wood, st = home.stone; S.t = Math.floor(S.t / PRODUCTION_INTERVAL + 1) * PRODUCTION_INTERVAL + .01; stepEconomy(.02); return [home.wood - w, home.stone - st]; };
      const [dw, ds] = tick(); out.quarryProducesStone = ds > 0;
      out.woodcutterSendsCrewBeforeProduction = dw <= 2 && S.walkers.filter(w => w.k === 'wood' && w.src === wc).length === wc.staff;
      home.hall = 0; for (const b of S.builds) if (b.k === 'house') b.occ = 0; allocate(home); const emptied = wc.staff === 0 && qy.staff === 0; const [dw0, ds0] = tick();
      out.emptyWorkplacesIdle = emptied && dw0 < 3 && ds0 < 2; // only the hall's small trickle (2 wood, 1 stone a 10 s)
      // labour order: raising a kind in the Hall gives it workers first
      const aside = [farm, gran, baz, well]; aside.forEach(b => { b.hp = 0; });
      // one worker: the kind put first in the Hall gets it; two: each gets one before either gets a second
      home.hall = 1; home.pri = 'quarry'; allocate(home); const qFirst = qy.staff === 1 && wc.staff === 0; home.pri = 'woodcutter'; allocate(home); const wFirst = wc.staff === 1 && qy.staff === 0;
      home.hall = 2; home.pri = 'quarry'; allocate(home); out.labourPriority = qFirst && wFirst && wc.staff === 1 && qy.staff === 1; home.pri = null; home.hall = 30; allocate(home); aside.forEach(b => { delete b.hp; }); allocate(home);
      // different workplaces employ different numbers (owner)
      out.jobsDiffer = new Set(Object.values(C.JOBS)).size >= 6;
      // a staffed granary holds more food
      gran.present = 0; const capE = foodCap(home); gran.present = 5; out.granaryStores = foodCap(home) === capE + C.GRANARY_CAP;
      // fire: a building no fire station reaches can catch fire; you beat it out, or a staffed fire station does
      const p0 = C.FIRE_P; C.FIRE_P = 1; wc.risk = C.FIRE_SAFE + 1; S.you.x = home.x; S.you.y = home.y; stepFires(); C.FIRE_P = p0;
      const caught = !!wc.fire; at({x: wc.x + 40, y: wc.y}); stepFires(); stepFires(); stepFires();
      out.youBeatItOut = caught && !wc.fire;
      wc.fire = S.t; h.x = home.x; h.y = home.y; S.builds.push({k: 'firehouse', x: wc.x + 300, y: wc.y, town: h.town, settlementId: home.id, cd: 0, staff: 4}); stepFires(); stepFires(); stepFires();
      out.fireStationPutsOut = !wc.fire && covered(wc) && (stepFires(), wc.risk === 0);
      // roads: a way walked often enough by the settlers becomes a road, faster to walk on
      { const w = {x: home.x + home.r + 400, y: home.y + 37, cell: -1}, c = landCell(w.x, w.y), worn0 = S.worn || 0; for (let k = 0; k < C.ROAD_STEPS; k++) { w.cell = -1; footfall(w); }
        out.settlersWearRoads = !!S.land.road[c] && (S.worn || 0) === worn0 + 1 && onRoad(w.x, w.y); }
      // quests on the Board: offered, taken (at most three), each step pays when its state is true
      S = __col.newGame('human', 4); h = S.you; home = S.towns[h.town]; h.x = home.x; h.y = home.y; S.headless = false;
      openTown(home, 'Board');
      out.boardOffersQuests = menu.items.some(i => i.label === 'New quest · A town of our own') && menu.items.some(i => /^Task · /.test(i.label));
      menu.items.find(i => i.label === 'New quest · A town of our own').act();
      out.taken = questOpen(h).length === 1 && h.track === 'q:charter';
      const g0 = h.gold; h.gold += 500; h.x = home.x + 150; h.y = home.y + 40; h.x = home.x + home.r + 60; h.y = home.y; out.hWhy = canBuild(h, 'house'); build(h, 'house'); stepJob(h, 10); run(S, 2);
      out.stepPays = questOpen(h)[0].i >= 1 && h.gold > g0 + 500 - C.COST.house;
      takeQuest(h, 'walls'); h.qDone = {charter: 1}; home.lvl = 2; takeQuest(h, 'trade');
      openTown(home, 'Board'); const fourth = menu.items.find(i => i.label === 'New quest · The frontier');
      out.maxThree = questOpen(h).length === 3 && !!fourth && /finish or drop one/.test(fourth.why || ''); closeMenu();
      dropQuest(h, 'trade'); out.drop = questOpen(h).length === 2;
      // the tracker: collapsed it is one line; opened it lists every quest; the toggle flips it
      save.qOpen = 0; paintHud(); const g = document.getElementById('goal');
      out.collapsedOneLine = g.querySelectorAll('.jg').length === 0 && g.querySelectorAll('.qh').length === 1 && /A town of our own|Hold the walls/.test(g.textContent);
      questToggle(); paintHud();
      out.openLists = g.querySelectorAll('.jg[data-q]').length === 2 && !!save.qOpen;
      questToggle(); paintHud(); out.closesAgain = g.querySelectorAll('.jg').length === 0;
      questCycle(h); out.cycleTracks = !!h.track;
      // soldiers eat: training one takes food from the barracks' settlement, and without the food it says so
      h.x = home.x + 230; h.y = home.y - 60; h.gold += 500; build(h, 'barracks'); stepJob(h, 10);
      const bk = S.builds.find(b => b.k === 'barracks' && b.owner === h.id);
      home.food = 10; openBarracks(bk); const tItem = () => menu.items.find(i => /^Train a soldier/.test(i.label));
      const blocked = tItem().why === 'Need 30 more food'; home.food = 100; openBarracks(bk); tItem().act(); closeMenu();
      out.soldierFood = !!bk && blocked && home.food === 100 - C.SOLDIER_FOOD && bk.q === 1;
      // a market sells surplus materials for gold; without one the Hall offers no sale
      h.x = home.x; h.y = home.y; openTown(home, 'Hall'); const noMarket = !menu.items.some(i => /^Sell 100/.test(i.label)); closeMenu();
      S.builds.push({k: 'market', x: home.x + 60, y: home.y, town: h.town, owner: h.id, settlementId: home.id, cd: 0});
      home.food = 300; const gm = h.gold; openTown(home, 'Hall'); menu.items.find(i => i.label.startsWith('Sell 100 food')).act(); closeMenu();
      out.marketSells = noMarket && home.food === 200 && h.gold === gm + C.SELL.food;
      // an urgent pointer shows under the collapsed tracker; an ordinary one does not
      save.qOpen = 0; h.x = home.x + 900; h.y = home.y; h.pack.crystals = packCap(h); paintHud();
      const urgentShown = !!document.querySelector('#goal .jg.urgent'); h.pack.crystals = 0; paintHud();
      out.urgentNow = urgentShown && !document.querySelector('#goal .jg.urgent');
      // during the first day the journal holds the goal box: a quest taken then must still show there (owner: quests were not tracked)
      const F = __col.newGame('human', 6); F.tut = tutNewDay(); F.headless = false; const fh = F.you; takeQuest(fh, 'walls'); save.qOpen = 0; paintHud();
      const fg = document.getElementById('goal'); const firstDayShowsQuest = tutActive() && fg.textContent.includes('Hold the walls') && !!fg.querySelector('[data-q="q:walls"]');
      save.qOpen = 1; paintHud(); const firstDayOpenLists = fg.textContent.includes('Hold the walls'); save.qOpen = 0;
      out.firstDayQuest = firstDayShowsQuest && firstDayOpenLists; F.headless = true; __col.newGame('human', 4); S = __col.S; h = S.you; home = S.towns[h.town];
      takeQuest(h, 'charter'); takeQuest(h, 'walls'); S.headless = false;
      // nothing the feed says is lost: the message log keeps it
      toast('test message 42'); out.messageLog = msgLog.some(m => m.text === 'test message 42');
      // the resource bar shows the stockpile of your town
      paintRes(); const rb = document.getElementById('res');
      out.resourceBar = !rb.hidden && rb.textContent.includes(String(Math.floor(home.wood))) && rb.textContent.includes(ageOf(home));
      S.headless = true;
      return out;
    });
    assert.deepEqual(errors, []);
    { const bad = Object.entries(r).filter(([, v]) => v === false).map(([k]) => k); if (bad.length) console.log('failing:', bad.join(', ')); }
    for (const [k, v] of Object.entries(r)) if (typeof v === 'boolean') assert.ok(v, k + ' ' + JSON.stringify(Object.fromEntries(Object.entries(r).filter(([, x]) => typeof x !== 'boolean'))));
    console.log(Object.keys(r).filter(k => typeof r[k] === 'boolean').length + ' economy and quest checks passed ');
    // ---- the overseer, town sounds, building info, the town view and building from it (owner, 2026-11-30: batches 3-4),
    // written by an independent tester from the writing session's stated intent
    const r2 = await page.evaluate(() => {
      const out = {};
      const fresh = seed => { const G = __col.newGame('human', seed); G.monsters = []; G.events = []; G.walkers = []; G.people = []; const t = G.towns[G.you.town]; t.hall = 0; G.headless = false; return [G, G.you, t]; };
      let [G, h, t] = fresh(21);
      const put = (k, dx, dy, ex) => { const b = {k, x: t.x + dx, y: t.y + dy, town: t.i, settlementId: t.id, cd: 0, ...ex}; G.builds.push(b); return b; };
      const said = []; const an0 = announce; announce = s => { said.push(s); return an0(s); };
      const sounds = []; const sfx0 = sfx; sfx = (k, near) => { sounds.push(k); return sfx0(k, near); };
      const house = (dx, dy, ex) => { const b = put('house', dx, dy, ex); houseInit(b); b.occ = 4; return b; };
      const ov = () => { said.length = 0; overseer(); return said.filter(s => /^Overseer:/.test(s)); };
      // two occupied houses without water: one warning naming wells; it does not repeat within 75 s, and does after
      const a = house(200, 0), b = house(-200, 0); a.water = 0; b.water = 0; G.t = 600;
      const w1 = ov(), w2 = ov(); G.t += 40; const w2b = ov(); G.t += 36; const w3 = ov();
      out.overseerWater = w1.length === 1 && /2 houses .* no water/.test(w1[0]) && /well/i.test(w1[0]) && w2.length === 0 && w2b.length === 0 && w3.length === 1; out.ovWater = w1.join();
      a.water = 30; b.water = 30; a.food = 0; b.food = 0; G.t += 80; const f1 = ov();
      out.overseerFood = f1.length === 1 && /hungry/.test(f1[0]) && /farm|bazaar|granary/i.test(f1[0]); out.ovFood = f1.join();
      // one house in need is not enough
      b.food = 30; G.t += 80; out.overseerOneHouseSilent = ov().length === 0;
      a.food = 30; G.t += 80; out.overseerAllWellSilent = ov().length === 0;
      // a villa without furniture: the warning names the real cause
      const v = house(0, 250, {lvl: 3}); v.food = 90; v.water = 90; v.furn = 0; for (const u of linked(t)) { u.furniture = 0; u.wood = 0; }
      G.t += 80; const n1 = ov(); const carp = put('carpenter', 300, 300, {present: 3, staff: 3});
      t.furniture = 20; G.t += 80; const n2 = ov(); t.furniture = 0; t.wood = 0; G.t += 80; const n3 = ov(); t.wood = 100; carp.present = 0; carp.staff = 0; G.t += 80; const n4 = ov();
      out.overseerFurnitureCause = /Build a carpenter/.test(n1[0] || '') && /bazaar/.test(n2[0] || '') && /needs wood/.test(n3[0] || '') && /needs workers/.test(n4[0] || '');
      out.ovFurn = [n1, n2, n3, n4].map(x => x.join()).join(' | ');
      // houses ready to grow while the store holds under 20 wood: build a woodcutter
      G.builds = G.builds.filter(x => x !== v); a.growWhy = 'Need 15 more wood'; t.wood = 5; G.t += 80; const wd = ov();
      t.wood = 25; G.t += 80; const wd2 = ov();
      out.overseerWood = /woodcutter/.test(wd[0] || '') && wd2.length === 0;
      // silent while autoplay runs, and during the first 8 minutes of the guided first day
      a.water = 0; b.water = 0; G.t += 80; G.autoplay = true; const ap = ov(); G.autoplay = false;
      G.tut = tutNewDay(); G.t = 300; G.warned = {}; const td = ov(); G.t = 490; const td2 = ov(); G.tut = null;
      out.overseerQuietTimes = ap.length === 0 && td.length === 0 && td2.length === 1;
      // it runs by itself: within 5 s of sim time a fresh warning appears
      G.warned = {}; said.length = 0; const end = G.t + 6; while (G.t < end) __col.step(1); out.overseerRunsInSim = said.some(s => /^Overseer:/.test(s));
      a.water = 30; b.water = 30;
      // Hear the axe at the tree, the chisel at the quarry, and the fire bell.
      [G, h, t] = fresh(22); h.mode = 'ground';
      const wcB = put('woodcutter', 300, 0, {present: 3, staff: 3}); h.x = wcB.x + 60; h.y = wcB.y;
      const chopping = newWalker(t, 'wood', h, h, {leg: 'chop'});
      sounds.length = 0; for (let k = 0; k < 4; k++) townSounds(); const chop = sounds.filter(s => s === 'chop').length;
      chopping.leg = 'carry'; sounds.length = 0; for (let k = 0; k < 4; k++) townSounds(); const idleQuiet = !sounds.includes('chop');
      G.walkers.splice(G.walkers.indexOf(chopping), 1);
      const qB = put('quarry', -300, 0, {present: 8, staff: 8}); h.x = qB.x + 60; h.y = qB.y; sounds.length = 0; for (let k = 0; k < 4; k++) townSounds();
      out.workSounds = chop >= 1 && chop <= 2 && idleQuiet && sounds.includes('chisel');
      const fb = put('farm', 0, 500, {present: 6}); G.t = 100; const p0 = C.FIRE_P; C.FIRE_P = 1; fb.risk = C.FIRE_SAFE + 5; sounds.length = 0; stepFires(); C.FIRE_P = p0;
      out.fireBell = !!fb.fire && sounds.includes('bell');
      // a trader goes out with furniture alone when the stalls hold under 5 food and the store has 5+ furniture
      [G, h, t] = fresh(23); const mk = put('market', 0, 300, {staff: 4, store: 0}); const cot = house(150, 300, {lvl: 2}); cot.food = houseMax(cot); cot.furn = 0;
      for (const u of linked(t)) u.furniture = 0; t.furniture = 12; dispatch(); const tr = G.walkers.find(w => w.k === 'food');
      const alone = !!tr && tr.load === 0 && tr.furn === 12; for (let k = 0; k < 3000 && G.walkers.includes(tr); k++) stepWalkers(.1);
      mk.out = null; mk.next = 0; for (const u of linked(t)) u.furniture = 0; t.furniture = 4; dispatch(); const none = !G.walkers.some(w => w.k === 'food');
      out.furnitureTraderAlone = alone && cot.furn === 10 && none;
      [G, h, t] = fresh(23);
      put('market', 0, 300, {staff: 4, store: 30});
      const onTheWay = house(60, 300), hungriest = house(400, 300);
      onTheWay.food = 26; hungriest.food = 0; dispatch();
      const fullCart = G.walkers.find(w => w.k === 'food');
      for (let k = 0; k < 500 && G.walkers.includes(fullCart); k++) stepWalkers(.1);
      out.carrierKeepsSuppliesForItsStop = fullCart?.stop === hungriest && hungriest.food === 30 && onTheWay.food === 26;
      [G, h, t] = fresh(23);
      put('market', 0, 300, {store: 30}); put('well', 0, 100);
      const smallHouse = house(150, 200); smallHouse.occ = 1; smallHouse.food = smallHouse.water = 29;
      dispatch(); for (let k = 0; k < 300; k++) stepWalkers(.1);
      out.lightlyOccupiedHouseGetsTimelyService = smallHouse.food === 30 && smallHouse.water === 30
        && smallHouse.fedT === G.t && smallHouse.wateredT === G.t;
      // beside a house the K action no longer offers a house upgrade: it falls through to the town
      [G, h, t] = fresh(24); const hk = house(t.r * .5, 0, {owner: h.id}); h.x = hk.x + 30; h.y = hk.y; const ut = upgradeTarget(h);
      out.noHouseUpgradeAction = !!ut && !/^house/.test(ut.label) && /age|town/.test(ut.label); out.utLabel = ut && ut.label;
      // building info in the town view: a house says what it holds and its first missing need; workplaces their crew
      [G, h, t] = fresh(25); h.mode = 'ground';
      const hi = house(250, 0); const info = p => { closeMenu(); inspectAt(p); return menu ? {title: menu.title, body: menu.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')} : null; };
      const i1 = info(hi); hi.wateredT = G.t; const i2 = info(hi); hi.fedT = G.t; hi.food = 5; const i3 = info(hi); hi.food = 30; hi.water = 30; hi.growWhy = 'Need 12 more wood'; const i4 = info(hi);
      hi.growWhy = null; hi.good = 10; const i5 = info(hi); hi.lvl = 2; hi.furn = 0; hi.food = 60; hi.water = 60; const i6 = info(hi);
      out.inspectHouse = /Hut \(level 1\)/.test(i1.title) && /People 4 of 5/.test(i1.body) && /Food/.test(i1.body) && /Water/.test(i1.body) && /Next: a cottage/.test(i1.body) && /20 wood/.test(i1.body)
        && /well carrier/.test(i1.body) && /bazaar trader/.test(i2.body) && /half full/.test(i3.body) && /materials/.test(i4.body) && /Growing: 10 of 20 s/.test(i5.body)
        && /Cottage \(level 2\)/.test(i6.title) && /Furniture 0 of 10/.test(i6.body) && /furniture from a carpenter/.test(i6.body);
      out.inspectTexts = [i1, i2, i3, i4, i5, i6].map(x => x && x.body.replace(/\s+/g, ' ').slice(-90)).join(' || ');
      const fm = put('farm', -250, 0, {present: 3, grow: 30}); const ifm = info(fm); const cp = put('carpenter', 0, 250, {present: 2, made: 40}); const icp = info(cp); const bz = put('market', 0, -250, {present: 4, store: 120}); const ibz = info(bz);
      out.inspectWorkplaces = /Workers 3 of 6/.test(ifm.body) && /Field 50% grown/.test(ifm.body) && /Made 40 furniture/.test(icp.body) && /Workers 2 of 3/.test(icp.body) && /Food on the stalls 120 of 300/.test(ibz.body);
      closeMenu(); const ml = msgLog.length; inspectAt({x: t.x + 5000, y: t.y + 5000}); out.inspectNothing = !menu && msgLog.slice(ml).some(m => m.text === 'Nothing built there.');
      // the town view: opens over the nearest own town, the hero cannot be steered, zoom stays in 0.28-0.9, U again returns
      [G, h, t] = fresh(26); h.mode = 'ground'; h.x = t.x + 300; h.y = t.y; townView = null; toggleTownView();
      const opened = !!townView && Math.hypot(townView.x - t.x, townView.y - t.y) < 1 && G.cam.zoom === .5 && cam.pitch === 1;
      zoomBy(.1); const zmin = G.cam.zoom; zoomBy(50); const zmax = G.cam.zoom; toggleTownView();
      out.townViewToggles = opened && Math.abs(zmin - .28) < 1e-9 && Math.abs(zmax - .9) < 1e-9 && townView === null && G.cam.zoom === 1;
      h.mode = 'climb'; toggleTownView(); const noClimb = townView === null; h.mode = 'ground';
      toggleTownView(); hurtHuman(h, 5, 'beast'); out.townViewEnds = noClimb && townView === null;
      openTown(t, 'Hall'); const look = menu && menu.items.find(i => /^Look over the town/.test(i.label)); if (look) look.act(); out.hallLooksOver = !!look && !!townView; townView = null; closeMenu();
      // building from the town view: the menu is for the view's centre; a choice sends the hero; it is paid on arrival
      [G, h, t] = fresh(27); h.mode = 'ground'; h.x = t.x; h.y = t.y; h.gold = 500; t.wood = 500; t.stone = 500; G.towns.forEach(x => { x.wood = 500; x.stone = 500; });
      let site = null; for (let r = t.r + 80; r < ringR(t) - 40 && !site; r += 40) for (let a2 = 0; a2 < 6.28 && !site; a2 += .4) { const x = t.x + Math.cos(a2) * r, y = t.y + Math.sin(a2) * r; const hx = h.x, hy = h.y; h.x = x; h.y = y; if (canBuild(h, 'well') === null && Math.hypot(x - t.x, y - t.y) > 250) site = {x, y}; h.x = hx; h.y = hy; }
      toggleTownView(); townView.x = site.x; townView.y = site.y; openBuild(); const title = menu && menu.title; closeMenu();
      const g0 = h.gold, s0 = stockOf(t, 'stone'), ok = build(h, 'well'); const ordered = ok && !!h.order && h.gold === g0 && stockOf(t, 'stone') === s0 && !G.builds.some(b => b.k === 'well' && Math.hypot(b.x - site.x, b.y - site.y) < 5);
      let secs = 0; while (h.order && secs < 120) { __col.step(6); secs += .1 * 6 * C.DT / .1; }
      while (h.job && secs < 200) { __col.step(30); secs += 30 * C.DT; }
      const wb = G.builds.find(b => b.k === 'well' && Math.hypot(b.x - site.x, b.y - site.y) < 40);
      out.buildFromTownView = title === 'Build in the middle of the view' && ordered && !!wb && h.gold === g0 - C.COST.well && stockOf(t, 'stone') <= s0 - C.RES_COST.well.stone + 2;
      out.tvBuild = [title, ok, ordered, !!wb, g0 - h.gold, Math.round(s0 - stockOf(t, 'stone')), Math.round(secs)].join();
      // a bad spot is refused before the hero walks; climbing cancels a standing order
      townView.x = t.x + 30000; townView.y = t.y; const bad = build(h, 'well') === false && !h.order;
      let site2 = null; for (let r = t.r + 80; r < ringR(t) - 40 && !site2; r += 40) for (let a3 = 0; a3 < 6.28 && !site2; a3 += .4) { const x = t.x + Math.cos(a3) * r, y = t.y + Math.sin(a3) * r; const hx = h.x, hy = h.y; h.x = x; h.y = y; if (canBuild(h, 'woodcutter') === null && Math.hypot(x - hx, y - hy) > 300) site2 = {x, y}; h.x = hx; h.y = hy; }
      townView.x = site2.x; townView.y = site2.y; build(h, 'woodcutter'); const had = !!h.order; h.mode = 'climb'; stepOrder(); h.mode = 'ground';
      out.townViewOrderRules = bad && had && !h.order; out.tvRules = [bad, had, !h.order].join(); townView = null;
      // outside the town view, building is at the hero's feet as before
      h.order = null; h.gold = 500; h.x = site2.x; h.y = site2.y; const direct = build(h, 'woodcutter'); out.buildOutsideUnchanged = direct && !h.order && !!h.job;
      // a bot hero holding the horn builds its town once the giant is awake, not before (2026-11-30, bots.js)
      { const B = __col.newGame('human', 29); B.monsters = []; B.events = []; B.t = 200; const bt = B.towns[1], bh = B.humans.find(x => x.hero && x.town === 1);
        const tryShop = awake => { B.g.awake = awake; bh.job = null; bh.horse = {hp: 1, max: 1}; bh.horn = true; bh.gold = 500; bh.x = bt.x; bh.y = bt.y; for (const u of linked(bt)) { u.wood = 500; u.stone = 500; u.food = 500; } botHeroShop(bh, bt); return !!bh.job; };
        const asleep = tryShop(false), awake = tryShop(true); out.hornHolderBuildsWhenAwake = !asleep && awake; out.hornBuild = [asleep, awake, botWant(bt)].join(); }
      // in the town view the A and X buttons look and build (touch matches keys); outside they are unchanged
      { [G, h, t] = fresh(30); h.mode = 'ground'; h.x = t.x; h.y = t.y; h.job = null; const outA = humanCtx(h).A.l; put('woodcutter', 20, 0, {present: 3}); townView = {x: t.x, y: t.y}; const c = humanCtx(h);
        closeMenu(); humanAct(h, 'A'); const lookMenu = menu && menu.title; closeMenu(); humanAct(h, 'X'); const buildMenu = menu && menu.title; closeMenu(); townView = null; const backA = humanCtx(h).A.l;
        out.townViewButtons = c.A.l === 'Look' && c.X.l === 'Build here' && lookMenu === 'Woodcutter' && buildMenu === 'Build in the middle of the view' && outA !== 'Look' && backA === outA; out.tvBtn = [outA, c.A.l, c.X.l, lookMenu, buildMenu].join(); }
      {
        [G, h, t] = fresh(3);
        const farm = put('farm', 200, 100, {present: 6, harvT: C.FARM_HARVEST - 1, work: C.FARM_HARVEST - 1, workT: C.FARM_HARVEST - 1});
        const outposts = [foundVillage(t.i, t.x + 1100, t.y), foundVillage(t.i, t.x - 1100, t.y)];
        const recipients = [t, ...outposts];
        const granaries = recipients.map(u => ({k: 'granary', x: u.x, y: u.y, town: u.i, settlementId: u.id, staff: 5}));
        const enemy = G.towns.find(u => u.i !== t.i);
        G.builds.push(...granaries, {...granaries[1], x: granaries[1].x + 35}, {...granaries[1], town: enemy.i, settlementId: enemy.id});
        recipients.forEach((u, i) => { u.hall = [6, 3, 9][i]; u.food = 0; });
        stepFarms(1);
        const carts = G.walkers.filter(w => w.k === 'harvest');
        for (let k = 0; k < 2500 && G.walkers.some(w => w.k === 'harvest'); k++) stepWalkers(.1);
        out.harvestSharedByPopulation = carts.length === 3 && carts.reduce((sum, w) => sum + w.load, 0) === C.FARM_YIELD
          && t.food === 50 && outposts[0].food === 25 && outposts[1].food === 75;
        G.t = outposts[0].roadAt - 1; stepTownRoads(); const beforeRoad = !linked(t).includes(outposts[0]);
        G.t++; stepTownRoads(); const nRoads = G.links.length; stepTownRoads();
        out.outpostsConnectAfter15Seconds = beforeRoad && nRoads === 2 && G.links.length === nRoads
          && outposts.every(u => linked(t).includes(u) && onRoad(u.x, u.y));
      }
      {
        [G, h, t] = fresh(3);
        const site = villageSite(t); h.x = site.x; h.y = site.y; h.gold = 1000; t.wood = 60; t.food = 0;
        const built = build(h, 'outpost'); if (built) stepJob(h, 30);
        out.outpostNeedsNoFood = built && t.wood === 0 && t.food === 0 && G.events.some(e => e.k === 'caravan' && e.site);
      }
      {
        [G, h, t] = fresh(3);
        const full = put('market', 850, 0, {present: 4, store: 260});
        const empty = put('market', 0, 180, {present: 4, store: 0});
        put('granary', 250, 0, {present: 5}); put('granary', 0, 250, {present: 5});
        t.food = 4; const needy = house(100, 180); needy.food = 0; dispatch();
        for (let k = 0; k < 100; k++) stepWalkers(.1);
        const reachedStalls = empty.store === 4 && full.store === 260; dispatch();
        for (let k = 0; k < 100; k++) stepWalkers(.1);
        out.smallFoodLoadsReachHouses = reachedStalls && needy.food === 4;
      }
      {
        [G, h, t] = fresh(3);
        const bazaar=put('market', 0, 300, {store: 12});
        const near = house(60, 300), far = house(400, 300);
        near.food = far.food = 0; near.fedT = G.t - 5; far.fedT = G.t - 40;
        dispatch(); for (let k = 0; k < 400; k++) stepWalkers(.1);
        const farServedFirst = near.food === 0 && far.food === 12;
        G.t+=60;bazaar.store=12;dispatch();for(let k=0;k<400;k++)stepWalkers(.1);
        out.longestUnservedHouseGetsFirstShare = farServedFirst && near.food===12 && far.food===12;
      }
      {
        [G, h, t] = fresh(3);
        const a = buildSite('granary',{x:t.x+240,y:t.y+100}), bounds = buildBounds('granary',a);
        const wc = buildBounds('woodcutter',a), quarry = buildBounds('quarry',a);
        out.buildingFootprintsReserveTiles = bounds.right-bounds.left === 3*BUILD_TILE && bounds.bottom-bounds.top === 2*BUILD_TILE
          && [wc,quarry].every(r=>r.right-r.left===2*BUILD_TILE&&r.bottom-r.top===2*BUILD_TILE)
          && buildOverlap('house',{x:a.x+BUILD_TILE,y:a.y},{...a,k:'granary'})
          && !buildOverlap('granary',a,{...a,x:a.x+3*BUILD_TILE,k:'granary'});
        const draw = drawPlacementTile, tiles = [];
        drawPlacementTile = (_p3,p)=>tiles.push(p); try{drawFootprint(()=>null,'granary',a,'','')}finally{drawPlacementTile=draw}
        out.overviewDrawsGranaryTiles = tiles.length === 6 && tiles.every(p=>p.x>bounds.left&&p.x<bounds.right&&p.y>bounds.top&&p.y<bounds.bottom);
        const hall=housingTile(t),end={x:hall.x+3*BUILD_TILE,y:hall.y},near={x:hall.x,y:hall.y+BUILD_TILE},far={x:hall.x+3*BUILD_TILE,y:near.y};
        const needed=/road/.test(housingWhy(h,near)), gold=t.gold, food=t.food, stone=t.stone;
        h.x=hall.x;h.y=hall.y;startPlacing(h,'road');townView.x=hall.x;townView.y=hall.y;confirmPlacing(h);
        townView.x=end.x;townView.y=end.y;confirmPlacing(h);
        out.freeRoadEnablesHousing=needed&&townStreets(t).size===4&&!housingWhy(h,near)&&t.gold===gold&&t.food===food&&t.stone===stone
          && streetRoute(t,near,far).length===4;
        h.x=near.x;h.y=near.y;h.gold=0;startPlacing(h,'house');
        townView.x=near.x;townView.y=near.y;confirmPlacing(h);
        townView.x=far.x;townView.y=far.y;confirmPlacing(h);
        const planned = h.housingQueue?.length === 4 && !h.job;
        for(let i=0;i<55;i++)__col.step(60);
        out.housingZoneBuildsItsPlots = planned && housingTiles(near,far).every(p=>housesOf(t).some(b=>b.x===p.x&&b.y===p.y))
          && t.gold === gold&&t.food===food-4*5;
        townView=null;
      }
      {
        [G, h, t] = fresh(3);
        const outpost = foundVillage(t.i,t.x+1600,t.y);
        const home = {k:'house',x:outpost.x+150,y:outpost.y,town:t.i,settlementId:outpost.id};
        houseInit(home);home.occ=2;home.food=2;
        const stall={k:'market',x:outpost.x,y:outpost.y,town:t.i,settlementId:outpost.id,present:0};
        G.builds.push(home);
        const none=houseService(home,'food',serviceProviders(t.i,'food'));
        G.builds.push(stall);const idle=houseService(home,'food',serviceProviders(t.i,'food'));
        stall.present=1;const empty=houseService(home,'food',serviceProviders(t.i,'food'));
        outpost.food=60;stall.store=24;
        newWalker(outpost,'grain',outpost,stall,{to:stall,load:12});
        townView={x:outpost.x,y:outpost.y};openOverseer();
        const flow=menu.title==='Overseer of '+outpost.name&&/Store 60 · on the way to bazaars 12 · at the stalls 24 · 1 low pantry/.test(menu.body);
        menu.items.find(i=>i.label==='Show food coverage').act();
        const waiting=townView.service==='food'&&!menu;
        home.food=30;home.fedT=G.t;
        const supplied=houseService(home,'food',serviceProviders(t.i,'food'));
        inspectAt(home);const inspection=/Food coverage<\/b> Supplied/.test(menu.body);closeMenu();townView=null;
        out.overseerShowsActualOutpostCoverage=flow&&waiting&&inspection&&none.status==='blocked'&&idle.status==='blocked'&&empty.status==='waiting'&&supplied.status==='ready';
      }
      announce = an0; sfx = sfx0; G.headless = true; return out;
    });
    for (const [k, v] of Object.entries(r2)) if (typeof v === 'boolean') assert.ok(v, k + ' ' + JSON.stringify(Object.fromEntries(Object.entries(r2).filter(([, x]) => typeof x !== 'boolean'))));
    // the town view driven by keys, with the frame loop running: U opens it, the move keys pan the view and not the hero,
    // J opens the building info, L the build menu, climbing ends it, U returns
    await page.evaluate(() => { const G = __col.newGame('human', 28); G.headless = false; G.monsters = []; G.events = []; while (G.t < OPENING.len + 3) __col.step(10); G.you.mode = 'ground'; });
    await page.waitForTimeout(300);
    await page.keyboard.press('u'); const k1 = await page.evaluate(() => ({on: !!townView, x: townView && townView.x, hx: __col.S.you.x, hy: __col.S.you.y}));
    await page.keyboard.down('d'); await page.waitForTimeout(600); await page.keyboard.up('d');
    const k2 = await page.evaluate(() => ({x: townView && townView.x, y: townView && townView.y, hx: __col.S.you.x, hy: __col.S.you.y}));
    await page.evaluate(() => { const t = __col.S.towns[__col.S.you.town]; townView.x = t.x; townView.y = t.y; const b = {k: 'woodcutter', x: t.x + 20, y: t.y, town: t.i, settlementId: t.id, cd: 0, present: 3}; __col.S.builds.push(b); });
    await page.keyboard.press('j'); const k3 = await page.evaluate(() => menu && menu.title); await page.evaluate(() => closeMenu());
    await page.keyboard.press('l'); const k4 = await page.evaluate(() => menu && menu.title); await page.evaluate(() => closeMenu());
    await page.keyboard.press('u'); const k5 = await page.evaluate(() => townView === null);
    await page.keyboard.press('u'); const k6on = await page.evaluate(() => { const h = __col.S.you; if (!mount(h, 0)) { h.mode = 'climb'; h.leg = 0; h.cl = {x: 10, y: 1.5, face: 1, grab: null, vy: 0, fall: false, from: 0, move: null, path: null}; } return !!townView && h.mode === 'climb'; }); await page.waitForTimeout(400); const k6 = k6on && await page.evaluate(() => townView === null);
    await page.evaluate(() => { const h = __col.S.you; h.mode = 'ground'; h.cl = null; __col.S.headless = true; townView = null; });
    const keys = {townViewKeyU: k1.on, townViewPansNotHero: k2.x !== k1.x && Math.hypot(k2.hx - k1.hx, k2.hy - k1.hy) < 1, townViewKeyJ: k3 === 'Woodcutter', townViewKeyL: k4 === 'Build in the middle of the view', townViewKeyUBack: k5, townViewClimbEnds: k6};
    for (const [k, v] of Object.entries(keys)) assert.ok(v, k + ' ' + JSON.stringify({k1, k2, k3, k4}));
    assert.deepEqual(errors, []);
    console.log(Object.keys(r2).filter(k => typeof r2[k] === 'boolean').length + Object.keys(keys).length + ' overseer, town view and building info checks passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
