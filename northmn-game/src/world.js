'use strict';

(() => {
  const ND = globalThis.ND;
  const { Mesh, Models, color, SURFACE: M, clamp, Grid, rng, angle } = ND;
  const CHUNK = 192;
  const BACKDROP = 768;
  const MILES = 1 / 1609.344;
  const stone = color('#d4d0bc');
  const white = color('#e1ddca');
  const yellow = color('#d3b75c');
  const shades = [[.83,.86,.79], [.89,.91,.83], [.86,.90,.78], [.84,.88,.81]];

  const sites = [
    { id:'office', name:'Pemberton North Desk', town:'Grand Rapids', type:'office',
      anchor:[0,0], street:'S Pokegama Ave', side:1, w:15.6, d:10.1, setback:7.8 },
    { id:'ramble', name:'The SW Third rambler', town:'Grand Rapids', type:'home',
      anchor:[-401,346], street:'SW 3rd Ave', side:-1, w:9.3, d:8.1, setback:7 },
    { id:'cabin', name:'White Spruce cabin', town:'Coleraine', type:'cabin',
      anchor:[7507,-4944], street:'White Spruce Ln', side:-1, w:9.9, d:9.2, setback:9 },
    { id:'range', name:'The West Howard fixer', town:'Hibbing', type:'home',
      anchor:[44428,-22461], street:'Howard St', side:-1, w:10.8, d:8.6, setback:8 },
    { id:'hoyt', name:'The Kennedy Drive listing', town:'Hoyt Lakes', type:'home',
      anchor:[104498,-32587], street:'Kennedy Memorial', side:-1, w:10.2, d:8.3, setback:8 },
    { id:'duluth', name:'The Hillside brick home', town:'Duluth', type:'brick',
      anchor:[106797,48179], street:'W 13th St', side:1, w:9.2, d:9.2, setback:6.2 },
  ];

  const toWorld = (lot, x, z) => ({
    x: lot.x + x * Math.cos(lot.yaw) - z * Math.sin(lot.yaw),
    z: lot.z + x * Math.sin(lot.yaw) + z * Math.cos(lot.yaw),
  });

  function local(lot, x, z) {
    const dx = x - lot.x;
    const dz = z - lot.z;
    return [dx * Math.cos(lot.yaw) + dz * Math.sin(lot.yaw), -dx * Math.sin(lot.yaw) + dz * Math.cos(lot.yaw)];
  }

  function contains(b, x, z, radius) {
    const dx=x-b.x,dz=z-b.z,hw=b.w/2+radius,hd=b.d/2+radius;
    if(!b.yaw)return Math.abs(dx)<hw && Math.abs(dz)<hd;
    const c=b.axisCos??Math.cos(b.yaw),s=b.axisSin??Math.sin(b.yaw);
    return Math.abs(dx*c+dz*s)<hw && Math.abs(dz*c-dx*s)<hd;
  }

  function regionView(x, z) {
    return { x, z, x0: Math.floor(x / CHUNK), z0: Math.floor(z / CHUNK) };
  }

  function inTile(x, z, x0, z0, size) {
    return x >= x0 && x < x0 + size && z >= z0 && z < z0 + size;
  }

  function visibleFrom(camera,x,z,radius) {
    const dx = x-camera.eye[0];
    const dz = z-camera.eye[2];
    const depth = dx*camera.forward[0]+dz*camera.forward[2];
    const side = dx*camera.right[0]+dz*camera.right[2];
    const halfWidth = camera.aspect/camera.zoom;
    return depth >= -radius &&
      Math.abs(side) <= Math.max(0,depth)*halfWidth+radius*(1+halfWidth);
  }

  function clip(ax, az, bx, bz, minX, minZ, maxX, maxZ) {
    const dx = bx - ax;
    const dz = bz - az;
    let lo = 0;
    let hi = 1;
    for (const [p, q] of [[-dx,ax-minX],[dx,maxX-ax],[-dz,az-minZ],[dz,maxZ-az]]) {
      if (!p) {
        if (q < 0) return null;
        continue;
      }
      const t = q / p;
      if (p < 0) lo = Math.max(lo, t);
      else hi = Math.min(hi, t);
      if (lo >= hi) return null;
    }
    return [lo, hi];
  }

  function clipWater(points,x,z,size) {
    let polygon = points;
    for (const [axis,limit,sign] of [[0,x,1],[1,z,1],[0,x+size,-1],[1,z+size,-1]]) {
      if (!polygon.length) break;
      const previous = polygon;
      polygon = [];
      for (let i = 0; i < previous.length; i++) {
        const a = previous[(i+previous.length-1)%previous.length];
        const b = previous[i];
        const from = (a[axis]-limit)*sign >= 0;
        const to = (b[axis]-limit)*sign >= 0;
        if (from !== to) {
          const t = (limit-a[axis])/(b[axis]-a[axis]);
          polygon.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
        }
        if (to) polygon.push(b);
      }
    }
    return polygon;
  }

  function cutFoundation(polygon, lot) {
    const cos = Math.cos(lot.yaw);
    const sin = Math.sin(lot.yaw);
    const w = lot.w/2-.06;
    const d = lot.d/2-.06;
    const corners = [];
    for (const [nx,nz,limit] of [[cos,sin,w],[-cos,-sin,w],[-sin,cos,d],[sin,-cos,d]]) {
      if (!polygon.length) break;
      const inside = [];
      const outside = [];
      const distance = (p) => (p[0]-lot.x)*nx+(p[2]-lot.z)*nz-limit;
      for (let i=0;i<polygon.length;i++) {
        const a = polygon[(i+polygon.length-1)%polygon.length];
        const b = polygon[i];
        const from = distance(a);
        const to = distance(b);
        if ((from>0)!==(to>0)) {
          const t = from/(from-to);
          const edge = a.map((v,j) => v+(b[j]-v)*t);
          inside.push(edge);
          outside.push(edge);
        }
        (to>0 ? outside : inside).push(b);
      }
      if (outside.length>2) corners.push(outside);
      polygon = inside;
    }
    return corners;
  }

  function softShadow(mesh, x, z, rx, rz, height) {
    const p = [x, height(x, z), z];
    for (let i = 0; i < 11; i++) {
      const point = (j) => {
        const a = j / 11 * Math.PI * 2;
        const px = x + Math.cos(a) * rx;
        const pz = z + Math.sin(a) * rz;
        return [px, height(px,pz), pz];
      };
      mesh.triangle(p, point(i + 1), point(i), [.12,.16,.13], M.shade);
    }
  }

  class World {
    constructor(geo, renderer) {
      this.geo = geo;
      this.renderer = renderer;
      this.tiles = new Map();
      this.backdrops = new Map();
      this.obstacles = new Grid(8);
      this.paving = new Grid(CHUNK);
      this.features = Object.fromEntries(sites.map((site) => [site.id, this.makeSite(site)]));
      this.propertyIndex=new Grid(CHUNK);
      for(const lot of Object.values(this.features)){
        const reach=Math.hypot(lot.w,lot.d)/2+4;this.propertyIndex.add(lot,lot.x-reach,lot.z-reach,lot.x+reach,lot.z+reach);
      }
      this.unlocked = new Set();
      this.doors = Object.values(this.features).filter((site) => site.type !== 'office').map((site) => ({
        site, pivot:toWorld(site,1.06,-site.d/2+.035), openSince:null, mesh:renderer.upload(Models.lockedDoor(site)),
      }));
      this.sold = new Set();
      this.soldSigns = Object.values(this.features).filter((site) => site.type !== 'office').map((site) => {
        const depth = -site.d/2-Math.max(2.6,Math.min(4.4,site.setback-2.2));
        const side = site.parking && local(site,site.parking.x,site.parking.z)[0]>0 ? -1 : 1;
        const at = toWorld(site,side*site.w*.34,depth);
        const mesh = new Mesh();
        mesh.at(at.x,this.grade(at.x,at.z),at.z,site.yaw,() => Models.yardSign(mesh));
        return { site, mesh:renderer.upload(mesh) };
      });
      const homes=Object.values(this.features);
      for(const site of homes)this.registerBuilding(site);
      this.fixedMeshes=this.makeFeatures([this.features.office]);
      this.waitingHomes=new Set(homes.filter(site=>site!==this.features.office));
      requestAnimationFrame(()=>this.streamHomesWhenIdle());
      this.marketMeshes=new Set();
      for(const home of ND.marketHomes){
        const town=geo.towns.find(place=>place.name===home.town);
        const anchor=geo.nearest(town.x+home.dx,town.z+home.dz,5000,s=>s.a.component===geo.network && s.name);
        if(!anchor)throw new Error('No connected road for '+home.name);
        const base=sites.find(s=>s.id===home.baseId);
        this.features[home.id]=this.makeSite({...base,...home,anchor:[anchor.x,anchor.z],street:anchor.segment.name});
        const parcel=this.features[home.id],radius=Math.hypot(parcel.w,parcel.d)/2+4;
        this.propertyIndex.add(parcel,parcel.x-radius,parcel.z-radius,parcel.x+radius,parcel.z+radius);
        (ND.marketArea||={})[home.id]=ND.areaProfile(parcel);
        ND.listingPhotos[home.id]=ND.listingPhotos[home.baseId];
      }
      this.landings=this.makeLandings();
      this.landmarks=this.makeLandmarks();
      this.people = this.makePeople();
      const officeSeat=this.features.office;this.deskChair={...toWorld(officeSeat,-3.62,-1.31),yaw:officeSeat.yaw,y:officeSeat.y,mesh:renderer.upload(Models.swivelChair())};
      for(const colleague of this.people){
        if(colleague.path || ['bethany','bridger','liz'].includes(colleague.id))continue;
        const home={x:colleague.x,z:colleague.z},spot=this.standingSpot({...home,x:home.x+1.35},this.people.filter(p=>p!==colleague),0,p=>this.clearPath(home,p,.25));
        if(spot && Math.hypot(spot.x-home.x,spot.z-home.z)>.6){colleague.path=[spot,home];colleague.leg=0;colleague.dwell=4+(colleague.name.length%6);}
      }
      const placed=[];
      for (const person of this.people) {
        if(person.id==='bethany'){
          Object.assign(person,{x:this.deskChair.x,z:this.deskChair.z,y:this.deskChair.y,seated:true,path:null,yaw:this.deskChair.yaw});placed.push(person);continue;
        }
        const spot=this.standingSpot(person,placed);
        if (spot) Object.assign(person,spot,{y:this.height(spot.x,spot.z)});
        if (!person.path && person.id!=='bridger') {
          const end=this.standingSpot(person,placed,1.1,p=>this.clearPath(person,p,.26));
          if(end){person.path=[end,{x:person.x,z:person.z}];person.leg=0;person.dwell=4+placed.length%6;person.steps=0;}
        }
        placed.push(person);
      }
      this.bridger = this.people.find((person) => person.id==='bridger');
      this.bridgerDesk = {x:this.bridger.x,z:this.bridger.z,yaw:this.bridger.yaw};
      this.townStops = Object.fromEntries(geo.towns.map((town) => [town.name, this.makeStop(town)]));
      const stop=this.townStops.Nashwauk;
      const partner=toWorld(stop,4.8,0);
      this.partnerDesk={...partner,yaw:stop.yaw,y:this.geo.height(partner.x,partner.z)+.08,w:5.2,d:4};
      const kiosk=new Mesh(),timber=color('#a78567');
      kiosk.floor(-2.6,.04,-2,5.2,4,color('#cebea3'),M.boards);
      kiosk.box(-2.6,0,1.9,5.2,2.8,.12,timber,M.cedar);
      for (const x of [-2.54,2.42]) kiosk.box(x,0,-1.96,.12,2.8,3.9,timber,M.cedar);
      kiosk.box(-2.72,2.8,-2.12,5.44,.16,4.24,color('#4a5754'),M.shingles);
      kiosk.box(-1.18,0,.7,2.36,.91,.72,timber,M.oak);
      kiosk.box(-.48,.92,1.06,.7,.42,.06,color('#334950'));
      this.partnerMesh=renderer.upload(kiosk);
      this.referralBoard=this.makeReferralBoard();
      this.actorMeshes = new Map();
      this.actorMeshBytes = 0;
      this.actorMeshLimit = (renderer.software ? 40 : 80) * 1024 * 1024;
      this.suv = renderer.upload(Models.suv(color('#536c5d')));
      this.cockpit = renderer.upload(Models.cockpit());
      this.dashDigits=Array.from({length:10},(_,i)=>renderer.upload(Models.dashboardDigit(i)));
      this.trafficModels = ['#838989','#794b3f','#b9b2a0','#3b4958','#6e705a'].map((paint) =>
        renderer.upload(Models.suv(color(paint), true)));
      this.residentialParking=Object.values(this.features).filter(l=>l.id!=='office').map((lot,i)=>{
        const pt=toWorld(lot,-lot.w/2-2.3,1.2);
        return {...pt,yaw:lot.yaw,model:i%this.trafficModels.length};
      });
      this.residents=Object.values(this.features).filter(l=>l.id!=='office').map((lot,i)=>({
        ...ND.agents[['parker','kaila','matt','adam','tania'][i%5]],id:'neighbor-'+i,name:lot.id==='range'?'Ellis Kivi':['Robin','Alex','Drew','Jo','Lou'][i%5]+' '+['Fox','Bell','Meyer','Shaw','Pike','Reed','Hale','Dahl','Kline'][Math.floor(i/5)%9],short:'neighbor',
        lot,yaw:lot.yaw,walking:true,steps:0
      }));
      this.truckMesh=renderer.upload(Models.loggingTruck());
      this.truckCab=renderer.upload(Models.loggingTruck('cab'));
      this.logTrailer=renderer.upload(Models.loggingTruck('trailer'));
      this.trailerWheels=Array.from({length:8},(_,i)=>renderer.upload(Models.trailerWheelMarks(i*Math.PI/12)));
      this.deerMesh=renderer.upload(Models.deer());
      this.deer=null;
      this.wildlifeTimer=6.5;
      this.traffic = [];
      this.trafficSeed = rng(591);
      this.recent = null;
    }

    makeLandmarks(){
      // Old Central School footprint and masonry: NPS National Register 77000746.
      // USGS 05211000 documents the mill's riverbank location.
      const records=[['school','Old Central School',-93.529079,47.236429,22.8,22.8],['mill','Blandin riverfront',-93.530848,47.231254,30,23],['bait','Tackle shop',-93.534193,47.236116,11.8,8.4]];
      const result=[];
      for(const [id,label,lon,lat,width,depth] of records){
        const x=(lon+93.528636528576)*75600,z=(47.22611037831-lat)*111200;
        const y=this.geo.height(x,z),site={id,label,x,z,y,w:width,d:depth,yaw:0},mesh=new Mesh();
        mesh.at(x,y,z,0,()=>{
          const brick=color('#ccb48b'),stone=color('#9e7764'),roof=color('#657074'),glass=color('#50676b');
          if(id==='school'){
            mesh.box(-11.4,-.72,-11.4,22.8,2.15,22.8,stone,M.granite);
            mesh.box(-11.3,1.43,-11.3,22.6,8.51,22.6,brick,M.brick);
            for(let j=0;j<4;j++)mesh.at(0,0,0,j*Math.PI/2,()=>{
              for(const h of [2.02,5.98])for(const offset of [-8.0,-5.47,-2.98,2.98,5.47,8.0]){
                mesh.box(offset-.70,h,-11.36,1.4,2.32,.08,glass,M.glass);
                mesh.box(offset-.85,h-.14,-11.48,1.7,.15,.23,stone);
                mesh.box(offset-.042,h,-11.415,.084,2.33,.055,brick);
              }
              mesh.box(-11.42,5.35,-11.43,22.84,.23,.19,stone);
              mesh.triangle([-11.65,9.94,-11.65],[11.65,9.94,-11.65],[0,16.55,0],roof,M.shingles);
              mesh.triangle([-3.1,9.85,-11.54],[3.1,9.85,-11.54],[0,12.89,-11.54],brick,M.brick);
              for(let k=0;k<12;k++){
                const p=(i,r)=>[Math.cos(i*Math.PI/12)*r,3.13+Math.sin(i*Math.PI/12)*r,-11.52];
                mesh.quad(p(k,1.16),p(k+1,1.16),p(k+1,1.56),p(k,1.56),stone);
              }
              mesh.box(-1.13,1.15,-11.39,2.26,1.99,.081,glass);
            });
            for(const s of [-1,1])mesh.box(s*6.1-.40,11.3,-1.5,.81,3.26,.97,stone,M.brick);
          }else if(id==='bait'){
            mesh.box(-5.9,-.20,-4.2,11.8,3.64,8.4,color('#799080'),M.boards);
            mesh.box(-6.04,3.42,-4.37,12.08,.16,8.74,color('#8e8d7f'),M.concrete);
            for(const offset of [-4.03,2.23])mesh.box(offset,.76,4.2,1.91,1.39,.055,glass,M.glass);
            mesh.box(-.59,.02,4.2,1.13,2.22,.069,stone,M.paint);
            mesh.box(-3.03,2.44,4.22,6.03,.69,.097,color('#d1bc92'));
            mesh.ellipsoid(0,2.79,4.35,.96,.211,.035,color('#4f6b60'),-1,12,4);
            mesh.triangle([-.89,2.79,4.378],[-1.39,3.03,4.378],[-1.39,2.55,4.378],color('#516f63'));
            mesh.ellipsoid(.64,2.85,4.383,.037,.037,.014,color('#e4dbb9'),-1,6,3);
          }else{
            mesh.box(-15,-.41,-11.5,30,8.37,23,color('#a28f78'),M.brick);
            mesh.box(-14.8,7.97,-11.25,29.60,.37,22.5,color('#747e78'),M.concrete);
            mesh.box(-12,8.25,-6,13.7,4.55,7.2,color('#b1afa0'),M.siding);
            for(const s of [-1,1]){
              mesh.round(s*5.2,8.15,3.6,.93,.67,13.42,color('#9b968a'),M.concrete,14);
              mesh.round(s*5.2,21.45,3.6,.75,.73,.30,color('#716c61'),-1,14);
            }
            for(let i=0;i<12;i++)mesh.box(-13.07+i*2.32,4.28,-11.56,1.63,1.93,.09,glass,M.glass);
          }
        });
        this.obstacle(site,0,0,width,depth);
        this.fixedMeshes.push({x,z,radius:34,mesh:this.renderer.upload(mesh)});
        result.push(site);
      }
      return result;
    }

    makeLandings() {
      // Minnesota DNR Public Water Access Sites, coordinates in WGS84.
      // https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/struc_water_access_sites/MapServer/0
      const stops={};
      for(const [id,label,lon,lat,gravel] of [
        ['tioga-lake','Tioga · Pokegama Lake',-93.61035475,47.22366948,false],
        ['tioga-pit','Tioga Mine Pit',-93.61236479,47.22348739,true]
      ]){
        const x=(lon+93.528636528576)*75600,z=(47.22611037831-lat)*111200;
        let shore=null,dist=Infinity;
        for(const body of this.geo.water.area(x-160,z-160,x+160,z+160)){
          if(!gravel && body.name!=='Pokegama Lk' || gravel && body.name==='Pokegama Lk')continue;
          for(const ring of body.rings)for(let j=0,k=ring.length-2;j<ring.length;k=j,j+=2){
            const ex=ring[j]-ring[k],ez=ring[j+1]-ring[k+1],len=Math.hypot(ex,ez);
            if(len<.01)continue;
            const t=Math.max(0,Math.min(1,((x-ring[k])*ex+(z-ring[k+1])*ez)/(len*len)));
            const bx=ring[k]+t*ex,bz=ring[k+1]+t*ez,d=Math.hypot(bx-x,bz-z);
            if(d>=dist || d>160)continue;
            const sign=this.geo.wet(bx-ez/len*2,bz+ex/len*2)===body?1:-1;
            dist=d;shore={x:bx,z:bz,dx:-ez/len*sign,dz:ex/len*sign,body};
          }
        }
        if(!shore)continue;
        const {dx,dz,body}=shore,mesh=new Mesh(),edge=(t,side)=>[shore.x+dx*t+dz*side,shore.z+dz*t-dx*side];
        const waterY=this.geo.waterHeight(body,shore.x,shore.z);
        for(let t=-12;t<5;t++){
          const at=(v,s)=>{const [px,pz]=edge(v,s);return [px,v<0?Math.max(this.geo.height(px,pz)+.065,waterY+.08-v*.095):waterY+.08-v*.18,pz];};
          mesh.quad(at(t,-2),at(t+1,-2),at(t+1,2),at(t,2),color(gravel?'#a79980':t%3?'#bcb7a4':'#a6a291'),gravel?M.gravel:M.concrete);
        }
        const [sx,sz]=edge(-9,3.3),sy=this.geo.height(sx,sz),yaw=Math.atan2(dx,-dz);
        mesh.at(sx,sy,sz,yaw,()=>{
          for(const post of [-.54,.54])mesh.box(post-.055,0,0,.11,1.8,.12,color('#766453'),M.cedar);
          mesh.box(-.71,.83,-.025,1.42,.85,.12,color('#615848'),M.cedar);
          mesh.box(-.59,.93,-.049,1.18,.63,.03,color('#a6b5a3'));
          for(let i=0;i<4;i++)Models.beam(mesh,[-.45+i*.22,1.07+(i%2)*.22,-.055],[-.23+i*.22,1.07+((i+1)%2)*.22,-.055],.022,color('#487a83'));
        });
        if(!gravel){
          const [cx,cz]=edge(2.15,3.2);
          this.launchDock={x:cx,z:cz,y:waterY+.33,yaw,w:1.37,d:7.68};
          mesh.at(cx,waterY,cz,yaw,()=>{
            mesh.box(-.664,.17,-3.84,1.328,.14,7.68,color('#9e927e'),M.boards);
            for(let k=0;k<24;k++)mesh.box(-.685,.306,-3.84+k*.32,1.37,.028,.310,color(k%4?'#bcb09a':'#aea28d'),M.boards);
            for(const t of [-3.45,-.19,3.13])for(const side of [-1,1]){
              const x=side*.60;mesh.round(x,-1.25,t,.077,.069,1.67,color('#63685f'),M.bark,8);
              if(t<0)for(const rad of [.18,.32]){
                for(let k=0;k<5;k++){const a=k*.42-.95,b=a+.40;
                  Models.beam(mesh,[x+side*Math.cos(a)*rad,.012,t+Math.sin(a)*rad],[x+side*Math.cos(b)*rad,.012,t+Math.sin(b)*rad],.011,color('#aabaac'));}
              }
            }
          });
        }
        this.fixedMeshes.push({x:shore.x,z:shore.z,radius:26,mesh:this.renderer.upload(mesh)});
        const [px,pz]=edge(-12,0);stops[id]={id,label,town:'Cohasset',x:px,z:pz,yaw};
      }
      return stops;
    }

    makeSite(site) {
      const { geo } = this;
      const match = (s) => s.name.includes(site.street);
      const road = geo.nearest(...site.anchor, 380, match) || geo.nearest(...site.anchor, 900);
      if (!road) throw new Error('Missing road near ' + site.name);
      const dist = road.segment.width / 2 + site.d / 2 + site.setback;
      const trySide = (side) => {
        const x = road.x + Math.cos(road.heading) * side * dist;
        const z = road.z + Math.sin(road.heading) * side * dist;
        const yaw = road.heading - side * Math.PI / 2;
        return { ...site, x, z, yaw, road, y: geo.height(x, z) + .11, side };
      };
      let lot = trySide(site.side);
      if (geo.wet(lot.x, lot.z) || geo.nearest(lot.x, lot.z, 9)) lot = trySide(-site.side);
      lot.partitionZ=site.partitionZ??(lot.id==='cabin'?1.65:lot.id==='range'?-.62:lot.id==='duluth'?1.10:.63);
      lot.hallX=site.hallX??(lot.id==='cabin'?-1.25:lot.id==='range'?1.34:0);
      const approach = toWorld(lot,0,-lot.d/2-1.6);
      const threshold = toWorld(lot,0,-lot.d/2+.42);
      lot.y = site.type==='office' ? geo.height(approach.x,approach.z)+.57 :
        Math.max(this.grade(approach.x,approach.z),this.grade(threshold.x,threshold.z))+.045;
      lot.entry = { ...approach, y: lot.y, yaw: lot.yaw + Math.PI, label: lot.name, id: lot.id,markerHeight:1.65 };
      lot.threshold = threshold;
      lot.houseNumber={office:'101',ramble:'318',cabin:'212',range:'407',hoyt:'116',duluth:'513'}[lot.id]||site.number;
      if (lot.type === 'office') {
        lot.porch = Models.officePorchLayout(lot.w,lot.d);
        lot.lobby = toWorld(lot,0,-lot.d/2+2.45);
        lot.deskApproach = toWorld(lot,3.69,-2.88);
        lot.desk = { ...toWorld(lot,3.41,-2.17),y:lot.y,label:'Liz’s desk',markerHeight:1.56 };
        lot.expenseFloat = toWorld(lot,-3.34,-1.36);
      }
      let park = toWorld(lot, site.w * .5 + 2.7, -site.d / 2 - 4.4);
      if (geo.nearest(park.x, park.z, 8)?.distance < 3.4 || geo.wet(park.x,park.z)) {
        park = toWorld(lot, -site.w * .5 - 2.7, -site.d / 2 - 3.7);
      }
      const facing=site.id==='office'?Math.atan2(road.x-park.x,park.z-road.z):road.heading;
      lot.parking = { ...park, yaw: facing, label: lot.name, id: lot.id };
      return lot;
    }

    makeStop(town) {
      const road = this.geo.nearest(town.x, town.z, 5000, (segment) => segment.a.component === this.geo.network);
      if (!road) return null;
      const right = road.segment.width / 2 + 2.0;
      for (const side of [1, -1, 0]) {
        const x = road.x + Math.cos(road.heading) * right * side;
        const z = road.z + Math.sin(road.heading) * right * side;
        if (!this.geo.wet(x, z)) return { ...town, x, z, yaw: road.heading, label: town.name };
      }
      return { ...town, x:road.x, z:road.z, yaw:road.heading, label:town.name };
    }

    makeReferralBoard() {
      const board=new Mesh(),office=this.features.office;
      board.at(office.x,office.y,office.z,office.yaw,()=>{
        board.box(2.66,.91,-2.18,.46,.30,.09,color('#a5894d'),M.oak);
        board.box(2.70,.96,-2.20,.38,.18,.025,color('#e6c961'),M.lamp);
        for (let i=0;i<3;i++) board.box(3.38+i*.035,.91+i*.028,-2.12,.31,.027,.24,color('#739b9a'));
        board.at(-office.w/2+.30,1.08,-.35,Math.PI/2,()=>{
          board.box(-.94,-.05,0,1.88,1.09,.049,color('#887358'),M.oak);
          board.box(-.87,.02,-.018,1.74,.95,.025,color('#b7c9af'));
          const towns=['Grand Rapids','Nashwauk','Hibbing','Tower','Duluth'].map(name=>this.townStops[name]);
          const xs=towns.map(t=>t.x),zs=towns.map(t=>t.z);
          const minX=Math.min(...xs),minZ=Math.min(...zs);
          const pins=towns.map(t=>[-.76+1.45*(t.x-minX)/(Math.max(...xs)-minX),
            .85-.73*(t.z-minZ)/(Math.max(...zs)-minZ),-.038]);
          for (let i=1;i<pins.length;i++) Models.beam(board,pins[i-1],pins[i],.009,color('#728575'));
          for (const [x,y,z] of pins) board.box(x-.022,y-.022,z-.012,.044,.044,.025,color('#a44e39'));
        });
      });
      return this.renderer.upload(board);
    }

    makePeople() {
      const desk = [[-3.7,-1.08],[2.7,-3.24],[-5.9,2.3],[-5.8,-2.6],[2.05,3.2],
        [-3.77,4.09],[4.19,-.75],[5.0,-2.72],[-1.52,-1.01],[5.9,-.54],[-2.92,.18],[-6.32,-3.67]];
      const walking = {
        liz:[[5.74,-.75],[5.74,-3.16],[5.74,-.75],[4.19,-.75]],
        scotty:[[-1.53,.34],[-.78,.26],[-.92,-1.72],[-1.52,-1.01]],
        gene:[[-7.31,-3.67],[-6.07,-3.67]],
      };
      let i = 0;
      return ND.roster.map((agent) => {
        const lot = this.features[agent.base];
        if (agent.base === 'rapids') {
          const [x,z] = desk[i++];
          const office=this.features.office;
          return { ...agent, ...toWorld(office,x,z),y:office.y,
            yaw:office.yaw+(z>0?0:-.30),town:'Grand Rapids',
            path:walking[agent.id]?.map(([x,z])=>toWorld(office,x,z)),leg:0,dwell:agent.id==='liz'?7:3.5,steps:0 };
        }
        if (lot) {
          const place = toWorld(lot, agent.id === 'matt' ? 4.2 : -2.65, -lot.d / 2 - 3.2);
          const frontAgent=['kaila','tania'].includes(agent.id);
          if(frontAgent)Object.assign(place,toWorld(lot,2.15,-lot.d/2-2.35));
          const end=toWorld(lot,frontAgent?3.05:agent.id==='matt'?2.1:-4.25,-lot.d/2-2.42);
          return { ...agent, ...place, y:this.height(place.x,place.z), yaw:lot.yaw, town:lot.town,
            path:[end,place],leg:0,steps:0,dwell:6 };
        }
        const townName = { nashwauk:'Nashwauk', tower:'Tower' }[agent.base];
        const town = this.geo.towns.find((town) => town.name === townName);
        const stop = this.makeStop(town) || town;
        return { ...agent,x:stop.x,z:stop.z,y:this.geo.height(stop.x,stop.z),yaw:stop.yaw || 0,town:townName };
      });
    }

    buildWaitingHome(site) {
      if(this.waitingHomes.delete(site))this.fixedMeshes.push(...this.makeFeatures([site],false));
    }

    streamHomesWhenIdle() {
      if(!this.waitingHomes.size)return;
      const load=()=>{
        const site=this.waitingHomes.values().next().value;
        if(site)this.buildWaitingHome(site);
        this.streamHomesWhenIdle();
      };
      if(window.requestIdleCallback)requestIdleCallback(load,{timeout:1500});
      else setTimeout(load,100);
    }

    prepareMarketBlocks(x,z){
      for(const site of this.waitingHomes)if(Math.hypot(x-site.x,z-site.z)<850)this.buildWaitingHome(site);
      for(const home of ND.marketHomes){
        const site=this.features[home.id];
        if(this.marketMeshes.has(site.id) || Math.hypot(x-site.x,z-site.z)>230)continue;
        this.registerBuilding(site);
        this.fixedMeshes.push(...this.makeFeatures([site],false));
        this.doors.push({site,pivot:toWorld(site,1.06,-site.d/2+.035),openSince:null,mesh:this.renderer.upload(Models.lockedDoor(site))});
        const mark=toWorld(site,-site.w*.35,-site.d/2-3),mesh=new Mesh();
        mesh.at(mark.x,this.grade(mark.x,mark.z),mark.z,site.yaw,()=>Models.yardSign(mesh));
        this.soldSigns.push({site,mesh:this.renderer.upload(mesh)});this.marketMeshes.add(site.id);
      }
    }

    registerBuilding(lot) {
      const nearDoor = lot.type === 'office' ? 1.62 : 2.12;
      const wallSize = (lot.w - nearDoor) / 2;
      for (const side of [-1, 1]) {
        this.obstacle(lot, side * (lot.w / 2 - .11), 0, .22, lot.d);
        this.obstacle(lot, side * (nearDoor / 2 + wallSize / 2), -lot.d / 2 + .09, wallSize, .21);
        const partition = lot.type === 'office' ? 4.6 : lot.w / 2 - 1.42-side*lot.hallX;
        this.obstacle(lot, side * (lot.w / 2 - partition / 2 - .14), lot.type === 'office' ? 1.26 : lot.partitionZ,
          partition, .17);
      }
      this.obstacle(lot, 0, lot.d / 2 - .1, lot.w, .21);
      if (lot.type === 'office') this.obstacle(lot,1.57,-lot.d/2-.08,1.49,.13);
      else this.obstacle(lot, nearDoor / 2 - .026, -lot.d / 2 + nearDoor * .46, .055, nearDoor * .92);
      if (lot.type === 'office') {
        this.obstacle(lot, 3.72, -1.93, 2.50, .93);
        for (const [x,z] of [[3.75,-1.15],[-3.62,-1.31],...[-1.15,.12,1.23].flatMap(x=>[[x,2.29],[x,4.11]])]) {
          this.obstacle(lot,x,z,.50,.50);
        }
        this.obstacle(lot, -.1, 3.2, 3.34, 1.22);
        this.obstacle(lot, -3.6, -2.05, 2.1, .76);
        const {z,end} = lot.porch;
        for (const x of [-2.1,2.1]) this.obstacle(lot,x,z+.18,2.10,.17);
        for (const side of [z+.29,z+1.72]) {
          this.obstacle(lot,(3.35+end)/2,side,end-3.35,.13);
        }
        this.obstacle(lot,-5.70,-lot.d/2-1.0,3.20,1.40);
      } else {
        this.obstacle(lot, -lot.w / 2 + 1.57, -lot.d / 2 + 1.18, 2.63, .82);
        this.obstacle(lot,-lot.w/2+.43,-lot.d/2+1.89,.32,.32);
        this.obstacle(lot,lot.w/2-.58,-lot.d/2+2.77,.62,.64);
        this.obstacle(lot,lot.w/2-3.35,-lot.d/2+.55,.8,.64);
        this.obstacle(lot, lot.w / 2 - 1.49, -lot.d / 2 + .5, 2.61, .64);
        this.obstacle(lot, lot.w / 2 - 2.38, -1.11, 1.37, .84);
        this.obstacle(lot,lot.w/2-.63,-lot.d/2+1.58,.54,.54);
        if(lot.id==='cabin')this.obstacle(lot,.83,-lot.d/2+.56,.45,.46);
        const bathX=lot.w/2-2.38, bathZ=lot.d/2-2.32;
        this.obstacle(lot,bathX+.05,bathZ+1.035,.10,2.07);
        this.obstacle(lot,bathX+1.67,bathZ+.05,.96,.10);
        this.obstacle(lot,bathX+.65,bathZ+1.77,.91,.51);
        this.obstacle(lot,bathX+1.60,bathZ+1.66,.53,.71);
      }
    }

    makeFeatures(lots=Object.values(this.features),includeBridge=true) {
      const meshes = [];
      for (const lot of lots) {
        const mesh = new Mesh();
        const furniture=new Mesh(),summary=new Mesh();
        const split=draw=>{const start=mesh.data.length;draw();furniture.data=mesh.data.slice(start);mesh.data.length=start;};
        mesh.at(lot.x,lot.y,lot.z,lot.yaw,()=>Models.featured(mesh,lot,split));
        summary.at(lot.x,lot.y,lot.z,lot.yaw,()=>{
          if(lot.id==='office'){
            summary.box(2.47,.89,-2.40,2.50,.10,.93,color('#8d806d'),M.oak);
            summary.box(3.25,.98,-1.72,.59,.37,.052,color('#52605a'));
          }else summary.box(-lot.w/2+.25,0,-lot.d/2+.76,2.63,.76,.81,color('#aab09f'),M.cloth);
        });
        if(lot.id!=='office')mesh.at(lot.x,lot.y,lot.z,lot.yaw,()=>{
          const z=-lot.d/2;
          mesh.floor(-.54,.045,z-.71,1.08,.55,color('#8e704d'),M.cloth);
          mesh.box(1.32,.97,z-.133,.17,.22,.12,color('#48565a'),M.paint);
          mesh.box(1.354,1.16,z-.103,.095,.105,.047,color('#a3acaa'),M.paint);
        });
        const asphalt = lot.type === 'cabin' ? M.gravel : M.asphalt;
        this.driveway(mesh, lot, asphalt);
        this.yard(mesh,lot);
        mesh.at(lot.x,lot.y,lot.z,lot.yaw,()=>Models.doorNumber(mesh,1.31,1.55,-lot.d/2-.08,lot.houseNumber));
        if(lot.id!=='office')mesh.at(lot.x,lot.y,lot.z,lot.yaw,()=>Models.stairFlight(mesh,lot.hallX-.35,lot.d/2-3.1));
        meshes.push({id:lot.id,x:lot.x,z:lot.z,radius:25,mesh:this.renderer.upload(mesh),interior:this.renderer.upload(furniture),summary:this.renderer.upload(summary)});
      }
      if(!includeBridge)return meshes;
      const bridge = new Mesh();
      this.bridge(bridge);
      if (this.bridgeDeck) meshes.push({...this.bridgeDeck,bridge:true,radius:66,mesh:this.renderer.upload(bridge)});
      return meshes;
    }

    driveway(mesh, lot, material) {
      const park = lot.parking;
      const road = this.geo.nearest(park.x, park.z, 90, (s) => s.name === lot.road.segment.name) || lot.road;
      const offset = Math.hypot(park.x-road.x,park.z-road.z) || 1;
      const shoulder = Math.max(0,road.segment.width/2-.8)/offset;
      const start = { x:road.x+(park.x-road.x)*shoulder,z:road.z+(park.z-road.z)*shoulder };
      this.pavedStrip(mesh,start,park,4.3,material,.09);
      const along={x:(park.x-start.x),z:(park.z-start.z)},len=Math.hypot(along.x,along.z);
      if(len>.3){
        const nx=-along.z/len,nz=along.x/len,at=(p,w)=>{const x=p.x+nx*w,z=p.z+nz*w;return [x,this.grade(x,z)+.096,z];};
        const neck={x:start.x+along.x*.58,z:start.z+along.z*.58};
        mesh.quad(at(start,-2.98),at(neck,-2.13),at(neck,2.13),at(start,2.98),color(material===M.gravel?'#ac9e85':'#999a8f'),material);
      }
      this.pavedStrip(mesh,toWorld(park,0,3.7),toWorld(park,0,-3.7),6.3,material,.115);
      if (lot.type === 'office') {
        const sign=toWorld(park,2.75,2.62);
        mesh.at(sign.x,this.grade(sign.x,sign.z),sign.z,park.yaw,()=>{
          mesh.box(-.06,0,-.05,.12,1.94,.1,color('#b9b5a9'));
          mesh.box(-.48,1.38,-.09,.96,.52,.15,color('#1e493e'));
          mesh.box(-.29,1.57,-.11,.57,.12,.02,white);
          mesh.box(-.18,1.68,-.11,.35,.08,.02,white);
          for(const x of [-.21,.18])mesh.box(x,1.51,-.11,.10,.08,.03,color('#eee4b1'),M.lamp);
        });
        for(const edge of [-1.65,1.65])for(const end of [-3.15,3.15]){
          const p=toWorld(park,edge,end);mesh.floor(p.x-.11,this.grade(p.x,p.z)+.16,p.z-.11,.22,.22,color('#b1e3d4'),M.lamp);
        }
        const mark=(x,z)=>{const p=toWorld(park,x,z);return [p.x,this.pavingHeight(p.x,p.z)+.013,p.z];};
        for(const side of [-1,1])for(let j=0;j<5;j++){
          const x=side*.81-.095,z=-1.72+j*.61;
          mesh.quad(mark(x,z),mark(x+.18,z+.04),mark(x+.17,z+.41),mark(x-.026,z+.36),color('#666961'),M.asphalt);
        }
        for (const s of [-.59,.59]) {
          const f = (x,z) => {
            const point = toWorld(park,x*2.7,z);
            return [point.x,this.pavingHeight(point.x,point.z)+.012,point.z];
          };
          mesh.quad(f(s,-3.1),f(s+.037,-3.1),f(s+.037,3.15),f(s,3.15), white);
        }
        return;
      }
      if(lot.id==='cabin') {
        const shed=toWorld(lot,-lot.w/2-4.8,lot.d/2+2.8);
        mesh.at(shed.x,this.grade(shed.x,shed.z),shed.z,lot.yaw,()=>{
          const siding=color('#8f8170'),metal=color('#83938e');
          mesh.box(-1.26,-.14,-1.02,2.52,1.93,2.04,siding,M.boards);
          mesh.box(-.49,.022,-1.044,.97,1.54,.039,color('#665f50'),M.cedar);
          mesh.box(.26,.75,-1.07,.076,.043,.066,color('#8a928a'));
          for(let i=0;i<25;i++){
            const x=-1.42+i*.114;
            const p=(v,z)=>[x+v,1.97-z*.13+(v>.04&&v<.08?.019:0),z];
            mesh.quad(p(0,-1.17),p(.056,-1.17),p(.056,1.17),p(0,1.17),metal);
            mesh.quad(p(.056,-1.17),p(.114,-1.17),p(.114,1.17),p(.056,1.17),color('#8d9994'));
          }
          for(let i=0;i<18;i++){const z=-1.04+i*.119,h=.16+Math.sin(i*2.13)*.065;
            mesh.triangle([1.28,.014,z],[1.32,.012,z+.074],[1.35,h,z+.048],color(i%3?'#80845a':'#939063'),M.grass);}
        });
        this.obstacle(lot,-lot.w/2-4.8,lot.d/2+2.8,2.52,2.04);
        const fork=toWorld(lot,-lot.w/2-1.8,-lot.d/2-5.5),end=toWorld(lot,-lot.w/2-7.8,lot.d/2+2.1);
        this.pavedStrip(mesh,start,fork,3.75,M.gravel,.12);
        this.pavedStrip(mesh,fork,end,3.35,M.gravel,.13);
        this.pavedStrip(mesh,toWorld(lot,-lot.w/2-6.4,lot.d/2),end,5.7,M.gravel,.132);
        for(const s of [-.83,.83]){
          const p=toWorld(lot,-lot.w/2-1.8+s,-lot.d/2-5.5),q=toWorld(lot,-lot.w/2-7.8+s,lot.d/2+2.1);
          this.pavedStrip(mesh,p,q,.42,M.concrete,.143);
        }
        const rock=toWorld(lot,-lot.w/2-4.1,-lot.d/2-4.8);
        mesh.ellipsoid(rock.x,this.grade(rock.x,rock.z)+.16,rock.z,.86,.55,.68,color('#a28f7e'),M.granite,8,4);
        const culvert=toWorld(lot,0,-lot.d/2-lot.setback+1.48);
        mesh.at(culvert.x,this.grade(culvert.x,culvert.z),culvert.z,lot.yaw,()=>{
          for(const side of [-1,1]){
            const x=side*2.15;
            mesh.ellipsoid(x,.11,.0,.053,.17,.194,color('#9c9c8f'),-1,10,6);
            mesh.ellipsoid(x+side*.046,.11,0,.028,.119,.15,color('#3c4542'),-1,10,6);
            const lean=.055+.040*Math.sin(lot.x*.29+side*1.62);
            Models.beam(mesh,[x+.28,-.08,-.37],[x+.30+side*lean,.72,-.39],.048,color('#a38156'));
            mesh.box(x+.271+side*lean,.62,-.416,.056,.089,.054,color('#dccbb1'));
          }
        });
        const mailbox=toWorld(lot,-3.17,-lot.d/2-lot.setback+1.86);
        mesh.at(mailbox.x,this.grade(mailbox.x,mailbox.z),mailbox.z,lot.yaw,()=>Models.mailbox(mesh));
      }
      if(lot.id==='office'){
        const stop=toWorld(park,0,-2.91);
        if(!this.geo.wet(stop.x,stop.z))mesh.at(stop.x,this.grade(stop.x,stop.z)+.16,stop.z,park.yaw,()=>{
          mesh.box(-.69,0,-.09,1.38,.11,.18,color('#aaa89c'),M.concrete);
          for(const side of [-1,1])mesh.box(side*.53-.04,.11,-.075,.08,.008,.15,color('#d5be80'));
        });
      }
      const front = toWorld(lot,0,-lot.d/2-2.25);
      const door = { ...toWorld(lot,0,-lot.d/2-.035),height:lot.y };
      const street = toWorld(lot,0,-lot.d/2-lot.setback+1.5);
      const walk = lot.type==='cabin' ? M.gravel : M.concrete;
      if(lot.id==='duluth' && Math.abs(this.grade(park.x,park.z)-this.grade(front.x,front.z))>.55){
        const bend=toWorld(lot,this.geo.wet(park.x,park.z)?-.84:local(lot,park.x,park.z)[0]*.55,-lot.d/2-3.43);
        this.pavedStrip(mesh,park,bend,1.75,walk,.145);this.pavedStrip(mesh,bend,front,1.75,walk,.145);
      }else this.pavedStrip(mesh,park,front,1.75,walk,.145);
      if(lot.type==='office'){
        const t=toWorld(lot,0,lot.porch.z-.50);
        mesh.at(t.x,this.height(t.x,t.z)+.043,t.z,lot.yaw,()=>{
          mesh.triangle([-.13,0,-.14],[.13,0,-.14],[0,0,.12],color('#b8aa87'),M.concrete);
        });
      }
      const [across]=local(lot,lot.road.x,lot.road.z);
      const sidewalk=toWorld(lot,across,-lot.d/2-lot.setback+1.46);
      if(!this.geo.wet(sidewalk.x,sidewalk.z))this.pavedStrip(mesh,sidewalk,street,1.65,walk,.13);
      this.pavedStrip(mesh,street,front,1.75,walk,.13);
      this.pavedStrip(mesh,front,door,1.75,walk,.13);
    }

    yard(mesh,lot) {
      const roadside = -lot.d/2-lot.setback+1.86;
      const post = toWorld(lot,lot.type==='office'?-3.75:-2.22,roadside);
      if (!this.geo.wet(post.x,post.z)) {
        mesh.at(post.x,this.grade(post.x,post.z),post.z,lot.yaw,()=>{
          if (lot.type==='office' || lot.type==='brick') Models.streetMarker(mesh,lot.road.segment.name || lot.street);
          else Models.mailbox(mesh);
        });
        this.obstacle(lot,lot.type==='office'?-3.75:-2.22,roadside,.20,.20);
      }
      if (lot.type==='office') return;
      const seed=rng(Math.round(lot.x+lot.z)),front=-lot.d/2;
      for(const side of [-1,1]){
        for(let j=0;j<4;j++){
          const offset=toWorld(lot,side*(lot.w*.36+j*.48),front-.92);
          const h=this.grade(offset.x,offset.z);
          mesh.at(offset.x,h+.022,offset.z,lot.yaw,()=>{
            mesh.ellipsoid(0,0,0,.30,.026,.35,color('#76694c'),M.grass,7,3);
            if(j===2)mesh.ellipsoid(.05,.016,-.17,.23,.016,.17,color('#797d5d'),M.grass,7,3);
          });
        }
        for(let j=0;j<10;j++){
          const x=side*(lot.w*.48+seed()*.9),z=front+.81+seed()*2.55,p=toWorld(lot,x,z),h=this.grade(p.x,p.z);
          mesh.at(p.x,h+.037,p.z,seed()*6.28,()=>mesh.triangle([-.045,0,.015],[0,.014,-.073],[.057,0,.010],color(j%3?'#9b885e':'#817252')));
        }
      }
      for (const side of [-1,1]) {
        const plant = toWorld(lot,side*(lot.w/2+.46),lot.d/2-.47);
        if(lot.id!=='ramble' || side>0)mesh.at(plant.x,this.grade(plant.x,plant.z),plant.z,lot.yaw,()=>Models.shrub(mesh));
      }
      for(const sign of [-1,1]){
        const p=toWorld(lot,sign*(lot.w/2-.96),-lot.d/2-.53);
        mesh.at(p.x,this.grade(p.x,p.z)+.022,p.z,lot.yaw,()=>{
          mesh.floor(-.87,.008,-.43,1.74,.76,color('#71604b'),M.bark);
          mesh.box(-.9,.01,-.46,1.8,.064,.066,color('#8c7b62'),M.boards);
        });
      }
      if(lot.type==='cabin'){
        const stack=toWorld(lot,-lot.w/2-.69,2.6);
        mesh.at(stack.x,this.grade(stack.x,stack.z),stack.z,lot.yaw,()=>{
          for(let i=0;i<9;i++){
            const x=(i%5)*.23,y=.14+Math.floor(i/5)*.20;
            Models.beam(mesh,[x,y,0],[x+.015,y,.66],.18,color('#8d7154'),M.bark);
            mesh.box(x-.086,y-.078,-.006,.172,.154,.013,color('#bb9a6c'),M.boards);
          }
        });
        for(const sign of [-1,1]){
          const p=toWorld(lot,sign*2.8,-lot.d/2-lot.setback+2.9);
          mesh.box(p.x,this.grade(p.x,p.z),p.z,.037,.81,.037,color('#bc7553'));
        }
        return;
      }
      const side = -lot.w/2-.82;
      const ends = [-.52,1.13,2.78].map((z)=>{
        const point = toWorld(lot,side,z);
        return [point.x,this.grade(point.x,point.z),point.z];
      });
      const wood = color('#928773');
      for (const [x,y,z] of ends) mesh.box(x-.053,y-.06,z-.053,.106,1.02,.106,wood,M.oak);
      for (let i=1;i<ends.length;i++) {
        for (const y of [.32,.73]) {
          Models.beam(mesh,ends[i-1].map((v,j)=>v+(j===1?y:0)),ends[i].map((v,j)=>v+(j===1?y:0)),.085,wood);
        }
      }
      this.obstacle(lot,side,1.12,.115,3.38);
    }

    grade(x,z) {
      const geo = this.geo;
      let y = geo.height(x,z);
      for (const step of [CHUNK/12,CHUNK/16]) {
        const left = Math.floor(x/step)*step;
        const top = Math.floor(z/step)*step;
        const u = (x-left)/step;
        const v = (z-top)/step;
        const b = geo.height(left+step,top);
        const d = geo.height(left,top+step);
        const cell = u+v<=1 ? (1-u-v)*geo.height(left,top)+u*b+v*d :
          (u+v-1)*geo.height(left+step,top+step)+(1-v)*b+(1-u)*d;
        y = Math.max(y,cell);
      }
      return y;
    }

    pavedStrip(mesh,start,end,width,material,lift) {
      const dx = end.x-start.x;
      const dz = end.z-start.z;
      const length = Math.hypot(dx,dz);
      if (length<.08) return;
      const yaw = Math.atan2(dx,-dz);
      const strip = { x:(start.x+end.x)/2,z:(start.z+end.z)/2,yaw,w:width,d:length,rows:[] };
      const sections = Math.ceil(length/.68);
      const sideX = Math.cos(yaw)*width/2;
      const sideZ = Math.sin(yaw)*width/2;
      const tint = material===M.concrete ? [.88,.86,.81] : [.83,.84,.83];
      for (let i=0;i<=sections;i++) {
        const t = i/sections;
        const row = [-1,1].map((side) => {
          const x = start.x+t*dx+side*sideX;
          const z = start.z+t*dz+side*sideZ;
          const y = this.grade(x,z)+lift;
          const blend = end.height===undefined ? 0 : clamp((t-.65)/.35,0,1);
          return [x,blend ? Math.max(y-lift+.025,y+(end.height-y)*blend) : y,z];
        });
        if (i) {
          const [a,b] = strip.rows[i-1];
          mesh.quad(a,b,row[1],row[0],tint,material,width/1.9,length/sections/1.9);
        }
        strip.rows.push(row);
      }
      const radius = Math.hypot(width,length)/2+.02;
      this.paving.add(strip,strip.x-radius,strip.z-radius,strip.x+radius,strip.z+radius);
    }

    pavingHeight(x,z) {
      let y = -Infinity;
      for (const strip of this.paving.at(x,z)) {
        const [px,pz] = local(strip,x,z);
        if (Math.abs(px)>strip.w/2 || Math.abs(pz)>strip.d/2) continue;
        const s = (strip.d/2-pz)/strip.d*(strip.rows.length-1);
        const i = Math.min(strip.rows.length-2,Math.floor(s));
        const u = px/strip.w+.5;
        const v = s-i;
        const [[,a],[,b]] = strip.rows[i];
        const [[,d],[,c]] = strip.rows[i+1];
        const height = u>=v ? (1-u)*a+(u-v)*b+v*c : (1-v)*a+u*c+(v-u)*d;
        y = Math.max(y,height);
      }
      return y;
    }

    bridge(mesh) {
      const town = this.geo.towns.find((item) => item.name === 'Aerial Lift Bridge');
      const road = this.geo.nearest(town.x, town.z, 43, (s) => s.name === 'S Lake Ave');
      if (!road) return;
      const metal = color('#566568');
      const deck = this.geo.ground(road.x,road.z,true) + .37;
      this.bridgeDeck = { x:road.x,z:road.z,y:deck,yaw:road.heading,w:14.4,d:102 };
      mesh.at(road.x, deck, road.z, road.heading, () => {
        const channel=this.geo.wet(road.x,road.z);
        if(channel){const level=this.geo.waterHeight(channel,road.x,road.z)-deck+.022;mesh.floor(-6.95,level,-40.7,13.9,81.4,color('#2f4e51'),M.shade);}
        const drawBeam = (a,b,w) => Models.beam(mesh,a,b,w,metal);
        for (const x of [-7.25,7.25]) {
          for (const z of [-47,47]) {
            mesh.box(x-1.15,-1.5,z-2.25,2.3,2.62,4.5,stone,M.concrete);
            for (const s of [-1,1]) mesh.box(x-.3,0,z+s*1.17-.28,.60,30.5,.58,metal);
            for (let y = 2.6; y < 30; y += 4.3) {
              drawBeam([x,y,z-1.31],[x,y,z+1.31],.27);
              drawBeam([x,y,z-1.28],[x,y+4.22,z+1.28],.21);
              drawBeam([x,y,z+1.28],[x,y+4.22,z-1.28],.21);
            }
          }
          drawBeam([x,2.6,-46],[x,2.6,46],.38);
          drawBeam([x,0,-49],[x,0,49],.40);
          for (let z = -46; z < 46; z += 6.5) {
            drawBeam([x,.19,z],[x,2.57,z+6.5],.21);
            drawBeam([x,2.6,z],[x,.19,z+6.5],.21);
          }
        }
        for (const z of [-47,47]) {
          drawBeam([-7.6,29.7,z],[7.6,29.7,z],.99);
          drawBeam([-7.6,25.0,z],[7.6,29.7,z],.46);
          drawBeam([7.6,25.0,z],[-7.6,29.7,z],.46);
        }
        mesh.box(-7.19,-.39,-51,14.38,.36,102,color('#565c5c'),M.concrete);
        mesh.floor(-7.2,0,-51,14.4,102,[.78,.82,.82],M.asphalt,2.3);
        mesh.box(-7.10,-.43,-51,14.2,.055,102,color('#373f40'));
        for(const side of [-1,1])mesh.floor(side*.12-.05,.023,-51,.10,102,color('#d9c786'),M.roadPaint);
        for(let at=-42;at<=42;at+=14)mesh.box(-7.2,-.77,at,14.40,.35,.27,metal);
        for(const end of [-1,1]){
          mesh.box(-7.27,-1.91,end*50.3-.83,14.54,1.88,1.66,color('#7a7c71'),M.concrete);
          mesh.floor(-6.25,.016,end*49.84,12.50,.065,color('#4c504f'));
        }
        for (const side of [-1,1]) {
          mesh.box(side*6.29-.75,-.14,-51,1.50,.23,102,[.82,.83,.81],M.concrete);
          mesh.floor(side*4.92-.04,.022,-50,.08,100,white,-1);
        }
        for(let z=-48;z<=48;z+=12){
          mesh.floor(-6.27,.016,z,12.54,.035,color('#454a47'));
          for(const s of [-1,1]){
            mesh.box(s*6.79-.056,.01,z,.112,.94,.14,metal);
            mesh.floor(s*5.41-.16,.022,z-.16,.32,.28,color('#494f4c'));
            for(let j=0;j<4;j++)mesh.floor(s*5.41-.13+j*.074,.026,z-.14,.022,.24,metal);
          }
        }
        for(const s of [-1,1]){
          mesh.box(s*6.79-.062,.90,-50,.124,.11,100,metal);
          for(const z of [-50,49.8])mesh.box(s*6.79-.105,.76,z,.21,.13,.12,color('#e4bb73'),M.lamp);
        }
        for (let z=-49; z<49; z+=11) mesh.floor(-.05,.025,z,.10,4.2,yellow,-1);
      });
    }

    obstacle(lot, dx, dz, w, d, bucket = this.obstacles) {
      const p = toWorld(lot, dx, dz);
      const box = { ...p,w,d,yaw:lot.yaw,axisCos:Math.cos(lot.yaw),axisSin:Math.sin(lot.yaw) };
      const r = Math.hypot(w, d) / 2 + 2;
      bucket.add(box, p.x - r, p.z - r, p.x + r, p.z + r);
      return box;
    }

    mapFurniture(room){
      if(room.mapFurniture)return room.mapFurniture;
      const boxes=new Set();
      for(let x=-room.w/2;x<=room.w/2+1;x+=2)for(let z=-room.d/2;z<=room.d/2+1;z+=2){
        const pt=toWorld(room,x,z);
        for(const box of this.obstacles.at(pt.x,pt.z)){
          if(box.w<.28 || box.d<.28 || box.w>=room.w-.2 || box.d>=room.d-.2)continue;
          const [bx,bz]=local(room,box.x,box.z);
          if(Math.abs(bx)<room.w/2-.2 && Math.abs(bz)<room.d/2-.2)boxes.add(box);
        }
      }
      return room.mapFurniture=[...boxes].map(box=>[...local(room,box.x,box.z),box.w,box.d]);
    }

    interiorAt(x,z) {
      return this.propertyIndex.at(x,z).find((lot) => contains(lot,x,z,-.06));
    }

    inside(x,z) {
      return Boolean(this.interiorAt(x,z));
    }

    officeDeck(x,z) {
      const office = this.features.office;
      const [px,pz] = local(office,x,z);
      const {z:front,end,steps} = office.porch;
      if (Math.abs(px)<=3.36 && pz>=front && pz<=front+2.24) return office.y;
      if (px>=3.32 && px<=end && pz>=front+.28 && pz<=front+1.73) {
        return office.y-.58*(px-3.32)/(end-3.32);
      }
      for (const [sx,sy,sz,w,h,d] of steps) {
        if (px>=sx && px<=sx+w && pz>=sz && pz<=sz+d) return office.y+sy+h;
      }
      return null;
    }

    levelFloor(){
      return this.level.site.y+(this.level.name==='Attic'?3.15:-3.15);
    }

    drawCutaway(site,player,seconds){
      const render=this.renderer,y=this.level?this.levelFloor():site.y;
      if(!site.cutaway){
        const m=new Mesh();m.floor(-site.w/2,0,-site.d/2,site.w,site.d,color('#a68a6b'),M.oak);
        for(const side of [-1,1]){m.box(side*site.w/2,.01,-site.d/2,.11,.17,site.d,color('#b4b7a7'));m.box(-site.w/2,.01,side*site.d/2,site.w,.17,.11,color('#b4b7a7'));}
        site.cutaway=render.upload(m);
      }
      render.draw(site.cutaway,site.x,y,site.z,site.yaw);
      const house=this.fixedMeshes.find(m=>m.id===site.id);
      if(!this.level && house?.interior)render.draw(house.interior);
      render.draw(this.actor(player.agent,player.walking?1:0,ND.agents[player.agent],'',seconds),player.x,this.height(player.x,player.z),player.z,player.yaw);
    }

    drawLevel(player,seconds,showPlayer){
      const {site,name}=this.level;
      this.levelMeshes??=new Map();
      if(!this.levelMeshes.has(name)){
        const m=new Mesh(),attic=name==='Attic',wall=color(attic?'#a88562':'#afb4a9'),mat=attic?M.boards:M.concrete;
        m.box(-3,-.12,-3,6,.12,6,wall,mat);
        m.box(-3,0,-3,6,2.6,.12,wall,mat);m.box(-3,0,2.88,6,2.6,.12,wall,mat);
        for(const x of [-3,2.88])m.box(x,0,-3,.12,2.6,6,wall,mat);
        m.box(-3,2.6,-3,6,.08,6,color('#b9ab96'),attic?M.oak:M.boards);
        for(let z=-2.6;z<3;z+=.8){
          if(attic){Models.beam(m,[-2.9,.85,z],[0,2.64,z],.11,color('#865e40'),M.oak);Models.beam(m,[0,2.64,z],[2.9,.85,z],.11,color('#865e40'),M.oak);}
          else m.box(-2.85,2.24,z,5.7,.14,.12,color('#8f725a'),M.oak);
        }
        Models.stairFlight(m,0,-2.65);
        if(attic){for(let i=0;i<3;i++)m.box(-2.68+i*.52,.01,1.89,.47,.47+.10*i,.64,color('#967453'),M.boards);}
        else{m.round(2.05,.02,1.98,.38,.38,1.4,color('#a1adae'),M.paint,12);m.box(1.99,1.41,1.94,.07,.91,.08,color('#936d52'),M.paint);}
        m.box(-.29,2.52,.1,.58,.04,.25,color('#f6deb0'),M.lamp);
        this.levelMeshes.set(name,this.renderer.upload(m));
      }
      this.renderer.draw(this.levelMeshes.get(name),site.x,this.levelFloor(),site.z,site.yaw);
      if(showPlayer)this.renderer.draw(this.actor(player.agent,player.walking?Math.sin(player.stride)>0?1:-1:0,ND.agents[player.agent],'',seconds),player.x,this.height(player.x,player.z),player.z,player.yaw);
    }

    height(x, z) {
      if(this.level){
        const [lx,lz]=local(this.level.site,x,z),step=Math.floor((lz+2.65)/.27);
        return this.levelFloor()+(Math.abs(lx)<.5 && step>=0 && step<5?(step+1)*.145:0);
      }
      if(this.launchDock && contains(this.launchDock,x,z,0))return this.launchDock.y;
      if (this.bridgeDeck && contains(this.bridgeDeck,x,z,0)) {
        return Math.max(this.geo.height(x,z),this.bridgeDeck.y);
      }
      if(this.hasReferralBoard && this.partnerDesk && contains(this.partnerDesk,x,z,0))return this.partnerDesk.y+.04;
      const deck = this.officeDeck(x,z);
      if (deck!==null) return deck;
      for (const lot of this.propertyIndex.at(x,z)) {
        if (contains(lot, x, z, .5)){
          const [lx,lz]=local(lot,x,z),step=Math.floor((lz-lot.d/2+3.1)/.27);
          if(lot.id!=='office' && Math.abs(lx-lot.hallX+.35)<.50 && step>=0 && step<5)return lot.y+(1+step)*.145;
          return lot.y;
        }
      }
      const paving = this.pavingHeight(x,z);
      if (Number.isFinite(paving)) return paving;
      return this.geo.ground(x,z,!!this.geo.nearest(x,z,8,(s) => s.width >= 6));
    }

    allowed(x, z, radius, driving) {
      if(this.level)return !driving && !this.collides(x,z,radius);
      const [x0,z0,x1,z1] = this.geo.bounds;
      if (x < x0 || z < z0 || x > x1 || z > z1) return false;
      const onBridge = this.bridgeDeck && contains(this.bridgeDeck,x,z,-radius);
      const onDock=this.launchDock && contains(this.launchDock,x,z,-radius*.56);
      if(onDock && driving)return false;
      if (!onBridge && !onDock && this.geo.wet(x,z)) {
        const road = this.geo.nearest(x,z,13);
        if (!road || road.distance + radius > road.segment.width / 2 + .55) return false;
      }
      if (this.collides(x,z,radius)) return false;
      if (driving) {
        if (this.officeDeck(x,z)!==null) return false;
        if (this.propertyIndex.at(x,z).some((lot) => contains(lot,x,z,.5))) return false;
        if (this.roadBlocker(x,z)) return false;
      }
      return true;
    }

    collides(x,z,radius) {
      if(this.level){
        const [lx,lz]=local(this.level.site,x,z);
        return Math.abs(lx)>2.86-radius || Math.abs(lz)>2.86-radius || (lz>1.65-radius && (lx<-1.12+radius || lx>1.64-radius));
      }
      if (this.hasReferralBoard && this.partnerDesk && Math.hypot(x-this.partnerDesk.x,z-this.partnerDesk.z)<5) {
        const [a,b]=local(this.partnerDesk,x,z);
        if ((Math.abs(a)<2.6+radius && Math.abs(b-1.96)<.06+radius) ||
          (Math.abs(b)<2+radius && Math.abs(Math.abs(a)-2.48)<.06+radius) ||
          (Math.abs(a)<1.18+radius && Math.abs(b-1.06)<.36+radius)) return true;
      }
      for (const { site } of this.doors) {
        if (this.unlocked.has(site.id) || Math.hypot(site.x-x,site.z-z) > site.d) continue;
        const [px,pz] = local(site,x,z);
        if (Math.abs(px) < 1.08+radius && Math.abs(pz+site.d/2) < .11+radius) return true;
      }
      if (this.obstacles.at(x,z).some((box) => contains(box,x,z,radius))) return true;
      const margin = radius+10;
      for (let i=Math.floor((x-margin)/CHUNK);i<=Math.floor((x+margin)/CHUNK);i++) {
        for (let j=Math.floor((z-margin)/CHUNK);j<=Math.floor((z+margin)/CHUNK);j++) {
          const tile = this.tiles.get(ND.key(i,j));
          if (tile && (radius<=1.4?tile.collisionCells.at(x,z):tile.boxes).some((box) => contains(box,x,z,radius))) return true;
        }
      }
      return false;
    }

    cameraDistance(x,z,dx,dz,distance,parkedCar=null,stayInRoom=false) {
      const room=stayInRoom && this.interiorAt(x,z);
      const steps = Math.ceil(distance/.13);
      for (let i=1;i<=steps;i++) {
        const at = i/steps*distance;
        const px=x+dx*at,pz=z+dz*at;
        if (parkedCar) {
          const [across,along]=local(parkedCar,px,pz);
          if (Math.abs(across)<1.23 && Math.abs(along)<2.55) return Math.max(0,at-.28);
        }
        const radius=stayInRoom?.37:.23,margin=stayInRoom?.12:.055;
        if((stayInRoom && this.interiorAt(px,pz)!==room) || this.collides(px,pz,radius) ||
          this.collides(px-dz*margin,pz+dx*margin,radius) || this.collides(px+dz*margin,pz-dx*margin,radius))return Math.max(0,at-.35);
      }
      return distance;
    }

    clearPath(from,to,radius=.18) {
      const dx=to.x-from.x,dz=to.z-from.z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16));
      for (let i=1;i<=steps;i++) {
        if (this.collides(from.x+dx*i/steps,from.z+dz*i/steps,radius)) return false;
      }
      return true;
    }

    canSee(from,to) {
      const d = Math.hypot(to.x-from.x,to.z-from.z);
      if (d<=.58) return true;
      const limit = d-.48;
      return this.cameraDistance(from.x,from.z,(to.x-from.x)/d,(to.z-from.z)/d,limit)>=limit;
    }

    terrain(mesh, x0, z0, size, steps, background) {
      const n = size / steps;
      const heights = [],normals=new Map();
      const normal=(point)=>{
        let n=normals.get(point);
        if(!n){
          const [x,,z]=point,gx=this.geo.height(x+4,z)-this.geo.height(x-4,z),gz=this.geo.height(x,z+4)-this.geo.height(x,z-4);
          const len=Math.hypot(gx,8,gz);n=[-gx/len,8/len,-gz/len];normals.set(point,n);
        }
        return n;
      };
      const nearby = Object.values(this.features).map(lot=>({lot,r:Math.hypot(lot.w,lot.d)/2}))
        .filter(({lot,r})=>lot.x+r>x0 && lot.z+r>z0 && lot.x-r<x0+size && lot.z-r<z0+size);
      for (let j = 0; j <= steps; j++) {
        for (let i = 0; i <= steps; i++) {
          const x = x0 + i * n;
          const z = z0 + j * n;
          const y = this.geo.height(x,z);
          const lake = this.geo.wet(x,z);
          const floor = lake && !background ? Math.min(y, this.geo.waterHeight(lake,x,z) - 1.3) : y;
          heights.push([x, floor - (background ? .45 : .0), z]);
        }
      }
      for (let j = 0; j < steps; j++) {
        for (let i = 0; i < steps; i++) {
          const k = j * (steps + 1) + i;
          const [a,b,c,d] = [heights[k],heights[k+1],heights[k+steps+2],heights[k+steps+1]];
          const rocky = Math.abs(c[1]-a[1]) > n * .44;
          const patch=.5+.25*Math.sin((a[0]+a[2])*.0051)+.25*Math.cos((a[0]-a[2])*.0087);
          const tint=[.81+patch*.09,.84+patch*.075,.75+patch*.068];
          const material = rocky ? M.granite : M.grass;
          const foundations = nearby.filter(({lot,r})=>
            lot.x+r>a[0] && lot.z+r>a[2] && lot.x-r<c[0] && lot.z-r<c[2]);
          if (!foundations.length) {
            mesh.quad(d,c,b,a,tint,material,n/4.8,n/4.8,[d,c,b,a].map(normal));
            continue;
          }
          for (const face of [[d,c,b],[d,b,a]]) {
            let ground = [face];
            for (const {lot} of foundations) ground = ground.flatMap((part)=>cutFoundation(part,lot));
            for (const part of ground) {
              for (let k=1;k<part.length-1;k++) {
                const corners = [part[0],part[k],part[k+1]];
                mesh.triangle(...corners,tint,material,corners.map(([x,,z])=>[x/4.8,z/4.8]));
              }
            }
          }
        }
      }
    }

    shoreline(mesh,x0,z0,size) {
      const records=this.geo.water.area(x0,z0,x0+size,z0+size);
      for(const body of records){
        for(const ring of body.rings){
          for(let i=2;i<ring.length;i+=2){
            const ax=ring[i-2],az=ring[i-1],dx=ring[i]-ax,dz=ring[i+1]-az,d=Math.hypot(dx,dz);
            if(!d || Math.max(ax,ring[i])<x0 || Math.min(ax,ring[i])>x0+size || Math.max(az,ring[i+1])<z0 || Math.min(az,ring[i+1])>z0+size)continue;
            const midpoint=(ax+ring[i])*.5,midz=(az+ring[i+1])*.5;
            if(inTile(midpoint,midz,x0,z0,size) && d<50 && d>1.4){
              const y=this.geo.waterHeight(body,midpoint,midz);
              const nx=-dz/d,nz=dx/d,side=this.geo.wet(midpoint+nx*1.6,midz+nz*1.6)===body?1:-1;
              const endX=ring[i],endZ=ring[i+1];
              mesh.quad([ax,y+.016,az],[endX,y+.016,endZ],[endX+nx*side*.62,y+.008,endZ+nz*side*.62],[ax+nx*side*.62,y+.008,az+nz*side*.62],color('#819080'),M.gravel);
            }
            const interval=this.renderer.low?36:19;
            for(let t=interval*.5;t<d;t+=interval){
              const x=ax+dx*t/d,z=az+dz*t/d;if(!inTile(x,z,x0,z0,size))continue;
              const y=this.geo.waterHeight(body,x,z),seed=Math.floor(x*.8+z*2.4),r=rng(seed);
              const nx=-dz/d,nz=dx/d;
              const side=this.geo.wet(x+nx*2,z+nz*2)===body?1:-1;
              const marsh=body.moving || Math.abs(this.geo.height(x-nx*side*7,z-nz*side*7)-y)<.65;
              if(!this.renderer.low){
                const at=(along,across,h)=>[x+dx/d*along+nx*side*across,y+h,z+dz/d*along+nz*side*across];
                const half=2+r()*3;
                mesh.quad(at(-half,-.49,.024),at(half,-.34,.024),at(half,.35,.018),at(-half,.45,.018),color(marsh?'#706752':'#a69f83'));
                if(r()>.43){
                  const start=at(-half,.42,.025),end=at(half*.2,.67,.025);
                  Models.beam(mesh,start,end,.034,color('#bfcbc1'));
                  Models.beam(mesh,end,at(half,.51,.025),.022,color('#b4c1b6'));
                }
                for(let j=0;j<3;j++){
                  const p=at((r()-.5)*4,j*.81,.06-j*.052),rad=.15+r()*.26;
                  mesh.ellipsoid(...p,rad,.13,rad*.78,color(['#8d8877','#738779','#67857c'][j]),M.granite,6,3);
                }
                if(marsh){
                  const bend=r()*.26;
                  mesh.quad(at(-half,-.80,.036),at(-.22,-.27,.037),at(-.32,-.06,.037),at(-half,-.44,.037),color('#736954'));
                  mesh.quad(at(-.25,-.27,.037),at(half,.16+bend,.037),at(half,.41+bend,.037),at(-.31,-.06,.037),color('#6b6655'));
                  for(let j=0;j<3;j++)mesh.quad(at(-half+j*.23,.70+j*.15,.027),at(-.38+j*.29,.79+j*.15,.027),at(-.36+j*.29,.831+j*.15,.027),at(-half+j*.23,.727+j*.15,.027),color('#667d71'));
                  const p=at(-1.82,-.54,.044);
                  mesh.ellipsoid(...p,.55,.018,.27,color('#60736a'),-1,7,3);
                  if(r()>.78){
                    const root=at(-1,.93,-.32),fork=at(-.90,1.14,.68);
                    Models.beam(mesh,root,fork,.13,color('#746f61'),M.bark);
                    Models.beam(mesh,fork,at(-.56,1.3,1.06),.06,color('#867f6d'),M.bark);
                  }
                }
              }
              mesh.at(x,y,z,Math.atan2(dx,-dz),()=>{
                mesh.ellipsoid(0,-.06,0,.53+r()*.8,.19+r()*.22,.46,color('#786e60'),M.granite,6,3);
                const opening=Math.sin(x*.013+z*.008)>.68;
                if(marsh && !opening){
                  mesh.ellipsoid(0,.043,0,1.72,.155,.46,color('#78806a'),-1,7,3);
                }
                if(!opening && r()<(marsh?.76:.48))for(let j=0;j<(this.renderer.low?4:marsh?14:7);j++){
                  const sx=(r()-.5)*1.56,sz=(r()-.5)*.91,h=.47+r()*.68;
                  mesh.triangle([sx-.033,-.11,sz],[sx+.033,-.11,sz],[sx+.12,h,sz+.07],color(j%3?'#79805b':'#ad995f'));
                  if(j%3===0)mesh.box(sx+.07,h-.23,sz+.03,.041,.14,.04,color('#69583c'));
                }
              });
            }
          }
        }
      }
    }

    wetland(mesh, x0, z0, size) {
      for (const { vertices:v, body } of this.geo.waterTriangles.area(x0,z0,x0+size,z0+size)) {
        const outline = clipWater([[v[0],v[1]],[v[2],v[3]],[v[4],v[5]]],x0,z0,size);
        for (let i=1;i<outline.length-1;i++) {
          const points = [outline[0],outline[i],outline[i+1]];
          const coords = points.map(([x,z]) => [x/6.7,z/6.7]);
          const [a,b,c] = points.map(([x,z]) => [x,this.geo.waterHeight(body,x,z),z]);
          mesh.triangle(a,b,c,[.93,1.04,1.10],M.water,coords);
        }
      }
    }

    roadStrip(mesh, s, start, end, l, r, tint, material, lift) {
      const tx = s.dx / s.length;
      const tz = s.dz / s.length;
      const pave = (v,w) => {
        const x = s.a.x + tx*v - tz*w;
        const z = s.a.z + tz*v + tx*w;
        return [x,this.geo.ground(x,z,true)+lift,z];
      };
      mesh.quad(pave(start,l),pave(end,l),pave(end,r),pave(start,r), tint,material,
        (end-start)/2.65,(r-l)/2.65);
    }

    drawRoads(mesh, segments, x0, z0, urban, boxes) {
      const poleSlots = new Set(),powerLines=new Map();
      const signed=new Set();
      for (const s of segments) {
        const range = clip(s.a.x,s.a.z,s.b.x,s.b.z,x0,z0,x0+CHUNK,z0+CHUNK);
        if (!range) continue;
        const [start,end] = range.map((fraction) => fraction * s.length);
        const width = s.width / 2;
        const avenue = s.type < 2;
        if (s.name) {
          for (const corner of [s.a,s.b]) {
            if (corner.x<x0 || corner.z<z0 || corner.x>=x0+CHUNK || corner.z>=z0+CHUNK ||
                signed.has(corner) || corner.edges.length<3) continue;
            const along=corner===s.a?1:-1, ux=s.dx/s.length*along, uz=s.dz/s.length*along;
            const cross=corner.edges.find(e=>e.name && e.name!==s.name &&
              Math.abs(ux*(e.node.x-corner.x)+uz*(e.node.z-corner.z))<e.length*.97);
            if (!cross) continue;
            const vx=(cross.node.x-corner.x)/cross.length,vz=(cross.node.z-corner.z)/cross.length;
            const x=corner.x+ux*(width+3)+vx*(width+3),z=corner.z+uz*(width+3)+vz*(width+3);
            if (this.geo.wet(x,z) || this.exclusion(x,z,1)) continue;
            mesh.at(x,this.geo.height(x,z),z,s.heading-Math.PI/2,()=>{
              Models.streetMarker(mesh,s.name,cross.name);
              if(s.type===2){mesh.round(0,1.38,0,.29,.29,.075,color('#b14035'),M.paint,8);mesh.box(-.16,1.45,-.19,.32,.034,.015,white);}
            });
            boxes.push({x,z,yaw:s.heading-Math.PI/2,w:.12,d:.12,kind:'street sign',name:s.name,cross:cross.name});
            const onRoad=(alongDist,across)=>{
              const px=corner.x+ux*alongDist-uz*across,pz=corner.z+uz*alongDist+ux*across;
              return [px,this.geo.ground(px,pz,true)+.214,pz];
            };
            mesh.quad(onRoad(width+2.5,.24),onRoad(width+2.67,.24),onRoad(width+2.67,width-.65),onRoad(width+2.5,width-.65),white);
            if(s.type<2)for(let stripe=-width+.65;stripe<width-.6;stripe+=1.42)
              mesh.quad(onRoad(width-.72,stripe),onRoad(width+.73,stripe),onRoad(width+.73,stripe+.35),onRoad(width-.72,stripe+.35),white);
            if(s.type<2 && !this.renderer.low){
              const edge=width+1.12;
              const grass=(u,v)=>{const p=onRoad(u,v);return [p[0],p[1]+.07,p[2]];};
              mesh.triangle(grass(width+1.95,width+1.7),grass(width+4.13,width+1.49),grass(width+1.74,width+3.93),color('#969d74'),M.grass);
              if(corner.edges.length>3 && Math.abs(Math.round(corner.x))%4===0){
                const lip=[grass(width+1.26,width+1.47),grass(width+2.67,width+1.44),grass(width+1.48,width+2.43)];
                const top=lip.map(p=>[p[0],p[1]+.09,p[2]]);
                for(let k=0;k<3;k++)mesh.quad(lip[k],lip[(k+1)%3],top[(k+1)%3],top[k],color('#bcbbaf'),M.concrete);
                mesh.triangle(...top,color('#9c9d83'),M.grass);
              }
              mesh.quad(onRoad(width+.70,width-.02),onRoad(width+1.58,width-.02),onRoad(width+1.57,edge),onRoad(width+.70,edge),color('#bab4a5'),M.concrete);
              const g=onRoad(width+2.28,width-.23);
              mesh.at(g[0],g[1]+.006,g[2],s.heading,()=>{
                mesh.floor(-.22,0,-.14,.44,.28,color('#49504c'));
                for(let k=0;k<6;k++)mesh.floor(-.185+k*.066,.004,-.12,.023,.24,color('#83847c'));
              });
            }
            if(s.type===2 && cross.type<2 && !this.renderer.low){
              const sign=onRoad(width+2.20,width+1.26),yaw=Math.atan2(ux,-uz);
              mesh.at(sign[0],sign[1],sign[2],yaw,()=>{
                mesh.box(-.026,0,-.021,.052,2.00,.042,color('#93968c'));
                const oct=(i,z)=>[.23*Math.cos((i+.5)*Math.PI/4),1.88+.23*Math.sin((i+.5)*Math.PI/4),z];
                for(let i=0;i<8;i++){mesh.triangle([0,1.88,-.024],oct(i+1,-.024),oct(i,-.024),color('#ac493b'));mesh.triangle([0,1.88,.026],oct(i,.026),oct(i+1,.026),color('#92948b'));}
              });
            }
            const root=onRoad(width+.80,width-.32),a=onRoad(width+3.1,width-.04),b=onRoad(width+.18,width+1.6);
            mesh.triangle(root,a,b,[.83,.85,.82],M.asphalt);
            signed.add(corner);
          }
        }
        const asphalt = s.type === 3 ? M.gravel : M.asphalt;
        const iron=this.geo.townFor(s.a.x,s.a.z).name;
        const shoulderTint=['Hibbing','Virginia','Hoyt Lakes'].includes(iron)?[.95,.76,.64]:[.88,.87,.83];
        for (let p = start; p < end; p += 7) {
          const q = Math.min(p+7, end);
          const y = .118 + (3-s.type) * .013;
          if(s.type===3){
            this.roadStrip(mesh,s,p,q,-width,0,[.91,.85,.76],asphalt,y);
            this.roadStrip(mesh,s,p,q,0,width,[.93,.87,.79],asphalt,y+.009);
            for(const side of [-1,1])this.roadStrip(mesh,s,p,q,side*width*.47-.24,side*width*.47+.24,[.76,.73,.66],asphalt,y+.025);
            const entry=s.a.edges.length>=3 && p<15,exit=s.b.edges.length>=3 && s.length-q<15;
            if((entry||exit) && !this.renderer.low){
              for(let at=p+.36;at<q-.11;at+=.62)this.roadStrip(mesh,s,at,at+.081,-width*.82,width*.79,[.79,.74,.60],M.gravel,y+.032);
              if(entry && p<.5 || exit && s.length-q<.5){
                const tip=entry?s.a:s.b,sign=entry?1:-1,ux=s.dx/s.length,uz=s.dz/s.length;
                for(let j=0;j<9;j++){
                  const d=(j%3)*.38+.09,k=-width*.53+j*.17,x=tip.x-ux*d*sign-uz*k,z=tip.z-uz*d*sign+ux*k;
                  mesh.ellipsoid(x,this.geo.ground(x,z,true)+.195,z,.081,.022,.068,color('#988a72'),M.gravel,5,3);
                }
              }
            }else if(!this.renderer.low && Math.sin(p+s.a.x)>.7){
              const t=(p+q)*.5/s.length,k=width*.82*(Math.sin(p)>0?1:-1);
              const x=s.a.x+s.dx*t-s.dz/s.length*k,z=s.a.z+s.dz*t+s.dx/s.length*k;
              mesh.ellipsoid(x,this.geo.ground(x,z,true)+y+.043,z,.113,.057,.082,color('#938879'),M.granite,6,3);
            }
          }else this.roadStrip(mesh,s,p,q,-width,width,avenue ? [.85,.87,.86] : [.93,.93,.89],asphalt,y);
          if (avenue) {
            for (const side of [-1, 1]) {
              this.roadStrip(mesh,s,p,q,side*(width-.41)-.045,side*(width-.41)+.045,white,M.roadPaint,y+.032);
              this.roadStrip(mesh,s,p,q,side*(width+.73)-.71,side*(width+.73)+.71,shoulderTint,M.gravel,y-.039);
            }
          }
          if (urban && s.type <= 2 && s.name) {
            const t = (p + q) / 2 / s.length;
            const x = s.a.x + s.dx*t;
            const z = s.a.z + s.dz*t;
            for (const side of [-1,1]) {
              const off = side*(width+1.83);
              const hit = this.geo.nearest(x-s.dz/s.length*off,z+s.dx/s.length*off,5,
                (candidate) => candidate !== s && candidate.name !== s.name);
              if (!hit) this.roadStrip(mesh,s,p,q,off-.69,off+.69,[.90,.88,.83],M.concrete,y-.038);
            }
          }
        }
        if (avenue) {
          for (let p = Math.floor(start / 13) * 13; p < end; p += 13) {
            if (p+5 < start) continue;
            const sample=Math.sin((s.a.x+s.a.z+p)*.13),from=Math.max(p,start),to=Math.min(p+4.42+sample*.20,end);
            if(to>from){
              const half=.067+sample*.006;
              this.roadStrip(mesh,s,from,to,-half,half,yellow,M.roadPaint,.212);
              if(sample>.25 && to-from>2.8)this.roadStrip(mesh,s,from+1.25,from+1.62,.025,half,color('#77776a'),M.asphalt,.216);
            }
          }
        }
        if ((urban || avenue) && end-start > 11) {
          const t = (start+end) / (2*s.length);
          const offset = width + 1.8;
          const x = s.a.x + s.dx*t + s.dz/s.length*offset;
          const z = s.a.z + s.dz*t - s.dx/s.length*offset;
          const slot = Math.floor(x/53) + ',' + Math.floor(z/53);
          if (!poleSlots.has(slot) && !this.geo.wet(x,z) && !this.exclusion(x,z,2)) {
            poleSlots.add(slot);
            boxes.push({x,z,yaw:0,w:.30,d:.30,kind:'utility pole'});
            const ground=this.geo.height(x,z);
            mesh.at(x,ground,z,s.heading-Math.PI/2,() => Models.pole(mesh,urban ? 6.7 : 8.6, !urban));
            if(!urban && s.name){
              if(!powerLines.has(s.name))powerLines.set(s.name,[]);
              powerLines.get(s.name).push({x,z,y:ground+8.38,yaw:s.heading-Math.PI/2});
            }
          }
        }
      }
      for(const poles of powerLines.values()){
        if(poles.length<2)continue;
        const a=poles[0],dir=poles[1],dx=dir.x-a.x,dz=dir.z-a.z;
        poles.sort((p,q)=>(p.x-q.x)*dx+(p.z-q.z)*dz);
        for(let i=1;i<poles.length;i++)this.drawPoleSpan(mesh,poles[i-1],poles[i]);
      }
    }

    drawPoleSpan(mesh,a,b) {
      const dist=Math.hypot(a.x-b.x,a.z-b.z);
      if(dist<15 || dist>86)return;
      for(const side of [-.86,.86]){
        const p=toWorld(a,side,0),q=toWorld(b,side,0);
        const at=t=>[p.x+(q.x-p.x)*t,a.y+(b.y-a.y)*t-dist*.024*(4*t*(1-t)),p.z+(q.z-p.z)*t];
        for(let i=0;i<4;i++)Models.beam(mesh,at(i*.25),at((i+1)*.25),.034,color('#494b45'));
      }
    }

    exclusion(x,z,pad) {
      if(this.partnerDesk && contains(this.partnerDesk,x,z,pad+2.4))return true;
      if(this.landmarks?.some(p=>contains(p,x,z,pad+2.5)))return true;
      if(this.landings && Object.values(this.landings).some(p=>Math.hypot(x-p.x,z-p.z)<pad+17))return true;
      return Object.values(this.features).some((lot) =>
        contains(lot,x,z,pad) || Math.hypot(x-lot.parking.x,z-lot.parking.z) < pad + 3.4);
    }

    residentialYard(mesh,boxes,house,road,low) {
      const side=house.w*.5+1.46;
      const start=-house.d*.5+1.0, end=-road.distance+road.segment.width/2+.12;
      if (start<end+1.4) return;
      for (const depth of [start,(start+end)/2,end]) {
        const p=toWorld(house,side,depth);
        if (this.exclusion(p.x,p.z,1.9) || this.geo.wet(p.x,p.z)) return;
      }
      const row=z=>[-1.29,1.29].map(offset=>{
        const p=toWorld(house,side+offset,z);
        return [p.x,this.grade(p.x,p.z)+.16,p.z];
      });
      let prev=row(start);
      const pieces=Math.ceil((start-end)/3);
      for (let i=1;i<=pieces;i++) {
        const next=row(start+(end-start)*i/pieces);
        mesh.quad(prev[0],prev[1],next[1],next[0],[.88,.87,.84],M.asphalt,1.5,(start-end)/pieces/1.8);
        if(i===pieces){
          const join=(p,q,t)=>p.map((n,k)=>n+(q[k]-n)*t+(k===1?.010:0));
          for(const side of [0,1]){
            const outside=side===0?.015:.985,inside=side===0?.16:.84;
            mesh.triangle(join(prev[0],prev[1],outside),join(next[0],next[1],inside),join(next[0],next[1],outside),[.83,.79,.70],M.gravel);
          }
        }
        prev=next;
      }
      const mail=toWorld(house,side+1.63,end+2.95);
      mesh.at(mail.x,this.geo.height(mail.x,mail.z),mail.z,house.yaw,()=>Models.mailbox(mesh));
      boxes.push({...mail,w:.19,d:.21,yaw:house.yaw,kind:'mailbox'});
      const shrub=toWorld(house,-house.w*.31,-house.d/2-.60);
      mesh.at(shrub.x,this.geo.height(shrub.x,shrub.z),shrub.z,house.yaw,()=>Models.shrub(mesh,low));
      if (Math.floor(house.x+house.z)%3!==0) return;
      const wood=color('#aa9477');
      const posts=[-.9,.8,2.5].map(depth=>{
        const p=toWorld(house,-house.w/2-.83,depth),y=this.geo.height(p.x,p.z);
        mesh.at(p.x,y,p.z,house.yaw,()=>mesh.box(-.055,0,-.055,.11,.88,.11,wood,M.cedar));
        return [p.x,y,p.z];
      });
      for (let i=1;i<posts.length;i++) for (const h of [.35,.69]) {
        const at=p=>[p[0],p[1]+h,p[2]];
        Models.beam(mesh,at(posts[i-1]),at(posts[i]),.072,wood);
      }
      boxes.push({...toWorld(house,-house.w/2-.83,.8),w:.13,d:3.52,yaw:house.yaw,kind:'fence'});
    }

    buildTile(ix, iz) {
      const id = ix + ',' + iz;
      if (this.tiles.has(id)) return this.tiles.get(id);
      const x0 = ix * CHUNK;
      const z0 = iz * CHUNK;
      const center = this.geo.townFor(x0+CHUNK/2,z0+CHUNK/2);
      const dist = Math.hypot(center.x-x0-CHUNK/2,center.z-z0-CHUNK/2);
      const urban = dist < (center.name === 'Duluth' ? 6100 : center.name === 'Grand Rapids' ? 2450 : 1440);
      const fringe=clamp((dist/(center.name==='Duluth'?6100:center.name==='Grand Rapids'?2450:1440)-.48)/.62,0,1);
      const dense = urban && (center.name === 'Duluth' || center.name === 'Hibbing') && dist < 2600;
      const mesh = new Mesh();
      const boxes = [];
      const random = rng(ix * 84479 + iz * 58169 + 17);
      const low = this.renderer.low || this.renderer.simpleScenery;
      this.terrain(mesh,x0,z0,CHUNK,low?12:16,false);
      const segments = this.geo.roads.area(x0-11,z0-11,x0+CHUNK+11,z0+CHUNK+11);
      this.drawRoads(mesh,segments,x0,z0,urban,boxes);
      this.shoreline(mesh,x0,z0,CHUNK);
      if(!urban && segments.size){
        const road=Array.from(segments).find(s=>s.length>25 && s.type<=2);
        if(road){
          const rx=(road.a.x+road.b.x)*.5,rz=(road.a.z+road.b.z)*.5;
          const range=dist<17000 && ['Hibbing','Virginia','Hoyt Lakes'].includes(center.name);
          for(const side of [-1,1]){
            const x=rx-road.dz/road.length*side*(road.width/2+4),z=rz+road.dx/road.length*side*(road.width/2+4);
            if(!inTile(x,z,x0,z0,CHUNK) || this.geo.wet(x,z))continue;
            const grade=this.geo.height(x,z)-this.geo.height(rx,rz);
            if(grade>.70 || range && ((ix+iz)%5===0)){
              mesh.at(x,this.geo.height(x,z)-.32,z,road.heading,()=>{
                for(let j=0;j<4;j++){
                  const tint=color(range?['#92745e','#846853','#a0846e','#696e59'][j]:['#8c867b','#817b70','#a49c8a','#6b765a'][j]);
                  mesh.box(-.56+j*.09,j*.19,-2.55+j*.29,1.29-j*.16,.25,5.4-j*.56,tint,M.granite);
                }
                for(let k=0;k<6;k++)mesh.ellipsoid(-.69,.06,k*.68-2.13,.18,.11,.23,color('#8e8072'),M.granite,5,3);
                mesh.box(-.27,.80,-1.68,.78,.082,3.41,color('#6c6b4f'),M.grass);
                for(const [j,along] of [-1.82,-1.04,.43,1.48].entries()){
                  const rise=.22+j%2*.18,face=-.56+(j%3)*.09;
                  Models.beam(mesh,[face-.004,rise,along],[face-.01,rise+.20,along+.13],.019,color('#666457'));
                  Models.beam(mesh,[face-.014,rise+.02,along+.03],[face-.017,rise+.20,along+.16],.012,color('#b2a193'));
                  if(j%2===0)mesh.triangle([face-.021,rise,along-.03],[face-.023,rise,along+.031],[face-.025,.055,along+.025],color('#686d60'));
                }
                mesh.at(.43,.84,.64,0,()=>Models.shrub(mesh,true));
                if((ix+iz)%4===0){const rr=rng(ix*59+iz);mesh.at(.39,.85,-1.17,0,()=>Models.pine(mesh,1.24,rr,true));}
              });
            }
          }
        }
      }
      if (urban) {
        for (let i = 9; i < CHUNK; i += 22) {
          for (let j = 9; j < CHUNK; j += 23) {
            const x = x0 + i + (random()-.5)*9;
            const z = z0 + j + (random()-.5)*9;
            if (this.exclusion(x,z,9) || this.geo.wet(x,z) || random() < (dense ? .12 : .29)+fringe*.30) continue;
            const road = this.geo.nearest(x,z,dense ? 34 : 46);
            if (!road || road.segment.type === 3 || road.distance < road.segment.width/2+8) continue;
            const yaw = Math.atan2(road.x-x, z-road.z);
            let shape;
            mesh.at(x,this.geo.height(x,z),z,yaw,() => { shape = Models.house(mesh,random,dense,low); });
            boxes.push({ x,z,yaw,...shape });
            this.residentialYard(mesh,boxes,{x,z,yaw,...shape},road,low);
          }
        }
      }
      for (let i = 5; i < CHUNK; i += urban ? 15 : 12) {
        for (let j = 6; j < CHUNK; j += urban ? 15 : 12) {
          const x = x0+i+(random()-.5)*9;
          const z = z0+j+(random()-.5)*9;
          if (random() < (urban ? .63-fringe*.35 : .22) || this.exclusion(x,z,3) || this.geo.wet(x,z)) continue;
          const road = this.geo.nearest(x,z,12);
          if (road && road.distance < road.segment.width/2+(urban ? 3.2 : 5)) continue;
          if (boxes.some((box) => contains(box,x,z,.7))) continue;
          const y=this.geo.height(x,z);
          const rise=y-(this.geo.height(x+13,z)+this.geo.height(x-13,z)+this.geo.height(x,z+13)+this.geo.height(x,z-13))*.25;
          const h=((urban ? 4.7 : 5.6) + random()*(urban ? 9 : 12))*Math.max(.77,1-Math.max(0,rise)*.055);
          const birch = random() < (urban ? .36 : .17);
          const clustered=!urban && Math.sin(x*.031+z*.026)+Math.cos(x*.009-z*.014)>.62;
          mesh.at(x,y,z,random()*6.28,()=> (birch?Models.birch:Models.pine)(mesh,h,random,low,clustered));
          if(!urban || low){
            const radius=Math.max(.31,h*(clustered?.087:.058));
            const rim=[];
            for(let j=0;j<7;j++){
              const a=j*Math.PI*2/7,px=x+Math.cos(a)*radius,pz=z+Math.sin(a)*radius;
              rim.push([px,this.geo.height(px,pz)+.030,pz]);
            }
            for(let j=0;j<rim.length;j++)mesh.triangle([x,y+.03,z],rim[j],rim[(j+1)%rim.length],color(clustered?'#646c50':'#72805b'),M.grass);
          }
          const sample=Math.abs(Math.floor(x*3+z*7))%9;
          if(!urban && sample<3){
            const slope=Math.atan2(this.geo.height(x+2,z)-this.geo.height(x-2,z),this.geo.height(x,z-2)-this.geo.height(x,z+2));
            mesh.at(x,y,z,slope,()=>{
              mesh.floor(-.88,.025,-.58,1.76,1.16,birch?color('#ac9862'):color('#74694c'),M.grass);
              if(birch && !low)for(let j=0;j<8;j++){const a=j*2.4,s=.22+j*.089,lx=Math.cos(a)*s,lz=Math.sin(a)*s;mesh.triangle([lx-.054,.029,lz],[lx+.075,.036,lz+.027],[lx+.012,.031,lz+.081],color(j%3?'#b7a050':'#ae8953'));}
              if(sample===0){
                Models.beam(mesh,[-.22,.13,.63],[1.35,.105,1.02],.18,color('#837154'),M.bark);
                const height=.23+Math.abs(Math.sin(x+z))*.22;
                mesh.round(.89,.025,-.32,.203,.18,height,color('#8d795f'),M.bark,7);
                for(const [k,r] of [.161,.127,.095,.067].entries())mesh.round(.89,.026+height+k*.003,-.32,r,r,.003,color(k%2?'#a59172':'#bca789'),-1,9);
                for(let i=0;i<3;i++){
                  const a=i*2.1;Models.beam(mesh,[.89,.12,-.32],[.89+Math.sin(a)*.42,.026,-.32+Math.cos(a)*.40],.078,color('#797057'),M.bark);
                }
                mesh.ellipsoid(.49,.047,.77,.56,.019,.22,color('#5e624f'),-1,8,3);
                mesh.ellipsoid(-.39,.06,-.38,.29,.13,.21,color('#858576'),M.granite,7,4);
                mesh.ellipsoid(-.47,.10,-.38,.20,.065,.16,color('#697451'),M.grass,8,3);
              }else if(!low) for(let j=0;j<(rise<0?8:4);j++){
                const t=j*1.43;mesh.triangle([.21,.035,.28],[.21+Math.cos(t)*.34,.42,.28+Math.sin(t)*.34],[.28,.09,.37],color('#657650'));
              }
            });
          }
          if (!low && (urban || dist < 4500)) {
            softShadow(mesh,x-h*.22,z+h*.28,h*.16,h*.13,(a,b) => this.geo.height(a,b)+.031);
          }
          boxes.push({ x,z,yaw:0,w:Math.max(.5,h*.09),d:Math.max(.5,h*.09) });
        }
      }
      // Keep one GPU buffer per tile. Software renderers can skip whole street
      // sections behind the camera, including their matching shadow casters.
      const batches=[];
      if(this.renderer.software){
        const groups=new Map(),source=mesh.data;
        for(let offset=0;offset<source.length;offset+=36){
          const x=(source[offset]+source[offset+12]+source[offset+24])/3,z=(source[offset+2]+source[offset+14]+source[offset+26])/3;
          const key=Math.floor(x/48)+','+Math.floor(z/48);let group=groups.get(key);
          if(!group){group={triangles:[],x0:Infinity,z0:Infinity,x1:-Infinity,z1:-Infinity};groups.set(key,group);}
          group.triangles.push(offset);
          for(let v=offset;v<offset+36;v+=12){group.x0=Math.min(group.x0,source[v]);group.x1=Math.max(group.x1,source[v]);group.z0=Math.min(group.z0,source[v+2]);group.z1=Math.max(group.z1,source[v+2]);}
        }
        const sorted=new Float32Array(source.length);let cursor=0;
        for(const group of groups.values()){
          const first=cursor/12;for(const offset of group.triangles)for(let i=0;i<36;i++)sorted[cursor++]=source[offset+i];
          batches.push({first,count:cursor/12-first,x:(group.x0+group.x1)/2,z:(group.z0+group.z1)/2,radius:Math.hypot(group.x1-group.x0,group.z1-group.z0)/2+1});
        }
        mesh.data=sorted;
      }
      const collisionCells=new Grid(12);
      for(const box of boxes){const reach=Math.hypot(box.w,box.d)/2+2;collisionCells.add(box,box.x-reach,box.z-reach,box.x+reach,box.z+reach);}
      const tile = { ix,iz,boxes,batches,collisionCells,mesh:this.renderer.upload(mesh) };
      this.tiles.set(id,tile);
      return tile;
    }

    buildBackdrop(ix, iz) {
      const id = ix + ',' + iz;
      if (this.backdrops.has(id)) return;
      const mesh = new Mesh();
      this.terrain(mesh,ix*BACKDROP,iz*BACKDROP,BACKDROP,12,true);
      const r=rng(ix*19391+iz*22079);
      for(let j=0;j<36;j++){
        const x=(ix+r())*BACKDROP,z=(iz+r())*BACKDROP;
        if(this.geo.wet(x,z) || this.geo.nearest(x,z,23) || this.exclusion(x,z,30))continue;
        const y=this.geo.height(x,z)-.60,h=6+r()*8;
        for(const angle of [0,1.57])mesh.at(x,y,z,angle,()=>{
          mesh.triangle([-h*.19,0,0],[0,h,0],[h*.20,0,0],color('#50694f'));
        });
      }
      const first = this.renderer.upload(mesh);
      const water = new Mesh();
      this.wetland(water,ix*BACKDROP,iz*BACKDROP,BACKDROP);
      this.backdrops.set(id,{ ix,iz,mesh:first,water:this.renderer.upload(water) });
    }

    *arrivalTiles(x,z) {
      this.prepareMarketBlocks(x,z);
      const at=regionView(x,z),bx=Math.floor(x/BACKDROP),bz=Math.floor(z/BACKDROP);
      for(const [i,j] of [[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[1,-1],[-1,1]]){
        if(!this.tiles.has(ND.key(at.x0+i,at.z0+j))){this.buildTile(at.x0+i,at.z0+j);yield;}
        if(!this.backdrops.has(ND.key(bx+i,bz+j))){this.buildBackdrop(bx+i,bz+j);yield;}
      }
      this.traffic=[];this.deer=null;this.wildlifeTimer=6.5;
    }

    warm(x,z) {
      const tiles=this.arrivalTiles(x,z);
      while(!tiles.next().done){/* A synchronous caller needs collisions immediately. */}
    }

    async warmDuringTrip(x,z) {
      await new Promise(requestAnimationFrame);
      let start=performance.now();
      for(const _ of this.arrivalTiles(x,z)){
        if(performance.now()-start>=5){
          await new Promise(requestAnimationFrame);
          start=performance.now();
        }
      }
    }

    refreshQuality(x,z) {
      const {traffic,deer,wildlifeTimer}=this;
      for (const tile of this.tiles.values()) this.renderer.release(tile.mesh);
      this.tiles.clear();
      this.recent = null;
      this.warm(x,z);
      Object.assign(this,{traffic,deer,wildlifeTimer});
    }

    stream(x,z,heading=null,route=null) {
      const at = regionView(x,z);
      const cx = Math.floor(x/BACKDROP);
      const cz = Math.floor(z/BACKDROP);
      const tileId = at.x0 + ',' + at.z0;
      if (tileId !== this.recent) {
        this.prepareMarketBlocks(x,z);
        this.recent = tileId;
        // The software draw distance fits inside the eight adjoining tiles.
        const reach = this.renderer.low || this.renderer.software ? 1 : 3;
        const near = [];
        for (let i = -reach; i <= reach; i++) {
          for (let j = -reach; j <= reach; j++) {
            if (Math.hypot(i,j) > 3.65) continue;
            if (!this.tiles.has(ND.key(at.x0+i,at.z0+j))) near.push([at.x0+i,at.z0+j,i*i+j*j-(heading===null?0:(i*Math.sin(heading)-j*Math.cos(heading))*.58)]);
          }
        }
        if(route?.path?.length && heading!==null){
          let nearest=0,best=Infinity;for(let i=0;i<route.path.length;i++){
            const p=route.path[i],d=(p.x-x)**2+(p.z-z)**2;if(d<best){nearest=i;best=d;}
          }
          const shore=route.path.slice(nearest,nearest+18).find(p=>this.geo.water.area(p.x-70,p.z-70,p.x+70,p.z+70).size);
          if(shore){const sx=Math.floor(shore.x/CHUNK),sz=Math.floor(shore.z/CHUNK);for(const tile of near)if(tile[0]===sx && tile[1]===sz)tile[2]-=3.5;}
        }
        this.pending = near.sort((a,b) => a[2]-b[2]);
        for (const [id,tile] of this.tiles) {
          if (Math.abs(tile.ix-at.x0) <= reach+1 && Math.abs(tile.iz-at.z0) <= reach+1) continue;
          this.renderer.release(tile.mesh);
          this.tiles.delete(id);
        }
        for (const [id,tile] of this.backdrops) {
          if (Math.abs(tile.ix-cx) <= 2 && Math.abs(tile.iz-cz) <= 2) continue;
          this.renderer.release(tile.mesh);
          this.renderer.release(tile.water);
          this.backdrops.delete(id);
        }
      }
      if (this.pending.length) {
        const [i,j] = this.pending.shift();
        this.buildTile(i,j);
      } else {
        for (const [i,j] of [[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1],[-2,0],[2,0],[0,-2],[0,2]]) {
          if (this.renderer.low && (Math.abs(i)>1 || Math.abs(j)>1)) break;
          if (this.backdrops.has(ND.key(cx+i,cz+j))) continue;
          this.buildBackdrop(cx+i,cz+j);
          break;
        }
      }
    }

    stridePose(actor,phase,seconds) {
      if (actor.poseAt===seconds) return actor.poseValue;
      const dt=Math.min(.12,Math.max(0,seconds-(actor.poseAt??seconds)));
      const target=actor.walking?Math.sin(phase):0;
      const pose=(actor.strideBlend||0)+(target-(actor.strideBlend||0))*(1-Math.exp(-dt*(actor.walking?18:8)));
      actor.poseAt=seconds;actor.strideBlend=pose;
      // Bounded cache of articulated keyframes shared by the color and shadow passes.
      actor.poseValue=Math.round(pose*4)/4;
      return actor.poseValue;
    }

    actor(id,pose = 0,profile = ND.agents[id],gesture='',seconds=0) {
      const phone=id==='malcolm'?Models.phoneActivity(seconds):'';
      if(phone && gesture!=='seated' && gesture!=='distance' && gesture!=='run')gesture='';
      if(gesture==='distance')pose=Math.round(pose);
      else if(gesture && gesture!=='run')pose=0;
      if(this.renderer.software)pose=Math.round(pose*2)/2;
      const style=id===this.wardrobeAgent?this.wardrobeStyle:'';
      const look={'style-suit':['suit','#343d46'],'style-blazer':['blazer','#2e506d'],'style-jacket':['vest','#36614d']}[style];
      if(look)profile={...profile,outfit:look[0],shirt:look[1]};
      const key=id+':'+pose+':'+gesture+':'+phone+':'+(style||'');
      let cached=this.actorMeshes.get(key);
      if(cached) {
        this.actorMeshes.delete(key);
      } else {
        const running=gesture==='run',mesh=Models.person(profile,running?pose*1.38:pose,running?'':gesture,phone);
        if(running)for(let i=0;i<mesh.data.length;i+=12){
          const torsoHeight=Math.max(0,mesh.data[i+1]-.67);
          mesh.data[i+2]-=torsoHeight*.14;
        }
        cached=this.renderer.upload(mesh);
        this.actorMeshBytes+=mesh.data.length*4;
        // Every outfit and animation pose has a GPU buffer. Evict the least
        // recently drawn poses as the player moves between groups of characters.
        while(this.actorMeshBytes>this.actorMeshLimit && this.actorMeshes.size){
          const oldest=this.actorMeshes.keys().next().value;
          const unused=this.actorMeshes.get(oldest);
          this.actorMeshes.delete(oldest);
          this.actorMeshBytes-=unused.count*48;
          this.renderer.release(unused);
        }
      }
      this.actorMeshes.set(key,cached);
      return cached;
    }

    drawHandset(camera,seconds) {
      const activity=Models.phoneActivity(seconds);
      this.handsetViews??=new Map();
      if(!this.handsetViews.has(activity))this.handsetViews.set(activity,this.renderer.upload(Models.phoneInHand(activity)));
      const reach=.57,side=reach*camera.aspect*.54/camera.zoom,drop=reach*.63/camera.zoom;
      const at=camera.eye.map((v,i)=>v+camera.forward[i]*reach+camera.right[i]*side-camera.up[i]*drop);
      this.renderer.draw(this.handsetViews.get(activity),...at,Math.atan2(camera.forward[0],-camera.forward[2]));
    }

    testFixture(id,key) {
      this.fixtureTests??=new Map();
      const k=id+':'+key;
      this.fixtureTests.set(k,!this.fixtureTests.get(k));
    }

    drawThermostat(lot){
      if(lot.id!=='hoyt')return;
      const adjusted=Boolean(this.fixtureTests?.get('hoyt:kitchen'));
      for(const [i,n] of (adjusted?[6,9]:[6,7]).entries()){
        const p=toWorld(lot,lot.w/2-.34,-1.81+i*.057);
        this.renderer.draw(this.dashDigits[n],p.x,lot.y+1.37,p.z,lot.yaw+Math.PI/2);
      }
    }

    drawCabinet(lot,seconds) {
      if(lot.id==='office')return;
      this.cabinetMeshes??=new Map();
      if(!this.cabinetMeshes.has(lot.id)){
        const m=new Mesh(),wood=color(({cabin:'#895931',range:'#81988a',duluth:'#e8dcc6',hoyt:'#a5b3b1'})[lot.id]||'#bdab91');
        m.box(0,.18,0,.581,.62,.04,wood,M.oak);
        m.box(.26,.716,.044,.22,.032,.04,color('#a89e89'));
        m.box(.26,.737,.081,.21,.006,.009,color('#d7caae'));
        this.cabinetMeshes.set(lot.id,this.renderer.upload(m));
      }
      const k=lot.id+':kitchen',target=this.fixtureTests?.get(k)?1.44:0;
      const dt=Math.min(.10,Math.max(0,seconds-(lot.cabinetTime??seconds)));
      lot.cabinetTime=seconds;lot.cabinetAngle=(lot.cabinetAngle||0)+(target-(lot.cabinetAngle||0))*(1-Math.exp(-dt*7));
      const pt=toWorld(lot,lot.w/2-2.8+.033+2*.646,-lot.d/2+.813);
      this.renderer.draw(this.cabinetMeshes.get(lot.id),pt.x,lot.y,pt.z,lot.yaw+lot.cabinetAngle);
      if(lot.cabinetAngle>.30){
        if(!this.cabinetLight){
          const light=new Mesh();
          for(let k=0;k<5;k++)light.quad([.012,.170,-.02-k*.085],[.554,.170,-.02-k*.085],[.539-k*.045,.170,-.105-k*.085],[.026+k*.024,.170,-.105-k*.085],color(['#e2d5b6','#d9cdb0','#d5c9a9','#c8bc9e','#b9ac90'][k]),M.oak);
          this.cabinetLight=this.renderer.upload(light);
        }
        this.renderer.draw(this.cabinetLight,pt.x,lot.y,pt.z,lot.yaw);
      }
    }

    drawSash(lot,seconds) {
      if (!['ramble','range'].includes(lot.id)) return;
      if (!this.sashMesh) {
        const m=new Mesh(),trim=color('#d5ccaf');
        m.box(-.94,0,0,1.88,.055,.044,trim);
        for(const x of [-.94,.89])m.box(x,.055,0,.05,.43,.045,trim);
        m.box(-.94,.48,0,1.88,.04,.042,trim);
        this.sashMesh=this.renderer.upload(m);
      }
      const k=lot.id+':living',target=this.fixtureTests?.get(k)?(lot.id==='range'?.10:.40):0;
      const dt=Math.min(.1,Math.max(0,seconds-(lot.sashTime??seconds)));
      lot.sashTime=seconds;lot.sashOpen=(lot.sashOpen||0)+(target-(lot.sashOpen||0))*(1-Math.exp(-dt*7));
      const pt=toWorld(lot,-lot.w*.27,-lot.d/2+.37);
      this.renderer.draw(this.sashMesh,pt.x,lot.y+.947+lot.sashOpen,pt.z,lot.yaw);
    }

    evidenceModel(key) {
      const size=key==='roof'?'roof':key==='rear'?'wall':'fixture';
      this.evidenceMeshes??=new Map();
      const cacheKey=size+(this.renderer.low?'-low':'-full');
      if(!this.evidenceMeshes.has(cacheKey)){
        const mesh=new Mesh(),tint=color('#e8b757');
        const width=size==='roof'?.45:size==='wall'?.55:.22,height=size==='wall'?.33:.18;
        for(const sx of [-1,1])for(const sy of [-1,1]){
          const x=sx*width,y=sy*height;
          for(const [endX,endY] of [[x-sx*width*.36,y],[x,y-sy*height*.45]]){
            Models.beam(mesh,[x,y,0],[endX,endY,0],this.renderer.low?.047:.035,color('#252d2b'));
            Models.beam(mesh,[x,y,-.028],[endX,endY,-.028],this.renderer.low?.030:.022,tint,M.lamp);
          }
        }
        mesh.box(-.019,height+.04,0,.038,.36,.038,color('#e9cd88'),M.lamp);
        this.evidenceMeshes.set(cacheKey,this.renderer.upload(mesh));
      }
      return this.evidenceMeshes.get(cacheKey);
    }

    contactShadow(player){
      if(!this.footShadow){
        const shadow=new Mesh();
        shadow.ellipsoid(0,.005,0,.24,.005,.17,color('#67685d'),M.shade,12,3);
        this.footShadow=this.renderer.upload(shadow);
      }
      this.renderer.draw(this.footShadow,player.x,this.height(player.x,player.z)+.009,player.z,player.yaw);
    }

    drawPlayerRing(guide,p,seconds,reduced){
      if(!guide)return;
      if(!this.playerRing){
        const mesh=new Mesh();
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8;mesh.at(Math.sin(a)*.46,0,Math.cos(a)*.46,-a,()=>mesh.floor(-.075,0,-.021,.15,.042,color('#80cfc0'),M.lamp));
        }
        this.playerRing=this.renderer.upload(mesh);
      }
      const height=this.height(p.x,p.z)+.042;
      this.renderer.draw(this.playerRing,p.x,height,p.z,reduced?0:seconds*.42);
      if(!this.faceArrow){
        const arrow=new Mesh();arrow.triangle([-.13,0,-.42],[.13,0,-.42],[0,0,-.74],color('#fff2c1'),M.lamp);this.faceArrow=this.renderer.upload(arrow);
      }
      this.renderer.draw(this.faceArrow,p.x,height+.003,p.z,p.yaw);
    }

    drawTourPath(guide) {
      if(this.floorRoute!==guide){
        if(this.floorMesh)this.renderer.release(this.floorMesh);
        this.floorRoute=guide;this.floorMesh=null;
        if(guide?.path.length){
          const mesh=new Mesh(),tint=color('#e8b757');
          let from=guide.start,offset=.16;
          for(const to of guide.path){
            const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);
            if(!len)continue;
            for(;offset<len;offset+=.46){
              const x=from.x+dx*offset/len,z=from.z+dz*offset/len;
              mesh.at(x-guide.start.x,this.height(x,z)-guide.site.y+.042,z-guide.start.z,Math.atan2(dx,-dz),()=>{
                mesh.floor(-.047,0,-.11,.094,.22,tint,M.lamp);
              });
            }
            offset-=len;from=to;
          }
          const site=guide.site,fromZ=local(site,guide.start.x,guide.start.z)[1],toZ=local(site,guide.target.x,guide.target.z)[1];
          if(!guide.viaStairs && (fromZ-site.partitionZ)*(toZ-site.partitionZ)<0){
            const pt=toWorld(site,site.hallX,site.partitionZ);
            mesh.at(pt.x-guide.start.x,.03,pt.z-guide.start.z,site.yaw,()=>{
              for(const edge of [-1.20,1.20])mesh.box(edge,0,-.10,.035,2.26,.20,tint,M.lamp);
              mesh.floor(-1.20,0,-.12,2.4,.24,tint,M.lamp);
            });
          }
          if(guide.note[0]==='roof' && !guide.viaStairs){
            if(this.interiorAt(guide.start.x,guide.start.z)===guide.site){
              const point=ND.toWorld(guide.site,0,-guide.site.d/2+.23);
              mesh.at(point.x-guide.start.x,.02,point.z-guide.start.z,guide.site.yaw,()=>{
                for(const side of [-1.08,1.08])mesh.box(side-.024,0,0,.048,2.05,.055,tint,M.lamp);
                mesh.box(-1.10,2.03,0,2.20,.05,.055,tint,M.lamp);
              });
            }
            const yard=guide.target;
            for(let i=0;i<16;i++){
              const angle=i*Math.PI/8,x=yard.x+.80*Math.sin(angle),z=yard.z+.80*Math.cos(angle);
              mesh.at(x-guide.start.x,this.height(x,z)-guide.site.y+.045,z-guide.start.z,-angle,()=>{
                mesh.floor(-.12,0,-.045,.24,.09,color('#f5bd57'),M.lamp);
              });
            }
          }
          if(mesh.data.length)this.floorMesh=this.renderer.upload(mesh);
        }
      }
      if(this.floorMesh)this.renderer.draw(this.floorMesh,guide.start.x,guide.site.y,guide.start.z);
    }

    drawEvidence(target,camera) {
      if(!target?.evidence || !visibleFrom(camera,target.x,target.z,1.4))return;
      const facing=Math.atan2(camera.eye[0]-target.x,target.z-camera.eye[2]);
      if(target.subtle){
        if(!this.hairline){const m=new Mesh(),t=color('#685d53');m.quad([-.12,0,0],[-.11,.01,0],[.034,.047,0],[.024,.04,0],t);m.quad([.024,.04,0],[.034,.047,0],[.12,.086,0],[.11,.083,0],t);this.hairline=this.renderer.upload(m);}
        this.renderer.draw(this.hairline,target.x,target.y+target.markerHeight,target.z,facing);return;
      }
      this.renderer.draw(this.evidenceModel(target.key),target.x,target.y+target.markerHeight,target.z,facing);
    }

    evidence(lot,key) {
      const front=-lot.d/2;
      const anchors={
        ramble:{living:[-lot.w*.27,front+.28,1.05],kitchen:[lot.w/2-1.4,front+.75,.99],rear:[-.48,lot.d/2-.31,.58]},
        range:{kitchen:[lot.w/2-1.80,lot.partitionZ-.20,1.37],roof:[2.84,1.6,2.74+1.68*(1-2.84/(lot.w/2+.32))+.18],rear:[-.29,lot.d/2-.79,.073]},
        cabin:{kitchen:[.83,front+.79,.55],rear:[-.13,lot.d/2-.31,1.36]},
        hoyt:{rear:[.48,lot.d/2-.36,1.17],kitchen:[lot.w/2-.32,-1.82,1.41]}
      };
      const a=anchors[lot.id]?.[key];
      return a?{...toWorld(lot,a[0],a[1]),y:lot.y,markerHeight:a[2]}:null;
    }

    walkPoints(lot) {
      return {
        living: ND.toWorld(lot,-lot.w*.27,-lot.d/2+2.03),
        kitchen: ND.toWorld(lot,lot.w*.26,-2.1),
        rear: ND.toWorld(lot,-.30,lot.d/2-1.72),
        roof: ND.toWorld(lot,-1.28,-lot.d/2-3.78),
      };
    }

    standingSpot(center,others,minimum=0,canReach=null) {
      const room=this.interiorAt(center.x,center.z);
      for (const radius of [0,1.18,1.60,2.15,2.75,3.40]) {
        if (radius<minimum) continue;
        for (let i=0;i<(radius?12:1);i++) {
          const a=i*Math.PI/6;
          const p={x:center.x+radius*Math.cos(a),z:center.z+radius*Math.sin(a)};
          if (this.interiorAt(p.x,p.z)!==room || !this.allowed(p.x,p.z,room?.33:.28,false)) continue;
          const floor=this.height(p.x,p.z);
          if(Math.abs(this.height(p.x+.11,p.z)-floor)>.075 || Math.abs(this.height(p.x-.11,p.z)-floor)>.075)continue;
          if (others.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<.92) || (canReach && !canReach(p))) continue;
          return p;
        }
      }
      return null;
    }

    clearMarkerSpace(markers,player,dt) {
      const people=[...this.people,...(this.storyCast?.values()||[]),this.visitor,this.walkInActor,
        this.rival,this.coordinator,this.newHire].filter(person=>person && !person.late && person.id!==player.agent);
      for (const person of people) {
        if (!person.yieldTo) {
          const marker=markers.find(p=>Math.hypot(p.x-person.x,p.z-person.z)<1.26);
          if (!marker)continue;
          const others=[player,...people.filter(o=>o!==person)];
          const clear=p=>this.clearPath(person,p,.19) && markers.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>1.35);
          person.yieldTo=this.standingSpot(person,others,1.5,clear) || this.standingSpot(marker,others,1.5,clear);
          if(person.yieldTo){
            person.seated=false;
            if(person===this.walkInActor)person.progress=1;
          }
        }
        if (!person.yieldTo) continue;
        const dx=person.yieldTo.x-person.x,dz=person.yieldTo.z-person.z;
        const span=Math.hypot(dx,dz),step=Math.min(span,dt*4.3);
        if (span>.001) {
          person.x+=dx*step/span;person.z+=dz*step/span;
          person.y=this.height(person.x,person.z);
          person.yaw=Math.atan2(dx,-dz);person.steps=(person.steps||0)+step*5;person.walking=true;
        }
        if (step>=span) {person.yieldTo=null;person.route=[];person.dwell=Math.max(person.dwell||0,2);}
      }
    }

    walkingRoute(lot,from,target,reach,canStep=null) {
      const step = canStep?.32:.40;
      const start = local(lot,from.x,from.z);
      const queue = [{point:from,i:0,j:0,parent:null}];
      const seen = new Set(['0,0']);
      for (let at=0;at<queue.length;at++) {
        const node = queue[at];
        if (Math.hypot(node.point.x-target.x,node.point.z-target.z)<=reach && this.canSee(node.point,target) &&
          (!canStep || this.interiorAt(node.point.x,node.point.z)===this.interiorAt(target.x,target.z))) {
          const path = [];
          for (let leg=node;leg.parent;leg=leg.parent) path.push(leg.point);
          return path.reverse();
        }
        for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const i=node.i+di,j=node.j+dj,key=i+','+j;
          if (seen.has(key)) continue;
          seen.add(key);
          const x=start[0]+i*step,z=start[1]+j*step;
          const margin=canStep?10:2;
          if (Math.abs(x)>lot.w/2+margin || z < -lot.d/2-margin-3 || z>lot.d/2+margin) continue;
          const point=toWorld(lot,x,z);
          if (canStep ? !canStep(point.x,point.z) || !canStep((point.x+node.point.x)/2,(point.z+node.point.z)/2) : this.collides(point.x,point.z,.24)) continue;
          queue.push({point,i,j,parent:node});
        }
      }
      return [];
    }

    updateVisitor(career, player, driving, dt = 0) {
      const file = career.file;
      const lot = this.features[file.id];
      const { stage } = career.record;
      const office=this.features.office;
      if(Math.hypot(player.x-office.x,player.z-office.z)<32){
        const launch=career.walkIn;
        if(!launch)this.walkInActor=null;
        else{
          if(this.walkInActor?.arrival!==launch.arrives)this.walkInActor={...ND.visitors.hoyt,id:'walk-in',name:launch.name,title:launch.fromRival?'Split Pine client':'Walk-in prospect',arrival:launch.arrives,progress:0,steps:0};
          const actor=this.walkInActor;
          if(actor.progress<1 && !actor.yieldTo){actor.progress=Math.min(1,actor.progress+dt*.46);
          const spot=toWorld(office,0,-office.d/2-.4+2.65*actor.progress);
          Object.assign(actor,spot,{y:this.height(spot.x,spot.z),yaw:office.yaw+Math.PI,walking:actor.progress<1,steps:actor.progress*3});}
        }
      }else this.walkInActor=null;
      this.showDog=(file.id==='cabin' || file.marketSlot && file.id.length%4===0) && ['booked','tour','sign'].includes(stage)?{site:lot,client:file.client,calm:lot.setback>=8,treat:career.record.dogTreat}:null;
      this.appointmentSoon=Math.abs(career.state.minute-(stage==='inspection'?career.record.inspectAt:career.record.showAt))<=20;
      if(!driving && career.record.contestedAt===career.record.showAt && Number.isFinite(career.record.contestedAt) &&
        ['booked','tour'].includes(stage) && Math.hypot(player.x-lot.x,player.z-lot.z)<50) {
        const pt=toWorld(lot,-2.1,-lot.d/2-1.3);
        const agent=ND.splitPine[career.record.contest?.index??(career.day.index+ND.files.indexOf(file))%ND.splitPine.length];
        if(this.rival?.site!==lot.id || this.rival?.id!==agent.id)this.rival={...ND.visitors.range,...agent,...pt,site:lot.id,y:this.height(pt.x,pt.z),yaw:lot.yaw,steps:0};
      }else this.rival=null;
      if(this.handoff && (this.handoff.site!==file.id || stage!=='sign' || driving || Math.hypot(player.x-this.handoff.client.x,player.z-this.handoff.client.z)>8))this.handoff=null;
      if(this.handoff){this.visitor=this.handoff.client;return;}
      const showing = ['booked','tour','offer','inspection'].includes(stage);
      if (!showing || driving || Math.hypot(player.x-lot.x,player.z-lot.z)>45) {
        this.visitor = null;
        return;
      }
      const type = stage==='inspection' ? 'inspector' : file.id;
      const profile = ND.visitors[type];
      const indoor = stage!=='booked' && contains(lot,player.x,player.z,-.10);
      if (this.visitor?.id!==profile.id || this.visitor.site!==lot.id || this.visitor.indoor!==indoor) {
        const z = indoor ? -lot.d/2+1.35 : -lot.d/2-1.62;
        const farSide = local(lot,lot.parking.x,lot.parking.z)[0]>0 ? -1 : 1;
        const clear = (p) => this.allowed(p.x,p.z,.23,false) && Math.hypot(player.x-p.x,player.z-p.z)>=2;
        const options = (indoor ? [2.55,-2.55,3.14,-3.14] : [2.06,2.46,-2.06,-2.46].map((x)=>x*farSide))
          .map((x)=>toWorld(lot,x,z));
        const position = options.find(clear) || options.find((p)=>this.allowed(p.x,p.z,.23,false));
        if (!position) { this.visitor = null; return; }
        this.visitor = {...profile,...position,site:lot.id,indoor,y:this.height(position.x,position.z),yaw:lot.yaw,
          steps:0,walking:false,trail:[],leading:this.leadClient===career.visitorKey()};
      }
      const visitor = this.visitor;
      visitor.walking = false;
      if (!dt || visitor.yieldTo) return;
      const gap=Math.hypot(player.x-visitor.x,player.z-visitor.z);
      if (gap<2.05 && (!visitor.retrySpace || gap<visitor.retrySpace-.20)) {
        const room=this.interiorAt(visitor.x,visitor.z);
        const away=this.standingSpot(player,[...this.people,player],2,p=>
          this.interiorAt(p.x,p.z)===room && this.clearPath(visitor,p,.24) &&
          Math.abs(local(lot,p.x,p.z)[0]-lot.hallX)>.80);
        if (away){visitor.yieldTo=away;visitor.route=[];visitor.retrySpace=0;return;}
        visitor.retrySpace=gap;
      } else if(gap>2.35) visitor.retrySpace=0;
      if(visitor.waitHere && stage==='tour')return;
      if (stage==='tour' || (stage==='inspection' && career.record.inspectionWalk && indoor)) {
        const points=this.walkPoints(lot);
        const next=stage==='tour' ? file.notes.find(n=>!career.record.notes.includes(n[0])) :
          file.notes.find(n=>n[0]===career.record.inspectionFocus) || file.notes.find(n=>n[3] && n[0]!=='roof') || ['rear'];
        if (!next) return;
        const station=!visitor.leading && stage==='tour' && indoor && !next[3]?'living':next[0];
        if (visitor.station!==station) {
          visitor.station=station;
          const marker=points[station];
          const side=this.standingSpot(marker,[player,...this.people.filter(o=>!o.late && o.id!==player.agent)],1.5,
            p=>{const [lx,lz]=local(lot,p.x,p.z);return this.clearPath(marker,p,.16) && Math.hypot(p.x-player.x,p.z-player.z)>=2 && (Math.abs(lx)>1.32 || Math.abs(lz+lot.d/2)>1.50);});
          visitor.route=side ? this.walkingRoute(lot,visitor,side,.30) : [];
        }
        const point = visitor.route[0];
        if (!point) return;
        const dx=point.x-visitor.x,dz=point.z-visitor.z;
        const distance=Math.hypot(dx,dz);
        const aimYaw=Math.atan2(dx,-dz),diff=Math.atan2(Math.sin(aimYaw-visitor.yaw),Math.cos(aimYaw-visitor.yaw));
        if(Math.abs(diff)>1.05){visitor.yaw+=diff*(1-Math.exp(-dt*10));visitor.turning=true;return;}
        visitor.turning=false;
        const step=Math.min(dt*1.9,distance);
        if (distance>.001) {
          const x=visitor.x+dx*step/distance,z=visitor.z+dz*step/distance;
          const nextGap=Math.hypot(player.x-x,player.z-z);
          if(!visitor.leading && nextGap<2.12 && nextGap<gap){
            if(stage==='inspection' && career.record.inspectionWalk){
              const clear=this.standingSpot(visitor,[player],.8,p=>this.clearPath(visitor,p,.24) && Math.hypot(p.x-player.x,p.z-player.z)>gap);
              if(clear){visitor.yieldTo=clear;visitor.station=null;visitor.route=[];}
            }
            return;
          }
          visitor.x=x;visitor.z=z;
          const aim=Math.atan2(dx,-dz),turn=Math.atan2(Math.sin(aim-visitor.yaw),Math.cos(aim-visitor.yaw));
          visitor.yaw+=turn*(1-Math.exp(-dt*(indoor?11:7)));
          visitor.steps+=step*(indoor?5.65:4.7);
          visitor.y=this.height(visitor.x,visitor.z);
          visitor.walking=true;
        }
        if (step>=distance) visitor.route.shift();
        return;
      }
      if (!visitor.indoor) return;
      const trail = visitor.trail;
      const latest = trail.at(-1);
      if (!latest || Math.hypot(player.x-latest.x,player.z-latest.z)>.48) {
        trail.push({x:player.x,z:player.z});
        if (trail.length>30) trail.shift();
      }
      while (trail.length>1 && Math.hypot(visitor.x-trail[0].x,visitor.z-trail[0].z)<.23) trail.shift();
      if (Math.hypot(player.x-visitor.x,player.z-visitor.z)<=2.05) return;
      const target = trail[0];
      const dx = target.x-visitor.x;
      const dz = target.z-visitor.z;
      const span = Math.hypot(dx,dz);
      if (span<.08) return;
      const step = Math.min(span,dt*1.9);
      const x = visitor.x+dx/span*step;
      const z = visitor.z+dz/span*step;
      for (const [px,pz] of [[x,z],[x,visitor.z],[visitor.x,z]]) {
        if (Math.hypot(px-player.x,pz-player.z)<2 || !contains(lot,px,pz,-.14) || !this.allowed(px,pz,.20,false)) continue;
        const moved = Math.hypot(px-visitor.x,pz-visitor.z);
        if (moved<.001) continue;
        visitor.yaw = Math.atan2(px-visitor.x,visitor.z-pz);
        Object.assign(visitor,{x:px,z:pz,y:lot.y,walking:true,steps:visitor.steps+moved*(visitor.indoor?5.65:4.7)});
        break;
      }
    }

    placeBridger(visit) {
      const bridger = this.bridger;
      if (bridger.site!==visit.site) {
        const lot = this.features[visit.site];
        const point = visit.site==='office' ? this.bridgerDesk :
          { ...toWorld(lot,3.25,-lot.d/2-2.4), yaw:lot.yaw };
        const spot=this.standingSpot(point,this.people.filter(o=>o!==bridger && !o.late));
        Object.assign(bridger,point,spot,{
          site:visit.site,town:lot.town,y:this.height((spot||point).x,(spot||point).z),yieldTo:null,
        });
      }
      bridger.late = visit.late;
    }

    scheduleFor(person,hour){
      const office=person.base==='rapids';
      if(!office)return hour<12?'Morning site check':'Afternoon client visits';
      if(person.id==='liz' && hour<10)return 'Morning desk';
      if(person.id==='joel' && hour===10)return 'Coffee break';
      if(hour<10)return 'Morning files';
      if(hour<12)return person.name.length%2?'Client calls':'Team room';
      return hour<14?'Lunch break':'Afternoon paperwork';
    }

    updatePeople(player,dt,minute=480) {
      let wallBump;
      for (const person of this.people) {
        person.walking=false;
        const routine=this.scheduleFor(person,Math.floor(minute/60)%24);
        if(person.routine && person.routine!==routine && person.base==='rapids' && !person.seated && !['liz','gene','bridger'].includes(person.id)){
          const office=this.features.office,old={x:person.x,z:person.z},dest=toWorld(office,routine==='Coffee break'?-4.85:routine==='Team room'?2.55:-1.1,routine==='Coffee break'?2.6:routine==='Team room'?3.4:-.72);
          const target=this.standingSpot(dest,this.people.filter(p=>p!==person));
          if(target){const door=toWorld(office,0,1.3);person.path=this.clearPath(old,target,.23)?[target,old]:[door,target,door,old];person.leg=0;person.dwell=.25;}
        }
        person.routine=routine;
        const separation=Math.hypot(player.x-person.x,player.z-person.z);
        if(separation<4.5 && player.agent!==person.id && !person.walking){
          const aim=Math.atan2(player.x-person.x,person.z-player.z),change=Math.atan2(Math.sin(aim-person.yaw),Math.cos(aim-person.yaw));
          person.yaw+=change*(1-Math.exp(-dt*2.8));
        }
        const door=separation<3.2 && !person.seated && !person.yieldTo && this.interiorAt(person.x,person.z);
        if(door && Math.hypot(person.x-door.threshold.x,person.z-door.threshold.z)<2){
          person.yieldTo=this.standingSpot(person,[player,...this.people.filter(o=>o!==person)],1.18,q=>Math.hypot(q.x-door.threshold.x,q.z-door.threshold.z)>2 && this.clearPath(person,q,.22));
        }
        if(person.seated && this.brokerOffice && separation<3.4 && player.agent!==person.id){person.brokerGreeting=true;}
        else if(separation>4)person.brokerGreeting=false;
        if(person.seated){
          const home=this.features.office.yaw,aim=separation<3.6 && player.agent!==person.id?Math.atan2(player.x-person.x,person.z-player.z):home;
          const diff=Math.atan2(Math.sin(aim-person.yaw),Math.cos(aim-person.yaw));person.yaw+=diff*(1-Math.exp(-dt*4.2));this.deskChair.yaw=person.yaw;continue;
        }
        const gene=person.id==='gene';
        if (!person.path || person.yieldTo || player.agent===person.id || (!gene && separation<2.65) || separation>38) continue;
        person.dwell-=dt;
        if (person.dwell>0) continue;
        const point=person.path[person.leg];
        const dx=point.x-person.x;
        const dz=point.z-person.z;
        const distance=Math.hypot(dx,dz);
        if (distance<.075) {
          const atWall = gene && person.leg===0;
          person.leg=(person.leg+1)%person.path.length;
          person.dwell=gene ? (atWall?.35:3.6) : 5+person.leg*1.4;
          if (atWall && separation<5.5) wallBump=person;
          continue;
        }
        const pace=Math.min(1,dt*(gene?(person.leg===0?2.65:1.18):.84)/distance);
        const ahead={x:person.x+dx*pace,z:person.z+dz*pace};
        if (this.collides(ahead.x,ahead.z,.23) || this.people.some(other=>other!==person && !other.late &&
          other.id!==player.agent && Math.hypot(ahead.x-other.x,ahead.z-other.z)<.83)) {
          person.leg=(person.leg+1)%person.path.length;
          person.dwell=3;
          continue;
        }
        person.x+=dx*pace;
        person.z+=dz*pace;
        person.yaw=Math.atan2(dx,-dz);
        if (person.base!=='rapids') person.y=this.height(person.x,person.z);
        person.steps+=dt*(gene?10:5.6);
        person.walking=true;
      }
      return wallBump;
    }

    updateTraffic(player, dt) {
      const s = this.trafficSeed;
      const m = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
      this.traffic = this.traffic.filter((car) => m(car,player)< 355);
      if (this.traffic.length < (this.renderer.low?5:7) && s() < dt * 3.5) {
        const roads = [...this.geo.roads.area(player.x-310,player.z-310,player.x+310,player.z+310)]
          .filter((road) => road.type <= 2 && road.length > 15);
        const road = roads[Math.floor(s()*roads.length)];
        if (road && m(player,road.a) > 37 && m(player,road.a) < 300 && !this.traffic.some((car) => m(car,road.a) < 15)) {
          const flip = s() < .5;
          const [from,to] = flip ? [road.b,road.a] : [road.a,road.b];
          const minute=Math.floor((this.trafficMinute||0)%1440);
          const scheduled=/169/.test(road.name||'') && [420,720,960].some(t=>minute>=t && minute<t+45);
          const plow=this.winterPlow && road.name===this.favoriteRoad && !this.traffic.some(v=>v.plow);
          const truck=plow || (road.type<2 && (scheduled || s()<.30));
          this.traffic.push({ x:from.x,z:from.z,from,to,t:0,type:road.type,
            model:Math.floor(s()*this.trafficModels.length),yaw:road.heading+(flip?Math.PI:0),speed:0,
            plow,truck,kind:plow?'snowplow':truck?'logging truck':'traffic',w:truck?2.6:1.9,d:truck?10.8:4.06 });
        }
      }
      for (const car of this.traffic) {
        const length = Math.hypot(car.to.x-car.from.x,car.to.z-car.from.z);
        const hx = (car.to.x-car.from.x)/length;
        const hz = (car.to.z-car.from.z)/length;
        const ahead = (p) => {
          const dx = p.x-car.x;
          const dz = p.z-car.z;
          const fwd = dx*hx+dz*hz;
          return fwd > 0 && fwd < 12 && Math.abs(dx*hz-dz*hx) < 2.3;
        };
        const yielding=ahead(player) || (player.signal && m(car,player)<15 && Math.abs(Math.atan2(Math.sin(car.yaw-player.yaw),Math.cos(car.yaw-player.yaw)))<1.4);
        if (yielding && !car.yielding && car.speed>2) this.trafficHorn?.();
        const opposing=Math.sin(player.yaw)*hx-Math.cos(player.yaw)*hz<-.35;
        const givingRoom=yielding && opposing && m(car,player)<14;
        car.pullAside=(car.pullAside||0)+(Number(givingRoom)*1.35-(car.pullAside||0))*(1-Math.exp(-dt*(givingRoom?2:.6)));
        car.yielding=yielding;
        const gap = !yielding && !this.traffic.some((other) => car !== other && ahead(other));
        const junction=car.type===2 && car.to.edges?.length>=3;
        if(junction && length-car.t<5.5 && car.stoppedAt!==car.to){
          car.stopTime=(car.stopTime??1.2)-dt;
          if(car.stopTime<=0){car.stoppedAt=car.to;car.stopTime=null;}
        }
        const stopped=junction && car.stopTime>0;
        const target = gap && !stopped ? (car.truck?[14,10.5,7]:[19,14,9.5])[car.type] : 0;
        car.speed=gap && !stopped?car.speed+(target-car.speed)*Math.min(1,dt*1.5):Math.max(0,car.speed-dt*12);
        car.t += car.speed*dt;
        const along = Math.min(length,car.t);
        const offset = [3.5,2.3,1.75][car.type]+car.pullAside;
        car.x = car.from.x + hx*along - hz*offset;
        car.z = car.from.z + hz*along + hx*offset;
        car.yaw = Math.atan2(hx,-hz);
        if(car.plow){this.plowed??=new WeakSet();this.plowed.add(car.from);this.plowed.add(car.to);}
        if(car.truck){
          const yaw=car.trailerYaw??car.yaw,diff=Math.atan2(Math.sin(car.yaw-yaw),Math.cos(car.yaw-yaw));
          car.trailerYaw=yaw+diff*(1-Math.exp(-car.speed*dt/4.4));
          car.wheelPhase=((car.wheelPhase||0)+car.speed*dt/.51)%(2*Math.PI);
        }
        if (car.t >= length) {
          const edges = car.to.edges.filter((edge) => edge.type < 3 && edge.node !== car.from);
          const next = edges.sort((a,b) => {
            const score = (e) => ((e.node.x-car.to.x)*hx+(e.node.z-car.to.z)*hz)/e.length - e.type*.18;
            return score(b)-score(a);
          })[0];
          car.from = car.to;
          car.to = next?.node || (car.from.edges[0]?.node ?? car.from);
          car.type = Math.min(2,next?.type ?? car.type);
          car.t = 0;
        }
      }
    }

    updateWildlife(car,dt,driving) {
      const deer=this.deer;
      if (deer) {
        deer.age+=dt;
        const progress=clamp((deer.age-1.05)/4.8,0,1.23);
        deer.x=deer.startX+deer.dx*progress;
        deer.z=deer.startZ+deer.dz*progress;
        if (deer.age>7.18) this.deer=null;
        return;
      }
      if (!driving || car.speed<4.8) return;
      this.wildlifeTimer-=dt;
      if (this.wildlifeTimer>0) return;
      const [dx,,dz]=angle(car.yaw);
      const reach=Math.max(43,car.speed*2.8);
      const road=this.geo.nearest(car.x+dx*reach,car.z+dz*reach,24,(s)=>s.type<2);
      this.wildlifeTimer=road ? 18+this.trafficSeed()*12 : 3;
      if (!road) return;
      const side=this.trafficSeed()<.5?-1:1;
      const width=road.segment.width/2+3.0;
      const nx=Math.cos(road.heading)*side*width;
      const nz=Math.sin(road.heading)*side*width;
      const startX=road.x+nx;
      const startZ=road.z+nz;
      this.deer={x:startX,z:startZ,startX,startZ,dx:-2*nx,dz:-2*nz,
        yaw:Math.atan2(-nx,nz),age:0,kind:'deer crossing'};
    }

    roadBlocker(x,z) {
      if (this.deer && Math.hypot(x-this.deer.x,z-this.deer.z)<1.40) return this.deer;
      return this.traffic.find((car)=>contains(car,x,z,.86));
    }

    roadWarning(car) {
      const [dx,,dz]=angle(car.yaw);
      const ahead=(point)=>{
        const x=point.x-car.x,z=point.z-car.z;
        return x*dx+z*dz>0 && Math.hypot(x,z)<Math.max(52,car.speed*4) && Math.abs(x*dz-z*dx)<12;
      };
      if (this.deer && ahead(this.deer)) return 'Deer crossing ahead';
      if (this.traffic.some((other)=>other.truck && ahead(other))) return 'Logging truck ahead';
      return '';
    }

    canSeeStreet(room,camera) {
      if(!room || camera.eye[1]>room.y+(room.type==='brick'?5.6:2.74))return true;
      const visibleOpening=(x1,z1,x2,z2)=>{
        const a=toWorld(room,x1,z1),b=toWorld(room,x2,z2);
        const corners=[a,b].flatMap(p=>[0,2.6].map(y=>ND.project(camera,[p.x,room.y+y,p.z])));
        const visible=corners.filter(Boolean);
        if(!visible.length)return false;
        if(visible.length<4)return true;
        return [0,1].every(i=>visible.some(p=>p[i]>=-.02) && visible.some(p=>p[i]<=1.02));
      };
      // Every front facade has windows and a door. Hillside also has a side window.
      return visibleOpening(-room.w/2,-room.d/2,room.w/2,-room.d/2) ||
        (room.id==='duluth' && visibleOpening(room.w/2,-1.18,room.w/2,1.46));
    }

    draw(camera, player, car, seconds, showPlayer, carView, parkingGuide=null) {
      const render = this.renderer;
      const eyeRoom=this.interiorAt(camera.eye[0],camera.eye[2]);
      const lean=render.software && render.quality!=='high';
      const streetVisible=!lean || this.canSeeStreet(eyeRoom,camera);
      if(!render.staticView?.reuse){
        const tileVisible = (tile,size) => visibleFrom(camera,(tile.ix+.5)*size,(tile.iz+.5)*size,size*.72);
        const backdrops = streetVisible?[...this.backdrops.values()].filter((tile) => tileVisible(tile,BACKDROP)):[];
        render.drawDistantTerrain(backdrops);
        for (const tile of this.tiles.values()){
          if(!streetVisible || !tileVisible(tile,CHUNK))continue;
          if(render.software){
            const dx=Math.max(tile.ix*CHUNK-camera.eye[0],0,camera.eye[0]-(tile.ix+1)*CHUNK);
            const dz=Math.max(tile.iz*CHUNK-camera.eye[2],0,camera.eye[2]-(tile.iz+1)*CHUNK);
            if(dx*dx+dz*dz>165*165)continue;
          }
          if(tile.batches.length){
            const limit=eyeRoom?(lean?28:75):(lean?98:155);
            for(const batch of tile.batches)if(Math.hypot(batch.x-camera.eye[0],batch.z-camera.eye[2])<limit+batch.radius && visibleFrom(camera,batch.x,batch.z,batch.radius))render.draw(tile.mesh,0,0,0,0,batch.first,batch.count);
          }else render.draw(tile.mesh);
        }
        for (const tile of backdrops) render.draw(tile.water);
        for (const lot of this.fixedMeshes) {
          const range=Math.hypot(lot.x-camera.eye[0],lot.z-camera.eye[2]);
          if((!streetVisible && lot.id!==eyeRoom.id) || range>=(lot.bridge?1500:830) || !visibleFrom(camera,lot.x,lot.z,lot.radius))continue;
          render.draw(lot.mesh);
          if(lot.interior && range<110)render.draw((lean?lot.id===eyeRoom?.id || range<13:range<(render.low?28:47))?lot.interior:lot.summary);
        }
      }
      render.staticView?.drawActors();
      const office=this.features.office;
      if(parkingGuide)this.drawParkingGuide(parkingGuide,car,seconds);
      else this.parkedSince=null;
      this.drawExchange(seconds);
      const showing=this.features[this.showingSite];
      if(showing && Math.hypot(player.x-showing.x,player.z-showing.z)<55){
        if(!this.entryLight){const m=new Mesh();for(const side of [-1.12,1.12])m.box(side,0,0,.035,2.18,.048,color('#a4d9ac'),M.lamp);this.entryLight=render.upload(m);}
        const pt=toWorld(showing,0,-showing.d/2-.09);render.draw(this.entryLight,pt.x,showing.y,pt.z,showing.yaw);
      }
      if(render.snowCover>.24)for(const lot of Object.values(this.features))if(Math.hypot(lot.x-camera.eye[0],lot.z-camera.eye[2])<96 && visibleFrom(camera,lot.x,lot.z,19))this.drawWinterApproach(lot);
      for(const lot of Object.values(this.features))if(Math.hypot(lot.x-player.x,lot.z-player.z)<34){this.drawSash(lot,seconds);this.drawCabinet(lot,seconds);this.drawThermostat(lot);}
      if(this.photoDog && this.dogMesh && seconds<this.photoDog.end){
        const host=this.photoDog.client,pt=toWorld(host,.55,.03);render.draw(this.dogMesh,pt.x,this.height(pt.x,pt.z),pt.z,host.yaw);
      }
      const post=this.storyCast?.get('mail-jamie');
      if(post && Math.hypot(player.x-post.x,player.z-post.z)<20){
        if(!this.envelopeMesh){const m=new Mesh();m.box(-.115,0,-.012,.23,.13,.015,color('#eee3c7'),M.paper);m.box(.072,.084,-.014,.03,.029,.005,color('#a86d69'));this.envelopeMesh=render.upload(m);}
        render.draw(this.envelopeMesh,post.x+.18,post.y+1.05,post.z-.18,post.yaw);
      }
      if(this.freshSign && seconds-this.freshSign.start<8){
        const s=this.freshSign.site,pt=toWorld(s,-s.w*.35,-s.d/2-2.6);
        if(!this.newSaleSign){const m=new Mesh();Models.yardSign(m);this.newSaleSign=render.upload(m);}
        render.draw(this.newSaleSign,pt.x,this.height(pt.x,pt.z)-Math.max(0,1.1-(seconds-this.freshSign.start)),pt.z,s.yaw);
      }
      const event=this.seasonHost;
      if(event && seconds<event.end && Math.hypot(player.x-event.site.x,player.z-event.site.z)<40){
        const pt=toWorld(event.site,1.35,-event.site.d/2-2.8),host={...ND.visitors[event.site.id],name:event.name,id:'host-'+event.site.id};
        render.draw(this.actor(host.id,0,host,'',seconds),pt.x,this.height(pt.x,pt.z),pt.z,event.site.yaw+.56);
        if(event.kind==='planting'){
          if(!this.gardenMesh){const m=new Mesh();m.box(-.68,.01,-.22,1.36,.06,.45,color('#73573d'));for(let i=0;i<5;i++){m.box(-.52+i*.24,.07,-.02,.038,.20,.038,color('#61724d'));m.round(-.5+i*.24,.24,0,.065,.05,.05,color(i%2?'#d8a65e':'#b594b7'),M.cloth,6);}this.gardenMesh=render.upload(m);}
          render.draw(this.gardenMesh,pt.x+.72,this.height(pt.x,pt.z),pt.z,event.site.yaw);
        }
        if(event.kind==='campfire'){
          if(!this.campMesh){const m=new Mesh();m.round(0,.02,0,.40,.38,.13,color('#66676a'),M.granite,10);m.round(0,.15,0,.23,.04,.40,color('#e8913e'),M.lamp,7);this.campMesh=render.upload(m);}
          render.draw(this.campMesh,pt.x+.75,this.height(pt.x,pt.z),pt.z,event.site.yaw);
        }
        if(event.kind==='cookout'){
          if(!this.grillMesh){const m=new Mesh();for(const x of [-.21,.21])m.box(x,0,-.12,.04,.68,.04,color('#626b69'));m.round(0,.60,0,.30,.26,.20,color('#333f41'),M.paint,9);m.box(-.17,.80,-.13,.34,.04,.24,color('#a97c58'));this.grillMesh=render.upload(m);}
          render.draw(this.grillMesh,pt.x+.64,this.height(pt.x,pt.z),pt.z,event.site.yaw);
        }
      }
      if(this.showDog && Math.hypot(player.x-this.showDog.site.x,player.z-this.showDog.site.z)<42){
        const dog=this.showDog,lot=dog.site,pt=toWorld(lot,-2.3+Math.sin(seconds*.6)*.28,-lot.d/2-2.9),y=this.height(pt.x,pt.z);
        if(!this.dogMesh){const m=new Mesh(),coat=color('#946545');m.ellipsoid(0,.34,0,.17,.18,.39,coat,M.cloth,8,5);m.ellipsoid(0,.54,-.29,.16,.18,.16,coat,M.cloth,8,5);for(const x of [-.12,.12])for(const z of [-.21,.22])m.box(x-.035,.012,z,.07,.24,.09,coat);m.box(-.07,.49,-.49,.14,.08,.12,color('#483e36'));m.box(.08,.64,-.30,.06,.14,.08,coat);m.box(-.14,.64,-.30,.06,.14,.08,coat);this.dogMesh=render.upload(m);}
        render.draw(this.dogMesh,pt.x,y+(dog.calm?.015:.04)*Math.abs(Math.sin(seconds*4)),pt.z,lot.yaw+Math.sin(seconds*.5)*.3);
      }
      const openHouse=this.rivalOpenHouse;
      if(openHouse && Math.hypot(player.x-openHouse.x,player.z-openHouse.z)<65){
        if(!this.rivalStand){const m=new Mesh();m.box(-.035,0,0,.07,1.57,.07,color('#79674d'),M.oak);m.box(-.53,.89,-.025,1.06,.54,.12,color('#954936'),M.paint);m.box(-.38,1.11,.10,.64,.05,.015,color('#f7dfad'),M.paint);this.rivalStand=render.upload(m);}
        render.draw(this.rivalStand,openHouse.x,this.height(openHouse.x,openHouse.z),openHouse.z,openHouse.yaw);
      }
      if(this.pressCount && Math.hypot(player.x-office.x,player.z-office.z)<19){
        if(!this.pressPage){const m=new Mesh();m.box(-.22,0,-.006,.44,.49,.026,color('#d7cda9'),M.paint);m.box(-.18,.39,.025,.36,.045,.01,color('#504338'),M.paint);for(let i=0;i<5;i++)m.box(-.18,.1+i*.047,.025,.16,.012,.01,color('#776e5d'),M.paint);m.box(.025,.11,.025,.15,.23,.015,color('#8e9185'),M.paint);this.pressPage=render.upload(m);}
        for(let i=0;i<Math.min(4,this.pressCount);i++){const pos=toWorld(office,office.w/2-2.8-i*.51,-office.d/2+.125);render.draw(this.pressPage,pos.x,office.y+1.42,pos.z,office.yaw);}
      }
      if(this.hasReferralBoard && Math.hypot(player.x-office.x,player.z-office.z)<18){
        if(!this.childArt){const m=new Mesh();m.box(-.23,0,0,.46,.36,.014,color('#f0e9cd'),M.paper);m.box(-.13,.06,-.009,.23,.14,.008,color('#78987e'));m.triangle([-.17,.19,-.012],[.01,.31,-.012],[.15,.19,-.012],color('#638457'));m.box(-.10,.11,-.016,.06,.05,.009,color('#a5c6dd'));m.box(.04,.11,-.016,.06,.05,.009,color('#a5c6dd'));this.childArt=render.upload(m);}
        const pt=toWorld(office,-4.5,office.d/2-.17);render.draw(this.childArt,pt.x,office.y+1.45,pt.z,office.yaw);
      }
      if(this.testimonialCount && Math.hypot(player.x-office.x,player.z-office.z)<20){
        if(!this.testimonialMesh){const m=new Mesh();m.box(-.20,0,0,.4,.23,.018,color('#e9e2c5'),M.paper);for(let i=0;i<3;i++)m.box(-.15,.05+i*.043,-.005,.22+i*.02,.008,.005,color('#677067'));this.testimonialMesh=render.upload(m);}
        for(let i=0;i<Math.min(12,this.testimonialCount);i++){const pt=toWorld(office,-3.65+i%4*.44,office.d/2-.15);render.draw(this.testimonialMesh,pt.x,office.y+1.15+Math.floor(i/4)*.26,pt.z,office.yaw);}
      }
      if(this.praiseCount && Math.hypot(player.x-office.x,player.z-office.z)<20){
        if(!this.praiseMesh){const m=new Mesh();m.box(-.28,0,-.03,.56,.38,.045,color('#806445'),M.oak);m.box(-.245,.032,.011,.49,.32,.01,color('#ece3cc'),M.paper);m.round(0,.12,.025,.041,.036,.025,color('#cc9d4d'),M.paint,8);this.praiseMesh=render.upload(m);}
        for(let i=0;i<Math.min(5,this.praiseCount);i++){const pt=toWorld(office,-2.6+i*.61,office.d/2-.17);render.draw(this.praiseMesh,pt.x,office.y+1.8,pt.z,office.yaw);}
      }
      if(this.trophyCount && Math.hypot(player.x-office.x,player.z-office.z)<18){
        if(!this.trophyShelf){const wood=new Mesh(),cup=new Mesh();wood.box(-1.3,0,-.14,2.6,.09,.28,color('#73563b'),M.oak);cup.round(0,.02,0,.11,.16,.13,color('#cfa24e'),M.paint,10);cup.round(0,.14,0,.035,.04,.12,color('#e3bd67'),M.paint,8);cup.round(0,.25,0,.055,.20,.16,color('#dfb961'),M.paint,10);this.trophyShelf=render.upload(wood);this.trophyCup=render.upload(cup);}
        const count=Math.min(this.trophyCount,15);
        for(let i=0;i<count;i++){const row=Math.floor(i/5),shelf=toWorld(office,-office.w/2+1.7,office.d/2-.19),pt=toWorld(office,-office.w/2+.68+i%5*.50,office.d/2-.24);
          if(i%5===0)render.draw(this.trophyShelf,shelf.x,office.y+.69+row*.6,shelf.z,office.yaw);
          render.draw(this.trophyCup,pt.x,office.y+.78+row*.60,pt.z,office.yaw);}
      }
      if(this.brokerOffice && Math.hypot(player.x-office.x,player.z-office.z)<20){
        if(!this.brokerDeskMesh){const m=new Mesh();m.box(-.85,.74,-.40,1.70,.10,.76,color('#715237'),M.oak);for(const x of [-.77,.59])m.box(x,0,-.34,.17,.74,.57,color('#5a4638'),M.oak);m.box(.17,.84,-.28,.43,.31,.05,color('#465f60'),M.glass);m.box(-.53,.85,.12,.30,.13,.035,color('#d7b96c'),M.paint);this.brokerDeskMesh=render.upload(m);}
        const pos=toWorld(office,office.w/2-1.2,office.d/2-1.3);render.draw(this.brokerDeskMesh,pos.x,office.y,pos.z,office.yaw);
      }
      if(this.boardStages && Math.hypot(player.x-office.x,player.z-office.z)<15){
        this.boardChips??=new Map();
        this.boardStages.forEach((stage,i)=>{
          const tint=({lead:'#b4ad98',schedule:'#cca259',booked:'#d4ae67',tour:'#559c9b',offer:'#8c89bd',closed:'#389a66',lost:'#ad625d'})[stage]||'#729abb';
          if(!this.boardChips.has(tint)){const m=new Mesh();m.box(0,0,0,.17,.11,.024,color(tint),M.lamp);this.boardChips.set(tint,render.upload(m));}
          const pt=toWorld(office,-.77,4.645);
          render.draw(this.boardChips.get(tint),pt.x,office.y+1.20+i*.17,pt.z,office.yaw);
        });
      }
      const desk=this.partnerDesk;
      if (this.hasReferralBoard && Math.hypot(player.x-desk.x,player.z-desk.z)<240) render.draw(this.partnerMesh,desk.x,desk.y,desk.z,desk.yaw);
      if (this.hasReferralBoard && Math.hypot(player.x-this.features.office.x,player.z-this.features.office.z)<25) render.draw(this.referralBoard);
      for(const entry of this.doors)if(Math.hypot(entry.site.x-player.x,entry.site.z-player.z)<240)this.drawEntryDoor(entry,seconds);
      for (const { site,mesh } of this.soldSigns) {
        if (this.sold.has(site.id) && Math.hypot(site.x-player.x,site.z-player.z) < 320) render.draw(mesh);
      }
      this.drawPeopleAndVehicles(player,car,seconds,showPlayer,carView,
        (x,z,radius) => visibleFrom(camera,x,z,radius) && (streetVisible || contains(eyeRoom,x,z,.8)));
      if(!render.low && !matchMedia('(prefers-reduced-motion: reduce)').matches)this.drawTireSpray(camera,car,seconds,carView);
    }

    drawTurnGuide(guide,car){
      if(!guide || Math.hypot(car.x-guide.x,car.z-guide.z)>116)return;
      if(!this.turnMarker){
        const m=new Mesh(),gold=color('#d5b775');
        const p=(x,z)=>[x,0,z];
        m.quad(p(-.59,.38),p(-.54,.54),p(.02,-.04),p(.02,-.25),gold,M.roadPaint);
        m.quad(p(.02,-.25),p(.02,-.04),p(.58,.54),p(.63,.38),gold,M.roadPaint);
        this.turnMarker=this.renderer.upload(m);
      }
      const y=Math.max(...[[-.66,-.57],[.66,-.57],[0,.65]].map(([x,z])=>{const p=toWorld(guide,x,z);return this.height(p.x,p.z);}));
      this.renderer.draw(this.turnMarker,guide.x,y+.29,guide.z,guide.yaw);
    }

    drawParkingGuide(park,car,seconds){
      const d=Math.hypot(park.x-car.x,park.z-car.z);
      if(d>28){this.parkedSince=null;return;}
      if(d<2.8 && Math.abs(car.speed)<.55)this.parkedSince??=seconds;
      else this.parkedSince=null;
      const step=this.parkedSince==null?0:Math.floor((seconds-this.parkedSince)*4);
      if(step>=5)return;
      this.bayMarks??=new Map();
      if(!this.bayMarks.has(step)){
        const m=new Mesh(),w=.042,arm=.46-.084*step,tint=color(['#b4b49c','#aaa998','#97988c','#81847d','#686e67'][step]);
        for(const i of [-1,1])for(const j of [-1,1]){
          const x=i*1.42,z=j*2.68;
          m.floor(i>0?x-arm:x,.007,z,arm,w,tint);
          m.floor(x,.009,j>0?z-arm:z,w,arm,tint);
        }
        this.bayMarks.set(step,this.renderer.upload(m));
      }
      this.renderer.draw(this.bayMarks.get(step),park.x,this.height(park.x,park.z)+.035,park.z,park.yaw);
    }

    drawWinterApproach(lot) {
      if(!lot.winterMesh){
        const m=new Mesh(),ice=color('#a8bdc5'),fresh=color('#e0e8e6'),slush=color('#857f72');
        m.at(lot.x,lot.y,lot.z,lot.yaw,()=>{
          const cabin=lot.type==='cabin',eave=lot.type==='brick'?5.60:2.74,half=lot.w*.5+.32,z=lot.d*.5+.42,rise=cabin?2.5:1.68;
          if(lot.type!=='office'){
            const roofY=x=>eave+rise*(1-Math.abs(x)/half)+.039;
            for(const side of [-1,1])for(let k=0;k<12;k++){
              const a=-z+2*z*k/12,b=-z+2*z*(k+1)/12,tip=side*(half+.047+.046*Math.sin(k*2.2));
              m.quad([side*(half-.22),roofY(half-.22),a],[tip,eave+.019,a],[tip,eave+.017,b],[side*(half-.22),roofY(half-.22),b],k%3?fresh:ice);
            }
            const cx=2.465,cz=2.16;
            for(let k=0;k<16;k++){
              const a=k*Math.PI/8,b=(k+1)*Math.PI/8,point=(angle,r)=>{const x=cx+Math.cos(angle)*r;return [x,roofY(x)+.008,cz+Math.sin(angle)*r*.80];};
              m.quad(point(a,.36),point(a,.50),point(b,.50),point(b,.36),color('#b2b9b4'),M.granite);
            }
          }else{
            for(const side of [-1,1])m.box(side*2.1-1.04,.953,lot.porch.z+.127,2.08,.041,.104,fresh);
            for(const [x,y,front,width,height] of lot.porch.steps){
              m.box(x+.021,y+height+.016,front+.008,width-.042,.026,.074,ice);
              m.box(x+.056,y+height+.039,front+.03,width-.112,.009,.042,fresh);
            }
          }
          const mx=lot.type==='office'?-3.75:-2.22,mz=-lot.d/2-lot.setback+1.86;
          if(lot.type!=='office' && lot.type!=='brick'){
            const curb=toWorld(lot,mx,mz),base=this.grade(curb.x,curb.z)-lot.y;
            m.ellipsoid(mx,base+1.166,mz,.185,.044,.209,fresh,-1,8,4);
          }
        });
        for(const side of [-1,1])for(let k=0;k<5;k++){
          const localX=side*(lot.type==='office'?3.55+k*.17:lot.w*.48+k*.14);
          const localZ=-lot.d/2+(lot.type==='office'?-2.47:-.69)+k*.23;
          const pt=toWorld(lot,localX,localZ);
          m.at(pt.x,this.height(pt.x,pt.z)+.023,pt.z,lot.yaw+side*(.17+k*.14),()=>m.ellipsoid(0,0,0,.12+k*.023,.037,.41,ice,-1,7,3));
        }
        if(lot.id==='cabin')for(let k=0;k<5;k++){
          const pt=toWorld(lot,lot.w*.5+.84,-1.48+k*.62);
          m.at(pt.x,this.height(pt.x,pt.z),pt.z,lot.yaw,()=>m.ellipsoid(0,.035,0,.27,.14+(k%2)*.05,.49,fresh,-1,8,3));
        }
        const park=lot.parking,step=toWorld(lot,0,-lot.d/2-(lot.type==='office'?3.18:1.66));
        const len=Math.max(.1,Math.hypot(step.x-park.x,step.z-park.z));
        const yaw=Math.atan2(step.x-park.x,park.z-step.z);
        for(let i=1;i<len/.57;i++){
          const t=i*.57/len,side=i%2?-.095:.095;
          const at={x:park.x+(step.x-park.x)*t,z:park.z+(step.z-park.z)*t,yaw};
          const p=toWorld(at,side,0);
          m.at(p.x,this.height(p.x,p.z)+.012,p.z,yaw+side*.54,()=>{
            m.ellipsoid(0,.005,-.055,.046,.009,.077,ice,-1,6,3);
            m.ellipsoid(0,.005,.061,.042,.008,.043,ice,-1,6,3);
          });
        }
        for(const side of [-1,1])for(let i=0;i<8;i++){
          const p=toWorld(park,side*(3.34+.13*Math.sin(i*1.62)),i*.93-3.4);
          const y=this.height(p.x,p.z);
          m.at(p.x,y,p.z,park.yaw,()=>{
            m.ellipsoid(0,.061,0,.49,.23,.81,slush,-1,7,4);
            m.ellipsoid(side*.052,.136,0,.46,.23+(i%3)*.04,.77,i%3===2?ice:fresh,-1,9,4);
          });
        }
        for(const side of [-1,1]){
          for(let i=0;i<11;i++){
            const t=i/10,at=toWorld(park,side*.79+(1-t)*(1-t)*1.43,-7.9+t*5.05);
            m.at(at.x,this.height(at.x,at.z)+.024,at.z,park.yaw-.39*(1-t),()=>m.ellipsoid(0,.002,0,.107,.005,.30,i<4?fresh:ice,-1,8,3));
          }
        }
        const sheltered=toWorld(park,0,.1);
        m.at(sheltered.x,this.height(sheltered.x,sheltered.z)+.013,sheltered.z,park.yaw,()=>m.ellipsoid(0,.01,0,.58,.011,1.66,color('#9da8a6'),M.shade,10,3));
        for(const x of [-.75,.75])for(let i=0;i<6;i++){
          const p=toWorld(park,x,-3+i);
          m.at(p.x,this.height(p.x,p.z)+.017,p.z,park.yaw,()=>m.floor(-.15,0,-.49,.3,.98,color(i%3?'#b5c3c4':'#c3cbca')));
        }
        lot.winterMesh=this.renderer.upload(m);
      }
      this.renderer.draw(lot.winterMesh);
    }

    drawTireSpray(camera,car,seconds,cockpit) {
      const rain=this.renderer.rainAmount||0;
      const needFrames=()=>{
        if(this.sprayFrames)return;
        this.sprayFrames={dust:[],mud:[]};
        for(const kind of ['dust','mud'])for(let k=0;k<5;k++){
          const m=new Mesh(),random=rng(871+k),dust=kind==='dust';
          for(let i=0;i<(dust?6:5);i++){
            const t=(i+(k%3)*.17)/6,r=dust?.065+t*.13:.023+random()*.04;
            m.ellipsoid((random()-.5)*(.12+t*.37),.12+Math.sin(t*Math.PI)*(.23+(dust?.28:.11)),t*(dust?1.55:.92),r,r*.68,r*1.23,color(dust?'#a9a28c':'#8f8775'),dust?M.shade:-1,6,3);
          }
          this.sprayFrames[kind].push(this.renderer.upload(m));
        }
      };
      const trail=(v,offset,half,kind)=>{
        const trigger=kind==='dust'?rain>.52:rain<.22;if(trigger)return;
        needFrames();
        const phase=Math.floor(seconds*(kind==='dust'?7:11))%5;
        for(const side of [-1,1]){
          const p=toWorld(v,side*half,offset);this.renderer.draw(this.sprayFrames[kind][(phase+(side>0?2:0))%5],p.x,this.height(p.x,p.z),p.z,v.yaw);
        }
      };
      if(!cockpit && Math.abs(car.speed)>3.4){
        const road=this.geo.nearest(car.x,car.z,12);
        if(road && (road.segment.type===3 || road.distance>road.segment.width/2))trail(car,1.51,.89,rain>.55?'mud':'dust');
      }
      if(rain>.22)for(const v of this.traffic)if(v.truck && v.speed>4 && Math.hypot(v.x-camera.eye[0],v.z-camera.eye[2])<70 && visibleFrom(camera,v.x,v.z,8))
        trail({...v,yaw:v.trailerYaw??v.yaw},4.84,1.03,'mud');
    }

    drawExchange(seconds) {
      const motion=this.fileMotion;if(!motion)return;
      const t=(seconds-motion.start)/1.1;if(t>1 || t<0){this.fileMotion=null;return;}
      if(!this.exchangeProps){
        const folder=new Mesh(),keys=new Mesh();
        folder.box(-.15,0,-.102,.30,.019,.204,color('#b99b65'));folder.box(-.13,.019,-.10,.25,.007,.182,color('#eee8d5'));
        folder.box(.04,.028,-.12,.09,.008,.031,color('#dbbb81'));
        keys.ellipsoid(0,0,0,.038,.013,.039,color('#c4b487'),M.paint,9,4);keys.box(0,-.005,-.008,.12,.012,.019,color('#acb3a4'));keys.box(.090,-.004,.004,.014,.011,.019,color('#acb3a4'));
        this.exchangeProps={keys:this.renderer.upload(keys),folder:this.renderer.upload(folder)};
      }
      const k=t*t*(3-2*t),x=motion.from.x+(motion.to.x-motion.from.x)*k,z=motion.from.z+(motion.to.z-motion.from.z)*k;
      const pocket=motion.pocket?Math.max(0,(t-.62)/.38):0;
      const y=this.height(x,z)+1.02+Math.sin(t*Math.PI)*.12-pocket*.31;
      if(motion.gift){
        if(!this.giftMesh){const m=new Mesh();m.box(-.105,0,-.09,.21,.15,.18,color('#446a68'),M.cloth);m.box(-.02,0,-.094,.04,.154,.19,color('#dab775'));this.giftMesh=this.renderer.upload(m);}
        this.renderer.draw(this.giftMesh,x+.18,y-.02,z,(motion.to.yaw||0)+t*.25);
      }
      this.renderer.draw(motion.keys?this.exchangeProps.keys:this.exchangeProps.folder,x,y,z,(motion.to.yaw||0)+t*.25);
    }

    drawRearview(car,base,seconds) {
      const r=this.renderer;
      if(!this.mirrorView || seconds-(this.mirrorAt??-Infinity)>.17 || seconds<this.mirrorAt){
        this.mirrorAt=seconds;
        const m=new Mesh(),z=-1.108,ground=this.height(car.x,car.z),dark=(r.lightHour??12)<6 || r.lightHour>20;
        const rect=(x,y,w,h,ink)=>m.quad([x,y,z], [x+w,y,z],[x+w,y+h,z],[x,y+h,z],color(ink),M.lamp);
        rect(-.152,1.645,.304,.077,dark?'#354552':'#a0b7bc');rect(-.152,1.645,.304,.037,dark?'#24342e':'#697d60');
        const screen=(x,d,h)=>[Math.max(-.151,Math.min(.151,-x/d*.17)),Math.max(1.646,Math.min(1.717,1.682+h/d*.11)),z+.001];
        for(const s of this.geo.roads.area(car.x-70,car.z-70,car.x+70,car.z+70)){
          let [ax,az]=local(car,s.a.x,s.a.z),[bx,bz]=local(car,s.b.x,s.b.z);
          if(Math.max(az,bz)<1.4 || Math.min(az,bz)>70 || Math.max(ax,bx)<-70 || Math.min(ax,bx)>70)continue;
          if(az<1.4){const t=(1.4-az)/(bz-az);ax+=(bx-ax)*t;az=1.4;}
          if(bz<1.4){const t=(1.4-bz)/(az-bz);bx+=(ax-bx)*t;bz=1.4;}
          const width=s.width*.5,ay=this.geo.height(s.a.x,s.a.z)-ground-1.5,by=this.geo.height(s.b.x,s.b.z)-ground-1.5;
          m.quad(screen(ax-width,az,ay),screen(bx-width,bz,by),screen(bx+width,bz,by),screen(ax+width,az,ay),color(dark?'#394247':'#626967'),M.lamp);
        }
        for(const v of this.traffic){
          const [x,d]=local(car,v.x,v.z);if(d<2 || d>66 || Math.abs(x/d)>.84)continue;
          const [cx,y]=screen(x,d,-1.25),half=Math.min(.026,.15/d);
          m.quad([cx-half,y,z+.003],[cx+half,y,z+.003],[cx+half,y+half,z+.003],[cx-half,y+half,z+.003],color(v.truck?'#6b7871':'#895f51'),M.lamp);
        }
        if(this.mirrorView)r.release(this.mirrorView);this.mirrorView=r.upload(m);
      }
      r.draw(this.mirrorView,car.x,base,car.z,car.yaw);
    }

    drawEntryDoor(entry,seconds) {
      const {site,pivot}=entry;
      if(!this.unlocked.has(site.id))entry.openSince=null;
      else if(entry.openSince===null)entry.openSince=seconds;
      if(!this.lockCover){
        const m=new Mesh();m.box(0,0,-.016,.16,.19,.025,color('#839494'),M.paint);
        for(let i=0;i<6;i++)m.box(.035+(i%2)*.055,.045+Math.floor(i/2)*.037,-.027,.025,.018,.016,color('#354347'),M.paint);
        this.lockCover=this.renderer.upload(m);
      }
      const lock=toWorld(site,1.326,-site.d/2-.15),progress=entry.openSince===null?0:Math.min(1,(seconds-entry.openSince)/.38);
      this.renderer.draw(this.lockCover,lock.x,site.y+.99,lock.z,site.yaw-progress*1.38);
      const t=entry.openSince===null?0:Math.min(1,Math.max(0,(seconds-entry.openSince)/.42));
      const yaw=site.yaw-Math.PI*.49*t*t*(3-2*t);
      this.renderer.draw(entry.mesh,pivot.x,site.y+.002,pivot.z,yaw);
    }

    drawShadows(center, player, car, seconds, showPlayer) {
      const render = this.renderer;
      const near = (x,z,radius) => Math.hypot(x-center[0],z-center[2])<123+radius;
      for (const tile of this.tiles.values()) {
        if(!near((tile.ix+.5)*CHUNK,(tile.iz+.5)*CHUNK,CHUNK*.71))continue;
        if(tile.batches.length){for(const part of tile.batches)if(near(part.x,part.z,part.radius))render.draw(tile.mesh,0,0,0,0,part.first,part.count);}
        else render.draw(tile.mesh);
      }
      for(const lot of this.fixedMeshes)if(near(lot.x,lot.z,lot.radius)){render.draw(lot.mesh);if(lot.interior && this.interiorAt(player.x,player.z)?.id===lot.id)render.draw(lot.interior);}
      for(const entry of this.doors)if(near(entry.site.x,entry.site.z,9))this.drawEntryDoor(entry,seconds);
      for (const { site,mesh } of this.soldSigns) {
        if (this.sold.has(site.id) && near(site.x,site.z,12)) render.draw(mesh);
      }
      this.drawPeopleAndVehicles(player,car,seconds,showPlayer,false,near);
    }

    drawPeopleAndVehicles(player, car, seconds, showPlayer, carView, visible) {
      const render = this.renderer;
      const chair=this.deskChair;if(visible(chair.x,chair.z,1.5))render.draw(chair.mesh,chair.x,chair.y,chair.z,chair.yaw);
      const people=[...this.people,...(this.storyCast?.values()||[])];
      if(this.civicScene && seconds<this.civicScene.end){
        const host=this.civicScene.host;
        for(let i=0;i<6;i++){const pt=toWorld(host,-1.8+i%3*1.25,.85+Math.floor(i/3)*.73),base=ND.roster[(i+4)%ND.roster.length];people.push({...base,...pt,id:'civic-spectator-'+i,y:this.height(pt.x,pt.z),yaw:Math.atan2(host.x-pt.x,pt.z-host.z),waveUntil:this.civicScene.end,steps:0});}
      }
      if(this.jointCelebration && seconds<this.jointCelebration.end){
        const a=this.jointCelebration,p=a.point,t=ND.splitPine[0],pt=toWorld({...p,yaw:p.yaw||0},1.1,.6);
        people.push({...ND.visitors.range,...t,...pt,y:this.height(pt.x,pt.z),yaw:(p.yaw||0)+Math.PI,steps:0,waveUntil:a.end});
      }
      if(this.movingScene && seconds<this.movingScene.until){
        const scene=this.movingScene,site=scene.site;
        if(!this.movingBoxes){
          const boxes=new Mesh();for(const [x,y,z] of [[-.4,0,0],[.3,0,.1],[-.35,.45,0]]){
            boxes.box(x,y,z,.55,.44,.45,color('#ad8352'));boxes.box(x+.22,y+.44,z,.09,.008,.45,color('#dfc79b'));
          }
          this.movingBoxes=render.upload(boxes);
        }
        render.draw(this.movingBoxes,scene.x,site.y,scene.z,site.yaw);
        const at=toWorld(site,3.2,-site.d/2-2.5);
        people.push({...ND.visitors[scene.id],...at,id:'moving-'+scene.id,name:scene.name,y:site.y,steps:0,yaw:site.yaw,waveUntil:scene.until});
      }
      if(this.meetingUntil>seconds){
        const office=this.features.office;
        const officeTeam=this.fullMeeting?people.filter(p=>!p.late && p.id!==player.agent && Math.hypot(p.x-office.x,p.z-office.z)<15).map(p=>p.id):['liz','scotty','joel'];
        for(const [i,id] of officeTeam.entries()){
          if(id===player.agent)continue;
          const source=people.findIndex(p=>p.id===id);if(source<0)continue;
          const point=toWorld(office,-2.4+i%5*1.12,2.05+Math.floor(i/5)*.85);
          people[source]={...people[source],...point,y:office.y,seated:false,late:false,waveUntil:this.meetingUntil};
        }
      }
      if(this.meetingUntil<=seconds)this.fullMeeting=false;
      if(this.visitor){
        people.push(this.visitor);
        if(this.visitor.seated && visible(this.visitor.x,this.visitor.z,1.5))render.draw(chair.mesh,this.visitor.x,this.visitor.y,this.visitor.z,this.visitor.yaw);
      }
      if(this.settlementScene && seconds<this.settlementScene.until){
        people.push(this.settlementScene.from);
        if(!this.visitor || this.visitor.id!==this.settlementScene.buyer.id)people.push(this.settlementScene.buyer);
      }else this.settlementScene=null;
      if(this.walkInActor)people.push(this.walkInActor);
      if(this.newHire)people.push(this.newHire);
      if(this.coordinator)people.push(this.coordinator);
      if(this.rival)people.push(this.rival);
      for (const person of people) {
        if(this.fewPeople && person!==this.visitor && person!==this.rival && Math.hypot(person.x-player.x,person.z-player.z)>18)continue;
        if (person.late || person.id === player.agent || Math.hypot(person.x-player.x,person.z-player.z) > 105 ||
            !visible(person.x,person.z,1.6)) continue;
        const d = Math.hypot(person.x-player.x,person.z-player.z);
        const cue=this.fixtureLook && person===this.visitor && seconds<this.fixtureLook.until?this.fixtureLook.point:null;
        const speaker=this.dialogSpeaker && people.find(other=>other.id===this.dialogSpeaker && other!==person && !other.late);
        const listens=speaker && !person.walking && Math.hypot(person.x-speaker.x,person.z-speaker.z)<4;
        const waiting=person===this.visitor && !person.walking && !person.indoor && d>3.3 && Math.sin(seconds*.39+person.z*.13)>.76;
        const door=this.doorGaze,spoken=this.spoken,replyAge=spoken?.id===person.id?seconds-spoken.start:Infinity;
        const departure=person===this.visitor && replyAge>1.4 && replyAge<3 && this.exitLook?this.features[person.site]?.entry:null;
        const gaze=this.dialogSpeaker===person.id?player:departure || cue || (person===this.visitor && door?.id===person.site && seconds<door.until?door.point:null) || (listens?speaker:waiting?this.features[person.site]?.parking:null);
        const facing = gaze ? Math.atan2(gaze.x-person.x,person.z-gaze.z) : !person.walking && d<4.5 && !(person.id==='gene' && person.leg===1) ?
          Math.atan2(player.x-person.x,person.z-player.z) : person.yaw+(!person.walking && !this.dialogSpeaker ? .14*Math.sin(seconds*(.46+.093*Math.abs(Math.sin(person.x)))+person.x)*Math.max(0,Math.sin(seconds*.22+person.z)):0);
        const cycle=Math.sin(seconds*.37+person.z);
        if(!person.greeted && d<2.8){person.greeted=true;person.waveUntil=seconds+.87;}
        if(d>5)person.greeted=false;
        let gesture='';
        if(!person.walking && d<20 && person.id!=='brother-malcolm'){
          if(person.waveUntil>seconds)gesture='point';
          if(this.handoff && person===this.visitor)gesture='sign';
          else if(cue && person.site==='cabin' && this.fixtureLook.key==='rear')gesture='sketch';
          else if(replyAge>.08 && replyAge<.48)gesture='nod';
          else if(this.dialogSpeaker===person.id)gesture=person===this.visitor?'point':'nod';
          else if(this.dialogSpeaker)gesture='';
          else if(person===this.visitor && person.leading && !person.turning)gesture='point';
          else if(cue)gesture=this.fixtureLook.key==='kitchen'?'low':this.fixtureLook.key==='living' || this.fixtureLook.key==='roof'?'point':'file';
          else if(seconds<person.waveUntil)gesture='wave';
          else if(person===this.visitor && this.appointmentSoon && cycle<-.66)gesture='watch';
          else if(person.id==='bridger' && cycle<-.46)gesture='watch';
          else if(person.routine==='Coffee break' || person.routine==='Lunch break')gesture=cycle>.12?'sip':'watch';
          else if(person.routine==='Afternoon paperwork' && cycle>0)gesture=cycle>.6?'keys':'file';
          else if(person.routine==='Morning files' && cycle<-.48)gesture='watch';
          else if(person.id==='coordinator')gesture=cycle>0?'file':'sketch';
          else if(person.id==='liz' || person.id==='inspector')gesture='file';
          else if(person===this.visitor && !person.indoor && this.renderer.snowCover>.2 && cycle<0)gesture='cold';
          else if(d>2.6 && cycle>.64)gesture=cycle>.93?'call':'phone';
        }
        const fullStride=this.stridePose(person,(person.steps||0)*Math.PI/2+person.x%5,seconds);
        const pose=person.turning?.25:person.walking && person.indoor?Math.round(fullStride*3)/4:fullStride;
        const front=person.site && this.features[person.site],sill=front && Math.abs(local(front,person.x,person.z)[1]+front.d/2)<1.2;
        const lift=person.walking ? (sill?.044:.024)*Math.abs(Math.sin(person.steps*Math.PI/2)) : Math.sin(seconds*1.9+person.x)*.007;
        render.draw(this.actor(person.id,pose,person,person.signing?(['seated-sign-a','seated-sign-b'][Math.floor(seconds*3)%2]):person.seated && !person.brokerGreeting?'seated':d>(render.software?(render.quality==='high'?16:5):42)?'distance':gesture,seconds),person.x,person.y+(person.seated?0:lift),person.z,person.seated?person.yaw:facing);
      }
      this.partnerActor=null;
      if(this.visitor?.site==='cabin' || (this.visitor && this.visitor.id===ND.visitors.cabin.id)){
        const v=this.visitor,site=this.features.cabin,guess=toWorld({...v,yaw:v.yaw},1.48,.54);
        if(Math.hypot(player.x-site.x,player.z-site.z)<36 && this.allowed(guess.x,guess.z,.29,false) &&
          Math.hypot(player.x-guess.x,player.z-guess.z)>1.15 && visible(guess.x,guess.z,1.6)){
          const spouse={id:'cabin-partner',outfit:'vest',name:'Ben Ortiz',title:'Buyer',style:'short',skin:'#ac805e',hair:'#493d31',shirt:'#795d50',...guess,y:this.height(guess.x,guess.z)};
          this.partnerActor=spouse;
          render.draw(this.actor(spouse.id,0,spouse),guess.x,this.height(guess.x,guess.z),guess.z,v.yaw-.3);
        }
      }
      for(const other of this.residentialParking) if(visible(other.x,other.z,3) && Math.hypot(other.x-player.x,other.z-player.z)<170)
        render.draw(this.trafficModels[other.model],other.x,this.height(other.x,other.z)+.014,other.z,other.yaw);
      for(const neighbor of this.residents) {
        const lot=neighbor.lot;
        if(Math.hypot(lot.x-player.x,lot.z-player.z)>80)continue;
        const t=seconds*.22+lot.w,pt=toWorld(lot,Math.sin(t)*3,-lot.d/2-lot.setback+1.3);
        Object.assign(neighbor,pt,{y:this.height(pt.x,pt.z),yaw:lot.yaw+(Math.cos(t)>0?Math.PI/2:-Math.PI/2)});
        if(visible(pt.x,pt.z,1.7))render.draw(this.actor(neighbor.id,Math.sin(t*11)>0?1:-1,neighbor,render.software && Math.hypot(pt.x-player.x,pt.z-player.z)>5?'distance':''),pt.x,neighbor.y,pt.z,neighbor.yaw);
      }
      for (const other of this.traffic) {
        if (!visible(other.x,other.z,other.truck?7:3)) continue;
        const base=this.height(other.x,other.z)+.065;
        if(other.truck){
          const yaw=other.trailerYaw??other.yaw,pivot=toWorld(other,0,-.96);
          const rear=toWorld({...pivot,yaw},0,.96);
          render.draw(this.truckCab,other.x,base,other.z,other.yaw);
          render.draw(this.logTrailer,rear.x,base,rear.z,yaw);
          if(Math.hypot(player.x-other.x,player.z-other.z)<55)render.draw(this.trailerWheels[Math.floor((other.wheelPhase||0)*12/Math.PI)%8],rear.x,base,rear.z,yaw);
        }else render.draw(this.trafficModels[other.model],other.x,base+.065,other.z,other.yaw);
      }
      if (this.deer) {
        const d=this.deer, sideX=Math.cos(d.yaw),sideZ=Math.sin(d.yaw);
        const count=Math.sin(d.startX+d.startZ)>.05?3:1;
        this.deerPoses??=new Map([[0,this.deerMesh]]);
        for(let i=0;i<count;i++){
          const age=d.age-i*.41;
          if(age<0)continue;
          const t=i?clamp((age-.98)/3.65,0,1.18):clamp((age-1.05)/4.8,0,1.08);
          const x=d.startX+d.dx*t+i*sideX*1.42,z=d.startZ+d.dz*t+i*sideZ*1.42;
          if(!visible(x,z,1.23))continue;
          const far=Math.hypot(x-player.x,z-player.z)>75,pose=age<.98?0:Math.floor(age*9+i)%8,key=far?'far':pose;
          if(!this.deerPoses.has(key))this.deerPoses.set(key,render.upload(Models.deer(pose*Math.PI/4,far)));
          const crouch=age<1.15?-.072*Math.sin(Math.min(1,Math.max(0,(age-.42)/.73))*Math.PI):-.72*clamp((age-5.65)/1.45,0,1);
          render.draw(this.deerPoses.get(key),x,this.height(x,z)+crouch+Math.sin(pose*Math.PI/2)*.021,z,d.yaw);
        }
      }
      if (!carView && Math.hypot(car.x-player.x,car.z-player.z)<340 && visible(car.x,car.z,3)) {
        const base=this.height(car.x,car.z)+.055;
        if(this.carClean && !this.cleanSUV)this.cleanSUV=render.upload(Models.suv(color('#688d7a')));
        if(this.bluePaint && !this.blueSUV)this.blueSUV=render.upload(Models.suv(color('#365f78')));
        if(this.activeVehicle==='truck' && !this.pickup){
          const mesh=Models.suv(color('#945640'),true);
          mesh.box(-.87,.77,1.3,1.74,.10,1.15,color('#443e38'));
          for(const x of [-.90,.79])mesh.box(x,.83,1.28,.11,.4,1.22,color('#945640'));
          mesh.box(-.9,.83,2.41,1.8,.4,.10,color('#945640'));this.pickup=render.upload(mesh);
        }
        if(this.activeVehicle==='new-suv' && !this.hybrid)this.hybrid=render.upload(Models.suv(color('#adbac0')));
        if(this.activeVehicle==='sedan' && !this.sedan)this.sedan=render.upload(Models.suv(color('#647a89'),true));
        render.draw(this.activeVehicle==='truck'?this.pickup:this.activeVehicle==='new-suv'?this.hybrid:this.activeVehicle==='sedan'?this.sedan:this.bluePaint?this.blueSUV:this.carClean?this.cleanSUV:this.suv,car.x,base,car.z,car.yaw);
        if(this.visualDamage){
          if(!this.damageMarks){
            const marks=new Mesh(),dark=color('#413f3a');for(let j=0;j<4;j++)Models.beam(marks,[.988,.66-j*.03,.26+j*.06],[.994,.52-j*.03,.62+j*.06],.014,dark);
            Models.beam(marks,[1.13,1.25,-.77],[1.20,1.34,-.79],.014,dark);this.damageMarks=render.upload(marks);
          }render.draw(this.damageMarks,car.x,base,car.z,car.yaw);
        }
        if(this.roofRack){
          if(!this.cargoBasket){const rack=new Mesh(),metal=color('#515957');for(const x of [-.70,.65])rack.box(x,2.0,-.68,.055,.17,1.9,metal);for(let z=-.68;z<1.24;z+=.32)rack.box(-.70,2.0,z,1.4,.06,.055,metal);this.cargoBasket=render.upload(rack);}
          render.draw(this.cargoBasket,car.x,base,car.z,car.yaw);
        }
        if(!this.frontWheel){
          const m=new Mesh();m.ellipsoid(0,.33,0,.17,.337,.367,color('#272a28'),M.cloth,14,6);
          for(const s of [-1,1])m.ellipsoid(s*.157,.33,0,.029,.198,.20,color('#838c86'),-1,12,5);
          this.frontWheel=render.upload(m);
          const lamps=new Mesh();for(const s of [-1,1])lamps.box(s*.845-.094,.87,2.32,.19,.122,.026,color('#ff5c42'),M.lamp);
          this.brakeLamps=render.upload(lamps);
        }
        for(const s of [-1,1]){const wheel=toWorld(car,s*.931,-2.26*.632);render.draw(this.frontWheel,wheel.x,base,wheel.z,car.yaw+(car.steer||0)*.50);}
        if(car.braking)render.draw(this.brakeLamps,car.x,base,car.z,car.yaw);
        if(car.signal && Math.floor(seconds*2)%2===0){
          if(!this.indicatorLamp){const lamp=new Mesh();lamp.box(-.09,0,0,.18,.10,.035,color('#ffad41'),M.lamp);this.indicatorLamp=render.upload(lamp);}
          for(const end of [-2.3,2.34]){const at=toWorld(car,car.signal*.86,end);render.draw(this.indicatorLamp,at.x,base+.82,at.z,car.yaw);}
        }
        if(car.speed<-.15){
          if(!this.reverseLamps){const lamps=new Mesh();for(const side of [-1,1])lamps.box(side*.71-.07,.83,2.34,.14,.08,.022,color('#eaf2e4'),M.lamp);this.reverseLamps=render.upload(lamps);}
          render.draw(this.reverseLamps,car.x,base,car.z,car.yaw);
        }
      }
      if (carView) {
        const base=this.height(car.x,car.z)+.13;
        this.cockpitWheelViews??=new Map([[0,this.cockpit]]);
        const index=Math.round((car.steer||0)*3);
        const handsFree=player.agent==='malcolm',key=handsFree?'phone:'+index:index;
        if(!this.cockpitWheelViews.has(key))this.cockpitWheelViews.set(key,render.upload(Models.cockpit(index/3,handsFree)));
        render.draw(this.cockpitWheelViews.get(key),car.x,base,car.z,car.yaw);
        this.drawRearview(car,base,seconds);
        const speed=String(Math.round(Math.abs(car.speed)*2.23694)).padStart(3,' ');
        for (let i=0;i<speed.length;i++) {
          if (speed[i]===' ') continue;
          const at=toWorld(car,.052+i*.053,-1.176);
          render.draw(this.dashDigits[Number(speed[i])],at.x,base+1.19,at.z,car.yaw);
        }
      }
      if (showPlayer) {
        const pose = this.stridePose(player,player.stride,seconds);
        this.contactShadow(player);
        render.draw(this.actor(player.agent,pose,ND.agents[player.agent],player.running?'run':'',seconds),player.x,this.height(player.x,player.z)+player.bob,player.z,player.yaw);
      }
    }
  }

  Object.assign(ND, { World, toWorld, local, visibleFrom, MILES, CHUNK });
})();
