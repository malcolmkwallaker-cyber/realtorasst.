// A small Northwoods town drawn in layers. Static scenery is rasterized once
// for each season at 2 pixels per game unit. Keep ambient animation independent
// of the game RNG so it never changes a player's rolls.
'use strict';

G.Town = (() => {
  const left = 150, offset = () => Math.round((G.H - 270) / 2);
  const sites = {
    starter:    [29, 80, 'Inspection'],
    studio:     [91, 80, 'Studio'],
    cabin:      [151, 80, 'Seller cabin'],
    lakehome:   [211, 80, 'Lake home'],
    openhouse:  [286, 80, 'Open house'],
    coffee:     [30, 144, 'Cafe'],
    bank:       [287, 144, 'Bank'],
    systemslab: [28, 210, 'Jordan’s office'],
    growthlab:  [91, 210, 'Parker’s HQ'],
    office:     [151, 210, 'Office'],
    title:      [211, 210, 'Title Co.'],
    plaza:      [286, 210, 'Plaza'],
  };
  for (const [id, [x, y, name]] of Object.entries(sites)) {
    Object.assign(G.Data.MAP.locations[id], { x: x + left, y, name });
  }
  const roads = [94, 158, 224], junctions = [60, 248];
  const goldSpots = [[58,52],[120,77],[180,60],[255,48],[313,110],[85,122],[82,184],[122,202],[250,175],[315,198],[232,137],[51,190]];
  const edge = '#1c3450', ivory = '#fff2c9', glow = '#ffce56', dark = '#172848';
  let cache, season;
  // Drawing primitives snapped to a half-unit grid.
  function box(c, x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(Math.round(x*2)/2, Math.round(y*2)/2, Math.round(w*2)/2, Math.round(h*2)/2);
  }

  function terrain(month, weather) {
    const snow=weather.snow, night=weather.aurora;
    let seed = 31415;
    function random(n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    }
    const surface = document.createElement('canvas');
    surface.width = 660;
    surface.height = 720;
    const c = surface.getContext('2d');
    c.scale(2, 2); c.translate(0, 45);
    const rect = (x, y, w, h, col) => box(c, x, y, w, h, col);
    function oval(x, y, w, h, color) {
      for (let i=-h; i<=h; i++) {
        const dx = Math.round(w * Math.sqrt(1 - (i/h)**2));
        rect(x - dx, y + i, 2*dx, 1, color);
      }
    }
    const grass = snow ? '#d6ebee' : ['#96c86a','#85cc62','#6fbd64'][month] || '#85cc62';
    const shade = snow ? '#92c0cd' : '#4b9964';
    rect(0,-45,330,360,grass);
    for (let i=0; i<420; i++) {
      oval(random(330), random(360)-45, 3+random(12), 1+random(4),
        ['#fafe891f','#11735220','#d1e68038'][random(3)]);
    }
    for (let i=0; i<5100; i++) {
      const x=random(330), y=random(360)-45;
      rect(x, y, random(3)+1, 1, ['#3a975a70','#e8ff9e90','#349d6750'][random(3)]);
      if (!random(9) && !snow) {
        rect(x,y-1,0.5,1.5,shade);
        rect(x+1,y-2,1,1,random(2) ? '#fff8bd':'#f49350');
      }
    }

    function pine(x, y, h) {
      const w = Math.ceil(h * 0.3);
      oval(x+1, y, w, 2, '#26655873');
      rect(x-1,y-4,2,5,'#62444b');
      rect(x-1,y-4,0.5,4,'#d18254');
      const colors = [
        ['#19565a','#157365','#2c9b6d','#85cf75'],
        ['#214765','#166161','#21816b','#57b674'],
        ['#225a59','#32825a','#60a956','#b5cf5d'],
      ][random(3)];
      if (snow) {colors[3]='#feffff'; colors[2]='#b6dcdf';}
      for (let k=2;k>=0;k--) {
        const top = y-h+Math.round(h*.21*k);
        const height = Math.ceil(h*.42), width = w*(0.6+k*.2);
        for (let i=0;i<=height;i++) {
          const r=Math.round(width*(.07+.93*i/height));
          rect(x-r,top+i,2*r+1,1.5,colors[0]);
          if (i===height) break;
          rect(x-r,top+i,r*1.6+1,1,colors[1]);
          rect(x-r,top+i,r*(.55+random(6)*.1)+.5,1,colors[2]);
          if (i<height*.7 || random(2)) rect(x-r,top+i,1,1,colors[3]);
        }
      }
    }
    function bush(x, y, spring=false) {
      const tones = spring ? ['#90496a','#ea756d','#ffb575'] : ['#285d56','#3b9953','#94d455'];
      oval(x,y,5,2,'#31655880');
      for (const [i,j] of [[-2,0],[2,0],[0,-2]]) {
        oval(x+i,y+j-1,3,2,tones[0]);
        oval(x+i,y+j-2,2.5,2,tones[1]);
        rect(x+i-1,y+j-4,2,1,tones[2]);
        rect(x+i-2,y+j-3,1,1,tones[2]);
      }
    }

    // Carve the lake and two channels from pixel strips, then build
    // concentric banks of rock, sand, foam, shallow and deep water.
    for (let i=0;i<85;i++) {
      const f = i/84, x = 0.5 - 0.5*Math.cos(2*Math.PI*f);
      const w = Math.round(65*Math.pow(x,.29)+5*Math.sin(f*18)+3*Math.cos(f*29));
      const cx = 160+Math.round(7*Math.cos(f*10));
      for (const [d, col] of [[0,'#45875f'],[2,'#f6dc92'],[4,'#9fffe6'],[5,'#3fd5d7'],[9,'#1eb1ce'],[17,'#1889be'],[28,'#1375b0']]) {
        if (w>d && Math.min(i,84-i) > d/2-1) rect(cx-w+d,98+i,2*(w-d),1,col);
      }
    }
    for (let x=186;x<330;x++) {
      const y=159+Math.round(Math.sin(x*.063)*2), r=10+Math.round(Math.sin(x*.13)*2);
      rect(x,y-r,1,2*r,'#ebcf8a');
      rect(x,y-r+1,1,2*r-2,'#89ece2');
      rect(x,y-r+2,1,2*r-4,'#1fb9d7');
    }
    for (let i=0; i<165;i++) {
      const y = random(58)-29, x = random(98)-49;
      if (Math.hypot(x, y*1.6) < 48) rect(158+x,137+y,1+random(6),.5,random(2)?'#79f4fa68':'#0a489848');
    }
    function dock(x,y,n) {
      rect(x+1,y+2,9,n*2,'#11497088');
      for (let i=0;i<n;i++) {
        rect(x,y+i*2,8,2,'#804c41');
        rect(x,y+i*2,7,1.5,i%2?'#d68a50':'#f1b761');
        if (!(i%3)) for (const dx of [-.5,7]) {
          rect(x+dx,y+i*2-2,1.5,3,'#5d4443');
          rect(x+dx,y+i*2-2,1.5,1,ivory);
        }
      }
    }
    dock(141,100,7); dock(194,103,8);
    oval(123,148,10,4,'#78f6e4'); oval(123,147,9,4,'#ffd67f'); oval(123,146,8,3,grass);
    pine(126,145,13); pine(121,146,16);

    // Intersections are painted in passes so the curbs meet cleanly.
    for (const [r,col] of [[8,'#538574'],[7,'#e9cd9e'],[5,'#41516c'],[4,'#586683']]) {
      for (const y of roads) rect(-4,y-r,338,r*2,col);
      for (const x of junctions) rect(x-r,-45,r*2,360,col);
    }
    for (const y of roads) for (let x=0;x<330;x+=9)
      if (junctions.every(i=>Math.abs(x-i)>8)) rect(x,y-.5,4,1,'#f6cc7d');
    for (const x of junctions) for (let y=-45;y<315;y+=9)
      if (roads.every(i=>Math.abs(y-i)>8)) rect(x-.5,y,1,4,'#f6cc7d');
    for (const x of junctions) for (const y of roads) {
      for (let i=-4;i<4;i+=2) {
        rect(x-10, y+i, 2, 1, '#d2d8cc');
        rect(x+8, y+i, 2, 1, '#d2d8cc');
      }
    }
    for (const y of [151,163]) {
      rect(100,y,135,1.5,edge); rect(100,y-1,135,1,'#e69a68');
      for(let x=100;x<235;x+=7) {
        rect(x,y-2,2,4,edge); rect(x,y-2,2,1.5,'#ffcf8d');
      }
    }
    // Shadow cast by the bridge and the piers underneath it.
    rect(128,166,66,2,'#182e5266');
    for(const x of [142,166,186]) {
      rect(x,165,4,4,edge); rect(x,165,2,3,'#987461');
      rect(x-1,169,6,.5,'#b1ffff');
    }
    for(const y of [-27,-16,-4,6,14,22,30,38,45,53,61,68,75,83,110,119,128,137,145,173,181,189,198,205,214,241,249,257,264,272,281,290,298,306,314]) {
      for(let i=-7;i<337;i+=7) {
        const x=i+random(6);
        if(junctions.some(j=>Math.abs(x-j)<12)) continue;
        if(y>46 && y<218 && Object.values(sites).some(([a,b])=>Math.abs(a-x)<20 && y>b-40 && y<=b+7)) continue;
        if(y>100 && y<=186 && x>81 && x<232) continue;
        if(y===173 && x>211) continue;
        if(random(6)===1) { bush(x,y,month===1 && !random(3)); continue; }
        pine(x,y, y===110 || y===173 || y===241 ? 8 : 11+random(12));
      }
    }
    // Buildings share a common scale and materials. Each gets a unique
    // silhouette, colorway, storefront or roofline to aid navigation.
    function windowPane(x,y,w=5,h=6,light=false) {
      light = light || night;
      rect(x-1,y-1,w+2,h+2,edge);
      rect(x,y,w,h,light? '#ee9453':'#32759c');
      rect(x,y,w,h-2,light? '#ffe48b':'#63c8e4');
      rect(x+.5,y+.5,1,1.5,ivory);
      rect(x+w/2-.5,y,1,h,edge);
      rect(x-1,y+h,w+2,1,ivory);
    }
    function door(x,y,col) {
      rect(x-3,y-10,6,10,dark);
      rect(x-2,y-9,4,9,col);
      rect(x-1.5,y-8,3,4,'#84e8f7');
      rect(x+1,y-4,1,1,glow);
      rect(x-4,y,8,1.5,ivory);
    }
    function gable(x,y,w,h,red,lit,trim) {
      for(let i=0;i<h;i++){
        const r=Math.round(w*i/h);
        rect(x-r-1,y+i,r*2+3,1.5,dark);
        rect(x-r,y+i,r*2+1,1,i%3?red:lit);
        rect(x-r,y+i,1.5,1,trim);
      }
      rect(x-w,y+h,w*2+1,1,trim); rect(x-w,y+h+1,w*2+1,1,dark);
    }
    function house(x,y,id) {
      const [wall, roof, hi, trim] = {
        cabin: ['#c68246','#744445','#a96344','#ffca76'],
        starter: ['#d2eef1','#3f6790','#648eb0','#a7dbeb'],
        lakehome: ['#ffe3a4','#126d76','#1a9891','#71e0bd'],
        openhouse: ['#fff3d0','#b63d44','#e15b40','#ffa05b'],
      }[id];
      rect(x-15,y-15,31,16,dark); rect(x-14,y-14,29,13,wall);
      for(let j=0;j<5;j++) rect(x-14,y-12+j*2,29,.5,'#54354a50');
      rect(x-12,y-26,5,9,edge); rect(x-11,y-25,3,6,'#be644c'); rect(x-13,y-27,7,2,ivory);
      for(let i=0;i<9;i++) {
        const r=11+Math.round(i*.7);
        rect(x-r-1,y-22+i,r*2+3,1.5,dark);
        rect(x-r,y-22+i,r*2+1,1,snow && i<6 ? '#dffbff' : i%3 ? roof:hi);
        rect(x-r,y-22+i,1.5,1,trim);
      }
      rect(x-18,y-13,37,1.5,edge); rect(x-17,y-13,35,.5,trim);
      for(const dx of [-12,7]) windowPane(x+dx,y-10,5,6,id==='cabin');
      rect(x-6,y-15,13,15,edge); rect(x-5,y-15,11,14,wall);
      for(let i=0;i<9;i++) rect(x-i*.65,y-22+i,1+i*1.3,1,wall);
      gable(x,y-28,8,10,roof,hi,trim);
      windowPane(x-1.5,y-16,4,3,true); door(x,y,'#a74c3a');
      if(id==='lakehome') {
        // Two-story sunroom and a balcony above the lake.
        rect(x+7,y-21,11,15,edge); rect(x+8,y-20,9,9,ivory);
        gable(x+12,y-28,7,7,roof,hi,trim); windowPane(x+9,y-18,7,5,true);
        rect(x+6,y-11,14,2,trim); rect(x+6,y-9,14,1,edge);
        for(const a of [8,13,18]) rect(x+a,y-11,1,10,ivory);
      }
      if(id==='cabin') {
        // Log ends and porch posts.
        for(const dx of [-15,14]) for(let j=0;j<5;j++) rect(x+dx,y-11+j*2,2,1,trim);
        rect(x-7,y-2,15,2,'#b67340');
        for (const dx of [-6,6]) rect(x+dx,y-10,1,9,ivory);
      }
      if(id==='openhouse') {
        rect(x+13,y-9,1.5,12,ivory); rect(x+10,y-9,11,1.5,ivory);
        rect(x+15,y-7,6,5,'#c32a4d'); rect(x+16,y-6,4,1,ivory); rect(x+16,y-4,3,1,ivory);
      }
    }
    function storefront(x,y,id) {
      const [wall,accent,name,floors] = {
        studio:['#8257a4','#ff749a','VIDEO',1], coffee:['#be554b','#ff7049','CAFE',1],
        bank:['#94a6ad','#35777c','BANK',1], title:['#cf7653','#204475','TITLE',2],
        office:['#ebac62','#1560a3','OFFICE',2], plaza:['#437ea4','#7e45a0','PLAZA',2],
        growthlab:['#274373','#ffd05c','PARKER',2], systemslab:['#206269','#48e1c4','JORDAN',2],
      }[id];
      const top=y-(floors===1?19:26);
      rect(x-16,top,32,y-top+1,edge); rect(x-15,top,30,y-top-1,wall);
      rect(x+11,top,4,y-top-1,'#1b3f5855');
      rect(x-17,top-2,34,4,edge); rect(x-16,top-2,32,2,ivory);
      if(floors===2){
        for(let i=-12;i<12;i+=7) windowPane(x+i,top+3,4,4,id==='office');
        rect(x-16,top+8,32,1,edge);
      }
      if (id==='bank') {
        gable(x,top-10,17,9,'#416486','#6186a1','#fff1ae');
        rect(x-2,top-6,5,4,glow); rect(x-1,top-7,3,6,glow);
      }
      if (id==='office') {
        rect(x-12,top-8,1,7,edge); rect(x-11,top-8,7,4,'#ff5a48'); rect(x-11,top-8,1,4,ivory);
      }
      if (id==='studio' || id.endsWith('lab')) {
        rect(x+4,top-8,1,6,edge);
        rect(x+1,top-7,7,1,edge); rect(x+2,top-5,5,1,edge);
        rect(x+4,top-9,1,1,'#ffe697');
        rect(x-13,top-5,9,3,edge); rect(x-12,top-5,7,2,'#97b8c4');
      }
      if(id==='plaza') {
        rect(x+5,top-7,10,6,edge);
        for(let i=0;i<3;i++) rect(x+6+i*3,top-6,2,3,'#84e3f6');
      }
      if(id==='coffee') {
        rect(x-5,top-9,10,6,edge); rect(x-4,top-8,8,5,ivory); rect(x-3,top-3,6,1,ivory);
        rect(x+5,top-8,2,4,ivory); rect(x+4,top-7,2,2,edge);
      }
      rect(x-16,y-17,32,7,dark); rect(x-15,y-16,30,5,accent);
      rect(x-12,y-16,24,5,dark);
      c.font='900 4.5px Arial, sans-serif'; c.textAlign='center'; c.textBaseline='middle';
      c.fillStyle=ivory; c.fillText(name,x,y-13);
      windowPane(x-13,y-9,8,6,id==='coffee'); windowPane(x+5,y-9,8,6,id==='coffee');
      door(x,y,'#35577a');
      if(id==='coffee'||id==='plaza'||id==='studio') {
        for(let i=0;i<10;i++) {
          rect(x-15+i*3,y-11,3,3,i%2 ? ivory : accent);
          rect(x-15+i*3,y-8,3,1,'#49284466');
        }
      }
      if(id==='bank') for(const dx of [-14,-5,4,13]) {
        rect(x+dx,y-10,2,10,ivory); rect(x+dx-.5,y-1,3,1.5,'#d4dac3');
      }
    }
    for (const [id,[x,y]] of Object.entries(sites)) {
      rect(x-19,y-3,38,7,'#538a60'); rect(x-18,y-4,36,7,'#e4cb97');
      rect(x-3,y+2,6,6,'#e4cb97');
      rect(x-13,y-16,33,18,'#173a5555');
      if(['cabin','starter','lakehome','openhouse'].includes(id)) house(x,y,id);
      else storefront(x,y,id);
      bush(x-16,y+1,month===1 && !random(2));
      if(id!=='openhouse') bush(x+16,y+1);
    }
    // Village streetlights and night pools around the storefronts.
    for(const x of [50,70,238,258]) for(const y of [86,150,216]) {
      rect(x,y-9,1.5,9,edge); rect(x-1,y-11,3.5,3.5,dark);
      rect(x-.5,y-10.5,2.5,2.5,glow); rect(x-1,y-1,3,2,edge);
    }
    if(night) {
      rect(0,-45,330,360,'#13164c88');
      function light(x,y,r,shade) {
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,shade); g.addColorStop(1,'#fa974000');
        rect(x-r,y-r,r*2,r*2,g);
      }
      for(const x of [50,70,238,258]) for(const y of [86,150,216]) {
        light(x,y-8,13,'#ffd56090');
        rect(x-.5,y-10.5,2.5,2.5,'#fffcd5');
      }
      for(const [x,y] of Object.values(sites)) {
        light(x,y-5,20,'#ffd0777f');
        for(const dx of [-11,8]) rect(x+dx,y-8,4,4,glow);
      }
    }
    return surface;
  }

  function paint(c,t) {
    const month = G.State.s.month;
    const weather = G.State.weatherData();
    const style = [month,!!weather.snow,!!weather.aurora].join('/');
    if(!cache || style!==season) { cache=terrain(month, weather); season=style; }
    c.save();
    c.translate(left,offset());
    c.imageSmoothingEnabled=false;
    c.drawImage(cache,0,-45,330,360);
    for(let i=0;i<33;i++) {
      const x=133+(i*19+Math.floor(t*4))%54, y=118+(i*13)%30;
      const wave=Math.sin(i*2+t*3);
      if(wave>0) box(c,x,y,wave*4,.5,'#a5fafe');
    }
    // Tiny sailboat and reflections.
    const x=155+Math.round(Math.sin(t*.27)*13), y=134+Math.round(Math.cos(t*2));
    for(let i=0;i<10;i++){
      box(c,x-1-Math.floor(i*.6),y-13+i,1+i*.55,1,ivory);
      if(i>2) box(c,x+1,y-13+i,(i-1)*.45,1,'#ff775a');
    }
    box(c,x-7,y+1,15,1,'#0a648d'); box(c,x-5,y+2,9,.5,'#88ecf8');
    box(c,x,y-15,1,13,edge); box(c,x+1,y-15,4,2,glow);
    box(c,x-7,y-3,14,1,ivory); box(c,x-6,y-2,12,1,'#ba493a'); box(c,x-5,y-1,10,1,edge);
    for(const [sx,sy] of [[140,52],[18,52],[30,114]]) {
      for(let i=0;i<3;i++){
        const p=(t*.45+i/3)%1;
        c.globalAlpha=(1-p)*.76;
        box(c,sx+Math.sin(t*2+p*5)+p*3,sy-p*13,1+3*p,1+2*p,'#fff9df');
      }
    }
    c.restore();
  }

  function nearest(x,y) {
    for(const [id,[px,py]] of Object.entries(sites)) {
      if(Math.abs(x-px-left)<=21 && y>=py-32+offset() && y<=py+5+offset()) return id;
    }
    return null;
  }

  function pin(c, id, t, active) {
    if(!sites[id]) return;
    const [x,y,name] = sites[id], col=active?G.C.yellow:'#fff8df';
    const w=Math.ceil(G.UI.measure(c,name,8))+12;
    const a=G.clamp(Math.round(left+x-w/2),left+3,477-w), b=y+offset()-46+Math.round(Math.sin(t*4));
    box(c,a-1,b+1,w+2,12,dark);
    box(c,a,b,w,12,dark);
    box(c,a+1,b+1,w-2,10,col);
    for(let i=0;i<5;i++) {
      box(c,left+x-5+i,b+11+i,11-2*i,2,dark);
      box(c,left+x-4+i,b+11+i,9-2*i,1,col);
    }
    G.UI.text(c,name,a+w/2,b+2,{size:8,align:'center',color:dark});
  }

  function key(c,x,y,t) {
    const bob = Math.round(Math.sin(t*3)*1.5);
    c.save(); c.translate(x,y+bob); c.rotate(-Math.PI*.25);
    for(const i of [1,0]) {
      const col = i ? dark : glow;
      box(c,-6-i,-3-i,6+2*i,6+2*i,col);
      box(c,-1-i,-1-i,8+2*i,2+2*i,col);
      box(c,5-i,1-i,2+2*i,2+2*i,col);
      box(c,2-i,1-i,1+2*i,2+2*i,col);
    }
    box(c,-4,-1,2,2,dark); box(c,-5,-3,4,1,ivory); box(c,0,-1,6,.5,ivory);
    c.restore();
    const r=1.5+1.5*Math.sin(t*4);
    box(c,x+4-r,y-6,2*r,1,'white'); box(c,x+4,y-6-r,1,2*r,'white');
  }
  function route(x, y, dest) {
    const goal = {x:dest.x,y:dest.y+14};
    const via = junctions.map(j=>j+left).sort((a,b)=>Math.abs(x-a)+Math.abs(goal.x-a)-Math.abs(x-b)-Math.abs(goal.x-b))[0];
    return goal.y===y ? [goal] : [{x:via,y},{x:via,y:goal.y},goal];
  }
  function car(c, x, y, flip, upgraded) {
    c.save();
    c.translate(Math.round(x),Math.round(y)+offset());
    if(flip)c.scale(-1,1);
    const paint=upgraded?'#ffd24c':'#fc4d47', shade=upgraded?'#ba6430':'#bd2e4b';
    box(c,-9,3,18,1.5,'#20263b9f');
    box(c,-9,-3,18,6,dark); box(c,-6,-7,10,4,dark); box(c,-7,-5,13,2,dark);
    box(c,-8,-2,16,4,shade); box(c,-8,-2,16,2,paint);
    box(c,-6,-4,11,2,paint); box(c,-5,-6,8,3,paint);
    box(c,-4,-5,3,2,'#a5ebff'); box(c,0,-5,3,2,'#80ccf5'); box(c,3,-4,1,1,ivory);
    box(c,7,-2,1.5,2,'#fffec2'); box(c,-8,-2,1,1,'#ffe679');
    for(const dx of [-5,5]) {
      box(c,dx-2,0,4,4,dark); box(c,dx-1,1,2,2,'#93b5cf');
    }
    if(upgraded) {box(c,-5,-8,7,1,dark);box(c,-7,-6,2,2,paint);}
    c.restore();
  }
  return {paint,nearest,pin,offset,route,key,goldSpots,car};
})();
