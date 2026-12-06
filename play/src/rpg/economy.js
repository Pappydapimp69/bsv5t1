'use strict';
// Colossus · src/rpg/economy.js · the town economy: houses that settlers fill and that need food and water; workplaces that
// employ settlers (who work at them, not wander); farms that grow and harvest; carriers that take harvest to the granary,
// grain to the bazaar, and food and water to the houses; stockpiles, fires, worn roads, outcrops, ages
// Classic script: shares one global scope with the other src files, loaded in the order index.html lists them.
// Owner (2026-11-28, binding; see RULES.md): a city builder in the manner of the classic Nile-valley builders, with the
// owner's numbers: a level 1 house holds 5; each house keeps food and water (30 a level, starting at 30) that drop by its
// occupants every 10 s; well and bazaar carriers carry up to 100 and refill houses they pass within range; granary
// carriers carry 80; farms grow for 60 s, harvest for 10 s, and the harvest is carried to the granary. Houses need both
// food and water to level up and, as in the original (Sierra Help Pharaoh guide: 'If housing is deprived of any resource
// ... that housing will devolve'), fall back a level when one runs out for long.

const MATS=['food','wood','stone'];
const RES_ICON={food:'\u{1F33E}',wood:'\u{1FAB5}',stone:'\u{1FAA8}',gold:'\u{1FA99}',crystals:'\u{1F48E}',folk:'\u{1F465}',work:'⚒'};
C.RES_COST={house:{food:5,stone:5},tower:{stone:40},barracks:{wood:50,stone:20},farm:{wood:40},market:{wood:60,stone:20},smithy:{wood:30,stone:40},stable:{wood:60},well:{stone:25},outpost:{wood:60},
  woodcutter:{stone:15},quarry:{wood:30},granary:{wood:50,stone:20},firehouse:{wood:40,stone:30},taxoffice:{wood:20},storageyard:{wood:35,stone:20},waterdepot:{wood:50,stone:35}};
Object.assign(C.COST,{house:0,farm:25,tower:45,barracks:45,market:40,smithy:55,stable:45,well:20,woodcutter:25,quarry:25,granary:35,firehouse:35,taxoffice:30,storageyard:30,waterdepot:40});
C.START_RES={food:200,wood:200,stone:100};C.VILLAGE_RES={food:60,wood:60,stone:0};
// workplaces, how many settlers each employs (owner: different for each), and the order the labour goes in
C.JOBS={firehouse:4,well:1,waterdepot:4,farm:6,granary:5,market:4,woodcutter:3,quarry:8,tower:2,barracks:4,smithy:5,stable:3,carpenter:3,taxoffice:2,storageyard:3};
C.LABOUR_ORDER=Object.keys(C.JOBS);
C.HOUSE_CAP=[5,7,9];C.HALL_POP=6;C.OUTPOST_POP=3;C.SETTLER_EVERY=4;C.FOOD_CAP=250;C.GRANARY_CAP=500;
C.HOUSE_STORE=30;C.CARRY_WATER=100;C.CARRY_FOOD=100;C.CARRY_GRAIN=80;C.SERVE_R=120;C.WELL_R=320;C.BAZAAR_R=700;C.BAZAAR_MAX=300;C.GRAIN_R=2400;
C.FARM_GROW=60;C.FARM_HARVEST=10;C.FARM_YIELD=150;C.LACK_GRACE=30;C.HUNGER_LEAVE=45;C.MOUNTAIN_H=120;C.WATER_R=260;
C.HOUSE_FOOD_USE=.5;
C.TAX_R=700;C.TAX_INTERVAL=15;C.HOUSE_TAX=2;
C.PROD={quarry:{stone:10}};C.OUTCROP_R=240;C.WORK_REACH=2400;
C.TREE_CHOP=12;C.TREE_WOOD=9;
C.WORKSHOP_STORE=250;C.YARD_STORE=250;C.YARD_LOAD=60;
const YARD_MATERIALS=['wood','stone'];
C.RELOAD=10;C.OVERSEE=1.5;C.FIRE_R=700;C.FIRE_SAFE=420;C.FIRE_P=.003;C.ROAD_STEPS=6;C.WALK=55;
// soldiers eat: food is spent on the army as on the town (official AoE2 guide, Lesson 3: basic units 'only cost Food, or a
// combination of Food and Wood')
C.SOLDIER_FOOD=40;const solFoodWhy=b=>{const t=S.towns[b.settlementId],f=Math.floor(stockOf(t,'food'));return f<C.SOLDIER_FOOD?'Need '+(C.SOLDIER_FOOD-f)+' more food':null};
const botFoodSpare=t=>!t||stockOf(t,'food')>=C.SOLDIER_FOOD+60;
// the bazaar (the market building) also sells a surplus for coin
C.SELL={food:15,wood:20,stone:25};const sellItems=(h,t,reopen)=>civicOn(t,'market')?MATS.map(k=>({label:'Sell 100 '+k+' – '+C.SELL[k]+' gold',sub:'At the bazaar; '+Math.floor(stockOf(t,k))+' in store',why:stockOf(t,k)<100?'Need 100 '+k:null,act:()=>{spendStock(t,k,100);h.gold+=C.SELL[k];sfx('coin');reopen()}})):[];
const AGES=['Hamlet','Village','Town','City'];
// houses grow on their own, as in Pharaoh (owner, 2026-11-30: the town plays like Pharaoh; wood and stone pay for upgrades):
// a house kept at least half stocked with food and water for EVOLVE_T seconds grows a level, and the builders take the
// materials from the town store; nobody pays crystals for a house any more. Level 3 waits for goods (furniture).
C.EVOLVE_T=20;C.EVOLVE_MAX=3;C.EVOLVE_COST=[null,{wood:20},{wood:20,stone:40}];
const HOUSE_NAMES=['hut','cottage','villa'];
// furniture: the town's first goods, as Pharaoh's pottery (owner: new items for villagers to use). A carpenter turns 10 wood
// into 10 furniture every 20 s with a full crew (slower when short-handed); bazaar traders carry it to houses with the
// food; a villa needs it to grow and to stay a villa, and its people wear it out slowly.
C.COST.carpenter=30;C.RES_COST.carpenter={wood:30,stone:10};C.CARPENTER_T=20;C.CARPENTER_BATCH=10;
C.CARRY_FURN=20;C.FURN_KEEP=10;C.FURN_USE=.006;C.REGROW_WAIT=90;RES_ICON.furniture='\u{1FA91}';
// town ages and watchtower raises cost wood and stone from the town store, and half the crystals they used to
Object.assign(C.UP,{town:[4,8,14],tower:[3,5],house:[]});
C.UP_MAT={town:[{wood:60,stone:30},{wood:120,stone:80},{wood:200,stone:150}],tower:[{stone:40},{wood:20,stone:60}]};
const upMat=(kind,o)=>(C.UP_MAT[kind]||[])[lv(o)-1]||null;
const upTown=(kind,o)=>kind==='town'?o:settleOf(o);
const matWhy=(t,m)=>{if(!m)return null;if(!t)return'Not in a settlement';for(const k in m){const n=Math.floor(stockOf(t,k));if(n<m[k])return'Need '+(m[k]-n)+' more '+k}return null};
const matTxt=m=>m?Object.keys(m).map(k=>m[k]+' '+k).join(', '):'';
const ageOf=t=>t.outpost?'Outpost':AGES[Math.min(AGES.length,lv(t))-1];
const nextAge=t=>t.outpost?'Town':AGES[Math.min(AGES.length-1,lv(t))];
Object.assign(CIVIC,{woodcutter:{n:'Woodcutter',sub:'Workers fell nearby trees and bring logs back to the woodcutter',col:'#7a5a36'},quarry:{n:'Quarry',sub:'Beside a stone outcrop',col:'#9c978c'},
  granary:{n:'Granary',sub:'Receives harvests and carts up to 80 food at a time to bazaars',max:2,col:'#c8a85a'},firehouse:{n:'Fire station',sub:'Puts out fires within 700 paces',col:'#b84a32'}});
Object.assign(CIVIC.market,{n:'Bazaar',sub:'Traders carry food and furniture to houses within 700 paces; sells surplus and raises taxes',lvl:0,one:false,max:3});
// Pharaoh towns run several bazaars: one trader carries 100 food a trip, so a big town needs more than one (owner, 2026-11-30)
CIVIC.carpenter={n:'Carpenter',sub:'Turns wood into furniture, which bazaar traders take to houses; villas need it',col:'#8a5a2e'};
Object.assign(CIVIC.farm,{sub:'Beside a river; grows 60 s, harvests 10 s'});
Object.assign(CIVIC.well,{sub:'Supplies connected homes within four tiles while staffed',max:4});
CIVIC.waterdepot={n:'Water depot',sub:'Four workers deliver water to homes along connected roads',col:'#72a6c3'};
CIVIC.taxoffice={n:'Tax collector',sub:'Visits occupied houses within '+C.TAX_R+' paces and brings gold to the treasury',col:'#85644b'};
CIVIC.storageyard={n:'Storage yard',sub:'Hauls surplus from woodcutters and quarries. Holds 250 wood and 250 stone.',col:'#917355'};
const occCap=b=>C.HOUSE_CAP[Math.min(C.HOUSE_CAP.length,lv(b))-1];
const houseMax=b=>C.HOUSE_STORE*lv(b);

// Each settlement owns its stock. Construction commits supplies before a caravan departs.
const storageYards=t=>S.builds.filter(b=>b.k==='storageyard'&&b.settlementId===t.id&&b.hp!==0&&!b.fire);
function stockOf(t,k){return t?(t[k]||0)+(YARD_MATERIALS.includes(k)?storageYards(t).reduce((n,b)=>n+(b.inventory?.[k]||0),0):0):0}
function spendStock(t,k,c){
  const local=Math.min(c,t[k]||0);t[k]=(t[k]||0)-local;c-=local;
  if(c<=0||!YARD_MATERIALS.includes(k))return;
  for(const b of storageYards(t)){
    if(!b.inventory?.[k])continue;
    const n=Math.min(c,b.inventory[k]);b.inventory[k]-=n;c-=n;if(c<=0)return
  }
}
function giveStock(t,k,n){if(t)t[k]=(t[k]||0)+n}
const foodReserve=t=>Math.max(15,popOf(t)*3);
const supplyTowns=t=>[t,...aliveTowns().filter(u=>u!==t&&u.i===t.i).sort((a,b)=>distSq(a,t)-distSq(b,t))];
const offeredStock=(u,t,k)=>Math.max(0,Math.floor(stockOf(u,k)-(u!==t&&k==='food'?foodReserve(u):0)));
function sharedCostWhy(t,cost){
  if(!t)return'No settlement of yours to draw materials from';
  for(const [k,n] of Object.entries(cost||{})){
    const available=supplyTowns(t).reduce((total,u)=>total+offeredStock(u,t,k),0);
    if(available<n)return'Need '+(n-available)+' more '+k
  }
  return null
}
function reserveMaterials(t,cost){
  const supply={town:t,incoming:0,cost,waiting:{}};
  for(const u of supplyTowns(t)){
    const cargo={};
    for(const [k,n] of Object.entries(cost||{})){
      const amount=Math.min(n-(supply.waiting[k]||0),offeredStock(u,t,k));
      if(amount<=0)continue;
      spendStock(u,k,amount);supply.waiting[k]=(supply.waiting[k]||0)+amount;cargo[k]=amount
    }
    if(u===t||!Object.keys(cargo).length)continue;
    let load=0,parcel={};
    const send=()=>{
      newWalker(t,'supply',u,t,{supply,cargo:parcel,origin:u,load,wait:supply.incoming*2});
      supply.incoming++;parcel={};load=0
    };
    for(const [k,amount] of Object.entries(cargo))for(let left=amount;left>0;){
      const n=Math.min(left,80-load);parcel[k]=n;load+=n;left-=n;
      if(load===80)send()
    }
    if(load)send()
  }
  supply.waiting={};
  for(const w of S.walkers)if(w.supply===supply)for(const [k,n] of Object.entries(w.cargo))supply.waiting[k]=(supply.waiting[k]||0)+n;
  return supply
}
function deliverShipment(w,t){
  for(const [k,n] of Object.entries(w.cargo)){
    if(!w.supply||w.supply.cancelled)giveStock(t,k,n);
    else w.supply.waiting[k]-=n
  }
  if(w.supply)w.supply.incoming--;
  return true
}
function cancelSupply(supply){
  if(!supply||supply.cancelled)return;
  supply.cancelled=true;
  for(const [k,n] of Object.entries(supply.cost||{}))giveStock(supply.town,k,n-(supply.waiting[k]||0))
}
function sendFoodSupplies(){
  for(const t of aliveTowns()){
    const incoming=S.walkers.filter(w=>w.k==='supply'&&w.tid===t.id&&!w.supply).reduce((n,w)=>n+(w.cargo.food||0),0);
    const needed=Math.ceil(foodReserve(t)-stockOf(t,'food')-incoming);
    if(needed<=0)continue;
    const from=supplyTowns(t).find(u=>u!==t&&offeredStock(u,t,'food')>=10);
    if(!from)continue;
    const load=Math.min(80,Math.max(needed,10),offeredStock(from,t,'food'));
    spendStock(from,'food',load);newWalker(t,'supply',from,t,{origin:from,cargo:{food:load},load})
  }
}
const supplyText=s=>s?.incoming?'Waiting for shipment: '+Object.entries(s.waiting).filter(([,n])=>n>0).map(([k,n])=>n+' '+k).join(', '):'';
function storeWorkshop(t,b,k,n){
  const available=Math.min((b.excess||0)+n,Math.max(0,C.WORKSHOP_STORE-(t[k]||0)));
  giveStock(t,k,available);b.excess=(b.excess||0)+n-available
}
const workshopMaterial=b=>b.k==='woodcutter'?'wood':b.k==='quarry'?'stone':null;
function dispatchStorage(){
  for(const b of S.builds){const k=workshopMaterial(b),t=k&&b.excess>0&&settleOf(b);if(t&&b.hp!==0&&!b.fire)storeWorkshop(t,b,k,0)}
  for(const b of S.builds){
    if(b.k!=='storageyard'||b.hp===0||b.fire||b.out||!staffed(b)||S.t<(b.next||0))continue;
    const t=settleOf(b);if(!t)continue;
    const source=S.builds.filter(w=>w.settlementId===t.id&&w.hp!==0&&!w.fire&&w.excess>0&&workshopMaterial(w)&&shareStreets(t.i,b,w)
      &&(b.inventory?.[workshopMaterial(w)]||0)<C.YARD_STORE).sort((a,c)=>distSq(a,b)-distSq(c,b))[0];
    if(source)b.out=newWalker(t,'storage',b,source,{src:b,to:source,material:workshopMaterial(source)})
  }
}
const costText=k=>Object.entries(C.RES_COST[k]||{}).map(([r,n])=>n+' '+r).join(', ');
function payerFor(h,k,x=h.x,y=h.y){return k==='outpost'?firstTown(h.town):nearestOwn(h.town,x,y)}
function resWhy(t,k,shared=false){const c=C.RES_COST[k];if(shared)return sharedCostWhy(t,c);if(!c)return null;if(!t)return'No settlement of yours to draw materials from';
  for(const r in c){const have=Math.floor(stockOf(t,r));if(have<c[r])return'Need '+(c[r]-have)+' more '+r}return null}
