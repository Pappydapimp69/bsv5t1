'use strict';

const CITY_SAVE = 'colossus.city.v1';
const CITY_TABS = [
  ['Housing', ['royalroad', 'road', 'house', 'taxoffice']],
  ['Food', ['farm', 'granary', 'market']],
  ['Water and safety', ['well', 'waterdepot', 'canal', 'firehouse']],
  ['Industry', ['woodcutter', 'quarry', 'carpenter', 'storageyard']],
  ['Government', ['cityhall']],
];
const CITY_NAMES = {royalroad: 'Found the city', cityhall: 'Town Hall', road: 'Road', house: 'Housing plots', canal: 'Canal'};
const CITY_JOBS = ['water', 'food', 'industry', 'government'];
const CITY_CATEGORY = {well:'water',waterdepot:'water',firehouse:'government',farm:'food',granary:'food',market:'food',
  woodcutter:'industry',quarry:'industry',carpenter:'industry',storageyard:'industry',taxoffice:'government'};
const CITY_WALK_SKINS = {settler:'migrant',recruiter:'recruiter',food:'market',water:'waterdepot',tax:'taxoffice',
  grain:'granary',wood:'woodcutter',storage:'storageyard',cityhall:'cityhall',fire:'firehouse'};
const CITY_CAPACITY = [5, 7, 9, 12, 16, 20];
const cityTown = () => S.towns[0];
const cityBuildings = kind => S.builds.filter(b => b.hp > 0 && (!kind || b.k === kind));
const cityName = kind => CITY_NAMES[kind] || bName({k:kind});
const cityPrice = kind => kind === 'cityhall' ? CITY_BALANCE.hallPrice : C.COST[kind] || 0;
const cityHouseCapacity = house => CITY_CAPACITY[house.lvl - 1] * (house.size || 1) ** 2;
const cityStock = (b, key) => b.goods?.[key] || 0;
const cityStarts = b => streetEntries(0, b);
const cityJobsFor = kind => kind==='well'?0:(C.JOBS[kind]||0);

function startCity(seed, saved) {
  newGame('human', seed, 0);
  cityPreviewPath = null;
  const t = cityTown(), h = S.you;
  S.city = {entered: false, loanTaken: false, population: 0, nextArrival: 0, marketFootprint: 2, granaryFootprint: 4,
    farmGrowth:CITY_BALANCE.farmGrowth};
  S.humans = [h];
  S.towns = [t];
  S.roads = [];
  S.land.road.fill(0);
  S.monsters = [];
  S.crystals = [];
  S.sites = [];
  S.walkers = [];
  Object.assign(t, {name:'City', gold:CITY_BALANCE.gold, food:0, wood:0, stone:0, hall:0, pop:0, housing:[], streets:new Map()});
  h.gold = 0;
  const start = saved ? saved.city.donkey : createCityLand();
  Object.assign(h, start);
  S.city.donkey = {...start, kind:'donkey', town:0};
  if (saved) restoreCity(saved);
  const savedView = S.city.entered ? saved?.view : null;
  const focus = savedView&&Number.isFinite(savedView.x)&&Number.isFinite(savedView.y)
    ? {x:clamp(savedView.x,0,C.MAP),y:clamp(savedView.y,0,C.MAP)} : S.city.endpoint || S.city.donkey;
  const zoom = Number.isFinite(savedView?.zoom) ? clamp(savedView.zoom,.28,.9) : .65;
  Object.assign(S.cam, {x:focus.x,y:focus.y,zoom,czoom:zoom});
  townView = {x:focus.x,y:focus.y};
  cam.yaw = Number.isFinite(savedView?.yaw) ? savedView.yaw : 0;
  cam.pitch = Number.isFinite(savedView?.pitch) ? clamp(savedView.pitch,-.9,1.4) : 1;
  groundSeed = -1;
  farLand = null;
  lastSig = '';
  closeMenu();
  toast(S.city.endpoint ? 'City resumed.' : 'Move the donkey to scout. Choose Found City when you find a site.');
}

function readCitySave() {
  try {
    const record = JSON.parse(localStorage.getItem(CITY_SAVE));
    return record?.version === 1 && Number.isInteger(record.seed) && record.city && Array.isArray(record.buildings) ? record : null;
  } catch { return null; }
}

function saveCity(quiet = false) {
  const t = cityTown();
  const city = {...S.city};
  delete city.previewKey;
  const record = {version:1, seed:S.seed, time:S.t, nextId:S.nextId, city, gold:t.gold,
    housing:t.housing, streets:[...t.streets.values()], canals:[...S.canals?.values() || []],
    buildings:S.builds, walkers:S.walkers, trees:S.trees, quarry:S.quarries,
    view:townView&&{x:townView.x,y:townView.y,zoom:S.cam.zoom,yaw:cam.yaw,pitch:cam.pitch}};
  try { localStorage.setItem(CITY_SAVE, JSON.stringify(record)); return true; }
  catch { if (!quiet) toast('The browser could not save this city.'); return false; }
}

function restoreCity(record) {
  S.t = record.time;
  S.nextId = record.nextId;
  S.city = record.city;
  if (S.city.frontierRivers)applyCityRivers(S.city.frontierRivers);
  S.builds = record.buildings;
  if(!S.city.marketFootprint)for(const b of S.builds)if(b.k==='market')b.footprint=[1,1];
  S.city.marketFootprint=2;
  if(!S.city.granaryFootprint)for(const b of S.builds)if(b.k==='granary')b.footprint=[3,2];
  S.city.granaryFootprint=4;
  const previousFarmGrowth=S.city.farmGrowth??420;
  const farmPhase=cityFarmPhase();
  for(const b of S.builds){
    if(b.k==='waterdepot'&&b.goods)delete b.goods.water;
    if(b.k==='farm'&&b.farmUpdated==null){
      b.goods.food=Math.min(CITY_BALANCE.farmStorage,cityStock(b,'food'));
      b.farmUpdated=S.t;
      b.farmWorked=0;
    }else if(b.k==='farm' && previousFarmGrowth!==CITY_BALANCE.farmGrowth){
      const carriedWork=(b.farmWorked||0)*CITY_BALANCE.farmGrowth/previousFarmGrowth;
      b.farmWorked=farmPhase.growing?Math.min(carriedWork,S.t-farmPhase.start):0;
      b.farmUpdated=S.t;
    }
  }
  S.city.farmGrowth=CITY_BALANCE.farmGrowth;
  const wells=new Set(S.builds.filter(b=>b.k==='well').map(w=>{w.staff=w.present=0;return w.id;}));
  S.walkers = (record.walkers || []).filter(w=>!(w.role==='recruiter'&&wells.has(w.source))&&w.material!=='water');
  S.trees = record.trees || S.trees;
  S.quarries = record.quarry || S.quarries;
  S.canals = new Map((record.canals || []).map(p => [streetKey(p), p]));
  Object.assign(cityTown(), {gold:record.gold, housing:record.housing, pop:record.city.population});
  addStreets(cityTown(), record.streets || [], false);
}

function citySpend(gold) {
  const t = cityTown();
  if (t.gold < gold) return false;
  t.gold -= gold;
  if (!t.gold && !S.city.loanTaken) {
    S.city.loanTaken = true;
    t.gold = CITY_BALANCE.loan;
    toast('Test loan received: ' + CITY_BALANCE.loan + ' gold.');
  }
  return true;
}

function cityGroundWhy(p) {
  if (!S.cityRiverTiles) {
    const river = new Set();
    for (const line of S.rivers) for (const point of S.city.connectedRivers?cityRiverSamples(line):line) {
      const tile = housingTile(point);
      for (const q of [tile,...adjacentTiles(tile)]) if (distSq(q,point)<38**2) river.add(streetKey(q));
    }
    S.cityRiverTiles=river;
  }
  if (streetGroundWhy(p) || S.cityRiverTiles.has(streetKey(p))) return 'Needs open, dry ground';
  return null;
}

function cityOccupied(p, exceptions = []) {
  return cityBuildings().some(b => !exceptions.includes(b) && buildOverlap('house',p,b)) ||
    cityTown().housing.some(q => q.x === p.x && q.y === p.y);
}

function cityRoadWhy(p) {
  if (cityTown().streets.has(streetKey(p))) return null;
  if (canalAt(p)) return 'A canal occupies this tile';
  return cityGroundWhy(p) || (cityOccupied(p) ? 'A building or plot occupies this tile' : null);
}

