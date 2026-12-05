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
function townStreets(t){if(!t.streets){const hall=housingTile(t);t.streets=new Map([[streetKey(hall),hall]])}return t.streets}
const STREET_SIDES=[[0,-1],[1,0],[0,1],[-1,0]];
function streetAccess(t,p){
  const q=housingTile(p),streets=townStreets(t);
  return STREET_SIDES.some(([x,y])=>streets.has(streetKey({x:q.x+x*BUILD_TILE,y:q.y+y*BUILD_TILE})))
}
function streetRoute(t,from,to){
  const streets=t.streets;if(!streets||streets.size<2)return[];
  const entry=p=>{
    const q=housingTile(p);
    return streets.get(streetKey(q))||STREET_SIDES.map(([x,y])=>streets.get(streetKey({x:q.x+x*BUILD_TILE,y:q.y+y*BUILD_TILE}))).filter(Boolean).sort((a,b)=>distSq(a,p)-distSq(b,p))[0]
  };
  const start=entry(from),end=entry(to);if(!start||!end)return[];
  const previous=new Map([[start,null]]),queue=[start];
  for(let i=0;i<queue.length&&!previous.has(end);i++)for(const [dx,dy] of STREET_SIDES){
    const p=queue[i],n=streets.get(streetKey({x:p.x+dx*BUILD_TILE,y:p.y+dy*BUILD_TILE}));
    if(n&&!previous.has(n)){previous.set(n,p);queue.push(n)}
  }
  if(!previous.has(end))return[];
  const route=[];for(let p=end;p;p=previous.get(p))route.push(p);return route.reverse()
}
function streetWhy(h,t,p){
  if(!t||!withinLimits(t,p.x,p.y))return'Roads must stay inside your town';
  if(townStreets(t).has(streetKey(p)))return null;
  if(inSolid(p.x,p.y,28)||S.land?.wet[landCell(p.x,p.y)]===2||S.prints.some(q=>dist(q,p)<C.FOOT_R*1.2))return'The road needs open ground';
  const blocked=b=>{const r=buildBounds(b.k,b);return p.x>r.left-39&&p.x<r.right+39&&p.y>r.top-39&&p.y<r.bottom+39};
  if(S.builds.some(b=>b.hp!==0&&blocked(b))||S.humans.some(b=>b.job?.kind==='ground'&&blocked(b.job)))return'Blocked by a building';
  if(h.housingQueue?.some(q=>streetKey(q)===streetKey(p)))return'This tile is marked for housing';
  return null
}
function streetTiles(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,alongX=Math.abs(dx)>=Math.abs(dy),step=Math.round((alongX?dx:dy)/BUILD_TILE),tiles=[];
  for(let i=0;i<=Math.abs(step);i++)tiles.push({x:a.x+(alongX?i*Math.sign(step)*BUILD_TILE:0),y:a.y+(alongX?0:i*Math.sign(step)*BUILD_TILE)});
  return tiles
}
function confirmStreet(h,p){
  if(!h.zoneStart){
    const t=nearestOwn(h.town,p.x,p.y);
    if(!t||!townStreets(t).has(streetKey(p))&&!streetAccess(t,p)){sayTo(h,'Start on the Hall tile or beside a connected road');return true}
    if(streetWhy(h,t,p)){sayTo(h,streetWhy(h,t,p));return true}
    h.zoneStart={...p,settlement:t};return true
  }
  const t=h.zoneStart.settlement,tiles=streetTiles(h.zoneStart,p),blocked=tiles.find(q=>streetWhy(h,t,q));
  if(blocked){sayTo(h,streetWhy(h,t,blocked));return true}
  const streets=townStreets(t),before=streets.size;
  const anchor=streets.has(streetKey(tiles[0]))?tiles[0]:[...streets.values()].find(q=>distSq(q,tiles[0])===BUILD_TILE**2);
  for(const q of tiles){streets.set(streetKey(q),q);S.land.road[landCell(q.x,q.y)]=1}
  if(streets.size===before){sayTo(h,'Extend the road onto an open tile');return true}
  const line=[anchor,...tiles].filter(Boolean);line.w=.68;S.roads.push(line);groundSeed=-1;
  cancelPlacing(h,true);toast((streets.size-before)+' road tiles placed.');return true
}
function placeSpot(h,k=h.placing){const p=townView||h;return k==='road'||k==='house'&&h.placing==='house'?housingTile(p):buildSite(k,p)}
function canBuildAt(h,k,x,y,planOnly=false){const hx=h.x,hy=h.y;h.x=x;h.y=y;try{return canBuild(h,k,undefined,planOnly)}finally{h.x=hx;h.y=hy}}
function startPlacing(h,k){if(!h||h.dead)return;h.placing=k;placeGrid=null;closeMenu();ringsUntil=performance.now()+1e4;
  if(k==='house'||k==='road'){
    h.zoneStart=null;if(!townView){toggleTownView();if(townView){townView.x=h.x;townView.y=h.y}}
    toast((k==='road'?'Road: start by the Hall or an existing road.':'Housing zone: choose two corners.')+' '+(device==='touch'?'Tap a spot to aim, then tap the action button.':'Pan to a tile and press '+(device==='pad'?'X':'L')+'.'));return
  }
  toast(bName({k})+': '+(townView?'pan the view':'walk')+' to a green spot and '+(device==='touch'?'tap Place; Cancel stops.':'press '+(device==='pad'?'X':'L')+' to build; '+(device==='pad'?'B':'K')+' cancels.'))}