function payRes(t,k){const c=C.RES_COST[k];if(c&&t)for(const r in c)spendStock(t,r,c[r])}
function refundRes(t,k){const c=C.RES_COST[k];if(c&&t)for(const r in c)giveStock(t,r,c[r])}

// ---- outcrops: two stone outcrops beside each town, from their own seeded stream so the land itself is untouched
function makeQuarries(){const R=mulberry32((S.seed^0x57A9E)>>>0);S.quarries=[];
  for(const t of S.towns)for(let n=0,k=0;n<2&&k<80;k++){const a=R()*6.283,d=480+R()*420,x=t.x+Math.cos(a)*d,y=t.y+Math.sin(a)*d;
    if(inSolid(x,y,70)||S.quarries.some(q=>Math.hypot(q.x-x,q.y-y)<300)||(S.lakes||[]).some(l=>Math.hypot(l.x-x,l.y-y)<(l.r||200)+60))continue;
    S.quarries.push({x,y,r:44,town:t.i,seed:Math.floor(R()*1e6)});n++}}
function nearestTimber(from){let tree=null,nearest=Infinity;for(const t of S.trees){if(t.fell!=null||t.cutter)continue;
    const d=distSq(t,from);if(d<nearest){nearest=d;tree=t}}return tree}
const outcropNear=(x,y)=>(S.quarries||[]).find(q=>Math.hypot(q.x-x,q.y-y)<C.OUTCROP_R);

// ---- settlers, houses and work
const settleOf=b=>{if(b.settlementId==null){const t=nearestOwn(b.town,b.x,b.y);if(t)b.settlementId=t.id}const t=S.towns[b.settlementId];return t&&t.alive?t:null};
// staffing reads the workers present at the building (src/rpg/labour.js): not those walking in, gone home or out carrying.
// A building no allocation has seen yet (made by older code paths or tests) counts as fully staffed.
const crewOf=b=>b.present!=null?b.present:b.staff;
const staffed=b=>!C.JOBS[b.k]||crewOf(b)==null||crewOf(b)>=(b.k==='waterdepot'?C.JOBS.waterdepot:1);
const staffK=b=>!C.JOBS[b.k]||crewOf(b)==null?1:Math.min(1,crewOf(b)/C.JOBS[b.k]);
const civicOn=(t,k)=>t?S.builds.filter(b=>b.k===k&&b.hp!==0&&b.settlementId===t.id&&staffed(b)).length:0;
const housesOf=t=>S.builds.filter(b=>b.k==='house'&&b.hp!==0&&b.settlementId===t.id);
function houseInit(b){if(b.occ==null){b.occ=0;b.food=C.HOUSE_STORE;b.water=C.HOUSE_STORE;b.inc=0;b.lack=0;b.hungry=0}}
function popOf(t){let n=t.hall??(t.outpost?C.OUTPOST_POP:C.HALL_POP);for(const b of housesOf(t)){houseInit(b);n+=b.occ}return n}
function popCap(t){if(!t||!t.alive)return 0;let n=t.hall??(t.outpost?C.OUTPOST_POP:C.HALL_POP);for(const b of housesOf(t))n+=occCap(b);return n}
function foodCap(t){let n=C.FOOD_CAP;for(const b of S.builds)if(b.k==='granary'&&b.hp!==0&&b.settlementId===t.id)n+=C.GRANARY_CAP*staffK(b);return n}
function workplaces(t){return S.builds.filter(b=>C.JOBS[b.k]&&b.hp!==0&&b.town===t.i&&settleOf(b)===t)}
// placement: farms on riverbanks, wells off high ground
const naturalRiverNear=(x,y,r=C.WATER_R)=>S.rivers.some(line=>line.some(p=>(p.x-x)**2+(p.y-y)**2<r*r));
const nearRiver=(x,y)=>naturalRiverNear(x,y)||adjacentTiles(housingTile({x,y})).some(p=>canalAt(p));

const onMountain=(x,y)=>groundH(x,y)>C.MOUNTAIN_H||!!inSolid(x,y,40);

// ---- walkers: immigrants and leavers, and carriers with a load. Workers do not walk about: they stay at their workplace.
// Every walker wears the ground under it; a way walked often enough becomes a road (faster walking, drawn on the land)
function newWalker(t,k,from,to,extra){const w={id:S.nextId++,town:t.i,tid:t.id,k,x:from.x,y:from.y,tx:to.x,ty:to.y,home:{x:from.x,y:from.y},cell:-1,wait:0,back:false,nobadge:1,mode:'ground',load:0,...extra};(S.walkers=S.walkers||[]).push(w);return w}
function dispatchWoodcutters(){
  for(const b of S.builds){if(b.k!=='woodcutter'||b.hp===0||b.fire)continue;
    const crew=Math.min(C.JOBS.woodcutter,crewOf(b)||0),t=crew>(b.woodOut||0)&&settleOf(b);if(!t||!streetAccess(t,b))continue;
    for(let i=b.woodOut||0;i<crew;i++){
      const tree=nearestTimber(b);if(!tree)break;
      const a=Math.atan2(b.y-tree.y,b.x-tree.x),d=Math.min(dist(b,tree),tree.r+12);
      const spot={x:tree.x+Math.cos(a)*d,y:tree.y+Math.sin(a)*d};
      const w=newWalker(t,'wood',b,spot,{src:b,tree,leg:'out'});tree.cutter=w;b.woodOut=i+1
    }
  }
}
function woodLeg(w,leg,target,pose=null){w.leg=leg;w.tx=target.x;w.ty=target.y;w.pose=pose;w.ss=0}
function finishWoodTrip(w){if(w.tree.cutter===w)w.tree.cutter=null;w.src.woodOut=Math.max(0,w.src.woodOut-1)}
function stepChopping(w,dt){
  if(w.leg==='out'||w.leg==='chop'){
    if(w.tree.fell!=null||w.src.fire){if(w.tree.cutter===w)w.tree.cutter=null;woodLeg(w,'return',w.src);return false}
    if(w.leg==='chop'){
      w.chop-=dt*(overseen(w.src)?C.OVERSEE:1);
      if(w.chop<=0){fellTree(w.tree,Math.atan2(w.tree.y-w.y,w.tree.x-w.x),true);w.tree.cutter=null;w.load=C.TREE_WOOD;woodLeg(w,'carry',w.src,'carry')}
      return true
    }
  }
  return false
}
function footfall(w){if(!S.land||!S.land.road)return;const c=landCell(w.x,w.y);if(c===w.cell)return;w.cell=c;const F=S.foot||(S.foot=new Uint16Array(LAND.N*LAND.N));
  if(S.land.road[c])return;if(++F[c]<C.ROAD_STEPS)return;if(inSolid(w.x,w.y,12)||S.towns.some(t=>t.alive&&Math.hypot(t.x-w.x,t.y-w.y)<t.r))return;
  S.land.road[c]=1;(S.roadNew=S.roadNew||[]).push(c);S.worn=(S.worn||0)+1}
const serviceRange=res=>res==='water'?C.WELL_R:C.BAZAAR_R;
const canServe=(w,b,range)=>b.k==='house'&&b.hp!==0&&b.town===w.town&&
  dist(b,w.src)<=(w.src.k==='waterdepot'?Infinity:range)&&shareStreets(w.town,w.src,b);
const wellServes=(well,b)=>well.k==='well'&&well.town===b.town&&well.hp!==0&&!well.fire&&staffed(well)&&distSq(well,b)<=C.WELL_R**2&&shareStreets(b.town,well,b);
function supplyWells(){
  const wells=S.builds.filter(b=>b.k==='well'&&b.hp!==0&&!b.fire&&staffed(b));
  for(const b of S.builds)if(b.k==='house'&&b.hp!==0&&wells.some(w=>wellServes(w,b))){
    houseInit(b);b.water=houseMax(b);b.wateredT=S.t
  }
}
const suppliedAt=res=>res==='water'?'wateredT':'fedT';
const furnitureRoom=b=>lv(b)>=2?Math.max(0,C.FURN_KEEP-(b.furn||0)):0;
function serve(w,res){
  const range=serviceRange(res);
  const stop=w.stop&&w.stop.hp!==0&&S.builds.includes(w.stop)?w.stop:null;
  // Extra supplies can go to houses along the way. Keep enough for the intended stop.
  function deliver(b,load,furn){houseInit(b);const room=houseMax(b)-b[res],goods=furnitureRoom(b);
    if(load>0&&room>.5){const g=Math.min(room,load);b[res]+=g;w.load-=g;w.served=(w.served||0)+g;b[suppliedAt(res)]=S.t}
    if(res==='food'&&furn>0&&goods>.5){const g=Math.min(goods,furn);b.furn=(b.furn||0)+g;w.furn-=g;b.furnishedT=S.t}
  }
  let reserve=0,goods=0;
  if(stop){
    if(dist(stop,w)<=C.SERVE_R)deliver(stop,w.load,w.furn);
    else {reserve=Math.max(0,houseMax(stop)-stop[res]);goods=furnitureRoom(stop)}
  }
  for(const b of S.builds){
    if(w.load<=reserve&&w.furn<=goods)break;
    if(b!==stop&&canServe(w,b,range)&&dist(b,w)<=C.SERVE_R)deliver(b,w.load-reserve,w.furn-goods)
  }
}
function nextNeedy(w,res){let best=null,occupied=false,oldest=Infinity,shortage=0,nearest=Infinity;
  const range=serviceRange(res);
  for(const b of S.builds){if(!canServe(w,b,range)||w.seen?.includes(b)||res==='water'&&S.builds.some(p=>wellServes(p,b)))continue;houseInit(b);
    const max=houseMax(b),room=max-b[res];
    const due=b.occ>0&&S.t-(b[suppliedAt(res)]??-Infinity)>=60;
    const supply=w.load>0&&(room>=max*.2||due&&room>.5)?room/max:0;
    const goods=furnitureRoom(b);
    const furniture=w.furn>0&&goods>=C.FURN_KEEP*.5?goods/C.FURN_KEEP:0;
    if(!supply&&!furniture)continue;
    const need=Math.max(supply,furniture),d=dist(b,w),livedIn=b.occ>0;
    const last=Math.min(supply?(b[suppliedAt(res)]??-Infinity):Infinity,furniture?(b.furnishedT??-Infinity):Infinity);
    if(!best||livedIn&&!occupied||livedIn===occupied&&(last<oldest||last===oldest&&(need>shortage||need===shortage&&d<nearest))){
      best=b;occupied=livedIn;oldest=last;shortage=need;nearest=d
    }
  }
  return best
}
const taxDue=(b,w)=>b.k==='house'&&b.hp!==0&&b.settlementId===w.tid&&b.occ>0
  &&S.t-(b.taxedAt??-Infinity)>=C.TAX_INTERVAL&&dist(b,w.src)<=C.TAX_R&&shareStreets(b.town,w.src,b)&&!w.seen?.includes(b);
