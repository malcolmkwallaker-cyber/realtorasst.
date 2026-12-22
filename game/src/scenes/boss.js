// ============================================================
// scenes/boss.js - month-end boss showdown vs a top local agent
// Best-of-N skill clashes: stop the needle in the green zone.
// Your stats & upgrades widen the zone; boss gimmicks fight back.
// ============================================================
'use strict';

// Shared presentation for the two kinds of head-to-head event.
G.Duel = {
  text(ctx, label, y, size = 11, color = G.C.white, maxWidth = 425, x = 240) {
    G.UI.text(ctx, label, x, y, { align: 'center', size, color, shadow: true, maxWidth });
  },

  stage(ctx, title, rival, score, subtitle, t) {
    const A = G.Art, C = G.C;
    const offset = (G.H - 270) / 2;
    A.backdrop(ctx, .82);
    ctx.fillStyle = A.gradient(ctx, 0, G.H, ['#100c3470', '#18164024', '#090e2ab0']);
    ctx.fillRect(0, 0, 480, G.H);
    ctx.save();
    ctx.translate(0, offset);
    A.bevel(ctx, 100, 12, 280, 75, '#0a1536ed', '#6779a1', 8);
    A.type(ctx, title, 240, 28, 14, C.yellow, 265);
    A.type(ctx, score, 240, 53, 20, C.white, 261);
    this.text(ctx, subtitle, 70, 10, C.cyan, 263);
    for (const [x, ch, tint] of [[13, G.State.char(), C.cyan], [389, rival, '#ff9277']]) {
      A.bevel(ctx, x, 8, 78, 84, A.gradient(ctx, 8, 84, [tint, '#1a2049']), tint);
      if (ch.id === 'malcolm' || ch.id === 'bridger') {
        ctx.save();
        if ((ch.id === 'malcolm') === (x === 13)) {
          ctx.translate(2 * x + 78, 0); ctx.scale(-1, 1);
        }
        A.portrait(ctx, ch.id, x + 2, 10, 74, 64);
        ctx.restore();
      } else {
        const sp = G.Sprites[ch.sprite], scale = Math.min(3.5, 65 / sp.width, 58 / sp.height);
        const lift = G.Engine.reducedMotion ? 0 : Math.sin(t * 3) * 2;
        ctx.fillStyle = '#0c123690'; ctx.fillRect(x + 20, 66, 38, 4);
        G.drawSprite(ctx, sp, x + 39 - sp.width * scale / 2, 68 - sp.height * scale + lift, scale, x > 240);
      }
      A.bevel(ctx, x + 1, 74, 76, 17, '#0a1430', tint);
      A.type(ctx, x === 13 ? 'YOU' : rival.skills ? 'BOSS' : ch.name, x + 39, 82, 9, tint, 71);
    }
    A.bevel(ctx, 13, 101, 454, 158, '#091734ee', '#5374a0', 6);
    ctx.restore();
  },

  button(ctx, label, y = 216) {
    G.Art.button(ctx, label + G.CT('   [Enter]', ''), 123, y, 234, 29, true, 'play');
  },

  // Keep the target readable without relying solely on red and green.
  meter(ctx, scene, y = 157) {
    const A = G.Art, C = G.C, x = 46, w = 388;
    const start = x + w * scene.zone.start, width = w * scene.zone.width;
    const needle = x + w * scene.needle;
    A.bevel(ctx, x - 4, y - 5, w + 8, 35, '#060e27', '#6386b2');
    ctx.fillStyle = A.gradient(ctx, y, 25, ['#73284c', '#ac3e56']);
    ctx.fillRect(x, y, w, 25);
    for (let i = 1; i < 30; i++) {
      ctx.fillStyle = '#ffffff50';
      ctx.fillRect(x + i * w / 30, y, .75, i % 5 ? 3 : 6);
    }
    ctx.fillStyle = '#b4ffc4'; ctx.fillRect(start, y, width, 25);
    ctx.fillStyle = '#20bb81'; ctx.fillRect(start + 2, y + 2, width - 4, 21);
    A.icon(ctx, 'star', start + width / 2, y + 12, C.ink, 12);
    ctx.fillStyle = C.ink; ctx.fillRect(needle - 3, y - 8, 6, 41);
    ctx.fillStyle = C.white; ctx.fillRect(needle - 1.5, y - 7, 3, 39);
    A.bevel(ctx, needle - 6, y - 11, 12, 7, C.yellow, C.ink, 2);
  },

  advance(scene, dt) {
    scene.needle += scene.dir * scene.speed * dt;
    if (scene.needle > 1) { scene.needle = 2 - scene.needle; scene.dir = -1; }
    if (scene.needle < 0) { scene.needle *= -1; scene.dir = 1; }
  },
};

