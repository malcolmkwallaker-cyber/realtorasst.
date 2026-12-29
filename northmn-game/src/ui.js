'use strict';

(() => {
  const ND = globalThis.ND;
  const byId = (id) => document.getElementById(id);
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g,
    (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
  const { money, time, status } = ND;

  const button = (label, handler, primary = false) => ({ label, handler, primary });
  const tutorial = [
    ['Find your footing',[
      'Use WASD to walk. Click the scene for mouse look and press Escape to release. If your browser blocks capture or you use touch, drag across the scene to turn. Arrow keys also turn.',
      'Press E for the action on screen. Press T to talk to a nearby person. Press C to change camera.',
    ]],
    ['Start with a buyer',[
      'Go inside North Desk and review Mara Chen’s file at Liz’s desk. Open Phone with P and book the showing in Deal. M opens driving routes. L opens your Ledger, where each expense, commission and trust event is recorded.',
      'Watch the showing countdown. You get a fifteen-minute reminder and a buzz when you’re late. A missed showing costs a little trust and goes back to scheduling.',
    ]],
    ['Get to the showing',[
      'Set showing route gives you directions on the map. You can hold W to drive your SUV there, or choose Fast Travel from Map to arrive parked. Fast Travel uses fuel and advances the workday.',
      'Open the lockbox at the property. Walk with the buyer and flag conditions worth checking. Your notes carry through to the offer and inspection.',
    ]],
    ['Inspect a roof',[
      'Choose Roof and flashing in the notebook. The floor path follows the front door into the yard. Go to marker walks it for you.',
      'At the marked ground spot, press Q to look up. Open Roof drone for a closer look. Use E when the inspection prompt names the roof and log the finding.',
    ]],
    ['Take a break',[
      'The field clock runs at 2× real time. At the scheduled time it pauses for your checked-in showing. Phone and menus also pause it. End workday returns you to the office in the morning and shows your daily recap.',
      'The Inbox lists your upcoming appointments. If showings overlap, ask the office to cover one. You can wait at an appointment on its scheduled day.',
      'Tanya’s Laser Tag is an optional 45-second arcade match. Find it in Pause or talk to Tanya at North Desk.',
    ]],
  ];

  class Interface {
    constructor(game) {
      this.game = game;
      this.overlay = byId('overlay');
      this.window = byId('window');
      this.content = byId('window-content');
      this.panel = '';
      this.prevFocus = null;
      this.toastTimer = null;
      this.captionTimer = null;
      this.mapPose = null;
      try{const v=JSON.parse(localStorage.getItem('north-desk-map-view'));if(v && [v.x,v.z,v.zoom].every(Number.isFinite) && v.zoom>0)this.mapPose=v;}catch{}
      byId('close-window').onclick = () => this.close();
      byId('context-help').onclick=()=>{
        const panel=this.panel,title=byId('window-title').textContent,help={phone:'Use the tabs to open clients, staff or transactions. P closes the phone.',map:'Select a pin, then choose directions, manual drive or fast travel.',controls:'Select an action to change its key binding.',celebrate:'Review your payout and promotion, then choose your next activity.'};
        this.notice(help[panel]||(/offer|counter/i.test(title)?'Check the approval ceiling, predicted trust and remaining rounds before you submit.':'Use Tab to move between available actions and Enter to choose. Escape goes back.'),8500);
      };
      this.overlay.addEventListener('click', (event) => {
        if(event.target.closest('button') && this.game.sound?.enabled)this.game.sound.progress('reach');
        if (event.target === this.overlay) this.close();
      });
      window.addEventListener('resize', () => this.drawMap());
      const viewport=window.visualViewport;
      if(viewport)viewport.addEventListener('resize',()=>{
        this.overlay.style.setProperty('--keyboard-height',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
        const field=document.activeElement;
        if(this.panel && field?.matches('input[type=number]') && this.content.contains(field))field.scrollIntoView({block:'nearest'});
      });
    }

    resetIntroductions() {
      this.introduced = new Set();
      try { localStorage.removeItem('north-desk-first-opens'); } catch {}
    }

    firstOpen(id) {
      if (!this.introduced) {
        let seen=[];
        try { seen=JSON.parse(localStorage.getItem('north-desk-first-opens')) || []; } catch {}
        this.introduced=new Set(Array.isArray(seen)?seen:[]);
      }
      if (this.introduced.has(id)) return false;
      this.introduced.add(id);
      try { localStorage.setItem('north-desk-first-opens',JSON.stringify([...this.introduced])); } catch {}
      return true;
    }

    detailTip(id,text){
      let dismissed={};try{dismissed=JSON.parse(localStorage.getItem('north-desk-dismissed-tips')||'{}')||{};}catch{}
      if(dismissed[id] || !this.firstOpen('tip-'+id))return;
      const box=document.createElement('aside'),dismiss=document.createElement('button');
      box.className='day-brief';dismiss.type='button';dismiss.textContent='Dismiss tip';dismiss.onclick=()=>{dismissed[id]=text;try{localStorage.setItem('north-desk-dismissed-tips',JSON.stringify(dismissed));}catch{}box.remove();};
      box.append(document.createTextNode(text+' '),dismiss);this.content.prepend(box);
    }

    tipLog(){
      let notes={};try{notes=JSON.parse(localStorage.getItem('north-desk-dismissed-tips')||'{}')||{};}catch{}
      const entries=Object.values(notes);
      this.dialog('Tips log',entries.length?entries:['Dismiss a first-use tip to keep a copy here.'],[button('Back to pause',()=>this.pause())]);
    }

    parentView(){
      const kind=this.panel,title=byId('window-title').textContent;
      if(kind==='phone'){const tab=this.content.querySelector('[aria-current=true]')?.dataset.tab||'inbox';return ()=>this.phone(tab);}
      if(kind==='pause')return ()=>this.pause();
      if(title==='Graphics')return ()=>this.graphics();
      if(kind==='map')return ()=>this.map();
      if(kind==='cloud')return ()=>this.cloudSaves();
      if(title==='Career saves')return ()=>this.saveSlots();
      return null;
    }

    back(){
      const parent=this.menuTrail?.pop();
      if(!parent){this.close();return;}
      this.goingBack=true;
      try{parent.open();}finally{this.goingBack=false;}
    }

    show(title, kind, html) {
      this.monitorPause=false;
      if(!this.panel)this.menuTrail=[];
      else if(!this.goingBack && (kind!==this.panel || title!==byId('window-title').textContent)){
        const open=this.parentView(),id=this.panel+'|'+byId('window-title').textContent,target=kind+'|'+title;
        const old=this.menuTrail?.findIndex(entry=>entry.id===target)??-1;
        if(old>=0)this.menuTrail.splice(old);
        else if(open)(this.menuTrail??=[]).push({open,id});
      }
      if(this.game.history)this.game.history.previous=null;
      this.game.frameDirty=true;this.game.clockWasActive=false;this.game.clearMovement();this.game.rebinding=null;
      this.game.world.dialogSpeaker=null;
      this.game.sound.quiet();
      byId('visitor-caption').hidden = true;
      if (document.pointerLockElement) document.exitPointerLock();
      if (!this.panel) this.prevFocus = document.activeElement;
      this.graphicsOpen=title==='Graphics';
      this.panel = kind;
      this.window.dataset.panel=kind;
      this.window.classList.remove('speaking');
      if(!this.rotationListener){this.rotationListener=()=>{if(this.panel==='phone')requestAnimationFrame(()=>this.content.querySelector('.nego-log li:last-child')?.scrollIntoView({block:'nearest'}));};window.addEventListener('orientationchange',this.rotationListener);}
      this.window.dataset.listing=this.game.career?.file?.id||'';
      this.overlay.classList.toggle('phone',kind === 'phone');
      this.window.classList.toggle('phone',kind === 'phone');
      this.window.classList.toggle('map-window',kind === 'map');
      this.window.classList.toggle('celebrate-window',kind === 'celebrate');this.game.sound.panelScore=kind==='celebrate'?'closing':/offer|counter|negotiat/i.test(title)?'negotiation':null;if(this.game.sound.panelScore)this.game.sound.selectTrack(this.game.sound.panelScore);
      byId('window-title').textContent = title;
      this.content.innerHTML = html;
      if(this.menuTrail?.length && !Array.from(this.content.querySelectorAll('button')).some(b=>/^Back( to .*)?$/.test(b.textContent))){
        const back=document.createElement('button');back.type='button';back.className='menu-back';back.textContent='Back';back.onclick=()=>this.back();this.content.append(back);
      }
      this.content.scrollTop = 0;
      this.overlay.hidden = false;
      byId('game').classList.add('has-panel');
      this.window.querySelector('.panel-notice')?.remove();
      const inline=document.createElement('div');
      inline.className='panel-notice';inline.setAttribute('role','status');
      this.window.append(inline);
      byId('hud').inert = true;
      byId('title-screen').inert = true;
      byId('close-window').focus({ preventScroll:true });
    }

    close(focus = true) {
      if (!this.panel) return;
      if(this.panel==='map' && this.mapPose){try{localStorage.setItem('north-desk-map-view',JSON.stringify(this.mapPose));}catch{}}
      if(focus && this.game.challengeFinished() && this.game.started){this.challengeResults();return;}
      this.game.sound.stopVoice();
      this.game.world.dialogSpeaker=null;
      this.panel = '';this.graphicsOpen=false;this.monitorPause=false;
      this.overlay.hidden = true;
      byId('game').classList.remove('has-panel');
      byId('hud').inert = false;
      byId('title-screen').inert = false;this.game.sound.panelScore=null;
      if (!focus) return;
      if (this.prevFocus?.isConnected && this.prevFocus.getClientRects().length) this.prevFocus.focus({ preventScroll:true });
      else if (this.game.started) this.game.canvas.focus({ preventScroll:true });
    }

    trap(event) {
      if (!this.panel || event.key !== 'Tab') return;
      const targets = Array.from(this.window.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,a[href],[tabindex="0"]'))
        .filter((target) => target.getClientRects().length);
      const first = targets[0];
      const last = targets[targets.length - 1];
      if(!targets.includes(document.activeElement)){event.preventDefault();(event.shiftKey?last:first)?.focus();return;}
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    graphicsFallback() {
      byId('graphics-fallback')?.remove();
      const banner=document.createElement('aside'),back=document.createElement('button'),dismiss=document.createElement('button');
      banner.id='graphics-fallback';banner.setAttribute('role','status');
      banner.append('Switched to Low after 10 seconds below 20 FPS. ');
      back.textContent='Return to High';back.onclick=()=>this.game.setGraphics('high');
      dismiss.textContent='Keep Low';dismiss.onclick=()=>banner.remove();
      banner.append(back,dismiss);byId('game').append(banner);
    }

    notice(message, duration = 3900) {
      const toast = byId('toast');
      this.noticeText = message;
      if(this.game.started && /lead|appointment|offer|showing/i.test(message))byId('open-phone').classList.add('unread-message');
      toast.textContent = message;
      if (this.trustBanner?.career===this.game.career && this.trustBanner.until>performance.now()) {
        for (const line of this.trustBanner.lines) {
          const row=document.createElement('div');
          row.textContent=line;
          toast.append(row);
        }
      }
      toast.hidden = false;
      const inline=this.window.querySelector('.panel-notice');
      if(this.panel && inline)inline.textContent=toast.textContent;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { toast.hidden = true; },duration);
    }

    pickupReceipt(prize) {
      const [glyph,label]=ND.pickupArt[prize.kind]||['◇','Pickup'];
      const items=this.game.arcade.items.filter(i=>i.kind===prize.kind && i.id);
      const found=items.filter(i=>this.game.career.hasPrize(this.game.arcade.pickupId(i,this.game.career))).length;
      let card=byId('pickup-receipt');
      if(!card){card=document.createElement('aside');card.id='pickup-receipt';card.setAttribute('aria-label','Latest pickup');byId('game').append(card);}
      card.replaceChildren();card.hidden=false;
      const art=document.createElement('b');art.textContent=glyph;art.className='pickup-symbol '+prize.kind;
      const body=document.createElement('span');body.textContent=label;
      const tally=document.createElement('small');tally.textContent=found+' / '+items.length;
      const meter=document.createElement('progress');meter.max=items.length;meter.value=found;meter.setAttribute('aria-label',label+' collection');
      if(found>0 && found%5===0 && !this.game.comfort.quietRewards){const star=document.createElement('i');star.className='counter-spark';star.setAttribute('aria-hidden','true');star.textContent='✦';tally.append(star);}
      body.append(tally,meter);card.append(art,body);
      if(!this.game.comfort.quietRewards && !matchMedia('(prefers-reduced-motion: reduce)').matches)card.animate([{transform:'translate(-16px,10px) scale(1.06)'},{transform:'translate(0,0) scale(1)'}],{duration:320,easing:'ease-out'});
      clearTimeout(this.receiptTimer);this.receiptTimer=setTimeout(()=>{card.hidden=true;},4100);
    }

    trustFeedback() {
      const c = this.game.career;
      if (!c.trustUpdates.length) return;
      this.trustBanner={career:c,lines:c.trustUpdates.splice(0),until:performance.now()+6000};
      if(this.trustBanner.lines.some(line=>/\+(\d+) trust/.exec(line)?.[1]>=14))this.game.trustLiftAt=this.game.seconds;
      this.notice(byId('toast').hidden?'':this.noticeText||'',6000);
    }

    visitorLine(person, line) {
      const caption = byId('visitor-caption');
      this.game.world.spoken={id:person.id,start:this.game.seconds};
      caption.querySelector('strong').textContent = person.name;
      caption.querySelector('span').textContent = line;
      caption.hidden = false;
      let skip=caption.querySelector('button');
      if(!skip){skip=document.createElement('button');skip.type='button';skip.textContent='Skip voice';skip.style.pointerEvents='auto';caption.append(skip);}
      skip.onclick=()=>{this.game.sound.stopVoice();caption.hidden=true;};
      clearTimeout(this.captionTimer);
      this.captionTimer = setTimeout(() => { caption.hidden=true; },5800);
      this.game.sound.say(line,person.id);
    }

    clientLead(person){
      const g=this.game,c=g.career;if(!person || c.record.stage!=='tour')return;
      person.leading=!person.leading;person.waitHere=false;person.station=null;person.route=[];
      g.world.leadClient=person.leading?c.visitorKey():null;
      this.close();this.notice(person.leading?'Follow '+person.name+' to each observation.':'You’re leading again.');
    }

    townEvent(person){
      const g=this.game,c=g.career,week=Math.floor(c.day.index/7);if(c.state.ledger.some(l=>l.kind==='town-event' && l.week===week)){this.notice('You attended this week’s event.');return;}
      this.dialog(person.name,['Welcome the visitors at the Northland community drive.'],[button('Work the welcome table · 20 min',()=>{c.state.ledger.push({kind:'town-event',week,standing:2,label:'Community welcome table',day:c.state.minute,amount:0},{kind:'client-referral',label:'Community event lead',from:person.name,source:'town-event',amount:0,day:c.state.minute});c.addTime(20);g.changed('Community event complete');this.close();})]);
    }

    readMail(person){
      const g=this.game,c=g.career,good=c.day.index%3!==2;
      c.state.ledger.push({kind:'mail-letter',date:c.day.index,label:good?'Letter of thanks':'A returned address label',amount:0,day:c.state.minute});
      g.world.fileMotion={start:g.seconds,from:person,to:{...g.player},keys:false};g.changed();this.dialog('Mail for North Desk',[good?'A past visitor wrote to thank the office for explaining the inspection.':'A mailing came back undelivered. Double-check the address on the next flyer.'],[button('File the letter',()=>this.close())]);
    }
    homeToast(){
      const g=this.game,c=g.career;
      this.dialog('Dinner at home',['Your partner kept supper warm. “Tell me about the people who got their keys today.”'],[button('Raise a toast',()=>{c.state.ledger.push({kind:'home-toast',milestone:c.totalClosed,morale:2,label:'Home closing celebration',day:c.state.minute,amount:0});g.changed('A toast to the new homeowners.');this.close();})]);
      const scene=document.createElement('div');scene.className='home-dinner';scene.setAttribute('aria-label','Two place settings and raised glasses at the kitchen table');scene.innerHTML='<span>🥘</span><span>🥂</span><span>🍽</span>';this.content.prepend(scene);
    }

    familyCall(milestone){
      const g=this.game,c=g.career;this.dialog('A call from home',['How is the new job going? '+(milestone?'We heard about closing number '+milestone+'.':'Tell us about your first client.')],['Celebrate a win together','Talk through a hard day'].map((choice,i)=>button(choice,()=>{c.state.ledger.push({kind:'family-call',milestone,morale:i?2:3,label:choice,amount:0,day:c.state.minute});g.changed('Your family is rooting for you.');this.phone('team');})));
    }

    brokerRecovery(){
      const c=this.game.career;c.record.recovery||=[];this.game.changed('Broker recovery plan added.');this.phone('deal');
    }

    brokerCheckIn(person){
      const g=this.game,c=g.career,week=Math.floor(c.day.index/7);
      const prior=c.state.ledger.find(l=>l.kind==='broker-checkin' && l.week===week);
      if(prior){this.notice('This week’s broker check-in is recorded.');return;}
      this.dialog(person.name,['Which part of your week needs attention?'],['Finding new leads','Converting showings'].map(focus=>button(focus,()=>this.dialog(person.name,['Which action will you take next?'],['Call past clients','Review the active deal'].map(plan=>button(plan,()=>{c.state.ledger.push({kind:'broker-checkin',week,focus,plan,amount:0,day:c.state.minute,label:'Weekly broker check-in'});g.changed('Weekly plan · '+plan);this.close();}))))));
    }

    storyPerson(person){
      const g=this.game,c=g.career,actions=[];
      c.meetPerson(person);
      if(person.id==='mail-jamie' && !c.state.ledger.some(l=>l.kind==='mail-letter' && l.date===c.day.index))actions.push(button('Open today’s letter',()=>this.readMail(person)));
      if(person.id==='office-neighbor')actions.push(button('What’s new on the block?',()=>this.dialog(person.name,[c.totalClosed?c.totalClosed+' households already. Your SOLD signs keep turning up all over town.':'First week? I remember when this was a quiet stretch of Pokegama.'],[button('Back to the sidewalk',()=>this.close())])));
      if(person.id==='leader-alex' && !c.state.ledger.some(l=>l.kind==='rival-handshake'))actions.push(button('Shake hands and accept the partnership',()=>{c.state.ledger.push({kind:'rival-handshake',label:'Partnership handshake',amount:0,day:c.state.minute},{kind:'rival-apology',friendly:true,label:'Joint listing invitation',amount:0,day:c.state.minute});person.waveUntil=g.seconds+2;g.changed('Alex offers a shared file on your next eligible lead.');this.close();}));
      if(person.id==='mayor-morgan' && !c.state.ledger.some(l=>l.kind==='city-key'))actions.push(button('Receive the key to the city',()=>{c.state.ledger.push({kind:'city-key',label:'Key to the city · ten closings',amount:0,day:c.state.minute});g.world.civicScene={end:g.seconds+12,host:person,player:{...g.player}};g.world.fileMotion={start:g.seconds,from:person,to:g.player,keys:true};g.changed('Morgan presents the civic key.');this.close();}));
      if(person.id==='community-ren')actions.push(button('Attend the town event',()=>this.townEvent(person)));
      if(person.id==='reporter-jo'){
        const deal=c.state.ledger.findLast(l=>l.kind==='moving-day' && l.price>=500000 && !l.interviewed);
        if(deal)actions.push(button('Interview about '+deal.client,()=>this.dialog(person.name,['What made the deal work?'],['Inspection evidence','Patient negotiations'].map(reason=>button(reason,()=>this.dialog(person.name,['What should other buyers take away?'],['Check the comps','Keep the contingency'].map(lesson=>button(lesson,()=>{deal.interviewed=true;c.state.ledger.push({kind:'press-clipping',label:'A conversation about '+deal.client,body:reason+'. '+lesson+'.',amount:0,day:c.state.minute});g.changed('Interview printed.');this.close();}))))))));
      }
      if(person.id==='office-broker' && c.record.trust<40)actions.push(button('Discuss the broker’s concern',()=>this.dialog(person.name,['Your client’s trust is '+c.record.trust+'. Let’s agree on a way back.'],[button('Review the recovery plan',()=>this.brokerRecovery())])));
      if(person.id==='office-broker' && c.file.id==='ramble' && c.record.stage==='lead' && !c.totalClosed)actions.push(button('Accept Mara’s first file',()=>this.acceptFile()));
      if(person.id==='office-broker')actions.push(button('Weekly broker check-in',()=>this.brokerCheckIn(person)));
      const traineeFile=c.state.ledger.findLast(l=>l.kind==='trainee-file' && !l.finished);
      if(person.id==='trainee-kim' && traineeFile?.mistake && !traineeFile.corrected)actions.push(button('Review the missing disclosure',()=>this.dialog(person.name,['Can I rely on the seller’s verbal answer?'],[button('Request and file the signed form',()=>{traineeFile.corrected=true;c.addTime(5);g.changed('Kim obtained the signed disclosure.');this.storyPerson(person);}),button('Talk through why a verbal answer is insufficient',()=>{g.changed('The file still needs the signed record.');this.storyPerson(person);})])));
      if(person.id==='trainee-kim' && c.rankIndex>=3){
        const assignment=c.state.ledger.findLast(l=>l.kind==='trainee-file' && !l.finished);
        if(!assignment)actions.push(button('Assign Kim a mentored deal',()=>{c.state.ledger.push({kind:'trainee-file',label:'Kim’s mentored buyer',step:0,price:225000,amount:0,day:c.state.minute});g.changed('Kim accepted the file.');this.storyPerson(person);}));
        else actions.push(button(['Review Kim’s intake','Debrief the showing','Review Kim’s offer','Close Kim’s file'][assignment.step],()=>{if(assignment.finished)return;if(assignment.step===2 && !assignment.corrected){assignment.mistake=true;g.changed('Kim missed the seller’s disclosure. Review it together before the offer.');this.storyPerson(person);return;}assignment.step++;c.addTime(10);if(assignment.step===4){assignment.finished=true;const fee=Math.round(assignment.price*.024*.70*.10);c.state.cash+=fee;c.state.ledger.push({kind:'trainee-override',label:'10% of Kim’s agent commission',amount:fee,day:c.state.minute});}g.changed(assignment.finished?'Kim closed the mentored file.':'Kim has the next assignment.');this.storyPerson(person);}));
      }
      if(person.id==='trainee-kim' && !c.state.ledger.some(l=>l.kind==='junior-advice' && l.date===c.day.index))actions.push(button('Coach Kim on the first file',()=>this.dialog(person.name,['What comes before a showing?'],['Check approval and the buyer’s needs','Start with the largest listing'].map((answer,i)=>button(answer,()=>{c.state.ledger.push({kind:'junior-advice',date:c.day.index,brokerTrust:i?0:2,amount:0,day:c.state.minute,label:answer});g.changed(i?'Kim asks to revisit the file.':'Kim has a plan · +2 broker trust');this.close();})))));
      if(person.id==='ortiz-child'){
        for(const [key,question,answer] of [['lane','Can we get here in winter?','The shared lane has a maintenance agreement.'],['well','Where does the water come from?','The cabin uses a private well.']])if(!c.record.familyAnswers?.includes(key))actions.push(button(question,()=>this.dialog('Alexis Ortiz',[question],[button(answer,()=>{if(!c.record.familyAnswers?.includes(key)){(c.record.familyAnswers||=[]).push(key);c.trust(1,'Answered the family’s cabin question.');g.changed();}this.close();}),button('Let’s check before I answer',()=>this.close())])));
      }
      if(person.id==='mentor-brad')actions.push(button('Ask about '+c.file.client,()=>{
        const visits=c.state.ledger.filter(l=>l.kind==='brad-visit' && l.date===c.day.index);if(visits.length>=4){this.notice('Brad has used all four visits today.');return;}
        c.state.ledger.push({kind:'brad-visit',date:c.day.index,amount:0,day:c.state.minute,label:'Brad’s coaching visit'});g.save();const lead=c.file,stage=c.record.stage;this.dialog('Brad · '+lead.client,[stage==='offer'||stage==='counter'?'Try '+money(c.mentorPrice())+' with no requested costs. Compare that net with the active counter.':stage==='tour'?'Walk '+(lead.notes.find(n=>!c.record.notes.includes(n[0]))?.[1]||'the front walk')+' and document what you find.':lead.guidance],[button('Back to work',()=>this.close())],person.id);}));
      this.dialog(person.name,[person.title,person.line],actions.concat(button('Back to work',()=>this.close())),person.id);
    }

    neighbor(person){
      const site=person.lot;
      if(site.id==='range'){this.dialog(person.name,['I owned this place when the mine was running three shifts. We added the back room in 1978. Look for the old threshold where the joists change.'],[button('Record house history',()=>{const g=this.game;if(g.career.file.id==='range'){g.career.record.ownerStory=true;g.changed('Ellis’s account is in the file.');}this.close();}),button('Ask about the neighborhood',()=>this.neighborQuestion(person))]);return;}
      this.dialog(person.name+' · neighbor',['I live near '+site.road.segment.name+'. What would you like to know?'],[button('Ask about the block',()=>{const g=this.game,c=g.career,message=site.road.segment.width>=9?'Traffic gets louder near '+site.road.segment.name+' at the end of the workday.':site.type==='cabin'?'Check the shared access lane after the snowplow goes through.':'Watch where meltwater runs from the curb by the entrance.';
          if(c.file.id===site.id && !c.record.neighborTip){c.record.neighborTip=message;g.changed('Neighbor tip saved.');}
          this.dialog(person.name,[message],[button('Back to the street',()=>this.close())]);}),button('Hear the neighbor’s question',()=>this.neighborQuestion(person)),button('Back to the street',()=>this.close())]);
    }

    neighborQuestion(person){
      const c=this.game.career;
      this.dialog(person.name,['I saw your client looking around. How much can they spend?'],[button('Keep their budget private',()=>this.neighborReply(person,true)),button('Give the neighborhood a number',()=>this.neighborReply(person,false))]);
    }
    neighborReply(person,privateAnswer){
      const g=this.game,c=g.career;
      if(!privateAnswer && c.file.id===person.lot.id && !c.record.budgetGossip && !['closed','lost','lead','upcoming'].includes(c.record.stage)){c.record.budgetGossip=true;c.trust(-3,'The neighbor repeated your client’s private budget.');g.changed();}
      this.dialog(person.name,[privateAnswer?'Fair enough. Give them my welcome.':'That number will get around the block.'],[button('Back to the street',()=>this.close())]);
    }
    talkToVisitor(person) {
      const c=this.game.career;c.meetPerson(person);
      const next=c.file.notes.find(note=>!c.record.notes.includes(note[0]));
      const introduction=c.file.id==='ramble' && !c.file.gen?'Emily told me you walked a basement with her in muddy boots. I wanted someone who would look under the nice paint.':null;
      const line=c.record.stage==='tour' && next?'We’ve logged '+c.record.notes.length+' of '+c.file.notes.length+'. Let’s check '+next[1].toLowerCase()+'.':c.record.stage==='offer'?'We have the walkthrough notes. Let’s compare the sales and talk price.':
        c.record.stage==='inspection' && c.record.inspectionWalk?'The estimate is ready. Let’s review the repair terms.':person.greeting;
      this.dialog(person.name,[line,...(introduction?[introduction]:[])],[
        button('Back to the property',() => this.close(),true),
        ...[['What matters to you?',c.clientPriority()],['What have we recorded?',c.record.notes.length+' observations are on file.'],['Where are we headed?',c.goal?.title||c.file.guidance]].map(([q,a])=>button(q,()=>this.dialog(person.name,[a],[button('Back to conversation',()=>this.talkToVisitor(person))],person.id))),
        ...(person.id==='inspector'?[button('Check in with Riley',()=>{const day=c.day.index;if(!c.state.ledger.some(l=>l.kind==='riley-chat' && l.date===day))c.state.ledger.push({kind:'riley-chat',person:'inspector',rapport:1,date:day,label:'Riley check-in',amount:0,day:c.state.minute});this.game.changed(c.relationship('inspector')+' · Riley Morgan');this.close();}),button('How did you become an inspector?',()=>this.dialog('Riley Morgan',['I started helping my uncle repair miners’ cottages. A patch of fresh paint once hid a soaked rim joist. That house is why I follow water back to the source.'],[button('Back to Riley',()=>this.talkToVisitor(person))],person.id))]:[]),
        ...(c.record.stage==='tour'?[button(person.leading?'I’ll lead again':'Lead me to the next observation',()=>this.clientLead(person)),button(person.waitHere?'Follow me again':'Wait here, please',()=>{person.waitHere=!person.waitHere;person.station=null;person.route=[];this.close();this.notice(person.waitHere?person.name+' will wait here.':person.name+' is following again.');})]:[]),
        button('Replay voice',() => this.game.sound.say(line,person.id)),
      ]);
      this.game.world.dialogSpeaker=person.id;
      this.game.sound.say(line,person.id);
    }

    actions(actions) {
      return '<div class="actions">'+actions.map((action,i) =>
        '<button type="button" ' + (action.primary ? 'class="primary" ' : '') + 'data-dialog="'+i+'">'+escape(action.label)+'</button>'
      ).join('')+'</div>';
    }

    listen(actions) {
      this.content.querySelectorAll('[data-dialog]').forEach((item) => {
        item.onclick = () => {const a=actions[Number(item.dataset.dialog)];if(!a)return;this.game.logAction(a.label);a.handler();};
      });
    }

    dialog(title, copies, actions = [], speaker) {
      if (speaker && this.game.sound.enabled) {
        actions = [...actions,button('Replay voice',()=>{
          this.game.sound.speak(speaker);
          const caption=this.content.querySelector('.voice-transcript');if(caption)caption.open=true;
        })];
      }
      this.show(title,'dialog','<div class="dialog-copy">' + copies.map((copy) => '<p>'+escape(copy)+'</p>').join('') +
        '</div>'+(speaker?'<details class="voice-transcript"><summary>Voice caption and transcript</summary><p>'+escape(ND.voiceCaption(speaker))+'</p><p>'+copies.map(escape).join(' ')+'</p></details>':'')+this.actions(actions));
      this.game.world.dialogSpeaker=speaker||null;
      this.window.classList.toggle('speaking',Boolean(speaker));
      if(speaker){this.game.world.spoken={id:speaker,start:this.game.seconds};}
      if(speaker && ND.portraits[speaker]){
        const img=document.createElement('img');img.className='speaker-portrait';img.alt='';img.src=ND.portraits[speaker];
        this.content.querySelector('.dialog-copy').prepend(img);
      }
      this.listen(actions);
      if (speaker) this.game.sound.speak(speaker);
    }

    row(key, title, subtitle, tag = '') {
      return '<button class="row" type="button" data-row="'+escape(key)+'"><span class="row-text"><strong>'+
        escape(title)+'</strong><small>'+escape(subtitle)+'</small></span>' +
        (tag ? '<span class="tag">'+escape(tag)+'</span>' : '')+'</button>';
    }

    rows(handler) {
      this.content.querySelectorAll('[data-row]').forEach((row) => {
        row.onclick = () => handler(row.dataset.row);
      });
    }

    choose() {
      const game = this.game;
      this.show('Choose your agent','cast','<p>Switch freely. The selected agent’s perk applies to future actions. Prior deals and one-time expenses stay on this career.</p>'+
        '<div class="rows">'+ND.roster.map((person) => this.row(person.id,person.name,
          person.title+' · '+person.perk.name+'. '+person.perk.description,
          person.id===(game.career?.state.agent||game.choice)?'Selected':'')).join('')+'</div>');
      const current=game.career?.state.agent||game.choice;
      const preview=document.createElement('img');preview.className='cast-preview';preview.alt=ND.agents[current]?.name||'Selected agent';preview.src=ND.portraits[current]||'';
      this.content.prepend(preview);
      for(const row of this.content.querySelectorAll('[data-row]')){
        const id=row.dataset.row,portrait=document.createElement('img');portrait.src=ND.portraits[id];portrait.alt='';portrait.className='headshot';row.prepend(portrait);
        row.setAttribute('aria-pressed',String(id===current));
        const inspect=()=>{preview.src=portrait.src;preview.alt=ND.agents[id].name;};
        row.addEventListener('focus',inspect);row.addEventListener('pointerenter',inspect);
      }
      this.rows((id) => {
        game.chooseAgent(id);
        this.close();
        game.sound.speak(id);
      });
    }

    newCareer() {
      const game = this.game;
      if (!game.saved && !game.started) {
        game.start(false);
        return;
      }
      const actions = [button('Start new career',() => { this.close(false); game.start(false); },true),
        button('Keep current career',() => this.close())];
      this.dialog('Start a new career', ['Starting over replaces the North Desk save in this browser.'],actions);
    }

    firstDayFilm(i=0){
      clearTimeout(this.filmTimer);
      const frames=[['office','desk','Accept Mara’s file at the office desk.'],['office','cockpit','Book a showing on the phone and follow the road to the property.'],['range','front','Start at the front door. Walk to each observation and record what you see.'],['office','closing','Compare the offer, attend the inspection and hand over the keys.']];
      const [site,key,line]=frames[i],pic=ND.listingPhotos[site].find(img=>img.id===key)||ND.listingPhotos[site][0];
      const actions=[button('Close walkthrough',()=>this.close()),button(i===frames.length-1?'Replay':'Next',()=>this.firstDayFilm((i+1)%frames.length),true)];
      this.show('How to play','how-to','<figure class="how-to-film"><img src="'+pic.src+'" alt="'+escape(pic.name)+'"><figcaption>'+escape(line)+'</figcaption></figure>'+this.actions(actions));this.listen(actions);
      if(i<frames.length-1 && !this.game.comfort.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches)this.filmTimer=setTimeout(()=>{if(this.panel==='how-to')this.firstDayFilm(i+1);},4500);
    }

    tutorial(step = 0) {
      const [title,copies] = tutorial[step];
      const finish = () => this.close();
      if(step===0 && this.game.started)this.game.brokerGuide=true;
      const actions = step===tutorial.length-1 ?
        [button('Start workday',finish,true),button('Skip tutorial',()=>{this.game.brokerGuide=false;finish();})] :
        [button('Next',() => this.tutorial(step+1),true),button('Skip tutorial',()=>{this.game.brokerGuide=false;finish();})];
      if(!this.game.practice && !this.game.challenge && !this.game.officeSession)actions.push(button('Practice a walkthrough',()=>this.game.startPractice()));
      if(!this.game.practice && !this.game.challenge && !this.game.officeSession)actions.push(button('Practice a negotiation',()=>this.game.practiceOffer()));
      if (step>0) actions.push(button('Back',() => this.tutorial(step-1)));
      this.dialog(title,step===0?[...copies,'The opening cash covers expenses. You earn commission when a deal closes, and high client trust adds a bonus. Time on the clock does not generate pay.']:copies,actions);
    }

    phone(tab = 'inbox') {
      byId('open-phone').classList.remove('unread-message');
      const g = this.game;
      if (g.driving && Math.abs(g.car.speed) > 1.9) {
        this.notice('Pull over to use your phone.');
        return;
      }
      const career = g.career, state=career.state;
      const tabs = [['inbox','Inbox'],['deal','Deal'],['team','Team'],['ledger','Ledger']];
      const nav = '<nav class="tabs" aria-label="Phone">'+tabs.map(([id,label]) => '<button type="button" data-tab="'+id+
        '" aria-current="'+(id===tab)+'">'+label+'</button>').join('')+'</nav>';
      let html = '';
      let actions = [];
      switch (tab) {
        case 'inbox':
          html = '<div class="day-brief"><strong>Now · '+escape(career.weather(g.nearLake(g.player)).label)+'</strong><p>'+escape(ND.marketSeason(career.day.index))+' market · Today’s forecast and office bulletin</p><strong>'+escape(career.event.title)+'</strong><p>'+escape(career.event.detail)+'</p></div>'+
            (career.day.index%4===2 && !state.ledger.some(l=>l.kind==='phone-repair' && l.date===career.day.index)?'<p>Duplicate reminder alert · Parker can repair the notification queue.</p>':'')+'<p class="detail">Road coins · '+career.roadWallet+'</p><p class="detail">'+[8,13,18].map((hour,i)=>['Morning','Afternoon','Evening'][i]+' · '+escape(career.weather(g.nearLake(g.player),Math.floor(career.state.minute/1440)*1440+hour*60).label)).join(' / ')+'</p>'+this.agenda()+
            '<label>Status <select id="inbox-filter">'+['All','Open','Booked','Closed'].map(v=>'<option '+(v===this.inboxFilter?'selected':'')+'>'+v+'</option>').join('')+'</select></label> '+
            '<label>Sort <select id="inbox-sort">'+['Office order','Next appointment','Client name'].map(v=>'<option '+(v===this.inboxSort?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
            '<div class="rows">'+ND.files.filter(f=>{
              if(career.assignedFile && f.id!==career.assignedFile)return false;
              const s=career.state.files[f.id].stage;
              if(s==='upcoming')return false;
              return !this.inboxFilter || this.inboxFilter==='All' || (this.inboxFilter==='Closed'?s==='closed':this.inboxFilter==='Booked'?s==='booked':!['closed','lost'].includes(s));
            }).sort((a,b)=>{
              const ap=f=>{const r=career.state.files[f.id];return ({booked:r.showAt,inspection:r.inspectAt,sign:r.closeAt})[r.stage]??Infinity;};
              return this.inboxSort==='Client name'?a.client.localeCompare(b.client):this.inboxSort==='Next appointment'?ap(a)-ap(b):0;
            }).map((f) => {
            const site = g.world.features[f.id];
            const r = career.state.files[f.id];
            const showing = career.showing(f);
            const stage = showing?.state==='attended'?'Checked in':showing?.state==='missed' ? 'Missed · Rebook' : showing?.state==='late' ? 'Showing late' :
              showing?.state==='covered' ? career.role(r.coveredBy)+' covering' :
              r.stage==='lead' && r.arcadeApproval ? 'Pre-approved' : status[r.stage];
            return this.row(f.id,site.name,(f.side==='seller'?'Seller · ':'Buyer · ')+f.client+(r.quality?' · '+r.quality+'/5 stars':'')+' · Referred by '+career.role(f.staff)+' · '+site.town,stage);
          }).join('')+'</div>';
          for(const [i,staff] of ND.roster.entries())if((career.day.index%365)===(i*17+3)%365 && !state.ledger.some(l=>l.kind==='staff-birthday' && l.person===staff.id && l.date===career.day.index)){
            html+='<div class="day-brief">'+escape(staff.name)+'’s birthday <button data-dialog="'+actions.length+'">Send a birthday card</button></div>';
            actions.push(button('Send birthday card',()=>{state.ledger.push({kind:'staff-birthday',person:staff.id,rapport:2,date:career.day.index,label:'Birthday card to '+staff.name,amount:0,day:state.minute});g.changed('Birthday card sent.');this.phone('inbox');}));
          }
          for(const move of state.ledger.filter(l=>l.kind==='moving-day' && state.minute>=l.day+365*1440)){
            if(!move.anniversarySent){
              html+='<button type="button" data-dialog="'+actions.length+'">Send a home anniversary card to '+escape(move.client)+'</button>';
              actions.push(button('Send anniversary card',()=>{if(move.anniversarySent)return;move.anniversarySent=true;
                if(ND.rng(career.state.seed^Math.floor(move.day)^move.price)()<.5)state.ledger.push({kind:'client-referral',source:move.site,from:move.client,label:'Home anniversary referral',amount:0,day:state.minute});
                g.changed('Home anniversary card sent to '+move.client+'.');this.phone('inbox');}));
            }
            html+='<article class="day-brief"><strong>One year later · '+escape(move.client)+'</strong><p>'+escape(move.trust>=75?'“A year in, this place still feels like home.”':'“We settled in. I wish we had talked through some of those repairs.”')+'</p></article>';
          }
          for(const move of state.ledger.filter(l=>l.kind==='moving-day' && !l.visited && l.at<=state.minute)){
            html+='<div class="day-brief"><strong>Moving day · '+escape(move.client)+'</strong><button type="button" data-dialog="'+actions.length+'">Check in after the move</button></div>';
            actions.push(button('Check in after the move',()=>{
              if(move.visited)return;
              const lot=g.world.features[move.site];if(Math.hypot(g.player.x-lot.threshold.x,g.player.z-lot.threshold.z)>18){g.setGPS(move.site,true);this.notice('Meet the moving van at the property and open the moving-day message.');return;}
              move.visited=true;career.addTime(10);
              const place=ND.toWorld(lot,2,-lot.d/2-2);g.world.movingScene={...place,site:lot,id:move.site,name:move.client,until:g.seconds+15};
              if(move.trust>=85)state.ledger.push({kind:'client-referral',label:'Moving day referral',from:move.client,source:move.site,day:state.minute,amount:0});
              g.changed(move.trust>=85?'Moving-day check-in earned a referral.':'Your client appreciated the check-in.');this.phone('inbox');
            }));
          }
          for(const post of state.ledger.filter(l=>['office-post','social-post'].includes(l.kind)).slice(-4).reverse()){
            const photo=state.ledger.find(l=>l.kind==='scenic-photo' && l.item===post.item);
            html+='<figure class="listing-cover"><figcaption>Office feed · '+escape(post.label)+'</figcaption>'+(photo?.photo?.startsWith('data:image/jpeg;base64,')?'<img alt="Closing portrait" src="'+escape(photo.photo)+'">':'')+'</figure>';
          }
          for(const line of state.ledger.filter(l=>l.kind==='promotion').slice(-3).reverse())html+='<p class="day-brief"><strong>From your broker · '+escape(line.label)+'</strong><br>'+escape(line.unlock)+'</p>';
          if(career.day.index%7===5 && !career.day.sideShift)actions.push(button('Work the rest of Saturday · $100 · return Sunday',()=>{
            if(career.weekendShift())g.changed('Saturday open house complete · $100 earned.');this.phone('inbox');
          }));
          const sprint=career.salesSprint();
          if(sprint.ongoing){
            html+='<p class="day-brief"><strong>Sales sprint · Day '+(career.day.index-sprint.start+1)+' of 3</strong><br>North Desk '+sprint.home+' · Split Pine '+sprint.away+'</p>';
            actions.push(button('Open sales sprint board',()=>this.rivalBoard()));
          }
          if(career.fundraiserDay)actions.push(button('Northland community fundraiser',()=>this.fundraiser()));
          if(career.totalClosed>=10 && !state.ledger.some(l=>l.kind==='tv-spot'))actions.push(button('Film 30-second office TV spot',()=>this.filmSpot()));
          const poll=career.tvPoll;
          if(poll){
            html+='<p class="day-brief"><strong>Local TV poll · '+(poll.closed?'Final':'Voting open')+'</strong><br>North Desk '+poll.home+' · Split Pine '+poll.away+'</p>';
            if(!poll.closed && !poll.spot.poll.vote)for(const [id,name] of [['home','North Desk'],['away','Split Pine']])actions.push(button('Vote for '+name,()=>{if(!poll.spot.poll.vote)poll.spot.poll.vote=id;g.changed('Your vote was counted.');this.phone('inbox');}));
          }
          if(career.day.index%7===0)actions.push(button('Monday team briefing',()=>this.mondayBrief()));
          const quarter=career.quarterChallenge();
          html+='<p class="day-brief">Broker challenge · Quarter '+(quarter.quarter+1)+'<br>'+money(quarter.volume)+' of '+money(quarter.target)+' sold. '+(quarter.end-career.day.index)+' days remain.</p>';
          const apology=state.ledger.find(l=>l.kind==='rival-apology' && !l.heard);
          if(apology)actions.push(button('Answer Alex Reed',()=>this.rivalApology(apology)));
          const showcase=state.ledger.find(l=>l.kind==='big-listing' && !l.result);
          if(showcase)actions.push(button('Pitch for the Northland showcase listing',()=>this.showcasePitch(showcase)));
          const radio=state.ledger.find(l=>l.kind==='radio-invite' && l.answers.length<3);
          if(radio)actions.push(button('Join local radio interview',()=>this.radioShow(radio)));
          if(career.slowWeek)html+='<p class="day-brief">Slow market week · New property files resume Monday. Existing contracts remain active. Your rainy-day balance is '+money(career.fundBalance('rainy-day'))+'.</p>';
          const week=Math.floor(career.day.index/7);
          const weeklyClosed=state.ledger.filter(l=>l.kind==='moving-day' && Math.floor(l.day/10080)===week).length;
          html+='<p class="day-brief"><strong>'+(career.day.index%7===0?'Monday goal':'Weekly goal')+'</strong><br>Close one deal · '+Math.min(1,weeklyClosed)+'/1 · $200. Collect in the Ledger or at day-end.</p>';
          html+='<details open><summary>Today’s three goals · '+career.goalStreak+' day streak</summary><ul>'+career.dailyGoals().map(goal=>'<li>'+escape(goal.label)+' · '+goal.count+'/'+goal.target+'</li>').join('')+'</ul></details>';
          html+=this.experienceBar();
          const nextBuy=career.officeShop.find(item=>!career.owns(item.id));if(nextBuy)html+='<p class="day-brief">Office goal · '+escape(nextBuy.name)+' · '+money(nextBuy.price)+' · Open Ledger to shop.</p>';
          html+='<p class="detail">Split Pine competes for appointments. Watch the regional board. A seller can walk after three unsuccessful rounds.</p>';
          html+=state.ledger.filter(l=>l.kind==='client-referral' && !l.matched).map(l=>'<p class="day-brief">New referral from '+escape(l.from)+' · Waiting for a different listing to open.</p>').join('');
          break;
        case 'deal': {
          const deal = this.deal();
          html = deal.html+this.trustHistory(career.file.client);
          actions = [...deal.actions,button('Trust breakdown',()=>this.trustLedger())];
          if(['booked','inspection'].includes(career.record.stage)){
            const label='Drive to '+(career.record.stage==='booked'?'showing':'inspection');
            html+='<button type="button" data-dialog="'+actions.length+'">'+label+'</button>';
            actions.push(button(label,()=>g.driveTo(career.file.id)));
          }
          break;
        }
        case 'team':
          actions.push(button('Collections',()=>{const rows=state.ledger,unique=(kind,key)=>new Set(rows.filter(l=>l.kind===kind).map(l=>l[key])).size;this.dialog('Collections',[career.roadWallet+' road coins',unique('fish-catch','fish')+'/10 fish species',unique('bird','species')+'/15 bird species',unique('scenic-photo','item')+' photographs',unique('plush','toy')+'/10 plush toys',new Set(rows.filter(l=>l.badge).map(l=>l.badge)).size+' badges'],[button('Open photo scrapbook',()=>this.scrapbook()),button('Back to Team',()=>this.phone('team'))]);}));
          actions.push(button('Compose a photo post',()=>this.composePost()));
          actions.push(button('Record a 30-second video tour',()=>this.videoTour()));
          actions.push(button('Listing photo shoot',()=>this.listingShoot()));
          if(career.day.index%7===4)actions.push(button('Friday team bowling · map',()=>g.setGPS('range-lanes',true)));
          actions.push(button('Monthly treasure clue',()=>this.dialog('Search the Northland',[['At the Rapids where the office opens.','Follow Howard Street to the Range city.','Seek the port beneath the lift bridge.','Look in the Queen City of the North.'][Math.floor(career.day.index/30)%4]],Object.values(g.arcade.stops).filter(p=>p.activity==='stash').map(p=>button('Search '+p.town,()=>g.setGPS(p.id,true))))));
          actions.push(button('Photo scrapbook',()=>this.scrapbook()));
          actions.push(button('Biggest fish',()=>{const catches=state.ledger.filter(l=>l.kind==='fish-catch').sort((a,b)=>b.length-a.length);this.dialog('Pokegama catch board',catches.length?catches.slice(0,10).map(l=>l.fish+' · '+l.length+' in · '+money(l.amount)):['No catch recorded. Visit the Pokegama landing.'],[button('Back to Team',()=>this.phone('team'))]);}));
          actions.push(button('Northland field activities',()=>this.fieldGuide()));
          if(state.ledger.some(l=>l.kind==='family-drawing'))actions.push(button('Open the drawing from home',()=>this.dialog('A drawing from home',['Your child drew the office with a green roof, two enormous windows and a smiling agent by the door.'],[button('Back to Team',()=>this.phone('team'))])));
          if(career.totalClosed && !state.ledger.some(l=>l.kind==='home-toast' && l.milestone===career.totalClosed))actions.push(button('Celebrate at home with your partner',()=>this.homeToast()));
          const familyMilestone=career.totalClosed;
          if(!state.ledger.some(l=>l.kind==='family-call' && l.milestone===familyMilestone))actions.push(button('Return the family call',()=>this.familyCall(familyMilestone)));
          if(!state.ledger.some(l=>l.kind==='rival-coffee' && l.month===Math.floor(career.day.index/30)))actions.push(button('Coffee invitation from Alex',()=>{this.dialog('Alex Reed',['Coffee before the phones start ringing? We can talk trails or keep it strictly business.'],['Trade weekend stories','Compare listing notes'].map((choice,i)=>button(choice,()=>{state.ledger.push({kind:'rival-coffee',person:'split-alex',month:Math.floor(career.day.index/30),rapport:i?1:2,label:choice,amount:0,day:state.minute});g.changed('Coffee with Alex recorded.');this.phone('team');})));}));
          if(career.day.index>=89 && !state.ledger.some(l=>l.kind==='staff-party' && l.quarter===Math.floor((career.day.index+1)/90)))actions.push(button('Attend the quarterly staff party',()=>{if(g.world.interiorAt(g.player.x,g.player.z)!==g.world.features.office){this.notice('Meet the team at the Grand Rapids office.');return;}state.ledger.push({kind:'staff-party',quarter:Math.floor((career.day.index+1)/90),label:'Quarterly staff party',morale:8,day:state.minute,amount:0});g.changed('The team celebrates its quarter · +8 morale');this.dialog('Quarterly staff party',['The office gathers around the conference table to trade stories about the quarter.'],[button('Join the conversation',()=>this.phone('team'))]);}));
          actions.push(button('People you’ve met',()=>this.characterBook()));
          html = '<div class="rows">'+g.world.people.filter((p) => p.id !== career.state.agent)
            .map((p) => this.row(p.id,p.name,p.title,p.town)).join('')+'</div>';
          if(Math.floor(career.day.index/30)%12===11 && career.sphere.length)actions.push(button('Send holiday cards to all past clients · $50',()=>{g.changed(career.sendHolidayCards()?'December cards mailed. Your reputation gains three points next year.':'Cards already sent or insufficient funds.');this.phone('team');}));
          for(const person of career.sphere.filter(l=>l.cardYear!==Math.floor(career.day.index/360)))actions.push(button('Birthday card to '+person.client+' · $5',()=>{
            const sent=career.sendBirthdayCard(person.client);g.changed(sent?'Card sent to '+person.client+'.':'You need $5 for a card.');
            if(!sent){this.phone('team');return;}
            const lot=g.world.features[person.site];
            if(!lot){this.phone('team');return;}
            g.world.movingScene={id:person.site,site:lot,name:person.client,until:g.seconds+9,...ND.toWorld(lot,2,-lot.d/2-2)};
            const photos=state.ledger.filter(l=>l.kind==='scenic-photo' && l.label.includes(person.client) && l.photo?.startsWith('data:image/jpeg;base64,'));
            const photo=photos.at(-1)?.photo||ND.listingPhotos[person.site]?.[0]?.src;
            const back=[button('Back to Team',()=>this.phone('team'))];
            this.show('A birthday note from '+person.client,'dialog','<figure class="listing-cover"><img src="'+escape(photo)+'" alt="'+escape(person.client+'’s homecoming')+'"><figcaption>“Your card made my day. I still remember getting the keys!”</figcaption></figure>'+this.actions(back));this.listen(back);
          }));
          for(const person of career.sphere.filter(l=>l.lastCallWeek!==Math.floor(career.day.index/7)))actions.push(button('Check in with '+person.client+' · 10 min · '+Math.round(ND.clamp((person.trust||50)/125-.15,.1,.65)*100)+'% referral',()=>{
            const referred=career.pastClientCall(person.client);g.changed(referred?person.client+' introduced a friend.':'Client check-in logged.');this.phone('team');
          }));
          actions.push(button('Buy team lunch · $100 · +6 morale',()=>this.teamLunch()));
          html+='<p>Team morale · '+career.teamMorale+'/100 · 75+ earns 5% extra positive client trust <progress aria-label="Team morale" max="100" value="'+career.teamMorale+'"></progress></p>';
          html+='<details><summary>Past clients · '+career.sphere.length+'</summary>'+career.sphere.map(l=>'<p>'+escape(l.client)+' · '+l.trust+'/100 closing trust</p>').join('')+'</details>';
          break;
        case 'ledger': {
          actions.push(button('Custom listing data',()=>this.customListings()));
          actions.push(button('Share career score',async()=>{const card=this.careerCard();try{await navigator.clipboard.writeText(card);this.notice('Career score copied.');}catch{this.dialog('Copy career score',[card],[button('Back to Ledger',()=>this.phone('ledger'))]);}}));
          actions.push(button('Weekly reports',()=>this.weeklyReports()));
          actions.push(button('Today’s recap',()=>{const net=state.ledger.filter(l=>!['opening','travel-time'].includes(l.kind) && Math.floor(l.day/1440)===career.day.index).reduce((n,l)=>n+(l.amount||0),0);this.dailyReport({...career.day,worked:true,net},false);}));
          actions.push(button('Search past transactions',()=>this.searchLedger()));
          if(g.cloud.account && !g.challenge)actions.push(button('Co-op office ledger · player activity',()=>this.officeBoard()));
          const state = career.state;
          const currentAgent=ND.agents[state.agent];
          if(career.day.index%30===5)actions.push(button('Community gala',()=>this.dialog('Northland community gala',['Local volunteers are gathering at the office. A $500 contribution earns three reputation points, up to twelve total. The volunteers also send a referral next month.'],[button('Donate $500',()=>{const paid=career.donateAtGala();g.changed(paid?'The volunteers thank you for supporting the community.':'Each monthly gala accepts one donation of $500.');this.phone('ledger');}),button('Return to Ledger',()=>this.phone('ledger'))])));
          const opening = state.ledger.find((line)=>line.kind==='opening');
          const record = state.ledger.filter(line=>!['visited-floor','travel-time'].includes(line.kind)).reverse().map((line) => '<div class="row"><span class="row-text"><strong>'+
            escape(line.label)+'</strong><small>'+time(line.day,true)+'</small></span><span>'+
            (line.amount < 0 ? '−'+money(-line.amount) : '+'+money(line.amount))+'</span></div>').join('');
          const tier=career.rankIndex, rank=ND.careerRanks[tier], next=ND.careerRanks[tier+1];
          const unlocked=ND.careerRanks.slice(1,tier+1);
          html='<section class="day-brief" aria-label="Career progression"><strong>Career · '+escape(rank.title)+'</strong>'+
            (next?'<p>Next · '+escape(next.title)+' at '+next.closings+' closings and '+money(next.volume)+' sold.</p><p>'+
              escape(next.unlock)+'</p>':'<p>Broker · All office upgrades earned.</p>')+
            (unlocked.length?'<p>Office upgrades</p><ul>'+unlocked.map(r=>'<li>'+escape(r.unlock)+'</li>').join('')+'</ul>':'')+'</section>';
          html+=this.experienceBar();
          html+='<details><summary>Career rank ladder</summary><ol>'+ND.careerRanks.map((row,i)=>'<li>'+escape(row.title)+(i===tier?' · Your rank':i<tier?' · Earned':' · Locked')+'<p>'+row.closings+' closings · '+money(row.volume)+' sold<br>'+escape(row.unlock)+'</p></li>').join('')+'</ol></details>';
          html+='<p><strong>'+escape(currentAgent.name+' · '+currentAgent.perk.name)+'</strong><br>'+escape(currentAgent.perk.description)+'</p>';
          for (const r of unlocked) if (r.town) actions.push(button('Route to '+r.town+' partner desk',()=>g.setGPS(r.town,true)));
          html+='<p>Ongoing career · Five opening properties, then new client files continue to arrive. Completed deals · '+career.totalClosed+'.</p>';
          html+='<p class="detail">Housing · '+(career.owns('starter-home')?'$650 mortgage':'$800 apartment rent')+' due on day 1 of each 30-day month.</p>';
          html+='<p>Tax reserve · '+money(career.taxReserve)+' set aside. Next quarterly payment in '+(90-career.day.index%90)+' days.</p>';
          const goal=career.savingsGoal;
          if(goal)html+='<p>'+(goal.met?'Savings goal reached · ':'Savings goal · ')+money(state.cash)+' of '+money(goal.target)+'</p><progress aria-label="Savings goal" max="'+goal.target+'" value="'+Math.max(0,state.cash)+'"></progress>';
          actions.push(button(goal?'Change savings goal':'Set a savings goal',()=>this.savingsTarget()));
          if(career.owns('fuel-pass')){
            const visits=state.ledger.filter(l=>l.kind==='delivery' && l.amount===0 && Math.floor(l.day/(1440*30))===Math.floor(career.day.index/30)).length;
            html+='<p>Delivery pass · '+visits+' deliveries included this month. '+money(Math.max(0,visits*7-30))+' saved after subscription cost.</p>';
          }
          actions.push(button('Northland paper market',()=>this.stockMarket()));
          actions.push(button('Lake vacation · 7 days · $1,000',()=>this.dialog('Take a week at the lake?',['The career clock advances seven days. Existing deadlines still apply. You return rested with one new referral.'],[button('Book the vacation',()=>{const paid=career.vacation();g.changed(paid?'Welcome back. A lake neighbor sent a referral.':'You need $1,000.');
            if(!paid){this.phone('ledger');return;}
            const image=ND.listingPhotos.cabin.find(p=>p.id==='front')||ND.listingPhotos.cabin[0];
            const back=[button('Return to the office',()=>this.phone('inbox'),true)];
            this.show('Seven days by the lake','dialog','<figure class="listing-cover"><img alt="Cabin at the end of your vacation" src="'+image.src+'"><figcaption>One last morning on the water. Your neighbor asks for a North Desk card before you head home.</figcaption></figure>'+this.actions(back));this.listen(back);}),button('Back',()=>this.phone('ledger'))])));
          actions.push(button('Take a day off',()=>this.dialog('Take the day off?',['Time advances to tomorrow. Check the planner for appointments first. Your next positive client interaction earns +1 trust.'],[button('Start rest day',()=>{career.dayOff();g.changed('Back from a rest day.');this.phone('inbox');},true),button('Back to Ledger',()=>this.phone('ledger'))])));
          html+='<p>Rest · '+(career.tired?'Tired · positive trust grows 10% slower.':'Rested')+'</p>';
          const reserve=career.fundBalance('rainy-day');
          html+='<p>Rainy-day fund · '+money(reserve)+' held for lean weeks.</p>';
          if(state.cash>=100)actions.push(button('Set aside $100 for a rainy day',()=>{career.transferFund('rainy-day',100);g.changed();this.phone('ledger');}));
          if(reserve>0)actions.push(button('Draw from reserve · '+money(Math.min(100,reserve)),()=>{career.transferFund('rainy-day',-Math.min(100,reserve));g.changed();this.phone('ledger');}));
          const invested=career.fundBalance('investment');
          html+='<p>Investment balance · '+money(invested)+' · 5% game interest each month.</p>';
          if(invested>0)actions.push(button('Withdraw investment · '+money(invested),()=>{career.transferFund('investment',-invested);g.changed();this.phone('ledger');}));
          if(state.ledger.some(l=>l.kind==='car-payoff'))html+='<p class="day-brief">Vehicle milestone · The SUV title is yours. $300 a month freed for the business.</p>';
          html+='<p>SUV financing · '+money(career.loanBalance('vehicle'))+' remaining · $300 per month until paid.</p>';
          if(state.ledger.some(l=>l.kind==='debt-free'))html+='<p class="day-brief">Debt-free badge · Original loans retired. Monthly savings $450.</p>';
          html+='<p>Licence classes loan · '+money(career.loanBalance('licence'))+' remaining · $150 monthly.</p>';
          const pending=career.pendingPayouts();
          html+='<p>Projected net worth · '+money(state.cash+career.stockMarket().reduce((v,s)=>v+s.count*s.price,0)+career.fundBalance('investment')+career.fundBalance('rainy-day')+pending.reduce((sum,p)=>sum+p.amount,0))+' including unsettled deals.</p>';
          const owed=state.ledger.filter(l=>l.kind==='commission-advance').reduce((n,l)=>n+(l.remaining||0),0);
          if(owed)html+='<p>Commission advance outstanding · '+money(owed)+' including fees.</p>';
          for(const line of state.ledger.filter(l=>l.kind==='client-referral' && !l.thanked && ND.files.some(f=>f.id===l.source)).slice(-4))actions.push(button('Thank '+line.from+' for referral · $200 · 40% second introduction',()=>{
            const sent=career.thankReferrer(line);g.changed(sent?'Referral thank-you recorded in the Ledger.':'You need $200 to send this thank-you.');this.phone('ledger');
          }));
          const advance=career.advanceQuote();
          if(advance)actions.push(button('Commission advance · '+money(advance.amount)+' · '+money(advance.fee)+' fee',()=>{
            if(career.drawAdvance())g.changed('Advance received. Principal and fee come out of the next closing.');this.phone('ledger');
          }));
          if(pending.length)html+='<h4>Pending payouts</h4>'+pending.map(p=>'<p>'+escape(p.client)+' · '+money(p.amount)+' · '+(Number.isFinite(p.date)?time(p.date,true):'Closing date pending title clearance')+'</p>').join('');
          html += '<h3>'+money(state.cash)+'</h3><p>'+career.totalClosed+' closing'+(career.totalClosed===1?'':'s')+' · '+money(state.volume||0)+' sold · '+
            state.mileage.toFixed(1)+' mi driven · '+Math.round(state.tank)+'% fuel</p>'+
            '<p class="detail">The Pemberton office started your ledger with a '+money(opening.amount)+' expense float for work on the road.</p>'+
            (record ? '<div class="rows">'+record+'</div>' : '<p class="detail">Earn your first fee by closing a transaction.</p>');
          actions.push(button('Meet Split Pine',()=>this.dialog('Split Pine Realty',ND.splitPine.map(p=>p.name+' · '+p.title+'. “'+p.line+'”'),[button('Back to Ledger',()=>this.phone('ledger'))])));
          const pizza=state.ledger.find(l=>l.kind==='sprint-result' && l.won && !l.party);
          if(pizza)actions.push(button('Join the sprint pizza party',()=>{
            pizza.party=true;g.world.meetingUntil=g.seconds+8;g.sound.applause();g.changed();
            this.dialog('North Desk pizza party',['The team sets out hot pizza and reads the winning score: '+pizza.home+' to '+pizza.away+'.','Your $200 winner’s bonus has been deposited.'],[button('Back to work',()=>this.close())],'scotty');
          }));
          const awards=state.ledger.filter(l=>l.kind==='office-month' && l.winner==='North Desk' && !l.presented);
          if(awards.length)actions.push(button('Attend office trophy presentation',()=>{
            const award=awards[0];award.presented=true;this.close();const office=g.world.features.office;
            if(g.driving)g.exitCar();if(g.world.level)g.changeLevel(g.world.level.site,null);
            Object.assign(g.player,office.deskApproach,{yaw:office.yaw});g.world.warm(g.player.x,g.player.z);
            g.world.meetingUntil=g.seconds+8;g.sound.applause();g.changed();
            this.dialog('Monthly office trophy',['The broker gathers the team at the table to present the Month '+(award.month+1)+' trophy.','North Desk closed '+award.board.office.closings+' files. Your $500 prize is already in the Ledger.'],[button('Back to work',()=>this.close())],'liz');
          }));
          actions.push(button('Split Pine intel · '+(state.ledger.some(l=>l.kind==='intel' && l.week===Math.floor(career.day.index/7))?'Read report':'$50'),()=>this.rivalIntel()));
          actions.push(button('Weekly office leaderboard',()=>this.rivalBoard()));
          const featured=career.rivalOfWeek,rivalSales=state.ledger.filter(l=>l.kind==='rival-sale' && l.agent===featured.name);
          html+='<section class="day-brief"><strong>Rival of the week · '+escape(featured.name)+'</strong><p>'+escape(featured.title)+' · '+rivalSales.length+' closings · '+money(rivalSales.reduce((n,l)=>n+l.price,0))+' sold</p><p>Contests won against North Desk · '+state.ledger.filter(l=>l.kind==='rival-contest' && !l.won && l.rival===featured.name).length+'</p></section>';
          if(state.ledger.some(l=>l.kind==='range-champion'))html+='<p class="day-brief"><strong>Iron Range Champion</strong> · '+(career.isChampion?'Reigning title holder · weekly premium referral.':'Title held by Split Pine. A new challenge arrives next month.')+'</p>';
          const reviews=state.ledger.filter(l=>l.kind==='client-review');
          html+='<details><summary>Client reviews · '+(reviews.length?(reviews.reduce((s,l)=>s+l.stars,0)/reviews.length).toFixed(1)+'/5 · ':'')+reviews.length+' reviews</summary><p>Average ratings of four or better improve new inquiry quality.</p>'+reviews.slice().reverse().map(l=>'<p>'+escape(l.client)+' · '+l.stars+'/5 · '+escape(time(l.day,true))+'</p>').join('')+'</details>';
          for(const review of reviews.filter(l=>!l.answered).slice(-4))actions.push(button('Reply to '+review.client+' · 5 min',()=>{
            if(review.answered)return;review.answered=true;career.addTime(5);
            const improved=review.stars<5 && review.trust>=50;
            if(improved)review.stars++;g.changed(improved?'The client updated the review by one star.':'Your follow-up is recorded alongside the review.');this.phone('ledger');
          }));
          const war=career.reviewCampaign();
          if(war)html+='<p class="day-brief"><strong>Review dispute · Day '+war.day+' of 3</strong><br>Verified client reviews '+war.real+' · disputed posts '+war.fake+'</p>';
          if(war)for(const p of career.sphere)actions.push(button('Request verified review · '+p.client,()=>{g.changed(career.solicitReview(p)?'Verified review added.':'This client already responded.');this.phone('ledger');}));
          const disputed=state.ledger.find(l=>l.kind==='disputed-review' && !l.response);
          if(disputed)actions.push(button('Respond to disputed review',()=>this.disputedReview(disputed)));
          if(g.world.pressCount)actions.push(button('Read office clippings',()=>this.pressWall()));
          const recruited=state.ledger.filter(l=>l.kind==='client-referral' && l.source==='recruit' && !l.matched);
          if(recruited.length)html+='<p>Recruited pipeline · '+recruited.length+' unplaced referrals · '+money(recruited.reduce((v,l)=>v+l.pipeline,0))+' potential volume.</p>';
          const review=state.ledger.find(l=>l.kind==='quarter-target' && !l.discussed && l.volume<l.target*.65);
          if(review)actions.push(button('Meet the broker about last quarter',()=>{review.discussed=true;g.changed();
            this.dialog('Quarterly broker check-in',['“We finished well short of the target. Let’s look at what was in the pipeline.”','Closed volume '+money(review.volume)+' of '+money(review.target)+'.',career.sphere.length?'Call one of your past clients this week and book a second file while it matures.':'Take a second inquiry before the current inspection. Have Liz cover the earlier showing if they overlap.','This meeting has no cash or trust penalty.'],[button('Review the pipeline',()=>this.phone('inbox'))],'liz');
          }));
          const applicant=state.ledger.find(l=>l.kind==='rival-recruit' && !l.decided);
          if(applicant)actions.push(button('Interview '+ND.splitPine.find(p=>p.id===applicant.agent).name,()=>this.recruitRival(applicant)));
          const defense=state.ledger.find(l=>l.kind==='title-defense' && !l.result);
          if(defense)actions.push(button('Defend title against '+defense.opponent,()=>this.defendTitle(defense)));
          const championship=state.ledger.find(l=>l.kind==='range-champion');
          if(championship && !championship.presented)actions.push(button('Receive the key to the city',()=>{
            championship.presented=true;this.close();g.world.meetingUntil=g.seconds+8;g.sound.applause();g.changed();
            this.dialog('Key to the city',['The mayor lifts a brass key and calls '+ND.agents[state.agent].name+' forward.','“Five wins for our Iron Range champion. The town is proud of you.”'],[button('Accept the key',()=>this.phone('ledger'))]);
          }));
          const badges=state.ledger.filter(l=>l.kind==='rival-badge');
          html+='<details><summary>Rival badges · '+badges.length+'</summary>'+(badges.length?badges.map(b=>'<p>★ '+escape(b.label)+' · '+escape(time(b.day,true))+'</p>').join(''):'<p>Beat the featured agent at a contested showing to earn your first badge.</p>')+'</details>';
          html+='<p>Town favorite · '+career.townFavorite+'/100 · '+Math.floor(career.townFavorite/25)+' walk-ins per week <progress value="'+career.townFavorite+'" max="100" aria-label="Town favorite"></progress></p>';
          const rivals=state.rivalScores||{office:0,pines:0};
          html+='<p><strong>Regional showing board</strong><br>North Desk '+rivals.office+' · Split Pine '+rivals.pines+' contested appointments.</p>';
          if (rivals.pines>0) actions.push(button('Recover a rival appointment · 15 min',()=>{
            if(!rivals.pines)return;rivals.pines--;rivals.office++;career.addTime(15);g.changed('You confirmed the client and recovered an appointment.');this.phone('ledger');
          }));
          html+=this.trustHistory();
          const collected=career.state.arcade.collected||[];
          const groups=new Map();for(const prize of g.arcade.items){
            if(!prize.id || !ND.pickupArt[prize.kind])continue;
            const group=groups.get(prize.kind)||[0,0];group[1]++;if(collected.includes(prize.id))group[0]++;groups.set(prize.kind,group);
          }
          html+='<details class="reward-drawer'+(groups.size>0 && Array.from(groups.values()).every(([n,t])=>n===t)?' complete-set':'')+'"><summary>Road collection · '+collected.length+' collected</summary><div class="reward-tabs">'+
            Array.from(groups,([kind,[count,total]])=>'<span class="'+(count?'found':'undiscovered')+'"><b>'+ND.pickupArt[kind][0]+'</b>'+ND.pickupArt[kind][1]+' '+count+' / '+total+'</span>').join('')+'</div></details>';
          for (const item of career.shop) {
            html+='<p><strong>'+escape(item.name)+'</strong> · '+escape(item.detail)+(career.owns(item.id)?' Owned.':'')+'</p>';
            if (!career.owns(item.id)) actions.push(button('Buy '+item.name+' · '+money(item.price),()=>{
              const bought=career.purchase(item.id);g.changed(bought?item.name+' purchased.':'Insufficient funds.');this.phone('ledger');
            }));
          }
          actions.push(button('Monthly marketing budget · '+money(career.marketingBudget),()=>this.marketingPlan()));
          const waiting=state.ledger.filter(l=>l.kind==='client-referral' && !l.matched);
          html+='<p>Social audience · '+career.followers+' followers. '+waiting.length+' referrals waiting for a matching listing. Every 100 followers bring one lead per week. Current forecast: '+Math.floor(career.followers/100)+' weekly leads.</p>';
          actions.push(button('Local social ad · $100',()=>{
            const paid=career.socialCampaign();g.changed(paid?'Five followers and one new inquiry arrived.':'You need $100 for this campaign.');this.phone('ledger');
          }));
          if (state.minute%1440<540 && !career.day.morningPrep) actions.push(button('Morning prep · review client priorities (15 min)',()=>{
            if(career.day.morningPrep)return;
            career.day.morningPrep=true;career.addTime(15);g.changed();
            this.dialog('Morning briefing',[career.file.intake,career.file.guidance],[button('Open client file',()=>this.phone('deal'),true)]);
          }));
          if(career.owns('lake-retreat'))actions.push(button('Visit your lake cabin',()=>this.lakeRetreat()));
          if(career.owns('starter-home'))actions.push(button('Visit your starter home',()=>this.homeVisit()));
          const outfits=['style-suit','style-blazer','style-jacket'].filter(id=>career.owns(id));
          if(outfits.length)actions.push(button('Wardrobe',()=>this.dialog('Wear to the next showing',['Select a purchased outfit or return to your original clothes.'],[...outfits,'original'].map(id=>button(id.replace('style-',''),()=>{career.equipStyle(id);g.changed('Outfit selected');this.phone('ledger');})))));
          if(career.owns('sedan'))actions.push(button('Select '+(career.activeVehicle==='suv'?'touring sedan':'SUV'),()=>{
            if(Math.hypot(g.player.x-g.world.features.office.parking.x,g.player.z-g.world.features.office.parking.z)>18){this.notice('Visit the office parking bay to switch vehicles.');return;}
            career.selectVehicle(career.activeVehicle==='suv'?'sedan':'suv');g.changed('Vehicle selected');this.phone('ledger');
          }));
          if(state.ledger.some(l=>l.kind==='moving-day' && Math.floor(l.day/10080)===Math.floor(career.day.index/7)) && !state.ledger.some(l=>l.kind==='weekly-closing' && l.week===Math.floor(career.day.index/7)))actions.push(button('Collect weekly closing goal · $200',()=>{career.settleWeeklyGoal();g.changed();this.phone('ledger');}));
          actions.push(button('Personal monthly leaderboard',()=>this.monthlyRankings()));
          html+='<p>Sphere of influence · '+career.sphere.length+' past clients who can refer.</p>';
          actions.push(button('Career statistics',()=>this.careerStats()));
          actions.push(button('What-if offer calculator',()=>this.offerCalculator(()=>this.phone('ledger'))));
          actions.push(button('Monthly bills',()=>this.monthlyBills(Math.floor(career.day.index/30))));
          actions.push(button('Mileage log',()=>{
            const lines=career.mileageReport().map(d=>'Day '+(d.day+1)+' · '+d.miles.toFixed(1)+' mi · Fuel '+money(d.fuel)+' · Travel fees '+money(d.fees));
            const options=[button('Back to Ledger',()=>this.phone('ledger'))],week=career.weeklyMileage();
            if(week){
              lines.unshift('Week '+(week.period+1)+' · '+week.miles.toFixed(1)+' miles · Office mileage allowance '+money(week.amount)+(week.paid?' (paid)':''));
              if(week.amount && !week.paid)options.unshift(button('Claim '+money(week.amount)+' mileage allowance',()=>{
                const report=career.weeklyMileage();if(!report || report.paid || !report.amount)return;
                state.cash+=report.amount;state.ledger.push({kind:'mileage-allowance',label:'Weekly office mileage allowance',amount:report.amount,week:report.period,day:state.minute});
                g.changed('Mileage allowance paid');this.phone('ledger');
              }));
            }
            this.dialog('Daily mileage and expenses',lines,options);
          }));
          actions.push(button(career.totalClosed<3?'Iron Range tour · '+career.totalClosed+'/3 closings':'Iron Range road tour · 5 towns · $100',()=>g.startRangeTour()));
          html+='<p><strong>Career reputation · '+career.reputation+'/100</strong></p>';
          html+='<p class="detail">'+career.followers+' local followers · 25 unlock premium requests on eligible Coleraine and Duluth leads.</p>';
          const dailyRoute=g.arcade.featuredRoute(career);
          if(dailyRoute)actions.push(button('Daily challenge · '+dailyRoute.label+' · $25 for all six',()=>g.setGPS(dailyRoute.id,true)));
          for(const [cost,id,label] of [[100,'fare-voucher','Free fast travel'],[500,'wash-voucher','Car wash'],[1000,'style-suit','Sharp suit']]){
            actions.push(button(label+' · '+cost+' road coins',()=>{if(id==='style-suit' && career.owns(id)){this.notice('Suit already owned.');return;}if(!career.roadCoins(-cost,label)){this.notice('Insufficient road coins.');return;}state.ledger.push({kind:id==='style-suit'?'upgrade':'coin-voucher',item:id,label,amount:0,day:state.minute});g.changed(label+' redeemed.');this.phone('ledger');}));
          }
          actions.push(button('Route to snow course',()=>g.setGPS('snow-course',true)));
          actions.push(button('Road wallet · '+career.roadWallet+' coins',()=>this.dialog('Road wallet',['A full mile of manual driving earns a road coin. From 6 to 8 PM, miles and highway pickups pay double. Exchange 10 coins for $5.'],[button('Exchange 10 coins for $5',()=>{
            if(!career.roadCoins(-10,'Road coin exchange')){this.notice('Collect 10 road coins first.');return;}
            state.cash+=5;state.ledger.push({label:'Road coin exchange',amount:5,day:state.minute});g.changed('Road coins exchanged');this.phone('ledger');
          }),button('Back',()=>this.phone('ledger'))])));
          if (state.tank<=0)actions.push(button('Request tow truck · $25 · 30 min',()=>g.requestTow()));
          if (state.tank<=25)actions.push(button('Route to fuel station',()=>g.setGPS('office-fuel',true)));
          if (state.tank < 99) actions.push(button('Arrange fuel delivery · '+money(career.fuelCost+career.deliveryFee),() => this.refuel()));
          if (state.recaps.length) actions.push(button('Daily recaps',() => this.dailyReport(career.lastWorkingRecap,false)));
          html += this.actions(actions);
          break;
        }
      }
      if(tab==='inbox'){
        for(const f of ND.files){
          const record=state.files[f.id];
          if(!record.remorseAt || record.remorseAnswered || state.minute<record.remorseAt || ['lost','closed'].includes(record.stage))continue;
          html+='<div class="day-brief"><strong>'+escape(f.client)+' left a message</strong><p>“Was that the right price? Can we go through it again?”</p><button type="button" data-dialog="'+actions.length+'">Return buyer call</button></div>';
          actions.push(button('Return buyer call',()=>{
            const reply=(points,line)=>{if(record.remorseAnswered)return;record.remorseAnswered=true;career.trust(points,line,record);g.changed(line);this.phone('inbox');};
            this.dialog(f.client+' · Morning call',['“Can you remind me what protects me if the inspection goes badly?”'],[
              button('Review the evidence and inspection window · +2',()=>reply(2,'You talked through the buyer’s remaining options.')),
              button('Tell them to stop worrying · −2',()=>reply(-2,'Your buyer felt brushed off.'))]);
          }));
        }
      }
      const closing=ND.files.find(f=>{
        const r=state.files[f.id];return r.stage==='sign' && !r.morningCall && Math.floor(r.closeAt/1440)===career.day.index && state.minute%1440<720;
      });
      if(tab==='inbox' && closing){
        const record=state.files[closing.id];html+='<section class="day-brief"><strong>'+escape(closing.client)+' called before closing</strong><p>“Do I have everything for the table?”</p>'+'<button type="button" data-dialog="'+actions.length+'">Return closing-day call</button>'+'</section>';
        actions.push(button('Return closing-day call',()=>{
          if(record.morningCall)return;record.morningCall=true;career.trust(2,'You reassured the client on closing morning.',record);
          g.changed('You confirmed the appointment, ID and settlement paperwork. +2 trust.');this.phone('inbox');
        }));
      }
      if(tab==='inbox' && career.day.index%30>=27)html+='<p class="day-brief">Office rent · $500 due in '+(30-career.day.index%30)+' days.</p>';
      if(tab==='inbox' && career.state.minute%1440<540 && !career.day.morningPrep) html+='<p class="day-brief">Before 9 AM · Open Ledger for today’s client preparation.</p>';
      const hint = this.firstOpen('phone') ? '<p class="day-brief">Use Inbox to pick a client, Deal to book or negotiate, Team to call, and Ledger to check earnings.</p>' : '';
      if(tab==='inbox' && career.event.id==='snow'){
        const extra=ND.files.find(f=>f.id!==career.file.id && career.state.files[f.id]?.stage==='lead'),day=career.day.index;
        if(extra && !career.state.ledger.some(l=>l.kind==='snow-day-slot' && l.item===day)){
          html+='<button type="button" data-dialog="'+actions.length+'">Schools closed · book a bonus showing</button>';
          actions.push(button('Book snow day showing',()=>{
            const old=career.state.active;career.state.active=extra.id;career.accept();const slot=career.showingSlot(10);career.book(slot);
            career.state.ledger.push({kind:'snow-day-slot',label:'School closure showing · '+extra.client,item:day,amount:0,day:career.state.minute});
            career.state.active=old;g.changed('Bonus showing booked for '+extra.client);this.phone('inbox');
          }));
        }
      }
      const bindings=Object.fromEntries(g.keyMap().map(row=>[row.code,row.binding]));
      const shortcuts=[['KeyP','Close'],['Tab','Deal'],['KeyL','Ledger'],['KeyI','Inbox'],['KeyT','Team']].map(([key,label])=>escape(bindings[key])+' '+label).join(' · ');
      const linked=new Set(Array.from(html.matchAll(/data-dialog="(\d+)"/g),m=>Number(m[1])));
      const available=actions.map((action,index)=>linked.has(index)?'':'<button type="button" data-dialog="'+index+'">'+escape(action.label)+'</button>').join('');
      if(available)html+='<div class="actions">'+available+'</div>';
      this.show('Phone','phone',nav+hint+html+'<small class="phone-shortcuts">'+shortcuts+'</small>');
      const phoneTips={deal:'Use this tab to book, review your price, and continue the active file.',team:'Pick a teammate to see their role and contact options.',ledger:'Compare your payout, trust history and spending here.'};
      if(phoneTips[tab])this.detailTip(tab,phoneTips[tab]);
      if(tab==='inbox' && career.day.index<30)this.detailTip('daily-'+career.day.index,this.dailyTip(career.day.index));
      this.content.querySelectorAll('[data-tab]').forEach((item) => {
        item.onclick = () => this.phone(item.dataset.tab);
      });
      this.content.querySelector('[data-gallery]')?.addEventListener('click',()=>this.album(career.file.id));
      if(tab==='inbox') {
        for(const row of this.content.querySelectorAll('[data-row]')){
          const file=ND.files.find(f=>f.id===row.dataset.row);if(!file)continue;
          const r=career.state.files[file.id],profile=ND.portraits[file.staff];
          if(profile){const img=document.createElement('img');img.src=profile;img.alt='';img.className='headshot';row.prepend(img);}
          row.classList.toggle('new-file',r.stage==='lead');
          row.dataset.fileState=r.stage==='closed'?'complete':r.stage==='lead'?'new':'active';
          if(file.id===career.file.id){
            const preview=document.createElement('small');preview.className='inbox-preview';preview.textContent='#'+g.world.features[file.id].houseNumber+' · '+file.intake+' · '+file.notes.length+' walkthrough observations · about '+(file.notes.length*2)+' minutes';
            row.querySelector('.row-text').append(preview);
          }
          if(r.stage==='counter' || r.stage==='market'){
            const reply=row.querySelector('.tag');reply?.classList.add('awaiting-reply');
          }
          if(Number.isFinite(r.showAt)){const due=document.createElement('small');due.className='message-time';due.textContent=time(r.showAt,true);row.querySelector('.row-text').append(due);}
        }
        byId('inbox-filter').onchange=e=>{this.inboxFilter=e.target.value;this.phone('inbox');};
        byId('inbox-sort').onchange=e=>{this.inboxSort=e.target.value;this.phone('inbox');};
      }
      if (tab === 'inbox') this.rows((id) => {
        career.select(id);
        g.clearRoute();
        g.save();
        this.phone('deal');
      });
      if (tab === 'team') this.rows((id) => this.person(id,true));
      this.listen(actions);
      const form = this.content.querySelector('#offer-form');
      if(form){
        form.onsubmit=event=>this.submitOffer(event,form);
        const f=career.file,preview=document.createElement('div');preview.className='offer-paper';
        const low=Number(form.elements.price.min),high=Math.max(f.limit,f.list,low+1);
        const previous=career.record.log?.filter(row=>row.by==='you').at(-1);
        const percent=v=>100*Math.max(0,Math.min(1,(v-low)/(high-low)));
        const redraw=()=>{
          const amount=form.elements.price.value,credit=Number(form.elements.credit.value);
          const trust=career.record.trust,delta=ND.clamp(trust+career.offerTrust(Number(amount),credit),0,100)-trust;
          preview.innerHTML='<strong>'+escape(g.world.features[f.id].name)+'</strong><div class="offer-scale"><i style="left:'+percent(f.list)+'%"></i>'+
            '<em class="ceiling-tick" aria-label="Buyer ceiling" style="left:'+percent(f.limit)+'%"></em>'+(amount?'<b style="left:'+percent(Number(amount))+'%"></b>':'')+'</div><small>List '+money(f.list)+' · Approved up to '+money(f.limit)+'</small>'+
            '<dl><dt>Proposed price</dt><dd class="'+(previous && amount && Number(amount)!==previous.amount?'changed-term':'')+'">'+(amount?money(Number(amount)):'—')+'</dd><dt>Seller-paid costs</dt><dd class="'+(previous && credit!==(previous.credit||0)?'changed-term':'')+'">'+money(credit)+'</dd><dt>Earnest money</dt><dd>To be agreed</dd>'+
            '<dt>Low appraisal chance</dt><dd>'+(amount?Math.round(career.appraisalRisk(Number(amount))*100)+'%':'—')+'</dd><dt>Your projected commission</dt><dd>'+(amount?money(career.payout(Number(amount),trust+delta).commission):'—')+'</dd><dt>Predicted trust if accepted</dt><dd>'+(amount?(delta>0?'+':'')+delta:'—')+'</dd><dt>Seller net before fees</dt><dd>'+(amount?money(Number(amount)-credit):'—')+'</dd></dl>'+
            '<p class="offer-read" role="status">'+escape(career.offerRead(amount?Number(amount):NaN,credit))+'</p><small>✓ Inspection contingency</small>'+
            (previous && amount?'<p class="offer-difference">Net change '+(Number(amount)-credit>=previous.amount-(previous.credit||0)?'↑ ':'↓ ')+money(Math.abs(Number(amount)-credit-previous.amount+(previous.credit||0)))+'</p>':'');
          if(amount && Number(amount)>=f.limit*.98){
            const warning=document.createElement('p');warning.className='detail';
            warning.textContent=Number(amount)>f.limit?'Over lender approval. Reduce the offer to submit.':'Within 2% of lender approval. Check that your buyer has room for costs.';
            preview.append(warning);
          }
        };form.prepend(preview);form.addEventListener('input',redraw);redraw();
      }
      const listing = this.content.querySelector('#listing-form');
      if (listing) listing.onsubmit = (event) => {
        event.preventDefault();
        if (!career.publish(Number(new FormData(listing).get('price')))) {
          const error = listing.querySelector('.form-error');
          error.textContent = 'Enter an asking price within the displayed range.';
          error.hidden = false;
          return;
        }
        const market = career.record.market;
        g.changed((market==='high' ? 'Listed above the comps · −5 trust. ' : 'The listing is live. ')+
          'Check for offers '+time(career.record.offerAt,true)+'.');
        this.phone('deal');
      };
      const sellerForm = this.content.querySelector('#seller-counter-form');
      if (sellerForm) sellerForm.onsubmit = (event) => {
        event.preventDefault();
        const result = career.sellerCounter(Number(new FormData(sellerForm).get('price')));
        if (['invalid','ownerDeclined'].includes(result.result)) {
          const error = sellerForm.querySelector('.form-error');
          error.textContent = result.result==='ownerDeclined' ? 'Your seller declined to sign a counter at that price.' :
            'Enter a price within the range shown in the field.';
          error.hidden = false;
          return;
        }
        g.changed({
          accepted: () => 'The buyer accepted '+money(result.price)+'. '+this.dealLine(true,result.delta)+' Inspection scheduled.',
          countered: () => 'The buyer came back at '+money(result.incoming)+'.',
          walked: () => result.reason+(result.lost ? ' · −'+result.lost+' trust' : ''),
        }[result.result](),result.result==='accepted'?'booking':undefined);
        this.phone('deal');
      };
    }

    agenda() {
      const c = this.game.career;
      const labels = {booked:'Showing',inspection:'Inspection',sign:'Closing'};
      const dates = {booked:'showAt',inspection:'inspectAt',sign:'closeAt'};
      const visits = ND.files.flatMap((file) => {
        const r = c.state.files[file.id];
        const at = r[dates[r.stage]];
        if (!Number.isFinite(at)) return [];
        const site=this.game.world.features[r.stage==='sign'?'office':file.id];
        const route=this.game.geo.route(this.game.car,site.parking);
        const travel=route?Math.ceil(c.driveMinutes(route.meters*ND.MILES)):null;
        return [{id:file.id,at,client:file.client,label:labels[r.stage],covered:r.coveredBy,travel}];
      }).sort((a,b)=>a.at-b.at);
      if (!visits.length) return '<p class="day-brief">Closing board · No appointments booked.</p>';
      const first=visits.find(v=>v.at>=c.state.minute)||visits[0],day=Math.floor(first.at/1440),sameDay=visits.filter(v=>Math.floor(v.at/1440)===day);
      const now=c.state.minute,start=Math.min(day*1440+480,...sameDay.map(v=>v.at-(v.travel||0))),end=Math.max(day*1440+1080,...sameDay.map(v=>v.at+30));
      const percent=n=>Math.max(0,Math.min(100,(n-start)/(end-start)*100));
      const lanes=[];
      const bands=sameDay.map(v=>{
        const from=v.at-(v.travel||0);let lane=lanes.findIndex(until=>until<=from);
        if(lane<0)lane=lanes.length;lanes[lane]=v.at+30;
        const top=percent(v.at),dep=percent(from),base='left:calc('+lane+' * var(--lane));width:var(--lane);';
        return '<i class="agenda-drive" style="'+base+'top:'+dep+'%;height:'+(top-dep)+'%"></i>'+
          '<i class="agenda-block'+(v.id===c.file.id?' current':'')+'" title="'+escape(v.label+' · '+v.client)+'" style="'+base+'top:'+top+'%;height:'+(percent(v.at+30)-top)+'%"></i>';
      }).join('');
      const gauge='<div class="agenda-scale" aria-hidden="true" style="--lane:'+100/lanes.length+'%">'+bands+
        (now>=start && now<=end?'<b class="agenda-now" style="top:'+percent(now)+'%"></b>':'')+'</div>';
      return '<section class="agenda" aria-label="Appointments"><h3>Closing board · '+escape(first.label)+'</h3><p>'+escape(first.client+' · '+time(first.at,true)+' · '+(first.at>=now?'in '+Math.ceil(first.at-now)+' game min':'due now'))+'</p>'+gauge+'<ol class="agenda-rail">'+
        visits.map(({id,at,client,label,covered,travel},i)=>{
          const overlap=i>0 && at-(travel||0)<visits[i-1].at;
          const pic=ND.listingPhotos[id][0];
          return '<li class="'+(at<=c.state.minute?'due ':'')+(id===c.file.id?'current ':'')+(overlap?'overlap':'')+'">'+
            (i===0?'<img src="'+pic.src+'" alt="'+escape(pic.name)+'">':'')+'<div><time>'+escape(time(at,true))+'</time><strong>'+escape(label+' · '+client)+'</strong>'+
            (travel!==null?'<small class="travel-leg">'+travel+' min drive · depart '+escape(time(at-travel,true))+'</small>':'')+
            (covered?'<small>'+escape(c.role(covered))+' covering</small>':'')+(overlap?'<small>Overlapping travel</small>':'')+'</div></li>';
        }).join('')+'</ol></section>';
    }

    deal() {
      const g = this.game;
      const career = g.career;
      const f = career.file;
      const r = career.record;
      const site = g.world.features[f.id];
      const actions = [];
      const navigate = (id,label) => button(label,() => g.setGPS(id,true));
      const cover=ND.listingPhotos[f.id]?.[0];
      const photo=cover?'<button class="listing-cover" type="button" data-gallery><img src="'+cover.src+'" alt="'+escape(cover.name)+'"><span>View property photos ↗</span></button>':'';
      const seller = f.side === 'seller';
      let extra = '';
      if (r.stage === 'lead') {
        if (career.rankIndex>=3) {
          extra='<p>Your preferred agent line has this file ready for intake.</p>';
          actions.push(button('Review file by phone',()=>this.desk(),true));
        } else if (r.arcadeApproval) {
          extra = '<p>'+escape(career.role('joel'))+' sent the lender’s pre-approval. You can accept the buyer file here.</p>';
          actions.push(button('Accept pre-approved buyer',() => this.acceptFile(),true));
        } else {
          extra = seller ? '<p>Review the listing agreement at the Grand Rapids office.</p>' :
            '<p>Review the client’s intake and preapproval at the Grand Rapids office.</p>';
          actions.push(navigate('office','Route to office'));
        }
      }
      if (f.gen) extra+='<p class="detail">Return listing · A new client inquiry at this address has opened a separate transaction.</p>';
      if(r.stage==='lead' && career.state.ledger.some(l=>l.kind==='big-listing' && l.result==='won' && !l.claimed))actions.push(button('Work showcase prize listing · 3× commission',()=>{if(career.useShowcase())g.changed('Showcase file opened.');this.phone('deal');}));
      if(r.stage==='lead' && !r.joint && career.state.ledger.some(l=>l.kind==='rival-apology' && l.friendly))actions.push(button('Accept joint premium file with Alex',()=>{if(career.jointListing())g.changed('Joint premium file received.');this.phone('deal');}));
      if(career.owns('boat') && f.id==='cabin' && r.stage==='lead' && !r.lakefront)actions.push(button('Take boat-access lakefront inquiry',()=>{
        if(career.requestLakefront())g.changed('Lakefront file opened · 20% commission premium. Check dock access and the boat lift.');this.phone('deal');
      }));
      if (career.canRequestPremium) actions.push(button('Request a premium referral',()=>{
        this.dialog('Premium referral book',['Replace the unaccepted '+f.client+' inquiry with a new '+site.town+' client in the $650,000–$850,000 price band?'],[
          button('Take premium referral',()=>{if (career.requestPremium()) g.changed('Premium referral received.');this.phone('deal');},true),
          button('Keep current file',()=>this.phone('deal'))]);
      }));
      if (career.rankIndex>=4 && ['title','sign'].includes(r.stage)) actions.push(button('Open mobile closing desk',()=>this.desk()));
      if (r.stage === 'schedule') {
        const end=time(career.showingEnd);
        extra = '<p>'+ (seller ? escape(f.client)+' is available for a listing walkthrough' : 'The seller is taking appointments') +
          ' from 9 AM to '+end+'.</p>';
        if (Number.isFinite(r.missedAt)) extra = '<p>You missed the showing at '+time(r.missedAt,true)+'. Book a new time with the client.</p>'+extra;
        if (career.event.id==='hesitant') extra+='<p class="detail">'+escape(career.event.detail)+'</p>';
        actions.push(button(seller ? 'Book first listing visit' : 'Book earliest showing',() => g.book(false),true),
          button('Book tomorrow at 9 AM',() => g.book(true)));
      }
      if (r.stage === 'booked') {
        const showing = career.showing();
        extra = '<p>Showing booked for '+time(r.showAt,true)+'. The lockbox is at the front door.</p>'+
          (showing?.state==='late' ? '<p>Running late. The showing window closes at '+time(showing.closes)+'.</p>' : '');
        if (showing?.state==='attended') extra+='<p>You’re checked in. Your appointment is held while you get the door open.</p>';
        else if (r.coveredBy) {
          extra += '<p>'+escape(career.role(r.coveredBy))+' is covering. Their notes will be in the file after the showing.</p>';
        } else if (career.state.minute<r.showAt && !career.showingConflict(r.showAt,career.coveringAgent)) {
          actions.push(button('Ask '+career.role(career.coveringAgent)+' to cover',() => this.delegate()));
        }
        if (!r.coveredBy && r.verifiedFor!==r.showAt) actions.push(button('Confirm address and access · 2 min',()=>{
          r.verifiedFor=r.showAt;career.addTime(2);g.changed('Address, access and appointment confirmed with the client.');this.phone('deal');
        }));
        actions.push(navigate(f.id,'Set showing route'));
      }
      if(['tour','offer','counter','inspection','title','sign','closed'].includes(r.stage)){
        actions.push(button('Open inspection notebook',()=>this.notebook(f.id)));
      }
      if (r.stage === 'tour') {
        extra = '<p>'+r.notes.length+' of '+f.notes.length+' observations logged. Walk the property to finish your notes.</p>';
        actions.push(navigate(f.id,'Route to property'));
      }
      if (r.stage === 'offer' && seller) {
        extra = '<p>Prepare the disclosure and set an asking price from the comparable sales.</p>'+
          '<form id="listing-form" class="offer-form"><label>Asking price ($)<input name="price" type="number" min="'+
          (f.low-10000)+'" max="'+(f.high+20000)+'" step="1" inputmode="numeric" required></label>'+
          '<p class="form-error" role="status" hidden></p><div class="actions"><button class="primary" type="submit">Publish listing</button></div></form>';
      }
      if (r.stage === 'offer' && !seller) {
        const covered = r.coveredBy ? '<p class="detail">'+escape(career.role(r.coveredBy))+
          ' sent a walkthrough summary. Brief Riley yourself if you want evidence for a repair request.</p>' : '';
        const band=Math.floor(career.reserve()/5000)*5000;
        const practiceTip=g.practice?'<p class="day-brief">Practice · Compare two prices before submitting. The highest plausible price can still cost your buyer trust.</p>':'';
        const roundLabel=practiceTip+'<p class="contact">Negotiation · Round '+Math.min(3,(r.round||0)+1)+' of 3</p>';
        extra = roundLabel+covered+'<p class="day-brief"><strong>'+escape(career.sellerStyle)+' seller.</strong> '+escape(career.moodReason)+'</p><p>Your advisor expects the seller to consider keeping about '+money(band)+'–'+money(band+5000)+' after seller-paid costs. The lower end leaves more money with your buyer. At the top of the estimate you may give away value and lose trust, even if the seller says yes. The seller can counter or walk away.</p><p>Choose a price and how much to ask the seller to pay toward closing costs. Those costs reduce what the seller receives. Your inspection contingency stays in place. You have three rounds. Buying near the seller’s bottom line can earn up to 6 trust. Paying too much can cost up to 15 trust. A very low bid can end negotiations.</p>'+
          '<form id="offer-form" class="offer-form"><label>Offer price ($)<input name="price" type="number" min="'+(f.low-40000)+
          '" max="'+f.limit+'" step="1" inputmode="numeric" required></label>'+
          '<label>Financing condition<select name="financing"><option value="protected">Keep financing contingency</option><option value="waive">Waive · stronger terms, 15% funding failure risk</option></select></label>'+
          '<label>Proposed term<select name="term"><option>Standard terms</option><option>Personal letter</option><option>Proof of funds</option><option>Quick close</option><option>Flexible closing date</option></select></label>'+
          '<p class="detail">A personal letter costs $0 and adds 1 trust once. Proof of funds helps an investor. A quick or flexible closing makes a relocating seller more willing to move on price.</p>'+
          '<label>Seller paid costs<select name="credit"><option value="0">$0</option><option value="1500">$1,500</option>'+
          '<option value="3000">$3,000</option></select></label>'+
          '<p class="form-error" role="status" hidden></p><div class="actions"><button class="primary" type="submit">Submit offer</button></div></form>';
        if(r.competition && !r.competition.responded){
          const cap='<label>Optional escalation cap ($)<input type="number" name="escalation" min="1" max="'+f.limit+'" placeholder="No escalation"></label><small>Escalate only against a competing bid, in $250 increments up to this cap.</small>';
          extra=extra.replace('<p class="form-error"',cap+'<p class="form-error"');
          for(const [label,increment] of [['Match the competing bid',0],['Beat it by $500',500]]){
            const value=r.competition.amount+increment;if(value>f.limit)continue;
            actions.push(button(label+' · '+money(value),()=>{
              const form=this.content.querySelector('#offer-form');form.elements.price.value=value;form.elements.credit.value='0';
              form.dispatchEvent(new Event('input',{bubbles:true}));form.elements.price.focus();
            }));
          }
        }
        if (career.event.id==='bidding') extra='<p class="detail">'+escape(career.event.detail)+'</p>'+extra;
        if (!r.round)extra+=this.negotiationLog(r);
        if (r.round) {
          extra += '<p class="detail">Round '+(Math.min(r.round,3)+(r.final?0:1))+' of 3. The seller is at '+money(r.counter)+
            (r.final?' and says that is final.':'.')+'</p>'+this.negotiationLog(r);
        }
      }
      if(seller && ['offer','market','counter'].includes(r.stage))actions.push(button('Seller workroom',()=>this.sellerRoom()));
      if (r.stage === 'market') {
        extra = '<p>Listed at '+money(r.ask)+'. Your first offer review is '+time(r.offerAt,true)+'.</p>'+
          '<p class="detail">You can work another file while the listing is live.</p>';
      }
      if (r.stage === 'counter' && seller) {
        const net = r.incoming-r.buyerCosts;
        const market = { high:'The above-market price held up the first offer. '+escape(f.client)+' wants to see some movement.',
          low:'Pricing under the comps drew a bidding war, but the best offer is capped by where you started.' }[r.market];
        extra = (market ? '<p class="detail">'+market+'</p>' : '')+
          '<p>A buyer offered '+money(r.incoming)+' and asked for '+money(r.buyerCosts)+' toward closing costs.</p>'+
          '<p>Offer after credit '+money(net)+'.</p>'+this.negotiationLog(r)+
          (r.rejectedIncoming ? '<p class="detail">Your seller declined to accept the offer at that amount.</p>' : '')+
          '<form id="seller-counter-form" class="offer-form"><label>Counter price, no seller-paid costs ($)<input name="price" type="number" min="'+
          (f.low-10000)+'" max="'+(f.high+20000)+'" step="1" inputmode="numeric" required></label>'+
          '<p class="detail">The buyer will take '+(r.patience===1?'one more counter':'about two counters')+' before they walk.</p>'+
          '<p class="form-error" role="status" hidden></p><div class="actions"><button type="submit">Send counter</button></div></form>';
        if (!r.rejectedIncoming) actions.push(button('Present '+money(r.incoming)+' to seller',() => this.acceptCounter(),true));
        actions.push(button('Revise list price',() => { r.stage='offer'; g.changed(); this.phone('deal'); }));
      }
      if (r.stage === 'counter' && !seller) {
        extra = '<p>'+(r.returned?'The seller returned with a new price. ':'')+(r.final ? 'The seller says '+money(r.counter)+' is their final number.' :
          'The seller countered at '+money(r.counter)+' with no cost credit.')+' The inspection contingency stays in the agreement.</p>'+
          this.negotiationLog(r)+'<p class="detail">'+(r.final ? '0 rounds remaining. A lower counter can end the deal.' :
          'Round '+Math.min(r.round,3)+' of 3 · '+Math.max(0,3-r.round)+' round'+(3-r.round===1?'':'s')+' remaining. The seller may walk if you push too far.')+'</p>';
        actions.push(button('Accept '+money(r.counter),() => this.acceptCounter(),true),
          button(r.final ? 'Counter anyway' : 'Counter back',() => { r.stage = 'offer'; g.changed(); this.phone('deal'); }));
      }
      if(!seller && ['offer','counter'].includes(r.stage)){
        if(career.owns('mentor') && !r.retainedAdvice)actions.push(button('Use retained mentor · one hint this deal',()=>{
          if(r.retainedAdvice)return;r.retainedAdvice=true;
          g.changed();this.dialog('Your retained mentor',[career.moodReason,'Try '+money(career.mentorPrice())+' with no seller-paid costs.'],[button('Back to negotiation',()=>this.phone('deal'))]);
        }));
        const remaining=3-career.state.ledger.filter(l=>l.kind==='mentor-hint').length;
        if(remaining>0)actions.push(button('Call mentor · '+remaining+' career hints left',()=>{
          if(career.state.ledger.filter(l=>l.kind==='mentor-hint').length>=3)return;
          career.state.ledger.push({kind:'mentor-hint',label:'Negotiation coaching · '+f.client,day:career.state.minute,amount:0});
          g.changed();this.dialog('Call with your mentor',[career.moodReason,'With no cost credit, offer '+money(career.mentorPrice())+'. That meets the seller’s current signing or confirmation terms.'],[button('Back to negotiation',()=>this.phone('deal'))]);
        }));
      }
      if(!seller && ['offer','counter'].includes(r.stage) && !r.coffeeMeeting)actions.push(button('Bring coffee · $5 · +6 seller mood',()=>{
        if(r.coffeeMeeting || !['offer','counter'].includes(r.stage))return;
        if(career.state.cash<5){this.notice('Coffee costs $5.');return;}
        career.state.cash-=5;r.coffeeMeeting=true;r.moodBonus=(r.moodBonus||0)+6;
        career.state.ledger.push({kind:'seller-coffee',label:'Offer meeting coffee',amount:-5,day:career.state.minute});
        g.changed('Coffee delivered · seller mood improved');this.phone('deal');
      }));
      if(!seller && ['offer','counter'].includes(r.stage))actions.push(button('Read the room · 5 min',()=>{
        career.addTime(5);g.changed();
        this.dialog('Seller mood',[career.sellerStyle+' seller · '+career.sellerMood+'/100',career.moodReason,career.sellerMood<40?'The distance between the bids is wearing on the seller.':'The seller is willing to hear terms that address that concern.'],[button('Back to negotiation',()=>this.phone('deal'))]);
      }));
      if(f.brief?.title==='First-time buyer' && !r.firstTimeHelp && !['closed','lost'].includes(r.stage))actions.push(button('Explain the first purchase · +4 trust',()=>{
        this.dialog('Your first purchase',['Your approval ceiling is '+money(f.limit)+'. Inspection lets you ask about repair costs before moving forward.'],[button('Walk through the numbers together',()=>{if(!r.firstTimeHelp){r.firstTimeHelp=true;career.trust(4,'You coached a first-time buyer through approval and inspection.');g.changed();}this.phone('deal');})]);
      }));
      if(r.moveDeadline)extra+='<p>Relocation deadline · '+time(r.moveDeadline,true)+'</p>';
      if(f.brief?.title==='Downsizer' && !r.carePlan && ['offer','market','counter'].includes(r.stage))actions.push(button('Share the buyer’s plan for the home · +3 trust',()=>{
        if(r.carePlan)return;r.carePlan=true;r.moodBonus=(r.moodBonus||0)+5;career.trust(3,'The downsizer heard how the garden and home would be cared for.');g.changed();this.phone('deal');
      }));
      if(f.brief?.title==='Income investor')extra+='<p>Income investor · Requests a rent and expense analysis before making an offer.</p>';
      if(f.brief?.title==='Income investor'){
        const rent=Math.round(f.list*.0064/25)*25,operating=rent*12*.30,yieldPct=(100*(rent*12-operating)/f.list).toFixed(1);
        extra+='<p>Game estimate · '+money(rent)+'/month rent · '+money(operating)+'/year expenses · '+yieldPct+'% net operating yield before debt.</p>';
        if(!r.returnReviewed)actions.push(button('Review the net yield with the investor',()=>{if(!r.returnReviewed){r.returnReviewed=true;career.trust(2,'You substantiated the rental return after expenses.');g.changed();}this.phone('deal');}));
      }
      if(f.brief?.loan==='VA')extra+='<p>VA financing · “Thank you for helping me use the benefit I earned.”</p>';
      if(f.brief?.loan==='VA'){
        const steps=['Confirm certificate of eligibility','Review VA appraisal and condition','Confirm lender sign-off'],done=r.vaSteps||[];
        extra+='<p>VA lender checklist · '+done.length+' / 3</p>';
        if(done.length<3)actions.push(button(steps[done.length],()=>{const step=done.length;if((r.vaSteps||[]).length!==step)return;(r.vaSteps||=[]).push(steps[step]);career.addTime(5);g.changed(steps[step]+' · recorded');this.phone('deal');}));
      }
      if(['Single parent','Relocating family'].includes(f.brief?.title)){
        const school=ND.nearestSchool(site);if(school)extra+='<p>Nearest mapped school · '+escape(school.name)+' · '+school.miles.toFixed(2)+' mi straight-line · Grades '+escape(school.grades)+'. Confirm enrollment boundaries with the district.</p>';
      }
      if(!seller)actions.push(button('Check broadband and office space',()=>{
        const available=f.internet||({ramble:250,cabin:25,range:100,hoyt:100,duluth:500})[f.id]||100;
        this.dialog('Property service sheet',['Fictional listing service · '+available+' Mbps download. '+(f.workspace===false?'Shared living space only.':'Space is available for a dedicated desk.')],[button('Save service details to file',()=>{if(!r.serviceReviewed){r.serviceReviewed=true;if(f.brief?.title==='Remote worker')career.trust(2,'Verified the workspace and broadband speed.');g.changed();}this.phone('deal');})]);
      }));
      if(f.seasonFactor)extra+='<p>Seasonal quote · '+Math.round(f.seasonFactor*100)+'% of base price. A flexible closing adds seven days.</p>';
      if(f.brief?.title==='Local business owner'){
        extra+='<p>Use verification · '+(r.zoning?'Simulation permit reviewed for live-work use.':'Confirm the permitted use with the simulated city desk.')+'</p>';
        if(!r.zoning)actions.push(button('Call city planning · verify live-work use · 10 min',()=>{if(!r.zoning){r.zoning=true;career.addTime(10);g.changed('Simulated city file confirms the live-work use.');}this.phone('deal');}));
      }
      if(f.side!=='seller' && r.stage==='lead')actions.push(button('Single-level search · '+(r.oneLevelFilter?'On':'Off'),()=>{r.oneLevelFilter=!r.oneLevelFilter;g.save();this.phone('deal');}));
      if(f.flip && !seller && r.stage==='closed' && (r.renovationSurvey||[]).filter(Boolean).length<3)actions.push(button('Renovation walkthrough',()=>{
        const visit=(index)=>{
          const keys=['living','kitchen','rear'],key=keys[index],spot=g.walkPoints(site)[key];
          if(!spot || Math.hypot(g.player.x-spot.x,g.player.z-spot.z)>4.5){this.notice('Visit the '+['living room','kitchen','back room'][index]+' at the fixer, then confirm the work on your phone.');return;}
          this.dialog('Renovate the '+['living room','kitchen','back room'][index],['The investor funds the work. Pick the scope for this room.'],['Keep and clean','Repair original finishes','Replace worn fixtures'].map((label,scope)=>button(label,()=>{
            (r.renovationChoices||=[])[index]=scope;(r.renovationSurvey||=[])[index]=true;g.changed(label+' recorded.');this.phone('deal');
          })));
        };
        this.dialog('Renovation walkthrough',['Visit and verify the three rooms before relisting.'],['Living room finish','Kitchen fixtures','Back room repairs'].map((s,i)=>button((r.renovationSurvey?.[i]?'✓ ':'')+s,()=>visit(i))));
      }));
      if(f.flip && !seller && r.stage==='closed' && (r.renovationSurvey||[]).filter(Boolean).length===3)actions.push(button('List the investor’s renovated fixer',()=>{if(career.relistFlip())g.changed('Second commission file opened for the resale.');this.phone('deal');}));
      if(f.renovationGain!==undefined)extra+='<p>Purchased for '+money(f.acquiredAt)+' · Estimated added value from selected renovations '+money(f.renovationGain)+' · Current asking price '+money(f.list)+'</p>';
      if(f.loan && !seller){
        const steps={Cash:'Verify funds',Conventional:'Review conventional approval',FHA:'Review FHA appraisal conditions',VA:'Verify VA financing documentation'};
        extra+='<p>Financing · '+escape(f.loan)+' · '+({Cash:7,Conventional:30,FHA:45,VA:35})[f.loan]+' game days from contract to closing · '+(r.loanReady?'Verified':'Verification needed')+'</p>';
        if(!r.loanReady)actions.push(button(steps[f.loan],()=>{if(!r.loanReady){r.loanReady=true;career.addTime(10);g.changed(steps[f.loan]+' · complete');}this.phone('deal');}));
      }
      if(r.preapprovalUntil)extra+='<p>Preapproval '+(career.state.minute>r.preapprovalUntil?'expired':'valid until')+' · '+time(r.preapprovalUntil,true)+'</p>';
      if(r.preapprovalUntil && r.preapprovalUntil<career.state.minute)actions.push(button('Renew financing approval · 5 game days',()=>{
        const due=career.state.minute+5*1440,deadline=r.decisionAt;
        if(Number.isFinite(deadline))r.decisionAt=deadline+5*1440;
        career.advanceTo(due);r.preapprovalUntil=due+30*1440;r.loanReady=true;g.changed('Approval renewed for thirty game days.');this.phone('deal');
      }));
      if(r.homeSaleDue)extra+='<p>Existing-home sale contingency · '+(r.homeSold?'Released':Math.max(0,Math.ceil((r.homeSaleDue-career.state.minute)/1440))+' days remaining')+' · '+time(r.homeSaleDue,true)+'</p>';
      if(r.homeSaleDue && !r.homeSold && !['lost','closed'].includes(r.stage))actions.push(button('Confirm the existing-home sale · 15 min',()=>{if(!r.homeSold){career.addTime(15);if(r.stage!=='lost'){r.homeSold=true;g.changed('Listing agent confirmed the signed sale and released the contingency.');}}this.phone('deal');}));
      if(r.primaryReview)extra+='<p>Primary contract review · '+time(r.primaryReview,true)+' · '+(r.primaryReleased?'Released':r.backupArranged?'Backup registered':'Backup available')+'</p>';
      if(r.primaryReview && !r.backupArranged && !['lost','closed'].includes(r.stage))actions.push(button('Arrange backup offer · +1 trust',()=>{
        if(!r.backupArranged){r.backupArranged=true;career.trust(1,'You secured a backup position before the primary file released.');career.refreshDeals();g.changed();}this.phone('deal');
      }));
      if(r.holidayDue)extra+='<p>Holiday wish · Keys by '+time(r.holidayDue,true)+'</p>';
      const dockParty=career.state.ledger.findLast(l=>l.kind==='dock-party' && l.site===f.id && !l.attended);
      if(dockParty)actions.push(button('Join the dock party',()=>{if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>30){g.setGPS(site.id,true);this.notice('Meet the family at '+site.name+'.');return;}dockParty.attended=true;g.world.seasonHost={kind:'cookout',name:dockParty.client,site,end:g.seconds+30};g.changed();this.dialog('Dock party',[dockParty.client+' welcomes the office to the dock for supper.'],[button('Stay by the water',()=>this.close())]);}));
      const camp=career.state.ledger.findLast(l=>l.kind==='campfire-party' && l.site===f.id && !l.attended);
      if(camp)actions.push(button('Join the campfire closing',()=>{if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>30){this.notice('Meet the hunting group at '+site.name+'.');return;}camp.attended=true;career.state.ledger.push({kind:'client-referral',label:'Hunting group referral',source:f.id,from:camp.client+'’s hunting group',amount:0,day:career.state.minute});g.world.seasonHost={kind:'campfire',name:camp.client,site,end:g.seconds+30};g.changed('The group passes around a thermos beside the fire.');this.close();}));
      const garden=career.state.ledger.findLast(l=>l.kind==='planting-day' && l.site===f.id && !l.attended);
      if(garden)actions.push(button('Help on planting day',()=>{if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>30){this.notice('Meet in the front garden at '+site.name+'.');return;}garden.attended=true;g.world.seasonHost={kind:'planting',name:garden.client,site,end:g.seconds+30};g.changed('A new perennial bed for the front garden.');this.close();}));
      if(r.incident?.stage==='open')extra+='<p class="day-brief">Client call · '+({pipe:'A pipe is leaking.',cold:'The buyer is having second thoughts.',bid:'The seller has another offer.'})[r.incident.type]+'</p>';
      if(r.incident?.stage==='open'){
        const choices={pipe:['Call a plumber · 10 min, +2 trust','Let the pipe leak · −$500, −10 trust'],cold:['Talk through the closing · +3 trust','Press ahead · −3 trust'],bid:['Review and match · +1 trust','Release the file · −3 trust']};
        choices[r.incident.type].forEach((s,i)=>actions.push(button(s,()=>{if(career.respondToIncident(i?'pass':'act'))g.changed('Client response recorded');this.phone('deal');})));
      }
      if(r.incident?.type==='pipe' && r.incident.stage==='open')extra+='<p>Plumber response · '+Math.max(0,Math.ceil(r.incident.at+10-career.state.minute))+' game min remaining</p>';
      if(r.incident?.type==='cold' && r.incident.stage==='open')actions.push(button('Give the buyer time to think · 5 min, no trust change',()=>{career.respondToIncident('listen');g.changed();this.phone('deal');}));
      if(r.incident?.stage==='open' && r.incident.type==='bid'){
        const match=Math.min(f.limit,f.reserve+1500),delta=career.offerTrust(match,0);
        extra+='<p>Match price '+money(match)+' · Projected commission '+money(career.payout(match,r.trust,f,r).commission)+' · Contract trust '+(delta>0?'+':'')+delta+'.</p>';
      }
      if(r.revealed)extra+='<p>Client introduction · '+escape(f.client)+', Northland morning radio host.</p>';
      if(Number.isFinite(r.lastClientUpdate)){
        const patience=Math.max(0,100-Math.floor((career.state.minute-r.lastClientUpdate)/15));
        extra+='<label>Client patience · '+patience+'/100 <meter min="0" max="100" value="'+patience+'"></meter></label><p>One point drains every 15 game minutes without an update. Close with 80 or more patience to double the trust payout.</p>';
        actions.push(button('Call with a progress update · 3 min',()=>{career.addTime(3);r.lastClientUpdate=career.state.minute;g.changed('The client appreciates the update.');this.phone('deal');}));
      }
      if(!r.closingGift && ['inspection','title','sign'].includes(r.stage))actions.push(button('Shop for a closing gift · $25–$100',()=>{
        this.dialog('Closing gifts',['Choose one gift for '+f.client+'.'],ND.giftMenu.map(item=>button(item.name+' · '+money(item.price),()=>{
          if(r.closingGift)return;if(career.state.cash<item.price){this.notice('Insufficient cash for this gift.');return;}
          r.closingGift=item.name;career.state.cash-=item.price;career.state.ledger.push({kind:'closing-gift',label:item.name+' for '+f.client,amount:-item.price,day:career.state.minute});g.changed('Gift reserved for the closing.');this.phone('deal');
        })));
      }));
      if(!['lost','closed'].includes(r.stage))actions.push(button('Gift guide · '+f.client,()=>this.dialog('Closing gift guide',[career.clientPriority()+' · '+career.giftPreference()+' is a good match. A matched gift earns +3 trust at closing.'],[button('Back to file',()=>this.phone('deal'))])));
      if(r.neighborTip)extra+='<p>Neighbor’s tip · '+escape(r.neighborTip)+'</p>';
      if(['carrying','ordered'].includes(career.day.coffeeRun))extra+='<p>Coffee run · '+Math.max(0,Math.ceil(career.day.coffeeUntil-career.state.minute))+' game min left.</p>';
      const area=ND.areaProfile(site);
      extra+='<p>Neighborhood in this simulation · School proximity '+area.access+'/5 · Pedestrian access '+area.walk+'/5 · Property approach safety '+area.safety+'/5.</p>';
      actions.push(button('Look up nearby schools · 5 min',()=>{
        career.addTime(5);g.changed();
        const nearby=ND.schools.map(([name,x,z,grades])=>({name,grades,mi:Math.hypot(x-site.x,z-site.z)*ND.MILES})).sort((a,b)=>a.mi-b.mi).slice(0,4);
        this.dialog('School access near '+site.name,nearby.map(s=>s.name+' · Grades '+s.grades+' · '+s.mi.toFixed(2)+' mi straight-line').concat('Source · Minnesota Department of Education, 2026 public school program locations.','Proximity score '+area.access+'/5. This score measures distance. Attendance boundaries require district confirmation.'),[button('Back to property',()=>this.phone('deal'))]);
      }));
      actions.push(button('View simulated neighborhood incident map',()=>{
        const random=ND.rng(career.state.seed^Math.floor(career.day.index/7)^Math.round(site.x)),points=Array.from({length:6-area.safety},(_,i)=>({x:12+random()*76,z:12+random()*76,days:1+Math.floor(random()*7),name:['Bicycle theft','Vehicle break-in','Property damage'][i%3]}));
        const map='<svg viewBox="0 0 100 100" width="210" role="img" aria-label="Local game incident map"><rect width="100" height="100" fill="#243c35"/><path d="M0 36h100 M57 0v100 M0 70h100" stroke="#82948b" stroke-width="4"/><rect x="47" y="47" width="7" height="7" fill="#fff"/>'+points.map(p=>'<circle cx="'+p.x+'" cy="'+p.z+'" r="3" fill="#f5b76e"/>').join('')+'</svg>';
        const back=[button('Back to property',()=>this.phone('deal'))];
        this.show('Simulated incidents · '+site.town,'dialog','<p>Fictional weekly events for gameplay. The white square marks this listing.</p>'+map+points.map(p=>'<p>'+p.name+' · '+p.days+' game days ago</p>').join('')+this.actions(back));this.listen(back);
      }));
      if(['schedule','booked','tour','offer'].includes(r.stage) && !seller)actions.push(button('Discuss the approach with '+f.client,()=>{
        this.dialog(f.client,['What is the walk in from the street like?',area.safety>=4?'There is extra separation from the road here.':'Watch the road crossing and winter footing at this entrance.','Site approach rating '+area.safety+'/5, based on the modeled setback and road width.'],[button('Record the conversation',()=>{r.approachReviewed=true;g.changed();this.phone('deal');})]);
      }));
      actions.push(button('First year · chapter book',()=>this.storyBook()));
      if(f.id==='cabin' && !f.gen && ['tour','offer','inspection'].includes(r.stage) && !r.laneSecret)actions.push(button('Ask Nora about the family map',()=>{r.laneSecret='found';g.changed();this.dialog('The Ortiz family map',['Ben’s grandfather marked an old shared lane across this lot. The recorded agreement may affect access. Nora asks what should go in the file.'],[button('Open the file',()=>this.phone('deal'))]);}));
      if(r.laneSecret==='found')for(const [choice,delta] of [['Disclose and request a title review',4],['Keep the map out of the file',-6]])actions.push(button(choice+' · '+(delta>0?'+':'')+delta+' trust',()=>{if(r.laneSecret!=='found')return;r.laneSecret=delta>0?'disclosed':'withheld';career.trust(delta,choice);g.changed();this.phone('deal');}));
      if(f.id==='range' && !f.gen && ['booked','tour','offer'].includes(r.stage))extra+='<p>Chapter 3 · The former owner still stops by the front walk. Ask about the repairs under the back room.</p>';
      const invitation=career.state.ledger.find(l=>l.kind==='luxury-invite' && !l.accepted);
      if(invitation && r.stage==='lead' && ['duluth','cabin'].includes(f.id))actions.push(button('Accept the Chapter 4 luxury listing',()=>{
        if(!career.requestPremium())return;invitation.accepted=true;career.record.luxuryStart=career.state.minute;g.changed('Luxury chapter opened.');this.phone('deal');
      }));
      if(r.luxuryStart){
        const visits=r.luxuryVisits||[],ready=r.luxuryStart+14*1440;
        extra+='<p>Chapter 4 · '+visits.length+'/3 preview showings · Gala after '+time(ready,true)+'</p>';
        if(visits.length<3)actions.push(button('Host a luxury preview at the property',()=>{
          const today=career.day.index;if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>22 || visits.includes(today)){this.notice('Visit this property on three different game days.');return;}
          (r.luxuryVisits||=[]).push(today);career.addTime(25);g.changed('Luxury preview hosted.');this.phone('deal');
        }));
      }
      extra+='<p>Brad · '+Math.max(0,4-career.state.ledger.filter(l=>l.kind==='brad-visit' && l.date===career.day.index).length)+'/4 coaching visits left today · Grand Rapids office.</p>';
      if(g.world.showDog && ['booked','tour'].includes(r.stage))extra+='<p>Dog at the showing · '+(g.world.showDog.calm?'Relaxed in the yard. The setback leaves room to play.':'Ears back near the street. Listen for traffic before judging the yard.')+'</p>';
      if(g.world.showDog && !r.dogTreat && ['booked','tour'].includes(r.stage))actions.push(button('Give the dog a treat · $2',()=>{if(career.state.cash<2 || Math.hypot(g.player.x-site.x,g.player.z-site.z)>18){this.notice('Meet the dog by the house with $2.');return;}r.dogTreat=true;career.state.cash-=2;career.state.ledger.push({kind:'dog-treat',label:'Showing dog treat',amount:-2,day:career.state.minute});g.changed('The dog wags its tail and stays close.');this.phone('deal');}));
      if(g.world.showingIntro?.id===ND.visitors[f.id]?.id){const line=g.world.showingIntro;actions.push(button('Replay showing introduction · '+line.name,()=>{this.dialog(line.name,[line.text],[button('Replay voice',()=>g.sound.say(line.text,line.id)),button('Stop voice',()=>g.sound.stopVoice()),button('Back to file',()=>this.phone('deal'))]);g.sound.say(line.text,line.id);}));}
      if(r.recovery){
        const steps=['Listen to the buyer without pitching','Check one concern against a written record','Call back with the documented answer'];
        extra+='<p>Broker recovery · '+r.recovery.length+'/3</p>';
        if(r.recovery.length<3)actions.push(button(steps[r.recovery.length]+' · 5 min',()=>{const index=r.recovery.length;if(index>=3)return;r.recovery.push(steps[index]);career.addTime(5);career.trust(2,steps[index]);g.changed();this.phone('deal');}));
      }
      if(f.brief?.title==='Old teacher' && r.stage==='tour' && !r.reunion)actions.push(button('Remember the old classroom · +3 trust',()=>{if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>20){this.notice('Meet at the house.');return;}r.reunion=true;career.trust(3,'A former teacher remembered your kindness.');g.changed();this.dialog(f.client,['I still have that hand-drawn floor plan from your school project. Look at you now.'],[button('Back to the showing',()=>this.close())]);}));
      if(f.brief?.title==='Old friend' && ['schedule','tour','offer'].includes(r.stage))actions.push(button('Practice a counter with your friend · no stakes',()=>{
        this.dialog('Negotiation practice',['List '+money(f.list)+' · The buyer can spend '+money(f.limit)+'. How would you open?'],[button('Start with a comparable price',()=>this.dialog(f.client,['That gives us a reason for the price and room to respond.'],[button('Back to file',()=>this.phone('deal'))])),button('Offer the entire approval',()=>this.dialog(f.client,['That uses up the whole budget without testing the seller’s position. Try again.'],[button('Back to practice file',()=>this.phone('deal'))]))]);
      }));
      const soup=career.state.ledger.find(l=>l.kind==='pantry' && l.item==='soup' && !l.used);
      if(soup && !['lead','closed','lost'].includes(r.stage))actions.push(button('Give trail soup · +2 trust',()=>{if(soup.used)return;soup.used=true;career.trust(2,'The client enjoyed your trail soup.');g.changed();this.phone('deal');}));
      const pie=career.state.ledger.find(l=>l.kind==='pantry' && l.item==='pie' && !l.used);
      if(pie && r.stage==='sign')actions.push(button('Give the closing berry pie · +3 trust',()=>{if(pie.used)return;pie.used=true;career.trust(3,'Shared a homemade berry pie at closing.');g.changed();this.phone('deal');}));
      if(['schedule','booked','tour','offer'].includes(r.stage) && !r.golfGuest)actions.push(button('Invite client to Eagle Ridge · $25, 2 hours',()=>{if(career.state.cash<25){this.notice('Client golf costs $25.');return;}career.state.cash-=25;career.state.ledger.push({kind:'client-golf',label:'Client golf outing',amount:-25,day:career.state.minute});career.addTime(120);r.golfGuest=true;g.changed('Client will join your next three-hole round.');g.setGPS('golf-eagle',true);}));
      if(career.day.flyerDrops?.length)extra+='<label>Flyer route · '+career.day.flyerDrops.length+'/10 <progress max="10" value="'+career.day.flyerDrops.length+'"></progress></label>';
      if(r.stage==='lead' && !r.placedSign)actions.push(button('Install the yard sign · earn $15',()=>{
        if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>18){g.setGPS(site.id,true);return;}r.placedSign=true;g.world.freshSign={site,start:g.seconds};career.state.cash+=15;career.state.ledger.push({kind:'placed-sign',label:site.name+' yard sign',site:f.id,amount:15,day:career.state.minute});g.changed('For-sale sign installed · $15');this.close();
      }));
      if(r.stage==='booked')extra+='<p>Showing file · Lockbox code '+String(1000+Math.abs(f.list+site.houseNumber*17)%9000)+'</p>';
      if(f.category==='Vacant land' && !r.keyFound)actions.push(button('Search for the survey office key',()=>{
        if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>20){g.setGPS(site.id,true);return;}
        this.keyHunt();
      }));
      if(['schedule','booked'].includes(r.stage) && !r.tidied)actions.push(button('Tidy the listing · +2 trust',()=>{
        if(Math.hypot(g.player.x-site.x,g.player.z-site.z)>18){g.setGPS(site.id,true);return;}this.tidyListing();
      }));
      if(r.stage==='offer' && !seller)actions.push(button('What-if calculator',()=>this.offerCalculator(()=>this.phone('deal'))));
      if(f.side!=='seller' && r.stage==='lead')actions.push(button('Match buyer to available homes',()=>{
        const choices=ND.files.filter(other=>(!r.oneLevelFilter || (other.oneLevel??['ramble','cabin','hoyt'].includes(other.id))) && other.id!==f.id && other.side!=='seller' && career.state.files[other.id].stage==='lead' && other.list<=(f.brief?.title==='Starter-home couple'?Math.min(f.limit,199999):f.limit*1.10));
        this.dialog('Find a fit for '+f.client,['Priority · '+career.clientPriority()+'. Current home · '+career.homeFit(f.id)+'/5. Compare alternate homes near the approval ceiling.'],[...choices.map(other=>button(g.world.features[other.id].name+' · '+money(other.list)+' · '+career.homeFit(other.id)+'/5',()=>{if(career.matchHome(other.id))g.changed('Buyer file reassigned to the selected home.');this.phone('deal');})),button('Keep current home',()=>this.phone('deal'))]);
      }));
      if(f.side!=='seller' && ['lead','schedule','booked','tour'].includes(r.stage))extra+='<p>Client priority · '+escape(career.clientPriority())+' · '+(r.fit||career.homeFit(f.id))+'/5 fit</p>';
      if(['lead','schedule','booked','tour'].includes(r.stage))actions.push(button('Defect difficulty · '+(g.comfort.defects||'Standard'),()=>{
        this.dialog('Defect difficulty',['Easy identifies concern types, Standard preserves the full clue, and Hard asks you to take a closer look.'],['Easy','Standard','Hard'].map(mode=>button(mode,()=>{g.comfort.defects=mode;
          try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}
          this.phone('deal');})));
      }));
      if(r.stage==='offer' && !r.round)actions.push(button('Negotiation difficulty · '+career.negotiationDifficulty,()=>{
        const levels=['Standard','Tough','Cutthroat'];
        this.dialog('Seller difficulty',['Standard uses normal concessions. Tough sellers concede less and set an earlier deadline. Cutthroat also brings a competing agent.'],levels.map(level=>button(level,()=>{
          career.setDifficulty(level);g.changed('Negotiation difficulty · '+level);this.phone('deal');
        },level===career.negotiationDifficulty)));
      }));
      if (['offer','counter'].includes(r.stage)) actions.push(button('Walk away · −3 trust',() => this.withdrawDeal()));
      if(r.stage==='lost' && !seller && !r.backup && !r.backupActivated){
        actions.push(button('Register a backup offer',()=>{
          if(r.stage!=='lost' || r.backup)return;r.backup=true;r.backupAt=career.nextWorkday+60;r.nextAt=r.backupAt+1440;
          g.changed('Backup registered · check your phone tomorrow');this.phone('deal');
        }));
      }
      if (r.stage === 'inspection') {
        extra = '<p>Contract at '+money(r.price)+'. Meet the inspector at the property '+time(r.inspectAt,true)+'.</p>';
        if (!r.inspectionBriefed) actions.push(button('Brief the inspector',() => this.briefInspector()));
        actions.push(navigate(f.id,'Route to inspection'));
      }
      if (r.stage === 'title') {
        extra = '<p>'+escape(r.inspection)+'. Bring the inspection addendum and signed contract back to the office.</p>';
        if(r.repairRounds)extra+='<p>Repair agreement · '+r.repairRounds+' negotiation round used.</p>';
        extra+='<dl class="details"><div><dt>Contract price</dt><dd>'+money(r.price)+'</dd></div><div><dt>Inspection credit</dt><dd>'+(Number.isFinite(r.inspectionCredit)?money(r.inspectionCredit):'Included in total credits')+'</dd></div><div><dt>Total contracted credits</dt><dd>'+money(r.credit)+'</dd></div></dl>';
        actions.push(navigate('office','Route to office'));
      }
      if (r.stage === 'sign') {
        const { spendable,bonus } = career.payout();
        extra = '<p>Title and lender review are complete. Closing is at the North Desk '+time(r.closeAt,true)+'.</p>'+
          '<p class="detail">Projected payout '+money(spendable)+(bonus?' including a '+money(bonus)+' client-trust bonus.':'.')+'</p>';
        actions.push(navigate('office','Route to closing'),navigate(f.id,f.id==='cabin'?'Close by the cabin fireplace':'Close at the property kitchen'));
      }
      if(r.stage==='lost' && r.contest?.status==='lost' && !r.contest.recovery)actions.push(button('Win back this file · $100',()=>this.recoveryPitch()));
      if(r.poach?.status==='open' && !['closed','lost'].includes(r.stage)){
        extra+='<p class="day-brief">'+escape(r.poach.agent)+' from Split Pine called your client.</p>';
        actions.push(button('Defend client relationship · 10 min',()=>this.poachCall()));
      }
      if (r.stage === 'closed') extra = '<p>'+money(r.price)+' closed · '+money(r.credit)+' seller credit.</p>'+
        (Number.isFinite(r.nextAt) ? '<p class="detail">The SOLD sign is up. A new lead comes in at this address '+time(r.nextAt,true)+'.</p>' : '');
      if (r.stage === 'lost') extra = '<span class="withdrawn-mark">File withdrawn</span><p>'+escape(r.outcome)+'</p><p class="detail">A new inquiry comes in '+time(r.nextAt,true)+'.</p>'+
        this.negotiationLog(r);
      extra+='<p>'+escape(career.role(f.advisor))+' · Office ext. '+(201+ND.roster.findIndex(p=>p.id===f.advisor))+'</p>';
      if(r.contactLog?.length)extra+='<details><summary>Contact history</summary>'+r.contactLog.slice(-10).reverse().map(e=>'<p>'+escape(time(e.at,true)+' · '+e.kind+' · '+e.person)+'</p>').join('')+'</details>';
      if (!['lead','closed','lost'].includes(r.stage)) {
        actions.push(button('Call '+career.role(f.advisor),() => this.person(f.advisor,true,true)));
      }
      const details = [[ 'List price', money(seller?(r.ask||f.list):f.list) ],['Comparable sales',money(f.low)+'–'+money(f.high)]];
      if(['offer','counter'].includes(r.stage) && r.competition && !r.competition.responded)details.push([career.negotiationDifficulty==='Cutthroat'?'Split Pine competing bid':'Competing offer',money(r.competition.amount)+' · '+Math.max(0,Math.ceil(r.competition.until-career.state.minute))+' game minutes to respond']);
      if(['offer','counter'].includes(r.stage) && Number.isFinite(r.decisionAt))details.push(['Seller decision deadline',time(r.decisionAt,true)]);
      if(['offer','counter'].includes(r.stage) && !r.compReviewed){
        actions.push(button('Review a suggested comparison',()=>{
          const options=[['Recent similar home, same neighborhood',false],['Commercial building sold with a business',true],['Similar home with one extra bedroom',false]];
          this.dialog('Which sale would you exclude?',options.map(([name])=>name),options.map(([name,correct])=>button(name,()=>{
            if(r.compReviewed)return;r.compReviewed=true;
            if(correct)career.trust(2,'You kept the business sale out of the home valuation.');
            g.changed(correct?'Commercial income and equipment distort this comparison. +2 trust.':'The commercial sale included business value.');this.phone('deal');
          })));
        }));
      }
      if(['offer','counter','market'].includes(r.stage))details.push(['Agent commission',(f.fee*.70*100*(r.lakefront?1.20:1)*(r.quality===5?1.10:1)*(r.contest?.status==='won'?1.10:1)*(r.backupActivated?1.10:1)).toFixed(3).replace(/0+$/,'')+'% before any trust bonus'],['File agreement',(f.fee*100).toFixed(2)+'% brokerage fee × 70% agent share. Each listing has its own negotiated fee.']);
      if (!seller) details.push(['Buyer approval',money(f.limit)],['Seller personality',career.sellerStyle]);
      if(!['lost','closed'].includes(r.stage)){
        const estimate=career.payout(r.price||r.counter||f.list);details.push(['Projected payout',money(estimate.spendable)+' after withholding at current trust']);
      }
      details.push(['Stage',status[r.stage]],[seller?'Seller trust':'Buyer trust',r.trust+' / 100']);
      if(r.backupActivated)details.push(['Backup offer','Activated · 10% rescue commission bonus']);
      const photos=career.state.ledger.filter(l=>l.kind==='inspection-photo' && l.item.startsWith('evidence-'+career.visitorKey()+'-'));
      if(r.secondFinding)details.push(['Independent inspection',r.secondFinding]);
      if(photos.length)extra+=photos.map(p=>'<figure class="listing-cover"><img alt="Inspection evidence" src="'+escape(p.photo)+'"><figcaption>'+escape(p.label)+'</figcaption></figure>').join('');
      if(r.clientMood)details.push(['Client mood',r.clientMood]);
      if(career.owns('truck') && f.id==='cabin' && r.stage==='lead' && !r.rural)actions.push(button('Request rural truck-access listing',()=>{if(career.requestRural()){g.changed('Rural file received');this.phone('deal');}}));
      if(r.coffeeMeeting)details.push(['Meeting coffee','Delivered · once per file']);
      if(!seller && ['offer','counter'].includes(r.stage))details.push(['Seller mood',career.sellerMood+'/100 · '+(career.sellerMood<40?'Guarded':career.sellerMood>65?'Receptive':'Listening')]);
      let compChart='';
      if(['offer','counter'].includes(r.stage)){
        const benchmarks=[['Low comparable',f.low],['Midpoint of comparable range',(f.low+f.high)/2],['High comparable',f.high],['Subject asking price',r.ask||f.list]];
        const ceiling=Math.max(...benchmarks.map(b=>b[1]));
        compChart='<figure class="comp-chart"><figcaption>Local comparable sales</figcaption>'+benchmarks.map(([name,value])=>'<div><span>'+name+'</span><meter min="0" max="'+ceiling+'" value="'+value+'"></meter><b>'+money(Math.round(value))+'</b></div>').join('')+'</figure>';
      }
      const html = '<div class="message"><span class="contact">'+escape(f.contact)+'</span><h3>'+escape(site.name)+
        '</h3><p>'+escape(site.town+' · '+site.road.segment.name+' · '+(f.category?f.category+(f.category==='Foreclosure'?' · +15% commission, −8 trust for a missed defect':'')+' · ':'')+(f.category==='Vacant land'?'Survey office & marked parcel':f.beds))+'</p>'+photo+
        '<p>'+escape(f.intake)+'</p><small>'+f.notes.length+' walkthrough observations · about '+(f.notes.length*2)+' minutes</small></div>'+
        '<dl class="details">'+details.map(([key,val])=>'<div><dt>'+escape(key)+'</dt><dd>'+escape(val)+'</dd></div>').join('')+
        '</dl>'+compChart+(career.recentTrust.has(r)?'<p class="detail">'+escape(career.recentTrust.get(r))+'</p>':'')+extra+this.actions(actions);
      return { html:html+((r.stage==='lost' || ['inspection','title','sign','closed'].includes(r.stage))?this.negotiationLog(r):''), actions };
    }

    submitOffer(event,form) {
      event.preventDefault();
      const data = new FormData(form);
      const g = this.game;
      g.career.record.offerTerm=data.get('term');g.career.record.financing=data.get('financing')==='waive'?'waive':'protected';
      const result = g.career.offer(Number(data.get('price')),Number(data.get('credit')),Number(data.get('escalation')||0));
      if (result.result === 'invalid' || result.result==='outbid') {
        const error = form.querySelector('.form-error');
        error.textContent = result.result==='outbid'?'The seller has a competing net offer of '+money(result.amount)+'. Match it, improve it, or walk away.':'Check the offer price and the buyer’s approved limit.';
        error.hidden = false;
        return;
      }
      const message = {
        accepted: () => 'Offer accepted. '+(result.reason?result.reason+' ':'')+this.dealLine(false,result.delta)+' Inspection scheduled.',
        counter: () => 'The seller countered at '+money(result.counter)+(result.final ? ' and says it is final.' : '.'),
        firm: () => 'The seller is holding at '+money(result.counter)+'. Three very low offers end negotiations.',
        walked: () => result.reason+(result.lost ? ' · −'+result.lost+' trust' : ''),
      }[result.result]();
      g.changed(message,result.result==='accepted'?'booking':undefined);
      this.phone('deal');
    }

    dealLine(seller, delta) {
      const mood = delta>=6 ? (seller ? 'Your client is pleased with the sale price.' : 'Your buyer is pleased with the price.') :
        delta>0 ? 'Solid price.' : seller ? 'Your client left money on the table.' : 'Your client paid more than they needed to.';
      return mood+(delta ? ' '+(delta>0?'+':'−')+Math.abs(delta)+' trust.' : '');
    }

    acceptCounter() {
      const g = this.game;
      const result = g.career.acceptCounter();
      if (result) g.changed('Offer accepted. '+this.dealLine(g.career.file.side==='seller',result.delta)+' Inspection scheduled.','booking');
      else g.changed('Your seller declined to accept at that amount.');
      this.phone('deal');
    }

    withdrawDeal(fromInspection = false) {
      const g = this.game;
      this.dialog('Close this file?',[
        fromInspection ? 'Your buyer can use the inspection contingency to end the contract.' :
          'You’ll end this negotiation and move on to another client.',
        fromInspection?'Using the inspection contingency preserves trust.':'Ending this negotiation costs 3 trust. There is no payout.',
      ],[
        button('Close file',() => {
          const reason = fromInspection ? 'The buyer withdrew under the inspection contingency.' : 'You closed this file during negotiations.';
          const comeback=!fromInspection && g.career.file.side!=='seller' && ND.rng(g.career.state.seed ^ g.career.file.list ^ Math.floor(g.career.state.minute))()<.42;
          g.career.loseDeal(reason,fromInspection?0:-3);
          if(comeback)g.career.record.returnAt=g.career.nextWorkday;
          g.clearRoute();
          g.changed(reason);
          this.phone('deal');
        },true),
        button('Keep working the deal',() => fromInspection ? this.inspection() : this.phone('deal')),
      ]);
    }

    delegate() {
      const g = this.game;
      const c = g.career;
      const agent = c.role(c.coveringAgent);
      this.dialog('Cover this showing?',[
        agent+' can meet '+c.file.client+' at '+time(c.record.showAt,true)+' and send notes 25 minutes later.',
        'You’ll have time for another client. A teammate’s walkthrough earns less trust than a good walkthrough you lead.',
      ],[
        button('Hand off the showing',() => {
          const handedOff = c.delegateShowing();
          if (handedOff) g.clearRoute();
          g.changed(handedOff ? agent+' is covering the showing.' : agent+' is booked during that window.');
          if (!handedOff) return this.phone('deal');
          const others=ND.files.filter(f=>f!==c.file && ['lead','schedule','offer','title'].includes(c.state.files[f.id].stage));
          this.dialog('Your showing is covered',[agent+' will send notes after the appointment. Pick another file to work now.'],[
            ...others.map(f=>button(f.client+' · '+status[c.state.files[f.id].stage],()=>{c.select(f.id);g.changed();this.phone('deal');})),
            button('Back to inbox',()=>this.phone('inbox'))]);
        },true),
        button('Keep the showing',() => this.phone('deal')),
      ]);
    }

    negotiationLog(r) {
      if (!Array.isArray(r.log) || !r.log.length) return ['offer','counter','market'].includes(r.stage)?'<p class="detail">Negotiation log · No offers submitted yet.</p>':'';
      const who = { you:'You', seller:'Seller', buyer:'Buyer' };
      const label = (entry) => who[entry.by]+({ list:' listed at', hold:' held at', final:' final', accept:' accepted', new:' (new buyer)' }[entry.kind]||'');
      const history=r.log;
      const settled=r.price>0 && !['offer','counter','market','lost'].includes(r.stage);
      const outcome=r.stage==='lost'?'<p class="withdrawn-file">Offer withdrawn</p>':settled?'<p class="agreement-file">✓ Agreed · '+money(r.price)+'<small>Total agreed credits '+money(r.credit??0)+'</small></p>':'';
      return outcome+'<ol class="nego-log" aria-label="Negotiation">'+history.map((entry,i)=>{
        const prev=history[i-1],delta=prev?entry.amount-prev.amount:0;
        const change=prev?(delta?(delta>0?'↑ +':'↓ −')+money(Math.abs(delta)):'Price held'):'Opening terms';
        return '<li class="'+escape(entry.by)+(entry.kind==='accept'?' signed':'')+'"><span>'+escape(label(entry))+'</span><strong>'+money(entry.amount)+
          '</strong><small class="'+(prev && !delta?'unchanged':'')+'">'+change+'</small><small class="'+(prev && (entry.credit||0)===(prev.credit||0)?'unchanged':'')+'">Trust '+(entry.trustDelta>0?'+':'')+(entry.trustDelta||0)+' · Seller costs '+money(entry.credit||0)+(prev && (entry.credit||0)!==(prev.credit||0)?' (was '+money(prev.credit||0)+')':'')+'</small></li>';
      }).join('')+'</ol>';
    }

    monthlyBills(month){
      const c=this.game.career,entries=c.state.ledger.filter(l=>Math.floor(l.day/(30*1440))===month);
      const expenses=entries.filter(l=>l.kind!=='fund-transfer' && l.amount<0),lines=expenses.map(l=>time(l.day,true)+' · '+l.label+' · '+money(-l.amount));
      const income=entries.filter(l=>l.amount>0 && l.kind!=='opening').reduce((sum,l)=>sum+l.amount,0),out=expenses.reduce((sum,l)=>sum-l.amount,0);
      lines.unshift('Business income '+money(income)+' · Outgoing '+money(out)+' · Net '+money(income-out));
      const current=Math.floor(c.day.index/30),actions=[button('Back to Ledger',()=>this.phone('ledger'))];
      if(month>0)actions.push(button('Previous month',()=>this.monthlyBills(month-1)));
      if(month<current)actions.push(button('Next month',()=>this.monthlyBills(month+1)));
      this.dialog('Bills · Month '+(month+1),lines.length?lines:['No expenses recorded this month.'],actions);
    }

    offerCalculator(back){
      const c=this.game.career,f=c.file,low=Math.max(0,f.low-15000),high=f.limit;
      const actions=[button('Back',back)];
      this.show('Offer calculator','dialog','<label>Hypothetical offer <input id="what-if-price" type="range" step="250" min="'+low+'" max="'+high+'" value="'+Math.min(f.list,high)+'"></label><output id="what-if-result" aria-live="polite"></output>'+this.actions(actions));
      this.listen(actions);const slider=byId('what-if-price'),out=byId('what-if-result');
      const draw=()=>{const p=+slider.value,trust=ND.clamp(c.record.trust+c.offerTrust(p,0),0,100),pay=c.payout(p,trust);out.textContent=money(p)+' offer · '+trust+'/100 trust if accepted · '+money(pay.commission)+' commission and '+money(pay.bonus)+' bonus.';};
      slider.oninput=draw;draw();
    }

    dealStory(receipt){
      const town=this.game.world.features[receipt.id].town;
      const c=this.game.career,r=c.state.files[receipt.id],moves=(r.log||[]).filter(l=>l.by==='you' && l.kind!=='accept');
      const defects=c.file.notes.filter(n=>n[3] && r.flags?.includes(n[0])).map(n=>n[1]);
      const offer=moves.length?' We started at '+money(moves[0].amount)+' and submitted '+moves.length+' offer'+(moves.length===1?'':'s')+'.':'';
      return receipt.client+' closed in '+town+' at '+money(receipt.price)+'.'+offer+' The walkthrough flagged '+(defects.join(' and ')||'no major defect')+'. The inspection credit was '+money(receipt.credit)+'. Final client trust was '+receipt.trust+'/100. The office earned '+money(receipt.earned)+'.';
    }

    celebrate(s) {
      const g = this.game;
      const site = g.world.features[s.id];
      const reduce = g.comfort.noFlashes || g.comfort.quietRewards || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const front=ND.listingPhotos[s.id][0],photo='<img class="closed-photo" src="'+front.src+'" alt="'+escape(front.name)+'">';
      const keys = '<svg class="keys-svg" viewBox="0 0 240 100" aria-hidden="true">'+
        '<rect x="0" y="52" width="44" height="24" rx="7" fill="#43574a"/><ellipse cx="56" cy="62" rx="17" ry="12" fill="#cc9a77"/>'+
        '<rect x="196" y="48" width="44" height="24" rx="7" fill="#6c5a7a"/><ellipse cx="184" cy="58" rx="17" ry="12" fill="#b97d5c"/>'+
        '<g class="key"><circle cx="0" cy="0" r="11" fill="none" stroke="#f1ca88" stroke-width="5"/>'+
        '<rect x="9" y="-3.5" width="40" height="7" rx="2" fill="#f1ca88"/><rect x="38" y="2" width="6" height="9" fill="#f1ca88"/>'+
        '<rect x="28" y="2" width="5" height="7" fill="#f1ca88"/><path d="M-8 8 L-8 24 L8 24 L8 8 L0 1 Z" fill="#e3725f"/></g></svg>';
      const thanks={ramble:'I can already picture that first morning in my own kitchen. Thank you for checking the basement with me.',
        cabin:'We waited a long time for a place by the water. Now we know exactly what comes with it.',
        range:'You looked past fresh paint and helped me understand the work. That’s what I needed.',
        hoyt:'I wanted a clean handover for the next owner. We got there together.',
        duluth:'That view was the easy part. Thanks for helping me make sense of everything else.'};
      const thankYou=g.career.state.deals[s.id]?.gen?'Thanks for staying with me from our first visit to closing day. '+site.name+' has a new chapter.':thanks[s.id];
      if(g.career.record.holidayDue && g.career.state.minute<=g.career.record.holidayDue)g.ui.notice('Home for Christmas · The family opens the ribboned gift under the porch lights.');
      const rate=s.trust>=90?10:s.trust>=80?6:s.trust>=70?3:0;
      const stats = [['Trust bonus formula',rate+'% of gross brokerage fee at '+s.trust+' trust. Agent commission is 70% of gross.'],['Client referral',(s.referralEarned?'Received':'No referral this time')+' · '+Math.round(s.referralOdds*100)+'% chance'],['Sale price',money(s.price)],['Commission',money(s.commission)],
        ['Trust bonus',s.bonus ? money(s.bonus) : 'None this time'],['Client trust',s.trust+' / 100'],
        ['Career closings',String(s.totalClosed)],['Career volume',money(s.volume)],['Commission advance repaid',money(s.repaid||0)],['Reserved for quarterly taxes',money(s.withheld||0)+' · 20% of agent commission'],['Cash after payout',money(s.cashAfter)]];
      const next=ND.careerRanks[g.career.rankIndex+1];
      if(g.career.record.joint){stats.push(['Joint closing','Alex Reed and North Desk shared the brokerage commission 50/50.']);g.world.jointCelebration={end:g.seconds+8,point:{...g.player},site};}
      if(next)stats.push(['Next · '+next.title,Math.max(0,next.closings-s.totalClosed)+' more closings and '+money(Math.max(0,next.volume-s.volume))+' more volume · '+next.unlock]);
      const actions = [button('Keep payout in cash',() => this.close()),button('Spend on an office upgrade',()=>this.phone('ledger')),button('Invest payout · '+money(s.earned),()=>{
        const paid=g.career.transferFund('investment',s.earned);g.changed(paid?'Payout moved to your investment account.':'Insufficient cash for this transfer.');this.phone('ledger');
      }),button('Back to work',() => this.close(),true),button('See ledger',() => this.phone('ledger'))];
      actions.push(button('Post SOLD photo to office feed',()=>{
        const state=g.career.state,photoId='sold-'+s.totalClosed;
        if(state.ledger.some(l=>l.kind==='office-post' && l.item===photoId)){this.notice('Your SOLD photo is already posted.');return;}
        state.ledger.push({kind:'office-post',item:photoId,label:'SOLD · '+s.client,followers:10,amount:0,day:state.minute});
        g.changed('Posted to the North Desk feed · +10 local followers');this.phone('inbox');
      }));
      const losses=[...g.career.state.recaps,g.career.day].flatMap(d=>d.trustLog||[]).filter(l=>l.client===s.client && /^[−-]/.test(l.line));
      const story=this.dealStory(s)+(losses.length?' One setback was '+losses.at(-1).line+'.':'');
      if(losses.length)stats.push(['What went wrong',losses.at(-1).line]);
      actions.push(button('Copy deal story',async()=>{
        try{await navigator.clipboard.writeText(story);this.notice('Deal story copied.');}
        catch{this.dialog('Your deal story',[story],[button('Back to work',()=>this.close())]);}
      }));
      if(s.promotions?.length)actions.push(button('Attend office promotion',()=>{
        this.close();const office=g.world.features.office,point=office.deskApproach;
        if(g.world.level)g.changeLevel(g.world.level.site,null);
        Object.assign(g.player,point,{yaw:office.yaw});g.world.warm(point.x,point.z);
        g.world.meetingUntil=g.seconds+7;g.sound.applause();
        g.scenicPhoto({id:'rank-'+g.career.rankIndex,name:s.promotions.at(-1).title+' promotion',closing:true});
        this.dialog('Office promotion',[g.career.role('liz')+' calls the team together.','Congratulations on earning '+s.promotions.at(-1).title+'.',s.promotions.at(-1).unlock],[button('Back to work',()=>this.close())],'liz');
      }));
      const week=Math.floor(g.career.day.index/7),board=g.career.rivalSales(week*7,(week+1)*7);
      stats.push(['Weekly offices after this closing','North Desk '+board.office.closings+' · '+money(board.office.volume)+' / Split Pine '+board.pines.closings+' · '+money(board.pines.volume)]);
      actions.push(button('Live office standings',()=>this.rivalBoard()));
      const nextLead=ND.files.find(file=>file.id!==s.id && g.career.state.files[file.id]?.stage==='lead');
      if(nextLead){
        const hook=(!g.career.state.deals[nextLead.id]?.gen && {cabin:'The buyers need a clear answer on the well, septic, and shared lane.',range:'The buyer can handle cosmetics. The roof, wiring, and floor still need a specialist’s eye.',hoyt:'The seller wants the house listed from the furnace records and the rear door.',duluth:'The buyers need the retaining wall and the shared driveway checked.'}[nextLead.id])||nextLead.intake;
        actions.unshift(button('Open next inquiry · '+nextLead.client,()=>{g.career.select(nextLead.id);g.changed();this.phone('deal');},true));
        stats.push(['Next inquiry',nextLead.client+' · '+hook]);
      }
      if(s.totalClosed===1)actions.push(button('Rate this build',()=>this.rateBuild()));
      const html = '<div class="celebrate"><canvas class="confetti" aria-hidden="true"></canvas>'+
        '<div class="sold-hero">'+photo+'<div class="sold-stamp">SOLD</div></div>'+
        (s.promotions||[]).map(rank=>'<section class="day-brief"><strong>Promoted to '+escape(rank.title)+'</strong><p>Unlocked · '+escape(rank.unlock)+'</p></section>').join('')+
        '<h3>'+escape(site.name)+'</h3><blockquote>'+escape(s.client)+' · “'+escape(thankYou)+'”</blockquote><p class="detail">'+escape(site.town)+' · '+(s.side==='seller' ? 'Listing sold' : 'Purchase closed')+'</p>'+
        '<div class="keys-handoff">'+keys+'<p>'+escape(s.client)+(s.side==='seller' ? (/ and | & /i.test(s.client)?' hand over the keys.':' hands over the keys.') : (/ and | & /i.test(s.client)?' get the keys.':' gets the keys.'))+'</p></div>'+
        '<div class="cash-tick"><small>Your ledger</small><strong data-cash>'+money(s.cashAfter)+'</strong>'+
        '<span>+'+money(s.earned)+(s.bonus ? ' with trust bonus' : '')+'</span></div>'+
        '<p class="detail">Liz · The signed file is in. Good work bringing this one home.</p><dl class="details">'+stats.map(([key,val])=>'<div><dt>'+escape(key)+'</dt><dd>'+escape(val)+'</dd></div>').join('')+'</dl>'+
        '<p class="detail">The SOLD sign goes up out front. This address can receive another client after '+time(s.nextAt,true)+'.</p>'+
        this.actions(actions)+'</div>';
      clearTimeout(this.toastTimer);
      byId('toast').hidden = true;
      this.show('Closed!','celebrate',html);
      const page=document.createElement('section');page.className='signed-page';
      const light=g.renderer.sunDirection||[1,1,0],office=g.world.features.office;
      const localSun=light[0]*Math.cos(office.yaw)+light[2]*Math.sin(office.yaw);
      page.style.backgroundImage='linear-gradient('+(localSun<0?100:260)+'deg,#fff9e599,transparent 65%)';
      const feeShare=s.earned?Math.round(100*s.commission/s.earned):0;
      page.innerHTML='<small>COMPLETED TRANSACTION</small><h3>'+escape(site.name)+'</h3><p>'+escape(site.road.segment.name+' · '+site.town)+'</p>'+
        '<div class="fee-strip" style="--commission:'+feeShare+'%"></div><dl><dt>Commission</dt><dd>'+money(s.commission)+'</dd><dt>Trust bonus</dt><dd>'+money(s.bonus||0)+'</dd><dt>Tax reserve</dt><dd>−'+money(s.withheld||0)+'</dd><dt>Spendable payout</dt><dd>'+money(s.earned)+'</dd></dl>'+
        '<p class="signature">'+escape(s.client)+'</p><p class="signature">'+escape(ND.agents[g.player.agent].name)+'</p>';
      this.content.querySelector('.cash-tick').after(page);
      const completed=ND.files.filter(f=>g.career.state.files[f.id]?.stage==='closed');
      if(completed.length>=ND.files.length){
        const postcard=document.createElement('figure');postcard.className='survey-image region-card';
        const image=document.createElement('img'),caption=document.createElement('figcaption');
        image.src=ND.listingPhotos.duluth.find(p=>p.id==='lake').src;image.alt='Pokegama Lake from the road';
        caption.textContent='Northland tour complete · Grand Rapids to Duluth';postcard.append(image,caption);page.after(postcard);
      }
      this.listen(actions);
      g.sound.celebrate?.();if(g.sound.enabled && g.sound.volume>0 && globalThis.speechSynthesis && typeof SpeechSynthesisUtterance!=='undefined'){const paid=new SpeechSynthesisUtterance('Payout '+money(s.earned));paid.volume=g.sound.volume;speechSynthesis.speak(paid);}
      if (reduce) return;
      const begin = performance.now();
      const canvas = this.content.querySelector('.confetti');
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(2,devicePixelRatio||1);
      canvas.width = Math.max(1,Math.round(box.width*ratio));
      canvas.height = Math.max(1,Math.round(box.height*ratio));
      const ink = canvas.getContext('2d');
      const colors = ['#f1ca88','#b3cdc0','#e3725f','#f4f0e4','#8fb3d9'];
      const bits = Array.from({length:110},(_,i) => ({
        x:canvas.width*Math.random(), y:-Math.random()*canvas.height*1.55,
        vx:(Math.random()-.5)*canvas.width*.10,vy:canvas.height*(.16+Math.random()*.11),
        spin:Math.random()*6, size:(4+Math.random()*5)*ratio, color:colors[i%colors.length],
      }));
      let previous = performance.now();
      const fall = (now) => {
        if (!canvas.isConnected) return;
        const dt = Math.min(.05,(now-previous)/1000);
        previous = now;
        const age = (now-begin)/1000;
        ink.clearRect(0,0,canvas.width,canvas.height);
        if(age<.45){requestAnimationFrame(fall);return;}
        ink.globalAlpha = Math.max(0,Math.min(1,(5-age)/.8));
        for (const bit of bits) {
          bit.vy += canvas.height*.062*dt;
          bit.vx *= 1-.9*dt;
          bit.x += bit.vx*dt;
          bit.y += bit.vy*dt;
          bit.spin += dt*9;
          ink.fillStyle = bit.color;
          ink.save();
          if(bit.x>canvas.width*.23 && bit.x<canvas.width*.77){ink.restore();continue;}
          ink.translate(bit.x,bit.y);
          ink.rotate(bit.spin);
          ink.fillRect(-bit.size/2,-bit.size/4,bit.size,bit.size/2);
          ink.restore();
        }
        if (age<5) requestAnimationFrame(fall);
        else ink.clearRect(0,0,canvas.width,canvas.height);
      };
      requestAnimationFrame(fall);
    }

    person(id, onPhone, advise = false) {
      if (id==='brother-malcolm') return this.brotherCash(onPhone);
      const g = this.game;
      const career = g.career;
      const f = career.file;
      const real = id === career.state.agent ? (id === 'malcolm' ? 'liz' : 'malcolm') : id;
      const person = ND.agents[real];
      career.meetPerson(person);
      const extension='Office ext. '+(201+ND.roster.findIndex(p=>p.id===real));
      const log=kind=>{
        (career.record.contactLog??=[]).push({kind,person:person.name,at:career.state.minute});
        g.save();
      };
      const textContact=()=>{log('Text sent');this.dialog(person.name,[extension,'Your appointment update was sent.'],[button('Back to phone',()=>this.phone('deal'))]);};
      if(onPhone)log('Call');
      if (real==='bridger' && onPhone) {
        this.dialog(person.name,['Bridger is unavailable...',extension],[button('Text appointment update',textContact),
          button('Back to phone',() => this.phone(advise?'deal':'team'),true),
        ]);
        return;
      }
      const relevant = advise || id === f.advisor;
      const actions = [];
      if(real==='liz' && !career.record.lizHelp && !['closed','lost'].includes(career.record.stage))actions.push(button('Ask Liz to prepare paperwork · save 5 min',()=>{career.record.lizHelp=true;g.changed('Liz prepared this file. Inspection paperwork takes five fewer minutes.');this.phone('deal');}));
      if(real==='joel')actions.push(button('Prepare a listing flyer',()=>{
        const lot=g.world.features[f.id],pic=ND.listingPhotos[f.id][0],body='<h1>'+escape(lot.name)+'</h1><p>'+escape(lot.town)+' · '+money(f.list)+'</p><img width="600" alt="Listing image" src="'+escape(pic.src)+'"><p>'+escape(f.beds)+'</p><p>North Desk · Fictional game listing</p>';
        const url=URL.createObjectURL(new Blob(['<!doctype html><meta charset="utf-8"><title>North Desk listing flyer</title>'+body],{type:'text/html'})),a=document.createElement('a');a.href=url;a.download=f.id+'-flyer.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);g.changed('Joel’s listing flyer is ready.');
      }));
      if(real==='scotty' && career.record.stage==='booked' && !career.record.coveredBy)actions.push(button('Ask Scotty to cover · $35',()=>{
        const r=career.record;if(career.state.minute>=r.showAt || r.coveredBy || career.showingConflict(r.showAt,'scotty') || career.state.cash<35){this.notice('Scotty needs an open calendar and the $35 fee before the appointment.');return;}
        r.coveredBy='scotty';career.state.cash-=35;career.state.ledger.push({kind:'showing-cover',label:'Scotty · showing coverage',amount:-35,day:career.state.minute});g.changed('Scotty has the showing. Your calendar is open.');this.phone('deal');
      }));
      const week=Math.floor(career.day.index/7);
      if(real==='tanya' && !career.state.ledger.some(l=>l.kind==='tanya-invite' && l.week===week))actions.push(button('Accept Tanya’s weekly rematch',()=>{career.state.ledger.push({kind:'tanya-invite',week,label:'Tanya’s weekly match',amount:0,day:career.state.minute});g.save();this.tagInvite();}));
      if(real==='parker')actions.push(button('Ask Parker to check your phone',()=>{
        const day=career.day.index,glitch=day%4===2 && !career.state.ledger.some(l=>l.kind==='phone-repair' && l.date===day);
        if(glitch)career.state.ledger.push({kind:'phone-repair',date:day,label:'Parker repaired the phone',amount:0,day:career.state.minute});
        g.changed();this.dialog(person.name,[glitch?'Your appointment reminders were doubling. I cleared the queue. Not every showing needs an encore.':'Signal and calendar look good. I even checked the button labeled “please don’t press.”'],[button('Back to Team',()=>this.phone('team'))]);
      }));
      if(real==='bridger' && !onPhone && !career.state.ledger.some(l=>l.kind==='bridger-tip' && l.week===week))actions.push(button('Ask for this week’s rival tip',()=>{career.state.ledger.push({kind:'bridger-tip',week,label:'Bridger’s weekly visit',amount:0,day:career.state.minute});g.changed();this.dialog(person.name,['Between us, Split Pine is '+career.rivalWeakness.label.toLowerCase()+' this week.'],[button('Back to work',()=>this.close())],real);}));
      for(const [topic,answer] of [['Ask about your work',person.title+' · '+person.line],['Ask about the active file',f.guidance],['Ask about the town',g.world.features[f.id].town+' · '+g.world.features[f.id].road.segment.name]])actions.push(button(topic,()=>this.dialog(person.name,[answer],[button('Continue conversation',()=>this.person(id,onPhone,advise))],real)));
      const visitToday=career.state.ledger.some(l=>l.kind==='staff-checkin' && l.person===real && l.date===career.day.index);
      if(!visitToday)actions.push(button('Catch up with '+person.short,()=>{if(!career.state.ledger.some(l=>l.kind==='staff-checkin' && l.person===real && l.date===career.day.index))career.state.ledger.push({kind:'staff-checkin',person:real,date:career.day.index,rapport:1,label:'Caught up with '+person.name,day:career.state.minute,amount:0});g.changed(career.relationship(real)+' · '+person.name);this.person(id,onPhone,advise);}));
      if(['liz','scotty'].includes(real) && !career.state.ledger.some(l=>l.kind==='staff-gift' && l.person===real && l.date===career.day.index))actions.push(button('Bring '+(real==='liz'?'coffee':'a donut')+' · $5',()=>{
        if(career.state.cash<5){this.notice('You need $5.');return;}career.state.cash-=5;career.state.ledger.push({kind:'staff-gift',person:real,rapport:2,date:career.day.index,label:'Gift for '+person.name,amount:-5,day:career.state.minute});g.changed(person.short+' appreciated the gift.');this.phone('team');
      }));
      if(career.state.ledger.some(l=>l.kind==='staff-party' && Math.floor(l.day/1440)===career.day.index))actions.push(button('Trade a party tip with '+person.short,()=>this.dialog(person.name,[person.tip||person.line,person.title+' · '+f.guidance],[button('Back to the party',()=>this.phone('team'))],real)));
      if(onPhone)actions.push(button('Text appointment update',textContact));
      if(onPhone && real==='jordan') {
        for(const [question,reply] of [
          ['Which repairs matter?',f.notes.find(n=>n[3])?.[2]||f.report],
          ['What do the comps support?','Comparable sales run from '+money(f.low)+' to '+money(f.high)+'. Check how condition compares.'],
          ['What is the client’s limit?',f.side==='seller'?f.guidance:'The buyer is approved to '+money(f.limit)+'. Leave room for repairs.']
        ]) actions.push(button(question,()=>{log(question);this.dialog(person.name,[reply],[button('Back to file',()=>this.phone('deal'))],real);}));
      }
      if (real === 'tanya' && !relevant) actions.push(button('Join Tanya’s laser tag',() => this.tagInvite(),true));
      if (relevant && !career.record.reviewed) {
        actions.push(button('Log file review',() => {
          career.review();
          g.changed('File review logged · client trust gained.');
          if (onPhone) this.phone('deal');
          else this.close();
        },true));
      }
      actions.push(button(onPhone ? 'Back to phone' : 'Back to work',() => onPhone ? this.phone(relevant ? 'deal' : 'team') : this.close()));
      const lines = ND.conversation(person,career,g.world.features[f.id]);
      if(career.day.index%2===0){const contested=ND.files.find(listing=>career.rivalListing(listing.id));if(contested)lines.push('Split Pine is showing '+g.world.features[contested.id].name+' in '+g.world.features[contested.id].town+' this week.');}
      if(Math.floor(career.state.minute%1440/60)<12)lines.push('Around the office today · '+career.event.title+'. '+career.event.detail);
      if(career.rankIndex>0)lines.push('Congratulations on making '+ND.careerRanks[career.rankIndex].title+'. '+(real==='liz'?'I saved your promotion note for the office board.':'The office has noticed your closings.'));
      const officeJob={liz:'I handle the title file and paperwork.',joel:'I create listing flyers and marketing pieces.',scotty:'I cover showings when the calendar overlaps.'};if(officeJob[real])lines.push(officeJob[real]);
      const staffActor=g.world.people.find(p=>p.id===real);if(staffActor?.routine)lines.push('Today · '+staffActor.routine+'.');
      if (real==='jordan' && !onPhone) lines.unshift('I’m checking the drainage and the foundation. Bring me any repair questions before you write.');
      if (relevant && (advise || !career.record.reviewed) && !lines.includes(f.guidance)) lines.push(f.guidance);
      if(!onPhone){const actor=g.world.people.find(p=>p.id===real);if(actor){actor.walking=false;actor.dwell=Math.max(actor.dwell||0,3);}}
      this.dialog(person.name,[person.title+(onPhone?' · '+extension:''),...lines],actions,real);
    }

    waitForBridger() {
      const g = this.game;
      const visit = g.career.bridgerVisit;
      if (!visit.late) return this.person('bridger',false);
      this.dialog('Bridger is running late',[
        'He was due at '+time(visit.scheduled,true)+'. His new ETA is '+time(visit.arrival,true)+'.',
      ],[
        button('Start without Bridger',()=>{
          this.close();
          if (g.propertyAppointment() && visit.site===g.career.file.id) {
            if(g.career.record.stage==='inspection')this.beginInspection();else this.lockbox();
          } else this.notice('Bridger has your message. You can keep working.');
        },true),
        button('Wait for Bridger',() => {
          g.career.advanceTo(visit.arrival);
          g.changed('Bridger finally arrived.');
          this.person('bridger',false);
        },true),
        button('Back to work',() => this.close()),
      ]);
    }

    brotherCash(onPhone = false) {
      const g=this.game;
      const c=g.career;
      const brother=ND.agents['brother-malcolm'];
      const playingBrother=c.state.agent===brother.id;
      const outstanding=c.floatAdjustment;
      const copies=[brother.title+'.',brother.line];
      const actions=[];
      if (outstanding) {
        const cash=money(Math.abs(outstanding.amount));
        copies.push('The ledger has a '+cash+' expense adjustment awaiting reconciliation.');
        if (c.state.cash>=outstanding.amount) {
          actions.push(button('Reconcile with Liz',() => {
            const reconciled=c.reconcileFloat();
            if (!reconciled) return;
            g.changed('Expense float reconciled.');
            this.brotherCash(onPhone);
          },true));
        }
      } else if (playingBrother && c.availableAllowance) {
        const cash=money(c.availableAllowance);
        copies.push('Liz approved a '+cash+' allowance for field expenses. The authorization is in the envelope.');
        actions.push(button('Record allowance',() => {
          const amount=c.expenseAllowance();
          if (!amount) return;
          g.changed(money(amount)+' approved for field expenses.');
          this.brotherCash();
        },true));
      } else {
        copies.push(onPhone ? 'You can find him near the spare desk at the Grand Rapids office.' :
          'He has the TV tuned to the local weather for everyone heading out to a showing.');
      }
      actions.push(button(onPhone?'Back to phone':'Back to work',() => onPhone ? this.phone('team') : this.close()));
      this.dialog(brother.name,copies,actions,brother.id);
    }

    fitSpare(){
      const g=this.game,c=g.career;
      if(!c.hasFlat){this.notice('All tires are ready to drive.');return;}
      const start=performance.now(),order=['Set the parking brake','Get the spare from the trunk','Fit and check the spare'];
      const step=i=>this.dialog('Roadside tire change',['Target time · 2 real minutes. Fitting the spare costs $0 and advances the workday 10 minutes. Step '+(i+1)+' of 3.'],[button(order[i],()=>{
        if(i<2){step(i+1);return;}
        if(!c.hasFlat)return;
        c.addTime(10);c.state.ledger.push({kind:'spare-fitted',item:c.activeVehicle,label:'Roadside spare fitted',amount:0,day:c.state.minute});this.close();g.changed('Spare fitted in '+Math.round((performance.now()-start)/1000)+' seconds.');
      },true),button('Leave for now',()=>this.close())]);
      step(0);
    }

    repairShop(){
      const g=this.game,c=g.career,cost=c.vehicleDamage*35;
      this.dialog('Body shop',[cost?'Restore the bodywork for '+money(cost)+'.':'Your vehicle is in good order.'],[
        ...(cost?[button('Pay '+money(cost),()=>{
          if(c.state.cash<cost){this.notice('Insufficient cash for bodywork.');return;}
          c.state.cash-=cost;c.state.ledger.push({kind:'vehicle-repaired',item:c.activeVehicle,label:'Bodywork',amount:-cost,day:c.state.minute});this.close();g.changed('Bodywork restored');
        },true)]:[]),button('Back',()=>this.close())]);
    }

    motorPool(){
      const g=this.game,c=g.career,vehicles=c.fleet,items=vehicles.filter(v=>!v.price || c.owns(v.id)).map(v=>v.id);
      const choices=items.map(i=>button(vehicles.find(v=>v.id===i).name+(i===c.activeVehicle?' · Active':''),()=>{
        if(c.selectVehicle(i))g.changed('Vehicle selected');this.motorPool();
      },i===c.activeVehicle));
      const condition=c.tripCondition(),lines=items.map(id=>{
        const fuel=id===c.activeVehicle?c.state.tank:c.state.ledger.findLast(l=>l.kind==='vehicle-fuel' && l.item===id)?.fuel??100;
        const vehicle=vehicles.find(v=>v.id===id),perMile=.36*vehicle.rate*(c.owns('tires')?.85:1)*.48;
        return vehicle.name+' · '+Math.round(fuel)+'% fuel · '+(condition.trips>=5?'Due for a wash':'Clean')+' · $'+perMile.toFixed(2)+'/mi base fuel cost';
      });
      for(const vehicle of vehicles.filter(v=>v.price && !c.owns(v.id))){
        const locked=vehicle.id==='sedan' && c.totalClosed<10;
        lines.push(vehicle.name+' · '+money(vehicle.price)+' · $'+(.36*.48*vehicle.rate).toFixed(2)+'/mi'+(vehicle.id==='sedan'?' · half the SUV fuel cost':'')+(locked?' · unlocks at 10 closings':''));
        if(!locked)choices.push(button('Buy '+vehicle.name+' · '+money(vehicle.price),()=>{const bought=c.purchase(vehicle.id);g.changed(bought?'Added to motor pool':'Insufficient funds');this.motorPool();}));
      }
      this.dialog('Office motor pool',lines,[...choices,button('Body shop · '+money(c.vehicleDamage*35),()=>this.repairShop()),button('Done',()=>this.close())]);
    }

    refuel(station=false) {
      const g = this.game;
      if(station && Math.hypot(g.car.x-g.arcade.pump.x,g.car.z-g.arcade.pump.z)>8){this.notice('Park your SUV beside the pump first.');return;}
      const cost = g.career.fuelCost+(station?0:g.career.deliveryFee);
      this.dialog('SUV fuel', [(station?'At the pump, a fill costs ':'A local service can refuel the parked SUV for ')+money(cost)+(station?' with free pump service.': ' including '+money(g.career.deliveryFee)+' delivery.')+' Allow eight minutes for the stop.'],[
        button('Pay '+money(cost),() => {
          const spent = g.career.refill(station);
          if (!spent) this.notice('There isn’t enough cash for fuel.');
          else g.changed('SUV refueled.');
          this.phone('ledger');
        },true),button('Back to ledger',() => this.phone('ledger')),
      ]);
    }

    acceptFile() {
      const g = this.game;
      g.career.accept();
      const desk=g.world.features.office.desk;
      if(Math.hypot(g.player.x-desk.x,g.player.z-desk.z)<4)g.world.fileMotion={start:g.seconds,from:desk,to:{...g.player},keys:false};
      g.changed('File accepted · Schedule the showing on your phone.','accept');
      this.phone('deal');
    }

    desk() {
      const g = this.game;
      const career = g.career;
      const f = career.file;
      const r = career.record;
      const speaker = career.state.agent==='liz' ? 'malcolm' : 'liz';
      if (r.stage === 'lead') {
        const deskAgent = career.role('liz');
        const seller = f.side === 'seller';
        const intro = seller ? f.client+' signed the listing agreement. '+career.role('tanya')+' has the disclosure packet ready.' :
          deskAgent+' hands you the file. '+f.client+' signed the representation agreement. '+career.role('joel')+
          ' verified the lender’s approval up to '+money(f.limit)+'.';
        this.dialog(seller ? 'New listing file' : 'New buyer file',[intro,f.intake],[
          button('Accept file',() => this.acceptFile(),true),button('Back to work',() => this.close()),
        ],speaker);
      } else if (r.stage === 'title') {
        const checklist=[['title','Title clear'],['financing','Lender approved'],['insurance','Insurance bound']];
        const pending=checklist.filter(([key])=>!r.clearance?.includes(key));
        const withAppraisal=career.appraisal();
        const checklistActions=pending.map(([key,label])=>button((key==='financing'?'Call lender':key==='title'?'Call title company':'Verify · '+label)+' · '+(key==='insurance'?Math.max(1,(career.perk.titleTime??31)-20):10)+' min',()=>{
          if(key==='financing' && !withAppraisal.cleared){
            this.dialog('Low appraisal',['The appraisal came in at '+money(withAppraisal.value)+' against a '+money(r.price)+' contract.'],[
              ...(!withAppraisal.challenged?[button('Challenge with comparables · 10 min',()=>{
                if(withAppraisal.challenged)return;withAppraisal.challenged=true;career.addTime(10);
                const before=withAppraisal.value;
                if(r.price<=career.file.high){
                  withAppraisal.value=Math.min(r.price,withAppraisal.value+Math.max(500,Math.round((career.file.high-r.price)/500)*250));withAppraisal.cleared=withAppraisal.value>=r.price;
                }
                const raised=withAppraisal.value-before;
                const result=withAppraisal.cleared
                  ? 'The reviewer accepted the comparables. The appraisal is now '+money(withAppraisal.value)+', enough to support the '+money(r.price)+' contract.'
                  : raised>0
                    ? 'The reviewer moved the appraisal from '+money(before)+' to '+money(withAppraisal.value)+'. That is still '+money(r.price-withAppraisal.value)+' short of the contract.'
                    : 'The reviewer kept the appraisal at '+money(withAppraisal.value)+'. The contract is still '+money(r.price-withAppraisal.value)+' above that value.';
                g.changed(result);this.dialog('Appraisal review',[result],[button(withAppraisal.cleared?'Return to clearance':'Choose how to close the gap',()=>this.desk(),true)]);
              })]:[]),
              button('Renegotiate to '+money(withAppraisal.value),()=>{r.price=withAppraisal.value;withAppraisal.cleared=true;g.changed('Seller signed a revised price.');this.desk();}),
              button('End the deal',()=>{r.stage='lost';r.outcome='The appraisal gap could not be resolved.';r.nextAt=career.nextWorkday;career.day.lost++;g.changed(r.outcome);this.phone('deal');}),
              button('Return to clearance',()=>this.desk())]);return;
          }
          if(!career.checkClosingFile(key)){if(r.stage==='lost'){g.changed(r.outcome);this.phone('deal');}return;}g.changed(label);
          if(key==='title'){this.dialog('Title company call',['We checked the ownership record and resolved the title requirements. Your title commitment is ready for settlement.'],[button('Return to clearance',()=>this.desk(),true)]);return;}
          if(key==='financing'){this.dialog('Lender call',[career.file.client+' has final financing approval for the agreed '+money(r.price)+'. The confirmation is in the file.'],[button('Return to clearance',()=>this.desk(),true)],'joel');return;}
          this.desk();
        }));
        this.dialog('Title and lender review', [
          ...checklist.map(([key,label])=>(r.clearance?.includes(key)?'✓ ':'☐ ')+label),
          career.role('liz')+' matched the inspection addendum to the contract. '+career.role('joel')+
            ' has the lender’s approval and the title report is in the file.',
          'Price '+money(r.price)+' · Seller credit '+money(r.credit)+'.',
        ],[...checklistActions,...(!pending.length?[button('Confirm closing date',() => {
          career.title();
          g.changed('Closing scheduled for '+time(r.closeAt,true)+'.');
          this.phone('deal');
        },true),button('Schedule one day later · more buyer preparation',()=>{if(career.title(true)){g.changed('Later closing booked for '+time(r.closeAt,true));this.phone('deal');}})]:[]),button('Back to work',() => this.close())],speaker);
      } else if (r.stage === 'sign') {
        this.closingTable(speaker);
      } else {
        this.phone('deal');
      }
    }

    appointmentWait(at, reopen) {
      const g = this.game;
      return button('Wait here until '+time(at,Math.floor(at/1440)!==g.career.day.index),() => {
        g.skipAhead(at,() => reopen());
      });
    }

    closingTable(speaker) {
      const g = this.game;
      const c = g.career;
      const r = c.record;
      const client = c.file.client;
      const ready = c.state.minute>=r.closeAt;
      const estimate=c.payout();
      const copies = ['Closing appointment '+time(r.closeAt,true)+'.','Commission '+money(estimate.commission)+' + trust bonus '+money(estimate.bonus)+' − '+money(estimate.withheld)+' tax reserve = '+money(estimate.spendable)+' payable on signing.'];
      const actions = [];
      if (!r.closingReviewed) {
        copies.push('Check the final statement against the signed contract and inspection addendum.');
        actions.push(button('Review settlement statement',() => this.closingStatement(speaker),true));
      } else if (ready) {
        copies.push(client+' is ready to sign. Meet at the table to exchange keys.');
        const papers=['Settlement statement','Transfer acknowledgement','Receipt for keys'];
        const index=r.signatures||0;
        if(index<papers.length)actions.push(button('Sign · '+papers[index],()=>{
          if((r.signatures||0)!==index)return;r.signatures=index+1;g.save();this.closingTable(speaker);
        },true));else actions.push(button('Meet the client to exchange keys',()=>g.startHandoff(),true));
        copies.push('Signatures '+index+' of '+papers.length+'.');
      } else {
        copies.push('The statement is ready. '+client+' will meet you here at the appointment.');
      }
      if (c.canWait(r.closeAt)) actions.push(this.appointmentWait(r.closeAt,() => this.closingTable(speaker)));
      actions.push(button('Back to work',() => this.close()));
      this.dialog('Closing table',copies,actions,speaker);
    }

    closingStatement(speaker) {
      const g = this.game;
      const r = g.career.record;
      const actions = [button('Back to closing table',() => this.closingTable(speaker))];
      const draftCredit=r.credit+(g.career.totalClosed%3===2 && !r.draftCorrected?250:0);
      this.show('Settlement statement','dialog','<p>Contract price '+money(r.price)+'. The signed paperwork shows '+
        money(r.credit)+' in total seller credits. Compare each line with the signed paperwork.</p>'+
        '<p>Financing contingency · '+(r.financing==='waive'?'Waived by buyer':'Retained')+'. Inspection contingency · Satisfied.</p>'+
        '<p class="detail">Tick each line after you check it. Verify stays blocked until all three lines are confirmed.</p>'+
        '<form id="closing-statement" class="statement-form" novalidate><label><input type="checkbox" required> <span>Contract price '+money(r.price)+'</span></label>'+
        '<label><input type="checkbox" required> <span>Seller credits '+money(draftCredit)+(Number.isFinite(r.inspectionCredit)?' · Inspection '+money(r.inspectionCredit)+' / other agreed costs '+money(r.credit-r.inspectionCredit):' including inspection addendum')+'</span></label>'+
        '<label><input type="checkbox" required> <span>Net before other fees '+money(r.price-draftCredit)+'</span></label>'+
        '<p class="form-error" role="status" hidden></p><div class="actions"><button type="submit" class="primary">Verify statement</button></div></form>'+
        this.actions(actions));
      this.listen(actions);
      const form = this.content.querySelector('#closing-statement');
      const progress=document.createElement('p');progress.setAttribute('role','status');form.prepend(progress);
      if(draftCredit!==r.credit){
        const fix=document.createElement('button');fix.type='button';fix.textContent='Correct draft from signed addendum';
        fix.onclick=()=>{r.draftCorrected=true;g.changed('Draft corrected from the signed addendum.');this.closingStatement(speaker);};form.prepend(fix);
      }
      const checks=[...form.querySelectorAll('input[type=checkbox]')];
      const count=()=>{progress.textContent='Verified '+checks.filter(box=>box.checked).length+' of '+checks.length+' settlement lines';};
      form.addEventListener('change',()=>{count();form.querySelector('.form-error').hidden=true;});count();
      form.onsubmit = (event) => {
        event.preventDefault();
        if (checks.some(box=>!box.checked)) {
          const error = form.querySelector('.form-error');
          error.textContent = 'Tick all three settlement lines before verifying.';
          error.hidden = false;
          return;
        }
        const checksOut = g.career.reviewClosing(draftCredit);
        g.changed(checksOut ? 'Settlement statement verified.' : '');
        if (checksOut) this.closingTable(speaker);
        else {
          const error = form.querySelector('.form-error');
          error.textContent = 'The credit differs from the signed paperwork. Check the total.';
          error.hidden = false;
        }
      };
    }

    disputedReview(review){
      const g=this.game,c=g.career;if(review.response)return;
      const reply=answer=>{if(review.response)return;review.response=answer;c.addTime(5);g.changed(answer==='report'?'Published records submitted for review.':'Review left unanswered.');this.phone('ledger');};
      this.dialog('A disputed public review',['The account describes a showing that does not appear in your appointment log. Reference the date and send your records, or leave it unanswered.'],[button('Report with showing records · +2 reputation',()=>reply('report')),button('Leave unanswered · −2 reputation',()=>reply('ignore'))]);
    }

    recruitRival(applicant){
      const g=this.game,c=g.career,p=ND.splitPine.find(a=>a.id===applicant.agent);
      if(!p || applicant.decided)return;
      this.dialog('Meet '+p.name,[p.line,'“I’d like to bring my clients to North Desk. Do you have room on the team?”'],[button('Offer a place · $1,000 signing bonus',()=>{
        if(applicant.decided)return;if(c.state.cash<1000){this.notice('The signing bonus requires $1,000.');return;}
        c.state.cash-=1000;c.state.ledger.push({kind:'signing-bonus',label:'Signing bonus · '+p.name,amount:-1000,day:c.state.minute});
        applicant.decided=true;applicant.signed=true;applicant.joinAt=c.nextWorkday;
        for(const amount of [185000,290000])c.state.ledger.push({kind:'client-referral',label:'Recruited client · '+p.name,source:'recruit',from:p.name,pipeline:amount,amount:0,day:c.state.minute});
        g.changed(p.name+' accepted and brought two referrals worth $475,000 in potential volume.');this.phone('ledger');
      }),button('Decline',()=>{applicant.decided=true;g.changed('The agent is staying at Split Pine.');this.phone('ledger');})]);
    }

    defendTitle(invite){
      const g=this.game,c=g.career;
      if(invite.result)return;
      const choices=['condition','timing','price'].map(key=>button(({condition:'Explain the inspection',timing:'Detail the closing timeline',price:'Present local comps'})[key],()=>{
        if(invite.result)return;invite.result=key===c.rivalWeakness.key?'won':'lost';g.changed(invite.result==='won'?'You successfully defended the title.':'The challenger won the round.');this.phone('ledger');
      }));
      this.dialog('Title defense',[invite.opponent+' challenges your local knowledge. The judges want a response to this weak spot: '+c.rivalWeakness.label+'.'],choices);
    }

    fundraiser(){
      const g=this.game,c=g.career;
      const fashion=button('Enter best-dressed contest',()=>{
        if(c.day.fashion){this.notice('The crowd has already voted.');return;}
        const outfit=c.state.ledger.findLast(l=>l.kind==='equipped-style')?.item||'original';
        const trend=['style-suit','style-blazer','style-jacket'][Math.floor(c.day.index/30)%3],won=outfit===trend;
        c.day.fashion={won,outfit};
        if(won){
          c.state.ledger.push({kind:'press-clipping',label:'Northland style award for '+ND.agents[c.state.agent].name,body:'Fundraiser guests picked the local agent’s outfit for its take on '+theme+'.',amount:0,day:c.state.minute});
          for(let i=0;i<3;i++)c.state.ledger.push({kind:'client-referral',label:'Newspaper reader inquiry',from:'Northland business pages',source:'paper',amount:0,day:c.state.minute});
        }
        g.changed(won?'The crowd chose your outfit!':'Another agent took the ribbon.');this.fundraiser();
      });
      const theme=['formal tailoring','lake-blue blazers','North Desk work jackets'][Math.floor(c.day.index/30)%3];
      this.dialog('Northland community fundraiser',['North Desk and Split Pine are collecting pledges in Grand Rapids today. Local volunteers will tally the donations at the finish. Visit four marked volunteer stops in ten minutes. The game clock continues while you move.','Today’s fashion theme: '+theme+'.'],[fashion,button(c.day.pledges?'View today’s result':'Start pledge route',()=>{if(!g.startFundraiser())this.notice('Today’s total: '+money(c.day.pledges?.dollars||0));}),button('Back to Inbox',()=>this.phone('inbox'))]);
    }

    filmSpot(shots=[]){
      const g=this.game,c=g.career;
      if(c.totalClosed<10 || c.state.ledger.some(l=>l.kind==='tv-spot'))return this.phone('inbox');
      const options=[['Open on Pokegama Lake','Open at the front desk'],['Follow the inspection','Tour a lake cabin'],['Hand over the keys','Introduce the full team']];
      if(shots.length<3){this.dialog('Direct scene '+(shots.length+1)+' of 3',['Choose the next ten-second shot.'],options[shots.length].map(s=>button(s,()=>this.filmSpot([...shots,s]))));return;}
      const spot={kind:'tv-spot',label:'North Desk television debut',shots,duration:30,amount:0,day:c.state.minute};
      const first=c.day.index,last=first+7;
      const content=spot.shots.join(' ').length;
      spot.poll={start:first,end:last,homeBase:ND.clamp(40+content%22,35,65),rivalBase:50};
      c.state.ledger.push(spot);g.changed('Your spot and Split Pine’s “We know the Range” commercial are on air. Voting closes in seven days.');this.playSpot(spot);
    }

    playSpot(spot){
      const frames=[ND.listingPhotos.ramble[0],ND.listingPhotos.cabin[0],ND.listingPhotos.duluth[0]];
      const back=[button('Finish viewing',()=>this.phone('inbox'))];
      this.show('North Desk · On air','dialog','<figure class="listing-cover"><img alt="Office TV commercial"><figcaption></figcaption></figure>'+this.actions(back));this.listen(back);
      const picture=this.content.querySelector('img'),caption=this.content.querySelector('figcaption'),start=performance.now();
      const advance=()=>{if(!picture.isConnected)return;const i=Math.min(2,Math.floor((performance.now()-start)/10000));picture.src=frames[i].src;caption.textContent=spot.shots[i]+' · '+(i*10)+'–'+((i+1)*10)+' seconds';if(i<2)setTimeout(advance,10000);};advance();
    }

    radioShow(invite){
      const g=this.game,c=g.career,index=invite.answers.length;
      const script=[
        ['What brought your client to the Northland?','Talk about the buyer’s priorities','Read out private financial details'],
        ['How did you approach the inspection?','Explain what the inspection uncovered','Promise houses never need repairs'],
        ['What would you tell a first-time buyer?','Budget for the things the photos miss','Tell everyone to bid above asking']
      ];
      if(index>=script.length)return this.phone('inbox');
      this.dialog('Northland radio · '+(index+1)+' of 3',[script[index][0]],[1,2].map(choice=>button(script[index][choice],()=>{
        if(invite.answers.length!==index)return;invite.answers.push(choice);
        c.state.ledger.push({kind:'radio-answer',label:'Radio answer '+(index+1),followers:choice===1?3:0,standing:choice===1?0:-1,amount:0,day:c.state.minute});
        g.changed(choice===1?'Three new listeners followed the office.':'The answer cost one reputation point.');
        if(index<2)this.radioShow(invite);else this.dialog('Off the air',['The station thanks you for joining the morning program.'],[button('Return to Inbox',()=>this.phone('inbox'))]);
      })));
    }

    pressWall(){
      const entries=this.game.career.state.ledger.filter(l=>l.kind==='press-clipping').reverse();
      this.dialog('North Desk press wall',entries.map(e=>e.label+' · '+e.body),[button('Back to Ledger',()=>this.phone('ledger'))]);
    }

    mondayBrief(){
      const g=this.game,c=g.career,week=Math.floor(c.day.index/7),board=c.rivalSales(Math.max(0,week-1)*7,week*7);
      if(g.driving)g.exitCar();if(g.world.level)g.changeLevel(g.world.level.site,null);
      const office=g.world.features.office;
      Object.assign(g.player,office.deskApproach,{yaw:office.yaw});g.world.warm(g.player.x,g.player.z);
      g.world.fullMeeting=true;g.world.meetingUntil=g.seconds+8;g.frameDirty=true;
      const upcoming=ND.files.flatMap(f=>{const r=c.state.files[f.id],at=({booked:r.showAt,inspection:r.inspectAt,sign:r.closeAt})[r.stage];return at>=c.state.minute?[f.client+' · '+time(at,true)]:[];});
      const events=c.state.recaps.filter(d=>Math.floor(d.index/7)===week-1).flatMap(d=>d.trustLog||[]);
      const best=events.filter(e=>e.line.startsWith('+')).sort((a,b)=>parseInt(b.line,10)-parseInt(a.line,10))[0];
      if(best && !c.state.ledger.some(l=>l.kind==='team-shout' && l.week===week)){
        c.state.ledger.push({kind:'team-shout',label:'Team meeting shout-out · '+best.client,week,brokerTrust:2,morale:1,amount:0,day:c.state.minute});
        g.changed('Team shout-out · +2 team trust.');
      }
      const shout=best?'Trust shout-out · '+best.client+' · '+best.line:'The broker invites everyone to bring a client success to next Monday’s meeting.';
      this.dialog('Monday team briefing',[shout,'Last week · North Desk '+board.office.closings+' closings · Split Pine '+board.pines.closings+'.',...upcoming.length?upcoming:['No appointments booked yet. Pick a file and reserve the first showing.']],[button('View Inbox',()=>this.phone('inbox'))],'liz');
    }

    teamLunch(){
      const g=this.game,c=g.career;
      if(c.day.teamLunch || c.state.cash<100){this.notice('One team lunch per day, $100 required.');return;}
      c.day.teamLunch=true;c.state.cash-=100;
      c.state.ledger.push({kind:'team-lunch',label:'Team lunch',morale:6,amount:-100,day:c.state.minute});
      c.addTime(30);g.changed('Team lunch · +6 morale.');
      this.dialog('Lunch in Grand Rapids',['At a café off Pokegama Avenue, the team pushes two tables together.',c.role('scotty')+' takes the booth by the window. “Everybody tell me one thing that went right this week.”',c.totalClosed?'The table raises coffee mugs for the most recent closing.':'Liz pulls out a paper napkin and sketches a route for the next showing.'],[button('Back to work',()=>this.close())],'scotty');
    }

    spotRival(visitor){
      const g=this.game;if(visitor.accepted)return;
      const finish=spotted=>{if(visitor.accepted)return;visitor.accepted=true;visitor.spotted=spotted;
        if(spotted){g.sound.progress('observation');g.career.state.ledger.push({kind:'detective-badge',label:'Split Pine disguise spotted',amount:0,day:g.career.state.minute});}
        g.changed(spotted?'The visitor laughs and turns over a Split Pine name badge.':'The visitor pockets the brochures and heads out.');this.close();};
      this.dialog('A visitor asks about listings',['“I’m A. Pine. May I have a copy of your office strategy and all your upcoming appointment times?” A Split Pine lanyard peeks out of their coat.'],[button('Recognize the rival lanyard',()=>finish(true)),button('Give them the public brochure',()=>finish(false))]);
    }

    rivalApology(call){
      const g=this.game;
      this.dialog('Alex Reed · Split Pine',['“I pushed hard at that showing. You did the work and your client saw it. Congratulations. I owed you that call.”'],[button('Invite Alex for coffee',()=>{call.heard=true;call.friendly=true;g.changed('Alex accepted your coffee invitation.');this.phone('inbox');}),button('Thank Alex and keep it professional',()=>{call.heard=true;call.friendly=false;g.changed('Alex appreciated the conversation.');this.phone('inbox');})]);
    }

    showcaseLoss(event){
      const missed=Math.max(0,(event.answers||[]).findIndex(a=>!a));
      const lesson=['Show one comparable sale and explain the adjustment. A high promise alone gives the seller no pricing evidence.','Explain how the home will be prepared and disclose the condition honestly.','Set dates, a marketing plan and a follow-up time the seller can hold you to.'][missed];
      this.dialog('Split Pine wins the showcase',['The seller signs with Alex Reed. Across the room the Split Pine team raises a SOLD sign for their announcement photo.',this.game.career.role('liz')+' says: '+lesson],[button('Ask for a rematch',()=>{
        if(event.rematched)return;event.rematched=true;
        const next={kind:'big-listing',label:'Showcase rematch',round:(event.round||1)+1,amount:0,day:this.game.career.state.minute};
        this.game.career.state.ledger.push(next);this.game.changed();this.showcasePitch(next);
      }),button('Return to the office',()=>this.phone('inbox'))]);
    }

    showcasePitch(event){
      const g=this.game,c=g.career;
      const decide=won=>{if(event.result)return;event.result=won?'won':'lost';g.changed(won?'North Desk won the listing.':'Split Pine won the listing.');
        if(won)this.phone('inbox');else this.showcaseLoss(event);};
      const steps=[['How would you price this listing?','Use adjusted comparable sales','Promise a bidding war'],['What will buyers notice on the tour?','Prepare a condition and staging plan','Cover up the rough edges'],['How would you launch?','Arrange verified showings with a dated plan','Put out a sign and wait']];
      event.answers??=[];const i=event.answers.length,step=steps[i];if(!step)return decide(event.answers.filter(Boolean).length>=(event.round>1?3:2));
      this.dialog('Northland showcase · pitch '+(i+1)+' of 3',[...(i?[event.answers[i-1]?'The seller nods. “That sounds specific to my house.”':'The seller frowns. “I need something I can check.”']:[]),'Round '+event.round+' · '+(event.round>1?'All three answers must satisfy the seller.':'Two of three answers must satisfy the seller.')+' Commission multiplier '+(3+Math.min(2,(event.round-1)*.5))+'×.',step[0]],[1,2,3].map(n=>button(step[n]||'Defer to the other brokerage',()=>{if(event.answers.length!==i)return;event.answers.push(n===1);g.changed();this.showcasePitch(event);})));
    }

    seasonHall(){
      const c=this.game.career,history=c.state.ledger.filter(l=>l.kind==='season-final');
      const best=history.slice().sort((a,b)=>b.board.office.closings-a.board.office.closings || b.board.office.volume-a.board.office.volume)[0];
      const top=best?['Personal best · Season '+best.season+' · '+best.board.office.closings+' closings · '+money(best.board.office.volume)+' sold.']:[];
      this.dialog('Northland hall of fame',top.concat(history.map(s=>'Season '+s.season+' · '+s.winner+' · North Desk '+s.board.office.closings+' vs. Split Pine '+s.board.pines.closings+' closings.')),[button('Back to work',()=>this.close())]);
    }

    teamTalk(){
      const g=this.game,c=g.career;
      const speak=risky=>{const result=c.officeTalk(risky);g.changed(result===null?'The team has heard this week’s talk.':result?'The office is fired up.':'The room went quiet.');this.close();};
      this.dialog('Talk to the team',['Give the office a little encouragement, or take a shot at Split Pine. A risky joke has a 40% chance to backfire and costs 5 broker trust if it does. Current broker trust: '+c.brokerTrust+'/100.'],[button('Give a pep talk',()=>speak(false)),button('Try some trash talk',()=>speak(true)),button('Leave it',()=>this.close())]);
    }

    rivalIntel(){
      const g=this.game,c=g.career,week=Math.floor(c.day.index/7);
      let report=c.state.ledger.find(l=>l.kind==='intel' && l.week===week);
      if(!report){
        if(c.state.cash<50){this.notice('The weekly report costs $50.');return;}
        c.state.cash-=50;report={kind:'intel',label:'Split Pine weekly intel',week,amount:-50,day:c.state.minute};c.state.ledger.push(report);g.changed();
      }
      const listing=ND.files.find(f=>c.rivalListing(f.id)),rival=c.rivalListing(listing.id);
      this.dialog('Split Pine intel · Week '+(week+1),[rival.name+' is covering '+g.world.features[listing.id].town+'.','New listing · '+g.world.features[listing.id].name+' · '+money(listing.list)+'.','Closings this week · '+c.rivalSales(week*7,(week+1)*7).pines.closings+'.','Competitive weakness · '+c.rivalWeakness.label+'.'],[button('Route to open house',()=>g.setGPS('split-open-house',true)),button('Back to Ledger',()=>this.phone('ledger'))]);
    }

    rivalBoard(){
      const c=this.game.career,week=Math.floor(c.day.index/7),totals=c.rivalSales(week*7,(week+1)*7);
      const lines=Object.entries(totals).map(([key,row])=>(key==='office'?'North Desk':'Split Pine')+' · '+row.closings+' closings · '+money(row.volume)+' sold.');
      const month=Math.floor(c.day.index/30),current=c.rivalSales(month*30,(month+1)*30);
      lines.push('Month '+(month+1)+' so far · North Desk '+current.office.closings+' / '+money(current.office.volume)+' · Split Pine '+current.pines.closings+' / '+money(current.pines.volume)+'. Monthly prize $500. Closings lead; volume breaks ties.');
      const sprint=c.salesSprint();lines.push('Monthly sales sprint · days '+(sprint.start+1)+'–'+sprint.end+'. Each closing scores 3; winning a contested showing scores 1.');
      lines.push('Year '+(Math.floor(c.day.index/360)+1)+' · Quarter '+(Math.floor(c.day.index/90)%4+1)+' of 4. Quarterly standings start fresh.');
      const previous=c.state.ledger.findLast(l=>l.kind==='office-month');if(previous)lines.push('Last month · '+previous.winner+'.');
      this.dialog('Office standings · Week '+(week+1),lines,[button('Back to Ledger',()=>this.phone('ledger'))]);
      if(sprint.ongoing){
        const board=document.createElement('div');board.className='day-brief';
        const max=Math.max(6,sprint.home,sprint.away);board.innerHTML='<strong>Sales sprint · Day '+(c.day.index-sprint.start+1)+' of 3</strong>'+[['North Desk',sprint.home],['Split Pine',sprint.away]].map(([name,n])=>'<label>'+name+' · '+n+' points <progress max="'+max+'" value="'+n+'"></progress></label>').join('');
        this.content.prepend(board);
      }
    }

    poachCall(){
      const g=this.game,c=g.career,r=c.record;
      if(r.poach?.status!=='open')return this.phone('deal');
      this.dialog('Call '+c.file.client,['“Split Pine says they can get me a better deal. Have you checked my other options?”'],[button('Review the alternatives together · 10 min',()=>{
        if(c.defendClient())g.changed('The client chose to stay with North Desk.');this.phone('deal');
      }),button('Tell the client to take the rival’s offer · lose file',()=>{
        if(r.poach?.status!=='open')return;r.poach.status='lost';r.stage='lost';r.outcome='The client switched to Split Pine.';r.nextAt=c.nextWorkday+4*1440;c.day.lost++;c.addTime(10);
        c.state.ledger.push({kind:'poach-loss',label:'Client moved to Split Pine · '+c.file.client,amount:0,day:c.state.minute});g.changed(r.outcome);this.phone('deal');
      }),button('Call back later',()=>this.phone('deal'))]);
    }

    openHouseGuests(){
      const g=this.game,c=g.career,r=c.record;
      if(!r.ask || r.openHouse)return this.sellerRoom();
      const guests=['Cam','Sid','Lou'],index=r.openHouseCount||0;
      if(index>=guests.length){
        r.openHouse=true;c.addTime(15);
        const indication=Math.min(c.file.limit,Math.round(r.ask*.986/250)*250);r.openHouseOffer=indication;
        if(r.stage==='market' && indication>r.incoming){r.incoming=indication;r.log.push({by:'buyer',kind:'open house',amount:indication});}
        g.changed('Open-house visitors offered '+money(indication)+'.');this.sellerRoom();return;
      }
      const home=g.world.features[c.file.id],facts=[
        ['Which town is this address in?',home.town,home.town==='Duluth'?'Hibbing':'Duluth'],
        ['What is the current list price?',money(r.ask),money(r.ask+17000)],
        ['What was recorded during the walkthrough?',c.file.notes[0][1],'Industrial freight elevator']
      ],[question,right,wrong]=facts[index],options=index%2?[wrong,right]:[right,wrong];
      this.dialog('Open house · '+guests[index],[question,'An incorrect property detail costs 1 trust.'],options.map(answer=>button(answer,()=>{if((r.openHouseCount||0)!==index)return;
        r.openHouseCount=index+1;(r.openHouseAnswers??=[]).push(answer===right);if(answer!==right)c.trust(-1,'An open-house visitor needed a correction about '+question.toLowerCase());g.changed(answer===right?'Visitor confirmed the detail.':'The file shows '+right+'.');this.openHouseGuests();})));
    }

    characterBook(){
      const c=this.game.career,people=c.state.ledger.filter(l=>l.kind==='met-person');
      const back=[button('Back to Team',()=>this.phone('team'))];
      this.show('People you’ve met','dialog',people.map(p=>'<article class="day-brief">'+(ND.portraits[p.person]?'<img class="headshot" alt="" src="'+ND.portraits[p.person]+'">':'')+'<strong>'+escape(p.name)+'</strong><p>'+escape(p.bio)+' · '+c.relationship(p.person)+' · '+c.rapport(p.person)+' relationship points'+'</p></article>').join('')+(people.length?'':'<p>Talk to a colleague or meet a client to start the directory.</p>')+this.actions(back));this.listen(back);
    }

    storyBook(){
      const c=this.game.career;
      const events=c.chapters.filter(ch=>ch.done && !c.state.ledger.some(l=>l.kind==='chapter-keepsake' && l.chapter===ch.number));
      if(events.length){const chapter=events[0];
        this.dialog('Chapter '+chapter.number+' · '+chapter.title,['The broker opens the closing book. “We’ll remember this one.”'],[button('Accept the chapter keepsake',()=>{c.state.ledger.push({kind:'chapter-keepsake',chapter:chapter.number,label:chapter.title,amount:0,day:c.state.minute});this.game.changed('Chapter keepsake added to your career.');this.storyBook();})]);return;
      }
      const memories=c.state.ledger.filter(l=>l.kind==='moving-day');
      this.dialog('Your first year at North Desk',c.chapters.flatMap(ch=>{
        const m=memories.find(l=>l.site===ch.site),summary=['Mara wanted someone who would look beneath the paint.','The Ortiz family found an old access map.','Ellis remembers where the back room was added.','Three previews lead to one gala closing.'][ch.number-1];
        return [(ch.done?'✓ ':'')+'Chapter '+ch.number+' · '+ch.title,summary,m?m.client+' · '+money(m.price)+' · Trust '+m.trust:ch.done?'Chapter completed':'Still ahead'];
      }),[button('Back to the file',()=>this.phone('deal'))]);
    }

    stageRooms(){
      const g=this.game,c=g.career,r=c.record,rooms=['Living room','Bedroom','Kitchen'];
      if(!r.staged)return this.sellerRoom();
      const moves=r.stagingMoves??=[],i=moves.length;if(i>=3)return this.sellerRoom();
      const placements=['Sofa and low table','Bed and reading light','Breakfast table'];
      this.dialog('Stage the '+rooms[i].toLowerCase(),['Select the furniture that helps a buyer understand this room. Current projected staging gain: '+((moves.filter((k,index)=>k===index).length/3)*5).toFixed(1)+'%. Maximum 5%.'],placements.map((label,k)=>button(label,()=>{
        if(moves.length!==i)return;moves.push(k);
        g.changed(k===i?'Furniture fits the room.':'Furniture placed.');this.stageRooms();
      })));
      const drop=document.createElement('div');drop.className='day-brief';drop.textContent='Drop furniture in the '+rooms[i].toLowerCase();drop.ondragover=e=>e.preventDefault();
      const picks=[...this.content.querySelectorAll('.actions [data-dialog]')];picks.forEach((b,k)=>{b.draggable=true;b.ondragstart=e=>e.dataTransfer.setData('text/plain',String(k));});
      drop.ondrop=e=>{e.preventDefault();const key=e.dataTransfer.getData('text/plain');if(/^[012]$/.test(key))picks[Number(key)]?.click();};this.content.querySelector('.dialog-copy').append(drop);
    }

    sellerRoom(){
      const g=this.game,c=g.career,r=c.record;if(c.file.side!=='seller')return;
      const actions=[button('Review list price and offers',()=>this.phone('deal'))];
      if(!r.staged)actions.push(button('Stage the listing · $150',()=>{if(r.staged)return;if(c.state.cash<150){this.notice('Staging costs $150.');return;}
        c.state.cash-=150;c.state.ledger.push({kind:'staging',label:'Listing staging · '+c.file.client,amount:-150,day:c.state.minute});r.staged=true;r.stagingMoves=[];c.addTime(10);g.changed('Staging kit delivered.');this.stageRooms();}));
      if(r.staged && (r.stagingMoves?.length||0)<3)actions.push(button('Finish staging the rooms',()=>this.stageRooms()));
      if(r.ask && !r.openHouse)actions.push(button('Hold open house',()=>this.openHouseGuests()));
      this.dialog('Seller workroom',[c.file.client+' · '+g.world.features[c.file.id].name,'Agent commission · '+(c.file.fee*.70*100).toFixed(2)+'% of sale price before any bonuses.','Staging · '+(r.staged?((r.stagingMoves||[]).filter((k,i)=>k===i).length/3*5).toFixed(1)+'% offer improvement':'Available')+' / List price · '+(r.ask?money(r.ask):'Set price')+' / Open house · '+(r.openHouse?'Held':'Available after listing')],actions);
    }

    scoutRival(){
      const g=this.game,c=g.career,stop=g.world.rivalOpenHouse;if(!stop)return;
      const agent=c.rivalListing(stop.site);
      const listing=ND.files.find(f=>f.id===stop.site),asked=listing.list;
      if(!c.state.ledger.some(l=>l.kind==='rival-scout' && l.week===stop.week)){
        c.state.ledger.push({kind:'rival-scout',label:'Scouted '+agent.name,week:stop.week,site:stop.site,price:asked,amount:0,day:c.state.minute});g.changed();
      }
      this.dialog('Split Pine open house',[agent.name+' welcomes you across the street. “'+agent.line+'”','Asking '+money(asked)+' · '+listing.guidance],[button('Return to the street',()=>this.close())]);
    }

    recoveryPitch(){
      const g=this.game,c=g.career;
      this.dialog('Win back '+c.file.client,['You have one follow-up. A $100 mailing includes fresh comparable sales and a second tour.','The client’s last trust score gives you a '+Math.round(c.recoveryChance*100)+'% chance to win back the file.'],[button('Pitch a second tour and send the comparison',()=>{
        const result=c.stealBack();g.changed(result===null?'Campaign unavailable.':result?'The client is willing to rebook.':'The client is staying with Split Pine.');this.phone('deal');
      }),button('Keep the cash',()=>this.phone('deal'))]);
    }

    rivalShowing(){
      const g=this.game,c=g.career,x=c.record.contest;
      if(x?.status!=='open')return this.lockbox();
      const needs={condition:'Which inspection would tell me what I am buying?',timing:'I need to move before my lease expires.',price:'My biggest worry is paying above the comps.'};
      const pitches=[['condition','Walk the condition report'],['timing','Compare move-in dates'],['price','Show comparable sales']];
      if(c.state.ledger.some(l=>l.kind==='intel' && l.week===Math.floor(c.day.index/7)))pitches.push(['intel-'+c.rivalWeakness.key,'Use researched weakness · '+c.rivalWeakness.label+' · +2 trust']);
      this.dialog('Two agents at the showing',[ND.splitPine[x.index].name+' from Split Pine is here with another pitch. Win: +10 client trust, $75 and a 10% commission premium at closing. Losing costs the file and 5 trust.',c.file.client+' asks, “'+needs[x.need]+'”'],pitches.map(([key,label])=>button(label,()=>{
        const won=c.resolveContest(key);if(won===null)return;g.changed(won?'The client chose North Desk.':'The client chose Split Pine.');if(won)this.lockbox();else this.phone('deal');
      })));
      const timer=document.createElement('p');timer.setAttribute('role','timer');this.content.prepend(timer);
      x.seconds??=45;let previous=performance.now(),lastLabel='';
      const tick=now=>{
        if(!timer.isConnected || x.status!=='open')return;
        if(!document.hidden)x.seconds=Math.max(0,x.seconds-Math.min((now-previous)/1000,.3));
        previous=now;const label=Math.ceil(x.seconds)+' seconds to answer · workday paused';
        if(label!==lastLabel){timer.textContent=label;lastLabel=label;}
        if(x.seconds<=0){c.resolveContest('timeout');g.changed('Split Pine finished the pitch first.');this.phone('deal');return;}
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    tidyListing(){
      const g=this.game,c=g.career,r=c.record;if(r.tidied)return;
      const jobs=['Clear the entrance','Collect loose paper','Straighten the cushions','Wipe the counter','Set out the file'],done=r.cleanSteps||0;
      if(done<jobs.length){this.dialog('Tidy the listing',[done+'/5 completed · One game minute per task.'],[button(jobs[done],()=>{if((r.cleanSteps||0)!==done)return;r.cleanSteps=done+1;c.addTime(1);g.save();this.tidyListing();}),button('Pause cleanup',()=>this.phone('deal'))]);return;}
      r.tidied=true;c.trust(2,'You tidied the entrance before the showing.');g.changed('Listing ready for the client.');this.phone('deal');
    }
    keyHunt(){
      const g=this.game,c=g.career,r=c.record;if(r.keyFound)return;
      const clues=[['Follow the boundary paint.','Survey flag','Driveway'],['Find the page with a parcel stamp.','Survey binder','Coffee tin'],['The hinge casts a shadow over me.','Gate post','Window box']],index=r.keyClue||0,q=clues[index];
      this.dialog('Site key · clue '+(index+1)+'/3',[q[0]],q.slice(1).map((answer,i)=>button(answer,()=>{if(i){this.notice('Try the other clue.');return;}r.keyClue=index+1;if(r.keyClue<3){g.save();this.keyHunt();return;}r.keyFound=true;c.state.cash+=15;c.state.ledger.push({kind:'found-key',label:'Vacant parcel spare key',amount:15,day:c.state.minute});g.changed('Found the spare key · $15');this.close();})));
    }
    wrongCode(){this.game.career.addTime(1);this.game.sound.arcade(false);this.game.changed('Incorrect lockbox code · 1 game minute.');}
    lockbox() {
      const g = this.game;
      const c = g.career;
      const site = g.world.features[c.file.id];
      const r = c.record;
      if (r.stage !== 'booked') {
        const message = Number.isFinite(r.missedAt) ? 'This showing window has closed. Rebook with '+c.file.client+'.' :
          'The seller releases access for booked showings.';
        this.dialog('Property lockbox',[message],[
          button(Number.isFinite(r.missedAt)?'Rebook showing':'Open deal',() => this.phone('deal'),true),
        ]);
        return;
      }
      g.atShowing();
      if(c.file.marketSlot && !r.codeOpened && c.state.minute>=r.showAt){
        const code=String(1000+Math.abs(c.file.list+site.houseNumber*17)%9000);
        this.dialog('Enter the four-digit lockbox code',['The code is in the Deal tab under Showing file.'],[button('Check the code',()=>{const entered=this.content.querySelector('input')?.value;if(entered===code){r.codeOpened=true;g.changed('Lockbox opened');this.lockbox();}else this.wrongCode();}),button('Read client file',()=>this.phone('deal'))]);
        const input=document.createElement('input');input.inputMode='numeric';input.maxLength=4;input.setAttribute('aria-label','Four digit lockbox code');this.content.querySelector('.dialog-copy').append(input);input.focus();return;
      }
      if (c.state.minute<r.showAt) {
        const actions = [button('Back to work',() => this.close())];
        if (c.canWait(r.showAt)) actions.unshift(this.appointmentWait(r.showAt,() => this.lockbox()));
        actions.push(button('Review the property with the buyer',()=>this.dialog(c.file.client,
          [c.file.guidance,'On arrival, compare the property with the nearby sales before discussing an offer.'],[
            button('Review comparable sales',()=>this.phone('deal'),true),button('Back to appointment',()=>this.lockbox())])));
        this.dialog(site.name,[c.file.client+' will meet you here '+time(r.showAt,true)+'.'],actions);
        return;
      }
      if(r.contest?.status==='open'){this.rivalShowing();return;}
      const delay = c.showingDelay();
      if (delay) {
        const respond=choice=>{if(c.resolveDelay(choice))g.changed();this.lockbox();};
        this.dialog(delay.title,[delay.line,'Wait ('+delay.minutes+' min, '+delay.trust+' trust) or call Liz to coordinate (3 min, trust protected).'],[
          button('Call Liz to coordinate',()=>respond('call'),true),
          button('Continue to the showing',()=>respond('wait')),
          button('Locate parked SUV',() => { this.close(); g.returnToCar(); }),
        ]);
        return;
      }
      const copies = [c.file.client+' will meet you at the property '+time(r.showAt,true)+'. The seller sent the access instructions.'];
      if (c.file.advisor==='bridger' && c.state.agent!=='bridger') {
        copies.push('Bridger texted that he is fifteen minutes late. Open the lockbox to start without him.');
      }
      this.dialog(site.name,copies,[
        button('Open lockbox',() => {
          if (!c.openShowing()) return;
          g.footprints=[];g.selectedMarker=null;g.planZoom=1;g.tourPath=null;
          this.close();
          g.changed(c.file.side === 'seller' ? 'Lockbox open. Review the home for the listing.' : 'Lockbox open. Walk the house with the buyer.');
          const buyer=g.world.visitor;
          if(buyer){
            g.world.fileMotion={start:g.seconds,from:{x:buyer.x,z:buyer.z},to:g.player,keys:true,pocket:true};
          }
          c.trust(1,'The buyer handed you the showing key.');g.save();
          g.enterBuilding(site);
          const visitor = ND.visitors[c.file.id];
          this.visitorLine(visitor,visitor.greeting);
          g.world.showingIntro={name:visitor.name,text:visitor.greeting,id:visitor.id};
          if(this.firstOpen('floor-legend'))g.ui.notice('Floor plan: numbered circles are observations, green means logged, the outlined door is the exit, and the white arrow is you.');
        },true),
      ]);
    }

    yardObservations() {
      const c=this.game.career;
      if(c.record.stage!=='tour')return;
      const notes=c.file.notes.filter(note=>!c.record.notes.includes(note[0]));
      this.dialog(c.file.name+' · yard survey',['Face the house and compare what you see with the dated inspection photos. Select a detail to examine.'],
        notes.map(note=>button(note[1],()=>{
          this.observation(note);
          const photos=ND.listingPhotos[c.file.id];
          const photo=photos?.find(p=>p.id===note[0]);
          if(photo){
            const img=document.createElement('img');img.className='yard-evidence';
            img.src=photo.src;img.alt=photo.name;this.content.querySelector('.dialog-copy').prepend(img);
          }
        })));
    }

    notebook(id) {
      const file=this.game.career.file,record=this.game.career.record,photos=ND.listingPhotos[id];
      const actions=[button('Back to deal',()=>this.phone('deal'))];
      const g=this.game;
      const next=g.tourRoute()?.note;
      if(next && !g.career.state.ledger.some(l=>l.kind==='skipped-note' && l.item===g.career.visitorKey())){
        actions.push(button('Skip '+next[1]+' · −3 trust',()=>{if(g.career.skipObservation(next[0])){this.close();g.changed('Skipped '+next[1]+' · −3 trust');}}));
      }
      if(next)actions.push(button('Move to '+next[1]+' · −2 trust',()=>{
        const route=g.tourRoute();if(!route)return;
        const room=next[0]==='roof'?undefined:route.site;
        const spot=g.world.standingSpot(route.target,[],0,p=>g.world.interiorAt(p.x,p.z)===room && g.canWalk(p.x,p.z) && g.world.clearPath(p,route.target,.10));
        if(!spot){this.notice('There is no clear standing place here.');return;}
        g.autoTour=null;this.close();Object.assign(g.player,spot);g.cameraY=null;g.career.trust(-2,'Used assistance to reach an observation.');g.changed('Moved to '+next[1]);
      }));
      const tools=this.actions(actions);
      const html=file.notes.map(note=>{
        const [key,title]=note,logged=record.notes.includes(key),markedRisk=logged && record.flags?.includes(key);
        const pic=photos.find(p=>p.id===key)||photos[0],marked=this.noteBookmark===id+':'+key;
        actions.push(button('View '+title,()=>{
          this.noteBookmark=id+':'+key;
          if(!logged && g.tourRoute()){this.close();g.selectMarker(key);g.faceObservation();g.canvas.focus();return;}
          this.album(id,photos.indexOf(pic),()=>this.notebook(id));
        }));
        return '<button type="button" class="note-entry '+(logged?(markedRisk?'risk-note':'routine-note'):'')+'" data-dialog="'+(actions.length-1)+'"><img src="'+pic.src+'" alt=""><span><strong>'+escape(title)+
          '</strong><small>'+(logged?(markedRisk?'⚑ Flagged for inspection':'✓ Logged as routine'):'□ Open')+(marked?' · Bookmarked':'')+'</small></span></button>';
      }).join('');
      const report=record.inspection?'<section class="inspector-paper"><strong>Inspector’s report</strong><p>'+escape(record.inspection)+'</p></section>':'';
      const outdoors=file.notes.find(note=>note[0]==='roof' && !record.notes.includes(note[0]));
      const exitTip=outdoors?'<p>Outside observation · '+escape(outdoors[1])+'. Take the front door to the marked viewing spot in the yard.</p>':'';
      this.show('Inspection notebook','notebook',exitTip+(record.stage==='tour'?'<p>To inspect from outside, stand in the front yard facing the house and use “Inspect from the yard.”</p>':'')+html+report+tools);this.listen(actions);
    }

    fieldSheet(id,key) {
      const fig=document.createElement('figure'),canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d');canvas.width=620;canvas.height=250;
      ctx.fillStyle='#ede9da';ctx.fillRect(0,0,620,250);ctx.lineJoin='round';ctx.lineCap='round';
      function line(points,ink='#526557',dash=[],width=3) {
        ctx.strokeStyle=ink;ctx.setLineDash(dash);ctx.lineWidth=width;ctx.beginPath();
        points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);
      }
      function note(text,x,y,size=16){ctx.font=size+'px system-ui';ctx.fillStyle='#343e3a';ctx.fillText(text,x,y);}
      const title=({
        ramble:{rear:'Drainage section',living:'Window inspection',kitchen:'Mechanical disclosure'},
        cabin:{living:'Recorded lane agreement',rear:'Seller’s site sketch',kitchen:'Well and water record'},
        range:{kitchen:'Electrical disclosure',roof:'Chimney flashing',living:'Window inspection',rear:'Rear threshold'},
        hoyt:{kitchen:'Heating service sleeve',rear:'Back door seal'},duluth:{rear:'Driveway easement',living:'Side glazing'}
      })[id]?.[key];
      if(!title)return null;
      note(title,24,33,23);line([[24,46],[596,46]],'#a49f8c',[],1);
      if(id==='ramble' && key==='rear') {
        line([[52,210],[52,137],[176,137],[176,68],[265,68]],'#6f6657',[],8);
        line([[180,173],[264,160],[490,104],[582,97]],'#7b845d',[],6);
        line([[208,72],[208,128]],'#5c6f73',[],8);line([[226,152],[282,144]],'#5c6f73',[],8);
        line([[154,173],[64,173]],'#98866b',[3,4],5);note('High water line',55,204);
        note('Disconnected extension',247,82);note('Grade toward foundation',311,191);
        line([[429,140],[315,164],[330,152]],'#597d84');
      }else if(id==='cabin' && (key==='living'||key==='rear') || id==='duluth' && key==='rear'){
        const hillside=id==='duluth';
        for(const shift of [-5,5])line([[40,193+shift],[213,158+shift],[282,143+shift],[390,84+shift]],'#887a64',[8,6]);
        line([[245,151],[334,172],[471,178]],'#887a64',[6,5]);line([[220,64],[225,217]],'#708670',[2,6]);
        if(hillside){for(let i=0;i<8;i++)line([[187+i*8,165-i],[193+i*8,151-i]],'#7f7059',[],1.5);}
        note(hillside?'Shared crossing':'Shared lane',45,130);note(hillside?'Parcel line':'Lot boundary',232,83);
        if(key==='rear' && !hillside){
          for(let i=0;i<3;i++)line([[385,113+i*9],[496,117+i*9]],'#6f8669',[5,3]);
          note('Uphill field',409,104);line([[501,150],[536,183]],'#698893');note('Shore ↓',481,210);
          ctx.fillStyle='#d7c3a0';ctx.fillRect(33,204,205,32);line([[35,205],[239,205]],'#677d59');line([[44,215],[91,215],[91,224]],'#526767',[],3);line([[91,224],[217,224]],'#526767',[5,4],3);note('Pipe section',249,229,14);
        } else note(hillside?'Hatched easement':'Second lot',385,196);
      }else if(id==='cabin' && key==='kitchen' || id==='ramble' && key==='kitchen'){
        const well=id==='cabin';
        ctx.fillStyle='#b7beb0';ctx.fillRect(30,68,158,144);ctx.fillStyle='#faf6df';ctx.fillRect(38,76,142,126);
        note(well?'WATER TEST':'HEATER',55,105,18);note(well?'Prior sample':'Service record',53,138,16);
        note(well?'Jun 14, 2024':'Sep 18, 2024',52,171,16);
        note(well?'Pressure tank sample record':'Seller mechanical disclosure',216,91,20);
        note(well?'Compare the sample date to today.':'Dry cabinet base and trap.',216,127);
        note(well?'The new sample belongs in the inspection file.':'Inspect the age label beside the tank.',216,165,15);
      }else{
        const entries={
          'ramble-living':['Lower sash','Opens freely','Condensation at sill corners'],
          'ramble-kitchen':['Sink cabinet','Dry base and trap','Heater age recorded in seller disclosure'],
          'cabin-kitchen':['Private well','Last disclosure sample · two years ago','Inspection sample · see inspector’s report'],
          'range-kitchen':['Electrical service','Older enamel panel','Two-slot receptacles in affected rooms'],
          'range-roof':['Chimney base','Lifted flashing corner','Missing tabs leave felt exposed'],
          'range-living':['Front sash','Stops short on the track','Fine plaster cracks above the frame'],
          'range-rear':['Rear threshold','Depressed finish board','Inspect subfloor before budgeting'],
          'hoyt-kitchen':['Furnace service record','Service sticker on file','Winter utility statements · two attached'],
          'hoyt-rear':['Rear hall','Latch-side seal compressed','Compare visible and infrared views'],
          'duluth-living':['Side window','Failed side pane','Adjacent clear pane for comparison']
        };
        (entries[id+'-'+key]||[]).forEach((s,i)=>{note(s,42,87+i*47,i===0?20:17);line([[42,99+i*47],[580,99+i*47]],'#b3ac98',[],1);});
      }
      fig.className='survey-image';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
      const label=document.createElement('figcaption');label.textContent=title+' · fictional transaction exhibit';
      fig.append(canvas,label);return fig;
    }

    album(id,index=0,back=()=>this.phone('deal')) {
      const photos=ND.listingPhotos[id],lot=this.game.world.features[id],pic=photos[index];
      const actions=[button('Back',back),button('Previous photo',()=>this.album(id,(index+photos.length-1)%photos.length,back)),
        button('Next photo',()=>this.album(id,(index+1)%photos.length,back),true)];
      this.show(lot.name,'album','<figure class="survey-image"><img src="'+pic.src+'" alt="'+escape(pic.name)+'"><figcaption>'+
        escape(pic.name)+' · '+(index+1)+' / '+photos.length+'</figcaption></figure><canvas class="camera-plan" width="240" height="144" aria-label="Floor plan showing photographer position and direction"></canvas>'+this.actions(actions));
      const image=this.content.querySelector('.survey-image img');
      const expand=document.createElement('button');expand.type='button';expand.className='expand-attachment';expand.title='Enlarge photo';expand.setAttribute('aria-label','Enlarge '+pic.name);
      image.replaceWith(expand);expand.append(image);
      expand.onclick=()=>{
        this.show(pic.name,'photo-full','<figure class="full-attachment"><img src="'+pic.src+'" alt="'+escape(pic.name)+'"></figure>'+this.actions([button('Back to album',()=>this.album(id,index,back),true)]));
        this.listen([button('Back to album',()=>this.album(id,index,back))]);
      };
      const plan=this.content.querySelector('.camera-plan');
      if(pic.activity){plan.remove();this.listen(actions);return;}
      const ctx=plan.getContext('2d');
      const range=Math.max(lot.w/2+2,Math.abs(pic.eye[0])+2,Math.abs(pic.eye[1])+2),s=65/range;
      ctx.translate(120,72);ctx.scale(s,s);ctx.strokeStyle='#c9d4c1';ctx.fillStyle='#34473e';ctx.lineWidth=1.3/s;
      ctx.fillRect(-lot.w/2,-lot.d/2,lot.w,lot.d);ctx.strokeRect(-lot.w/2,-lot.d/2,lot.w,lot.d);
      const hall=lot.hallX||0,part=lot.partitionZ??1.26;
      ctx.beginPath();ctx.moveTo(-lot.w/2,part);ctx.lineTo(hall-.85,part);ctx.moveTo(hall+.85,part);ctx.lineTo(lot.w/2,part);ctx.stroke();
      ctx.translate(...pic.eye);const dx=pic.aim[0]-pic.eye[0],dz=pic.aim[1]-pic.eye[1];ctx.rotate(Math.atan2(dz,dx));
      ctx.fillStyle='#d8ad6266';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,Math.min(Math.hypot(dx,dz),4),-.40,.40);ctx.fill();
      ctx.beginPath();ctx.arc(0,0,3/s,0,Math.PI*2);ctx.fillStyle='#ffd990';ctx.fill();
      if(pic.marker && pic.marker.every(v=>v>0 && v<1)){
        const fig=this.content.querySelector('figure'),img=fig.querySelector('img'),frame=document.createElement('div');
        frame.className='evidence-frame';img.replaceWith(frame);frame.append(img);
        const mark=document.createElement('i');mark.className='photo-marker';mark.style.left=(pic.marker[0]*100)+'%';mark.style.top=(pic.marker[1]*100)+'%';
        mark.hidden=true;frame.append(mark);const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Show annotation';toggle.setAttribute('aria-pressed','false');
        toggle.onclick=()=>{mark.hidden=!mark.hidden;toggle.textContent=mark.hidden?'Show annotation':'Hide annotation';toggle.setAttribute('aria-pressed',String(!mark.hidden));};
        fig.append(toggle);
      }
      const details=({
        'range:roof':[.548,.547,.25,'Lifted edge and exposed felt'],
        'ramble:kitchen':[.676,.585,.20,'Heater label and supply lines'],
        'cabin:kitchen':[.47,.60,.27,'Pressure tank label'],
        'duluth:rear':[.36,.528,.51,'Mason’s proposed repair area']
      })[id+':'+pic.id];
      if(details){
        const [u,v,span,name]=details,fig=this.content.querySelector('figure');
        const disclosure=document.createElement('details'),summary=document.createElement('summary');
        summary.textContent='Magnify · '+name;disclosure.append(summary);
        const canvas=document.createElement('canvas');canvas.width=520;canvas.height=264;canvas.setAttribute('aria-label',name);canvas.setAttribute('role','img');
        disclosure.append(canvas);disclosure.className='detail-loupe';fig.after(disclosure);
        const photo=fig.querySelector('img'),paint=()=>{
          if(!photo.naturalWidth || !disclosure.open)return;
          const sw=photo.naturalWidth*span,sh=sw*canvas.height/canvas.width;
          const sx=Math.max(0,Math.min(photo.naturalWidth-sw,photo.naturalWidth*u-sw/2)),sy=Math.max(0,Math.min(photo.naturalHeight-sh,photo.naturalHeight*v-sh/2));
          const pen=canvas.getContext('2d');pen.drawImage(photo,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
          if(id==='duluth'){
            pen.save();pen.setLineDash([6,4]);pen.lineWidth=2;pen.strokeStyle='#ffdf82';pen.beginPath();
            const path=[[.176,.507],[.494,.451],[.510,.572],[.205,.688],[.176,.507]];
            for(const [i,[x,y]] of path.entries())pen[i?'lineTo':'moveTo']((photo.naturalWidth*x-sx)/sw*canvas.width,(photo.naturalHeight*y-sy)/sh*canvas.height);
            pen.stroke();pen.restore();
          }
        };disclosure.ontoggle=paint;photo.addEventListener('load',paint,{once:true});
      }
      const pair=({ramble:{rear:'outside',outside:'rear',trap:'kitchen',kitchen:'trap'},range:{roof:'roof-walk','roof-walk':'roof'},duluth:{rear:'front',pane:'living'},cabin:{winter:'front',front:'winter',aerial:'agreement',agreement:'aerial',lane:'agreement',living:'agreement'}})[id]?.[pic.id];
      const paired=pair && photos.findIndex(p=>p.id===pair);
      if(pair && paired>=0){const other=photos[paired],b=document.createElement('button');b.className='paired-evidence';b.type='button';
        const img=document.createElement('img');img.src=other.src;img.alt='';b.append(img,document.createTextNode(other.name));b.onclick=()=>this.album(id,paired,back);this.content.querySelector('figure').after(b);}
      const sheet=this.fieldSheet(id,pic.id);
      if(sheet){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='View annotated field sheet';details.append(summary,sheet);this.content.querySelector('figure').after(details);}
      if(id==='hoyt' && pic.id==='rear') this.content.querySelector('figure').after(this.thermalEvidence());
      this.listen(actions);
    }

    thermalEvidence() {
      const fig=document.createElement('figure'),canvas=document.createElement('canvas');
      canvas.width=480;canvas.height=288;
      const ctx=canvas.getContext('2d'), field=ctx.createImageData(canvas.width,canvas.height);
      const stops=[[27,23,60],[56,50,117],[124,55,111],[200,91,74],[246,167,81],[254,231,149]];
      for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
        const inDoor=x>=180 && x<302 && y>24 && y<272;
        const inGlass=x>196 && x<286 && y>48 && y<129;
        const jamb=Math.exp(-Math.pow((x-182)/8,2))*Math.exp(-Math.pow((y-167)/78,4));
        const temp=(inGlass?.50:inDoor?.72:.88)-.58*jamb+.015*Math.sin(x*.071+y*.028);
        const pos=Math.min(4.999,Math.max(0,temp*5)),i=Math.floor(pos),a=stops[i],b=stops[i+1],k=(y*480+x)*4;
        for(let j=0;j<3;j++)field.data[k+j]=a[j]+(b[j]-a[j])*(pos-i);
        field.data[k+3]=255;
      }
      ctx.putImageData(field,0,0);
      ctx.fillStyle='#22232d';ctx.fillRect(395,16,78,151);
      for(let i=0;i<6;i++){ctx.fillStyle='rgb('+stops[5-i].join(',')+')';ctx.fillRect(403,23+i*22,15,22);}
      ctx.fillStyle='#fff';ctx.font='14px system-ui';ctx.fillText('70°F',425,38);ctx.fillText('58°F',425,94);ctx.fillText('46°F',425,150);
      const label=document.createElement('figcaption');label.textContent='Rear hall · simulated infrared survey. The cool band follows the latch-side seal.';
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',label.textContent+' Scale 46 to 70 degrees Fahrenheit.');
      fig.className='survey-image';fig.append(canvas,label);return fig;
    }

    observation(note,closer=false) {
      const g = this.game;
      if(g.comfort.defects==='Hard' && !closer){
        this.dialog(note[1],['From a few steps away you can only see the outline. Inspect the surface in side light.'],[button('Take a closer look',()=>this.observation(note,true)),button('Keep looking',()=>this.close())]);return;
      }
      if(g.comfort.defects==='Easy')this.notice(note[3]?'A condition here merits a closer professional inspection.':'This observation records routine upkeep.');
      const visitor = ND.visitors[g.career.file.id];
      const lot=g.world.features[g.career.file.id],look=g.world.evidence(lot,note[0])||g.world.walkPoints(lot)[note[0]];
      if(look)g.world.fixtureLook={point:look,key:note[0],until:g.seconds+9};
      const log = (flag) => {
        const result = g.career.observe(note[0],flag);
        if (!result) return;
        g.sound.progress(flag?'flag':'observation');
        if(!g.reducedMotion && !g.comfort.noFlashes && !g.comfort.quietRewards)byId('tour-progress').animate([{backgroundColor:'#387849'},{backgroundColor:'#19362d'}],{duration:650});
        this.close();
        if(g.practice && g.career.record.stage==='offer'){
          this.dialog('Practice complete',g.career.file.notes.map(n=>n[1]+' · '+(g.career.record.flags?.includes(n[0])?'Flagged for inspection':'Logged as routine')),
            [button('Back to title',()=>g.quitToTitle(),true)]);return;
        }
        const reason = note[4] || (result.important ? 'This condition can affect the inspection or repair estimate.' :
          'This is a routine condition to document for the client.');
        const scoring = result.matched ? '' : result.important ?
          ' Missing it cost you trust.' : ' Over-flagging a routine item cost a little trust.';
        const bonus = result.bonus ? ' Includes an agent-perk bonus.' : '';
        g.world.exitLook=g.career.record.notes.length===g.career.file.notes.length;
        g.changed(reason+scoring+bonus);
        if(g.career.record.stage==='offer'){
          const lines=g.career.file.notes.map(n=>n[1]+' · '+(g.career.record.flags?.includes(n[0])?'Flagged for inspection':'Logged as routine'));
          this.dialog('Walkthrough complete',lines,[button('Review the offer',()=>this.phone('deal'),true),button('Back to property',()=>this.close())]);
        }
        this.visitorLine(visitor,visitor.reactions?.[note[0]] ??
          (result.important ? 'Thanks for pointing that out. I want the inspector to look at it.' :
            'Thanks. That helps me understand the condition.'));
      };
      this.dialog(note[1],[note[2],'Flag a significant defect for +14 base trust, or routine wear for −2. Logging routine wear earns +9, but overlooking a defect costs 5. Agent perks and the 100-point cap apply.'],[
        button('Flag for follow-up',() => log(true)),
        button('Log as routine',() => log(false)),
        ...(g.career.file.id==='hoyt' && note[0]==='kitchen'?[button('Adjust the thermostat',()=>{
          g.world.testFixture('hoyt','kitchen');this.close();this.notice(g.world.fixtureTests.get('hoyt:kitchen')?'Set point 69°F':'Set point 67°F');
        })]:[]),
        ...(g.career.file.id==='ramble' && note[0]==='kitchen'?[button('Open or close the sink cabinet',()=>{
          g.world.testFixture('ramble','kitchen');this.close();this.notice('Inspect the dry base, trap and two shutoffs below the sink.');
        })]:[]),
        ...(['ramble','range'].includes(g.career.file.id) && note[0]==='living'?[button('Test the sash',()=>{
          g.world.testFixture(g.career.file.id,'living');this.close();this.notice(g.career.file.id==='range'?'The sash sticks just above the sill.':'The sash slides freely.');
        })]:[]),
        button('View evidence photo',()=>{
          const id=g.career.file.id,photos=ND.listingPhotos[id];
          this.album(id,Math.max(0,photos.findIndex(pic=>pic.id===note[0])),()=>this.observation(note));
        }),
        button('Keep looking',() => this.close()),
      ]);
      if(g.career.file.id==='hoyt' && note[0]==='rear')
        this.content.querySelector('.dialog-copy').append(this.thermalEvidence());
    }

    briefInspector(fromProperty = false) {
      const g = this.game;
      const c = g.career;
      this.dialog('Brief Riley',[
        'Which observation should Riley start with? A specific concern gives you evidence if you ask for a repair credit.',
      ],[
        ...c.file.notes.map((note)=>button(note[1],() => {
          const result = c.prepareInspection(note[0]);
          if (result) {
            g.changed();
            this.dialog('Riley’s reply',[result.reason || (result.prepared ? 'I’ll document that first.' : 'I’ll check it during the walkthrough.')],[
              button('Back to appointment',() => fromProperty ? this.beginInspection() : this.phone('deal'),true),
            ]);
          }
        })),
        button('Back',() => fromProperty ? this.beginInspection() : this.phone('deal')),
      ]);
    }

    beginInspection() {
      const g = this.game;
      const c = g.career;
      const site = g.world.features[c.file.id];
      const r = c.record;
      if (r.stage!=='inspection') return;
      if (r.inspectionWalk && c.state.minute>=r.inspectAt) {
        g.enterBuilding(site);
        return;
      }
      const inspector = ND.visitors.inspector;
      const copies = ['Inspection appointment '+time(r.inspectAt,true)+'.'];
      const actions = [];
      if (c.state.minute>=r.inspectAt) {
        copies.push('Head inside with the inspector and review the marked finding.');
        actions.push(button('Walk the inspection',() => {
          if (!c.startInspection()) return;
          this.close();
          g.changed();
          g.enterBuilding(site);
          this.visitorLine(inspector,inspector.greeting);
        },true));
      } else {
        copies.push('The inspector is due at the appointment. You can send Riley your main concern while you wait.');
        if (!r.inspectionBriefed) actions.push(button('Brief the inspector',() => this.briefInspector(true),true));
        if (c.canWait(r.inspectAt)) actions.push(this.appointmentWait(r.inspectAt,() => this.beginInspection()));
      }
      actions.push(button('Back to the property',() => this.close()));
      this.dialog('Meet '+inspector.name,copies,actions);
    }

    inspection() {
      const g = this.game;
      const c = g.career;
      const r = c.record;
      const f = c.file;
      if (!r.inspectionWalk || c.state.minute<r.inspectAt) return this.beginInspection();
      const credit=c.repairCredit;
      const resolve = (decision) => {
        const result = c.inspection(decision);
        if (!result) return;
        if(result.lost){g.changed(r.outcome);this.phone('deal');return;}
        if (result.counter) {
          g.changed('The seller offered '+money(result.counter)+' toward the repair.');
          this.inspection();
          return;
        }
        g.changed((result.agreed ? money(result.agreed)+' credit documented.' : 'Inspection complete.')+' Bring the file to the office.');
        this.close();
      };
      const actions = [button('Proceed at contract terms',() => resolve('as-is'),!credit)];
      if(credit)actions.push(button('Request seller repair · 1 round / 12 min',()=>resolve('repair')));
      if (r.inspectionOffer) actions.unshift(button('Accept '+money(r.inspectionOffer)+' credit',() => resolve('counter'),true));
      else if (credit) actions.unshift(button((f.side==='seller'?'Authorize ':'Request ')+money(credit)+' credit',() => resolve('full'),true));
      if (credit>1) actions.push(button('Propose a partial credit',()=>{
        const max=r.inspectionOffer||credit;
        this.show('Negotiate repair credit','dialog','<form id="partial-credit" class="offer-form"><p>The seller reviews the documented repair cost. You can accept a smaller credit if the evidence falls short.</p><label>Proposed credit ($1–'+money(max)+')<input type="number" min="1" max="'+max+'" required name="amount"></label><button>Send proposal</button></form>');
        const form=byId('partial-credit'),projection=document.createElement('p');projection.setAttribute('role','status');form.append(projection);
        form.oninput=()=>{const value=form.elements.amount.valueAsNumber;if(!Number.isFinite(value))projection.textContent='';else projection.textContent=value>max?'Above the documented repair cost.':!c.creditSupported && value>credit/2?'Seller likely to counter at '+money(Math.round(credit/2))+'.':'Request is within the supported range.';};
        form.onsubmit=event=>{event.preventDefault();resolve(Number(new FormData(event.target).get('amount')));};
      }));
      if (f.side!=='seller') actions.push(button('Use the inspection contingency',() => this.withdrawDeal(true)));
      const currentFocus=r.inspectionFocus||f.notes.find(n=>n[3] && n[0]!=='roof')?.[0]||'rear';
      const evidenceId='evidence-'+c.visitorKey()+'-'+currentFocus;
      if(!c.state.ledger.some(l=>l.item===evidenceId))actions.push(button('Photograph this condition · +$500 evidence',()=>{
        this.close();g.scenicPhoto({id:evidenceId,name:f.client+' · '+(f.notes.find(n=>n[0]===currentFocus)?.[1]||currentFocus),evidence:true});
      }));
      const month=Math.floor(c.day.index/30),freeOpinion=c.relationship('inspector')==='Trusted' && !c.state.ledger.some(l=>l.kind==='second-opinion' && l.freeMonth===month),opinionPrice=freeOpinion?0:150;
      if(!r.secondOpinion)actions.push(button('Commission a second opinion · '+money(opinionPrice),()=>{
        if(c.state.cash<opinionPrice){this.notice('A second opinion costs '+money(opinionPrice)+'.');return;}
        if(r.secondOpinion)return;c.state.cash-=opinionPrice;r.secondOpinion=true;c.addTime(20);
        c.state.ledger.push({kind:'second-opinion',label:'Independent inspection',freeMonth:freeOpinion?month:null,day:c.state.minute,amount:-opinionPrice});
        const hidden={ramble:'An abandoned sump discharge is draining back under the porch.',cabin:'A concealed supply elbow leaks slowly below the dock wash station.',range:'The attic-side flashing has an open lap behind a chimney.',hoyt:'A disconnected bathroom exhaust duct terminates inside the attic.',duluth:'A blocked uphill drain sends runoff toward the lower foundation.'};
        r.secondFinding=hidden[f.baseId||f.id];
        g.changed('Second report added to the file');this.inspection();
      }));
      const defects=f.notes.filter(note=>note[3]);
      for(const note of defects)actions.push(button('Riley · show me '+note[1],()=>{
        r.inspectionFocus=note[0];this.close();const site=g.world.features[f.id],target=g.walkPoints(site)[note[0]];
        g.world.fixtureLook={key:note[0],point:target,until:g.seconds+7};g.save();g.frameDirty=true;
        this.visitorLine(g.world.visitor||ND.visitors.inspector,note[2]);
      }));
      const inspected=f.notes.find(n=>n[0]===r.inspectionFocus) || f.notes.find(n=>n[3] && n[0]!=='roof')||f.notes.at(-1);
      const tips={ramble:'Follow the downspout to its discharge point before blaming the foundation.',cabin:'Compare the well record with the well head you can see.',range:'Check whether each patch of new flashing sheds water toward the gutter.',hoyt:'Compare the thermostat response with the last service record.',duluth:'Walk the uphill side to see where meltwater goes.'};
      const copies=[f.report,'Paperwork · '+c.inspectionMinutes+' minutes.'+(c.owns('assistant')?' Your transaction coordinator prepares the addendum.':' Hiring a transaction coordinator costs $1,100 and saves up to ten minutes per inspection.'),'Riley’s tip · '+tips[f.baseId||f.id]+' '+['Write down what you can see before guessing at a cause.','Check the service date against the physical equipment tag.','Look downhill to find the discharge point.','Use a photo of the full wall before framing the defect.'][c.totalClosed%4],'On site with Riley · '+inspected[1]+'.','Inspection appointment '+time(r.inspectAt,true)+'.'];
      if (f.advisor==='bridger' && g.career.state.agent!=='bridger') {
        copies.push('Bridger will arrive fifteen minutes after the inspection begins.');
      }
      const previous=c.state.ledger.findLast(l=>l.kind==='moving-day' && l.site!==f.id);
      if(previous)copies.push('Riley remembers '+g.world.features[previous.site].name+' · “Compare the inspection scope to that one. This time our lead item is '+inspected[1].toLowerCase()+'.“');
      if(r.secondFinding){
        copies.push('Second opinion · '+r.secondFinding);
        if(!r.disclosure){
          actions.unshift(button('Share full report and proceed as-is · +3 trust, no repair credit',()=>{
            r.disclosure='full';c.trust(3,'You shared the independent report before moving forward.');resolve('as-is');
          }),button('Share the summary only · complaint risks −10 trust and $200',()=>{
            if(r.disclosure)return;r.disclosure='summary';r.complaintAt=c.nextWorkday+60;g.changed('Summary delivered. Full independent finding is still in the file.');this.inspection();
          }));
        }
      }
      if (r.arcadeSeptic) copies.push('The contractor confirmed the failed septic report and included the work in the estimate.');
      if (f.side==='seller' && credit<f.repair) copies.push('Your seller has authorized up to '+money(credit)+' for this repair.');
      if (f.side!=='seller' && credit) {
        copies.push(r.inspectionOffer ? 'The seller will cover '+money(r.inspectionOffer)+'. Your buyer can accept, proceed without the credit, or withdraw.' :
          c.creditSupported ? 'Riley documented the concern you raised. You have evidence for the full credit.' :
          'The finding came up late. The seller may share the cost if you ask for a credit.');
      }
      copies.push('Documented credit earns +5 trust. An unsupported full request costs 3. A buyer taking on a repair without credit costs 3.');
      actions.push(button('Look at this condition again',()=>{this.close();const q=g.inspectionPoint(g.world.features[f.id]);g.player.yaw=Math.atan2(q.x-g.player.x,g.player.z-q.z);g.frameDirty=true;}));
      this.dialog('Inspection with '+ND.visitors.inspector.name,copies,actions);
    }

    warpShack() {
      const available = ND.arcadeDestinations.filter((name) => this.game.world.townStops[name]);
      this.dialog('Ice-fishing shack',[
        'The GPS kiosk shows nearby destinations and highway coin runs. Choose a shortcut. Your SUV comes with you and the workday advances '+ND.shortcutMinutes+' minutes.',
      ],[...available.map((name) => button(name,() => this.game.warpTo(name),name===available[0])),button('Kiosk · nearby coins and listings',()=>{const g=this.game,c=g.career,items=g.arcade.road.filter(p=>p.kind==='coin' && !c.hasPrize(g.arcade.pickupId(p,c))),homes=ND.files.filter(f=>c.state.files[f.id]?.stage==='lead').map(f=>g.world.features[f.id]).sort((a,b)=>Math.hypot(a.x-g.player.x,a.z-g.player.z)-Math.hypot(b.x-g.player.x,b.z-g.player.z));this.dialog('Ice-shack GPS',[items.length+' uncollected highway coins.',...homes.slice(0,3).map(l=>l.name+' · '+l.town)],[button('Open regional map',()=>this.map())]);}),button('Show coin runs on map',()=>{this.map();}),button('Snowbank course',()=>this.snowInvite())]);
      this.activityImage('shack');
    }

    stockMarket(){
      const g=this.game,c=g.career,quotes=c.stockMarket(),actions=[];
      for(const s of quotes)for(const shares of [1,-1]){
        if(shares<0 && !s.count)continue;
        actions.push(button((shares>0?'Buy ':'Sell ')+s.name+' · '+money(s.price),()=>{const ok=c.tradeStock(s.id,shares);g.changed(ok?'Trade recorded.':'Insufficient cash or shares.');this.stockMarket();}));
      }
      actions.push(button('Hold · back to Ledger',()=>this.phone('ledger')));
      const featured=quotes[Math.floor(c.day.index/7)%quotes.length];
      const headline=featured.price>featured.prior?'New orders lift the weekly quote.':featured.price<featured.prior?'Slower bookings pull the weekly quote down.':'Local orders hold steady this week.';
      this.dialog('Northland paper market',[featured.name+' · '+headline,...quotes.map(s=>s.name+' · '+money(s.price)+' per share · '+s.count+' owned · '+(s.price>=s.prior?'+':'−')+money(Math.abs(s.price-s.prior))+' this week.')],actions);
    }

    monthlyRankings(){
      const c=this.game.career,rows=c.monthlyRecords();
      this.dialog('Personal monthly leaderboard',rows.map((row,i)=>(i+1)+'. Month '+(row.index+1)+' · '+row.closed+' closings · '+money(row.volume)+' in recorded sales.'),[...rows.map(row=>button('Open month '+(row.index+1),()=>this.dialog('Month '+(row.index+1)+' report',[row.closed+' closings · '+money(row.volume)+' recorded volume.','Income '+money(row.income)+' · expenses '+money(row.expenses)+' · net '+money(row.income-row.expenses)+'.','Mean trust at closing · '+(row.closed?Math.round(row.trust/row.closed)+'/100':'No closed files')],[button('Monthly leaderboard',()=>this.monthlyRankings())]))),button('Back to Ledger',()=>this.phone('ledger'))]);
    }

    careerStats(){
      const c=this.game.career,s=c.careerStats();
      const lines=[ND.careerRanks[c.rankIndex].title+' · '+s.closed+' closings · '+money(s.volume)+' sold.','Average final trust · '+(s.trust===null?'No recorded closings':s.trust+'/100'),'Best recorded sale · '+(s.best?s.best.client+' · '+money(s.best.price):'No recorded sale price yet'),'Longest closing streak · '+s.longest+' consecutive days with a closing.'];
      this.dialog('Career statistics',lines,[button('Save career card',()=>{
        const card=document.createElement('canvas');card.width=960;card.height=520;
        const ctx=card.getContext('2d');ctx.fillStyle='#17382f';ctx.fillRect(0,0,960,520);ctx.fillStyle='#ebc894';ctx.font='26px system-ui';ctx.fillText('PEMBERTON  /  NORTH DESK',52,72);ctx.font='bold 48px Georgia';ctx.fillStyle='#fbf4e5';ctx.fillText(ND.agents[c.state.agent].name,52,150);
        ctx.font='25px system-ui';lines.forEach((line,i)=>ctx.fillText(line,52,233+i*51,854));
        const a=document.createElement('a');a.download='North-Desk-career.png';a.href=card.toDataURL('image/png');a.click();this.notice('Career card saved.');
      }),button('Back to Ledger',()=>this.phone('ledger'))]);
    }

    brokerOffice(){
      if(this.game.career.rankIndex<4)return;
      this.dialog('Your broker office',['Review the office pipeline, assign the next file or settle a closing.'],[button('Files and assignments',()=>this.phone('inbox')),button('Settlement desk',()=>this.desk()),button('Office accounts',()=>this.phone('ledger'))]);
    }

    experienceBar(){
      const c=this.game.career,rank=ND.careerRanks[c.rankIndex],next=ND.careerRanks[c.rankIndex+1];
      return '<p class="career-experience"><label>'+escape(rank.title+(next?' → '+next.title:' · Highest rank'))+'<progress aria-label="Career rank progress" max="100" value="'+c.rankProgress+'"></progress></label><small>'+c.rankProgress+'%'+(next?' · '+c.totalClosed+' / '+next.closings+' closings · '+money(c.state.volume||0)+' / '+money(next.volume)+' sold':'')+'</small></p>';
    }

    marketingPlan(){
      const g=this.game,c=g.career;
      this.show('Monthly marketing budget','dialog','<form id="ad-budget"><label>Budget per 30-day month<input type="range" name="budget" min="0" max="500" step="25" value="'+c.marketingBudget+'"></label><p id="ad-forecast" aria-live="polite"></p><button>Save monthly budget</button></form>');
      const form=this.content.querySelector('form'),input=form.elements.budget,output=form.querySelector('p');
      const preview=()=>{output.textContent=money(input.valueAsNumber)+' per month · '+Math.floor(input.valueAsNumber/100)+' extra leads per week starting with the next paid month. Lead quality '+Math.min(5,1+Math.floor(input.valueAsNumber/125))+'/5. Five-star leads earn 10% higher commission and +1 on trust gains of at least three.';};input.oninput=preview;preview();
      form.onsubmit=e=>{e.preventDefault();c.setMarketingBudget(input.valueAsNumber);g.changed();this.phone('ledger');};
    }

    savingsTarget(){
      const c=this.game.career,minimum=Math.max(1,Math.floor(c.state.cash)+1);
      const back=[button('Back to Ledger',()=>this.phone('ledger'))];
      this.show('Savings goal','dialog','<form id="savings-goal" class="offer-form"><label>Target balance in dollars<input name="target" type="number" required min="'+minimum+'" max="100000000" step="1" value="'+Math.max(minimum,c.savingsGoal?.target||50000)+'"></label><button>Save target</button></form>'+this.actions(back));
      this.listen(back);
      this.content.querySelector('#savings-goal').onsubmit=event=>{
        event.preventDefault();if(c.setSavingsGoal(event.currentTarget.elements.target.valueAsNumber)){this.game.changed();this.phone('ledger');}
      };
    }

    lakeRetreat(){
      const c=this.game.career;if(!c.owns('lake-retreat'))return;
      const actions=[button('Back to Ledger',()=>this.phone('ledger'))];
      for(const item of c.shop.filter(i=>i.id.startsWith('retreat-') && !c.owns(i.id)))actions.push(button(item.name+' · '+money(item.price),()=>{
        if(!c.purchase(item.id)){this.notice('Insufficient funds.');return;}this.game.changed();this.lakeRetreat();
      }));
      const quilt=c.owns('retreat-quilt'),paddles=c.owns('retreat-paddles'),lamp=c.owns('retreat-lamp');
      const furnishings=[quilt && 'star quilt',paddles && 'ash paddles',lamp && 'amber lamp'].filter(Boolean);
      const photo=ND.listingPhotos.cabin.find(p=>p.id==='front')||ND.listingPhotos.cabin[0];
      this.show('Your lake cabin','dialog','<div class="retreat-room" role="img" aria-label="'+escape('Window bench'+(furnishings.length?' with '+furnishings.join(', '):''))+'"><img class="retreat-window" alt="" src="'+photo.src+'"><i class="retreat-bench"></i>'+(quilt?'<i class="retreat-quilt"></i>':'')+(paddles?'<i class="retreat-paddles"></i>':'')+(lamp?'<i class="retreat-lamp"></i>':'')+'</div>'+this.actions(actions));this.listen(actions);
    }

    homeVisit(){
      const c=this.game.career,decor=c.owns('home-furniture'),actions=[button('Back to Ledger',()=>this.phone('ledger'))];
      this.show('Your Grand Rapids home','dialog','<figure class="listing-cover"><img src="'+ND.listingPhotos.ramble[0].src+'" alt="Grand Rapids starter home"><figcaption>'+ (decor?'Your new rug, reading table and sofa are set up.':'You have the keys. There is room for a sofa and a table.')+'</figcaption></figure>'+this.actions(actions));this.listen(actions);
    }

    soldWall(){
      const gallery=this.game.career.state.ledger.filter(l=>l.kind==='scenic-photo' && l.item.startsWith('sold-'));
      const cards=gallery.slice().reverse().map(photo=>'<figure class="listing-cover">'+(photo.photo?.startsWith('data:image/jpeg;base64,')?'<img src="'+escape(photo.photo)+'" alt="'+escape(photo.label)+'">':'')+'<figcaption>'+escape(photo.label)+'</figcaption></figure>');
      const actions=[button('Back to work',()=>this.close())];this.show('North Desk SOLD wall','dialog',(cards.join('')||'<p>Your first portrait is being developed.</p>')+this.actions(actions));this.listen(actions);
    }

    referralBoard() {
      const g=this.game,files=ND.files.filter(f=>g.career.state.files[f.id].stage!=='upcoming').map(f=>({f,r:g.career.state.files[f.id]}));
      const group=r=>r.stage==='lost'||r.stage==='closed'?2:r.stage==='lead'?0:1;
      const kind=['New referrals','In progress','Archived'];
      this.seenBoardFiles??=new Set();
      const columns=kind.map((name,i)=>{
        const rows=files.filter(p=>group(p.r)===i).map(({f,r})=>{
          const active=f.id===g.career.file.id,lot=g.world.features[f.id],picture=ND.listingPhotos[f.id][0];
          const key=f.id+'-'+(g.career.state.deals[f.id]?.gen||0),incoming=i===0 && !this.seenBoardFiles.has(key);
          this.seenBoardFiles.add(key);
          return '<button class="referral-paper'+(incoming?' arriving':'')+(active?' selected':'')+(i===2?' filed':'')+'" data-referral="'+f.id+'">'+
            (i!==0?'<img alt="" src="'+picture.src+'">':'')+'<b>'+escape(f.client)+'</b><small>'+escape(lot.name)+'</small></button>';
        });
        return '<section><h3>'+name+'</h3>'+rows.join('')+(i===0?'<span aria-hidden="true" class="empty-pin"></span>':'')+'</section>';
      });
      this.show('Regional referral board','board','<div class="pinned-referrals">'+columns.join('')+'</div>'+this.actions([button('Ledger',()=>this.phone('ledger'))]));
      const staff=g.career.file.staff,photo=ND.listingPhotos.office.find(p=>p.id==='intro-'+staff);
      if(photo){const intro=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');
        intro.className='board-intro';image.src=photo.src;image.alt=photo.name;caption.textContent=ND.agents[staff].name+' · '+g.career.file.client+' referral';intro.append(image,caption);this.content.prepend(intro);}
      this.listen([button('Ledger',()=>this.phone('ledger'))]);
      for(const card of this.content.querySelectorAll('[data-referral]'))card.onclick=()=>this.album(card.dataset.referral,0,()=>this.referralBoard());
    }

    activityImage(id) {
      const photo=ND.listingPhotos.office.find(p=>p.id===id);
      if(!photo)return;
      const pic=document.createElement('img');pic.src=photo.src;pic.alt=photo.name;pic.className='activity-entry';
      this.content.querySelector('.dialog-copy')?.prepend(pic);
    }

    listingShoot(){
      const g=this.game,c=g.career,s=g.world.features[c.file.id],points=g.walkPoints(s),series='listing-'+c.file.id+'-'+(c.state.deals[c.file.id]?.cycle||0)+'-'+c.file.client;
      const frames=[['Front elevation',s.entry],['Living room',points.living],['Kitchen',points.kitchen],['Rear approach',points.rear||s.entry],['Exterior detail',s]].filter(x=>x[1]);
      const i=frames.findIndex((_,n)=>!c.state.ledger.some(l=>l.item===series+'-'+n));
      if(i<0){this.dialog('Listing portfolio',['Five listing photos are in your scrapbook.'],[button('See photos',()=>this.scrapbook())]);return;}
      const [name,p]=frames[i],dist=Math.hypot(p.x-g.player.x,p.z-g.player.z);
      this.dialog('Listing photo shoot',[name+' · Shot '+(i+1)+' of '+frames.length+' · '+Math.round(dist)+' m. Stand 1–15 m from the subject, face it and release the shutter.'],[button('Release shutter',()=>{
        const angle=Math.atan2(p.x-g.player.x,g.player.z-p.z)-g.player.yaw;
        if(dist<.7 || dist>15 || Math.cos(angle)<.65){this.notice('Move or turn to frame '+name+'.');return;}
        const score=Math.round(100*Math.cos(angle)*(1-Math.min(.4,Math.abs(5-dist)/30)));
        const id=series+'-'+i;c.state.ledger.push({kind:'framing',item:id,label:name,score,amount:0,day:c.state.minute});
        if(i===frames.length-1 && !c.state.ledger.some(l=>l.kind==='photo-bonus' && l.item===series)){
          const scores=c.state.ledger.filter(l=>l.kind==='framing' && l.item.startsWith(series+'-'));const prize=Math.round(scores.reduce((n,l)=>n+l.score,0)/scores.length/4);
          c.state.cash+=prize;c.state.ledger.push({kind:'photo-bonus',item:series,label:'Listing photography',amount:prize,day:c.state.minute});
        }this.close();g.scenicPhoto({id,name:c.file.name+' · '+name+' · '+score+'/100',closing:true});
      }),button('Return to viewfinder',()=>this.close())]);
    }
    videoTour(){
      const g=this.game,c=g.career,s=g.world.features[c.file.id];
      if(Math.hypot(g.player.x-s.x,g.player.z-s.z)>35){this.notice('Travel to the active property to film.');return;}
      if(g.tourRecorder){this.notice('Your tour is recording. Walk through the listing.');return;}
      if(!g.canvas.captureStream || !window.MediaRecorder){this.notice('Video capture is unavailable in this browser. The listing photo shoot is available.');return;}
      this.dialog('Record a listing tour',['Walk through the house for 30 seconds. The finished video downloads to this device.'],[button('Start recording',()=>{
        this.close();let stream,rec;try{stream=g.canvas.captureStream(12);rec=new MediaRecorder(stream);}catch{stream?.getTracks().forEach(t=>t.stop());this.notice('Video recording is unavailable here.');return;}
        const file=c.file.id,name=c.file.client,blobParts=[];g.tourRecorder=rec;
        rec.ondataavailable=e=>{if(e.data.size)blobParts.push(e.data);};
        rec.onstop=()=>{g.tourRecorder=null;stream.getTracks().forEach(t=>t.stop());if(!blobParts.length)return;const blob=new Blob(blobParts,{type:rec.mimeType}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='North Desk - listing tour.'+(blob.type.includes('mp4')?'mp4':'webm');a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
          if(g.career===c && g.started && !c.state.ledger.some(l=>l.kind==='video-tour' && l.item===file && l.client===name)){c.state.ledger.push({kind:'video-tour',item:file,client:name,label:'Listing video tour',followers:10,amount:0,day:c.state.minute});g.changed('Listing tour saved · +10 followers toward your next referral.');}};
        rec.start();this.notice('Recording your listing for 30 seconds');setTimeout(()=>{if(rec.state==='recording')rec.stop();},30000);
      }),button('Cancel',()=>this.close())]);
    }
    composePost(){
      const g=this.game,c=g.career,photos=c.state.ledger.filter(l=>l.kind==='scenic-photo' && l.photo && !c.state.ledger.some(p=>p.kind==='social-post' && p.item===l.item));
      this.dialog('Choose a photo',photos.length?['Choose an unpublished photo from your scrapbook.']:['Photograph a listing or a town to make your first post.'],[...photos.map(photo=>button(photo.label,()=>this.dialog('Choose a caption',[photo.label],['A closer look at '+photo.label,'An ordinary day up north','What would you like to see next?'].map((caption,i)=>button(caption,()=>{c.state.ledger.push({kind:'social-post',item:photo.item,label:caption,likes:[18,6,12][i],followers:[6,2,4][i],amount:0,day:c.state.minute});g.changed([18,6,12][i]+' local likes · '+[6,2,4][i]+' new followers. Every 100 followers bring a weekly inquiry.');this.phone('inbox');}))))),button('Back to Team',()=>this.phone('team'))]);
    }
    trustHistory(client){
      const c=this.game.career,all=c.state.ledger.filter(l=>l.kind==='trust-history'),old=[...c.state.recaps,c.day].flatMap(d=>d.trustLog||[]);
      const known=new Set(all.map(l=>[l.minute,l.client,l.line].join('|')));
      const history=[...old.filter(l=>!known.has([l.minute,l.client,l.line].join('|'))),...all].filter(l=>!client || l.client===client).sort((a,b)=>b.minute-a.minute);
      return '<details class="trust-history"><summary>Trust history · '+history.length+'</summary><ol>'+history.map(l=>'<li>'+escape(time(l.minute,true)+' · '+l.client+' · '+l.line+(Number.isFinite(l.total)?' · '+l.total+'/100':''))+'</li>').join('')+'</ol></details>';
    }
    trustLedger(){
      const back=[button('Back to Deal',()=>this.phone('deal'))];this.show('Trust ledger','dialog',this.trustHistory()+this.actions(back));this.content.querySelector('details').open=true;this.listen(back);
    }
    searchLedger(){
      const c=this.game.career,back=[button('Back to Ledger',()=>this.phone('ledger'))];this.show('Search past transactions','dialog','<label>Client or event <input id="ledger-query" type="search"></label><label>Category <select id="ledger-kind"><option value="">All activity</option><option value="deal">Deal</option><option value="trust">Trust</option><option value="money">Money</option></select></label><ol id="ledger-results"></ol>'+this.actions(back));this.listen(back);
      const input=byId('ledger-query'),list=byId('ledger-results');const update=()=>{list.replaceChildren();const needle=input.value.trim().toLowerCase();
        for(const l of c.state.ledger.slice().reverse()){const kind=byId('ledger-kind').value;if((kind==='trust' && l.kind!=='trust-history')||(kind==='money' && !l.amount)||(kind==='deal' && !l.client && !['commission','moving-day','client-referral'].includes(l.kind)))continue;const words=[l.client,l.from,l.label,l.kind,l.item].filter(Boolean).join(' · ');if(!words.toLowerCase().includes(needle))continue;const row=document.createElement('li');row.textContent=time(l.day,true)+' · '+words+(l.amount?' · '+money(l.amount):'');list.append(row);}if(!list.childElementCount)list.textContent='No matching entry.';};input.oninput=byId('ledger-kind').onchange=update;update();
    }
    weeklyReports(){
      const c=this.game.career,reports=c.state.ledger.filter(l=>l.kind==='weekly-report').reverse();this.dialog('Weekly reports',reports.length?reports.map(l=>'Week '+l.week+' · Grade '+['F','D','C','B','A'][Math.min(4,Math.max(0,Number(l.closed>0)+Number(l.trust>0)+Number(l.kept>0)+Number(l.kept>0 && !l.missed)-Number(l.missed>1)))]+' · '+l.closed+' closed · '+l.kept+' appointments kept · '+l.missed+' missed · '+l.trust+' trust · '+money(l.net)+' net · '+l.miles.toFixed(1)+' mi'):['The first report is ready after Sunday’s workday.'],[button('Back to Ledger',()=>this.phone('ledger'))]);
    }
    dailyTip(day){
      const tips=['Book a showing in Deal.','On Phone → Deal, read the advisor range and compare seller net before you submit an offer.','Use Go to marker to follow a walkable route.','Review the settlement credit.','Call your lender before writing.','Park at the marked property bay.','Review your weekly Ledger.','Follow the outdoor sign to view flashing.','Check the repair allowance before accepting.','Ask a teammate to cover a conflicting appointment.','Compare driving and fast travel costs.','At the front door, choose Open lockbox when the prompt names the active property.','Check regional referrals after promotion.','Call past clients for a referral.','Visit the arcade for office prizes.','Use the camera reset when entering a new room.','Review the trust log after an inspection.','Check the next deadline in your agenda.','Build a reserve for monthly rent.','Look up the route before leaving the office.','Visit a geocache along a showing route.','Check the buyer’s approval ceiling.','Read the inspector’s finding before choosing a credit.','Save an original listing photograph.','Read the rival’s weak spot before a pitch.','Check your fuel level before a long drive.','Use the office shop to improve your desk.','Claim your daily goals before going home.','Confirm that your save is current.','Review your monthly costs before upgrading.'];return tips[Math.max(0,Math.min(tips.length-1,day))];
    }
    newCareerPlus(){
      const g=this.game,c=g.career;
      this.dialog('Start new career plus?',['A backup of the Broker career stays in this browser. Your office furnishings carry into the fresh career.'],[button('Start new career plus',()=>{
        g.save();try{localStorage.setItem('north-desk-broker-backup',JSON.stringify(g.saved));}catch{this.notice('There is no space for a Broker backup.');return;}
        const office=new Set(c.officeShop.map(a=>a[0]||a.id));office.add('office-desk');const carry=c.state.ledger.filter(l=>l.kind==='upgrade' && office.has(l.item)).map(l=>({...l,amount:0,day:480}));
        g.start(false);g.career.state.ledger.push(...carry,{kind:'new-career-plus',label:'Broker legacy',amount:0,day:g.career.state.minute});g.career.setDifficulty('Cutthroat');g.changed('New career plus · Cutthroat sellers and shorter deadlines.');
      }),button('Keep Broker career',()=>this.pause())]);
    }
    careerCard(){
      const c=this.game.career;return ['North Desk scorecard · '+ND.agents[c.state.agent].name,c.totalClosed+' closings',money(c.state.volume)+' sold',c.record.trust+'/100 current client trust',ND.careerRanks[c.rankIndex].title].join(' · ');
    }
    passPlay(){
      const g=this.game;let p;try{p=JSON.parse(localStorage.getItem('north-desk-pass-play'));}catch{}
      if(!p || !Array.isArray(p.players) || p.players.length!==2 || ![0,1].includes(p.turn))p={players:[null,null],turn:0};
      this.dialog('Pass and play',['Two local careers. Finish a workday to hand the keyboard to the other player.'],[button('Play as Player '+(p.turn+1),()=>{g.passGame=p;this.passHandOff();}),button('Back to title',()=>this.close())]);
    }
    passHandOff(){
      const g=this.game,p=g.passGame,snapshot=p.players[p.turn];try{localStorage.setItem('north-desk-pass-play',JSON.stringify(p));}catch{}
      this.dialog('Pass to Player '+(p.turn+1),['Hand over the controls when ready.',...p.players.map((save,i)=>'Player '+(i+1)+' · '+(save?.career.totalClosed||0)+' closed · '+money(save?.career.volume||0)+' sold · '+money(save?.career.cash??1650)+' cash')],[button('Start my turn',()=>{
        g.choice=snapshot?.career.agent||(p.turn?'bethany':'malcolm');g.start(!!snapshot,snapshot);
      })]);
    }
    customListings(){
      const actions=[button('Back to Ledger',()=>this.phone('ledger'))];this.show('Custom listing data','dialog','<label>Import a JSON property pack <input id="custom-pack" type="file" accept=".json,application/json"></label><p>Each row needs id, name, town, baseId, dx and dz. An optional client names the buyer. New parcels appear on the next load.</p>'+this.actions(actions));this.listen(actions);
      byId('custom-pack').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>64000)throw Error('Use a pack under 64 KB.');const added=ND.validatePack(JSON.parse(await file.text())),old=ND.validatePack(JSON.parse(localStorage.getItem('north-desk-custom-pack')||'[]'));const byId=new Map([...old,...added].map(v=>[v.id,v]));const full=ND.validatePack([...byId.values()]);localStorage.setItem('north-desk-custom-pack',JSON.stringify(full));this.notice('Saved '+added.length+' listings. Reload to visit the new parcels.');}catch(err){this.notice(err.message);}};
    }
    releaseNotes(){
      this.dialog('What changed',[
        'Menus pause the workday and the people around you. Pause also shows the last minute of frame times and where hitches occurred.',
        'Every listing has an inside door handle. Stand in the front yard facing the house to finish any observation from its evidence file.',
        'Clients and staff step aside from doorways and inspection points.',
        'Career saves keeps your three latest autosaves. Continue recovers from a damaged latest save.',
        'The office loads first. On software graphics, Medium adjusts 3D resolution and reuses the scenery when the camera is still. Automatic graphics offers Low after ten seconds below 20 FPS.',
        'The offer card now shows price, seller net, appraisal risk, and a live read of the bid. Settlement lines stay readable, and a low appraisal challenge reports whether the value moved.',
        'After a closing, the next waiting inquiry is named so the career continues into a different kind of file.',
      ],[button('Done',()=>this.close())]);
    }
    knownIssues(){
      this.dialog('Known issues',['Build · '+this.buildName(),'Software WebGL can still run slowly. Select Low and fewer background pedestrians if necessary.','Physical gamepad, phone performance and every room/camera combination still need a device playtest.','Online play requires a running North Desk server. Scores submitted by game clients are self-reported.'],[button('Back',()=>this.game.started?this.pause():this.close())]);
    }
    bugReport(){
      const g=this.game,c=g.career;this.dialog('Report a bug',['Download the report and attach it when describing the problem. It includes a game frame and your in-game position.'],[button('Capture bug report',()=>{
        this.close();g.frameDirty=true;g.captureBug=true;
      }),button('Cancel',()=>this.pause())]);
    }
    launchSurvey(){
      const done=answer=>{try{localStorage.setItem('north-desk-launch-survey',JSON.stringify(answer));}catch{}byId('launch-survey').hidden=true;this.close();};
      const actions=[button('Save answers on this device',()=>done({heard:byId('heard-from').value.slice(0,300),want:byId('want-most').value.slice(0,300)})),button('Skip survey',()=>done(null))];this.show('Optional player survey','survey','<p>Responses stay on this device.</p><label>How did you hear about North Desk? <input id="heard-from" maxlength="300"></label><label>What do you want most? <input id="want-most" maxlength="300"></label>'+this.actions(actions));this.listen(actions);
    }
    async friendInvite(){
      const g=this.game,url=new URL(location.href);url.search='';url.hash='';
      if(!['https:','http:'].includes(url.protocol)){this.notice('Open the hosted game to share a playable link.');return;}
      let detail='';if(g.cloud.account){try{const invite=await g.cloud.request(g.cloud.account,'invite','POST',{});url.searchParams.set('invite',invite.code);detail=' · '+invite.joined+' friends joined'+(invite.badge?' · Five friends badge':'');}catch(e){this.notice(e.message);return;}}
      try{await navigator.clipboard.writeText(url.href);this.notice('Game invitation copied.'+detail);}catch{this.dialog('Game invitation',[url.href],[button('Done',()=>this.close())]);}
    }
    async wishlist(){
      let selected=false;try{selected=localStorage.getItem('north-desk-wishlist')==='yes';}catch{}
      const g=this.game,account=g.cloud.account;let total='Shared count is available when connected to a game host.';
      if(account){try{const reply=await g.cloud.request(account,'wishlist');selected=reply.selected;total=reply.count+' players on this host have wishlisted North Desk.';}catch(e){this.notice(e.message);return;}}
      const toggle=async()=>{try{if(account)await g.cloud.request(account,'wishlist','PUT',{selected:!selected});localStorage.setItem('north-desk-wishlist',selected?'no':'yes');this.wishlist();}catch(e){this.notice(e.message);}};
      this.dialog('Full release wishlist',[selected?'Saved to your wishlist.':'Save North Desk to your full-release wishlist.',total],[button(selected?'Remove from wishlist':'Add to wishlist',toggle),button('Done',()=>this.close())]);
    }
    roadmap(){
      this.dialog('North Desk release roadmap',['Playable · First client through closing','Playable · Northland map and weekly properties','Ready to deploy · Shared offices and remote saves','Next · Physical phone and laptop tests','Planned · Public full release after playtesting','Proposed pricing · Pay what you want. The community will help decide the full-release price.'],[button('Back to title',()=>this.close())]);
    }
    scrapbook(){
      const c=this.game.career,shots=c.state.ledger.filter(l=>l.kind==='scenic-photo' && l.photo),back=[button('Back to Team',()=>this.phone('team'))];
      this.show('Northland scrapbook','dialog',(shots.length?shots.slice().reverse().map(s=>'<figure class="listing-cover"><img src="'+escape(s.photo)+'" alt="'+escape(s.label)+'"><figcaption>'+escape(s.label)+'</figcaption></figure>').join(''):'<p>Visit a photo stop to add a picture.</p>')+this.actions(back));this.listen(back);
    }

    fieldGuide(){
      const g=this.game,stops=Object.values(g.arcade.stops).filter(s=>s.kind==='field-activity');
      const route=g.career.day.index%2?'coin-run-53':'coin-run-169',coins=g.arcade.road.filter(p=>p.kind==='coin' && p.id.startsWith(route)),remaining=coins.filter(p=>!g.career.hasPrize(g.arcade.pickupId(p,g.career))).length;
      this.dialog('Northland field activities',['Visit the marked site to start an activity.','Daily highway run · '+remaining+'/'+coins.length+' coins remain.'],[button('Map today’s coin run',()=>g.setGPS(route,true)),...stops.map(s=>button(s.label+' · '+s.town,()=>{if(Math.hypot(g.player.x-s.x,g.player.z-s.z)<=7)ND.fieldActivities.play(this,s);else g.setGPS(s.id,true);})),button('Back to Team',()=>this.phone('team'))]);
    }
    arcadeLobby(){
      const g=this.game,c=g.career,s=c.state,day=c.day.index;
      if(!s.ledger.some(l=>l.kind==='arcade-pass' && l.item===day)){
        this.dialog('Arcade day pass',['Admission is $5 for the rest of the workday. Games earn tickets for office prizes.'],[button('Pay $5',()=>{
          if(s.cash<5){this.notice('Admission costs $5.');return;}s.cash-=5;s.ledger.push({kind:'arcade-pass',label:'Arcade admission',item:day,amount:-5,day:s.minute});g.changed();this.arcadeLobby();
        },true),button('Leave',()=>this.close())]);return;
      }
      const tickets=s.ledger.reduce((n,l)=>n+(l.tickets||0),0);
      this.dialog('Northland Arcade',['Day pass active · '+tickets+' tickets. Your appointments pause while you play.'],[...Object.entries(ND.cabinets.titles).map(([id,title])=>button(title,()=>ND.cabinets.start(this,id))),button('Scoreboard',()=>{const lines=[];for(const [kind,title] of [['tag-round','Laser tag'],['slalom-record','Slalom'],['cabinet-result','Trivia']]){const best=new Map();for(const v of s.ledger.filter(l=>l.kind===kind && (kind!=='cabinet-result'||l.game==='trivia')))best.set(v.agent,Math.max(best.get(v.agent)||0,v.score));lines.push(title+' · '+([...best].sort((a,b)=>b[1]-a[1]).map(([id,count])=>ND.agents[id].name+' '+count).join(', ')||'No scores yet'));}this.dialog('Arcade scoreboard',lines,[button('Back',()=>this.arcadeLobby())]);}),button('Laser tag',()=>this.tagInvite()),button('Snow slalom',()=>this.snowInvite()),...[[12,'arcade-poster','arcade poster'],[20,'arcade-trophy','arcade trophy']].map(([cost,id,label])=>button(label+' · '+cost+' tickets',()=>{if(c.owns(id) || tickets<cost){this.notice(c.owns(id)?'Already displayed in the office.':'More tickets needed.');return;}s.ledger.push({kind:'upgrade',item:id,label,tickets:-cost,day:s.minute,amount:0});g.changed('Office prize installed.');this.arcadeLobby();})),button('Tickets '+tickets+' · Office plant costs 8',()=>{if(tickets<8 || c.owns('arcade-plant')){this.notice(c.owns('arcade-plant')?'Your plant is at the office.':'Earn 8 tickets first.');return;}s.ledger.push({kind:'upgrade',item:'arcade-plant',label:'Arcade prize plant',amount:0,tickets:-8,day:s.minute});g.changed('Office plant unlocked');this.arcadeLobby();}),button('Leave arcade',()=>this.close())]);
    }

    snowInvite() {
      const today=this.game.career.day.index;
      if(ND.marketSeason(today)!=='winter'){
        let days=1;while(days<366 && ND.marketSeason(today+days)!=='winter')days++;
        this.dialog('Winter course calendar',['The snow course opens in '+days+' game days.'],[button('Back to work',()=>this.close())]);return;
      }
      this.dialog('Snowbank course',[...(this.game.career.state.ledger.some(l=>l.kind==='slalom-champion')?['Your title · Snow Course Champion']:[]),'Timed slalom: pass all six gates to collect the cash prize. Each gate also earns a road coin.','Cross four gaps to reach the crossed stakes. Use A and D, the arrows or the touch pad to shift sideways. Press F, Space or Jump to take off. The workday pauses here.'],[
        ...['Easy','Medium','Expert'].map((level,i)=>button(level+' slalom · '+money([25,50,100][i]),()=>this.game.startTag(true,true,level),i===0)),button('Start the course',()=>this.game.startTag(true)),button('Back to the shack',()=>this.warpShack())]);
      const plan=document.createElement('div');plan.className='course-plan';plan.setAttribute('aria-label','Four jumps. The second landing is left and the third is right.');
      for(const [i,x] of [0,.48,-.63,.75,.06].entries()){const bank=document.createElement('span');bank.style.transform='translateY('+(-x*12)+'px)';bank.textContent=i===4?'⚑':String(i);plan.append(bank);}
      this.content.querySelector('.dialog-copy').prepend(plan);
    }

    courseResult(hops) {
      this.dialog('Crossed stakes',['Four landings in '+hops+' jumps. Your workday resumes at the ice shack.'],[
        button('Return to work',()=>this.close(),true),button('Run again',()=>this.game.startTag(true))]);
    }

    tagInvite() {
      const g=this.game,names=['North Desk','Ore Dock','North Shore'],limit=Math.min(2,g.career.rankIndex);
      if((g.arenaIndex||0)>limit)g.arenaIndex=0;
      ND.LaserTag.prepare(g.renderer);
      const actions = [
        ...(g.career.day.index%7===4 && !g.career.state.ledger.some(l=>l.kind==='tag-tournament' && l.date===g.career.day.index && l.result)?[button('Enter Friday tournament · eight players, $100 prize',()=>{let round=g.career.state.ledger.findLast(l=>l.kind==='tag-tournament' && l.date===g.career.day.index);if(!round){round={kind:'tag-tournament',date:g.career.day.index,round:0,label:'Friday arena championship',amount:0,day:g.career.state.minute};g.career.state.ledger.push(round);}g.tagTournament=true;g.save();g.startTag();})]:[]),
        ...names.slice(0,limit+1).map((name,i)=>button((i===(g.arenaIndex||0)?'✓ ':'')+'Arena · '+name,()=>{g.arenaIndex=i;this.tagInvite();})),
        button('Start match',() => this.game.startTag(),true),
        button('Back to work',() => this.close()),
      ];
      this.dialog('Tanya’s Laser Tag',[
        ...(this.firstOpen('laser') ? ['Take an optional 45-second arcade break. Your real estate workday pauses during the match.'] : []),
        ...(g.career.state.ledger.some(l=>l.kind==='tag-trophy')?['🏆 Arena trophy · '+g.career.state.ledger.findLast(l=>l.kind==='tag-trophy').label]:[]),
        ...(g.career.day.index%7===4?['Friday field: You / Quinn · Rory / June · Milo / Frankie · Tanya / Kim. Quarterfinal → semifinal → final. '+(()=>{const e=g.career.state.ledger.findLast(l=>l.kind==='tag-tournament' && l.date===g.career.day.index);return e?.result||'Current round '+((e?.round||0)+1)+'/3';})()]:[]),
        'Personal best '+Math.max(0,...g.career.state.ledger.filter(l=>l.kind==='tag-round' && l.agent===g.career.state.agent).map(l=>l.score))+' · Office best '+Math.max(0,...g.career.state.ledger.filter(l=>l.kind==='tag-round').map(l=>l.score))+'.',
        'Good Lord, that scoreboard owes me a rematch. Step up here, sugar, and tag all five opponents in 45 seconds.',
        'Move with WASD. Aim with the mouse or arrow keys. Click or press F to fire. On touch screens, drag to aim and tap Fire.',
      ],actions,'tanya');
      this.activityImage('arena');
    }

    tagResult(count,total,streakTags=0) {
      const c=this.game.career;
      if(this.game.tagTournament){
        this.game.tagTournament=false;const entry=c.state.ledger.findLast(l=>l.kind==='tag-tournament' && !l.result);
        if(entry){if(count>=entry.round+2){entry.round++;if(entry.round===3){entry.result='Champion';entry.amount=100;c.state.cash+=100;}else this.notice('Tournament round won. Return to the bracket for the next match.');}else entry.result='Eliminated';this.game.save();}
      }
      const officeBest=Math.max(0,...c.state.ledger.filter(l=>l.kind==='tag-round').map(l=>l.score));
      if(count>officeBest)c.state.ledger.push({kind:'tag-trophy',label:'Arena office record · '+count,agent:c.state.agent,score:count,amount:0,day:c.state.minute});
      c.state.ledger.push({kind:'tag-round',agent:c.state.agent,score:count,label:'Laser tag result',amount:0,day:c.state.minute});
      if(count>0)c.state.ledger.push({kind:'arcade-tickets',label:'Laser tag tickets',tickets:count,amount:0,day:c.state.minute});
      const previous=Math.max(0,...c.state.ledger.filter(l=>l.kind==='tag-record').map(l=>l.score));
      const reward=Math.max(0,count-previous)*15+count*5+streakTags*5;
      if (reward) {
        c.state.cash+=reward;c.state.ledger.push({kind:'tag-record',score:count,day:c.state.minute,amount:reward,label:'Laser league personal best'});
        this.game.changed();
      }
      this.dialog(count === total ? 'Tanya wins the match' : 'Match complete',
        [count+' of '+total+' opponents tagged.','Personal best '+Math.max(count,previous)+' / '+total+'. Earn $5 per tag and $15 for each new personal-best tag.'+(reward?' Earned '+money(reward)+'.':'')],[
          button('Play again',() => this.game.startTag(),true),
          button('Back to work',() => this.close()),
        ],'tanya');
      const result=document.createElement('div');result.className='vest-strip result-vests';result.setAttribute('aria-label',count+' tags out of '+total);
      for(let i=0;i<total;i++){const vest=document.createElement('span');vest.className='vest-token'+(i<count?' tagged':'');vest.textContent=i<count?'✓':'○';result.append(vest);}
      const copy=this.content.querySelector('.dialog-copy');
      if(reward){
        const badge=document.createElement('strong');badge.className='personal-best-ribbon';badge.textContent='Personal best · '+count+' / '+total;result.prepend(badge);
      }
      copy.prepend(result);
      const office=ND.listingPhotos.office[0],returnButton=this.content.querySelector('.actions button:last-child');
      if(returnButton){const img=document.createElement('img');img.className='return-office';img.src=office.src;img.alt='';returnButton.prepend(img);}
    }

    sceneBook(index=0) {
      const shots=[['office','front'],['cabin','front'],['duluth','pane'],['hoyt','rear'],['duluth','lake'],
        ['office','night'],['office','desk'],['office','truck'],['office','cockpit'],['office','closing']];
      const [id,key]=shots[index],pic=ND.listingPhotos[id].find(p=>p.id===key);
      const actions=[button('Back to graphics',()=>this.graphics()),button('Previous view',()=>this.sceneBook((index+shots.length-1)%shots.length)),
        button('Next view',()=>this.sceneBook((index+1)%shots.length),true)];
      this.show(pic.name,'album','<figure class="survey-image"><img src="'+pic.src+'" alt="'+escape(pic.name)+'"><figcaption>'+escape(pic.name)+' · '+(index+1)+' / '+shots.length+'</figcaption></figure>'+this.actions(actions));
      if(key==='rear' && id==='hoyt')this.content.querySelector('figure').after(this.thermalEvidence());
      this.listen(actions);
    }

    cameraPreviews() {
      const shots=ND.listingPhotos.office,back=[button('Back to graphics',()=>this.graphics())];
      const groups=[['On foot','walking-view','follow-view'],['In the SUV','cockpit','follow-drive'],['Night visibility','front','night']];
      const html=groups.map(([label,...keys])=>'<section><h3>'+label+'</h3><div class="still-comparison">'+keys.map(key=>{
        const pic=shots.find(p=>p.id===key);
        return pic?'<figure><img src="'+pic.src+'" alt=""><figcaption>'+escape(pic.name)+'</figcaption></figure>':'';
      }).join('')+'</div></section>').join('');
      this.show('Camera views','graphics-preview',html+this.actions(back));this.listen(back);
    }

    controls() {
      const rows=this.game.keyMap().map(row=>'<li><button data-bind="'+row.code+'" aria-label="Change '+escape(row.action)+' binding">'+escape(row.binding)+'</button><span>'+escape(row.action)+'</span></li>').join('');
      const actions=[button('Resume game',()=>this.close(),true)];
      this.show('Controls','controls','<ul class="control-list">'+rows+'<li><kbd>Escape</kbd><span>Release mouse, close a window or pause</span></li></ul>'+this.actions(actions));
      this.listen(actions);
      this.content.querySelectorAll('[data-bind]').forEach(field=>field.onclick=()=>{this.game.rebinding=field.dataset.bind;field.textContent='Press a key (Escape cancels)';});
    }

    touchPreview() {
      const left=document.body.classList.contains('left-handed');
      const actions=[button(left?'Use right-handed layout':'Use left-handed layout',()=>{
        const on=document.body.classList.toggle('left-handed');try{localStorage.setItem('north-desk-left-handed',on?'1':'0');}catch{}this.touchPreview();
      }),button('Back to graphics',()=>this.graphics())];
      this.show('Touch controls','touch-preview','<div class="thumb-preview '+(left?'mirrored':'')+'"><div class="thumb-movement"><b>▲</b><b>◀ ▼ ▶</b><small>Move</small></div><div class="thumb-action"><b>E</b><small>Interact</small></div></div>'+this.actions(actions));
      this.listen(actions);
    }

    routeColors() {
      const g=this.game,lot=g.world.features[g.career.file.id],origin=g.world.features.office.parking;
      const route=g.gps?.route||g.geo.route(origin,lot.parking);
      this.show('Route colors','map-preview','<div class="route-color-pair"></div>'+this.actions([button('Back to graphics',()=>this.graphics())]));
      const path=route?.path||[],focus=path[Math.floor(path.length*.5)]||origin;
      for(const contrast of [false,true]){
        const fig=document.createElement('figure'),c=document.createElement('canvas'),label=document.createElement('figcaption');
        label.textContent=contrast?'High contrast · dashed':'Standard · solid';fig.append(c,label);this.content.querySelector('.route-color-pair').append(fig);
        g.maps.draw(c,{...g.mapView({x:focus.x,z:focus.z,zoom:4}),route,highContrast:contrast});
      }
      this.listen([button('Back to graphics',()=>this.graphics())]);
    }

    graphics() {
      const g = this.game;
      const metrics=()=>Math.round(g.sceneFps||0)+' FPS · '+g.renderer.lastFrameCalls+' draw calls · '+g.canvas.width+' × '+g.canvas.height+' pixels · '+(g.renderer.meshBytes/(1024*1024)).toFixed(1)+' MB allocated mesh buffers · '+(g.renderer.software?'Software rendering':'GPU rendering');
      clearInterval(this.graphicsPoll);
      const mode=g.renderer.quality;
      const golden = g.renderer.lighting==='golden';
      this.dialog('Graphics',[
        'Active preset · '+g.renderer.qualityLabel+' · '+(g.sceneFps?Math.round(g.sceneFps)+' FPS in the scene':'Measuring once play starts')+'.',
        g.lockUnavailable?'Mouse look: drag anywhere on the scene. A full-width drag turns 180° at the default sensitivity.':'Mouse look: click the scene to capture your mouse, then press Escape to release it.',
        g.renderer.software ? 'Software rendering uses textured surfaces and simpler lighting. High draws the clearest scene, Medium adjusts 3D resolution to frame time. Low also turns off sun shadows.' : 'High uses detailed shadows, waves, and wet-road reflections. Medium keeps shadows at a lighter resolution. Low reduces scenery and turns off sun-cast shadows.',
        'Custom properties and clients · Open Phone → Ledger → Custom listing data to import a JSON pack. The mods folder contains the format.',
        'Sound design · North Desk. Original Web Audio score, synthesized character voices and location effects.',
        'Natural lighting follows the game clock. Golden hour gives you a warm late-afternoon look while the workday clock keeps its own time.',
      ],[
        button('Auto-detect graphics',()=>{
          g.graphicsSample=null;g.setGraphics('high',true);g.renderer.adaptiveGraphics=true;
          this.close();this.notice('Measuring frame rate while you play.');
        }),
        ...['high','medium','low'].map(value=>{
          const label=value[0].toUpperCase()+value.slice(1);
          return button(label+(value===mode?' · Active':''),()=>{g.setGraphics(value);this.graphics();},value===mode);
        }),
        ...[['highContrast','High contrast'],['noFlashes','Reduce flashing and confetti'],['muteGPS','Mute GPS voice'],['gamepad','Gamepad · move and look with sticks, A interacts, triggers drive'],['alwaysRun','Run by default'],['toggleSprint','Tap Shift to toggle sprint'],['matchedKeys','Match arrows to WASD (left and right strafe)'],['holdInspect','Hold E to inspect'],['invertY','Invert vertical mouse look'],['clickWalk','Click floor to walk'],['fewPeople','Hide distant background pedestrians; keep clients and staff'],['noShadows','Performance · Disable real-time sun shadows'],['colorblind','Colorblind · shape-coded observations.  marker shapes'],['largeText','Large text (+25%)'],['reduceMotion','Reduce motion'],['noShake','Disable camera shake'],['noClosingCamera','Disable cinematic closing camera'],['steady','Steady camera'],['fixedLens','Fixed driving lens and distance'],['quietRewards','Still reward effects'],['calmRain','Gentle precipitation'],['contrast','High-contrast route']].map(([key,label])=>
          button(label+' · '+(g.comfort[key]?'On':'Off'),()=>{
            g.comfort[key]=!g.comfort[key];try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}
            document.body.classList.toggle('no-flashes',!!g.comfort.noFlashes);document.body.classList.toggle('high-contrast',!!g.comfort.highContrast);document.documentElement.classList.toggle('large-text',!!g.comfort.largeText);document.body.classList.toggle('reduced-motion',!!g.comfort.reduceMotion);g.frameDirty=true;this.graphics();
          })),
        button('Low-poly geometry and fewer trees · '+(g.renderer.simpleScenery?'On':'Off'),()=>{
          g.renderer.simpleScenery=!g.renderer.simpleScenery;
          try{localStorage.setItem('north-desk-simple-scenery',g.renderer.simpleScenery?'1':'0');}catch{}
          g.world.refreshQuality(g.player.x,g.player.z);g.frameDirty=true;this.graphics();
        }),
        button('Turn with '+({mouse:'mouse only',keys:'keys only',both:'mouse and keys'}[g.comfort.turnInput]||'mouse and keys'),()=>{g.comfort.turnInput=({mouse:'keys',keys:'both',both:'mouse'}[g.comfort.turnInput]||'mouse');try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}this.graphics();}),
        button('Trackpad sensitivity preset',()=>{g.comfort.sensitivity=7;try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}this.graphics();}),
        button('Northland scene gallery',()=>this.sceneBook()),
        button('Preview route colors',()=>this.routeColors()),
        ...(g.started?[button('Change camera · '+(g.driving?(g.driveCamera?'Cockpit':'Chase'):(g.walkCamera===2?'Floor plan':g.walkCamera?'Chase':'First person')),()=>{g.toggleView();this.graphics();})]:[]),
        button('Compare camera views',()=>this.cameraPreviews()),
        button('Preview touch controls',()=>this.touchPreview()),
        button('Touch layout · '+(document.body.classList.contains('left-handed')?'Left handed':'Right handed'),()=>{
          const left=document.body.classList.toggle('left-handed');try{localStorage.setItem('north-desk-left-handed',left?'1':'0');}catch{}
          this.graphics();
        }),
        button(golden?'Natural lighting':'Natural lighting · Active',() => { g.setLighting('natural'); this.graphics(); }),
        button(golden?'Golden hour · Active':'Golden hour',() => { g.setLighting('golden'); this.graphics(); }),
        button('Done',() => this.close()),
      ]);
      const slider=(key,label,min,max,fallback)=>{
        const wrap=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
        input.type='range';input.min=min;input.max=max;input.value=g.comfort[key]??fallback;out.textContent=input.value;
        input.addEventListener('input',()=>{g.comfort[key]=Number(input.value);if(key==='cameraDistanceCm')g.comfort.chaseDistance=g.comfort[key]/100;out.textContent=input.value;g.frameDirty=true;try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}});
        wrap.append(document.createTextNode(label+' '),input,out);this.content.prepend(wrap);
      };
      slider('walkPace','Walking pace (%)',65,135,100);
      slider('cameraDistanceCm','Follow distance (cm)',160,900,Math.round((g.comfort.chaseDistance||5.1)*100));
      slider('cameraHeight','Camera height (cm)',145,300,198);
      slider('viewAngle','Field of view (degrees)',60,90,75);
      slider('sensitivity','Mouse sensitivity',1,10,5);
      this.detailTip('graphics','Change one setting at a time and compare the live frame rate.');
      const readout=document.createElement('p');readout.textContent=metrics();readout.setAttribute('aria-label','Renderer performance');
      this.content.prepend(readout);
      this.graphicsPoll=setInterval(()=>{if(!readout.isConnected){clearInterval(this.graphicsPoll);return;}readout.textContent=metrics();},500);
      for(const [id,alt] of [['office','Office porch'],['range','Flashing detail']]){
        const photo=ND.listingPhotos[id].find(p=>p.id==='preset-'+mode);
        if(!photo)continue;
        const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');
        figure.className='preset-preview';image.src=photo.src;image.alt=alt;caption.textContent=alt+' · '+g.renderer.qualityLabel;
        figure.append(image,caption);this.content.querySelector('.dialog-copy').append(figure);
      }
    }

    dailyReport(report,next) {
      const g = this.game;
      const c = g.career;
      const weather = g.career.recapEvent(report);
      const stops=(report.trustLog||[]).map(entry=>{
        const file=ND.files.find(f=>f.client===entry.client);
        return {...entry,photo:ND.listingPhotos[file?.id]?.[0]};
      });
      const marks = [['Appointments attended',(report.showings||0)+(report.inspections||0)+(report.closings||0)],['Files accepted',report.files],['Showings',report.showings],['Offers',report.offers],
        ['Inspections',report.inspections||0],['Title files cleared',report.titles||0],['Closings',report.closings],
        ['Miles driven',report.miles.toFixed(1)],['Net cash change',money(report.net)],
        ['Trust change',(report.trust>0?'+':'')+report.trust],['Road delays',report.roadNotes]];
      if (report.missed) marks.push(['Missed showings',report.missed]);
      if (report.delegated) marks.push(['Showings covered by the team',report.delegated]);
      if (report.lost) marks.push(['Files closed without sale',report.lost]);
      if (report.rivals || report.showingDelays) marks.push(['Showing delays',(report.rivals||0)+(report.showingDelays||0)]);
      const actions = [next && g.challengeFinished() ? button('Challenge results',()=>this.challengeResults(),true) : next ? button('Start next workday',() => {
        this.close();
        this.notice(g.career.event.title+' · '+g.career.event.detail);
      },true) : button('Back to ledger',() => this.phone('ledger'),true)];
      if (!next) {
        const index = c.state.recaps.indexOf(report);
        if (index>0) actions.push(button('Previous day',() => this.dailyReport(c.state.recaps[index-1],false)));
        if (index<c.state.recaps.length-1) actions.push(button('Next day',() => this.dailyReport(c.state.recaps[index+1],false)));
      }
      const stats = report.worked===false ? '<p>No fieldwork was logged for this day.</p>' :
        '<dl class="details">'+marks.map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>').join('')+'</dl>';
      const travel=c.state.ledger.find(line=>line.kind==='travel-time' && Math.floor(line.day/1440)===report.index);
      const minutes=travel?Math.round(Number(travel.item)||travel.amount||0):null;
      const driveBar=minutes===null?'':'<label class="recap-drive">Travel <meter min="0" max="720" value="'+Math.min(720,minutes)+'"></meter> '+minutes+' min</label>';
      const bars=[['Showings',report.showings],['Inspections',report.inspections],['Closings',report.closings]];
      const maxCount=Math.max(4,...[...c.state.recaps,c.day].flatMap(d=>[d.showings||0,d.inspections||0,d.closings||0]));
      const comparison='<div class="day-bars">'+bars.map(([key,n])=>'<label>'+key+' <meter min="0" max="'+maxCount+'" value="'+(n||0)+'"></meter> '+(n||0)+'</label>').join('')+'</div>';
      this.show('Day '+(report.index+1)+' recap','recap','<p>'+escape(weather.title)+' · '+escape(weather.detail)+'</p>'+
        stats+comparison+driveBar+'<ol class="recap-stops">'+stops.map((item,i)=>'<li>'+
          (i===stops.length-1 && item.photo?'<img class="route-preview" src="'+item.photo.src+'" alt="'+escape(item.photo.name)+'">':'')+
          '<time>'+escape(time(item.minute))+'</time> '+(/^[−-]/.test(item.line)?'<b aria-label="Trust loss">▼</b> ':'')+'<strong>'+escape(item.client)+'</strong><small>'+escape(item.line)+'</small></li>').join('')+'</ol>'+(next ? '<p class="detail">↗ Next workday · '+time(c.state.minute,true)+' · '+escape(c.event.title)+'</p>'+this.agenda() : '')+
        this.actions(actions));
      this.listen(actions);
    }

    endWorkday() {
      const g = this.game;
      const c = g.career;
      const pending = ND.files.filter((file) => {
        const r = c.state.files[file.id];
        return r.stage==='booked' && !r.coveredBy && r.showAt+c.showingGrace<c.nextWorkday;
      });
      const copies = ['Wrap up at the office and resume '+time(c.nextWorkday,true)+'.'];
      const tomorrow=ND.files.flatMap(file=>{
        const r=c.state.files[file.id],at=({booked:r.showAt,inspection:r.inspectAt,sign:r.closeAt})[r.stage];
        return Number.isFinite(at) && Math.floor(at/1440)===c.day.index+1?[{at,name:file.client,stage:status[r.stage]}]:[];
      }).sort((a,b)=>a.at-b.at);
      copies.push(tomorrow.length?'Tomorrow · '+tomorrow.map(a=>time(a.at)+' · '+a.name+' · '+a.stage).join(' / '):'Tomorrow has no booked appointments.');
      const waiting=ND.files.filter(file=>c.state.files[file.id]?.stage==='lead');
      if(waiting.length)copies.push(waiting.length+' inquir'+(waiting.length===1?'y is':'ies are')+' still waiting: '+waiting.slice(0,3).map(file=>file.client).join(', ')+(waiting.length>3?'…':'')+'.');
      if (pending.length) copies.push('Any uncovered showings that expire before then will be missed. '+pending.map((file)=>file.client).join(', ')+'.');
      this.dialog('End workday',copies,[
        button('Finish today',() => {const report=g.endWorkday();if(g.passGame){g.save();g.passGame.turn=1-g.passGame.turn;this.passHandOff();}else this.dailyReport(report,true);},true),
        button('Keep working',() => this.pause()),
      ]);
    }

    locationPhoto(save) {
      if(!save?.player)return ND.listingPhotos.office[0];
      const p=save.player;
      const lot=Object.values(this.game.world.features).reduce((best,site)=>
        Math.hypot(p.x-site.x,p.z-site.z)<Math.hypot(p.x-best.x,p.z-best.z)?site:best,this.game.world.features.office);
      const shots=ND.listingPhotos[lot.id],inside=this.game.world.interiorAt(p.x,p.z);
      const hour=(save.career.minute%1440)/60;
      const snowy=ND.eventForDay(save.career.day).id==='snow';
      const id=snowy?'winter':inside?(lot.id==='office'?'desk':'living'):hour<6||hour>19?'night':'front';
      return shots.find(p=>p.id===id)||shots[0];
    }

    dailyChallenge(){
      const day=new Date().toISOString().slice(0,10);
      this.dialog('Daily Northland challenge',[
        day+' UTC · Everyone starts as Malcolm with the same weather and lead seed.',
        'You have three workdays. Close as many deals as you can. Ties go to volume, then client trust. Your regular career has its own save.'
      ],[button('Play or resume today’s challenge',()=>this.game.startChallenge(day),true),button('Back',()=>this.close())]);
    }

    challengeResults(){
      const g=this.game,c=g.career;
      this.dialog('Challenge results',[g.challenge.day+' UTC · '+c.totalClosed+' closings · '+money(c.state.volume)+' sold · '+c.record.trust+' client trust.'],
        [button('Daily leaderboard',()=>this.challengeBoard(),true),button('Copy results',async()=>{
          try{await navigator.clipboard.writeText(this.challengeCard());this.notice('Results copied.');}catch{this.notice(this.challengeCard());}
        }),button('Return to title',()=>g.quitToTitle())]);
    }

    challengeCard(){
      const g=this.game,c=g.career;
      return ['North Desk · '+g.challenge.day,ND.careerRanks[c.rankIndex].title,c.totalClosed+' closings',money(c.state.volume)+' sold',c.record.trust+' trust'].join(' | ');
    }

    challengeBoard(){
      const g=this.game,cloud=g.cloud,day=g.challenge.day;
      const actions=[button('Show scores',()=>submit(false)),button('Publish my score',()=>submit(true),true),button('Back to results',()=>this.challengeResults())];
      this.show('Daily leaderboard','challenge-board','<p>'+escape(this.challengeCard())+'</p><label>Game server <input id="score-host" type="url"></label><label>Public scoreboard name <input id="score-name" maxlength="32" placeholder="Northland agent"></label><p id="score-status" role="status"></p><ol id="score-list"></ol>'+this.actions(actions));
      this.listen(actions);
      byId('score-host').value=cloud.account?.endpoint || location.origin;
      const submit=async publish=>{
        const output=byId('score-status'),list=byId('score-list');
        try{
          const endpoint=cloud.endpoint(byId('score-host').value);
          const account={endpoint};
          if(publish){
            const name=byId('score-name').value.trim();
            if(!name)throw Error('Enter your public scoreboard name.');
            const store='north-desk-score-identity:'+endpoint;
            account.key=cloud.account?.endpoint===endpoint?cloud.account.key:localStorage.getItem(store);
            if(!account.key){account.key=(await cloud.request(account,'profile','POST',{})).key;localStorage.setItem(store,account.key);}
            const c=g.career;
            await cloud.request(account,'score','POST',{day,name,closings:c.totalClosed,volume:c.state.volume,trust:c.record.trust});
          }
          const {scores}=await cloud.request(account,'rankings?day='+day);
          list.replaceChildren(...scores.map(s=>{const li=document.createElement('li');li.textContent=s.name+' · '+s.closings+' closings · '+money(s.volume)+' sold · '+s.trust+' trust';return li;}));
          output.textContent=publish?'Score posted.':(scores.length?'Top scores for '+day:'No scores yet for '+day+'.');
        }catch(error){output.textContent=error.message+' Enter the address of a North Desk game server.';}
      };
    }

    buildName(){
      return location.pathname.match(/\/([0-9a-f]{8,40})\//i)?.[1]||'North Desk · Playtest 5';
    }

    rateBuild(){
      const g=this.game,build=this.buildName();
      this.dialog('Rate this build',['How was your first closing? Choose 1 to 5 stars or Skip. A connected game host sees the average.'],[
        ...[1,2,3,4,5].map(stars=>button(stars+' ★',async()=>{
          try{
            if(g.cloud.account){
              const result=await g.cloud.request(g.cloud.account,'rating','POST',{build,stars});
              this.dialog('Thanks for playing',[result.average+' of 5 stars across '+result.count+' player ratings.'],[button('Back to work',()=>this.close())]);
            }else{
              localStorage.setItem('north-desk-rating:'+build,String(stars));this.close();this.notice('Your rating was saved in this browser.');
            }
          }catch(e){this.notice(e.message);}
        })),button('Skip',()=>this.close())]);
    }

    feedback(){
      const g=this.game,actions=[];
      const form='<p>Answer any of the three questions. Download a copy or send it to your connected game host.</p><label>What was fun?<textarea id="feedback-fun" maxlength="2000"></textarea></label><label>What was frustrating?<textarea id="feedback-frustrating" maxlength="2000"></textarea></label><label>What should change?<textarea id="feedback-change" maxlength="2000"></textarea></label>';
      const answers=()=>Object.fromEntries(['fun','frustrating','change'].map(k=>[k,byId('feedback-'+k).value.trim()]));
      if(g.cloud.account)actions.push(button('Send to game host',async()=>{
        try{await g.cloud.request(g.cloud.account,'feedback','POST',{...answers(),build:this.buildName()});this.pause();this.notice('Feedback received by the game host.');}catch(e){this.notice(e.message);}
      },true));
      actions.push(button('Download feedback',()=>this.downloadCareer({...answers(),build:this.buildName()},'North Desk - feedback.json')),button('Back',()=>this.pause()));
      this.show('Playtest feedback','feedback',form+this.actions(actions));this.listen(actions);
    }

    downloadCareer(save,name){
      const url=URL.createObjectURL(new Blob([JSON.stringify(save,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download=name;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }

    async officeBoard(){
      const g=this.game,cloud=g.cloud,account=cloud.account;
      if(!account)return this.cloudSaves();
      const api=(path,method,body)=>cloud.request(account,'office/'+path,method,body);
      this.show('Two-player office','coop','<p role="status">Loading the office…</p>');
      try{
        if(g.officeSession)await g.officeSession.drain();
        const board=await api('board');
        if(this.panel!=='coop')return;
        const actions=[];
        const act=(label,fn)=>button(label,async()=>{try{await fn();}catch(e){this.notice(e.message);}});
        const inviteKey='north-desk-office-invite:'+account.key.slice(0,12);
        let html='';
        if(!board.joined){
          html='<p>Online co-op uses the connected game server. Start a shared office from a copy of your career, or join your partner. Each of you can play a different file at the same time.</p><label>Your office name <input id="office-name" maxlength="32"></label><label>Partner invitation <input id="office-invite" autocomplete="off"></label>';
          actions.push(act('Create office from my career',async()=>{const result=await api('create','POST',{name:byId('office-name').value,save:g.saved});localStorage.setItem(inviteKey,result.invite);await this.officeBoard();}),
            act('Join partner',async()=>{await api('join','POST',{name:byId('office-name').value,invite:byId('office-invite').value.trim()});await this.officeBoard();}));
        }else{
          actions.push(act('Refresh office ledger',()=>this.officeBoard()));
          const invite=localStorage.getItem(inviteKey);
          html='<p>'+money(board.cash)+' office cash · '+board.closings+' closings · '+money(board.volume)+' sold</p><ul>'+board.people.map(p=>'<li>'+escape(p.name)+' · '+escape(g.world.features[p.file]?.name||'At the desk')+'</li>').join('')+'</ul>';
          if(invite && board.people.length<2)html+='<label>Partner invitation <input readonly value="'+escape(invite)+'"></label>';
          for(const [file,stage] of Object.entries(board.files)){
            const draft=localStorage.getItem('north-desk-office-draft:'+account.endpoint+':'+account.key.slice(0,12)+':'+file);
            if(draft && !g.officeSession)actions.push(act('Download saved draft · '+g.world.features[file].name,()=>this.downloadCareer(JSON.parse(draft),'North Desk - '+file+' draft.json')));
            if(board.people.some(p=>p.file===file) && file!==board.assigned)continue;
            actions.push(act('Work '+g.world.features[file].name+' · '+(ND.status[stage]||stage),async()=>{
              if(g.officeSession)await g.officeSession.drain();
              const claim=await api('take','POST',{file});
              g.officeSession=new ND.OfficeFileSession(cloud,file,claim.revision);
              g.start(true,claim.save);
            }));
          }
          if(board.assigned)actions.push(act('Hand back my file',async()=>{
            if(g.officeSession){g.save();await g.officeSession.drain();}
            await api('release','POST',{});if(g.officeSession){g.officeSession=null;g.saved=ND.restore();g.start(true);}
            await this.officeBoard();
          }));
          html+='<h3>Office ledger</h3><ol>'+board.events.map(e=>'<li>'+escape(e.who)+' · '+escape(e.detail)+'</li>').join('')+'</ol>';
        }
        actions.push(button('Back',()=>g.officeSession?this.pause():this.cloudSaves()));
        this.show('Two-player office','coop',html+this.actions(actions));this.listen(actions);
      }catch(e){
        const actions=[button('Retry',()=>this.officeBoard()),button('Back',()=>this.close())];
        const session=g.officeSession;
        if(session?.pending){
          actions.push(button('Download my local draft',()=>this.downloadCareer(JSON.parse(session.pending),'North Desk - co-op draft.json')));
          if(session.conflict)actions.push(button('Return to solo career',()=>{
            g.officeSession=null;g.saved=ND.restore();g.start(!!g.saved);this.notice('Your co-op draft remains in this browser.');
          }));
        }
        this.dialog('Office connection',[e.message],actions);
      }
    }

    cloudSaves(){
      const g=this.game,cloud=g.cloud,a=cloud.account;
      const actions=[];
      const run=fn=>async()=>{try{await fn();if(this.panel==='cloud')this.cloudSaves();}catch(e){this.notice(e.message);}};
      let form='';
      if(a){
        actions.push(button('Copy recovery code',run(async()=>{await navigator.clipboard.writeText(a.key);this.notice('Recovery code copied.');})),
          button('Load server save',()=>this.dialog('Load the server career?',['This replaces the active local career. Manual save slots are kept.'],[button('Load server career',run(()=>cloud.load())),button('Cancel',()=>this.cloudSaves())])),
          button('Two-player office',()=>this.officeBoard()),
          button('Disconnect this browser',run(()=>cloud.disconnect())));
        actions.push(button(a.viewer?'Stop read-only spectator sharing':'Start spectator sharing · live game view',run(()=>cloud.share(!a.viewer))));
        if(a.viewer)actions.push(button('Copy read-only spectator link',run(async()=>{await navigator.clipboard.writeText(a.endpoint+'/watch.html#'+a.viewer);this.notice('Viewer link copied.');})));
        form=(a.viewer?'<label>Read-only spectator link <input readonly value="'+escape(a.endpoint+'/watch.html#'+a.viewer)+'"></label>':'')+'<p>Server · '+escape(a.endpoint)+'</p><details><summary>Recovery code</summary><code>'+escape(a.key)+'</code></details>';
      }else{
        form='<label>Self-hosted server <input id="cloud-host" type="url" placeholder="https://game.example.com"></label><label>Recovery code <input id="cloud-key" type="password" autocomplete="off" placeholder="Leave blank to create a career"></label>';
        actions.push(button('Connect to server',run(()=>cloud.connect(byId('cloud-host').value,byId('cloud-key').value))));
      }
      actions.push(button('Back to saves',()=>this.saveSlots()));
      this.show('Cloud saves','cloud',form+'<p role="status" id="cloud-status">'+escape(cloud.state)+'</p>'+this.actions(actions));this.listen(actions);
      this.detailTip('cloud','Connect to a self-hosted North Desk server. Keep your recovery code private and share only the separate viewer link.');
      if(!a && location.protocol.startsWith('http'))byId('cloud-host').value=location.origin;
    }

    saveSlots() {
      const g=this.game,actions=[],shots=[],lines=['Three manual slots live in this browser profile. Autosaved '+(g.savedAt||'on last visit')+'.'];
      actions.push(button('Cloud saves · '+g.cloud.state,()=>this.cloudSaves()));
      if(g.saved || g.started)actions.push(button('Export career backup',()=>this.downloadCareer(g.save()||g.saved,'North Desk - career.json')));
      let veteran;try{veteran=JSON.parse(localStorage.getItem('north-desk-broker-backup'));}catch{}if(ND.validSave(veteran))actions.push(button('Export Broker backup',()=>this.downloadCareer(veteran,'North Desk - Broker backup.json')));
      for(let i=1;i<=3;i++) {
        const key='north-desk-slot-'+i;
        let slot;try {slot=JSON.parse(localStorage.getItem(key));} catch {}
        const label='Slot '+i;
        if(slot?.career)shots.push({slot:i,photo:this.locationPhoto(slot),hour:slot.career.minute%1440/60});
        lines.push(label+' · '+(slot?.career?(ND.agents[slot.career.agent]?.name||'Agent')+' · '+time(slot.career.minute,true)+' · '+money(slot.career.cash)+' · '+(slot.career.totalClosed||0)+' closed · '+money(slot.career.volume||0)+' sold':'Empty'));
        if(slot?.career)actions.push(button('Export '+label,()=>this.downloadCareer(slot,'North Desk - slot '+i+'.json')));
        if(slot?.career)actions.push(button('Delete '+label,()=>this.dialog('Delete '+label+'?',['This removes this manual snapshot.'],[button('Delete snapshot',()=>{localStorage.removeItem(key);if(this.activeSlot===i)this.activeSlot=0;this.saveSlots();}),button('Keep snapshot',()=>this.saveSlots())])));
        const write=()=>{g.save();try{localStorage.setItem(key,JSON.stringify(g.saved));this.activeSlot=i;this.saveSlots();}catch{this.notice('Browser storage is full or unavailable.');}};
        actions.push(button('Save to '+label,()=>slot?this.dialog('Replace '+label+'?',['The existing snapshot will be replaced.'],[button('Replace snapshot',write),button('Cancel',()=>this.saveSlots())]):write()));
        if(slot?.career)actions.push(button('Load '+label,()=>this.dialog('Load '+label+'?',['Resume the saved location, game time and active deal from this snapshot.'],[
          button('Load snapshot',()=>{this.activeSlot=i;g.saved=slot;g.start(true);}),button('Cancel',()=>this.saveSlots())])));
      }
      for(let i=0;i<3;i++){
        const snapshot=ND.restore(i);
        if(!snapshot)continue;
        const label=['Latest autosave','Previous autosave','Oldest autosave'][i];
        const summary=ND.agents[snapshot.career.agent].name+' · '+time(snapshot.career.minute,true)+' · '+money(snapshot.career.cash);
        actions.push(button(label+' · '+summary,()=>this.dialog('Restore '+label.toLowerCase()+'?',[summary],[
          button('Restore this autosave',()=>{this.activeSlot=0;g.saved=snapshot;g.start(true);}),
          button('Cancel',()=>this.saveSlots())
        ])));
      }
      this.dialog('Career saves',lines,actions);
      const linesEl=this.content.querySelectorAll('.dialog-copy p');
      if(this.activeSlot && shots.some(item=>item.slot===this.activeSlot)){linesEl[this.activeSlot].classList.add('active-save-slot');linesEl[this.activeSlot].setAttribute('aria-current','true');}
      for(const {slot,photo,hour} of shots){const img=document.createElement('img');img.className='resume-preview';img.src=photo.src;img.alt=photo.name;
        linesEl[slot].prepend(img,document.createTextNode(hour<6||hour>19?' ☾ ':' ☀ '));}
    }

    showFrameHistory() {
      const history=this.game.history;
      const when=history.previous ?? history.buckets.filter(Boolean).reduce((t,b)=>Math.max(t,b.tick*500),0);
      const figure=document.createElement('figure');
      figure.className='performance-chart';
      figure.innerHTML='<figcaption><strong>Frame history</strong> · last 60 seconds of play</figcaption><canvas width="480" height="82" role="img" aria-label="Frame-time chart, red bars show frames over 50 milliseconds"></canvas><p></p><small>Bar height shows the slowest frame. The line shows the average.</small>';
      const canvas=figure.querySelector('canvas');
      history.display(canvas,figure.querySelector('p'),when);
      const details=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ol');
      summary.textContent='Recent hitches ('+history.hitches.length+')';details.append(summary,list);
      for(const hit of [...history.hitches].reverse()){
        const li=document.createElement('li');
        li.textContent=Math.max(0,Math.round((when-hit.now)/1000))+' s ago · '+Math.round(hit.elapsed)+' ms · '+hit.scene+' · '+hit.action;
        list.append(li);
      }
      const live=document.createElement('button');live.type='button';live.textContent='Measure the paused scene live';
      live.onclick=()=>{
        this.monitorPause=!this.monitorPause;
        live.textContent=this.monitorPause?'Stop live measurement':'Measure the paused scene live';
        this.game.frameDirty=true;
      };
      figure.append(details,live);
      this.content.prepend(figure);
    }

    pause() {
      const g = this.game;g.clockWasActive=false;g.clearMovement();
      if(g.challenge && g.challengeFinished())return this.challengeResults();
      const actions = [
        button('Resume game',() => this.close(),true),
        button('Photo mode · free camera',()=>this.dialog('Frame a photo',['The workday pauses. Move with WASD, aim with arrows or mouse, and rise or lower with Space or Shift. F12 saves a PNG.'],[button('Open camera',()=>g.openPhoto(),true),button('Back',()=>this.pause())])),
        button('Keyboard controls',()=>this.controls()),
        button('Career saves · '+(g.savedAt||'Autosave'),()=>this.saveSlots()),
        button('Change camera',() => { g.toggleView(); this.close(); }),
        ...(!g.driving?[button('Follow behind my agent',()=>{g.walkCamera=1;g.comfort.walkView=1;g.closeWalkView=false;g.cameraY=null;g.chaseEye=null;g.frameDirty=true;try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}this.close();})]:[]),
        button('Sound volume · '+Math.round(g.sound.volume*100)+'%',()=>{
          this.dialog('Sound volume',['Choose a level to hear the confirmation chime.'],[0,.25,.5,.75,1].map(v=>button(Math.round(v*100)+'%',()=>{g.sound.setVolume(v);g.sound.progress('booking');this.pause();})));
        }),
        button(g.sound.enabled ? 'Mute sound' : 'Turn on sound',() => { g.sound.toggle(); this.pause(); }),
        button('Quiet office · '+(g.sound.quietOffice?'On':'Off'),()=>{g.sound.quietOffice=!g.sound.quietOffice;try{localStorage.setItem('north-desk-quiet-office',g.sound.quietOffice?'1':'0');}catch{}this.pause();}),
        button('Music volume · '+Math.round(g.sound.musicLevel*100)+'%',()=>{this.dialog('Music volume',['Adjust the music mix independently.'],[button('Back',()=>this.pause())]);const slider=document.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.value=Math.round(g.sound.musicLevel*100);slider.setAttribute('aria-label','Music volume percent');slider.oninput=()=>{g.sound.musicLevel=Number(slider.value)/100;g.sound.setMusicVolume(.19);try{localStorage.setItem('north-desk-music-level',String(g.sound.musicLevel));}catch{}};this.content.prepend(slider);}),
        button('Preview soundtrack',()=>{g.sound.open();g.sound.selectTrack('office');this.notice('♪ Office morning · a soft four-chord piano theme');}),
        button(g.sound.musicEnabled ? 'Turn off music' : 'Turn on music',() => { g.sound.toggleMusic(); this.pause(); }),
        ...(g.unstuckSite() && g.unstuckSite().id!=='office'?[button('Return to office · '+money(g.career.travelFee((g.geo.route(g.car,g.world.features.office.parking)?.meters||0)*ND.MILES)),()=>{g.setGPS('office');g.assistedDrive();})]:[]),
        ...(g.unstuckSite()?[button('I am stuck · front door · '+(g.unstuckFee()?money(g.unstuckFee()):'Free'),()=>g.unstuck())]:[]),
        ...(g.driving && g.nearBay(5) && Math.abs(g.car.speed)<=2?[button('Park in marked bay',()=>{this.close();g.parkAtBay(g.nearBay(5));})]:[]),
        ...(g.driving && Math.abs(g.car.speed)<1.9?[button('Walk from here',()=>{this.close();g.exitCar();})]:[]),
        button('Drive to office',()=>g.driveTo('office')),
        button('Locate parked SUV',() => { this.close(); g.returnToCar(); }),
        ...(!g.driving && !g.world.interiorAt(g.player.x,g.player.z)?[button('Walk back to parked SUV',()=>g.walkToCar())]:[]),
        button('Tanya’s laser tag',() => this.tagInvite()),
        button('Graphics · '+g.renderer.qualityLabel+(g.renderer.adaptiveGraphics?' (adaptive)':' (saved)'),() => this.graphics()),
        button('Choose agent',() => this.choose()),
        button('Replay first-day tutorial',() => this.tutorial(0)),
        ...(g.brokerGuide?[button('Skip guided tour',()=>{g.brokerGuide=false;this.close();})]:[]),
        ...(g.career.rankIndex===ND.careerRanks.length-1 && !g.challenge && !g.officeSession?[button('New career plus',()=>this.newCareerPlus())]:[]),
        button('Known issues',()=>this.knownIssues()),
        button('Report a bug',()=>this.bugReport()),
        button('Patch notes',()=>this.releaseNotes()),
        button('Refer a friend',()=>this.friendInvite()),
        ...(g.cloud.account && /^[a-f0-9]{24}$/.test(new URL(location.href).searchParams.get('invite')||'')?[button('Accept friend invitation on this server',async()=>{try{await g.cloud.request(g.cloud.account,'invite','POST',{accept:new URL(location.href).searchParams.get('invite')});this.notice('Invitation recorded on this game host.');}catch(e){this.notice(e.message);}})]:[]),
        button('Tips log',()=>this.tipLog()),
        button('Give playtest feedback',()=>this.feedback()),
        button('End workday',() => this.endWorkday()),
        button('Save and quit to title',()=>g.quitToTitle()),
        button('New career',() => this.newCareer()),
      ];

      if(g.officeSession)actions.push(button('Co-op office ledger · '+g.officeSession.status,()=>this.officeBoard()));
      if(g.practice)actions.unshift(button('Leave practice',()=>g.quitToTitle()));
      if(g.practice || g.challenge || g.officeSession){for(let i=actions.length-1;i>=0;i--){if(/^(Career saves|Choose agent|New career)/.test(actions[i].label))actions.splice(i,1);}}
      this.show('North Desk','pause','<p>'+escape(ND.agents[g.career.state.agent].name)+' · '+time(g.career.state.minute,true)+'</p>'+
        '<ul class="control-list">'+[
          ...[['KeyW','KeyA','KeyS','KeyD'],['ArrowLeft','ArrowRight'],['ShiftLeft','Space'],['KeyE'],['KeyC'],['KeyP','KeyM']].map((group,i)=>[
            group.map(code=>g.keyMap().find(row=>row.code===code).binding).join(' / '),
            ['Walk or drive','Turn or steer','Sprint / handbrake','Interact or enter and exit the SUV','Switch camera','Phone / map'][i]]),
        ].map(([keys,description]) => '<li><kbd>'+keys+'</kbd><span>'+description+'</span></li>').join('')+
        '</ul>'+this.actions(actions));
      this.listen(actions);
      this.showFrameHistory();
    }

    map(focus = false) {
      const g = this.game;
      const selected = g.gps?.target;
      if (!this.mapPose || focus) {
        this.mapPose = focus && selected ? { x:selected.x,z:selected.z,zoom:8 } : null;
      }
      const hint = this.firstOpen('map') ? '<p class="day-brief">Pick a destination for driving directions. Fast Travel takes the trip for you and uses time and fuel.</p>' : '';
      this.show('Northern Minnesota','map',hint+'<div class="map-layout"><div class="map-canvas">'+
        '<canvas id="regional-map" aria-label="Map of Northern Minnesota roads and lakes"></canvas>'+
        '<div class="map-buttons"><button type="button" id="zoom-in" aria-label="Zoom in">+</button>'+
        '<button type="button" id="zoom-out" aria-label="Zoom out">−</button>'+
        '<button type="button" id="local-map">My location</button><button type="button" id="all-map">Region</button></div>'+
        '</div><aside class="map-side"><input id="map-search" class="map-search" type="search" aria-label="Find a town, property, or coin run" placeholder="Find a place or coin run">'+
        '<div id="map-route" class="map-route"></div><div id="map-places" class="rows"></div></aside></div>'+
        '<div class="map-source">Street and water data from <a href="https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html" target="_blank" rel="noopener">U.S. Census TIGER/Line</a>. '+
        'Water access sites from <a href="https://www.dnr.state.mn.us/water_access/index.html" target="_blank" rel="noopener">Minnesota DNR</a>. Terrain from <a href="https://www.usgs.gov/3d-elevation-program/about-3dep-products-services" target="_blank" rel="noopener">USGS 3DEP</a>.</div>');
      const canvas = byId('regional-map');
      if (!this.mapPose) this.regionMap(canvas);
      let flight=0;
      const localButton=byId('local-map');
      localButton.title='Center on '+(g.geo.townFor(g.player.x,g.player.z)?.name||'your position');
      const constrain=()=>{
        const [x0,z0,x1,z1]=g.geo.bounds,p=this.mapPose;
        const x=ND.clamp(p.x,x0,x1),z=ND.clamp(p.z,z0,z1);
        canvas.classList.toggle('map-limit',Math.abs(x-p.x)+Math.abs(z-p.z)>.01);
        p.x=x;p.z=z;
        const free=Math.hypot(p.x-g.player.x,p.z-g.player.z)>p.zoom*3;
        localButton.dataset.free=free?'yes':'no';
      };
      const zoom = (factor,px=canvas.clientWidth/2,pz=canvas.clientHeight/2) => {
        flight++;
        const pose = this.mapPose;
        const next = ND.clamp(pose.zoom*factor,.35,3500);
        pose.x += (px-canvas.clientWidth/2)*(pose.zoom-next);
        pose.z += (pz-canvas.clientHeight/2)*(pose.zoom-next);
        pose.zoom = next;constrain();
        byId('all-map').textContent='Region · '+Math.round(next*100)/100+' m/px';
        this.drawMap();
      };
      const zoomSelected=factor=>{
        const p=g.world.features[g.gps?.id]?.threshold||g.gps?.target;
        const coords=p?[(p.x-this.mapPose.x)/this.mapPose.zoom+canvas.clientWidth/2,(p.z-this.mapPose.z)/this.mapPose.zoom+canvas.clientHeight/2]:[];
        if(coords.length && (coords[0]<0||coords[0]>canvas.clientWidth||coords[1]<0||coords[1]>canvas.clientHeight))coords.length=0;
        zoom(factor,...coords);
      };
      byId('zoom-in').onclick=()=>zoomSelected(.65);byId('zoom-out').onclick=()=>zoomSelected(1.55);
      if(g.gps?.route?.path.length){
        const fit=document.createElement('button');fit.type='button';fit.textContent='Fit route';
        fit.onclick=()=>{
          const points=[g.player,...g.gps.route.path,g.gps.target],xs=points.map(p=>p.x),zs=points.map(p=>p.z);
          const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
          this.mapPose={x:(minX+maxX)/2,z:(minZ+maxZ)/2,zoom:ND.clamp(Math.max((maxX-minX)/(canvas.clientWidth-48),(maxZ-minZ)/(canvas.clientHeight-48)),.45,3500)};
          this.drawMap();
        };this.content.querySelector('.map-buttons').append(fit);
      }
      const previewCenter=()=>{this.centerPreview=true;this.drawMap();};
      const stopPreview=()=>{this.centerPreview=false;this.drawMap();};
      localButton.onpointerenter=localButton.onfocus=previewCenter;
      localButton.onpointerleave=localButton.onblur=stopPreview;
      byId('local-map').onclick = () => {
        const initial={...this.mapPose},start=performance.now(),token=++flight;
        const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:240;
        const animate=now=>{
          if(token!==flight || !canvas.isConnected)return;
          const t=duration?Math.min(1,(now-start)/duration):1,k=t*t*(3-2*t);
          this.mapPose={x:initial.x+(g.player.x-initial.x)*k,z:initial.z+(g.player.z-initial.z)*k,zoom:Math.exp(Math.log(initial.zoom)*(1-k)+Math.log(6)*k)};
          constrain();this.drawMap();if(t<1)requestAnimationFrame(animate);
        };animate(start);
      };
      byId('all-map').onclick = () => { flight++;this.regionMap(canvas);constrain();this.drawMap(); };
      byId('map-search').oninput = () => this.mapPlaces();
      byId('map-search').onkeydown=event=>{if(event.key==='Enter'){const hit=byId('map-places').querySelector('button');if(hit){event.preventDefault();hit.click();}}};
      canvas.addEventListener('wheel',(e) => {
        e.preventDefault();
        zoom(Math.exp(e.deltaY*.002),e.offsetX,e.offsetY);
      },{passive:false});
      let drag;
      const contacts=new Map();
      const midpoint=()=>{
        const [a,b]=Array.from(contacts.values());
        return {x:(a.x+b.x)*.5,z:(a.z+b.z)*.5,span:Math.max(1,Math.hypot(b.x-a.x,b.z-a.z))};
      };
      canvas.style.touchAction='none';
      canvas.onpointerdown = (e) => {
        this.content.querySelector('.pin-cluster')?.remove();
        flight++;contacts.set(e.pointerId,{x:e.clientX,z:e.clientY});
        drag = { x:e.clientX,z:e.clientY,d:contacts.size>1?10:0 };
        canvas.setPointerCapture(e.pointerId);
      };
      canvas.onpointermove = (e) => {
        if (!drag || !contacts.has(e.pointerId)) return;
        if(contacts.size>=2){
          const from=midpoint(),bounds=canvas.getBoundingClientRect();
          contacts.set(e.pointerId,{x:e.clientX,z:e.clientY});
          const to=midpoint();
          this.mapPose.x-=(to.x-from.x)*this.mapPose.zoom;
          this.mapPose.z-=(to.z-from.z)*this.mapPose.zoom;
          zoom(from.span/to.span,to.x-bounds.left,to.z-bounds.top);
          drag.d=10;return;
        }
        contacts.set(e.pointerId,{x:e.clientX,z:e.clientY});
        const dx = e.clientX-drag.x;
        const dz = e.clientY-drag.z;
        drag = { x:e.clientX,z:e.clientY,d:drag.d+Math.abs(dx)+Math.abs(dz) };
        this.mapPose.x -= dx*this.mapPose.zoom;
        this.mapPose.z -= dz*this.mapPose.zoom;
        constrain();this.drawMap();
      };
      canvas.onpointerup = (e) => {
        if (drag?.d < 5) {
          const { x,z,zoom } = this.mapPose;
          const rect = canvas.getBoundingClientRect();
          const px = x+(e.clientX-rect.left-rect.width/2)*zoom;
          const pz = z+(e.clientY-rect.top-rect.height/2)*zoom;
          const items = [
            ...Object.values(g.world.features).map((s)=>({...s.threshold,id:s.id,label:s.name})),
            ...Object.values(g.arcade.stops),...Object.values(g.world.landings),
            ...g.geo.towns.map((t)=>({x:t.x,z:t.z,id:t.name})),
          ];
          const hits=items.map(p=>({...p,d:Math.hypot(p.x-px,p.z-pz)})).filter(p=>p.d<zoom*17).sort((a,b)=>a.d-b.d);
          this.content.querySelector('.pin-cluster')?.remove();
          if(hits.length===1)g.setGPS(hits[0].id);
          else if(hits.length){
            const cluster=document.createElement('div');cluster.className='pin-cluster';
            const options=document.createElement('div');options.className='pin-choices';options.setAttribute('aria-label','Places at this location');
            const x=e.clientX-rect.left,y=e.clientY-rect.top,places=hits.slice(0,8),radius=places.length>4?79:51;
            const down=y<radius+18;
            const outward=x<radius+18?.6:x>rect.width-radius-18?-.6:0;
            places.forEach((item,i)=>{
              const label=item.label||item.id,angle=(down?Math.PI/2:-Math.PI/2)+(down?-outward:outward)+(i/(places.length-1)-.5)*2.5;
              const tx=ND.clamp(x+Math.cos(angle)*radius,12,rect.width-12),ty=ND.clamp(y+Math.sin(angle)*radius,12,rect.height-12);
              const select=()=>{cluster.remove();g.setGPS(item.id);};
              const spoke=document.createElement('i');spoke.className='pin-spoke';
              Object.assign(spoke.style,{left:x+'px',top:y+'px',width:Math.hypot(tx-x,ty-y)+'px',transform:'rotate('+Math.atan2(ty-y,tx-x)+'rad)'});
              const pin=document.createElement('button');pin.type='button';pin.className='spread-pin';pin.tabIndex=-1;
              pin.textContent=String(i+1);pin.title=label;pin.setAttribute('aria-label',label);pin.style.left=tx+'px';pin.style.top=ty+'px';pin.onclick=select;
              const option=document.createElement('button');option.type='button';option.textContent=(i+1)+' · '+label;option.onclick=select;
              cluster.append(spoke,pin);options.append(option);
            });
            cluster.append(options);canvas.parentElement.append(cluster);
            options.style.left=ND.clamp(x+9,4,Math.max(4,rect.width-options.offsetWidth-4))+'px';
            const nextY=down?y+radius+16:y+8;
            options.style.top=ND.clamp(nextY,4,Math.max(4,rect.height-options.offsetHeight-4))+'px';
          }
        }
        contacts.delete(e.pointerId);
        const left=contacts.values().next().value;
        drag=left?{...left,d:10}:null;
      };
      canvas.onpointercancel = e => {
        contacts.delete(e.pointerId);
        const left=contacts.values().next().value;drag=left?{...left,d:10}:null;
      };
      this.mapPlaces();
      this.mapRoute();
      this.drawMap();
    }

    regionMap(canvas) {
      const xs = this.game.geo.towns.map((item) => item.x);
      const zs = this.game.geo.towns.map((item) => item.z);
      const minX = Math.min(...xs)-7000;
      const maxX = Math.max(...xs)+5800;
      const minZ = Math.min(...zs)-5800;
      const maxZ = Math.max(...zs)+5400;
      this.mapPose = { x:(minX+maxX)/2,z:(minZ+maxZ)/2,
        zoom:Math.max((maxX-minX)/Math.max(180,canvas.clientWidth-30),(maxZ-minZ)/Math.max(140,canvas.clientHeight-28)) };
    }

    mapPlaces() {
      if (this.panel !== 'map') return;
      const g = this.game;
      const q = byId('map-search').value.trim().toLowerCase();
      const presets = Object.values(g.world.features).map((site) => [site.id,site.name,site.town]);
      const coinRuns = [...Object.values(g.arcade.stops),...Object.values(g.world.landings)].map((stop) => [stop.id,stop.label,stop.town]);
      const towns=Object.keys(g.world.townStops).sort((a,b)=>Number(g.comfort.favoriteTowns?.includes(b)||false)-Number(g.comfort.favoriteTowns?.includes(a)||false)||a.localeCompare(b)).map(name=>[name,name,g.comfort.favoriteTowns?.includes(name)?'Favorite town':'Town']);
      const matches = [...presets,...coinRuns,...towns].filter((p)=>p.slice(1).join(' ').toLowerCase().includes(q));
      byId('map-places').innerHTML = matches.map(([id,label,town]) => '<button type="button" class="row" data-place="'+escape(id)+
        '" aria-current="'+(g.gps?.id===id)+'">'+escape(label)+(town?'<span class="tag">'+escape(town)+'</span>':'')+'</button>').join('') ||
        '<p>No places match.</p>';
      if(q.length>=3){
        const seen=new Map();
        for(const segment of g.geo.centerlines){
          if(!segment.name || !segment.name.toLowerCase().includes(q))continue;
          for(let i=0;i<segment.points.length;i+=2){const x=segment.points[i],z=segment.points[i+1],d=Math.hypot(g.player.x-x,g.player.z-z);if(d<(seen.get(segment.name)?.d??Infinity))seen.set(segment.name,{x,z,d});}
        }
        if(!matches.length && seen.size)byId('map-places').replaceChildren();
        for(const [name,{x,z}] of [...seen].sort((a,b)=>a[1].d-b[1].d).slice(0,12)){
          const street=document.createElement('button');street.className='row';street.textContent=name+' · Street';
          street.onclick=()=>{this.mapPose={x,z,zoom:3};this.drawMap();};byId('map-places').append(street);
        }
      }
      this.content.querySelectorAll('[data-place]').forEach((item)=> {
        item.onclick = () => {const id=item.dataset.place;g.setGPS(id);if(g.world.townStops[id]){const t=g.world.townStops[id];this.mapPose={x:t.x,z:t.z,zoom:8};this.drawMap();}Array.from(this.content.querySelectorAll('[data-place]')).find(b=>b.dataset.place===id)?.focus({preventScroll:true});};
      });
    }

    mapRoute() {
      if (this.panel !== 'map') return;
      const g = this.game;
      const selected = g.gps;
      const el = byId('map-route');
      if (!selected) {
        el.innerHTML = '<p>Select a town, property, or coin run to set your GPS.</p>';
        return;
      }
      const miles = selected.route.meters * ND.MILES;
      const estimate=g.career.tripEstimate(miles),foot=g.pedestrianRoute();
      const logging='US 169 timber runs leave at 7 AM, noon and 4 PM. Watch for loaded trucks for the following 45 minutes.';
      const walk=g.driving?0:Math.ceil(Math.hypot(g.player.x-g.car.x,g.player.z-g.car.z)/84);
      const file=ND.files.find(f=>f.id===selected.id);
      const listingAgent=g.career.rivalListing(selected.id);
      if(listingAgent){const card=document.createElement('p');card.className='day-brief';card.textContent=(g.career.file.id===selected.id?'Contested · '+g.career.file.client+' is interested. ':'')+'Listed by '+listingAgent.name+' · Split Pine Realty';el.append(card);}
      const cover=ND.listingPhotos[g.gps.id]?.[0];
      const photo=cover?'<img class="route-preview" src="'+cover.src+'" alt="'+escape(cover.name)+'">':'';
      el.innerHTML = photo+'<strong>'+escape(selected.target.label)+'</strong><p>'+miles.toFixed(1)+' mi by road · '+Math.round(estimate.minutes)+' min · '+estimate.fuel.toFixed(1)+'% tank · about '+money(Math.ceil(g.career.tripFuel(miles)*.48*(g.career.perk.fuelFactor??1)))+' to replace fuel</p>'+
        '<p class="detail">Drive it yourself uses fuel and saves the '+money(estimate.fare)+' travel fee. Fast Travel arrives parked and uses about '+
        Math.round(estimate.minutes)+' driving minutes plus '+walk+' minutes to reach the SUV.</p>'+
        '<div class="actions"><button type="button" class="small primary" id="follow-gps">Drive it yourself</button>'+
        '<button type="button" class="small" id="assist-gps" aria-label="Fast travel">Fast travel · '+money(estimate.fare)+'</button></div>'+
        '<div class="actions"><button class="small" type="button" id="zoom-stop">Show destination</button>'+
        '<button class="small" type="button" id="clear-route">Clear GPS</button></div>';
      if(g.driving && Math.abs(g.car.speed)<1.9){const walk=document.createElement('button');walk.textContent='Walk from here';walk.onclick=()=>{this.close();g.exitCar();};el.append(walk);}
      if(g.career.owns('tires')){const saving=document.createElement('p');saving.className='detail';saving.textContent='Touring tires save '+(estimate.fuel/.85-estimate.fuel).toFixed(2)+'% of your tank on this trip (15% less fuel).';el.append(saving);}
      if(foot){
        if(!g.driving && file && foot.meters*ND.MILES<1){const go=document.createElement('button');go.className='small';go.textContent='Walk there · fitness credit';go.onclick=()=>g.walkToListing();el.append(go);}
        const summary=document.createElement('p');summary.textContent='Walk '+(foot.meters*ND.MILES).toFixed(1)+' mi · '+Math.max(1,Math.ceil(foot.meters/84))+' minutes · $0 fuel';el.append(summary);
        const preview=document.createElement('button');preview.textContent=this.showFootRoute?'Show driving route':'Preview walking route';preview.className='small';preview.onclick=()=>{this.showFootRoute=!this.showFootRoute;this.mapRoute();this.drawMap();};el.append(preview);
      }
      if(selected.route.path.some(p=>/169/.test(p.name||'')) || selected.id==='coin-run-169'){const schedule=document.createElement('p');schedule.className='detail';schedule.textContent=logging;el.append(schedule);}
      if(!Object.hasOwn(selected,'scenicOption')){
        const alternative=g.geo.route(g.driving?g.car:g.player,selected.target,true);
        selected.scenicOption=alternative && alternative.meters>selected.preferred?.meters*1.015?alternative:null;
      }
      if(selected.scenicOption){const choice=document.createElement('button');choice.className='small';choice.textContent=selected.scenic?'Use fastest route':'Double-coin scenic route · '+(selected.scenicOption.meters*ND.MILES).toFixed(1)+' mi';choice.onclick=()=>{selected.scenic=!selected.scenic;selected.route=selected.scenic?selected.scenicOption:selected.preferred;g.walkPreview=null;this.mapRoute();this.drawMap();};el.append(choice);}
      if(g.world.townStops[selected.id]){
        const favorite=document.createElement('button');favorite.className='small';
        const favorites=g.comfort.favoriteTowns??=[];const saved=favorites.includes(selected.id);
        favorite.textContent=saved?'Remove favorite town':'Save favorite town';favorite.onclick=()=>{
          g.comfort.favoriteTowns=saved?favorites.filter(id=>id!==selected.id):[...favorites,selected.id];
          try{localStorage.setItem('north-desk-view-options',JSON.stringify(g.comfort));}catch{}this.mapRoute();this.mapPlaces();
        };el.append(favorite);
        const list=document.createElement('p'),town=selected.id;
        const local=ND.files.filter(f=>g.world.features[f.id]?.town===town && !['upcoming','lost','closed'].includes(g.career.state.files[f.id]?.stage));
        list.textContent=local.length?'Listings in '+town+' · '+local.map(f=>g.world.features[f.id].name).join(', '):'No active listings in '+town+' today.';el.append(list);
      }
      const record=g.career.state.files[selected.id];
      const visit=record && ({booked:record.showAt,inspection:record.inspectAt})[record.stage];
      if (Number.isFinite(visit) && visit>g.career.state.minute) {
        const timed=document.createElement('button');
        timed.className='small';timed.textContent='Arrive for '+time(visit,true);
        timed.onclick=()=>g.assistedDrive(true);
        byId('assist-gps').after(timed);
      }
      byId('follow-gps').onclick = () => {
        this.close();
        if(!g.driving){if(g.world.level)g.changeLevel(g.world.level.site,null);g.enterCar();}
        g.frameDirty=true;g.ui.notice('Manual drive · hold W to accelerate, use A and D to steer.');
      };
      const ride=document.createElement('button');ride.className='small';ride.textContent='Call a ride · $12 · '+g.career.rideMinutes(miles)+' min including pickup';
      ride.onclick=()=>g.callRide();el.append(ride);
      const assist=byId('assist-gps');
      if(g.career.weather(false).storm){assist.disabled=true;assist.textContent='Fast travel suspended until 10 AM';}
      assist.onclick=()=>g.assistedDrive();
      byId('zoom-stop').onclick = () => { this.mapPose = { x:selected.target.x,z:selected.target.z,zoom:8 }; this.drawMap(); };
      byId('clear-route').onclick = () => { g.clearRoute(); this.mapPlaces(); this.mapRoute(); this.drawMap(); };
    }

    drawMap() {
      if (this.panel !== 'map' || !this.mapPose) return;
      const g = this.game;
      const canvas=byId('regional-map');
      const view=g.mapView({...this.mapPose,previewCenter:this.centerPreview});
      if(this.showFootRoute && g.gps){view.route=g.pedestrianRoute()||view.route;view.driving=false;}
      g.maps.draw(canvas,view);
      const property=g.world.features[g.gps?.id],cover=ND.listingPhotos[g.gps?.id]?.[0];
      let thumb=canvas.parentElement.querySelector('.map-pin-photo');
      if(!property || !cover){thumb?.remove();return;}
      const pose=this.mapPose,at=property.threshold;
      const x=canvas.clientWidth/2+(at.x-pose.x)/pose.zoom,y=canvas.clientHeight/2+(at.z-pose.z)/pose.zoom;
      if(x<34 || y<50 || x>canvas.clientWidth-34 || y>canvas.clientHeight){thumb?.remove();return;}
      if(!thumb){thumb=document.createElement('img');thumb.className='map-pin-photo';thumb.alt='';canvas.after(thumb);}
      if(thumb.dataset.place!==property.id){thumb.src=cover.src;thumb.dataset.place=property.id;}
      thumb.style.left=x+'px';thumb.style.top=(y-7)+'px';
    }
  }

  Object.assign(ND,{ Interface, byId, button });
})();