function cityEdgeRoute(start) {
  if (cityRoadWhy(start)) return null;
  if (!S.cityEdgePaths) {
    const next = new Map(), queue = [];
    const edge = housingTile({x:C.MAP-1,y:C.MAP-1});
    const add = (p,parent) => {
      const key = streetKey(p);
      if (next.has(key)) return;
      if (cityRoadWhy(p)) {next.set(key,false);return;}
      next.set(key,parent);
      queue.push(p);
    };
    for (let x=BUILD_TILE/2;x<C.MAP;x+=BUILD_TILE) {
      add({x,y:BUILD_TILE/2},null);
      add({x,y:edge.y},null);
    }
    for (let y=BUILD_TILE/2;y<C.MAP;y+=BUILD_TILE) {
      add({x:BUILD_TILE/2,y},null);
      add({x:edge.x,y},null);
    }
    for (const p of queue) for (const q of adjacentTiles(p)) if (mapTile(q)) add(q,p);
    S.cityEdgePaths=next;
  }
  const next = S.cityEdgePaths;
  if (!next.has(streetKey(start)) || next.get(streetKey(start)) === false) return null;
  const route = [];
  for (let p=start;p;p=next.get(streetKey(p))) route.push(p);
  return route;
}

function cityHallApproach(p) {
  const {left,right,bottom} = buildBounds('cityhall', p);
  const row = (right - left) / BUILD_TILE;
  return {x:left + (Math.floor(row / 2) + .5) * BUILD_TILE, y:bottom + BUILD_TILE / 2};
}

function cityPlacementWhy(kind, p) {
  if (kind === 'royalroad') return S.city.endpoint ? 'The Royal Road has been founded' : cityRoadWhy(p);
  if (!S.city.entered) return 'Finish the Royal Road first';
  if (kind === 'road') return cityRoadWhy(p);
  if (kind === 'canal') {
    if (!mapTile(p) || inSolid(p.x,p.y,25) || cityOccupied(p) || canalAt(p) || roadAt(p)) return 'Canal needs an open tile';
    return null;
  }
  if (kind === 'cityhall' && cityBuildings('cityhall').length) return 'Only one Town Hall is allowed';
  for (const tile of footprintTiles(kind,p)) {
    const why = cityRoadWhy(tile);
    if (why) return why;
    if (roadAt(tile)) return 'A road occupies this tile';
  }
  if (kind === 'cityhall') {
    const approach = cityHallApproach(p);
    if (cityRoadWhy(approach)) return 'Leave room for the Hall’s south entrance';
  }
  if (kind === 'house' && !cityStarts({...p,k:'house'}).length) return 'Housing needs a road along an edge';
  if (kind === 'farm' && !nearRiver(p.x,p.y)) return 'Farms need a river or canal nearby';
  if (kind === 'quarry' && !(S.quarries || []).some(q => distSq(q,p) <= C.OUTCROP_R ** 2)) return 'Build beside a stone outcrop';
  return null;
}

function cityMakeBuilding(kind, p) {
  const building = {id:S.nextId++, k:kind, x:p.x, y:p.y, owner:S.you.id, town:0, settlementId:0,
    hp:300,max:300,lvl:1,staff:0,present:0,goods:{},occ:0,inc:0,food:0,water:0,furn:0};
  if(kind==='farm'){building.farmUpdated=S.t;building.farmWorked=0;}
  S.builds.push(building);
  return building;
}

function cityConfirmPlacement(h) {
  const kind = h.placing, p = placeSpot(h);
  const why = cityPlacementWhy(kind,p);
  if (why && !(kind === 'house' && h.zoneStart)) { toast(why); return true; }
  if (kind === 'royalroad') {
    const route = cityEdgeRoute(p);
    if (!route) { toast('No buildable route reaches the map edge.'); return true; }
    S.city.endpoint = p;
    S.city.royalRoute = route;
    S.city.donkeyApproach = [];
    S.city.royalIndex = 0;
  } else if (kind === 'canal') {
    if (!naturalRiverNear(p.x,p.y,48) && !adjacentTiles(p).some(canalAt)) {
      toast('Start beside a river or extend an existing canal.');
      return true;
    }
    if (!citySpend(CANAL_GOLD)) {toast('Not enough gold for this canal tile.');return true;}
    S.canals ??= new Map();
    S.canals.set(streetKey(p),p);
    groundSeed = -1;
    saveCity(true);
    return true;
  } else if (kind === 'house' || kind === 'road') {
    if (!h.zoneStart) { h.zoneStart = p; return true; }
    const tiles = kind === 'house' ? housingTiles(h.zoneStart,p).filter(q => !cityPlacementWhy(kind,q)) : cityRoadPreview(h.zoneStart,p);
    if (!tiles.length || tiles.some(q => cityPlacementWhy(kind,q))) { toast('Choose a clear route or housing plot.'); return true; }
    if (kind === 'house') {
      if (!citySpend(tiles.length * CITY_BALANCE.plotPrice)) { toast('Not enough gold for those plots.'); return true; }
      cityTown().housing.push(...tiles.map(q => ({...q,owner:h.id,supply:{incoming:0}})));
    } else addStreets(cityTown(),tiles);
    h.zoneStart=null;
    h.roadFlip=false;
    saveCity(true);
    return true;
  } else {
    if (!citySpend(cityPrice(kind))) { toast('Not enough gold.'); return true; }
    cityMakeBuilding(kind,p);
    if (kind === 'cityhall') addStreets(cityTown(),[cityHallApproach(p)]);
  }
  cancelPlacing(h,true);
  saveCity(true);
  return true;
}

function cityApproachRoute(start, end) {
  const queue = [start], prev = new Map([[streetKey(start),null]]);
  const endKey = streetKey(end);
  for (const p of queue) {
    if (streetKey(p) === endKey) {
      const route = [];
      for (let q = p; q; q = prev.get(streetKey(q))) route.push(q);
      return route.reverse();
    }
    for (const q of adjacentTiles(p)) {
      const key = streetKey(q);
      if (prev.has(key) || cityRoadWhy(q)) continue;
      prev.set(key,p);
      queue.push(q);
    }
  }
  return [];
}

function cityRoadRoute(start,end,flip=false) {
  if(cityRoadWhy(start)||cityRoadWhy(end))return [];
  const corners=[{x:end.x,y:start.y},{x:start.x,y:end.y}];
  if(flip)corners.reverse();
  for(const corner of corners){
    const route=[...streetTiles(start,corner),...streetTiles(corner,end).slice(1)];
    if(route.every(p=>!cityRoadWhy(p)))return route;
  }
  const target=streetKey(end), blocked=new Set(), checked=new Set();
  let layer=[{p:start,dir:-1,turns:0,parent:null}];
  while(layer.length){
    const found=layer.filter(node=>streetKey(node.p)===target).sort((a,b)=>a.turns-b.turns)[0];
    if(found){const route=[];for(let node=found;node;node=node.parent)route.push(node.p);return route.reverse();}
    const next=new Map();
    for(const node of layer)adjacentTiles(node.p).forEach((p,dir)=>{
      const tile=streetKey(p), key=tile+':'+dir;
      if(checked.has(key)||blocked.has(tile))return;
      if(cityRoadWhy(p)){blocked.add(tile);return;}
      const turns=node.turns+Number(node.dir>=0&&node.dir!==dir);
      const previous=next.get(key);
      if(!previous||turns<previous.turns)next.set(key,{p,dir,turns,parent:node});
    });
    for(const key of next.keys())checked.add(key);
    layer=[...next.values()];
  }
  return [];
}

let cityRoadCache;
function cityRoadPreview(start,end) {
  const key=[streetKey(start),streetKey(end),S.you.roadFlip,S.streetRevision,S.nextId,S.builds.length].join(':');
  if(cityRoadCache?.city!==S.city||cityRoadCache.key!==key)cityRoadCache={city:S.city,key,route:cityRoadRoute(start,end,S.you.roadFlip)};
  return cityRoadCache.route;
}

function cityFocusTile() {
  return S.city.pointerFocus || housingTile({x:clamp(S.cam.x,0,C.MAP-1),y:clamp(S.cam.y,0,C.MAP-1)});
}

function citySetPointer(point) {
  if(!Number.isFinite(point.x)||!Number.isFinite(point.y))return;
  const p=housingTile({x:clamp(point.x,0,C.MAP-1),y:clamp(point.y,0,C.MAP-1)});
  if(!S.city.endpoint && !S.you.placing){
    const route=cityApproachRoute(housingTile(S.city.donkey),p);
    if(route.length)S.city.donkeyApproach=route;
    else toast('The donkey cannot reach that tile.');
  }else if(S.city.entered){S.city.pointerFocus=p;}
}

function stepCityScout(dt) {
  const city=S.city;
  if(city.endpoint||S.you.placing||!view.R||!view.F)return;
  const m=rawMove();
  if(!m.x&&!m.y)return;
  city.donkeyApproach=[];
  const distance=CITY_BALANCE.donkeySpeed*dt;
  const dx=(m.x*view.R.x-m.y*view.F.x)*distance,dy=(m.x*view.R.y-m.y*view.F.y)*distance;
  const d=city.donkey;
  const a={x:d.x+dx,y:d.y+dy};
  for(const p of [a,{x:a.x,y:d.y},{x:d.x,y:a.y}]){
    if(cityGroundWhy(housingTile(p)))continue;
    cityMove(d,p,distance);break;
  }
}

