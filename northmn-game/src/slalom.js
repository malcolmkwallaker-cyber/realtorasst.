'use strict';

(() => {
  const {Mesh,Models,color,frame,clamp}=ND;
  class SnowSlalom {
    constructor(renderer,sound,difficulty='Easy'){
      this.renderer=renderer;this.sound=sound;this.snow=true;this.slalom=true;
      this.clock=0;this.x=0;this.distance=0;this.speed=0;this.next=0;this.passed=0;this.finished=false;
      this.difficulty=difficulty;this.level=['Easy','Medium','Expert'].indexOf(difficulty);
      this.limit=[45,36,29][this.level];this.width=[3.1,2.5,1.95][this.level];
      this.gates=Array.from({length:6},(_,i)=>({at:13+i*16,x:Math.sin(i*1.83+.23)*3.8}));
      const course=new Mesh();course.floor(-70,-.04,-155,140,190,color('#dfe8e7'));
      course.floor(-7,.01,-127,14,137,color('#bfced3'));
      this.gates.forEach(({at,x},i)=>{
        for(const side of [-1,1]){const edge=x+side*this.width;
          course.box(edge-.06,0,-at-.06,.12,2.25,.12,color('#845b48'));
          course.box(edge-(side<0?.04:.66),1.48,-at-.08,.7,.47,.09,color(i%2?'#38768c':'#af5948'));
        }
      });
      this.track=renderer.upload(course);this.vehicle=renderer.upload(Models.suv(color('#426b67')));
      this.hud();
    }
    hud(){document.getElementById('tag-score').textContent=this.passed+' / '+this.gates.length+' gates';
      document.getElementById('tag-timer').textContent=Math.max(0,Math.ceil(this.limit-this.clock));
      document.getElementById('tag-feedback').textContent='Hold W to accelerate, A/D to steer · '+Math.round(this.speed*2.237)+' MPH';}
    look(dx){this.x=clamp(this.x+dx*.009,-6.5,6.5);}
    fire(){this.speed=Math.min(13,this.speed+2);}
    tick(dt,keys){
      if(this.finished)return;this.clock+=dt;
      const push=keys.has('KeyW')||keys.has('ArrowUp'),brake=keys.has('KeyS')||keys.has('ArrowDown');
      this.speed=clamp(this.speed+dt*(brake?-9:push?5:-1.4),0,14);
      const steer=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
      this.x=clamp(this.x+steer*(2+this.speed*.38)*dt,-6.5,6.5);this.distance+=this.speed*dt;
      const gate=this.gates[this.next];
      if(gate && this.distance>=gate.at){const hit=Math.abs(this.x-gate.x)<=this.width;if(hit)this.passed++;this.sound.arcade(hit);this.next++;}
      this.finished=this.clock>=this.limit || this.next===this.gates.length;this.hud();
    }
    draw(){const r=this.renderer,cam=frame([this.x*.72,3.0,5.8-this.distance],0,-.21,r.resize(),1.25);
      r.begin(cam,this.clock,12*60,0);r.draw(this.track);r.draw(this.vehicle,this.x,.02,-this.distance);}
    dispose(){this.renderer.release(this.track);this.renderer.release(this.vehicle);}
  }
  ND.SnowSlalom=SnowSlalom;
})();