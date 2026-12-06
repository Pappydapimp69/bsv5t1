'use strict';

// Run alongside tests/load.js. Exercises the City UI and the simulation without a manual playthrough.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const threeFile = process.env.COLOSSUS_THREE_FILE;
  const browser = await chromium.launch({args:threeFile?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    page.on('console',entry => {if (entry.type()==='error' && !/ERR_|Failed to load resource/.test(entry.text())) errors.push(entry.text());});
    await page.route('**/three.min.js', route => threeFile
      ? route.fulfill({path:threeFile,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'}})
      : route.abort());
    const publishedEntry = path.resolve(__dirname,'../play/index.html');
    const entry = fs.existsSync(publishedEntry) ? publishedEntry : path.resolve(__dirname,'../index.html');
    await page.goto(pathToFileURL(entry).href);
    await page.getByRole('button',{name:/New City/}).click();
    await page.waitForFunction(() => __col.S?.city);
    if (threeFile) await page.waitForFunction(() => G3.active && G3.renderer?.info.render.calls > 0);
    await page.waitForFunction(() => typeof cityDonkeySprite !== 'undefined' && cityDonkeySprite.naturalWidth > 0);
    const result = await page.evaluate(() => {
      const out = {};
      const tick = seconds => {for (let i=0; i<seconds*4; i++) stepCity(.25);};
      const tile = (x,y) => ({x:(x+.5)*BUILD_TILE,y:(y+.5)*BUILD_TILE});
      const place = (kind,p,corner) => {
        startPlacing(S.you,kind);
        if (corner) S.you.zoneStart=corner;
        S.city.pointerFocus=p;
        confirmPlacing(S.you);
      };
      const clean = () => {
        S.headless=true;
        C.FIRE_P=0;
        S.marks=[];S.markCols=null;S.rivers=[];S.cityRiverTiles=null;S.cityEdgePaths=null;
        S.land.wet.fill(0);
      };
      out.start = S.humans.length===1 && S.towns.length===1 && !S.tut && !S.opening &&
        S.builds.length===0 && cityTown().gold===1000 && cityTown().wood===0 && cityTown().stone===0;
      out.noStartTerritory = territory(S.you.town).length === 0;
      const sites=S.city.spawnSites;
      out.resourceDensity=S.trees.length>=2400&&S.trees.length<=2550&&S.quarries.length===72;
      const frontier=S.city.frontierRivers;
      const edgeBranches=frontier.filter(([p])=>p.x===0||p.y===0||p.x===C.MAP||p.y===C.MAP);
      const connected=cityRiverNodes(S.rivers.slice(0,S.rivers.length-frontier.length));
      out.frontierWater=edgeBranches.length===4&&frontier.every(line=>{
        const end=landCell(line.at(-1).x,line.at(-1).y);
        const joins=connected.has(end);
        for(const [key,p] of cityRiverNodes([line]))connected.set(key,p);
        return joins;
      })&&cityRiverComponents(connected).length===1;
      out.royalRoadAccess=sites.every(site=>cityEdgeRoute(site)?.length);
      out.spawnSpacing=sites.length===4&&sites.every((p,i)=>{
        const along=q=>[q.x,q.y,C.MAP-q.x,C.MAP-q.y][q.side];
        return Math.min(p.x,p.y,C.MAP-p.x,C.MAP-p.y)<=C.MAP*.15&&
          Math.abs(along(p)-along(sites[(i+1)%4]))<=C.MAP*.02;
      });
      clean();
      const point=tile(5,12);
      Object.assign(S.city.donkey,point);
      keys.add('KeyD');stepCityScout(.1);keys.clear();
      out.donkeyControl=distSq(point,S.city.donkey)>0;
      Object.assign(S.city.donkey,point);
      const a=tile(7,19),b=tile(11,23);
      const bend=cityRoadRoute(a,b),flipped=cityRoadRoute(a,b,true);
      const roadBlockA=cityMakeBuilding('well',tile(11,19));
      const around=cityRoadRoute(a,b);
      const roadBlockB=cityMakeBuilding('well',tile(7,23));
      const detour=cityRoadRoute(a,b);
      out.roadCorners=bend.length===9&&flipped.length===9&&streetKey(bend[1])!==streetKey(flipped[1])&&
        streetKey(around[1])===streetKey(flipped[1])&&detour.length===9&&detour.every(p=>!cityRoadWhy(p));
      cityRemoveBuilding(roadBlockA);cityRemoveBuilding(roadBlockB);
      place('royalroad',point);
      tick(4);
      out.founding=S.city.entered && S.city.entry.x===BUILD_TILE/2 && cityTown().streets.size===6;
      const plot=tile(5,11);
      citySetPointer(plot);
      out.pointerFocus=streetKey(cityFocusTile())===streetKey(plot)&&streetKey(placeSpot(S.you,'house'))===streetKey(plot);
      place('house',plot,plot);
      const paid=cityTown().gold===995 && cityTown().housing.length===1;
      out.housingToolStaysSelected=S.you.placing==='house'&&S.you.zoneStart===null;
      tick(25);
      const resident=cityBuildings('house')[0];
      out.migrationWithoutJobs=paid && resident?.occ>0 && cityTown().housing.length===0 &&
        !S.builds.some(b=>C.JOBS[b.k]);
      place('road',tile(30,12),tile(5,12));
      out.instantRoad=cityTown().streets.has(streetKey(tile(30,12))) && !!cityPlacementWhy('well',tile(30,12));
      const canContinue=S.you.placing==='road'&&S.you.zoneStart===null;
      S.city.pointerFocus=tile(30,12);confirmPlacing(S.you);
      S.city.pointerFocus=tile(31,12);confirmPlacing(S.you);
      out.continuousRoads=canContinue&&S.you.placing==='road'&&S.you.zoneStart===null&&roadAt(tile(31,12));
      cityAction('B');
      out.cancelStopsRoadPlacement=!S.you.placing;
      startPlacing(S.you,'well');
      const originalRing=rangeRing;
      let previewRadius;
      try {
        rangeRing=(_,__,radius)=>{previewRadius=radius;};
        cityPlaceOverlay(()=>null);
      }finally{rangeRing=originalRing;cancelPlacing(S.you,true);}
      out.wellPlacementRadius=previewRadius===4*BUILD_TILE;
      place('well',tile(4,9));
      place('firehouse',tile(7,11));
      tick(45);
      const [standaloneWell]=cityBuildings('well'), station=cityBuildings('firehouse')[0];
      out.wellWithoutRoadOrWorkers=standaloneWell.staff===0&&!cityStarts(standaloneWell).length&&cityHasWell(resident,[standaloneWell]);
      out.staffing=station?.staff===C.JOBS.firehouse && resident?.lvl>=2 && S.city.population>0;
      const staffedHome=cityBuildings('house').find(h=>h.jobs.includes(station.id));
      const newPlot=tile(8,13), lastRecruit=station.nextRecruit;
      place('house',newPlot,newPlot);
      tick(40);
      out.noRecruiterForFullWorkplace=cityBuildings('house').length>1 && station.staff===C.JOBS.firehouse &&
        staffedHome?.jobs.includes(station.id) && station.nextRecruit===lastRecruit &&
        !S.walkers.some(w=>w.role==='recruiter'&&w.source===station.id);

      // Set up independent production inputs, then let the regular route and delivery systems run.
      const yard=cityMakeBuilding('storageyard',{x:10*BUILD_TILE,y:11*BUILD_TILE});
      const granary=cityMakeBuilding('granary',{x:13*BUILD_TILE,y:10*BUILD_TILE});
      out.granarySize=footprintTiles('granary',granary).length===16&&cityStorageLimit(granary,'food')===2000;
      const bazaar=cityMakeBuilding('market',{x:16*BUILD_TILE,y:11*BUILD_TILE});
      out.bazaarFootprint=footprintTiles('market',bazaar).length===4&&cityPlacementWhy('well',tile(15,11));
      const water=cityMakeBuilding('waterdepot',{x:19*BUILD_TILE,y:11*BUILD_TILE});
      const hall=cityMakeBuilding('cityhall',{x:25*BUILD_TILE,y:7*BUILD_TILE});
      const farHome=cityMakeBuilding('house',tile(17,11));
      farHome.occ=5;
      const extraHome=cityMakeBuilding('house',tile(22,11));
      extraHome.occ=10;
      resident.occ=12;
      yard.goods={wood:80,stone:80,furniture:20};
      granary.goods.food=400;
      for (const b of [yard,granary,bazaar,water,hall]) b.laborCoverage={[resident.id]:S.t+600};
      hall.upgrade={workers:0,dispatched:0,arrived:0,progress:0,started:false};
      out.hallApproach=streetKey(cityHallApproach(hall))===streetKey(tile(25,12));
      tick(175);
      out.freight=(farHome.food>0 || extraHome.food>0) && (farHome.water>0 || extraHome.water>0) &&
        granary.goods.food<400;
      out.waterDepot=water.staff===4 && (farHome.water>0||extraHome.water>0) &&
        !cityStarts(standaloneWell).length && !cityHasWell(farHome,[standaloneWell]) && !cityHasWell(extraHome,[standaloneWell]) &&
        !S.walkers.some(w=>w.role==='buyer'&&w.material==='water');
      out.hall=hall.lvl>=2 && cityStock(yard,'wood')<=30 && cityStock(yard,'stone')<=30;
      const jobs=cityBuildings('house').flatMap(h=>h.jobs).filter(id=>id!=null);
      out.exclusiveJobs=cityBuildings().filter(b=>C.JOBS[b.k]).every(b=>jobs.filter(id=>id===b.id).length===b.staff) &&
        jobs.length<=S.city.population;

      const {farmGrowth,farmClearing}=CITY_BALANCE;
      const nextGrowth=farmGrowth+farmClearing;
      const whole={goods:{},farmUpdated:0},half={goods:{},farmUpdated:farmGrowth/2};
      advanceCityFarm(whole,farmGrowth-.1,1);
      const noEarlyHarvest=cityStock(whole,'food')===0;
      advanceCityFarm(whole,farmGrowth,1);advanceCityFarm(half,farmGrowth,1);
      out.sharedHarvest=farmGrowth===300&&farmClearing===120&&noEarlyHarvest&&cityStock(whole,'food')===70&&cityStock(half,'food')===35;
      advanceCityFarm(whole,nextGrowth-.1,1);
      const retained=cityStock(whole,'food')===70&&whole.harvests===1;
      advanceCityFarm(whole,nextGrowth,1);
      const expired=cityStock(whole,'food')===0&&whole.farmWorked===0;
      advanceCityFarm(whole,nextGrowth+farmGrowth,1);
      out.farmExpiry=retained&&expired&&cityStock(whole,'food')===70&&whole.harvests===2;

      const shipping=cityMakeBuilding('farm',tile(12,13));
      Object.assign(shipping,{staff:C.JOBS.farm,present:C.JOBS.farm,farmUpdated:farmGrowth-1,farmWorked:farmGrowth-1});
      const previousTime=S.t;
      S.t=farmGrowth;granary.goods.food=2000;
      cityProduce([shipping,granary],1);
      const backedUp=cityStock(shipping,'food')===70;
      granary.goods.food=1950;S.t=farmGrowth+1;
      cityProduce([shipping,granary],1);
      const shipment=S.walkers.find(w=>w.role==='cargo'&&w.source===shipping.id);
      if(shipment){cityFinishWalk(shipment,[shipping,granary]);S.walkers=S.walkers.filter(w=>w!==shipment);}
      out.granaryHauling=backedUp&&cityStock(granary,'food')===2000&&cityStock(shipping,'food')===20;
      cityRemoveBuilding(shipping);S.t=previousTime;

      const square=[tile(6,17),tile(7,17),tile(6,18),tile(7,18)].map(p => cityMakeBuilding('house',p));
      for (const h of square) Object.assign(h,{lvl:3,occ:2,food:3,water:4});
      cityMergeHouses(square);
      const merged=cityBuildings('house').find(h => h.size===2);
      out.merge=merged?.occ===8 && merged.food===12 && merged.water===16;

      const displaced=cityMakeBuilding('house',tile(30,11));
      const receiving=cityMakeBuilding('house',tile(30,13));
      displaced.occ=2;
      S.city.nextArrival=S.t+120;
      cityRemoveBuilding(displaced);
      const reserved=receiving.inc===2;
      tick(6);
      out.rehousing=reserved&&receiving.inc===0&&receiving.occ===2;

      const taxOffice=cityMakeBuilding('taxoffice',tile(29,13));
      const isolated=cityMakeBuilding('house',tile(34,17));
      isolated.occ=1;
      taxOffice.laborCoverage={[receiving.id]:S.t+600};
      const beforeTaxes=cityTown().gold;
      tick(45);
      out.roadTaxes=cityTown().gold>beforeTaxes&&Boolean(taxOffice.lastRound)&&receiving.nextTax>0&&!isolated.nextTax;
      cityInspect(taxOffice);
      const routeItem=menu.items.find(item=>item.label==='Show road route');
      const hasTotals=menu.body.includes('gold collected');
      routeItem?.act();
      const hasRoute=townView.serviceBuilding===taxOffice.id;
      cityAction('B');
      out.taxInspector=hasTotals&&hasRoute&&!townView.serviceBuilding;

      const burned=cityMakeBuilding('house',{x:26*BUILD_TILE,y:14*BUILD_TILE});
      Object.assign(burned,{size:2,hp:1,fire:S.t});
      const burnedTiles=footprintTiles('house',burned), beforeFire=cityTown().gold;
      cityFireStep([burned]);
      out.fireRestoresPlots=!S.builds.includes(burned)&&cityTown().gold===beforeFire&&
        burnedTiles.every(tile=>cityTown().housing.some(plot=>streetKey(plot)===streetKey(tile)));
      S.city.nextArrival=S.t;
      citySendMigrant(cityBuildings('house'));
      out.firePlotRebuild=S.walkers.some(w=>w.role==='migrant'&&w.plot&&burnedTiles.some(tile=>streetKey(tile)===w.destination));

      C.FIRE_P=.01;
      granary.fireProtectedUntil=S.t;
      const originalRisk=cityFireRisk(granary);
      cityFirePatrol(tile(13,12),[granary]);
      out.patrolReducesRisk=cityFireRisk(granary)<originalRisk;
      C.FIRE_P=0;
      S.walkers=S.walkers.filter(w=>w.role!=='firefighter');
      cityIgnite(granary);
      out.fullFootprintBurns=granary.fireTiles.length===16;
      const beforeSpread=S.t;
      S.t+=CITY_BALANCE.fireSpreadInterval;
      cityFireStep([granary,bazaar]);
      out.adjacentFireSpread=bazaar.fire&&bazaar.fireTiles.length===4&&bazaar.fireIncident===granary.fireIncident;
      cityDispatchFirefighters([station,granary]);
      const firefighter=S.walkers.find(w=>w.role==='firefighter'&&w.fireMode==='response');
      if(firefighter){
        Object.assign(firefighter,firefighter.route.at(-1));
        cityFinishWalk(firefighter,[station,granary]);
      }
      out.threeTilesPerTrip=firefighter?.load===0&&granary.fireTiles.length===13;
      cityExtinguish(granary,granary,16);
      S.t+=CITY_BALANCE.fireSpreadInterval;
      cityFireStep([granary,bazaar]);
      out.extinguishedTilesStayOut=!granary.fire&&bazaar.fireTiles.length===4;
      cityExtinguish(bazaar,bazaar,4);
      S.t=beforeSpread;

      hall.goods={wood:CITY_BALANCE.hallMaterial,stone:CITY_BALANCE.hallMaterial};
      hall.upgrade={started:true,workers:3,arrived:3,progress:20,onSite:{[resident.id]:3}};
      resident.jobs.fill(null);
      resident.jobs[0]=resident.jobs[1]=hall.id;
      cityHallStep(hall,cityBuildings('house'),cityBuildings(),1);
      out.hallCrewLossPauses=hall.upgrade.arrived===2&&hall.upgrade.progress===20;

      cityTown().gold=5;
      citySpend(5);
      const loan=cityTown().gold===1000 && S.city.loanTaken;
      citySpend(1000);
      out.loan=loan && cityTown().gold===0;
      const population=cityBuildings('house').reduce((n,h) => n+h.occ,0);
      const streetCount=cityTown().streets.size;
      Object.assign(townView,tile(29,13));S.cam.zoom=.47;cam.yaw=.12;
      out.save=saveCity();
      const stored=readCitySave();
      start('city',null,true);
      out.resume=stored && S.city.entered && S.city.loanTaken && cityTown().gold===0 &&
        cityTown().streets.size===streetCount && cityBuildings('cityhall')[0]?.lvl>=2 &&
        cityBuildings('house').reduce((n,h) => n+h.occ,0)===population;
      out.resumeView=townView.x===tile(29,13).x&&townView.y===tile(29,13).y&&S.cam.zoom===.47&&cam.yaw===.12;
      const restoredHall=cityBuildings('cityhall')[0];
      if (restoredHall) {restoredHall.lvl=6;cityInspect(restoredHall);}
      return out;
    });
    const failed=Object.entries(result).filter(([,passed])=>!passed).map(([scenario])=>scenario);
    assert.deepEqual(failed,[],'City scenarios');
    const portraits=page.locator('.city-hall-atlas');
    assert.equal(await portraits.count(),2);
    assert.equal(await portraits.first().getAttribute('aria-label'),'Town Hall at level 6');
    assert.equal(await portraits.last().getAttribute('aria-label'),'Town Hall at level 7');
    const atlas = await portraits.first().evaluate(async el => {
      const image=new Image();
      image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
      await image.decode();
      return {width:image.naturalWidth,height:image.naturalHeight,position:getComputedStyle(el).backgroundPosition};
    });
    assert.equal(atlas.width,atlas.height*2,'four-by-two square-cell atlas');
    assert.match(atlas.position,/^33\.333\d*% 100%$/,'level 6 is in row 2, column 2');
    assert.deepEqual(errors,[]);
    console.log('City start, founding, migration, placement, staffing, freight, Hall, merger, artwork, loan and save/resume');
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exit(1);});