function cityMove(actor, point, distance) {
  const dx = point.x - actor.x, dy = point.y - actor.y, remaining = Math.hypot(dx,dy);
  if (remaining > .01) actor.fa = Math.atan2(dy,dx);
  const part = remaining > distance ? distance / remaining : 1;
  actor.x += dx * part;
  actor.y += dy * part;
  return remaining <= distance;
}

function cityNearestWood(b,claimed) {
  const targets=new Map();
  for(let i=0;i<S.trees.length;i++){
    const tree=S.trees[i];
    if(tree.fell!=null||claimed.has(i)||distSq(tree,b)>C.WORK_REACH**2)continue;
    const key=streetKey(housingTile(tree));
    if(!targets.has(key)||distSq(tree,b)<distSq(S.trees[targets.get(key)],b))targets.set(key,i);
  }
  if(!targets.size)return null;
  const queue=[], previous=new Map();
  for(const p of footprintTiles(b.k,b).flatMap(adjacentTiles)){
    const key=streetKey(p);
    if(previous.has(key)||cityRoadWhy(p))continue;
    previous.set(key,null);queue.push(p);
  }
  for(const p of queue){
    const key=streetKey(p);
    if(targets.has(key)){
      const tree=targets.get(key), route=[];
      for(let q=p;q;q=previous.get(streetKey(q)))route.push(q);
      return {tree,route:[{x:b.x,y:b.y},...route.reverse(),S.trees[tree]]};
    }
    for(const q of adjacentTiles(p)){
      const next=streetKey(q);
      if(previous.has(next)||distSq(q,b)>(C.WORK_REACH+BUILD_TILE)**2)continue;
      if(cityRoadWhy(q)){previous.set(next,null);continue;}
      previous.set(next,p);queue.push(q);
    }
  }
  return null;
}

function stepRoyalRoad(dt) {
  const city = S.city, path = city.royalRoute;
  if (city.entered) return;
  const approach = city.donkeyApproach;
  if (approach?.length) {
    if (cityMove(city.donkey, approach[0], CITY_BALANCE.donkeySpeed * dt)) approach.shift();
    return;
  }
  if (!path) return;
  const tile = path[city.royalIndex];
  if (!cityMove(city.donkey,tile,CITY_BALANCE.donkeySpeed * dt)) return;
  addStreets(cityTown(),[tile]);
  city.royalIndex++;
  if (city.royalIndex < path.length) return;
  city.entry = tile;
  city.entered = true;
  Object.assign(townView,city.endpoint);
  Object.assign(S.cam,city.endpoint);
  city.nextArrival = S.t;
  toast('The Royal Road is open. Zone plots beside connected roads.');
  saveCity(true);
}

function cityWalk(kind, role, route, data = {}) {
  if (!route.length) return null;
  const w = {id:S.nextId++, town:0, k:kind, role, skin:CITY_WALK_SKINS[kind], x:route[0].x,y:route[0].y, route, index:0, ...data};
  S.walkers.push(w);
  return w;
}

function cityPath(from,to,enter = true) {
  const path = streetRoute(cityTown(),from,to);
  if (!path.length) return path;
  return enter ? [{x:from.x,y:from.y},...path,{x:to.x,y:to.y}] : path;
}

function cityPatrol(b, range) {
  const starts = cityStarts(b);
  if (!starts.length) return [];
  const roads = cityTown().streets, visited = new Set();
  const start = starts[(b.routeTurn || 0) % starts.length];
  const path = [start];
  function explore(p, depth) {
    visited.add(streetKey(p));
    if (depth >= range || path.length >= range * 3) return;
    const next = adjacentTiles(p).map(q => roads.get(streetKey(q))).filter(Boolean);
    const rotation = (b.routeTurn || 0) % Math.max(1,next.length);
    for (let i=0; i<next.length; i++) {
      const q = next[(i+rotation)%next.length];
      if (visited.has(streetKey(q)) || path.length >= range*3) continue;
      path.push(q);
      explore(q,depth+1);
      path.push(p);
    }
  }
  explore(start,0);
  return path;
}

function cityWalkHomes(tile, houses) {
  const key = streetKey(tile);
  const {groups} = streetNetwork(0), group = groups.get(key);
  if (!group) return [];
  return houses.filter(h => h.occ && distSq(tile,h) <= ((3+(h.size||1)/2)*BUILD_TILE)**2 &&
    cityStarts(h).some(p => distSq(tile,p) <= (BUILD_TILE * 2) ** 2 && groups.get(streetKey(p)) === group));
}

function citySendMigrant(houses) {
  const city = S.city, t = cityTown();
  if (!city.entered || S.t < city.nextArrival) return;
  const targets = [...t.housing.filter(p => !p.incoming).map(p => ({p,plot:true})),
    ...houses.filter(h => h.occ + h.inc < cityHouseCapacity(h)).map(p => ({p,plot:false}))];
  for (const {p,plot} of targets) {
    const route = cityPath(city.entry,p);
    if (!route.length) continue;
    if (plot) p.incoming = true; else p.inc++;
    cityWalk('settler','migrant',route,{destination:plot ? streetKey(p) : p.id,plot});
    city.nextArrival = S.t + CITY_BALANCE.migrantInterval;
    return;
  }
}

function cityRecruit(t, buildings, houses) {
  const hall = buildings.find(b => b.k === 'cityhall' && b.upgrade);
  const order = S.city.priorities || CITY_JOBS;
  const workplaces=order.flatMap(category=>buildings.filter(b=>cityJobsFor(b.k)&&CITY_CATEGORY[b.k]===category));
  if(hall?.upgrade.started)workplaces.unshift(hall);
  const limits=new Map(workplaces.map(b=>[b.id,b===hall?CITY_BALANCE.hallCrew:cityJobsFor(b.k)]));
  const counts=new Map(), available=[];
  const inhabited=new Set(houses.filter(h=>h.occ).map(h=>String(h.id)));
  const active=new Map(S.walkers.filter(w=>w.role==='recruiter').map(w=>[w.source,w]));
  let seeking=[...active.values()].filter(w=>!w.returning).length;
  S.city.population=t.pop=houses.reduce((sum,h)=>sum+h.occ,0);
  for(const h of houses){
    h.jobs ??= [];
    h.jobs.length=h.occ;
    for(let i=0;i<h.occ;i++){
      const job=h.jobs[i], count=counts.get(job)||0;
      if(limits.has(job)&&count<limits.get(job))counts.set(job,count+1);
      else {h.jobs[i]=null;available.push({h,i});}
    }
  }
  const staff=b=>counts.get(b.id)||0;
  function hire(b,total,nearby){
    for(let i=0;i<total&&available.length;i++){
      const nearest=available.findIndex(worker=>nearby.has(String(worker.h.id)));
      const [{h,i:slot}]=available.splice(Math.max(0,nearest),1);
      h.jobs[slot]=b.id;
      counts.set(b.id,staff(b)+1);
    }
  }
  if(!S.city.persistentJobs){
    for(const b of workplaces){
      const occupied=b===hall?b.upgrade.workers:b.staff;
      hire(b,Math.max(0,Math.min(occupied||0,limits.get(b.id))-staff(b)),new Set());
    }
    S.city.persistentJobs=true;
  }
  for(const b of workplaces){
    const capacity=limits.get(b.id);
    const nearby=new Set(Object.entries(b.laborCoverage||{}).filter(([id,until])=>inhabited.has(id)&&until>S.t).map(([id])=>id));
    const canHire=available.length&&staff(b)<capacity&&!b.fire&&cityStarts(b).length;
    if(canHire && nearby.size)hire(b,capacity-staff(b),nearby);
    if(staff(b)>=capacity){
      const recruiter=active.get(b.id);
      if(recruiter&&!recruiter.returning){
        recruiter.route=cityPath(housingTile(recruiter),b);
        recruiter.index=0;
        recruiter.returning=true;
        seeking--;
      }
    } else if(canHire&&!nearby.size&&!active.has(b.id)&&seeking<available.length&&S.t>=(b.nextRecruit||0)){
      const route=cityPatrol(b,CITY_BALANCE.recruitRange);
      if(route.length){
        cityWalk('recruiter','recruiter',route,{source:b.id});
        seeking++;
        b.routeTurn=(b.routeTurn||0)+1;
        b.nextRecruit=S.t+CITY_BALANCE.recruitRefresh;
      }
    }
    if(b===hall)b.upgrade.workers=staff(b);
    else b.present=b.staff=staff(b);
  }
}

function cityFindStore(from, candidates, amount, key, taking = false) {
  let choice = null;
  for (const dest of candidates) {
    if (dest === from) continue;
    const space = taking ? cityStock(dest,key) : cityStorageLimit(dest,key) - cityStock(dest,key) - cityIncoming(dest,key);
    if (space <= 0) continue;
    const route = cityPath(from,dest);
    if (route.length && (!choice || route.length < choice.route.length)) choice = {dest,route,amount:Math.min(amount,space)};
  }
  return choice;
}

