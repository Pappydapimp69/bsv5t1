'use strict';
// Colossus · src/tutorial.js · the guided first day and the camera flight
// Classic script: shares one global scope with the other src files, loaded in the order index.html lists them.

// The first day, as open chapters (owner: "too linear and fast; it should be more exploratory"). A short guided morning
// (one crystal, brought home), then Your town, then The giant (giant actions last, the owner's rule).
// Your town (owner, 2026-12-01: first after the crystal, and required) teaches the economy one goal at a time, each
// ending in something you can see: settlers walking in, taxes, workers at a woodcutter, water jars, the harvest, a grain
// basket, a house that grows, furniture on a trader's shoulder, a villa. It runs at real speed, with no free buildings:
// the Board's "A town of our own" pays as each building goes up, and the town's starting food feeds the first bazaar.
// The land's goals (the Board's wolf job, a shrine, a spring, places, the horse, the map) open beside it as optional
// side goals, found by landmark lights; barracks and soldiers wait for the giant chapter (owner, 2026-12-01).
// No handouts: if you are stuck for 3 minutes the elders lend the gap. One table drives the journal, the marks, the
// hints and the checks (GPTBS demo-disc#E51). Design and evidence: DESIGN-tutorial.md.
const CHAPTERS=[
  {name:'Morning',story:'On the first day the sky opened over the three towns. A chained giant sleeps at the heart of the land, and at dusk it will judge them: fell it, or win its favour, and Ashville wins. First, a sky crystal glows just outside Ashville: bring it home.',need:1},
  {name:'Your town',story:'Ashville starts with 1,000 gold in its treasury. Build homes to attract settlers who work in town and leave if they go hungry. Feed and water them so their houses grow. A tax collector visits occupied houses and brings gold back for the kits you will carry onto the giant.',need:'all',rule:'Every town goal is needed; the land goals are optional.'},
  {name:'The giant',story:'Now the giant. Its chains hold it at the heart of the land. Go to its feet.',need:99}];
C.TUT_TOWN_EXIT=600;
const tutBase=(h,k,v)=>{const b=S.tut.base;if(!(k in b))b[k]=v;return b[k]};
const placeSeen=(h,ks)=>(S.pois||[]).filter(p=>ks.includes(p.k)&&p.found).sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0]||null;
// the town goals' helpers: your houses, a building of a kind, the spot each lesson suggests (beside your first house)
const tutHouses=h=>S.builds.filter(b=>b.k==='house'&&b.town===h.town&&b.hp!==0);
const tutHas=(h,k)=>k==='road'?(townStreets(S.towns[h.town]).size>1?housingTile(S.towns[h.town]):null):S.builds.find(b=>b.k===k&&b.town===h.town&&b.hp!==0)||null;
function tutSpot(h,dx,dy){const t=S.towns[h.town],b=tutHouses(h)[0],o=b||{x:t.x+t.r+170,y:t.y+40};return{x:o.x+dx,y:o.y+dy}}
// the woodcutter lesson points beside the nearest trees inside the town's limits, so its crew has wood to cut
function tutWoodSpot(h){const t=S.towns[h.town],o=tutSpot(h,0,0);if(S.tut.base.woodSpot)return S.tut.base.woodSpot;const tr=(S.trees||[]).filter(r=>withinLimits(t,r.x,r.y)&&Math.hypot(r.x-t.x,r.y-t.y)>t.r+60).sort((a,c)=>Math.hypot(a.x-o.x,a.y-o.y)-Math.hypot(c.x-o.x,c.y-o.y))[0];
  return S.tut.base.woodSpot=tr?{x:tr.x+(t.x-tr.x)*120/Math.max(1,Math.hypot(t.x-tr.x,t.y-tr.y)),y:tr.y+(t.y-tr.y)*120/Math.max(1,Math.hypot(t.x-tr.x,t.y-tr.y))}:tutSpot(h,-260,10)}
