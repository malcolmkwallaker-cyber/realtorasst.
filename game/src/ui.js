// ============================================================
// ui.js - text, panels, menus, popups, toasts
// ============================================================
'use strict';

// Pick instruction text for the current input style
G.CT = (keyboard, touchText) => (G.Input && G.Input.touch) ? touchText : keyboard;

G.UI = {
  font(size) { return '700 ' + (size * 1.07) + 'px Barlow, Arial, sans-serif'; },
  text(ctx, str, x, y, opts = {}) {
    const size=opts.size||8;
    ctx.font=this.font(size);
    ctx.textAlign=opts.align||'left';
    ctx.textBaseline=opts.baseline||'middle';
    const ty=opts.baseline?y:y+size*.52;
    if(opts.shadow){
      ctx.fillStyle=opts.shadow===true?G.C.ink:opts.shadow;
      ctx.fillText(str,x+.65,ty+.85,opts.maxWidth||480);
    }
    ctx.fillStyle=opts.color||G.C.white;
    ctx.fillText(str,x,ty,opts.maxWidth||480);
  },
  measure(ctx,str,size=8) {
    ctx.font=this.font(size);
    return ctx.measureText(str).width;
  },

  // Word-wrap text into lines that fit maxWidth
  wrap(ctx, str, maxWidth, size = 8) {
    ctx.font = this.font(size);
    const words = String(str).split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  },

  panel(ctx, x, y, w, h, opts = {}) {
    ctx.fillStyle = opts.bg || G.C.navy;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = opts.border || '#4c72aa';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (opts.title) {
      ctx.fillStyle = opts.titleBg || G.C.blue;
      ctx.fillRect(x + 1, y + 1, w - 2, 11);
      this.text(ctx, opts.title, x + w / 2, y + 3, { align: 'center', color: opts.titleColor || ([G.C.yellow,G.C.cyan,G.C.lime,G.C.orange,G.C.green].includes(opts.titleBg)?G.C.ink:G.C.white) });
    }
  },

  // Progress/stat bar
  bar(ctx, x, y, w, h, pct, color, bg) {
    ctx.fillStyle = bg || G.C.dusk;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color || G.C.green;
    ctx.fillRect(x, y, Math.round(w * G.clamp(pct, 0, 1)), h);
    ctx.strokeStyle = G.C.ink;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  },

  button(ctx, label, x, y, w, h, opts = {}) {
    const pad = opts.pad ?? (G.Input.touch ? 3 : 0);  // invisible finger padding
    const hover = G.Input.inRect(x, y, w, h, pad);
    const active = opts.selected || hover;
    ctx.fillStyle = opts.disabled ? G.C.dusk : (active ? (opts.hoverBg || G.C.blue) : (opts.bg || G.C.navy));
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = active && !opts.disabled ? G.C.yellow : G.C.slate;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    this.text(ctx, label, x + w / 2, y + (h - (opts.size || 8)) / 2, {
      align: 'center',
      size: opts.size || 8,
      color: opts.disabled ? G.C.slate : (active ? G.C.white : (opts.color || G.C.gray)),
    });
    return !opts.disabled && G.Input.clickedRect(x, y, w, h, pad);
  },
};