function cityStorageLimit(b,key) {
  if (b.k === 'cityhall') return CITY_BALANCE.hallMaterial;
  if (b.k === 'granary') return CITY_BALANCE.granaryCapacity;
  if (b.k === 'market') return key === 'furniture' ? 2 * CITY_BALANCE.furnitureLoad : C.BAZAAR_MAX;
  return 250;
}

function cityIncoming(b,key) {
  return S.walkers.reduce((total,w) => total + (['cargo','buyer'].includes(w.role) && w.destination === b.id && w.material === key ? w.load || w.order || 0 : 0),0);
}

function cityCargo(source, dest, key, amount, route, kind) {
  if (!(amount > 0) || !route.length) return;
  if (source.k !== 'well') source.goods[key] -= amount;
  cityWalk(kind,'cargo',route,{source:source.id,destination:dest.id,material:key,load:amount});
}

function citySendStock(b, destinations, key, kind) {
  if (S.walkers.some(w => w.role === 'cargo' && w.source === b.id)) return;
  const found = cityFindStore(b,destinations,Math.min(CITY_BALANCE.wagonLoad,cityStock(b,key)),key);
  if (found) cityCargo(b,found.dest,key,found.amount,found.route,kind);
}

function cityBuyStock(b,sources,key,kind) {
  const room = cityStorageLimit(b,key) - cityStock(b,key) - cityIncoming(b,key);
  if (room <= 0 || S.walkers.some(w => ['cargo','buyer'].includes(w.role) && w.destination === b.id && w.material === key)) return;
  const best=cityFindStore(b,sources,Math.min(room,CITY_BALANCE.wagonLoad),key,true);
  if (!best) return;
  cityWalk(kind,'buyer',best.route.slice().reverse(),{source:best.dest.id,destination:b.id,material:key,order:best.amount,load:0});
}

function cityService(b) {
  const kinds = {market:'food',waterdepot:'water',taxoffice:'tax'};
  const kind = kinds[b.k];
  if (!kind || b.k === 'waterdepot' && b.staff < C.JOBS.waterdepot || S.t < (b.nextSale || 0)) return;
  if (S.walkers.some(w => w.role === 'seller' && w.source === b.id)) return;
  const patrol = cityPatrol(b,CITY_BALANCE.patrolRange);
  if (!patrol.length) return;
  const load = kind === 'water' ? CITY_BALANCE.waterLoad : Math.min(cityStock(b,kind),CITY_BALANCE.foodLoad);
  const furn = kind === 'food' ? Math.min(cityStock(b,'furniture'),CITY_BALANCE.furnitureLoad) : 0;
  if (kind !== 'tax' && !(load || furn)) return;
  if (kind === 'food') b.goods.food = cityStock(b,'food') - load;
  if (furn) b.goods.furniture -= furn;
  b.routeTurn = (b.routeTurn || 0) + 1;
  b.nextSale = S.t + 5;
  cityWalk(kind,'seller',patrol,{source:b.id,load,furn,visited:[],served:[],delivered:0,goodsDelivered:0,gold:0});
}

function cityServe(w, tile, houses) {
  const wells=w.k==='water'?cityBuildings('well'):[];
  for (const h of cityWalkHomes(tile,houses)) {
    if (w.visited.includes(h.id)) continue;
    w.visited.push(h.id);
    if (w.k === 'tax') {
      if (S.t >= (h.nextTax || 0)) {
        w.gold += C.HOUSE_TAX;
        h.nextTax = S.t + C.TAX_INTERVAL;
        (w.served??=[]).push(h.id);
      }
      continue;
    }
    if(w.k==='water'&&cityHasWell(h,wells))continue;
    const cap = cityHouseCapacity(h) * CITY_BALANCE.pantryMeals * (w.k === 'food' ? CITY_BALANCE.foodPerResident : CITY_BALANCE.waterPerResident);
    const accepted = Math.min(w.load,Math.max(0,cap - h[w.k]));
    h[w.k] += accepted;
    w.load -= accepted;
    let furniture=0;
    if (w.furn && h.lvl >= 2) {
      furniture = Math.min(w.furn,Math.max(0,CITY_BALANCE.furnitureReserve - h.furn));
      h.furn += furniture;
      w.furn -= furniture;
    }
    if(accepted||furniture){
      (w.served??=[]).push(h.id);
      w.delivered=(w.delivered||0)+accepted;
      w.goodsDelivered=(w.goodsDelivered||0)+furniture;
    }
  }
}

function cityFinishWalk(w, buildings) {
  const source = buildings.find(b => b.id === w.source);
  const destination = buildings.find(b => b.id === w.destination);
  if(w.role==='firefighter')return cityFinishFirefighter(w,source,buildings);
  if (w.role === 'buyer' && !w.returning && source && destination) {
    w.load = Math.min(w.order,cityStock(source,w.material));
    source.goods[w.material] = cityStock(source,w.material) - w.load;
    w.order = 0;
    w.route.reverse();
    w.index = 0;
    w.returning = true;
    return false;
  }
  if ((w.role === 'cargo' || w.role === 'buyer') && destination) {
    destination.goods[w.material] = cityStock(destination,w.material) + w.load;
  } else if (w.role === 'seller' && source) {
    source.lastRound={homes:w.served?.length||0,amount:w.k==='tax'?w.gold:w.delivered||0,goods:w.goodsDelivered||0};
    if (w.k === 'tax') cityTown().gold += w.gold;
    else if(w.k==='food'){
      source.goods[w.k] = cityStock(source,w.k) + w.load;
      if (w.furn) source.goods.furniture = cityStock(source,'furniture') + w.furn;
    }
  } else if (w.role === 'migrant') {
    if (w.plot) {
      const plots = cityTown().housing, index = plots.findIndex(p => streetKey(p) === w.destination);
      if (index >= 0) cityMakeBuilding('house',plots.splice(index,1)[0]).occ = 1;
    } else if (destination) {
      const people=w.people||1;
      const admitted=Math.min(people,Math.max(0,cityHouseCapacity(destination)-destination.occ));
      destination.inc=Math.max(0,destination.inc-people);
      destination.occ+=admitted;
      if(admitted<people)cityRehouse(destination,people-admitted);
    }
  } else if (w.role === 'logger' && source) {
    const target = S.trees[w.treeIndex];
    if (!w.back && target && target.fell == null) {
      fellTree(target,w.fa || 0,true);
      groundSeed = -1;
      w.back = true;
      w.load = 10;
      w.route.reverse();
      w.index = 0;
      return false;
    }
    if (w.back) source.goods.wood = cityStock(source,'wood') + w.load;
  } else if (w.role === 'builder' && destination?.upgrade && w.home!=null) {
    const work=destination.upgrade;
    work.onSite ??= {};
    work.onSite[w.home]=(work.onSite[w.home]||0)+1;
  }
  return true;
}

function stepCityWalkers(dt, buildings, houses) {
  for (let i=S.walkers.length - 1;i>=0;i--) {
    const w = S.walkers[i], tile = w.route[w.index];
    const speed = CITY_BALANCE.walkSpeed * (w.role === 'migrant' ? CITY_BALANCE.migrantSpeedMultiplier : 1);
    if (tile && !cityMove(w,tile,speed*dt)) continue;
    if(tile&&w.role==='firefighter'&&cityTown().streets.has(streetKey(tile)))cityFirePatrol(tile,buildings);
    if (tile && w.role === 'seller' && !w.returning) {
      cityServe(w,tile,houses);
      if (w.k !== 'tax' && !w.load && !w.furn) {
        const source = buildings.find(b => b.id === w.source);
        w.route = source ? cityPath(tile,source) : [];
        w.index = 0;
        w.returning = true;
        continue;
      }
    }
    if (tile && w.role === 'recruiter' && !w.returning) {
      const source = buildings.find(b => b.id === w.source);
      if (source) for (const home of cityWalkHomes(tile,houses)) {
        source.laborCoverage ??= {};
        source.laborCoverage[home.id] = S.t + CITY_BALANCE.recruitRefresh * 3;
      }
    }
    w.index++;
    if (w.index >= w.route.length && cityFinishWalk(w,buildings)) S.walkers.splice(i,1);
  }
}

function cityFarmPhase(time=S.t) {
  const {farmGrowth,farmClearing}=CITY_BALANCE, period=farmGrowth+farmClearing;
  const start=Math.floor(time/period)*period;
  return {start,harvest:start+farmGrowth,next:start+period,growing:time<start+farmGrowth};
}

function cityFarmYield(worked) {
  const {farmGrowth,farmHarvest,farmYieldPerInterval,farmStorage}=CITY_BALANCE;
  const yieldSteps=(worked+1e-6)*farmHarvest/(farmGrowth*farmYieldPerInterval);
  const food=worked>=farmGrowth?farmHarvest:Math.floor(yieldSteps)*farmYieldPerInterval;
  return Math.min(farmStorage,food);
}

