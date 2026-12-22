// ============================================================
// scenes/battle.js - HEAD-TO-HEAD LISTING BATTLE
// Both agents pitch the same seller. Four rounds:
// dialogue, market knowledge, presentation, negotiation.
// ============================================================
'use strict';

G.Engine.register('battle', {
  enter() {
    this.t = 0;
    this.phase = 'intro';     // intro | choice | simon | needle | result
    this.round = 0;           // 0 dialogue, 1 market, 2 presentation, 3 negotiation
    this.wins = 0;
    this.losses = 0;
    this.flash = null;
    this.particles = new G.Particles();
    this.rival = G.State.rivalChar();
    G.Audio.stopMusic();
    G.Audio.ring();
  },

  exit() { G.Audio.startMusic(); },

  ROUND_NAMES: ['DIALOGUE', 'MARKET KNOWLEDGE', 'PRESENTATION', 'NEGOTIATION'],

  // The clickable pad always mirrors the current logical canvas height.
  pads() {
    return ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'].map((key, i) => ({
      key, x: 68 + i * 88, y: 186 + (G.H - 270) / 2, w: 80, h: 41,
    }));
  },

  startRound() {
    this.t = 0;
    this.flash = null;
    this.tip = null;
    if (this.round < 2) {
      const pool = this.round ? G.Data.BATTLE.market : G.Data.BATTLE.dialogue;
      this.q = G.choice(pool);
      this.opts = G.shuffle([this.q.good, ...this.q.bad]);
      this.sel = 0;
      this.mx = G.Input.mouse.x; this.my = G.Input.mouse.y;
      this.timer = this.limit = G.State.s.difficulty === 'casual' ? 18 : 12;
      this.phase = 'choice';
    } else if (this.round === 2) {
      const dirs = this.pads().map(pad => pad.key);
      this.seq = Array.from({ length: 4 }, () => G.choice(dirs));
      this.showIdx = -1;
      this.showTimer = .6;
      this.inputIdx = 0;
      this.simonState = 'show';
      this.phase = 'simon';
    } else {
      const bonus = (G.State.char().negotiateBonus || 0) * .3 + G.State.s.stats.reputation / 1500;
      const width = G.clamp(.2 + bonus, .15, .34);
      this.zone = { start: G.rand(.2, .8 - width), width };
      this.needle = 0; this.dir = 1;
      this.speed = G.State.s.difficulty === 'casual' ? 1.02 : 1.27;
      this.phase = 'needle';
    }
  },

  roundOver(won) {
    if (won) {
      this.wins++; G.Audio.good(); G.Input.vibrate(12);
      this.particles.spawn(240, 171, { count: 24, colors: [G.C.yellow, G.C.cyan, G.C.lime] });
    } else {
      this.losses++; G.Audio.bad(); G.Input.vibrate(28);
    }
    this.flash = { text: won ? 'ROUND WON!' : this.rival.name + ' TAKES IT!', color: won ? G.C.lime : '#ff947d' };
    if (this.phase === 'choice') this.tip = this.q.good;
    if (this.phase === 'simon') this.tip = 'Sequence   /   ' + this.seq.map(k => k.slice(5)).join('   •   ');
    this.phase = 'between';
    G.Engine.after(() => {
      this.round++;
      if (this.round < 4) { this.startRound(); return; }
      this.phase = 'result';
      this.t = 0;
      this.won = this.wins > this.losses || (this.wins === this.losses && G.State.s.stats.reputation >= 50);
      if (this.won) G.Audio.fanfare(); else G.Audio.sadTromb();
    }, !won && this.tip ? 1950 : 1150);
  },

  update(dt) {
    this.t += dt;
    this.particles.update(dt);
    const I = G.Input;
    const pressed = I.confirm() || I.mouse.clicked;
    if (this.phase === 'intro') {
      if (this.t > .18 && pressed) { G.Audio.select(); this.startRound(); }
      return;
    }

    if (this.phase === 'choice') {
      this.timer -= dt;
      if (this.timer <= 0) { this.roundOver(false); return; }
      if (this.t < .15) return;
      if (I.up())   { this.sel = (this.sel + 2) % 3; G.Audio.move(); }
      if (I.down()) { this.sel = (this.sel + 1) % 3; G.Audio.move(); }
      let picked = I.confirm() ? this.sel : -1;
      for (let i = 0; i < 3; i++) {
        const y = 138 + (G.H - 270) / 2 + i * 32;
        if (I.inRect(32, y, 416, 28)) {
          if (!I.touch && (this.mx !== I.mouse.x || this.my !== I.mouse.y)) this.sel = i;
          if (I.mouse.clicked) picked = i;
        }
        if (I.p(String(i + 1))) picked = i;
      }
      this.mx = I.mouse.x; this.my = I.mouse.y;
      if (picked >= 0) this.roundOver(this.opts[picked] === this.q.good);
      return;
    }

    if (this.phase === 'simon') {
      if (this.simonState === 'show') {
        this.showTimer -= dt;
        if (this.showTimer <= 0) {
          this.showIdx++;
          if (this.showIdx >= this.seq.length) this.simonState = 'input';
          else {
            this.showTimer = this.showIdx === this.seq.length - 1 ? 1 : .63;
            G.Audio.beep(this.tone(this.seq[this.showIdx]), .24, 'triangle', .16);
          }
        }
        return;
      }
      const keys = { ArrowUp: I.up(), ArrowDown: I.down(), ArrowLeft: I.left(), ArrowRight: I.right() };
      const pad = this.pads().find(p => keys[p.key] || I.clickedRect(p.x, p.y, p.w, p.h));
      if (pad) {
        if (pad.key !== this.seq[this.inputIdx]) { this.roundOver(false); return; }
        G.Audio.beep(this.tone(pad.key), .18, 'triangle', .15);
        this.inputIdx++;
        if (this.inputIdx === this.seq.length) this.roundOver(true);
      }
      return;
    }

    if (this.phase === 'needle') {
      if (this.t < .28) return;
      if (!pressed) G.Duel.advance(this, dt);
      else this.roundOver(this.needle >= this.zone.start && this.needle <= this.zone.start + this.zone.width);
      return;
    }

    if (this.phase === 'result' && this.t > .45 && pressed) {
      const res = G.State.resolveBattle(this.won);
      G.Popup.show({
        title: this.won ? 'LISTING BATTLE WON!' : 'LISTING BATTLE LOST',
        lines: res.lines,
        color: this.won ? G.C.green : G.C.red,
        onClose: () => G.Engine.goto('map', { newDay: false }),
      });
    }
  },

  tone(key) {
    return { ArrowLeft: 392, ArrowDown: 523, ArrowRight: 659, ArrowUp: 784 }[key];
  },

  arrow(ctx, key, x, y, color) {
    const turn = { ArrowLeft: 3, ArrowUp: 0, ArrowRight: 1, ArrowDown: 2 }[key];
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn * Math.PI / 2);
    ctx.fillStyle = color;
    ctx.fillRect(-2.5, -6, 5, 15);
    for (let i = 0; i < 5; i++) ctx.fillRect(-2 - i * 2, -10 + i * 2, 4 + i * 4, 2.1);
    ctx.restore();
  },

  render(ctx) {
    const A = G.Art, C = G.C, D = G.Duel, rep = G.State.s.stats.reputation;
    const intro = this.phase === 'intro', result = this.phase === 'result';
    const count = Math.min(this.round + 1, 4);
    const sub = intro || result ? 'YOUR REPUTATION   /   ' + rep + ' OF 100'
      : 'ROUND ' + count + ' OF 4   /   ' + this.ROUND_NAMES[count - 1];
    D.stage(ctx, 'LISTING BATTLE', this.rival, intro ? 'ONE LISTING. TWO AGENTS.' : this.wins + '  VS  ' + this.losses, sub, this.t);
    const offset = (G.H - 270) / 2;
    ctx.save(); ctx.translate(0, offset);
    if (intro) {
      A.type(ctx, 'WIN THE PITCH', 240, 125, 17, C.yellow);
      D.text(ctx, this.rival.name + ' pulled in right behind you. The sellers want both pitches.', 144, 12);
      D.text(ctx, 'Win the listing or your rival scores a sale.', 164, 12, C.cyan);
      D.text(ctx, 'Tied after 4 rounds? You need 50 reputation to win.', 184, 11, C.gray);
      D.button(ctx, 'START PITCH');
    } else if (this.phase === 'choice') {
      D.text(ctx, this.q.prompt, 111, 12);
      G.UI.bar(ctx, 32, 128, 416, 5, this.timer / this.limit, this.timer < 3 ? C.orange : C.cyan);
      this.opts.forEach((answer, i) => {
        const y = 138 + i * 32, picked = this.sel === i;
        A.bevel(ctx, 32, y, 416, 28, picked ? '#254f8c' : C.navy, picked ? C.yellow : '#607fa8');
        A.type(ctx, String(i + 1), 48, y + 14, 12, picked ? C.yellow : C.cyan);
        G.UI.text(ctx, answer, 64, y + 8, { size: 11, maxWidth: 374, color: C.white });
      });
      D.text(ctx, G.CT('Click an answer, press 1 to 3 or use arrows and Enter.', 'Tap an answer.') + '   /   ' + Math.ceil(this.timer) + 's', 238, 10, C.gray);
    } else if (this.phase === 'simon') {
      const showing = this.simonState === 'show';
      A.type(ctx, showing ? 'MEMORIZE THE ARROWS' : 'REPEAT THE PATTERN', 240, 120, 13, showing ? C.yellow : C.cyan);
      for (let i = 0; i < this.seq.length; i++) {
        const x = 145 + i * 49, lit = showing && i === this.showIdx;
        const show = showing ? i <= this.showIdx : i < this.inputIdx;
        A.bevel(ctx, x, 135, 42, 36, lit ? C.yellow : show ? C.blue : C.ink, show ? C.cyan : C.slate);
        if (show) this.arrow(ctx, this.seq[i], x + 21, 153, lit ? C.ink : C.white);
        else A.type(ctx, '?', x + 21, 153, 11, C.slate);
      }
      for (const p of this.pads()) {
        const lit = showing && this.seq[this.showIdx] === p.key;
        const hover = !showing && !G.Input.touch && G.Input.inRect(p.x, p.y, p.w, p.h);
        A.bevel(ctx, p.x, p.y - offset, p.w, p.h, lit ? C.yellow : hover ? C.blue : C.navy, showing ? C.slate : C.cyan);
        this.arrow(ctx, p.key, p.x + p.w / 2, p.y - offset + p.h / 2, lit ? C.ink : showing ? C.slate : C.white);
      }
      D.text(ctx, showing ? 'Wait for the pattern to finish.' : G.CT('Click the four controls or use your arrow keys.', 'Repeat the sequence on the lower arrows.'), 237, 10, C.gray);
    } else if (this.phase === 'needle') {
      A.type(ctx, 'STOP ON THE GREEN STAR', 240, 123, 14, C.yellow);
      D.meter(ctx, this);
      D.text(ctx, 'Your reputation widens the target. Take as many passes as you need.', 198, 10, C.cyan);
      D.button(ctx, G.CT('STOP NEEDLE', 'TAP TO STOP'), 220);
    } else if (this.phase === 'between') {
      A.type(ctx, this.flash.text, 240, 153, 20, this.flash.color);
      if (this.tip) D.text(ctx, this.tip, 181, 12);
      this.particles.render(ctx);
    } else if (result) {
      A.type(ctx, this.won ? 'YOU GOT THE LISTING!' : 'RIVAL GETS THE SALE', 240, 141, 20, this.won ? C.lime : '#ff947d');
      if (this.wins === this.losses) D.text(ctx, 'The tie came down to reputation. You needed 50 and had ' + rep + '.', 171, 12);
      else D.text(ctx, this.won ? 'Time to put up a yard sign.' : 'Apparently the sellers liked the laminated flyers.', 171, 12);
      D.button(ctx, 'CONTINUE');
    }
    ctx.restore();
  },
});