function nextTaxHouse(w){let best=null,oldest=Infinity,nearest=Infinity;
  for(const b of S.builds){if(!taxDue(b,w))continue;const when=b.taxedAt??-Infinity,d=dist(b,w);
    if(when<oldest||when===oldest&&d<nearest){best=b;oldest=when;nearest=d}}
  return best
}
function collectTaxes(w,t){
  let rate;
  for(const b of S.builds){
    if(distSq(b,w)>C.SERVE_R**2||!taxDue(b,w))continue;
    rate??=C.HOUSE_TAX*prospK(t)*(1+.25*civicOn(t,'market'));
    w.load+=Math.round(lv(b)*rate);b.taxedAt=S.t;w.seen.push(b)
  }
}
function walkerArrive(w,t){
  if(w.k==='supply')return deliverShipment(w,t);
  if(w.k==='migrant')return migrantArrive(w,t);
  const res=w.k==='water'?'water':'food';
  if(w.k==='wood'){
    if(w.leg==='out'){w.leg='chop';w.chop=C.TREE_CHOP;w.pose='axe';w.fa=Math.atan2(w.tree.y-w.y,w.tree.x-w.x);return false}
    if(w.leg==='carry'){
      storeWorkshop(t,w.src,'wood',w.load);w.src.made=(w.src.made||0)+w.load;w.load=0;
    }
    finishWoodTrip(w);return true
  }
  if(w.k==='settler'){const b=w.house;if(b&&b.hp!==0&&S.builds.includes(b)){b.inc=Math.max(0,b.inc-1);if(b.occ<occCap(b))b.occ++}return true}
  if(w.k==='leaver')return true;
  if(w.back){
    if(w.k==='storage'&&w.load>0){const stock=w.src.inventory??={};stock[w.material]=(stock[w.material]||0)+w.load}
    if(w.k==='tax'&&w.load>0){t.gold=(t.gold||0)+w.load;t.taxes=(t.taxes||0)+w.load;w.src.made=(w.src.made||0)+w.load;
      if(t.i===S.you?.town&&S.t-(t.taxNotice??-Infinity)>=60){toast(t.name+' collected '+w.load+' gold in taxes.');t.taxNotice=S.t}}
    if(w.src&&w.src.out===w){w.src.out=null;w.src.next=S.t+reloadGap(w.src)}return true
  }
  if(w.k==='storage'){
    if(S.builds.includes(w.to)&&w.to.hp!==0&&!w.to.fire){
      w.load=Math.min(C.YARD_LOAD,w.to.excess||0,C.YARD_STORE-(w.src.inventory?.[w.material]||0));
      w.to.excess=(w.to.excess||0)-w.load
    }
    if(w.load>0)w.pose='carry';
    return goBack(w)
  }
  if(w.k==='tax'){const house=nextTaxHouse(w);if(!house)return goBack(w);w.tx=house.x;w.ty=house.y;return false}
  if(w.k==='commute')return commuteArrive(w);
  if(w.k==='harvest'){
    const dest=w.to&&S.builds.includes(w.to)&&w.to.hp!==0&&!w.to.fire?settleOf(w.to):null;
    if(w.to&&!dest){w.to=null;w.tx=t.x;w.ty=t.y;return false}
    const store=dest||t;giveStock(store,'food',w.load);store.food=Math.min(store.food,foodCap(store));t.harvested=(t.harvested||0)+1;return true
  }
  if(w.k==='grain'){const z=w.to;if(z&&z.hp!==0&&!z.fire&&S.builds.includes(z))z.store=(z.store||0)+w.load;else giveStock(t,'food',w.load);w.load=0;return goBack(w)}
  // water and food: on to the next house that needs it, or home when the load is spent
  const nb=nextNeedy(w,res);if(nb){(w.seen??=[]).push(nb);w.stop=nb;w.tx=nb.x;w.ty=nb.y;return false}
  if(w.k==='food'&&w.src&&w.load>0){w.src.store=(w.src.store||0)+w.load;w.load=0}if(w.furn>0&&t){giveStock(t,'furniture',w.furn);w.furn=0}return goBack(w)}
function goBack(w,gone){if(gone){if(w.src&&w.src.out===w){w.src.out=null;w.src.next=S.t+reloadGap(w.src)}return true}w.back=true;w.tx=w.home.x;w.ty=w.home.y;return false}
function walkerRoadAim(w,t){
  const target={x:w.tx,y:w.ty},services=['water','food','tax','grain','storage'];
  if(!services.includes(w.k)&&w.k!=='supply'&&w.k!=='harvest')return target;
  const key=streetKey(target)+':'+(S.streetRevision||0);
  if(w.roadAim!==key){
    const from=w.roadAim?w:w.src||w.origin||w;
    const to=w.back?w.src||w.home:w.stop&&distSq(w.stop,target)<1?w.stop:w.to||target;
    w.roadAim=key;w.roadPath=streetRoute(t,from,to);w.usedStreet=w.roadPath.length>0;
  }
  while(w.roadPath.length&&distSq(w,w.roadPath[0])<14**2)w.roadPath.shift();
  if(w.roadPath.length)return w.roadPath[0];
  if(w.k==='supply'&&!w.usedStreet){
    if(!w.crossCountry)w.crossCountry=shipmentTrail(w.origin,t);
    while(w.crossCountry.length&&distSq(w,w.crossCountry[0])<24**2)w.crossCountry.shift();
    if(w.crossCountry.length)return w.crossCountry[0]
  }
  return target
}
function shipmentTrail(from,to){
  const point=k=>({x:k%LAND.N*LAND.CS,y:Math.floor(k/LAND.N)*LAND.CS});
  const start=landCell(from.x,from.y),end=landCell(to.x,to.y),{wet,road}=S.land;
  const straight=Math.ceil(dist(from,to)/LAND.CS),line=Array.from({length:straight+1},(_,i)=>({x:from.x+(to.x-from.x)*i/Math.max(1,straight),y:from.y+(to.y-from.y)*i/Math.max(1,straight)}));
  if(line.every(p=>wet[landCell(p.x,p.y)]!==2&&!inSolid(p.x,p.y,24)))return[];
  S.shipmentTrails??=new Map();
  const key=from.id+':'+to.id;
  if(!S.shipmentTrails.has(key)){
    const path=landSearch(LAND.N,(a,b,len)=>{
      const p=point(b);return wet[b]===2||inSolid(p.x,p.y,24)?Infinity:len*(road[b]?.5:1)
    },[start],k=>k===end);
    S.shipmentTrails.set(key,path?path.map(point):[])
  }
  return [...S.shipmentTrails.get(key)]
}
function stepWalkers(dt){const ws=S.walkers||[];for(let i=ws.length-1;i>=0;i--){const w=ws[i],t=S.towns[w.tid];
    if(!t||!t.alive||w.src&&!S.builds.includes(w.src)){
      if(w.k==='supply'&&w.origin?.alive)for(const [k,n] of Object.entries(w.cargo))giveStock(w.origin,k,n);
      if(w.k==='wood')finishWoodTrip(w);ws.splice(i,1);continue
    }
    if(w.wait>0){w.wait-=dt;continue}
    if(w.k==='wood'&&stepChopping(w,dt))continue;
    const aim=walkerRoadAim(w,t),onRoute=w.roadPath?.length>0;
    const delivery=!w.back&&(w.k==='water'||w.k==='food');
    if(delivery&&!onRoute)serve(w,w.k==='water'?'water':'food');
    const collecting=!w.back&&w.k==='tax';
    if(collecting&&!onRoute)collectTaxes(w,t);
    const arrived=!onRoute&&Math.hypot(w.tx-w.x,w.ty-w.y)<= (delivery||collecting?40:w.k==='wood'?8:24);
    const finished=delivery&&(!(w.load>0||w.furn>0)||w.stop?.hp===0||!S.builds.includes(w.stop));
    if(arrived||finished){if(walkerArrive(w,t))ws.splice(i,1);continue}
    const v=steerSolid(w,aim.x,aim.y,10),sp=(w.k==='supply'?Math.max(140,C.WALK):C.WALK)*(onRoute||onRoad(w.x,w.y)?C.ROAD_PACE:1);w.x+=v.x*sp*dt;w.y+=v.y*sp*dt;w.fa=Math.atan2(v.y,v.x);footfall(w)}}
// each staffed well, bazaar and granary keeps one carrier out at a time, always with a full load; when it comes home the
// next leaves after a reload that stretches with the crew present (10 s with a full crew).
const reloadGap=b=>C.RELOAD/Math.max(1/C.JOBS[b.k],staffK(b))/(overseen(b)?C.OVERSEE:1);
function dispatch(){
  const incoming=new Map();
  for(const w of S.walkers)if(w.k==='grain'&&!w.back)incoming.set(w.to,(incoming.get(w.to)||0)+w.load);
  const expected=m=>(m.store||0)+(incoming.get(m)||0);
  for(const b of S.builds){if(!['waterdepot','market','granary','taxoffice'].includes(b.k)||b.hp===0||b.fire||b.out||!staffed(b)||S.t<(b.next||0))continue;const t=settleOf(b);if(!t)continue;
    if(b.k==='taxoffice'){
      const stop=nextTaxHouse({x:b.x,y:b.y,tid:t.id,src:b});if(!stop){b.next=S.t+3;continue}
      b.out=newWalker(t,'tax',b,stop,{src:b,seen:[]})
    }else if(b.k==='waterdepot'||b.k==='market'){
      const water=b.k==='waterdepot',res=water?'water':'food',load=water?C.CARRY_WATER:Math.min(C.CARRY_FOOD,b.store||0);
      const furn=water?0:Math.min(C.CARRY_FURN,Math.floor(stockOf(t,'furniture')));
      if(load<=0&&furn<5)continue;
      const first=nextNeedy({x:b.x,y:b.y,town:b.town,src:b,load,furn},res);if(!first){b.next=S.t+3;continue}
      if(!water){b.store=(b.store||0)-load;if(furn>0)spendStock(t,'furniture',furn)}
      b.out=newWalker(t,res,b,first,{src:b,stop:first,load:water?Math.round(load*staffK(b)):load,seen:[first],furn})
    }else{
      const z=S.builds.filter(m=>m.k==='market'&&m.hp!==0&&!m.fire&&m.town===b.town&&staffed(m)&&expected(m)<=C.BAZAAR_MAX-40&&dist(m,b)<C.GRAIN_R&&shareStreets(t.i,b,m))
        .sort((a,c)=>(settleOf(c)===t)-(settleOf(a)===t)||expected(a)-expected(c)||dist(a,b)-dist(c,b))[0];
      const load=z?Math.min(C.CARRY_GRAIN,C.BAZAAR_MAX-expected(z),Math.floor(stockOf(t,'food'))):0;
      if(load<=0){b.next=S.t+3;continue}
      spendStock(t,'food',load);incoming.set(z,(incoming.get(z)||0)+load);b.out=newWalker(t,'grain',b,z,{src:b,load,to:z})
    }
  }
}
// One delivery per settlement, so an extra granary does not increase its share of the harvest.
function sendHarvest(farm,home,yieldFood){
  const granaries=new Map();
  for(const b of S.builds){if(b.k!=='granary'||b.hp===0||b.fire||b.town!==home.i)continue;
    const dest=settleOf(b);if(!dest||!streetAccess(dest,b)||dest===home&&!shareStreets(home.i,farm,b))continue;const prev=granaries.get(dest);
    if(!prev||dist(b,farm)<dist(prev,farm))granaries.set(dest,b)
  }
  if(!granaries.size){if(yieldFood>0&&shareStreets(home.i,farm,home))newWalker(home,'harvest',farm,home,{load:yieldFood,origin:farm});return}
  const recipients=Array.from(granaries,([dest,granary])=>({granary,pop:popOf(dest)}));
  const total=recipients.reduce((n,d)=>n+d.pop,0);let pop=0,sent=0;
  for(const d of recipients){pop+=total?d.pop:1;const allocated=Math.round(yieldFood*pop/(total||recipients.length)),load=allocated-sent;sent=allocated;
    if(load>0)newWalker(home,'harvest',farm,d.granary,{load,to:d.granary,origin:farm})
  }
}
// farms: 60 s of growing, 10 s of harvest, only while someone works them; the yield follows the crew; a carrier takes it to the granary
function stepFarms(dt){for(const b of S.builds){if(b.k!=='farm'||b.hp===0||b.fire||!staffed(b)||!streetAccess(settleOf(b),b))continue;
    b.work=(b.work||0)+staffK(b)*(overseen(b)?C.OVERSEE:1)*dt;b.workT=(b.workT||0)+dt;
    if(b.harvT!=null){b.harvT+=dt;if(b.harvT>=C.FARM_HARVEST){const t=settleOf(b),k=b.work/Math.max(1e-6,b.workT);b.harvT=null;b.grow=0;b.work=0;b.workT=0;if(t){
          sendHarvest(b,t,Math.round(C.FARM_YIELD*k));b.harvests=(b.harvests||0)+1}}}
    else{b.grow=(b.grow||0)+dt;if(b.grow>=C.FARM_GROW){b.grow=C.FARM_GROW;b.harvT=0}}}}
