const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = require('node:url').pathToFileURL(require('node:path').join(__dirname, '../index.html')).href;
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-gpu','--disable-background-networking']});
  const page = await b.newPage({viewport:{width:1280,height:900},acceptDownloads:true});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try {
    const ready = (async name=> {try {await page.waitForFunction(n=>window.G?.Engine?.currentName===n&&G.Engine.fadeDir===0,name,{timeout:8000})} catch(e){ console.log(name,await page.evaluate(()=>({scene:G.Engine.currentName, fade:G.Engine.fade,t:G.Engine.current?.t, dialog:G.Race.dialogOpen}))); throw e}});
    const key = async k=>{await page.keyboard.press(k); await page.waitForTimeout(85);};
    const checkModal = async () => {
      assert.equal(await page.getByRole('dialog').count(),1);
      await page.getByRole('button',{name:'Start new game'}).click();
    };
    await page.goto(url); await ready('title');
    await key('Enter'); await key('ArrowDown'); await key('ArrowDown'); await key('Enter');
    await page.getByRole('dialog').waitFor();
    await page.locator('#race-code').fill('trial-seed'); await page.getByRole('button',{name:'Go'}).click();
    await ready('map');
    const first = await page.evaluate(()=>({weather:G.State.s.weather,leads:G.State.s.leads,boss:G.State.s.bossPlan,seed:G.State.s.race.seed}));
    assert.equal(first.seed,'TRIAL-SEED');
    await page.reload(); await ready('title');
    await key('ArrowDown'); await key('Enter'); await ready('map');
    assert.equal(await page.evaluate(()=>G.State.s.race.seed),'TRIAL-SEED');
    await page.evaluate(()=>G.Engine.goto('title')); await ready('title');
    await key('Enter'); await key('ArrowDown'); await key('ArrowDown'); await key('Enter');
    await checkModal(); await page.locator('#race-code').fill('trial-seed'); await page.getByRole('button',{name:'Go'}).click(); await ready('map');
    const second = await page.evaluate(()=>({weather:G.State.s.weather,leads:G.State.s.leads,boss:G.State.s.bossPlan,seed:G.State.s.race.seed}));
    assert.deepEqual(second,first);
    await page.evaluate(()=>G.Engine.goto('title')); await ready('title');
    await key('Enter'); await key('ArrowDown'); await key('Enter'); await checkModal(); await ready('map');
    assert.equal(await page.evaluate(()=>G.State.s.race.seed),'DAILY-'+new Date().toISOString().slice(0,10));
    assert.equal(await page.evaluate(()=>G.State.closableLeads().length),1);
    await page.evaluate(()=>G.State.performAction('close',null));
    await page.evaluate(()=>G.Engine.current.endDay());
    await page.waitForTimeout(500); for(let i=0;i<4;i++) await key('Enter');
    await ready('seasonEnd');
    await key('s');
    assert.match(await page.locator('#race-code').inputValue(), /Best sale: \$/);
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'Download image'}).click();
    assert.equal((await download).suggestedFilename(),'realtor-rivals-recap.png');
    await page.getByRole('button',{name:'Back'}).click(); await page.waitForTimeout(500); await key('Enter'); await ready('leaderboard');
    await key('x'); await ready('scoreExchange');
    await key('Enter');
    const code = await page.locator('#race-code').inputValue(); assert.match(code,/^RRB1\./);
    await page.getByRole('button',{name:'Back'}).click(); await page.waitForTimeout(500); await key('ArrowDown'); await key('Enter');
    await page.locator('#race-code').fill('RRB1.invalid'); await page.getByRole('button',{name:'Go'}).click();
    await page.getByRole('status').getByText('That code is not a valid Realtor Rivals scoreboard.').waitFor();
    await page.locator('#race-code').fill(code); await page.getByRole('button',{name:'Go'}).click();
    assert.deepEqual(await page.evaluate(()=>[G.Save.getLeaderboard().length,G.Save.getImportedLeaderboard().length]),[1,1]);
    await page.evaluate(()=>G.Engine.goto('title')); await ready('title');
    await key('Enter'); for(let i=0;i<3;i++) await key('ArrowDown'); await key('Enter'); await ready('select');
    await key('Enter'); await key('Enter'); await ready('raceHandoff'); assert.equal(await page.evaluate(()=>G.State.s.race.player),0);
    await key('Enter'); await ready('map');
    await page.evaluate(()=>G.Engine.current.endDay()); await page.waitForTimeout(475);
    for(let i=0;i<4;i++){if(await page.evaluate(()=>G.Engine.currentName==='raceHandoff'))break; await key('Enter')}
    await ready('raceHandoff'); assert.equal(await page.evaluate(()=>G.State.s.race.player),1);
    await page.reload(); await ready('title'); await key('ArrowDown'); await key('Enter'); await ready('raceHandoff');
    assert.deepEqual(await page.evaluate(()=>[G.State.s.race.player, G.Race.peer().dayOfMonth, G.State.s.dayOfMonth]),[1,2,1]);
    await key('Enter'); await ready('map');
    await page.evaluate(()=>G.Engine.current.endDay()); await page.waitForTimeout(475);
    for(let i=0;i<4;i++){if(await page.evaluate(()=>G.Engine.currentName==='raceHandoff'))break; await key('Enter')}
    await ready('raceHandoff'); assert.deepEqual(await page.evaluate(()=>[G.State.s.race.player,G.State.s.dayOfMonth,G.Race.peer().dayOfMonth]),[0,2,2]);
    assert.deepEqual(errors,[]);
    console.log('PASS: same seed opening and continue; UTC daily closes and shares PNG; code export, reject and import; two local turns, reload and day synchronization.');
  } finally {await b.close()}
})().catch(e=>{console.error(e); process.exitCode=1});
