const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = require('node:url').pathToFileURL(require('node:path').join(__dirname, '../index.html')).href;
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-gpu','--disable-background-networking']});
  const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try {
    const ready = n=>page.waitForFunction(n=>window.G?.Engine?.currentName===n&&G.Engine.fadeDir===0,n,{timeout:7000});
    const tap = async (x,y) => {
      const el=page.locator('canvas#game'), rect=await el.boundingBox();
      const logical=await page.evaluate(()=>[G.W,G.H]);
      await page.touchscreen.tap(rect.x+x*rect.width/logical[0],rect.y+y*rect.height/logical[1]);
      await page.waitForTimeout(100);
    };
    await page.goto(url); await ready('title');
    await tap(240,150); await tap(240,182);
    await page.locator('#race-code').fill('inv lid'); await page.getByRole('button',{name:'Go'}).tap();
    await page.getByRole('status').getByText('Use 1–32 letters, numbers, and hyphens.').waitFor();
    await page.locator('#race-code').fill('rr1-s12-sam-e1'); await page.getByRole('button',{name:'Go'}).tap();
    await ready('map');
    assert.deepEqual(await page.evaluate(()=>[G.State.s.race.seed, G.State.s.charId, G.State.s.difficulty]),['RR1-S12-SAM-E1','malcolm','hard']);
    const outcomes=await page.evaluate(() => {
      const open = () => {
        G.Race.start('seeded','WEATHER-RNG','bridger','standard');
        const results=[];
        for(let i=0;i<4;i++) {
          const today=G.State.s.weather;
          const r=G.State.endDay();
          results.push([today,r.eventText,G.State.s.leads.map(l=>[l.id,l.name,l.stage,l.value])]);
        }
        return results;
      };
      return [open(),open()];
    });
    assert.deepEqual(outcomes[0],outcomes[1]);
    const passResult=await page.evaluate(() => {
      G.Race.start('pass','PRACTICE-MATCH','bridger','standard');
      const games=G.Race.comparisons;
      const days=[];
      for(let attempt=0;attempt<48;attempt++){
        const s=G.State.s;
        days.push([s.race.player,G.State.totalDay()]);
        const r=G.State.endDay();
        const end=r.bossTime ? G.State.resolveBoss(false) : r;
        if(attempt===47) s.stats.homesSold=2;
        G.Race.endTurn(end.seasonOver?'seasonEnd':'map',{newDay:true});
      }
      return {days, a:games.players[0].seasonOver,b:games.players[1].seasonOver, board:G.Save.getLeaderboard(),save:G.Save.hasSave()};
    });
    assert.deepEqual(passResult.days.slice(-4),[[0,23],[1,23],[0,24],[1,24]]);
    assert.equal(passResult.a,true); assert.equal(passResult.b,true); assert.equal(passResult.save,false);
    assert.deepEqual(passResult.board.map(e=>[e.name,e.homesSold,e.won]),[['MALCOLM',2,true],['BRIDGER',0,false]]);
    const sprint=await page.evaluate(() => {
      G.Race.start('sprint','SPRINT-TEST','bridger','standard');
      const s=G.State.s; s.stats.homesSold=10;
      const r=G.State.endDay();
      return {seasonOver:s.seasonOver,bossTime:r.bossTime,day:G.State.totalDay()};
    });
    assert.deepEqual(sprint,{seasonOver:true,bossTime:false,day:1});
    assert.deepEqual(errors,[]);
    console.log('PASS: portrait tap and validation, setup-preserving seed, seeded 4-day streams, 48 alternating turns/boss transition/final archiving, and sprint end at 10.');
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