// houses: every 10 s their food and water fall by their occupants; without food settlers leave; without either for long, a house falls a level
function stepHouses(){for(const b of S.builds){if(b.k!=='house'||b.hp===0)continue;houseInit(b);const t=settleOf(b);
    b.food=Math.max(0,b.food-b.occ*C.HOUSE_FOOD_USE);b.water=Math.max(0,b.water-b.occ);
    if(b.occ&&(b.food<=0||b.water<=0))b.lack+=10;else b.lack=0;
    if(b.lack>=C.LACK_GRACE&&lv(b)>1){b.lvl=lv(b)-1;b.lack=0;b.good=0;houseFx(b,false);if(S.you&&S.role==='human'&&b.town===S.you.town)toast('A house in '+(t?t.name:'your town')+' fell back to level '+lv(b)+': it ran out of '+(b.water<=0?'water':'food')+'.')}
    houseGrow(b,t);
    if(b.occ&&b.food<=0){b.hungry+=10;if(b.hungry>=C.HUNGER_LEAVE){b.hungry=0;b.occ--;if(t){const a=rnd()*6.283;newWalker(t,'leaver',b,{x:t.x+Math.cos(a)*1100,y:t.y+Math.sin(a)*1100})}}}else b.hungry=0;
    // a house that fell a level and holds too many: the extra people are homeless and look for places elsewhere
    if(b.occ>occCap(b)){const n=b.occ-occCap(b);b.occ=occCap(b);rehouse(b,n)}}}
// a house grows a level once it has been well supplied for EVOLVE_T seconds and the town store holds the materials
// it must really be served: a well carrier and a bazaar trader have both reached it in the last 90 s (a new house's
// starting stock is not enough, or it grows and falls back with no services at all)
function houseGrow(b,t){const L=lv(b),served=S.t-(b.fedT??-1e9)<90&&S.t-(b.wateredT??-1e9)<90,well=served&&b.occ>0&&b.food>=houseMax(b)*.5&&b.water>=houseMax(b)*.5&&(L<2||(b.furn||0)>=C.FURN_KEEP*.5);
  if(L>=3){b.furn=Math.max(0,(b.furn||0)-b.occ*C.FURN_USE*10);if(b.furn<=0){b.flack=(b.flack||0)+10;if(b.flack>=C.LACK_GRACE){b.flack=0;b.lvl=2;b.good=0;houseFx(b,false);
    if(S.you&&S.role==='human'&&b.town===S.you.town)toast('A villa in '+(t?t.name:'your town')+' fell back to a cottage: it ran out of furniture. Build a carpenter.')}}else b.flack=0}
  if(!well||L>=C.EVOLVE_MAX||!t||S.t-(b.fellT??-1e9)<C.REGROW_WAIT){b.good=0;b.growWhy=null;return}b.good=(b.good||0)+10;if(b.good<C.EVOLVE_T)return;
  const m=C.EVOLVE_COST[L];if(matWhy(t,m)){b.growWhy=matWhy(t,m);return}
  for(const k in m)spendStock(t,k,m[k]);b.lvl=L+1;b.good=0;b.growWhy=null;b.food=Math.min(b.food,houseMax(b));b.water=Math.min(b.water,houseMax(b));houseFx(b,true);
  if(S.you&&S.role==='human'&&b.town===S.you.town)toast('A '+HOUSE_NAMES[L-1]+' in '+t.name+' grew into a '+HOUSE_NAMES[L]+' ('+matTxt(m)+' from the store).')}
// dust and a chime when a house grows; a crumble and a falling note when it falls back
function houseFx(b,up){if(!up)b.fellT=S.t;const near=!!(S.you&&Math.hypot(b.x-S.you.x,b.y-S.you.y)<1400);
  for(let k=0;k<6;k++)S.fx.push({k:'dust',x:b.x+Math.cos(k*1.047)*30,y:b.y+Math.sin(k*1.047)*30,t:0,life:up?1.1:1.4});
  S.fx.push({k:'ring',x:b.x,y:b.y,r:up?50:40,t:0,life:.8,col:up?'#ffe08a':'#9a8a7a'});
  if(near)S.fx.push({k:'txt',x:b.x,y:b.y,z:80,text:up?'Now a '+HOUSE_NAMES[lv(b)-1]:'Fell to a '+HOUSE_NAMES[lv(b)-1],t:0,life:1.6,col:up?'#ffe08a':'#e0b0a0'});
  sfx(up?'evolve':'devolve',near)}
// carpenters: a batch of furniture every CARPENTER_T seconds of full-crew work, while the store has the wood
function stepCarpenters(dt){for(const b of S.builds){if(b.k!=='carpenter'||b.hp===0||b.fire)continue;const t=settleOf(b);if(!streetAccess(t,b))continue;
    if(stockOf(t,'wood')<C.CARPENTER_BATCH){b.idle='No wood in the store';b.sawing=false;continue}b.idle=null;
    const k=staffK(b)*(overseen(b)?C.OVERSEE:1);b.sawing=k>0;b.cw=(b.cw||0)+k*dt;
    if(b.cw>=C.CARPENTER_T){b.cw-=C.CARPENTER_T;spendStock(t,'wood',C.CARPENTER_BATCH);giveStock(t,'furniture',C.CARPENTER_BATCH);b.made=(b.made||0)+C.CARPENTER_BATCH;
      if(S.you&&Math.hypot(b.x-S.you.x,b.y-S.you.y)<900){S.fx.push({k:'txt',x:b.x,y:b.y,z:70,text:'+'+C.CARPENTER_BATCH+' furniture',t:0,life:1.2,col:'#e8c08a'});sfx('saw',true)}}}}
// what the overseer would say about a town, most urgent first (owner, 2026-12-01: also a helper opened from the town view)
function overseerAdvice(t){const hs=housesOf(t).filter(b=>b.occ>0),out=[];if(!hs.length)return out;
  const noFood=hs.filter(b=>b.food<=0).length,noWater=hs.filter(b=>b.water<=0).length,villas=hs.filter(b=>lv(b)>=3),noFurn=villas.filter(b=>(b.furn||0)<=0).length,many=n=>n===1?'1 house':n+' houses';
  if(noWater)out.push({k:'water',n:noWater,txt:many(noWater)+' in '+t.name+' '+(noWater===1?'has':'have')+' no water. Build wells near them (not on high ground).'});
  if(noFood)out.push({k:'food',n:noFood,txt:many(noFood)+' in '+t.name+' '+(noFood===1?'is':'are')+' hungry. '+(civicIn(t,'farm')<Math.ceil(hs.length/2)?'Build more farms beside rivers':'Keep the granary and bazaar staffed')+', and a bazaar near the houses.'});
  if(noFurn)out.push({k:'furn',n:noFurn,txt:'Villas in '+t.name+' are out of furniture. '+(!civicIn(t,'carpenter')?'Build a carpenter.':stockOf(t,'furniture')>=5?'There is furniture in the store: a bazaar near the villas carries it to them.':stockOf(t,'wood')<C.CARPENTER_BATCH?'Your carpenter needs wood in the store.':'Your carpenter needs workers.')});
  if(stockOf(t,'wood')<20&&hs.some(b=>b.growWhy))out.push({k:'wood',n:1,txt:'Houses in '+t.name+' are ready to grow but the builders have no wood. Build another woodcutter.'});
  return out}
// the overseer, as Pharaoh's advisors: when your town lacks something its houses need, one line says what and what to build;
// each warning waits 75 s before it repeats, and nothing is said while the guided first day runs its own lessons
function overseer(){const h=S.you;if(!h||S.role!=='human'||S.autoplay)return;const t=firstTown(h.town);if(!t||!t.alive)return;if(S.tut&&!S.tut.done&&S.t<480)return;
  if(housesOf(t).filter(b=>b.occ>0).length<2)return;const say=(k,txt)=>{S.warned=S.warned||{};if(S.t-(S.warned[k]??-1e9)<75)return false;S.warned[k]=S.t;announce('Overseer: '+txt);sfx('warn',true);return true};
  for(const a of overseerAdvice(t))if((a.k!=='water'&&a.k!=='food'||a.n>=2)&&say(a.k,a.txt))return}
const SERVICE_VIEWS={
  food:{name:'Food',kind:'market',reach:()=>C.BAZAAR_R},
  water:{name:'Water',kind:'well',reach:()=>C.WELL_R},
  tax:{name:'Taxes',kind:'taxoffice',reach:()=>C.TAX_R}
};
function serviceProviders(faction,service){
  const {kind}=SERVICE_VIEWS[service];
  return S.builds.filter(b=>(b.k===kind||service==='water'&&b.k==='waterdepot')&&b.town===faction&&b.hp!==0&&settleOf(b))
}
function houseService(b,service,providers){
  const {reach,kind}=SERVICE_VIEWS[service],r2=reach()**2;
  const local=providers.filter(p=>(p.k==='waterdepot'||distSq(p,b)<=r2)&&shareStreets(b.town,p,b)&&(service!=='tax'||p.settlementId===b.settlementId));
  if(!local.length)return{status:'blocked',text:'No connected '+(service==='water'?'water source':bName({k:kind}).toLowerCase())+' in range.'};
  if(!local.some(p=>staffed(p)&&!p.fire))return{status:'blocked',text:'The '+bName({k:kind}).toLowerCase()+' in range is idle or on fire.'};
  if(service==='tax')return S.t-(b.taxedAt??-Infinity)<60?{status:'ready',text:'A collector visited in the last minute.'}:{status:'waiting',text:'Waiting for a tax collector.'};
  if(S.t-(b[suppliedAt(service)]??-Infinity)>=90||b[service]<houseMax(b)*.5){
    const empty=service==='food'&&local.every(p=>!(p.store>0)&&!(p.out?.load>0));
    return{status:'waiting',text:empty?'The bazaar is waiting for grain.':'Waiting for a '+service+' delivery.'}
  }
  return{status:'ready',text:'Supplied.'}
}
function foodFlow(t,hs){
  const stalls=serviceProviders(t.i,'food').filter(b=>b.settlementId===t.id).reduce((n,b)=>n+(b.store||0),0);
  const grain=S.walkers.reduce((n,w)=>n+(w.k==='grain'&&w.to?.settlementId===t.id?w.load:0),0);
  const low=hs.filter(b=>b.occ>0&&b.food<houseMax(b)*.5).length;
  return 'Store '+Math.floor(stockOf(t,'food'))+' · on the way to bazaars '+Math.floor(grain)+' · at the stalls '+Math.floor(stalls)+' · '+low+' low '+(low===1?'pantry':'pantries')+'.'
}
// the overseer's report, opened from the town view (H, pad Y): people and work, what the town lacks, the first day's next step
function openOverseer(){const h=S.you;if(!h)return;const focus=townView||h,t=nearestOwn(h.town,focus.x,focus.y);if(!t)return;if(S.tut)S.tut.askedOverseer=1;
  const hs=housesOf(t),people=hs.reduce((a,b)=>a+(b.occ||0),0),room=hs.reduce((a,b)=>a+occCap(b),0),wp=S.builds.filter(b=>b.settlementId===t.id&&b.hp!==0&&C.JOBS[b.k]),
    jobs=wp.reduce((a,b)=>a+C.JOBS[b.k],0),filled=wp.reduce((a,b)=>a+(crewOf(b)||0),0),idle=wp.filter(b=>!staffed(b)).map(bName);
  const adv=overseerAdvice(t),tg=tutActive()&&tutTracked();const p=s=>'<p>'+s+'</p>';
  const body=p('<b>People</b> '+people+' in '+hs.length+' house'+(hs.length===1?'':'s')+' (room for '+room+'). Settlers come while there is room, and leave a hungry house.')+
    p('<b>Work</b> '+filled+' of '+jobs+' jobs filled'+(idle.length?'; idle for want of workers: '+idle.join(', '):'')+'.')+
    p('<b>Food deliveries</b> '+foodFlow(t,hs))+
    p('<b>Store</b> wood '+Math.floor(stockOf(t,'wood'))+', stone '+Math.floor(stockOf(t,'stone'))+(stockOf(t,'furniture')>=1?', furniture '+Math.floor(stockOf(t,'furniture')):''))+
    (adv.length?adv.map(a=>p('• '+a.txt)).join(''):p(hs.length?'Nothing is lacking. Your houses are fed and watered.':'No houses yet: build one and settlers will come.'))+
    (tg&&tg.ch===1&&!tg.side?p('<b>Next</b> '+tg.name+'. '+tg.hint):'');
  const views=townView?Object.entries(SERVICE_VIEWS).map(([service,{name}])=>({label:(townView.service===service?'Hide ':'Show ')+name.toLowerCase()+' coverage',
    sub:'Green ✓ served · amber ! waiting · red × unavailable',act:()=>{townView.service=townView.service===service?null:service;closeMenu()}})):[];
  openMenu({title:'Overseer of '+t.name,body,items:[...views,{label:'Back to the town view',act:()=>closeMenu()}],back:()=>closeMenu()})}
