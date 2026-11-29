'use strict';

// Call in a disposable running career to reproduce the authored camera positions and presets.
// Returns WebP data URLs and floor-plan coordinates for the static game.
ND.captureArt = function captureArt(g) {
  const out={};const r=g.renderer,w=g.world;
  r.setQuality('high');r.resize();
  const aspect=g.canvas.width/g.canvas.height;
  function shot(lot,id,name,eye,look,{interior=false,snow=0,hour=13,zoom=1.08,actors=[],vehicle=null,truck=null,cockpit=false,shack=false,laneSurvey=false}={}){
    const p=ND.toWorld(lot,eye[0],eye[2]),t=ND.toWorld(lot,look[0],look[2]);
    const pitch=Math.atan2(look[1]-eye[1],Math.hypot(t.x-p.x,t.z-p.z));
    const cam=ND.frame([p.x,lot.y+eye[1],p.z],Math.atan2(t.x-p.x,p.z-t.z),interior?0:pitch,aspect,zoom);
    if(interior)cam.shiftY=-Math.tan(pitch)*cam.zoom;
    const dummy={...p,agent:'malcolm',yaw:lot.yaw}, car=vehicle||{x:p.x+1000,z:p.z+1000,yaw:lot.yaw,speed:0};
    if(r.shadowMap)r.shadowMap.at=-Infinity;r.lightHour=undefined;
    const occupants={people:w.people,visitor:w.visitor,rival:w.rival};
    if(actors.length)Object.assign(w,{people:[],visitor:null,rival:null});
    try{
      r.begin(cam,100,hour*60,0,center=>w.drawShadows(center,dummy,car,100,false),{world:true,snow,room:interior?lot:null});
      w.draw(cam,dummy,car,100,false,cockpit);
    }finally{if(actors.length)Object.assign(w,occupants);}
    if(cockpit && car.turn){
      const turn=car.turn;
      w.drawTurnGuide({...turn.nextRoad,yaw:Math.atan2(turn.nextRoad.x-car.x,car.z-turn.nextRoad.z)+turn.branch},car);
    }
    if(shack){const s=g.arcade.shack;r.draw(g.arcade.meshes.shack,s.x,s.y,s.z,s.yaw);}
    for(const [profile,x,z,yaw,gesture=''] of actors){
      const pt=ND.toWorld(lot,x,z);r.draw(w.actor(profile.id,0,profile,gesture),pt.x,lot.y,pt.z,lot.yaw+yaw);
    }
    if(truck){const pt=ND.toWorld(lot,truck[0],truck[1]);r.draw(w.truckMesh,pt.x,w.height(pt.x,pt.z),pt.z,lot.yaw+truck[2]);}
    if(cockpit){const m=new ND.Mesh();m.box(-.16,1.18,-1.32,.32,.12,.024,ND.color('#45635a'));m.box(-.02,1.195,-1.293,.035,.071,.012,ND.color('#b9d7ac'),ND.SURFACE.lamp);
      const panel=r.upload(m);r.draw(panel,car.x,w.height(car.x,car.z)+.06,car.z,car.yaw);r.release(panel);}
    const evidence=w.evidence(lot,id);
    const projected=evidence?ND.project(cam,[evidence.x,lot.y+evidence.markerHeight,evidence.z]):null;
    const c=document.createElement('canvas');c.width=640;c.height=384;c.getContext('2d').drawImage(g.canvas,0,0,640,384);
    if(cockpit && car.turn){
      const ctx=c.getContext('2d'),message=car.turn.arrow+'  '+car.turn.instruction;
      ctx.font='bold 15px system-ui';ctx.fillStyle='#16302ddd';ctx.fillRect(18,17,Math.ceil(ctx.measureText(message).width)+24,34);
      ctx.fillStyle='#f5deb2';ctx.fillText(message,30,39);
    }
    if(laneSurvey){
      const ctx=c.getContext('2d'),park=lot.parking,road=w.geo.nearest(park.x,park.z,90,s=>s.name===lot.road.segment.name)||lot.road;
      const offset=Math.hypot(park.x-road.x,park.z-road.z)||1,f=(road.segment.width/2-.8)/offset;
      const start={x:road.x+(park.x-road.x)*f,z:road.z+(park.z-road.z)*f};
      const fork=ND.toWorld(lot,-lot.w/2-1.8,-lot.d/2-5.5),end=ND.toWorld(lot,-lot.w/2-7.8,lot.d/2+2.1);
      const mark=(path,ink,dashes)=>{
        const pixels=path.map(pt=>ND.project(cam,[pt.x,w.height(pt.x,pt.z)+.13,pt.z])).filter(Boolean);
        if(pixels.length<2)return;
        const trace=()=>{ctx.beginPath();pixels.forEach(([x,y],i)=>i?ctx.lineTo(x*640,y*384):ctx.moveTo(x*640,y*384));ctx.stroke();};
        ctx.lineWidth=4.8;ctx.strokeStyle='#24332c';ctx.setLineDash([]);trace();
        ctx.lineWidth=2.6;ctx.strokeStyle=ink;ctx.setLineDash(dashes);trace();
      };
      for(const side of [-1,1])mark([start,fork,end].map(pt=>({x:pt.x+Math.cos(lot.yaw)*side*.81,z:pt.z+Math.sin(lot.yaw)*side*.81})),'#f8da92',[6,4]);
      mark([start,park],'#f7edcf',[3,4]);
      for(const side of [-1,1]){
        const nx=Math.cos(lot.yaw)*side,nz=Math.sin(lot.yaw)*side;
        for(let i=1;i<9;i++){
          const t=i/10,x=start.x+(fork.x-start.x)*t,z=start.z+(fork.z-start.z)*t;
          const k=t+(side<0?.025:-.025);
          mark([{x:x+nx*1.06,z:z+nz*1.06},{x:start.x+(fork.x-start.x)*k+nx*1.48,z:start.z+(fork.z-start.z)*k+nz*1.48}],side<0?'#cebd90':'#d5ded0',[]);
        }
      }ctx.setLineDash([]);
    }
    return {id,name,eye:[eye[0],eye[2]],aim:[look[0],look[2]],marker:projected?.map(n=>Math.round(n*1000)/1000),src:c.toDataURL('image/webp',.79)};
  }
  for(const [i,lot] of Object.values(w.features).entries()){
    const {id,w:width,d}=lot,z=-d/2,rear=d/2;
    w.warm(lot.x,lot.z);w.unlocked.add(id);
    const door=w.doors.find(entry=>entry.site===lot);if(door)door.openSince=0;
    const at=(...args)=>shot(lot,...args);
    const off=[-8,-6,-10,-7,5,8][i];
    const exterior=['Office approach','Front walk','Cabin and shared approach','West Howard frontage','Kennedy Drive entry','Hillside approach'][i];
    const pics=[at('front',exterior,[off,1.67,z-11.2],[0,1.80,z+.22],{zoom:1.03})];
    if(id!=='cabin')pics.push(at('winter',exterior+' in winter',[off,1.67,z-11.2],[0,1.80,z+.22],{snow:1,zoom:1.03}));
    if(id==='office'){
      pics.push(at('desk','Reception desk from the intake approach',[3.54,1.60,-3.57],[3.67,1.045,-1.94],{interior:true,zoom:1.32}));
      pics.push(at('night','Porch after dusk',[2.6,1.67,z-6.8],[0,1.19,z],{hour:20.4}));
    }else{
      pics.push(at('living','Living room and front sash',[.40,1.50,lot.partitionZ-.28],[-width*.27,1.4,z+.4],{interior:true}));
      const target=id==='cabin'?[.83,.57,z+.56]:id==='range'?[width/2-1.62,1.17,lot.partitionZ-.14]:[width/2-1.42,.90,z+.55];
      pics.push(at('kitchen',id==='cabin'?'Well tank':id==='range'?'Electrical service':'Kitchen and utilities',id==='cabin'?[1.54,1.03,z+1.83]:id==='range'?[width/2-2.62,1.34,lot.partitionZ-1.83]:[.8,1.38,-.42],target,{interior:true}));
      if(id==='hoyt')pics.push(at('hall','Hall opening and second bedroom',[-.43,1.53,z+.69],[lot.hallX+.27,1.30,lot.partitionZ+1.1],{interior:true,zoom:1.17}));
      if(id==='cabin')pics.push(at('lane','Shared approach from the porch',[.08,1.56,z-.68],[-width/2-1.85,.75,z-6.42],{zoom:1.24}));
      if(id==='cabin'){
        const eye=[-width/2-2.25,26,z-1],look=[-width/2-2.25,0,z+1.1];
        pics.push(at('aerial','Cabin and adjoining lot',eye,look,{zoom:1.08}));
        pics.push(at('agreement','Shared lane on the tourable lots',eye,look,{zoom:1.08,laneSurvey:true}));
      }
      if(id==='ramble'){
        pics.push(at('corner','Front room and street from the inner corner',[width/2-.66,1.60,lot.partitionZ-.33],[-width*.25,1.27,z+.08],{interior:true,zoom:1.32}));
        pics.push(at('rear','Basement landing and high water line',[-.16,1.18,rear-2.50],[-.28,.84,rear-.23],{interior:true,zoom:1.12}));
        lot.cabinetAngle=1.44;lot.cabinetTime=100;
        pics.push(at('trap','Sink, open cabinet and dry trap',[width/2-1.36,.70,z+2.24],[width/2-1.24,.64,z+.60],{interior:true,zoom:1.20}));
        lot.cabinetAngle=0;
        pics.push(at('outside','Rear outlet and grade',[-width/2+2.25,.94,rear+3.2],[-width/2+.67,.32,rear+.39],{zoom:.84}));
      }else if(id==='hoyt'){
        pics.push(at('rear','Rear door and latch-side jamb',[0,1.10,rear-2.85],[0,1.10,rear-.33],{interior:true,zoom:.91}));
      }else if(id==='duluth'){
        pics.push(at('rear','Retaining wall and level reference',[width/2+3.85,1.16,4.18],[width/2+.72,.49,.55],{zoom:1.10}));
        pics.push(at('pane','Clear and failed side panes',[width/2+3.4,1.60,.15],[width/2,1.60,.15],{zoom:.91}));
      }else if(id==='range'){
        pics.push(at('rear','Back room threshold',[-.90,.86,rear-2.12],[-.22,.06,rear-.70],{interior:true}));
        pics.push(at('roof-walk','Roof line from the side of the front walk',[width/2+6.83,1.67,-.47],[2.74,3.59,1.60],{hour:16.3,zoom:.76}));
        pics.push(at('roof','Chimney flashing and shingle courses',[4.65,5.35,1.53],[2.68,3.78,1.83],{zoom:.85}));
      }else{
        pics.push(at('rear','Seller’s drain-field sketch',[-.18,1.37,rear-2.03],[-.13,1.37,rear-.28],{interior:true}));
        pics.push(at('winter','Cabin approach in winter',[off,1.67,z-11.2],[0,1.80,z+.22],{snow:1,zoom:1.03}));
      }
    }
    if(id==='office'){
      const guide=ND.agents.malcolm;
      pics.push(at('walking-view','Walking at eye level',[0,1.67,z-4.8],[.20,1.35,z+.15],{zoom:1.05}));
      pics.push(at('follow-view','Following on the office approach',[0,2.62,z-7.9],[.10,1.12,z-.40],{actors:[[guide,0,z-4.80,Math.PI]],zoom:1.12}));
      const shack=g.arcade.shack,source=ND.toWorld(shack,-.55,-4.54),target=ND.toWorld(shack,0,-.3);
      const eye=ND.local(lot,source.x,source.z),aim=ND.local(lot,target.x,target.z);
      pics.push(at('shack','Ice shack entrance',[eye[0],shack.y-lot.y+1.52,eye[1]],[aim[0],shack.y-lot.y+1.13,aim[1]],{shack:true}));
      const arena=new ND.LaserTag(r,g.sound);arena.draw();
      const arenaPic=document.createElement('canvas');arenaPic.width=640;arenaPic.height=384;arenaPic.getContext('2d').drawImage(g.canvas,0,0,640,384);
      pics.push({id:'arena',name:'Tanya’s laser arena',src:arenaPic.toDataURL('image/webp',.79),activity:true});arena.dispose();
      pics.at(-2).activity=true;
      for(const id of ['emily','kaila','tania','stephanie','adam']){
        const profile=ND.agents[id];
        pics.push(at('intro-'+id,profile.name+' at the referral board',[-.40,1.60,-1.90],[-1.94,1.27,2.22],{interior:true,actors:[[profile,-1.80,2.33,.10,'point'],[ND.agents.liz,-2.75,3.10,-.50,'file'],[guide,-.65,2.91,.64]]}));
      }
      pics.push(at('closing','Signing table · completed file',[-1.85,1.77,1.62],[-.12,1.17,3.23],
        {interior:true,actors:[[ND.visitors.ramble,.72,3.89,-.40],[ND.agents.liz,-1.08,3.52,.61]]}));
      for(const mode of ['low','medium','high']){
        r.setQuality(mode);r.resize();
        pics.push(at('preset-'+mode,'Office porch · '+mode,[3.7,1.67,z-7.7],[0,1.53,z+.13],{hour:17.0}));
      }
      const outside=ND.toWorld(lot,0,z-10.8);const ry=w.height(outside.x,outside.z)-lot.y;
      const parked={...outside,yaw:lot.yaw+Math.PI/2,speed:0};
      const seat=ND.toWorld(parked,-.427,-.19),seatLocal=ND.local(lot,seat.x,seat.z);
      const roadDestination=w.features.ramble.parking,route=g.geo.route(parked,roadDestination);
      let approach=parked;
      for(let n=1;route && n<route.path.length;n++){
        const a=route.path[n-1],b=route.path[n],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        if(len<30)continue;
        const along=Math.max(0,len-50)/len,car={x:a.x+dx*along,z:a.z+dz*along,yaw:Math.atan2(dx,-dz),speed:0};
        car.turn=ND.guidance(route,car,roadDestination);
        if(car.turn.nextRoad){approach=car;break;}
      }
      const camera=ND.toWorld(approach,-.427,-.19),ahead=ND.toWorld(approach,-.427,-14.19);
      const [cx,cz]=ND.local(lot,camera.x,camera.z),[ax,az]=ND.local(lot,ahead.x,ahead.z);
      const elevation=w.height(approach.x,approach.z)-lot.y;w.warm(approach.x,approach.z);
      pics.push(at('cockpit','Snowy approach to the rambler',[cx,elevation+1.66,cz],[ax,elevation+.90,az],{vehicle:approach,cockpit:true,snow:1,zoom:1.04}));
      w.warm(lot.x,lot.z);
      pics.push(at('follow-drive','Following the SUV on Pokegama',[seatLocal[0]-7.60,ry+3.53,seatLocal[1]+.31],[seatLocal[0]+9,ry+1.05,seatLocal[1]],{vehicle:parked,snow:1,zoom:1.11}));
      pics.push(at('truck','Logging truck on the office approach',[-10,1.3,z-4],[0,2,z-10.5],{truck:[0,z-10.5,Math.PI/2],zoom:.98}));
    }else if(id==='range'){
      for(const mode of ['low','medium','high']){
        r.setQuality(mode);r.resize();pics.push(at('preset-'+mode,'Roof flashing · '+mode,[4.65,5.35,1.53],[2.68,3.78,1.83],{zoom:.85}));
      }
    }
    if(id==='duluth'){
      const town=w.features.office;
      const body={rings:w.geo.bodies.filter(b=>b.name==='Pokegama Lk').flatMap(b=>b.rings)};
      if(body){
        let best=null,score=Infinity;
        for(const ring of body.rings)for(let j=0;j<ring.length;j+=2){
          const x=ring[j],z=ring[j+1],dist=Math.hypot(x-town.x,z-town.z);
          if(dist>17500)continue;
          const road=w.geo.nearest(x,z,70);
          if(!road || road.distance<13 || w.geo.wet(road.x,road.z))continue;
          const dx=x-road.x,dz=z-road.z;
          if(!w.geo.wet(x+dx*1.8,z+dz*1.8) || !w.geo.wet(x+dx*4,z+dz*4))continue;
          const value=Math.abs(road.distance-27)+Math.abs(w.height(road.x,road.z)-w.height(x,z)-2)*6+dist*.00015;
          if(value<score){score=value;best={x,z,road};}
        }
        if(best){const road=best.road;w.warm(road.x,road.z);
          const station={id:'vista',x:road.x,z:road.z,y:w.height(road.x,road.z),yaw:0};
          pics.push(shot(station,'lake','Pokegama Lake from the road',[0,1.67,0],[best.x-road.x,1.42,best.z-road.z],{hour:9,zoom:1.03}));
        }
      }
    }
    out[id]=pics;
  }
  return out;
};
