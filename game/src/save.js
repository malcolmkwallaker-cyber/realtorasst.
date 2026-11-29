// ============================================================
// save.js - localStorage save/load + leaderboard
// ============================================================
'use strict';

G.Save = {
  KEY: 'realtorRivals.save.v1',
  LB_KEY: 'realtorRivals.leaderboard.v1',
  IMPORT_KEY: 'realtorRivals.imported.v1',

  hasSave() {
    try { return !!localStorage.getItem(this.KEY); } catch (e) { return false; }
  },

  save(state, pass = null) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({ v: 1, ts: Date.now(), state, ...(pass ? { pass } : {}) }));
      return true;
    } catch (e) { return false; }
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return data.state || null;
    } catch (e) { return null; }
  },

  loadPass() {
    try {
      const p = JSON.parse(localStorage.getItem(this.KEY))?.pass;
      return p?.players?.length === 2 && [0, 1].includes(p.active) &&
        p.players.every((s, i) => s?.race?.mode === 'pass' && s.race.player === i)
        ? p : null;
    } catch { return null; }
  },

  clear() {
    try { localStorage.removeItem(this.KEY); } catch (e) {}
  },

  // ---- Leaderboard ----
  getLeaderboard() {
    try {
      const raw = localStorage.getItem(this.LB_KEY);
      const entries = raw ? JSON.parse(raw) : [];
      return Array.isArray(entries) ? entries : [];
    } catch (e) { return []; }
  },

  addLeaderboardEntry(entry) {
    const s = G.State.s;
    if (s?.race) entry = { ...entry, seed: s.race.seed, mode: G.Race.mode(s) };
    return this.storeLeaderboard([...this.getLeaderboard(), entry]);
  },

  getImportedLeaderboard() {
    try {
      const rows = JSON.parse(localStorage.getItem(this.IMPORT_KEY) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  },

  importLeaderboard(entries) {
    const rows = this.getImportedLeaderboard();
    const fingerprint = e => [e.name, e.seed, e.mode, e.homesSold, e.score, e.date].join('|');
    const known = new Set(rows.map(fingerprint));
    for (const e of entries) {
      const key = fingerprint(e);
      if (known.has(key)) continue;
      rows.push({ ...e, imported: true });
      known.add(key);
    }
    rows.sort((a, b) => b.score - a.score);
    const top = rows.slice(0, 10);
    try { localStorage.setItem(this.IMPORT_KEY, JSON.stringify(top)); } catch {}
    return top;
  },

  storeLeaderboard(lb) {
    lb.sort((a, b) => b.score - a.score);
    const top = lb.slice(0, 10);
    try { localStorage.setItem(this.LB_KEY, JSON.stringify(top)); } catch (e) {}
    return top;
  },
};
