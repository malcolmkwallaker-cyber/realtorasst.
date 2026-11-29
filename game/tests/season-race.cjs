'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const storage = new Map();
const ctx = vm.createContext({ localStorage: {
  getItem: k => storage.get(k) ?? null,
  setItem: (k,v) => storage.set(k,v),
  removeItem: k => storage.delete(k),
} });
ctx.window = ctx;
for (const f of ['utils.js','data.js','data2.js','save.js','state.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src',f),'utf8'),ctx,{filename:f});
}
const G = ctx.G, S = G.State;
G.Toast = { push() {} };

for (const mode of ['casual','standard','hard']) {
  const state = S.newGame('bridger',mode);
  let prior = 0;
  let seen = 0;
  for (let i = 1; i <= 24; i++) {
    state.month = Math.floor((i-1)/8);
    state.dayOfMonth = (i-1)%8 + 1;
    // Keep gap under comeback threshold to measure published baseline pace.
    state.stats.homesSold = prior;
    S.runRivalDay();
    assert.ok(state.rival.homesSold - prior <= 1);
    if (state.rival.homesSold > prior) {
      assert.ok(S.takeRivalNews().text.includes('commission'));
      assert.equal(S.takeRivalNews(), null);
      seen++;
    }
    prior = state.rival.homesSold;
    S.runRivalDay();
    assert.equal(state.rival.homesSold, prior, 'same day must not close twice');
  }
  assert.equal(seen, { casual: 6, standard: 7, hard: 11 }[mode]);
  assert.ok(state.rival.volume > 1000000);
}

let s = S.newGame('bridger','standard');
let lateLead = S.spawnLead('firsttime', {force:true,stage:'offer'});
S.applyEventFx('stolenDeal');
assert.equal(s.rival.homesSold,0);
assert.ok(s.rival.leads.some(l=>l.name===lateLead.name));

s = S.newGame('bridger','standard');
s.dayOfMonth = 2;
let response = S.endDay();
assert.equal(response.battleTime,true);
assert.equal(S.listingBattleInfo().ok,false);
assert.equal(s.dayOfMonth,3);
assert.ok(response.passiveLines.some(l=>l.includes('FREE LISTING BATTLE')));
S.resolveBattle(true);
assert.equal(S.standings().player.points,1);
assert.equal(S.standings().player.homes,0);
S.resolveBattle(true);
assert.equal(S.standings().player.points,1,'cannot resolve a battle twice');
s.dayOfMonth = 4;
assert.equal(S.challengeListingBattle(),true);
assert.equal(s.energy,2);
assert.equal(S.challengeListingBattle(),false);
S.resolveBattle(false);
assert.equal(S.standings().rival.points,1);
assert.equal(S.standings().rival.homes,0);

s = S.newGame('bridger','standard');
s.rival.homesSold=8;
const comeback = S.endDay();
assert.ok(comeback.passiveLines.some(l=>l.includes('COME-BACK')));
assert.equal(s.race.comebackUsed,true);

s = S.newGame('bridger','standard');
s.month=2; s.dayOfMonth=8; s.bossIndex=2;
const clean = S.spawnLead('firsttime',{force:true,stage:'pending'});
const hold = S.spawnLead('firsttime',{force:true,stage:'pending'});
clean.delay=2;
hold.issue=true;
const priorStats = s.stats.homesSold;
S.recordMiniGame('followup',.25);
S.recordMiniGame('followup',.75);
const chance = G.chance;
G.chance = () => false;
S.endDay();
G.chance = chance;
assert.equal(s.pendingBoss,true);
assert.equal(S.resolveBoss(true).seasonOver,true);
assert.equal(s.stats.homesSold,priorStats+1);
assert.equal(s.race.finalContracts.length,2);
assert.equal(s.race.pendingCredit,.5);
assert.equal(S.standings().player.points,2.5);
const details = S.seasonDetails();
assert.equal(details.sales[0].value,clean.value);
assert.equal(details.sales[0].offseason,true);
assert.equal(details.bestMini[1].best,.75);
assert.equal(details.bestSale.value,clean.value);
assert.equal(details.rivalName,'MALCOLM');
assert.equal(S.seasonScore(), Math.round(details.scores.reduce((n,x)=>n+x[1],0)));
assert.equal(S.resolveBoss(true).seasonOver,true);
assert.equal(s.stats.homesSold,priorStats+1);

s = S.newGame('bridger','standard');
s.rival.homesSold=1; s.rival.volume=350000;
s.stats.homesSold=1; s.stats.residentialVolume=400000;
assert.equal(S.playerWon(),true);
assert.equal(S.tied(),false);
s.stats.residentialVolume=350000;
assert.equal(S.tied(),true);

// Existing saves lack all race-specific fields. Migrate and retain old totals.
s = S.newGame('bridger','standard');
delete s.race;
delete s.rival.leads; delete s.rival.sales; delete s.rival.points;
s.rival.homesSold=5;
G.Save.save(s);
assert.equal(S.loadGame().rival.homesSold,5);
assert.equal(S.standings().rival.points,5);
assert.equal(S.seasonDetails().sales.length,0);

s = S.newGame('bridger','standard');
s.mode='pass';
assert.equal(S.runRivalDay().length,0);
assert.equal(S.challengeListingBattle(),false);
s.mode='daily';
G.Race={ mode: x=>x.mode, dayLimit: ()=>1 };
assert.equal(S.endDay().seasonOver,true);
assert.equal(s.pendingBoss,false);
delete G.Race;
s = S.newGame('bridger','hard');
s.mode='sprint'; s.stats.homesSold=10;
assert.equal(S.endDay().seasonOver,true);
assert.equal(S.standings().player.points,10);
console.log('Realtor Rivals season / race assertions passed.');
