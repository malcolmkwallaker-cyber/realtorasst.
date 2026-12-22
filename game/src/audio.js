// ============================================================
// audio.js - WebAudio chiptune sound effects + tiny music loop
// ============================================================
'use strict';

G.Audio = {
  ctx: null,
  muted: false,
  musicOn: true,
  _musicTimer: null,
  _musicStep: 0,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { this.ctx = new AC(); } catch { return null; } }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(()=>{});
    return this.ctx;
  },

  beep(freq, dur = 0.08, type = 'square', vol = 0.12, slide = 0) {
    if (this.muted || G.Engine?.paused || document.hidden) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol*.78, t+0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },

  seq(notes, step = 0.09, type = 'square', vol = 0.1) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    notes.forEach((f, i) => {
      if (!f) return;
      setTimeout(() => this.beep(f, step * 0.9, type, vol), i * step * 1000);
    });
  },

  // ---- Named SFX ----
  move()    { this.beep(520, 0.04, 'square', 0.06); },
  select()  { this.seq([660, 880], 0.06); },
  back()    { this.seq([440, 330], 0.06); },
  good()    { this.seq([523, 659, 784], 0.07, 'square', 0.1); },
  great()   { this.seq([523, 659, 784, 1047], 0.07, 'square', 0.12); },
  bad()     { this.seq([330, 262, 196], 0.09, 'sawtooth', 0.08); },
  cash()    { this.seq([988, 1319, 988, 1568], 0.05, 'square', 0.12); },
  ring()    { this.seq([880, 0, 880, 0, 880], 0.07, 'triangle', 0.1); },
  tick()    { this.beep(1200, 0.03, 'square', 0.05); },
  thud()    { this.beep(120, 0.12, 'sawtooth', 0.14, -60); },
  swoosh()  { this.beep(300, 0.15, 'sawtooth', 0.06, 500); },
  fanfare() { this.seq([523, 523, 523, 659, 784, 0, 784, 1047], 0.11, 'square', 0.12); },
  sadTromb(){ this.seq([392, 370, 349, 330], 0.22, 'sawtooth', 0.09); },
  ability() { this.seq([392, 523, 659, 784, 1047, 1319], 0.05, 'triangle', 0.12); },
  snow()    { this.beep(2000, 0.3, 'triangle', 0.03, -1500); },

  // Two original arrangements. A plucked melody over alternating bass notes
  // on the lake, a quicker pulse with kick and offbeats on the highway.
  startMusic() {
    if (this._musicTimer) return;
    const chords=[[50,57,62,66,69,73],[45,52,61,64,69,71],[47,54,59,62,66,69],[43,50,59,62,66,69],
                  [50,57,61,66,69,76],[45,52,61,64,66,71],[43,50,59,62,66,69],[45,52,61,64,69,73]];
    const melody=[2,-1,4,3,-1,4,-1,5, 4,-1,-1,3,2,-1,3,-1, 4,-1,3,2,-1,4,5,-1, 3,-1,2,-1,-1,-1,4,3];
    const pitch=m=>440*Math.pow(2,(m-69)/12);
    this._musicTimer=setInterval(()=>{
      if(!this.ctx||this.ctx.state!=='running'||this.muted||!this.musicOn||document.hidden||G.Engine.paused)return;
      const now=this.ctx.currentTime;
      if(now<(this._nextBeat||0))return;
      const road=G.Engine.currentName==='rush' && G.Engine.current.phase==='play';
      const i=this._musicStep++,bar=Math.floor(i/8)%8,ch=chords[bar],beat=i%8;
      const duration=road?.116:.164;
      this._nextBeat=Math.max(now-.018,this._nextBeat||0)+duration;
      if(!(beat%4)||beat===3||road&&beat===6)
        this.beep(pitch(ch[beat===3||beat===6?1:0]-12),duration*2,'triangle',.084);
      if(beat%2) this.beep(pitch(ch[2+((i>>1)%3)]),duration*1.5,'sine',.054);
      const note=melody[(i+(bar>=4?16:0))%32];
      if(note!==-1) this.beep(pitch(ch[note]+(bar===6?12:0)),duration*1.86,'triangle',.06);
      if(road){
        if(beat%2===0)this.beep(132,.105,'sine',.09,-90);
        if(beat%4===2)this.beep(1030,.046,'square',.017,-610);
        if(beat%2)this.beep(3200,.033,'triangle',.022,-630);
      }
    },24);
  },

  stopMusic() {
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
  },

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) this.select();
    return this.muted;
  },
};