function tutFarmSpot(h){const t=S.towns[h.town];return botSite(t,'farm',()=>.37)||tutSpot(h,-200,140)}
const tutBuildHint=(k,what)=>'Press Build, open '+buildTabOf(k)+' and choose '+bName({k})+' ('+C.COST[k]+' gold'+(costText(k)?', '+costText(k):'')+'), then walk to a green spot (the light marks a good one) and press Place. '+what;
const tutAfter=id=>()=>tutDone(id);
function tutHousingSpot(h){
  const t=S.towns[h.town],streets=[...townStreets(t).values()].reverse();
  for(const p of streets)for(const [dx,dy] of STREET_SIDES){
    const q={x:p.x+dx*BUILD_TILE,y:p.y+dy*BUILD_TILE};if(!housingWhy(h,q))return q
  }
  return tutSpot(h,0,0)
}
const FIRST_DAY=[
  {id:'crystal',ch:0,start:true,get name(){const h=S.you;return h&&h.pack.crystals>tutBase(h,'pack0',0)?'Bank the crystal in Ashville':'Pick up the glowing crystal'},
   hint:'Sky crystals glow blue across the land. Walk into one to pick it up, then walk home to bank it.',
   setup(h){const t=S.towns[h.town];if(!S.crystals.some(c=>c.tut)){let a=rnd()*6.28;for(let k=0;k<12&&inSolid(t.x+Math.cos(a)*520,t.y+Math.sin(a)*520,60);k++)a+=.5;S.crystals.push({id:S.nextId++,x:t.x+Math.cos(a)*520,y:t.y+Math.sin(a)*520,tut:1})}tutBase(h,'cr',h.crystals);tutBase(h,'pack0',h.pack.crystals)},
   target(h){const own=S.crystals.find(c=>c.tut);return own&&h.pack.crystals<=tutBase(h,'pack0',0)?own:S.towns[h.town]},check(h){return h.crystals>tutBase(h,'cr',0)}},
  // 1 · your town: one goal after another, each ending in something visible
  {id:'charter',ch:1,start:true,name:'Take “A town of our own” at the Board',hint:'In Ashville press Town, open the Board and take “A town of our own”. Board quests and jobs pay: this one pays gold, wood and stone as each building goes up.',
   target:h=>S.towns[h.town],check(h){return(h.quests||[]).some(q=>q.id==='charter')}},
  {id:'roads',bk:'road',ch:1,appear:tutAfter('charter'),name:'Lay a road from the Hall',hint:'Press Build, open Housing and choose Road. Start at the Hall tile, then mark where the straight street ends. Roads are free.',
   target:h=>housingTile(S.towns[h.town]),check:h=>!!tutHas(h,'road')},
  {id:'house',bk:'house',ch:1,appear:tutAfter('roads'),get name(){const h=S.you,b=h&&tutHouses(h)[0];return b?'Settlers move into your house':'Build a house'},
   get hint(){return 'Press Build, open Housing and choose Housing zone. Mark plots beside your road. Each plot costs 5 food and 5 stone. Confirm the same tile twice to zone one home.'},
   count:h=>{const b=tutHouses(h)[0];return b?b.occ+'/'+occCap(b):''},target(h){return tutHouses(h)[0]||tutHousingSpot(h)},check(h){return tutHouses(h).some(b=>b.occ>0)}},
  {id:'taxes',bk:'taxoffice',ch:1,appear:tutAfter('house'),get name(){return S.you&&tutHas(S.you,'taxoffice')?'Collect your first taxes':'Build a tax collector'},
   get hint(){return tutBuildHint('taxoffice','The collector visits occupied houses and brings their taxes back to the town treasury.')},cost:()=>C.COST.taxoffice,
   target:h=>tutHas(h,'taxoffice')||tutSpot(h,0,160),check:h=>!!S.towns[h.town].taxes},
  {id:'woodcutter',bk:'woodcutter',ch:1,appear:tutAfter('taxes'),get name(){return S.you&&tutHas(S.you,'woodcutter')?'Workers walk to your woodcutter':'Build a woodcutter'},
   get hint(){return tutBuildHint('woodcutter','Build it near trees. Workers fell the nearest trees and bring the logs to the woodcutter. Storage yards take overflow from woodcutters and quarries.')},cost:()=>C.COST.woodcutter,
   target(h){return tutHas(h,'woodcutter')||tutWoodSpot(h)},check(h){return S.builds.some(b=>b.k==='woodcutter'&&b.town===h.town&&(crewOf(b)||0)>0)}},
  {id:'well',bk:'well',ch:1,appear:tutAfter('woodcutter'),get name(){return S.you&&tutHas(S.you,'well')?'Water reaches your house':'Build a well beside your house'},
   get hint(){return tutBuildHint('well','Its carrier fills the houses he passes: water jars show at the door. Not on high ground.')},cost:()=>C.COST.well,
   target(h){return tutHas(h,'well')?tutHouses(h)[0]:tutSpot(h,-110,60)},check(h){return tutHouses(h).some(b=>b.wateredT!=null)}},
  {id:'farm',bk:'farm',ch:1,appear:tutAfter('well'),name:'Build a farm beside a river',get hint(){return tutBuildHint('farm','Farms must stand beside a river. The field grows for 60 s, then is harvested.')},cost:()=>C.COST.farm,
   target(h){return tutFarmSpot(h)},check(h){return!!tutHas(h,'farm')}},
  {id:'granary',bk:'granary',ch:1,appear:tutAfter('farm'),name:'Build a granary',get hint(){return tutBuildHint('granary','It takes in the harvest and carts grain to your bazaars.')},cost:()=>C.COST.granary,
   target(h){return tutSpot(h,-150,-90)},check(h){return!!tutHas(h,'granary')}},
  {id:'bazaar',bk:'market',ch:1,appear:tutAfter('granary'),get name(){return S.you&&tutHas(S.you,'market')?'Food reaches your house':'Build a bazaar near your houses'},
   get hint(){return tutBuildHint('market','Its trader fills the houses he passes: a grain basket shows at the door. A house with no food loses a settler every 45 s.')},cost:()=>C.COST.market,
   target(h){return tutHas(h,'market')?tutHouses(h)[0]:tutSpot(h,40,-130)},check(h){return tutHouses(h).some(b=>b.fedT!=null)}},
  {id:'look',ch:1,appear:tutAfter('bazaar'),get name(){return'Look over your town'+(device==='keys'?' (U)':device==='pad'?' (Back)':'')+' and '+(device==='pad'?'look at':'tap')+' your house'},get hint(){return(device==='touch'?'In the Hall, choose Look over the town':device==='pad'?'Press Back':'Press U')+' to rise over the town, then '+(device==='pad'?'move your house to the middle of the view and press A':device==='touch'?'tap your house':'tap your house or press J')+': it shows its people, food, water, what it needs to grow, and when a hungry settler would leave.'},
   target:h=>tutHouses(h)[0],check(){return S.tut.looked==='house'}},
  {id:'grow',ch:1,appear:tutAfter('look'),name:'See your house grow into a cottage',hint:'A house kept half full of food and water by a well carrier and a bazaar trader grows by itself after 20 s; the builders take 20 wood from the store. A cottage pays twice a hut’s tax when visited.',
   target:h=>tutHouses(h)[0],check(h){return tutHouses(h).some(b=>lv(b)>=2)}},
  {id:'overseer',ch:1,appear:tutAfter('grow'),get name(){return'Ask the overseer'+(device==='keys'?' (U, then H)':device==='pad'?' (Back, then Y)':' (town view, Overseer)')},get hint(){return'In the town view '+(device==='touch'?'tap Overseer':device==='pad'?'press Y':'press H')+' for the overseer: what your town lacks and what to build.'},
   target:h=>tutHouses(h)[0],check(){return!!S.tut.askedOverseer}},
  {id:'carpenter',bk:'carpenter',ch:1,appear:tutAfter('overseer'),get name(){return S.you&&tutHas(S.you,'carpenter')?'Your carpenter makes furniture':'Build a carpenter'},
   get hint(){return tutBuildHint('carpenter','It turns 10 wood into 10 furniture every 20 s with a full crew: the town’s first goods.')},cost:()=>C.COST.carpenter,
   target(h){return tutHas(h,'carpenter')||tutSpot(h,150,-60)},check(h){return S.builds.some(b=>b.k==='carpenter'&&b.town===h.town&&(b.made||0)>0)}},
  {id:'furniture',ch:1,appear:tutAfter('carpenter'),name:'See furniture reach a cottage',hint:'Bazaar traders carry furniture with their food to cottages and villas: watch for the crate on a trader’s shoulder.',
   target:h=>tutHouses(h).find(b=>lv(b)>=2)||tutHouses(h)[0],check(h){return tutHouses(h).some(b=>(b.furn||0)>0)}},
  {id:'villa',ch:1,appear:tutAfter('furniture'),name:'Grow a villa',hint:'A cottage with furniture, food and water grows into a villa; the builders take 20 wood and 40 stone. A quarry makes stone. Villas hold more people and pay more when the tax collector visits.',
   target:h=>tutHouses(h).find(b=>lv(b)>=2)||tutHouses(h)[0],check(h){return tutHouses(h).some(b=>lv(b)>=3)}},
  {id:'job',ch:1,appear:tutAfter('taxes'),get name(){const q=S.you&&S.you.quest;return q&&q.tut?(q.done?'Collect your pay in Ashville':'Slay the wolves'):'Take the job on the Board'},
   hint:'In Ashville press Town and take the job on the Board. Jobs pay gold to your purse when you come home.',
   setup(h){tutBase(h,'claimed',h.claimed||0)},target(h){const q=h.quest;return q&&q.tut&&!q.done?tutWolfNear(h):S.towns[h.town]},count:tutCount,check(h){return(h.claimed||0)>tutBase(h,'claimed',0)}},
  {id:'harvest',ch:1,appear:tutAfter('farm'),name:'See the first harvest go to the store',hint:'The farm grows for 60 s and harvests for 10 s while its workers tend it. Then carts carry the grain to your granaries.',
   setup(h){tutBase(h,'harv',S.towns[h.town].harvested||0)},target:h=>tutHas(h,'farm'),check(h){return(S.towns[h.town].harvested||0)>tutBase(h,'harv',0)}},
  // 1 · the land, beside the town: optional side goals
  {id:'dodge',ch:1,lesson:true,side:true,appear:h=>tutFight(h),name:'Dodge a lunge',get hint(){return'A red ring shrinking under you means a beast will lunge. Dodge ('+dodgeName()+') or step out of it.'},
   setup(h){tutBase(h,'dodged',h.dodgedN||0);tutBase(h,'lunges',h.lunges||0)},check(h){return(h.dodgedN||0)>tutBase(h,'dodged',0)||(h.lunges||0)-tutBase(h,'lunges',0)>=3}},
  {id:'heavy',ch:1,lesson:true,side:true,appear:h=>tutFight(h),name:'Win with a heavy blow',hint:'Hold Attack until its ring fills, then let go: a heavy blow hits two and a half times as hard.',
   setup(h){tutBase(h,'heavy',h.heavyKills||0)},check(h){return(h.heavyKills||0)>tutBase(h,'heavy',0)}},
  {id:'shrine',ch:1,start:true,side:true,get name(){return S.you&&placeSeen(S.you,['shrine'])?'Pray at the shrine':'Find a shrine and pray'},hint:'Shrines stand in the wilds under soft lights. Beside one, press the action button to pray for a two-minute blessing.',
   setup(h){tutBase(h,'pray',(h.stat&&h.stat.pray)||0)},target:h=>placeSeen(h,['shrine']),check(h){return((h.stat&&h.stat.pray)||0)>tutBase(h,'pray',0)}},
  {id:'rest',ch:1,start:true,side:true,get name(){return S.you&&placeSeen(S.you,['spring','stones'])?'Soak in the spring or read the stones':'Find a hot spring or standing stones'},hint:'Hot springs give 10 more health the first time; standing stones tell the old tales.',
   setup(h){tutBase(h,'lore',(h.stat&&h.stat.lore)||0)},target:h=>placeSeen(h,['spring','stones']),check(h){return((h.stat&&h.stat.lore)||0)>tutBase(h,'lore',0)||(S.pois||[]).some(p=>p.k==='spring'&&(p.used||{})[h.id])}},
  {id:'discover',ch:1,start:true,side:true,name:'Discover 3 places',hint:'Places appear on your map once you come near them. Soft lights over the land mark ones you have not found.',
   count:h=>Math.min(3,tutFound()-tutBase(h,'found0',0))+'/3',check(h){return tutFound()-tutBase(h,'found0',0)>=3}},
  {id:'talent',ch:1,lesson:true,side:true,appear:h=>h.lvl>=2,name:'Choose a talent',hint:'You reached level 2: press T and choose one of three talents.',check(h){return Object.keys(h.perks||{}).length>0}},
  {id:'horse',ch:1,side:true,appear:tutAfter('house'),name:'Buy a horse and ride',hint:'The shop in town sells horses (80 gold). Press R to ride.',cost:()=>C.HORSE_COST,target:h=>h.horse?null:S.towns[h.town],check(h){return!!h.rodeOnce}},
  {id:'map',ch:1,lesson:true,side:true,start:true,name:'Find Brindle and Corvel on the map',hint:'Press M for the full map. Brindle (orange square) tends the giant; Corvel (purple diamond) hunts it.',check(){return!!S.tut.mapOpened}},
  // 2 · the giant (barracks and soldiers wait for it, owner 2026-12-01)
  {id:'barracks',bk:'barracks',ch:2,start:true,side:true,name:'Build a barracks',get hint(){return tutBuildHint('barracks','Soldiers fight for you and can guard the giant’s foot.')},cost:()=>C.COST.barracks,
   target(h){const t=S.towns[h.town];return tutBarracks(h)?null:{x:t.x-t.r-150,y:t.y+40}},check(h){return!!tutBarracks(h)}},
  {id:'soldier',ch:2,side:true,appear:h=>!!tutBarracks(h),name:'Train a soldier',hint:'Beside your barracks, press Barracks, then Train a soldier (30 gold and 40 food from the town’s stockpile).',cost:()=>ARMY.SOLDIER,
   setup(h){tutBase(h,'trained',h.trained||0)},target:h=>tutBarracks(h),check(h){const b=tutBarracks(h);return(h.trained||0)>tutBase(h,'trained',0)&&!!b&&b.sol.length>0}},
  {id:'order',ch:2,side:true,appear:h=>tutDone('soldier'),name:'Send your soldiers to the giant',hint:'At your barracks (or B from anywhere) choose Defend giant: your soldiers guard its foot.',target:h=>tutBarracks(h),check(h){return tutBarracks(h)?.order?.k==='giant'}},
  {id:'chain',ch:2,start:true,name:'Strike an ankle chain',hint:'Follow the road to the giant’s feet and press Attack beside an ankle chain: every blow wears it.',
   setup(h){tutBase(h,'chain',h.chainHits||0)},target(h){const ch=tutChain(h);if(!ch)return null;const a=bodyWorld(ch.c+.5,ch.r+.5);return{x:a.x,y:a.y,z:a.z}},check(h){return(h.chainHits||0)>tutBase(h,'chain',0)||!tutChain(h)}},
  {id:'climb',ch:2,appear:h=>tutDone('chain'),name:'Climb the giant',hint:'Beside the planted foot, press Climb.',target(h){const f=S.g.feet[0];return{x:f.x,y:f.y}},check(h){return h.mode==='climb'}},
  {id:'knee',ch:2,appear:h=>tutDone('climb'),name:'Reach the knee ledge',hint:'Climb to the knee ledge, 460 feet up. Rest on ledges to refill your grip; if nothing is in reach, lunge.',
   target(h){return bodyWorld(h.leg?21.5:9.5,46.5,h.cl?.face)},check(h){return h.cl&&h.cl.y>=46}}];