function advanceCityFarm(b,time,rate) {
  let cursor=b.farmUpdated??time;
  b.farmWorked ??= 0;
  while(cursor<time){
    const phase=cityFarmPhase(cursor);
    const boundary=phase.growing?phase.harvest:phase.next;
    const through=Math.min(boundary,time);
    if(phase.growing){
      b.farmWorked=Math.min(CITY_BALANCE.farmGrowth,b.farmWorked+(through-cursor)*rate);
      if(through===boundary){
        b.lastHarvest=cityFarmYield(b.farmWorked);
        b.goods.food=Math.min(CITY_BALANCE.farmStorage,cityStock(b,'food')+b.lastHarvest);
        if(b.lastHarvest)b.harvests=(b.harvests||0)+1;
      }
    }else if(through===boundary){
      b.goods.food=0;
      b.farmWorked=0;
    }
    cursor=through;
  }
  b.farmUpdated=time;
}

function cityProduce(buildings,dt) {
  const granaries = buildings.filter(b => b.k === 'granary' && b.staff && !b.fire);
  const yards = buildings.filter(b => b.k === 'storageyard' && b.staff);
  for (const b of buildings) {
    if(b.k==='farm'){
      const active=b.staff&&!b.fire&&cityStarts(b).length;
      advanceCityFarm(b,S.t,active?staffK(b):0);
      if(active&&cityStock(b,'food')&&!cityFarmPhase().growing)citySendStock(b,granaries,'food','grain');
      continue;
    }
    if (!b.staff || b.fire) continue;
    const previous = b.production || 0;
    b.production = previous + dt * staffK(b);
    switch (b.k) {
      case 'woodcutter': {
        if (!S.walkers.some(w => w.source === b.id && w.role === 'logger') && cityStock(b,'wood') < 250) {
          const claimed = new Set(S.walkers.filter(w => w.role === 'logger').map(w => w.treeIndex));
          const wood=cityNearestWood(b,claimed);
          if(wood)cityWalk('wood','logger',wood.route,{source:b.id,treeIndex:wood.tree,load:0});
        }
        if (cityStock(b,'wood')) citySendStock(b,yards,'wood','storage');
        break;
      }
      case 'quarry':
        if (b.production >= 15 && cityStock(b,'stone') < 250) {
          b.production = 0; b.goods.stone = cityStock(b,'stone') + C.PROD.quarry.stone;
        }
        if (cityStock(b,'stone')) citySendStock(b,yards,'stone','storage');
        break;
      case 'carpenter':
        cityBuyStock(b,yards,'wood','storage');
        if (b.production >= 20 && cityStock(b,'wood') >= 10 && cityStock(b,'furniture') < 250) {
          b.production = 0; b.goods.wood -= 10; b.goods.furniture = cityStock(b,'furniture') + 10;
        }
        if (cityStock(b,'furniture')) citySendStock(b,yards,'furniture','storage');
        break;
      case 'market':
        cityBuyStock(b,granaries,'food','grain');
        cityBuyStock(b,yards,'furniture','storage');
        cityService(b);
        break;
      case 'waterdepot':
        cityService(b);
        break;
      case 'taxoffice': cityService(b); break;
    }
  }
}

function cityRemoveBuilding(building) {
  const index = S.builds.indexOf(building);
  if (index < 0) return;
  S.builds.splice(index,1);
  S.walkers = S.walkers.filter(w => {
    if (w.source !== building.id && w.destination !== building.id) return true;
    const receiver = S.builds.find(b => b.id === w.destination);
    const sender = S.builds.find(b => b.id === w.source);
    if (w.material && w.load > 0 && receiver && w.source === building.id) return true;
    if (w.material && w.load > 0 && sender && sender.k !== 'well') sender.goods[w.material] = cityStock(sender,w.material) + w.load;
    return false;
  });
  if(building.k==='house'&&building.occ)cityRehouse(building,building.occ);
  S.city.population = cityTown().pop = cityBuildings('house').reduce((total,h) => total+h.occ,0);
}

function cityRehouse(from,count) {
  const homes=cityBuildings('house').filter(h=>h!==from&&h.occ+h.inc<cityHouseCapacity(h))
    .map(h=>({h,route:cityPath(from,h)})).filter(item=>item.route.length).sort((a,b)=>a.route.length-b.route.length);
  let moved=0;
  for(const {h,route} of homes){
    const fill=Math.min(count-moved,cityHouseCapacity(h)-h.occ-h.inc);
    if(fill)cityWalk('settler','migrant',route,{destination:h.id,plot:false,people:fill});
    h.inc+=fill;
    moved+=fill;
    if(moved===count)return moved;
  }
  const exit=S.city.entry&&cityPath(from,S.city.entry);
  if(exit?.length&&moved<count)cityWalk('leaver','leaver',exit,{people:count-moved});
  return moved;
}

function cityHasWell(h, wells) {
  const radius = CITY_BALANCE.wellRange * BUILD_TILE;
  return wells.some(w => !w.fire && distSq(w,h) <= radius ** 2);
}

function cityMissing(h,water,next = false) {
  const tier = h.lvl + Number(next);
  if (tier >= 2 && !water) return 'Needs water';
  if (tier >= 3 && h.food <= 0) return 'Needs food';
  if (tier >= 4 && h.furn <= 0) return 'Needs furniture';
  return '';
}

function cityHouseUpkeep(houses,wells) {
  const cfg = CITY_BALANCE;
  for (const h of houses) {
    if (!h.occ || !S.builds.includes(h)) continue;
    if(h.fire){h.growSince=null;continue;}
    const well = cityHasWell(h,wells);
    if (h.nextMeal == null) h.nextMeal = S.t + cfg.mealInterval;
    if (h.nextFurniture == null) h.nextFurniture = S.t + cfg.furnitureInterval;
    if (h.nextMeal <= S.t) {
      h.nextMeal += cfg.mealInterval;
      if (h.lvl >= 3) h.food = Math.max(0,h.food-h.occ*cfg.foodPerResident);
      if (h.lvl >= 2 && !well) h.water = Math.max(0,h.water-h.occ*cfg.waterPerResident);
    }
    if (h.nextFurniture <= S.t) {
      h.nextFurniture += cfg.furnitureInterval;
      if (h.lvl >= 4) h.furn = Math.max(0,h.furn-cfg.furniturePerHouse);
    }
    const water = well || h.water > 0;
    const shortage = cityMissing(h,water);
    if (shortage) {
      h.growSince = null;
      h.shortSince ??= S.t;
      if (S.t - h.shortSince >= cfg.shortageGrace) {
        h.lvl = Math.max(1,h.lvl-1);
        const size = h.lvl >= 5 ? h.lvl-2 : 2;
        if ((h.size || 1) > size) {
          const bounds=buildBounds('house',h);
          Object.assign(h,cityHouseBounds(bounds.left+BUILD_TILE/2,bounds.top+BUILD_TILE/2,size));
        }
        const limit=cityHouseCapacity(h);
        if(h.occ>limit){
          const displaced=h.occ-limit;
          h.occ=limit;
          if(h.jobs)h.jobs.length=limit;
          cityRehouse(h,displaced);
        }
        h.shortSince = null;
      }
      h.growWhy = shortage;
      continue;
    }
    h.shortSince = null;
    h.growWhy = cityMissing(h,water,true);
    if (h.growWhy || h.lvl >= CITY_CAPACITY.length) { h.growSince = null; continue; }
    h.growSince ??= S.t;
    if (S.t - h.growSince < cfg.growthTime) continue;
    if (h.lvl >= 4 && h.lvl - 1 > (h.size || 1) && !cityExpandHouse(h,h.lvl-1)) {
      h.growWhy = 'Needs room to expand';
      continue;
    }
    h.lvl++;
    h.growSince = null;
  }
}

function cityHouseBounds(x,y,size) {
  return {x:x+(size-1)*BUILD_TILE/2,y:y+(size-1)*BUILD_TILE/2,k:'house',size};
}

function cityAbsorbHouse(h, target, others) {
  h.jobs ??= Array(h.occ).fill(null);
  const hall=cityBuildings('cityhall')[0], onSite=hall?.upgrade?.onSite;
  for (const other of others) {
    if (other === h) continue;
    h.jobs.push(...(other.jobs||Array(other.occ).fill(null)));
    for (const key of ['occ','inc','food','water','furn']) h[key] += other[key];
    for (const w of S.walkers) if (!w.plot && w.destination === other.id && w.role === 'migrant') w.destination = h.id;
    for(const w of S.walkers)if(w.role==='builder'&&w.home===other.id)w.home=h.id;
    if(onSite?.[other.id]){
      onSite[h.id]=(onSite[h.id]||0)+onSite[other.id];
      delete onSite[other.id];
    }
  }
  Object.assign(h,target);
  S.builds = S.builds.filter(b => b === h || !others.includes(b));
}

function cityMergeHouses(houses) {
  const map = new Map(houses.filter(h => !h.fire && S.builds.includes(h) && (!h.size || h.size === 1) && h.occ && h.lvl >= 3).map(h => [streetKey(h),h]));
  for (const h of map.values()) {
    const group = [h,map.get(streetKey({x:h.x+BUILD_TILE,y:h.y})),map.get(streetKey({x:h.x,y:h.y+BUILD_TILE})),
      map.get(streetKey({x:h.x+BUILD_TILE,y:h.y+BUILD_TILE}))];
    if (group.some(b => !b || b.lvl !== h.lvl)) continue;
    for (const b of group) map.delete(streetKey(b));
    cityAbsorbHouse(h,cityHouseBounds(h.x,h.y,2),group);
  }
}

