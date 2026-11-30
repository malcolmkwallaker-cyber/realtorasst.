'use strict';
(() => {
  const fish=['Walleye','Northern pike','Yellow perch','Black crappie','Bluegill','Pumpkinseed','Smallmouth bass','Largemouth bass','Rock bass','White sucker'];
  function install(g){
    function marker(id,activity,label,point,town,extra={}){
      if(!point)return;g.arcade.stops[id]={...point,...extra,id,kind:'field-activity',activity,label,town};
    }
    const trail=g.world.landings['tioga-lake'];
    const pit=g.world.landings['tioga-pit'];
    if(trail && pit)for(let i=0;i<5;i++){
      const t=i/4,x=trail.x+(pit.x-trail.x)*t,z=trail.z+(pit.z-trail.z)*t;
      let point=null;
      for(let radius=0;radius<=120 && !point;radius+=4)for(let n=0;n<16 && !point;n++){
        const angle=n*Math.PI/8,px=x+Math.cos(angle)*radius,pz=z+Math.sin(angle)*radius;
        if(!g.geo.wet(px,pz) && g.world.allowed(px,pz,.3,false) && !Object.values(g.arcade.stops).some(s=>s.activity==='hike' && Math.hypot(s.x-px,s.z-pz)<9))point={x:px,z:pz};
      }
      if(point)marker('trail-'+i,'hike','Tioga viewpoint '+(i+1),point,'Cohasset',{index:i});
    }
    Object.entries(g.world.townStops).filter(([,p])=>p).slice(0,20).forEach(([town,p],i)=>{
      marker('photo-hunt-'+i,'photo','Photo hunt · '+town,p,town,{index:i});
    });
    for(const [i,town] of ['Grand Rapids','Hibbing','Duluth','Virginia'].entries())marker('stash-'+i,'stash','Trail clue · '+town,g.world.townStops[town],town,{index:i});
    Object.entries(g.world.townStops).filter(([town,p])=>p && !['Duluth','Aerial Lift Bridge'].includes(town)).slice(0,10).forEach(([town,p],i)=>marker('cache-'+i,'cache','Geocache · '+town,{x:p.x+2.2,z:p.z+1.3},town,{index:i}));
    const birds=['Common loon','Bald eagle','Blue jay','Black-capped chickadee','Gray jay','Northern flicker','Pileated woodpecker','Common raven','Barred owl','Great blue heron','Trumpeter swan','Red-winged blackbird','Pine siskin','Red-breasted nuthatch','American robin'];
    Object.entries(g.world.townStops).filter(([,p])=>p).slice(0,15).forEach(([town,p],i)=>marker('bird-'+i,'bird','Bird hide · '+town,{x:p.x-4,z:p.z+3},town,{species:birds[i]}));
    const woods=g.world.townStops.Hibbing;
    for(let i=0;i<5;i++)marker('mushroom-'+i,'mushroom','Fall mushroom patch '+(i+1),{x:woods.x+4+i*2,z:woods.z-4-i},'Hibbing',{index:i});
    const grove=g.world.townStops.Coleraine;
    for(let i=0;i<3;i++)marker('berries-'+i,'berries','Summer berry patch '+(i+1),{x:grove.x-5-i*3,z:grove.z-2-i*2},'Coleraine');
    const coleraine=g.world.townStops.Coleraine;
    const green=g.geo.nearest(coleraine.x,coleraine.z,5000,s=>/green way|golf course/i.test(s.name));
    marker('golf-eagle','golf','Eagle Ridge · 3-hole game',green||coleraine,'Coleraine');
    marker('range-lanes','bowling','Range Lanes · bowling',g.world.townStops.Hibbing,'Hibbing');
    marker('darts-office','darts','Office breakroom darts',ND.toWorld(g.world.features.office,-3.4,2.7),'Grand Rapids');
    const office=g.world.features.office;
    marker('coffee-order','coffee','Coffee run · office order',office.deskApproach,'Grand Rapids',{step:'order'});
    const cafe=g.geo.nearest(office.x+145,office.z+76,250,s=>s.a.component===g.geo.network);
    if(cafe)marker('coffee-counter','coffee','Pick up coffee',cafe,'Grand Rapids',{step:'collect'});
    for(let i=0;i<10;i++){
      const road=g.geo.nearest(office.x+45+i*34,office.z-30+i*12,200,s=>s.a.component===g.geo.network);if(road)marker('flyer-'+i,'flyer','Flyer delivery '+(i+1),{x:road.x+Math.cos(road.heading)*(road.segment.width/2+1.2),z:road.z+Math.sin(road.heading)*(road.segment.width/2+1.2)},'Grand Rapids',{index:i});
    }
    marker('charity-5k','charityrun','Grand Rapids charity 5K',office.lobby,'Grand Rapids');
    marker('parade','parade','Independence Day parade float',ND.toWorld(office,office.w/2+8,-office.d/2),'Grand Rapids');
    marker('ice-festival','icefestival','Winter ice sculpture festival',g.world.townStops.Hibbing,'Hibbing');
    marker('farmers-market','marketbooth','Saturday farmers market',g.world.townStops['Grand Rapids'],'Grand Rapids');
    marker('school-raffle','raffle','School fundraiser raffle',g.world.townStops.Coleraine,'Coleraine');
    const hues=['#262d31','#4b3830','#477dad','#696e65','#999e9a','#ab8e64','#272725','#282a31','#8e7765','#718791','#e7e8e1','#292a2c','#887e59','#718085','#995b40'];
    g.arcade.fieldScenes=[];
    for(const [i,name] of birds.entries()){
      const stop=g.arcade.stops['bird-'+i];if(!stop)continue;const m=new ND.Mesh(),tone=ND.color(hues[i]),beak=ND.color('#bea469');
      const water=[0,9,10].includes(i),large=water||[1,6,7,8].includes(i),size=large?.65:.38;
      m.box(-.11,0,-.12,.22,1.05,.24,ND.color('#68513b'));m.box(-.46,1.03,-.12,.94,.09,.23,ND.color('#79634c'));
      m.ellipsoid(0,1.2,0,size*.47,size*.55,size,tone,-1,9,4);
      const neck=water?.42:.22;m.ellipsoid(0,1.25+neck,-size*.62,size*.32,size*.38,size*.37,ND.color(i===1?'#eae8d5':hues[i]),-1,9,4);
      m.ellipsoid(0,1.23+neck,-size*.94,.065,.052,water?.20:.10,beak);
      m.ellipsoid(0,1.13,size*.70,size*.22,size*.13,size*.62,tone);
      for(const side of [-1,1]){m.ellipsoid(side*size*.36,1.20,.025,size*.13,size*.37,size*.64,ND.color(i===11?'#a94232':i===2?'#30547d':'#575755'));m.ellipsoid(side*size*.26,1.28+neck,-size*.78,.025,.025,.025,ND.color('#161919'));}
      stop.subject={x:stop.x+1.6,z:stop.z-2.8};g.arcade.fieldScenes.push({stop,x:stop.subject.x,z:stop.subject.z,mesh:g.renderer.upload(m),kind:'bird'});
    }
    const parade=g.arcade.stops.parade;
    for(const [theme,tone] of [['pine bough','#487359'],['red canoe','#a64b3d'],['loon and reeds','#517690']]){
      const m=new ND.Mesh();m.box(-1.05,.48,-1.85,2.1,.32,3.7,ND.color(tone));m.box(-1.03,.32,-1.82,2.06,.16,3.64,ND.color('#ecddb1'));
      for(const x of [-1,1])for(const z of [-1.12,1.12])m.ellipsoid(x,.32,z,.17,.31,.31,ND.color('#383b39'),-1,8,4);
      if(theme==='red canoe'){m.ellipsoid(0,1.04,0,.42,.34,1.3,ND.color('#a9463a'));m.ellipsoid(0,1.28,0,.28,.12,1.13,ND.color('#d6be8c'));}
      else if(theme==='loon and reeds'){m.ellipsoid(0,1.13,.12,.42,.36,.80,ND.color('#252b2b'));m.ellipsoid(0,1.53,-.51,.23,.32,.25,ND.color('#24282c'));m.ellipsoid(0,1.52,-.84,.08,.065,.20,ND.color('#b4aa82'));}
      else for(const z of [-.9,0,.9]){m.ellipsoid(0,1.18,z,.36,.45,.36,ND.color('#476e49'));m.ellipsoid(0,1.55,z,.24,.39,.24,ND.color('#4b8055'));}
      g.arcade.fieldScenes.push({kind:'float',theme,x:parade.x,z:parade.z,mesh:g.renderer.upload(m)});
    }
    for(const [id,kind] of [['ice-festival','festival'],['farmers-market','booth']]){
      const stop=g.arcade.stops[id],road=g.geo.nearest(stop.x,stop.z,100);
      const offset=road?road.segment.width/2+3:4,yaw=road?.heading||0,origin={x:stop.x+Math.cos(yaw)*offset,z:stop.z+Math.sin(yaw)*offset};
      const m=new ND.Mesh(),wood=ND.color('#826849');m.box(-1.3,.65,-.6,2.6,.15,1.2,wood);
      for(const x of [-1.16,1.16])for(const z of [-.50,.5])m.box(x,0,z,.09,2.05,.09,wood);
      m.box(-1.46,2.06,-.75,2.92,.12,1.5,ND.color(kind==='booth'?'#66815a':'#96584a'));
      if(kind==='festival'){
        m.box(2,0,-.7,1.2,.23,1.4,ND.color('#b9dceb'));
        m.ellipsoid(2.6,.60,0,.46,.41,.67,ND.color('#91c9dd'));m.ellipsoid(2.6,.98,-.40,.22,.35,.24,ND.color('#b9e3ed'));m.ellipsoid(2.6,1.02,-.71,.08,.06,.17,ND.color('#a3d4e3'));
        for(let i=0;i<4;i++)m.ellipsoid(-.6+i*.32,.91,-.1,.10,.14,.10,ND.color('#ab5143'));
      }else for(let i=0;i<9;i++)m.ellipsoid(-.82+(i%5)*.35,.91,-.2+Math.floor(i/5)*.40,.15,.11,.15,ND.color(i%2?'#dbaf52':'#ac5d47'));
      Object.assign(stop,origin);g.arcade.fieldScenes.push({kind,x:origin.x,z:origin.z,mesh:g.renderer.upload(m)});
    }
    const shore=g.world.landings['tioga-lake'];if(!shore)return;
    g.arcade.stops['pokegama-fishing']={...shore,id:'pokegama-fishing',kind:'field-activity',label:'Pokegama Lake fishing',activity:'fishing'};
  }
  function sport(ui,kind,finish){
    const g=ui.game;let attempt=0,total=0;
    function round(){
      const target=[.37,.71,.48][attempt],start=performance.now();
      ui.dialog(kind,['Round '+(attempt+1)+' of 3 · Aim and choose your power.'],[ND.button('Play shot',()=>{
        const error=Math.abs(Number(aim.value)/100-target)+Math.abs(power()-.6)*.48;
        const score=Math.max(1,Math.round(10-error*15));total+=score;attempt++;
        if(attempt===3)finish(total);else round();
      }),ND.button('Leave activity',()=>ui.close())]);
      const box=ui.content.querySelector('.dialog-copy'),aim=document.createElement('input'),label=document.createElement('label'),meter=document.createElement('meter');
      aim.type='range';aim.min=0;aim.max=100;aim.value=50;label.textContent='Aim · target '+Math.round(target*100)+' ';label.append(aim);box.append(label);
      meter.max=1;meter.optimum=.6;meter.low=.46;meter.high=.74;meter.setAttribute('aria-label','Shot power');const powerLabel=document.createElement('label');powerLabel.textContent='Power · target 60% ';powerLabel.append(meter);box.append(powerLabel);
      const power=()=>.5+.5*Math.sin((performance.now()-start)/380);
      const update=()=>{if(meter.isConnected){meter.value=power();requestAnimationFrame(update);}};update();
    }round();
  }
  function play(ui,stop){
    const g=ui.game,c=g.career;
    if(stop.activity==='hike'){
      if(g.driving){ui.notice('Park and walk to the viewpoint.');return;}
      const recorded=c.state.ledger.some(l=>l.kind==='viewpoint' && l.item===stop.id);
      ui.dialog(stop.label,[recorded?'Already in your hiking scrapbook.':'Look across the Tioga approach and record the view.'],[ND.button('Take trail photo',()=>{if(!recorded){c.state.ledger.push({kind:'viewpoint',item:stop.id,label:stop.label,amount:0,day:c.state.minute});g.scenicPhoto({id:stop.id,name:stop.label});}ui.close();}),ND.button('Leave viewpoint',()=>ui.close())]);return;
    }
    if(stop.activity==='photo'){
      ui.dialog(stop.label,['Frame the town from this stop.'],[ND.button('Photograph the view',()=>{if(!c.state.ledger.some(l=>l.kind==='photo-discovery' && l.item===stop.id)){c.state.cash+=10;c.state.ledger.push({kind:'photo-discovery',item:stop.id,label:stop.label,amount:10,day:c.state.minute});}g.scenicPhoto({id:stop.id,name:stop.label});g.save();ui.close();}),ND.button('Back to the street',()=>ui.close())]);return;
    }
    if(stop.activity==='stash'){
      const month=Math.floor(c.day.index/30),clue=['At the Rapids where the office opens.','Follow Howard Street to the Range city.','Seek the port beneath the lift bridge.','Look in the Queen City of the North.'][month%4];
      const done=c.state.ledger.some(l=>l.kind==='treasure' && l.month===month);
      if(stop.index!==month%4 || done){ui.notice(done?'This month’s stash is already collected.':clue);return;}
      c.roadCoins(35,'Monthly town treasure');c.state.ledger.push({kind:'treasure',month,label:clue,amount:0,day:c.state.minute});g.changed('Found the monthly stash · +35 road coins');return;
    }
    if(stop.activity==='cache'){
      if(c.state.ledger.some(l=>l.kind==='cache' && l.item===stop.id)){ui.notice('This cache is in your logbook.');return;}
      c.state.cash+=25;c.state.ledger.push({kind:'cache',item:stop.id,badge:stop.town+' trail finder',label:stop.label,amount:25,day:c.state.minute});g.changed('Geocache found · '+stop.town);return;
    }
    if(stop.activity==='bird'){
      ui.dialog(stop.label,['Through the binoculars · '+stop.species+'.'],[ND.button('Log sighting and photograph',()=>{if(!c.state.ledger.some(l=>l.kind==='bird' && l.item===stop.id)){c.state.ledger.push({kind:'bird',item:stop.id,species:stop.species,label:stop.species,amount:0,day:c.state.minute});if(stop.subject)g.player.yaw=Math.atan2(stop.subject.x-g.player.x,g.player.z-stop.subject.z);g.scenicPhoto({id:stop.id,name:stop.species+' habitat · '+stop.town});g.changed();}ui.close();}),ND.button('Lower binoculars',()=>ui.close())]);return;
    }
    if(stop.activity==='mushroom'){
      if(ND.marketSeason(c.day.index)!=='fall'){ui.notice('These game tokens return in fall.');return;}
      const year=Math.floor((c.day.index+315)/365),found=c.state.ledger.filter(l=>l.kind==='mushroom' && l.year===year);
      if(found.some(l=>l.item===stop.id)){ui.notice('Patch already collected.');return;}
      c.state.ledger.push({kind:'mushroom',item:stop.id,year,label:stop.label,amount:0,day:c.state.minute});if(found.length===4)c.state.ledger.push({kind:'pantry',item:'soup',label:'Trail soup',amount:0,day:c.state.minute});
      g.changed((found.length+1)+'/5 mushroom tokens'+(found.length===4?' · Soup ready':''));return;
    }
    if(stop.activity==='berries'){
      if(ND.marketSeason(c.day.index)!=='summer'){ui.notice('Berries ripen in summer.');return;}
      const year=Math.floor((c.day.index+315)/365),found=c.state.ledger.filter(l=>l.kind==='berries' && l.year===year);
      if(found.some(l=>l.item===stop.id)){ui.notice('Already picked.');return;}
      c.state.ledger.push({kind:'berries',item:stop.id,year,label:stop.label,amount:0,day:c.state.minute});if(found.length===2)c.state.ledger.push({kind:'pantry',item:'pie',label:'Homemade berry pie',amount:0,day:c.state.minute});g.changed((found.length+1)+'/3 berry baskets'+(found.length===2?' · Pie baked':''));return;
    }
    if(stop.activity==='golf'){
      sport(ui,'Eagle Ridge golf',score=>{const strokes=18-Math.floor(score/3),prize=strokes<=12?15:0;if(c.record.golfGuest){c.record.golfGuest=false;c.trust(5,'Spent a round discussing the client’s plans.');}c.state.cash+=prize;c.state.ledger.push({kind:'golf',score:strokes,label:'Three-hole golf · par 12',amount:prize,day:c.state.minute});g.changed();ui.dialog('Golf scorecard',[strokes+' strokes · Par 12 · '+ND.money(prize)],[ND.button('Leave course',()=>ui.close())]);});return;
    }
    if(stop.activity==='bowling'){
      sport(ui,'Range Lanes',score=>{const prize=score>=27?15:3;c.state.cash+=prize;c.state.ledger.push({kind:'bowling',morale:c.day.index%7===4?2:0,score,label:score>=27?'Strike bonus':'Three-frame bowling',amount:prize,day:c.state.minute});g.changed();ui.dialog('Bowling score',[score+' pins in three frames · '+ND.money(prize)],[ND.button('Leave the alley',()=>ui.close())]);});return;
    }
    if(stop.activity==='darts'){
      sport(ui,'Three darts',score=>{c.state.ledger.push({kind:'darts',score,label:'Breakroom darts',amount:0,day:c.state.minute});g.changed();ui.dialog('Darts score',[score+' / 30 · Closest to the bullseye scores ten.'],[ND.button('Back to the office',()=>ui.close())]);});return;
    }
    if(stop.activity==='coffee'){
      const r=c.day;
      if(r.coffeeRun==='done'){ui.notice('Today’s order is complete.');return;}
      if(stop.step==='order' && !r.coffeeRun){r.coffeeRun='ordered';r.coffeeUntil=c.state.minute+10;g.changed('Coffee order · 10 game minutes to return');g.setGPS('coffee-counter',true);return;}
      if(r.coffeeRun && c.state.minute>r.coffeeUntil){delete r.coffeeRun;g.changed('The order expired. Start a fresh run at the office.');return;}
      if(stop.step==='collect' && r.coffeeRun==='ordered'){if(!g.driving){ui.notice('Collect the office order in your vehicle.');return;}r.coffeeRun='carrying';g.changed('Coffee picked up');g.setGPS('coffee-order',true);return;}
      if(stop.step==='order' && r.coffeeRun==='carrying'){r.coffeeRun='done';c.state.ledger.push({kind:'coffee-run',label:'Office coffee delivery',morale:3,amount:0,day:c.state.minute});g.changed('Coffee delivered · +3 morale');return;}
      ui.notice('Check your marked coffee stop.');return;
    }
    if(stop.activity==='flyer'){
      if(g.driving){ui.notice('Park and deliver the flyer on foot.');return;}
      const drops=c.day.flyerDrops||=[];if(drops.includes(stop.id)){ui.notice('Already delivered here.');return;}
      drops.push(stop.id);if(drops.length===10){c.state.cash+=20;c.state.ledger.push({kind:'flyer-delivery',label:'Ten flyers delivered',amount:20,day:c.state.minute});}
      g.changed(drops.length+'/10 flyers delivered'+(drops.length===10?' · $20 earned':''));if(drops.length<10){const next=Object.values(g.arcade.stops).find(p=>p.activity==='flyer' && !drops.includes(p.id));if(next)g.setGPS(next.id);}return;
    }
    if(stop.activity==='charityrun'){
      if(c.day.charityFinish){ui.notice('You have finished today’s charity 5K.');return;}
      let distance=0;const started=performance.now();let onBeat=false;
      function lap(){ui.dialog('Grand Rapids charity 5K',[distance+' / 5,000 m · Run each leg with the pacing group.'],[ND.button('Stride on green',()=>{if(!onBeat){ui.notice('Hold for the green beat.');return;}distance+=500;if(distance<5000){lap();return;}c.day.charityFinish=true;c.addTime(30);c.state.ledger.push({kind:'charity-run',label:'Charity 5K',standing:2,seconds:Math.round((performance.now()-started)/1000),amount:0,day:c.state.minute});g.changed('Finished the charity 5K · +2 reputation');ui.close();}),ND.button('Leave run',()=>ui.close())]);const p=ui.content.querySelector('.dialog-copy p');const frame=()=>{if(!p.isConnected)return;const t=(performance.now()-started)/1000;onBeat=(t%1)<.46;p.textContent=distance+' / 5,000 m · '+Math.floor(t)+' s · '+(onBeat?'● Stride now':'○ Wait for beat');p.style.color=onBeat?'#ade9a6':'';requestAnimationFrame(frame);};frame();}lap();return;
    }
    if(stop.activity==='parade'){
      const date=new Date(Date.UTC(2026,10,23+c.day.index));
      if(date.getUTCMonth()!==6 || date.getUTCDate()!==4){ui.notice('The Grand Rapids float rolls on July 4.');return;}
      ui.dialog('July Fourth parade',['The '+(c.day.floatTheme||'pine bough')+' float lines up at the office.'],[...['red canoe','loon and reeds','pine bough'].map(theme=>ND.button('Decorate with '+theme,()=>{c.day.floatTheme=theme;g.save();play(ui,stop);})),ND.button('Ride the float',()=>{if(!c.day.floatRidden){c.day.floatRidden=true;c.state.ledger.push({kind:'parade',label:'Grand Rapids Independence Day parade',standing:3,amount:0,day:c.state.minute});g.changed('The crowd waves · +3 reputation');}ui.close();}),ND.button('Leave parade',()=>ui.close())]);return;
    }
    if(stop.activity==='icefestival'){
      if(ND.marketSeason(c.day.index)!=='winter'){ui.notice('The ice sculptures return in winter.');return;}
      ui.dialog('Hibbing winter festival',['A loon carved in clear ice overlooks the cocoa stand.'],[ND.button('Get hot chocolate',()=>ui.notice('Warm cocoa from the festival volunteers.')),...['Ice sculptor','Cocoa vendor','Skate instructor'].map(person=>ND.button('Meet the '+person.toLowerCase(),()=>{
        const year=new Date(Date.UTC(2026,10,23+c.day.index)).getUTCFullYear();if(c.state.ledger.some(l=>l.kind==='client-referral' && l.from===person && l.year===year)){ui.notice('Already introduced.');return;}c.state.ledger.push({kind:'client-referral',year,from:person,label:'Winter festival inquiry',amount:0,day:c.state.minute});g.changed(person+' joined your referral queue.');})),ND.button('Leave festival',()=>ui.close())]);return;
    }
    if(stop.activity==='marketbooth'){
      if(c.day.index%7!==5){ui.notice('The farmers market opens on Saturday.');return;}
      ui.dialog('Saturday farmers market',['Staff the homebuyers’ information booth for one hour.'],[ND.button('Work the booth',()=>{if(c.day.boothDone){ui.notice('You worked this market.');return;}c.day.boothDone=true;c.state.cash+=50;c.state.ledger.push({kind:'market-shift',label:'Saturday market booth',amount:50,day:c.state.minute});for(const from of ['Market grower','Produce shopper'])c.state.ledger.push({kind:'client-referral',from,label:'Market booth inquiry',amount:0,day:c.state.minute});c.addTime(60);g.changed('Booth shift complete · $50 and two inquiries');ui.close();}),ND.button('Leave market',()=>ui.close())]);return;
    }
    if(stop.activity==='raffle'){
      const month=Math.floor(c.day.index/30);ui.dialog('School fundraiser',['Donate a free home valuation to the monthly school raffle.'],[ND.button('Donate a valuation',()=>{if(c.state.ledger.some(l=>l.kind==='school-raffle' && l.month===month)){ui.notice('You have already donated this month.');return;}c.state.ledger.push({kind:'school-raffle',month,label:'Valuation voucher',amount:0,day:c.state.minute});c.state.ledger.push({kind:'client-referral',from:'School raffle winner',label:'Free home valuation requested',amount:0,day:c.state.minute});g.changed('Valuation winner added to your referral queue');ui.close();}),ND.button('Leave raffle',()=>ui.close())]);return;
    }
    if(stop.activity==='fishing'){
      ui.dialog('Pokegama Lake',['Cast from the landing and reel in when the float dips.'],[ND.button('Rest at the lake · 30 min',()=>{c.addTime(30);c.state.ledger.push({kind:'day-off',restThrough:c.day.index,label:'Rest at Pokegama Lake',amount:0,day:c.state.minute});g.changed('Rest restored at the lake.');ui.close();}),ND.button('Cast',()=>{
        const cast=performance.now(),bite=1.3+Math.random()*2.2;
        ui.dialog('Watch the float',['The float rests on the water.'],[ND.button('Reel in',()=>{
          const t=(performance.now()-cast)/1000;
          if(t<bite || t>bite+3.5){ui.dialog('The fish slipped away',[t<bite?'You reeled in before the bite.':'The bite passed.'],[ND.button('Cast again',()=>play(ui,stop)),ND.button('Leave the shore',()=>ui.close())]);return;}
          const species=fish[Math.floor(Math.random()*fish.length)],length=8+Math.round(Math.random()*26);
          const prize=2+Math.floor(length/6);c.state.cash+=prize;c.state.ledger.push({kind:'fish-catch',fish:species,length,label:species,amount:prize,day:c.state.minute});g.pendingScenicPhoto={id:'fish-'+species+'-'+Math.floor(c.state.minute),name:species+' · '+length+' inches',evidence:false};g.frameDirty=true;
          g.changed('Caught a '+length+' inch '+species+'.');ui.dialog('Landed the fish',[length+' in · '+species+' · '+ND.money(prize)+' prize'],[ND.button('Cast again',()=>play(ui,stop)),ND.button('Leave the shore',()=>ui.close())]);
        }),ND.button('Put away the rod',()=>ui.close())]);
        const copy=ui.content.querySelector('.dialog-copy p');setTimeout(()=>{if(copy?.isConnected){copy.textContent='The float dips. Reel in now!';g.sound.progress('reach');}},bite*1000);
      }),ND.button('Back to work',()=>ui.close())]);
    }
  }
  ND.fieldActivities={install,play,fish};
})();