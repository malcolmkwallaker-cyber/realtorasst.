'use strict';
// Run from game root: PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/path/to/chrome node tests/minigames-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const canvas = page.locator('canvas');
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(() => G.Engine.currentName === 'title');
  const scene = () => page.evaluate(() => G.Engine.current.phase);
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000 });
  const key = (k = 'Enter') => page.keyboard.press(k);
  const xy = async (x, y) => {
    const box = await canvas.boundingBox();
    return [box.x + x * box.width / 480, box.y + y * box.height / 270];
  };
  const click = async (x, y) => page.mouse.click(...await xy(x, y));
  const set = async (name, actionId = '') => {
    await page.evaluate(([name, actionId]) => {
      G.Popup.active = null;
      G.Popup.queue = [];
      G.State.newGame('bridger', 'standard');
      G.Engine.set(name, { actionId });
    }, [name, actionId]);
    await wait(() => G.Engine.fadeDir === 0);
  };
  const intro = async () => {
    assert.equal(await scene(), 'intro');
    await key();
    await wait(() => G.Engine.current.phase === 'play');
  };

  await set('callGame', 'call');
  await intro();
  // Start with a genuine rendered needle, then issue hardware-style keyboard input.
  await wait(() => { const c = G.Engine.current; return c.needle > c.zone.start + .035 && c.needle < c.zone.start + .08; });
  await key();
  await wait(() => G.Engine.current.hits === 1);
  await wait(() => { const c = G.Engine.current; return c.calls === 1 && !c.locked; });
  await page.evaluate(() => {
    const c = G.Engine.current;
    c.needle = c.zone.start - .028;
    c.speed = 0;
  });
  await key();
  await wait(() => G.Engine.current.callbacks === 1);
  await wait(() => G.Engine.current.calls === 2);
  await key();
  await wait(() => G.Engine.current.phase === 'done');
  assert.equal(await page.evaluate(() => G.Engine.current.score), 0.5);
  await wait(() => G.Engine.currentName === 'map' && !!G.Popup.active);

  await set('textGame', 'text');
  await intro();
  for (let round = 0; round < 4; round++) {
    await wait(r => G.Engine.current.round === r && !G.Engine.current.answered, round);
    const i = await page.evaluate(() => G.Engine.current.opts.findIndex(x => x.ok));
    // Correct late in patience window should still count in full.
    if (round === 0) await page.evaluate(() => { G.Engine.current.timer = .3; });
    await click(160, 125 + i * 30);
  }
  await wait(() => G.Engine.current.phase === 'done');
  assert.deepEqual(await page.evaluate(() => [G.Engine.current.score, G.Engine.current.grade]), [1, 'S']);
  await wait(() => G.Engine.currentName === 'map' && !!G.Popup.active);

  await set('listingGame');
  await intro();
  await wait(() => G.Engine.current.state === 'input');
  await key('r');
  await wait(() => G.Engine.current.state === 'show' && G.Engine.current.replays === 0);
  await wait(() => G.Engine.current.state === 'input');
  const codes = await page.evaluate(() => G.Engine.current.seq);
  for (const code of codes) { await key(code); await page.waitForTimeout(45); }
  await wait(() => G.Engine.current.done === 1);

  await set('showGame');
  await intro();
  for (let n = 0; n < 6; n++) {
    await wait(i => !!G.Engine.current.active && G.Engine.current.idx === i + 1, n);
    const { x, y } = await page.evaluate(() => G.Engine.current.active);
    await click(x, y);
  }
  await wait(() => G.Engine.current.phase === 'done');
  assert.equal(await page.evaluate(() => G.Engine.current.hits), 6);

  await set('videoGame');
  await intro();
  for (let n = 0; n < 14; n++) {
    await wait(i => { const c = G.Engine.current; return c.notes[i].t - c.playT < .16; }, n);
    const lane = await page.evaluate(i => G.Engine.current.notes[i].lane, n);
    if (n % 2) await click(140 + lane * 100, 200);
    else await key(['ArrowLeft','ArrowDown','ArrowRight'][lane]);
  }
  await wait(() => G.Engine.current.phase === 'done');
  assert.equal(await page.evaluate(() => G.Engine.current.hits), 14);

  await set('negotiateGame');
  await intro();
  await page.evaluate(() => { const c = G.Engine.current; c.phase2 = 'listen'; c.phaseT = 2; c.bar = .65; });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => G.Engine.current.bar), .65);
  await page.evaluate(() => { const c = G.Engine.current; c.phase2 = 'talk'; c.phaseT = 2; });
  for (let i = 0; i < 7; i++) { await key('Space'); await page.waitForTimeout(30); }
  await wait(() => G.Engine.current.phase === 'done');
  assert.equal(await page.evaluate(() => G.Engine.current.score), 1);

  await set('openHouseGame');
  await intro();
  await page.mouse.move(...await xy(360, 190));
  await wait(() => G.Engine.current.px > 350);
  assert.equal(await page.evaluate(() => G.Engine.current.MAX), 10);
  assert.ok(await page.evaluate(() => {
    const c = G.Engine.current;
    G.State.s.weather = 'rain';
    c.init();
    return c.turnout < 0 && c.weatherName === 'HEAVY RAIN';
  }));

  await set('followupGame');
  assert.equal(await page.evaluate(() => G.Engine.current.max), 3);
  const months = await page.evaluate(() => {
    const c = G.Engine.current;
    return [1, 2].map(month => {
      G.State.s.month = month;
      c.init();
      return { max: c.max, patience: c.patience, fresh: c.rounds.filter(r => !G.Data.FOLLOWUP_ROUNDS.includes(r)).length };
    });
  });
  assert.deepEqual(months, [{ max: 4, patience: 10, fresh: 2 }, { max: 5, patience: 9, fresh: 3 }]);
  await intro();

  await set('boss');
  await page.waitForTimeout(520);
  await key();
  await wait(() => G.Engine.current.phase === 'round');
  await wait(() => { const c = G.Engine.current; return c.needle > c.zone.start+.03 && c.needle < c.zone.start+.08; });
  await key('Space');
  await wait(() => G.Engine.current.playerWins === 1);
  await wait(() => G.Engine.current.phase === 'round' && G.Engine.current.roundType === 'decision');
  const answer = await page.evaluate(() => G.Engine.current.options.findIndex(x => x.ok));
  await click(160, 172 + answer * 27);
  await wait(() => G.Engine.current.playerWins === 2);

  await set('battle');
  await page.waitForTimeout(520);
  await key();
  for (let r = 0; r < 2; r++) {
    await wait(i => G.Engine.current.phase === 'choice' && G.Engine.current.round === i, r);
    const idx = await page.evaluate(() => G.Engine.current.opts.findIndex(x => x.ok));
    await click(160, 142 + idx * 30);
  }
  await wait(() => G.Engine.current.phase === 'simon' && G.Engine.current.simonState === 'input');
  await click(230, 221);
  await wait(() => G.Engine.current.simonState === 'show' && G.Engine.current.replays === 0);
  await wait(() => G.Engine.current.simonState === 'input');
  for (const code of await page.evaluate(() => G.Engine.current.seq)) {
    await key(code);
    await page.waitForTimeout(45);
  }
  await wait(() => G.Engine.current.wins === 3);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  mobile.on('pageerror', e => errors.push(String(e)));
  mobile.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await mobile.goto(pathToFileURL(path.resolve('index.html')).href);
  await mobile.waitForFunction(() => G.Engine.currentName === 'title');
  await mobile.evaluate(() => {
    G.State.newGame('bridger', 'standard');
    G.Engine.set('showGame', { actionId: 'show' });
  });
  await mobile.waitForFunction(() => G.Engine.fadeDir === 0);
  const tap = async (x, y) => {
    const box = await mobile.locator('canvas').boundingBox();
    const h = await mobile.evaluate(() => G.H);
    await mobile.touchscreen.tap(box.x + x * box.width / 480, box.y + y * box.height / h);
  };
  await tap(240, 172);
  await mobile.waitForFunction(() => G.Engine.current.phase === 'play' && !!G.Engine.current.active);
  const target = await mobile.evaluate(() => G.Engine.current.active);
  await tap(target.x, target.y);
  await mobile.waitForFunction(() => G.Engine.current.hits === 1);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('Browser: cold call callback, Thumb Storm S-rank, pitch/battle replay, Grand Tour clicks, 14 rhythm hits, Deal Duel, weather/mouse open house, May/June Follow-Up progression, boss timing + decision, portrait touch Grand Tour.');
})().catch(e => { console.error(e); process.exit(1); });
