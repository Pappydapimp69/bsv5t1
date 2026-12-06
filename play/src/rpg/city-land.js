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
  return [0,1,2,3].map(side=>({...onSide(side,C.MAP/2+BUILD_TILE/2,BUILD_TILE/2),side})).filter(p=>!cityGroundWhy(p));
}

function cityRiverSamples(line) {
  const samples=line.length?[line[0]]:[];
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],steps=Math.max(1,Math.ceil(dist(a,b)/32));
    for(let j=1;j<=steps;j++)samples.push({x:a.x+(b.x-a.x)*j/steps,y:a.y+(b.y-a.y)*j/steps});
  }
  return samples;
}

function cityRiverNodes(lines) {
  const nodes=new Map();
  for(const line of lines)for(const p of cityRiverSamples(line))nodes.set(landCell(p.x,p.y),p);
  return nodes;
}

function cityRiverComponents(nodes) {
  const groups=[], seen=new Set(), n=LAND.N;
  for(const cell of nodes.keys()){
    if(seen.has(cell))continue;
    const group=[cell];seen.add(cell);
    for(const next of group){
      const i=next%n,j=Math.floor(next/n);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(i+dx<0||i+dx>=n||j+dy<0||j+dy>=n)continue;
        const q=next+dy*n+dx;
        if(!nodes.has(q)||seen.has(q))continue;
        seen.add(q);group.push(q);
      }
    }
    groups.push(group);
  }
  return groups;
}

function cityFrontierWater(sites,random) {
  const rivers=[], offset=CITY_BALANCE.resources.frontierRiverOffset, {N,CS}=LAND;
  const nodes=cityRiverNodes(S.rivers), groups=cityRiverComponents(nodes).sort((a,b)=>b.length-a.length);
  const joined=new Map((groups[0]||[]).map(k=>[k,nodes.get(k)]));
  const elevation=S.land.h, passable=new Uint8Array(N*N);
  const x=k=>k%N*CS, y=k=>Math.floor(k/N)*CS;
  const cost=(a,b,step)=>{
    passable[b] ||= inSolid(x(b),y(b),36)?2:1;
    if(passable[b]===2)return Infinity;
    return step*(1+.8*Math.max(0,elevation[b])/260)+Math.max(0,elevation[b]-elevation[a])*.045;
  };
  function record(path,source){
    const line=landLine(path), end=joined.get(path.at(-1));
    if(source)line[0]=source;
    if(end)line[line.length-1]=end;
    rivers.push(line);
    for(const [key,p] of cityRiverNodes([line]))joined.set(key,p);
  }
  for(const group of groups.slice(1)){
    const path=landSearch(N,cost,group,k=>joined.has(k));
    if(!path)continue;
    record(path,nodes.get(path[0]));
    for(const k of group)joined.set(k,nodes.get(k));
  }
  if(!joined.size){const p={x:C.MAP/2,y:C.MAP/2};joined.set(landCell(p.x,p.y),p);}
  for (const site of sites) {
    const side=site.side, inland=[[0,1],[-1,0],[0,-1],[1,0]][side];
    const tangent=[inland[1],-inland[0]], sign=random()<.5?-1:1;
    const depth=[site.y,C.MAP-site.x,C.MAP-site.y,site.x][side];
    for(const shift of [sign,-sign,1.5*sign,-1.5*sign]){
      const lateral=(offset+random()*180)*shift;
      const sx=site.x-inland[0]*depth+tangent[0]*lateral;
      const sy=site.y-inland[1]*depth+tangent[1]*lateral;
      const bx=sx+inland[0]*(depth+650), by=sy+inland[1]*(depth+650);
      if(sx<0||sy<0||sx>C.MAP||sy>C.MAP||!mapTile({x:bx,y:by})||inSolid(bx,by,36))continue;
      const edge=landCell(sx,sy), bank=landCell(bx,by);
      const outer=landSearch(N,(a,b,step)=>joined.has(b)?Infinity:cost(a,b,step),[edge],k=>k===bank);
      if(!outer)continue;
      const used=new Set(outer.slice(0,-1));
      const inner=landSearch(N,(a,b,step)=>used.has(b)?Infinity:cost(a,b,step),[bank],k=>joined.has(k));
      if(!inner)continue;
      record(outer.concat(inner.slice(1)));
      break;
    }
  }
  applyCityRivers(rivers);
  return rivers;
}

function applyCityRivers(rivers) {
  for (const line of rivers) {
    line.w=.85;
    S.rivers.push(line);
    for(const p of S.city.connectedRivers?cityRiverSamples(line):line){const cell=landCell(p.x,p.y);S.land.wet[cell]=Math.max(1,S.land.wet[cell]);}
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
  S.city.connectedRivers=true;
  S.city.frontierRivers=cityFrontierWater(sites,random);
  seedCityResources(sites,random);
  return sites[Math.floor(random()*sites.length)] || housingTile(S.you);
}