// the hero walking to a site chosen in the town view builds it on arrival
function stepOrder(){
  const h=S.you,o=h?.order;
  if(!o)return;
  if(h.dead||h.mode!=='ground'){cancelSupply(o.supply);h.order=null;h.tx=h.ty=null;return}
  if(h.job||o.supply?.incoming)return;
  if(!o.supply?.town?.alive){h.order=null;h.tx=h.ty=null;return}
  if(h.tx==null){h.tx=o.x;h.ty=o.y}
  if(distSq(h,o)>=32**2)return;
  const old={x:h.x,y:h.y};
  h.x=o.x;h.y=o.y;h.siteBuild=true;h.buildMaterials=o.supply;h.placingOrder=o;
  try{
    if(!build(h,o.k))cancelSupply(o.supply);
    h.order=null
  }finally{Object.assign(h,old);h.siteBuild=false;h.buildMaterials=null;h.placingOrder=null}
}
function migrantArrive(w,t){
  const p=w.plot;
  if(!t.housing?.includes(p))return true;
  p.incoming=false;
  const h=S.humans.find(h=>h.id===p.owner);
  if(!h)return true;
  h.migrantPlot=p;
  try{
    if(housingWhy(h,p)&&h.hero)return true;
    if(!h.hero&&(buildTileWhy(p,'house')||!streetAccess(t,{...p,k:'house'})))return true;
    t.housing.splice(t.housing.indexOf(p),1);
    if(finishBuild(h,{k:'house',x:p.x,y:p.y})){
      const b=S.builds[S.builds.length-1];houseInit(b);b.occ=1;
    }
  }finally{h.migrantPlot=null}
  return true
}
function sendMigrants(t){
  const p=t.housing?.find(p=>!p.incoming&&!p.supply.incoming);
  if(!p)return false;
  p.incoming=true;
  newWalker(t,'migrant',t,p,{plot:p});
  return true
}
// Hear the axe at the tree and the chisel at a staffed quarry.
function townSounds(){const h=S.you;if(!h||S.headless||S.role!=='human')return;S.workSnd=(S.workSnd||0)+1;if(S.workSnd%2)return;
  let sound=null,bd=520;for(const b of S.builds){if(b.k!=='quarry'||b.hp===0||b.fire||!staffed(b))continue;const d=dist(b,h);if(d<bd){bd=d;sound='chisel'}}
  for(const w of S.walkers){if(w.k!=='wood'||w.leg!=='chop')continue;const d=dist(w,h);if(d<bd){bd=d;sound='chop'}}
  if(sound)sfx(sound,true)}
function stepEconomy(dt){const tick=p=>Math.floor(S.t/p)!==Math.floor((S.t-dt)/p);
  for(const t of aliveTowns()){for(const r of MATS)if(t[r]==null)t[r]=0;if(t.hall==null)t.hall=t.outpost?C.OUTPOST_POP:C.HALL_POP}
  if(tick(1))stepQuests();
  if(tick(2))for(const t of aliveTowns())allocate(t);
  if(tick(1)){stepTownRoads();stepFires();stepPeople();supplyWells();dispatch();dispatchWoodcutters();dispatchStorage();townSounds();stepOrder()}
  if(tick(5))overseer();
  if(tick(10)){easePrices();sendFoodSupplies()}
  if(tick(10))stepHouses();
  stepFarms(dt);stepWalkers(dt);stepCanalPlan(S.you,dt);
  // settlers walk in to a house with room while the walls stand and no raid is on
  if(tick(C.SETTLER_EVERY))for(const t of aliveTowns()){const raided=S.t-(t.raidT??-999)<60;if(raided||wallsDown(t))continue;
    if(sendMigrants(t))continue;
    const hs=housesOf(t).filter(b=>{houseInit(b);return b.occ+b.inc<occCap(b)});if(!hs.length)continue;const b=hs[Math.floor(rnd()*hs.length)],a=rnd()*6.283;
    b.inc++;newWalker(t,'settler',{x:t.x+Math.cos(a)*1100,y:t.y+Math.sin(a)*1100},b,{house:b})}
  if(tick(10))for(const t of aliveTowns()){giveStock(t,'wood',2);giveStock(t,'stone',1)}
  // Quarry output follows the workers who were present for the cycle.
  for(const b of S.builds)if(C.PROD[b.k]&&b.hp!==0&&!b.fire){b.work=(b.work||0)+staffK(b)*(overseen(b)?C.OVERSEE:1)*dt;b.workT=(b.workT||0)+dt}
  stepCarpenters(dt);
  if(tick(PRODUCTION_INTERVAL)){for(const b of S.builds){const P=C.PROD[b.k];if(!P||b.hp===0||b.fire)continue;const t=settleOf(b),k=(b.work||0)/Math.max(1e-6,b.workT||PRODUCTION_INTERVAL);b.work=0;b.workT=0;if(!t||!streetAccess(t,b))continue;if(b.k==='quarry'&&!outcropNear(b.x,b.y))continue;
      for(const r in P){storeWorkshop(t,b,r,P[r]*k);b.made=P[r]*k}}
    for(const t of aliveTowns())t.food=Math.min(t.food,foodCap(t))}}

// ---- placing buildings, and what the bot heroes build
function placeWhy(h,k){if(k==='quarry'){const t=nearestOwn(h.town,h.x,h.y);if(!t||dist(t,h)>C.WORK_REACH)return'Build it within '+C.WORK_REACH+' paces of a settlement of yours';
    if(!outcropNear(h.x,h.y))return'Build it beside a stone outcrop';if(S.builds.some(b=>b.k===k&&b.hp!==0&&Math.hypot(b.x-h.x,b.y-h.y)<300))return'Another quarry already works here';return null}
  if(k==='farm'&&!nearRiver(h.x,h.y))return'Build it beside a river or connected canal';
  if(k==='well'&&onMountain(h.x,h.y))return'Not on high ground: wells go on the flat';return undefined}
// houses first when the settlers have no room left; then the food and water chain; then wood, stone and fire
function botWant(t){const has=k=>civicIn(t,k),n=S.builds.filter(b=>b.settlementId===t.id&&b.hp!==0).length,hs=housesOf(t);
  if(!hs.length&&needsHousing(t))return'house';if(!has('woodcutter'))return'woodcutter';
  // houses grow only once a well and a bazaar serve them (RULE 21), so the cheap well comes early
  if(!has('well')&&hs.length>=2)return'well';if(!has('farm')&&botSite(t,'farm',()=>.5))return'farm';
  if(!has('granary'))return'granary';if(!has('market'))return'market';if(!has('well'))return'well';
  if(needsHousing(t))return'house';if(!has('firehouse')&&n>=5)return'firehouse';
  if(!has('carpenter')&&hs.some(b=>lv(b)>=2))return'carpenter';
  if(hs.filter(b=>b.water<=0).length>2&&has('well')<4)return'well';
  // hungry houses get a farm before the labour gate: hunger drives settlers out, which keeps jobs ahead of people and
  // the gate shut, so with the farm after it the bot never built a second farm (owner, 2026-11-30; z2 828f046a)
  if(hs.filter(b=>b.food<=0).length>1&&has('farm')<Math.floor(hs.length/3)+1&&botSite(t,'farm',()=>.5))return'farm';
  // growing houses eat more and the carpenter burns wood: a hungry town with an empty store gets another farm, up to one
  // per two houses, and a town short of wood gets a second woodcutter (owner, 2026-11-30: the town plays like Pharaoh)
  if(stockOf(t,'food')<40&&hs.some(b=>b.food<=0)&&has('farm')<Math.floor(hs.length/2)+1&&botSite(t,'farm',()=>.5))return'farm';
  if(has('farm')<Math.ceil(hs.length/3)&&botSite(t,'farm',()=>.5))return'farm';
  // food in the store but hungry houses means the bazaar cannot carry it all: a second bazaar; villas need stone: a quarry
  if(stockOf(t,'food')>=80&&hs.filter(b=>b.food<=0).length>=2&&has('market')<2)return'market';
  if(!has('quarry')&&stockOf(t,'stone')<60&&S.quarries.some(q=>Math.hypot(q.x-t.x,q.y-t.y)<C.WORK_REACH-100))return'quarry';
  if(stockOf(t,'wood')<60&&has('woodcutter')<2&&hs.length>=4)return'woodcutter';
  if(!has('storageyard')&&S.builds.some(b=>b.settlementId===t.id&&b.excess>0))return'storageyard';
  if((t.jobs||0)-(t.pop||0)>4)return null;
  if(!has('taxoffice')&&hs.some(b=>b.occ>0))return'taxoffice';
  if(!has('quarry')&&S.quarries.some(q=>Math.hypot(q.x-t.x,q.y-t.y)<C.WORK_REACH-100))return'quarry';
  return['smithy','stable'].find(k=>!has(k)&&(!CIVIC[k].lvl||lv(t)>=CIVIC[k].lvl))}
// Search around the hall or outcrop for a clear rectangle for a wide building.
function botWideSite(t,k,origin,heading,distances){
  for(const d of distances)for(let i=0;i<16;i++){
    const a=heading+i*Math.PI/8,p=buildSite(k,{x:origin.x+Math.cos(a)*d,y:origin.y+Math.sin(a)*d,town:t.i});
    if(footprintWhy({...p,town:t.i},k)||S.builds.some(b=>b.hp!==0&&buildOverlap(k,p,b)))continue;
    if(k!=='quarry'||!placeWhy({...p,town:t.i},k))return p
  }
  return null
}
function botSite(t,k,R=rnd){if(k==='quarry'){
    const outcrops=S.quarries.filter(q=>dist(q,t)<C.WORK_REACH-200).sort((a,b)=>dist(a,t)-dist(b,t));
    for(const q of outcrops){const site=botWideSite(t,k,q,Math.atan2(t.y-q.y,t.x-q.x),[120,180]);if(site)return site}
    return null
  }
  if(k==='farm'){if(t.farmSite&&nearRiver(t.farmSite.x,t.farmSite.y)&&!S.builds.some(b=>Math.hypot(b.x-t.farmSite.x,b.y-t.farmSite.y)<80))return t.farmSite;const r0=t.r+60,r1=Math.max(r0+40,ringR(t)-50),ph=R()*6.283;
    for(let i=0;i<48;i++){const a=ph+i*.7,d=r0+(r1-r0)*((i*.37)%1),x=t.x+Math.cos(a)*d,y=t.y+Math.sin(a)*d;if(nearRiver(x,y)&&!inSolid(x,y,40)&&withinLimits(t,x,y)&&!S.builds.some(b=>Math.hypot(b.x-x,b.y-y)<80))return t.farmSite={x,y}}return null}
  const a=R()*6.28,d=k==='house'?t.r+50+R()*160:t.r*.5+R()*120,x=t.x+Math.cos(a)*d,y=t.y+Math.sin(a)*d;
  if(BUILD_FOOTPRINT[k])return botWideSite(t,k,t,a,[d,t.r+100,t.r+240,t.r+370]);
  if(k==='taxoffice'){const b=housesOf(t).find(h=>h.occ>0);if(b){const dir=Math.atan2(t.y-b.y,t.x-b.x);return{x:b.x+Math.cos(dir)*140,y:b.y+Math.sin(dir)*140}}}
  return k==='well'&&onMountain(x,y)?{x:t.x+Math.cos(a)*t.r*.4,y:t.y+Math.sin(a)*t.r*.4}:{x,y}}

// fire: a building out of reach of a staffed fire station grows riskier; once it burns it loses health until put out
function covered(b){return S.builds.some(f=>f.k==='firehouse'&&f.town===b.town&&f.hp!==0&&staffed(f)&&!f.fire&&Math.hypot(f.x-b.x,f.y-b.y)<C.FIRE_R&&shareStreets(b.town,f,b))}
const burnable=b=>b.hp!==0&&(b.k==='house'||C.JOBS[b.k]);
function stepFires(){for(const b of S.builds){if(!burnable(b))continue;const cov=covered(b),you=S.you&&S.role==='human'&&!S.you.dead&&S.you.mode==='ground'&&Math.hypot(S.you.x-b.x,S.you.y-b.y)<110&&S.you.town===b.town;
    if(b.fire){damageBuild(b,(b.max||ARMY.HP[b.k]||300)*.03);if(!S.headless&&nearPlayer(b)){S.fx.push({k:'spark',x:b.x+rr(-20,20),y:b.y+rr(-20,20),z:50,t:0,life:.7,col:'#ff8a3a'});S.fx.push({k:'dust',x:b.x,y:b.y,t:0,life:1.2})}
      if(b.hp<=0){b.fire=null;if(S.you&&b.town===S.you.town)toast('The '+(CIVIC[b.k]?CIVIC[b.k].n.toLowerCase():b.k)+' burned down.');continue}
      b.douse=(b.douse||0)+(cov?1:0)+(you?1:0);if(b.douse>=3){b.fire=null;b.douse=0;b.risk=0;if(S.you&&b.town===S.you.town)toast('The fire at the '+(CIVIC[b.k]?CIVIC[b.k].n.toLowerCase():b.k)+' is out.')}continue}
    if(cov){b.risk=0;continue}b.risk=(b.risk||0)+1;
    if(b.risk>C.FIRE_SAFE&&rnd()<C.FIRE_P){b.fire=S.t||.001;b.douse=0;if(S.you&&S.role==='human'&&b.town===S.you.town)sfx('bell',true);if(S.you&&S.role==='human'&&b.town===S.you.town)announce('Fire at a '+(CIVIC[b.k]?CIVIC[b.k].n.toLowerCase():b.k)+' in '+(settleOf(b)||{name:'your town'}).name+'! Stand beside it to beat it out; a staffed fire station within 700 paces keeps fires away.')}}}

