// Lake sunset and arcade marquees. Menu hitboxes are shared by drawing and input.
'use strict';
G.Engine.register('title',{
  enter(){
    this.t=0;this.index=0;
    this.buildMenu();
    G.Audio.startMusic();
  },
  buildMenu(){
    const state=G.Save.load();
    this.saved=!!(state&&G.Data.CHARACTERS[state.charId]&&state.stats&&!state.seasonOver);
    this.main=[
      {id:this.saved?'continue':'new',label:this.saved?'CONTINUE':'NEW SEASON',icon:this.saved?'play':'home'},
      {id:'rush',label:'CLOSING RUSH',icon:'bolt'}
    ];
    this.links=[
      {id:'howto',label:'HOW TO PLAY',icon:'guide'},
      {id:'leaderboard',label:'LEADERBOARD',icon:'ranks'},
      {id:'achievements',label:'ACHIEVEMENTS',icon:'cup'}
    ];
    if(this.saved)this.links.unshift({id:'new',label:'NEW SEASON',icon:'home'});
    if(G.Cloud?.enabled())this.links.push({id:'signin',label:G.Cloud.signedIn()?'SIGNED IN':'SIGN IN',icon:'play'});
    this.items=this.main.concat(this.links);
    this.announce();
  },
  announce(){
    document.getElementById('sr').textContent='Realtor Rivals. '+this.items[this.index].label+'. Arrow keys to choose. Enter to play.';
  },
  layout(){
    const extra=G.H-270;
    this.main.forEach((it,i)=>Object.assign(it,{x:166,y:147+extra*.67+(31+extra*.055)*i,w:148,h:25+extra*.055}));
    const w=Math.min(104,432/this.links.length);
    this.links.forEach((it,i)=>Object.assign(it,{x:240+(i-this.links.length/2)*w,y:G.H-48,w,h:24}));
  },
  pick(id){
    G.Audio.select();
    if(id==='continue'){
      const s=G.State.loadGame();
      if(s)G.Engine.goto(s.pendingBoss?'boss':'map');
      else {G.Audio.bad();this.enter();}
    }else if(id==='new'||id==='rush')G.Engine.goto('select',{rush:id==='rush'});
    else if(id==='signin')G.Cloud.showSignIn(async identity=>{
      if(identity)try{const data=await G.Cloud.pull();if(data)G.Save.save(data);}catch{}
      this.enter();
    });
    else G.Engine.goto(id);
  },
  update(dt){
    this.t+=dt;this.layout();
    const I=G.Input,last=this.index,n=this.items.length;
    if(I.up()||I.left())this.index=(last+n-1)%n;
    else if(I.down()||I.right())this.index=(last+1)%n;
    const hover=this.items.findIndex(b=>I.inRect(b.x,b.y,b.w,b.h));
    if(hover!==-1 && ((!I.touch&&(this.mx!==I.mouse.x||this.my!==I.mouse.y))||I.mouse.clicked))this.index=hover;
    this.mx=I.mouse.x;this.my=I.mouse.y;
    if(this.index!==last){G.Audio.move();this.announce();}
    if(I.confirm()||(I.mouse.clicked&&hover!==-1))this.pick(this.items[this.index].id);
  },
  sparkle(ctx,x,y,r,alpha){
    ctx.save();ctx.globalAlpha=alpha;
    ctx.fillStyle='#fff8ce';
    ctx.fillRect(x-r,y-.42,r*2,.84);ctx.fillRect(x-.42,y-r,.84,r*2);
    ctx.fillRect(x-1,y-1,2,2);ctx.restore();
  },
  logo(ctx,t){
    const A=G.Art;
    ctx.save();ctx.translate(240,0);ctx.transform(1,0,-.11,1,7,0);ctx.lineJoin='round';
    // Three-dimensional letter faces with a dark ink keyline and stepped extrusion.
    const word=(str,y,w,h,colors,side)=>{
      ctx.save();
      ctx.font='54px Bungee, sans-serif';
      const m=ctx.measureText(str);
      ctx.translate(0,y);ctx.scale(w/m.width,h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));
      ctx.textBaseline='alphabetic';ctx.textAlign='center';
      const base=m.actualBoundingBoxAscent;
      ctx.strokeStyle='#090f30';ctx.lineWidth=6.6;
      ctx.strokeText(str,0,base+4);ctx.strokeText(str,0,base);
      for(let d=4;d>0;d--){
        ctx.fillStyle=side;ctx.fillText(str,0,base+d);
      }
      ctx.fillStyle=A.gradient(ctx,0,base,colors);ctx.fillText(str,0,base);
      ctx.restore();
    };
    word('REALTOR',31,203,32,['#ffffff','#fffef3','#f9f2e0','#c1ddf4','#92bfe8'],'#5269af');
    word('RIVALS',67,188,40,['#fffaaa','#ffe566','#ffd023','#ff9c25','#ff633c'],'#b63032');
    ctx.restore();
    A.bevel(ctx,159,10,162,16,'#0d1937ed','#8f91c8',4);
    A.type(ctx,'BRIDGER',199,18,10.1,'#ffb080');
    A.type(ctx,'MALCOLM',281,18,10.1,'#82f4c3');
    ctx.save();ctx.translate(240,18);ctx.rotate(-.14);
    A.type(ctx,'VS',0,0,13,'#ffd353');ctx.restore();
    this.sparkle(ctx,148,33,4+Math.sin(t*3),.86);
    this.sparkle(ctx,328,72,3+Math.cos(t*4),.8);
    const y=121;
    ctx.save();ctx.font='700 8px Barlow, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=2;ctx.strokeStyle='#241737';ctx.lineJoin='round';
    ctx.strokeText('NORTHERN MINNESOTA SHOWDOWN',240,y);
    ctx.fillStyle='#fff2c6';ctx.fillText('NORTHERN MINNESOTA SHOWDOWN',240,y);ctx.restore();
  },
  render(ctx){
    const A=G.Art, t=G.Engine.reducedMotion?0:this.t;
    const extra=G.H-270,artH=270+extra*.42;
    this.layout();
    if(A.ready()){
      ctx.save();ctx.imageSmoothingEnabled=true;
      ctx.drawImage(A.image,0,0,480,artH);ctx.restore();
    }
    // Reflected glints on the lake and key.
    for(let i=0;i<21;i++){
      const a=.38+.36*Math.sin(t*2.8+i*9);
      ctx.fillStyle='rgba(255,235,160,'+a+')';
      ctx.fillRect(131+(i*71)%210+Math.sin(t+i)*2,(.663+(i*11%23)/100)*artH,2+i%5,.53);
    }
    this.sparkle(ctx,131,artH*.34,3+Math.sin(t*4)*2,.85+.14*Math.cos(t*4));
    const foot=G.H-51;
    ctx.fillStyle=A.gradient(ctx,artH-66,66,['#080f2900','#09132b48','#09132be8']);
    ctx.fillRect(0,artH-66,480,66);
    ctx.fillStyle='#09132b';ctx.fillRect(0,artH-.5,480,G.H-artH+1);
    ctx.save();ctx.translate(0,extra*.12);this.logo(ctx,t);ctx.restore();
    this.main.forEach((b,i)=>{
      const sel=i===this.index;
      A.button(ctx,b.label,b.x,b.y,b.w,b.h,sel,b.icon);
      if(sel)A.icon(ctx,'play',b.x+b.w-11+Math.sin(t*5),b.y+b.h*.5,G.C.ink,6.5);
    });
    const total=this.links.length*this.links[0].w;
    A.bevel(ctx,240-total/2,foot+3,total,24,'#081835e8','#55739c',3);
    this.links.forEach((b,i)=>{
      const sel=this.index===i+2;
      if(sel)A.bevel(ctx,b.x+1,b.y+1,b.w-2,b.h-2,'#203968','#ffd353',2);
      else if(i>0){ctx.fillStyle='#425d85';ctx.fillRect(b.x,b.y+6,.6,12);}
      const size=this.links.length>4?7:8;
      const width=Math.min(b.w-22,G.UI.measure(ctx,b.label,size));
      A.icon(ctx,b.icon,b.x+b.w/2-width/2-7,b.y+12,sel?G.C.yellow:G.C.cyan,9);
      G.UI.text(ctx,b.label,b.x+b.w/2+7,b.y+8,{align:'center',color:sel?G.C.yellow:G.C.white,size,maxWidth:b.w-22});
    });
    const it=this.items[this.index];
    const hint={
      new:'Outsell your rival in a three-month season',rush:'60 seconds. Grab keys, dodge roadblocks and close deals.',
      continue:'Resume your saved season',howto:'Learn the controls and plan your first sale',
      leaderboard:'Top seasons on this device',achievements:'Track your trophies and secret agents'
    }[it.id];
    G.UI.text(ctx,hint||'',240,G.H-17,{align:'center',size:8,color:'#e1ebff',shadow:true});
  }
});
