// ============================================================
// save.js - localStorage save/load + leaderboard
// ============================================================
'use strict';

G.Save = {
  KEY: 'realtorRivals.save.v1',
  LB_KEY: 'realtorRivals.leaderboard.v1',

  // Read older seasons before the title screen checks whether Continue is valid.
  // Only modify parsed copies. Existing save slots stay intact until the next save.
  roster: [
    { old: 'blake', full: 'BLAKE SUDDATH', id: 'parker' },
    { old: 'tyler', full: 'TYLER LEWIS', id: 'jordan' },
  ],

  migrateSeason(state) {
    if (!state) return null;
    for (const { old, id } of this.roster) {
      if (state.charId === old) state.charId = id;
      for (const suffix of ['Cooldown', 'Tier']) {
        if (state[old + suffix] == null) continue;
        state[id + suffix] ??= state[old + suffix];
        delete state[old + suffix];
      }
    }
    return state;
  },

  migrateUnlocks(unlocks) {
    for (const { old, id } of this.roster) {
      if (unlocks[old]) unlocks[id] = true;
      delete unlocks[old];
    }
    return unlocks;
  },

  hasSave() {
    try { return !!localStorage.getItem(this.KEY); } catch (e) { return false; }
  },

  save(state) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({ v: 1, ts: Date.now(), state }));
      return true;
    } catch (e) { return false; }
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return this.migrateSeason(data.state);
    } catch (e) { return null; }
  },

  clear() {
    try { localStorage.removeItem(this.KEY); } catch (e) {}
  },

  // ---- Leaderboard ----
  getLeaderboard() {
    try {
      const raw = localStorage.getItem(this.LB_KEY);
      const entries=raw?JSON.parse(raw):[];
      if (!Array.isArray(entries)) return [];
      const scores = entries.filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score));
      for (const entry of scores) {
        const agent = this.roster.find(r => r.full === entry.name.toUpperCase() || r.old === entry.name.toLowerCase());
        if (agent) entry.name = G.Data.CHARACTERS[agent.id].name;
      }
      return scores;
    } catch (e) { return []; }
  },

  addLeaderboardEntry(entry) {
    const lb = this.getLeaderboard();
    lb.push(entry);
    lb.sort((a, b) => b.score - a.score);
    const top = lb.slice(0, 10);
    try { localStorage.setItem(this.LB_KEY, JSON.stringify(top)); } catch (e) {}
    return top;
  },
};
