'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.REALTOR_TEST_URL || 'http://127.0.0.1:8173/';
(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE ? {executablePath: process.env.CHROME_EXECUTABLE} : {}),
    args: ['--autoplay-policy=no-user-gesture-required']
  });
  try {
    for (const [width, height] of [[1280,800],[390,844]]) {
      const page = await browser.newPage({ viewport: {width,height} });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url);
      await page.waitForFunction(() => G.Engine.currentName === 'title' && G.Engine.fadeDir === 0);
      await page.evaluate(() => {
        G.Audio.toggleMute();
        G.State.newGame('bridger','standard');
        G.Engine.set('map', {newDay:true});
      });
      await page.waitForFunction(() => G.Engine.currentName === 'map' && G.Engine.fadeDir === 0);
      // Follow the menu/drive route with a deliberately late arrival step.
      await page.evaluate(() => {
        const m = G.Engine.current;
        m.onMenuPick(m.menu.items.find(i => i.id === 'brad'));
        m.carX = m.carTarget.x - 3.25;
        m.carY = m.carTarget.y;
        m.update(.05);
      });
      await page.waitForFunction(() => !!G.Popup.active);
      const mentor = await page.evaluate(() => ({
        title:G.Popup.active.title, brad: G.State.s.bradUsed,
        jeff: G.Engine.current.mentorItems().find(i=>i.id==='jeff').disabled,
        approved:G.State.s.effects.preapproved,
      }));
      assert.deepEqual(mentor,{title:'CLEAR TO CLOSE!',brad:true,jeff:false,approved:true});
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !G.Popup.active);
      const game = await page.evaluate(() => {
        const S = G.State; const st = S.s; const startingFollowers = st.stats.followers;
        const l = st.leads[0];
        l.stage = 'new';
        const startEnergy = st.energy;
        S.useAbility(l.id);
        const p = { landed: l.stage === 'hot', once: S.useAbility(l.id) === null, cost: startEnergy - st.energy };
        st.abilityUsed = false;
        l.stage = 'pending'; l.issue = true;
        Object.assign(p,{cantWaive:S.useAbility(l.id)===null && l.issue});
        S.performAction('video', 0);
        p.videoNoGain = st.stats.followers === startingFollowers;
        st.energy=0;
        p.noCrashCost = S.performAction('offer',null).lines[0].includes('No energy spent') && st.energy === 0;
        st.energy = 3; l.stage = 'offer'; l.value = 200000; l.issue = false;
        const du = S.performAction('negotiate', 1);
        p.pending = l.stage === 'pending' && du.lines.some(t=>t.includes('PENDING')) && l.value === 210000;
        st.energy = 3; l.issue = true;
        S.performAction('inspect', .95);
        p.inspect = !l.issue;
        const used = new Set();
        for (let i=0;i<120;i++) { const x = S.spawnLead('referral',{force:true}); used.add(x.name); S.removeLead(x); }
        p.unique = used.size;
        p.jeff = S.visitJeff().unlock;
        return p;
      });
      assert.deepEqual(game,{landed:true,once:true,cost:1,cantWaive:true,videoNoGain:true,noCrashCost:true,pending:true,inspect:true,unique:120,jeff:true});
      await page.keyboard.press('p');
      await page.waitForFunction(() => G.Engine.current.mode === 'pipeline');
      await page.keyboard.press('f');
      await page.waitForFunction(() => G.Engine.current.pipeUrgent);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => G.Engine.current.mode === 'menu');
      // Two actual keydown/up edges delivered within one animation frame.
      const rightEdges = await page.evaluate(() => {
        G.Input.endFrame();
        for (let i=0;i<2;i++) for (const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{key:'ArrowDown'}));
        return G.Input.count('ArrowDown');
      });
      assert.equal(rightEdges,2);
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(() => G.Engine.lastError ?? null),null);
      await page.close();
      console.log(width+'x'+height+': mentor arrival/locks, terminal popup input, selective Power Close, zero follower failure, unavailable offer safety, negotiation/inspection, lead uniqueness, pipeline filter, batched key edges');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
