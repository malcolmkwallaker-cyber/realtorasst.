'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../index.html')).href);
    await page.waitForFunction(() => G.Engine.currentName === 'title' && !G.Engine.fadeDir);
    await page.evaluate(() => { G.Audio.toggleMute(); G.Race.start('seeded', 'PLAYTEST-2-DEMO', 'bridger', 'standard'); });
    await page.waitForFunction(() => G.Engine.currentName === 'map' && !G.Engine.fadeDir);
    const result = await page.evaluate(() => {
      const S = G.State;
      const s = S.s;
      const run = [];
      let open = 0;
      let competitions = 0;
      for (let i = 1; i <= 24; i++) {
        const wins = score => 0.71 + score;
        if (s.pendingBattle) { S.resolveBattle(i % 2 === 0); competitions++; }
        if (i > 1) s.energy = Math.min(s.energy, S.maxEnergy());
        S.runRivalDay();
        for (let turn = 0; turn < 5 && s.energy; turn++) {
          const opts = ['close', 'inspect', 'negotiate', 'offer', 'listing', 'show', 'followup', 'call'];
          const action = opts.find(a => S.actionAvailable(a).ok);
          if (!action) break;
          S.performAction(action, wins((turn % 2) * .08));
        }
        const daily = S.endDay();
        run.push(i);
        if (daily.bossTime) {
          S.resolveBoss(i >= 16);
          competitions++;
        }
        open = Math.max(open, s.rival.homesSold);
      }
      G.Engine.goto('seasonEnd');
      return { run:run.length, comps:competitions, finished:s.seasonOver, standings:S.standings(),
        pvsOpen:open, profiles: G.Profile.unlocked('grandpa'), history: S.seasonDetails().sales.length };
    });
    assert.equal(result.run,24);
    assert.equal(result.comps,9);
    assert.equal(result.finished,true);
    assert.equal(result.profiles,true);
    assert.ok(result.history > 0);
    assert.ok(result.pvsOpen <= 8);
    await page.waitForFunction(() => G.Engine.currentName === 'seasonEnd' && !G.Engine.fadeDir);
    let rec = await page.evaluate(() => G.Save.getLeaderboard()[0]);
    assert.equal(rec.details.seed, 'PLAYTEST-2-DEMO');
    await page.reload();
    await page.waitForFunction(() => G.Engine.currentName === 'title');
    rec = await page.evaluate(() => G.Save.getLeaderboard()[0]);
    assert.equal(rec.details.standings.player.homes, result.standings.player.homes);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
