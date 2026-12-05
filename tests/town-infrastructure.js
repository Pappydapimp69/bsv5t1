'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const executablePath = process.env.COLOSSUS_TEST_CHROME;
  const browser = await chromium.launch(executablePath ? {
    executablePath, ignoreDefaultArgs: ['--headless=old'], args: ['--headless=new']
  } : {});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/three.min.js', route => route.abort());
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    const results = await page.evaluate(() => {
      const checks = {};
      __col.newGame('human', 7);
      const h = S.you, t = S.towns[h.town], base = housingTile(t);
      S.rivers = []; S.prints = []; S.marks = []; S.land.wet.fill(0);
      const at = (x, y) => ({x:base.x+x*BUILD_TILE,y:base.y+y*BUILD_TILE});
      const setAim = p => Object.assign(townView, p);
      const tab = name => menu.items.some(it => it.tab && it.sel && it.label===name);

      const pads=navigator.getGamepads.bind(navigator),buttons=Array.from({length:17},()=>({pressed:false,value:0}));
      navigator.getGamepads=()=>[{buttons,axes:[0,0,0,0]}];
      const bumper=i=>{buttons[i].pressed=true;pollPad();buttons[i].pressed=false;pollPad()};
      openTown(t, 'Hall'); bumper(5); checks.nextTownTab = tab('Board');
      bumper(4); checks.previousTownTab = tab('Hall'); closeMenu();
      navigator.getGamepads=pads;
      startPlacing(h, 'well');
      setAim({x:base.x+101, y:base.y+108});
      checks.wellSnaps = streetKey(placeSpot(h))===streetKey(at(1,1));
      cancelPlacing(h); checks.cancelReturnsToHero = !townView && !h.placing;

      startPlacing(h, 'road');
      const gold = h.gold+t.gold;
      setAim(at(4,3)); confirmPlacing(h);
      setAim(at(8,3)); confirmPlacing(h);
      checks.detachedInstantRoad = townStreets(t).has(streetKey(at(8,3))) && !h.job && gold===h.gold+t.gold;
      checks.roadOccupiesTile = /road/.test(canBuildAt(h,'well',at(6,3).x,at(6,3).y,true));
      checks.hallUsesOneTile = /Town Hall/.test(canBuildAt(h,'well',base.x,base.y,true)) &&
        !canBuildAt(h,'tower',at(1,0).x,at(1,0).y,true);

      const house = {...at(4,2), k:'house', town:t.i, settlementId:t.id, occ:1, water:1, food:10};
      const isolated = {...at(7,0), k:'house', town:t.i, settlementId:t.id, occ:1, water:1, food:10};
      const well = {...at(5,2), k:'well', town:t.i, settlementId:t.id, staff:1};
      S.builds.push(house, isolated, well);
      supplyWells();
      checks.wellCoverage = house.water===houseMax(house) && isolated.water===1 && C.WELL_R===320 && C.JOBS.well===1;
      const depot = {...buildSite('waterdepot',at(7,4)), k:'waterdepot', town:t.i, settlementId:t.id, staff:4};
      const farHouse = {...at(11,2), k:'house', town:t.i, settlementId:t.id, occ:1, water:0, food:12};
      addStreets(t,[at(9,3),at(10,3),at(11,3)]);
      S.builds.push(depot,farHouse); dispatch();
      checks.depotRoute = C.JOBS.waterdepot===4 && footprintTiles(depot.k,depot).length===4 &&
        shareStreets(t.i,depot,farHouse) && depot.out?.stop===farHouse && dist(depot,farHouse)>C.WELL_R;
      if(depot.out){
        const w=depot.out;
        for(let i=0;i<1600&&S.walkers.includes(w)&&!farHouse.water;i++)stepWalkers(.06);
      }
      checks.depotDelivers = farHouse.water>0 && isolated.water===1;

      const out=foundVillage(t.i,at(20,0).x,at(20,0).y);
      const plot=adjacentTiles(hallStreet(out)).find(p=>!housingWhy(h,p));
      out.food=2; out.stone=5;
      const senderFood=t.food, heroX=h.x, heroY=h.y;
      startPlacing(h,'house');setAim(plot);confirmPlacing(h);confirmPlacing(h);
      checks.prepaid = out.food===0&&out.stone===0&&t.food===senderFood-3&&out.housing.length===1&&
        !h.order&&!h.job&&h.x===heroX&&h.y===heroY&&!sendMigrants(out);
      checks.tieredPerTown = housingPrice(out,6).food===32&&housingPrice(out,6).stone===32;
      const shipment=S.walkers.find(w=>w.k==='supply'&&w.tid===out.id);
      checks.caravanBeforeRoads = !!shipment&&!shareStreets(t.i,t,out);
      if(shipment)for(let i=0;i<700&&S.walkers.includes(shipment);i++)stepWalkers(.08);
      checks.migrationStartsAfterDelivery = sendMigrants(out);
      const migrant=S.walkers.find(w=>w.k==='migrant');
      if(migrant)walkerArrive(migrant,out);
      checks.migrantBuilds = housesOf(out).some(b=>b.occ===1)&&out.housing.length===0&&out.food===0&&out.stone===0;

      const first=at(-5,3), second=at(-5,4), third=at(-5,5), river=at(-5,2);
      S.rivers=[[river,at(-6,2)]];
      startPlacing(h,'canal');setAim(first);confirmPlacing(h);setAim(third);confirmPlacing(h);
      const goldBefore=h.gold+t.gold, stoneBefore=t.stone;
      h.x=first.x;h.y=first.y;
      humanAct(h,'A');stepCanalPlan(h,.3);
      checks.canalOneTile = !!canalAt(first)&&!canalAt(second)&&h.gold+t.gold===goldBefore-10&&t.stone===stoneBefore-5;
      h.x=second.x;h.y=second.y;
      humanAct(h,'A');stepCanalPlan(h,.3);
      h.x=third.x;h.y=third.y;
      humanAct(h,'A');stepCanalPlan(h,.3);
      const bank=at(-5,6);
      checks.canalOpensFarm = !!canalAt(third)&&!h.canalPlan&&!naturalRiverNear(bank.x,bank.y)&&nearRiver(bank.x,bank.y)&&
        /canal/.test(canBuildAt(h,'tower',second.x,second.y,true));
      checks.noBuildingOverlap = /another building/.test(canBuildAt(h,'tower',house.x,house.y,true));
      checks.mapAndInfluence = C.MAP===36000 && ringR(t)>=2*(t.r+C.HOME_REACH);
      return checks;
    });
    assert.deepEqual(errors, []);
    for(const [name,passed] of Object.entries(results))assert.equal(passed,true,name);
    console.log(Object.keys(results).length+' focused town infrastructure checks passed');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exit(1)});