const tutGoal=id=>FIRST_DAY.find(g=>g.id===id);
function tutActive(){return!!(S&&S.tut&&!S.tut.done)}
function tutChapter(){return tutActive()?S.tut.ch:99}
function tutOpen(id){return tutActive()&&!!S.tut.open[id]&&!S.tut.done_[id]}
function tutDone(id){return!!(S&&S.tut&&S.tut.done_&&S.tut.done_[id])}
function tutFound(){return(S.pois||[]).filter(p=>p.found&&['shrine','spring','stones','camp'].includes(p.k)).length}
function tutFight(h){return S.monsters.some(m=>Math.hypot(m.x-h.x,m.y-h.y)<260&&(m.tut||m.eng===h.id))}
function tutProtect(){return tutActive()&&!S.tut.fought&&!(S.you&&S.you.quest&&S.you.quest.tut)}
function tutNewDay(){return{ch:0,open:{},done_:{},base:{},track:null,chT:0,lastProgress:0,lent:{},cardDue:false,fought:false,mapOpened:false,done:false}}
// open goals in the current chapter (and earlier chapters' unfinished ones, now optional)
function tutGoals(){if(!tutActive())return[];return FIRST_DAY.filter(g=>S.tut.open[g.id]&&!S.tut.done_[g.id])}
function tutTracked(){if(!tutActive()||!S.you)return null;const h=S.you,gs=tutGoals().filter(g=>g.target&&g.target(h));const t=gs.find(g=>g.id===S.tut.track);if(t)return t;
  const req=gs.find(g=>g.ch===S.tut.ch&&!g.side);if(req&&req.cost&&buildGold(h,firstTown(h.town))<req.cost()){const j=gs.find(g=>g.id==='job');if(j)return j}if(req)return req;let b=null,bd=1e9;for(const g of gs){const p=g.target(h);const d=Math.hypot(p.x-h.x,p.y-h.y);if(d<bd){bd=d;b=g}}return b}