function cityExpandHouse(h,size) {
  const box = buildBounds('house',h);
  const add = size - (h.size || 1);
  const options = [];
  for (let i=0;i<=add;i++) for (let j=0;j<=add;j++) {
    const target = cityHouseBounds(box.left+BUILD_TILE*(.5-i),box.top+BUILD_TILE*(.5-j),size);
    const tiles = footprintTiles('house',target);
    const occupied = cityBuildings().filter(b => b !== h && buildOverlap('house',target,b));
    const limit = buildBounds('house',target);
    if (occupied.some(b => {
      if (b.k !== 'house' || b.fire || b.lvl > h.lvl) return true;
      const bounds = buildBounds('house',b);
      return bounds.left<limit.left || bounds.right>limit.right || bounds.top<limit.top || bounds.bottom>limit.bottom;
    })) continue;
    if (tiles.some(p => cityGroundWhy(p) || roadAt(p) || canalAt(p) || cityOccupied(p,[h,...occupied]))) continue;
    if (!cityStarts(target).length) continue;
    options.push({target,occupied,filled:occupied.reduce((total,b) => total+(b.size||1)**2,0)});
  }
  options.sort((a,b) => b.filled-a.filled);
  if (!options.length) return false;
  cityAbsorbHouse(h,options[0].target,options[0].occupied);
  return true;
}

function cityHallStep(hall, houses, buildings, dt) {
  const work = hall?.upgrade;
  if (!work||hall.fire) return;
  for (const key of ['wood','stone']) {
    for (const yard of buildings.filter(b => b.k === 'storageyard' && b.staff && cityStock(b,key))) {
      if (cityStock(hall,key)+cityIncoming(hall,key)>=CITY_BALANCE.hallMaterial) break;
      citySendStock(yard,[hall],key,'storage');
    }
  }
  if (cityStock(hall,'wood') < CITY_BALANCE.hallMaterial || cityStock(hall,'stone') < CITY_BALANCE.hallMaterial) return;
  work.started = true;
  const assigned=new Map();
  for(const h of houses){
    const workers=h.jobs?.filter(id=>id===hall.id).length||0;
    if(workers)assigned.set(h.id,{h,workers});
  }
  if(!work.onSite){
    work.onSite={};
    let legacyArrived=work.arrived||0;
    for(const [id,{workers}] of assigned){
      const keep=Math.min(legacyArrived,workers);
      if(keep)work.onSite[id]=keep;
      legacyArrived-=keep;
    }
  }
  for(const id of Object.keys(work.onSite)){
    const keep=Math.min(work.onSite[id],assigned.get(+id)?.workers||0);
    if(keep)work.onSite[id]=keep;else delete work.onSite[id];
  }
  const travelling=new Map();
  S.walkers=S.walkers.filter(w=>{
    if(w.role!=='builder'||w.destination!==hall.id)return true;
    const count=travelling.get(w.home)||0;
    if((work.onSite[w.home]||0)+count>=(assigned.get(w.home)?.workers||0))return false;
    travelling.set(w.home,count+1);
    return true;
  });
  for(const [id,{h,workers}] of assigned){
    const missing=workers-(work.onSite[id]||0)-(travelling.get(id)||0);
    if(!missing)continue;
    const route=cityPath(h,hall);
    if(!route.length)continue;
    for(let i=0;i<missing;i++)cityWalk('cityhall','builder',route,{destination:hall.id,home:id});
  }
  work.arrived=Object.values(work.onSite).reduce((total,count)=>total+count,0);
  if (work.arrived < CITY_BALANCE.hallCrew) return;
  work.progress += dt;
  if (work.progress < CITY_BALANCE.hallTime) return;
  for (const key of ['wood','stone']) hall.goods[key] -= CITY_BALANCE.hallMaterial;
  hall.lvl++;
  hall.upgrade = null;
  toast('Town Hall reached level ' + hall.lvl + '.');
  saveCity(true);
}

function stepCity(dt) {
  S.t += dt;
  for (const action of takePresses()) cityAction(action);
  stepCityScout(dt);
  stepRoyalRoad(dt);
  const buildings = cityBuildings(), houses = buildings.filter(b => b.k === 'house');
  stepCityWalkers(dt,buildings,houses);
  cityHallStep(buildings.find(b => b.k === 'cityhall'),houses,buildings,dt);
  if (Math.floor(S.t) !== Math.floor(S.t-dt)) {
    citySendMigrant(houses);
    cityRecruit(cityTown(),buildings,houses);
    cityHouseUpkeep(houses,buildings.filter(b => b.k === 'well'));
    cityMergeHouses(houses);
    cityProduce(cityBuildings(),1);
    cityFireStep(cityBuildings());
    if (Math.floor(S.t)%CITY_BALANCE.saveInterval === 0 && S.city.endpoint && !S.headless) saveCity(true);
  }
}

function cityBuildMenu(tab = buildTab) {
  if (!CITY_TABS.some(([name]) => name === tab)) tab = 'Housing';
  buildTab = tab;
  const kinds = CITY_TABS.find(([name]) => name === tab)[1];
  const labels = kinds.filter(k => k !== 'royalroad' || !S.city.endpoint).map(k => ({
    label:cityName(k) + ' · ' + (k === 'house' ? CITY_BALANCE.plotPrice + ' gold per plot' : k === 'canal' ? CANAL_GOLD + ' gold per tile' : cityPrice(k) ? cityPrice(k) + ' gold' : 'Free'),
    why:k !== 'royalroad' && !S.city.entered ? 'Finish the Royal Road first' : null,
    act:() => startPlacing(S.you,k),
  }));
  const tabs = CITY_TABS.map(([name],i) => ({label:name,tab:true,sel:name===tab,act:() => {cityBuildMenu(name);setFocus(i);}}));
  const preview = tab === 'Government' && !cityBuildings('cityhall').length
    ? '<div class="city-hall-portraits">'+cityHallPortrait(1)+'</div>' : '';
  openMenu({title:'Build here',body:'<p class="stock">'+cityTown().gold+' gold</p>'+preview,
    items:[...tabs,...labels,{label:'Close',act:closeMenu}],grid:true,back:closeMenu});
}

function cityOverview() {
  const t = cityTown();
  const employed = cityBuildings().reduce((sum,b) => sum + b.staff,0);
  const need = cityBuildings('house').filter(h => h.growWhy);
  openMenu({title:'City overview',body:'<p>'+t.pop+' residents · '+employed+' employed · '+t.gold+' gold</p>' +
    (need.length ? '<p>'+need.length+' homes waiting on a supply or more room.</p>' : ''),
    items:[{label:'Build',act:() => cityBuildMenu()},{label:'Labor priorities',act:cityLaborMenu},
      {label:'Save city',act:() => {if (saveCity()) toast('City saved.');closeMenu();}}, {label:'Close',act:closeMenu}],back:closeMenu});
}

function cityLaborMenu() {
  const order = S.city.priorities ||= [...CITY_JOBS];
  openMenu({title:'Labor priorities',body:'<p>Select a category to move it to the top.</p>',
    items:[...order.map((category,i) => ({label:category[0].toUpperCase()+category.slice(1),
      sub:(i+1)+' in priority order',act:() => {order.splice(i,1);order.unshift(category);cityLaborMenu();}})),
      {label:'Back',act:cityOverview}],back:cityOverview});
}

function cityHallPortrait(level, caption = '') {
  const index = clamp(level,1,CITY_BALANCE.hallMax) - 1;
  const column = index % 4, row = Math.floor(index / 4);
  const label = 'Town Hall at level ' + level;
  return '<figure class="city-hall-portrait"><div class="city-hall-atlas" role="img" aria-label="'+label+'"'+
    ' style="background-position:'+column*100/3+'% '+row*100+'%"></div>'+
    (caption?'<figcaption>'+caption+'</figcaption>':'')+'</figure>';
}

function cityFreightStatus(building,kind,key,shipping=false) {
  const label=kind==='granary'?'granary':'storage yard';
  const stores=cityBuildings(kind);
  if(!stores.length)return 'Build a '+label+'.';
  const connected=stores.filter(b=>shareStreets(0,building,b));
  if(!connected.length)return 'Connect a '+label+' by road.';
  const staffed=connected.filter(b=>b.staff&&!b.fire);
  if(!staffed.length)return 'The connected '+label+' needs workers.';
  if(shipping)return staffed.every(b=>cityStock(b,key)+cityIncoming(b,key)>=cityStorageLimit(b,key))
    ? 'Connected granaries are full.' : 'Waiting for a hauler.';
  return staffed.some(b=>cityStock(b,key)>0)?key[0].toUpperCase()+key.slice(1)+' is ready for pickup.' :
    'The connected '+label+' is out of '+key+'.';
}

