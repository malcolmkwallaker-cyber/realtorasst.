'use strict';

(() => {
  const {Mesh,Models,color,frame,rng}=ND;
  const banks=[[0,2.70,0.65],[.48,1.33,0.75],[-.63,1.46,0.58],[.75,1.39,0.80],[.06,1.87,0.66]];
  const spacing=3.28;
  class SnowCourse {
    constructor(renderer,sound,agent) {
      this.renderer=renderer;this.sound=sound;this.snow=true;
      this.index=0;this.hops=0;this.x=0;this.yaw=0;this.clock=0;this.air=null;this.finished=false;
      const m=new Mesh(),rand=rng(522),fresh=color('#e5ebe4'),blue=color('#acbfcc');
      m.floor(-48,-.075,-70,96,110,color('#e0e7e2'));
      for(let i=0;i<banks.length;i++){
        const [x,r,h]=banks[i],z=-i*spacing;
        for(let k=0;k<16;k++){
          const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
          const pt=(t,radius,y)=>[x+r*radius*Math.cos(t),y,z+radius*1.40*Math.sin(t)];
          const scallop=1.14+(k%3)*.044;
          m.triangle([x,h,z],pt(b,.77,h),pt(a,.77,h),fresh);
          m.quad(pt(a,.77,h),pt(b,.77,h),pt(b,1,.32),pt(a,1,.32),k%3?fresh:color('#d5e1e5'));
          m.quad(pt(a,1,.32),pt(b,1,.32),pt(b,scallop,.016),pt(a,scallop,.016),blue);
        }
        for(const side of [-1,1])for(let c=0;c<4;c++)
          m.floor(x+side*.25-.019,h+.004,z-.30+c*.16,.038,.109,color('#bbcbd0'));
      }
      const finishZ=-(banks.length-1)*spacing;
      for(const side of [-1,1]){
        Models.beam(m,[side*.76,.22,finishZ-1.2],[-side*.15,1.52,finishZ-1.18],.064,color('#a57d52'));
        Models.beam(m,[side*.07,1.21,finishZ-1.19],[-side*.15,1.52,finishZ-1.18],.071,color('#bb694d'));
      }
      for(let j=0;j<26;j++)m.at((j%2?1:-1)*(6+rand()*14),-.08,9-rand()*41,rand()*6,()=>Models.pine(m,4+rand()*6,rand,true));
      this.ground=renderer.upload(m);
      this.avatars=new Map((agent.id==='malcolm'?['text','scroll','call']:['text']).map(activity=>
        [activity,renderer.upload(Models.person(agent,0,'',activity))]));
      const patch=new Mesh();patch.ellipsoid(0,.003,0,.23,.007,.17,color('#b3c3cc'),-1,9,3);this.patch=renderer.upload(patch);
      const grain=new Mesh();grain.box(-.021,0,-.021,.042,.044,.042,fresh);this.grain=renderer.upload(grain);
      this.landings=[];this.best=0;this.notice('Aim for the grooves. Press Jump to cross the first gap.');
    }
    notice(s){document.getElementById('tag-feedback').textContent=s;}
    look(dx){if(!this.air)this.x=Math.max(-2,Math.min(2,this.x+dx*.0035));}
    fire(){
      if(this.finished || this.air)return;
      const to=this.index+1;if(to>=banks.length)return;
      this.air={t:0,from:this.index,to,startX:this.x,aimX:this.x};this.hops++;
      this.sound.progress('book');
    }
    tick(dt,keys){
      this.clock+=dt;
      const steer=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
      if(this.air){
        const jump=this.air;jump.t=Math.min(1,jump.t+dt/1.06);
        jump.aimX=Math.max(-2.2,Math.min(2.2,jump.aimX+steer*dt*2.1));
        this.x=jump.startX+(jump.aimX-jump.startX)*jump.t;
        if(jump.t>=1){
          const [cx,r]=banks[jump.to],hit=Math.abs(this.x-cx)<r*.77;
          if(hit){
            this.index=jump.to;this.best=Math.max(this.best,this.index);this.landings.push({x:this.x,z:-this.index*spacing,y:banks[this.index][2]});
            this.sound.arcade(true);this.notice('Landing '+this.index+' of 4 · aim for the next grooves.');
            if(this.index===banks.length-1)this.finished=true;
          }else{this.x=banks[this.index][0];this.sound.arcade(false);this.notice('Powder landing. Back on the previous bank.');}
          this.air=null;
        }
      }else{
        const [cx,r]=banks[this.index];this.x=Math.max(cx-r*.74,Math.min(cx+r*.74,this.x+steer*dt*2.65));
      }
      document.getElementById('tag-score').textContent=this.index+' / 4 landings';
    }
    draw(){
      const r=this.renderer,a=this.air,t=a?.t||0,bank=banks[this.index];
      const z=-(this.index+t)*spacing;
      const y=bank[2]+(a?(banks[a.to][2]-bank[2])*t+4*t*(1-t)*1.07:0);
      const next=banks[Math.min(4,this.index+1)][0];
      const cam=frame([this.x*.51,y+2.25,z+3.48],Math.atan2(next-this.x*.51,6.15),-.26,r.resize(),1.05);
      r.begin(cam,this.clock,15*60,0);r.draw(this.ground);r.draw(this.avatars.get(Models.phoneActivity(this.clock))||this.avatars.get('text'),this.x,y,z);
      for(const p of this.landings)r.draw(this.patch,p.x,p.y+.007,p.z);
      if(a && t<.42 && !matchMedia('(prefers-reduced-motion: reduce)').matches)for(let j=0;j<6;j++){
        const v=t/.42;r.draw(this.grain,a.startX+Math.cos(j)*.36*v,bank[2]+Math.sin(v*Math.PI)*.28,-this.index*spacing+Math.sin(j)*.35*v);
      }
    }
    dispose(){for(const asset of [this.ground,...this.avatars.values(),this.patch,this.grain])this.renderer.release(asset);}
  }
  ND.SnowCourse=SnowCourse;
})();