// ============================================================
// engine.js - game loop, scene manager, transitions
// ============================================================
'use strict';

G.Engine = {
  scenes: {},
  current: null,
  currentName: '',
  fade: 0,          // 1 = black
  fadeDir: 0,       // -1 fading in, +1 fading out
  pendingScene: null,
  shake: 0,
  time: 0,

  init(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    G.Input.init(canvas);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => { this.resize(); setTimeout(() => this.resize(), 300); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.resize());
      window.visualViewport.addEventListener('scroll', () => this.resize());
    }
    this.bindControls();

    let last = performance.now();
    const frame = (now) => {
      let dt = (now - last) / 1000;
      last = now;
      dt = Math.min(dt, 0.05);
      if (!this.paused) this.time += dt;
      // A thrown error must never kill the animation loop (that = permanent freeze).
      try {
        this.update(dt);
      } catch (e) {
        this.reportError('update', e);
      }
      try {
        this.render();
      } catch (e) {
        this.reportError('render', e);
      }
      try { G.Input.endFrame(); } catch (e) {}
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  },

  reportError(where, e) {
    // Log once per unique message, and surface it on-screen instead of freezing.
    this._errs = this._errs || {};
    const msg = (e && e.message) || String(e);
    if (!this._errs[msg]) {
      this._errs[msg] = true;
      console.error('[' + where + '] ' + msg, e && e.stack);
    }
    this.lastError = msg;
  },

  // A 3x backing store keeps the original logical grid while rendering crisp type.
  cssScale:1, paused:false, jobs:[], reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
  resize() {
    const cs=getComputedStyle(document.body);
    const vp=window.visualViewport;
    const width=(vp?.width||innerWidth)-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
    const nav=document.getElementById('tools');
    const navH=getComputedStyle(nav).position==='absolute'?0:nav.offsetHeight;
    const height=(vp?.height||innerHeight)-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)
      -navH-document.getElementById('pad').offsetHeight;
    G.H=G.clamp(Math.round(480*height/width),270,360);
    if(this.canvas.width!==1440 || this.canvas.height!==G.H*3){
      this.canvas.width=1440;this.canvas.height=G.H*3;
    }
    this.ctx.setTransform(3,0,0,3,0,0);
    this.ctx.imageSmoothingEnabled=false;
    this.cssScale=Math.max(.1,Math.min(width/480,height/G.H));
    this.canvas.style.width=480*this.cssScale+'px';
    this.canvas.style.height=G.H*this.cssScale+'px';
    this.isPortrait=height>width;
  },
  after(fn,ms) { this.jobs.push({fn,left:ms/1000}); },
  pausable() {
    return !!this.currentName && !['title','howto','select','achievements','leaderboard','seasonEnd'].includes(this.currentName);
  },
  bindControls() {
    const button=(id,cb)=>{
      document.getElementById(id).addEventListener('click',()=>{
        G.Audio.ensure();cb();this.canvas.focus({preventScroll:true});
      });
    };
    button('pause',()=>this.paused?this.resume():this.pause());
    button('audio',()=>this.mute());
    button('full',()=>{
      try {
        const pending=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
        pending?.catch(()=>G.Toast.push('FULL SCREEN UNAVAILABLE','Try opening this game in a browser.'));
      } catch { G.Toast.push('FULL SCREEN UNAVAILABLE','Use landscape mode for the largest view.'); }
    });
    document.getElementById('full').hidden=!document.fullscreenEnabled;
    for(const b of document.querySelectorAll('[data-key]')){
      const k=b.dataset.key;
      b.onpointerdown=e=>{
        e.preventDefault();b.setPointerCapture(e.pointerId);
        G.Audio.ensure();G.Input.pressVirtual(k);G.Input.holdVirtual(k,true);
        G.Input.vibrate(9);
      };
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>G.Input.holdVirtual(k,false);
      b.onclick=e=>{if(e.detail===0)G.Input.pressVirtual(k);};
    }
    try { G.Audio.muted=localStorage.getItem('realtorRivals.mute')==='yes'; } catch {}
    this.syncMute();
    window.addEventListener('blur',()=>G.Input.reset());
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){
        G.Input.reset();
        if(this.pausable()&&!this.paused)this.pause();
        G.Audio.ctx?.suspend().catch(()=>{});
      }
    });
  },
  syncMute() {
    const b=document.getElementById('audio'), m=G.Audio.muted;
    b.title=(m?'Unmute':'Mute')+' (M)';b.setAttribute('aria-label',b.title);
    document.getElementById('waves').setAttribute('d',m?'M15 8l7 8m-7 0 7-8':'M15 8q4 4 0 8m3-11q7 7 0 14');
  },
  mute() {
    G.Audio.toggleMute();this.syncMute();
    try{localStorage.setItem('realtorRivals.mute',G.Audio.muted?'yes':'no');}catch{}
  },
  pause() {
    if(!this.pausable()||this.pendingScene)return;
    this.paused=true;this.pauseChoice=0;G.Input.reset();
    document.getElementById('pause').setAttribute('aria-label','Resume');
  },
  resume() {
    this.paused=false;G.Input.reset();G.Audio.select();
    document.getElementById('pause').setAttribute('aria-label','Pause');
  },
  updatePause() {
    const I=G.Input,y=G.H/2;
    if(I.cancel()){this.resume();return;}
    if(I.up()||I.down())this.pauseChoice=1-this.pauseChoice;
    for(let i=0;i<2;i++){
      if(I.clickedRect(161,y-10+i*29,158,24)||(I.confirm()&&this.pauseChoice===i)){
        this.resume();
        if(i===1) {
          G.Popup.active=null;G.Popup.queue.length=0;
          G.Toast.current=null;G.Toast.queue.length=0;
          this.goto('title');
        }
        return;
      }
    }
  },
  renderPause(ctx) {
    const y=G.H/2,A=G.Art;
    ctx.fillStyle='#040c23ca';ctx.fillRect(0,0,480,G.H);
    A.bevel(ctx,125,y-67,230,135,G.C.navy,'#90bae1',6);
    A.type(ctx,'PAUSED',240,y-45,19);
    A.button(ctx,'RESUME',161,y-10,158,24,this.pauseChoice===0,'play');
    A.button(ctx,'MAIN MENU',161,y+19,158,24,this.pauseChoice===1,'home');
    G.UI.text(ctx,this.currentName==='rush'?'Leaving ends this run.':'Leaving returns you to the last checkpoint.',240,y+50,{align:'center',size:8,color:G.C.gray});
  },
  register(name, scene) { this.scenes[name] = scene; },

  // Fade out, switch, fade in
  goto(name, params) {
    if (this.pendingScene) return;
    this.pendingScene = { name, params };
    this.fadeDir = 1;
  },

  // Instant switch (used at boot)
  set(name, params) {
    if (this.current && this.current.exit) this.current.exit();
    this.jobs=[];
    G.Input.reset();
    this.paused=false;
    this.current = this.scenes[name];
    this.currentName = name;
    // Clear any consumed transition BEFORE enter() so a scene whose enter()
    // redirects (via goto, e.g. a pending listing battle) is not blocked.
    this.pendingScene = null;
    if(name==='title'){G.Toast.queue.length=0;G.Toast.current=null;}
    document.getElementById('tools').classList.toggle('cover',name==='title');
    document.getElementById('pause').hidden=!this.pausable();
    this.resize();
    document.getElementById('sr').textContent=name;
    if (this.current.enter) this.current.enter(params);
    if (this.pendingScene) {
      // enter() requested another scene: hold black, let the fade loop consume
      // it next frame. Clobbering fadeDir here strands pendingScene and
      // soft-locks all future navigation.
      this.fade = 1; this.fadeDir = 1;
    } else {
      this.fade = 1; this.fadeDir = -1;
    }
  },

  update(dt) {
    const I=G.Input;
    if(I.p('m')) this.mute();
    if(this.paused) {this.updatePause();return;}
    if(!G.Popup.active && !this.pendingScene && this.pausable() && I.cancel() &&
      (this.currentName!=='map'||this.current.mode==='menu') &&
      (this.currentName!=='rush'||this.current.phase==='play') && this.currentName!=='shop'){
      this.pause();return;
    }
    if(this.jobs.length && !this.pendingScene) {
      const waiting=this.jobs;this.jobs=[];
      for(const job of waiting) {
        job.left-=dt;
        if(job.left<=0)job.fn();else this.jobs.push(job);
      }
    }

    // Watchdog: a pendingScene must never sit while not transitioning, or
    // goto() (which bails when pendingScene is set) would block forever.
    if (this.pendingScene && this.fadeDir === 0) this.fadeDir = 1;

    // fade transitions
    if (this.fadeDir !== 0) {
      this.fade = G.clamp(this.fade + this.fadeDir * dt * 7, 0, 1);
      if (this.fade >= 1 && this.pendingScene) {
        const p = this.pendingScene;
        this.pendingScene = null;
        this.set(p.name, p.params);
      } else if (this.fade <= 0) {
        this.fadeDir = 0;
      }
    }

    this.shake = Math.max(0, this.shake - dt * 30);
    G.Toast.update(dt);

    // popups eat input
    if (G.Popup.update(dt)) return;

    if (this.current && this.current.update && this.fadeDir === 0) {
      this.current.update(dt);
    }
  },

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0 && !this.reducedMotion) {
      ctx.translate(G.randInt(-2, 2), G.randInt(-2, 2));
    }
    ctx.fillStyle = G.C.ink;
    ctx.fillRect(-4, -4, G.W + 8, G.H + 8);

    // A thrown scene render must NOT blank the screen or unbalance the ctx
    // stack (that permanently blanks the canvas). Contain it here.
    try {
      if (this.current && this.current.render) this.current.render(ctx);
    } catch (e) {
      this.reportError('scene.render', e);
    } finally {
      ctx.restore();
    }

    // Popups/toasts always render (they drive the day-end flow and recovery).
    try { G.Popup.render(ctx); } catch (e) { this.reportError('popup.render', e); }
    try { G.Toast.render(ctx); } catch (e) { this.reportError('toast.render', e); }

    if(this.paused)this.renderPause(ctx);
    if (this.fade > 0) {
      ctx.fillStyle = 'rgba(26,28,44,' + this.fade + ')';
      ctx.fillRect(0, 0, G.W, G.H);
    }
  },
};