function tutStep(){return tutTracked()}
function tutCycle(){const h=S.you,gs=tutGoals().filter(g=>g.target&&g.target(h));if(!gs.length)return;const i=gs.findIndex(g=>g===tutTracked()),n=gs[(i+1)%gs.length];S.tut.track=n.id;toast('The light follows: '+n.name+'.')}
function tutOpenGoal(g,h,quiet){if(S.tut.open[g.id]||g.only&&!g.only(h))return;S.tut.open[g.id]=S.t;if(g.setup)g.setup(h);if(!quiet&&!S.headless){toast('New goal: '+g.name+'. '+g.hint)}}
function tutOpenChapter(ch,h){S.tut.ch=ch;S.tut.chT=S.t;S.tut.lastProgress=S.t;if(S.tut.progT==null)S.tut.progT=S.t;if(ch===1)tutBase(h,'found0',tutFound());for(const g of FIRST_DAY)if(g.ch===ch&&g.start)tutOpenGoal(g,h,true);S.tut.cardDue=true}
function tutMain(ch){return FIRST_DAY.filter(g=>g.ch===ch&&!g.lesson&&!g.side)}
function tutChapterDone(ch){const C2=CHAPTERS[ch],gs=tutMain(ch),n=gs.filter(g=>S.tut.done_[g.id]).length;return(C2.req||[]).every(id=>S.tut.done_[id])&&n>=(C2.need==='all'?gs.length:C2.need)}
function tutFinish(){if(!S.tut.done_.knee)S.tut.skipped=S.t;S.tut.done=true;tutLogSave();save.firstDay=1;persist();const h=S.you;if(h&&h.quest&&h.quest.tut&&!h.quest.done)h.quest=null;for(const m of S.monsters)if(m.tut)m.tut=0;if(!S.headless)announce('The first day is done. The rest is yours.')}
function stepTutorial(dt){if(!tutActive())return;const h=S.you;if(!h||h.dead||S.t<OPENING.len+1)return;const T=S.tut;
  if(!T.chT&&!T.open.crystal)tutOpenChapter(0,h);
  if(h.quest&&h.quest.tut)T.fought=true;
  if(tutOpen('job')&&S.t%2<dt)tutWolves(h);
  // goals that appear when you meet what they are about (this chapter and earlier ones)
  for(const g of FIRST_DAY)if(g.ch<=T.ch&&g.ch>0&&!T.open[g.id]&&g.appear&&g.appear(h))tutOpenGoal(g,h);
  for(const g of tutGoals())if(g.check(h)){const p0=T.progT??T.lastProgress;if(S.t-p0>(T.maxGap||0)){T.maxGap=S.t-p0;T.maxGapAt=g.id}T.done_[g.id]=S.t;T.lastProgress=S.t;T.progT=S.t;tutLogSave();if(!S.headless){sfx('coin');toast('Goal done: '+g.name.replace(/^./,c=>c.toUpperCase())+'.')}if(T.track===g.id)T.track=null}
  if(S.t%30<dt)tutLogSave();
  if(T.done_.knee){tutFinish();return}
  if(tutChapterDone(T.ch)&&T.ch<CHAPTERS.length-1)tutOpenChapter(T.ch+1,h);
  // stuck: 3 minutes without progress and the cheapest open building goal out of reach: the elders lend the gap, once a chapter
  // the town chapter has a time limit (2026-12-01): at 10:00 the giant chapter opens whatever town goals remain, and those
  // stay in the journal as optional. Measured with tools/fullmatch.js: at 45 s a goal the giant woke at 15:30, at 60 s
  // one seed never left the town chapter, at 90 s none did, so a slow first-time player never reached the giant
  if(T.ch===1&&S.t>=C.TUT_TOWN_EXIT&&!T.exitT){T.exitT=S.t;tutOpenChapter(2,h);if(!S.headless)announce('The day is getting on: the giant chapter opens. Your other town goals stay in the journal.')}
  // stuck for want of wood or stone: the elders bring what the tracked building goal lacks, once a chapter
  if(S.t-T.lastProgress>180&&!(T.lentMat||{})[T.ch]){const g=tutTracked(),m=g&&g.bk&&!tutHas(h,g.bk)?tutMatNeed(h,g.bk):null;
    if(m){const t=firstTown(h.town);for(const k in m)giveStock(t,k,m[k]);(T.lentMat=T.lentMat||{})[T.ch]=m;if(!S.headless)announce(TOWNS[h.town].name+'\u2019s elders bring '+matTxt(m)+' for your '+bName({k:g.bk}).toLowerCase()+'.')}}
  if(S.t-T.lastProgress>180&&!T.lent[T.ch]){const costs=tutGoals().filter(g=>g.cost&&!g.side).map(g=>g.cost()).sort((a,b)=>a-b),gold=buildGold(h,firstTown(h.town));if(costs.length&&gold<costs[0]){const gap=costs[0]-gold;h.gold+=gap;T.lent[T.ch]=gap;if(!S.headless)announce(TOWNS[h.town].name+'’s elders lend you '+gap+' gold to build with.')}}}
