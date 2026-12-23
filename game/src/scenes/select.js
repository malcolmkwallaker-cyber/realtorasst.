'use strict';
G.Engine.register('select',{
  ORDER:['bridger','malcolm','grandpa','influencer','veteran','rookie','parker','jordan'],
  DIFFS:['casual','standard','hard'],
  enter(params={}){
    this.t=0;this.index=0;this.diffIndex=1;this.phase='char';this.rush=!!params.rush;
    this.announce();
  },
  charAt(i){return G.Data.CHARACTERS[this.ORDER[i]];},
  isUnlocked(i){return G.Profile.unlocked(this.ORDER[i]);},
  announce(){
    const c=this.charAt(this.index);
    document.getElementById('sr').textContent=this.phase==='char'?
      (this.isUnlocked(this.index)?c.name+'. '+c.title+'. '+(this.rush?'Enter to drive':c.ability.desc):c.name+'. Locked. '+c.unlockHint):
      this.phase==='difficulty'?this.DIFFS[this.diffIndex]+'. '+G.Data.BALANCE[this.DIFFS[this.diffIndex]].desc:'Replace the current season?';
  },
  boxes(){
    const offset=(G.H-270)/2;
    this.back={x:12,y:10,w:59,h:20};
    this.start={x:147,y:offset+236,w:186,h:24};
    this.agents=[0,1].map(i=>({x:21+223*i,y:offset+44,w:215,h:this.rush?169:133}));
    if(!this.rush)for(let i=0;i<6;i++)this.agents.push({x:21+74*i,y:offset+183,w:68,h:46});
    this.modes=this.DIFFS.map((_,i)=>({x:18+i*150,y:offset+57,w:144,h:162}));
    this.options=[{x:103,y:offset+158,w:131,h:28},{x:246,y:offset+158,w:131,h:28}];
  },
  pick(){
    if(!this.isUnlocked(this.index)){G.Audio.bad();return;}
    G.Audio.select();
    if(this.rush)G.Engine.goto('rush',{agent:this.ORDER[this.index]});
    else {this.phase='difficulty';this.announce();}
  },
  startGame(){
    if(this.phase!=='replace' && G.Save.hasSave()){
      this.phase='replace';this.answer=0;this.announce();return;
    }
    G.State.newGame(this.ORDER[this.index],this.DIFFS[this.diffIndex]);
    G.State.autosave();
    G.Audio.fanfare();G.Engine.goto('map',{newDay:true});
  },
  backOut(){
    G.Audio.back();
    if(this.phase==='replace')this.phase='difficulty';
    else if(this.phase==='difficulty')this.phase='char';
    else G.Engine.goto('title');
    this.announce();
  },
  update(dt){
    this.t+=dt;this.boxes();
    const I=G.Input;
    const hit=b=>I.inRect(b.x,b.y,b.w,b.h);
    if(I.cancel()||(I.mouse.clicked&&hit(this.back))){this.backOut();return;}
    const slot=this.phase==='replace'?'answer':this.phase==='difficulty'?'diffIndex':'index';
    const row=slot==='answer'?this.options:slot==='diffIndex'?this.modes:this.agents;
    const prev=this[slot];
    let next=prev;
    if(I.left()||I.up())next=(prev+row.length-1)%row.length;
    if(I.right()||I.down())next=(prev+1)%row.length;
    const i=row.findIndex(hit);
    if(i!==-1 && I.mouse.clicked)next=i;
    if(prev!==next){
      this[slot]=next;G.Audio.move();this.announce();
    }
    if(I.confirm() || (I.mouse.clicked && (i!==-1&&(prev===i||slot==='answer')||slot!=='answer'&&hit(this.start)))){
      if(slot==='index')this.pick();
      else if(slot==='answer'&&next===0)this.backOut();
      else this.startGame();
    }
  },
  render(ctx){
    this.boxes();const A=G.Art,C=G.C;
    A.backdrop(ctx,.79);
    A.button(ctx,'BACK',12,10,59,20,false);
    const h=this.phase==='char'?this.rush?'PICK YOUR DRIVER':'CHOOSE YOUR AGENT':'CHOOSE YOUR MARKET';
    A.type(ctx,h,240,20+(G.H-270)/5,17,C.white,308);
    if(this.phase==='replace'){
      const y=G.H/2;
      A.bevel(ctx,85,y-58,310,123,C.navy,C.orange,5);
      A.type(ctx,'REPLACE SEASON?',240,y-34,15,C.yellow);
      G.UI.text(ctx,'Starting over replaces the season saved on this device.',240,y-10,{size:10,align:'center'});
      G.UI.text(ctx,'Your achievements and records stay.',240,y+3,{size:9,align:'center',color:C.gray});
      this.options.forEach((b,i)=>A.button(ctx,i?'START OVER':'KEEP SAVE',b.x,b.y,b.w,b.h,this.answer===i));
      return;
    }
    const selected=this.phase==='char'?this.index:this.diffIndex;
    if(this.phase==='difficulty'){
      const data=[
        ['EASYGOING','4 starting leads','Slower rival','Patient clients','1 day to close'],
        ['STANDARD','3 starting leads','Competitive rival','Follow up daily','2 days to close'],
        ['CUTTHROAT','2 starting leads','Relentless rival','Leads cool fast','More setbacks']
      ];
      const tint=[C.lime,C.cyan,C.orange];
      G.UI.text(ctx,this.charAt(this.index).name+'   /   APRIL TO JUNE   /   24 GAME DAYS',240,this.modes[0].y-18,{size:9,align:'center',color:C.gray});
      this.modes.forEach((b,i)=>{
        const {x,y,w,h}=b,sel=selected===i,mid=x+w/2;
        A.bevel(ctx,x,y,w,h,A.gradient(ctx,y,h,[sel?'#27568b':'#25375d','#0b1c3c']),sel?C.yellow:'#5579a6',5);
        for(let n=0;n<=i;n++)A.icon(ctx,'star',mid+(n-i*.5)*17,y+24,tint[i],14);
        A.type(ctx,data[i][0],mid,y+49,12,tint[i],w-16);
        data[i].slice(1).forEach((line,n)=>G.UI.text(ctx,line,mid,y+67+n*16,{size:10,align:'center'}));
        if(sel)A.type(ctx,'SELECTED',mid,y+145,8,C.yellow);
      });
    }else{
      this.agents.forEach((b,i)=>{
        const c=this.charAt(i),sel=i===selected,un=this.isUnlocked(i),{x,y,w,h}=b;
        let col=i===0?'#ffa074':i===1?'#6eeec5':C.cyan;
        A.bevel(ctx,x,y,w,h,A.gradient(ctx,y,h,sel?['#254a79','#132747']:['#192e55','#0c1934']),sel?C.yellow:'#5678a6',4);
        if(i<2){
          const pw=this.rush?111:91,ph=this.rush?161:105;
          A.portrait(ctx,c.id,x+4,y+4,pw,ph);
          const tx=x+pw+10,cx=tx+(w-pw-15)/2;
          if(this.rush){
            A.type(ctx,c.name,cx,y+44,14,col,w-pw-19);
            G.UI.text(ctx,i?'Lake turquoise':'Sunset orange',cx,y+60,{align:'center',size:9,color:C.gray});
            ctx.drawImage(G.RushCar(c.id),cx-34,y+79,68,43);
            if(sel)A.type(ctx,'SELECTED',cx,y+141,9,C.yellow);
          }else{
            A.type(ctx,c.name,cx,y+19,14,col,100);
            G.UI.text(ctx,c.title,cx,y+31,{size:9,color:C.white,align:'center',maxWidth:104});
            c.strengths.forEach((st,n)=>G.UI.text(ctx,st,tx+5,y+51+n*14,{size:8.4,color:C.gray,maxWidth:103}));
            ctx.fillStyle=sel?C.yellow:'#1e416e';ctx.fillRect(x+4,y+h-22,w-8,18);
            A.type(ctx,c.ability.name,x+w/2,y+h-13,9,sel?C.ink:col);
          }
        }else{
          if(c.id==='parker'||c.id==='jordan'){
            if(un)A.portrait(ctx,c.id,x+21,y+2,26,30);
            else A.icon(ctx,'lock',x+w/2,y+16,sel?C.yellow:C.slate,14);
            G.UI.text(ctx,c.name,x+w/2,y+33,{size:7.5,align:'center',color:C.white,maxWidth:w-6});
          }else if(un)A.portrait(ctx,c.id,x+19,y+4,30,36);
          else {A.icon(ctx,'lock',x+w/2,y+17,sel?C.yellow:C.slate,14);G.UI.text(ctx,'SECRET 0'+(i-1),x+w/2,y+29,{size:7.5,align:'center',color:C.gray});}
        }
      });
      const ch=this.charAt(selected),un=this.isUnlocked(selected);
      const detail=this.rush?'Choose a car color. Both drive the same.':!un?'UNLOCK   /   '+ch.unlockHint:(selected>1?ch.name+'    /    ':'')+ch.ability.desc;
      G.UI.text(ctx,detail,240,this.agents[0].y-14,{size:8.5,color:un?C.white:C.yellow,align:'center',maxWidth:432});
    }
    const b=this.start;
    A.button(ctx,this.phase==='difficulty'?'START SEASON':this.isUnlocked(selected)?(this.rush?'DRIVE AS ':'PLAY AS ')+this.charAt(selected).name:'LOCKED',b.x,b.y,b.w,b.h,this.phase==='difficulty'||this.isUnlocked(selected),'play');
  }
});
