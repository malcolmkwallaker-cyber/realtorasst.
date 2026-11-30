'use strict';

(() => {
  // Store half-second buckets instead of allocating a sample for every frame.
  class FrameHistory {
    constructor() {
      this.buckets = new Array(120);
      this.hitches = [];
      this.previous = null;
    }

    sample(now, scene, action) {
      const elapsed = this.previous === null ? 0 : now - this.previous;
      this.previous = now;
      if (elapsed <= 0) return;
      const tick = Math.floor(now / 500);
      const index = tick % this.buckets.length;
      let bucket = this.buckets[index];
      if (bucket?.tick !== tick) {
        bucket = this.buckets[index] = {tick, frames:0, duration:0, peak:0, scene, action};
      }
      bucket.frames++;
      bucket.duration += elapsed;
      if (elapsed > bucket.peak) Object.assign(bucket, {peak:elapsed, scene, action});
      if (elapsed > 50) {
        this.hitches.push({now, elapsed, scene, action});
        if (this.hitches.length > 20) this.hitches.shift();
      }
    }

    entries(now) {
      const tick = Math.floor(now / 500);
      return this.buckets.filter(b => b && b.tick > tick-120 && b.tick <= tick).sort((a,b) => a.tick-b.tick);
    }

    display(canvas, text, now) {
      const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
      const tick=Math.floor(now/500), rows=this.entries(now);
      ctx.fillStyle='#112320';ctx.fillRect(0,0,w,h);
      const y=ms=>h-4-Math.min(100,ms)*(h-8)/100;
      for (const ms of [16.7,33.3,50]) {
        ctx.fillStyle='#426157';ctx.fillRect(0,y(ms),w,1);
      }
      for (const b of rows) {
        const x=(119-tick+b.tick)*w/120, width=w/120;
        ctx.fillStyle=b.peak>50?'#ff917e':'#77c9a9';
        ctx.fillRect(x,y(b.peak),Math.max(1,width-1),h-y(b.peak));
        ctx.fillStyle='#fff1c4';ctx.fillRect(x,y(b.duration/b.frames),width,2);
      }
      const recent=rows.slice(-2), frames=recent.reduce((n,r)=>n+r.frames,0), duration=recent.reduce((n,r)=>n+r.duration,0);
      text.textContent=duration ? Math.round(1000*frames/duration)+' FPS · '+(duration/frames).toFixed(1)+' ms per frame · '+rows.at(-1).scene : 'Waiting for the first scene frames';
    }
  }
  globalThis.ND.FrameHistory=FrameHistory;
})();