// ------------------------------------------------------------
// Keyboard/mouse menu with optional scrolling window
// items: [{label, disabled, note, data}]
// ------------------------------------------------------------
G.Menu = class {
  constructor(items, opts = {}) {
    this.items = items;
    this.index = 0;
    this.x = opts.x || 0; this.y = opts.y || 0;
    this.w = opts.w || 140; this.rowH = opts.rowH || 13;
    this.maxVisible = opts.maxVisible || items.length;
    this.scroll = 0;
    this.onSelect = opts.onSelect || (() => {});
    this.skipDisabled(1);
  }

  skipDisabled(dir) {
    let guard = 0;
    while (this.items[this.index] && this.items[this.index].disabled && guard++ < this.items.length) {
      this.index = (this.index + dir + this.items.length) % this.items.length;
    }
    this.follow();
  }

  follow() {
    if (this.index < this.scroll) this.scroll = this.index;
    if (this.index >= this.scroll + this.maxVisible) this.scroll = this.index - this.maxVisible + 1;
    this.scroll = G.clamp(this.scroll, 0, Math.max(0, this.items.length - this.maxVisible));
  }

  update() {
    const I = G.Input;
    if (I.up())   { this.index = (this.index - 1 + this.items.length) % this.items.length; this.skipDisabled(-1); G.Audio.move(); }
    if (I.down()) { this.index = (this.index + 1) % this.items.length; this.skipDisabled(1); G.Audio.move(); }
    if (I.confirm()) {
      const it = this.items[this.index];
      if (it && !it.disabled) { G.Audio.select(); this.onSelect(it, this.index); }
      else G.Audio.bad();
    }
    const visCount = Math.min(this.maxVisible, this.items.length);
    // touch: dragging over the list scrolls it
    if (I.touch && I.drag.active && this.items.length > this.maxVisible &&
        I.inRect(this.x, this.y, this.w, visCount * this.rowH, 8)) {
      this._dragAcc = (this._dragAcc || 0) - I.drag.frameDY;
      while (this._dragAcc >= this.rowH) { this.scroll++; this._dragAcc -= this.rowH; }
      while (this._dragAcc <= -this.rowH) { this.scroll--; this._dragAcc += this.rowH; }
      this.scroll = G.clamp(this.scroll, 0, Math.max(0, this.items.length - this.maxVisible));
    }
    // pointer select: on touch a TAP (release w/o drag) picks; mouse clicks pick
    for (let v = 0; v < visCount; v++) {
      const i = this.scroll + v;
      if (i >= this.items.length) break;
      const ry = this.y + v * this.rowH;
      if (I.inRect(this.x, ry, this.w, this.rowH - 1)) {
        if (I.mouse.x !== this._lastMx || I.mouse.y !== this._lastMy) this.index = i;
        const picked = I.touch ? I.mouse.tapped : I.mouse.clicked;
        if (picked) {
          const it = this.items[i];
          if (it && !it.disabled) { this.index = i; G.Audio.select(); this.onSelect(it, i); }
          else G.Audio.bad();
        }
      }
    }
    this._lastMx = I.mouse.x; this._lastMy = I.mouse.y;
  }

  render(ctx) {
    const visCount = Math.min(this.maxVisible, this.items.length);
    for (let v = 0; v < visCount; v++) {
      const i = this.scroll + v;
      if (i >= this.items.length) break;
      const it = this.items[i];
      const ry = this.y + v * this.rowH;
      const sel = i === this.index;
      if (sel && !it.disabled) {
        ctx.fillStyle = G.C.blue;
        ctx.fillRect(this.x, ry, this.w, this.rowH - 1);
      }
      const ty = ry + Math.max(2, Math.floor((this.rowH - 9) / 2));
      G.UI.text(ctx, (sel ? '>' : ' ') + it.label, this.x + 3, ty, {
        size: this.rowH >= 14 ? 9 : 8,
        color: it.disabled ? G.C.slate : (sel ? G.C.white : G.C.gray),
      });
      if (it.note) {
        G.UI.text(ctx, it.note, this.x + this.w - 3, ty, {
          align: 'right', size: 7,
          color: it.disabled ? G.C.slate : G.C.yellow,
        });
      }
    }
    // scroll arrows
    if (this.scroll > 0) {
      G.UI.text(ctx, '^', this.x + this.w + 3, this.y, { size: 8, color: G.C.yellow });
    }
    if (this.scroll + this.maxVisible < this.items.length) {
      G.UI.text(ctx, 'v', this.x + this.w + 3, this.y + (visCount - 1) * this.rowH, { size: 8, color: G.C.yellow });
    }
  }
};