function cancelPlacing(h,quiet){if(!h||!h.placing)return;h.placing=null;h.zoneStart=null;placeGrid=null;if(!quiet)toast('Building cancelled.')}
function housingTiles(a,b){const tiles=[];for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x+=BUILD_TILE)
  for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y+=BUILD_TILE)tiles.push({x,y});return tiles}
function housingWhy(h,p){
  const t=nearestOwn(h.town,p.x,p.y);
  if(!t||townStreets(t).size<2||!streetAccess(t,p))return'Housing needs a connected road on an adjacent tile';
  if(townStreets(t).has(streetKey(p)))return'This tile is a road';
  if(h.housingQueue?.some(q=>q.x===p.x&&q.y===p.y)||h.order?.zone&&h.order.x===p.x&&h.order.y===p.y)return'This tile is already marked for housing';
  if(inSolid(p.x,p.y,30)||S.land?.wet[landCell(p.x,p.y)]===2)return'Housing needs open ground';
  return canBuildAt(h,'house',p.x,p.y,true)
}
function buildingOnStreet(h,k){
  const t=nearestOwn(h.town,h.x,h.y);
  if(!t?.streets||t.streets.size<2)return false;
  const r=buildBounds(k,h);
  return [...t.streets.values()].some(p=>p.x>r.left-39&&p.x<r.right+39&&p.y>r.top-39&&p.y<r.bottom+39)
}
function confirmHousing(h,p){
  if(!h.zoneStart){const why=housingWhy(h,p);if(why){sayTo(h,why);return true}h.zoneStart=p;toast('Choose the opposite corner, then confirm the housing zone.');return true}
  const tiles=housingTiles(h.zoneStart,p).filter(q=>!housingWhy(h,q)).sort((a,b)=>distSq(a,h)-distSq(b,h));
  if(!tiles.length){sayTo(h,'No open housing tiles in that zone');return true}
  (h.housingQueue??=[]).push(...tiles);cancelPlacing(h,true);
  toast('Housing zoned for '+tiles.length+' '+(tiles.length===1?'house':'houses')+'. Your hero builds them as you can afford them.');return true
}
function confirmPlacing(h){const k=h.placing;if(!k)return false;const p=placeSpot(h);if(k==='house')return confirmHousing(h,p);if(k==='road')return confirmStreet(h,p);
  const why=canBuildAt(h,k,p.x,p.y);if(why){sayTo(h,why);sfx('warn',true);return true}
  if(build(h,k)){h.placing=null;placeGrid=null}return true}
