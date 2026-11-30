'use strict';

(() => {
  const ND = globalThis.ND;
  const palette = {
    land: '#182a26', hills: '#263b32', water: '#365d62', shore: '#52777a',
    local: '#64756a', secondary: '#939d84', highway: '#ccbd94', route: '#f3cc86', label: '#efe8d6',
  };

  const miniMapPixelLimit=view=>view.mini?2.5:2;

  class MapPainter {
    constructor(geo, software = false) {
      this.software = software;
      this.geo = geo;
      this.roads = geo.centerlines.map((line) => ({ ...line, bounds:ND.boxOf(line.points) }));
      this.labelRoads=this.roads.filter(r=>r.name).sort((a,b)=>a.type-b.type);
    }

    draw(canvas, view) {
      // On a software GPU, rasterize GIS paths on the CPU so the 3D scene can resume immediately.
      const ctx = canvas.getContext('2d', {willReadFrequently: this.software});
      if (!ctx) return;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio || 1, this.software ? 1 : miniMapPixelLimit(view));
      const px = Math.round(w * scale);
      const py = Math.round(h * scale);
      if (canvas.width !== px || canvas.height !== py) {
        canvas.width = px;
        canvas.height = py;
      }
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.fillStyle = palette.land;
      ctx.fillRect(0,0,w,h);
      const x = (px) => (px-view.x)/view.zoom+w/2;
      const z = (pz) => (pz-view.z)/view.zoom+h/2;
      const worldX = (px) => view.x+(px-w/2)*view.zoom;
      const worldZ = (pz) => view.z+(pz-h/2)*view.zoom;
      const box = [worldX(-20),worldZ(-20),worldX(w+20),worldZ(h+20)];
      const visible = (b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1];
      const onScreen = (p,pad=16) => x(p.x) > -pad && x(p.x) < w+pad && z(p.z) > -pad && z(p.z) < h+pad;
      const mini = view.mini;
      if(mini && view.room) {
        const room=view.room,c=Math.abs(Math.cos(room.yaw)),s=Math.abs(Math.sin(room.yaw));
        const scale=(view.planZoom||1)*Math.min((w-32)/(room.w*c+(room.d+9)*s),(h-32)/(room.w*s+(room.d+9)*c));
        canvas.planTransform={x:room.x,z:room.z,scale,width:w,height:h};
        const [px,pz]=ND.local(room,view.player.x,view.player.z);
        ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.rotate(room.yaw);
        ctx.fillStyle='#425650';ctx.fillRect(-room.w/2,-room.d/2,room.w,room.d);
        ctx.strokeStyle='#e6e1c6';ctx.lineWidth=2/scale;ctx.strokeRect(-room.w/2,-room.d/2,room.w,room.d);
        ctx.fillStyle='#78877d';for(const [x,z,w,d] of view.furniture||[])ctx.fillRect(x-w/2,z-d/2,w,d);
        const hall=room.hallX||0,partition=room.id==='office'?1.26:room.partitionZ;
        if(!view.level){
          ctx.beginPath();ctx.moveTo(-room.w/2,partition);ctx.lineTo(hall-(room.id==='office'?.95:1.25),partition);
          ctx.moveTo(hall+(room.id==='office'?.95:1.25),partition);ctx.lineTo(room.w/2,partition);ctx.stroke();
        }
        if(!view.level && room.id!=='office'){
          const x=room.w/2-2.38,z=room.d/2-2.32;
          ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(x,z+2.07);ctx.moveTo(x+1.18,z);ctx.lineTo(x+2.15,z);ctx.stroke();
          ctx.lineWidth=1/scale;ctx.strokeStyle='#d8b490';
          for(let i=0;i<5;i++)ctx.strokeRect((room.hallX||0)-.85,room.d/2-3.1+.27*i,1,.27);
        }
        const exits=view.level?[{x:0,z:-1.8,stairs:true}]:[{x:0,z:-room.d/2}];
        if(!view.level && room.id!=='office')exits.push({x:hall-.35,z:room.d/2-2.42,stairs:true});
        for(const exit of exits){
          ctx.save();ctx.translate(exit.x,exit.z);ctx.rotate(-room.yaw);ctx.scale(1/scale,1/scale);
          ctx.fillStyle='#143c37';ctx.fillRect(-8,-9,16,18);
          ctx.lineWidth=2;ctx.strokeStyle='#c8f3ed';
          if(exit.stairs){
            ctx.beginPath();ctx.moveTo(-6,5);ctx.lineTo(-2,5);ctx.lineTo(-2,1);ctx.lineTo(2,1);ctx.lineTo(2,-3);ctx.lineTo(6,-3);ctx.stroke();
          }else{
            ctx.strokeRect(-5,-7,10,14);ctx.fillStyle='#f9df9d';ctx.fillRect(1,0,2,2);
          }
          ctx.restore();
        }
        canvas.setAttribute('aria-label',view.level?view.level+' floor plan. Exit at the stairs.':'Floor plan. Front door marked'+(exits.length>1?' and stairs marked.':'.'));
        for(const [i,foot] of (view.footprints||[]).entries()){
          const [fx,fz]=ND.local(room,foot.x,foot.z);
          ctx.save();ctx.translate(fx,fz);ctx.rotate(foot.yaw-room.yaw);ctx.fillStyle='rgba(215,228,203,'+(.12+.42*i/view.footprints.length)+')';ctx.fillRect(i%2?-.12:.04,-.11,.08,.22);ctx.restore();
        }
        for(const stop of view.observations||[]){
          const [a,b]=ND.local(room,stop.x,stop.z);
          ctx.save();ctx.translate(a,b);ctx.rotate(-room.yaw);ctx.scale(1/scale,1/scale);
          ctx.beginPath();
          if(view.colorblind && stop.flagged){ctx.moveTo(0,-10);ctx.lineTo(10,0);ctx.lineTo(0,10);ctx.lineTo(-10,0);ctx.closePath();}
          else if(view.colorblind && stop.logged)ctx.rect(-7,-7,14,14);
          else ctx.arc(0,0,stop.active?9:7,0,Math.PI*2);
          ctx.fillStyle=stop.logged?(view.colorblind?'#9bd4ed':'#94dcaa'):'#e8b757';ctx.fill();
          ctx.lineWidth=stop.active?2.5:1;ctx.strokeStyle=stop.active?'white':'#142e28';ctx.stroke();
          ctx.fillStyle='#142e28';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 11px system-ui';ctx.fillText(stop.number,0,0);
          if(stop.flagged){ctx.fillStyle='#cb5447';ctx.fillRect(5,-12,1.8,9);ctx.beginPath();ctx.moveTo(6,-12);ctx.lineTo(13,-10);ctx.lineTo(6,-8);ctx.fill();}
          ctx.restore();
        }
        if(view.ping){
          const [x,z]=ND.local(room,view.ping.x,view.ping.z);ctx.save();ctx.translate(x,z);ctx.rotate(-room.yaw);ctx.scale(1/scale,1/scale);
          ctx.fillStyle='#83d4e1';ctx.beginPath();ctx.moveTo(0,2);ctx.lineTo(-5,-6);ctx.lineTo(0,-10);ctx.lineTo(5,-6);ctx.closePath();ctx.fill();ctx.restore();
        }
        if(view.parkedCar){
          const [cx,cz]=ND.local(room,view.parkedCar.x,view.parkedCar.z);
          ctx.save();ctx.translate(Math.max(-room.w/2,Math.min(room.w/2,cx)),Math.max(-room.d/2-3,Math.min(room.d/2+2,cz)));ctx.rotate(-room.yaw);ctx.scale(1/scale,1/scale);
          ctx.fillStyle='#81dad6';ctx.fillRect(-7,-4,14,8);ctx.fillStyle='#163e42';ctx.fillRect(-3,-3,5,3);ctx.restore();
        }
        ctx.translate(px,pz);ctx.rotate(view.player.yaw-room.yaw);
        ctx.beginPath();ctx.arc(0,0,4/scale,0,Math.PI*2);ctx.fillStyle='#62cfda';ctx.fill();ctx.strokeStyle='#173f42';ctx.lineWidth=1.5/scale;ctx.stroke();
        ctx.beginPath();ctx.moveTo(0,-.68);ctx.lineTo(.44,.50);ctx.lineTo(0,.30);ctx.lineTo(-.44,.50);ctx.closePath();ctx.fillStyle='#fff6d5';ctx.fill();
        ctx.restore();ctx.fillStyle='#edf1df';ctx.font='bold 10px system-ui';ctx.fillText(view.level||'1st floor',6,13);ctx.fillText('↑ N',w-27,13);return;
      }
      const trace = (points, close = false) => {
        ctx.moveTo(x(points[0]),z(points[1]));
        let lastX=points[0],lastZ=points[1];
        const tolerance=view.zoom*.55;
        for (let i=2;i<points.length;i+=2) {
          const px=points[i],pz=points[i+1];
          if(i+2<points.length && Math.abs(px-lastX)<tolerance && Math.abs(pz-lastZ)<tolerance)continue;
          ctx.lineTo(x(px),z(pz));
          lastX=px;lastZ=pz;
        }
        if (close) ctx.closePath();
      };
      if (!mini) {
        for (let i=0;i<w;i+=18) {
          for (let j=0;j<h;j+=18) {
            const height = this.geo.height(worldX(i+9),worldZ(j+9));
            const sun=view.sun||[.65,.7,-.32];
            const slope=this.geo.height(worldX(i+9+sun[0]*4),worldZ(j+9+sun[2]*4))-height;
            const alpha=Math.max(.025,Math.min(.49,(height-170)/980+slope*.0013));
            ctx.fillStyle = 'rgba(133,146,105,'+alpha+')';
            ctx.fillRect(i,j,18,18);
          }
        }
        const kilometer = view.zoom > 150 ? 12000 : view.zoom > 50 ? 5000 : view.zoom > 7 ? 1000 : 100;
        ctx.beginPath();
        for (let i=Math.ceil(box[0]/kilometer)*kilometer;i<box[2];i+=kilometer) {
          ctx.moveTo(x(i),0); ctx.lineTo(x(i),h);
        }
        for (let j=Math.ceil(box[1]/kilometer)*kilometer;j<box[3];j+=kilometer) {
          ctx.moveTo(0,z(j)); ctx.lineTo(w,z(j));
        }
        ctx.strokeStyle='rgba(187,201,170,.09)';
        ctx.lineWidth=1;
        ctx.stroke();
      }
      if(!mini){
        for(const town of this.geo.towns){
          if(!onScreen(town,40))continue;
          const radius=Math.min(87,Math.max(2.6,(['Duluth','Grand Rapids','Hibbing'].includes(town.name)?2400:780)/view.zoom));
          ctx.fillStyle='rgba(194,169,116,.12)';ctx.beginPath();ctx.ellipse(x(town.x),z(town.z),radius,radius*.71,0,0,Math.PI*2);ctx.fill();
        }
      }
      const boundary=!mini && ND.placeBoundaries[view.selectedTown];
      if(boundary){
        ctx.beginPath();for(const ring of boundary)trace(ring,true);
        ctx.fillStyle='rgba(200,193,131,.15)';ctx.fill('evenodd');
        ctx.strokeStyle='rgba(206,206,164,.55)';ctx.lineWidth=1;ctx.stroke();
      }
      const waterLabels=[];
      ctx.fillStyle=palette.water;
      ctx.strokeStyle=palette.shore;
      ctx.lineWidth=.55;
      for (const body of this.geo.bodies) {
        if (!visible(body.bounds) || ((body.bounds[2]-body.bounds[0])*(body.bounds[3]-body.bounds[1])) < view.zoom**2*4) continue;
        ctx.beginPath();
        for (const ring of body.rings) trace(ring,true);
        ctx.fill('evenodd');
        ctx.stroke();
        if (!mini && body.name && body.bounds[2]-body.bounds[0] > view.zoom * 56) waterLabels.push(body);
      }
      ctx.lineJoin='round';
      ctx.lineCap='round';
      for (const type of [3,2,1,0]) {
        if (view.zoom > (type === 3 ? 12 : type === 2 ? 95 : type === 1 ? 700 : Infinity)) continue;
        ctx.beginPath();
        for (const road of this.roads) if (road.type === type && visible(road.bounds)) trace(road.points);
        ctx.lineWidth=[2.55,1.35,.85,.55][type]*(mini?Math.min(1.32,Math.max(.85,4.2/view.zoom)):1);
        ctx.strokeStyle=[palette.highway,palette.secondary,palette.local,palette.local][type];
        ctx.stroke();
      }
      if(!mini && view.coinRoutes)for(const route of view.coinRoutes){
        const points=route.coins;if(!points.length || !points.some(p=>onScreen(p,30)))continue;
        ctx.save();ctx.strokeStyle='#ffcf74';ctx.lineWidth=3;ctx.setLineDash([2,4]);ctx.beginPath();
        for(const [i,p] of points.entries())i?ctx.lineTo(x(p.x),z(p.z)):ctx.moveTo(x(p.x),z(p.z));
        ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#fff2cb';ctx.font='bold 11px system-ui';ctx.fillText(route.remaining+' coins',x(points[0].x)+5,z(points[0].z)-7);ctx.restore();
      }
      if(!mini && view.traffic){
        ctx.save();ctx.lineWidth=4;ctx.lineCap='round';
        for(const vehicle of view.traffic){
          if(!vehicle.from || !vehicle.to || !onScreen(vehicle,40))continue;
          ctx.strokeStyle=vehicle.speed<2?'#e28773':vehicle.speed<7?'#edca77':'#81cbb5';
          ctx.beginPath();ctx.moveTo(x(vehicle.from.x),z(vehicle.from.z));ctx.lineTo(x(vehicle.to.x),z(vehicle.to.z));ctx.stroke();
        }
        ctx.restore();
      }
      if (view.route?.path.length) {
        const path=view.route.path,actor=view.driving?view.car:view.player;
        let closest=1,t=0,distance=Infinity;
        if(actor)for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
          const s=Math.min(1,Math.max(0,((actor.x-a.x)*dx+(actor.z-a.z)*dz)/(dx*dx+dz*dz||1)));
          const d=(actor.x-a.x-dx*s)**2+(actor.z-a.z-dz*s)**2;
          if(d<distance){closest=i;t=s;distance=d;}
        }
        if(path.length>1){
          const a=path[closest-1],b=path[closest],turn={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
          const draw=(points,ink,thick,dashes=[])=>{
            if(points.length<2)return;
            ctx.beginPath();ctx.moveTo(x(points[0].x),z(points[0].z));
            for(let i=1;i<points.length;i++)ctx.lineTo(x(points[i].x),z(points[i].z));
            ctx.strokeStyle=ink;ctx.lineWidth=thick;ctx.setLineDash(dashes);ctx.stroke();ctx.setLineDash([]);
          };
          const future=[turn,...path.slice(closest)];
          draw(mini?[...path.slice(Math.max(0,closest-2),closest),turn]:[...path.slice(0,closest),turn],'#94876c',mini?1.9:2.2);
          draw(future,'#283029',mini?5:6);
          const ink=view.highContrast?'#fff4c9':!mini?'#83c9f5':palette.route;
          if(closest===1 && future.length>2)draw(future.splice(0,1).concat(future[0]),ink,2.2,[3,3]);
          draw(future.slice(0,-1),ink,mini?2.7:3.1,view.highContrast?[8,3]:[]);
          draw(future.slice(-2),ink,mini?2.1:2.4,[3,3]);
        }
        if(!mini){
          let last=null;
          for(let i=Math.max(1,closest);i<view.route.path.length;i++){
            const a=view.route.path[i-1],b=view.route.path[i],ax=x(a.x),az=z(a.z),bx=x(b.x),bz=z(b.z);
            const len=Math.hypot(bx-ax,bz-az);
            if(len<5 || !onScreen(b) || last && Math.hypot(last[0]-bx,last[1]-bz)<58) continue;
            ctx.save();ctx.translate(bx,bz);ctx.rotate(Math.atan2(bz-az,bx-ax));ctx.beginPath();ctx.moveTo(-4,-3);ctx.lineTo(0,0);ctx.lineTo(-4,3);
            ctx.strokeStyle='#fff2c7';ctx.lineWidth=1.4;ctx.stroke();ctx.restore();last=[bx,bz];
          }
        }
      }
      if(view.arrival && view.route?.path.length) {
        const roadEnd=view.route.path.at(-1),lot=view.arrival,walk=lot.threshold;
        ctx.save();ctx.beginPath();ctx.moveTo(x(roadEnd.x),z(roadEnd.z));ctx.lineTo(x(lot.parking.x),z(lot.parking.z));ctx.lineTo(x(walk.x),z(walk.z));
        if(view.zoom<8){const px=x(lot.parking.x),py=z(lot.parking.z);ctx.moveTo(px-3,py-3);ctx.lineTo(px-3,py+2);ctx.lineTo(px+3,py+2);}
        ctx.strokeStyle='#fbebc6';ctx.lineWidth=2.6;ctx.setLineDash([1,4]);ctx.stroke();ctx.restore();
      }
      const avoid=[];
      const selectedStop=view.stops?.find(p=>p.active);
      const label = (text, px, py, fill, weight='500',size=11) => {
        ctx.font = weight+' '+size+'px system-ui';
        const len = ctx.measureText(text).width;
        if(!mini && text===selectedStop?.label){px=ND.clamp(px,4,Math.max(4,w-len-4));py=ND.clamp(py,size+4,h-4);}
        const bounds=[px-2,py-size,px+len+2,py+3];
        if(mini && (Math.abs(px-w/2)>w*.48 || Math.abs(py-h/2)>h*.43))return;
        if (bounds[0]<0 || bounds[2]>w || bounds[1]<0 || bounds[3]>h ||
          avoid.some((b) => b[0]<bounds[2]&&b[2]>bounds[0]&&b[1]<bounds[3]&&b[3]>bounds[1])) return;
        avoid.push(bounds);
        if(fill==='#b0ced0' && len>65){ctx.fillStyle='rgba(24,50,49,.72)';ctx.fillRect(px-2,py-size,len+5,size+4);}
        ctx.strokeStyle='#172823';
        ctx.fillStyle=fill;
        ctx.lineWidth=2.8;
        ctx.strokeText(text,px,py);
        ctx.fillText(text,px,py);
      };
      if (!mini) {
        const towns = this.geo.towns.slice().sort((a,b) => {
          const rank=(town)=>['Grand Rapids','Duluth','Hibbing','Virginia','Tower'].includes(town.name)?0:1;
          return rank(a)-rank(b);
        });
        for (const t of towns) {
          if (!onScreen(t) || (view.zoom>180 && !['Grand Rapids','Hibbing','Virginia','Duluth','Tower','Grand Marais','International Falls'].includes(t.name))) continue;
          if(selectedStop && selectedStop.label!==t.name && Math.hypot(x(t.x)-x(selectedStop.x),z(t.z)-z(selectedStop.z))<20 && view.zoom>100)continue;
          ctx.globalAlpha=['Grand Rapids','Duluth','Hibbing','Virginia','Tower'].includes(t.name)?1:ND.clamp((190-view.zoom)/28,.18,1);
          ctx.fillStyle='#e1d5b6';
          ctx.beginPath();
          ctx.arc(x(t.x),z(t.z),2.2,0,2*Math.PI);
          ctx.fill();
          label(t.name,x(t.x)+6,z(t.z)+4,palette.label,'650',11);
        }
        ctx.globalAlpha=1;
        if(view.zoom>380)label('NORTHERN MINNESOTA',16,23,'#c0c9ad','600',10);
        for (const b of waterLabels) {
          label(b.name, x((b.bounds[0]+b.bounds[2])/2), z((b.bounds[1]+b.bounds[3])/2),'#b0ced0','500',10);
        }
        if (view.zoom < 22) {
          const named=new Map();
          for(const road of this.labelRoads){
            if(!road.name || !visible(road.bounds) || view.zoom>9 && road.type>1)continue;
            let path=[],span=0;
            for(let i=0;i<road.points.length;i+=2){
              const px=x(road.points[i]),py=z(road.points[i+1]);
              if(px<0 || px>w || py<0 || py>h){if(span>90)break;path=[];span=0;continue;}
              const prev=path.at(-1);
              if(prev)span+=Math.hypot(px-prev.x,py-prev.y);
              path.push({x:px,y:py,d:span});
            }
            if(path.length<2 || span<60)continue;
            ctx.font=(road.type<2?'600 ':'500 ')+'10px system-ui';
            const letters=Array.from(road.name),widths=letters.map(c=>ctx.measureText(c).width+(road.type===0?.23:0)),width=widths.reduce((a,b)=>a+b,0);
            if(span<width+(road.type<2?45:32))continue;
            let seg=1;
            const sample=d=>{
              while(seg<path.length-1 && path[seg].d<d)seg++;
              const a=path[seg-1],b=path[seg],t=(d-a.d)/Math.max(.001,b.d-a.d);
              return [a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,Math.atan2(b.y-a.y,b.x-a.x)];
            };
            const [cx,cy,mid]=sample(span*.5),bounds=[cx-width*.55,cy-12,cx+width*.55,cy+9];
            if((named.get(road.name)||[]).some(p=>Math.hypot(p[0]-cx,p[1]-cy)<230) || avoid.some(b=>b[0]<bounds[2] && b[2]>bounds[0] && b[1]<bounds[3] && b[3]>bounds[1]))continue;
            const reverse=Math.cos(mid)<0,glyphs=[];seg=1;let at=(span-width)*.5;
            for(let j=0;j<letters.length;j++){
              const k=reverse?letters.length-1-j:j,t=sample(at+widths[k]*.5);at+=widths[k];
              if(Math.cos(t[2]-mid)<.77){glyphs.length=0;break;}
              glyphs.push([letters[k],t]);
            }
            if(!glyphs.length)continue;
            if(!named.has(road.name))named.set(road.name,[]);named.get(road.name).push([cx,cy]);avoid.push(bounds);
            ctx.save();ctx.textAlign='center';ctx.strokeStyle='#25352e';ctx.fillStyle='#e1dfcd';ctx.lineWidth=2.7;
            for(const [letter,[px,py,angle]] of glyphs){ctx.save();ctx.translate(px,py);ctx.rotate(angle+(reverse?Math.PI:0));ctx.strokeText(letter,0,-3);ctx.fillText(letter,0,-3);ctx.restore();}
            ctx.restore();
          }
        }
        const miles = view.zoom > 85 ? 10 : view.zoom > 20 ? 2 : view.zoom > 6 ? .5 : .1;
        const line = miles / ND.MILES / view.zoom;
        ctx.strokeStyle = '#eee4cb';
        ctx.fillStyle = '#eee4cb';
        ctx.font = '10px system-ui';
        ctx.beginPath();
        ctx.moveTo(17,h-24); ctx.lineTo(17,h-19); ctx.lineTo(17+line,h-19); ctx.lineTo(17+line,h-24);
        ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillText(miles+' mi',17,h-27);
      }
      if(mini && view.zoom<5){
        const nearby=this.geo.nearest(view.player.x,view.player.z,28),name=nearby?.segment.name;
        if(name){const short=name.replace(/\b(Avenue|Street|Highway|Boulevard|Drive|Road)\b/gi,m=>({avenue:'Ave',street:'St',highway:'Hwy',boulevard:'Blvd',drive:'Dr',road:'Rd'})[m.toLowerCase()]);
          label(short,7,h-19,'#e7e4ce','600',10);}
      }
      for (const p of view.stops || []) {
        if (!onScreen(p)) {
          if(mini && p.active){
            const dx=x(p.x)-w/2,dy=z(p.z)-h/2,s=Math.min((w/2-12)/Math.max(1,Math.abs(dx)),(h/2-14)/Math.max(1,Math.abs(dy)));
            ctx.save();ctx.translate(w/2+dx*s,h/2+dy*s);ctx.rotate(Math.atan2(dy,dx));ctx.fillStyle=palette.route;
            ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(-4,-4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore();
          }
          continue;
        }
        ctx.save();
        ctx.translate(x(p.x),z(p.z));
        if(p.active && view.driving && !matchMedia('(prefers-reduced-motion: reduce)').matches){
          const pulse=(performance.now()%1600)/1600;ctx.save();ctx.globalAlpha=1-pulse;ctx.strokeStyle='#b3dcff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x(p.x),z(p.z),8+pulse*7,0,Math.PI*2);ctx.stroke();ctx.restore();
        }
        const size=p.active?(p.arrived?6.5:8):6;
        ctx.translate(0,-size);
        ctx.beginPath();ctx.moveTo(0,size);ctx.lineTo(-size,0);ctx.lineTo(-size,-size*.53);
        ctx.lineTo(0,-size*1.19);ctx.lineTo(size,-size*.53);ctx.lineTo(size,0);ctx.closePath();
        ctx.globalAlpha=mini && !p.active && p.id==='office'?.54:1;
        ctx.fillStyle=p.active?palette.route:p.access?'#8cbebf':p.id==='office'?'#a1bfb2':'#8fa89e';ctx.fill();ctx.strokeStyle='#17271f';ctx.lineWidth=p.active?2:1.45;ctx.stroke();
        if(p.id==='hoyt'){ctx.strokeStyle='#d7c6a2';ctx.lineWidth=1.2;ctx.strokeRect(-size-2,-size*1.21,size*2+4,size*2.06);}
        ctx.font='bold '+(size+2)+'px system-ui';ctx.fillStyle='#1e352a';ctx.textAlign='center';
        ctx.fillText(p.active && p.arrived && p.visiting?'⌂':p.access?'≈':p.done?'✓':({office:'▤',cabin:'Λ',duluth:'≋',hoyt:'S'})[p.id]||'·',0,1);
        ctx.restore();
        if (!mini && p.active) label(p.label,x(p.x)+8,z(p.z)-2,palette.route,'700',11);
      }
      if(mini && view.officeDoor && onScreen(view.officeDoor)){
        const dx=x(view.officeDoor.x),dz=z(view.officeDoor.z);
        ctx.fillStyle='#263d38';ctx.fillRect(dx-4,dz-5,8,10);
        ctx.strokeStyle='#e9c47c';ctx.lineWidth=1.2;ctx.strokeRect(dx-4,dz-5,8,10);ctx.fillStyle='#e9c47c';ctx.fillRect(dx+1,dz,1.5,1.5);
      }
      if (view.car && !view.driving && onScreen(view.car)) {
        ctx.fillStyle='#d6dfd6';
        ctx.strokeStyle='#142826';
        ctx.lineWidth=1.6;
        ctx.fillRect(x(view.car.x)-3,z(view.car.z)-4,6,8);
        ctx.strokeRect(x(view.car.x)-3,z(view.car.z)-4,6,8);
      }
      if(view.previewCenter && !mini){
        const cx=x(view.player.x),cz=z(view.player.z),sw=w*6/view.zoom,sh=h*6/view.zoom;
        ctx.save();ctx.strokeStyle='#f3d89d';ctx.setLineDash([3,3]);ctx.strokeRect(cx-sw/2,cz-sh/2,sw,sh);ctx.restore();
      }
      if(view.driving && view.car && onScreen(view.car)){
        ctx.beginPath();ctx.arc(x(view.car.x),z(view.car.z),mini?7:9,0,Math.PI*2);
        ctx.fillStyle='#5caedb';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
      }
      if (view.player && onScreen(view.player)) {
        ctx.save();
        ctx.translate(x(view.player.x),z(view.player.z));
        ctx.rotate(view.player.yaw);
        ctx.beginPath();
        ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3.5);ctx.lineTo(-6,6);ctx.closePath();
        ctx.fillStyle='#f6f1e3';
        ctx.strokeStyle='#20362e';
        ctx.lineWidth=2;
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle='#e3ecdf';
      ctx.textAlign='right';
      ctx.font='650 10px system-ui';
      if(mini){ctx.beginPath();ctx.moveTo(w-16,3);ctx.lineTo(w-16,7);ctx.strokeStyle='#d7dfcf';ctx.lineWidth=1.5;ctx.stroke();}
      ctx.fillText('N',w-12,16);
      ctx.textAlign='left';
    }
  }

  ND.MapPainter = MapPainter;
})();
