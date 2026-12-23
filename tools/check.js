#!/usr/bin/env node
// Standalone smoke tests. Use in-memory game saves only.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'), memory=new Map();
global.window=global;
global.localStorage={
  getItem:k=>memory.get(k)||null,
  setItem:(k,v)=>memory.set(k,v),
  removeItem:k=>memory.delete(k)
};
require('../src/utils.js');
G.Toast={push(){}};
G.Audio={ability(){}};
for(const name of ['data','data2','save','state'])require('../src/'+name+'.js');
const S=G.State, D=G.Data;
let seed=412;
Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};

const malcolm=S.newGame('malcolm','standard');
S.useAbility();
assert.ok(malcolm.leads.some(l=>l.stage==='appt'));
assert.equal(S.useAbility(),null);
S.performAction('call',1);
S.performAction('video',1);
assert.equal(malcolm.streak,2);
assert.equal(malcolm.cash,750);
assert.equal(malcolm.stats.commission,0);
S.autosave();
assert.equal(S.loadGame().cash,750);
assert.equal(S.s.streak,2);
S.performAction('video',0);
assert.equal(S.s.streak,0);

// A mid-season upgrade should preserve the agent slot, cooldowns and records.
for (const {old, full, id} of G.Save.roster) {
  memory.clear();
  G.Profile.data=null;
  const legacy = S.newGame('malcolm','standard');
  delete legacy.parkerCooldown;
  delete legacy.jordanCooldown;
  delete legacy.jordanTier;
  Object.assign(legacy, {charId:old, blakeCooldown:4, tylerCooldown:2, tylerTier:3, cash:12500});
  G.Save.save(legacy);
  memory.set(G.Profile.KEY,JSON.stringify({unlocks:{[old]:true,grandpa:true},achievements:{scalemode:true}}));
  G.Profile.data=null;
  memory.set(G.Save.LB_KEY,JSON.stringify([{name:full,score:7000}]));
  assert.equal(G.Save.load().charId,id);
  const restored = S.loadGame();
  assert.equal(S.char().id,id);
  assert.deepEqual([restored.parkerCooldown,restored.jordanCooldown,restored.jordanTier,restored.cash],[4,2,3,12500]);
  assert.ok(G.Profile.unlocked(id)&&G.Profile.unlocked('grandpa')&&G.Profile.has('scalemode'));
  assert.deepEqual(G.Save.getLeaderboard(),[{name:D.CHARACTERS[id].name,score:7000}]);
  S.autosave();
  assert.equal(S.loadGame().charId,id);
}

// Exercise the rare mentor rolls independently of the season simulations.
memory.clear();
G.Profile.data=null;
const chance=G.chance;
const team=S.newGame('bridger','standard');
assert.ok(!G.Profile.unlocked('parker')&&!G.Profile.unlocked('jordan'));
G.chance=p=>p===D.PARKER.scaleChance;
assert.equal(S.visitParker().title,'ALL HANDS');
assert.ok(G.Profile.unlocked('parker')&&G.Profile.has('scalemode'));
assert.ok(S.visitJordan().used);
for(let tier=1;tier<=3;tier++){
  team.mentorUsedToday=false;
  team.jordanCooldown=0;
  team.energy=S.maxEnergy();
  G.chance=p=>p===D.JORDAN.overrideChance;
  const res=S.visitJordan();
  assert.equal(team.jordanTier,tier);
  assert.equal(res.title,tier===3?'CALLBACK BLITZ':'PIPELINE SWEEP');
  assert.equal(G.Profile.unlocked('jordan'),tier===3);
}
assert.ok(G.Profile.has('sysoverride'));
G.chance=chance;

let completed=0;
for(const char of Object.keys(D.CHARACTERS)){
  for(const difficulty of Object.keys(D.BALANCE)){
    memory.clear();G.Profile.data=null;
    const s=S.newGame(char,difficulty);
    for(let day=1;day<=24;day++){
      assert.equal(S.totalDay(),day);
      if(s.pendingBattle)S.resolveBattle(day%2===0);
      S.useAbility();
      let turns=0;
      while(s.energy>0){
        const action=['close','inspect','negotiate','offer','listing','show','call','followup','video','openhouse'].find(id=>S.actionAvailable(id).ok);
        if(!action)break;
        const a=D.ACTIONS.find(a=>a.id===action);
        S.performAction(action,a.minigame?G.rand(.3,1):null);
        assert.ok(s.energy>=0&&++turns<15);
      }
      const r=S.endDay();
      assert.equal(r.bossTime,day%8===0);
      assert.ok(!s.pendingBattle||!s.pendingBoss);
      if(r.bossTime)S.resolveBoss(day===24||G.chance(.6));
      assert.ok(Number.isFinite(s.cash)&&Number.isFinite(S.seasonScore()));
      assert.equal(new Set(s.leads.map(l=>l.id)).size,s.leads.length);
    }
    assert.ok(s.seasonOver&&!G.Save.hasSave()&&G.Profile.unlocked('grandpa'));
    S.recordSeason();
    assert.equal(G.Save.getLeaderboard().length,1);
    completed++;
  }
}
const page=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const [,filename] of page.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)){
  new vm.Script(fs.readFileSync(path.join(root,filename),'utf8'),{filename});
}
const bundle=fs.readFileSync(path.join(root,'dist/realtor-rivals.html'),'utf8');
assert.ok(!bundle.includes('<script src=')&&!bundle.includes('src="src/')&&!bundle.includes('url("src/'));
assert.ok(bundle.includes('data:image/png;base64,')&&bundle.includes('data:font/woff2;base64,'));
console.log(completed+' character and difficulty seasons, saves, streaks, records and offline bundle passed.');
