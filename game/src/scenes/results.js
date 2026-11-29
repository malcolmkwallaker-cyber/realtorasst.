// ============================================================
// scenes/results.js - season recap, hall of fame, season notebook
// ============================================================
'use strict';

G.Results = {
  HISTORY_KEY: 'realtorRivals.seasonArchive.v1',

  archive() {
    try {
      const rows = JSON.parse(localStorage.getItem(this.HISTORY_KEY) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch (_) { return []; }
  },

  recordCompleted() {
    const s = G.State.s;
    if (!s?.seasonOver || s.recorded || G.State.humanRivalMode()) return;
    s.recorded = true;
    const entry = { name: G.State.char().name, homesSold: s.stats.homesSold,
      commission: s.stats.commission, score: G.State.seasonScore(), won: G.State.playerWon(), tied: G.State.tied(),
      date: new Date().toLocaleDateString(), details: G.State.seasonDetails() };
    G.Save.addLeaderboardEntry(entry);
    // Keep recent seasons even if a given score did not make the top-ten board.
    try {
      localStorage.setItem(this.HISTORY_KEY, JSON.stringify([entry, ...this.archive()].slice(0, 50)));
    } catch (_) {}
    if (G.State.raceMode() === 'season' && G.Cloud && G.Cloud.signedIn()) {
      const identity = G.Cloud.loadIdentity();
      if (identity) {
        identity.seasons = (identity.seasons || 0) + 1;
        G.Cloud.saveIdentity(identity);
        try { G.Cloud.push(s); } catch (_) {}
      }
    }
  },

  date(day) {
    const d = G.Data.SEASON.daysPerMonth;
    return (G.Data.SEASON.months[Math.floor((day - 1) / d)] || 'SEASON') + ' D' + ((day - 1) % d + 1);
  },
  money(n) { return '$' + Math.round(n).toLocaleString('en-US'); },
  miniName(id) {
    return ({ call: 'Cold Call', text: 'Thumb Storm', followup: 'Follow-Up Hour', show: 'Grand Tour',
      listing: 'Pitch Perfect', video: 'Make Video', openhouse: 'Open House Rush', negotiate: 'Deal Duel',
      inspect: 'Inspection', commercial: 'Commercial Duel' })[id] || id;
  },
  labeled(ctx, s, y, color = G.C.white, size = 8) {
    for (const line of G.UI.wrap(ctx, s, G.W - 58, size)) {
      G.UI.text(ctx, line, 29, y, { color, size });
      y += size + 3;
    }
    return y;
  },
};

G.Engine.register('seasonEnd', {
  enter() {
    this.t = 0;
    const s = G.State.s;
    this.won = G.State.playerWon();
    this.tied = G.State.tied();
    this.score = G.State.seasonScore();
    this.details = G.State.seasonDetails();
    // Most seasons are recorded by the state finalizer before the result popup.
    G.Results.recordCompleted();
    if (this.won) G.Audio.fanfare(); else G.Audio.sadTromb();
  },

  update(dt) {
    this.t += dt;
    if (this.t < 0.35) return;
    const I = G.Input, y = G.H - 35;
    if (I.p('t') || I.clickedRect(24, y, 132, 22)) {
      G.Audio.select();
      G.Engine.goto('seasonLog', { details: this.details, back: 'seasonEnd' });
      return;
    }
    if (I.p('r') || I.clickedRect(324, y, 132, 22)) {
      const d = this.details;
      if (['season', 'standard', 'solo'].includes(d.mode)) {
        G.State.newGame(d.charId, d.difficulty);
        const s = G.State.s;
        s.cash += 1000;
        G.State.pushLog('A past client sponsors your rematch. +$1,000 starting cash.');
        G.State.autosave();
        G.Engine.goto('map', { newDay: true });
        return;
      }
      G.Engine.goto('title');
      return;
    }
    if (I.confirm() || I.clickedRect(174, y, 132, 22)) {
      G.Audio.select();
      G.Engine.goto('leaderboard', { fromSeason: true });
    }
  },

  render(ctx) {
    const d = this.details;
    const title = this.tied ? 'DEAD HEAT!' : this.won ? 'REALTOR OF THE SEASON!' : 'RIVAL TAKES THIS ONE';
    const col = this.tied ? G.C.yellow : this.won ? G.C.lime : G.C.red;
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    // The engine's unlock banner uses y=4..30; leave that band clear.
    G.UI.text(ctx, title, G.W / 2, 37, { align: 'center', size: 15, color: col, shadow: true });
    G.UI.panel(ctx, 24, 59, 432, 64, { title: 'THE FINAL STANDINGS', titleBg: G.C.teal });
    const { player, rival } = d.standings;
    const rank = (name, side) => name + ':  ' + side.points + ' PTS   ' + side.homes + ' HOMES   ' + G.money(side.volume);
    G.UI.text(ctx, rank('YOU', player), 38, 77, { size: 9, color: G.C.lime });
    G.UI.text(ctx, rank(d.rivalName, rival), 38, 93, { size: 9, color: G.C.red });
    G.UI.text(ctx, 'Tie-break: closed home-sale volume.    Hall of Fame: ' + this.score.toLocaleString(),
      38, 109, { size: 7, color: G.C.gray });

    let y = 133;
    const st = d.stats;
    y = G.Results.labeled(ctx, 'Closed homes / leads received: ' + st.homesSold + ' / ' + st.leadsReceived +
      ' (' + G.pct(st.leadsReceived ? st.homesSold / st.leadsReceived : 0) + ')', y, G.C.yellow);
    y = G.Results.labeled(ctx, 'New clients: ' + st.listings + ' sellers and ' + st.buyers + ' buyers. Not all closed.', y);
    y = G.Results.labeled(ctx, 'Best sale: ' + (d.bestSale ? d.bestSale.name + ', ' + G.money(d.bestSale.value) : 'No home sale recorded'), y);
    y = G.Results.labeled(ctx, 'Best minigame: ' + (d.bestMini ? G.Results.miniName(d.bestMini[0]) + ', ' + G.pct(d.bestMini[1].best) : 'None played'), y);
    const swing = d.turningPoint;
    y = G.Results.labeled(ctx, 'Turning point: ' + (swing ? G.Results.date(swing.day) + ', ' + swing.type +
      ' vs ' + swing.name + (swing.won ? ' won.' : ' lost.') : 'No contest recorded'), y);
    if (d.finalContracts.length) G.Results.labeled(ctx, 'Final contracts: ' + d.finalContracts.length + ' reviewed. See season details.', y, G.C.cyan);
    const buttonY = G.H - 35;
    G.UI.button(ctx, 'SEASON DETAILS [T]', 24, buttonY, 132, 22, { size: 7 });
    G.UI.button(ctx, 'HALL OF FAME [ENTER]', 174, buttonY, 132, 22, { size: 7 });
    G.UI.button(ctx, ['season', 'standard', 'solo'].includes(d.mode) ? 'REMATCH +$1K [R]' : 'TITLE [R]',
      324, buttonY, 132, 22, { size: 7 });
  },
});

G.Engine.register('seasonLog', {
  enter(params = {}) {
    this.live = !!params.live;
    this.data = this.live ? G.State.seasonDetails() : params.details;
    this.back = this.live ? 'map' : params.back || 'leaderboard';
    this.backParams = params.backParams;
    this.tab = 0;
    this.scroll = 0;
    this.tabs = ['SCORE', 'SALES', 'MINIGAMES', 'RIVAL', 'CONTESTS'];
  },
  update() {
    if (!this.data) { G.Engine.goto(this.back, this.backParams); return; }
    const I = G.Input;
    if (I.cancel() || I.clickedRect(G.W - 101, G.H - 34, 80, 20)) {
      G.Audio.back();
      G.Engine.goto(this.back, this.backParams);
      return;
    }
    let tab = this.tab;
    if (I.left()) tab = (tab + this.tabs.length - 1) % this.tabs.length;
    if (I.right()) tab = (tab + 1) % this.tabs.length;
    this.tabs.forEach((_, i) => { if (I.clickedRect(24 + i * 86, 28, 83, 21)) tab = i; });
    if (tab !== this.tab) { this.tab = tab; this.scroll = 0; }
    if (I.up() || I.clickedRect(20, G.H - 34, 50, 20) || (I.drag && I.drag.frameDY > 7)) this.scroll--;
    if (I.down() || I.clickedRect(76, G.H - 34, 60, 20) || (I.drag && I.drag.frameDY < -7)) this.scroll++;
  },
  rows() {
    const e = this.data, { player, rival } = e.standings;
    const st = e.stats;
    const sale = r => G.Results.date(r.day) + ': ' + r.name + '  ' + G.Results.money(r.value) +
      '  +' + G.Results.money(r.commission) + (r.commercial ? ' COMMERCIAL' : '') + (r.offseason ? ' GRACE PERIOD' : '');
    if (this.tab === 1) return e.sales.length ? e.sales.map(sale) : ['No closings recorded in this season history.'];
    if (this.tab === 2) return Object.keys(e.minigames).length ? Object.entries(e.minigames).map(([id, m]) =>
      G.Results.miniName(id) + ': ' + m.runs + ' run(s)  BEST ' + G.pct(m.best) + '  AVG ' + G.pct(m.total / m.runs)) :
      ['No minigames recorded. Results appear here after you play.'];
    if (this.tab === 3) return [
      e.rivalName + ' - ' + e.rivalTitle + '.  ' + rival.homes + ' homes | ' + rival.points + ' race pts',
      'Sales volume ' + G.money(rival.volume) + ' | commission ' + G.money(e.rivalCommission) + ' | followers ' + e.rivalFollowers,
      'Style: ' + e.rivalStrengths.join(' / '),
      'Playable special: ' + e.rivalAbility + ' - ' + e.rivalAbilityDesc,
      ...(e.rivalLeads.length ? ['CURRENT PIPELINE', ...e.rivalLeads.map(l =>
        l.name + '  ' + l.property + '  ' + G.money(l.value) + '  ' + l.stage)] : ['No current rival deals.']),
      ...(e.rivalSales.length ? ['PAST CLOSINGS', ...e.rivalSales.map(l =>
        G.Results.date(l.closedDay) + ': ' + l.name + ', ' + l.property + '  ' + G.money(l.value) +
          '  +' + G.money(l.commission))] : []),
    ];
    if (this.tab === 4) return [
      ...(e.contests.length ? e.contests.map(c => G.Results.date(c.day) + ': ' + c.type +
        ' vs ' + c.name + '  ' + (c.won ? 'WIN' : 'LOSS') + (c.source ? '  ' + c.source : '')) : ['No contests recorded.']),
      ...(e.finalContracts.length ? ['FINAL-DAY CONTRACTS', ...e.finalContracts.map(c =>
        c.name + '  ' + G.money(c.value) + '  ' + c.outcome + (c.credit ? '  +' + c.credit + ' point' : ''))] : []),
    ];
    const sum = e.scores.reduce((a, r) => a + r[1], 0);
    return [
      'Race: ' + player.points + ' pts / ' + player.homes + ' homes / ' + G.money(player.volume) +
        '   vs ' + rival.points + ' pts / ' + rival.homes + ' homes / ' + G.money(rival.volume),
      ...(e.mode === 'sprint' ? ['Sprint: first to 10 homes, or most at Day 16. Ties use closed volume.'] :
        ['Race scoring: 1 per home, 1 per contest win, 0.5 per held home contract.', 'Tied points use closed residential volume.']),
      'Conversion: ' + st.homesSold + ' closings / ' + st.leadsReceived + ' leads received.',
      'Clients signed: ' + st.listings + ' sellers, ' + st.buyers + ' buyers.',
      'Cash earned ' + G.Results.money(st.commission) + ' | Followers ' + st.followers + ' | Reviews ' + st.reviews,
      'Happiness ' + st.happiness + '/100 | Reputation ' + st.reputation + '/100 | Referrals ' + st.referrals,
      'Commercial closings ' + st.commercialDeals + ' | Showdown wins ' + st.bossWins,
      ...(e.seed ? ['Seed: ' + e.seed] : []),
      'HALL OF FAME PERFORMANCE SCORE: ' + Math.round(sum).toLocaleString(),
      ...e.scores.map(r => r[0] + ': ' + r[1].toLocaleString('en-US', { maximumFractionDigits: 2 })),
    ];
  },
  render(ctx) {
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    if (!this.data) return;
    G.UI.panel(ctx, 16, 9, G.W - 32, G.H - 17, { title: 'SEASON NOTEBOOK', titleBg: G.C.teal, bg: G.C.ink });
    this.tabs.forEach((name, i) => G.UI.button(ctx, name, 24 + i * 86, 28, 83, 21, { selected: i === this.tab }));
    const rows = this.rows().flatMap(r => G.UI.wrap(ctx, r, G.W - 58, 8));
    const count = Math.max(1, Math.floor((G.H - 100) / 11));
    this.scroll = G.clamp(this.scroll, 0, Math.max(0, rows.length - count));
    const visible = rows.slice(this.scroll, this.scroll + count);
    visible.forEach((r, i) => G.UI.text(ctx, r, 29, 56 + i * 11, { size: 8, color: G.C.white }));
    G.UI.button(ctx, 'UP', 20, G.H - 34, 50, 20, { disabled: this.scroll === 0 });
    G.UI.button(ctx, 'DOWN', 76, G.H - 34, 60, 20, { disabled: this.scroll + count >= rows.length });
    G.UI.button(ctx, 'BACK [ESC]', G.W - 101, G.H - 34, 80, 20);
  },
});

G.Engine.register('leaderboard', {
  enter(params = {}) {
    this.t = 0;
    this.fromSeason = !!params.fromSeason;
    this.archived = !!params.archive;
    this.entries = this.archived ? G.Results.archive() : G.Save.getLeaderboard();
    this.index = Math.max(0, Math.min(this.entries.length - 1, params.index || 0));
  },
  update(dt) {
    this.t += dt;
    if (this.t < 0.35) return;
    const I = G.Input;
    if (I.cancel() || I.clickedRect(164, G.H - 30, 152, 17)) {
      G.Audio.back();
      G.Engine.goto(this.archived ? 'leaderboard' : 'title');
      return;
    }
    if (I.p('h') || I.clickedRect(47, G.H - 30, 105, 17)) {
      G.Engine.goto('leaderboard', { archive: !this.archived });
      return;
    }
    if (I.up()) this.index = Math.max(0, this.index - 1);
    if (I.down()) this.index = Math.min(Math.max(0, this.entries.length - 1), this.index + 1);
    if (this.entries.length > 10 && (I.left() || I.clickedRect(49, G.H - 55, 40, 16))) {
      this.index = Math.max(0, (Math.floor(this.index / 10) - 1) * 10);
      return;
    }
    if (this.entries.length > 10 && (I.right() || I.clickedRect(G.W - 89, G.H - 55, 40, 16))) {
      const next = (Math.floor(this.index / 10) + 1) * 10;
      if (next < this.entries.length) this.index = next;
      return;
    }
    let open = I.confirm();
    const offset = Math.floor(this.index / 10) * 10;
    this.entries.slice(offset, offset + 10).forEach((e, i) => {
      if (I.clickedRect(51, 45 + 16 * i, G.W - 102, 15)) { this.index = offset + i; open = true; }
    });
    if (!open) return;
    const entry = this.entries[this.index];
    if (entry?.details) G.Engine.goto('seasonLog', { details: entry.details,
      backParams: { archive: this.archived, index: this.index } });
    else if (!entry) G.Engine.goto('title');
    else {
      G.Popup.show({ title: 'OLDER SEASON', lines: ['This season was recorded before detailed history was available.'] });
    }
  },
  render(ctx) {
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.panel(ctx, 40, 10, G.W - 80, G.H - 20, { title: this.archived ? 'SEASON HISTORY - THIS DEVICE' : 'HALL OF FAME - THIS DEVICE', titleBg: G.C.purple });
    if (!this.entries.length) {
      G.UI.text(ctx, 'NO SEASONS COMPLETED YET.', G.W / 2, 110, { align: 'center', size: 10, color: G.C.gray });
      G.UI.text(ctx, 'GO SELL SOME HOUSES!', G.W / 2, 128, { align: 'center', size: 9, color: G.C.yellow });
    } else {
      ['#', 'AGENT', 'HOMES', 'EARNINGS', 'SCORE', 'W/T/L'].forEach((v, i) =>
        G.UI.text(ctx, v, [56, 76, 170, 220, 310, 363][i], 32, { size: 7, color: G.C.gray }));
      const offset = Math.floor(this.index / 10) * 10;
      this.entries.slice(offset, offset + 10).forEach((e, i) => {
        const y = 45 + 16 * i;
        if (offset + i === this.index) { ctx.fillStyle = G.C.blue; ctx.fillRect(51, y, G.W - 102, 15); }
        const rowCol = i === 0 ? G.C.yellow : G.C.white;
        const values = [String(offset + i + 1), e.name, String(e.homesSold), G.money(e.commission), e.score.toLocaleString(),
          e.tied ? 'T' : e.won ? 'W' : 'L', e.details ? '>' : ''];
        values.forEach((v, n) => G.UI.text(ctx, String(v), [56, 76, 170, 220, 310, 363, 408][n], y + 3,
          { size: 8, color: n === 1 ? G.C.lime : rowCol }));
      });
      if (this.entries.length > 10) {
        G.UI.button(ctx, '< PAGE', 49, G.H - 55, 40, 16, { size: 6, disabled: offset === 0 });
        G.UI.button(ctx, 'PAGE >', G.W - 89, G.H - 55, 40, 16, { size: 6, disabled: offset + 10 >= this.entries.length });
      }
      G.UI.text(ctx, G.CT('UP/DOWN SELECT  ENTER OPENS DETAILS', 'TAP A SEASON TO OPEN DETAILS'),
        G.W / 2, G.H - 43, { align: 'center', size: 7, color: G.C.cyan });
    }
    G.UI.button(ctx, this.archived ? 'TOP 10 [H]' : 'HISTORY [H]', 47, G.H - 30, 105, 17, { size: 8 });
    G.UI.button(ctx, this.archived ? 'BACK [ESC]' : 'TITLE [ESC]', 164, G.H - 30, 152, 17, { size: 8 });
  },
});
