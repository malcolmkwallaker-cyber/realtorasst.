// Browse every upgrade before buying. A row always selects an item. Only
// the separate Buy control (or a second Enter) can spend season cash.
'use strict';

G.Engine.register('shop', {
  TABS: ['GEAR', 'OFFICES', 'TOYS'],
  PAGE: 6,

  enter() {
    this.t = 0;
    this.tab = 0;
    this.index = 0;
    this.confirming = false;
    this.particles = new G.Particles();
    this.announce();
  },

  get items() { return [G.Data.UPGRADES,G.Data.OFFICES,G.Data.TOYS][this.tab]; },
  get selected() { return this.items[this.index]; },
  get page() { return Math.floor(this.index / this.PAGE); },
  get pages() { return Math.ceil(this.items.length / this.PAGE); },
  get rowH() { return (G.H - 112) / this.PAGE; },
  price(n) { return '$' + Math.round(n).toLocaleString('en-US'); },

  status(i) {
    const item = this.items[i];
    const previous = this.tab === 1 && i > 0 ? this.items[i-1] : null;
    const cash = G.State.s.cash;
    if (G.State.has(item.id)) return { owned:true, message:'Already in your collection' };
    if (previous && !G.State.has(previous.id)) return { locked:true, message:'Buy ' + previous.name + ' first' };
    if (cash < item.cost) return { message:'Earn ' + this.price(item.cost - cash) + ' more' };
    return { available:true, message:this.price(cash - item.cost) + ' left after purchase' };
  },

  announce() {
    const it = this.selected;
    const message = this.confirming ? 'Confirm purchase or go back to cancel.' : this.status(this.index).message;
    document.getElementById('sr').textContent = [
      this.TABS[this.tab], it.name, this.price(it.cost), it.desc, message,
    ].join('. ');
  },

  select(tab, index) {
    this.confirming = false;
    this.tab = (tab + this.TABS.length) % this.TABS.length;
    this.index = (index + this.items.length) % this.items.length;
    this.announce();
    G.Audio.move();
  },

  buy() {
    if (!this.status(this.index).available) { G.Audio.bad(); return; }
    if (!this.confirming) {
      this.confirming = true;
      this.announce();
      G.Audio.select();
      return;
    }
    this.confirming = false;
    if (G.State.buyUpgrade(this.selected.id)) {
      G.Audio.cash();
      this.particles.spawn(359,G.H-74,{count:28,colors:[G.C.cyan,G.C.yellow,G.C.lime]});
      if (!G.Save.save(G.State.s)) G.Toast.push('SAVE UNAVAILABLE','Upgrade active for this session only.');
    } else G.Audio.bad();
    this.announce();
  },

  update(dt) {
    this.particles.update(dt);
    if (!G.Engine.reducedMotion) this.t += dt;
    const I = G.Input;
    const hit = (x,y,w,h) => I.touch ? I.tappedRect(x,y,w,h) : I.clickedRect(x,y,w,h);
    if (I.cancel() || hit(10,8,68,23)) {
      G.Audio.back();
      if (this.confirming) { this.confirming = false; this.announce(); }
      else G.Engine.goto('map');
      return;
    }
    if (I.left() || I.right()) {
      this.select(this.tab + (I.left() ? -1 : 1),0);
      return;
    }
    for (let i=0; i<3; i++) {
      if (hit(10+i*76,41,73,24)) { this.select(i,0); return; }
    }
    if (I.up() || I.down()) {
      this.select(this.tab,this.index+(I.up() ? -1 : 1));
      return;
    }
    for (let i=0; i<this.PAGE; i++) {
      const index = this.page*this.PAGE+i;
      if (index<this.items.length && hit(10,71+i*this.rowH,225,this.rowH)) {
        this.select(this.tab,index);
        return;
      }
    }

    const swipe = I.touch && I.mouse.released && I.drag.startX < 239 && I.drag.startY > 70
      ? I.drag.startY-I.mouse.y : 0;
    const prev = hit(10,G.H-34,72,25) || I.p('PageUp') || swipe < -24;
    const next = hit(163,G.H-34,72,25) || I.p('PageDown') || swipe > 24;
    if (this.pages>1 && (prev || next)) {
      const page = (this.page + (prev ? -1 : 1) + this.pages) % this.pages;
      this.select(this.tab,page*this.PAGE);
      return;
    }
    if (I.confirm() || hit(259,G.H-50,198,28)) this.buy();
  },

  // Small collectibles are shown on a rotating sunburst. The handful of
  // vehicle and hardware silhouettes below extend the original sprite set.
  collectible(ctx,id,x,y,h) {
    const icons = {
      truck:[
        '.....kkkkkkkkkkkkkk.......','....kwwwwwwwwwwwwwwk......','...krrkkkkkrkkkkkkrrk.....',
        '...krkwccckrkwwccckrrk....','...krkcccckrkcccccckrk....','...krkcccdkrkccccddkrkkkk.',
        '.kkkrrkkkkrrrkkkkkrrrrrrrk','krrrwwrrrwwrrrrrwwrrrrrwwk','karrkkkkrrrrrrrrrrkkkkrrak',
        'krrkbbbbkrrrrrrrrkbbbbkrrk','kwkkbwwbkkkkkkkkkkbwwbkwwk','.kkkbwwbk........kbwwbkkk.',
        '....kbbk..........kbbk....','.....kk............kk.....',
      ],
      office:[
        '.....kkkkkkkkkkkk.....','....kwwwwwwwwwwwwk....','...kkkkkkkkkkkkkkkk...',
        '..kbbbbbbbbbbbbbbbbk..','..kbwccwkwwwwkwccwbk..','..kbwddwkcccckwddwbk..',
        '..kbwwwwkddddkwwwwbk..','..kbbbbbbbbbbbbbbbbk..','.kkkkkkkkkkkkkkkkkkkk.',
        'kwwwwwwwwwwwwwwwwwwwwk','krrrrrrrrrrrrrrrrrrrrk','.kkkkkkkkkkkkkkkkkkkk.',
        '..kbwwwwkcccckwwwwbk..','..kbwaawkcddckwaawbk..','..kbwaawkcddckwaawbk..',
        '..kbwwwwkcddckwwwwbk..','.kkkkkkkkwwwwkkkkkkkk.','kbbbbbbbbbbbbbbbbbbbbk',
      ],
      drone:[
        'wwwwwwww.......wwwwwwww','...kk.............kk...','...kk....kkkkk....kk...',
        '...kbkkkwwwwwwwkkkbk...','....kkbbcccccccbbkk....','......kkkkkkkkkkk......',
        '.....kbk.krwwrk.kbk....','....kbk..kbdcbk..kbk...','...kkk...kkkkkk...kkk..',
      ],
      camera:[
        '....kkkkkk....','...kaaaaabk...','.kkkkkkkkkkkk.','kwwwwwwwwwwwbk',
        'kbbbbkkkkbbbrk','kbbbkwccckbbbk','kbbbkccdbkbbbk','kbbbkdddbkbbbk',
        'kbbbbkkkkbbbbk','.kkkkkkkkkkkk.',
      ],
      boat:[
        '......kk.......','....kkwk.......','..kkwwwk.......','..kkkkkk.......',
        '....k..k...kk..','.kkkwwwwkkkbkkk','kwwwwwwwwwwwwak','.krrrrrrrrrrak.',
        '..kkkkkkkkkkk..','cc...ccc...cc..',
      ],
      air:[
        '........kk.......','.......kbk.......','......kbbk.......','kk...kwwk........',
        'krkkkwwwwkkkkkk..','krwwwwwwwwwwccck.','.kwwdccdccdwwwwwk','..kkkkwwbkkkkkkk.',
        '....kwwbk........','...kwwbk.........','...kkkk..........',
      ],
      helicopter:[
        '.kkkkkkkkkkkkk.','.......bk......','.....kkkkkkk...','kk..krrrkccck..',
        'krkkkrrrkwccck.','.krrrarrkcccck.','..kkkrrrrrrrrk.','.....kkkkkkkk..',
        '.......k..k....','.....kkkkkkkkk.',
      ],
      sled:[
        '........kk....','.......kck....','...kkk.kcbk...','.kkbbbkkkrrk..',
        'krrrrrrrrrrak.','.kkkaaaakkkk.k','..kbbbbk..kkk.','...kkkk.......',
      ],
      screen:[
        '.kkkkkkkkkkkk.','kbbbbbbbbbbbbk','kbccccccccccbk','kbcwwcccccwcbk',
        'kbccccccwwccbk','kbccccwwccccbk','kbccwwccccccbk','kbccccccccccbk',
        'kbbbbbbbbbbbbk','.kkkkkkkkkkkk.','.....kbbk.....','...kkkkkkkk...',
      ],
    };
    const kind = ({
      vehicle:'truck',luxsuv:'truck',smallOffice:'office',drone:'drone',ai:'drone',
      camera:'camera',matterport:'camera',photographer:'camera',videographer:'camera',
      fishingboat:'boat',pontoon:'boat',privatejet:'air',helicopter:'helicopter',
      snowmobile:'sled',atv:'sled',crm:'screen',website:'screen',seo:'screen',
    })[id];
    this.custom = this.custom || {};
    if (kind && !this.custom[kind]) {
      this.custom[kind] = G.makeSprite(icons[kind], {
        k:G.C.ink, b:'#4a6798', a:G.C.yellow, w:G.C.white, c:G.C.cyan, d:'#285db6', r:G.C.red,
      });
    }
    const sp = this.custom[kind] || G.Sprites[({
      tc:'tylerLewis',
      assistant:'rookie',staging:'houseStarter',goldensigns:'soldSign',luxbrochure:'houseLake',
      marketingdir:'influencer',commercialdiv:'plaza',luxdiv:'bank',lakecert:'fish',
      cabinexpert:'cabin',downtownOffice:'plaza',luxOffice:'bank',
      waterfrontOffice:'houseLake',corporateHQ:'growthlab',retreat:'cabin',
    })[id] || 'phone'];
    const scale = Math.min(h/sp.height,94/sp.width);
    const bob = 2*Math.sin(this.t*2.7);
    G.drawSprite(ctx,sp,x-sp.width*scale/2,y+bob-sp.height*scale/2,scale);
  },

  render(ctx) {
    const A=G.Art, C=G.C, H=G.H;
    const type = (...args)=>A.type(ctx,...args);
    const label = (s,x,y,size,color=C.white,align='left') => G.UI.text(ctx,s,x,y,{size,color,align});
    const hover = (x,y,w,h) => !G.Input.touch && G.Input.inRect(x,y,w,h);
    A.backdrop(ctx,.86);
    A.button(ctx,this.confirming?'CANCEL':'BACK',10,8,68,22,hover(10,8,68,22));
    type('PRO SHOP',232,19,18,C.white,173);
    label('CASH',463,5,8,C.cyan,'right');
    label(this.price(G.State.s.cash),463,13,13,C.yellow,'right');

    this.TABS.forEach((name,i)=>{
      A.button(ctx,name,10+i*76,41,73,22,this.tab===i || hover(10+i*76,41,73,22));
    });
    const start = this.page*this.PAGE;
    this.items.slice(start,start+this.PAGE).forEach((item,i) => {
      const index=start+i, selected=this.index===index, state=this.status(index);
      const y=71+i*this.rowH, mid=y+(this.rowH-3)/2;
      const hot = hover(10,y,225,this.rowH-2);
      const fg=selected?C.ink:C.white;
      A.bevel(ctx,10,y,225,this.rowH-3,selected?C.cyan:hot?'#2a4878':C.navy,
        selected?'#beffff':hot?C.cyan:'#375988',2);
      A.icon(ctx,state.owned?'star':state.locked?'lock':selected?'play':'bolt',
        21,mid,selected?C.ink:state.owned?C.lime:state.available?C.yellow:C.slate,9);
      label(item.name,32,mid-4.7,9.4,fg);
      label(state.owned?'OWNED':this.price(item.cost),227,mid-4.7,9.4,
        selected?C.ink:state.owned?C.lime:state.available?C.yellow:C.gray,'right');
    });
    if (this.pages>1) {
      A.button(ctx,'PREV',10,H-34,72,23,hover(10,H-34,72,23));
      type((this.page+1)+' / '+this.pages,122,H-22,11,C.white,63);
      A.button(ctx,'NEXT',163,H-34,72,23,hover(163,H-34,72,23));
    } else {
      label('Buy offices in order to unlock the next location.',122,H-29,9,C.gray,'center');
    }

    const all=G.State.allShopItems(), owned=all.filter(it=>G.State.has(it.id)).length;
    const item=this.selected, state=this.status(this.index);
    const center=358, top=41, imageH=57+(H-270)*.52, bottom=top+imageH;
    A.bevel(ctx,246,top,224,H-51,C.navy,'#6086bb',4);
    ctx.save();
    ctx.beginPath();ctx.rect(248,top+2,220,imageH-2);ctx.clip();
    ctx.fillStyle=A.gradient(ctx,top,imageH,[['#285693','#1b3774'],['#188e95','#185378'],['#a24383','#492866']][this.tab]);
    ctx.fillRect(248,top,220,imageH);
    ctx.save();
    ctx.translate(center,top+imageH/2);
    ctx.rotate(this.t*.17);
    ctx.fillStyle='#ffffff10';
    for (let i=0;i<16;i++) {
      ctx.rotate(Math.PI/8);
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(130,0);ctx.lineTo(130,24);ctx.fill();
    }
    ctx.restore();
    this.collectible(ctx,item.id,center,top+imageH/2,imageH*.69);
    ctx.restore();
    type(item.name,center,bottom+14,12,C.white,207);
    const lines=G.UI.wrap(ctx,item.desc,200,10);
    lines.forEach((l,i)=>label(l,center,bottom+28+i*12,10,C.gray,'center'));
    const price=state.owned?'OWNED':this.price(item.cost);
    type(price,center,H-84,13,state.owned?C.lime:C.yellow,198);
    label(state.message,center,H-72,9.5,state.locked?C.orange:C.white,'center');

    const by=H-50;
    if (state.available) {
      const buy=this.confirming?'CONFIRM  '+this.price(item.cost):'BUY  '+this.price(item.cost);
      A.button(ctx,buy,259,by,198,27,this.confirming || hover(259,by,198,27),'star');
    } else {
      A.bevel(ctx,259,by,198,27,'#0d203c','#385576');
      type(state.owned?'EQUIPPED':state.locked?'LOCKED':'NEED MORE CASH',center,by+14,10,state.owned?C.lime:C.gray);
    }
    label(owned+' / '+all.length+' UPGRADES',center,H-20,7,C.gray,'center');
    this.particles.render(ctx);
  },
});