// the first day's log (a playtest funnel, as Unity and Roblox advise for tutorials): when each goal was done, the longest
// stretch without progress and what ended it; the last five days stay in the save, shown under Pause, First day log
function tutLogSave(){if(!S||!S.tut||S.headless&&!S.tut.logHeadless)return;const T=S.tut,id=T.logId||(T.logId=Date.now());
  const cur=T.done?0:S.t-(T.progT??S.t),still=cur>(T.maxGap||0),tr=!T.done&&tutTracked();
  const rec={id,seed:S.seed,t:Math.round(S.t),ch:T.ch,done:Object.fromEntries(Object.entries(T.done_).map(([k,v])=>[k,Math.round(v)])),gap:Math.round(still?cur:T.maxGap||0),gapAt:still?'still on '+(tr?tr.id:'?'):T.maxGapAt||null,lent:T.lent,skipped:T.skipped!=null?Math.round(T.skipped):null,finished:!!T.done};
  const L=(save.dayLog||[]).filter(r=>r.id!==id);L.push(rec);save.dayLog=L.slice(-5);persist()}
const mmss=s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
function dayLogText(r){const rows=Object.entries(r.done).sort((a,b)=>a[1]-b[1]);let prev=OPENING.len+1;
  const lines=rows.map(([k,v])=>{const g=tutGoal(k),d=v-prev;prev=v;let nm=k;try{if(g)nm=g.name.replace(/<[^>]*>/g,'')}catch(e){}return mmss(v)+'  (+'+mmss(Math.max(0,d))+')  '+nm});// names read the match; on the title or end screen there may be none
  return'First day, seed '+r.seed+' · '+(r.finished?(r.skipped!=null?'skipped at '+mmss(r.skipped):'finished at '+mmss(r.t)):'in progress, chapter '+r.ch+' at '+mmss(r.t))+'\n'+
    'Longest stretch without progress: '+mmss(r.gap)+(r.gapAt?' (ended by: '+r.gapAt+')':'')+(Object.keys(r.lent||{}).length?' · elders lent gold':'')+'\n'+lines.join('\n')}