function cityServiceStatus(b) {
  const last=b.lastRound;
  if(!last)return '<p>No completed rounds yet.</p>';
  const homes=last.homes+' '+(last.homes===1?'home':'homes');
  if(b.k==='taxoffice')return '<p>Last round: '+last.amount+' gold collected from '+homes+'.</p>';
  const load=last.amount+' '+(b.k==='market'?'food':'water')+(last.goods?' and '+last.goods+' furniture':'');
  return '<p>Last round: '+load+' delivered to '+homes+'.</p>';
}

function cityInspect(p) {
  const tile = housingTile(p), b = cityBuildings().find(candidate => buildOverlap('house',tile,candidate));
  if (!b) {
    const plot=cityTown().housing.find(q=>streetKey(q)===streetKey(tile));
    if(!plot){cityOverview();return;}
    const connected=S.city.entered&&shareStreets(0,S.city.entry,{...plot,k:'house'});
    const status=plot.incoming?'A migrant is on the way.':connected?'Waiting for a migrant.':'Connect this plot to the Royal Road.';
    openMenu({title:'Vacant housing plot',body:'<p>'+status+'</p>',items:[{label:'Close',act:closeMenu}],back:closeMenu});
    return;
  }
  const items = [{label:'Close',act:closeMenu}];
  let detail = '', portrait = '';
  if (b.k === 'house') {
    detail = b.occ+' of '+cityHouseCapacity(b)+' residents · '+b.food+' food · '+b.water+' stored water · '+b.furn+' furniture';
    if (cityHasWell(b,cityBuildings('well'))) detail += '<p>Water supplied by a well.</p>';
    if (b.growWhy) detail += '<p>'+b.growWhy+'</p>';
  } else if (b.k === 'cityhall') {
    portrait = '<div class="city-hall-portraits">'+cityHallPortrait(b.lvl,'Current · Level '+b.lvl)+
      (b.lvl < CITY_BALANCE.hallMax ? cityHallPortrait(b.lvl+1,'Next · Level '+(b.lvl+1)) : '')+'</div>';
    detail = b.upgrade ? 'Delivered: '+cityStock(b,'wood')+'/'+CITY_BALANCE.hallMaterial+' wood · '+cityStock(b,'stone')+'/'+CITY_BALANCE.hallMaterial+' stone'+
      '<p>'+b.upgrade.arrived+'/'+CITY_BALANCE.hallCrew+' workers on site · '+Math.floor(b.upgrade.progress)+'/'+CITY_BALANCE.hallTime+' seconds</p>' : 'Fixed south entrance';
    if(b.upgrade)for(const resource of ['wood','stone']){
      if(cityStock(b,resource)>=CITY_BALANCE.hallMaterial)continue;
      const incoming=cityIncoming(b,resource);
      detail+='<p>'+(incoming?incoming+' '+resource+' in transit.':cityFreightStatus(b,'storageyard',resource))+'</p>';
    }
    if (!b.upgrade && b.lvl < CITY_BALANCE.hallMax) items.unshift({label:'Start level '+(b.lvl+1),
      sub:CITY_BALANCE.hallMaterial+' wood and '+CITY_BALANCE.hallMaterial+' stone delivered by storage yards',act:() => {
        b.upgrade={workers:0,arrived:0,onSite:{},progress:0,started:false};
        saveCity(true);closeMenu();
      }});
  } else if(b.k==='well'){
    detail='Supplies homes within '+CITY_BALANCE.wellRange+' tiles.';
  } else {
    detail = (b.staff||0)+' / '+cityJobsFor(b.k)+' workers';
    if (!cityStarts(b).length) detail += '<p>Needs road access.</p>';
    else if (b.staff === 0) detail += '<p>Waiting for labor access or available workers.</p>';
    if(b.k==='farm'){
      const phase=cityFarmPhase(),remaining=Math.ceil((phase.growing?phase.harvest:phase.next)-S.t);
      const clock=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
      if(phase.growing){
        const projected=cityFarmYield((b.farmWorked||0)+(phase.harvest-S.t)*(b.staff&&!b.fire?staffK(b):0));
        detail+='<p>Harvest in '+clock+' · '+projected+' projected food</p>';
      }else{
        const food=cityStock(b,'food');
        detail+='<p>Next growth in '+clock+' · '+food+' food awaiting pickup</p>';
        if(food&&b.staff&&cityStarts(b).length)detail+='<p>'+cityFreightStatus(b,'granary','food',true)+'</p>';
      }
    }
    if(b.k==='granary')detail+='<p>'+cityStock(b,'food')+' / '+CITY_BALANCE.granaryCapacity+' food</p>';
    if(b.k==='waterdepot')detail+='<p>On-site water source · '+CITY_BALANCE.waterLoad+' water per carrier load</p>';
    if(b.k==='firehouse'){
      const crew=S.walkers.filter(w=>w.role==='firefighter'&&w.source===b.id);
      const patrols=crew.filter(w=>w.fireMode==='patrol').length;
      detail+='<p>'+patrols+' patrolling · '+(crew.length-patrols)+' responding or returning</p>';
      detail+='<p>Each firefighter carries enough water for '+CITY_BALANCE.fireWater+' burning tiles.</p>';
    }
    if(b.k==='market'&&!cityStock(b,'food')&&b.staff&&cityStarts(b).length){
      const incoming=cityIncoming(b,'food');
      detail+='<p>'+(incoming?'Food delivery in progress.':cityFreightStatus(b,'granary','food'))+'</p>';
    }
    if(['market','waterdepot','taxoffice','firehouse'].includes(b.k)){
      if(b.k!=='firehouse')detail+=cityServiceStatus(b);
      if(cityStarts(b).length)items.unshift({label:'Show road route',act:()=>{
        cancelPlacing(S.you,true);townView.serviceBuilding=b.id;closeMenu();
      }});
    }
    const stocks = Object.entries(b.goods).filter(([,value]) => value > 0).map(([key,value]) => Math.floor(value)+' '+key);
    if (stocks.length && !['farm','granary','waterdepot'].includes(b.k)) detail += '<p>'+stocks.join(' · ')+'</p>';
  }
  if(b.fire)detail+='<p>'+(b.fireTiles?.length||footprintTiles(b.k,b).length)+' burning tiles.</p>';
  else if(S.t<(b.fireProtectedUntil||0))detail+='<p>Recently checked by a firefighter.</p>';
  if (b.k !== 'cityhall') items.splice(items.length-1,0,{label:'Demolish',act:() => openMenu({title:'Demolish '+cityName(b.k)+'?',
    body:'<p>Stored goods and construction costs are lost.</p>'+(b.k==='house'?'<p>Residents move to reachable homes with room or leave the city.</p>':''),items:[{label:'Cancel',act:() => cityInspect(p)},
      {label:'Demolish',cls:'danger',act:() => {cityRemoveBuilding(b);saveCity(true);closeMenu();}}],back:() => cityInspect(p)})});
  openMenu({title:cityName(b.k)+(b.k==='house'||b.k==='cityhall'?' · Level '+b.lvl:''),body:portrait+'<p>'+detail+'</p>',items,back:closeMenu});
}

function cityPause() {
  openMenu({title:'City paused',items:[{label:'Resume',act:closeMenu},
    {label:'Save and return to title',act:() => {if (saveCity()) openTitle();}},
    {label:'Sound: '+(save.sound?'on':'off'),act:() => {save.sound=!save.sound;persist();cityPause();}}],back:closeMenu});
}

function cityNewFromTitle(hasSave) {
  if (!hasSave) {start('city');return;}
  openMenu({title:'Start a new City?',body:'<p>A new City will replace your current City save when you save it.</p>',
    items:[{label:'Back',act:openTitle},{label:'Start new City',act:() => start('city')}],back:openTitle});
}

function cityAction(action) {
  if (action === 'X') {
    if (S.you.placing) confirmPlacing(S.you);
    else if(!S.city.endpoint){S.city.donkeyApproach=[];startPlacing(S.you,'royalroad');}
    else if(S.city.entered)cityBuildMenu();
  }
  if (action === 'A') {
    if(S.you.placing==='road'&&S.you.zoneStart)S.you.roadFlip=!S.you.roadFlip;
    else if(S.city.entered)cityInspect(cityFocusTile());
  }
  if (action === 'B') {
    if (S.you.placing) cancelPlacing(S.you);
    else if(townView?.serviceBuilding)delete townView.serviceBuilding;
    else cityPause();
  }
  if (action === 'Y') cityOverview();
}

function citySlots() {
  const kind = S.you.placing, founding = kind === 'royalroad';
  const established=S.city.entered;
  return {A:{l:kind==='road'&&S.you.zoneStart?'Flip corner':'Inspect',why:established?null:'Found the city first'},B:{l:kind?'Cancel':townView?.serviceBuilding?'Hide route':'Pause',why:null},
    X:{l:founding?'Confirm':kind?(S.you.zoneStart?'Confirm':'Place'):established?'Build':'Found City',why:S.city.endpoint&&!established?'Laying the Royal Road':null},Y:{l:'City',why:null}};
}

