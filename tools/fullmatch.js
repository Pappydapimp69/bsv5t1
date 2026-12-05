// Colossus · tools/fullmatch.js · one full human match with the guided first day, for measuring beat timing.
// A script plays the town chapter the way a player would (the Board through its menu, placing through the Build menu
// and X, the town view, the overseer), pausing SLACK seconds after each goal to stand in for a person reading and
// walking; the wolf job's kills are set by the script. From the giant chapter on the bot (autoplay) plays.
// Prints when each goal was done, when the town chapter and the first day ended, when the giant woke, and the verdict.
// Usage: node tools/fullmatch.js SEED [SLACK]     e.g. node tools/fullmatch.js 11 30   (about 2-4 minutes a run)
const path=require('node:path');const {pathToFileURL}=require('node:url');const {chromium}=require('playwright');
const seed=+process.argv[2]||3,slack=+process.argv[3]||0;
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route('**/three.min.js',r=>r.abort());
await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);await p.waitForFunction(()=>window.__col);
const r=await p.evaluate(([seed,slack])=>{save.firstDay=0;save.noFly=1;start('human',seed,true);closeMenu();const S=__col.S;S.headless=true;S.t=OPENING.len+2;const h=S.you,t=S.towns[h.town];
 const log=[];const say=m=>log.push(Math.round(S.t)+'s '+m+' | gold '+h.gold+' wood '+Math.floor(stockOf(t,'wood'))+' stone '+Math.floor(stockOf(t,'stone')));
 const step=n=>{for(let i=0;i<n;i++){__col.step(1)}};
 const walkTo=(x,y,max)=>{let n=0;while(Math.hypot(h.x-x,h.y-y)>40&&n<(max||60)*30){h.tx=x;h.ty=y;step(1);n++}return Math.hypot(h.x-x,h.y-y)<=40};
 const pick=(pred)=>{const i=menu?menu.items.findIndex(x=>!x.tab&&pred(x)):-1;if(i<0)return false;menu.items[i].act();return true};
 step(60);h.crystals+=1;step(60);
 const kinds={house:'house',taxes:'taxoffice',woodcutter:'woodcutter',well:'well',farm:'farm',granary:'granary',bazaar:'market',carpenter:'carpenter'};const seen={};let stuck=0,last=S.t;
 for(let k=0;k<400&&S.tut.ch===1;k++){step(30);
   for(const id in S.tut.done_)if(!seen[id]){seen[id]=1;say('done '+id);last=S.t;if(slack&&S.tut.ch===1)step(slack*30)}
   if(menu)closeMenu();const g=tutTracked();if(!g)continue;
   if(g.id==='charter'){walkTo(t.x,t.y);openTown(t,'Board');const labs=menu.items.map(x=>x.label);const ok=pick(x=>/town of our own/i.test(x.label));if(!ok){say('Board has no charter: '+labs.join(' | '));break}if(menu)pick(x=>/^Take/i.test(x.label));if(menu)closeMenu();if(!(h.quests||[]).some(q=>q.id==='charter'))say('charter not taken via menu; items: '+labs.join(' | '))}
   else if(g.id==='roads'){
     const hall=housingTile(t),end=STREET_SIDES.map(([x,y])=>({x:hall.x+3*x*BUILD_TILE,y:hall.y+3*y*BUILD_TILE}))
       .find(p=>streetTiles(hall,p).every(tile=>!streetWhy(h,t,tile)));
     openBuild('Housing');if(end&&pick(x=>/^Road – free/.test(x.label))){townView.x=hall.x;townView.y=hall.y;humanAct(h,'X');townView.x=end.x;townView.y=end.y;humanAct(h,'X');toggleTownView()}else closeMenu()
   }
   else if(g.id==='job'){if(!h.quest){walkTo(t.x,t.y);openTown(t,'Board');const labs=menu.items.map(x=>x.label);if(!pick(x=>/Slay|beasts/i.test(x.label)))say('no job on Board: '+labs.join(' | '));closeMenu()}else if(!h.quest.done){h.quest.n=h.quest.need;h.quest.done=true}else{walkTo(t.x,t.y)}}
   else if(g.id==='look'){toggleTownView();townView.x=g.target(h).x;townView.y=g.target(h).y;inspectAt(townView);if(menu)closeMenu();toggleTownView()}
   else if(g.id==='overseer'){toggleTownView();const ok=humanAct(h,'Y');if(menu)closeMenu();toggleTownView();if(!S.tut.askedOverseer)say('overseer Y did not open')}
   else if(kinds[g.id]&&!tutHas(h,kinds[g.id])&&!h.job&&!h.order&&!h.housingQueue?.length){const tg=g.target(h),kind=kinds[g.id];walkTo(tg.x,tg.y);openBuild(buildTabOf(kind));const ok=pick(x=>x.label.startsWith(kind==='house'?'Housing zone':bName({k:kind})));
     if(!ok||!h.placing){if(S.t-last>20&&Math.round(S.t)%20===0)say('cannot start placing '+g.id+': '+(menu?'':'menu closed'));closeMenu();continue}
     if(kind==='house'){const tiles=placeCells(h,kind).filter(c=>c.ok).map(housingTile).sort((a,b)=>distSq(a,tg)-distSq(b,tg)),site=tiles[0];if(site){townView.x=site.x;townView.y=site.y;humanAct(h,'X');humanAct(h,'X')}else cancelPlacing(h,true);toggleTownView();continue}
     let placed=false;for(let a=0;a<12&&!placed;a++){const x=tg.x+Math.cos(a)*a*25,y=tg.y+Math.sin(a)*a*25;walkTo(x,y,8);const why=canBuildAt(h,h.placing,h.x,h.y);if(!why){humanAct(h,'X');placed=!!h.job}else if(a===11)say('no spot for '+g.id+': '+why)}
     if(!placed)cancelPlacing(h,true)}
   else if(g.id==='villa'&&stockOf(t,'stone')<45&&!tutHas(h,'quarry')&&!h.job){const q=botSite(t,'quarry');if(q){walkTo(q.x,q.y);openBuild('Industry');pick(x=>x.label.startsWith('Quarry'));if(h.placing)humanAct(h,'X');say('quarry '+(h.job?'started':'failed'))}}
   if(S.t-last>300){say('stuck on '+g.id);break}
 }
 say('town chapter over: ch'+S.tut.ch);let woke=null,fin=null;S.autoplay=true;
 while(!S.over&&S.t<1600){step(300);if(!fin&&!tutActive()){fin=S.t;say('first day finished')}if(woke==null&&S.g.awake){woke=S.t;say('giant awake')}}
 say('match end: '+(S.over?S.over.text.slice(0,140)+' win='+S.over.win:'not over'));return log},[seed,slack]);
console.log(r.join('\n'));console.log('ERRORS',errs.slice(0,5));await b.close()})();
