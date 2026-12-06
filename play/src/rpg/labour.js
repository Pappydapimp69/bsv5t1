'use strict';
// Colossus · src/rpg/labour.js · the people of a town as workers with a home: who works where, the commute, trips home,
// the overseer; demolishing buildings and rehousing the homeless; buying materials; the range rings shown while building
// Classic script: shares one global scope with the other src files, loaded in the order index.html lists them.
// Owner (2026-11-28, binding; see RULES.md): workers come from houses within 3000 paces; within 1000 there is no penalty,
// beyond it the worker walks in before starting and walks home and back every few minutes, absent all the while. Every
// workplace gets a first worker before any gets a second, in priority order; a worker moves to a closer job of equal or
// higher priority. A building shows only the workers present. Demolishing returns nothing; a house's people become
// homeless and take free places in other houses, else leave.

C.HIRE_R=3000;C.NEAR_R=1000;C.HOME_EVERY=180;C.SWITCH_EVERY=10;C.OVERSEE_R=130;C.DEMO_R=130;
C.BUY={wood:25,stone:30};C.BUY_N=50;C.BUY_RISE=1.2;

// ---- people: one per resident of a house, and the hall's own; each has a home and perhaps a job
const homePos=(p,t)=>p.home&&S.builds.includes(p.home)?p.home:t;
const commute=(p,b,t)=>Math.hypot(homePos(p,t).x-b.x,homePos(p,t).y-b.y);
const prioOf=(t,k)=>{const o=t.pri?[t.pri,...C.LABOUR_ORDER.filter(x=>x!==t.pri)]:C.LABOUR_ORDER;return o.indexOf(k)};
function peopleOf(t){return(S.people||[]).filter(p=>p.tid===t.id)}
function syncPeople(t){const P=S.people=S.people||[],mine=peopleOf(t),want=new Map([[null,t.hall||0]]);for(const b of housesOf(t)){houseInit(b);want.set(b,b.occ)}
  const have=new Map();for(const p of mine){const k=p.home&&want.has(p.home)?p.home:p.home?'gone':null;if(!have.has(k))have.set(k,[]);have.get(k).push(p)}
  for(const p of have.get('gone')||[])dropPerson(p);
  for(const[k,n]of want){const list=have.get(k)||[];
    // fewer residents than people: those without work go first, then the longest commutes
    if(list.length>n)list.sort((a,b)=>(!!a.job-!!b.job)||(b.job?commute(b,b.job,t):0)-(a.job?commute(a,a.job,t):0)).slice(0,list.length-n).forEach(dropPerson);
    for(let i=list.length;i<n;i++)P.push({id:S.nextId++,tid:t.id,town:t.i,home:k,job:null,st:'idle'})}}
function dropPerson(p){quit(p);const P=S.people;const i=P.indexOf(p);if(i>=0)P.splice(i,1)}
function quit(p){if(p.w){const ws=S.walkers||[],i=ws.indexOf(p.w);if(i>=0)ws.splice(i,1);p.w=null}p.job=null;p.st='idle'}
function hire(p,b,t){quit(p);p.job=b;const d=commute(p,b,t);p.next=S.t+C.HOME_EVERY*(.6+.8*rnd());
  if(d<=C.NEAR_R){p.st='work';return}p.st='to';p.w=newWalker(t,'commute',homePos(p,t),b,{person:p,src:b,leg:'in'})}
// a commuter reaches work or home
function commuteArrive(w){const p=w.person;p.w=null;if(!p.job||!S.builds.includes(p.job)){p.st='idle';return true}const t=S.towns[p.tid];
  if(w.leg==='home'){p.st='back';p.w=newWalker(t,'commute',homePos(p,t),p.job,{person:p,src:p.job,leg:'in',wait:2});return true}
  p.st='work';p.next=S.t+C.HOME_EVERY*(.8+.4*rnd());return true}