// ---- hooks into the existing sim, set up once every file is loaded (called from wire.js)
function wireEconomy(){
  {const n0=newGame;newGame=function(){const s=n0.apply(this,arguments);for(const t of s.towns){Object.assign(t,C.START_RES);t.hall=C.HALL_POP;t.pop=C.HALL_POP}s.walkers=[];s.foot=null;s.roadNew=[];makeQuarries();return s}}
  {const f0=foundVillage;foundVillage=function(){const v=f0.apply(this,arguments);Object.assign(v,C.VILLAGE_RES);v.hall=C.OUTPOST_POP;v.pop=C.OUTPOST_POP;return v}}
  {const c0=civicWhy;civicWhy=function(h,k){const p=placeWhy(h,k);if(k==='quarry')return p;return c0(h,k)||p||null}}
  // a house levels up only with food and water in it (owner); the crystals are still paid as before
  // houses grow by themselves now (owner, 2026-11-30); towns and watchtowers also need wood and stone from the store
  {const u0=canUpgrade;canUpgrade=function(h,kind,o){if(kind==='house')return'Houses grow by themselves: keep them fed and watered, with wood in the store';
    const w=u0.apply(this,arguments);if(w)return w;return matWhy(upTown(kind,o),upMat(kind,o))}}
  // in the town view the action buttons look and build instead of fighting (keys, pad and touch alike)
  {const hc0=humanCtx;humanCtx=function(h){const c=hc0.apply(this,arguments);if(!(townView&&h===S.you&&c&&!h.job))return c;
    return{...c,A:{l:'Look',why:null,sub:'The building in the middle of the view'},X:{l:'Build here',why:null,sub:'In the middle of the view'},Y:{l:'Overseer',why:null,sub:'What your town lacks'}}}}
  {const ha0=humanAct;humanAct=function(h,slot){if(townView&&h===S.you&&!h.job){if(slot==='A'){inspectAt(townView);return true}if(slot==='X'){openBuild();return true}if(slot==='Y'){openOverseer();return true}}return ha0.apply(this,arguments)}}
  {const hh0=hurtHuman;hurtHuman=function(h,d){if(h&&h===S.you&&townView&&d>0){cancelPlacing(h,true);leaveTownView();toast('You are hurt! Back to your hero.')}return hh0.apply(this,arguments)}}
  // building from the town view (Pharaoh places from above): the build menu is for the spot in the middle of the view; a
  // choice sends the hero there to build it, and the gold and materials are paid when the work starts
  {const ob0=openBuild;openBuild=function(){const h=S.you;if(!townView||!h)return ob0.apply(this,arguments);const hx=h.x,hy=h.y;h.x=townView.x;h.y=townView.y;
    try{ob0.apply(this,arguments)}finally{h.x=hx;h.y=hy}if(menu){menu.title='Build in the middle of the view';S.fx.push({k:'mark',x:townView.x,y:townView.y,t:0,life:1.2,r:40,col:'#ffe08a'})}}}
  {const b0=build;build=function(h,k){if(!(h&&h===S.you&&townView&&!h.siteBuild))return b0.apply(this,arguments);
    const {x,y}=placeSpot(h,k),why=canBuildAt(h,k,x,y);if(why){sayTo(h,why);return false}
    if(h.order)return false;
    const t=payerFor(h,k,x,y),supply=reserveMaterials(t,C.RES_COST[k]);
    h.order={k,x,y,supply};if(!supply.incoming){h.tx=x;h.ty=y}
    toast(supply.incoming?supplyText(supply):'Your hero sets off to build '+bName({k}).toLowerCase()+'.');return true}}
  {const g0=upgrade;upgrade=function(h,kind,o){const m=kind==='house'?null:upMat(kind,o),t=m&&upTown(kind,o),ok=g0.apply(this,arguments);if(ok&&m&&t)for(const k in m)spendStock(t,k,m[k]);return ok}}
  // outcrops in the 3D view: a cluster of pale boulders each
  {const b0=g3Build;g3Build=function(){b0();if(!S.quarries||!G3.scene)return;const n=S.quarries.length*6,m=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),new THREE.MeshLambertMaterial({color:0xffffff,flatShading:true}),n);let i=0;
    for(const q of S.quarries){const R=mulberry32(q.seed);for(let k=0;k<6;k++){const a=R()*6.283,d=R()*q.r,x=q.x+Math.cos(a)*d,y=q.y+Math.sin(a)*d,r=12+R()*16;put(m,i,x,y,groundH(x,y)+r*.35,r*1.2,r*.9,r,R()*6);m.setColorAt(i++,_c.set(['#b9b4a8','#a8a398','#cfcabd'][k%3]))}}
    m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;G3.scene.add(m)}}
  {const b1=g3Build;g3Build=function(){b1();if(G3.scene)econ3dBuild(G3.scene)}}
  {const s0=stepBuilds;stepBuilds=function(dt){s0(dt);stepEconomy(dt)}}
  {const d0=destroyBuild;destroyBuild=function(b){if(b&&b.k==='house'&&b.occ>0){rehouse(b,b.occ);b.occ=0}return d0.apply(this,arguments)}}
  // task rewards for you lean to materials your town is short of (owner: a way for the hero to get wood and stone)
  {const q0=newQuest;newQuest=function(h,kind){const q=q0.apply(this,arguments);if(q&&h&&h.you&&q.gold&&rnd()<.5){const t=firstTown(h.town);q.mat={k:scarcer(t),n:Math.round(q.gold*1.5)};q.gold=Math.round(q.gold*.4)}return q}}
}

// ---- the resource bar (top left): your nearest settlement's stockpile, your purse and crystals, its settlers and work
function resRow(t){if(!t)return'';const ks=MATS.concat(stockOf(t,'furniture')>0||civicIn(t,'carpenter')?['furniture']:[]);return ks.map(k=>`<span class="rs" title="${k[0].toUpperCase()+k.slice(1)}">${RES_ICON[k]}<b>${Math.floor(stockOf(t,k))}</b></span>`).join('')}
const resEl=document.getElementById('res');let resSig='';
function resTown(h){return h?storeNear(h)||nearestOwn(h.town,h.x,h.y):null}
function paintRes(){const h=S&&S.you;if(!h||S.role!=='human'||FILM){if(resSig){resSig='';resEl.innerHTML='';resEl.hidden=true}return}
  const t=resTown(h);const short=t&&t.jobs>t.employed,sig=t?resRow(t)+`<span class="rs" title="Your gold">${RES_ICON.gold}<b>${h.gold}</b></span><span class="rs" title="Sky crystals: yours + the town store">${RES_ICON.crystals}<b>${h.crystals}${storeNear(h)?'+'+poolOf(storeNear(h)):''}</b></span><span class="rs" title="Settlers / room in houses">${RES_ICON.folk}<b>${Math.floor(t.pop||0)}/${popCap(t)}</b></span><span class="rs${short?' short':''}" title="Settlers at work / jobs">${RES_ICON.work}<b>${t.employed||0}/${t.jobs||0}</b></span><span class="rn">${t.name} · ${ageOf(t)}</span>`:'';
  if(sig!==resSig){resSig=sig;resEl.innerHTML=sig;resEl.hidden=!sig}}
// carriers dress for their load: water blue, food and grain ochre, the harvest gold; newcomers pale, leavers grey
// Cloth and headwear distinguish jobs at work and on the road.
const WORKER_SKINS={
  farm:{cloth:'#7b9444',trim:'#e1bd74',hat:'brim'},
  granary:{cloth:'#bd9437',trim:'#ead193',hat:'wrap'},
  market:{cloth:'#bd603a',trim:'#f1d9a4',hat:'wrap'},
  well:{cloth:'#4f94bd',trim:'#e7dfc8',hat:'band'},
  waterdepot:{cloth:'#276f9e',trim:'#83c4df',hat:'hood'},
  woodcutter:{cloth:'#3d805d',trim:'#a85f35',hat:'cap'},
  quarry:{cloth:'#626b82',trim:'#d3c8ad',hat:'cap'},
  carpenter:{cloth:'#966b45',trim:'#eed6a0',hat:'band'},
  smithy:{cloth:'#464651',trim:'#d89555',hat:'hood'},
  storageyard:{cloth:'#8e784f',trim:'#76aaa2',hat:'wrap'},
  recruiter:{cloth:'#526463',trim:'#eee0b3',hat:'band'},
  cityhall:{cloth:'#9f8969',trim:'#f0c676',hat:'cap'},
  firehouse:{cloth:'#a53733',trim:'#ffd095',hat:'brim'},
  taxoffice:{cloth:'#8251a2',trim:'#ebbf59',hat:'band'},
  stable:{cloth:'#458e86',trim:'#b28157',hat:'brim'},
  tower:{cloth:'#384e6b',trim:'#c7d2d9',hat:'cap'},
  barracks:{cloth:'#854348',trim:'#cbd1d4',hat:'cap'},
  supply:{cloth:'#77674a',trim:'#b7d0cb',hat:'brim'},
  migrant:{cloth:'#d7c3a1',trim:'#97a590',hat:null},
  leaver:{cloth:'#817462',trim:'#b29f8f',hat:null}
};
function workerSkin(w){
  const role=w.k==='harvest'?'farm':w.k==='commute'?w.person?.job?.k||w.src?.k:w.src?.k||w.k;
  return WORKER_SKINS[w.skin||role]||WORKER_SKINS.migrant
}
const bName=b=>CIVIC[b.k]?CIVIC[b.k].n:b.k==='tower'?'Watchtower':b.k==='barracks'?'Barracks':b.k==='house'?'House':b.k==='outpost'?'Outpost':b.k;
// Pharaoh's building info: in the town view, a tap (or J / A on the building in the middle) shows who lives or works
// there, what it holds, and what it still needs
function inspectAt(p){if(S.city){cityInspect(p);return}const b=S.builds.filter(b=>b.hp!==0&&Math.hypot(b.x-p.x,b.y-p.y)<110).sort((a,c)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(c.x-p.x,c.y-p.y))[0];
  if(!b){toast('Nothing built there.');return}if(townView&&S.tut)S.tut.looked=b.k;const t=settleOf(b),own=S.you&&b.town===S.you.town,row=(a,v)=>`<p><b>${a}</b> ${v}</p>`;let title,body='';
  if(b.k==='house'){houseInit(b);const L=lv(b),nm=HOUSE_NAMES[L-1];title=nm[0].toUpperCase()+nm.slice(1)+' (level '+L+')';
    body=row('People',b.occ+' of '+occCap(b))+row('Food',Math.floor(b.food)+' of '+houseMax(b))+row('Water',Math.floor(b.water)+' of '+houseMax(b))+(L>=2?row('Furniture',Math.floor(b.furn||0)+' of '+C.FURN_KEEP):'')+(b.occ&&b.food<=0?row('Hungry','a settler leaves in '+Math.max(0,C.HUNGER_LEAVE-(b.hungry||0))+' s unless food comes'):'');
    const fed=S.t-(b.fedT??-1e9)<90,wat=S.t-(b.wateredT??-1e9)<90,m=C.EVOLVE_COST[L];
    const recover=Math.ceil(C.REGROW_WAIT-(S.t-(b.fellT??-1e9)));
    const need=L>=C.EVOLVE_MAX?'It is as grand as a house gets.':!b.occ?'It needs settlers before it can grow.':!wat?'No water arrived lately. Check road access to a staffed well or water depot.':!fed?'A bazaar trader has not reached it lately. Check for a staffed bazaar in range and grain deliveries.':b.food<houseMax(b)*.5||b.water<houseMax(b)*.5?'Its food and water must stay half full.':L>=2&&(b.furn||0)<C.FURN_KEEP*.5?'It needs furniture from a carpenter, carried by the bazaar.':recover>0?'It can grow again in '+recover+' s.':b.growWhy?'The builders wait for materials: '+b.growWhy.toLowerCase()+'.':'Growing: '+Math.min(C.EVOLVE_T,b.good||0)+' of '+C.EVOLVE_T+' s.';
    if(own&&b.occ&&townView?.service){const service=townView.service;body+=row(SERVICE_VIEWS[service].name+' coverage',houseService(b,service,serviceProviders(b.town,service)).text)}
    body+=row(L>=C.EVOLVE_MAX?'Grown':'Next: a '+HOUSE_NAMES[L],L<C.EVOLVE_MAX?'('+matTxt(m)+(L>=2?', furniture':'')+') '+need:need)}
  else{title=bName(b)+(lv(b)>1?' (level '+lv(b)+')':'');if(C.JOBS[b.k])body+=row('Workers',(crewOf(b)||0)+' of '+C.JOBS[b.k]+(staffed(b)?'':' · it is idle without workers'));
    if(b.k==='farm')body+=row('Field',b.harvT!=null?'harvesting':Math.round(100*(b.grow||0)/C.FARM_GROW)+'% grown')+row('Harvests',b.harvests||0);
    if(b.k==='carpenter')body+=row('Made',(b.made||0)+' furniture')+(b.idle?row('Waiting',b.idle):'');
    if(b.k==='woodcutter')body+=row('Wood delivered',b.made||0)+row('Workers on trips',b.woodOut||0);
    if(workshopMaterial(b))body+=row('Overflow waiting',Math.floor(b.excess||0)+' '+workshopMaterial(b));
    if(b.k==='storageyard')body+=row('Wood',Math.floor(b.inventory?.wood||0)+' of '+C.YARD_STORE)+row('Stone',Math.floor(b.inventory?.stone||0)+' of '+C.YARD_STORE);
    if(C.JOBS[b.k]&&!streetAccess(t,b))body+=row('Road access','No completed road along this footprint');
    if(b.k==='taxoffice')body+=row('Taxes delivered',(b.made||0)+' gold')+row('Collector',b.out?b.out.back?'Returning with '+b.out.load+' gold':'Visiting houses':staffed(b)?'At the office':'Waiting for a worker');
    if(b.k==='market')body+=row('Food on the stalls',Math.floor(b.store||0)+' of '+C.BAZAAR_MAX);
    if(b.k==='granary'&&t)body+=row('Town food',Math.floor(stockOf(t,'food')));
    if(b.fire)body+=row('Fire','It is burning!')}
  if(!own)body=`<p class="dim">${TOWNS[b.town].name}'s</p>`+body;sfx('warn',true);
  openMenu({title,body,items:[{label:'Close',act:closeMenu}],back:closeMenu})}
