'use strict';

(() => {
  const ND = globalThis.ND;
  const { Mesh, Models, color, SURFACE: M, angle, clamp, frame, project } = ND;
  const secondsPerRound = 45;
  const rivals = [
    { name:'Quinn', outfit:'workshirt', x:0, z:-2.5, pace:.74, phase:0, shirt:'#6641a6', hair:'#372d49', trim:'#d4a9ff', style:'short' },
    { name:'Rory', outfit:'vest', x:-3.45, z:-5.9, pace:1.24, phase:1.2, shirt:'#245f82', hair:'#544132', trim:'#7bdfff', style:'bob' },
    { name:'June', outfit:'trench', x:4, z:-5.4, pace:1.05, phase:2.3, shirt:'#9e4b74', hair:'#433d62', trim:'#ffb8df', style:'long' },
    { name:'Milo', outfit:'workshirt', x:-5.42, z:-10.8, pace:.87, phase:3.7, shirt:'#6a5399', hair:'#795043', trim:'#ffd08a', style:'short' },
    { name:'Frankie', outfit:'cardigan', x:5.6, z:-10.6, pace:1.13, phase:5.3, shirt:'#35647a', hair:'#664a61', trim:'#9bf5e4', style:'bob' },
  ];

  const layouts=[[[-3,-4],[3,-7],[-1,-10]],[[2,-3],[-4,-7],[4,-12],[-2,2]],[[-4,-3],[2,-6],[-1,-9],[5,-13],[4,1]]];
  let barriers=layouts[0];
  const behindCover=(x,z,pad=0)=>barriers.some(([cx,cz])=>Math.abs(cx-x)<.85+pad && Math.abs(cz-z)<.34+pad);

  function arenaMesh() {
    const mesh = new Mesh();
    const mint = color('#68e3d5');
    const violet = color('#c88dff');
    const wall = color('#48536b');
    const dark = color('#181d2d');
    mesh.box(-10,-.15,-16,20,.15,25,color('#586574'),M.paint,3.2);
    mesh.box(-10,0,-16,.22,5,25,wall);
    mesh.box(9.78,0,-16,.22,5,25,wall);
    mesh.box(-10,0,-16,20,5,.22,wall);
    mesh.box(-10,0,8.78,20,5,.22,wall);
    mesh.box(-10,4.93,-16,20,.15,25,dark);
    mesh.box(-9.72,.13,-15.7,19.44,.19,.08,violet,M.lamp);
    mesh.box(-9.72,3.48,-15.7,19.44,.086,.08,mint,M.lamp);
    for (let i=-8; i<=8; i+=2) {
      mesh.box(i-.59,.42,-15.72,1.18,2.66,.13,dark);
      mesh.box(i-.39,.61,-15.54,.78,2.17,.030,color('#514568'),M.granite);
      if(Math.abs(i)>=4)mesh.box(i-.39,2.63,-15.50,.78,.055,.021,i % 4 ? violet : mint,M.lamp);
    }
    for (const side of [-1,1]) {
      const x = side * 9.70;
      mesh.box(x-.031,.20,-15.7,.062,.060,24.35,mint,M.lamp);
      mesh.box(x-.039,3.43,-15.7,.078,.059,24.35,violet,M.lamp);
      for (let z=-13.9; z<=6.2; z+=4) {
        mesh.box(x-.075,.42,z,.15,2.72,1.35,dark);
        mesh.box(x-.086,.64,z+.22,.17,2.26,.11,mint,M.lamp);
      }
      mesh.floor(side*7.8-.045,.005,-13.5,.09,19.25,color('#53466f'),-1);
    }
    for (let z=-13; z<=7; z+=4) {
      mesh.box(-8.8,4.74,z,17.6,.18,.28,wall);
      mesh.box(-5.92,4.722,z+.01,11.84,.017,.17,color('#d2cafd'),M.lamp);
      mesh.floor(-7.65,.003,z,15.30,.055,color('#483f65'),-1);
    }
    for (const [x,z] of barriers) {
      const height=z<-8?2.05:1.62;
      mesh.box(x-.85,0,z-.34,1.7,height,.68,violet);
      mesh.box(x-.85,height-.03,z-.36,1.7,.05,.72,mint,M.lamp);
    }
    mesh.floor(-.92,.007,6.5,1.84,1.60,color('#54446b'),-1);
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,b=(i+.84)*Math.PI/12;
      const point=(t,r)=>[Math.cos(t)*r,.015,7.15+Math.sin(t)*r];
      mesh.quad(point(a,.88),point(b,.88),point(b,.79),point(a,.79),mint,M.lamp);
    }
    for(const [i,[x,z]] of [[-7,-11],[7,-11],[-7,2],[7,2]].entries()){
      const accent=[mint,violet,color('#f1c07c'),color('#8bb7df')][i];
      for(let j=0;j<=i;j++)mesh.floor(x-.58+j*.25,.013,z,.13,2.1,accent);
      mesh.box(x-.43,4.68,z,.86,.055,.35,accent,M.lamp);
    }
    for(const x of [-.91,.83])mesh.box(x,0,8.63,.08,2.51,.08,mint,M.lamp);
    mesh.box(-.91,2.45,8.63,1.82,.09,.08,mint,M.lamp);
    return mesh;
  }

  function arcadeGun() {
    const mesh = new Mesh();
    const shell = color('#6554ed');
    const mint = color('#52dac9');
    const coral = color('#ffb39b');
    mesh.box(-.070,-.120,-.050,.135,.150,.135,shell);
    mesh.box(-.084,-.018,-.269,.168,.092,.370,shell);
    mesh.box(-.070,-.008,-.291,.140,.070,.065,mint,M.lamp);
    mesh.box(-.080,.069,-.176,.160,.030,.211,coral);
    mesh.box(-.063,.074,-.248,.126,.019,.057,mint,M.lamp);
    mesh.box(-.053,-.035,.055,.106,.094,.059,color('#2d2756'));
    return mesh;
  }

  function rivalMesh(rival,inactive=false,compact=false) {
    const mesh = Models.person(rival,Math.sin(rival.phase)*.29,compact?'distance':rival.slot%2?'watch':'');
    const accent = color(inactive?'#58566a':rival.trim);
    mesh.box(-.17,.91,-.15,.34,.29,.055,color('#343047'));
    mesh.box(-.030,.94,-.187,.060,.25,.035,accent,M.lamp);
    for(let i=0;i<(rival.name.length%3)+1;i++)mesh.box(-.14+i*.11,.968,.14,.055,.16,.027,accent,M.lamp);
    // Glowing team bands and a floor ring mark every arcade opponent.
    for (const side of [-1,1]) mesh.box(side*.24-.042,1.123,-.093,.084,.076,.173,accent,M.lamp);
    for (let i=0;i<16;i++) {
      const a = i*Math.PI/8;
      const b = (i+.58)*Math.PI/8;
      const point = (radius,rot) => [radius*Math.cos(rot),.014,radius*Math.sin(rot)];
      mesh.quad(point(.53,a),point(.53,b),point(.43,b),point(.43,a),accent,M.lamp);
    }
    return mesh;
  }

  function opponent(renderer,slot) {
    renderer.tagOpponents??=[];
    return renderer.tagOpponents[slot]??=renderer.upload(rivalMesh({...rivals[slot],slot},false,renderer.software));
  }

  class LaserTag {
    static prepare(renderer) {
      if(renderer.preparingOpponents || renderer.tagOpponents?.length===rivals.length)return;
      renderer.preparingOpponents=true;
      let slot=0;
      const schedule=window.requestIdleCallback ? fn=>window.requestIdleCallback(fn,{timeout:200}) : fn=>setTimeout(fn,16);
      const load=()=>{
        opponent(renderer,slot++);
        if(slot<rivals.length)schedule(load);
        else renderer.preparingOpponents=false;
      };
      schedule(load);
    }

    constructor(renderer,sound,arenaIndex=0) {
      barriers=layouts[clamp(Math.floor(arenaIndex)||0,0,layouts.length-1)];
      this.renderer = renderer;
      this.sound = sound;
      this.arena = renderer.upload(arenaMesh());
      this.gun = renderer.upload(arcadeGun());
      const flash=new Mesh();flash.ellipsoid(0,0,0,.071,.074,.15,color('#fff2af'),M.lamp,8,5);
      this.emitter=renderer.upload(flash);
      this.rivals = rivals.map((rival,slot) => ({
        ...rival,slot,tagged:false,mesh:opponent(renderer,slot),dim:null,
      }));
      const spots=[[-2.1,3.2],[4,4.1],[-6.6,-1.3],[1.1,-12.1]],spot=spots[Math.floor(Math.random()*spots.length)];
      this.pickups=[{kind:'Shield',x:spot[0],z:spot[1]},{kind:'Rapid fire',x:6.1,z:-3.5}];
      this.rings=[];
      for(let stage=0;stage<5;stage++){
        const ring=new Mesh(),radius=.20+stage*.062;
        for(let j=0;j<18;j++){
          const point=(ang,r)=>[Math.cos(ang)*r,1.10+Math.sin(ang)*r,-.22],a=j*Math.PI/9,b=(j+1)*Math.PI/9;
          ring.quad(point(a,radius),point(b,radius),point(b,radius+.026),point(a,radius+.026),color(stage<3?'#b8f8dd':'#85aaac'),M.lamp);
        }
        this.rings.push(renderer.upload(ring));
      }
      this.view = { x:0,z:7.2,yaw:0,pitch:-.024 };
      this.elapsed = 0;
      this.tagged = 0;
      this.readyAt = 0;
      this.pulseUntil = 0;
      this.hud = ND.byId('tag-hud');
      this.score = ND.byId('tag-score');
      this.timer = ND.byId('tag-timer');
      this.feedback = ND.byId('tag-feedback');
      this.hud.classList.remove('tag-pulse');
      this.labels=document.createElement('div');this.labels.className='arena-names';this.hud.prepend(this.labels);
      this.rivals.forEach(r=>{const label=document.createElement('span');label.textContent=r.name;label.hidden=true;this.labels.append(label);r.label=label;});
      this.feedback.textContent = 'Tag all five opponents.';
      this.updateHud();
    }

    get remaining(){return Math.max(0,Math.ceil(secondsPerRound-this.elapsed));}

    get finished() {
      return this.tagged === this.rivals.length || this.remaining===0;
    }

    look(dx,dy) {
      this.view.yaw += dx*.0028;
      this.view.pitch = clamp(this.view.pitch - dy*.0026,-.59,.57);
    }

    camera() {
      const { x,z,yaw,pitch } = this.view;
      return frame([x,1.57,z],yaw,pitch,this.renderer.resize(),Math.PI/3.08);
    }

    tick(dt,keys) {
      if (this.finished) return;
      this.elapsed = Math.min(secondsPerRound,this.elapsed+dt);
      const view = this.view;
      const turn = Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
      const forward = Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
      const right = Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      view.yaw += turn*dt*1.9;
      const step = 3.6*dt/(Math.hypot(forward,right)||1);
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      const lastX=view.x,lastZ=view.z;
      view.x = clamp(view.x+(sin*forward+cos*right)*step,-8.8,8.8);
      view.z = clamp(view.z+(-cos*forward+sin*right)*step,-14.6,7.9);
      if (behindCover(view.x,view.z,.24)) {view.x=lastX;view.z=lastZ;}
      for (const rival of this.rivals) {
        if (rival.tagged) continue;
        const [cx,cz]=barriers[rival.slot%barriers.length],side=rival.slot%2?1:-1;
        const cycle=(Math.sin(this.elapsed*rival.pace+rival.phase)+1)/2;
        const targetX=cx+side*(.35+2.55*cycle),targetZ=cz-.90-(rival.slot>=3?.86:0)-.78*Math.sin(this.elapsed*.52+rival.phase);
        const step=1-Math.exp(-dt*2.8);
        const x=rival.x+(targetX-rival.x)*step,z=rival.z+(targetZ-rival.z)*step;
        if(!behindCover(x,z,.22)){rival.x=x;rival.z=z;}
        else {
          const edge=cx+side*1.33;
          rival.x+=(edge-rival.x)*step;
          if(Math.abs(rival.x-cx)>1.08)rival.z=z;
        }
      }
      for(const pickup of this.pickups)if(!pickup.used && Math.hypot(view.x-pickup.x,view.z-pickup.z)<1.05){pickup.used=true;if(pickup.kind==='Shield')this.shield=true;else this.rapidUntil=this.elapsed+10;this.feedback.textContent=pickup.kind+' collected';this.sound.progress('reach');}
      if(!this.incoming && this.elapsed>(this.nextReturn||4)){
        const shooter=this.rivals.find(r=>!r.tagged && this.visibleRival(r));
        if(shooter){this.incoming={x:view.x,z:view.z,due:this.elapsed+1.0,name:shooter.name};this.feedback.textContent=shooter.name+' lights up your vest · move to dodge.';}
        this.nextReturn=this.elapsed+4;
      }
      if(this.incoming && this.elapsed>=this.incoming.due){
        const shot=this.incoming;this.incoming=null;
        if(Math.hypot(view.x-shot.x,view.z-shot.z)<.8){
          if(this.shield){this.shield=false;this.feedback.textContent='Shield absorbed the tag.';this.updateHud();return;}
          this.hitsTaken=(this.hitsTaken||0)+1;this.streak=0;this.feedback.textContent='Your vest registered a tag.';this.sound.arcade(false);
        }else this.feedback.textContent='Dodged the return tag.';
      }
      this.updateHud();
    }

    updateHud() {
      const remaining = String(this.remaining);
      if (this.timer.textContent !== remaining){this.timer.textContent=remaining;this.timer.setAttribute('aria-label',remaining+' seconds remaining');}
      const score = Math.max(0,this.tagged-(this.hitsTaken||0))+' / '+this.rivals.length+' tagged'+(this.shield?' · Shield':'')+(this.rapidUntil>this.elapsed?' · Rapid '+Math.ceil(this.rapidUntil-this.elapsed)+'s':'');
      if(this.score.textContent!==score)this.score.textContent=score;
      const slots=document.getElementById('tag-vests'),state=this.rivals.map(r=>r.tagged?'1':'0').join('');
      if(slots.dataset.state!==state){
        const prior=slots.dataset.state||'';slots.dataset.state=state;slots.replaceChildren();
        for(const [index,r] of this.rivals.entries()){const tag=document.createElement('span');tag.className='vest-token'+(r.tagged?' tagged':'')+(r.tagged && prior[index]==='0'?' just-tagged':'');
          tag.textContent=r.tagged?'✓':r.name.slice(0,1);tag.setAttribute('aria-label',r.name+(r.tagged?' tagged':' active'));slots.append(tag);}
      }
      this.hud.classList.toggle('on-target',Boolean(this.aimedRival()));
      this.hud.classList.toggle('time-low',Number(remaining)<=10);
      this.hud.classList.toggle('tag-hit',this.elapsed<(this.hitUntil||0));
      this.hud.classList.toggle('tag-pulse',this.elapsed<this.pulseUntil);
    }

    visibleRival(rival){
      const dx=rival.x-this.view.x,dz=rival.z-this.view.z,len=Math.hypot(dx,dz);
      for(let d=.2;d<len;d+=.2)if(behindCover(this.view.x+dx*d/len,this.view.z+dz*d/len))return false;
      return true;
    }

    aimedRival() {
      const camera = this.camera();
      let nearest = null;
      let distance = Infinity;
      for (const rival of this.rivals) {
        if (rival.tagged) continue;
        const center = project(camera,[rival.x,1.12,rival.z]);
        const upper = project(camera,[rival.x+camera.right[0]*.43,1.83,rival.z+camera.right[2]*.43]);
        if (!center || !upper) continue;
        if (Math.abs(center[0]-.5) > Math.abs(upper[0]-center[0])+.026 ||
            Math.abs(center[1]-.5) > Math.abs(upper[1]-center[1])+.027) continue;
        const range = Math.hypot(this.view.x-rival.x,this.view.z-rival.z);
        if (range<distance && this.visibleRival(rival)) { nearest=rival; distance=range; }
      }
      return nearest;
    }

    fire() {
      if (this.finished || this.elapsed < this.readyAt) return;
      this.readyAt = this.elapsed+(this.rapidUntil>this.elapsed?.125:.25);
      this.pulseUntil = this.elapsed+.11;
      const nearest=this.aimedRival(),camera=this.camera();
      const muzzle=camera.eye.map((v,i)=>v+camera.forward[i]*.65+camera.right[i]*.20-camera.up[i]*.18);
      let hit=nearest?[nearest.x,1.12,nearest.z]:null;
      if(!hit){
        for(let d=.2;d<33;d+=.18){
          const p=camera.eye.map((v,i)=>v+camera.forward[i]*d);
          if(behindCover(p[0],p[2]) && p[1]<1.65 || p[0]<-9.75 || p[0]>9.75 || p[2]<-15.75 || p[2]>8.74 || p[1]<.08 || p[1]>4.9){hit=p;break;}
        }
      }
      if(this.beamMesh)this.renderer.release(this.beamMesh);
      const m=new Mesh(),end=hit||camera.eye.map((v,i)=>v+camera.forward[i]*28);
      Models.beam(m,muzzle,end,.018,nearest?color('#76e6cd'):color('#a39bbc'),M.lamp);
      m.ellipsoid(...end,.12,.12,.09,nearest?color('#b3ffdf'):color('#c6bfc6'),M.lamp,9,4);this.beamMesh=this.renderer.upload(m);
      if (nearest) {
        this.hitUntil=this.elapsed+.33;
        nearest.tagged=true;nearest.tagTime=this.elapsed;
        this.tagged++;this.streak=(this.streak||0)+1;if(this.streak>=3)this.streakTags=(this.streakTags||0)+1;
      }
      this.feedback.textContent = nearest ? nearest.name+' tagged · out of the round' : 'Miss';
      this.sound.arcade(!!nearest);
      this.updateHud();
    }

    draw() {
      const render = this.renderer;
      const camera = this.camera();
      render.begin(camera,this.elapsed,14*60,0,null,{arcade:true});
      render.draw(this.arena);
      for(const pickup of this.pickups)if(!pickup.used)render.draw(this.rings[pickup.kind==='Shield'?1:4],pickup.x,-.44+Math.sin(this.elapsed*2)*.11,pickup.z,this.elapsed);

      if(this.beamMesh && this.elapsed<this.pulseUntil)render.draw(this.beamMesh);
      for (const rival of this.rivals) {
        const tag=rival.label,point=!rival.tagged && project(camera,[rival.x,2.08,rival.z]);
        const seen=point && point[0]>.04 && point[0]<.96 && point[1]>.09 && point[1]<.87 && this.visibleRival(rival);
        tag.hidden=!seen;
        if(seen){tag.style.left=(point[0]*100)+'%';tag.style.top=(point[1]*100)+'%';tag.classList.toggle('last-rival',this.tagged===4);}
        const facing = Math.atan2(this.view.x-rival.x,rival.z-this.view.z);
        if(rival.tagged){
          const stage=Math.floor((this.elapsed-rival.tagTime)*13);
          if(stage>=0 && stage<this.rings.length){
            rival.dim??=render.upload(rivalMesh(rival,true,render.software));
            render.draw(rival.dim,rival.x,0,rival.z,facing);
            if(!matchMedia('(prefers-reduced-motion: reduce)').matches)render.draw(this.rings[stage],rival.x,0,rival.z,facing);
          }
          continue;
        }
        render.draw(rival.mesh,rival.x,Math.sin(this.elapsed*4+rival.phase)*.009,rival.z,facing);
      }
      const front = angle(this.view.yaw,this.view.pitch);
      const rightOffset = Math.min(.33,camera.aspect*.20);
      const aim = camera.eye.map((coord,i) =>
        coord+front[i]*.81+camera.right[i]*rightOffset-camera.up[i]*.255);
      render.draw(this.gun,...aim,this.view.yaw);
      if(this.elapsed<this.pulseUntil)render.draw(this.emitter,...aim.map((a,i)=>a+front[i]*.33),this.view.yaw);
    }

    dispose() {
      for (const item of [this.arena,this.gun,this.emitter,...this.rings,...this.rivals.map(rival=>rival.dim).filter(Boolean)]) {
        this.renderer.release(item);
      }
      if(this.beamMesh)this.renderer.release(this.beamMesh);
      this.labels.remove();
      this.hud.classList.remove('tag-pulse','on-target','tag-hit','time-low');
    }
  }

  ND.LaserTag = LaserTag;
})();