// every 2 s: hire in rounds (each workplace one worker before any gets two, in priority order), keep who is placed
function allocate(t){syncPeople(t);t.pop=popOf(t);const P=peopleOf(t),nh=b=>P.reduce((m,p)=>Math.min(m,commute(p,b,t)),1e9);
  // priority first; among equals the one nearest the homes first, so a new building closer to the houses draws workers to it
  const ws=workplaces(t).filter(b=>!b.fire).map(b=>[b,nh(b)]).sort((a,c)=>prioOf(t,a[0].k)-prioOf(t,c[0].k)||a[1]-c[1]).map(e=>e[0]);
  for(const p of P)if(p.job&&(!ws.includes(p.job)||commute(p,p.job,t)>C.HIRE_R))quit(p);
  const reach=new Map(ws.map(b=>[b,P.some(p=>commute(p,b,t)<=C.HIRE_R)])),T=new Map(ws.map(b=>[b,0]));let left=P.length;
  for(let r=0;r<12&&left>0;r++)for(const b of ws){if(left<=0)break;if(reach.get(b)&&T.get(b)<C.JOBS[b.k]){T.set(b,T.get(b)+1);left--}}
  const crew=b=>P.filter(p=>p.job===b);
  for(const b of ws){const c=crew(b),n=T.get(b);if(c.length>n)c.sort((x,y)=>commute(y,b,t)-commute(x,b,t)).slice(0,c.length-n).forEach(quit)}
  for(const b of ws){let c=crew(b).length;while(c<T.get(b)){const free=P.filter(p=>!p.job&&commute(p,b,t)<=C.HIRE_R).sort((x,y)=>commute(x,b,t)-commute(y,b,t))[0];if(!free)break;hire(free,b,t);c++}}
  // a worker moves to a closer job of equal or higher priority: within 1000 where it was beyond, or a third shorter
  if(Math.floor(S.t/C.SWITCH_EVERY)!==Math.floor((S.t-2)/C.SWITCH_EVERY)){const better=(dNew,dOld)=>dNew<=C.NEAR_R&&dOld>C.NEAR_R||dNew<=dOld*2/3;
    for(const b of ws){const c=crew(b);if(!c.length)continue;const far=c.sort((x,y)=>commute(y,b,t)-commute(x,b,t))[0],dFar=commute(far,b,t);
      // candidates: someone without work, or working at a job of equal or lower priority (b is equal or higher for them)
      const cand=P.filter(p=>p!==far&&(!p.job||p.job!==b&&prioOf(t,b.k)<=prioOf(t,p.job.k))&&commute(p,b,t)<=C.HIRE_R&&better(commute(p,b,t),dFar)).sort((x,y)=>commute(x,b,t)-commute(y,b,t))[0];
      if(!cand)continue;const old=cand.job;
      // the one displaced takes the candidate's old place, if it can reach it; a same-kind swap must not just move the long walk
      if(old&&(commute(far,old,t)>C.HIRE_R||old.k===b.k&&commute(far,old,t)>commute(cand,old,t)*1.5))continue;quit(far);quit(cand);if(old)hire(far,old,t);hire(cand,b,t)}}
  let jobs=0,emp=0;for(const b of ws){jobs+=C.JOBS[b.k];b.staff=crew(b).length;emp+=b.staff;b.far=(b.staff?crew(b).every(p=>commute(p,b,t)>C.NEAR_R):P.length&&P.every(p=>commute(p,b,t)>C.NEAR_R))}
  t.jobs=jobs;t.employed=emp;t.idle=P.filter(p=>!p.job).length;countPresent()}
function countPresent(){for(const b of S.builds)if(C.JOBS[b.k]&&b.staff!=null)b.present=0;for(const p of S.people||[])if(p.job&&p.st==='work')p.job.present=(p.job.present||0)+1}
// every second: the far commuters take their trip home now and then
function stepPeople(){for(const p of S.people||[]){if(p.st!=='work'||!p.job||S.t<(p.next||0))continue;const t=S.towns[p.tid];if(!t||!t.alive)continue;
    if(commute(p,p.job,t)<=C.NEAR_R){p.next=S.t+C.HOME_EVERY;continue}p.st='away';p.w=newWalker(t,'commute',p.job,homePos(p,t),{person:p,src:p.job,leg:'home'})}countPresent()}
// the overseer: you, standing at one of your staffed workplaces, make it work half again as well
function overseen(b){const h=S.you;return!!(h&&S.role==='human'&&!h.dead&&h.mode==='ground'&&h.town===b.town&&C.JOBS[b.k]&&(crewOf(b)??1)>0&&Math.hypot(h.x-b.x,h.y-b.y)<C.OVERSEE_R)}

// ---- the homeless: a house's people look for free places in their own town's houses (same settlement first), else leave
function rehouse(b,n){const t=settleOf(b)||nearestOwn(b.town,b.x,b.y);let moved=0,left=0;
  for(let k=0;k<n;k++){const hs=S.builds.filter(o=>o!==b&&o.k==='house'&&o.hp!==0&&o.town===b.town&&(houseInit(o),o.occ+o.inc<occCap(o)))
      .sort((x,y)=>((x.settlementId!==b.settlementId)-(y.settlementId!==b.settlementId))||dist(x,b)-dist(y,b));const to=hs[0],tt=to&&(settleOf(to)||t);
    if(to&&tt){to.inc++;newWalker(tt,'settler',b,to,{house:to,homeless:1});moved++}else if(t){const a=rnd()*6.283;newWalker(t,'leaver',b,{x:t.x+Math.cos(a)*1100,y:t.y+Math.sin(a)*1100});left++}}
  return{moved,left}}
function freePlacesFor(b){return S.builds.filter(o=>o!==b&&o.k==='house'&&o.hp!==0&&o.town===b.town).reduce((n,o)=>(houseInit(o),n+Math.max(0,occCap(o)-o.occ-o.inc)),0)}

// ---- demolish: one of your buildings on the ground; nothing comes back; what it held is lost; a house's people are homeless
function demolishTarget(h){let best=null,bd=C.DEMO_R;for(const b of S.builds){if(b.town!==h.town||b.hp===0||!(b.k==='house'||CIVIC[b.k]||b.k==='tower'||b.k==='barracks'))continue;const d=Math.hypot(b.x-h.x,b.y-h.y);if(d<bd){bd=d;best=b}}return best}
function demolish(b){if(!S.builds.includes(b))return null;let r=null;if(b.k==='house'){houseInit(b);r=rehouse(b,b.occ);b.occ=0}
  b.store=0;b.grow=0;b.harvT=null;destroyBuild(b);const t=settleOf(b)||nearestOwn(b.town,b.x,b.y);if(t)t.food=Math.min(t.food,foodCap(t));
  S.demolished=(S.demolished||0)+1;return r||{moved:0,left:0}}
