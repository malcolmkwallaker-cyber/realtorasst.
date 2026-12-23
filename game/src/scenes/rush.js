// Closing Rush. The track uses distance, not frame count, for projection and scoring.
// Only the arcade record persists. This scene never touches G.State or season saves.
'use strict';

(() => {
  const INK = '#0c1933', GOLD = '#ffda52', ICE = '#78f8fa', WHITE = '#fff7e5';
  const RECORD = 'realtorRivals.rush.v1', SECONDS = 60, SPACING = 1.17;
  const { sin, cos, floor, round, abs } = Math;
  const box = (ctx, x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  };
  const text = (ctx, str, x, y, size, color = WHITE, align = 'center') =>
    G.UI.text(ctx, String(str), x, y, { size, color, align, shadow: color !== INK });
  const num = n => n.toLocaleString('en-US');
  const tall = () => G.H > 310;
  const buttonHeight = () => tall() ? 44 : 30;
  const make = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (draw) draw(ctx, (x, y, a, b, c) => box(ctx, x, y, a, b, c));
    return canvas;
  };
  const stamp = (ctx, sprite, x, y, scale = 1) => {
    const w = round(sprite.width * scale), h = round(sprite.height * scale);
    ctx.drawImage(sprite, round(x - w / 2), round(y - h), w, h);
  };
  function disc(ctx, x, y, radius, color) {
    for (let i = -radius; i <= radius; i++) {
      const w = round(Math.sqrt(radius * radius - i * i));
      box(ctx, x - w, y + i, w * 2 + 1, 1, color);
    }
  }
  // Stable variation for scenery. The actual pickups are randomized each run.
  const noise = n => { const v = sin(n * 157.211) * 13754.12; return v - floor(v); };

  const pine = (dark, mid, light) => make(65, 109, (ctx, r) => {
    r(28, 20, 8, 89, '#231c37'); r(28, 62, 2, 45, '#9b5259');
    for (let i = 0; i < 6; i++) {
      const top = i * 12, width = 10 + i * 4;
      for (let y = 0; y <= 27; y++) {
        const a = floor(width * (y / 27) ** 1.3);
        const b = round(noise(127 * i + y) * a * .21);
        r(32 - a + b, top + y, a * 2 - b + 1, 2, dark);
        r(32 - a + b, top + y, a * .88, 1, mid);
        if (y % 6 < 5) r(32 - a, top + y, a * .18, 1, light);
      }
      for (let j = 0; j < 10; j++) {
        const x = round(noise(i * 11 + j) * width * 1.8 - width * .9);
        r(31 + x, top + 26, 3, 2 + j % 4, dark);
      }
    }
  });

  function cabin(roof, wall) {
    return make(102, 75, (ctx, r) => {
      r(71, 8, 10, 25, INK); r(72, 9, 7, 21, '#895174');
      r(7, 34, 89, 40, INK); r(9, 32, 84, 39, wall);
      for (let i = 35; i <= 70; i += 4) r(9, i, 84, 1, '#8c4151');
      r(56, 32, 38, 40, '#76394d');
      for (let i = 0; i < 33; i++) {
        const x = 31 - i;
        r(x + 2, i + 2, 38 + i * 2, 2, INK);
        r(x + 4, i + 2, 32 + i * 2, 1, i % 5 ? roof : '#562f59');
        r(x + 6, i + 8, i * 2 - 8, 1, wall);
        r(x + 3, i + 4, 3, 2, '#ffdb91');
        r(30 + i, i + 4, 3, 2, '#ffdb91');
      }
      for (const [x, y] of [[14, 45], [41, 45], [62, 43], [79, 43], [27, 21]]) {
        r(x - 1, y - 1, 12, 14, INK); r(x, y, 10, 12, '#ff9c4b');
        r(x, y, 10, 9, GOLD); r(x, y, 10, 4, '#fff5b0');
        r(x + 4, y, 1, 12, INK); r(x, y + 5, 10, 1, INK);
        r(x - 2, y + 13, 14, 2, '#ffc585');
      }
      r(26, 42, 13, 29, INK); r(28, 44, 9, 23, roof); r(30, 46, 5, 9, GOLD);
      r(34, 58, 2, 2, WHITE); r(24, 68, 17, 2, '#ffe691'); r(21, 71, 23, 2, '#ff9d63');
      r(6, 37, 52, 3, INK); r(7, 37, 50, 1, '#ffda9d');
      r(8, 40, 3, 32, '#ffe2ab'); r(54, 40, 3, 32, '#ffe2ab');
    });
  }

  function car(bridger) {
    const main = bridger ? '#ff6b33' : '#20d6d3';
    const highlight = bridger ? '#ffcb6d' : '#a4fff7';
    const dark = bridger ? '#bc3041' : '#0977ab';
    return make(68, 43, (ctx, r) => {
      // Running gear, mirrors, roof rack and wraparound glass.
      for (const x of [7, 51]) {
        r(x, 23, 10, 20, INK); r(x + 2, 37, 6, 4, '#302542');
        r(x + 6 * (x === 7 ? 1 : -1), 0, 10, 5, INK);
      }
      r(0, 14, 68, 6, INK); r(2, 15, 64, 2, main);
      r(12, 2, 44, 7, INK);
      for (let i = 0; i <= 14; i++) {
        const x = 11 - floor(i / 3);
        r(x, i + 4, 68 - 2 * x, 2, INK);
        r(x + 2, i + 4, 64 - 2 * x, 2, i < 2 ? highlight : main);
        if (i > 2) r(x + 5, i + 4, 58 - 2 * x, 2, '#152046');
        if (i > 3) r(x + 7, i + 4, 54 - 2 * x, 1, i < 8 ? '#545389' : '#323d70');
        if (i > 3 && i < 13) {
          r(32 - i, i + 4, 4, 1, '#8588ba'); r(39 - i, i + 4, 1, 1, '#a79ec4');
          r(55 - i, i + 4, 2, 1, '#6786ad');
        }
      }
      r(28, 5, 12, 2, '#ff4960'); r(27, 15, 13, 2, INK);
      r(4, 18, 60, 19, INK); r(6, 18, 56, 15, dark); r(7, 19, 54, 10, main);
      r(9, 19, 50, 1, highlight); r(18, 22, 32, 2, INK);
      r(31, 20, 6, 4, '#f9d47c'); r(32, 21, 4, 2, INK);
      for (const x of [6, 49]) {
        r(x, 21, 13, 9, INK); r(x + 1, 22, 11, 6, '#de2245');
        r(x + 1, 22, 11, 2, '#ffdf78'); r(x + 2, 25, 9, 2, '#ff917a');
      }
      r(5, 34, 58, 5, '#182040'); r(6, 34, 56, 2, '#8998b2');
      r(13, 35, 6, 2, '#fd2846'); r(49, 35, 6, 2, '#fd2846');
      r(24, 25, 20, 9, INK); r(25, 26, 18, 7, '#ffedb7');
      r(25, 26, 18, 1, '#4096c1');
      for (let i = 0; i < 5; i++) r(27 + i * 3, 28 + i % 2, 2, 3, INK);
      r(42, 38, 8, 3, INK); r(43, 39, 6, 1, '#8498bd');
    });
  }

  // The driver selector and race share the same 68 × 43 native pixel art.
  const cars = {};
  G.RushCar = id => {
    const key = id === 'bridger' ? 'bridger' : 'malcolm';
    if (!cars[key]) cars[key] = car(key === 'bridger');
    return cars[key];
  };

  function assets() {
    const key = make(38, 37, (ctx, r) => {
      for (const [n, color] of [[3, INK], [1, '#d96e19'], [0, '#ffcf16']]) {
        for (let i = 0; i < 19; i++) r(6 + i - n, 25 - i - n, 6 + n * 2, 5 + n * 2, color);
        r(8 - n, 26 - n, 8 + n * 2, 6 + n * 2, color);
        r(15 - n, 21 - n, 6 + n * 2, 5 + n * 2, color);
        disc(ctx, 25, 12, 9 + n, color);
      }
      for (let i = 0; i < 13; i++) r(6 + i, 25 - i, 3, 2, '#fff591');
      disc(ctx, 25, 12, 5, '#fff58e'); disc(ctx, 25, 12, 4, INK);
      r(19, 5, 10, 2, '#fff9a3'); r(17, 8, 3, 5, WHITE);
    });
    const shield = make(38, 39, (ctx, r) => {
      for (const [n, color] of [[18, INK], [16, '#04accb'], [14, ICE], [12, '#2762bf']]) {
        disc(ctx, 19, 19, n, color);
      }
      for (let i = 0; i < 12; i++) {
        r(19 - i, 7 + i, 8 + i / 3, 2, '#ffef64');
        r(18 - i * .6, 18 + i, 11 - i / 2, 2, '#ffaf2f');
      }
      r(11, 18, 16, 2, WHITE);
    });
    const barrier = make(64, 38, (ctx, r) => {
      for (const x of [7, 49]) {
        r(x, 7, 8, 30, INK); r(x + 2, 10, 4, 25, '#ff9b4d'); r(x - 4, 34, 16, 4, INK);
        disc(ctx, x + 4, 6, 6, INK); disc(ctx, x + 4, 6, 4, '#ff4b39');
        r(x + 2, 3, 4, 3, GOLD);
      }
      for (const y of [10, 22]) {
        r(0, y - 2, 64, 12, INK); r(2, y, 60, 8, '#ffebcc');
        for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) r(9 + i * 15 - j, y + j, 8, 1, j < 6 ? '#ff452f' : '#ad2656');
      }
    });
    const post = make(9, 25, (ctx, r) => {
      r(1, 0, 7, 25, INK); r(2, 1, 5, 21, '#c9b9d7'); r(2, 5, 5, 6, '#fe6140');
      r(3, 5, 3, 3, GOLD);
    });
    const sign = sold => make(51, 56, (ctx, r) => {
      r(3, 0, 7, 56, INK); r(4, 1, 4, 55, '#ffe2b2');
      r(0, 5, 50, 6, INK); r(1, 6, 48, 3, WHITE);
      r(17, 11, 2, 4, INK); r(40, 11, 2, 4, INK);
      r(11, 14, 37, 24, INK); r(12, 15, 35, 22, WHITE);
      r(13, 16, 33, 20, sold ? '#0c8260' : '#cb3446');
      ctx.font = 'bold 10px Arial, sans-serif';
      ctx.fillStyle = WHITE; ctx.textAlign = 'center';
      ctx.fillText(sold ? 'SOLD' : 'SALE', 30, 30, 30);
    });
    const dock = make(108, 35, (ctx, r) => {
      r(12, 20, 96, 6, '#563456'); r(12, 19, 96, 3, '#ffbb7e');
      for (let i = 15; i < 108; i += 14) {
        r(i, 20, 2, 1, '#994654'); r(i, 24, 1, 1, '#d96153');
      }
      for (const x of [16, 53, 89]) {
        r(x, 7, 5, 25, INK); r(x, 7, 5, 2, '#ffcb8e'); r(x, 10, 1, 16, '#b14f5e');
        r(x - 3, 32, 11, 2, '#ffb78a');
      }
      for (let i = 0; i < 7; i++) r(1 + i * 2, 24 + i, 46 - i * 4, 1, i < 2 ? WHITE : '#f45347');
      r(12, 33, 22, 1, '#f2a274');
    });
    return {
      key, shield, barrier, post, dock, sale: sign(false), sold: sign(true),
      pine: pine('#171e40', '#264663', '#b66579'),
      spruce: pine('#192952', '#217177', '#f28276'),
      house: cabin('#dd4c42', '#ce6b48'), lodge: cabin('#286588', '#f5915c'),
      malcolm: G.RushCar('malcolm'), bridger: G.RushCar('bridger'),
    };
  }

  // Layered landscape, cached at pixel resolution. A wider backing provides
  // parallax without redrawing hundreds of individual trees on every frame.
  function panorama(h) {
    return make(560, h, (ctx, r) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      for (const [p, c] of [[0, '#322560'], [.28, '#995391'], [.57, '#ff746b'], [.82, '#ffb553'], [1, '#ffefa0']]) sky.addColorStop(p, c);
      r(0, 0, 560, h, sky);
      const sunX = 175, sunY = round(h * .69), rad = round(h * .25);
      const glow = ctx.createRadialGradient(sunX, sunY, rad, sunX, sunY, rad * 3.4);
      glow.addColorStop(0, '#ffdc718a'); glow.addColorStop(1, '#ffb96700');
      r(0, 0, 560, h, glow);
      for (let i = 0; i < 62; i++) r(noise(i + .6) * 560, noise(i + 1.2) * h * .45, i % 3 ? 1 : 2, 1, '#ffe2af99');
      for (let i = -rad; i <= rad; i++) {
        if (i > 2 && i % 5 === 0) continue;
        const dx = round(Math.sqrt(rad * rad - i * i));
        r(sunX - dx, sunY + i, dx * 2, 1, i < 0 ? '#fff7c6' : '#ffdf76');
      }
      for (let i = 0; i < 17; i++) {
        const x = noise(i + .8) * 560, y = h * (.31 + .39 * noise(i + 27));
        for (let j = 0; j < 6; j++) r(x + noise(i + j) * 44, y + j, 22 + 29 * noise(i - j), 2, j < 5 ? '#f4939799' : '#ffd286');
      }
      for (let x = 0; x < 560; x++) {
        const mountain = sin(x * .034) * 6 + sin(x * .071 + 5) * 2 + cos(x * .018 + 2) * 6;
        const forest = h * .89 + sin(x * .038 + 1) * 4 + sin(x * .17) * 1.4;
        r(x, h * .79 - mountain, 1, 40, '#a74e70');
        r(x, forest - noise(x) * 4, 1, 35, '#5d3b6d');
        if (x % 3 === 0) {
          const y = h * .95 + sin(x * .026 + 3) * 4;
          const n = floor(4 + noise(x + 21) * 8);
          for (let j = 0; j < n; j++) r(x - floor(j / 3), y - n + j, 1 + 2 * floor(j / 3), 1, '#303160');
          r(x - 2, y, 5, 18, '#303160');
        }
      }
    });
  }

  function panel(ctx, x, y, w, h, bg = '#0c1833f0', trim = '#556796') {
    box(ctx, x + 3, y + 3, w - 6, h, '#1818349c');
    box(ctx, x + 2, y, w - 4, h, trim); box(ctx, x, y + 2, w, h - 4, trim);
    box(ctx, x + 2, y + 1, w - 4, h - 2, bg); box(ctx, x + 1, y + 2, w - 2, h - 4, bg);
  }

  G.Engine.register('rush', {
    enter(params = {}) {
      this.art = this.art || assets();
      this.agent = params.agent === 'bridger' ? 'bridger' : 'malcolm';
      this.best = this.best || 0;
      try { this.best = Math.max(this.best, Number(localStorage.getItem(RECORD)) || 0); } catch (_) {}
      this.phase = 'intro';
      this.choice = 0;
      this.resetRun();
      G.Audio.startMusic();
    },

    resetRun() {
      this.rows = [];
      this.points = this.keys = this.chain = this.longest = this.crashes = 0;
      this.t = this.distance = this.target = this.lane = this.lean = this.power = this.bump = 0;
      this.flash = null;
      this.particles = new G.Particles();
      this.pointer = null;
      this.mx = G.Input.mouse.x;
      this.my = G.Input.mouse.y;
      // Every row has one guaranteed reward and a safe route to it.
      // Keep the first pickups close together laterally for new players.
      let lane = 0;
      for (let i = 0; i < 78; i++) {
        if (i === 1) lane = G.choice([-1, 1]);
        else if (i > 1) {
          const options = [-1, 0, 1].filter(k => (i > 10 || abs(k - lane) < 2) && (i % 4 === 0 || k !== lane));
          lane = G.choice(options);
        }
        const blocks = G.shuffle([-1, 0, 1].filter(k => k !== lane));
        const count = i < 2 ? 0 : i >= 24 && G.chance(.6) ? 2 : 1;
        this.rows.push({ z: 1.62 + i * SPACING, lane, blocks: blocks.slice(0, count), boost: i % 13 === 6 });
      }
    },

    steer(dir) {
      const lane = G.clamp(this.target + dir, -1, 1);
      if (lane !== this.target) {
        this.target = lane;
        G.Audio.beep(280, .07, 'triangle', .08, 140);
      }
    },

    driveInput() {
      const I = G.Input;
      if (I.left()) this.steer(-1);
      if (I.right()) this.steer(1);
      // A touch is either one tap or one swipe, never both. Swiping
      // across half the screen can cross both lanes in one motion.
      if (I.mouse.clicked) this.pointer = { x: I.drag.startX, moved: 0 };
      if (!this.pointer) return;
      const dx = I.mouse.x - this.pointer.x;
      if (!this.pointer.moved && abs(dx) >= 10) { this.steer(Math.sign(dx)); this.pointer.moved = 1; }
      if (this.pointer.moved === 1 && abs(dx) > 122) { this.steer(Math.sign(dx)); this.pointer.moved = 2; }
      if (I.mouse.released || !I.mouse.down) {
        if (!this.pointer.moved && I.mouse.tapped) this.steer(I.mouse.x < 240 ? -1 : 1);
        this.pointer = null;
      }
    },

    scoreRow(row) {
      const hit = round(this.lane);
      const x = 240 + hit * 104;
      if (row.lane === hit || this.power > 0) {
        this.chain++;
        this.longest = Math.max(this.longest, this.chain);
        this.keys++;
        const sold = this.keys % 3 === 0;
        const points = (sold ? 1000 : 100) * this.multiplier();
        this.points += points;
        if (row.boost) this.power = 4.5;
        const label = [sold ? 'SOLD!' : '', row.boost ? 'AUTO!' : '', '+' + num(points)].filter(Boolean).join(' ');
        this.flash = { label, color: row.boost ? ICE : GOLD, time: .65, big: sold || row.boost };
        this.particles.spawn(x, G.H - 54, {
          count: sold ? 48 : 14, colors: sold ? [GOLD, WHITE, ICE, '#ff695b', '#96ff8f'] : [GOLD, WHITE],
          vyMin: -100, vyMax: -25, vxMin: -72, vxMax: 72,
        });
        if (row.boost) G.Audio.ability();
        else if (sold) G.Audio.cash();
        else G.Audio.seq([680, 900 + (this.keys % 3) * 130], .05, 'triangle', .16);
        G.Input.vibrate(sold ? 20 : 7);
      } else {
        const crash = row.blocks.includes(hit);
        const penalty = Math.min(this.points, 200);
        this.chain = 0;
        if (crash) {
          this.crashes++; this.bump = .48;
          this.points -= penalty;
          G.Audio.thud(); G.Input.vibrate(65);
          this.particles.spawn(x, G.H - 36, { count: 20, colors: ['#ff622f', GOLD, '#f5b07d'] });
        } else G.Audio.beep(240, .12, 'triangle', .1, -80);
        this.flash = { label: crash ? 'BUMP!' + (penalty ? '  −' + penalty : '') : 'MISSED', color: '#ff947e', time: .55 };
      }
    },

    multiplier() { return Math.min(5, 1 + floor(Math.max(0, this.chain - 1) / 3)); },

    update(dt) {
      const I = G.Input;
      this.t += dt;
      if (this.phase !== 'play') {
        if (this.phase === 'intro') this.distance += dt * .25;
        if (this.phase === 'results' && this.t < .4) return;
        const height = buttonHeight(), y = G.H - 15 - height;
        if (!I.touch && (I.mouse.x !== this.mx || I.mouse.y !== this.my)) {
          if (I.inRect(64, y, 237, height)) this.choice = 0;
          if (I.inRect(312, y, 104, height)) this.choice = 1;
          this.mx = I.mouse.x; this.my = I.mouse.y;
        }
        if (I.left() || I.right() || I.up() || I.down()) { this.choice = 1 - this.choice; G.Audio.move(); }
        const back = I.clickedRect(312, y, 104, height);
        const start = I.clickedRect(64, y, 237, height);
        if (I.cancel() || back || (I.confirm() && this.choice)) {
          G.Audio.back(); G.Engine.goto('title');
        } else if (start || I.confirm()) {
          this.resetRun();
          this.phase = 'play';
          G.Audio.select();
        }
        return;
      }
      this.driveInput();
      const dx = G.clamp(this.target - this.lane, -dt * 7.7, dt * 7.7);
      this.lane += dx;
      this.lean += (Math.sign(dx) - this.lean) * Math.min(1, dt * 15);
      this.power = Math.max(0, this.power - dt);
      this.bump = Math.max(0, this.bump - dt);
      this.particles.update(dt);
      if (this.flash && (this.flash.time -= dt) <= 0) this.flash = null;
      // Integral of a linear speed ramp. The same number of keys arrive
      // at 30 and 120 fps, including on the final frame.
      const t = Math.min(this.t, SECONDS);
      this.distance = t + .38 * t * t / SECONDS;
      while (this.rows.length && this.rows[0].z <= this.distance) this.scoreRow(this.rows.shift());
      if (this.t >= SECONDS) {
        this.record = this.points > this.best;
        if (this.record) {
          this.best = this.points;
          try { localStorage.setItem(RECORD, String(this.best)); } catch (_) {}
        }
        this.phase = 'results';
        this.t = 0; this.choice = 0;
        G.Audio.fanfare();
      }
    },

    render(ctx) {
      const h = G.H, horizon = round(h * .37);
      if (!this.surface || this.surface.height !== h) {
        this.surface = make(G.W, h);
        this.sky = panorama(horizon);
      }
      const c = this.surface.getContext('2d');
      const active = this.phase === 'play';
      const curve = 60 * sin(this.distance * .23 + .43) + 14 * sin(this.distance * .47);
      const center = s => 240 + curve * (1 - s) ** 2;
      const depth = h - horizon - 37;
      const shift = round(curve * .4);
      const sunX = 135 + shift;
      c.drawImage(this.sky, shift - 40, 0);
      // Geese cross the lake.
      for (let i = 0; i < 5; i++) {
        const x = 490 - (this.t * 8 + 206) % 560 + 10 * i;
        const y = horizon * .53 + abs(i - 2) * 3, flap = round(sin(this.t * 5 + i * 1.8));
        box(c, x - 1, y, 3, 1, INK);
        box(c, x - 3, y + flap, 2, 1, INK);
        box(c, x + 2, y + flap, 2, 1, INK);
      }
      // Each scan line corresponds to one projected depth. Lane markings,
      // reflective posts, scenery and pickups use the same distance function.
      for (let i = 0; i < h - horizon; i++) {
        const s = (i + .5) / depth, y = i + horizon;
        const w = round(156 * s), x = round(center(s)), z = this.distance + (1 / s - 1) / 1.1;
        const band = floor(z * 5) % 2;
        const lake = x - w - round(63 * s + 39 * s * s + sin(z) * s * 10);
        box(c, 0, y, 480, 1, band ? '#24706c' : '#2a7770');
        box(c, 0, y, lake + 2, 1, '#eda373');
        box(c, 0, y, lake, 1, s < .09 ? '#ac6588' : s < .25 ? '#6d5287' : '#384b82');
        if (lake > 0) {
          const sparkle = floor(noise(i + floor(this.t * 6) / 30) * 17);
          const rx = sunX - round(25 - s * 25) + sparkle;
          const rw = round(56 - s * 25) - sparkle - floor(noise(i - 38) * 14);
          if (rx < lake && rw > 0) box(c, rx, y, Math.min(lake - rx, rw), 1, i % 4 ? '#ffc076' : '#ff8781');
          box(c, noise(i) * lake, y, noise(i + 6.5) * 15, 1, '#fcb1b477');
        }
        box(c, x - w - 10 * s, y, w * 2 + 20 * s, 1, '#482f52');
        box(c, x - w - 7 * s, y, w * 2 + 14 * s, 1, band ? '#f67a57' : '#ffd6a5');
        box(c, x - w, y, w * 2, 1, '#f7e3be');
        box(c, x - w + 3 * s, y, w * 2 - 6 * s, 1, band ? '#383754' : '#3c3a58');
        // Faint tire wear down each lane.
        for (let j = -1; j < 2; j++) {
          box(c, x + s * (j * 104 - 29), y, 12 * s, 1, '#15153026');
          box(c, x + s * (j * 104 + 17), y, 12 * s, 1, '#15153026');
        }
        if (z % .45 < .22) {
          box(c, x - w / 3 - 2 * s, y, 4 * s, 1, '#ffe7bb');
          box(c, x + w / 3 - 2 * s, y, 4 * s, 1, '#ffe7bb');
        }
      }

      for (let j = 34; j >= -1; j--) {
        const n = floor(this.distance * 4) + j;
        const dz = n / 4 - this.distance;
        if (dz < -.22) continue;
        const s = 1 / (1 + dz * 1.1), x = center(s), y = horizon + depth * s;
        if (n % 8 === 0) stamp(c, this.art.dock, x - (255 + 39 * s + sin(n / 4) * 10) * s, y + 7 * s, s);
        if (n % 8 === 2) {
          stamp(c, this.art[this.keys >= 3 && this.keys % 3 === 0 ? 'sold' : 'sale'], x - 202 * s, y, s);
        }
        if (n % 4 === 0) stamp(c, this.art[n % 8 ? 'house' : 'lodge'], x + 268 * s, y, s * 1.52);
        else stamp(c, this.art[n % 2 ? 'pine' : 'spruce'], x + s * (216 + noise(n) * 38), y, s * (1 + noise(n + 1) * .7));
        if (n % 8 === 3 || n % 8 === 4) stamp(c, this.art[n % 2 ? 'spruce' : 'pine'], x - 211 * s, y, s * (1.06 + noise(n) * .4));
        if (j < 18) {
          stamp(c, this.art.post, x - s * 171, y, s);
          stamp(c, this.art.post, x + s * 171, y, s);
        }
      }
      if (active) {
        // Reveal upcoming rows gently so a distant key doesn't look like a
        // second item to collect in the same row.
        for (let i = Math.min(this.rows.length - 1, 3); i >= 0; i--) {
          const row = this.rows[i];
          const dz = row.z - this.distance;
          if (dz > 3.35) continue;
          const s = 1 / (1 + 1.1 * dz), cy = round(horizon + depth * s), cx = center(s);
          c.globalAlpha = Math.min(1, (3.35 - dz) * 2);
          // A live power-up attracts approaching keys and phases out hazards.
          const pull = this.power > dz / (1 + .76 * this.t / SECONDS) ? G.clamp(1 - dz * 1.6, 0, 1) : 0;
          const opacity = c.globalAlpha;
          c.globalAlpha *= 1 - pull;
          for (const lane of row.blocks) {
            const bx = cx + lane * 104 * s;
            box(c, bx - 35 * s, cy - 2 * s, 70 * s, 6 * s, '#211739bd');
            stamp(c, this.art.barrier, bx, cy, s);
            if (floor(this.t * 4) % 2 && s > .33) {
              for (const side of [-1, 1]) disc(c, bx + side * 21 * s, cy - 32 * s, round(s * 3), '#fffdb1');
            }
          }
          c.globalAlpha = opacity;
          const kx = cx + G.lerp(row.lane, this.lane, pull) * 104 * s, ky = cy - (8 + 3 * sin(this.t * 6)) * s;
          const color = row.boost ? ICE : GOLD;
          box(c, kx - s * 22, cy - s * 2, s * 44, 5 * s, '#16112e99');
          box(c, kx - s * 12, cy - s * 2, s * 24, 3 * s, color);
          stamp(c, row.boost ? this.art.shield : this.art.key, kx, ky, .15 + s * .93);
          for (let j = 0; j < 3; j++) {
            const theta = this.t * 3 + j * 2.09;
            const px = kx + cos(theta) * 24 * s, py = ky + (sin(theta) * 21 - 23) * s;
            const r = Math.max(1, round((2 + sin(theta * 4)) * s));
            box(c, px - r, py, 1 + r * 2, 1, WHITE); box(c, px, py - r, 1, 1 + r * 2, WHITE);
          }
          c.globalAlpha = 1;
        }
      }

      // Body roll, tailpipe sparks and blue speed trails during auto-close.
      const carX = 240 + this.lane * 104, carY = h - 13;
      box(c, carX - 34, carY - 6, 68, 8, '#130e2eb0');
      if (this.power > 0) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) box(c, carX + side * (18 + i * 4), carY - 4, 4, 26, i === 1 ? ICE : '#309de8');
        }
        c.strokeStyle = ICE; c.lineWidth = 2;
        c.beginPath(); c.ellipse(carX, carY - 22, 43 + sin(this.t * 9), 33, 0, 0, Math.PI * 2); c.stroke();
      }
      c.save();
      c.translate(round(carX), carY - round(abs(sin(this.distance * 13))) - round(this.bump * abs(sin(this.t * 32)) * 17));
      c.rotate(this.lean * .06);
      stamp(c, this.art[this.agent], 0, 0);
      c.restore();
      if (this.bump > 0) box(c, 0, 0, 480, h, 'rgba(255,66,20,' + this.bump * .4 + ')');
      ctx.drawImage(this.surface, 0, 0);
      if (active) {
        this.particles.render(ctx);
        this.hud(ctx);
      } else this.menu(ctx);
    },

    hud(ctx) {
      const m = this.multiplier();
      const time = Math.max(0, Math.ceil(SECONDS - this.t));
      const extra = tall() ? 10 : 0, small = tall() ? 12 : 8, big = tall() ? 18 : 14;
      panel(ctx, 7, 7, 140, 32 + extra);
      text(ctx, 'SCORE', 15, 11, small, '#b8c8ef', 'left');
      text(ctx, num(this.points), 14, 21 + extra / 2, big, GOLD, 'left');
      text(ctx, this.chain + ' STREAK', 138, 11, small, ICE, 'right');
      text(ctx, '×' + m, 138, 21 + extra / 2, big, WHITE, 'right');
      panel(ctx, 203, 7, 74, 32 + extra, INK, time <= 10 ? '#ff6849' : GOLD);
      text(ctx, time === 60 ? '1:00' : '0:' + String(time).padStart(2, '0'), 240, 11, 17 + extra * .7, time <= 10 ? '#ff9271' : WHITE);
      box(ctx, 210, 31 + extra, 60, 3, '#3b4970'); box(ctx, 210, 31 + extra, 60 - this.t, 3, time <= 10 ? '#ff7559' : GOLD);
      panel(ctx, 333, 7, 140, 32 + extra);
      text(ctx, 'SOLD', 345, 11, small, '#b8c8ef', 'left');
      text(ctx, floor(this.keys / 3), 345, 21 + extra / 2, big, WHITE, 'left');
      for (let i = 0; i < 3; i++) {
        const x = 393 + 28 * i;
        ctx.globalAlpha = i < this.keys % 3 ? 1 : .31;
        stamp(ctx, this.art.key, x, 33 + extra / 2, tall() ? .68 : .56);
        ctx.globalAlpha = 1;
      }
      if (this.power > 0) {
        panel(ctx, 180, 44 + extra, 120, 17 + extra / 2, INK, ICE);
        text(ctx, 'AUTO-CLOSE  ' + this.power.toFixed(1) + 's', 240, 48 + extra, small + 1, ICE);
      }
      if (this.flash) {
        const f = this.flash;
        const y = (this.power > 0 ? 68 : 49) + f.time * 5 + extra * 1.5;
        ctx.globalAlpha = Math.min(1, f.time * 5);
        const font = f.big ? big : small + 2;
        const w = Math.max(54, G.UI.measure(ctx, f.label, font) + 20);
        panel(ctx, 240 - w / 2, y, w, 22 + extra / 2, INK, f.color);
        text(ctx, f.label, 240, y + (f.big ? 4 : 6), font, f.color);
        ctx.globalAlpha = 1;
      }
      if (G.Input.touch || this.t < 3.8) {
        for (const side of [-1, 1]) {
          const x = 240 + side * 206;
          panel(ctx, x - 22, G.H - 47, 44, 34, '#142949', '#cbdcff');
          for (let i = -5; i <= 5; i++) box(ctx, x - 2 + side * (4 - abs(i)), G.H - 31 + i, 4, 2, WHITE);
        }
      }
    },

    menu(ctx) {
      const intro = this.phase === 'intro', extra = tall() ? 46 : 0, y = G.H - 127 - extra;
      const title = intro ? 'CLOSING RUSH' : this.record ? 'NEW RECORD!' : 'TIME’S UP';
      // Preserve a panoramic view of the route above the dashboard.
      G.Art.type(ctx, title, 240, 28, 25, INK);
      G.Art.type(ctx, title, 240, 26, 25, G.Art.gradient(ctx, 14, 22, ['#fff9a2', GOLD, '#ffad37']));
      panel(ctx, 130 - extra, 44, 220 + extra * 2, tall() ? 25 : 20, INK, '#a290bb');
      text(ctx, intro ? '60 SECONDS   /   ' + this.agent.toUpperCase() + '   /   BEST ' + num(this.best)
        : num(this.points) + ' POINTS    /    BEST ' + num(this.best), 240, 49, tall() ? 14 : 10);
      panel(ctx, 48, y, 384, 119 + extra, '#0e1e3eee', '#9aaad5');
      if (intro) {
        text(ctx, G.CT('Steer with A / D, arrow keys or a click on either side.', 'Tap either side to steer, or swipe across lanes.'), 240, y + 10, tall() ? 15 : 11);
        for (const [x, sprite, label, color] of [[115, 'key', '3 keys sell a home', GOLD], [240, 'shield', 'Auto-close • 4.5s', ICE], [365, 'barrier', 'Crash • −200', '#ff957d']]) {
          stamp(ctx, this.art[sprite], x, y + 55 + extra * .45, tall() ? 1 : .69);
          text(ctx, label, x, y + 61 + extra * .5, tall() ? 13 : 10, color);
        }
      } else {
        for (const [x, value, label] of [[115, floor(this.keys / 3), 'HOMES SOLD'], [240, this.longest, 'BEST STREAK'], [365, this.crashes, 'BUMPS']]) {
          text(ctx, value, x, y + 12, tall() ? 26 : 19, GOLD); text(ctx, label, x, y + 35 + extra * .25, tall() ? 13 : 9);
        }
        text(ctx, 'Chain pickups to grow your multiplier up to 5×.', 240, y + 58 + extra * .5, tall() ? 14 : 10, ICE);
      }
      const height = buttonHeight(), by = G.H - 15 - height;
      const primary = !this.choice;
      const label = intro ? 'START RUSH' : 'PLAY AGAIN';
      G.Art.button(ctx, label + G.CT('   [ENTER]', ''), 64, by, 237, height, primary, 'play');
      G.Art.button(ctx, 'MENU', 312, by, 104, height, !primary, 'home');
    },
  });
})();