// names on the land near you, in either view (proj: x, y, height -> screen): outcrops, fires, houses in need, workplaces short of hands
function econLabels(proj){const h=S&&S.you;if(!h||S.role!=='human')return;if(S.city){cityLabels(proj);return}for(const q of S.quarries||[]){if(Math.hypot(q.x-h.x,q.y-h.y)>2600)continue;const p=proj(q.x,q.y,70);if(p)lbl('Stone outcrop',p.x,p.y,11,'#d8d2c2')}
  for(const b of S.builds){if(b.hp===0||Math.hypot(b.x-h.x,b.y-h.y)>1600)continue;if(b.fire){const p=proj(b.x,b.y,140);if(p)lbl('Fire!',p.x,p.y,14,'#ff8a3a');continue}
    if(b.town!==h.town||Math.hypot(b.x-h.x,b.y-h.y)>500)continue;
    if(b.k==='house'&&b.occ!=null&&(b.food<=0||b.water<=0)){const p=proj(b.x,b.y,90);if(p)lbl('Needs '+(b.water<=0?'water':'')+(b.water<=0&&b.food<=0?' and ':'')+(b.food<=0?'food':''),p.x,p.y,11,'#9fd0ff')}
    else if(C.JOBS[b.k]&&overseen(b)){const p=proj(b.x,b.y,120);if(p)lbl('Overseen: half again the work',p.x,p.y,11,'#ffd27a')}
    else if(C.JOBS[b.k]&&b.staff===0){const p=proj(b.x,b.y,120);if(p)lbl(bName(b)+(b.far?': far from homes, no workers':': no workers'),p.x,p.y,11,'#ff9a8a')}
    else if(C.JOBS[b.k]&&b.far){const p=proj(b.x,b.y,120);if(p)lbl('Far from homes',p.x,p.y,11,'#ffcf8a')}}}
// the Hall: settlers, houses' food and water, work and the labour order; clicking a workplace kind puts it first for workers
function hallEconomy(h,t,reopen){const ws=workplaces(t),by={};for(const b of ws){const e=by[b.k]||(by[b.k]={n:0,staff:0,jobs:0});e.n++;e.staff+=b.staff||0;e.jobs+=C.JOBS[b.k]}
  const hs=housesOf(t);hs.forEach(houseInit);const wet=hs.filter(b=>b.water>0).length,fed=hs.filter(b=>b.food>0).length,baz=S.builds.filter(b=>b.k==='market'&&b.hp!==0&&b.settlementId===t.id).reduce((n,b)=>n+(b.store||0),0);
  const body=`<p class="stock">${resRow(t)}</p><p class="dim">Settlers ${Math.floor(t.pop||0)}/${popCap(t)} · at work ${t.employed||0} of ${t.jobs||0} jobs${t.idle?' · '+t.idle+' without work':''}</p><p class="dim">Houses ${hs.length}: ${wet} with water, ${fed} with food. Food goes farm → granary (${Math.floor(stockOf(t,'food'))} of ${Math.round(foodCap(t))}) → bazaar (${Math.floor(baz)}) → houses; water comes from wells. A house needs both to level up.</p>`;
  const items=Object.entries(by).sort((a,b)=>C.LABOUR_ORDER.indexOf(a[0])-C.LABOUR_ORDER.indexOf(b[0])).map(([k,e])=>({label:(t.pri===k?'★ ':'')+bName({k})+(e.n>1?' ×'+e.n:'')+': '+e.staff+'/'+e.jobs+' workers',sub:t.pri===k?'Gets workers first (click to clear)':'Click to give it workers first',act:()=>{t.pri=t.pri===k?null:k;allocate(t);reopen()}}));
  return{body,items}}
// ---- drawing: workers stand at their workplace and work (no wandering); farm rows grow from bare soil to golden wheat, then are cut
const lerpCol=(a,b,k)=>{const p=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)),A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*clamp(k,0,1)).toString(16).padStart(2,'0')).join('')};
function farmStage(b){
  if(S.city){
    const phase=cityFarmPhase();
    const g=clamp((b.farmWorked||0)/CITY_BALANCE.farmGrowth,0,1);
    return {g,cut:phase.growing?0:clamp((S.t-phase.harvest)/C.FARM_HARVEST,0,1)};
  }
  if(b.harvT!=null)return{g:1,cut:b.harvT/C.FARM_HARVEST};return{g:(b.grow||0)/C.FARM_GROW,cut:0}
}
function drawFarm(b,z,B,RF,near){const{g,cut}=farmStage(b);for(let r=0;r<4;r++){const x=b.x-36+r*24,gone=cut>(r+1)/4;B(x,b.y,z+2,18,4,92,'#6b5034');
    if(gone){B(x,b.y,z+5,14,3,86,'#c8b070');continue}const h=3+30*g,col=g<.55?lerpCol('#5a8a3a','#8db04a',g/.55):lerpCol('#8db04a','#e0bc48',(g-.55)/.45);B(x,b.y,z+4+h/2,14,h,86,col);
    if(near&&g>.6)for(let k=0;k<3;k++)B(x,b.y-30+k*30,z+6+h,10,6,10,'#f0d060')}
  B(b.x+60,b.y-30,z+14,26,28,22,'#9a7a4e');RF(b.x+60,b.y-30,z+34,20,16,'#7a4e38')}
// where a workplace's workers stand, moving a little as they work; on a farm they walk the rows, faster at harvest
function workerSpots(b,t){const n=Math.max(0,(crewOf(b)||0)-(b.out?1:0)-(b.woodOut||0)),out=[];
  for(let i=0;i<n;i++){if(b.k==='farm'){const{cut}=farmStage(b),hv=b.harvT!=null,u=hv?Math.min(.99,cut*4+i*.03)%1:(.5+.45*Math.sin(t*.25+i*1.7)),row=hv?Math.min(3,Math.floor(cut*4)):i%4;
      out.push({x:b.x-36+row*24+(i%2?8:-8),y:b.y-40+u*80,face:hv?Math.PI/2:Math.sin(t+i)})}
    else if(b.k==='quarry'&&resSpots(b).length){out.push(fetchPos(b,i,n,t))}
    else{const a=i*6.283/n+.6,r=52+(i%2)*8;out.push({x:b.x+Math.cos(a)*r+Math.sin(t*.7+i)*3,y:b.y+Math.sin(a)*r,face:Math.atan2(-Math.sin(a),-Math.cos(a)),idle:b.k==='woodcutter'})}}return out}
// Render quarry workers at the outcrop and carrying loads back to the yard.
function resSpots(b){if(b._res)return b._res;const p=[];
  const q=S.quarries.filter(q=>dist(q,b)<500).sort((a,c)=>dist(a,b)-dist(c,b))[0];
  if(q)for(let k=0;k<8;k++){const a=Math.atan2(b.y-q.y,b.x-q.x)+(k-3.5)*.42;p.push({x:q.x+Math.cos(a)*(q.r+16),y:q.y+Math.sin(a)*(q.r+16),fx:q.x,fy:q.y})}
  b._res=p;return p}
function fetchPos(b,i,n,t){const P=resSpots(b),s=P[i%P.length],u=((t/40)+i/Math.max(1,n))%1,lerp=(k,a,c)=>({x:a.x+(c.x-a.x)*k,y:a.y+(c.y-a.y)*k}),yard={x:b.x+(i%2?18:-18),y:b.y+22};
  // 0-.15 walk out, .15-.75 work at the resource, .75-.9 carry back, .9-1 drop the load at the yard
  if(u<.15){const p=lerp(u/.15,yard,s);return{...p,face:Math.atan2(s.y-yard.y,s.x-yard.x),walk:1}}
  if(u<.75)return{x:s.x,y:s.y,face:Math.atan2(s.fy-s.y,s.fx-s.x),work:'pick'};
  if(u<.9){const p=lerp((u-.75)/.15,s,yard);return{...p,face:Math.atan2(yard.y-s.y,yard.x-s.x),walk:1,carry:'stone'}}
  return{x:yard.x,y:yard.y,face:Math.PI/2,carry:'stone'}}
// ---- each building its own design (inspired by the way the classic Nile builders make a building's job and stock readable
// at a glance): extra pools of boxes, cylinders and domes that can tilt, reset every frame
const E3={box:null,cyl:null,dom:null,nb:0,nc:0,nd:0,MAX:900};
function econ3dBuild(sc){const mk=(g,n)=>{const m=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({color:0xffffff}),n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;for(let i=0;i<n;i++)m.setColorAt(i,_c.set('#ffffff'));m.count=0;sc.add(m);return m};
  E3.box=mk(new THREE.BoxGeometry(1,1,1),E3.MAX);E3.cyl=mk(new THREE.CylinderGeometry(1,1,1,12),E3.MAX);E3.dom=mk(new THREE.SphereGeometry(1,10,6,0,Math.PI*2,0,Math.PI/2),E3.MAX)}