let demoArm=null;
function demolishItem(h){const b=demolishTarget(h);if(!b)return[];const name=bName(b).toLowerCase(),now=performance.now(),armed=demoArm&&demoArm.b===b&&now-demoArm.at<4000;
  let sub='Nothing comes back'+(b.k==='market'&&b.store?'; its '+Math.floor(b.store)+' food is lost':'')+(b.k==='granary'?'; food beyond the store that is left is lost':'');
  if(b.k==='house'){houseInit(b);const free=freePlacesFor(b),n=b.occ;sub=n?n+' people lose their home; '+Math.min(free,n)+' find a place elsewhere'+(n>free?', '+(n-free)+' leave':''):'Nobody lives here'}
  return[{label:armed?'Press again to demolish the '+name:'Demolish this '+name,sub,cls:'danger',act:()=>{const now2=performance.now();
    if(armed&&now2-demoArm.at>=400){demoArm=null;const r=demolish(b);closeMenu();toast('The '+name+' is demolished'+(r&&(r.moved||r.left)?': '+r.moved+' moved to other houses, '+r.left+' left town':'')+'.');sfx('thud')}
    else{demoArm={b,at:now2};openBuild()}}}]}

// ---- buying materials: at your staffed bazaar the price rises with each purchase and eases back; the merchant charges more
function buyItems(h,t,reopen){if(!civicOn(t,'market'))return[];const K=t.buyK=t.buyK||{wood:1,stone:1};
  return['wood','stone'].map(k=>{const g=Math.round(C.BUY[k]*K[k]);return{label:'Buy '+C.BUY_N+' '+k+' – '+g+' gold',sub:'The price rises with each purchase and eases back',why:h.gold<g?'Need '+(g-h.gold)+' more gold':null,act:()=>{h.gold-=g;giveStock(t,k,C.BUY_N);K[k]*=C.BUY_RISE;sfx('coin');reopen()}}})}
function easePrices(){for(const t of aliveTowns())if(t.buyK)for(const k in t.buyK)t.buyK[k]=1+(t.buyK[k]-1)*.9}
// what the town is short of: tasks and camp stockpiles lean to it
const scarcer=t=>t&&stockOf(t,'stone')*1.3<stockOf(t,'wood')?'stone':'wood';

// ---- range rings while building (the Build menu open, ten seconds after, or toggled with V or from the pause menu)
let ringsUntil=0,ringsOn=false;
function ringsShown(){return ringsOn||performance.now()<ringsUntil||menu&&menu.title==='Build here'}
// a ring on the ground that draws the stretches in view (the stock ring helper draws nothing if any point is behind you)
function rangeRing(x,y,r,col,w,P){P=P||(typeof p3==='function'?p3:null);if(!P||!ctx)return;ctx.strokeStyle=col;ctx.lineWidth=(w||2)*UI;ctx.beginPath();let on=false;
  for(let i=0;i<=72;i++){const a=i/72*Math.PI*2,q=P(x+Math.cos(a)*r,y+Math.sin(a)*r,4);if(!q){on=false;continue}if(on)ctx.lineTo(q.x,q.y);else{ctx.moveTo(q.x,q.y);on=true}}ctx.stroke()}
function econRings(){const h=S&&S.you;if(!h||S.role!=='human'||h.mode!=='ground'||!ringsShown())return;if(menu&&menu.title==='Build here')ringsUntil=performance.now()+1e4;
  const near=S.builds.filter(b=>b.town===h.town&&b.hp!==0&&Math.hypot(b.x-h.x,b.y-h.y)<3200);
  near.filter(b=>b.k==='house').sort((a,b)=>dist(a,h)-dist(b,h)).slice(0,20).forEach(b=>rangeRing(b.x,b.y,C.NEAR_R,'rgba(235,235,225,.22)',1));
  for(const b of near)if(b.k==='well')rangeRing(b.x,b.y,C.WELL_R,'rgba(110,170,235,.8)',2.5);else if(b.k==='market')rangeRing(b.x,b.y,C.BAZAAR_R,'rgba(235,180,70,.8)',2.5);else if(b.k==='taxoffice')rangeRing(b.x,b.y,C.TAX_R,'rgba(192,143,230,.85)',2.5)}
// what the Build menu says about the spot you stand on
function spotNotes(h){const own=S.builds.filter(b=>b.town===h.town&&b.hp!==0),d=k=>own.filter(b=>b.k===k).reduce((m,b)=>Math.min(m,Math.hypot(b.x-h.x,b.y-h.y)),1e9);
  const water=d('well')<=C.WELL_R,food=d('market')<=C.BAZAAR_R,home=Math.min(d('house'),(t=>t?dist(t,h):1e9)(nearestOwn(h.town,h.x,h.y)));
  return{house:(water?'water ✓':'no well reaches here')+', '+(food?'food ✓':'no bazaar reaches here'),work:home>C.HIRE_R?'no homes within '+C.HIRE_R+' paces: nobody would work here':'nearest home '+Math.round(home)+' paces'+(home>C.NEAR_R?': far from homes, workers commute':' (no commute penalty)')}}
