// Original pixel scenery and controls shared by the seasonal challenges.
'use strict';
G.MiniArt = (() => {
  const C = G.C, mint = '#6ff4be', pink = '#ff7882', line = '#5484aa', light = '#e7f5ff';
  function rect(c,x,y,w,h,color) {
    c.fillStyle=color; c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function label(c,t,x,y,size=10,color=C.white,align='center') {
    G.UI.text(c,String(t),x,y,{size,color,align});
  }
  function lines(c,t,x,cy,w,size=10,color=C.white,align='left') {
    const text=G.UI.wrap(c,t,w,size);
    const gap=size+2;
    text.forEach((s,i)=>label(c,s,x,cy-text.length*gap/2+i*gap+1,size,color,align));
  }
  // Clipped corners with a raised top edge and a dark bottom bevel.
  function box(c,x,y,w,h,fill=C.navy,edge=line,depth=3) {
    function shape(x,y,w,h,color,d) {
      rect(c,x+d,y,w-2*d,h,color);
      rect(c,x,y+d,w,h-2*d,color);
      rect(c,x+1,y+1,w-2,h-2,color);
    }
    if (depth) shape(x,y+depth,w,h,'#06122a',3);
    shape(x,y,w,h,edge,3);
    shape(x+1,y+1,w-2,h-2,fill,2);
    rect(c,x+3,y+1,w-6,1,'#ffffff1a');
  }
  function meter(c,x,y,w,h,pct,color) {
    rect(c,x-1,y-1,w+2,h+2,'#07152f');
    rect(c,x,y,w,h,'#2b4364');
    const len = w * G.clamp(pct,0,1);
    rect(c,x,y,len,h,color);
    rect(c,x,y,len,1,'#ffffff77');
    for (let i=1;i<10;i++) rect(c,x+w*i/10,y,1,h,'#07152f55');
  }
  function spark(c,x,y,r,color) {
    rect(c,x-r,y,2*r+1,1,color);
    rect(c,x,y-r,1,2*r+1,color);
    if(r>3) rect(c,x-1,y-1,3,3,color);
  }
  function arrow(c,key,x,y,color,size=1) {
    c.save(); c.translate(x,y);
    c.rotate(({ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3}[key]||0)*Math.PI/2);
    c.scale(size,size);
    for (let i=0;i<=5;i++) rect(c,-i-1,i-6,i*2+2,1,color);
    rect(c,-2,0,4,6,color);
    c.restore();
  }
  function sprite(c,sp,x,y,width,flip=false) {
    if (!sp) return;
    G.drawSprite(c,sp,x-width/2,y-sp.height*width/sp.width/2,width/sp.width,flip);
  }
  function phone(c,x,y,scale=1) {
    c.save(); c.translate(Math.round(x),Math.round(y)); c.scale(scale,scale);
    box(c,-15,-23,30,46,C.ink,'#96bedb',1);
    rect(c,-12,-19,24,34,'#1873b0');
    rect(c,-12,3,24,12,'#125394');
    rect(c,-4,-21,8,1,line);
    rect(c,-3,18,6,1,light);
    box(c,-9,-15,18,14,light,light,0);
    rect(c,-7,-2,3,3,light);
    for(let i=-5;i<6;i+=5) rect(c,i-1,-9,2,2,C.ink);
    rect(c,-9,6,7,5,pink); rect(c,2,6,7,5,mint);
    c.restore();
  }
  function guest(c,x,y) {
    rect(c,x-5,y-8,10,9,'#733b4a');
    rect(c,x-4,y-5,8,7,'#ffca95');
    rect(c,x-2,y-4,1,2,C.ink); rect(c,x+1,y-4,1,2,C.ink);
    rect(c,x-6,y+2,12,6,'#e4fafc'); rect(c,x-3,y+2,6,2,'#ffca95');
    rect(c,x-4,y+6,1,2,C.cyan); rect(c,x+3,y+6,1,2,C.cyan);
  }
  // A cedar cottage under repair, with progress shown by five lit windows.
  function cottage(c,x,y,count) {
    c.save();c.translate(x,y);c.scale(2,2);
    const r=(x,y,w,h,color)=>rect(c,x,y,w,h,color);
    r(-26,15,52,2,'#29747b'); r(-23,17,46,1,'#173e57');
    pine(c,-20,15,30,'#174158','#257769');pine(c,20,15,23,'#174158','#257769');
    r(-16,-3,32,18,'#b7644d');
    for(let i=0;i<9;i++)r(-16,-3+i*2,32,1,'#f5995e');
    r(8,-16,5,11,'#b76555');r(7,-17,7,2,'#f7a56e');
    for(let i=0;i<7;i++){
      r(-4-i*2,-15+i*2,8+i*4,2,'#354778');
      r(-4-i*2,-15+i*2,8+i*4,1,'#405a89');
    }
    r(-19,-2,38,2,'#f5d695');
    r(-4,-3,8,7,'#ea824e');
    r(-4,5,8,10,'#613d51');r(-3,6,6,9,'#8f494a');r(1,10,1,1,C.yellow);
    for(let i=0;i<6;i++)r(-i,-9+i,1+i*2,1,'#f5d695');
    for(let i=0;i<5;i++){
      const x=[-11,-6,0,6,11][i],y=i===2?-2:6;
      r(x-2,y-3,5,7,'#592d43');r(x-1,y-2,3,5,i<count?C.yellow:'#456799');
      r(x-1,y,3,1,'#592d43');
    }
    r(-6,15,12,1,light);r(-7,16,14,2,'#5c789f');
    c.restore();
  }
  function face(c,x,y,w,ch=G.State.char()) {
    if(G.Art?.portrait && (ch.id==='malcolm'||ch.id==='bridger')) {
      G.Art.portrait(c,ch.id,x-w/2,y-w/2,w,w);
    } else {
      sprite(c,G.Sprites[ch.sprite],x,y,w*.75);
    }
  }
  function pine(c,x,y,h,dark,lit) {
    rect(c,x-h*.044,y-h*.8,h*.09,h*.8,dark);
    for(let i=0;i<4;i++){
      const wide=h*(.115+.035*i), top=y-h+i*h*.185;
      for(let j=0;j<8;j++) {
        const w=1+Math.round(wide*j/8);
        rect(c,x-w,top+h*.04*j,2*w,h*.04+1,dark);
        rect(c,x-w,top+h*.04*j,w*(j%2?.5:.84),h*.04+1,lit);
      }
    }
  }
  function disk(c,x,y,r,color) {
    for (let i=-r;i<=r;i++) {
      const width=Math.round(Math.sqrt(r*r-i*i));
      rect(c,x-width,y+i,2*width+1,1,color);
    }
  }
  // Paint once at native pixel resolution. The water glints and clouds
  // are composited separately so only the moving pieces cost per frame.
  let layer, theme;
  function landscape(mode) {
    if (layer && theme===mode && layer.height===G.H) return layer;
    theme=mode;
    layer=document.createElement('canvas');
    layer.width=G.W; layer.height=G.H;
    const c=layer.getContext('2d'), H=G.H, horizon=Math.round(H*.5);
    const night=mode==='studio', dawn=mode==='lodge';
    const sky=night?['#15214b','#64489d','#f07a98']:dawn?['#225798','#ef8d91','#ffcf84']:['#2969ba','#61c9e7','#fff3cc'];
    function band(y,h,colors) {
      const gr=c.createLinearGradient(0,y,0,y+h);
      colors.forEach((s,i)=>gr.addColorStop(i/(colors.length-1),s));
      rect(c,0,y,480,h,gr);
    }
    band(0,horizon,sky);
    if(night) for(let i=0;i<80;i++) rect(c,i*337%480,i*193%horizon,1,1,'#fde4ffae');
    disk(c,374,Math.floor(horizon*.66),31,'#ffecba32');
    disk(c,374,Math.floor(horizon*.66),23,night?'#fff6ce':'#fff4b8');
    for(let i=0;i<13;i++) {
      const x=i*227%500-20,y=37+i*53%(horizon-48);
      rect(c,x,y,38+i%4*8,3,'#ffefda69'); rect(c,x+12,y-3,25,3,'#ffefda69');
      rect(c,x+6,y+6,22,1,'#fff9de66');
    }
    for(let i=0;i<2;i++) {
      for(let x=0;x<480;x+=2){
        const thick=(i?11:26)+7*Math.cos(x*.047+5*i)+5*Math.sin(x*.091+2*i);
        rect(c,x,horizon-thick,2,thick+2,i?'#275881':night?'#554584':dawn?'#966189':'#7399bc');
      }
    }
    for(let i=0;i<133;i++) pine(c,i*4,horizon,8+i*197%12,'#234868','#2c5974');
    band(horizon,H-horizon,night?['#7761b0','#253976','#161e48']:['#62cddd','#258bbc','#143f6f']);
    for(let i=0;i<102;i++) {
      const y=i*241%(H-horizon), x=i*337%480;
      rect(c,x,horizon+y,3+i%10,1,'#c1ffff60');
      rect(c,374+((i*293%90)-45)*y/H*3,horizon+y,6+i%14,1,'#ffe6b35c');
    }
    // Two wooded headlands, a little cabin with firelit windows.
    for(const side of [0,1]){
      c.save();
      if(side){c.translate(480,0);c.scale(-1,1);}
      const y=horizon+26;
      rect(c,0,y,105,3,'#223855'); rect(c,0,y+3,87,3,'#ffc675');
      rect(c,0,y+6,106,5,'#143351aa');
      for(let i=0;i<7;i++) pine(c,i*14,y,70-i*8+(i*29%19),'#133653','#236469');
      if(!side){
        rect(c,49,y-19,32,19,'#854859'); rect(c,53,y-15,8,8,'#ffd984');
        rect(c,57,y-15,1,8,'#854859'); rect(c,66,y-14,8,14,'#462e42');
        rect(c,73,y-32,4,14,'#693f50');
        for(let j=0;j<7;j++) rect(c,54-j*1.5,y-32+2*j,22+j*3,2,'#442f4d');
        rect(c,44,y-20,42,2,'#ff9463');
      }
      pine(c,5,H+5,Math.round(H*.78),'#0e2441','#154464');
      pine(c,29,H+7,95,'#0a203a','#1a525a');
      c.restore();
    }
    if(dawn) {
      for (let x=0;x<480;x+=119) {
        rect(c,x,0,7,H,'#372f47'); rect(c,x+1,0,2,H,'#a25a56');
      }
      rect(c,0,56,480,4,'#513446'); rect(c,0,60,480,1,'#e68b5e');
      rect(c,0,H-62,480,12,'#402b42'); rect(c,0,H-62,480,2,'#ffd098');
      for(let y=H-52;y<H;y+=14) {
        rect(c,0,y,480,14,'#6c3e49'); rect(c,0,y,480,2,'#b36154');
        for(let i=0;i<19;i++) rect(c,(i*129+y)%480,y+i%10+3,17+i%9,1,'#9d505033');
      }
    }
    return layer;
  }
  function backdrop(c,mode,t) {
    c.drawImage(landscape(mode),0,0);
    const y=G.H*.5;
    for(let i=0;i<22;i++){
      const x=(i*397%420)+30;
      rect(c,x+Math.sin(t+i*3)*5,y+i*17%(y-66),5+i%8,1,'#ffefcb96');
    }
    if(mode==='studio') {
      for(let i=0;i<14;i++) spark(c,i*227%480,36+i*193%66,2+Math.round(Math.cos(t*4+i)),C.white);
    }
    rect(c,0,0,480,G.H,mode==='studio'?'#12103654':'#0a194734');
  }
  // Pixel-art vignettes for the six stops on a lake home tour.
  function feature(c,name,x,y) {
    c.save(); c.translate(Math.round(x),Math.round(y)); c.scale(2,2);
    const r=(x,y,w,h,color)=>rect(c,x,y,w,h,color);
    const wood='#ce8054', trim='#ffce94', steel='#759ac2';
    if(name==='HOT TUB'){
      r(-12,-1,24,7,wood);r(-11,6,22,1,'#803d48');
      for(let i=-10;i<11;i+=4)r(i,1,1,5,'#89423a');
      r(-13,-3,26,4,trim);r(-11,-2,22,2,C.cyan);
      for(let i=0;i<3;i++){r(i*6-6,-6,1,3,C.white);r(i*6-7,-9,1,3,C.white);}
    } else if(name==='GARAGE'){
      r(-11,-4,22,11,steel);r(-9,-3,18,10,C.ink);
      for(let i=0;i<4;i++)r(-8,-3+i*2,16,1,light);
      for(let i=0;i<5;i++)r(-5-i*2,-9+i,10+i*4,1,i===4?trim:wood);
    } else if(name==='GRANITE'){
      r(-10,-2,20,9,wood);r(-9,-1,8,7,trim);r(1,-1,8,7,trim);
      r(-4,0,2,1,C.ink);r(2,0,2,1,C.ink);
      r(-12,-5,24,3,light);for(let i=0;i<8;i++) r(i*3-11,-5+i%3,2,1,steel);
      spark(c,7,-7,3,C.yellow);
    } else if(name==='LAKE VIEW'){
      r(-12,-8,24,16,'#f3ab80');disk(c,5,-4,3,C.yellow);
      r(-12,0,24,8,'#429cca');r(2,1,7,1,light);r(1,4,4,1,C.cyan);
      pine(c,-8,3,11,'#144962','#146763');pine(c,-3,4,8,'#144962','#146763');
    } else if(name==='FIREPLACE'){
      r(-10,-7,20,14,'#994855');r(-12,-8,24,2,trim);r(-7,-5,14,12,C.ink);
      r(-5,1,10,5,C.orange);r(-3,-2,4,5,C.orange);r(3,-3,1,6,C.orange);
      r(-2,3,5,3,C.yellow);r(-1,1,2,3,C.yellow);r(-12,7,24,1,trim);
    } else {
      r(-12,-6,24,14,'#429cca');
      for(let i=0;i<6;i++)r(-4-i,i*2-4,8+i*2,1,trim);
      for(const s of [-1,1]){r(s*6,-8,2,7,wood);r(s*10,-1,2,9,wood);}
    }
    c.restore();
  }
  return {mint,pink,line,light,rect,label,lines,box,meter,spark,arrow,sprite,phone,guest,cottage,face,backdrop,feature};
})();
