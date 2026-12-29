'use strict';

(() => {
  const ND = globalThis.ND;
  const { byId, clamp, angle, time, money, button } = ND;
  const controls = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight',
    'ShiftLeft','ShiftRight','Space','KeyF','KeyQ','KeyT','KeyR','KeyL','KeyE','KeyC','KeyM','KeyP','KeyI','KeyV','Escape']);
  const keyActions = {
    KeyW:'Move forward / accelerate',KeyS:'Move back / brake',KeyA:'Step left / steer left',KeyD:'Step right / steer right',
    ArrowUp:'Move forward / accelerate (alternate)',ArrowDown:'Move back / brake (alternate)',ArrowLeft:'Turn left',ArrowRight:'Turn right',
    ShiftLeft:'Sprint',ShiftRight:'Sprint (alternate)',Space:'Handbrake / tag',KeyE:'Interact',KeyF:'Ask client to lead / aim at marker / tag',
    KeyQ:'Look at observation',KeyT:'Team / talk to a nearby person',KeyR:'Reset camera / cruise control',KeyL:'Ledger / headlights',
    KeyV:'Rear view while driving',KeyI:'Inbox',KeyC:'Change camera',KeyM:'Map / enlarge walkthrough plan',KeyP:'Phone',Tab:'Deal tab / next walkthrough observation',KeyH:'Controls / SUV horn'
  };
  const keyName=code=>code.replace(/^Key/,'').replace(/^Digit/,'').replace('Arrow','Arrow ').replace('ShiftLeft','Left Shift').replace('ShiftRight','Right Shift');
  const tagMovement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
  const turnRate = 3.05;
  const milesPerHour = 2.23694;
  const topSpeed = 120/milesPerHour;
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const direction = (a,b) => Math.atan2(b.x-a.x,a.z-b.z);
  const mix = (a,b,t) => a+(b-a)*t;

  class Game {
    constructor(geo, renderer, canvas) {
      this.canvas = canvas;
      this.geo = geo;
      this.renderer = renderer;
      this.world = new ND.World(geo,renderer);
      this.nameTags = new Map();
      this.arcade = new ND.Arcade(this.world);
      ND.fieldActivities.install(this);
      this.maps = new ND.MapPainter(geo,renderer.software);
      this.sound = new ND.Soundscape();
      this.world.trafficHorn=()=>this.sound.horn();
      this.keys = new Set();
      this.tapRemaining = new Map();
      this.ui = new ND.Interface(this);
      this.lastActivity=0;
      try{this.usedMouseLook=localStorage.getItem('north-desk-mouse-used')==='1';}catch{}
      this.saved = ND.restore();
      this.cloud=new ND.CareerCloud(this);
      try{document.body.classList.toggle('left-handed',localStorage.getItem('north-desk-left-handed')==='1');}catch{}
      try{this.comfort=JSON.parse(localStorage.getItem('north-desk-view-options')||'{}')||{};}catch{this.comfort={};}
      document.body.classList.toggle('no-flashes',!!this.comfort.noFlashes);document.body.classList.toggle('high-contrast',!!this.comfort.highContrast);document.documentElement.classList.toggle('large-text',!!this.comfort.largeText);document.body.classList.toggle('reduced-motion',!!this.comfort.reduceMotion);
      this.choice = this.saved?.career.agent || 'malcolm';
      this.started = false;
      this.driving = false;
      this.driveCamera = 0;
      this.walkCamera=[0,1,2].includes(this.comfort.walkView)?this.comfort.walkView:1;
      this.closeWalkView=false;
      this.last = 0;
      this.hudAt = 0;
      this.autoSaveAt = 0;
      this.rain = 0;
      this.weather = {label:'Clear',intensity:0};
      this.seconds = 0;
      this.transit = false;
      this.tag = null;
      this.crossing = false;
      this.frameDirty = true;
      this.history = new ND.FrameHistory();
      this.nextDraw = 0;
      this.lastDraw = 0;
      this.setupScene(this.choice);
      this.attach();
      const badge=byId('title-town'),context=badge.getContext('2d'),rings=ND.placeBoundaries['Grand Rapids'];
      const box=ND.boxOf(rings.flat()),scale=Math.min(66/(box[2]-box[0]),47/(box[3]-box[1]));
      context.beginPath();
      for(const ring of rings){for(let i=0;i<ring.length;i+=2){
        const x=36+(ring[i]-(box[0]+box[2])/2)*scale,y=26+(ring[i+1]-(box[1]+box[3])/2)*scale;
        if(!i)context.moveTo(x,y);else context.lineTo(x,y);
      }context.closePath();}
      context.fillStyle='#e2d3a247';context.fill('evenodd');context.lineWidth=1.4;context.strokeStyle='#dfd2a1';context.stroke();
      this.canvas.addEventListener('webglcontextlost',(event) => {
        event.preventDefault();
        this.save();
        this.clearMovement();
        this.ui.dialog('Graphics interrupted', ['Reload North Desk to restore the 3D world.'],
          [button('Reload',() => location.reload(),true)]);
      });
      this.startScreen();
      try{const version=this.ui.buildName(),key='north-desk-notes-version';if(this.saved && localStorage.getItem(key)!==version)this.ui.releaseNotes();localStorage.setItem(key,version);}catch{}
      requestAnimationFrame((t) => this.loop(t));
    }

    setupScene(agent) {
      const lot = this.world.features.office;
      const spawn = ND.toWorld(lot,-.32,-lot.d/2-4.55);
      this.player = { ...spawn,yaw:direction(spawn,lot.lobby),pitch:.006,agent,bob:0,stride:0 };
      this.car = { ...lot.parking,speed:0 };
      this.cameraY = null;
      this.turnVelocity=0;
      this.routeAt = { x:this.player.x,z:this.player.z };
      this.world.warm(spawn.x,spawn.z);
      this.world.stream(lot.entry.x,lot.entry.z);
    }

    startScreen() {
      byId('boot-progress').hidden=true;setTimeout(()=>{byId('load-tip').hidden=true;},Math.max(3000,6000-performance.now()));const loading=byId('load-status');loading.textContent='Ready · '+(performance.now()/1000).toFixed(1)+' s';loading.hidden=false;
      byId('start-game').hidden = false;
      byId('start-game').firstChild.textContent = this.saved ? 'New career ' : 'Start workday ';
      byId('build-version').textContent='Playtest 5 · '+(location.pathname.match(/\/([a-f0-9]{7,40})\//i)?.[1]?.slice(0,8)||'self-hosted edition');
      const resume=byId('resume-game');resume.hidden=!this.saved;
      const summary=byId('resume-summary');summary.setAttribute('aria-live','polite');summary.hidden=!this.saved;
      if(this.saved){const s=this.saved.career;summary.textContent=ND.agents[s.agent].name+' · '+money(s.cash)+' cash · '+s.totalClosed+' closings · '+money(s.volume)+' sold';try{const v=localStorage.getItem('north-desk-last-saved');if(v)summary.textContent+=' · Last saved '+new Date(v).toLocaleString();}catch{}}
      resume.querySelector('img')?.remove();
      if(this.saved){const photo=this.ui.locationPhoto(this.saved),img=document.createElement('img');
        img.src=photo.src;img.alt=photo.name;img.className='resume-preview';resume.append(img);}
      byId('choose-agent').hidden = false;
      byId('choose-agent').querySelector('strong').textContent = ND.agents[this.choice].name;
      byId('title-graphics').hidden = false;
      byId('daily-challenge').hidden = false;byId('title-guide').hidden=false;
      this.graphicsLabel();
    }

    practiceOffer(){
      if(this.challenge || this.officeSession || this.practice)return;
      if(this.started)this.save();this.practice=true;this.start(false);
      this.career.select('ramble');this.career.record.stage='offer';
      this.career.record.notes=this.career.file.notes.map(note=>note[0]);this.syncDoors();
      this.ui.dialog('Practice negotiation',['Enter a price at the top of the advisor range and read the predicted trust. Then lower it by $2,000. Compare those two trust projections before submitting. Your live career is preserved.'],[
        button('Try a practice offer',()=>this.ui.phone('deal'),true),button('Leave practice',()=>this.quitToTitle())]);
    }

    startPractice(){
      if(this.challenge || this.officeSession || this.practice)return;
      if(this.started)this.save();
      this.practice=true;this.start(false);
      const c=this.career,s=this.world.features.ramble;
      c.select('ramble');c.accept();
      const slot=c.showingSlot(0);c.book(slot);c.state.minute=slot;c.checkIn();c.openShowing();
      this.syncDoors();this.world.warm(s.x,s.z);
      const point=ND.toWorld(s,0,-s.d/2+2.15);
      Object.assign(this.player,point,{yaw:direction(point,this.walkPoints(s).living),pitch:0});
      this.cameraY=null;this.ui.dialog('Practice walkthrough',['Explore Mara’s rambler, follow the floor markings and press E at each observation. Use Go to marker for help. You can leave practice from Pause.'],
        [button('Walk the house',()=>this.ui.close(),true),button('Leave practice',()=>this.quitToTitle())]);this.updateHUD(true);
    }

    startChallenge(day){
      const key='north-desk-challenge-v1';
      let data;
      try{const entry=JSON.parse(localStorage.getItem(key));if(entry?.day===day && ND.validSave(entry.data))data=entry.data;}catch{}
      this.challenge={day,key,seed:Number(day.replaceAll('-',''))};
      this.start(!!data,data);
      if(this.challengeFinished())this.ui.challengeResults();
    }

    challengeFinished(){return !!this.challenge && this.career.state.day.index>=3;}

    start(resume,challengeSave) {
      this.lastActivity=this.seconds;
      this.world.handoff=null;this.world.level=null;this.footprints=[];this.tourPath=null;this.autoTour=null;
      const saved = this.challenge || this.officeSession || this.passGame ? challengeSave : (resume && this.saved ? this.saved : null);
      const agent=this.challenge?'malcolm':this.choice;
      this.setupScene(saved?.career.agent || agent);
      this.career = new ND.Career(agent,saved?.career,this.challenge?.seed);
      this.career.assignedFile=this.officeSession?.file;
      this.started = true;this.introNameUntil=resume?0:this.seconds+60;
      this.sound.open();
      this.driving = false;
      this.snowContact = false;
      this.geneTalkAt = 0;
      this.driveCamera=0;
      this.cameraY = null;
      this.gps = null;
      this.frameDirty = true;
      this.ui.close(false);
      if (!saved && !this.practice && !this.challenge) this.ui.resetIntroductions();
      let parkingRecovered = false;
      if (saved && this.validPoint(saved.player) && this.validPoint(saved.car)) {
        Object.assign(this.player,{ x:saved.player.x,z:saved.player.z,
          yaw:saved.player.yaw,pitch:clamp(saved.player.pitch??0,-.96,1.02) });
        this.car = { x:saved.car.x,z:saved.car.z,yaw:saved.car.yaw,speed:0 };
        this.driving = !!saved.driving;
        if (this.driving) {
          this.player.x = this.car.x;
          this.player.z = this.car.z;
          this.player.yaw = this.car.yaw;
        }
        this.world.warm(this.player.x,this.player.z);
      }
      this.syncDoors();
      const level=saved?.career.ledger.findLast(l=>l.kind==='visited-floor');
      if(!this.driving && level && ['Basement','Attic'].includes(level.item) && this.world.features[level.site]===this.world.interiorAt(this.player.x,this.player.z))this.world.level={name:level.item,site:this.world.features[level.site]};
      if (this.driving && !this.canPark(this.car)) {
        const position = this.safeParking(this.car);
        if (position) {
          Object.assign(this.car,position);
          Object.assign(this.player,{x:position.x,z:position.z,yaw:position.yaw});
        } else {
          this.driving = false;
          this.setupScene(this.career.state.agent);
        }
        parkingRecovered = true;
      }
      if (saved && !this.driving && !this.canWalk(this.player.x,this.player.z)) {
        this.clearFooting();
      }
      if (saved?.destination) this.setGPS(saved.destination);
      byId('title-screen').hidden = true;
      byId('hud').hidden = false;
      this.canvas.focus({preventScroll:true});
      this.save();
      this.updateHUD(true);
      this.showingReminders();
      if (parkingRecovered) this.ui.notice('Your SUV was moved to a clear parking spot. You can exit once stopped.');
      if (!resume && !this.practice) this.ui.tutorial();
    }

    async quitToTitle() {
      this.save();
      if(this.officeSession){try{await this.officeSession.drain();}catch(e){this.ui.notice(e.message);return;}this.officeSession=null;}
      this.ui.close(false);this.clearMovement();this.sound.quiet();
      if(document.pointerLockElement===this.canvas) document.exitPointerLock();
      this.world.level=null;
      this.passGame=null;this.started=false;this.driving=false;this.tag=null;this.gps=null;this.challenge=null;this.practice=false;this.saved=ND.restore();
      byId('hud').hidden=true;byId('title-screen').hidden=false;
      byId('world-pin').hidden=true;byId('visitor-tag').hidden=true;byId('visitor-caption').hidden=true;
      for(const tag of this.nameTags.values())tag.hidden=true;
      this.setupScene(this.choice);this.startScreen();this.frameDirty=true;
      byId('resume-game').focus();
    }

    validPoint(point) {
      const [x0,z0,x1,z1] = this.geo.bounds;
      return point && [point.x,point.z,point.yaw].every(Number.isFinite) &&
        point.x >= x0 && point.x <= x1 && point.z >= z0 && point.z <= z1;
    }

    endWorkday() {
      if(this.world.level)this.changeLevel(this.world.level.site,null);
      this.world.handoff=null;
      const destination = this.gps?.id;
      const report = this.career.endDay();
      this.clearMovement();
      this.driving = false;
      this.carLook = 0;
      this.driveCamera=0;
      this.snowContact = false;
      this.setupScene(this.career.state.agent);
      const office = this.world.features.office;
      Object.assign(this.player,office.lobby,{yaw:direction(office.lobby,office.desk),pitch:0});
      this.gps = null;
      if (destination) this.setGPS(destination);
      this.frameDirty = true;
      this.changed();
      return report;
    }

    clearFooting() {
      const p=this.player;
      for (const radius of [.22,.45,.76,1.18,1.78]) {
        for (let i=0;i<8;i++) {
          const yaw=i*Math.PI/4;
          const x=p.x+Math.sin(yaw)*radius;
          const z=p.z-Math.cos(yaw)*radius;
          if (this.canWalk(x,z)) {
            Object.assign(p,{x,z});
            return;
          }
        }
      }
    }

    save() {
      if (!this.started || this.transit || this.practice) return;
      const data = {
        career:this.career.state,
        player:{x:this.player.x,z:this.player.z,yaw:this.player.yaw,pitch:this.player.pitch},
        car:{x:this.car.x,z:this.car.z,yaw:this.car.yaw},
        driving:this.driving,
        destination:this.gps?.id || null,
      };
      if(this.passGame){const p=this.passGame;p.players[p.turn]=data;try{localStorage.setItem('north-desk-pass-play',JSON.stringify(p));}catch{this.ui.notice('Pass-and-play save could not be written.');}return;}
      if(this.officeSession){this.officeSession.save(data);return;}
      if(this.challenge){
        try{localStorage.setItem(this.challenge.key,JSON.stringify({day:this.challenge.day,data}));}catch{this.ui.notice('Challenge save could not be written.');}
        return;
      }
      if (ND.persist(data)) {
        this.warnedSaveFailure=false;
        this.saved=data;try{localStorage.setItem('north-desk-last-saved',new Date().toISOString());}catch{}
        this.cloud.queue(data);
        this.savedAt=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
        const indicator=byId('saved-career');
        indicator.textContent='✓ Saved '+this.savedAt;indicator.hidden=false;
        clearTimeout(this.hideSaved);this.hideSaved=setTimeout(()=>{indicator.hidden=true;},1800);
      }else if(!this.warnedSaveFailure){
        this.warnedSaveFailure=true;this.ui.notice('Autosave failed. Export a backup from Career saves.');
      }
      return data;
    }

    syncDoors() {
      this.world.showingSite=this.career.record.stage==='booked'?this.career.file.id:null;
      this.world.hasReferralBoard=this.career.rankIndex>=1;
      this.world.brokerOffice=this.career.rankIndex>=4;
      this.world.storyCast=this.world.storyCast||new Map();
      const storyActor=(id,name,title,profile,lot,x,z,line)=>{
        if(this.world.storyCast.has(id))return;
        const origin=ND.toWorld(lot,x,z),point=this.world.standingSpot(origin,[...this.world.people,...this.world.storyCast.values()])||origin;
        this.world.storyCast.set(id,{...profile,id,name,title,line,...point,home:point,lot,y:lot.y,yaw:lot.yaw,steps:0});
      };
      if(this.career.file.id!=='cabin' || this.career.file.gen || !['booked','tour'].includes(this.career.record.stage))this.world.storyCast.delete('ortiz-child');
      else storyActor('ortiz-child','Alexis Ortiz','Nora and Ben’s child',{...ND.visitors.cabin,style:'small'},this.world.features.cabin,-2.5,-6.3,'Can we visit this cabin when the snow gets deep?');
      const lobby=this.world.features.office;
      storyActor('mail-jamie','Jamie Bell','Local mail carrier',ND.agents.kaila,lobby,3,-8.6,'Mail for the North Desk. I have something for your office.');
      storyActor('office-neighbor','Pat Larsen','Pokegama Avenue neighbor',ND.agents.matt,lobby,-4.9,-8.3,'I can tell when the office is open by that green SUV. Good to see you back.');
      if(this.career.state.ledger.filter(l=>l.kind==='rival-contest' && l.won).length>=5)storyActor('leader-alex','Alex Reed','Split Pine managing broker',ND.splitPine[0],lobby,5,-1.25,'Five head-to-head wins. I respect how you handle your clients. We should work a listing together.');
      if(this.career.totalClosed>=10)storyActor('mayor-morgan','Morgan Hayes','North Desk’s fictional mayor',ND.agents.liz,lobby,.7,3.4,'Ten closings helped ten households move. The town wants to recognize you.');
      storyActor('community-ren','Ren Vale','Community organizer',ND.agents.parker,lobby,-2.25,2.0,'The Northland community drive starts at the office. We could use help greeting visitors.');
      if(this.career.state.ledger.some(l=>l.kind==='moving-day' && l.price>=500000 || l.kind==='press-clipping' && l.label==='Northland radio host buys a lake home'))storyActor('reporter-jo','Jo Finch','Range weekly reporter',ND.agents.tania,lobby,-5.3,-1,'I cover the stories behind the numbers. What made this closing different?');
      storyActor('office-broker','Lee Anders','North Desk broker',ND.agents.gaige,lobby,3.5,3.0,'My door is open. Let’s look at your files together.');
      if(this.career.totalClosed>=1)storyActor('trainee-kim','Kim Reed','Junior agent',ND.agents.kaila,lobby,4.75,2.52,'I have my first buyer file. What should I check before I book the showing?');
      storyActor('mentor-brad','Brad Halvorsen','Office mentor',ND.agents.scotty,lobby,-4.7,.35,'Tell me what you know about the seller, the repair allowance and your buyer’s ceiling.');
      this.world.testimonialCount=this.career.state.ledger.filter(l=>l.kind==='testimonial').length;
      this.world.praiseCount=this.career.state.ledger.filter(l=>l.kind==='broker-praise').length;
      this.world.pressCount=this.career.state.ledger.filter(l=>l.kind==='press-clipping').length+Number(this.career.owns('arcade-poster'));
      this.world.trophyCount=this.career.state.ledger.filter(l=>['office-month','season-trophy'].includes(l.kind) && l.winner==='North Desk').length+Number(this.career.owns('arcade-trophy'));
      const office=this.world.features.office;
      if(this.career.owns('assistant') && !this.world.coordinator){
        const point=this.world.standingSpot(ND.toWorld(office,-2.7,2.5),this.world.people.filter(n=>!n.late))||office.deskApproach;
        this.world.coordinator={...ND.agents.liz,...point,id:'coordinator',name:'Casey Reed',title:'Transaction coordinator',shirt:'#667485',y:office.y,steps:0,yaw:office.yaw};
      }else if(!this.career.owns('assistant'))this.world.coordinator=null;
      const signed=this.career.state.ledger.find(l=>l.kind==='rival-recruit' && l.signed && l.joinAt<=this.career.state.minute);
      if(!signed)this.world.newHire=null;
      else if(this.world.newHire?.id!=='hired-'+signed.agent){
        const person=ND.splitPine.find(p=>p.id===signed.agent),pt=this.world.standingSpot(ND.toWorld(office,2.2,2.7),this.world.people)||office.deskApproach;
        this.world.newHire={...ND.visitors.range,...person,...pt,id:'hired-'+person.id,title:'North Desk agent',steps:0,y:office.y,yaw:office.yaw};
      }
      const listed=ND.files.find(f=>this.career.rivalListing(f.id)),week=Math.floor(this.career.day.index/7);
      if(listed && this.world.rivalOpenHouse?.week!==week){
        const lot=this.world.features[listed.id],road=lot.road;
        const opposite={x:2*road.x-lot.threshold.x,z:2*road.z-lot.threshold.z};
        const point=this.world.standingSpot(opposite,[])||opposite;
        this.world.rivalOpenHouse={...point,yaw:lot.yaw+Math.PI,id:'split-open-house',label:'Split Pine open house',town:lot.town,site:lot.id,week};
        this.arcade.stops['split-open-house']=this.world.rivalOpenHouse;
      }
      this.world.boardStages=ND.files.map(file=>this.career.state.files[file.id].stage);
      for (const file of ND.files) {
        if (this.career.state.files[file.id].unlocked && (!this.world.showingSite || this.world.showingSite===file.id)) this.world.unlocked.add(file.id);
        else this.world.unlocked.delete(file.id);
        if (this.career.state.files[file.id].stage==='closed') this.world.sold.add(file.id);
        else this.world.sold.delete(file.id);
      }
    }

    changed(message,cue) {
      this.career.awardDailyGoals();
      if(this.career.awardSavingsGoal()){
        message=(message?message+' ':'')+'Savings goal reached! $50 added to your cash.';
        this.sound.celebrate?.();
      }
      if (message) this.ui.notice(message);
      if (cue) this.sound.progress(cue);
      this.syncDoors();
      this.world.updateVisitor(this.career,this.player,this.driving);
      this.save();
      this.updateHUD(true);
      this.showingReminders();
    }

    skipAhead(at, done) {
      if (!this.career.waitFor(at)) return false;
      const finish=()=>{
        this.changed('The clock moves to '+time(this.career.state.minute,true)+'.');
        done?.();
      };
      const fade=byId('door-fade');
      const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches && !this.comfort?.reduceMotion;
      if (!motion || this.crossing) { finish(); return true; }
      this.crossing=true;
      fade.hidden=false;
      fade.animate({opacity:[0,1]},{duration:120,fill:'forwards'}).finished.then(()=>{
        finish();
        return fade.animate({opacity:[1,0]},{duration:160,fill:'forwards'}).finished;
      }).finally(()=>{fade.hidden=true;this.crossing=false;});
      return true;
    }

    showingReminders() {
      const leads = this.career.newLeads;
      if (leads?.length) {
        const fresh = leads.splice(0);
        const file = fresh.at(-1);
        this.syncDoors();
        this.sound.phoneBuzz();
        this.ui.notice((fresh.length>1 ? fresh.length+' new leads · ' : 'New lead · ')+file.client+' at '+
          this.world.features[file.id].name+'. Open your phone.',6500);
        this.save();
      }
      const offers = this.career.marketOffers.splice(0);
      for(const file of offers)if(this.career.state.files[file.id].returned)this.ui.notice('Seller returned · '+file.client+' · '+money(this.career.state.files[file.id].counter));
      if (offers.length) {
        this.sound.phoneBuzz();
        this.ui.notice('Offer ready to review · '+offers.map((file)=>file.client).join(', ')+'.',6500);
        this.save();
      }
      const alerts = this.career.showingAlerts;
      if (!alerts.length) { this.ui.trustFeedback(); return; }
      const reminders = alerts.splice(0);
      const messages = reminders.map(({file,level,left,lost,closes,coveredBy}) => {
        const penalty = lost ? ' · −'+lost+' trust for arriving late' : '';
        if (level===4) return this.career.role(coveredBy)+' finished '+file.client+'’s showing. Notes are in the deal.';
        if (level===1) return left===0 ? 'Showing due now' : 'Showing in '+left+' minutes, head to the property · '+file.client;
        if (level===2) return 'Showing late · '+file.client+penalty+' · Arrive by '+time(closes)+'.';
        return 'Missed showing with '+file.client+penalty+' · Rebook in Phone.';
      });
      this.sound.phoneBuzz();
      this.ui.notice(messages.join(' / '),6500);
      this.ui.trustFeedback();
      this.save();
    }

    logAction(label){(this.recentActions??=[]).push({minute:this.career?.state.minute,action:String(label).slice(0,100)});if(this.recentActions.length>10)this.recentActions.shift();}
    chooseAgent(id) {
      this.choice=id;
      byId('choose-agent').querySelector('strong').textContent=ND.agents[id].name;
      if (!this.started) return;
      this.player.agent=id;
      this.career.state.agent=id;
      this.frameDirty=true;
      this.changed('Now playing as '+ND.agents[id].name+'.');
    }

    graphicsLabel() {
      const label=this.renderer.qualityLabel;
      byId('title-graphics').querySelector('strong').textContent=label;
      byId('title-graphics').title='Current preset · '+label+(this.renderer.adaptiveGraphics?' · Automatic performance adjustment enabled':' · Saved for this browser');
    }

    setGraphics(mode,automatic=false) {
      const wasLow=this.renderer.low;
      if (this.renderer.setQuality(mode,automatic)) {
        this.graphicsSample=null;
        if (wasLow!==this.renderer.low) {
          if (!this.renderer.simpleScenery) this.world.refreshQuality(this.player.x,this.player.z);
          else this.world.recent=null;
        }
        this.frameDirty = true;
      }
      if(mode!=='low')byId('graphics-fallback')?.remove();
      this.graphicsLabel();
    }

    measureGraphics(timestamp,draw,playing) {
      if(!playing || !this.renderer.adaptiveGraphics || this.renderer.low){
        this.graphicsSample=null;
        return;
      }
      if(!draw)return;
      let sample=this.graphicsSample;
      if(!sample || timestamp-sample.last>2000){
        this.graphicsSample={start:timestamp,last:timestamp,frames:0,slowMs:0};
        return;
      }
      sample.last=timestamp;sample.frames++;
      const elapsed=timestamp-sample.start;
      if(elapsed<1000)return;
      sample.slowMs=sample.frames*1000/elapsed<20?sample.slowMs+elapsed:0;
      sample.frames=0;sample.start=timestamp;
      if(sample.slowMs<10000)return;
      this.setGraphics('low',true);
      this.ui.graphicsFallback();
    }

    setLighting(mode) {
      this.renderer.setLighting(mode);
      this.frameDirty = true;
    }

    startTag(snow=false,slalom=false,difficulty='Easy') {
      if (!this.started || this.transit || this.tag) return;
      if(snow && ND.marketSeason(this.career.day.index)!=='winter'){this.ui.snowInvite();return;}
      this.save();
      this.ui.close(false);
      this.clearMovement();
      this.sound.update({ moving:false,driving:false,rain:0,stride:this.player.stride,speed:0,indoors:true,paved:true });
      const hud=byId('tag-hud');hud.classList.toggle('snow-course',snow);
      hud.setAttribute('aria-label',snow?'Snowbank course':'Tanya’s laser tag');
      hud.querySelector('h2').textContent=snow?'Snowbank course':'Tanya’s Laser Tag';
      hud.querySelector('.tag-heading span').textContent=snow?'Grand Rapids · Ice shack':'Tanya Sage';
      hud.querySelector('.tag-score > span').hidden=snow;
      byId('tag-exit').lastChild.textContent=snow?' ↩ Return to work':' ↩ Leave match';
      byId('tag-fire').lastChild.textContent=snow?' Jump':' Fire';
      byId('tag-score').textContent=snow?'0 / 4 landings':'0 / 5 tagged';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches && !this.comfort.steady)this.canvas.animate([{filter:'saturate(.75)'},{filter:'saturate(1.12)'},{filter:'none'}],{duration:440});
      this.tag = slalom?new ND.SnowSlalom(this.renderer,this.sound,difficulty):snow?new ND.SnowCourse(this.renderer,this.sound,ND.agents[this.player.agent]):new ND.LaserTag(this.renderer,this.sound,this.arenaIndex||0);
      this.frameDirty = true;
      byId('toast').hidden = true;
      byId('rain').hidden = true;
      byId('hud').hidden = true;
      byId('tag-hud').hidden = false;
      this.canvas.setAttribute('aria-label',snow?'3D snowbank course':'Tanya’s 3D laser-tag arena');
      if(!snow && matchMedia('(pointer:fine)').matches)this.captureLook();
      this.canvas.focus({preventScroll:true});
    }

    endTag(showResult) {
      if (!this.tag) return;
      const { tagged, rivals, snow, hops,slalom,passed,difficulty,streakTags=0,hitsTaken=0 } = this.tag;
      this.tag.dispose();
      this.tag = null;
      const office=this.world.features.office;
      if(!snow && !this.driving && this.world.interiorAt(this.player.x,this.player.z)===office)this.player.yaw=direction(this.player,office.desk);
      this.frameDirty = true;
      this.clearMovement();
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      byId('tag-hud').hidden = true;
      byId('hud').hidden = false;
      this.canvas.setAttribute('aria-label','North Desk 3D world');
      this.canvas.focus({preventScroll:true});
      this.updateHUD(true);
      if(showResult && slalom){
        const prize=passed===6?({Easy:25,Medium:50,Expert:100}[difficulty]||25):0,c=this.career;
        c.state.ledger.push({kind:'slalom-record',agent:c.state.agent,score:passed,label:'Snow course result',amount:0,day:c.state.minute});
        if(passed){c.roadCoins(passed,'Snow slalom gates');c.state.ledger.push({kind:'arcade-tickets',label:'Snow slalom tickets',tickets:passed,amount:0,day:c.state.minute});}
        if(passed===6 && difficulty==='Expert' && !c.state.ledger.some(l=>l.kind==='slalom-champion'))c.state.ledger.push({kind:'slalom-champion',label:'Snow course champion',amount:0,day:c.state.minute},{kind:'upgrade',item:'snow-tires',label:'Champion snow tires',amount:0,day:c.state.minute});
        if(prize){c.state.cash+=prize;c.state.ledger.push({kind:'slalom',label:'Snow slalom · '+difficulty,item:passed,amount:prize,day:c.state.minute});}
        this.changed();this.ui.dialog('Snow slalom result',[passed+' of 6 gates · '+passed+' road coins · '+money(prize)+' prize.'],[button('Race again',()=>this.startTag(true,true,difficulty),true),button('Back to work',()=>this.ui.close())]);
      }else if (showResult && snow)this.ui.courseResult(hops);
      else if (showResult)this.ui.tagResult(Math.max(0,tagged-hitsTaken),rivals.length,streakTags);
      this.save();
    }

    keyMap(){return Object.entries(keyActions).map(([code,action])=>({code,action,binding:keyName(this.comfort.bindings?.[code]||code)}));}

    actionFor(physical){
      const entry=Object.keys(keyActions).find(key=>(this.comfort.bindings?.[key]||key)===physical);
      return entry || (keyActions[physical]?'Unassigned':physical);
    }

    bindControl(physical){
      const target=this.rebinding;
      if(physical!=='Escape'){
        if(!/^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space|Tab|Bracket(Left|Right)|Comma|Period|Slash|Minus|Equal)$/.test(physical)){
          this.ui.notice('Choose a letter, number, arrow, Shift, Space, Tab or punctuation key.');return;
        }
        const map=this.comfort.bindings??={},previous=map[target]||target,conflict=this.actionFor(physical);
        if(conflict!==target && keyActions[conflict])map[conflict]=previous;
        map[target]=physical;
        try{localStorage.setItem('north-desk-view-options',JSON.stringify(this.comfort));}catch{}
      }
      this.rebinding=null;this.ui.controls();
    }

    attach() {
      const canvas = this.canvas;
      byId('minimap').oncontextmenu=event=>{
        const plan=byId('minimap'),m=plan.planTransform,guide=this.tourRoute();if(!guide || !m)return;
        event.preventDefault();const box=plan.getBoundingClientRect();
        this.planPing={x:m.x+(event.clientX-box.left-box.width/2)/m.scale,z:m.z+(event.clientY-box.top-box.height/2)/m.scale,site:guide.site.id,level:this.world.level?.name};
        this.frameDirty=true;
      };
      byId('minimap').addEventListener('wheel',event=>{
        if(!this.tourRoute())return;
        event.preventDefault();this.planZoom=clamp((this.planZoom||1)*Math.exp(-event.deltaY*.002),.72,2.5);this.frameDirty=true;
      },{passive:false});
      byId('walk-car').onclick=()=>this.walkToCar();
      byId('unstuck-offer').onclick=()=>this.unstuck();
      byId('walk-marker').onclick=()=>this.startMarkerWalk();
      byId('roof-drone').onclick=()=>{this.roofDrone=!this.roofDrone;this.frameDirty=true;this.updateHUD(true);this.canvas.focus();};
      byId('start-game').onclick = () => this.ui.newCareer();
      byId('resume-game').onclick = () => this.start(true);
      byId('choose-agent').onclick = () => this.ui.choose();
      byId('daily-challenge').onclick = () => this.ui.dailyChallenge();
      byId('pass-play').onclick=()=>this.ui.passPlay();
      byId('release-notes').onclick=()=>this.ui.releaseNotes();
      byId('game-credits').onclick=()=>this.ui.dialog('North Desk credits',['Concept and office direction · Malcolm Wallaker and the North Desk team.','Design and testing · North Desk browser playtests 1–4. Development assistance · Codex.','Geography · U.S. Census Bureau, U.S. Geological Survey and Minnesota Department of Education.','Music and effects · Original North Desk procedural audio.'],[button('Back to title',()=>this.ui.close())]);
      const survey=byId('launch-survey');try{survey.hidden=localStorage.getItem('north-desk-launch-survey')!==null;}catch{}survey.onclick=()=>this.ui.launchSurvey();
      byId('game-wishlist').onclick=()=>this.ui.wishlist();
      byId('game-roadmap').onclick=()=>this.ui.roadmap();
      byId('title-guide').onclick=()=>this.ui.firstDayFilm();
      byId('title-graphics').onclick = () => this.ui.graphics();
      window.addEventListener('resize',() => { this.frameDirty = true; });
      byId('wait-appointment').onclick=()=>{
        const at=this.propertyAppointment();
        if (!at) return;
        if(this.driving){this.exitCar(false);if(this.driving)return;}
        this.skipAhead(at,()=>{
          this.career.record.promptedAppointment=at;
          if (this.career.record.stage==='booked') this.ui.lockbox(); else this.ui.beginInspection();
        });
      };
      byId('cruise').onclick=()=>{this.toggleCruise();this.canvas.focus();};
      byId('open-map').onclick = () => this.ui.map();
      byId('open-phone').onclick = () => this.ui.phone();
      byId('open-menu').onclick = () => this.ui.pause();
      byId('interact').onclick = () => this.interact();
      byId('world-pin').onclick=()=>this.inspectEvidence();
      byId('mouse-look').onclick = () => this.captureLook();
      byId('touch-view').onclick = () => this.toggleView();
      byId('tag-fire').onclick = () => this.tag?.fire();
      byId('tag-exit').onclick = () => this.endTag(false);
      for (const hold of document.querySelectorAll('[data-hold]')) {
        const code = hold.dataset.hold;
        hold.onpointerdown = (event) => {
          event.preventDefault();
          hold.setPointerCapture(event.pointerId);
          this.keys.add(code);
          if(this.playing())this.bufferTap(code);
        };
        hold.onpointerup = hold.onlostpointercapture = () => this.keys.delete(code);
        hold.onpointercancel = () => {this.keys.delete(code);this.tapRemaining.delete(code);};
      }
      window.addEventListener('pointerdown',event=>{this.lastActivity=this.seconds;if(!event.target.closest?.('#walk-marker'))this.autoTour=null;},true);
      window.addEventListener('keydown',(event) => {
        const code=this.actionFor(event.code);
        if(event.code==='F12' && this.started && !event.ctrlKey && !event.metaKey && !event.altKey){
          event.preventDefault();this.pendingPhoto=true;this.frameDirty=true;return;
        }
        if(this.photo){
          if(code==='Escape'){event.preventDefault();this.closePhoto();return;}
          if(tagMovement.has(code) || ['Space','ShiftLeft','ShiftRight'].includes(code)){event.preventDefault();this.keys.add(code);}return;
        }
        if(this.rebinding && this.ui.panel==='controls'){
          event.preventDefault();if(!event.repeat)this.bindControl(event.code);return;
        }
        this.lastActivity=this.seconds;
        if(tagMovement.has(code) || ['ShiftLeft','ShiftRight','Escape','KeyE','KeyP','KeyM'].includes(code))this.autoTour=null;
        if(code==='Tab' && !this.ui.panel && this.tourRoute() && (event.target===this.canvas || event.target===document.body)){
          event.preventDefault();this.cycleMarker(event.shiftKey?-1:1);return;
        }
        if(code==='KeyH' && this.driving && this.started && !event.repeat && !this.ui.panel && !event.metaKey && !event.ctrlKey){
          event.preventDefault();this.sound.horn();
          for(const person of [...this.world.people,...this.world.residents]){
            if(distance(this.car,person)<20){person.yaw=direction(person,this.car);person.waveUntil=this.seconds+2;}
          }
          this.ui.notice('Horn');return;
        }
        if(code==='KeyH' && this.started && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && (!this.ui.panel || this.ui.panel==='controls')){
          event.preventDefault();if(this.ui.panel)this.ui.close();else this.ui.controls();return;
        }
        if(code==='Tab' && this.started && !this.ui.panel && !this.tag && !this.crossing && !this.transit && !event.ctrlKey && !event.metaKey && (event.target===this.canvas || event.target===document.body)){
          event.preventDefault();if(!event.repeat)this.ui.phone('deal');return;
        }
        this.ui.trap(event);
        if (code === 'Escape') {
          if (event.repeat || this.transit || this.crossing) return;
          if (document.pointerLockElement===canvas) { document.exitPointerLock(); return; }
          if (this.ui.panel) this.ui.back();
          else if (this.tag) this.endTag(false);
          else if (this.started) this.ui.pause();
          return;
        }
        if (this.tag) {
          if (this.ui.panel || event.altKey || event.metaKey || event.ctrlKey) return;
          if (tagMovement.has(code)) {
            event.preventDefault();
            this.keys.add(code);
          } else if (code === 'KeyF' || (code === 'Space' && event.target.tagName !== 'BUTTON')) {
            event.preventDefault();
            if (!event.repeat) this.tag.fire();
          }
          return;
        }
        if(this.ui.panel==='phone' && code==='KeyP' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && !event.target.matches('input,textarea,[contenteditable=true]')){
          event.preventDefault();this.ui.close();return;
        }
        if (!this.started || this.transit || this.crossing || event.altKey || event.metaKey || event.ctrlKey ||
          !controls.has(code) || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
        if (code === 'Space' && event.target.tagName === 'BUTTON' && !this.driving) return;
        if (this.ui.panel) {
          if ((code === 'KeyP' && this.ui.panel === 'phone') || (code === 'KeyM' && this.ui.panel === 'map')) {
            event.preventDefault();
            if (!event.repeat) this.ui.close();
          }
          return;
        }
        event.preventDefault();
        this.keys.add(code);
        if (event.repeat) return;
        this.bufferTap(code);
        if(!this.driving && code==='KeyW'){
          const now=performance.now();
          this.doubleSprint=Number.isFinite(this.lastForwardTap) && now-this.lastForwardTap<290;
          this.lastForwardTap=now;
        }
        if(this.driving && (code==='KeyQ' || code==='KeyE' && Math.abs(this.car.speed)>1.9)){
          const side=code==='KeyQ'?-1:1;this.car.signal=this.car.signal===side?0:side;
          this.ui.notice(this.car.signal?(side<0?'Left turn signal':'Right turn signal'):'Turn signal off');return;
        }
        switch (code) {
          case 'ShiftLeft': case 'ShiftRight': if(this.comfort.toggleSprint && !this.driving)this.sprintLatched=!this.sprintLatched;break;
          case 'KeyE': {
            const choice=this.updateInteraction();
            if(this.comfort.holdInspect && choice?.label.startsWith('Inspect ')){
              this.holdInspect={label:choice.label,at:performance.now()};
              byId('interact').classList.add('holding');
            }else this.interact();
            break;
          }
          case 'KeyL': if (this.driving) {this.lightOverride=({off:'auto',on:'off',auto:'on'}[this.lightOverride||'auto']);this.ui.notice('Headlights · '+this.lightOverride);}else this.ui.phone('ledger');break;
          case 'KeyR': if(this.driving)this.toggleCruise();else{this.cameraY=null;this.chaseEye=null;this.chaseReach=null;this.player.pitch=0;this.walkCamera=1;this.frameDirty=true;}break;
          case 'KeyT': {const npc=this.nearby(true);if(npc?.label.startsWith('Talk'))npc.play();else this.ui.phone('team');break;}
          case 'KeyI': this.ui.phone('inbox');break;
          case 'KeyP': this.ui.phone(); break;
          case 'KeyM':
            if(this.tourRoute()){this.compactPlan=!this.compactPlan;this.updateHUD(true);this.frameDirty=true;}
            else this.ui.map();
            break;
          case 'KeyF': {
            const v=this.world.visitor;
            if(!this.driving)this.faceObservation();
            if(v && distance(this.player,v)<3 && this.career.record.stage==='tour')this.ui.clientLead(v);
            break;
          }
          case 'KeyQ': if(!this.driving)this.faceObservation(); break;
          case 'KeyV': if(this.driving){this.rearView=!this.rearView;this.ui.notice(this.rearView?'Rear view · V to face the road':'Forward view');this.frameDirty=true;}break;
          case 'KeyC': this.toggleView(); break;
        }
      });
      window.addEventListener('keyup',(event) => {
        const code=this.actionFor(event.code);
        this.keys.delete(code);
        if(code==='KeyW')this.doubleSprint=false;
        if(code==='KeyE')this.cancelHold();
      });
      window.addEventListener('blur',() => { this.autoTour=null;this.clearMovement();this.save(); });
      window.addEventListener('pagehide',() => this.save());
      document.addEventListener('visibilitychange',() => {
        this.clockWasActive=false;
        if (!document.hidden) return;
        this.clearMovement();
        this.save();
      });
      let drag = null;
      canvas.addEventListener('wheel',event=>{
        if(!this.playing() || this.walkCamera!==1 || this.driving)return;
        event.preventDefault();this.comfort.chaseDistance=clamp((this.comfort.chaseDistance||5.10)*Math.exp(event.deltaY*.0014),1.6,9);this.frameDirty=true;
        this.comfort.cameraDistanceCm=Math.round(this.comfort.chaseDistance*100);clearTimeout(this.storeZoom);this.storeZoom=setTimeout(()=>{try{localStorage.setItem('north-desk-view-options',JSON.stringify(this.comfort));}catch{}},150);
      },{passive:false});
      canvas.ondblclick=(event)=>{if(this.comfort.clickWalk && this.playing() && !this.driving && !this.tag){this.walkToFloor(event);if(this.autoTour)this.autoTour.running=true;}};
      canvas.oncontextmenu = (event) => event.preventDefault();
      canvas.onpointerdown = (event) => {
        if (!this.canLook() || !event.isPrimary || event.button!==0) return;
        canvas.focus({preventScroll:true});
        if (this.tag && event.pointerType === 'mouse' && event.button === 0) this.tag.fire();
        if (document.pointerLockElement === canvas) {
          const pin=byId('world-pin');
          if(!pin.hidden && pin.classList.contains('evidence-pin')){
            const box=pin.getBoundingClientRect();
            if(Math.abs(box.left+box.width/2-canvas.clientWidth/2)<box.width/2+12 && Math.abs(box.top+box.height/2-canvas.clientHeight/2)<32)this.inspectEvidence();
          }
          return;
        }
        if(!this.driving && !this.tag && event.pointerType==='mouse' && (this.comfort.clickWalk || event.shiftKey)){
          this.walkToFloor(event);return;
        }
        if (event.pointerType==='mouse')this.mousePointerDown={x:event.clientX,y:event.clientY};
        if (document.pointerLockElement===canvas) return;
        try { canvas.setPointerCapture(event.pointerId); } catch {}
        drag = {cx:event.clientX,cy:event.clientY,x:event.clientX,y:event.clientY,id:event.pointerId,touch:event.pointerType==='touch',travel:0};
      };
      window.addEventListener('pointermove',(event) => {
        if (document.pointerLockElement===canvas || !drag || event.pointerId!==drag.id || !this.canLook()) return;
        const dx=event.clientX-drag.cx,dy=event.clientY-drag.cy;
        drag.travel+=Math.hypot(dx,dy);
        const gain=drag.touch?.56+.44*Math.min(1,drag.travel/22):1;
        this.look(dx*gain,dy*gain,Math.PI/Math.max(1,canvas.clientWidth));
        drag.cx=event.clientX;
        drag.cy=event.clientY;
      });
      canvas.addEventListener('click',event=>{
        const start=this.mousePointerDown;this.mousePointerDown=null;
        if(!start || !this.canLook() || this.comfort.clickWalk || event.shiftKey || Math.hypot(event.clientX-start.x,event.clientY-start.y)>6 || this.lockUnavailable)return;
        this.captureLook();
      });
      window.addEventListener('pointerup',()=>{drag=null;});
      canvas.onpointercancel = canvas.onpointerup = () => { drag = null; };
      window.addEventListener('pointermove',e=>{if(drag && e.pointerType==='mouse' && !e.buttons)drag=null;});

      document.addEventListener('pointerlockchange',() => {
        drag = null;
        if (document.pointerLockElement===canvas) {this.lockUnavailable=false;this.usedMouseLook=true;try{localStorage.setItem('north-desk-mouse-used','1');}catch{}}
        this.updateMouseHint();
      });
      document.addEventListener('pointerlockerror',() => this.mouseLockFallback());
      document.addEventListener('mousemove',(event) => {
        if (document.pointerLockElement === canvas && this.canLook()) this.look(event.movementX,event.movementY);
      });
    }

    scenicPhoto(spot) {
      if(this.career.state.ledger.some(l=>l.item===spot.id && ['inspection-photo','scenic-photo'].includes(l.kind))){
        this.ui.notice('This photo is already in your collection.');return;
      }
      this.pendingScenicPhoto=spot;this.frameDirty=true;
    }

    finishScenicPhoto() {
      const spot=this.pendingScenicPhoto;this.pendingScenicPhoto=null;
      const image=document.createElement('canvas');image.width=240;image.height=144;
      const context=image.getContext('2d');context.drawImage(this.canvas,0,0,image.width,image.height);
      const miniature=document.createElement('canvas');miniature.width=20;miniature.height=12;
      const sampler=miniature.getContext('2d');sampler.drawImage(image,0,0,20,12);
      const pixels=sampler.getImageData(0,0,20,12).data,palette=[];
      for(let i=0;i<pixels.length;i+=4)palette.push((pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]);
      const s=this.career.state;
      s.ledger.push({palette:spot.evidence?undefined:palette,kind:spot.evidence?'inspection-photo':'scenic-photo',item:spot.id,label:spot.name,photo:image.toDataURL('image/jpeg',.62),followers:spot.closing||spot.evidence?0:25,amount:0,day:s.minute});
      this.sound.progress('observation');this.changed(spot.name+(spot.evidence?' · evidence added to client file':spot.closing?' · portrait added to the office':' · +25 local followers'));
    }

    savePhoto(){
      this.pendingPhoto=false;
      this.canvas.toBlob(blob=>{
        if(!blob){this.ui.notice('The browser could not capture this frame.');return;}
        const url=URL.createObjectURL(blob),a=document.createElement('a');
        a.href=url;a.download='North Desk - '+new Date().toISOString().replace(/[:.]/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      },'image/png');
    }

    openPhoto(){
      if(!this.started || this.tag || this.transit)return;
      this.ui.close();const view=this.displayedCamera||this.camera(.01),[x,y,z]=view.eye,[dx,dy,dz]=view.forward;
      this.clockWasActive=false;
      this.photo={x,y,z,yaw:Math.atan2(dx,-dz),pitch:Math.asin(clamp(dy,-1,1))};this.autoTour=null;this.clearMovement();
      document.body.classList.add('photo-view');byId('photo-help').hidden=false;this.canvas.focus();this.frameDirty=true;
    }
    closePhoto(){
      this.photo=null;this.clearMovement();document.body.classList.remove('photo-view');byId('photo-help').hidden=true;this.frameDirty=true;
      if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    }
    photoCamera(dt,aspect){
      const p=this.photo,key=c=>Number(this.keys.has(c));
      p.yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*1.5;
      p.pitch=clamp(p.pitch+(key('ArrowUp')-key('ArrowDown'))*dt,-1.45,1.45);
      const f=key('KeyW')-key('KeyS'),side=key('KeyD')-key('KeyA'),step=dt*4;
      const x=p.x+(Math.sin(p.yaw)*f+Math.cos(p.yaw)*side)*step,z=p.z+(-Math.cos(p.yaw)*f+Math.sin(p.yaw)*side)*step;
      if(distance(this.player,{x,z})<55){p.x=x;p.z=z;}
      const floor=this.world.height(p.x,p.z);p.y=clamp(p.y+(key('Space')-Math.max(key('ShiftLeft'),key('ShiftRight')))*step,floor+.25,floor+22);
      return ND.frame([p.x,p.y,p.z],p.yaw,p.pitch,aspect,(this.comfort.viewAngle??75)*Math.PI/180);
    }

    playing() {
      return this.started && !this.photo && !this.ui.panel && !this.transit && !this.crossing && !this.tag && !document.hidden;
    }

    canLook() {
      return !!this.photo || this.playing() || (this.tag && !this.ui.panel && !document.hidden);
    }

    captureLook() {
      if(this.comfort.turnInput==='keys' && !this.tag)return;
      if (!this.canLook() || document.pointerLockElement===this.canvas) return;
      this.canvas.focus({preventScroll:true});
      if (!this.canvas.requestPointerLock) { this.mouseLockFallback(); return; }
      try {
        const lock = this.canvas.requestPointerLock();
        lock?.catch(() => this.mouseLockFallback());
      } catch {
        this.mouseLockFallback();
      }
    }

    mouseLockFallback() {
      this.lockUnavailable = true;
      if (window.self!==window.top && !document.getElementById('standalone-look')) {
        const link=document.createElement('a');
        link.id='standalone-look';
        link.href=location.href;
        link.target='_blank';
        link.rel='noopener';
        link.textContent='Open full game for mouse capture';
        byId('mouse-look').after(link);
      }
      this.updateMouseHint();
    }

    updateMouseHint() {
      const hint = byId('mouse-look');
      hint.hidden = this.usedMouseLook || !this.started || this.ui.panel || this.transit || this.tag ||
        document.pointerLockElement===this.canvas || !matchMedia('(pointer: fine)').matches;
      if (!hint.hidden) {
        const text = this.lockUnavailable ? 'Drag to look · full width turns 180°' : 'Click to use mouse look';
        if (hint.textContent!==text) hint.textContent = text;
      }
    }

    look(dx,dy,yawPerPixel=.0028) {
      if(this.comfort.turnInput==='keys' && !this.tag)return;
      this.lastActivity=this.seconds;
      const gain=Math.pow(1.28,(this.comfort.sensitivity||5)-5);
      dx*=gain;dy*=gain*(this.comfort.invertY?-1:1);
      if(this.photo){this.photo.yaw+=dx*yawPerPixel;this.photo.pitch=clamp(this.photo.pitch-dy*.0015,-1.45,1.45);this.frameDirty=true;return;}
      if (this.tag) {
        this.tag.look(dx,dy);
        return;
      }
      const p = this.player;
      if (this.driving) {
        this.carLook = clamp((this.carLook || 0) + dx*yawPerPixel,-.95,.95);
        p.pitch = clamp(p.pitch - dy*.00067,-.36,.32);
      } else {
        p.yaw += dx*yawPerPixel;
        p.pitch = clamp(p.pitch - dy*.00102,-.96,1.02);
      }
    }

    toggleView() {
      if (this.driving) this.driveCamera = (this.driveCamera + 1) % 2;
      else {
        this.walkCamera=this.tourRoute()?(this.walkCamera===1?0:this.walkCamera===0?2:1):(this.walkCamera===1?0:1);
        this.closeWalkView=false;this.comfort.walkView=this.walkCamera;
        try{localStorage.setItem('north-desk-view-options',JSON.stringify(this.comfort));}catch{}
      }
      this.player.pitch = this.driving || this.walkCamera ? -.08 : 0;
      this.cameraY = null;
    }

    readGamepad(dt){
      this.padAxes=null;
      if(!this.comfort.gamepad || !navigator.getGamepads || !this.started || this.ui.panel || this.transit)return;
      const pad=Array.from(navigator.getGamepads()).find(p=>p?.connected && p.mapping==='standard');
      if(!pad){this.padButtons=[];return;}
      const axis=i=>Math.abs(pad.axes[i]||0)>.16?pad.axes[i]:0;
      const pressed=pad.buttons.map(b=>b.pressed),newPress=i=>pressed[i] && !this.padButtons?.[i];
      this.padAxes={right:axis(0),forward:-axis(1),steer:axis(0),gas:pad.buttons[7]?.value||0,brake:pad.buttons[6]?.value||0,run:pressed[10]};
      if(axis(2)||axis(3))this.look(axis(2)*dt*780,axis(3)*dt*610);
      if(axis(0)||axis(1))this.autoTour=null;
      if(newPress(0)){if(this.tag)this.tag.fire();else this.interact();}
      if(newPress(3))this.toggleView();
      if(newPress(9))this.ui.pause();
      this.padButtons=pressed;
    }

    bufferTap(code) {
      if(!tagMovement.has(code))return;
      // Both input events may arrive between frames. Use simulation time so a
      // brief press still moves through the same collision checks as a hold.
      const forward=code==='KeyW' || code==='ArrowUp';
      const turn=code==='ArrowLeft' || code==='ArrowRight';
      const minimum=this.driving ? (forward ? .16 : .08) : (turn ? .08 : .13);
      this.tapRemaining.set(code,minimum);
    }

    clearMovement() {
      this.keys.clear();
      this.tapRemaining.clear();
      this.turnVelocity=0;
      this.doubleSprint=false;
      this.lastForwardTap=null;
    }

    advanceMovement(dt) {
      const maxStep=this.driving && Math.abs(this.car.speed)>35 ? .022 : .038;
      while (dt>0.000001) {
        let step=Math.min(dt,maxStep);
        for(const left of this.tapRemaining.values()) step=Math.min(step,left);
        if(this.driving) this.moveCar(step);
        else this.moveFoot(step);
        for(const [code,left] of this.tapRemaining) {
          if(left-step<.000001) this.tapRemaining.delete(code);
          else this.tapRemaining.set(code,left-step);
        }
        dt-=step;
      }
    }

    walkSpeed(){return 3.65*1.5*(this.comfort.walkPace??100)/100;}

    moveFoot(dt) {
      if(this.followTour(dt))return;
      const p = this.player;
      const key = (code) => Number(this.keys.has(code) || this.tapRemaining.has(code));
      const sideways=key('ArrowRight')-key('ArrowLeft');
      const turn = this.comfort.turnInput==='keys'?sideways:this.comfort.matchedKeys || this.comfort.turnInput==='mouse'?0:sideways;
      const forward = clamp(Number(key('KeyW')||key('ArrowUp'))-Number(key('KeyS')||key('ArrowDown'))+(this.padAxes?.forward||0),-1,1);
      const right = clamp(key('KeyD')-key('KeyA')+(this.comfort.matchedKeys && this.comfort.turnInput!=='keys'?sideways:0)+(this.padAxes?.right||0),-1,1);
      this.turnVelocity=mix(this.turnVelocity||0,turn*turnRate,1-Math.exp(-dt*9));
      if(!turn && Math.abs(this.turnVelocity)<.008)this.turnVelocity=0;
      p.yaw += this.turnVelocity*dt;
      const d = Math.max(1,Math.hypot(right,forward));
      const wantsRun=!!this.doubleSprint || Boolean((this.comfort.toggleSprint?this.sprintLatched:(key('ShiftLeft') || key('ShiftRight'))) || this.padAxes?.run)!==Boolean(this.comfort.alwaysRun);
      const indoors=!!this.world.interiorAt(p.x,p.z);
      this.stamina??=100;
      const run=wantsRun && (indoors || this.stamina>0) && (forward || right);
      this.stamina=indoors?100:clamp(this.stamina+(run?-8.5:8)*dt,0,100);
      p.running=!!run;
      const coffee = this.career.state.arcade.coffee>0 ? 1.24 : 1;
      const step = this.walkSpeed()*(run?2:1)*coffee*dt/d;
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      const dx = (sin*forward+cos*right)*step;
      const dz = (-cos*forward+sin*right)*step;
      const oldX = p.x;
      const oldZ = p.z;
      if (dx && this.canWalk(p.x+dx,p.z)) p.x += dx;
      if (dz && this.canWalk(p.x,p.z+dz)) p.z += dz;
      const visitor=this.world.visitor;
      if(visitor && Math.hypot(p.x-visitor.x,p.z-visitor.z)<.65 && (dx || dz)){
        const length=Math.hypot(dx,dz),side=Math.sign(dx*(p.z-visitor.z)-dz*(p.x-visitor.x))||1;
        const x=p.x-dz/length*side*dt*.58,z=p.z+dx/length*side*dt*.58;
        if(this.canWalk(x,z)){p.x=x;p.z=z;}
      }
      const moved = Math.hypot(p.x-oldX,p.z-oldZ);
      p.walking = moved>.0001;
      p.walkVelocity=dt?moved/dt:0;
      p.stride += moved * (run ? 5.7 : 5.5);
      p.bob = this.comfort.reduceMotion || this.comfort.steady || this.comfort.noShake?0:mix(p.bob,forward||right ? Math.sin(p.stride)*.026 : 0,Math.min(1,dt*13));
    }

    roomName(lot,point=this.player){
      if(this.world.level)return this.world.level.name;
      const [x,z]=ND.local(lot,point.x,point.z);
      if(lot.id==='office')return z>1.26?'Conference room':x>1?'Agent desks':'Reception';
      if(z>lot.partitionZ)return x<0?'Back bedroom':'Utility room';
      return x>lot.w*.16?'Kitchen':'Living room';
    }

    footSurface(){
      const p=this.player,room=this.world.interiorAt(p.x,p.z);
      if(!room){const road=this.geo.nearest(p.x,p.z,12);if(!road)return 'grass';return road.distance<=road.segment.width/2?'pavement':road.distance<=road.segment.width/2+2?'gravel':'grass';}
      const [x,z]=ND.local(room,p.x,p.z);
      if(room.type==='office')return 'carpet';
      if(z>room.partitionZ)return 'carpet';
      return x>room.w*.16?'tile':'wood';
    }

    canWalk(x,z) {
      const [px,pz] = ND.local(this.car,x,z);
      return (Math.abs(px)>1.23 || Math.abs(pz)>2.51) && this.world.allowed(x,z,.30,false);
    }

    washCar(){
      const c=this.career;
      if(distance(this.car,this.arcade.wash)>8){this.ui.notice('Park your vehicle in the wash bay.');return;}
      const voucher=c.state.ledger.find(l=>l.item==='wash-voucher' && !l.used);const price=voucher?0:10;
      if(c.state.cash<price){this.ui.notice('The wash costs $10.');return;}
      if(voucher)voucher.used=true;
      c.state.cash-=price;c.state.ledger.push({kind:'car-wash',label:'Grand Rapids car wash',amount:-price,day:c.state.minute});
      this.world.carClean=true;this.changed('Vehicle washed · '+money(price));
    }

    requestTow(){
      const c=this.career,target=this.arcade.pump;
      if(c.state.tank>0 || this.transit)return;
      if(c.state.cash<25){this.ui.notice('Towing costs $25.');return;}
      this.travelTo({...target,label:'Grand Rapids fuel station'},this.geo.nearest(target.x,target.z,35),{
        mode:'NORTHLAND TOWING',detail:'Tow truck · $25 · 30 game minutes',duration:1500,
        advance:()=>{c.state.cash-=25;c.state.ledger.push({kind:'tow',label:'Tow truck to fuel station',amount:-25,day:c.state.minute});c.addTime(30);}
      });
    }

    toggleCruise() {
      if(this.driving){this.car.cruise=this.car.cruise?0:Math.max(4.47,this.car.speed);this.updateHUD(true);}
    }

    moveCar(dt) {
      const car = this.car;
      const p = this.player;
      const key = (code) => Number(this.keys.has(code) || this.tapRemaining.has(code));
      const push = clamp(Number(key('KeyW')||key('ArrowUp'))-Number(key('KeyS')||key('ArrowDown'))+(this.padAxes?.gas||0)-(this.padAxes?.brake||0),-1,1);
      const steering = clamp(Number(key('KeyD')||key('ArrowRight'))-Number(key('KeyA')||key('ArrowLeft'))+(this.padAxes?.steer||0),-1,1);
      const road = this.geo.nearest(car.x,car.z,13);
      const paved = road && road.distance < road.segment.width/2+1.2;
      this.roadLimit=paved?[65,55,30,20][road.segment.type]:15;
      if(paved && road.segment.type===2){
        const junction=[road.segment.a,road.segment.b].find(n=>n.edges.length>=3 && distance(n,car)<8);
        if(junction){
          if(this.stopNode!==junction){this.stopNode=junction;this.stoppedForNode=false;this.finedNode=false;}
          if(Math.abs(car.speed)<.5)this.stoppedForNode=true;
          if(!this.stoppedForNode && !this.finedNode && distance(junction,car)<2.5 && Math.abs(car.speed)>2 && ['booked','tour'].includes(this.career.record.stage)){
            this.finedNode=true;const state=this.career.state;state.cash-=10;state.ledger.push({kind:'stop-fine',label:'Missed stop with client',amount:-10,day:state.minute});this.ui.notice('Missed residential stop · $10 fine.');
          }
        }else this.stopNode=null;
      }
      const limit = this.career.hasFlat?3:paved ? [topSpeed,topSpeed,18,9][road.segment.type] : 9.1;
      const coffee = this.career.state.arcade.coffee>0 ? 1.28 : 1;
      const usable = this.career.state.tank > 0;
      const brake = key('Space') || !usable;
      const plowed=this.weather.snow && road && this.world.plowed?.has(road.segment.a) && this.world.plowed?.has(road.segment.b);
      const surfaceGrip=paved?1:.84;
      const grip = surfaceGrip*(1-(this.weather.snow?(this.career.owns('snow-tires')?.08:plowed?.12:.48):this.weather.label==='Rain'?.25:0)*this.rain);
      this.surfaceGrip=grip;
      const surface=this.weather.snow?'snow':this.weather.label==='Rain'?'rain':'dry';
      if(surface!==this.lastSurface && surface!=='dry')this.ui.notice(surface==='snow'?'Snow ahead · allow extra room to stop.':'Rain ahead · wet pavement reduces grip.');this.lastSurface=surface;
      const previousSpeed = car.speed;
      const launch=push>0 && previousSpeed>=0 && previousSpeed<3?1+(paved?.16:.36)*(1-previousSpeed/3):1;
      const thrust = 8.4*launch*(1-.42*Math.max(0,previousSpeed)/topSpeed);
      if (brake || push<0) car.cruise=0;
      if(push>0 && usable && Math.abs(car.speed)<.02)car.speed=.025;
      const throttle=push || (car.cruise && car.speed<Math.min(limit,car.cruise)?1:0);
      const acceleration = throttle*(previousSpeed*push<-.4?12:thrust)*grip*(push>0?coffee:1);
      car.speed += brake ? -Math.sign(car.speed)*Math.min(Math.abs(car.speed),dt*17*grip) :
        throttle ? acceleration*dt : car.cruise?0:-car.speed*Math.min(1,dt*.18);
      if(car.cruise && !push && !brake){
        const target=Math.min(limit,car.cruise);
        car.speed=previousSpeed+clamp(target-previousSpeed,-dt*8,dt*thrust*grip);
      }
      car.speed = clamp(car.speed,-7.4,Math.min(topSpeed,Math.max(limit*coffee,previousSpeed-dt*6)));
      car.braking=brake || push<0 || (car.speed>2 && push===0 && !car.cruise);
      car.steer=steering?mix(car.steer||0,steering,1-Math.exp(-dt*12)):0;
      car.yaw += car.steer * Math.sign(car.speed) * Math.min(1,Math.abs(car.speed)/.55) * dt *
        (1.60-Math.min(.93,Math.abs(car.speed)*.027))*grip;
      const [hx,,hz] = angle(car.yaw);
      const dx = hx * car.speed * dt;
      const dz = hz * car.speed * dt;
      const move = Math.hypot(dx,dz);
      let moved = false;
      if (move) {
        const [x,z] = [car.x+dx,car.z+dz];
        const nose = Math.sign(car.speed)*1.65;
        if (this.world.allowed(x,z,.81,true) && this.world.allowed(x+hx*nose,z+hz*nose,.74,true)) {
          car.x = x;
          car.z = z;
          moved = true;
          this.career.drive(move,false,!!this.gps?.scenic);
          if(paved && road.segment.name){
            this.roadMileage??=new Map();const meters=(this.roadMileage.get(road.segment.name)||0)+move;this.roadMileage.set(road.segment.name,meters);
            if(meters>(this.roadMileage.get(this.world.favoriteRoad)||0) || !this.world.favoriteRoad)this.world.favoriteRoad=road.segment.name;
          }
          this.checkCurb(road,x,z);
        } else {
          car.speed = 0;car.cruise=0;
          const obstacle=this.world.roadBlocker(x+hx*nose,z+hz*nose) || this.world.roadBlocker(x,z);
          if(obstacle && ['traffic','logging truck'].includes(obstacle.kind) && Math.abs(previousSpeed)>1.8 && this.seconds>=(this.trafficHitAt||0)){
            this.trafficHitAt=this.seconds+4;const c=this.career;
            c.state.cash-=20;c.state.ledger.push({kind:'traffic-repair',item:c.activeVehicle,label:'Collision roadside service',amount:-20,day:c.state.minute});
            if(['booked','tour'].includes(c.record.stage))c.trust(-1,'The client was shaken by a traffic collision.');
            if(Math.abs(previousSpeed)>8 && !c.hasFlat)c.state.ledger.push({kind:'flat-tire',item:c.activeVehicle,label:'Punctured tire',amount:0,day:c.state.minute});
            this.sound.roadBump();this.changed(c.hasFlat?'Flat tire · stop and open the trunk for the spare':'Traffic collision · $20 repair');
          }else if (obstacle && !obstacle.stopped) {
            obstacle.stopped=true;
            this.career.day.roadNotes++;
            this.ui.notice(obstacle.kind==='deer crossing'?'Stopped for a deer crossing.':'Stopped for '+obstacle.kind+' ahead.');
          } else if (!obstacle && Math.abs(previousSpeed)>2.7 && this.seconds>(this.lastBump||0)) {
            this.lastBump = this.seconds+1.25;
            this.sound.roadBump();
            this.ui.notice('Bump · Back up to clear the obstacle.');
          }
        }
      }
      if(this.career.state.tank>25)this.fuelAlert=false;
      if(this.career.state.tank<=25 && this.career.state.tank>0 && !this.fuelAlert){
        this.fuelAlert=true;this.ui.notice('Fuel at or below 25% · open Phone → Ledger for the station or delivery.',6000);
      }
      if (!usable && push && this.seconds > (this.warnedFuel || 0)) {
        this.warnedFuel = this.seconds+5;
        this.ui.notice('Out of fuel · open Phone → Ledger for a $25 tow or fuel delivery.');
      }
      if(car.speed<-.25 && this.seconds>=(this.reverseBeepAt||0)){this.sound.progress('reverse');this.reverseBeepAt=this.seconds+1.2;}
      p.x=car.x;
      p.z=car.z;
      p.yaw=car.yaw;
      this.carLook = (this.carLook || 0) * (push ? (1-dt*.92) : 1);
      if (moved) {
        this.checkRoadArcade();
        this.tickRangeTour();
        const gps = this.gps;
        if (gps && !gps.detourFinished && distance(this.car,gps.target)<18 && gps.preferred?.meters>160) {
          gps.detourFinished=true;
          const miles=this.career.state.mileage-gps.driveStart;
          if(miles>=gps.preferred.meters*ND.MILES*1.2){
            this.career.roadCoins(10,'Drive the long way');this.changed('Long way home · 10 road coins');
          }
        }
      }
    }

    collectPrize(prize) {
      const message = this.career.collectPrize({...prize,id:this.arcade.pickupId(prize,this.career)});
      if (!message) return;
      this.sound.arcade(prize.kind!=='septic');
      if(prize.kind==='coin')this.arcade.sparkle={x:prize.x,z:prize.z,at:this.seconds};
      const icon=ND.pickupArt[prize.kind]?.[0]||'';
      this.ui.notice(icon+' '+message);
      this.ui.pickupReceipt(prize);
      this.save();
    }

    checkCurb(road,x,z) {
      if (Math.abs(this.car.speed)<4 || road?.segment.type!==2 || !road.segment.name ||
          road.distance>road.segment.width/2+.42 || this.seconds<(this.lastBump||0)) return;
      const next = this.geo.nearest(x,z,12);
      if (!next || next.segment!==road.segment || next.distance<=next.segment.width/2+.42 ||
          Number.isFinite(this.world.pavingHeight(x,z))) return;
      this.car.speed *= .72;
      this.lastBump = this.seconds+1.25;
      this.sound.roadBump();
      this.ui.notice('Curb · SUV slowed.');
    }

    checkRoadArcade() {
      const prize = this.arcade.roadAt(this.car,this.career);
      const snow = prize?.kind==='snow' && !this.career.state.arcade.star;
      if (snow) {
        if (!this.snowContact) {
          this.car.speed *= .48;
          this.career.day.roadNotes++;
          this.ui.notice('Snowbank · Speed reduced.');
          this.save();
        }
      } else if (prize) {
        this.collectPrize(prize);
      }
      this.snowContact = snow;
    }

    nearCar(radius) {
      return distance(this.player,this.car) <= radius;
    }

    enterCar() {
      this.clearMovement();
      this.tripStart={x:this.car.x,z:this.car.z};this.carGuide=null;this.driving = true;this.rearView=false;
      this.carLook = 0;
      Object.assign(this.player,{x:this.car.x,z:this.car.z,yaw:this.car.yaw,pitch:-.05,bob:0});
      this.cameraY = null;
      this.canvas.focus({preventScroll:true});
      this.save();
      this.updateHUD(true);
    }

    findExit(car, toward) {
      const ground = this.world.height(car.x,car.z);
      const exits = [[2.32,0],[-2.32,0],[2.32,-1.45],[-2.32,-1.45],[2.32,1.45],[-2.32,1.45],
        [0,3.29],[0,-3.29],[2.55,2.62],[-2.55,2.62],[2.55,-2.62],[-2.55,-2.62]]
        .map(([x,z])=>({
          point:ND.toWorld(car,x,z),
          edge:ND.toWorld(car,clamp(x,-1.18,1.18),clamp(z,-2.38,2.38)),
        }));
      if (toward) exits.sort((a,b)=>distance(a.point,toward)-distance(b.point,toward));
      const safe = exits.find(({point,edge})=>this.world.allowed(point.x,point.z,.31,false) &&
        !this.world.inside(point.x,point.z) && Math.abs(this.world.height(point.x,point.z)-ground)<1 &&
        this.world.allowed(edge.x,edge.z,.15,false) && this.world.canSee(edge,point));
      return safe?.point || null;
    }

    nearBay(meters){
      let nearest=null,best=meters;
      for(const site of Object.values(this.world.features)){const d=distance(this.car,site.parking);if(d<best){nearest=site;best=d;}}
      return nearest;
    }

    parkAtBay(site){
      if(!this.driving || !site || distance(this.car,site.parking)>5 || Math.abs(this.car.speed)>2)return;
      if(!this.canPark(site.parking)){this.ui.notice('The bay is occupied. Try a nearby spot.');return;}
      Object.assign(this.car,site.parking,{speed:0,cruise:0});Object.assign(this.player,{x:this.car.x,z:this.car.z,yaw:this.car.yaw});
      const c=this.career,key=c.visitorKey();
      if(c.file.id===site.id && c.record.stage==='booked' && !c.state.ledger.some(line=>line.kind==='tidy-parking' && line.item===key)){
        c.trust(1,'Parked neatly for the showing.');c.state.ledger.push({kind:'tidy-parking',label:'Tidy parking',item:key,amount:0,day:c.state.minute});
      }
      this.exitCar();this.changed('Parked in the marked bay');
    }

    canPark(car) {
      return [-1.58,0,1.58].every((z)=>{
        const point = ND.toWorld(car,0,z);
        return this.world.allowed(point.x,point.z,.85,true);
      }) && Boolean(this.findExit(car));
    }

    safeParking(car) {
      const road = this.geo.nearest(car.x,car.z,90,(segment)=>segment.width>=6);
      const candidates = [];
      if (road) {
        const base = {...road,yaw:road.heading};
        const edge = road.segment.width/2+.95;
        for (const z of [0,-5,5,-12,12,-24,24]) {
          for (const x of [edge,-edge,edge+.9,-edge-.9,edge/2,-edge/2]) {
            candidates.push({...ND.toWorld(base,x,z),yaw:base.yaw});
          }
        }
      }
      for (const radius of [3.5,7,12,20,30]) {
        for (let i=0;i<8;i++) {
          const yaw=i*Math.PI/4;
          candidates.push({x:car.x+Math.sin(yaw)*radius,z:car.z-Math.cos(yaw)*radius,yaw:car.yaw});
        }
      }
      candidates.sort((a,b)=>distance(a,car)-distance(b,car));
      return candidates.find((position)=>this.canPark(position)) || null;
    }

    exitCar(update = true, toward) {
      if (Math.abs(this.car.speed) > 1.9) {
        this.ui.notice('Stop the SUV before getting out.');
        return;
      }
      let outside = this.findExit(this.car,toward);
      let recovered = false;
      if (!outside) {
        const position = this.safeParking(this.car);
        if (!position) { this.ui.notice('Move the SUV to a clear spot.'); return; }
        Object.assign(this.car,position);
        outside = this.findExit(this.car,toward);
        recovered = true;
      }
      this.clearMovement();
      this.driving = false;
      this.car.speed = 0;this.car.cruise=0;this.car.signal=0;
      this.snowContact = false;
      if(this.tripStart && distance(this.tripStart,this.car)>25)this.career.state.ledger.push({kind:'vehicle-trip',label:'Manual vehicle trip',amount:0,day:this.career.state.minute});
      this.tripStart=null;
      this.rangeTour=null;
      this.exitedAt=this.seconds;this.chaseEye=null;this.chaseReach=null;this.carLook=0;this.rearView=false;this.frameDirty=true;
      Object.assign(this.player,{...outside,yaw:toward?direction(outside,toward):this.car.yaw,pitch:0});
      this.cameraY = null;
      if (!update)this.save();
      if (update) this.changed(recovered ? 'SUV moved to a clear spot.' : '');
    }

    walkToCar(){
      if(this.driving || this.world.interiorAt(this.player.x,this.player.z))return;
      this.ui.close();
      const target=this.findExit(this.car,this.player);
      if(!target){this.ui.notice('The SUV has no clear approach.');return;}
      const site=this.unstuckSite()||{...this.player,w:30,d:30,yaw:0};
      if(distance(this.player,target)>45){this.returnToCar();return;}
      const path=this.world.walkingRoute(site,this.player,target,.35,(x,z)=>this.canWalk(x,z));
      if(!path.length){this.ui.notice(distance(target,this.player)<1?'Press E to enter the SUV.':'The direct approach is blocked. Follow the SUV icon.');return;}
      this.autoTour={floor:true,site,target,path,index:0};
    }

    returnToCar() {
      if (this.driving) return;
      const walk = distance(this.player,this.car);
      if (walk < 3.3) {this.ui.notice('Your SUV is here · press E to enter.');return;}
      this.ui.close();
      const p=this.player,site=this.world.interiorAt(p.x,p.z) || Object.values(this.world.features).find(l=>distance(p,l)<30);
      const target=this.findExit(this.car,p);
      if(site && target && walk<55){
        const path=this.world.walkingRoute({...site,w:Math.max(site.w,walk*2+7),d:Math.max(site.d,walk*2+7)},p,target,.42,(x,z)=>this.canWalk(x,z));
        if(path.length)this.carGuide={start:{x:p.x,z:p.z},target,site,path,note:['suv','Parked SUV']};
      }
      this.player.yaw=direction(this.player,this.car);
      this.ui.notice('Parked SUV · '+Math.ceil(walk)+' m. Follow the vehicle icon on the map.');
    }

    get labelForRoad() {
      const p = this.player;
      const road = this.geo.nearest(p.x,p.z,47);
      if (!road || !road.segment.name) return this.driving ? 'Northland roads' : '';
      return road.segment.name.replace(/^(?:U\.S\. Hwy|US Hwy) /,'US-').replace(/^State Hwy /,'MN-');
    }

    changeLevel(site,name){
      this.world.level=name?{site,name}:null;
      const point=name?ND.toWorld(site,0,-1.05):ND.toWorld(site,site.hallX-.35,site.d/2-3.42);
      Object.assign(this.player,point,{yaw:name?site.yaw+Math.PI:site.yaw,pitch:0});
      const ledger=this.career.state.ledger;
      const entry=ledger.find(l=>l.kind==='visited-floor') || {kind:'visited-floor',amount:0};
      if(!ledger.includes(entry))ledger.push(entry);
      Object.assign(entry,{site:site.id,item:name||'Main floor',day:this.career.state.minute,label:'Visited '+(name||'main floor')});
      this.tourPath=null;this.autoTour=null;this.cameraY=null;this.chaseReach=null;this.ui.close();this.changed(name||'Main floor');
    }

    floorMenu(site){
      const actions=['Main floor','Basement','Attic'].filter(name=>name!==(this.world.level?.name||'Main floor')).map(name=>button(name,()=>this.changeLevel(site,name==='Main floor'?null:name)));
      actions.push(button('Stay here',()=>this.ui.close()));
      this.ui.dialog('Stair landing',['Choose a floor at '+site.name+'.'],actions);
    }

    enterBuilding(lot) {
      if (this.driving) return;
      const inside = lot.lobby || ND.toWorld(lot,0,-lot.d/2+2.12);
      const focus = lot.type === 'office' ? lot.desk : this.walkPoints(lot).living;
      if(this.world.visitor?.site===lot.id){this.world.doorGaze={id:lot.id,point:lot.entry,until:this.seconds+1.6};}
      const door=this.world.doors.find(item=>item.site===lot);
      const swing=door && this.world.unlocked.has(lot.id) && (door.openSince===null || this.seconds-door.openSince<.40);
      this.transitionDoor(inside,direction(inside,focus),swing);
    }

    async transitionDoor(position,yaw,showSwing=false) {
      if (this.crossing) return;
      this.crossing = true;
      this.history.previous=null;
      this.clearMovement();
      const fade = byId('door-fade');
      const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      try {
        if (motion) {
          if(showSwing)await new Promise(resolve=>setTimeout(resolve,260));
          fade.hidden = false;
          await fade.animate({opacity:[0,1]},{duration:105,fill:'forwards'}).finished;
        }
        Object.assign(this.player,{...position,yaw,pitch:0,bob:0});
        this.chaseEye=null;
        this.cameraY = null;
        this.canvas.focus({preventScroll:true});
        this.frameDirty = true;
        this.changed();
        if (motion) await fade.animate({opacity:[1,0]},{duration:155,fill:'forwards'}).finished;
      } finally {
        fade.hidden = true;
        for (const animation of fade.getAnimations()) animation.cancel();
        this.crossing = false;
      }
    }

    unstuckSite(){
      if(!this.started || this.driving || this.tag)return null;
      return Object.values(this.world.features).find(lot=>distance(lot,this.player)<Math.max(lot.w,lot.d)+9);
    }

    unstuckFee(site=this.unstuckSite()){
      return site && this.career.state.ledger.some(l=>l.kind==='front-door-rescue' && l.item===site.id)?25:0;
    }

    unstuck(){
      const lot=this.unstuckSite();if(!lot)return;
      if(this.world.level)this.changeLevel(lot,null);
      const target=ND.toWorld(lot,0,-lot.d/2-(lot.id==='office'?4.2:3.15));
      const spot=this.world.standingSpot(target,[this.car],0,p=>this.canWalk(p.x,p.z) && !this.world.interiorAt(p.x,p.z));
      if(!spot){this.ui.notice('The front approach is blocked. Move the SUV, then try again.');return;}
      const fee=this.unstuckFee(lot),s=this.career.state;
      if(s.cash<fee){this.ui.notice('A return to this front door costs '+money(fee)+'.');return;}
      s.cash-=fee;s.ledger.push({kind:'front-door-rescue',item:lot.id,label:'Front door assistance · '+lot.name,day:s.minute,amount:-fee});
      this.autoTour=null;this.ui.close();this.transitionDoor(spot,direction(spot,lot.threshold));
    }

    propertyAppointment() {
      const c=this.career,r=c.record,site=this.world.features[c.file.id];
      if ((this.driving && Math.abs(this.car.speed)>1.9) || Math.min(distance(this.player,site.entry),distance(this.player,site.parking))>14) return null;
      return (r.stage==='booked' && !r.coveredBy?r.showAt:r.stage==='inspection' && !r.inspectionWalk?r.inspectAt:null);
    }

    atShowing() {
      let attended=false;
      for (const file of ND.files) {
        const r=this.career.state.files[file.id];
        if (r.coveredBy || (r.stage!=='booked' && r.stage!=='tour')) continue;
        const lot=this.world.features[file.id];
        const [x,z]=ND.local(lot,this.player.x,this.player.z);
        const atDoor=Math.abs(x)<=lot.w/2+1.5 && z>=-lot.d/2-3.8 && z<=lot.d/2+1.5;
        if ((!atDoor && distance(this.player,lot.parking)>4.8) || (this.driving && Math.abs(this.car.speed)>1.9)) continue;
        if (this.career.checkIn(file)) {
          if(this.driving || distance(this.car,lot.parking)<8)this.career.carPresentation(r);
          this.ui.notice('Checked in · '+file.client+' at '+lot.name);this.frameDirty=true;
          if(this.gps?.id===file.id)this.gps.announced=true;
          this.save();
        }
        attended ||= r.stage==='tour' || (this.career.showing(file)?.state==='attended' && this.career.state.minute>=r.showAt);
      }
      return attended;
    }

    startHandoff() {
      const c=this.career,p=this.player;
      if(c.record.stage!=='sign' || !c.record.closingReviewed || (c.record.signatures||0)<3 || c.state.minute<c.record.closeAt) return;
      this.ui.close();
      const office=this.world.features.office,[x,z]=ND.local(office,p.x,p.z);
      const site=this.world.interiorAt(p.x,p.z),onSite=site===this.world.features[c.file.id];
      const seat=onSite?ND.toWorld({...p,yaw:site.yaw},1.2,.25):ND.toWorld(office,ND.clamp(x,-1.37,1.25),z<3.2?4.3:2.03);
      const usable=this.world.allowed(seat.x,seat.z,.26,false) && distance(p,seat)<3.2 && this.world.people.every(o=>o.late || o.id===p.agent || distance(o,seat)>.66);
      const place=usable?seat:this.world.standingSpot(p,[p,...this.world.people],1.2,q=>this.world.clearPath(p,q,.20));
      if(!place){this.ui.notice('Step into the open space beside the closing table.');return;}
      const client={...ND.visitors[c.file.id],...place,seated:true,signing:true,name:c.file.client,y:this.world.height(place.x,place.z),yaw:direction(place,p),steps:0};
      this.world.handoff={site:c.file.id,client,start:this.seconds};
      this.world.visitor=client;p.yaw=direction(p,client);p.pitch=0;
      this.ui.visitorLine(client,'I’ve signed. Ready for the keys?');
      this.updateHUD(true);this.frameDirty=true;
    }

    exchangeKeys() {
      const handoff=this.world.handoff,c=this.career;
      if(!handoff || handoff.site!==c.file.id || distance(this.player,handoff.client)>3.5)return;
      const receipt=c.close();
      if(!receipt)return;
      const representative={...ND.visitors.inspector,...ND.toWorld(handoff.client,0,-1.4),id:'closing-representative',name:'Seller’s representative',title:'Closing',seated:false,steps:0};
      representative.y=this.world.height(representative.x,representative.z);representative.yaw=direction(representative,handoff.client);
      this.world.photoDog=c.record.dogTreat?{client:handoff.client,end:this.seconds+8}:null;
      this.world.settlementScene={from:representative,buyer:{...handoff.client,signing:false},until:this.seconds+5};
      this.world.fileMotion={start:this.seconds,from:representative,to:{...handoff.client},keys:true,gift:c.record.closingGift};
      this.soldPhotoView={client:{...handoff.client},start:this.seconds};this.frameDirty=true;
      this.pendingScenicPhoto={id:'sold-'+this.career.totalClosed,name:'SOLD · '+receipt.client,closing:true};
      this.world.handoff=null;this.clearRoute();this.changed();
      this.ui.celebrate(receipt);
    }

    clearObjectiveSpace(dt) {
      if (this.driving || this.world.handoff) return;
      const c=this.career,site=this.world.features[c.file.id],office=this.world.features.office;
      const markers=[];
      const entry=this.world.interiorAt(this.player.x,this.player.z) || (distance(this.player,office.threshold)<5?office:null);
      if(entry)markers.push(entry.threshold,ND.toWorld(entry,0,-entry.d/2-.7));
      if (['lead','title','sign'].includes(c.record.stage) && distance(this.player,office)<14) markers.push(office.deskApproach);
      if (distance(this.player,site)<site.d+10) {
        markers.push(site.threshold,ND.toWorld(site,site.hallX,site.partitionZ));
        if (c.record.stage==='tour') {
          const points=this.walkPoints(site);
          for (const note of c.file.notes) if (!c.record.notes.includes(note[0])) markers.push(points[note[0]]);
        } else if (c.record.stage==='inspection' && c.record.inspectionWalk) markers.push(this.inspectionPoint(site));
        else if (['inspection','booked'].includes(c.record.stage)) markers.push(site.threshold);
      }
      this.world.clearMarkerSpace(markers,this.player,dt);
    }

    walkPoints(lot) {
      return this.world.walkPoints(lot);
    }

    inspectionPoint(lot) {
      const note = this.career.file.notes.find(item=>item[0]===this.career.record.inspectionFocus) || this.career.file.notes.find((item)=>item[3] && item[0]!=='roof');
      return this.walkPoints(lot)[note?.[0] || 'rear'];
    }

    nearby(talkOnly=false) {
      if (talkOnly && this.driving) return null;
      if(this.driving){
        const coffee=this.arcade.stops['coffee-counter'];if(coffee && this.career.day.coffeeRun==='ordered' && distance(this.car,coffee)<8 && Math.abs(this.car.speed)<1.9)return {label:'Collect office coffee',play:()=>ND.fieldActivities.play(this.ui,coffee)};
        const bay=Math.abs(this.car.speed)<=1.9 && this.nearBay(5);
        if(bay && distance(this.car,bay.parking)>.35 && this.canPark(bay.parking))return {label:'Park here · '+bay.name,play:()=>this.parkAtBay(bay)};
        return {label:Math.abs(this.car.speed)>1.9?'Stop SUV before exiting':'Exit SUV',play:()=>this.exitCar()};
      }
      const g = this;
      const p = this.player;
      const c = this.career;
      const r = c.record;
      const s = this.world.features[c.file.id];
      const o = this.world.features.office;
      const inside = this.world.interiorAt(p.x,p.z);
      if(this.world.level){
        const landing=ND.toWorld(this.world.level.site,0,-1.8);
        return !talkOnly && distance(p,landing)<3?{label:'Use stairs · choose floor',play:()=>this.floorMenu(this.world.level.site)}:null;
      }
      const inOffice = inside===o;
      const inListing = inside===s;
      const stage = r.stage;
      const picks = [];
      const objectives = [];
      const handoff=this.world.handoff;
      if(!talkOnly && handoff?.site===c.file.id && distance(p,handoff.client)<=3.5)
        return {label:'Exchange keys with '+c.file.client,play:()=>this.exchangeKeys()};
      const doorAt = (site) => ND.toWorld(site,0,-site.d/2-.16);
      const add = (point,radius,label,play,visible=false,choices=picks) => {
        const d = distance(point,p);
        if (d<=radius && (!visible || this.world.canSee(p,point))) choices.push({label,play,d});
      };
      const objective=(point,radius,label,play)=>add(point,radius,label,play,false,objectives);
      if(this.world.walkInActor)add(this.world.walkInActor,3,'Welcome '+this.world.walkInActor.name,()=>c.walkIn?.spy?this.ui.spotRival(c.walkIn):this.ui.dialog('Office walk-in',[c.walkIn?.fromRival?'“I’ve been working with Split Pine. Could your office give me a second view?”':'“I’m looking at houses around here. Can your office help?”'],[button('Take the inquiry',()=>{if(c.acceptWalkIn())this.changed('New walk-in referral recorded.');this.ui.close();}),button('Back to work',()=>this.ui.close())]),true);
      if(inOffice && this.world.newHire)add(this.world.newHire,2.9,'Welcome '+this.world.newHire.short,()=>this.ui.dialog(this.world.newHire.name,['“It’s good to be on this side of the desk. I brought my client files.”'],[button('View team',()=>this.ui.phone('team'))]),true);
      if(inOffice && this.world.coordinator)add(this.world.coordinator,2.7,'Review paperwork with Casey',()=>this.ui.dialog('Casey Reed · transaction coordinator',[c.file.client+'’s file is on my desk.','Inspection paperwork takes '+c.inspectionMinutes+' minutes with me handling the addendum.'],[]),true);
      if(!talkOnly && this.world.rivalOpenHouse)add(this.world.rivalOpenHouse,4,'Scout Split Pine open house',()=>this.ui.scoutRival());
      const pledges=c.day.pledges,donor=pledges && pledges.left>0 && this.fundraiserRoute()[pledges.index];
      if(!talkOnly && donor)add(donor,5,'Collect pledge · '+donor.label,()=>this.collectPledge());
      const overlook=this.arcade.stops['hibbing-overlook'];
      if(!talkOnly && overlook)add(overlook,12,'Photograph the Iron Range overlook',()=>this.scenicPhoto({id:overlook.id,name:'Iron Range overlook'}));
      const bridge=this.world.townStops['Aerial Lift Bridge'];
      if(!talkOnly && bridge)add(bridge,55,'Photograph the Aerial Lift Bridge',()=>this.scenicPhoto({id:'duluth-bridge',name:'Duluth lift bridge'}));
      if(!talkOnly && c.hasFlat)add(ND.toWorld(this.car,0,2.72),2.8,'Open trunk · fit spare tire',()=>this.ui.fitSpare());
      if(!talkOnly)add(ND.toWorld(o.parking,2.75,2.62),3.1,'Office motor pool · select vehicle',()=>this.ui.motorPool());
      if(!talkOnly)add(this.arcade.courseEntrance,2.4,'Read winter slalom sign',()=>this.ui.snowInvite());
      if(!talkOnly)for(const stop of Object.values(this.arcade.stops))if(stop.kind==='field-activity')add(stop,5,stop.label,()=>ND.fieldActivities.play(this.ui,stop),true);
      if(!talkOnly)add(this.arcade.hallDoor,3.1,'Enter Northland Arcade',()=>this.ui.arcadeLobby());
      if(!talkOnly)add(this.arcade.wash,4,'Wash SUV · $10',()=>this.washCar());
      if(!talkOnly && c.vehicleDamage>0)add(this.arcade.wash,5,'Repair vehicle · '+money(c.vehicleDamage*35),()=>this.ui.repairShop());
      if(!talkOnly)add(this.arcade.pump,3.3,'Refuel at the pump',()=>this.ui.refuel(true));
      if(!talkOnly && inListing && stage==='sign'){
        const station=this.walkPoints(s)[s.id==='cabin'?'living':'kitchen'];
        if(station)objective(station,3.5,s.id==='cabin'?'Close by the fireplace':'Use the kitchen closing table',()=>this.ui.closingTable('liz'));
      }
      if (inOffice) {
        if(!talkOnly)add(ND.toWorld(o,-2.5,2.4),2.8,'Talk to the team about Split Pine',()=>this.ui.teamTalk());
        if(!talkOnly && c.state.ledger.some(l=>l.kind==='season-final'))add(ND.toWorld(o,-o.w/2+1.7,o.d/2-.5),2.6,'Read the regional hall of fame',()=>this.ui.seasonHall());
        if(!talkOnly && c.state.ledger.some(l=>l.kind==='testimonial'))add(ND.toWorld(o,-2.8,o.d/2-.68),2.2,'Read client testimonials',()=>this.ui.dialog('Client testimonials',c.state.ledger.filter(l=>l.kind==='testimonial').map(l=>l.client+' · “'+l.quote+'”'),[button('Back to office',()=>this.ui.close())]));
        if(!talkOnly && this.world.pressCount)add(ND.toWorld(o,o.w/2-2.8,-o.d/2+.5),2.7,'Read the office newspaper clippings',()=>this.ui.pressWall());
        if(!talkOnly && this.world.brokerOffice)add(ND.toWorld(o,o.w/2-1.2,o.d/2-1.3),3,'Open your broker office',()=>this.ui.brokerOffice());
        if(!talkOnly && c.owns('meeting-room'))add(ND.toWorld(o,4.8,o.d/2-1.25),2.6,'Hold weekly team meeting',()=>{
          const week=Math.floor(c.day.index/7),state=c.state;
          if(state.ledger.some(l=>l.kind==='team-meeting' && l.week===week)){this.ui.notice('This week’s meeting is complete.');return;}
          this.world.meetingUntil=this.seconds+7;c.addTime(15);state.cash+=50;
          state.ledger.push({kind:'team-meeting',label:'Weekly team meeting bonus',week,day:state.minute,amount:50});this.changed();
          this.ui.dialog('Team meeting',[c.role('liz')+' opens the weekly board.','Active file · '+c.file.client+' · '+ND.status[r.stage],'Weekly office bonus · $50'],[button('Back to work',()=>this.ui.close())]);
        });
        if(!talkOnly && c.owns('office-desk'))add(ND.toWorld(o,o.w/2-1.25,-o.d/2+1.2),2.3,'Oak client desk · +5% trust',()=>this.ui.notice('Desk progress · '+Math.floor((r.deskTrustRemainder||0)/5)+' / 20 toward the next extra trust point.'));
        if(!talkOnly)add(this.arcade.stops['darts-office'],3.1,'Take a break · three darts',()=>ND.fieldActivities.play(this.ui,this.arcade.stops['darts-office']));
        if(!talkOnly && c.totalClosed)add(ND.toWorld(o,-o.w/2+2.0,-o.d/2+.55),3,'View SOLD photo wall',()=>this.ui.soldWall());
        if(!talkOnly && c.rankIndex>0)add(ND.toWorld(o,o.w/2-2.7,-o.d/2+.5),2.6,'Read promotion certificates',()=>this.ui.dialog('Office certificates',ND.careerRanks.slice(1,c.rankIndex+1).map(rank=>rank.title+' · '+rank.unlock),[button('Close',()=>this.ui.close())]));
        const title = { lead:c.file.side==='seller'?'Review the listing file':'Review the buyer file',
          title:'Review title and financing',sign:'Use the closing table' }[stage];
        if (title) {
          objective(o.deskApproach,4.25,title,() => this.ui.desk());
        }
        add(ND.toWorld(o,-1.55,4.16),2.65,'Read live deal board',()=>this.ui.dialog('Office deal board',
          ND.files.map(f=>f.client+' · '+this.world.features[f.id].town+' · '+ND.status[c.state.files[f.id].stage]),[button('Open a file',()=>this.ui.phone('inbox'))]));
        if (this.world.hasReferralBoard) add(ND.toWorld(o,-o.w/2+.8,-.35),1.45,'Read regional referral board',()=>this.ui.referralBoard());
        if (p.agent==='brother-malcolm') {
          add(o.expenseFloat,1.9,'Check the expense envelope',() => this.ui.brotherCash());
        }
        add(o.threshold,1.75,'Exit North Desk',() => {
          const outside = ND.toWorld(o,0,-o.d/2-3.44);
          this.transitionDoor(outside,o.yaw);
        });
      } else if (!inside) {
        add(doorAt(o),4.6,'Enter North Desk',() => this.enterBuilding(o));
        for (const rank of ND.careerRanks.slice(1,c.rankIndex+1)) {
          if (!rank.town) continue;
          const title={lead:'Review file',title:'Clear title',sign:'Use closing desk'}[stage];
          const station=rank.town==='Nashwauk'?this.world.partnerDesk:this.world.townStops[rank.town];
          objective(station,3.4,(title||'Read referrals')+' · '+rank.town+' partner desk',()=>title?this.ui.desk():this.ui.phone('inbox'));
        }
        add(this.arcade.shackDoor,3.1,'Use the ice shack GPS kiosk',() => this.ui.warpShack());
      }
      const prize = this.arcade.roomAt(p,c);
      if (prize) add(prize,1.5,'Read inspection folder',() => this.collectPrize(prize));
      if (!inside) {
        if (stage==='booked' || (stage==='schedule' && !r.unlocked)) {
          objective(doorAt(s),3.45,stage==='booked'?'Open lockbox':'Check property lockbox',() => this.ui.lockbox());
        } else if (stage==='inspection') {
          objective(doorAt(s),4.8,r.inspectionWalk?'Enter for inspection':'Meet the inspector',() => this.ui.beginInspection());
        }
        for (const file of ND.files) {
          const lot = this.world.features[file.id];
          if(stage==='booked' && lot!==s){add(doorAt(lot),3.1,'Check house number · wrong showing',()=>this.ui.notice('Your showing is at #'+s.houseNumber+' · '+s.name+' in '+s.town+'.'));continue;}
          if (!c.state.files[file.id].unlocked || (lot===s && ['booked','inspection'].includes(stage))) continue;
          add(doorAt(lot),3.05,'Enter house · '+lot.name,() => this.enterBuilding(lot));
        }
      } else if (!inOffice) {
        add(ND.toWorld(inside,inside.hallX-.35,inside.d/2-2.42),2,'Use stairs · attic and basement',()=>this.floorMenu(inside),true);
        const [doorX,doorZ]=ND.local(inside,p.x,p.z);
        const outside=ND.toWorld(inside,0,-inside.d/2-2.62);
        const useHandle=()=>{
          const spot=this.world.standingSpot(outside,[this.car],0,q=>!this.world.interiorAt(q.x,q.z) && this.canWalk(q.x,q.z));
          if(!spot){this.ui.notice('The landing is blocked. Step through the open doorway.');return;}
          this.autoTour=null;
          this.transitionDoor(spot,direction(inside.threshold,spot));
        };
        const handle='Step outside · open front door';
        // The handle can be reached from either jamb, including when a restored door is locked.
        if(!talkOnly && Math.abs(doorX)<1.35 && doorZ < -inside.d/2+2.35)return {label:handle,play:useHandle};
        add(inside.threshold,3.05,handle,useHandle,false,picks);
      }
      if (stage === 'tour') {
        const points = this.walkPoints(s);
        const remaining=c.file.notes.filter((note)=>!r.notes.includes(note[0]));
        if(!inside && !talkOnly && remaining.length){
          const [x,z]=ND.local(s,p.x,p.z);
          const front=-s.d/2;
          const looking=Math.cos(p.yaw-direction(p,s.threshold))>.5;
          if(z<front-2 && z>=front-10 && Math.abs(x)<=s.w/2+2 && looking){
            const survey={label:'Inspect from the yard',play:()=>this.ui.yardObservations()};
            if(z<=front-6.5)return survey;
            picks.push({...survey,d:distance(p,s.threshold)});
          }
        }
        for (const note of remaining) {
          if ((inListing && note[0]!=='roof') || (!inside && note[0]==='roof')) {
            if (this.world.clearPath(p,points[note[0]])) objective(points[note[0]],note[0]==='roof'?5:4,'Inspect '+note[1].toLowerCase(),() => this.ui.observation(note));
          }
        }
      }
      if (stage==='inspection' && inListing && this.world.clearPath(p,this.inspectionPoint(s))) {
        objective(this.inspectionPoint(s),3.18,'Review the inspection',() => this.ui.inspection());
      }
      if (!inside) {
        const [x,z] = ND.local(this.car,p.x,p.z);
        add(ND.toWorld(this.car,clamp(x,-.98,.98),clamp(z,-2.26,2.26)),1.86,'Enter SUV',() => this.enterCar(),true);
      }
      if(!talkOnly && (objectives.length || picks.length)){
        const ranked=(objectives.length?objectives:picks).sort((a,b)=>a.d-b.d);
        const held=ranked.find(a=>a.label===this.lastPrompt && a.d<=ranked[0].d+.18);
        const choice=held || ranked[0];this.lastPrompt=choice.label;return choice;
      }
      picks.length=0;
      for (const person of this.world.people) {
        if (person.id === p.agent) continue;
        if (person.late) add(person,2.05,'Check for Bridger',() => g.ui.waitForBridger(),true);
        else add(person,2.65,person.id==='jordan'?'Ask Jordan about property condition':'Talk to '+person.short,() => g.ui.person(person.id,false),true);
      }
      if(this.world.rival){const rival=this.world.rival;add(rival,2.6,'Talk to '+rival.short+' · Split Pine',()=>this.ui.dialog(rival.name+' · Split Pine',[c.state.minute%1440>=17*60?'Off the clock I like walking the old rail grade. We can leave the scoreboard at work.':rival.line],[button('Ask about life outside work',()=>this.ui.dialog(rival.name,['My dad kept maps of every rail spur. We still try a new trail together on Sundays.'],[button('Back to the property',()=>this.ui.close())])),button('Open showing board',()=>this.ui.phone('ledger'))]),true);}
      for(const person of this.world.storyCast?.values()||[])add(person,3,'Talk to '+person.name,()=>this.ui.storyPerson(person),true);
      for(const neighbor of this.world.residents)if(Number.isFinite(neighbor.x))add(neighbor,3,'Talk to neighbor '+neighbor.name,()=>this.ui.neighbor(neighbor),true);
      const visitor = this.world.visitor;
      if (visitor) add(visitor,1.85,'Talk to '+visitor.name,() => this.ui.talkToVisitor(visitor),true);
      picks.sort((a,b)=>a.d-b.d);
      return picks[0] || null;
    }

    inspectEvidence() {
      if(!this.playing() || this.career.record.stage!=='tour')return;
      const goal=this.goal().point;
      if(!goal?.evidence)return;
      const note=this.career.file.notes.find(n=>n[1]===goal.label && !this.career.record.notes.includes(n[0]));
      if(note)this.ui.observation(note);
    }

    interact() {
      if (!this.playing()) return;
      this.updateInteraction()?.play();
    }

    cancelHold(){
      this.holdInspect=null;byId('interact').classList.remove('holding');byId('interact').style.removeProperty('--hold-turn');
    }

    tickHold(timestamp){
      const held=this.holdInspect;if(!held)return;
      const choice=this.playing()?this.nearby():null;
      if(!choice || held.label!==choice.label){this.cancelHold();return;}
      const t=Math.min(1,(timestamp-held.at)/650);
      byId('interact').style.setProperty('--hold-turn',(360*t)+'deg');
      if(t>=1){this.cancelHold();choice.play();}
    }

    updateInteraction() {
      const active = this.nearby();
      const el = byId('interact');
      const appeared=!!active && el.hidden;
      el.hidden = !active;
      if(appeared && this.seconds>(this.lastPromptCue||0)+1.2){this.sound.progress('reach');this.lastPromptCue=this.seconds;}
      if(appeared && !this.reducedMotion)el.animate([{opacity:.4},{opacity:1}],{duration:170});
      if (active && el.querySelector('span').textContent!==active.label) el.querySelector('span').textContent = active.label;
      return active;
    }

    fundraiserRoute(){
      if(this.pledgeRoute)return this.pledgeRoute;
      const office=this.world.features.office,home=this.world.features.ramble,points=this.geo.route(office.parking,home.parking)?.path||[];
      if(points.length<2)return [];
      const fractions=[.15,.40,.68,.90];
      this.pledgeRoute=fractions.map((fraction,i)=>{
        const j=Math.min(points.length-2,Math.floor((points.length-1)*fraction)),a=points[j],b=points[j+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
        const road=this.geo.nearest(a.x,a.z,20),shoulder=(road?.segment.width||7)/2+1.8;
        const near={x:a.x-dz/len*shoulder,z:a.z+dx/len*shoulder};
        const spot=this.world.standingSpot(near,[])||near;
        return {...spot,label:['Storefront volunteers','Neighborhood block club','Local sports boosters','Community garden'][i],markerHeight:1.7};
      });
      return this.pledgeRoute;
    }

    startFundraiser(){
      const c=this.career;if(!c.fundraiserDay || !this.fundraiserRoute().length || c.day.pledges)return false;
      c.day.pledges={index:0,left:600,dollars:0};this.ui.close();this.changed('Fundraiser started · follow the pledge stops.');return true;
    }

    collectPledge(){
      const c=this.career,run=c.day.pledges,stop=run && this.fundraiserRoute()[run.index];
      if(!stop || run.left<=0 || distance(this.player,stop)>5 || this.driving)return;
      const donation=[25,40,55,65][run.index++];run.dollars+=donation;
      if(run.index===4)c.state.ledger.push({kind:'fundraiser',label:'North Desk raised '+money(run.dollars)+' in community pledges',raised:run.dollars,amount:0,day:c.state.minute});
      this.changed(run.index===4?'Fundraiser complete · '+money(run.dollars)+' raised for the community.':'Pledge recorded · '+money(donation));
    }

    goal() {
      const p = this.player;
      const run=this.career.day.pledges,pledge=run && run.left>0 && this.fundraiserRoute()[run.index];
      if(pledge && !this.world.interiorAt(p.x,p.z))return {title:'Collect community pledges · '+run.index+'/4',detail:pledge.label+' · '+Math.ceil(run.left)+' seconds remaining',point:pledge};
      if(this.world.level)return {title:this.world.level.name,detail:'Use the stairs to return to the walkthrough.',point:{...ND.toWorld(this.world.level.site,0,-1.8),y:this.world.levelFloor(),label:'Stair landing',markerHeight:1.15}};
      if(this.world.handoff)return {title:'Exchange keys',detail:this.career.file.client+' is ready at the closing table.',point:this.world.handoff.client};
      const goal = this.career.goal(this.world);
      const c = this.career;
      if (c.file.id==='ramble' && !c.file.gen && !c.record.coveredBy && !Number.isFinite(c.record.missedAt)) {
        const guide = {
          lead:'Meet Liz at her desk and accept Mara’s file.',
          schedule:'Open Phone → Deal and book Mara’s showing.',
          booked:'Drive the SUV to Mara’s lockbox · '+time(c.record.showAt,true),
          tour:'Walk the rooms with Mara and log each observation.',
        };
        if (guide[c.record.stage]) goal.detail=guide[c.record.stage];
      }
      const site = this.world.features[this.career.file.id];
      const office = this.world.features.office;
      const [x,z] = ND.local(office,p.x,p.z);
      const stage = this.career.record.stage;
      if (goal.point && ['lead','title','sign'].includes(stage) && Math.abs(x)<office.w/2 && Math.abs(z)<office.d/2) {
        return { ...goal,point:office.desk };
      }
      if (Math.abs(x)<office.w/2 && Math.abs(z)<office.d/2 && stage === 'booked') {
        return { ...goal,point:{...office.threshold,y:office.y,label:'Office exit',markerHeight:1.98} };
      }
      if (stage === 'tour') {
        const [sx,sz] = ND.local(site,p.x,p.z);
        const indoors=Math.abs(sx)<site.w/2 && Math.abs(sz)<site.d/2;
        const points=this.walkPoints(site);
        const remaining=this.career.file.notes.filter((note)=>!this.career.record.notes.includes(note[0]));
        const guide=this.tourRoute(),note=guide?.note;
        if(guide && indoors!==(note[0]!=='roof')){
          const doorMark=this.walkMarker(site,site.threshold,indoors?'Front door · roof viewing spot':'Enter through the front door');
          return {...goal,point:doorMark};
        }
        if(guide && !this.world.clearPath(p,guide.target,.23)){
          const next=guide.path.findLast(q=>this.world.clearPath(p,q,.30));
          if(next)return {...goal,point:{...next,y:site.y,label:'Through the doorway · '+note[1],markerHeight:.45,walkMarker:true}};
        }
        if (note) {
          const mark=this.walkMarker(site,points[note[0]],note[1]);
          const evidence=this.world.evidence(site,note[0]);
          const stop=points[note[0]];
          const sameRoom=note[0]==='roof'?!indoors:indoors && this.roomName(site,p)===this.roomName(site,stop);
          const visible=sameRoom && !this.world.level && this.world.clearPath(p,stop,.15);
          if(mark && visible && evidence && distance(p,stop)<=(note[0]==='roof'?5:4))
            return {...goal,point:{...evidence,key:note[0],subtle:note[5]==='subtle',label:note[1],roomCue:true,evidence:true,walkMarker:true}};
          return {...goal,point:mark && {...mark,roomCue:visible}};
        }
        if (indoors && remaining.some((n)=>n[0]==='roof')) {
          return {...goal,point:{...site.threshold,y:site.y,label:'Exit for the roof view',markerHeight:1.78}};
        }
      }
      if (stage==='inspection' && this.career.record.inspectionWalk) {
        const [sx,sz] = ND.local(site,p.x,p.z);
        if (Math.abs(sx)<site.w/2 && Math.abs(sz)<site.d/2) {
          return {title:'Review the visible defect',detail:'Walk to the inspection marker to review the estimate.',
            point:this.walkMarker(site,this.inspectionPoint(site),'Inspection finding')};
        }
      }
      return goal;
    }

    cycleMarker(direction=1){
      const options=this.career.file.notes.filter(n=>!this.career.record.notes.includes(n[0]));
      if(!options.length)return;
      const at=options.indexOf(this.tourRoute()?.note);
      this.selectMarker(options[(at+direction+options.length)%options.length][0]);
    }

    selectMarker(key){
      this.selectedMarker=key;this.autoTour=null;this.tourPath=null;this.updateHUD(true);this.frameDirty=true;
    }

    walkToFloor(event){
      const view=this.displayedCamera;
      if(!view || !this.playing())return;
      const box=this.canvas.getBoundingClientRect();
      const nx=(2*(event.clientX-box.left)/box.width-1)*view.aspect/view.zoom;
      const ny=(1-2*(event.clientY-box.top)/box.height-(view.shiftY||0))/view.zoom;
      const ray=view.forward.map((v,i)=>v+view.right[i]*nx+view.up[i]*ny);
      const p=this.player;
      for(let t=.2;t<30;t+=.15){
        const [x,y,z]=view.eye.map((v,i)=>v+ray[i]*t);
        if(y>this.world.height(x,z)+.055)continue;
        if(!this.canWalk(x,z))return;
        const target={x,z};
        const site=this.world.interiorAt(p.x,p.z) || Object.values(this.world.features).find(l=>distance(l,p)<Math.max(l.w,l.d)+5) ||
          {...p,w:Math.abs(x-p.x)*2+6,d:Math.abs(z-p.z)*2+6,yaw:0};
        const path=this.world.walkingRoute(site,p,target,.34,(x,z)=>this.canWalk(x,z));
        if(path.length)this.autoTour={floor:true,path,index:0,target,site};
        else this.ui.notice('Choose a closer, clear patch of floor.');
        return;
      }
    }

    startMarkerWalk() {
      if(this.autoTour){this.autoTour=null;return;}
      const guide=this.tourRoute();
      if(guide?.viaStairs && !guide.path.length && distance(this.player,guide.target)<2){this.changeLevel(guide.site,null);this.startMarkerWalk();return;}
      if(!guide || !guide.path.length){this.ui.notice(guide && distance(this.player,guide.target)<2?'At the observation · press E':'Move into the property approach and try again.');return;}
      this.autoTour={...guide,index:0};
      this.canvas.focus({preventScroll:true});
    }

    followTour(dt) {
      const route=this.autoTour,p=this.player;
      if(!route)return false;
      if(!route.floor && (this.career.record.stage!=='tour' || this.career.file.id!==route.site.id || this.career.record.notes.includes(route.note[0]))){
        this.autoTour=null;return false;
      }
      const endsAt=route.path[route.path.length-1],nearStop=!route.floor && endsAt?distance(p,endsAt):Infinity;
      const ease=clamp(.40+nearStop*.43,.40,1);
      let budget=this.walkSpeed()*(route.running?2:1)*ease*dt,moved=0;
      while(route.index<route.path.length && budget>.0001){
        const next=route.path[route.index],dx=next.x-p.x,dz=next.z-p.z,d=Math.hypot(dx,dz);
        if(d<.003){route.index++;continue;}
        const step=Math.min(d,budget),x=p.x+dx*step/d,z=p.z+dz*step/d;
        if(!this.canWalk(x,z)){
          if(route.trip && route.detourAt!==next){
            const box={...p,w:14,d:14,yaw:0};
            const alt=this.world.walkingRoute(box,p,next,.48,(x,z)=>this.canWalk(x,z));
            if(alt.length){route.path.splice(route.index,1,...alt);route.detourAt=alt[0];continue;}
          }
          this.autoTour=null;this.tourPath=null;this.ui.notice('Path blocked. Choose Go to marker to find a new route.');break;}
        const facing=Math.atan2(dx,-dz),delta=Math.atan2(Math.sin(facing-p.yaw),Math.cos(facing-p.yaw));
        p.yaw+=delta*(1-Math.exp(-Math.min(dt,step/this.walkSpeed())*18));p.x=x;p.z=z;moved+=step;budget-=step;
        if(step>=d)route.index++;
      }
      p.running=!!route.running && moved>0;p.walkVelocity=dt?moved/dt:0;p.walking=moved>0;p.stride+=moved*5.5;p.bob=this.reducedMotion || this.comfort.noShake?0:Math.sin(p.stride)*.019;
      if(route.index>=route.path.length){
        const last=route.path[route.path.length-1];
        if(last && this.canWalk(last.x,last.z)){p.x=last.x;p.z=last.z;}
        p.walking=false;p.running=false;p.walkVelocity=0;
        this.autoTour=null;
        if(route.trip){
          const c=this.career,s=c.state,key=c.visitorKey()+':'+route.trip;
          if(!s.ledger.some(l=>l.kind==='walking-fitness' && l.item===key)){s.ledger.push({kind:'walking-fitness',item:key,label:'Fitness credit · walked to '+route.trip,amount:0,day:s.minute});this.stamina=100;}
          const r=s.files[route.trip];
          if(r?.stage==='booked' && s.active===route.trip && s.minute<=r.showAt+8 && !s.ledger.some(l=>l.kind==='walking-arrival' && l.item===key)){
            c.trust(1,'Arrived on foot and on time.');s.ledger.push({kind:'walking-arrival',item:key,label:'On-time walking arrival',amount:0,day:s.minute});
          }
          this.changed('Arrived on foot · fitness credit earned');
        }
        if(route.viaStairs){this.changeLevel(route.site,null);this.startMarkerWalk();return;}
        if(route.note?.[0]==='roof')this.faceObservation(route);
        else p.yaw=direction(p,route.target);
        this.updateInteraction();
      }
      return true;
    }

    faceObservation(guide=this.tourRoute()){
      if(!guide)return;
      const p=this.player,inYard=!this.world.interiorAt(p.x,p.z);
      const clue=this.world.evidence(guide.site,guide.note[0]);
      const sameSpace=!guide.viaStairs && inYard===(guide.note[0]==='roof') && this.world.clearPath(p,guide.target,.12);
      const turn=guide.path.findLast(pt=>distance(p,pt)<=2.4 && this.world.clearPath(p,pt,.20))||guide.path[0];
      const point=clue && sameSpace?clue:(turn||guide.target);
      p.yaw=direction(p,point);
      p.pitch=clamp(Math.atan2((point.y??guide.site.y)+(point.markerHeight??1)-this.world.height(p.x,p.z)-1.6,Math.max(.2,distance(p,point))),-.40,.49);
      this.frameDirty=true;
    }

    tourRoute() {
      const c=this.career,p=this.player;
      if(!this.started || this.driving || c.record.stage!=='tour')return null;
      const site=this.world.features[c.file.id];
      if(distance(p,site)>Math.max(site.w,site.d)+12)return null;
      const pending=c.file.notes.filter(n=>!c.record.notes.includes(n[0]));
      const note=pending.find(n=>n[0]===this.selectedMarker)||pending[0];
      if(!note)return null;
      const viaStairs=!!this.world.level;
      const target=viaStairs?ND.toWorld(site,0,-1.8):this.walkPoints(site)[note[0]],old=this.tourPath;
      if(old?.site===site && old.note===note && distance(p,old.start)<.8)return old;
      const start={x:p.x,z:p.z},pass=(x,z)=>this.canWalk(x,z);
      const outsideRoof=note[0]==='roof' && !this.world.interiorAt(p.x,p.z);
      const walkable=outsideRoof?(x,z)=>pass(x,z) && !this.world.interiorAt(x,z):pass;
      const path=this.world.walkingRoute(site,start,target,.92,walkable);
      const meters=path.reduce((sum,q,i)=>sum+distance(q,i?path[i-1]:start),0)+(path.length?distance(path.at(-1),target):distance(start,target));
      this.tourPath={site,note,target,start,path,meters,viaStairs};
      return this.tourPath;
    }

    labelObservations(guide,camera) {
      this.observationTags??=[];
      const notes=guide?this.career.file.notes:[],points=guide && this.walkPoints(guide.site);
      for(let i=0;i<Math.max(notes.length,this.observationTags.length);i++){
        let tag=this.observationTags[i];const item=notes[i];
        if(!tag){tag=document.createElement('span');tag.className='observation-label';byId('hud').append(tag);this.observationTags.push(tag);}
        tag.hidden=true;
        if(!item || item===guide.note)continue;
        const pt=points[item[0]];
        if(this.world.interiorAt(pt.x,pt.z)!==this.world.interiorAt(this.player.x,this.player.z) || !this.world.clearPath(this.player,pt,.12))continue;
        const xy=ND.project(camera,[pt.x,this.world.height(pt.x,pt.z)+.88,pt.z]);
        if(!xy || xy[0]<.08 || xy[0]>.92 || xy[1]<.14 || xy[1]>.78)continue;
        tag.textContent=(i+1)+' · '+item[1];tag.style.left=100*xy[0]+'%';tag.style.top=100*xy[1]+'%';tag.hidden=false;
      }
    }

    walkMarker(site,target,label) {
      const player=this.player;
      if (this.world.clearPath(player,target)) return {...target,y:site.y,label,markerHeight:1.36,walkMarker:true};
      const cached=this.inspectionRoute;
      if (!cached || cached.site!==site || cached.label!==label || distance(player,cached.start)>.72) {
        this.inspectionRoute={site,label,start:{x:player.x,z:player.z},path:this.world.walkingRoute(site,player,target,.4)};
      }
      const waypoint=this.inspectionRoute.path.findLast((point)=>distance(player,point)>.3 && this.world.clearPath(player,point,.24));
      return waypoint ? {...waypoint,y:site.y,label:'This way · '+label,markerHeight:.65,walkMarker:true} : null;
    }

    book(tomorrow) {
      const c = this.career;
      const id = c.file.id;
      const site = this.world.features[id];
      const road = this.geo.route(this.car,site.parking);
      const at = c.showingSlot(c.driveMinutes((road?.meters||0)*ND.MILES),tomorrow);
      const finish = () => {
        if (!c.book(at)) return;
        this.setGPS(id);
        this.changed('Showing booked for '+time(c.record.showAt,true)+'.','booking');
        this.ui.phone('deal');
      };
      const conflict = c.showingConflict(at);
      if (!conflict) { finish(); return; }
      this.ui.dialog('Appointments overlap',[
        conflict.client+' is booked at '+time(c.state.files[conflict.id].showAt,true)+'. This showing would be '+time(at,true)+'.',
        'You can hand a booked showing off to the office if a teammate is free.',
      ],[button('Book this time',finish,true),button('Pick another time',() => this.ui.phone('deal'))]);
    }

    driveTo(id){
      if(this.world.level)this.changeLevel(this.world.level.site,null);
      this.setGPS(id);if(this.gps?.id!==id)return;
      this.ui.close();if(!this.driving)this.enterCar();this.frameDirty=true;
    }

    setGPS(id, openMap = false) {
      const site = this.world.features[id];
      const target = site ? site.parking : this.arcade.stops[id] || this.world.landings[id] || this.world.townStops[id];
      if (!target) { if (openMap) this.ui.notice('No paved approach is available for this destination.'); return; }
      const route = this.geo.route(this.driving ? this.car : this.player,target);
      if (!route) { this.ui.notice('This destination is outside the road network.'); return; }
      this.gps = { id,target,route,preferred:route,driveStart:this.career.state.mileage };
      this.walkPreview=null;
      const file=ND.files.find(f=>f.id===id);
      if(file)for(const note of file.notes)this.world.evidenceModel(note[0]);
      this.routeAt = {x:this.player.x,z:this.player.z};
      this.save();
      if (openMap) {
        this.ui.map();
      } else if (this.ui.panel === 'map') {
        this.ui.mapPlaces();
        this.ui.mapRoute();
        this.ui.drawMap();
      }
    }

    pedestrianRoute(){
      const selected=this.gps,p=this.player;
      if(!selected)return null;
      if(this.walkPreview?.id===selected.id && distance(this.walkPreview.start,p)<4)return this.walkPreview;
      const route=this.geo.route(p,selected.target);if(!route)return null;
      const site=this.world.features[selected.id],destination=site?ND.toWorld(site,0,-site.d/2-2.8):selected.target;
      const path=[{x:p.x,z:p.z}];
      for(let i=1;i<route.path.length;i++){
        const a=route.path[i-1],b=route.path[i],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
        if(d<.5)continue;
        const road=this.geo.nearest((a.x+b.x)/2,(a.z+b.z)/2,35);
        const shoulder=(road?.segment.width||7)/2+1.25,steps=Math.ceil(d/8);
        for(let j=0;j<=steps;j++){const t=j/steps;path.push({x:a.x+dx*t-dz/d*shoulder,z:a.z+dz*t+dx/d*shoulder});}
      }
      path.push(destination);
      const meters=path.reduce((sum,q,i)=>sum+(i?distance(q,path[i-1]):0),0);
      this.walkPreview={id:selected.id,start:{x:p.x,z:p.z},path,meters,target:destination};return this.walkPreview;
    }

    walkToListing(){
      const foot=this.pedestrianRoute(),p=this.player;
      if(!foot || foot.meters*ND.MILES>=1 || this.driving)return;
      const lot=this.world.interiorAt(p.x,p.z);
      let path=foot.path.slice(1);
      if(lot){
        const outside=ND.toWorld(lot,0,-lot.d/2-3.1);
        const exit=this.world.walkingRoute(lot,p,outside,.36,(x,z)=>this.canWalk(x,z));
        path=[...exit,...path];
      }
      this.ui.close();if(this.world.level)this.changeLevel(this.world.level.site,null);
      this.autoTour={floor:true,trip:foot.id,path,index:0,target:foot.target,site:this.world.features[foot.id]};
    }

    startRangeTour() {
      if(this.career.totalClosed<3){this.ui.notice('Iron Range road tour unlocks at three closings.');return;}
      const names=['Grand Rapids','Coleraine','Nashwauk','Hibbing','Virginia'];
      if(!names.every(name=>this.world.townStops[name]))return;
      this.rangeTour={names,index:0};this.driveTo(names[0]);this.ui.notice('Iron Range tour · Stop 1 of 5 · Grand Rapids');
    }

    tickRangeTour() {
      const tour=this.rangeTour;
      if(!tour || !this.driving)return;
      const name=tour.names[tour.index];
      if(distance(this.car,this.world.townStops[name])>45)return;
      if(++tour.index<tour.names.length){
        this.setGPS(tour.names[tour.index]);this.changed(name+' visited · Next stop '+tour.names[tour.index]);return;
      }
      const state=this.career.state;state.cash+=100;
      state.ledger.push({kind:'range-tour',amount:100,label:'Five-town Iron Range drive',day:state.minute});
      this.rangeTour=null;this.clearRoute();this.changed('Iron Range tour complete · $100');
    }

    clearRoute() {
      this.gps = null;
      this.save();
    }

    assistedDrive(arriveForAppointment=false) {
      if (!this.gps || this.transit) return;
      if(this.career.weather(false).storm){this.ui.notice('Snowstorm · Fast Travel reopens at 10 AM.');return;}
      const walkMinutes=this.driving?0:Math.ceil(distance(this.player,this.car)/84);
      const { target } = this.gps;
      const route = this.geo.route(this.car,target,!!this.gps.scenic);
      if (!route) { this.ui.notice('The GPS could not find a route from your SUV.'); return; }
      const miles = route.meters * ND.MILES;
      const fare=this.career.travelFee(miles);
      if (this.career.state.cash<fare) {this.ui.notice('Fast Travel costs '+money(fare)+'. Drive manually to use fuel only.');return;}
      if (this.career.tripFuel(miles)>this.career.state.tank) {
        this.ui.notice('There isn’t enough fuel for this drive. Arrange fuel from your phone ledger.');
        return;
      }
      const r=this.career.state.files[this.gps.id];
      const appointment=r && ({booked:r.showAt,inspection:r.inspectAt,sign:r.closeAt})[r.stage];
      this.travelTo(target,route.end,{
        mode:'FAST TRAVEL',detail:miles.toFixed(1)+' mi · '+Math.round(this.career.driveMinutes(miles))+' in-game min',
        duration:1750,advance:() => {
          const state=this.career.state;
          state.ledger.push({kind:'vehicle-trip',label:'Fast travel trip',amount:0,day:state.minute});
          if(!fare){const voucher=state.ledger.find(l=>l.item==='fare-voucher' && !l.used);if(voucher)voucher.used=true;}
          state.cash-=fare;state.ledger.push({label:'Fast Travel · '+target.label,amount:-fare,day:state.minute});
          this.career.addTime(walkMinutes);
          this.career.drive(route.meters,true);
          if (arriveForAppointment && Number.isFinite(appointment)) this.career.advanceTo(appointment);
        },
      });
    }

    callRide() {
      const gps = this.gps, career = this.career;
      if (!gps || this.transit) return;
      if (career.state.cash < 12) { this.ui.notice('A local ride costs $12.'); return; }
      const route = this.geo.route(this.player,gps.target);
      if (!route) { this.ui.notice('No pickup route found.'); return; }
      const minutes = career.rideMinutes(route.meters*ND.MILES);
      this.travelTo(gps.target,route.end,{
        mode:'LOCAL RIDE', detail:'$12 · '+minutes+' min including pickup · Your vehicle stays parked', duration:1700, passenger:true,
        advance:() => {
          career.state.cash -= 12;
          career.state.ledger.push({kind:'local-ride',label:'Ride to '+gps.target.label,amount:-12,day:career.state.minute});
          career.addTime(minutes);
        }
      });
    }

    warpTo(name) {
      const target = this.world.townStops[name];
      if (this.transit || this.driving || !ND.arcadeDestinations.includes(name) || !target ||
          distance(this.player,this.arcade.shackDoor)>2.1) return;
      this.travelTo(target,this.geo.nearest(target.x,target.z,45),{
        mode:'ICE SHACK SHORTCUT',departurePhoto:ND.listingPhotos.office.find(p=>p.id==='shack'),detail:'SUV comes with you · '+ND.shortcutMinutes+' min',
        duration:1250,advance:() => this.career.addTime(ND.shortcutMinutes),keepRoute:true,
      });
    }

    travelTo(target, fallback, { mode,detail,duration,advance,keepRoute,departurePhoto,passenger=false }) {
      if(this.world.level)this.changeLevel(this.world.level.site,null);
      this.rangeTour=null;
      const destination = this.gps?.id;
      this.transit = true;
      this.history.previous=null;
      this.ui.close(false);
      this.clearMovement();
      const curtain = byId('transit');
      curtain.style.setProperty('--trip-duration',duration+'ms');
      const lot=this.world.features[destination];
      const photo=departurePhoto || (lot && ND.listingPhotos[lot.id]?.[0]);
      curtain.style.backgroundImage=photo?'linear-gradient(90deg,rgba(12,25,23,.88),rgba(17,28,25,.38)),url("'+photo.src+'")':'';
      curtain.style.backgroundSize='cover';curtain.style.backgroundPosition='center';
      byId('transit-mode').textContent = mode;
      byId('transit-destination').textContent = target.label;
      byId('transit-miles').textContent = detail;
      curtain.hidden = false;
      const journey=new Promise(resolve=>setTimeout(resolve,duration));
      Promise.all([journey,this.world.warmDuringTrip(target.x,target.z)]).then(() => {
        advance();
        let position = target;
        if (fallback && !this.world.allowed(target.x,target.z,.85,true)) {
          position = { ...target,x:fallback.x,z:fallback.z,yaw:fallback.heading };
        }
        if(passenger){
          this.car.speed=0;this.car.cruise=0;this.driving=false;
          Object.assign(this.player,{x:position.x,z:position.z,yaw:position.yaw||0,pitch:0,bob:0});
          this.tripStart=null;this.cameraY=null;
        }else{
          this.car={ ...position,speed:0 };this.enterCar();
        }
        this.gps = null;
        this.transit = false;
        this.frameDirty = true;
        curtain.hidden = true;
        const site = this.world.features[target.id];
        if(!passenger)this.exitCar(false,site?.entry);
        if (site && !this.driving) this.player.yaw = direction(this.player,site.entry);
        this.atShowing();
        if (keepRoute && destination && destination!==target.name) this.setGPS(destination);
        this.changed('Arrived · '+target.label+(lot?' · '+Math.ceil(distance(position,lot.threshold))+' m on foot to the entrance.':'.'));
        this.canvas.focus({preventScroll:true});
      },()=>{
        this.transit=false;curtain.hidden=true;this.frameDirty=true;this.clearMovement();
        this.ui.notice('Travel was interrupted. Reopen the map to try the trip again.');
      });
    }

    mapView(pose) {
      const p = this.player;
      const stops = Object.values(this.world.features).filter(site=>this.career.state.files[site.id]?.stage!=='upcoming').map((site) => ({
        ...site.threshold,id:site.id,label:site.name+(this.career.rivalListing(site.id)?' · Split Pine':''),arrived:distance(p,site.threshold)<11,visiting:this.career.state.files[site.id]?.stage==='tour',done:this.career.state.files[site.id]?.stage==='closed',active:site.id===(this.gps?.id||this.career.file.id),
      }));
      for(const landing of Object.values(this.world.landings))if(pose.zoom<75 || landing.id===this.gps?.id)stops.push({...landing,access:true,active:landing.id===this.gps?.id});
      if (this.gps && !this.world.features[this.gps.id] && !this.world.landings[this.gps.id]) stops.push({ ...this.gps.target,active:true });
      return { ...pose,coinRoutes:Object.keys(this.arcade.stops).filter(id=>id.startsWith('coin-run-')).map(id=>({id,coins:this.arcade.road.filter(p=>p.kind==='coin' && p.id.startsWith(id)),remaining:this.arcade.road.filter(p=>p.kind==='coin' && p.id.startsWith(id) && !this.career.hasPrize(this.arcade.pickupId(p,this.career))).length})),traffic:this.world.traffic,sun:this.renderer.sunDirection, selectedTown:this.world.features[this.gps?.id]?.town || this.gps?.target?.town || this.gps?.id, highContrast:this.comfort.contrast,officeDoor:distance(p,this.world.features.office)<110?this.world.features.office.threshold:null,player:p,car:this.car,driving:this.driving,route:this.gps?.route,arrival:this.world.features[this.gps?.id],stops };
    }

    closingView(client,aspect,start){
      const p=this.player,mid={x:(p.x+client.x)/2,z:(p.z+client.z)/2};
      const progress=this.reducedMotion?0:Math.min(1,Math.max(0,this.seconds-(start??this.seconds))/4);
      const axis=direction(p,client)+1.12+progress*.38,dx=-Math.sin(axis),dz=Math.cos(axis);
      const reach=this.world.cameraDistance(mid.x,mid.z,dx,dz,3.0+(this.ui.panel==='celebrate' && !this.reducedMotion?Math.min(.7,Math.max(0,this.seconds-start)*.4):0),null,true);
      if(reach<1.1)return null;
      const eye={x:mid.x+dx*reach,z:mid.z+dz*reach};
      return ND.frame([eye.x,this.world.height(eye.x,eye.z)+1.83,eye.z],direction(eye,mid),-.14,aspect,1.16);
    }

    camera(dt) {
      const aspect = this.renderer.resize();
      if(this.photo)return this.photoCamera(dt,aspect);
      const lens=(extra=0)=>clamp((this.comfort.viewAngle??75)*Math.PI/180+extra,Math.PI/3,Math.PI/2);
      this.reducedMotion=this.comfort.reduceMotion || this.comfort.steady || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const p = this.player;
      if (!this.started) {
        const lot = this.world.features.office;
        const origin = ND.toWorld(lot,-11.65,-lot.d/2-9.92);
        const y = this.world.height(origin.x,origin.z) + 1.71;
        const sway = this.reducedMotion ? 0 : Math.sin(this.seconds*.084)*.043;
        const yaw = direction(origin,lot) - .235 + sway;
        return ND.frame([origin.x,y,origin.z],yaw,-.018,aspect,Math.PI/3.14);
      }
      const portrait=this.soldPhotoView;
      if(portrait && this.ui.panel!=='celebrate' && !this.reducedMotion && !this.comfort.noClosingCamera && this.walkCamera && !this.driving){
        const elapsed=this.seconds-(portrait.end??=this.seconds);
        if(elapsed<.55){
          const from=this.closingView(portrait.client,aspect,portrait.start);
          this.soldPhotoView=null;const to=this.camera(dt);this.soldPhotoView=portrait;
          if(from){const t=clamp(elapsed/.55,0,1),k=t*t*(3-2*t),eye=from.eye.map((v,i)=>mix(v,to.eye[i],k)),f=from.forward.map((v,i)=>mix(v,to.forward[i],k));
            if(this.world.clearPath({x:from.eye[0],z:from.eye[2]},{x:to.eye[0],z:to.eye[2]},.21))return ND.frame(eye,Math.atan2(f[0],-f[2]),Math.atan2(f[1],Math.hypot(f[0],f[2])),aspect,2*Math.atan(1/to.zoom));}
          return to;
        }
        this.soldPhotoView=null;
      }
      if(portrait && this.ui.panel==='celebrate' && !this.comfort.noClosingCamera && this.walkCamera){
        const shot=this.closingView(portrait.client,aspect,portrait.start);if(shot)return shot;
      }
      const handoff=this.world.handoff;
      if(handoff && !this.comfort.noClosingCamera && this.walkCamera && !this.driving){
        const scene=this.closingView(handoff.client,aspect,handoff.start);if(scene)return scene;
      }
      if(this.roofDrone){
        const guide=this.tourRoute();
        if(guide?.note[0]==='roof' && distance(p,guide.target)<=5 && !this.world.interiorAt(p.x,p.z)){
          const clue=this.world.evidence(guide.site,'roof'),height=clue.y+clue.markerHeight;
          const eye=ND.toWorld(guide.site,3.4,-2.25);
          return ND.frame([eye.x,height+2.2,eye.z],direction(eye,clue),-Math.atan2(2.2,distance(eye,clue)),aspect,Math.PI/3.1);
        }
        this.roofDrone=false;
      }
      const plan=this.walkCamera===2 && !this.driving && this.tourRoute();
      if(plan){
        const y=this.world.level?this.world.levelFloor():plan.site.y;
        return ND.frame([plan.site.x,y+Math.max(plan.site.w,plan.site.d)*1.24,plan.site.z],0,-Math.PI/2+.001,aspect,Math.PI/2.55);
      }
      let ground = this.world.height(p.x,p.z);
      const eased = this.cameraY ?? ground;
      this.cameraY = mix(eased,ground,Math.min(1,dt*11));
      ground = this.cameraY;
      const idle=!this.driving && this.walkCamera===1 && !this.ui.panel && !this.reducedMotion && this.seconds-(this.lastActivity??this.seconds)>10;
      const idleAngle=idle?Math.sin((this.seconds-this.lastActivity-10)*.13)*.21:0;
      const yaw = p.yaw+idleAngle+(this.driving && !this.comfort.fixedLens ? (this.carLook || 0) : 0);
      const lift=this.seconds-(this.trustLiftAt??-Infinity);
      const pulse=lift<.38 && !this.reducedMotion && !this.comfort.noShake?Math.sin(lift*26)*.014*(1-lift/.38):0;
      const pitch = p.pitch+pulse;
      const [fx,,fz] = angle(yaw);
      const speedFov = this.driving && !this.comfort.fixedLens && !this.reducedMotion ? Math.abs(this.car.speed)/topSpeed*.24 : 0;
      if(this.driving && this.rearView){
        const rear=ND.toWorld(this.car,0,2.60);
        return ND.frame([rear.x,this.world.height(this.car.x,this.car.z)+1.85,rear.z],this.car.yaw+Math.PI,-.06,aspect,lens());
      }
      if (this.driving && this.driveCamera === 0) {
        const back = this.world.cameraDistance(p.x,p.z,-fx,-fz,7.65+(this.comfort.fixedLens||this.reducedMotion?0:Math.min(3.5,Math.abs(this.car.speed)/topSpeed*3.5)));
        const x = p.x-fx*back;
        const z = p.z-fz*back;
        const roofClearance=back<2.85?ground+4.15+(2.85-back)*.30:ground+4.05;
        const y = Math.max(this.world.height(x,z)+1.6,roofClearance);
        return ND.frame([x,y,z],yaw,-.245+pitch*.49,aspect,lens(speedFov*.25));
      }
      if (this.driving) {
        const seat = ND.toWorld(this.car,-.427,-.19);
        const ahead=ND.toWorld(this.car,0,-8),grade=clamp(Math.atan2(this.world.height(ahead.x,ahead.z)-ground,8),-.18,.18);
        this.roadPitch=mix(this.roadPitch||0,grade,1-Math.exp(-dt*3));
        return ND.frame([seat.x,ground+1.68,seat.z],yaw,pitch-.075+(this.comfort.steady?0:this.roadPitch*.63),aspect,lens(speedFov*.16));
      }
      if (this.walkCamera) {
        const talk=this.ui.panel==='dialog' && this.world.dialogSpeaker;
        const other=talk && [this.world.visitor,...this.world.people].find(o=>o && o.id===talk && !o.late && distance(o,p)<4.2);
        if(other){
          const office=this.world.interiorAt(p.x,p.z),mid={x:(p.x+other.x)/2,z:(p.z+other.z)/2};
          const aim=direction(p,other),angle=aim+(office?.74:1.06),dx=-Math.sin(angle),dz=Math.cos(angle),desired=office?2.34:3.74;
          const back=this.world.cameraDistance(mid.x,mid.z,dx,dz,desired,null,true);
          if(back>1.1){const eye={x:mid.x+dx*back,z:mid.z+dz*back};return ND.frame([eye.x,this.world.height(eye.x,eye.z)+1.69,eye.z],direction(eye,mid),-.10,aspect,office?1.09:1.18);}
        }
        const vehicle=distance(p,this.car)<8 ? this.car : null;
        const trace=offset=>{
          const dx=-Math.sin(yaw+offset),dz=Math.cos(yaw+offset);
          const reach=this.world.cameraDistance(p.x,p.z,dx,dz,this.closeWalkView?2.55:(this.comfort.chaseDistance||5.10),vehicle,true);
          return {x:p.x+dx*reach,z:p.z+dz*reach,reach,offset};
        };
        const roomAtPlayer=this.world.interiorAt(p.x,p.z);
        if (this.chaseRoom!==roomAtPlayer || !this.chaseEye) {
          this.chaseRoom=roomAtPlayer;
          this.chaseAngle=0;
          this.chaseSide=0;
          this.chaseReach=null;
          this.chaseEye=null;
        }
        let eye=trace(0);
        if (eye.reach<2.05) {
          const score=probe=>probe.reach-Math.abs(probe.offset)*.52+
            (probe.offset && Math.sign(probe.offset)===this.chaseSide ? .32 : 0);
          for (const offset of [.68,-.68,1.32,-1.32]) {
            const side=trace(offset);
            if (score(side)>score(eye)+.20) eye=side;
            if (eye.reach>=3.9) break;
          }
        }
        this.chaseSide=Math.sign(eye.offset);
        const change=eye.offset-this.chaseAngle;
        this.chaseAngle+=clamp(change,-dt*3.2,dt*3.2);
        if(Math.abs(change)>dt*3.2)eye=trace(this.chaseAngle);
        const previous=this.chaseReach??eye.reach;
        this.chaseReach=Math.min(eye.reach,previous+(eye.reach-previous)*(1-Math.exp(-dt*6)));
        const t=this.chaseReach/Math.max(.001,eye.reach);
        eye.x=p.x+(eye.x-p.x)*t;eye.z=p.z+(eye.z-p.z)*t;
        const oldEye=this.chaseEye;
        if(oldEye && distance(oldEye,eye)<3 && (!this.reducedMotion)){
          const k=1-Math.exp(-dt*18),x=mix(oldEye.x,eye.x,k),z=mix(oldEye.z,eye.z,k);
          if(this.world.interiorAt(x,z)===this.world.interiorAt(p.x,p.z) && this.world.clearPath(p,{x,z},.31)){eye.x=x;eye.z=z;}
        }
        this.chaseEye={x:eye.x,z:eye.z};
        const room=this.world.interiorAt(eye.x,eye.z);
        const settle=this.reducedMotion?0:Math.exp(-Math.max(0,this.seconds-(this.exitedAt??-Infinity))*6);
        const shoulder=(this.comfort.cameraHeight??198)/100;
        const height=room?(this.world.level?this.world.levelFloor():room.y)+Math.min(2.32,shoulder):Math.max(ground+shoulder+.67+settle*.28,this.world.height(eye.x,eye.z)+1.7);
        const aim=Math.atan2(p.x+fx*1.15-eye.x,eye.z-p.z-fz*1.15);
        return ND.frame([eye.x,height,eye.z],aim,pitch*.66-(room?.10:.21),aspect,lens());
      }
      const clearance = this.world.cameraDistance(p.x,p.z,Math.sin(yaw),-Math.cos(yaw),.76);
      const setback = clearance<.69 ? this.world.cameraDistance(p.x,p.z,-Math.sin(yaw),Math.cos(yaw),.73-clearance) : 0;
      return ND.frame([p.x-Math.sin(yaw)*setback,ground+1.66+(this.reducedMotion?0:this.world.inside(p.x,p.z)?p.bob*.35:p.bob),p.z+Math.cos(yaw)*setback],
        yaw,pitch,aspect,lens());
    }

    updateHUD(quick = false) {
      if (!this.started || this.transit) return;
      this.updateInteraction();
      if (!quick && this.seconds < this.hudAt) return;
      this.hudAt = this.seconds+.16;
      this.updateMouseHint();
      const c = this.career;
      const p = this.player;
      this.world.placeBridger(c.bridgerVisit);
      const goal = this.goal();
      const pay=c.payout(c.record.price||c.record.counter||c.file.list);
      let dealGauge=byId('trust-payout');
      if(!dealGauge){dealGauge=document.createElement('small');dealGauge.id='trust-payout';byId('objective-detail').after(dealGauge);}
      dealGauge.hidden=['closed','lost'].includes(c.record.stage);if(!dealGauge.hidden)dealGauge.textContent='Trust '+c.record.trust+' / 100 · Estimated payout '+money(pay.spendable);
      byId('objective-title').textContent = goal.title;
      byId('objective-detail').textContent = goal.detail;
      const room=this.world.interiorAt(p.x,p.z),roomLabel=byId('room-name');roomLabel.hidden=!room;
      if(room)roomLabel.textContent=this.world.level?this.world.level.name:this.roomName(room)+' · 1st floor';
      const guide=this.tourRoute(),bearing=byId('walk-bearing');
      if(this.planPing && (!guide || guide.site.id!==this.planPing.site || distance(guide.site,p)>Math.max(guide.site.w,guide.site.d)+6))this.planPing=null;
      const bar=byId('tour-progress');bar.hidden=!guide;
      if(guide){bar.title='Remaining: '+c.file.notes.filter(n=>!c.record.notes.includes(n[0])).map(n=>n[1]).join(', ');bar.setAttribute('aria-label',bar.title);bar.querySelector('span').textContent=c.record.notes.length+' of '+c.file.notes.length+' observations';const meter=bar.querySelector('progress');meter.max=c.file.notes.length;meter.value=c.record.notes.length;}
      bearing.hidden=!guide;
      if(guide){
        const toward=guide.path.findLast(q=>distance(p,q)<2.4 && this.world.clearPath(p,q,.30)) || guide.path[0];
        const octant=toward?Math.round((direction(p,toward)-p.yaw)/(Math.PI/4)):0;
        const meters=Math.max(0,guide.meters+(guide.path.length?distance(p,guide.path[0])-distance(guide.start,guide.path[0]):0));
        const number=c.file.notes.indexOf(guide.note)+1;
        byId('objective-title').textContent='Walkthrough · '+c.record.notes.length+' of '+c.file.notes.length+' logged';
        bearing.textContent=number+'. '+(toward?['↑','↗','→','↘','↓','↙','←','↖'][(octant%8+8)%8]+'  ':'')+guide.note[1]+' · '+Math.round(meters)+' m';
      }
      const siteHere=this.unstuckSite();
      const sign=byId('parked-suv-hint'),showCar=siteHere && !room && !this.driving && distance(p,siteHere.threshold)<6 && distance(p,this.car)<55;
      sign.hidden=!showCar;if(showCar)sign.textContent='Parked SUV · '+Math.round(distance(p,this.car))+' m';
      byId('walk-car').hidden=!siteHere || siteHere.id==='office' || !!room || distance(p,this.car)>45 || distance(p,this.car)<3;
      const rescue=byId('unstuck-offer');
      if(!guide || !this.idleSpot || distance(p,this.idleSpot)>.30)this.idleSpot={x:p.x,z:p.z,at:this.seconds};
      rescue.hidden=!guide || this.seconds-this.idleSpot.at<10;
      if(!rescue.hidden)rescue.textContent='Stuck? Front door · '+(this.unstuckFee()?money(this.unstuckFee()):'Free');
      const drone=byId('roof-drone');
      drone.hidden=!(guide?.note[0]==='roof' && distance(p,guide.target)<=5 && !this.world.interiorAt(p.x,p.z));
      drone.textContent=this.roofDrone?'Land roof drone':'Roof drone';drone.setAttribute('aria-pressed',String(!!this.roofDrone));
      const go=byId('walk-marker');go.hidden=!guide;go.textContent=this.autoTour?'Stop walking':'Go to marker';
      byId('run-status').hidden=this.driving || (!p.running && (this.stamina??100)>=99.9);
      byId('stamina').value=this.stamina??100;
      byId('run-status').style.setProperty('--endurance',(this.stamina??100)+'%');
      byId('foot-speed').textContent=p.running?Math.round((p.walkVelocity||0)*milesPerHour)+' MPH ·':'';
      byId('speedometer').hidden = !this.driving;
      byId('speed').textContent = (this.car.speed<-.15?'R ':'')+Math.round(Math.abs(this.car.speed)*milesPerHour);
      byId('speedometer').setAttribute('aria-label',Math.round(Math.abs(this.car.speed)*milesPerHour)+' miles per hour'+(this.car.speed<-.15?', reversing':''));
      const gauge=byId('speedometer').querySelector('.tank-gauge');
      gauge.style.setProperty('--tank',Math.max(0,Math.min(100,c.state.tank))+'%');
      gauge.classList.toggle('reserve',c.state.tank<=20);
      gauge.setAttribute('aria-label','Fuel '+Math.round(c.state.tank)+' percent. Reserve at 20 percent.');
      byId('fuel').textContent = (c.state.tank<=20?'Reserve · ':'')+'Fuel '+Math.round(c.state.tank)+'% · Limit '+(this.roadLimit||30)+' MPH · '+Math.round((this.surfaceGrip||1)*100)+'% grip · '+Math.floor(c.state.tank/c.tripFuel(1))+' mi left · '+(this.car.cruise?'Cruise on':'R Cruise')+' · Wheels '+Math.round((this.car.steer||0)*35)+'°';
      byId('cruise').setAttribute('aria-pressed',String(!!this.car.cruise));
      byId('cruise').textContent=this.car.cruise?'Cruise '+Math.round(this.car.cruise*milesPerHour)+' MPH · Cancel':'Set cruise';
      byId('fuel').classList.toggle('low-fuel',c.state.tank<18);
      const town = this.geo.townFor(p.x,p.z);
      const townLabel=byId('hud-town');
      if(townLabel.textContent!==town.name){
        townLabel.textContent=town.name;
        if(this.driving && !this.reducedMotion)townLabel.animate([{opacity:.55},{opacity:1}],{duration:620,easing:'ease-out'});
      }
      byId('hud').dataset.touring=c.record.stage==='tour'?'yes':'no';
      byId('hud').classList.toggle('tour-plan',!!guide && !this.compactPlan);
      byId('hud-street').textContent = this.labelForRoad;
      byId('hud-clock').textContent = time(c.state.minute,true)+' · '+
        (!this.driving && this.world.inside(p.x,p.z) ? 'Indoors' : this.weather.label);
      const wait=byId('wait-appointment'),at=this.propertyAppointment();
      wait.hidden=!c.canWait(at);
      if (!wait.hidden) wait.textContent='Wait until '+time(at)+' · '+c.file.client;
      if(this.brokerGuide && !this.practice && !this.challenge){
        const stage=c.record.stage,hint={lead:'Meet Liz at the front desk and accept Mara’s file.',schedule:'Book a time in Phone → Deal.',booked:'Follow the map to the house, then open the lockbox.',tour:'Follow the floor trail. Inspect each feature with E.',offer:'Write an offer using your notes and comps.'}[stage];if(hint && this.brokerGuideStage!==stage){this.brokerGuideStage=stage;this.ui.notice('Broker Lee · '+hint,7000);}if(stage==='inspection')this.brokerGuide=false;
      }
      const showing = c.nextShowing;
      const appointment = byId('showing-clock');
      appointment.hidden = !showing;
      if (showing) {
        const {state,file,left,at} = showing;
        const when = state==='attended' ? (left>0?'Checked in · Showing in '+left+' min':'Checked in · Open lockbox') : state==='covered' ? 'Teammate covering' : state==='missed' ? 'Showing missed · Rebook' : state==='due' ? 'Showing due now' :
          state==='late' ? 'Showing late' : 'Showing in '+left+' min';
        appointment.dataset.state = state;const go=byId('go-showing');go.hidden=!['soon','due','late'].includes(state);if(!go.hidden)go.onclick=()=>this.setGPS(file.id,true);
        if (byId('showing-when').textContent!==when) byId('showing-when').textContent = when;
        const who=file.client+' · '+this.world.features[file.id].name+(['soon','due'].includes(state)?' · −2 trust per 10 min late.':'');
        if (byId('showing-who').textContent!==who) byId('showing-who').textContent=who;
      }
      const course=this.driving && this.arcade.road.find(item=>item.kind==='coin' && distance(p,item)<180);
      const counter=byId('coin-run');
      counter.hidden=!course;
      if (course) {
        const id=course.id.split('-coin-')[0],coins=this.arcade.road.filter(item=>item.kind==='coin' && item.id.startsWith(id+'-'));
        const count=coins.filter(item=>c.hasPrize(this.arcade.pickupId(item,c))).length;
        counter.textContent='US '+id.split('-').at(-1)+' · Coins '+count+'/'+coins.length+' · '+money(count*ND.coinValue);
      }
      const boost = byId('arcade-status');
      const { star,coffee } = c.state.arcade;
      boost.hidden = !star && !coffee;
      if (!boost.hidden) boost.textContent = (star ? 'Top Producer Star' : 'Road coffee · quicker acceleration and walking')+
        ' · '+Math.ceil(star||coffee)+'s';
      byId('hud-agent').textContent = ND.agents[c.state.agent].name;
      byId('hud-cash').textContent = money(c.state.cash);
      const deg = (Math.round(p.yaw*180/Math.PI)%360+360)%360;
      const heading = ['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8];
      const route = this.gps;
      const nav=byId('navigation');
      nav.hidden=!this.driving || !route;
      if (!nav.hidden) {
        let next=ND.guidance(route.route,this.car,route.target);
        const held=this.lastManeuver;
        if(next.branch)this.lastManeuver={id:route.id,at:this.seconds,value:next};
        else if(held?.id===route.id && this.seconds-held.at<.60 && next.arrow!=='⌂')next=held.value;
        const icon=byId('nav-arrow');icon.textContent=next.arrow;icon.dataset.after=next.following||'';icon.style.setProperty('--fork-angle',next.branch?ND.clamp(next.branch,-2.3,2.3)+'rad':'0rad');icon.classList.toggle('branch',Number.isFinite(next.branch));
        const streetSegment=next.nextRoad && this.geo.nearest(next.nextRoad.x,next.nextRoad.z,12)?.segment;
        const street=streetSegment?.name;
        this.turnGuide=next.nextRoad?{...next.nextRoad,yaw:direction(this.car,next.nextRoad)+(next.branch||0)}:null;
        const instruction=next.instruction+(street?' · '+street:'');
        byId('nav-step').textContent=instruction;
        const key=next.nextRoad?Math.round(next.nextRoad.x)+','+Math.round(next.nextRoad.z):null;
        if(this.driving && key && key!==this.lastSpokenTurn && this.sound.enabled && !this.comfort.muteGPS && globalThis.speechSynthesis && !speechSynthesis.speaking){
          this.lastSpokenTurn=key;const spoken=instruction.replace(/\bUS (?:Hwy|Highway) (\d+)/gi,'U.S. Highway $1').replace(/\bAve\b/g,'Avenue').replace(/\bSt\b/g,'Street').replace(/\bRd\b/g,'Road');const voice=new SpeechSynthesisUtterance(spoken);voice.volume=this.sound.volume;voice.rate=1;speechSynthesis.speak(voice);
        }
      }
      const warning=byId('road-warning');
      const alert=this.driving && (this.world.roadWarning(this.car) ||
        (this.arcade.snowAhead(this.car,c)?'Snowbank ahead':this.weather.snow?'Snow · reduced traction and visibility':this.weather.label==='Rain'?'Rain · wet pavement and shorter sightlines':''));
      warning.hidden=!alert;warning.classList.toggle('barricade',!!alert && /stopped|closed|snowbank/i.test(alert));
      if (alert && warning.textContent!==alert) warning.textContent=alert;
      const way=guide?.path?.find(q=>distance(q,p)>.38);
      const targetHeading=way?Math.round((direction(p,way)*180/Math.PI+360)%360):null;
      byId('heading').classList.toggle('facing-stop',targetHeading!==null && Math.abs((targetHeading-deg+540)%360-180)<14 && !this.reducedMotion);
      byId('heading').textContent = heading+' '+String(deg).padStart(3,'0')+'°'+
        (targetHeading!==null?' · ◆ '+['N','NE','E','SE','S','SW','W','NW'][Math.round(targetHeading/45)%8]+' '+Math.round(Math.max(0,guide.meters+(guide.path.length?distance(p,guide.path[0])-distance(guide.start,guide.path[0]):0)))+' m':'')+
        (route ? '  ◆ '+(distance(p,route.target)*ND.MILES).toFixed(1)+' MI' : '');
      if (!this.tourRoute() && (quick || this.seconds>=(this.minimapAt||0))) {
        this.minimapAt = this.seconds+(this.renderer.low?.40:.24);
        const targetZoom=this.driving?4.2:2.45;
        const elapsed=Math.max(0,this.seconds-(this.lastMiniZoomAt??this.seconds));
        this.miniZoom=targetZoom+((this.miniZoom??targetZoom)-targetZoom)*Math.exp(-elapsed*3.6);
        this.lastMiniZoomAt=this.seconds;
        this.maps.draw(byId('minimap'),this.mapView({x:p.x,z:p.z,zoom:this.miniZoom,mini:true,room:this.world.interiorAt(p.x,p.z)}));
      }
    }

    pin(camera) {
      const el = byId('world-pin');
      if (!this.started || this.ui.panel || this.transit) { el.hidden = true; return; }
      const goal = this.goal();
      if(this.driving && this.gps && distance(this.player,this.gps.target)>40){el.hidden=true;return;}
      const target=goal.point;
      if (!target) { el.hidden = true; return; }
      const inside=this.world.interiorAt(target.x,target.z),eyeRoom=this.world.interiorAt(camera.eye[0],camera.eye[2]);
      if(inside && inside!==eyeRoom && !this.world.canSee({x:camera.eye[0],z:camera.eye[2]},target)){el.hidden=true;return;}
      el.classList.toggle('evidence-pin',!!target.evidence);
      el.classList.toggle('next-clue',!!target.roomCue && this.career.record.stage==='tour');
      if (target.evidence && !this.world.canSee({x:camera.eye[0],z:camera.eye[2]},target)) {el.hidden=true;return;}
      if (target.walkMarker && !target.evidence && !this.world.clearPath({x:camera.eye[0],z:camera.eye[2]},target,.09)) {
        el.hidden=true;
        return;
      }
      const d = distance(this.player,target);
      const site=Object.values(this.world.features).find(lot=>!target.evidence && distance(lot.threshold,target)<.52);
      const anchor=site?ND.toWorld(site,-.42,-site.d/2-.085):target;
      const markY=site?site.y+1.19:(target.y??this.world.height(target.x,target.z))+(target.markerHeight??2.35);
      const xy=ND.project(camera,[anchor.x,markY,anchor.z]);
      const below=markY<this.world.height(this.player.x,this.player.z)-.45;
      el.classList.toggle('downstairs',below);
      if (target.walkMarker && (!xy || xy[0]<.06 || xy[0]>.94 || xy[1]<.1 || xy[1]>.8)) {
        const bearing=direction(this.player,target)-this.player.yaw;
        const right=Math.sin(bearing)>=0;
        el.hidden=false;
        el.classList.remove('desk-pin');
        el.style.left=right?'79%':'21%';el.style.top='48%';
        el.textContent=(right?'→ ':'← ')+target.label+' · '+Math.ceil(d)+' m';
        return;
      }
      if (!xy || d > 900 || xy[0] < .05 || xy[0] > .95 || xy[1] < .09 || xy[1] > .81) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.classList.toggle('desk-pin',target===this.world.features.office.desk);
      el.classList.toggle('nearby-cue',!target.evidence && d<2.5);
      const visitor=this.world.visitor,vp=visitor && ND.project(camera,[visitor.x,visitor.y+1.64,visitor.z]);
      const offset=vp && Math.abs(vp[0]-xy[0])<.095 && Math.abs(vp[1]-xy[1])<.075?(xy[0]<.5?-.083:.083):0;
      el.style.left = 100*ND.clamp(xy[0]+offset,.09,.91)+'%';
      el.style.top = 100*xy[1]+'%';
      el.textContent = (target.label || goal.title)+(d>8 || target.walkMarker?' · '+(d<1609?Math.round(d)+' m':(d*ND.MILES).toFixed(1)+' mi'):'');
    }

    playerOutline(camera){
      const outline=byId('player-outline'),p=this.player;
      outline.hidden=true;
      if(!this.started || this.driving || this.walkCamera!==1 || this.ui.panel || this.tag)return;
      const eye={x:camera.eye[0],z:camera.eye[2]},reach=distance(eye,p);
      if(reach<1)return;
      const dx=p.x-eye.x,dz=p.z-eye.z;
      const personBlocks=[this.world.visitor,...this.world.people].some(n=>{
        if(!n || n.id===p.agent || n.late || distance(n,p)>reach+1)return false;
        const t=((n.x-eye.x)*dx+(n.z-eye.z)*dz)/(reach*reach);
        return t>.05 && t<1 && Math.hypot(n.x-eye.x-dx*t,n.z-eye.z-dz*t)<.43;
      });
      if(!personBlocks && this.world.clearPath(eye,p,.12))return;
      const y=this.world.height(p.x,p.z),feet=ND.project(camera,[p.x,y,p.z]),head=ND.project(camera,[p.x,y+1.72,p.z]);
      if(!feet || !head || head[1]>=feet[1])return;
      outline.hidden=false;outline.style.left=head[0]*100+'%';outline.style.top=head[1]*100+'%';outline.style.height=(feet[1]-head[1])*100+'%';
    }

    visitorTag(camera) {
      this.playerOutline(camera);
      const myName=byId('my-name');myName.hidden=true;
      const p=this.player;
      if(this.started && this.introNameUntil>this.seconds && !this.ui.panel && !this.driving && this.walkCamera===1){const pos=ND.project(camera,[p.x,this.world.height(p.x,p.z)+1.94,p.z]);if(pos && pos.every(v=>v>.03 && v<.97)){myName.textContent=ND.agents[p.agent].name;myName.style.left=pos[0]*100+'%';myName.style.top=pos[1]*100+'%';myName.hidden=false;}}
      const clientTag = byId('visitor-tag');
      const previous=this.visibleNameTags??new Set();
      if (this.world.level || this.ui.panel || !this.started || this.transit) {
        for(const tag of previous)tag.hidden=true;
        previous.clear();
        return;
      }
      this.visibleNameTags=new Set();
      const visitor = this.world.visitor;
      const width=this.canvas.clientWidth,height=this.canvas.clientHeight,placed=[];
      const people=[...this.world.people,...this.world.residents.filter(p=>Number.isFinite(p.x))].sort((a,b)=>distance(this.player,a)-distance(this.player,b));
      if (visitor) people.unshift(visitor);
      people.push(...(this.world.storyCast?.values()||[]));
      if(this.world.walkInActor)people.push(this.world.walkInActor);
      if(this.world.newHire)people.push(this.world.newHire);
      if(this.world.coordinator)people.push(this.world.coordinator);
      if(this.world.partnerActor)people.push(this.world.partnerActor);
      if(this.world.rival)people.unshift(this.world.rival);
      for (const person of people) {
        if (person.late || person.id===this.player.agent || distance(this.player,person)>105) continue;
        const pos = ND.project(camera,[person.x,person.y+(person.style==='small'?1.46:1.82)-(person.seated?.25:0),person.z]);
        if (!pos || pos.some((v)=>v<.02 || v>.98) || !this.world.canSee({x:camera.eye[0],z:camera.eye[2]},person)) continue;
        let tag = person===visitor ? clientTag : this.nameTags.get(person.id);
        if (!tag) {
          tag = document.createElement('div');
          tag.className = 'visitor-tag';
          clientTag.parentNode.append(tag);
          this.nameTags.set(person.id,tag);
        }
        const label = (person===visitor && this.world.partnerActor?'Nora Ortiz':person.name)+(person===visitor?' · '+person.title:'');
        if (tag.textContent!==label || tag.measuredAt!==width) {
          tag.hidden=false;
          tag.textContent=label;
          tag.tagWidth=tag.offsetWidth;tag.tagHeight=tag.offsetHeight;tag.measuredAt=width;
        }
        const half=tag.tagWidth/2,h=tag.tagHeight;
        const x=clamp(pos[0]*width,half+2,width-half-2);
        const anchor=clamp(pos[1]*height,h+2,height-2);
        const y=anchor;
        if (placed.some(b=>Math.abs(b.x-x)<b.half+half+3 && y>b.top-2 && y-h<b.bottom+2)) {
          tag.hidden=true;
          continue;
        }
        tag.hidden=false;
        tag.style.left=x+'px';
        tag.style.top=y+'px';
        this.visibleNameTags.add(tag);
        previous.delete(tag);
        placed.push({x,half,top:y-h,bottom:y});
      }
      for(const tag of previous)tag.hidden=true;
    }

    weatherOverlay() {
      const canvas = byId('rain');
      const snow=this.weather.snow;
      if(this.weather.label==='Rain')this.lastRainfall=true;else if(this.rain<=.12 || snow || this.weather.label==='Lake mist')this.lastRainfall=false;
      const office=this.world.features.office,[px,pz]=ND.local(office,this.player.x,this.player.z);
      const sheltered=!this.driving && (this.world.inside(this.player.x,this.player.z) ||
        (Math.abs(px)<3.50 && pz>=office.porch.z-.14 && pz<=-office.d/2+.15));
      if (this.rain < .08 || (!snow && this.weather.label!=='Rain' && !(this.lastRainfall && this.rain>.12 && this.weather.label==='Clear')) || sheltered) {
        canvas.hidden = true;
        return;
      }
      canvas.hidden = false;
      const ratio = this.renderer.low ? .64 : this.renderer.software ? .84 : Math.min(devicePixelRatio||1,1.45);
      const w = Math.round(canvas.clientWidth*ratio);
      const h = Math.round(canvas.clientHeight*ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0,0,w,h);
      const motion=(this.comfort.calmRain || matchMedia('(prefers-reduced-motion: reduce)').matches)?.24:1;
      const fall=this.seconds*motion;
      const density=ND.clamp(canvas.clientWidth*canvas.clientHeight/(1000*650),.30,1.6)*this.rain;
      if (snow) {
        ctx.fillStyle='rgba(231,243,246,.61)';
        const count = Math.ceil((this.renderer.low?39:91)*density);
        for (let i=0;i<count;i++) {
          const y=(i*2689+fall*(114-i%4*13+i%3*7))%h;
          const x=(i*2179+fall*(24+i%9*4)+Math.sin(fall*1.2+i)*12+w)%w;
          ctx.beginPath();
          ctx.arc(x,y,Math.max(.55,(1+i%4*.43)*ratio),0,Math.PI*2);
          ctx.fill();
        }
        return;
      }
      ctx.strokeStyle='rgba(220,234,237,'+(this.rain*.43)+')';
      ctx.lineWidth=.8*ratio;
      ctx.beginPath();
      for (let i=0;i<(this.renderer.low?56:112)*density;i++) {
        const x = (i*6797+fall*55) % w;
        const y = (i*8951+fall*(350+i%7*33)) % h;
        ctx.moveTo(x,y);
        ctx.lineTo(x+4+i%3,y+11+i%6);
      }
      ctx.stroke();
    }

    nearLake(p) {
      if (!this.lakeCheck || distance(p,this.lakeCheck)>210) {
        const reach = 620;
        const water = this.geo.water.area(p.x-reach,p.z-reach,p.x+reach,p.z+reach);
        const nearby = [...water].some((body)=>{
          if (body.moving) return false;
          const [x0,z0,x1,z1] = body.bounds;
          return (x1-x0)*(z1-z0)>75000 && p.x+reach>x0 && p.x-reach<x1 && p.z+reach>z0 && p.z-reach<z1;
        });
        this.lakeCheck = {x:p.x,z:p.z,nearby};
      }
      return this.lakeCheck.nearby;
    }

    headlightBeam(minutes) {
      const hour = minutes%1440/60;
      if (!this.driving || this.lightOverride==='off' || (this.lightOverride!=='on' && hour>=7 && hour<18 && this.rain<.25)) return null;
      const front = ND.toWorld(this.car,0,-2.23);
      return {position:[front.x,this.world.height(this.car.x,this.car.z)+.99,front.z],
        forward:angle(this.car.yaw,-.065)};
    }

    loop(timestamp) {
      const elapsed=Math.max(0,(timestamp-(this.last||timestamp))/1000);
      const dt=Math.min(.15,elapsed);
      this.last=timestamp;
      if (document.hidden) { this.graphicsSample=null; requestAnimationFrame((t) => this.loop(t)); return; }
      const closingSlow=this.ui.panel==='celebrate' && !this.reducedMotion && !this.comfort.noClosingCamera && this.world.fileMotion?.keys && this.seconds-this.world.fileMotion.start<1;
      const pledge=this.career?.day.pledges;
      if(pledge && pledge.index<4 && pledge.left>0 && this.playing()){
        pledge.left=Math.max(0,pledge.left-dt);if(!pledge.left)this.changed('Fundraiser ended · '+money(pledge.dollars)+' pledged.');
      }
      const animateScene=!this.ui.panel || this.ui.panel==='celebrate';
      if(animateScene)this.seconds+=dt*(closingSlow?.55:1);
      const exchange=this.world.fileMotion;
      if(exchange && (this.seconds-exchange.start>1.2 || this.reducedMotion))this.world.fileMotion=null;
      const photoReady=this.pendingScenicPhoto && (!this.pendingScenicPhoto.closing || !this.world.fileMotion);
      const draw=this.frameDirty || photoReady || ((animateScene || this.ui.graphicsOpen || this.ui.monitorPause) && timestamp+.5>=this.nextDraw);
      const frameDt = Math.min(.15,(timestamp-(this.lastDraw||timestamp))/1000);
      if (draw && !this.transit) {
        const rate = this.renderer.low ? (this.started?30:16) :
          (this.started ? 60 : 30);
        this.frameDirty = false;
        if(this.started && (!this.ui.panel || this.ui.graphicsOpen) && this.lastDraw && timestamp-this.lastDraw<1500) {
          const sample=1000/Math.max(1,timestamp-this.lastDraw);
          this.sceneFps=this.sceneFps?mix(this.sceneFps,sample,.08):sample;
        }
        this.lastDraw = timestamp;
        const period=1000/rate;
        // Keep cadence across uneven refresh intervals. Drop missed render slots.
        this.nextDraw=this.nextDraw>0 && this.nextDraw<=timestamp+.5 ?
          this.nextDraw+(1+Math.floor((timestamp+.5-this.nextDraw)/period))*period : timestamp+period;
      }
      const measuring=this.started && !this.transit && (!this.ui.panel || this.ui.monitorPause) && !this.crossing;
      if (!measuring) this.history.previous=null;
      if (measuring && draw) {
        const room=this.world.interiorAt(this.player.x,this.player.z);
        const scene=this.tag?(this.tag.snow?'Snow course':'Laser tag'):room?.name || (this.driving?'Street · SUV':'Outdoors');
        const action=this.driving?'Driving':this.player.walking?'Walking':this.recentActions?.at(-1)?.action || 'Looking around';
        this.history.sample(timestamp,scene,this.ui.monitorPause?'Pause menu':action);
        if(this.ui.monitorPause && timestamp>=(this.monitorAt||0)){
          const chart=this.ui.content.querySelector('.performance-chart');
          if(chart)this.history.display(chart.querySelector('canvas'),chart.querySelector('p'),timestamp);
          this.monitorAt=timestamp+250;
        }
      }
      this.readGamepad(dt);
      this.tickHold(timestamp);
      const active=this.playing();
      if (!active) this.clockWasActive=false;
      this.renderer.sampleResolution(timestamp,(active || !!this.tag) && !this.ui.panel && !this.crossing,draw);
      this.measureGraphics(timestamp,draw,active && document.hasFocus());
      if (this.tag) {
        if (!this.ui.panel) this.tag.tick(dt,this.keys);
        if (draw) this.tag.draw();
        if (this.tag.finished && !this.ui.panel) this.endTag(true);
        requestAnimationFrame((t) => this.loop(t));
        return;
      }
      if (active) {
        this.career.tickArcade(dt);
        const disk=this.arcade.shackCoin;
        if(distance(this.player,disk)<(this.driving?2.5:.9) && !this.career.hasPrize(disk.id))this.collectPrize(disk);
        const beforeRoom=this.world.interiorAt(this.player.x,this.player.z);
        this.advanceMovement(dt);
        if(beforeRoom!==this.world.interiorAt(this.player.x,this.player.z))this.save();
        if(this.gps && !this.gps.announced && distance(this.player,this.gps.target)<12 && (!this.driving || Math.abs(this.car.speed)<7)){
          this.gps.announced=true;this.sound.progress('booking');this.ui.notice('You have arrived · '+this.gps.target.label,4500);
        }
        const attended=this.atShowing();
        if(!attended && this.clockWasActive){const minutes=elapsed*2/60;if(this.driving && Math.abs(this.car.speed)>.15)this.career.logTravelTime(minutes);this.career.addTime(minutes);}
        this.clockWasActive=true;
        this.player.signal=this.driving?this.car.signal:0;
        this.world.trafficMinute=this.career.state.minute;
        this.world.winterPlow=!!this.weather.snow;
        this.world.updateTraffic(this.player,dt);
        const wallBump = this.world.updatePeople(this.player,dt,this.career.state.minute);
        if (wallBump && this.seconds>=this.geneTalkAt) {
          this.geneTalkAt=this.seconds+18;
          this.sound.speak(wallBump.id);
          this.ui.notice('Gene · I only want people who are ready to buy a house in the next five minutes.');
        }
        this.world.updateWildlife(this.car,dt,this.driving);
        this.world.updateVisitor(this.career,this.player,this.driving,dt);
        this.clearObjectiveSpace(dt);
        const leader=this.world.visitor;
        if(leader?.leading && this.career.record.stage==='tour'){
          const next=this.tourRoute()?.note;
          if(next && leader.lastDirection!==next[0]){
            leader.lastDirection=next[0];
            this.ui.visitorLine(leader,next[0]==='roof'?'The roof is visible from the front yard. Come this way.':'This way. Let’s take a look at '+next[1].toLowerCase()+'.');
          }
        }
        this.showingReminders();
        const due=this.propertyAppointment(),r=this.career.record;
        if (due && this.career.state.minute>=due && r.promptedAppointment!==due && !this.ui.panel) {
          if(this.driving)this.exitCar(false);
          if(!this.driving){
            r.promptedAppointment=due;
            if(r.stage==='inspection')this.ui.beginInspection();else this.ui.lockbox();
          }
        }
        if (this.gps && distance(this.player,this.routeAt)>130) {
          const route = this.geo.route(this.player,this.gps.target,!!this.gps.scenic);
          if (route) this.gps.route=route;
          this.routeAt={x:this.player.x,z:this.player.z};
        }
        if (this.seconds>this.autoSaveAt) {
          this.autoSaveAt=this.seconds+7;
          this.save();
        }
      }
      if (this.started && draw) {
        const p = this.player;
        this.sound.update({moving:active,office:this.world.interiorAt(p.x,p.z)?.id==='office',driving:this.driving,town:this.driving?this.geo.townFor(p.x,p.z).name:'',rain:this.rain,stride:p.stride,speed:this.car.speed,
          indoors:this.world.inside(p.x,p.z),surface:this.footSurface(),paved:!!this.geo.nearest(p.x,p.z,4.4)});
      }
      if (!this.transit && draw) {
        const p = this.player;
        this.world.stream(p.x,p.z,this.driving?this.car.yaw:null,this.gps?.route);
        const minutes = this.started ? this.career.state.minute : 549;
        if (this.started) this.weather=this.career.weather(this.nearLake(p));
        this.rain = mix(this.rain,this.weather.intensity,Math.min(1,frameDt*.85));
        this.renderer.lastFrameCalls=this.renderer.drawCalls;this.renderer.drawCalls=0;
        const camera = this.camera(frameDt);
        this.displayedCamera=camera;
        const onFoot = this.started && !this.driving;
        const showAvatar=onFoot && this.walkCamera && distance(p,{x:camera.eye[0],z:camera.eye[2]})>1;
        const eyeRoom=this.world.interiorAt(camera.eye[0],camera.eye[2]);
        const streetVisible=!this.renderer.software || this.renderer.quality==='high' || this.world.canSeeStreet(eyeRoom,camera);
        const castShadows=this.world.level || this.renderer.low || this.comfort.noShadows || !streetVisible?null:(center)=>this.world.drawShadows(center,p,this.car,this.seconds,showAvatar);
        const snow = this.weather.snow ? this.rain : 0;
        const mist = this.weather.label==='Lake mist' ? this.rain : 0;
        const eye={x:camera.eye[0],z:camera.eye[2]};
        const room=Object.values(this.world.features).find(lot=>distance(eye,lot)<22) || null;
        const inside=!!eyeRoom;
        this.eyeExposure=mix(this.eyeExposure??Number(inside),Number(inside),1-Math.exp(-frameDt*2.6));
        this.renderer.speaking=Boolean(this.world.dialogSpeaker);
        this.renderer.begin(camera,this.seconds,minutes,this.rain-mist*.79-snow*.55,castShadows,{
          world:true,snow,mist,headlights:this.headlightBeam(minutes),room,exposure:this.eyeExposure,
          staticRevision:this.renderer.software && !this.world.level && this.walkCamera!==2 && !this.driving?
            [this.renderer.quality,this.renderer.lighting,this.world.recent,this.world.tiles.size,this.world.backdrops.size,this.world.fixedMeshes.length].join('|'):null,
        });
        const shown=showAvatar;
        this.world.fewPeople=!!this.comfort.fewPeople;
        if(this.career && (this.fleetLedger!==this.career.state.ledger || this.vehicleVisualLedger!==this.career.state.ledger.length)){
          const career=this.career,condition=career.tripCondition();
          this.world.wardrobeAgent=career.state.agent;this.world.wardrobeStyle=career.state.ledger.findLast(l=>l.kind==='equipped-style')?.item;
          this.world.visualDamage=career.vehicleDamage;this.world.activeVehicle=career.activeVehicle;
          this.world.roofRack=career.owns('rack');this.world.bluePaint=career.owns('paint');this.world.carClean=!!condition.washed && condition.trips<5;
          this.fleetLedger=career.state.ledger;this.vehicleVisualLedger=this.fleetLedger.length;
        }
        if(this.walkCamera===2 && !this.driving && this.tourRoute())this.world.drawCutaway(this.tourRoute().site,p,this.seconds);
        else if(this.world.level)this.world.drawLevel(p,this.seconds,shown);
        else this.world.draw(camera,p,this.car,this.seconds,shown,this.driving && this.driveCamera===1,this.driving && (this.world.features[this.gps?.id]?.parking||this.nearBay(75)?.parking),eyeRoom,streetVisible);
        if(this.started && this.driving && this.gps)this.world.drawTurnGuide(this.turnGuide,this.car);
        if (this.started && !this.world.level) this.arcade.draw(camera,this.career,this.car,this.seconds,this.driving && this.driveCamera===1);
        const tourGuide=active?this.tourRoute():null;
        this.world.drawTourPath(this.carGuide && distance(this.player,this.car)>3.3?this.carGuide:tourGuide);
        this.world.drawPlayerRing(tourGuide,p,this.seconds,this.reducedMotion);

        if(tourGuide && (this.floorPlanGuide!==tourGuide.note || timestamp>=(this.floorPlanAt||0))){
          this.floorPlanAt=timestamp+80;
          this.floorPlanGuide=tourGuide.note;
          const points=this.walkPoints(tourGuide.site),record=this.career.record;
          const observations=this.career.file.notes.map(([key,label],i)=>({...points[key],number:i+1,label,flagged:record.flags?.includes(key),logged:record.notes.includes(key),active:tourGuide.note[0]===key}));
          this.footprints??=[];
          if(!this.footprints.length || distance(p,this.footprints.at(-1))>.64){
            this.footprints.push({x:p.x,z:p.z,yaw:p.yaw,level:this.world.level?.name});
            if(this.footprints.length>96)this.footprints.shift();
          }
          const layer=this.world.level,room=layer?{...tourGuide.site,w:6,d:6,partitionZ:-100}:tourGuide.site;
          this.maps.draw(byId('minimap'),{x:p.x,z:p.z,zoom:2.45,mini:true,room,ping:this.planPing?.level===layer?.name?this.planPing:null,footprints:this.footprints.filter(f=>f.level===layer?.name),parkedCar:!layer && !this.world.interiorAt(p.x,p.z)?this.car:null,furniture:layer?[]:this.world.mapFurniture(room),planZoom:this.planZoom||1,level:layer?.name,player:p,colorblind:!!this.comfort.colorblind,observations:layer?[]:observations});
        }
        if(active && !this.driving && this.career.record.stage==='tour')this.world.drawEvidence(this.goal().point,camera);
        if(onFoot && !showAvatar && p.agent==='malcolm' && !this.ui.panel)this.world.drawHandset(camera,this.seconds);
        this.renderer.staticView?.present();
        this.cloud.broadcast(this.seconds);
        this.weatherOverlay();
        if (this.started && !this.ui.panel) this.updateHUD();
        // DOM label layout is independent of world animation. Keep it within one input frame on native GPUs.
        if(!this.renderer.software || this.ui.panel || timestamp>=(this.labelFrameAt||0)){
          this.labelObservations(this.world.level?null:tourGuide,camera);
          this.pin(camera);
          this.visitorTag(camera);
          this.labelFrameAt=timestamp+65;
        }
        if(this.pendingScenicPhoto && (!this.pendingScenicPhoto.closing || !this.world.fileMotion))this.finishScenicPhoto();
        if(this.pendingPhoto)this.savePhoto();
        if(this.captureBug){this.captureBug=false;const img=document.createElement('canvas');img.width=480;img.height=Math.round(480*this.canvas.height/this.canvas.width);img.getContext('2d').drawImage(this.canvas,0,0,img.width,img.height);
          this.ui.downloadCareer({build:this.ui.buildName(),fps:Math.round(this.sceneFps||0),actions:this.recentActions||[],position:{x:this.player.x,z:this.player.z,yaw:this.player.yaw},gameMinute:this.career.state.minute,stage:this.career.record.stage,image:img.toDataURL('image/jpeg',.65)},'North Desk - bug report.json');}
      }
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  async function boot() {
    const canvas = byId('scene');
    try {
      const renderer = new ND.Renderer(canvas);
      const bar=byId('boot-progress');bar.value=1;const [geo]=await Promise.all([ND.Geography.open().then(geo=>{bar.value++;return geo;}),renderer.loadMaterials().then(()=>{bar.value++;})]);
      new Game(geo,renderer,canvas);
    } catch (error) {
      console.error(error);
      byId('load-status').textContent = 'North Desk couldn’t load the 3D world. Open the game in a browser with WebGL 2 enabled.';
    }
  }

  boot();
})();