function payMat(h,q){if(!q||!q.mat)return;const t=firstTown(h.town)||nearestOwn(h.town,h.x,h.y);if(t){giveStock(t,q.mat.k,q.mat.n);if(h.you)toast('+'+q.mat.n+' '+q.mat.k+' to '+t.name+'\u2019s stockpile.')}}
// ---- placing a building (owner, 2026-12-01): choose it in the Build menu, walk (or pan the town view) with its ghost, and press
// X again to build there; B cancels. Inside your settlement's limits a coloured overlay shows where it can go (green) and
// where not (red), and the ghost shows its reach (a well's or bazaar's service ring, a workplace's 1000 paces to homes).
// a reason that holds wherever you stand (gold, materials, a build under way), as opposed to one about the spot;
// matched on the message's start, since spot reasons can name materials too ("beside a stone outcrop")
const whyNotSpot=w=>!!w&&/^(Need \d+ more |Finish your current build|Only town heroes)/.test(w);
const housingTile=p=>({x:(Math.floor(p.x/BUILD_TILE)+.5)*BUILD_TILE,y:(Math.floor(p.y/BUILD_TILE)+.5)*BUILD_TILE});
const streetKey=p=>p.x+','+p.y;
function hallStreet(t){
  const tiles=adjacentTiles(housingTile(t));
  return tiles.find(p=>!streetGroundWhy(p))||tiles[0]
}
function townStreets(t){if(!t.streets){const p=hallStreet(t);t.streets=new Map([[streetKey(p),p]])}return t.streets}
const STREET_SIDES=[[0,-1],[1,0],[0,1],[-1,0]];
const adjacentTiles=p=>STREET_SIDES.map(([x,y])=>({x:p.x+x*BUILD_TILE,y:p.y+y*BUILD_TILE}));
function footprintTiles(k,p){
  const {left,right,top,bottom}=buildBounds(k,p),tiles=[];
  for(let x=left+40;x<right;x+=BUILD_TILE)for(let y=top+40;y<bottom;y+=BUILD_TILE)tiles.push({x,y});
  return tiles
}
function streetNetwork(i){
  const towns=aliveTowns().filter(t=>t.i===i),signature=(S.streetRevision||0)+':'+towns.map(t=>t.id).join(',');
  S.streetNetworks??=[];
  if(S.streetNetworks[i]?.signature===signature)return S.streetNetworks[i];
  const tiles=new Map(towns.flatMap(t=>[...townStreets(t)])),groups=new Map();
  for(const [key,tile] of tiles){
    if(groups.has(key))continue;
    const queue=[tile];groups.set(key,key);
    for(const p of queue)for(const q of adjacentTiles(p)){
      const k=streetKey(q);
      if(tiles.has(k)&&!groups.has(k)){groups.set(k,key);queue.push(tiles.get(k))}
    }
  }
  return S.streetNetworks[i]={signature,tiles,groups}
}
function streetEntries(i,p){
  const {tiles}=streetNetwork(i),q=housingTile(p);
  if(S.city&&p.k==='cityhall'){const approach=tiles.get(streetKey(cityHallApproach(p)));return approach?[approach]:[]}
  const adjacent=p.k?footprintTiles(p.k,p.size||p.footprint?p:buildSite(p.k,p)).flatMap(adjacentTiles):[q,...adjacentTiles(q)];
  return [...new Set(adjacent.map(a=>tiles.get(streetKey(a))).filter(Boolean))]
}
function streetAccess(t,p){return !!t&&streetEntries(t.i,p).length>0}
function shareStreets(i,a,b){
  const {groups}=streetNetwork(i),from=new Set(streetEntries(i,a).map(p=>groups.get(streetKey(p))));
  return streetEntries(i,b).some(p=>from.has(groups.get(streetKey(p))))
}
function streetRoute(t,from,to){
  const net=streetNetwork(t.i),ends=new Set(streetEntries(t.i,to)),groups=new Set([...ends].map(p=>net.groups.get(streetKey(p))));
  const queue=streetEntries(t.i,from).filter(p=>groups.has(net.groups.get(streetKey(p)))),prev=new Map(queue.map(p=>[p,null]));
  for(const p of queue){
    if(ends.has(p)){const route=[];for(let q=p;q;q=prev.get(q))route.push(q);return route.reverse()}
    for(const q of adjacentTiles(p)){const next=net.tiles.get(streetKey(q));if(next&&!prev.has(next)){prev.set(next,p);queue.push(next)}}
  }
  return[]
}
const roadAt=p=>[0,1,2].some(i=>streetNetwork(i).tiles.has(streetKey(p)));
const canalAt=p=>S.canals?.get(streetKey(p));
const mapTile=p=>p.x>0&&p.y>0&&p.x<C.MAP&&p.y<C.MAP;
function streetGroundWhy(p){
  if(!mapTile(p)||inSolid(p.x,p.y,28)||S.land?.wet[landCell(p.x,p.y)]===2||S.prints.some(q=>dist(q,p)<C.FOOT_R*1.2))return'This tile needs open ground';
  return null
}
function tileStructureWhy(p){
  if(aliveTowns().some(t=>streetKey(housingTile(t))===streetKey(p))||
    S.builds.some(b=>b.hp!==0&&buildOverlap('house',p,b))||
    S.humans.some(h=>[h.order,h.job?.kind==='ground'?h.job:null].some(b=>b&&buildOverlap('house',p,b))))return'This tile is occupied by a building';
  if(aliveTowns().some(t=>t.housing?.some(q=>streetKey(q)===streetKey(p))))return'This tile is reserved for housing';
  return null
}
function buildTileWhy(h,k){
  for(const p of footprintTiles(k,h)){
    if(!mapTile(p))return'The entire building must fit inside the map';
    if(roadAt(p))return'This building overlaps a road';
    if(naturalRiverNear(p.x,p.y,28))return'This building overlaps a river';
    if(canalAt(p))return'This building overlaps a canal';
    if(aliveTowns().some(t=>streetKey(housingTile(t))===streetKey(p)))return'This building overlaps a Town Hall tile';
  }
  return null
}
function streetWhy(h,t,p){
  if(!t||!inTerritory(h.town,p.x,p.y))return'Roads must stay inside your territory';
  if(canalAt(p))return'This tile is a canal';
  if(streetNetwork(h.town).tiles.has(streetKey(p)))return null;
  if(roadAt(p))return'This tile is another faction’s road';
  return streetGroundWhy(p)||tileStructureWhy(p)
}
function streetTiles(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,alongX=Math.abs(dx)>=Math.abs(dy),step=Math.round((alongX?dx:dy)/BUILD_TILE),tiles=[];
  for(let i=0;i<=Math.abs(step);i++)tiles.push({x:a.x+(alongX?i*Math.sign(step)*BUILD_TILE:0),y:a.y+(alongX?0:i*Math.sign(step)*BUILD_TILE)});
  return tiles
}
function addStreets(t,tiles,drawLine=true){
  const roads=townStreets(t);
  for(const p of tiles){roads.set(streetKey(p),p);if(S.land)S.land.road[landCell(p.x,p.y)]=1}
  S.streetRevision=(S.streetRevision||0)+1;
  if(drawLine&&!S.city&&tiles.length>1){tiles.w=.68;S.roads.push(tiles)}
  if(!S.city)groundSeed=-1
}
// Rival towns extend their streets to new buildings. Player settlements use the build tool.
function connectRivalBuilding(t,b){
  if(!t||S.you?.town===t.i||streetAccess(t,b))return;
  const network=streetNetwork(t.i).tiles,starts=[...new Map(footprintTiles(b.k,b).flatMap(adjacentTiles).map(p=>[streetKey(p),p])).values()]
    .filter(p=>!streetWhy({town:t.i},t,p));
  const queue=[...starts],previous=new Map(starts.map(p=>[streetKey(p),null]));
  for(const p of queue){
    if(network.has(streetKey(p))){
      const tiles=[];for(let q=p;q;q=previous.get(streetKey(q)))tiles.push(q);
      if(tiles.length>1)addStreets(t,tiles);return
    }
    for(const q of adjacentTiles(p)){
      const key=streetKey(q);
      if(previous.has(key)||distSq(b,q)>1400**2||streetWhy({town:t.i},t,q))continue;
      previous.set(key,p);queue.push(q)
    }
  }
}
function confirmStreet(h,p){
  const t=nearestOwn(h.town,p.x,p.y);
  if(!h.zoneStart){const why=streetWhy(h,t,p);if(why){sayTo(h,why);return true}h.zoneStart=p;return true}
  const tiles=streetTiles(h.zoneStart,p),bad=tiles.map(q=>streetWhy(h,t,q)).find(Boolean);
  if(bad){sayTo(h,bad);return true}
  addStreets(t,tiles);cancelPlacing(h,true);toast(tiles.length+' road tiles placed.');return true
}
const CANAL_COST={food:5,stone:5,wood:5},CANAL_GOLD=10;
function canalWhy(h,p,start=false){
  if(!inTerritory(h.town,p.x,p.y))return'Canals must stay inside your territory';
  if(roadAt(p))return'This tile is a road';
  if(canalAt(p)||naturalRiverNear(p.x,p.y,32))return'This tile already carries water';
  const why=streetGroundWhy(p)||tileStructureWhy(p);
  if(why)return why;
  if(start&&![p,...adjacentTiles(p)].some(q=>inTerritory(h.town,q.x,q.y)&&(canalAt(q)?.town===h.town||naturalRiverNear(q.x,q.y,48))))
    return'Start beside a river or connected canal in your territory';
  return null
}
function confirmCanal(h,p){
  if(!h.zoneStart){const why=canalWhy(h,p,true);if(why){sayTo(h,why);return true}h.zoneStart=p;return true}
  const tiles=streetTiles(h.zoneStart,p),bad=tiles.map((q,i)=>canalWhy(h,q,i===0)).find(Boolean);
  if(bad){sayTo(h,bad);return true}
  if(h.order){sayTo(h,'Finish your current building order first');return true}
  h.canalPlan={tiles};cancelPlacing(h,true);leaveTownView();toast('Hold Dig canal to walk the route and dig.');return true
}
function stepCanalPlan(h,dt){
  const plan=h?.canalPlan;
  if(!plan||h.dead||h.mode!=='ground'||h.job||h.placing||townView||sceneLocked())return;
  if(!aHeld()&&!plan.tap){if(plan.walking){h.tx=h.ty=null;plan.walking=false}return}
  const p=plan.tiles[0];
  if(distSq(h,p)>28**2){h.tx=p.x;h.ty=p.y;plan.walking=true;return}
  if((plan.dig=(plan.dig||0)+dt)<.25)return;
  const t=nearestOwn(h.town,p.x,p.y),why=canalWhy(h,p,true);
  if(why||!t){h.canalPlan=null;h.tx=h.ty=null;sayTo(h,why||'No settlement can supply this canal');return}
  const lacking=Object.entries(CANAL_COST).find(([k,n])=>stockOf(t,k)<n);
  if(buildGold(h,t)<CANAL_GOLD||lacking){
    if(!plan.warned)toast(lacking?'Waiting for '+lacking[0]+' at '+t.name:'Need 10 gold to dig this tile');
    plan.warned=true;plan.tap=false;return
  }
  const fromHero=Math.min(h.gold,CANAL_GOLD);
  h.gold-=fromHero;t.gold-=CANAL_GOLD-fromHero;
  for(const [k,n] of Object.entries(CANAL_COST))spendStock(t,k,n);
  (S.canals??=new Map()).set(streetKey(p),{...p,town:h.town});
  plan.tiles.shift();plan.tap=plan.walking=plan.warned=false;plan.dig=0;h.tx=h.ty=null;
  sfx('build',true);
  if(!plan.tiles.length){h.canalPlan=null;groundSeed=-1;toast('Canal complete. Build farms along its banks.')}
}
function placeSpot(h,k=h.placing){const p=S.city?(k==='royalroad'?S.city.donkey:cityFocusTile()):(townView||h);return ['road','royalroad','canal','house'].includes(k)?housingTile(p):buildSite(k,p)}
function canBuildAt(h,k,x,y,planOnly=false){const hx=h.x,hy=h.y;h.x=x;h.y=y;try{return canBuild(h,k,undefined,planOnly)}finally{h.x=hx;h.y=hy}}
function startPlacing(h,k){
  if(!h||h.dead||h.mode!=='ground')return;
  h.placing=k;h.zoneStart=null;h.roadFlip=false;placeGrid=null;closeMenu();ringsUntil=performance.now()+1e4;
  if(!townView){toggleTownView();if(townView){townView.x=h.x;townView.y=h.y}}
}
function cancelPlacing(h,quiet){
  if(!h||!h.placing)return;
  h.placing=null;h.zoneStart=null;placeGrid=null;
  if(!quiet){if(!S.city)leaveTownView();toast('Building cancelled.')}
}
function housingTiles(a,b){const tiles=[];for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x+=BUILD_TILE)
  for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y+=BUILD_TILE)tiles.push({x,y});return tiles}
