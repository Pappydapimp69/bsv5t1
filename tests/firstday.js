// Colossus: the first day as open chapters. Rule checks, then a player that follows only what is drawn (the tracked
// goal's mark, landmark lights, beasts and crystals it can see, the buttons the journal names) plays the whole day
// on three seeds; the time to finish and the longest stretch without progress are logged (GPTBS demo-disc#E51).
// Run: node tests/firstday.js   (add --quick to skip the playthroughs, --one for one seed, --auto to also time the giant's
// waking in a full autoplay match with the guided day on)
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
      const day = seed => { save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; S.t = OPENING.len + 2; return S; };
      const tick = n => { for (let i = 0; i < (n || 1); i++) __col.step(1); };
      // morning: one marked goal; banking the crystal opens Your town (2026-12-01: first after the crystal, and required)
      // with only the charter quest among the town goals, the land goals open beside it as optional, nothing granted
      let S = day(3), h = S.you; tick();
      out.morning = S.tut.ch === 0 && tutGoals().map(g => g.id).join() === 'crystal' && !!tutTracked();
      const g0 = h.gold, c0 = h.crystals; h.crystals += 1; tick(2);
      out.townOpens = S.tut.ch === 1 && CHAPTERS[1].name === 'Your town' && tutOpen('charter') && !tutOpen('house') && !tutOpen('job') && h.gold === g0 && h.crystals === c0 + 1;
      out.landSideGoals = ['shrine', 'rest', 'discover', 'map'].every(id => tutOpen(id) && tutGoal(id).side) && !S.tut.open.barracks;
      // the land goals never gate the chapter; every town goal is needed
      for (const id of ['talent', 'dodge', 'rest', 'shrine', 'discover', 'map', 'horse']) { S.tut.open[id] = S.t; S.tut.done_[id] = S.t; }
      tick(2); out.townNeeded = S.tut.ch === 1;
      const TOWN = ['charter', 'roads', 'house', 'taxes', 'job', 'woodcutter', 'well', 'farm', 'granary', 'bazaar', 'look', 'grow', 'overseer', 'carpenter', 'furniture', 'villa', 'harvest'];
      // goals appear in context: the next town goal only once the one before is done
      out.houseWaitsForCharter = !tutOpen('house'); S.tut.done_.charter = S.t; tick(2);
      const roadsFirst=tutOpen('roads')&&!tutOpen('house');S.tut.done_.roads=S.t;tick(2);out.houseAfterRoads=roadsFirst&&tutOpen('house')&&!tutOpen('taxes');
      const town=S.towns[h.town];h.gold=town.gold=town.food=0;S.tut.lastProgress=S.t;S.t+=170;tick();const early=town.food===0;
      S.t+=20;tick();const lent=town.food===C.RES_COST.house.food;
      town.food=0;S.t+=400;tick();out.stuckLoan=early&&lent&&town.food===0&&h.gold===0;
      for (const id of TOWN) { S.tut.open[id] = S.tut.open[id] || S.t; S.tut.done_[id] = S.t; }
      tick(2); out.giantOpens = S.tut.ch === 2 && tutOpen('chain') && tutOpen('barracks') && h.gold === 0;
      // goals appear in context: the soldier goal only once a barracks stands
      out.soldierWaits = !tutOpen('soldier');
      // the giant is last: chains closed to rival towns and waves held through Your town (however long), then open in The giant
      const S2 = day(4); S2.t = 500; tick(120); out.wavesHeld = S2.tut.ch < 2 && (S2.waves || []).every(w => w.n === 0);
      S2.humans[3].horn = 1; out.chainsShut = !chainsOpen();
      S2.tut.ch = 2; out.chainsOpenLate = chainsOpen();
      // the knee ends the day; Skip ends it too
      for (const id of ['chain', 'climb', 'knee']) { S2.tut.open[id] = S2.t; } S2.tut.done_.knee = S2.t; tick(2); out.kneeEnds = !tutActive() && save.firstDay === 1;
      const S3 = day(5); tick(); tutFinish(); out.skip = !tutActive() && save.firstDay === 1;
      // safe from wolves until you take the job or strike
      const S4 = day(6); tick(); out.safeAtFirst = tutProtect(); humanAct(S4.you, 'A'); out.airSwingStaysSafe = tutProtect();
      S4.monsters.push({id: 990, kind: 'wolf', x: S4.you.x + 20, y: S4.you.y, hx: 0, hy: 0, hp: 30, max: 30, atk: 1, gold: 0, xp: 0, r: 13, cd: 9}); S4.you.cd = 0; humanAct(S4.you, 'A'); out.fightEndsSafety = !tutProtect();
      return out;
    });
    for (const [k, v] of Object.entries(r)) assert.ok(v, k);
    console.log(Object.keys(r).length + ' first-day rule checks passed');
    if (process.argv.includes('--quick')) { assert.deepEqual(errors, []); return; }

    // the drawn-cues player (2026-12-01: adapted to the town chapter). It follows the light (the tracked goal's mark), reads
    // what the journal, the build menu (tabs, greyed items and their reasons), the placement overlay and the overseer show,
    // and builds through the real flow: Build menu, tab, item, then X at the ghost. When the ghost's spot is refused it
    // walks to the nearest green cell of the overlay. Materials it lacks it buys at its bazaar, as the menu offers.
    // After the day, autoplay takes the hero and the match runs on until the giant wakes.
    const runPlay = (seeds, usePointer, debug) => page.evaluate(([seeds, usePointer, debug]) => {
      const res = [], dbg = debug ? [] : null;
      for (const seed of seeds) {
        save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; const h = S.you;
        const town = S.towns[h.town]; let wander = null, prog = S.t, gap = 0, gapTown = 0, loans = 0, ch1At = null, ch2At = null, raidsEarly = [], spotFor = {}, bought = {wood: 0, stone: 0};
        const sr0 = startRaid; startRaid = function (t, msg) { if (tutChapter() < 2 && t && t.i === h.town) raidsEarly.push(Math.round(S.t) + ' ' + String(msg).slice(0, 40)); return sr0.apply(this, arguments); };
        const menuPick = re => { const it = menu && menu.items.find(i => re.test(i.label) && !i.why); if (it) it.act(); closeMenu(); return !!it; };
        const goTo = p => { h.tx = p.x; h.ty = p.y; };
        const KIND = {house: 'house', taxes: 'taxoffice', woodcutter: 'woodcutter', well: 'well', farm: 'farm', granary: 'granary', bazaar: 'market', carpenter: 'carpenter', barracks: 'barracks'};
        const has = k => S.builds.some(b => b.k === k && b.town === h.town && b.hp !== 0) || (h.job && h.job.k === k) || (h.order && h.order.k === k);
        const matWhy = w => /more (wood|stone)|wood|stone/.test(w || '') && !/gold/.test(w || '');
        while (tutActive() && S.t < 3600 && !S.over) {
          if (h.dead) { __col.step(30); continue; }
          if (h.picks > 0) takeTalent(h, talentChoices(h)[0]);
          if (tutOpen('map')) S.tut.mapOpened = true;
          const tr = usePointer ? tutTracked() : null, kind = tr && KIND[tr.id];
          const inTown = townAt(h) === town;
          if (inTown) {
            if (tutOpen('charter')) { openTown(town, 'Board'); menuPick(/^New quest · A town of our own/); }
            if (tutJob()) { openTown(town, 'Board'); menuPick(/^Task · Slay 3/); }
            if (h.quest && h.quest.done) { openTown(town, 'Board'); menuPick(/^Claim/); }
            const spare = h.gold - Math.max(0, ...tutGoals().filter(g => g.cost && g.ch === 1 && !g.side).map(g => g.cost()));
            if (tutOpen('horse') && !h.horse && spare >= C.HORSE_COST) { openTown(town, 'Shop'); menuPick(/^Horse/); }
          }
          // materials the greyed build item or the goal's hint names, bought at your bazaar (the Hall offers them once it stands)
          if (civicOn(town, 'market')) {
            const w = kind && !has(kind) ? canBuild(h, kind) : '', st = stockOf(town, 'stone'), wd = stockOf(town, 'wood');
            const want = matWhy(w) ? (/stone/.test(w) ? 'stone' : 'wood') : tr && tr.id === 'villa' && st < 40 ? 'stone' : tr && (tr.id === 'grow' || tr.id === 'villa' || tr.id === 'furniture') && wd < 25 ? 'wood' : null;
            if (want) { openTown(town, 'Hall'); if (menuPick(new RegExp('^Buy ' + C.BUY_N + ' ' + want))) bought[want] += C.BUY_N; }
          }
          if (h.horse && !h.riding && !h.rodeOnce) toggleRide(h);
          const foe = S.monsters.filter(m => Math.hypot(m.x - h.x, m.y - h.y) < m.r + 45 && (m.tut || !m.camp)).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
          let did = false;
          if (h.mode === 'ground' && foe) { if (foe.wind && foe.wind.id === h.id && foe.wind.t > foe.wind.dur * .55) humanDodge(h); else if (h.cd <= 0) { if (tutOpen('heavy') && foe.hp <= h.atk * 2.5) heavyStrike(h, 1); else humanAct(h, 'A'); } did = true; }
          const bar = tutBarracks(h);
          if (!did && h.mode === 'ground') {
            const pn = poiNear(h), act = pn && poiAct(h), want = pn && (pn.k === 'shrine' && tutOpen('shrine') || (pn.k === 'spring' || pn.k === 'stones') && tutOpen('rest') || pn.k === 'herb' && h.hp < h.max * .6);
            if (act && !act.why && want) { usePoi(h, pn); closeMenu(); did = true; }
          }
          // look over your town and tap your house; ask the overseer: both from the town view
          if (!did && tr && tr.id === 'look' && h.mode === 'ground') { toggleTownView(); const b = tr.target(h); townView.x = b.x; townView.y = b.y; inspectAt(townView); closeMenu(); toggleTownView(); did = true; }
          if (!did && tr && tr.id === 'overseer' && h.mode === 'ground') { toggleTownView(); openOverseer(); closeMenu(); toggleTownView(); did = true; }
          if(!did&&tr?.id==='roads'&&h.mode==='ground'){
            const hall=housingTile(town);
            const end=STREET_SIDES.map(([dx,dy])=>({x:hall.x+dx*3*BUILD_TILE,y:hall.y+dy*3*BUILD_TILE}))
              .find(p=>streetTiles(hall,p).every(tile=>!streetWhy(h,town,tile)));
            openBuild('Housing');if(end&&menuPick(/^Road – free/)){
              townView.x=hall.x;townView.y=hall.y;humanAct(h,'X');townView.x=end.x;townView.y=end.y;humanAct(h,'X');toggleTownView();
            }
            did=true;
          }
          // a building goal: at the mark, through the menu and the ghost
          if (!did && kind && !has(kind) && h.mode === 'ground' && !h.job) {
            const p = spotFor[tr.id] || tr.target(h);
            if (Math.hypot(p.x - h.x, p.y - h.y) < 60 && h.tx == null) {
              const why = kind === 'house' ? housingWhy(h, housingTile(h)) : canBuild(h, kind);
              if (!why) { openBuild(buildTabOf(kind)); const label = kind === 'house' ? 'Housing zone' : bName({k: kind}); const it = menu.items.find(i => !i.tab && i.label.startsWith(label + ' –'));
                if (it && !it.why) { it.act(); humanAct(h, 'X'); if (kind === 'house') { humanAct(h, 'X'); toggleTownView(); } } closeMenu(); did = true; }
              else if (!/gold|wood|stone|food|Finish/.test(why)) { startPlacing(h, kind); const c = placeCells(h, kind).filter(c => c.ok && (kind !== 'house' || !housingWhy(h, housingTile(c)))).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; cancelPlacing(h, true); if (kind === 'house') toggleTownView(); if (c) spotFor[tr.id] = {x: c.x, y: c.y}; }
            }
          }
          if (!did && bar && Math.hypot(bar.x - h.x, bar.y - h.y) < 120) { if (tutOpen('soldier') && h.gold >= ARMY.SOLDIER) { openBarracks(bar); menuPick(/^Train a soldier/); } if (tutOpen('order') && trainedCount(bar)) { openBarracks(bar); menuPick(/^Defend giant/); } }
          if (!did && tutOpen('chain') && h.mode === 'ground' && footChain(h)) { humanAct(h, 'A'); did = true; }
          if (!did && tutOpen('climb') && h.mode === 'ground' && nearFoot(h) >= 0) { humanAct(h, 'B'); did = true; }
          S.autoplay = h.mode === 'climb';
          if (!did && h.mode === 'ground' && !h.job && !h.order) {
            // where to go: the tracked mark (unless it costs more than you have), else a landmark light, else a visible crystal or beast to earn from, else wander
            const tg = tr && (spotFor[tr.id] || tr.target(h));
            const lm = tutLandmarks().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
            const cr = S.crystals.filter(c => Math.hypot(c.x - h.x, c.y - h.y) < 900).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
            const need = tutGoals().some(g => g.cost && !g.side && buildGold(h,town) < g.cost());
            const prey = need && S.monsters.filter(m => !m.camp && !m.elite && m.kind !== 'troll' && Math.hypot(m.x - h.x, m.y - h.y) < 1500).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
            if (packCount(h) >= packCap(h) - 1 || h.hp < h.max * .35) goTo(town);
            else if (tg && !(tr.cost && buildGold(h,town) < tr.cost())) goTo(tg);
            else if (cr) goTo(cr); else if (prey) goTo(prey);
            else if (lm) goTo(lm);
            else if (tg) goTo(tg);
            else { if (!wander || Math.hypot(wander.x - h.x, wander.y - h.y) < 60) wander = {x: town.x + Math.cos(S.t) * 1800, y: town.y + Math.sin(S.t) * 1800}; goTo(wander); }
          }
          __col.step(15);
          if (dbg && S.t % 20 < .26) dbg.push(Math.round(S.t) + ' tr ' + (tr && tr.id) + ' @' + Math.round(h.x) + ',' + Math.round(h.y) + ' tx ' + Math.round(h.tx || 0) + ',' + Math.round(h.ty || 0) + ' gold ' + h.gold + ' job ' + (h.job && h.job.k) + ' order ' + (h.order && h.order.k) + ' placing ' + h.placing + ' mode ' + h.mode + ' why ' + (kind && canBuild(h, kind)));
          if (S.tut.ch >= 1 && ch1At == null) ch1At = S.t;
          if (S.tut.ch >= 2 && ch2At == null) ch2At = S.t;
          if (S.tut && S.tut.lastProgress !== prog) { const d = S.tut.lastProgress - prog; gap = Math.max(gap, d); if (S.tut.ch <= 1 || ch2At === S.t) gapTown = Math.max(gapTown, d); prog = S.tut.lastProgress; }
          loans = Object.keys((S.tut && S.tut.lent) || {}).length;
        }
        const dayEnd = S.t, finished = !tutActive(), done = Object.entries(S.tut.done_).map(([k, v]) => k + '@' + Math.round(v)).join(' '), open = tutGoals().map(g => g.id).join('/');
        if (ch2At == null) gapTown = Math.max(gapTown, S.t - prog);
        // the rest of the match on autoplay, until the giant wakes
        S.autoplay = true; let wake = S.g.awake ? S.t : null;
        while (wake == null && S.t < 5400 && !S.over) { __col.step(150); if (S.g.awake) wake = S.t; }
        S.autoplay = false; startRaid = sr0;
        const m = v => v == null ? null : Math.round(v / 6) / 10;
        res.push({seed, finished, townChapterMin: ch2At == null ? null : m(ch2At - ch1At), townDoneAtMin: m(ch2At), dayMin: m(dayEnd), longestGapTownMin: m(gapTown), longestGapMin: m(Math.max(gap, finished ? 0 : dayEnd - prog)), loans, raidsBeforeGiantChapter: raidsEarly, bought, giantWakesMin: m(wake), over: S.over ? S.over.text : null, open, done});
      }
      return dbg ? res.concat(dbg) : res;
    }, [seeds, usePointer, debug]);
    // a full autoplay match with the guided day on: autoplay plays the hero from the start
    const runAuto = seeds => page.evaluate(seeds => seeds.map(seed => {
      save.firstDay = 0; save.noFly = 1; start('human', seed, true); closeMenu(); const S = __col.S; S.headless = true; S.autoplay = true;
      let wake = null, ch2 = null; while (wake == null && S.t < 5400 && !S.over) { __col.step(150); if (ch2 == null && tutChapter() >= 2) ch2 = S.t; if (S.g.awake) wake = S.t; }
      const m = v => v == null ? null : Math.round(v / 6) / 10;
      return {seed, giantWakesMin: m(wake), chapterAtWake: tutChapter(), townChapterDoneMin: m(ch2), dayDone: !tutActive()};
    }), seeds);
    const seeds = process.argv.includes('--one') ? [11] : [11, 12, 13];
    const play = await runPlay(seeds, true, !!process.env.FD_DEBUG);
    for (const d of play.filter(x => typeof x === 'string')) console.log(d);
    play.splice(0, play.length, ...play.filter(x => typeof x === 'object'));
    for (const p of play) console.log('drawn-cues player:', JSON.stringify(p));
    if (process.argv.includes('--auto')) console.log('autoplay with the guided day:', JSON.stringify(await runAuto(seeds)));
    for (const p of play) assert.ok(p.townChapterMin != null, 'seed ' + p.seed + ' finishes the town chapter');
    for (const p of play) assert.match(p.done, /\btaxes@/, 'seed ' + p.seed + ' delivers the first taxes');
    for (const p of play) assert.match(p.done, /\broads@/, 'seed ' + p.seed + ' lays a street');
    for (const p of play) assert.ok(p.finished, 'seed ' + p.seed + ' finishes the first day');
    assert.deepEqual(errors, []);
    console.log('first-day playthroughs finished on ' + play.length + ' seeds');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
