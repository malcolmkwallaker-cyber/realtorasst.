// ============================================================
// scenes/title.js - title screen with menu
// ============================================================
'use strict';

G.Engine.register('title', {
  enter() {
    this.t = 0;
    this.snow = [];
    for (let i = 0; i < 40; i++) {
      this.snow.push({ x: G.rand(0, G.W), y: G.rand(0, G.H), v: G.rand(8, 25), drift: G.rand(-6, 6) });
    }
    this.modes = false;
    this.buildMenu();
    G.Audio.startMusic();
  },

  buildMenu() {
    this.seed = G.Save.load()?.race?.seed;
    const items = this.modes ? [
      { label: 'STANDARD SEASON', id: 'season' },
      { label: 'DAILY CHALLENGE', id: 'daily' },
      { label: 'PLAY A FRIEND SEED', id: 'seeded' },
      { label: 'LOCAL PASS & PLAY', id: 'pass' },
      { label: 'RACE TO 10 SALES', id: 'sprint' },
      { label: 'BACK', id: 'back' },
    ] : [{ label: 'NEW SEASON / MODES', id: 'new' }];
    if (!this.modes) {
    if (G.Save.hasSave()) items.push({ label: 'CONTINUE', id: 'continue' });
    items.push({ label: 'HOW TO PLAY', id: 'howto' });
    items.push({ label: 'LOCAL HALL OF FAME', id: 'leaderboard' });
    items.push({ label: 'ACHIEVEMENTS', id: 'achievements' });
    // Cloud sign-in (only shown once you've configured Supabase in cloud.js)
    if (G.Cloud && G.Cloud.enabled()) {
      items.push({ label: G.Cloud.signedIn() ? 'SIGNED IN' : 'SIGN IN / SAVE', id: 'signin' });
    }
    }
    this.menu = new G.Menu(items, {
      x: G.W / 2 - 73, y: 142, w: 146, rowH: 16,
      onSelect: (it) => {
        if (it.id === 'new' || it.id === 'back') {
          this.modes = it.id === 'new';
          this.buildMenu();
          return;
        }
        if (G.Race.modes.includes(it.id)) {
          this.pickMode(it.id);
          return;
        }
        if (it.id === 'continue') {
          if (!G.Race.resume()) { G.Audio.bad(); this.buildMenu(); }
        }
        if (it.id === 'howto') G.Engine.goto('howto');
        if (it.id === 'leaderboard') G.Engine.goto('leaderboard');
        if (it.id === 'achievements') G.Engine.goto('achievements');
        if (it.id === 'signin') {
          G.Cloud.showSignIn((identity) => {
            // On sign-in, pull any cloud save down so CONTINUE works cross-device.
            if (identity && G.Cloud.enabled()) {
              G.Cloud.pull().then((cloudSave) => {
                if (cloudSave) { try { G.Save.save(cloudSave); } catch (e) {} }
                this.buildMenu();
              }).catch(() => this.buildMenu());
            } else {
              this.buildMenu();
            }
          });
        }
      },
    });
  },

  pickMode(mode, replace = false) {
    if (!replace && G.Save.hasSave()) {
      G.Race.dialog({
        title: 'Start a new game?',
        prompt: 'Your current season will be replaced when the new game begins.',
        extra: ['Start new game', () => {
          const dialog = document.querySelector('.race-dialog');
          dialog.addEventListener('close', () => this.pickMode(mode, true), {once: true});
          dialog.close();
        }],
      });
      return;
    }
    if (mode === 'seeded') {
      G.Race.dialog({
        title: 'Play a friend’s seed',
        prompt: 'Enter the seed to replay the same market and settings.',
        submit: raw => {
          const seed = G.Race.seed(raw);
          if (!seed) return 'Use 1–32 letters, numbers, and hyphens.';
          const setup = G.Race.replay(seed);
          if (!setup) return 'That seed is for local pass-and-play. Choose that mode instead.';
          G.Race.start(setup.mode, seed, setup.char, setup.difficulty);
        },
      });
    } else if (mode === 'daily') {
      G.Race.start(mode, G.Race.dailySeed(), 'bridger', 'standard');
    } else {
      G.Engine.goto('select', {mode});
    }
  },

  update(dt) {
    this.t += dt;
    for (const s of this.snow) {
      s.y += s.v * dt;
      s.x += s.drift * dt;
      if (s.y > G.H) { s.y = -2; s.x = G.rand(0, G.W); }
    }
    if (G.Race.dialogOpen) return;
    if (this.modes && G.Input.cancel()) {
      this.modes = false;
      this.buildMenu();
      return;
    }
    this.menu.update();
  },

  render(ctx) {
    // night sky gradient bands
    ctx.fillStyle = G.C.ink; ctx.fillRect(0, 0, G.W, 120);
    ctx.fillStyle = G.C.navy; ctx.fillRect(0, 120, G.W, 60);
    ctx.fillStyle = G.C.dusk; ctx.fillRect(0, 180, G.W, G.H - 180);

    // stars
    for (let i = 0; i < 30; i++) {
      const sx = (i * 97) % G.W, sy = (i * 41) % 100;
      ctx.fillStyle = (i + Math.floor(this.t * 2)) % 5 === 0 ? G.C.white : G.C.slate;
      ctx.fillRect(sx, sy, 1, 1);
    }

    // northern lights
    for (let x = 0; x < G.W; x += 4) {
      const h = 22 + Math.sin(x * 0.03 + this.t * 1.2) * 10;
      const y = 18 + Math.sin(x * 0.015 + this.t * 0.7) * 8;
      ctx.fillStyle = 'rgba(56,183,100,0.16)';
      ctx.fillRect(x, y, 4, h);
      ctx.fillStyle = 'rgba(115,239,247,0.10)';
      ctx.fillRect(x, y + h * 0.4, 4, h * 0.5);
    }

    // treeline
    for (let x = -4; x < G.W; x += 14) {
      G.drawSprite(ctx, G.Sprites.pine, x, 158, 2);
    }

    // title
    const bounce = Math.sin(this.t * 2) * 2;
    G.UI.text(ctx, 'BRIDGER', G.W / 2 - 64, 48 + bounce, { align: 'center', size: 22, color: '#c0562f', shadow: true });
    G.UI.text(ctx, 'vs', G.W / 2, 56 + bounce, { align: 'center', size: 12, color: G.C.yellow, shadow: true });
    G.UI.text(ctx, 'MALCOLM', G.W / 2 + 66, 48 + bounce, { align: 'center', size: 22, color: G.C.lime, shadow: true });
    G.UI.text(ctx, '- REALTOR RIVALS -', G.W / 2, 80, { align: 'center', size: 12, color: G.C.white, shadow: true });
    G.UI.text(ctx, 'A NORTHERN MINNESOTA SALES SHOWDOWN', G.W / 2, 98, { align: 'center', size: 7, color: G.C.gray });

    const seed = this.seed || G.State.s?.race?.seed;
    G.UI.text(ctx, 'DAILY ' + G.Race.dailySeed() + (seed ? '  /  LAST SEED ' + seed : ''), G.W / 2, 111,
      {align: 'center', size: 6, color: G.C.cyan});
    G.UI.text(ctx, 'v' + G.Race.version, G.W - 5, 6, {align: 'right', size: 7, color: G.C.gray});

    // characters flanking the menu
    const hop = Math.abs(Math.sin(this.t * 3)) * 3;
    G.drawSprite(ctx, G.Sprites.bridger, 120, 190 - hop, 3);
    G.drawSprite(ctx, G.Sprites.malcolm, 318, 190 - (3 - hop), 3, true);
    G.drawSprite(ctx, G.Sprites.soldSign, 90, 216, 2);
    G.drawSprite(ctx, G.Sprites.soldSign, 372, 216, 2);

    this.menu.render(ctx);

    // snow on top
    ctx.fillStyle = G.C.white;
    for (const s of this.snow) ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);

    G.UI.text(ctx, G.CT('ARROWS/WASD + ENTER  -  OR JUST CLICK  -  [M] MUTE', 'TAP TO PLAY  -  BEST IN LANDSCAPE'), G.W / 2, G.H - 10, { align: 'center', size: 7, color: G.C.slate });
  },
});