const placeReach=k=>k==='well'?C.WELL_R:k==='market'?C.BAZAAR_R:k==='taxoffice'?C.TAX_R:C.JOBS[k]?C.NEAR_R:0;
// the overlay: cells of 80 paces over the settlement, each tested with canBuild at its centre. The cells are laid out once
// per building kind and settlement, then re-tested 60 a frame in turn, so a phone never pays for the whole grid at once
// (a grown town has several hundred cells; testing them all took 7 ms on a desktop, measured 2026-12-01)
let placeGrid=null;
function placeCells(h,k){const p=placeSpot(h),t=nearestOwn(h.town,p.x,p.y);if(!t)return[];
  if(!placeGrid||placeGrid.k!==k||placeGrid.t!==t||Math.abs(placeGrid.R-Math.min(1800,ringR(t)))>40){const R=Math.min(1800,ringR(t)),c=BUILD_TILE,cells=[],first=housingTile({x:t.x-R,y:t.y-R});
    for(let x=first.x;x<=t.x+R;x+=c)for(let y=first.y;y<=t.y+R;y+=c){if(Math.hypot(x-t.x,y-t.y)>R||!withinLimits(t,x,y))continue;cells.push({x,y,ok:null})}
    placeGrid={k,t,R,cells,i:0}}
  const G=placeGrid;for(let n=0;n<60&&G.cells.length;n++){const q=G.cells[G.i];const why=k==='house'?housingWhy(h,housingTile(q)):canBuildAt(h,k,q.x,q.y,true);q.ok=!why||whyNotSpot(why);G.i=(G.i+1)%G.cells.length}
  return G.cells.filter(q=>q.ok!=null)}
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
function placeOverlay(p3){const h=S&&S.you;if(!h||S.role!=='human'||h.mode!=='ground'||typeof p3!=='function'||!ctx)return;
  if(townView){
    for(const t of aliveTowns().filter(t=>t.i===h.town))for(const p of townStreets(t).values())
      if(distSq(p,townView)<2600**2)drawPlacementTile(p3,p,'rgba(180,151,108,.55)','rgba(223,190,140,.72)');
    if(townView.service&&!h.placing)drawServiceCoverage(p3,h,townView.service);
    for(const p of h.housingQueue||[])drawPlacementTile(p3,p,'rgba(250,206,110,.22)','rgba(255,222,152,.76)');
    const pending=h.order||(h.job?.kind==='ground'?h.job:null);
    if(pending)drawFootprint(p3,pending.k,pending,'rgba(250,206,110,.3)','rgba(255,222,152,.95)')
  }
  if(!h.placing)return;const k=h.placing,c=40;
  if(k==='road'){
    const p=placeSpot(h),start=h.zoneStart,t=start?.settlement||nearestOwn(h.town,p.x,p.y),tiles=streetTiles(start||p,p);
    for(const tile of tiles){const bad=streetWhy(h,t,tile)||!start&&!townStreets(t).has(streetKey(tile))&&!streetAccess(t,tile);
      drawPlacementTile(p3,tile,bad?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',bad?'#ff9689':'#abffd4',2)}
    return
  }
  for(const q of placeCells(h,k)){const a=p3(q.x-c,q.y-c,2),b=p3(q.x+c,q.y-c,2),d=p3(q.x+c,q.y+c,2),e=p3(q.x-c,q.y+c,2);if(!a||!b||!d||!e)continue;
    ctx.fillStyle=q.ok?'rgba(110,255,150,.30)':'rgba(255,70,60,.34)';ctx.strokeStyle=q.ok?'rgba(200,255,210,.35)':'rgba(255,170,160,.4)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(d.x,d.y);ctx.lineTo(e.x,e.y);ctx.closePath();ctx.fill();ctx.stroke()}
  const p=placeSpot(h),why=k==='house'?housingWhy(h,p):canBuildAt(h,k,p.x,p.y),col=why?'rgba(235,90,80,.95)':'rgba(120,230,130,.95)';
  if(k==='house'){
    for(const tile of housingTiles(h.zoneStart||p,p)){const blocked=housingWhy(h,tile);
      drawPlacementTile(p3,tile,blocked?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',blocked?'rgba(255,140,125,.95)':'rgba(175,255,200,.95)',2)}
  }else drawFootprint(p3,k,p,why?'rgba(255,70,60,.44)':'rgba(110,255,150,.38)',col);
  const r=placeReach(k);if(r)rangeRing(p.x,p.y,r,k==='well'?'rgba(110,170,235,.85)':k==='market'?'rgba(235,180,70,.85)':k==='taxoffice'?'rgba(192,143,230,.85)':'rgba(235,235,225,.5)',2,p3);
  const q=p3(p.x,p.y,40);if(q){
    const label=(k==='house'?'Housing zone':bName({k}))+(why?': '+why:k==='house'?(h.zoneStart?': confirm area':': first corner'):': build here');
    ctx.save();ctx.font='bold '+(12*UI)+'px sans-serif';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=3;
    ctx.strokeStyle='rgba(20,24,28,.94)';ctx.strokeText(label,q.x,q.y-10*UI);ctx.fillStyle=col;ctx.fillText(label,q.x,q.y-10*UI);ctx.restore()
  }}
function wirePlacing(){
  {const hc0=humanCtx;humanCtx=function(h){const c=hc0.apply(this,arguments);if(!(h&&h===S.you&&h.placing&&c))return c;const p=placeSpot(h);
    if(h.placing==='house')return{...c,X:{l:h.zoneStart?'Zone housing':'Set corner',why:h.zoneStart?null:housingWhy(h,p),sub:h.zoneStart?'Mark the rectangle':'Choose the first tile'},B:{l:'Cancel',why:null,sub:'Stop zoning'}};
    if(h.placing==='road')return{...c,X:{l:h.zoneStart?'Build road':'Start road',why:null,sub:'Free'},B:{l:'Cancel',why:null,sub:'Stop drawing the road'}};
    if(h.job)return c;const why=canBuildAt(h,h.placing,p.x,p.y);
    return{...c,X:{l:'Place '+bName({k:h.placing}),why,sub:'Build here'},B:{l:'Cancel',why:null,sub:'Stop placing'}}}}
  {const ha0=humanAct;humanAct=function(h,slot){if(h&&h===S.you&&h.placing&&(!h.job||h.placing==='house'||h.placing==='road')){if(slot==='X')return confirmPlacing(h);if(slot==='B'){cancelPlacing(h);return true}}return ha0.apply(this,arguments)}}
  {const r0=ringsShown;ringsShown=function(){return r0()||!!(S&&S.you&&S.you.placing)}}
  {const e0=econRings;econRings=function(){e0.apply(this,arguments);try{placeOverlay(typeof p3==='function'?p3:null)}catch(e){}}}}
