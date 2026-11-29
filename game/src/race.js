/* Local race modes. A seed selects market rolls, not the decisions players make. */
'use strict';

G.Race = {
  version: '1.1.0',
  modes: ['season', 'daily', 'seeded', 'pass', 'sprint'],
  comparisons: null,
  mode(s = G.State.s) { return s?.race?.mode || this.starting?.mode || 'season'; },
  dayLimit(s) { return this.mode(s) === 'daily' ? 1 : this.mode(s) === 'sprint' ? 16 : null; },
  seed(input) {
    const seed = String(input ?? '').trim().toUpperCase();
    return /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(seed) ? seed : null;
  },
  agents: ['bridger', 'malcolm', 'grandpa', 'influencer', 'veteran', 'rookie', 'blake', 'tyler'],
  difficulties: ['casual', 'standard', 'hard'],
  freshSeed(charId = 'bridger', difficulty = 'standard', mode = 'season') {
    const agent = Math.max(0, this.agents.indexOf(charId));
    const diff = Math.max(0, this.difficulties.indexOf(difficulty));
    const format = mode === 'sprint' ? 'T' : mode === 'pass' ? 'P' : 'S';
    return ('RR1-' + format + agent + diff + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)).toUpperCase();
  },
  replay(seed) {
    if (/^DAILY-\d{4}-\d{2}-\d{2}$/.test(seed)) return { mode: 'daily', char: 'bridger', difficulty: 'standard' };
    const tagged = /^RR1-([STP])([0-7])([0-2])-/.exec(seed);
    if (tagged?.[1] === 'P') return null;
    return tagged ? { mode: tagged[1] === 'T' ? 'sprint' : 'seeded', char: this.agents[+tagged[2]],
      difficulty: this.difficulties[+tagged[3]] } : { mode: 'seeded', char: 'bridger', difficulty: 'standard' };
  },
  dailySeed() { return 'DAILY-' + new Date().toISOString().slice(0, 10); },
  label(s = G.State.s) {
    const names = { season: 'SEASON', daily: 'DAILY', seeded: 'FRIEND SEED', pass: 'PASS & PLAY', sprint: 'RACE TO 10' };
    return names[this.mode(s)] + (s?.race?.seed ? '  SEED ' + s.race.seed : '');
  },
  randomFrom(key) {
    let hash = 2166136261;
    for (const c of key) { hash ^= c.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    return () => {
      hash = (hash + 0x6D2B79F5) | 0;
      let t = Math.imul(hash ^ (hash >>> 15), hash | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  withRandom(key, fn) {
    if (!key) return fn();
    const previous = G.random;
    G.random = this.randomFrom(key);
    try { return fn(); } finally { G.random = previous; }
  },
  withDayRandom(s, tag, fn) {
    const seed = s?.race?.seed || this.starting?.seed;
    return this.withRandom(seed && `rr1/${seed}/${s?.month || 0}/${s?.dayOfMonth || 1}/${tag}`, fn);
  },
  operation(tag, fn) {
    const s = G.State.s;
    if (!s?.race?.seed) return fn();
    const key = [s.month, s.dayOfMonth, tag].join(':');
    const counts = s.race.rolls || (s.race.rolls = {});
    const next = counts[key] || 0;
    counts[key] = next + 1;
    return this.withDayRandom(s, tag + ':' + next, fn);
  },
  start(mode, seed, charId, difficulty) {
    this.comparisons = null;
    const make = (id) => {
      this.starting = { seed, mode, rolls: {} };
      try { return G.State.newGame(id, difficulty); }
      finally { this.starting = null; }
    };
    const a = make(charId);
    if (mode === 'daily') {
      const ready = a.leads[0];
      ready.stage = 'pending';
      ready.daysInStage = G.State.bal().pendingDaysBeforeClose;
      ready.warmth = 90;
      ready.qualified = true;
    }
    if (mode === 'pass') {
      const b = make(charId === 'bridger' ? 'malcolm' : 'bridger');
      a.race.player = 0;
      b.race.player = 1;
      this.comparisons = { players: [a, b], active: 0, pending: null };
    }
    G.State.s = a;
    G.State.autosave();
    G.Engine.goto(mode === 'pass' ? 'raceHandoff' : 'map', { newDay: true });
  },
  peer(s = G.State.s) {
    if (!this.comparisons || this.mode(s) !== 'pass') return null;
    return this.comparisons.players[1 - s.race.player];
  },
  resume() {
    this.comparisons = G.Save.loadPass();
    G.State.s = null;
    const s = G.State.loadGame();
    if (!s) { this.comparisons = null; return false; }
    if (this.comparisons?.pending) {
      const { scene, params } = this.comparisons.pending;
      this.endTurn(scene, params);
    } else if (this.comparisons) {
      G.Engine.goto('raceHandoff', { newDay: true });
    } else {
      G.Engine.goto(s.seasonOver ? 'seasonEnd' : s.pendingBoss ? 'boss' : 'map');
    }
    return true;
  },
  clearActiveSave() {
    if (!this.comparisons) G.Save.clear();
  },
  endTurn(scene, params) {
    if (!this.comparisons) return G.Engine.goto(scene, params);
    const match = this.comparisons;
    match.pending = null;
    if (match.players.every(s => s.seasonOver)) {
      const [a, b] = match.players;
      if (!a.race.archived) {
        a.race.archived = true;
        for (const s of [a, b]) {
          G.State.s = s;
          G.Save.addLeaderboardEntry({
            name: G.State.char().name,
            homesSold: s.stats.homesSold,
            commission: s.stats.commission,
            score: G.State.seasonScore(),
            won: s.stats.homesSold > (s === a ? b : a).stats.homesSold,
            date: new Date().toLocaleDateString(),
            details: G.State.seasonDetails?.(),
          });
        }
      }
      G.Save.clear();
      return G.Engine.goto('raceFinish');
    }
    const other = 1 - match.active;
    if (!match.players[other].seasonOver) match.active = other;
    G.State.s = match.players[match.active];
    G.State.autosave();
    G.Engine.goto('raceHandoff', { newDay: true });
  },
  finishPassShare() {
    const [a, b] = this.comparisons.players;
    const name = s => G.Data.CHARACTERS[s.charId].name;
    const winner = a.stats.homesSold === b.stats.homesSold ? 'Tie' : name(a.stats.homesSold > b.stats.homesSold ? a : b) + ' wins';
    const lines = [
      'Bridger vs. Malcolm: Realtor Rivals',
      'Local pass & play · ' + winner,
      ...[a, b].map(s => name(s) + ': ' + s.stats.homesSold + ' homes · ' + G.money(s.stats.commission)),
      'Seed: ' + a.race.seed,
    ];
    this.dialog({title:'Share head-to-head recap', prompt:'Copy the text or download an image.',
      value:lines.join('\n'), copy:true, multiline:true, extra:['Download image', () => this.downloadCard(lines)]});
  },
  finishShare(s = G.State.s) {
    const state = G.State;
    const stats = s.stats;
    const seed = s.race?.seed || '';
    const homeText = stats.homesSold === 1 ? '1 home' : stats.homesSold + ' homes';
    const sales = s.race?.sales ?? s.salesHistory ?? s.sales ?? s.seasonSales ?? G.State.seasonDetails?.().sales ?? [];
    const best = Number(state.seasonDetails?.().bestSale?.value) ||
      Math.max(0, ...(Array.isArray(sales) ? sales.filter(x => !x.commercial).map(x => Number(x.price ?? x.value ?? x.salePrice) || 0) : []));
    const {player, rival} = state.standings?.() || {player: {points: stats.homesSold}, rival: {points: s.rival.homesSold}};
    const result = this.mode(s) === 'daily' ? 'Daily challenge' : (state.tied() ? 'TIE' : state.playerWon() ? 'WIN' : 'LOSS');
    const finalScore = state.seasonScore();
    const board = G.Save.getLeaderboard();
    const position = board.findIndex(e => e.seed === seed && e.score === finalScore && e.name === state.char().name);
    const text = [
      'Bridger vs. Malcolm: Realtor Rivals',
      state.char().name + ' · ' + homeText + ' · ' + G.money(stats.commission) + ' commission',
      result + ' · ' + player.points + ' to ' + rival.points + ' · ' + finalScore.toLocaleString('en-US') + ' score',
      ...(best ? ['Best sale: ' + G.money(best)] : []),
      ...(position >= 0 ? ['Local Hall of Fame rank: #' + (position + 1)] : []),
      ...(seed ? ['Seed: ' + seed] : []),
    ];
    this.dialog({
      title: 'Share season recap', prompt: 'Copy the text or download an image to send to a friend.',
      value: text.join('\n'), copy: true, multiline: true,
      extra: ['Download image', () => this.downloadCard(text)],
    });
  },
  downloadCard(lines) {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 520;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, 900, 520);
    ctx.fillStyle = G.C.cyan;
    ctx.fillRect(36, 36, 828, 8);
    ctx.fillStyle = G.C.yellow;
    ctx.font = 'bold 34px monospace';
    lines.forEach((line, i) => {
      ctx.fillStyle = i ? G.C.white : G.C.yellow;
      ctx.fillText(line, 48, 116 + i * 62, 800);
    });
    const a = document.createElement('a');
    a.download = 'realtor-rivals-recap.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  },
  dialog({title, prompt, value = '', copy = false, multiline = false, submit, extra}) {
    if (this.dialogOpen) return;
    const d = document.createElement('dialog');
    d.className = 'race-dialog';
    const heading = document.createElement('h2');
    heading.id = 'race-dialog-title';
    heading.textContent = title;
    d.setAttribute('aria-labelledby', heading.id);
    const form = document.createElement('form');
    form.method = 'dialog';
    const label = document.createElement('label');
    label.htmlFor = 'race-code';
    label.textContent = prompt;
    const field = document.createElement(multiline ? 'textarea' : 'input');
    field.id = 'race-code';
    field.value = value;
    field.maxLength = multiline ? 16384 : 32;
    field.autocapitalize = 'characters';
    field.spellcheck = false;
    field.readOnly = copy;
    if (multiline) field.rows = 5;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const actions = document.createElement('div');
    const button = (name, handler) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.addEventListener('click', handler);
      actions.append(b);
      return b;
    };
    button('Back', () => d.close());
    const apply = async (e) => {
      e?.preventDefault();
      if (copy) {
        try { await navigator.clipboard.writeText(field.value); status.textContent = 'Copied.'; }
        catch { field.select(); status.textContent = 'Text selected. Use your device’s copy command.'; }
      } else if (submit) {
        const issue = submit(field.value);
        if (issue) status.textContent = issue;
        else d.close();
      }
    };
    if (copy) button('Copy', apply);
    else if (submit) {
      button('Go', () => {}).type = 'submit';
      form.addEventListener('submit', apply);
    }
    if (extra) button(...extra);
    if (submit || copy) form.append(label, field);
    else {
      const note = document.createElement('p');
      note.textContent = prompt;
      form.append(note);
    }
    form.append(actions, status);
    d.append(heading, form);
    // Prevent game input handlers from observing typing in the form.
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('keyup', e => e.stopPropagation());
    d.addEventListener('close', () => { this.dialogOpen = false; d.remove(); }, { once: true });
    document.body.append(d);
    this.dialogOpen = true;
    d.showModal();
    if (submit || copy) field.focus();
    if (copy) field.select();
  },
  entrySummary(e) {
    return {
      name: String(e.name).slice(0, 32), homesSold: e.homesSold, commission: e.commission,
      score: e.score, won: !!e.won, date: String(e.date || '').slice(0, 24),
      seed: this.seed(e.seed) || '', mode: this.modes.includes(e.mode) ? e.mode : 'season',
    };
  },
  exportBoard() {
    const entries = G.Save.getLeaderboard().filter(x => !x.imported).slice(0, 10).map(e => this.entrySummary(e));
    const code = 'RRB1.' + btoa(Array.from(new TextEncoder().encode(JSON.stringify(entries)), b => String.fromCharCode(b)).join(''));
    this.dialog({ title: 'Share local scores', prompt: 'Copy this code. Friends can import it on the local board.', value: code, copy: true, multiline: true });
  },
  openExchange() { G.Engine.goto('scoreExchange'); },
  importBoard(done) {
    this.dialog({
      title: 'Import local scores', prompt: 'Paste a shared score code. Imported results are not verified.', multiline: true,
      submit: (raw) => {
        raw = raw.trim();
        try {
          if (!/^RRB1\.[A-Za-z0-9+/=]{4,16379}$/.test(raw)) throw Error();
          const json = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(atob(raw.slice(5)), c => c.charCodeAt(0)));
          const entries = JSON.parse(json);
          const valid = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
          if (!Array.isArray(entries) || !entries.length || entries.length > 10 || !entries.every(e =>
            e && typeof e.name === 'string' && /^[A-Z0-9 .&'-]{1,32}$/.test(e.name) &&
            valid(e.homesSold, 500) && valid(e.commission, 1000000000) && valid(e.score, 1000000000))) throw Error();
          G.Save.importLeaderboard(entries.map(e => this.entrySummary(e)));
          done?.();
        } catch { return 'That code is not a valid Realtor Rivals scoreboard.'; }
      },
    });
  },
};

(() => {
  const R = G.Race;
  const state = G.State;
  const game = state.newGame;
  state.newGame = function (...args) {
    const setup = R.starting || { mode: 'season', seed: R.freshSeed(args[0], args[1]), rolls: {} };
    const was = R.starting;
    R.starting = setup;
    R.newState = true;
    try {
      const s = R.withRandom('rr1/' + setup.seed + '/setup', () => game.apply(this, args));
      s.race = { ...(s.race || {}), ...setup };
      s.seed = setup.seed;
      return s;
    } finally { R.starting = was; R.newState = false; }
  };
  const weather = state.rollWeather;
  state.rollWeather = function (...args) {
    if (R.newState) return R.withDayRandom(null, 'weather', () => weather.apply(this, args));
    return R.withDayRandom(this.s, 'weather', () => weather.apply(this, args));
  };
  for (const name of ['performAction', 'visitBrad', 'visitJeff', 'visitBlake', 'visitTyler', 'useAbility', 'resolveBattle']) {
    const original = state[name];
    if (original) state[name] = function (...args) {
      return R.operation(name + ':' + (typeof args[0] === 'string' ? args[0] : ''), () => original.apply(this, args));
    };
  }
  for (const name of ['endDay', 'resolveBoss']) {
    const original = state[name];
    state[name] = function (...args) {
      const result = R.withDayRandom(this.s, name, () => original.apply(this, args));
      if (R.comparisons && !result.bossTime) {
        R.comparisons.pending = {
          scene: result.seasonOver || this.s.seasonOver ? 'seasonEnd' : 'map',
          params: { newDay: true },
        };
        this.autosave();
      }
      return result;
    };
  }
  const oldSave = state.autosave;
  state.autosave = function (...args) {
    if (!R.comparisons) {
      if (R.mode(this.s) !== 'season') {
        if (this.s && !this.s.seasonOver) G.Save.save(this.s);
        return;
      }
      return oldSave.apply(this, args);
    }
    G.Save.save(this.s, R.comparisons);
  };
  const oldLoad = state.loadGame;
  state.loadGame = function (...args) {
    const s = oldLoad.apply(this, args);
    if (R.comparisons && s) R.comparisons.players[R.comparisons.active] = s;
    return s;
  };
  const standings = state.standings;
  if (standings) state.standings = function (...args) {
    const result = standings.apply(this, args);
    const peer = R.peer(this.s);
    if (peer) {
      result.player.points = result.player.homes;
      result.rival = {
        homes: peer.stats.homesSold,
        volume: peer.stats.residentialVolume || 0,
        points: peer.stats.homesSold,
      };
    }
    return result;
  };
  const compare = state.seasonComparison;
  if (compare) state.seasonComparison = function (...args) {
    const peer = R.peer(this.s);
    if (peer) return this.s.stats.homesSold - peer.stats.homesSold;
    return compare.apply(this, args);
  };
  const rival = state.rivalChar;
  state.rivalChar = function (...args) {
    const peer = R.peer(this.s);
    return peer ? G.Data.CHARACTERS[peer.charId] : rival.apply(this, args);
  };
  for (const [name, scene] of Object.entries(G.Engine.scenes)) {
    if (!name.endsWith('Game') && name !== 'boss' && name !== 'battle') continue;
    const enter = scene.enter;
    if (enter) scene.enter = function (...args) {
      return R.operation('setup:' + name, () => enter.apply(this, args));
    };
    for (const method of ['startPlay', 'newRound', 'loadRound', 'nextRound', 'startRound']) {
      const original = scene[method];
      if (original) scene[method] = function (...args) {
        return R.operation(name + ':' + method, () => original.apply(this, args));
      };
    }
  }
})();

G.Engine.register('raceHandoff', {
  update() {
    if (G.Input.confirm() || G.Input.mouse.clicked) {
      G.Engine.goto(G.State.s.pendingBoss ? 'boss' : 'map', {newDay: true});
    }
  },
  render(ctx) {
    const s = G.State.s;
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.text(ctx, 'PASS THE KEYBOARD', 240, 68, {align: 'center', size: 18, color: G.C.yellow});
    G.UI.text(ctx, 'PLAYER ' + (s.race.player + 1) + '  ·  ' + G.State.char().name, 240, 118, {align: 'center', size: 12});
    G.UI.text(ctx, G.State.monthName() + ' DAY ' + Math.min(s.dayOfMonth, 8), 240, 142, {align: 'center', size: 9});
    const peer = G.Race.peer(s);
    const score = s.stats.homesSold + '–' + (peer?.stats.homesSold || 0);
    G.UI.text(ctx, 'HOMES: ' + score + '  /  FIRST PLACE BY MOST HOMES', 240, 162, {align:'center', size:8, color:G.C.gray});
    G.UI.text(ctx, 'ENTER OR TAP WHEN READY', 240, 185, {align: 'center', size: 8, color: G.C.cyan});
  },
});

G.Engine.register('raceFinish', {
  enter() { this.t = 0; },
  update(dt) {
    this.t += dt;
    if (G.Race.dialogOpen || this.t < 0.35) return;
    if (G.Input.p('s') || G.Input.clickedRect(176, 172, 128, 22)) { G.Race.finishPassShare(); return; }
    if (G.Input.confirm() || G.Input.cancel() || G.Input.mouse.clicked) G.Engine.goto('title');
  },
  render(ctx) {
    const players = G.Race.comparisons?.players || [];
    const standings = players.map(s => ({name: G.Data.CHARACTERS[s.charId].name, homes: s.stats.homesSold, cash: s.stats.commission}));
    const [a, b] = standings;
    const winner = a && b && (a.homes === b.homes ? null : a.homes > b.homes ? a : b);
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.text(ctx, 'LOCAL HEAD-TO-HEAD FINAL', 240, 50, {align: 'center', size: 14, color: G.C.yellow});
    G.UI.text(ctx, winner ? winner.name + ' WINS!' : 'TIE: SAME NUMBER OF HOMES SOLD', 240, 82, {align: 'center', size: 10, color: G.C.lime});
    standings.forEach((p, i) => {
      G.UI.text(ctx, p.name + ': ' + p.homes + ' HOMES  ·  ' + G.money(p.cash) + ' COMMISSION', 240, 124 + i * 22, {align: 'center', size: 9});
    });
    G.UI.button(ctx, 'SHARE RECAP [S]', 176, 172, 128, 22, {size: 7});
    G.UI.text(ctx, 'ENTER OR TAP TO RETURN TO TITLE', 240, 207, {align: 'center', size: 8, color: G.C.cyan});
  },
});

G.Engine.register('scoreExchange', {
  enter() {
    this.refresh();
    this.menu = new G.Menu([
      {id: 'export', label: 'EXPORT CODE', disabled: !G.Save.getLeaderboard().length},
      {id: 'import', label: 'IMPORT CODE'},
      {id: 'back', label: 'BACK TO HALL OF FAME'},
    ], {x: 145, y: G.H - 72, w: 190, rowH: 16, onSelect: item => {
      if (item.id === 'export') G.Race.exportBoard();
      if (item.id === 'import') G.Race.importBoard(() => this.refresh());
      if (item.id === 'back') G.Engine.goto('leaderboard');
    }});
  },
  refresh() { this.rows = G.Save.getImportedLeaderboard(); this.offset = 0; },
  update() {
    if (G.Race.dialogOpen) return;
    if (G.Input.cancel()) { G.Engine.goto('leaderboard'); return; }
    this.menu.y = G.H - 72;
    const pick = (x) => (G.Input.touch ? G.Input.tappedRect : G.Input.clickedRect).call(G.Input, x, 22, 22, 18);
    if (G.Input.left() || pick(34)) this.offset = Math.max(0, this.offset - 5);
    if (G.Input.right() || pick(424)) this.offset = Math.min(5, this.rows.length > 5 ? this.offset + 5 : 0);
    this.menu.update();
  },
  render(ctx) {
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.panel(ctx, 24, 8, 432, G.H - 16, {title: 'SCORE EXCHANGE  /  OFFLINE', titleBg: G.C.purple});
    G.UI.text(ctx, 'IMPORTED RESULTS ARE NOT VERIFIED', 240, 25, {align: 'center', size: 8, color: G.C.gray});
    G.UI.button(ctx, '<', 34, 22, 22, 18, {disabled: !this.offset});
    G.UI.button(ctx, '>', 424, 22, 22, 18, {disabled: this.rows.length <= this.offset + 5});
    if (!this.rows.length) {
      G.UI.text(ctx, 'IMPORT A FRIEND’S CODE TO COMPARE RESULTS.', 240, 80, {align: 'center', size: 8, color: G.C.cyan});
    }
    this.rows.slice(this.offset, this.offset + 5).forEach((entry, i) => {
      const y = 47 + i * 27;
      G.UI.text(ctx, entry.name + '  ·  ' + entry.homesSold + ' HOMES  ·  ' + entry.score.toLocaleString('en-US') + ' SCORE',
        44, y, {size: 9});
      const mine = entry.seed && G.Save.getLeaderboard().find(e => e.seed === entry.seed &&
        e.name === entry.name && (e.mode === entry.mode || [e.mode, entry.mode].every(m => ['seeded', 'season'].includes(m))));
      G.UI.text(ctx, entry.seed ? entry.seed + (mine ? '  /  YOUR SCORE ' + mine.score.toLocaleString('en-US') : '  /  ' + entry.mode.toUpperCase()) :
        'LEGACY SEASON', 44, y + 11, {size: 7, color: G.C.gray});
    });
    this.menu.render(ctx);
  },
});

(() => {
  for (const spec of [
    {name: 'seasonEnd', label: 'SHARE RECAP [S]', key: 's', x: 24, y: () => 210, w: 110, open: () => G.Race.finishShare()},
    {name: 'leaderboard', label: 'SCORE EXCHANGE [X]', key: 'x', x: 325, y: () => G.H - 31, w: 123, open: () => G.Race.openExchange()},
  ]) {
    const scene = G.Engine.scenes[spec.name];
    if (!scene) continue;
    const update = scene.update;
    const render = scene.render;
    const picked = () => G.Input.p(spec.key) || (G.Input.touch ? G.Input.tappedRect : G.Input.clickedRect)
      .call(G.Input, spec.x, spec.y(), spec.w, 19);
    scene.update = function (...args) {
      if (G.Race.dialogOpen) return;
      if (picked()) { G.Audio.select(); spec.open(); return; }
      return update.apply(this, args);
    };
    scene.render = function (ctx) {
      render.call(this, ctx);
      G.UI.button(ctx, spec.label, spec.x, spec.y(), spec.w, 19, {size: 7});
    };
  }
})();
