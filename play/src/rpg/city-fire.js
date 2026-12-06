'use strict';

function cityBurnable(b) {
  return b.hp>0&&(b.k==='cityhall'||burnable(b));
}

function cityIgnite(b,incident) {
  if(!cityBurnable(b)||b.fireTiles?.length)return false;
  const wet=S.city.fireWet??={};
  const tiles=footprintTiles(b.k,b).filter(tile=>!incident||wet[streetKey(tile)]==null);
  if(!tiles.length)return false;
  b.fire=S.t||.001;
  b.fireIncident=incident??S.nextId++;
  b.fireTiles=tiles;
  b.fireSpreadAt=S.t+CITY_BALANCE.fireSpreadInterval;
  b.risk=0;
  return true;
}

function cityExtinguish(b,from,water) {
  const wet=S.city.fireWet??={};
  const nearest=b.fireTiles.toSorted((a,c)=>distSq(a,from)-distSq(c,from)).slice(0,water);
  const keys=new Set(nearest.map(streetKey));
  for(const key of keys)wet[key]=b.fireIncident;
  b.fireTiles=b.fireTiles.filter(tile=>!keys.has(streetKey(tile)));
  if(!b.fireTiles.length){
    b.fire=0;
    b.risk=0;
    b.fireProtectedUntil=S.t+CITY_BALANCE.firePatrolProtection;
    toast('Fire out at '+cityName(b.k)+'.');
  }
  return nearest.length;
}

function cityFireRisk(b) {
  return C.FIRE_P*(S.t<(b.fireProtectedUntil||0)?CITY_BALANCE.firePatrolRiskFactor:1);
}

function cityFireDistanceSq(b,p) {
  const {left,right,top,bottom}=buildBounds(b.k,b);
  const dx=p.x-clamp(p.x,left,right),dy=p.y-clamp(p.y,top,bottom);
  return dx*dx+dy*dy;
}

function cityFirePatrol(tile,buildings) {
  const radius=(CITY_BALANCE.fireRange-.5)*BUILD_TILE;
  for(const b of buildings)if(cityBurnable(b)&&cityFireDistanceSq(b,tile)<=radius**2){
    b.fireProtectedUntil=S.t+CITY_BALANCE.firePatrolProtection;
  }
}

function cityFireRoute(from,b) {
  const direct=cityPath(from,b,false);
  if(direct.length)return [{x:from.x,y:from.y},...direct];
  const radius=(CITY_BALANCE.fireRange-.5)*BUILD_TILE;
  const bounds=buildBounds(b.k,b);
  const roads=cityTown().streets;
  let best=[];
  for(let x=bounds.left-radius+40;x<bounds.right+radius;x+=BUILD_TILE){
    for(let y=bounds.top-radius+40;y<bounds.bottom+radius;y+=BUILD_TILE){
      const p=roads.get(streetKey(housingTile({x,y})));
      if(!p||cityFireDistanceSq(b,p)>radius**2)continue;
      const route=cityPath(from,p);
      if(route.length&&(!best.length||route.length<best.length))best=route;
    }
  }
  return best;
}

function cityPendingFire(from,buildings,ignore) {
  let closest=null;
  for(const b of buildings){
    const demand=b.fireTiles?.length||0;
    if(!demand)continue;
    const assigned=S.walkers.reduce((sum,w)=>sum+(w!==ignore&&w.fireMode==='response'&&w.target===b.id?w.load:0),0);
    if(assigned>=demand)continue;
    const route=cityFireRoute(from,b);
    if(route.length&&(!closest||route.length<closest.route.length))closest={b,route};
  }
  return closest;
}

function cityDispatchFirefighters(buildings) {
  for(const station of buildings.filter(b=>b.k==='firehouse'&&b.staff>0&&!b.fire)){
    const crew=S.walkers.filter(w=>w.role==='firefighter'&&w.source===station.id);
    const pending=cityPendingFire(station,buildings);
    if(pending)for(const w of crew.filter(w=>w.fireMode==='patrol')){
      const route=cityPath(housingTile(w),station);
      if(!route.length)continue;
      w.route=route;w.index=0;w.fireMode='return';
    }
    const capacity=station.staff-crew.length;
    for(let i=0;i<capacity;i++){
      const call=i===0?pending:cityPendingFire(station,buildings);
      if(call){
        cityWalk('fire','firefighter',call.route,{source:station.id,target:call.b.id,fireMode:'response',load:CITY_BALANCE.fireWater});
      }else if(!pending&&S.t>=(station.nextPatrol||0)){
        const route=cityPatrol(station,CITY_BALANCE.patrolRange);
        if(!route.length)break;
        cityWalk('fire','firefighter',route,{source:station.id,fireMode:'patrol',load:0});
        station.routeTurn=(station.routeTurn||0)+1;
        station.nextPatrol=S.t+4;
      }else break;
    }
  }
}