function openDayLog(back){if(tutActive())tutLogSave();const L=save.dayLog||[];if(!L.length){toast('No first day played yet.');return}const txt=L.slice().reverse().map(dayLogText).join('\n\n');
  openMenu({title:'First day log',body:'<p class="dim">For playtests: when each goal was done (and how long after the one before), and where the day stalled. Copy it and send it to the developer.</p><pre style="white-space:pre-wrap;font-size:12px">'+txt.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</pre>',
    items:[{label:'Copy to clipboard',act:()=>{try{navigator.clipboard.writeText(txt).then(()=>toast('Copied.'),()=>toast('Copy failed: select the text instead.'))}catch(e){toast('Copy failed: select the text instead.')}}},{label:'Back',act:()=>{closeMenu();if(back)back()}}],back:()=>{closeMenu();if(back)back()}})}
// what a building goal still lacks in wood and stone (null when nothing), for the journal and the elders' help
function tutMatNeed(h,k){const t=firstTown(h.town),m=C.RES_COST[k];if(!t||!m)return null;const out={};for(const r in m){const n=Math.ceil(m[r]-stockOf(t,r));if(n>0)out[r]=n}return Object.keys(out).length?out:null}
function tutNeedTxt(g,h){if(!g||!g.bk||!h||tutHas(h,g.bk))return'';const m=tutMatNeed(h,g.bk);return m?'(need '+matTxt(m)+')':''}
function tutCount(h){const q=h.quest;return q&&q.tut&&!q.done?Math.min(q.n,q.need)+'/'+q.need:''}
function tutWolfNear(h){const t=S.towns[h.town];let b=null,bd=1e9;for(const m of S.monsters)if(m.tut){const d=Math.hypot(m.x-h.x,m.y-h.y);if(d<bd){bd=d;b=m}}return b||t}
function tutBarracks(h){return S.builds.find(b=>b.k==='barracks'&&b.owner===h.id&&b.town===h.town)||null}
function tutRival(h){return aliveTowns().find(t=>t.i!==h.town&&!t.outpost)}
// leave the first recruit for the player's training lesson
function tutHoldsTraining(b){return playerBuilt(b)&&tutActive()&&!tutDone('soldier')}
// the ankle chain to teach on: the one on your leg
function tutChain(h){const me=h.cl?h.cl.x:h.leg?22:9,a=S.chains.slice(0,2).filter(c=>c.hp>0).sort((p,q)=>Math.abs(p.c-me)-Math.abs(q.c-me));return a[0]||null}
function tutJob(){return tutOpen('job')&&!(S.you&&S.you.quest&&S.you.quest.tut)}
function tutWolves(h){const t=S.towns[h.town],q=h.quest,want=q&&q.tut&&!q.done?q.need-q.n:0;let have=S.monsters.filter(m=>m.tut).length;
  for(;have<want;have++){const a=rnd()*6.28,d=t.r+380+rnd()*220,x=clamp(t.x+Math.cos(a)*d,100,C.MAP-100),y=clamp(t.y+Math.sin(a)*d,100,C.MAP-100);
    S.monsters.push({id:S.nextId++,kind:'wolf',x,y,hx:x,hy:y,hp:30,max:30,atk:5,gold:8,xp:12,r:13,cd:0,tut:1})}}
