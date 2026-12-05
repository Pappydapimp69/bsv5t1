// Colossus: the page loads cleanly (every script, no errors), reaches the title menu, and both roles start and run.
// Run: node tests/load.js
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [], failed = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', r => { if (!/three\.min\.js/.test(r.url())) failed.push(r.url()); });
    await page.route('**/three.min.js', r => r.abort());
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForFunction(() => window.__col);
    const r = await page.evaluate(() => {
      const out = {scripts: [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(s => !/three/.test(s))};
      out.title = !!menu && menu.title === 'Colossus';
      save.firstDay = 1; start('human', 5); for (let i = 0; i < 10; i++) __col.step(60); out.human = __col.S.role === 'human' && __col.S.t > 5;
      start('giant', 6); for (let i = 0; i < 10; i++) __col.step(60); out.giant = __col.S.role === 'giant' && __col.S.t > 5;
      return out;
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    assert.ok(r.title, 'title menu'); assert.ok(r.human, 'human start'); assert.ok(r.giant, 'giant start');
    const locked = await page.evaluate(() => {
      const key = code => window.dispatchEvent(new KeyboardEvent('keydown', {code}));
      const tap = () => {for(const type of ['pointerdown','pointerup'])cv.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'touch',clientX:350,clientY:350}))};
      let buttons=Array.from({length:17},()=>({pressed:false,value:0})),axes=[1,1,1,1];
      const pads=navigator.getGamepads;navigator.getGamepads=()=>[{axes,buttons}];
      try {
        start('human',8);S.t=3;buttons[0]={pressed:true,value:1};pollPad();key('KeyW');key('KeyU');key('KeyJ');tap();
        const intro=openingScene()&&!townView&&!S.you.tx&&!aHeld()&&!takePresses().length&&readMove().x===0;
        key('Escape');pollPad();const heldStick=readMove().x===0;
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',repeat:true}));
        const heldKey=readMove().y===0;window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
        axes=[0,0,0,0];buttons[0]={pressed:false,value:0};pollPad();axes=[1,0,0,0];pollPad();
        const resumes=!sceneLocked()&&readMove().x>0;
        startFly({x:S.you.x+300,y:S.you.y});key('KeyL');tap();cv.dispatchEvent(new WheelEvent('wheel',{deltaY:250,cancelable:true}));
        const fly=S.fly.phase==='out'&&!townView&&!takePresses().length;
        key('Escape');const returning=S.fly.phase==='back';stepFly(S.fly.dur+1);const released=!sceneLocked();
        return {intro,heldStick,heldKey,resumes,fly,returning,released};
      } finally {navigator.getGamepads=pads;}
    });
    for(const [check,passed] of Object.entries(locked))assert.ok(passed,check);
    // a 360x740 portrait phone (touch and keys): the skill bar, stats, action buttons and quest line must not cover each other
    const overlaps = [];
    for (const dev of ['touch', 'keys']) {
      const ph = await browser.newPage({viewport: {width: 360, height: 740}, hasTouch: dev === 'touch', isMobile: dev === 'touch'});
      await ph.route('**/three.min.js', r => r.abort());
      await ph.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
      await ph.waitForFunction(() => window.__col);
      await ph.evaluate(dev => { device = dev; save.firstDay = 1; start('human', 5); closeMenu(); const S = __col.S; S.t = OPENING.len + 2; __col.step(60); S.you.lvl = 3; takeQuest(S.you, 'charter'); }, dev);
      await ph.waitForFunction(() => document.querySelectorAll('#skillbar .sk').length >= 2);
      await ph.waitForTimeout(300);
      overlaps.push(...await ph.evaluate(dev => { const R = id => document.getElementById(id).getBoundingClientRect(), ov = (a, b) => a.width && b.width && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        const ids = ['skillbar', 'stats', 'pad', 'goal', 'res'], out = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (ov(R(ids[i]), R(ids[j]))) out.push(dev + ': ' + ids[i] + '/' + ids[j]); return out; }, dev));
      await ph.close();
    }
    assert.deepEqual(overlaps, [], 'phone HUD zones overlap');
    console.log('page loads (' + r.scripts.length + ' local scripts), title menu, human and giant start');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