function cityFinishFirefighter(w,station,buildings) {
  if(w.fireMode!=='response')return true;
  const target=buildings.find(b=>b.id===w.target&&b.fireTiles?.length);
  if(target)w.load-=cityExtinguish(target,w,w.load);
  const call=w.load>0&&cityPendingFire(housingTile(w),buildings,w);
  if(call){w.route=call.route;w.target=call.b.id;w.index=0;return false;}
  const route=station&&cityPath(housingTile(w),station);
  if(route?.length){w.route=route;w.index=0;w.fireMode='return';return false;}
  return true;
}

function cityBurnDown(b) {
  cityRemoveBuilding(b);
  if(b.k!=='house'){toast(cityName(b.k)+' burned down.');return;}
  const housing=cityTown().housing;
  const reserved=new Set(housing.map(streetKey));
  for(const tile of footprintTiles('house',b))if(!reserved.has(streetKey(tile))){
    housing.push({...tile,owner:b.owner??S.you.id,supply:{incoming:0}});
  }
  toast('A house burned down. Its plots are open for rebuilding.');
}

function cityFireStep(buildings) {
  const spread=new Map(), occupied=new Map();
  const burning=buildings.some(b=>b.fire);
  if(burning)for(const b of buildings)if(cityBurnable(b)){
    for(const tile of footprintTiles(b.k,b))occupied.set(streetKey(tile),b);
  }
  for(const b of buildings){
    if(!cityBurnable(b))continue;
    if(b.fire){
      if(!b.fireTiles?.length)cityIgnite(b);
      if(S.t>=b.fireSpreadAt){
        for(const flame of b.fireTiles)for(const tile of adjacentTiles(flame)){
          const key=streetKey(tile), neighbour=occupied.get(key);
          if(neighbour&&neighbour!==b&&!neighbour.fire&&S.city.fireWet?.[key]==null&&!spread.has(neighbour))spread.set(neighbour,b.fireIncident);
        }
        b.fireSpreadAt=S.t+CITY_BALANCE.fireSpreadInterval;
      }
      const fraction=b.fireTiles.length/footprintTiles(b.k,b).length;
      b.hp=Math.max(0,b.hp-b.max*CITY_BALANCE.fireDamagePerSecond*fraction);
      if(!b.hp)cityBurnDown(b);
    }else{
      b.risk=(b.risk||0)+1;
      if(b.risk>C.FIRE_SAFE&&rnd()<cityFireRisk(b)&&cityIgnite(b))toast('Fire at '+cityName(b.k)+'.');
    }
  }
  for(const [next,incident] of spread)if(cityIgnite(next,incident))toast('Fire spread to '+cityName(next.k)+'.');
  if(S.city.fireWet){
    const active=new Set(buildings.filter(b=>b.fire&&b.hp>0).map(b=>b.fireIncident));
    for(const [key,incident] of Object.entries(S.city.fireWet))if(!active.has(incident))delete S.city.fireWet[key];
  }
  cityDispatchFirefighters(buildings.filter(b=>b.hp>0));
}

function drawCityFire(project,focus) {
  for(const b of S.builds)for(const tile of b.fireTiles||[]){
    if(distSq(tile,focus)>3000**2)continue;
    const at=project(tile.x,tile.y,32);
    if(!at)continue;
    const flicker=.8+Math.sin(S.t*11+tile.x+tile.y)*.2;
    const width=clamp((at.s||.3)*40,6,19);
    ctx.save();ctx.translate(at.x,at.y);ctx.scale(width,width*flicker);
    for(const [colour,scale] of [['#de552a',1],['#ffc96a',.56]]){
      ctx.beginPath();ctx.moveTo(0,-1.15*scale);ctx.quadraticCurveTo(.14*scale,-.45*scale,.57*scale,-.38*scale);
      ctx.quadraticCurveTo(.8*scale,.24*scale,0,.45*scale);ctx.quadraticCurveTo(-.7*scale,.23*scale,-.48*scale,-.24*scale);
      ctx.quadraticCurveTo(-.19*scale,-.42*scale,0,-1.15*scale);ctx.fillStyle=colour;ctx.fill();
    }
    ctx.restore();
  }
}
