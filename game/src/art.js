// Shared artwork, display type and arcade controls. Coordinates are game units.
'use strict';
G.Art = {
  image: document.getElementById('keyart'),
  ready() { return this.image && this.image.naturalWidth > 0; },
  portrait(ctx,id,x,y,w,h) {
    if (this.ready() && (id === 'bridger' || id === 'malcolm')) {
      const img = this.image, aspect = w/h;
      const sw = Math.min(410, 635 * aspect);
      const sh = Math.min(725, sw/aspect);
      const sx = id === 'bridger' ? Math.max(0,202-sw/2) : Math.min(1672-sw,1450-sw/2);
      const sy = Math.max(0, Math.min(941-sh, 280-sh*.43));
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img,sx*img.naturalWidth/1672,sy*img.naturalHeight/941,sw*img.naturalWidth/1672,sh*img.naturalHeight/941,x,y,w,h);
      ctx.restore();
    } else {
      const c = G.Data.CHARACTERS[id], sp = c && G.Sprites[c.sprite];
      if(!sp) return;
      const scale = Math.min(w/sp.width,h/sp.height);
      G.drawSprite(ctx,sp,x+(w-sp.width*scale)/2,y+(h-sp.height*scale)/2,scale);
    }
  },
  gradient(ctx,y,h,colors) {
    const g=ctx.createLinearGradient(0,y,0,y+h);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  },
  backdrop(ctx,opacity=.83) {
    ctx.fillStyle=G.C.ink;ctx.fillRect(0,0,G.W,G.H);
    if(this.ready()) {
      ctx.save();ctx.imageSmoothingEnabled=true;
      ctx.drawImage(this.image,0,0,480,G.H);
      ctx.fillStyle='rgba(6,15,44,'+opacity+')';ctx.fillRect(0,0,480,G.H);
      ctx.restore();
    }
  },
  // Bungee is centered using actual ink bounds. The last argument is the available width.
  type(ctx,s,x,y,size,color=G.C.white,max=460) {
    ctx.save();ctx.font=size+'px Bungee, sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const m=ctx.measureText(s);ctx.fillStyle=color;
    ctx.fillText(s,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,max);
    ctx.restore();
  },
  bevel(ctx,x,y,w,h,bg,line='#5e83b8',cut=3) {
    ctx.save();ctx.beginPath();
    ctx.moveTo(x+cut,y);ctx.lineTo(x+w-cut,y);ctx.lineTo(x+w,y+cut);
    ctx.lineTo(x+w,y+h-cut);ctx.lineTo(x+w-cut,y+h);ctx.lineTo(x+cut,y+h);
    ctx.lineTo(x,y+h-cut);ctx.lineTo(x,y+cut);ctx.closePath();
    ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle=line;ctx.lineWidth=1;ctx.stroke();ctx.restore();
  },
  button(ctx,label,x,y,w,h,sel,icon) {
    const col=sel?'#171c39':'#fff8e6';
    this.bevel(ctx,x,y+2,w,h,'#0a1232','#0a1232');
    this.bevel(ctx,x,y,w,h,this.gradient(ctx,y,h,sel?['#ffed8d','#ffd84b','#ffb032']:['#294579','#152d59','#112448']),sel?'#fff4b2':'#6c93c3');
    if(icon) this.icon(ctx,icon,x+14,y+h/2,sel?G.C.ink:G.C.cyan,11);
    this.type(ctx,label,x+w/2+(icon?4:0),y+h/2,Math.min(11,h*.44),col,w-(icon?35:10));
  },
  icon(ctx,which,x,y,color,size=10) {
    // 12 by 12 pixel glyphs. All are original and stay sharp at all scales.
    const shapes={
      home:['000001100000','000011110110','000110011110','001100001100','011000000110','110111111011','000111111000','000110011000','000110011000','000110011000','000110011000'],
      bolt:['000001111110','000011111100','000111110000','001111100000','011111111110','111111111100','000011111000','000111110000','000111100000','001110000000','011000000000','010000000000'],
      guide:['111110011111','100011110001','101011110101','100011110001','101011110101','100011110001','100011110001','111111111111','000011110000'],
      ranks:['000011110000','000011110000','000011110000','111011110000','111011110000','111011110111','111011110111','111011110111','111011110111','111011110111'],
      cup:['001111111100','111111111111','101111111101','101111111101','011111111110','000111111000','000011110000','000001100000','000001100000','000111111000','001111111100'],
      star:['000001100000','000001100000','000011110000','111111111111','011111111110','001111111100','000111111000','001111111100','001110011100','011000000110'],
      play:['110000000000','111100000000','111111000000','111111110000','111111111100','111111111111','111111111100','111111110000','111111000000','111100000000','110000000000'],
      lock:['000111111000','001100001100','001100001100','001100001100','011111111110','011111111110','011110011110','011110011110','011111111110','011111111110']
    };
    const grid=shapes[which]||shapes.play,u=size/12;ctx.fillStyle=color;
    grid.forEach((r,j)=>{for(let i=0;i<r.length;i++)if(r[i]==='1')ctx.fillRect(x-size/2+i*u,y-grid.length*u/2+j*u,u+.08,u+.08);});
  },
};
