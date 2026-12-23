// ============================================================
// scenes/results.js - season end + leaderboard
// ============================================================
'use strict';

G.Engine.register('seasonEnd', {
  enter() {
    this.t = 0;
    this.particles = new G.Particles();
    const s = G.State.s;
    this.won = G.State.playerWon();
    this.tied = G.State.tied();
    this.score = G.State.seasonScore();

    G.State.recordSeason();
    // Cloud: record the completed season (engagement signal for the agent)
    if (G.Cloud && G.Cloud.signedIn()) {
      const id = G.Cloud.loadIdentity();
      id.seasons = (id.seasons || 0) + 1;
      G.Cloud.saveIdentity(id);
      try { G.Cloud.push(s); } catch (e) {}
    }

    if (this.won) G.Audio.fanfare(); else G.Audio.sadTromb();
  },

  update(dt) {
    this.t += dt;
    this.particles.update(dt);
    if (this.won && !G.Engine.reducedMotion && Math.random() < 0.2) {
      this.particles.spawn(G.rand(40, G.W - 40), -4, {
        count: 3, vyMin: 30, vyMax: 70, vxMin: -15, vxMax: 15, gravity: 10,
        colors: [G.C.yellow, G.C.lime, G.C.cyan, G.C.orange], life: 3,
      });
    }
    if (this.t > 1 && (G.Input.confirm() || G.Input.mouse.clicked)) {
      G.Audio.select();
      G.Engine.goto('leaderboard', { fromSeason: true });
    }
  },

  render(ctx) {
    const s=G.State.s, A=G.Art,C=G.C,me=G.State.char(),rival=G.State.rivalChar();
    A.backdrop(ctx,.85);
    ctx.save();ctx.translate(0,(G.H-270)/2);
    A.type(ctx,this.tied?'DEAD HEAT':this.won?'SEASON CHAMPION':'REMATCH?',240,20,19,this.won?C.yellow:C.white);
    const score=(x,ch,count,col,label)=>{
      A.bevel(ctx,x,40,207,69,C.navy,col,4);
      A.portrait(ctx,ch.id,x+4,44,64,61);
      G.UI.text(ctx,label+'   /   '+ch.name,x+137,48,{align:'center',color:col,size:9,maxWidth:125});
      A.type(ctx,count+' SOLD',x+137,81,20,C.white,126);
    };
    score(25,me,s.stats.homesSold,C.cyan,'YOU');
    score(248,rival,s.rival.homesSold,C.orange,'RIVAL');
    const rows=[
      ['COMMISSION',G.money(s.stats.commission)],['BOSS WINS',s.stats.bossWins+' / 3'],['FOLLOWERS',s.stats.followers.toLocaleString('en-US')],
      ['LISTINGS',s.stats.listings],['BUYERS',s.stats.buyers],['REFERRALS',s.stats.referrals],
      ['HAPPINESS',s.stats.happiness+'%'],['CONVERSION',G.pct(G.State.conversionRate())],['BEST S STREAK',s.bestStreak||0]
    ];
    A.bevel(ctx,25,117,430,90,C.navy,'#506590');
    rows.forEach(([label,value],i)=>{
      const x=98+(i%3)*142,y=122+Math.floor(i/3)*28;
      G.UI.text(ctx,label,x,y,{align:'center',color:C.gray,size:8});
      A.type(ctx,String(value),x,y+16,11);
    });
    A.type(ctx,'SCORE   '+this.score.toLocaleString('en-US'),240,221,13,C.yellow);
    A.button(ctx,'HALL OF FAME',158,235,164,24,this.t>1,'cup');
    ctx.restore();
    this.particles.render(ctx);
  },
});

G.Engine.register('leaderboard',{
  enter(){
    this.entries=G.Save.getLeaderboard();
    try{this.best=Number(localStorage.getItem('realtorRivals.rush.v1'))||0;}catch{this.best=0;}
  },
  update(){
    const I=G.Input;
    if(I.cancel()||I.confirm()||I.clickedRect(12,10,61,21)||I.clickedRect(153,G.H-38,174,25)){
      G.Audio.back();G.Engine.goto('title');
    }
  },
  render(ctx){
    const A=G.Art,C=G.C;
    A.backdrop(ctx,.85);
    A.button(ctx,'BACK',12,10,61,21,false);
    A.type(ctx,'HALL OF FAME',240,19,17,C.yellow);
    G.UI.text(ctx,'TOP SEASONS ON THIS DEVICE    /    CLOSING RUSH BEST   '+this.best.toLocaleString('en-US'),240,32,{align:'center',size:8.5,color:C.gray});
    if(!this.entries.length){
      A.bevel(ctx,71,G.H/2-58,338,112,C.navy,'#5f86ae',6);
      A.icon(ctx,'cup',240,G.H/2-29,C.yellow,28);
      A.type(ctx,'NO SEASONS FINISHED YET',240,G.H/2+7,13);
      G.UI.text(ctx,'Finish June to put your name on the board.',240,G.H/2+25,{align:'center',size:10,color:C.gray});
    }else{
      const xs=[37,64,167,235,292,371,437],widths=[22,95,63,49,74,62,26];
      const row=(a,y,col)=>{
        a.forEach((value,i)=>G.UI.text(ctx,String(value),xs[i],y,{size:9,color:col,maxWidth:widths[i]}));
      };
      row(['#','AGENT','MARKET','SOLD','COMMISSION','SCORE','W/L'],49,C.cyan);
      const h=(G.H-107)/10;
      this.entries.slice(0,10).forEach((entry,i)=>{
        const y=62+i*h;
        ctx.fillStyle=i===0?'#5c422e':i%2?'#11274e':'#19315b';
        ctx.fillRect(25,y,437,h-1);
        row([i+1,entry.name,(entry.difficulty||'').toUpperCase(),entry.homesSold,G.money(entry.commission),
          Number(entry.score).toLocaleString('en-US'),entry.won?'W':entry.tied?'T':'L'],y+(h-10)/2,i===0?C.yellow:C.white);
      });
    }
    A.button(ctx,'MAIN MENU',153,G.H-38,174,25,true,'home');
  }
});
