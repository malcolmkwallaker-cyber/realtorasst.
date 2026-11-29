const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const location = process.argv[2] || require('node:url').pathToFileURL(require('node:path').join(__dirname, '../index.html')).href;
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
  args:['--no-first-run','--allow-file-access-from-files']});
 try {
 for (const dims of [{width:1280,height:720}, {width:375,height:812}]) {
  const page=await browser.newPage({ viewport:dims, isMobile:dims.width<500, hasTouch:dims.width<500 });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(location);
  const scene = name => page.waitForFunction(n=>G.Engine.currentName===n&&G.Engine.fade===0, name);
  await scene('title');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>G.Engine.current.modes);
  await page.keyboard.press('Enter'); await scene('select');
  await page.keyboard.press('Enter'); await page.waitForFunction(()=>G.Engine.current.phase==='difficulty');
  await page.keyboard.press('Enter'); await scene('map');
  await page.evaluate(()=>{
   const st=G.State.s;
   const late=G.State.spawnLead('firsttime',{force:true,stage:'pending'});
   late.delay=2; late.value=510500; late.name='The Browser Smoke Testers';
   st.month=2;st.dayOfMonth=9;st.bossIndex=2;st.pendingBoss=true;
   const b=G.State.resolveBoss(true);
   if (!b.seasonOver) throw new Error('Season not finished');
   G.Engine.goto('seasonEnd');
  });
  await scene('seasonEnd');
  assert.equal(await page.evaluate(()=>G.Engine.current.details.bestSale.value),510500);
  await page.waitForTimeout(400);
  await page.keyboard.press('t'); await scene('seasonLog');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>G.Engine.current.tab===1);
  assert.equal(await page.evaluate(()=>G.Engine.current.tab),1);
  assert.match(await page.evaluate(()=>G.Engine.current.rows()[0]), /\$510,500/);
  await page.keyboard.press('Escape'); await scene('seasonEnd');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await scene('leaderboard');
  assert.equal(await page.evaluate(()=>G.Engine.current.entries.length),1);
  await page.reload(); await scene('title');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  await page.keyboard.press('Enter'); await scene('leaderboard');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await scene('seasonLog');
  assert.equal(await page.evaluate(()=>G.Engine.current.data.bestSale.name),'The Browser Smoke Testers');
  if (process.env.SCREENSHOT_DIR) await page.screenshot({path: require('node:path').join(process.env.SCREENSHOT_DIR, 'rivals-season-notebook-'+dims.width+'.png')});
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Browser start, recap, notebook, Hall details after reload pass '+dims.width+'x'+dims.height);
 }
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