function paintCityHud() {
  const t = cityTown();
  const sig = 'city:'+t.gold+':'+t.pop+':'+Boolean(S.city.endpoint)+':'+S.city.entered;
  if (hudSig === sig) return;
  hud1.innerHTML = '<b>City</b> · '+t.gold+' gold · '+t.pop+' residents';
  if (hud2) hud2.textContent = !S.city.endpoint ? 'Scout with the donkey, then choose Found City.' :
    !S.city.entered ? 'The donkey is opening the Royal Road.' : 'Build along the road to welcome migrants.';
  if (resSig) {resSig='';resEl.innerHTML='';}
  resEl.hidden=true;
  if (skSig) {skSig='';skillEl.innerHTML='';}
  if (typeof goalEl !== 'undefined') goalEl.hidden=true;
  hudSig=sig;
}

function cityPlaceOverlay(project) {
  const h = S.you, t = cityTown();
  const focus = townView || S.cam;
  for (const p of t.streets.values()) if (distSq(p,focus)<3500**2) drawPlacementTile(project,p,'rgba(180,151,108,.62)','#dfbe8c');
  for (const p of S.canals?.values() || []) if (distSq(p,focus)<3500**2) drawPlacementTile(project,p,'rgba(61,123,160,.84)','#75bdd7');
  for (const p of t.housing) if (distSq(p,focus)<3500**2) drawHousingReservation(project,p,true);
  drawCityFire(project,focus);
  if(S.city.entered)drawPlacementTile(project,cityFocusTile(),'rgba(255,219,125,.21)','#ffe29c',2.5);
  if (!h.placing) {
    const source=townView?.serviceBuilding&&S.builds.find(b=>b.id===townView.serviceBuilding);
    if(source){
      const worker=S.walkers.find(w=>w.source===source.id&&(w.role==='seller'&&!w.returning||w.role==='firefighter'&&w.fireMode!=='return'));
      const route=worker?.route||cityPatrol(source,CITY_BALANCE.patrolRange);
      const tiles=new Map(route.map(p=>[streetKey(p),p]));
      for(const p of tiles.values())if(distSq(p,focus)<3500**2)drawPlacementTile(project,p,'rgba(113,222,255,.28)','#a8e7ff');
    }
    return;
  }
  const kind = h.placing, p = placeSpot(h);
  let tiles = footprintTiles(kind,p), reason = cityPlacementWhy(kind,p);
  if (kind === 'royalroad' && !reason) {
    const key = streetKey(p);
    if (S.city.previewKey !== key) { S.city.previewKey=key; cityPreviewPath=cityEdgeRoute(p); }
    if (cityPreviewPath) tiles=cityPreviewPath; else reason='No buildable route reaches the edge';
  } else if (h.zoneStart && kind === 'road') {
    tiles=cityRoadPreview(h.zoneStart,p);
    if(!tiles.length){tiles=[p];reason='No valid road route';}
  }
  else if (kind === 'house' && h.zoneStart) tiles=housingTiles(h.zoneStart,p);
  if (kind === 'cityhall') tiles=[...tiles,cityHallApproach(p)];
  for (const q of tiles) {
    if (distSq(q,focus)>4200**2) continue;
    const invalid = ['road','canal','house'].includes(kind) ? reason||cityPlacementWhy(kind,q) : reason;
    drawPlacementTile(project,q,invalid?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',invalid?'#ff9689':'#abffd4',2);
  }
  if(kind==='well')rangeRing(p.x,p.y,CITY_BALANCE.wellRange*BUILD_TILE,'#7bd4ff',2,project);
  const at=project(p.x,p.y,50);
  if (at) lbl(reason || cityName(kind),at.x,at.y,14,reason?'#ffb6a7':'#c5ffe1');
}

function cityLabels(project) {
  const focus = townView || S.cam;
  for (const q of S.quarries || []) if (distSq(q,focus)<2100**2) {
    const at=project(q.x,q.y,60);
    if (at) lbl('Stone outcrop',at.x,at.y,11,'#d8d2c2');
  }
  for (const b of cityBuildings()) if (distSq(b,focus)<1050**2) {
    const status = b.fire?'Fire · '+(b.fireTiles?.length||footprintTiles(b.k,b).length)+' tiles':b.k==='cityhall'?'Town Hall · Level '+b.lvl:
      b.k==='house'&&b.growWhy?b.growWhy:cityJobsFor(b.k)&&!cityStarts(b).length?'Needs a road':'';
    const at=status&&project(b.x,b.y,b.k==='cityhall'?240:100);
    if (at) lbl(status,at.x,at.y,11,b.fire?'#ff8a3a':'#ffe5ad');
  }
}

let cityPreviewPath = null;

function drawCityHall(b,z,B,RF) {
  const size = 114 + b.lvl * 24, height = 34 + b.lvl * 19;
  B(b.x,b.y,z+3,760,6,760,'#c7a778');
  B(b.x,b.y,z+height/2,size,height,size*.62,'#d9bd8d');
  RF(b.x,b.y,z+height+10,size*.56,32,'#8a5a47');
  for (const side of [-1,1]) {
    B(b.x+side*220,b.y-170,z+20,80+b.lvl*10,40,80,'#bfa177');
    B(b.x+side*220,b.y+190,z+8,124,14,180,b.lvl>=6?'#547a43':'#a78d62');
    if (b.lvl>=6) for (let row=0;row<3;row++) B(b.x+side*220,b.y+130+row*55,z+34,44,55,40,'#456942');
  }
  B(b.x+40,b.y+270,z+7,65,12,230,'#d9c599');
}

function drawCityResidence(b,z,B,RF) {
  const span = b.size * BUILD_TILE - 16;
  const height = 28 + b.lvl * 9;
  B(b.x,b.y,z+3,span,6,span,b.lvl>=5?'#a3a778':'#b5a179');
  B(b.x,b.y,z+height/2,span*.82,height,span*.58,'#dfcfab');
  RF(b.x,b.y,z+height+8,span*.46,22,'#a45941');
  for (const side of [-1,1]) B(b.x+side*span*.31,b.y+span*.29,z+17,9,34,9,'#e4d4b3');
}

function drawCityHall2D(b,project) {
  drawFootprint(project,'cityhall',b,'rgba(187,151,101,.35)','#d5b88e');
  const parts = [{x:b.x,y:b.y,w:114+b.lvl*24,h:34+b.lvl*19},
    {x:b.x-220,y:b.y-170,w:80+b.lvl*10,h:40},{x:b.x+220,y:b.y-170,w:80+b.lvl*10,h:40}];
  if (b.lvl>=6) for (const side of [-1,1]) for (let row=0;row<3;row++) {
    const plant = project(b.x+side*220,b.y+130+row*55,12);
    if (plant) {ctx.fillStyle='#547a43';ctx.fillRect(plant.x-9,plant.y-9,18,18);}
  }
  for (const part of parts) {
    const base=project(part.x,part.y,0),roof=project(part.x,part.y,part.h);
    if (!base||!roof) continue;
    const length=part.w*base.s;
    ctx.fillStyle='#d9bd8d';ctx.fillRect(roof.x-length/2,roof.y,length,Math.max(6,base.y-roof.y));
    ctx.fillStyle='#8a5a47';ctx.fillRect(roof.x-length*.55,roof.y-7,length*1.1,9);
  }
}

let cityDonkeySprite;

function drawCityDonkey(project) {
  if (!S?.city?.donkey) return;
  const d = S.city.donkey, p = project(d.x,d.y,0);
  if (!p) return;
  const s = clamp(p.s*48,10,28);
  if (!cityDonkeySprite) {
    cityDonkeySprite = new Image();
    cityDonkeySprite.src = 'assets/city/pack-donkey.png';
  }
  if (cityDonkeySprite.naturalWidth) {
    const width = s * 2.45;
    const height = width * cityDonkeySprite.naturalHeight / cityDonkeySprite.naturalWidth;
    const facing = d.fa ?? 0;
    const heading = view.R ? Math.cos(facing)*view.R.x + Math.sin(facing)*view.R.y : 1;
    ctx.save();
    ctx.translate(p.x,p.y);
    if (heading < 0) ctx.scale(-1,1);
    ctx.drawImage(cityDonkeySprite,-width/2,-height*.95,width,height);
    ctx.restore();
    return;
  }
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);ctx.fillStyle='#60584f';
  ctx.fillRect(-.65,-.35,1.18,.43);ctx.fillRect(.36,-.63,.35,.38);
  ctx.fillRect(.40,-.84,.09,.28);ctx.fillRect(.57,-.86,.08,.26);
  ctx.fillRect(-.53,.04,.12,.42);ctx.fillRect(.32,.04,.12,.42);
  ctx.fillStyle='#a6794a';ctx.fillRect(-.34,-.45,.52,.36);ctx.restore();
}
