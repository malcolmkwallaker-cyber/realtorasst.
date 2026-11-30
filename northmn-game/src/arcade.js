'use strict';

(() => {
  const ND = globalThis.ND;
  const { Mesh, color, SURFACE: M, toWorld, visibleFrom } = ND;
  const destinations = ['Hibbing', 'Virginia', 'Canal Park'];
  const shortcutMinutes = 4;
  const roads = [
    { id:'coin-run-169', label:'US 169 coin run', town:'Grand Rapids', name:'US Hwy 169',
      anchor:[1.25,332.5], coinStart:24, extras:[['coffee',12]] },
    { id:'coin-run-53', label:'US 53 coin run', town:'Virginia', name:'US Hwy 53',
      anchor:[74455.5,-31572.5], coinStart:20, extras:[['star',96],['snow',130]] },
  ];
  const cream = color('#fff0c9');
  const gold = color('#ffca59');
  const mint = color('#a3f8d5');
  const teal = color('#195859');

  function outline(count, radius, inner = radius) {
    return Array.from({length:count}, (_,i) => {
      const a = Math.PI/2 + Math.PI*2*i/count;
      const r = i%2 ? inner : radius;
      return [r*Math.cos(a),r*Math.sin(a)];
    });
  }

  function token(mesh, points, depth, face, edge, material = -1) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i+1)%points.length];
      mesh.triangle([0,0,-depth],[...b,-depth],[...a,-depth],face,material);
      mesh.triangle([0,0,depth],[...a,depth],[...b,depth],face,material);
      mesh.quad([...a,-depth],[...b,-depth],[...b,depth],[...a,depth],edge);
    }
    return mesh;
  }

  function documentPickup(kind) {
    const m=new Mesh();
    if(kind==='approval'){
      m.box(-.22,.015,-.14,.44,.023,.28,cream);
      ND.Models.beam(m,[-.22,.043,-.14],[0,.043,.025],.009,teal);
      ND.Models.beam(m,[0,.043,.025],[.22,.043,-.14],.009,teal);
      m.box(.085,.044,-.102,.075,.007,.056,mint);
    }else{
      m.box(-.22,.016,-.12,.43,.016,.26,cream);
      m.box(-.22,.032,-.16,.44,.054,.066,color('#c8bb9c'));
      for(let i=0;i<3;i++)m.box(-.13,.038,-.052+i*.045,.23,.004,.009,teal);
      m.box(.076,.038,-.050,.014,.004,.09,teal);
    }
    return m;
  }

  function mysteryBlock() {
    const mesh = new Mesh();
    const shape = [[.34,.55],[-.34,.55],[-.58,.31],[-.58,-.31],
      [-.34,-.55],[.34,-.55],[.58,-.31],[.58,.31]];
    token(mesh,shape,.18,mint,teal);
    token(mesh,shape.map((p) => p.map((v) => v*.83)),.20,teal,teal);
    const strokes = [[-.18,.21,.34,.07],[-.18,.10,.07,.13],[.10,.07,.07,.16],
      [-.04,.02,.18,.07],[-.04,-.12,.07,.18],[-.04,-.28,.07,.08]];
    for (const yaw of [0,Math.PI]) {
      mesh.at(0,0,0,yaw, (face) => {
        for (const [x,y,w,h] of strokes) face.box(x,y,-.228,w,h,.026,cream,M.lamp);
      });
    }
    return mesh;
  }

  function coffeeCup() {
    const m=new Mesh();
    m.round(0,-.40,0,.18,.265,.73,cream,-1,16);
    m.round(0,-.20,0,.208,.246,.35,teal,-1,16);
    m.round(0,.33,0,.286,.286,.055,color('#44372f'),-1,16);
    m.round(0,.385,0,.27,.22,.075,cream,-1,16);
    m.box(-.048,.457,-.165,.096,.009,.032,teal);
    return m;
  }

  function coin() {
    const mesh = new Mesh();
    const bronze = color('#a96e2c');
    token(mesh,outline(16,.36),.065,gold,bronze,M.lamp);
    token(mesh,outline(16,.265),.072,color('#f1a849'),bronze);
    for(const side of [-1,1]){
      const z=side*.085;
      ND.Models.beam(mesh,[0,-.17,z],[0,.17,z],.021,cream);
      for(let i=0;i<3;i++)for(const sign of [-1,1])
        ND.Models.beam(mesh,[0,.09-i*.066,z],[sign*(.07+i*.027),.02-i*.066,z],.023,cream);
    }
    return mesh;
  }

  function fishingShack() {
    const mesh = new Mesh();
    const wood = color('#726552');
    const metal = color('#374143');
    mesh.box(-1.32,.04,-1.39,.16,.14,2.78,metal);
    mesh.box(1.16,.04,-1.39,.16,.14,2.78,metal);
    for(const x of [-1.24,1.14])mesh.box(x,.15,-1.30,.10,2.28,2.60,wood,M.cedar);
    mesh.box(-1.20,.15,1.17,2.40,2.28,.13,wood,M.cedar);
    mesh.box(-1.17,.15,-1.30,.51,2.28,.12,wood,M.cedar);
    mesh.box(.66,.15,-1.30,.51,2.28,.12,wood,M.cedar);
    mesh.box(-.66,2.20,-1.30,1.32,.23,.12,wood,M.cedar);
    const hx=.13,hz=-.12,r=.39;
    mesh.floor(-1.14,.16,-1.21,2.28,1.21+hz-r,wood,M.boards);
    mesh.floor(-1.14,.16,hz+r,2.28,1.21-hz-r,wood,M.boards);
    mesh.floor(-1.14,.16,hz-r,1.14+hx-r,r*2,wood,M.boards);
    mesh.floor(hx+r,.16,hz-r,1.14-hx-r,r*2,wood,M.boards);
    for(let j=0;j<8;j++){
      const p=j*Math.PI/4,q=(j+1)*Math.PI/4;
      const xy=(a,outer,y)=>{const s=outer?r/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))):r*.77;return [hx+s*Math.cos(a),y,hz+s*Math.sin(a)];};
      mesh.quad(xy(p,true,.159),xy(p,false,.159),xy(q,false,.159),xy(q,true,.159),wood,M.boards);
      mesh.quad(xy(p,false,.159),xy(p,false,.096),xy(q,false,.096),xy(q,false,.159),color('#9bafaa'));
    }
    mesh.round(hx,.075,hz,.32,.32,.023,color('#284c58'),M.glass,14);
    mesh.box(-1.04,.57,.62,1.24,.092,.39,color('#8b765c'),M.oak);
    for(const x of [-.95,.08])mesh.box(x,.16,.68,.09,.43,.20,metal);
    mesh.box(.48,.32,.40,.49,.57,.44,metal);
    mesh.box(.55,.39,.387,.32,.26,.019,color('#685848'));
    mesh.round(.72,.89,.60,.085,.085,1.64,metal,-1,8);
    mesh.box(-1.38,2.43,-1.45,2.76,.15,2.9,metal,M.shingles);
    mesh.at(.657,0,-1.32,-1.61,()=>{
      mesh.box(-1.30,.18,0,1.30,2.0,.073,teal);mesh.box(-1.26,.20,-.011,1.21,.16,.026,color('#737968'));
      mesh.box(-1.17,1.14,-.049,.045,.14,.05,cream);
    });
    for (const side of [-1,1]) {
      mesh.box(side*.66-.035,.21,-1.405,.07,1.98,.06,mint,M.lamp);
    }
    mesh.box(-.69,2.17,-1.405,1.38,.07,.06,mint,M.lamp);
    mesh.box(.81,1.29,-1.355,.25,.43,.06,mint,M.lamp);
    mesh.round(.72,2.51,.60,.102,.092,.90,metal,-1,10);
    for(let i=0;i<4;i++)mesh.round(.72,2.64+i*.15,.60,.111,.111,.024,cream,-1,10);
    mesh.box(-1.12,1.18,-1.32,.39,.51,.086,cream);
    mesh.box(-1.09,1.22,-1.35,.33,.42,.054,color('#657f88'),M.glass);
    for(let i=0;i<9;i++)mesh.ellipsoid(-1.13+i*.278,2.36,-1.42,.032,.047,.035,i%2?cream:mint,M.lamp,6,3);
    for(const x of [-.92,-.69]){
      mesh.box(x,.14,-1.62,.17,.17,.30,color('#63554b'));
      mesh.box(x,.27,-1.55,.17,.21,.17,color('#77634d'));
    }
    ND.Models.beam(mesh,[1.29,.24,.27],[1.41,1.67,.43],.047,metal);
    for(let i=0;i<4;i++)mesh.round(1.31,.30+i*.12,.31,.112,.052,.065,metal,-1,8);
    mesh.at(.91,0,-1.74,0,()=>ND.Models.streetMarker(mesh,'ICE SHACK GPS'));
    mesh.box(-.77,.05,-1.83,1.54,.13,.51,wood,M.cedar);
    return mesh;
  }

  function snowbank() {
    const mesh = new Mesh();
    const snow = color('#ecf1ed');
    mesh.ellipsoid(0,.1,0,1.78,.48,1.15,snow,-1,10,4);
    mesh.ellipsoid(1.11,.05,.38,.86,.30,.73,snow,-1,8,4);
    mesh.ellipsoid(0,.027,.03,1.80,.19,1.16,color('#a5b5b6'),-1,12,4);
    for(let j=0;j<5;j++) mesh.ellipsoid(-.78+j*.39,.35,.16,.34,.15,.47,color(j%2?'#d4e0df':'#e6e9df'),-1,9,4);
    return mesh;
  }

  function starLights() {
    const mesh = new Mesh();
    for (const side of [-1,1]) {
      mesh.box(side*1.04-.035,.61,-1.98,.07,.085,3.96,gold,M.lamp);
      mesh.box(side*.74-.05,1.77,-.72,.10,.06,2,gold,M.lamp);
    }
    mesh.box(-.84,.63,-2.33,1.68,.08,.09,gold,M.lamp);
    mesh.box(-.84,.63,2.26,1.68,.08,.09,gold,M.lamp);
    return mesh;
  }

  function lanePoint(segment, meters, offset) {
    const {a,dx,dz,heading,length} = segment;
    return {
      x:a.x+dx*meters/length+Math.cos(heading)*offset,
      z:a.z+dz*meters/length+Math.sin(heading)*offset,
      yaw:heading,
    };
  }

  class Arcade {
    constructor(world) {
      this.world = world;
      const renderer = world.renderer;
      const approval=renderer.upload(documentPickup('approval')),septic=renderer.upload(documentPickup('septic'));
      const folder=new Mesh();
      folder.box(-.18,0,-.12,.36,.025,.24,gold);
      folder.box(-.16,.026,-.11,.30,.008,.20,cream);
      folder.box(-.18,.033,-.12,.36,.011,.24,color('#ba9159'));folder.box(.036,.034,-.158,.094,.013,.043,gold);
      this.meshes = { folder:renderer.upload(folder),
        coffee:renderer.upload(coffeeCup()), approval, septic,
        coin:renderer.upload(coin()),
        star:renderer.upload(token(new Mesh(),outline(10,.75,.36),.13,gold,color('#b67328'),M.lamp)),
        snow:renderer.upload(snowbank()),
        shack:renderer.upload(fishingShack()),
      };
      const corners=new Mesh();
      for(const side of [-1,1])for(const end of [-1,1]){
        const x=side*.182,z=end*.124;
        ND.Models.beam(corners,[x,.047,z],[x-side*.095,.047,z],.011,cream,M.lamp);
        ND.Models.beam(corners,[x,.047,z],[x,.047,z-end*.055],.011,cream,M.lamp);
      }
      this.folderOutline=renderer.upload(corners);
      this.lights = renderer.upload(starLights());
      const shade=new Mesh();shade.ellipsoid(0,0,0,.36,.007,.26,color('#4f5551'),ND.SURFACE.shade,12,3);
      this.pickupShade=renderer.upload(shade);
      const edge=new Mesh();
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,b=(i+.87)*Math.PI/12;
        const p=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r,-.078];
        edge.quad(p(a,.408),p(b,.408),p(b,.431),p(a,.431),color('#ffe3a0'),M.lamp);
      }
      this.lastRim=renderer.upload(edge);
      this.paperCorners=[0,.018,.037].map(rise=>{
        const tip=new Mesh();tip.triangle([.111,.041,.14],[.22,.041,.065],[.22,.042+rise,.14],cream);return renderer.upload(tip);
      });
      const office = world.features.office;
      const shack = { ...toWorld(office,-6.7,-8.9),yaw:office.yaw+Math.PI/2 };
      for(const x of [-1.2,1.2])world.obstacle(shack,x,0,.13,2.66);
      world.obstacle(shack,0,1.23,2.42,.14);
      for(const x of [-.95,.95])world.obstacle(shack,x,-1.27,.58,.17);
      this.shackDoor = toWorld(shack,0,-1.92);
      const disk=toWorld(shack,0,-1.75);this.shackCoin={...disk,id:'ice-shack-disc',kind:'coin',y:world.height(disk.x,disk.z)+.13};
      this.shack = { ...shack,y:world.height(shack.x,shack.z),kind:'shack' };
      this.rooms = [['ramble','approval'],['cabin','septic']].map(([site,kind]) => {
        const lot = world.features[site];
        return { ...toWorld(lot,lot.w/2-2.38,-1.11),id:site+'-'+kind,site,kind,y:lot.y+.84,yaw:lot.yaw };
      });
      this.road = [];
      const pumpPoint=toWorld(office,office.w/2+5.7,-office.d/2-4.2);
      this.pump={...pumpPoint,y:world.height(pumpPoint.x,pumpPoint.z),yaw:office.yaw,id:'office-fuel',kind:'pump',label:'North Desk fuel station',town:'Grand Rapids'};
      const pump=new Mesh();pump.box(-.45,0,-.28,.9,.91,.56,teal);pump.box(-.42,.90,-.24,.84,.63,.48,cream);pump.box(-.31,1.12,-.252,.62,.26,.02,teal);pump.box(.43,.54,-.05,.11,.6,.11,color('#353831'));this.meshes.pump=renderer.upload(pump);
      const washPoint=toWorld(office,office.w/2+8.2,-office.d/2-7.3);
      this.wash={...washPoint,y:world.height(washPoint.x,washPoint.z),yaw:office.yaw,id:'rapids-wash',kind:'wash',label:'Grand Rapids car wash',town:'Grand Rapids'};
      const wash=new Mesh();for(const x of [-1.8,1.65])wash.box(x,0,-.2,.15,2.85,.4,teal);wash.box(-1.8,2.75,-.22,3.6,.32,.44,cream);
      for(let i=0;i<8;i++)wash.box(-1.55+i*.42,2.1,-.16,.15,.7,.24,i%2?teal:mint);
      this.meshes.wash=renderer.upload(wash);this.stops = {[this.pump.id]:this.pump,[this.wash.id]:this.wash};
      for (const road of roads) {
        const last = Math.max(road.coinStart+50,...road.extras.map(([,meters]) => meters));
        const hit = world.geo.nearest(...road.anchor,10, (s) => s.name===road.name && s.length>last+5);
        if (!hit) continue;
        const { segment } = hit;
        this.stops[road.id] = {
          ...lanePoint(segment,3,segment.width/2+.15), id:road.id,label:road.label,town:road.town,
        };
        const extras = road.extras.map(([kind,meters]) => [kind,meters,kind]);
        const coins = Array.from({length:6}, (_,i) => ['coin',road.coinStart+i*10,'coin-'+i]);
        for (const [kind,meters,key] of [...extras,...coins]) {
          const p = lanePoint(segment,meters,segment.width/4);
          const hover = { coin:1.24, coffee:1.64, star:1.62, snow:.06 }[kind];
          const ground=world.height(p.x,p.z);
          this.road.push({...p,kind,id:road.id+'-'+key,y:ground+hover,ground,finalCoin:key==='coin-5'});
        }
      }
      this.drift = this.road.find((item) => item.kind==='snow');
      this.courseEntrance={...toWorld(shack,0,-3)};
      this.stops['snow-course']={...toWorld(shack,0,-3),yaw:shack.yaw,id:'snow-course',town:'Grand Rapids',label:'Ice shack snow driving course'};
      const building=toWorld(office,-office.w*.5-9,-office.d*.5-4);
      const hall={...building,id:'north-arcade',label:'Northland Arcade',town:'Grand Rapids',kind:'arcadeHall',yaw:office.yaw,y:world.height(building.x,building.z)};
      const wall=new Mesh();wall.box(-2.55,0,-1.82,5.1,2.74,3.64,color('#436159'));wall.box(-.76,0,-1.846,1.52,2.0,.04,teal);wall.box(-2.6,2.68,-1.9,5.2,.2,3.8,cream);
      wall.at(0,.65,-1.99,0,()=>ND.Models.streetMarker(wall,'ARCADE'));
      for(const side of [-1,1])wall.box(side*.90,.04,-1.90,.07,2.15,.06,mint,M.lamp);
      wall.at(-2.8,1.7,-2.5,0,()=>ND.Models.streetMarker(wall,'ARCADE'));
      this.meshes.arcadeHall=renderer.upload(wall);this.hall=hall;this.hallDoor=toWorld(hall,0,-2.2);
      this.stops[hall.id]={...this.hallDoor,yaw:hall.yaw,id:hall.id,label:hall.label,town:hall.town};
      for(const x of [-2.5,2.5])world.obstacle(hall,x,0,.1,3.6);
      const hibbing=world.townStops.Hibbing,west=world.townStops.Nashwauk;
      if(hibbing && west){
        const samples=[];
        for(let step=1;step<=8;step++){
          const t=step/12, x=hibbing.x*(1-t)+west.x*t, z=hibbing.z*(1-t)+west.z*t;
          const near=world.geo.nearest(x,z,1200);
          if(!near)continue;
          const p=lanePoint(near.segment,near.segment.length*.5,near.segment.width/2+2.3);
          if(world.allowed(p.x,p.z,.35,false))samples.push({...p,height:world.height(p.x,p.z)});
        }
        const best=samples.sort((a,b)=>b.height-a.height)[0];
        if(best)this.stops['hibbing-overlook']={...best,id:'hibbing-overlook',label:'Iron Range scenic overlook',town:'Hibbing'};
      }
      this.items = [hall,this.wash,this.pump,this.shack,this.shackCoin,...this.rooms,...this.road];
    }

    furnishOffice(owned,desk) {
      const mesh=new Mesh(),oak=color('#99734f'),brass=color('#c6a96b');
      const at=(x,y,z,fn)=>mesh.at(x,y,z,0,fn), back=desk.d/2-.55, left=-desk.w/2+.48;
      if(owned.includes('espresso'))at(left+.18,0,back-.9,()=>{
        mesh.box(-.35,.05,-.26,.7,.73,.52,oak,M.oak);mesh.box(-.21,.78,-.18,.42,.53,.34,teal);
        mesh.box(-.14,.92,-.20,.28,.18,.04,brass);mesh.round(0,.79,-.21,.07,.08,.12,cream,-1,9);
      });
      if(owned.includes('gallery'))at(0,1.74,-desk.d/2+.12,()=>mesh.box(-1.5,-.025,0,3,.05,.11,oak,M.oak));
      if(owned.includes('outdoor-sign'))at(desk.w/2+1,.1,-desk.d/2-3,()=>ND.Models.streetMarker(mesh,'NORTH DESK'));
      if(owned.includes('meeting-room'))at(4.8,0,back-.7,()=>{
        mesh.box(-.95,.72,-.46,1.9,.09,.92,oak,M.oak);
        for(const x of [-.78,.69])mesh.box(x,0,-.33,.10,.72,.66,teal);
        for(const x of [-.52,.52])for(const z of [-.77,.77]){mesh.box(x-.19,.39,z-.17,.38,.08,.34,teal);mesh.box(x-.13,0,z-.12,.26,.39,.24,oak);}
      });
      if(owned.includes('shelf'))at(left,0,1.1,()=>{
        for(let i=0;i<4;i++){mesh.box(-.16,.1+i*.38,-.56,.32,.045,1.12,oak);for(let k=0;k<5;k++)mesh.box(-.13,.15+i*.38,-.45+k*.15,.22,.24,.10,k%2?teal:brass);}
      });
      if(owned.includes('desk-lamp'))at(desk.w/2-1.25,0,-desk.d/2+1.2,()=>{
        mesh.round(.43,.07,-.12,.16,.13,.04,brass);mesh.round(.43,.1,-.12,.025,.025,1.05,brass);mesh.round(.43,1.14,-.12,.19,.10,.2,cream,M.lamp);
      });
      if(owned.includes('fern'))at(left+.1,0,-2,()=>{
        mesh.round(0,0,0,.19,.24,.37,teal);for(let i=0;i<8;i++){const theta=i*Math.PI/4;mesh.ellipsoid(.15*Math.cos(theta),.63,.15*Math.sin(theta),.15,.27,.10,color('#51734e'),-1,8,3);}
      });
      if(owned.includes('wall-clock'))at(-2.45,2.16,back+.39,()=>{
        mesh.ellipsoid(0,0,0,.22,.22,.035,brass);mesh.box(-.008,0,-.04,.016,.15,.012,teal);mesh.box(-.12,-.006,-.04,.12,.014,.012,teal);
      });
      if(owned.includes('runner'))at(0,.014,-desk.d/2+1.4,()=>{
        mesh.box(-.60,0,-.85,1.2,.015,1.7,teal);for(let i=0;i<4;i++)mesh.box(-.53,.017,-.7+i*.42,1.06,.003,.05,cream);
      });
      return mesh;
    }

    featuredRoute(career) {
      const choices = roads.filter(road => this.stops[road.id]);
      return choices.length ? choices[career.day.index % choices.length] : null;
    }

    pickupId(item, career) {
      const route = this.featuredRoute(career);
      if (item.kind !== 'coin' || !route || !item.id.startsWith(route.id + '-')) return item.id;
      return 'daily/' + career.day.index + '/' + item.id;
    }

    roomAt(player, career) {
      return this.rooms.find((item) => this.available(item,career) &&
        Math.hypot(player.x-item.x,player.z-item.z)<1.5);
    }

    roadAt(car, career) {
      return this.road.find((item) => Math.hypot(car.x-item.x,car.z-item.z)<2.55 && this.available(item,career));
    }

    available(item, career) {
      if (item.kind==='septic' && ['title','sign','closed'].includes(career.state.files.cabin.stage)) return false;
      return !career.hasPrize(this.pickupId(item,career)) && (!item.site || this.world.unlocked.has(item.site));
    }

    snowAhead(car, career) {
      const drift = this.drift;
      if (!drift || career.hasPrize(drift.id) || career.state.arcade.star>0) return false;
      const [x,z] = ND.local(car,drift.x,drift.z);
      return Math.abs(x)<5 && z<0 && z>-39;
    }

    draw(camera, career, car, seconds, carView) {
      for(const scene of this.fieldScenes||[]){
        if(Math.hypot(camera.eye[0]-scene.x,camera.eye[2]-scene.z)>48)continue;
        if(scene.kind==='festival' && ND.marketSeason(career.day.index)!=='winter' || scene.kind==='booth' && career.day.index%7!==5)continue;
        let z=scene.z,yaw=0;
        if(scene.kind==='float'){
          const date=new Date(Date.UTC(2026,10,23+career.day.index));
          if(date.getUTCMonth()!==6 || date.getUTCDate()!==4 || scene.theme!==(career.day.floatTheme||'pine bough'))continue;
          if(career.day.floatRidden)z+=Math.sin(seconds*.12)*3.3;
        }else if(scene.kind==='bird')yaw=Math.sin(seconds*.27+scene.x)*.14;
        this.world.renderer.draw(scene.mesh,scene.x,this.world.height(scene.x,z),z,yaw);
      }
      const renderer = this.world.renderer;
      const sparkle=this.sparkle;
      if(sparkle && seconds-sparkle.at<.65 && !matchMedia('(prefers-reduced-motion: reduce)').matches){
        const t=seconds-sparkle.at;
        for(let i=0;i<5;i++){const theta=i*Math.PI*.4;renderer.draw(this.meshes.coin,sparkle.x+Math.sin(theta)*t,this.world.height(sparkle.x,sparkle.z)+.5+1.8*t,sparkle.z+Math.cos(theta)*t,theta+seconds*4);}
      }
      const desk=this.world.features.office;
      if(Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<15){
        const ledger=career.state.ledger;
        this.photoFrames??=new Map();
        if(this.galleryLedger!==ledger || this.galleryLength!==ledger.length){
          this.galleryLedger=ledger;this.galleryLength=ledger.length;
          this.galleryPhotos=ledger.filter(l=>l.kind==='scenic-photo' && l.palette?.length===240).slice(-(career.owns('gallery-2')?21:career.owns('gallery')?12:6));
          for(const [photo,art] of this.photoFrames)if(!this.galleryPhotos.includes(photo)){renderer.release(art);this.photoFrames.delete(photo);}
        }
        for(const [index,photo] of this.galleryPhotos.entries()){
          let art=this.photoFrames.get(photo);
          if(!art){
            const mesh=new Mesh();mesh.box(-.44,-.27,0,.88,.54,.06,teal);
            for(let i=0;i<240;i++){
              const rgb=photo.palette[i],tone=color('#'+rgb.toString(16).padStart(6,'0'));
              const x=-.4+i%20*.04,y=.24-(1+Math.floor(i/20))*.04;
              mesh.quad([x,y,.065],[x+.0405,y,.065],[x+.0405,y+.0405,.065],[x,y+.0405,.065],tone);
            }
            art=renderer.upload(mesh);this.photoFrames.set(photo,art);
          }
          const column=index%7,row=Math.floor(index/7)%3;
          const at=toWorld(desk,-desk.w/2+1.1+column,-desk.d/2+.15);
          renderer.draw(art,at.x,desk.y+1.03+row*.6,at.z,desk.yaw);
        }
      }
      if(career.rankIndex>0 && Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<15){
        if(!this.certificate){
          const cert=new Mesh();cert.box(-.30,-.22,0,.60,.44,.04,gold);cert.box(-.268,-.186,.041,.536,.372,.006,cream);
          for(let i=0;i<3;i++)cert.box(-.17,.082-.045*i,.048,.34,.011,.004,teal);
          cert.ellipsoid(.12,-.092,.05,.039,.039,.008,gold,-1,8,3);this.certificate=renderer.upload(cert);
        }
        for(let i=1;i<=career.rankIndex;i++){const pos=toWorld(desk,desk.w/2-2.0-i*.69,-desk.d/2+.15);renderer.draw(this.certificate,pos.x,desk.y+2.25,pos.z,desk.yaw);}
      }
      if(Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<28){
        if(this.decorLedger!==career.state.ledger || this.decorCount!==career.state.ledger.length){
          const owned=career.officeShop.filter(item=>career.owns(item.id)).map(item=>item.id).join(',');
          if(owned!==this.decorKey){
            if(this.officeDecor)renderer.release(this.officeDecor);this.officeDecor=null;this.decorKey=owned;
            if(owned)this.officeDecor=renderer.upload(this.furnishOffice(owned.split(','),desk));
          }
          this.decorLedger=career.state.ledger;this.decorCount=career.state.ledger.length;
        }
        if(this.officeDecor)renderer.draw(this.officeDecor,desk.x,desk.y,desk.z,desk.yaw);
      }
      if(career.owns('office-desk') && Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<24){
        if(!this.clientDesk){const mesh=new Mesh();
          mesh.box(-.72,.76,-.33,1.44,.08,.66,color('#a07752'),M.oak);
          for(const x of [-.64,.53])mesh.box(x,.05,-.27,.12,.72,.52,teal);
          mesh.box(-.43,.845,-.04,.38,.011,.23,cream);this.clientDesk=renderer.upload(mesh);}
        const p=toWorld(desk,desk.w/2-1.25,-desk.d/2+1.2);renderer.draw(this.clientDesk,p.x,desk.y,p.z,desk.yaw);
      }
      if(career.owns('arcade-plant') && Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<24){
        if(!this.prizePlant){const plant=new Mesh();plant.round(0,0,0,.16,.21,.36,teal);for(const side of [-1,1])plant.ellipsoid(side*.12,.53,0,.16,.22,.09,mint,-1,8,4);this.prizePlant=renderer.upload(plant);}
        const pot=toWorld(desk,-2,-1.2);renderer.draw(this.prizePlant,pot.x,desk.y+.19,pot.z,desk.yaw);
      }
      if(career.record.stage==='lead' && Math.hypot(camera.eye[0]-desk.x,camera.eye[2]-desk.z)<16){
        const file=toWorld(desk,3.53,-2.12);renderer.draw(this.meshes.folder,file.x,desk.y+.994,file.z,desk.yaw+.18);
        if(Math.hypot(camera.eye[0]-file.x,camera.eye[2]-file.z)<6.1)renderer.draw(this.folderOutline,file.x,desk.y+.994,file.z,desk.yaw+.18);
      }
      for (const item of this.items) {
        const fixed = item.site || item.kind==='arcadeHall' || item.kind==='pump' || item.kind==='wash' || item.kind==='shack' || item.kind==='snow';
        if (Math.hypot(item.x-camera.eye[0],item.z-camera.eye[2]) > 95 ||
            !visibleFrom(camera,item.x,item.z,fixed?2.3:1.1) ||
            (item.id && !this.available(item,career))) continue;
        const spin = item.kind==='coin' ? 3.7 : 1.35;
        const near=Math.hypot(item.x-camera.eye[0],item.z-camera.eye[2])<45;
        const animated=near && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const bob=fixed||!animated?0:Math.sin(seconds*2.5+item.x*.12)*.085;
        const yaw=fixed?(item.yaw||0):item.kind==='coffee' || !animated?item.yaw||0:seconds*spin+item.z*.13;
        if(Number.isFinite(item.ground) && item.kind!=='snow')renderer.draw(this.pickupShade,item.x,item.ground+.029,item.z,item.yaw);
        renderer.draw(this.meshes[item.kind],item.x,item.y+bob,item.z,yaw);
        if(item.finalCoin)renderer.draw(this.lastRim,item.x,item.y+bob,item.z,yaw);
        if(item.site && near){const phase=animated?Math.round(1+Math.sin(seconds*2.3+item.x)):0;renderer.draw(this.paperCorners[phase],item.x,item.y,item.z,yaw);}
      }
      if (!carView && career.state.arcade.star>0 &&
          Math.hypot(car.x-camera.eye[0],car.z-camera.eye[2])<100 && visibleFrom(camera,car.x,car.z,3)) {
        renderer.draw(this.lights,car.x,this.world.height(car.x,car.z)+.13,car.z,car.yaw);
      }
    }
  }

  const pickupArt={coffee:['☕','Coffee'],approval:['✉','Pre-approval'],septic:['▧','Septic drawing'],
    coin:['◉','Commission coin'],star:['★','Top Producer Star'],snow:['❄','Snowbank']};
  Object.assign(ND,{ Arcade, arcadeDestinations:destinations, shortcutMinutes,pickupArt });
})();