// ------------------------------------------------------------
// Modal popup with wrapped lines; closes on confirm/click.
// Use: G.Popup.show({title, lines, color, sprite, onClose})
// ------------------------------------------------------------
G.Popup = {
  active: null,
  queue: [],

  show(opts) {
    if (this.active) { this.queue.push(opts); return; }
    this.active = opts;
    this.t=0; this.page=0; this.pages=1;
    const sr=document.getElementById('sr');
    if(sr) sr.textContent=[opts.title,...(opts.lines||[])].join('. ');
  },

  update(dt) {
    if (!this.active) return false;
    this.t+=dt;
    if (this.t>.17 && (G.Input.confirm()||G.Input.cancel()||(G.Input.touch?G.Input.mouse.tapped:G.Input.mouse.clicked))) {
      G.Input.reset();
      G.Audio.select();
      if (++this.page<this.pages) { this.t=0;return true; }
      const closed=this.active;
      this.active=null;
      if(closed.onClose) closed.onClose();
      if(!this.active && this.queue.length) this.show(this.queue.shift());
    }
    return true;
  },

  render(ctx) {
    if (!this.active) return;
    const o=this.active, art=G.Art;
    ctx.fillStyle='rgba(4,10,34,.74)';ctx.fillRect(0,0,G.W,G.H);
    const w=o.w||324, lines=[];
    const sprite=o.sprite&&G.Sprites[o.sprite];
    const front=sprite?38:0;
    for(const line of o.lines||[]) lines.push(...G.UI.wrap(ctx,line,w-32,9.5));
    const count=Math.max(1,Math.floor((G.H-88-front)/12));
    this.pages=Math.max(1,Math.ceil(lines.length/count));
    this.page=Math.min(this.page,this.pages-1);
    const chunk=lines.slice(this.page*count,(this.page+1)*count);
    const h=62+Math.max(1,chunk.length)*12+front,x=(480-w)/2,y=(G.H-h)/2;
    art.bevel(ctx,x,y+2,w,h,'#080e25','#080e25',5);
    art.bevel(ctx,x,y,w,h,art.gradient(ctx,y,h,['#203d69','#11254a','#101e40']),'#79a3ce',5);
    const accent=[G.C.ink,G.C.navy,G.C.slate,G.C.blue,G.C.purple].includes(o.color)?G.C.cyan:o.color||G.C.yellow;
    art.type(ctx,o.title||'NOTICE',240,y+15,11,accent,w-22);
    let ty=y+29;
    if(sprite){const z=Math.min(2,34/sprite.height);G.drawSprite(ctx,sprite,240-sprite.width*z/2,ty-3,z);ty+=front;}
    for (const l of chunk) {
      const banner=l.startsWith('---')||l.startsWith('SCORE:');
      G.UI.text(ctx,l,x+16,ty,{color:banner?G.C.yellow:o.textColor||G.C.white,size:9.5,maxWidth:w-32});
      ty+=12;
    }
    const more=this.pages>1?'  '+(this.page+1)+' / '+this.pages:'';
    G.UI.text(ctx,G.CT('ENTER  /  CLICK','TAP')+' TO CONTINUE'+more,240,y+h-18,{align:'center',size:8,color:G.C.yellow});
  },
};

// Toasts: small banners for achievements & unlocks
// ------------------------------------------------------------
G.Toast = {
  queue: [],
  current: null,
  t: 0,

  push(title, sub) {
    this.queue.push({ title, sub });
  },

  update(dt) {
    if (!this.current && this.queue.length) {
      this.current = this.queue.shift();
      this.t = 0;
      G.Audio.great();
    }
    if (this.current) {
      this.t += dt;
      if (this.t > 3.2) this.current = null;
    }
  },

  // Keep rewards in the toolbar, clear of the timed playfield.
  render() {
    const target=document.getElementById('reward');
    if(this.shown===this.current)return;
    this.shown=this.current;
    target.hidden=!this.current;
    if(this.current){
      target.children[0].textContent=this.current.title;
      target.children[1].textContent=this.current.sub||'';
    }
  },
};