// landmark lights in the land chapter: soft pillars over undiscovered shrines, springs and stones near you
function tutLandmarks(){if(!tutActive()||S.tut.ch!==1||!S.you)return[];const h=S.you,d=p=>Math.hypot(p.x-h.x,p.y-h.y),L=(S.pois||[]).filter(p=>!p.found&&['shrine','spring','stones'].includes(p.k)).sort((a,b)=>d(a)-d(b));return L.filter((p,i)=>i<3||d(p)<3500)}
// one card per chapter: its story and the goals open at its start; with "Got it" remembered (save.noFly) a toast instead
function openTutorialCard(){if(!tutActive())return;const T=S.tut,C2=CHAPTERS[T.ch],h=S.you;T.cardDue=false;const gs=FIRST_DAY.filter(g=>g.ch===T.ch&&T.open[g.id]);
  const list=gs.map(g=>'○ '+g.name+(g.req?' (needed)':g.side?' (optional)':'')).join('<br>'),more=T.ch===1?'<p class="dim">More goals appear as you explore. '+C2.rule+'</p>':'';
  // with cards off (the player has seen them), a short line: the chapter and its first goal; the story stays on the card,
  // since a long story in the feed covered the middle of a phone screen
  if(save.noFly){if(!S.headless){const g0=gs.find(g=>!g.side)||gs[0];announce((T.ch?'Chapter '+T.ch+': ':'')+C2.name+(g0?'. '+g0.name+'.':''))}return}
  openMenu({holdUntil:performance.now()+700,title:'The first day · '+(T.ch?'Chapter '+T.ch+': ':'')+C2.name,body:`<p>${C2.story}</p><p>${list}</p>${more}`,
    items:[{label:'Got it',sub:'Goals stay in the journal on the right; N switches which one the light follows',act:()=>{closeMenu()}},{label:'Got it, and no more cards',sub:'Later chapters open with a message instead',act:()=>{closeMenu();save.noFly=1;persist()}},
      ...(T.ch===0?[{label:'Skip the first day',act:()=>{closeMenu();tutFinish()}}]:[])],back:()=>closeMenu()})}
// the camera's flight to a goal and back: sized from the distance, a floor and a cap, the return quicker
function startFly(tg){const d=Math.hypot(tg.x-S.you.x,tg.y-S.you.y),dur=Math.min(2.4,1.2+d/2000);S.fly={phase:'out',t:0,dur,to:{x:tg.x,y:tg.y}};latchSceneInput()}
function flyPress(){const f=S.fly;if(!f)return;if(f.phase==='out'){f.phase='back';f.t=f.dur*.7*(1-Math.min(1,f.t/f.dur));f.dur*=.7}else if(f.phase==='hold'){f.phase='back';f.t=0;f.dur*=.7}}
function stepFly(dt){const f=S.fly;if(!f)return null;f.t+=dt;const e=u=>u<0?0:u>1?1:u*u*(3-2*u);let k;
  if(f.phase==='out'){k=e(f.t/f.dur);if(f.t>=f.dur){f.phase='hold';f.t=0}}else if(f.phase==='hold')k=1;else{k=1-e(f.t/f.dur);if(f.t>=f.dur){S.fly=null;latchSceneInput();return null}}
  const fr=S.you;return{x:fr.x+(f.to.x-fr.x)*k,y:fr.y+(f.to.y-fr.y)*k,k}}