function housingWhy(h,p){
  const t=nearestOwn(h.town,p.x,p.y);
  if(!t||!streetEntries(t.i,{...p,k:'house'}).length)return'Housing needs a road along an edge';
  return canBuildAt(h,'house',p.x,p.y,true)
}
function housingPrice(t,count){
  const existing=housesOf(t).length+(t.housing?.length||0);
  let total=0;for(let i=0;i<count;i++)total+=5+Math.floor((existing+i)/5);
  return{food:total,stone:total}
}
function housingSelection(h,p){
  const start=h.zoneStart||p,t=nearestOwn(h.town,start.x,start.y);
  const tiles=housingTiles(start,p).filter(q=>nearestOwn(h.town,q.x,q.y)===t&&!housingWhy(h,q));
  return {t,tiles,cost:t?housingPrice(t,tiles.length):null}
}
function confirmHousing(h,p){
  if(!h.zoneStart){const why=housingWhy(h,p);if(why){sayTo(h,why);return true}h.zoneStart=p;return true}
  const {t,tiles,cost}=housingSelection(h,p);
  if(!tiles.length){sayTo(h,'No open housing tiles in that zone');return true}
  const why=sharedCostWhy(t,cost);
  if(why){sayTo(h,why);return true}
  const supply=reserveMaterials(t,cost);
  (t.housing??=[]).push(...tiles.map(q=>({...q,owner:h.id,supply})));
  cancelPlacing(h,true);
  toast(tiles.length+' housing plots paid for. '+(supply.incoming?'Supplies are on the way.':'Migrants will build the homes.'));
  return true
}
function confirmPlacing(h){
  const k=h.placing;if(!k)return false;if(S.city)return cityConfirmPlacement(h);const p=placeSpot(h);
  if(k==='house')return confirmHousing(h,p);
  if(k==='road')return confirmStreet(h,p);
  if(k==='canal')return confirmCanal(h,p);
  if(h.order){sayTo(h,'Finish your current building order first');return true}
  const why=canBuildAt(h,k,p.x,p.y);if(why){sayTo(h,why);sfx('warn',true);return true}
  if(build(h,k))cancelPlacing(h,true);
  return true
}
const placeReach=k=>k==='well'?C.WELL_R:k==='market'?C.BAZAAR_R:k==='taxoffice'?C.TAX_R:C.JOBS[k]?C.NEAR_R:0;
// Refresh a bounded patch around the cursor as the overview moves.
let placeGrid=null;
function placeCells(h,k){
  const p=placeSpot(h),stride=BUILD_TILE*4,cx=Math.floor(p.x/stride)*stride,cy=Math.floor(p.y/stride)*stride;
  if(!placeGrid||placeGrid.k!==k||placeGrid.cx!==cx||placeGrid.cy!==cy){
    const cells=[],radius=BUILD_TILE*12;
    for(let x=cx-radius+40;x<=cx+radius;x+=BUILD_TILE)for(let y=cy-radius+40;y<=cy+radius;y+=BUILD_TILE)
      if(mapTile({x,y}))cells.push({x,y,ok:null});
    placeGrid={k,cx,cy,cells,i:0};
  }
  const G=placeGrid;
  for(let n=0;n<Math.min(60,G.cells.length);n++){
    const q=G.cells[G.i],why=k==='house'?housingWhy(h,q):canBuildAt(h,k,q.x,q.y,true);
    q.ok=!why;G.i=(G.i+1)%G.cells.length;
  }
  return G.cells.filter(q=>q.ok!=null)
}
function drawPlacementTile(p3,p,fill,stroke,width=1){
  const {left,right,top,bottom}=buildBounds('house',p),a=p3(left,top,4),b=p3(right,top,4),c=p3(right,bottom,4),d=p3(left,bottom,4);
  if(!a||!b||!c||!d)return;
  ctx.fillStyle=fill;ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();ctx.stroke()
}
function drawFootprint(p3,k,p,fill,stroke){const {left,right,top,bottom}=buildBounds(k,p),half=BUILD_TILE/2;
  for(let x=left+half;x<right;x+=BUILD_TILE)for(let y=top+half;y<bottom;y+=BUILD_TILE)drawPlacementTile(p3,{x,y},fill,stroke,2)
}
function drawServiceCoverage(p3,h,service){
  const providers=serviceProviders(h.town,service),styles={
    ready:['rgba(92,222,147,.35)','#9af2bb','✓'],
    waiting:['rgba(241,175,63,.42)','#ffd58b','!'],
    blocked:['rgba(235,83,78,.45)','#ffada8','×']
  };
  for(const b of S.builds){
    if(b.k!=='house'||b.hp===0||b.town!==h.town||!b.occ||distSq(b,townView)>3300**2)continue;
    const point=p3(b.x,b.y,80);if(!point)continue;
    const [fill,stroke,mark]=styles[houseService(b,service,providers).status];
    drawPlacementTile(p3,b,fill,stroke,2);lbl(mark,point.x,point.y,16,stroke)
  }
}
function drawHousingReservation(project,p,overview){
  const point=project(p.x,p.y,overview?8:38);
  if(!point)return;
  const waiting=p.supply?.incoming>0,ink=waiting?'#f3b85e':'#fff0c7';
  const size=clamp((point.s||.25)*52,11*UI,19*UI),x=point.x,y=point.y;
  if(overview)drawPlacementTile(project,p,'rgba(247,199,104,.25)','rgba(255,222,152,.78)');
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.beginPath();ctx.arc(0,0,.71,0,Math.PI*2);ctx.fillStyle='#292416';ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=.1;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-.43,-.05);ctx.lineTo(0,-.44);ctx.lineTo(.43,-.05);
  ctx.moveTo(-.3,-.13);ctx.lineTo(-.3,.34);ctx.lineTo(.3,.34);ctx.lineTo(.3,-.13);
  ctx.moveTo(-.08,.34);ctx.lineTo(-.08,.1);ctx.lineTo(.08,.1);ctx.lineTo(.08,.34);
  ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();ctx.restore()
}
function placeOverlay(p3){const h=S&&S.you;if(!h||S.role!=='human'||h.mode!=='ground'||typeof p3!=='function'||!ctx)return;
  if(S.city){cityPlaceOverlay(p3);return}
  for(const p of S.canals?.values()||[])if(distSq(p,S.cam)<3000**2)drawPlacementTile(p3,p,'rgba(61,123,160,.84)','#75bdd7');
  for(const p of h.canalPlan?.tiles||[])if(distSq(p,S.cam)<3000**2)drawPlacementTile(p3,p,'rgba(85,181,235,.22)','#89d0ee');
  if(!FILM)for(const t of aliveTowns().filter(t=>t.i===h.town))for(const p of t.housing||[])
    if(distSq(p,townView||S.cam)<(townView?2600:1500)**2)drawHousingReservation(p3,p,!!townView);
  if(townView){
    for(const t of aliveTowns().filter(t=>t.i===h.town))for(const p of townStreets(t).values())
      if(distSq(p,townView)<2600**2)drawPlacementTile(p3,p,'rgba(180,151,108,.55)','rgba(223,190,140,.72)');
    if(townView.service&&!h.placing)drawServiceCoverage(p3,h,townView.service);
    const pending=h.order||(h.job?.kind==='ground'?h.job:null);
    if(pending){
      drawFootprint(p3,pending.k,pending,'rgba(250,206,110,.3)','rgba(255,222,152,.95)');
      const q=p3(pending.x,pending.y,55),status=supplyText(pending.supply);if(q&&status)lbl(status,q.x,q.y,14,'#ffe09a')
    }
    for(const t of aliveTowns().filter(t=>t.i===h.town)){
      const waiting=t.housing?.find(p=>p.supply.incoming&&distSq(p,townView)<1800**2);
      const q=waiting&&p3(waiting.x,waiting.y,55);if(q)lbl(supplyText(waiting.supply),q.x,q.y,14,'#ffe09a')
    }
  }
  if(!h.placing||!townView)return;const k=h.placing,c=40;
  if(k==='road'||k==='canal'){
    const p=placeSpot(h),start=h.zoneStart,t=nearestOwn(h.town,p.x,p.y),tiles=streetTiles(start||p,p);
    const reasons=tiles.map((tile,i)=>k==='road'?streetWhy(h,t,tile):canalWhy(h,tile,i===0));
    tiles.forEach((tile,i)=>{if(distSq(tile,townView)<3200**2)drawPlacementTile(p3,tile,reasons[i]?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',reasons[i]?'#ff9689':'#abffd4',2)});
    if(k==='canal'&&start&&!reasons.some(Boolean)){
      const route=new Set(tiles.map(streetKey));
      for(const tile of tiles)for(const bank of adjacentTiles(tile)){
        if(distSq(bank,townView)<3200**2&&!route.has(streetKey(bank))&&inTerritory(h.town,bank.x,bank.y)&&!streetGroundWhy(bank)&&!tileStructureWhy(bank)&&!roadAt(bank)&&!canalAt(bank))
          drawPlacementTile(p3,bank,'rgba(95,175,230,.20)','#82cbe5');
      }
    }
    const q=p3(p.x,p.y,48),label=reasons.find(Boolean)||(k==='road'?'Free road':tiles.length*CANAL_GOLD+' gold · '+tiles.length*5+' each of food, stone and wood');
    if(q)lbl(label,q.x,q.y,14,reasons.some(Boolean)?'#ffb6a7':'#c5ffe1');
    return
  }
  for(const q of placeCells(h,k)){if(distSq(q,townView)>3000**2)continue;const a=p3(q.x-c,q.y-c,2),b=p3(q.x+c,q.y-c,2),d=p3(q.x+c,q.y+c,2),e=p3(q.x-c,q.y+c,2);if(!a||!b||!d||!e)continue;
    ctx.fillStyle=q.ok?'rgba(110,255,150,.30)':'rgba(255,70,60,.34)';ctx.strokeStyle=q.ok?'rgba(200,255,210,.35)':'rgba(255,170,160,.4)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(d.x,d.y);ctx.lineTo(e.x,e.y);ctx.closePath();ctx.fill();ctx.stroke()}
  const p=placeSpot(h),why=k==='house'?housingWhy(h,p):canBuildAt(h,k,p.x,p.y),col=why?'rgba(235,90,80,.95)':'rgba(120,230,130,.95)';
  if(k==='house'){
    const selection=new Set(housingSelection(h,p).tiles.map(streetKey));
    for(const tile of housingTiles(h.zoneStart||p,p)){const blocked=!selection.has(streetKey(tile));
      drawPlacementTile(p3,tile,blocked?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',blocked?'rgba(255,140,125,.95)':'rgba(175,255,200,.95)',2)}
  }else drawFootprint(p3,k,p,why?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',col);
  const r=placeReach(k);if(r)rangeRing(p.x,p.y,r,k==='well'?'rgba(110,170,235,.85)':k==='market'?'rgba(235,180,70,.85)':k==='taxoffice'?'rgba(192,143,230,.85)':'rgba(235,235,225,.5)',2,p3);
  const q=p3(p.x,p.y,40);if(q){
    const selection=k==='house'&&h.zoneStart?housingSelection(h,p):null;
    const label=selection?selection.tiles.length+' plots · '+selection.cost?.food+' food · '+selection.cost?.stone+' stone':
      (k==='house'?'Housing zone':bName({k}))+(why?': '+why:k==='house'?': first corner':': build here');
    ctx.save();ctx.font='bold '+(12*UI)+'px sans-serif';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=3;
    ctx.strokeStyle='rgba(20,24,28,.94)';ctx.strokeText(label,q.x,q.y-10*UI);ctx.fillStyle=col;ctx.fillText(label,q.x,q.y-10*UI);ctx.restore()
  }}
function wirePlacing(){
  {const hc0=humanCtx;humanCtx=function(h){const c=hc0.apply(this,arguments);if(!(h&&h===S.you&&c))return c;
    if(!h.placing&&h.canalPlan&&!townView)return{...c,A:{l:'Dig canal',why:null,sub:h.canalPlan.tiles.length+' tiles left · hold to keep digging'},B:{l:'Stop digging',why:null}};
    if(!h.placing)return c;const p=placeSpot(h);
    if(h.placing==='house')return{...c,X:{l:h.zoneStart?'Zone housing':'Set corner',why:h.zoneStart?null:housingWhy(h,p),sub:h.zoneStart?'Mark the rectangle':'Choose the first tile'},B:{l:'Cancel',why:null,sub:'Stop zoning'}};
    if(h.placing==='canal')return{...c,X:{l:h.zoneStart?'Plan canal':'Start canal',why:null,sub:'10 gold and 5 food, wood and stone per tile'},B:{l:'Cancel',why:null}};
    if(h.placing==='road')return{...c,X:{l:h.zoneStart?'Build road':'Start road',why:null,sub:'Free'},B:{l:'Cancel',why:null,sub:'Stop drawing the road'}};
    const why=h.order?'Finish your current building order first':canBuildAt(h,h.placing,p.x,p.y);
    return{...c,X:{l:'Place '+bName({k:h.placing}),why,sub:'Build here'},B:{l:'Cancel',why:null,sub:'Stop placing'}}}}
  {const ha0=humanAct;humanAct=function(h,slot){if(h===S.you&&h?.canalPlan&&!h.placing&&!townView&&(slot==='A'||slot==='B')){if(slot==='A')h.canalPlan.tap=true;else{h.canalPlan=null;h.tx=h.ty=null}return true}
    if(h&&h===S.you&&h.placing){if(slot==='X')return confirmPlacing(h);if(slot==='B'){cancelPlacing(h);return true}}return ha0.apply(this,arguments)}}
  {const r0=ringsShown;ringsShown=function(){return r0()||!!(S&&S.you&&S.you.placing)}}
  {const e0=econRings;econRings=function(){if(!S?.city)e0.apply(this,arguments);placeOverlay(typeof p3==='function'?p3:null)}}}