G.Engine.register('boss', {
  enter() {
    this.t = 0;
    this.boss = G.State.currentBoss();
    this.phase = 'intro';
    this.round = 0;
    this.playerWins = 0;
    this.bossWins = 0;
    this.flash = null;
    this.particles = new G.Particles();
    this.needle = 0;
    this.dir = 1;
    this.locked = false;
    G.Audio.stopMusic();
    G.Audio.thud();
  },

  exit() { G.Audio.startMusic(); },

  // How much a skill widens your green zone (0..~0.14)
  skillBonus(skill) {
    const s = G.State.s;
    const has = (u) => G.State.has(u);
    let b = 0;
    switch (skill) {
      case 'PROSPECTING':
        if (has('crm')) b += 0.05;
        if (has('website') || has('seo')) b += 0.03;
        b += Math.min(0.05, s.stats.leadsReceived / 400);
        break;
      case 'MARKETING':
        if (has('camera')) b += 0.03;
        if (has('social') || has('tiktok')) b += 0.04;
        if (has('marketing') || has('marketingdir')) b += 0.04;
        b += Math.min(0.04, s.stats.followers / 30000);
        break;
      case 'NEGOTIATION':
        b += (G.State.char().negotiateBonus || 0) * 0.4;
        b += Math.min(0.04, s.stats.homesSold / 250);
        break;
      case 'CLIENT SERVICE':
        b += s.stats.happiness / 1200;
        b += Math.min(0.03, s.stats.reviews / 300);
        b += s.stats.reputation / 2000;
        break;
      case 'SPEED':
        if (has('vehicle') || has('luxsuv')) b += 0.04;
        if (has('ai')) b += 0.04;
        if (has('assistant')) b += 0.03;
        break;
      case 'STRATEGY':
        b += Object.keys(s.upgrades).length * 0.008;
        break;
    }
    return Math.min(0.14, b);
  },

  startRound() {
    this.skill = this.boss.skills[this.round % this.boss.skills.length];
    const gim = this.boss.gimmick || {};
    this.bonus = this.skillBonus(this.skill);
    const width = G.clamp((.33 - this.boss.difficulty * .20 + this.bonus) * (gim.zone || 1), .16, .4);
    this.zone = { start: G.rand(.2, .8 - width), width };
    this.origin = this.zone.start;
    this.sweep = this.skill === 'MARKETING' || this.skill === 'STRATEGY';
    this.speed = (.7 + this.boss.difficulty * .54 + .055 * this.round) *
      (gim.speed || 1) * (this.skill === 'SPEED' ? 1.13 : 1);
    if (G.State.s.difficulty === 'casual') this.speed *= .82;
    this.needle = this.round % 2;
    this.dir = this.needle ? -1 : 1;
    this.locked = false;
    this.phase = 'round';
    this.flash = null;
    this.t = 0;
    G.Audio.ring();
  },

  update(dt) {
    this.t += dt;
    this.particles.update(dt);
    const pressed = G.Input.confirm() || G.Input.mouse.clicked;
    if (this.phase === 'intro') {
      if (this.t > .18 && pressed) this.startRound();
      return;
    }
    if (this.phase === 'round') {
      if (this.locked || this.t < .25) return;
      if (!pressed) {
        G.Duel.advance(this, dt);
        if (this.sweep && !G.Engine.reducedMotion) this.zone.start = this.origin + Math.sin(this.t * 2.8) * .09;
        return;
      }
      // Judge the position the player actually saw on the last frame.
      this.locked = true;
      const hit = this.needle >= this.zone.start && this.needle <= this.zone.start + this.zone.width;
      if (hit) {
        this.playerWins++;
        const perfect = Math.abs(this.needle - this.zone.start - this.zone.width / 2) < this.zone.width * .16;
        this.flash = { text: perfect ? 'PERFECT!' : 'ROUND WON!', color: G.C.lime };
        this.particles.spawn(46 + this.needle * 388, 163, { count: perfect ? 40 : 19, colors: [G.C.lime, G.C.yellow, G.C.cyan] });
        G.Audio.great(); G.Input.vibrate(14);
      } else {
        this.bossWins++;
        const loss = Math.min(G.State.s.cash, this.boss.gimmick?.loseCash || 0);
        G.State.s.cash -= loss;
        this.flash = { text: 'BOSS SCORES' + (loss ? '   −' + G.money(loss) : ''), color: '#ff9277' };
        G.Engine.shake = 3; G.Input.vibrate(38); G.Audio.thud();
      }
      G.Engine.after(() => {
        this.round++;
        const need = Math.floor(this.boss.rounds / 2) + 1;
        // Tied four- and six-round matches get a deciding shot.
        if (this.playerWins >= need || this.bossWins >= need) {
          this.phase = 'result'; this.t = 0; this.flash = null;
          if (this.playerWins > this.bossWins) G.Audio.fanfare(); else G.Audio.sadTromb();
        } else this.startRound();
      }, 970);
      return;
    }
    if (this.phase === 'result' && this.t >= .45 && pressed) {
      const won = this.playerWins > this.bossWins;
      const res = G.State.resolveBoss(won);
      G.Popup.show({
        title: won ? 'SHOWDOWN WON!' : 'SHOWDOWN LOST',
        lines: res.lines,
        color: won ? G.C.green : G.C.red,
        onClose: () => {
          if (res.seasonOver) G.Engine.goto('seasonEnd');
          else G.Engine.goto('map', { newDay: true });
        },
      });
    }
  },

  render(ctx) {
    const b = this.boss, A = G.Art, C = G.C, D = G.Duel;
    const need = Math.floor(b.rounds / 2) + 1, intro = this.phase === 'intro';
    const title = b.final ? 'FINAL SHOWDOWN' : 'MONTH-END SHOWDOWN';
    const prize = G.money(b.reward.cash) + ' BONUS';
    const round = this.round === b.rounds ? 'TIEBREAKER' : 'ROUND ' + (this.round + 1);
    D.stage(ctx, intro ? title : b.name, b, intro ? b.name : this.playerWins + '  VS  ' + this.bossWins,
      intro ? 'FIRST TO ' + need + '  /  WIN A ' + prize : 'FIRST TO ' + need + '   /   ' + prize, this.t);
    ctx.save(); ctx.translate(0, (G.H - 270) / 2);
    if (intro) {
      D.text(ctx, '“' + b.taunt + '”', 112, 12, C.yellow);
      const lines = G.UI.wrap(ctx, b.intro.join(' '), 418, 10);
      lines.forEach((line, i) => D.text(ctx, line, 133 + i * 11, 10, C.gray));
      D.text(ctx, 'Stop the needle on the green star zone. You can wait for another pass.', 174, 11);
      D.text(ctx, 'Lose the showdown and your rival gets one more sale.', 190, 10, '#ffab93');
      D.button(ctx, 'TAKE THEM ON');
    } else if (this.phase === 'round') {
      A.type(ctx, round + '   /   ' + this.skill, 240, 123, 14, C.yellow);
      D.meter(ctx, this);
      if (this.flash) A.type(ctx, this.flash.text, 240, 220, 18, this.flash.color);
      else {
        const hint = this.sweep && !G.Engine.reducedMotion ? 'Moving target' : this.skill === 'SPEED' ? 'Fast needle' : 'Stop inside the green zone';
        const bonus = Math.round(this.bonus * (b.gimmick?.zone || 1) * 100);
        D.text(ctx, hint + (bonus ? '   /   Your skills add ' + bonus + '% of the meter' : ''), 198, 10, C.cyan);
        D.button(ctx, G.CT('STOP NEEDLE', 'TAP TO STOP'), 220);
      }
    } else {
      const won = this.playerWins > this.bossWins;
      A.type(ctx, won ? 'SHOWDOWN WON!' : 'BOSS WINS', 240, 139, 23, won ? C.lime : '#ff947d');
      D.text(ctx, won ? 'You earned the ' + G.money(b.reward.cash) + ' bonus!' : 'Your rival gets another sale.', 166, 13);
      D.button(ctx, won ? 'CLAIM REWARD' : 'CONTINUE');
    }
    this.particles.render(ctx);
    ctx.restore();
  },
});
