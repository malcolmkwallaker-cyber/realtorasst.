// The nine seasonal arcade challenges. Every round runs on the scene clock,
// including score reveals and intermissions, so pause freezes everything.
'use strict';
(() => {
const {mint,pink,line,light,rect,label,lines,box,meter,spark,arrow,sprite,phone,guest,cottage,face,backdrop,feature} = G.MiniArt;
const C=G.C, I=G.Input, A=G.Audio;
const gap=()=>Math.floor((G.H-270)/2);
const difficulty=()=>G.State.s.difficulty==='casual'?-1:G.State.s.difficulty==='hard'?1:0;
const press=()=>I.confirm() || I.mouse.clicked;
const keyPad=(keys,w=78,h=40)=>keys.map((key,i)=>({
  key, label:key.toUpperCase(), x:240-(w+6)*keys.length/2+i*(w+6)+3,y:250-h,w,h,
}));

// Battle also uses this helper for its touch-only arrow pad. Only one
// virtual key may fire per pointer press, even at adjoining hit zones.
G.TouchBtns = {
  y(b) { return b.y + G.H - 270; },
  check(btns, always=false) {
    if (!I.touch && !always) return false;
    const b=btns.find(b=>I.clickedRect(b.x,this.y(b),b.w,b.h,2));
    if (!b) return false;
    I.pressVirtual(b.key);
    I.vibrate(8);
    return true;
  },
  hitAny(btns) { return I.touch && I.mouse.clicked && btns.some(b=>I.inRect(b.x,this.y(b),b.w,b.h,2)); },
  draw(c,btns,always=false,lit=null) {
    if (!I.touch && !always) return;
    for(const b of btns) {
      const y=this.y(b), mid=b.x+b.w/2, cy=y+b.h/2;
      const hot=lit===b.key || I.held(b.key) || (I.mouse.down && I.inRect(b.x,y,b.w,b.h,2));
      const hover=!I.touch && I.inRect(b.x,y,b.w,b.h);
      box(c,b.x,y,b.w,b.h,hot?C.yellow:C.navy,hot?light:hover?C.yellow:line);
      if(b.key.startsWith('Arrow')) arrow(c,b.key,mid,cy,hot?C.ink:C.cyan,1.35);
      else label(c,b.label,mid,cy-8,16,hot?C.ink:light);
    }
  },
};

function footer(c,text,cy=G.H-25,w=300) {
  box(c,240-w/2,cy-11,w,22,C.ink,line,1);
  label(c,text,240,cy-5,10,light);
}
function marquee(c,text,y) {
  G.Art.button(c,text,123,y,234,29,true,'play');
}
function intro(c,d) {
  const y=gap()+57;
  box(c,37,y,406,154,'#0c2041f5','#83cee3',5);
  const bob=G.Engine.reducedMotion ? 0 : Math.round(Math.sin(d.t*3)*2);
  box(c,48,y+12,104,110,'#1d4366',line,1);
  for(let i=0;i<8;i++) spark(c,55+i*29%90,y+20+i*37%87,2,'#59abc8');
  face(c,100,y+65+bob,92);

  G.Art.type(c,d.title,293,y+26,17,C.yellow,250);
  let ty=y+47;
  d.howto().forEach((s,i)=>{
    const size=I.touch ? 12 : 11;
    const parts=G.UI.wrap(c,s,247,size);
    parts.forEach(part=>{
      label(c,part,165,ty,size,i===0?light:C.cyan,'left');
      ty+=14;
    });
    ty+=6;
  });
  marquee(c,G.CT('START   /   ENTER OR CLICK','TAP TO START'),y+133);
}
function results(c,s,d) {
  const sc=s.score, y=gap()+48;
  const grade=sc>=.85?'S':sc>=.7?'A':sc>=.5?'B':sc>=.3?'C':'D';
  const color=sc>=.85?C.yellow:sc>=.7?mint:sc>=.5?C.cyan:pink;
  rect(c,0,0,480,G.H,'#061226c4');
  box(c,80,y,320,170,C.navy,color,5);
  G.Art.type(c,d.title,240,y+21,13,light,305);
  box(c,101,y+42,82,82,C.ink,color,1);
  G.Art.type(c,grade,142,y+76,52,color);
  label(c,'RANK',142,y+106,9,light);
  G.Art.type(c,Math.round(sc*100)+'%',288,y+58,28,color);
  meter(c,201,y+80,177,7,Math.min(1,s.t*2.8)*sc,color);
  lines(c,d.gradeLines.call(s),201,y+108,178,10,light);
  marquee(c,G.CT('CONTINUE   /   ENTER','TAP TO CONTINUE'),y+139);
}
G.makeMinigame = (name, def) => {
  const scene={
    ...def,
    enter(params) {
      this.actionId=params.actionId;
      this.phase='intro';
      this.t=this.playT=this.score=0;
      this.flash=this.delay=null;
      this.particles=new G.Particles();
      A.stopMusic();
      this.init();
    },
    exit() { A.startMusic(); },
    finish(raw) {
      if(this.phase==='done')return;
      this.score=raw<=0 ? 0 : G.clamp(raw+(this.bonus?.()||0),0,1);
      this.phase='done'; this.t=0;
      this.delay=this.flash=null;
      this.particles=new G.Particles();
      I.vibrate(this.score>=.6?20:40);
      if(this.score>=.6) {
        A.great();
        if(G.Engine.reducedMotion)return;
        for(const x of [75,405])this.particles.spawn(x,165+gap(),{count:40,life:1.8,vyMin:-170,vyMax:-65,gravity:190,colors:[mint,C.yellow,C.cyan,pink]});
      } else if(this.score>=.35)A.good();
      else A.sadTromb();
    },
    after(seconds,action) { this.delay={seconds,action}; },
    pop(text,color=mint) { this.flash={text,color,t:.68}; },
    burst(x,y,color=mint) {
      if(!G.Engine.reducedMotion)this.particles.spawn(x,y,{count:9,life:.52,colors:[color,light,C.yellow]});
      I.vibrate(10);
    },
    update(dt) {
      this.t+=dt;
      this.particles.update(dt);
      if(this.flash && (this.flash.t-=dt)<=0)this.flash=null;
      if(this.phase==='intro') {
        if(this.t>.12 && press()){ this.phase='play'; this.t=0; A.select(); }
      } else if(this.phase==='play') {
        if(this.delay) {
          const d=this.delay;
          if((d.seconds-=dt)<=0){this.delay=null;d.action();}
          return;
        }
        this.playT+=dt;
        this.play(dt);
        if(this.duration && this.playT>=this.duration && this.phase==='play')this.finish(this.timeUp());
      } else if(this.phase==='done' && this.t>.22 && (press()||this.t>1.8)) {
        G.Engine.goto('map',{result:{actionId:this.actionId,score:this.score}});
      }
    },
    render(c) {
      backdrop(c,this.theme||'lodge',G.Engine.reducedMotion?0:this.t);
      if(this.phase==='intro') { intro(c,this); return; }
      if(this.phase==='done') { results(c,this,this); this.particles.render(c); return; }
      this.draw(c);
      this.particles.render(c);
      rect(c,0,0,G.W,29,C.ink);
      rect(c,0,28,G.W,1,line);
      c.save(); c.font='11px Bungee, sans-serif'; c.textAlign='left'; c.textBaseline='middle';
      c.fillStyle=C.yellow; c.fillText(this.title,11,15,249); c.restore();
      label(c,this.status(),469,9,10,light,'right');
      if(this.duration) {
        const remaining=1-this.playT/this.duration;
        meter(c,0,28,G.W,4,remaining,remaining<.24?pink:C.cyan);
      }
      if(this.flash) {
        const f=this.flash, w=Math.max(115,G.UI.measure(c,f.text,11)+26);
        const y=this.flashY ? this.flashY() : Math.round(G.H/2-13);
        box(c,240-w/2,y,w,24,C.ink,f.color,2);
        label(c,f.text,240,y+6,11,f.color);
      }
    },
  };
  G.Engine.register(name,scene);
};

// 1. Land the call. The wider bands on either side grant partial credit,
// and dead center restores a little lost ground on an earlier miss.
G.makeMinigame('callGame',{
  title:'COLD CALL FRENZY',
  howto:()=>[
    G.CT('Click or press Space when the needle hits green. You get three calls.','Tap anywhere when the needle hits green. You get three calls.'),
    'Hit gold for a bonus. The needle speeds up with every call.',
  ],
  init() {
    this.calls=this.hits=this.perfect=this.points=0;
    this.history=[];
    this.resetNeedle(); A.ring();
  },
  resetNeedle() {
    const width=.26-.026*this.calls-.018*difficulty();
    this.zone={width,start:this.calls?G.rand(.14,.86-width):.5-width/2};
    this.needle=0; this.dir=1; this.speed=1.08+.22*this.calls+.14*difficulty();
    this.locked=false;
  },
  play(dt) {
    if(press()) {
      this.locked=true;
      const d=Math.abs(this.needle-this.zone.start-this.zone.width/2)/(this.zone.width/2);
      const perfect=d<=.32, hit=d<=1, near=d<=1.55;
      const color=perfect?C.yellow:hit?mint:near?C.orange:pink;
      this.history.push(color);
      this.points += perfect ? 1.2 : hit ? 1 : near ? .35 : 0;
      if(hit) {
        this.hits++;
        if(perfect)this.perfect++;
        this.pop(perfect?'PERFECT PITCH!':G.choice(['YOU BETCHA!', 'CALL CONNECTED!', 'LET’S TALK!']),color);
        A[perfect?'great':'good']();
        this.burst(58+364*this.needle,166+gap(),color);
      } else {
        this.pop(near?'CLOSE!  + PARTIAL CREDIT':G.choice(['STRAIGHT TO VOICEMAIL', 'GONE FISHING', 'NEW PHONE. WHO DIS?']),color);
        A.bad();
      }
      this.after(.76,()=>{
        if(++this.calls===3)this.finish(this.points/3);
        else {this.resetNeedle(); A.ring();}
      });
      return;
    }
    this.needle+=dt*this.speed*this.dir;
    if(this.needle>1||this.needle<0){this.needle=G.clamp(this.needle,0,1);this.dir*=-1;}
  },
  status() {return 'CALL  '+(this.calls+1)+' / 3';},
  flashY:()=>101+gap(),
  draw(c) {
    const dy=gap();
    box(c,72,45+dy,336,86,'#102947ee',line);
    face(c,117,88+dy,75);
    phone(c,362+(this.locked||G.Engine.reducedMotion?0:Math.sin(this.t*23)*2),88+dy,1.32);
    for(let i=0;i<31;i++) {
      const amp=this.locked||G.Engine.reducedMotion?1:2+Math.abs(Math.sin(i*7+this.t*7)*Math.cos(i+this.t*4))*16;
      rect(c,163+i*5,80+dy-amp,3,amp*2,i%4===0?light:C.cyan);
    }
    if(!this.locked)label(c,'LINE OPEN',240,106+dy,10,mint);
    const x=58,y=163+dy,w=364, left=x+this.zone.start*w, wide=this.zone.width*w;
    box(c,40,y-15,400,50,C.ink,line);
    rect(c,x,y,w,20,'#a03a56');rect(c,left-.275*wide,y,wide*1.55,20,'#ef8156');
    rect(c,left,y,wide,20,'#24ce91');rect(c,left+wide*.34,y,wide*.32,20,C.yellow);
    for(let i=0;i<=40;i++) rect(c,x+i*w/40,y,1,i%5?3:6,'#ffffff91');
    rect(c,x,y+18,w,2,'#0b183344');
    const px=x+w*this.needle;
    rect(c,px-3,y-4,6,29,C.ink);
    rect(c,px-1.5,y-4,3,29,C.white);
    arrow(c,'ArrowDown',px,y-8,C.white,.8);
    for(let i=0;i<3;i++)box(c,200+28*i,y+44,24,7,this.history[i]||C.dusk,this.history[i]||line,1);
    footer(c,G.CT('CLICK OR PRESS SPACE ON GREEN','TAP ON GREEN'),241+dy);
  },
  gradeLines(){return this.hits+' / 3 CALLS ON TARGET   •   '+this.perfect+' PERFECT';},
});

// 2 and 3. Two lengths of conversation with a shared message interface.
G.TEXT_ROUNDS=[
  {msg:'Can we see it after work?',good:'I’ll check with the seller. What time works?',bad:['I’m already in the driveway.', 'Only if you bring snacks.']},
  {msg:'Do the appliances stay?',good:'Let’s check what the seller included.',bad:['The fridge chooses who stays.', 'Everything that isn’t nailed down.']},
  {msg:'Does the road get plowed?',good:'I’ll check who handles winter access.',bad:['We call that a spring problem.', 'Only if my cousin’s truck starts.']},
  {msg:'Can I put a dock in here?',good:'Let’s check the local rules and shoreline.',bad:['If it floats, it docks.', 'I’ll grab a hammer.']},
  {msg:'Is the basement dry?',good:'Let’s review the disclosures and inspect it.',bad:['Depends how you define “lake.”', 'Ask the walleye downstairs.']},
  {msg:'Can we see the cabin by boat?',good:'I’ll ask about dock access before we go.',bad:['I’m more of a swimmer.', 'Just honk when you get there.']},
  {msg:'Do you have the septic records?',good:'I’ll request the records for you.',bad:['I had a hunch. Does that count?', 'The raccoon ate the folder.']},
  {msg:'How far is it to Grand Rapids?',good:'Where in town would you be driving to?',bad:['Seven songs. Eight in winter.', 'Depends on the moose.']},
  {msg:'We love the place but that price...',good:'Let’s compare recent sales before we offer.',bad:['Prices are fake. Money is fake.', 'Just add a zero and see what happens.']},
  {msg:'Could we live there year-round?',good:'Let’s check the heat, water and winter access.',bad:['How many blankets do you own?', 'Only if winter takes a year off.']},
];

function messageGame(follow) {
  const count=follow?3:4;
  return {
    title:follow?'FOLLOW-UP HOUR':'THUMB STORM',
    howto:()=>[
      follow?'Keep three conversations going. Pick a helpful reply before time runs out.':'Four new messages. Choose the helpful reply before time runs out for each.',
      G.CT('Click a reply, use 1 through 3, or move with arrows and press Enter.','Tap a reply to send it.')+(follow?'':' Quick replies earn a bonus.'),
    ],
    init(){
      this.rounds=G.shuffle(follow?G.Data.FOLLOWUP_ROUNDS:G.TEXT_ROUNDS).slice(0,count);
      this.round=this.points=this.correct=this.streak=0;
      this.limit=(follow?9:6)-difficulty();
      this.newRound();
    },
    newRound(){
      const r=this.rounds[this.round];
      this.opts=G.shuffle([{t:r.good,ok:true},...r.bad.map(t=>({t,ok:false}))]);
      this.sel=0; this.timer=this.limit; this.answered=false;
      A.tick();
    },
    rowH:()=>Math.floor((G.H-128)/3),
    play(dt) {
      this.timer-=dt;
      if(I.up()){this.sel=(this.sel+2)%3; A.move();}
      if(I.down()){this.sel=(this.sel+1)%3; A.move();}
      let picked=I.confirm()?this.sel:-1;
      for(let i=0;i<3;i++) {
        const h=this.rowH();
        if(I.p(String(i+1))||I.clickedRect(37,106+i*h,406,h-4,1)) picked=i;
      }
      if(this.timer>0 && picked<0)return;
      this.sel=picked;
      this.answered=true;
      if(this.opts[picked]?.ok) {
        const quick=!follow && this.timer>this.limit*.56;
        this.points+=follow||quick?1:.85;
        this.streak++; this.correct++;
        this.pop((quick?'LIGHTNING THUMBS!':'NICE REPLY!')+(this.streak>1?'   x'+this.streak:''),quick?C.yellow:mint);
        A.good();
        this.burst(421,120+picked*this.rowH());
      } else {
        this.streak=0;
        this.pop(picked===-1?'TIME’S UP!':'LEFT ON READ',pink); A.bad();
      }
      this.after(this.opts[picked]?.ok ? .65 : 1.1,()=>{
        if(++this.round>=count)this.finish(this.points/count);
        else this.newRound();
      });
    },
    status(){return 'INBOX  '+(this.round+1)+' / '+count;},
    flashY:()=>76,
    draw(c) {
      const r=this.rounds[this.round],h=this.rowH();
      box(c,37,38,406,46,light,C.white);
      phone(c,60,61,.77);
      lines(c,r.msg,84,61,349,13,C.ink);
      meter(c,39,91,369,7,this.timer/this.limit,this.timer<=2?pink:mint);
      box(c,413,88,30,13,C.ink,line,1);
      label(c,Math.max(0,Math.ceil(this.timer))+'s',428,90,9,light);
      this.opts.forEach((opt,i)=>{
        const y=106+i*h, sel=this.sel===i, hover=!I.touch&&I.inRect(37,y,406,h-4);
        const color=this.answered?(opt.ok?mint:sel?pink:line):(sel||hover?C.yellow:line);
        const bg=this.answered?(opt.ok?'#125948':sel?'#732d47':C.ink):sel||hover?'#254c77':C.navy;
        box(c,37,y,406,h-5,bg,color,2);
        const cy=Math.round(y+(h-5)/2);
        box(c,47,cy-11,22,22,color,color,0);
        label(c,i+1,58,cy-6,12,C.ink);
        lines(c,opt.t,80,cy,350,I.touch?13:12,light);
      });
      if(!this.answered) footer(c,G.CT('CLICK A REPLY OR PRESS 1, 2, 3','TAP A REPLY TO SEND'),G.H-14,244);
    },
    bonus(){return follow && G.State.has('crm') ? .05 : 0;},
    gradeLines(){return this.correct+' / '+count+' HELPFUL REPLIES';},
  };
}
G.makeMinigame('textGame',messageGame(false));
G.makeMinigame('followupGame',messageGame(true));

// 4. Each direction has its own chime to reinforce the visual sequence.
const arrows=['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'];
const chime=k=>A.beep([392,523,659,784][arrows.indexOf(k)],.24,'triangle',.14);
G.makeMinigame('listingGame',{
  title:'PITCH PERFECT',
  theme:'lake',
  howto:()=>[
    'Memorize the arrows and their notes. Repeat the sequence after it disappears.',
    G.CT('Click the arrows or use the arrow keys. Each round adds a step.','Tap the arrows in order. Each round adds a step.'),
  ],
  PAD:keyPad(arrows,83,47),
  init(){this.round=this.done=0; this.newSeq();},
  newSeq(){
    this.seq=Array.from({length:3+this.round},()=>G.choice(arrows));
    this.state='show'; this.showIdx=-1; this.showTimer=.44; this.inputIdx=0;
    this.lit=null;
  },
  play(dt) {
    if(this.state==='show') {
      this.showTimer-=dt;
      if(this.showTimer<=0) {
        if(++this.showIdx>=this.seq.length){this.state='input';this.lit=null;A.tick();}
        else {
          this.showTimer=.56-difficulty()*.08;
          this.lit=this.seq[this.showIdx];
          chime(this.lit);
        }
      }
      return;
    }
    G.TouchBtns.check(this.PAD,true);
    const k=arrows.find((key,i)=>I.p(key)||I.p('awsd'[i]));
    if(!k)return;
    const hit=k===this.seq[this.inputIdx];
    if(hit) {
      this.burst(240+(this.inputIdx-(this.seq.length-1)/2)*53,104+gap());
      chime(k);
      if(++this.inputIdx<this.seq.length)return;
      this.done++; this.pop('PITCH LANDED!'); A.good();
    } else {
      this.pop('MISSED A STEP',pink); A.bad();
    }
    this.state='between';
    this.after(.85,()=>{
      if(++this.round>=3)this.finish(this.done/3);
      else this.newSeq();
    });
  },
  status(){return 'ROUND  '+(this.round+1)+' / 3     •     '+this.done+' WON';},
  flashY:()=>146+gap(),
  draw(c){
    const y=gap(), show=this.state==='show';
    box(c,69,53+y,342,86,C.ink,line);
    label(c,show?'WATCH AND LISTEN':'YOUR TURN',240,64+y,12,show?C.yellow:mint);
    this.seq.forEach((key,i)=>{
      const x=240+(i-(this.seq.length-1)/2)*53;
      const lit=show&&this.showIdx===i, played=!show&&i<this.inputIdx;
      const reveal=show?i<=this.showIdx:played||this.state==='between';
      const color=lit?C.yellow:played?mint:C.dusk;
      box(c,x-21,85+y,42,41,color,lit||played?light:line);
      if(reveal)arrow(c,key,x,105+y,lit||played?C.ink:light,1.8);
      else label(c,'?',x,96+y,16,line);
    });
    if(this.state!=='between')footer(c,show?'REMEMBER THE ORDER':G.CT('CLICK OR PRESS THE ARROWS','TAP THE ARROWS IN ORDER'),167+y,261);
    G.TouchBtns.draw(c,this.PAD,true,this.lit);
  },
  bonus(){return G.State.has('drone') ? .05 : 0;},
  gradeLines(){return this.done+' / 3 PITCHES LANDED';},
});

// 5. Six large target cards. Mouse, touch and keyboard all hit the same
// control. An incorrect guess burns that cue, so mashing is not optimal.
G.makeMinigame('showGame',{
  title:'THE GRAND TOUR',
  theme:'lake',
  howto:()=>[
    'Show off six features before the buyers lose interest. Hit the glowing tile as fast as you can.',
    G.CT('Click a tile or press its letter key. A wrong guess skips that feature.','Tap the glowing tile. A wrong guess skips that feature.'),
  ],
  init(){
    this.features=['HOT TUB','GARAGE','GRANITE','LAKE VIEW','FIREPLACE','DOCK'].map((label,i)=>({key:'qweasd'[i],i,label}));
    this.queue=G.shuffle(this.features);
    this.active=null; this.idx=this.hits=this.streak=0;
    this.spawnT=.45;
  },
  pos(i){
    return {x:47+132*(i%3),y:49+gap()+Math.floor(i/3)*86};
  },
  play(dt){
    if(!this.active){
      if((this.spawnT-=dt)<=0) {
        this.active=this.queue[this.idx++];
        this.limit=1.85-this.idx*.095-difficulty()*.18;
        this.activeT=this.limit; A.tick();
      }
      return;
    }
    this.activeT-=dt;
    const picked=this.features.find(f=>{
      const {x,y}=this.pos(f.i);
      return I.p(f.key)||I.clickedRect(x,y,122,76,4);
    });
    if(!picked&&this.activeT>0)return;
    if(picked===this.active){
      const {x,y}=this.pos(picked.i);
      this.streak++; this.hits++; this.active.hit=true;
      this.pop('SOLD ON THE '+picked.label+'!'+(this.streak>1?'   x'+this.streak:''));
      this.burst(x+60,y+25); A.good();
    } else {
      this.streak=0; this.active.hit=false;
      this.pop(picked?'WRONG FEATURE!':'TOO SLOW!',pink); A.bad();
    }
    this.active=null;
    this.spawnT=.4;
    if(this.idx===6)this.after(.6,()=>this.finish(this.hits/6));
  },
  status(){return 'FEATURES HIT   '+this.hits+' / 6';},
  flashY:()=>223+gap(),
  draw(c){
    for(const f of this.features) {
      const {x,y}=this.pos(f.i);
      const on=this.active===f;
      const color=on?C.yellow:f.hit===true?mint:f.hit===false?pink:line;
      if(on)box(c,x-4,y-4,130,84,'#ffc33299',light,0);
      box(c,x,y,122,76,on?'#7a4534':C.navy,color);
      feature(c,f.label,x+61,y+26);
      box(c,x+6,y+6,21,21,color,color,0);
      label(c,I.touch?(on?'!':f.i+1):f.key.toUpperCase(),x+16,y+10,12,C.ink);
      label(c,f.label,x+61,y+51,10,on?C.yellow:light);
      if(on)meter(c,x+8,y+66,106,6,this.activeT/this.limit,C.yellow);
    }
    if(!this.flash)footer(c,G.CT('HIT THE LIT TILE OR PRESS ITS LETTER','TAP THE LIT TILE'),235+gap());
  },
  bonus(){return G.State.has('photographer') ? .08 : 0;},
  gradeLines(){return this.hits+' / 6 BUYER CUES HIT';},
});

// 6. A countdown bar warns of each turn change. Sitting through the
// whole other side's turn earns a bonus, so waiting can win a tight deal.
G.makeMinigame('negotiateGame',{
  title:'DEAL DUEL',
  duration:14,
  howto:()=>[
    G.CT('During TALK, click or press Space repeatedly. Fill the meter to win.','During TALK, tap repeatedly to fill the meter.'),
    'During LISTEN, hold off. Interruptions cost you. A clean listen earns a bonus.',
  ],
  init(){
    this.bar=.33; this.phase2='talk'; this.phaseT=this.limit=2.65;
    this.clean=true; this.listens=0;
  },
  play(dt){
    const talk=this.phase2==='talk';
    this.bar-=(.039+difficulty()*.006)*dt;
    if(press()){
      if(talk){
        this.bar+=.037;
        A.beep(320+this.bar*350,.085,'triangle',.12);
        this.burst(53+374*this.bar,176+gap());
      } else if(this.phaseT<this.limit-.12) {
        this.bar-=.067; this.clean=false;
        this.pop('LET ME FINISH!',pink); A.bad();
      }
    }
    if((this.phaseT-=dt)<=0) {
      if(!talk&&this.clean){this.bar+=.06;this.listens++;this.pop('GOOD LISTENER! +6%');}
      this.phase2=talk?'listen':'talk';
      this.phaseT=this.limit=talk?G.rand(1.5,2.1):G.rand(2.1,2.8);
      this.clean=true;
      A[talk?'thud':'good']();
    }
    this.bar=G.clamp(this.bar,0,1);
    if(this.bar>=1)this.finish(1);
  },
  timeUp(){return this.bar;},
  status(){return 'LEVERAGE  '+G.pct(this.bar)+'     •     '+Math.ceil(this.duration-this.playT)+'s';},
  flashY:()=>213+gap(),
  draw(c){
    const talk=this.phase2==='talk', color=talk?mint:pink, y=gap();
    box(c,43,49+y,394,153,C.ink,line);
    face(c,99,99+y,82);
    face(c,382,99+y,82,G.State.rivalChar());
    box(c,161,67+y,158,59,talk?'#125948':'#732d47',color);
    label(c,talk?'TALK!':'LISTEN',240,75+y,21,color);
    label(c,talk?G.CT('CLICK OR MASH SPACE','TAP REPEATEDLY'):'HANDS OFF!',240,103+y,10,light);
    meter(c,162,135+y,156,6,this.phaseT/this.limit,color);
    label(c,'YOU',99,141+y,9,mint);
    label(c,G.State.rivalChar().name,382,141+y,9,pink);
    meter(c,53,164+y,374,16,this.bar,mint);
    rect(c,53+374*this.bar-1,161+y,3,22,C.white);
    label(c,'NO DEAL',53,186+y,9,pink,'left');
    label(c,'SIGNED',427,186+y,9,mint,'right');
    if(!this.flash)footer(c,'CLEAN LISTENS   '+this.listens,226+y,168);
  },
  gradeLines(){return this.listens+' CLEAN LISTENS   •   '+G.pct(this.bar)+' LEVERAGE';},
});

// 7. Read the next key combo and find the right tools.
G.makeMinigame('inspectGame',{
  title:'FIX-IT FRENZY',
  howto:()=>[
    'Five repairs. Match the tool keys in order to clear each issue before time runs out.',
    G.CT('Click the keys below or type the letters. A mistake resets the current repair.','Tap the matching keys. A mistake resets the current repair.'),
  ],
  duration:16,
  init(){
    const issues=['LEAKY FAUCET','SQUIRRELS (RUDE)','ROOF FROM 1971','RADON TEST','MYSTERY SWITCH','SPOOKY FURNACE','DOOR TO NOWHERE'];
    this.issues=G.shuffle(issues).slice(0,5).map((label,i)=>({
      label,combo:Array.from({length:i>2?3:2},()=>G.choice('qwerasdzxcv')),progress:0,
    }));
    this.current=0;
    this.buildKeys();
  },
  buildKeys(){
    const set=new Set(this.issues[this.current].combo);
    for(const key of G.shuffle([...'qwerasdzxcv'])) {
      if(set.size>=4)break;
      set.add(key);
    }
    this.touchKeys=keyPad(G.shuffle([...set]),75,45);
  },
  play(){
    const cur=this.issues[this.current];
    G.TouchBtns.check(this.touchKeys,true);
    const k=[...'qwerasdzxcv'].find(key=>I.p(key));
    if(!k)return;
    if(k===cur.combo[cur.progress]){
      A.tick();cur.progress++;
      if(cur.progress===cur.combo.length){
        this.burst(181,112+gap());
        this.pop('FIXED! +1'); A.good();
        if(++this.current===this.issues.length)this.finish(1);
        else this.buildKeys();
      }
    } else {cur.progress=0;this.pop('WRONG TOOL!',pink);A.bad();}
  },
  status(){return 'FIXED  '+this.current+' / 5     •     '+Math.ceil(this.duration-this.playT)+'s';},
  timeUp(){return this.current/5;},
  flashY:()=>161+gap(),
  draw(c){
    const cur=this.issues[this.current],y=gap();
    box(c,53,53+y,374,99,C.ink,line);
    cottage(c,118,101+y,this.current);
    label(c,cur.label,294,67+y,14,C.yellow);
    cur.combo.forEach((k,i)=>{
      const x=294+(i-(cur.combo.length-1)/2)*53;
      const active=i===cur.progress,done=i<cur.progress;
      box(c,x-21,91+y,42,40,done?mint:active?C.yellow:C.dusk,active||done?light:line);
      label(c,k.toUpperCase(),x,101+y,18,done||active?C.ink:light);
    });
    if(!this.flash)footer(c,G.CT('CLICK OR TYPE THE LETTERS IN ORDER','TAP THE LETTERS IN ORDER'),174+y);
    G.TouchBtns.draw(c,this.touchKeys,true);
  },
  bonus(){return G.State.has('tc') ? .05 : 0;},
  gradeLines(){return this.current+' / 5 REPAIRS COMPLETE';},
});

// 8. A 100 BPM backing track on the same clock as the notes. Catch-up
// frames trigger just the current eighth note, never a burst of old cues.
G.makeMinigame('videoGame',{
  title:'LIGHTS, CAMERA, LISTING!',
  theme:'studio',
  howto:()=>[
    'Film one great take. Hit each arrow when it reaches the gold line.',
    G.CT('Click a lane or use Left, Down and Right. Chain notes for a streak.','Tap anywhere in the matching lane. Chain notes for a streak.'),
  ],
  duration:13,
  lanes:['ArrowLeft','ArrowDown','ArrowRight'],
  lane(i){return 240+(i-1)*89;},
  init(){
    this.notes=[];
    let lane=G.randInt(0,2);
    for(let i=0;i<16;i++){
      const t=2.4+i*.6;
      this.notes.push({lane,t});
      lane=(lane+G.randInt(1,2))%3;
    }
    this.hits=this.combo=this.best=this.perfect=this.strays=0;
    this.beat=-1; this.lit=null; this.window=.19-difficulty()*.03;
  },
  rhythm(){
    const beat=Math.floor(this.playT/.3);
    if(beat===this.beat)return;
    this.beat=beat;
    const i=beat%16;
    if(beat%2===0){
      A.beep(132,.12,'sine',.18,-92);
      A.beep([131,165,110,147][Math.floor(i/4)],.23,'triangle',.13);
    } else A.beep(1700,.045,'triangle',.035,-400);
    if(beat>=8) A.beep([523,0,659,784,988,0,784,659,440,523,659,0,587,659,784,0][i]||330,.16,'triangle',.075);
  },
  play(dt){
    this.rhythm();
    const y=G.H-72;
    if(this.lit && (this.lit.t-=dt)<=0)this.lit=null;
    const inputs=[I.left(),I.down(),I.right()];
    for(let lane=0;lane<3;lane++){
      const x=this.lane(lane);
      if(!inputs[lane]&&!I.clickedRect(x-44,33,88,G.H-33))continue;
      const note=this.notes.find(n=>n.lane===lane&&!n.hit&&!n.missed&&Math.abs(n.t-this.playT)<=this.window);
      this.lit={lane,t:.13};
      if(note){
        const perfect=Math.abs(note.t-this.playT)<=.084;
        this.hits++; this.combo++; this.best=Math.max(this.best,this.combo);
        if(perfect)this.perfect++;
        note.hit=true;
        this.pop((perfect?'PERFECT!':'NICE!')+'   x'+this.combo,perfect?C.yellow:mint);
        this.burst(x,y); chime(this.lanes[lane]);
      } else {
        this.combo=0; this.strays++; this.pop('OFF BEAT!',pink); A.thud();
      }
      break;
    }
    for(const n of this.notes)if(!n.hit&&!n.missed&&this.playT-n.t>this.window){
      n.missed=true;this.combo=0;this.pop('MISS',pink);
    }
    if(this.notes.every(n=>n.hit||n.missed))this.after(.32,()=>this.finish(this.timeUp()));
  },
  timeUp(){return G.clamp((this.hits-.25*this.strays+.12*this.perfect)/this.notes.length,0,1);},
  status(){return this.hits+' / 16 BEATS     •     BEST   x'+this.best;},
  flashY:()=>40,
  draw(c){
    const lineY=G.H-72;
    const colors=[pink,C.cyan,mint];
    for(let i=0;i<3;i++){
      const x=this.lane(i),lit=this.lit?.lane===i;
      box(c,x-41,33,82,G.H-42,lit?'#356794':'#0c1b3ae6',line);
      for(let j=0;j<4;j++){
        const y=lineY-(1-((j+this.playT/.6)%4)/4)*(lineY-34);
        rect(c,x-40,y,80,1,'#ffffff25');
      }
      rect(c,x-40,lineY-2,80,5,C.yellow);
      box(c,x-35,lineY+17,70,38,lit?colors[i]:C.dusk,colors[i]);
      arrow(c,this.lanes[i],x,lineY+36,lit?C.ink:colors[i],1.6);
    }
    for(const n of this.notes){
      if(n.hit||n.missed)continue;
      const y=lineY-(n.t-this.playT)*(lineY-34)/2.4;
      if(y<29)continue;
      const x=this.lane(n.lane);
      box(c,x-28,y-12,56,24,colors[n.lane],light,1);
      arrow(c,this.lanes[n.lane],x,y,C.ink,1.15);
    }
    box(c,11,65,85,115,C.ink,line);
    face(c,53,112,74);
    label(c,'TAKE 01',53,157,10,pink);
    box(c,384,65,85,73,C.ink,line);
    label(c,'COMBO',426,78,11,light);
    label(c,'x'+this.combo,426,97,21,C.yellow);
    const h=1-(this.playT%.6)/.6;
    for(let i=0;i<8;i++) {
      const ht=(8+Math.abs(Math.cos(i*4+this.playT*3))*21)*h+3;
      rect(c,390+i*10,180-ht,7,ht,colors[i%3]);
    }
  },
  bonus(){return (G.State.char().videoBonus||0)+(G.State.has('camera') ? .15 : 0);},
  gradeLines(){return this.hits+' / 16 BEATS   •   '+this.perfect+' PERFECT';},
});

// 9. Fair, telegraphed waves. Catching four in a row grants a one-hit
// shield so players can risk a crowded lane for a valuable star.
G.makeMinigame('openHouseGame',{
  title:'OPEN HOUSE RUSH',
  theme:'lake',
  howto:()=>[
    G.CT('Drag or use Left and Right. Catch blue guests (+1) and gold stars (+2).','Drag to catch blue guests (+1) and gold stars (+2).'),
    'Avoid red X tokens (-1). Four clean catches earn a shield. Aim for 14 points!',
  ],
  duration:17,
  init(){
    this.px=240; this.items=[]; this.spawnT=this.points=this.streak=0;
    this.shield=false; this.MAX=14;
    // Every run has the same number of scoring opportunities.
    this.deck=[];
    for(let i=0;i<4;i++)this.deck.push(...G.shuffle(['guest','star','guest','kicker','guest','kicker']));
    this.deck.push('star');
  },
  play(dt){
    const sp=330*dt;
    if(I.held('ArrowLeft')||I.held('a'))this.px-=sp;
    if(I.held('ArrowRight')||I.held('d'))this.px+=sp;
    if(I.mouse.down)this.px+=(I.mouse.x-this.px)*Math.min(1,dt*17);
    this.px=G.clamp(this.px,39,441);
    if((this.spawnT-=dt)<=0 && this.deck.length) {
      const kind=this.deck.pop(), x=G.rand(52,428);
      this.items.push({x,kind,pos:0,fall:2.24-this.playT*.053-.12*difficulty()});
      this.spawnT=.57;
    }
    for(let i=this.items.length-1;i>=0;i--){
      const it=this.items[i];it.pos+=dt/it.fall;
      if(it.pos>=1 && Math.abs(it.x-this.px)<43) {
        if(it.kind==='kicker'){
          if(this.shield){this.shield=false; this.pop('SHIELD SAVE!',C.cyan);A.good();}
          else {this.points=Math.max(0,this.points-1);this.pop('COOKIE BANDIT! -1',pink);A.bad();}
          this.streak=0;
        } else {
          const star=it.kind==='star';
          this.points+=star?2:1;this.streak++;
          if(this.streak>=4&&!this.shield){
            this.shield=true;this.streak=0;
            this.pop('SHIELD UP!',C.cyan); A.ability();
          } else {
            this.pop(star?'HOT LEAD! +2':'SIGNED IN! +1',star?C.yellow:mint); A[star?'great':'good']();
          }
          this.burst(it.x,G.H-61,star?C.yellow:mint);
        }
        this.items.splice(i,1);
      } else if(it.pos>1.12){
        if(it.kind!=='kicker')this.streak=0;
        this.items.splice(i,1);
      }
    }
    if(!this.deck.length&&!this.items.length)this.finish(this.timeUp());
  },
  timeUp(){return this.points/this.MAX;},
  status(){return this.points+' / 14 PTS     •     '+(this.shield?'SHIELDED':'STREAK   '+this.streak+' / 4');},
  flashY:()=>35,
  draw(c){
    rect(c,0,33,480,G.H-33,'#08193943');
    for(const it of this.items){
      const x=it.x, y=32+(G.H-94)*it.pos;
      const bad=it.kind==='kicker',star=it.kind==='star';
      const color=bad?pink:star?C.yellow:C.cyan;
      rect(c,x-2,y-24,4,11,color+'77');
      box(c,x-12,y-12,24,24,bad?'#891e42':star?'#70421f':'#1469a1',color,2);
      if(star)sprite(c,G.Sprites.star,x,y,18);
      else if(bad)label(c,'X',x,y-9,17,light);
      else guest(c,x,y);
    }
    sprite(c,G.Sprites[G.State.char().sprite],this.px,G.H-19,28);
    box(c,this.px-36,G.H-56,72,16,this.shield?C.cyan:C.yellow,light);
    label(c,this.shield?'SHIELDED':'SIGN IN',this.px,G.H-53,9,C.ink);
    if(this.shield){
      for(let i=0;i<4;i++) spark(c,this.px+Math.cos(i*1.57+this.t*3)*39,G.H-33+Math.sin(i*1.57+this.t*3)*19,3,C.cyan);
    }
  },
  bonus(){return G.State.char().openHouseBonus||0;},
  gradeLines(){return this.points+' POINTS AT THE OPEN HOUSE';},
});
})();
