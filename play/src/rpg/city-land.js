'use strict';

function citySpawnSites(random) {
  const maxInset = C.MAP * CITY_BALANCE.donkeyMaxEdgeFraction;
  const inset = housingTile({x:0,y:maxInset * (.45 + random() * .45)}).y;
  const along = C.MAP * (.33 + random() * .34);
  const center = housingTile({x:along,y:0}).x;
  const tangentOffsets = [0,1,-1,2,-2,3,-3];
  const normalOffsets = [0,1,-1,2,-2,3,-3,4,-4];
  const tolerance = Math.floor(C.MAP * CITY_BALANCE.donkeySpacingTolerance / 2 / BUILD_TILE);
  function onSide(side, far, depth) {
    return side === 0 ? {x:far,y:depth} : side === 1 ? {x:C.MAP-depth,y:far} :
      side === 2 ? {x:C.MAP-far,y:C.MAP-depth} : {x:depth,y:C.MAP-far};
  }
  for (let i=0;i<=24;i++) {
    const shift = (i%2 ? 1 : -1) * Math.ceil(i/2)*BUILD_TILE;
    for (const depth of [inset,maxInset*.45,maxInset*.8].map(y=>housingTile({x:0,y}).y)) {
      const sites = [];
      for (let side=0;side<4;side++) {
        let point;
        for (const normal of normalOffsets) {
          const inward=depth+normal*BUILD_TILE;
          if (inward<=0 || inward>maxInset) continue;
          for (const tangent of tangentOffsets) {
            if (Math.abs(tangent)>tolerance) continue;
            const tile=onSide(side,center+shift+tangent*BUILD_TILE,inward);
            if (!cityGroundWhy(tile) && cityEdgeRoute(tile)) {point=tile;break;}
          }
          if(point)break;
        }
        if (!point)break;
        sites.push({...point,side});
      }
      if (sites.length===4)return sites;
    }
  }
  return [0,1,2,3].map(side=>onSide(side,C.MAP/2+BUILD_TILE/2,BUILD_TILE/2)).filter(p=>!cityGroundWhy(p));
}

function cityFrontierWater(sites,random) {
  const rivers = [], offset = CITY_BALANCE.resources.frontierRiverOffset;
  for (const site of sites) {
    const side=site.side ?? 0, inland=[[0,1],[-1,0],[0,-1],[1,0]][side], tangent=[inland[1],-inland[0]];
    let bank;
    for (const delta of [0,300,-300,600,-600]) {
      const point = {x:site.x+inland[0]*(offset+delta),y:site.y+inland[1]*(offset+delta)};
      if (mapTile(point) && !inSolid(point.x,point.y,160)) {bank=point;break;}
    }
    if (!bank)continue;
    const phase=random()*Math.PI*2;
    const length=1600+Math.round(random()*800);
    function sample(step){
      const bend=Math.sin(step/410+phase)*130+Math.sin(step/880)*220+Math.abs(step)*.05;
      const p={x:bank.x+tangent[0]*step+inland[0]*bend,y:bank.y+tangent[1]*step+inland[1]*bend};
      return mapTile(p)&&!inSolid(p.x,p.y,30)?p:null;
    }
    const midpoint=sample(0);
    if(!midpoint)continue;
    const line=[midpoint];
    for(const direction of [-1,1])for(let step=50;step<=length;step+=50){
      const point=sample(step*direction);
      if(!point)break;
      if(direction<0)line.unshift(point);else line.push(point);
    }
    if(line.length<12)continue;
    line.w=.85;
    rivers.push(line);
  }
  applyCityRivers(rivers);
  return rivers;
}

function applyCityRivers(rivers) {
  for (const line of rivers) {
    line.w=.85;
    S.rivers.push(line);
    for(const p of line)S.land.wet[landCell(p.x,p.y)]=Math.max(1,S.land.wet[landCell(p.x,p.y)]);
  }
  S.cityRiverTiles=null;
  S.cityEdgePaths=null;
}

function seedCityResources(sites,random) {
  const balance=CITY_BALANCE.resources;
  const riverSamples=S.rivers.flat(), candidates=[];
  const distToWater=p=>riverSamples.reduce((distance,q)=>Math.min(distance,distSq(p,q)),Infinity);
  for(let y=360;y<C.MAP-320;y+=320)for(let x=360;x<C.MAP-320;x+=320){
    const p=housingTile({x:x+(random()-.5)*200,y:y+(random()-.5)*200});
    if(cityGroundWhy(p) || distSq(p,S.g)<700**2)continue;
    const slope=Math.hypot(landRaw(p.x+75,p.y)-landRaw(p.x-75,p.y),landRaw(p.x,p.y+75)-landRaw(p.x,p.y-75))/150;
    if(slope>.45)continue;
    const water=Math.sqrt(distToWater(p));
    const bank=Math.exp(-water/1700);
    const treeWeight=.8+bank*balance.timberRiverWeight+Math.min(1,slope*4)*balance.timberHillWeight;
    const dry=Math.min(1,water/1800), foothill=Math.max(0,1-Math.abs(.18-slope)/.18);
    const stoneWeight=.6+foothill*balance.quarryHillWeight+dry*balance.quarryDryWeight;
    candidates.push({...p,treeRank:-Math.log(Math.max(Number.EPSILON,random()))/treeWeight,
      stoneRank:-Math.log(Math.max(Number.EPSILON,random()))/stoneWeight,quarry:water>180&&slope<.33&&adjacentTiles(p).every(q=>!cityGroundWhy(q))});
  }
  function choose(pool,field,count,spacing,starterDistance){
    const ranked=pool.toSorted((a,b)=>a[field]-b[field]);
    const selected=[];
    const add=p=>p && !selected.some(q=>distSq(p,q)<spacing**2) && selected.push(p);
    for(const site of sites)add(ranked.find(p=>distSq(p,site)<starterDistance**2));
    for(const p of ranked){if(selected.length>=count)break;add(p);}
    return selected;
  }
  const forests=choose(candidates,'treeRank',balance.groveCount,balance.groveSpacing,balance.starterForestDistance);
  S.quarries=choose(candidates.filter(p=>p.quarry),'stoneRank',balance.quarryCount,balance.quarrySpacing,balance.starterStoneDistance)
    .map(p=>({x:p.x,y:p.y,r:44,town:0,seed:Math.floor(random()*1e6)}));
  S.trees=[];
  for(let i=0;i<forests.length;i++){
    const center=forests[i], quota=Math.floor(balance.treeCount*(i+1)/forests.length)-S.trees.length;
    const radius=balance.groveRadius[0]+random()*(balance.groveRadius[1]-balance.groveRadius[0]);
    for(let j=0,attempt=0;j<quota&&attempt<quota*12;attempt++){
      const angle=random()*Math.PI*2,distance=radius*Math.sqrt(random());
      const p={x:center.x+Math.cos(angle)*distance,y:center.y+Math.sin(angle)*distance};
      if(cityGroundWhy(housingTile(p))||S.quarries.some(q=>distSq(p,q)<175**2))continue;
      S.trees.push({...p,r:14+18*random()});j++;
    }
  }
}

function createCityLand() {
  const random=mulberry32((S.seed ^ 0x519f843d) >>> 0);
  const sites=citySpawnSites(random);
  S.city.spawnSites=sites;
  S.city.frontierRivers=cityFrontierWater(sites,random);
  seedCityResources(sites,random);
  return sites[Math.floor(random()*sites.length)] || housingTile(S.you);
}