function econ3dStart(){E3.nb=E3.nc=E3.nd=0}
function econ3dEnd(){for(const[m,n]of[[E3.box,E3.nb],[E3.cyl,E3.nc],[E3.dom,E3.nd]]){if(!m)continue;m.count=n;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
// box, cylinder (r, height) and dome (r, height) at a centre point; rx/rz tilt them
function XB(x,y,z,sx,sy,sz,col,ry,rx,rz){if(!E3.box||E3.nb>=E3.MAX)return;put(E3.box,E3.nb,x,y,z,sx,sy,sz,ry||0,rx||0,rz||0);E3.box.setColorAt(E3.nb++,_c.set(col))}
function XC(x,y,z,r,h,col,rx,rz){if(!E3.cyl||E3.nc>=E3.MAX)return;put(E3.cyl,E3.nc,x,y,z,r,h,r,0,rx||0,rz||0);E3.cyl.setColorAt(E3.nc++,_c.set(col))}
function XD(x,y,z,r,h,col){if(!E3.dom||E3.nd>=E3.MAX||h<.3)return;put(E3.dom,E3.nd,x,y,z,r,h,r,0);E3.dom.setColorAt(E3.nd++,_c.set(col))}
const MUD='#c9a87a',MUD2='#b8956a',ROOFC='#a88a5e',DOOR='#4a3a2c';
// a house by its level; jars by the door while it has water, a grain basket while it has food
function drawHouse(b,z,B,RF,col){const L=lv(b),x=b.x,y=b.y;houseInit(b);
  if(L===1){B(x,y,z+9,32,18,26,MUD);B(x,y,z+19,34,3,28,ROOFC);B(x,y+13.5,z+6,8,12,2,DOOR)}
  else if(L===2){B(x,y,z+16,36,32,30,MUD);B(x,y,z+33,38,3,32,ROOFC);for(const[dx,dy,w,d]of[[0,-15,38,2],[0,15,38,2],[-18,0,2,30],[18,0,2,30]])B(x+dx,y+dy,z+37,w,5,d,MUD2);
    B(x,y+20,z+24,30,2,10,'#d9a34a');B(x,y+15.5,z+7,9,14,2,DOOR);B(x+22,y+4,z+10,6,20,6,MUD2)}
  else{// the villa is built of the stone it cost: pale dressed walls, a red-tiled roof, columns at the door and a walled garden
    const ST='#e4ded0',ST2='#cfc6b2';B(x-8,y,z+18,32,36,36,ST);B(x+16,y+8,z+12,22,24,18,ST2);RF(x-8,y,z+42,24,14,'#b0563a');B(x+16,y+8,z+25,24,3,20,'#b0563a');
    for(const dx of[-16,0])XC(x+dx,y+21,z+12,2.4,24,'#f2eee4');B(x-8,y+21,z+25,26,3,6,'#f2eee4');for(const[dx,dy,w,d]of[[10,-22,30,3],[26,-12,3,22]])B(x+dx,y+dy,z+5,w,10,d,ST2);
    XC(x+20,y-8,z+16,2,32,'#8a6a44');XD(x+20,y-8,z+32,11,7,'#4f7a3a');B(x-8,y+18.5,z+8,9,16,2,DOOR)}
  // the town-colour marker floats clear above the roof (it sat inside the villa's roof, REPORT-town-pharaoh.md)
  if(L>=3)B(x-8,y,z+62,6,6,6,col);else B(x,y,z+(L===1?24:42),6,6,6,col);
  const sh=houseShows(b);for(let i=0;i<sh.jars;i++)XC(x-12+i*7,y+17,z+4,3,8,'#6f8ea8');if(sh.basket)XD(x+10,y+17,z,5,sh.basket,'#e0bc48')}
// what a house shows by its door: water jars (two when over half full) and a grain basket sized by its food
function houseShows(b){houseInit(b);return{jars:b.water>0?(b.water>houseMax(b)*.5?2:1):0,basket:b.food>0?(b.food>houseMax(b)*.5?6:3.5):0}}
// the granary: a walled yard of six open bins that fill one after another as the town's food store fills
function granaryFill(b){if(S.city)return clamp(cityStock(b,'food')/CITY_BALANCE.granaryCapacity,0,1);const t=settleOf(b);return t?clamp(stockOf(t,'food')/Math.max(1,foodCap(t)),0,1):0}
function drawGranary(b,z,B,RF,col){const x=b.x,y=b.y,f=granaryFill(b);
  if(S.city){
    const {left,right,top,bottom}=buildBounds(b.k,b), width=right-left-16,depth=bottom-top-16;
    B(x,y,z+1,width,2,depth,'#c7b08c');
    for(const side of [-1,1]){
      B(x+side*width/2,y,z+8,6,16,depth,MUD2);
      B(x,y+side*depth/2,z+8,width,16,6,MUD2);
    }
    for(let i=0;i<6;i++){
      const bx=x+(i%3-1)*width*.27,by=y+(Math.floor(i/3)-.5)*depth*.42;
      const fill=clamp(f*6-i,0,1),r=Math.min(width,depth)*.105;
      XC(bx,by,z+15,r,30,MUD);XC(bx,by,z+30,r*.84,.6,'#6b5034');
      if(fill)XD(bx,by,z+30,r*.84,2+15*fill,'#e8c84a');
    }
    B(x,y+depth*.43,z+12,30,24,20,MUD);B(x,y+depth*.43,z+25,34,3,22,ROOFC);
    return;
  }
  for(const[dx,dy,w,d]of[[0,-36,84,4],[0,36,84,4],[-42,0,4,72],[42,0,4,72]])B(x+dx,y+dy,z+7,w,14,d,MUD2);
  for(let i=0;i<6;i++){const bx=x-26+(i%3)*26,by=y-12+Math.floor(i/3)*24,k=clamp(f*6-i,0,1);XC(bx,by,z+11,10,22,MUD);XC(bx,by,z+22.2,8.5,.6,'#6b5034');if(k>0)XD(bx,by,z+22,8.5,2+12*k,'#e8c84a')}
  B(x+34,y+30,z+12,18,24,14,MUD);B(x+34,y+30,z+25,20,3,16,ROOFC);B(x,y-36,z+18,8,8,8,col)}
// the bazaar: a paved square of striped stalls; the heaps on the counters follow its food
function drawBazaar(b,z,B,RF,col){const x=b.x,y=b.y,f=clamp((S.city?cityStock(b,'food'):b.store||0)/C.BAZAAR_MAX,0,1);B(x,y,z+1,96,2,72,'#d8c8a2');
  const cols=[['#d07a4a','#f2e6c8'],['#4a8ad0','#f2e6c8'],['#d0b04a','#f2e6c8'],['#8a5ac0','#f2e6c8']];
  for(let i=0;i<4;i++){const sx=x-30+(i%2)*60,sy=y-18+Math.floor(i/2)*36;for(const[px,py]of[[-12,-9],[12,-9],[-12,9],[12,9]])B(sx+px,sy+py,z+12,2,24,2,'#6b5a44');
    for(let s=0;s<4;s++)B(sx-9+s*6,sy,z+25,6,2,22,cols[i][s%2]);B(sx,sy+6,z+8,24,6,8,'#8a6a44');if(f>0)XD(sx-4,sy+6,z+11,5,2+6*f,i%2?'#c9a040':'#a8c050');if(f>.4)XD(sx+5,sy+6,z+11,4,2+5*f,'#d08040')}
  B(x,y-38,z+20,6,6,6,col)}
// the well: a stone ring with a lifting pole that dips while someone works it, and jars waiting
function drawWell(b,z,B,RF,col,t){const x=b.x,y=b.y,on=staffed(b),a=on?Math.sin(t*1.6+b.x)*.35:.25;XC(x,y,z+6,15,12,'#8d8f94');XC(x,y,z+12.2,12,.6,'#4f86a8');
  B(x-22,y,z+16,4,32,4,'#6b5a44');XB(x-22,y,z+33,60,3,3,'#7a5a36',0,0,a);XC(x-22-Math.cos(a)*28,y,z+33-Math.sin(a)*28-4,4,7,'#5a5a5a');XC(x-22+Math.cos(a)*28,y,z+33+Math.sin(a)*28-6,3,5,'#6f8ea8');
  for(let i=0;i<3;i++)XC(x+18+i*7,y+14,z+4,3,8,'#b07a4a');B(x,y-20,z+5,6,6,6,col)}
// The woodcutter's shed receives its crew's logs.
function drawWoodcutter(b,z,B,RF,col){const x=b.x,y=b.y;B(x,y,z+16,50,32,40,'#8a6a44');RF(x,y,z+42,34,20,'#5a3f2a');
  B(x-34,y+20,z+8,4,16,4,'#6b5a44');B(x-26,y+20,z+8,4,16,4,'#6b5a44');XC(x-30,y+20,z+16,3,22,'#8a6a45',0,Math.PI/2);
  B(x,y,z+46,6,6,6,col)}
// the quarry: cut steps in the outcrop, stacked blocks, a sledge
function drawQuarry(b,z,B,RF,col){const x=b.x,y=b.y;for(let s=0;s<3;s++)B(x-20+s*6,y-10,z+6+s*8,40-s*12,12+s*4,30,s%2?'#b9b4a8':'#a8a398');
  for(let i=0;i<5;i++)B(x+26+(i%3)*12,y+14,z+5+Math.floor(i/3)*10,10,10,10,'#cfcabd');B(x+4,y+26,z+3,26,4,12,'#7a5a36');B(x+4,y+26,z+8,12,8,10,'#cfcabd');B(x-30,y+20,z+20,4,40,4,'#6b5a44');B(x-30,y+20,z+40,20,6,6,col)}
// the fire station: a brick house with a red door, a rack of water jars, a bell post
function drawFirehouse(b,z,B,RF,col){const x=b.x,y=b.y;B(x,y,z+16,52,32,40,MUD);B(x,y,z+33,54,3,42,ROOFC);B(x,y+20.5,z+10,14,20,2,'#b83a28');
  for(let i=0;i<4;i++)XC(x-24+i*8,y+26,z+5,3.5,10,'#6f8ea8');B(x+32,y-12,z+22,4,44,4,'#6b5a44');B(x+32,y-12,z+44,14,3,4,'#6b5a44');XD(x+32,y-12,z+36,5,7,'#c9a040');B(x,y,z+40,6,6,6,col)}
// the watchtower: tapered brick, battlements and the town's colour
function drawTower(b,z,B,RF,col){const x=b.x,y=b.y,L=lv(b),h=60+35*L;B(x,y,z+h*.3,26,h*.6,26,MUD);B(x,y,z+h*.75,20,h*.3,20,MUD2);
  for(const[dx,dy]of[[-9,-9],[9,-9],[-9,9],[9,9]])B(x+dx,y+dy,z+h+5,6,10,6,MUD);B(x,y,z+h+1,22,2,22,ROOFC);B(x,y,z+h+16,8,8,8,col)}
// the barracks: a walled drill yard with a hall, weapon racks and practice posts
function drawBarracks(b,z,B,RF,col){const x=b.x,y=b.y;for(const[dx,dy,w,d]of[[0,-40,100,4],[0,40,100,4],[-50,0,4,80]])B(x+dx,y+dy,z+8,w,16,d,MUD2);
  B(x+30,y,z+17,36,34,70,'#9a8a72');RF(x+30,y,z+44,30,22,'#5b4a3a');for(let i=0;i<3;i++){B(x-34+i*14,y-28,z+12,2,24,2,'#6b5a44');B(x-34+i*14,y-28,z+18,8,2,2,'#c0c4cc')}
  for(let i=0;i<3;i++)XC(x-30+i*16,y+16,z+10,3,20,'#8a6a45');B(x+30,y-38,z+40,4,80,4,'#d6d9de');B(x+36,y-38,z+72,10,8,2,col)}
function drawEconBuild(b,z,B,RF,col,t){const k=b.k;
  if(BUILD_FOOTPRINT[k]){const [w,h]=BUILD_FOOTPRINT[k];B(b.x,b.y,z+.8,w*BUILD_TILE-4,1.6,h*BUILD_TILE-4,k==='quarry'?'#a8a196':'#b3a076')}
  if(k==='house')drawHouse(b,z,B,RF,col);else if(k==='granary')drawGranary(b,z,B,RF,col);else if(k==='market')drawBazaar(b,z,B,RF,col);else if(k==='well')drawWell(b,z,B,RF,col,t||0);else if(k==='waterdepot'){
    B(b.x,b.y,z+5,135,10,134,MUD2);
    for(const dx of [-29,29])for(const dy of [-29,29]){
      B(b.x+dx,b.y+dy,z+17,47,20,47,MUD);
      B(b.x+dx,b.y+dy,z+28,41,3,41,'#5787a3')
    }
  }
  else if(k==='woodcutter')drawWoodcutter(b,z,B,RF,col);else if(k==='quarry')drawQuarry(b,z,B,RF,col);else if(k==='firehouse')drawFirehouse(b,z,B,RF,col);else if(k==='tower')drawTower(b,z,B,RF,col);
  else if(k==='barracks')drawBarracks(b,z,B,RF,col);else if(k==='carpenter')drawCarpenter(b,z,B,RF,col,t||0);
  else if(k==='taxoffice'){const{x,y}=b;B(x,y,z+14,52,28,44,MUD2);RF(x,y,z+33,36,15,'#634b6e');B(x,y+23,z+8,12,16,4,DOOR);B(x,y+24,z+22,16,6,4,'#dfbb62');B(x,y,z+49,6,6,6,col)}
  else if(k==='storageyard'){const{x,y}=b;B(x,y-40,z+14,132,28,6,MUD2);B(x-68,y,z+14,6,28,86,MUD2);B(x+68,y,z+14,6,28,86,MUD2);
    for(const [k,offset,color] of [['wood',-34,'#865732'],['stone',34,'#c1b9ae']]){const piles=Math.ceil((b.inventory?.[k]||0)/40);
      for(let i=0;i<piles;i++)B(x+offset+(i%2)*20,y-24+Math.floor(i/2)*20,z+8,17,16,15,color)}}
  else return false;return true}
// the carpenter: an open workshop under a lean-to, a sawhorse with a saw that moves while someone works, plank stacks
// that follow the town's wood, and finished chairs and a chest waiting by the door
function drawCarpenter(b,z,B,RF,col,t){const x=b.x,y=b.y,st=settleOf(b),wood=st?stockOf(st,'wood'):0,furn=st?stockOf(st,'furniture'):0;
  B(x-14,y-10,z+15,44,30,30,'#a8835a');B(x-14,y-10,z+32,50,3,36,ROOFC);for(const[dx,dy]of[[-36,6],[8,6]])B(x+dx,y+dy,z+14,3,28,3,'#6b5034');B(x-14,y+8,z+28,50,2,8,'#c9a47a');
  B(x+24,y+18,z+8,24,2,4,'#7a5a3a');for(const dx of[-10,10])B(x+24+dx,y+18,z+4,2,8,8,'#6b5034');
  const sw=b.sawing?Math.sin(t*9+b.x)*6:0;B(x+24+sw,y+18,z+13,14,6,1,'#c0c4cc');
  const n=Math.min(5,Math.floor(wood/40));for(let i=0;i<n;i++)B(x+40,y-14,z+2+i*4,28,3,10,i%2?'#b8895a':'#a87a4a');
  const f=Math.min(3,Math.ceil(furn/10));for(let i=0;i<f;i++){const fx=x-34+i*14;B(fx,y+24,z+5,8,10,8,'#8a5a2e');B(fx,y+20,z+12,8,8,2,'#7a4a24')}
  B(x-14,y-28,z+40,6,6,6,col)}
// Paint connected tracks as lines. Isolated cells never make a visible dot on the map.
function paintRoads(){if(!S||!ground||!S.roadNew?.length)return;
  const g=ground.getContext('2d'),{N,CS}=LAND,step=CS/RES;
  g.strokeStyle='rgba(176,150,104,.8)';g.lineWidth=step*.38;g.lineCap='round';g.beginPath();
  for(const c of S.roadNew){
    const x=c%N,y=Math.floor(c/N);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const nx=x+dx,ny=y+dy,k=ny*N+nx;
      if(nx<0||nx>=N||ny<0||ny>=N||S.foot[k]<C.ROAD_STEPS||!S.land.road[k])continue;
      g.moveTo(x*step,y*step);g.lineTo(nx*step,ny*step)
    }
  }
  g.stroke();S.roadNew.length=0;G3.groundDirty=true;groundV++
}
