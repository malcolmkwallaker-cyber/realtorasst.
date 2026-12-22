// ============================================================
// scenes/map.js - the day hub: Northern MN map + action menu,
// weather, Brad's bank, Jeff's plaza, and the occasional squatch
// ============================================================
'use strict';

G.Engine.register('map', {
  MAP_X: 150,

  enter(params = {}) {
    this.t = 0;
    this.mode = 'menu';           // menu | drive | stats | pipeline
    this.pipeScroll = 0;
    this.particles = new G.Particles();
    this.chosenSite = null;
    this.deer = { x: G.rand(386, 458), y: 164, vx: 6, show: G.chance(0.5) };
    this.bigfoot = null;

    const s = G.State.s;
    if (!s) { G.Engine.goto('title'); return; }

    // head-to-head listing battle interrupts the morning
    if (s.pendingBattle && !params.result) {
      G.Engine.goto('battle');
      return;
    }

    if (s.bigfootToday) {
      this.bigfoot = { x: G.choice([219, 407]), y: 119, t: 0, found: false };
    }

    const loc = G.Data.MAP.locations.office;
    if (this.session !== s) {
      this.session = s;
      this.carX = loc.x;
      this.carY = loc.y + 14;
    }
    this.carTarget = null;
    this.pendingAction = null;

    this.buildMenu(this.suggestion());
    G.Audio.startMusic();

    if (params.result) {
      const { actionId, score } = params.result;
      this.resolveAction(actionId, score);
    }
  },

  // All three tabs and the map use the same action list, restrictions, and costs.
  CATS: [
    { id: 'prospect', label: 'LEADS', actions: ['call', 'text', 'followup', 'video', 'openhouse'] },
    { id: 'clients', label: 'DEALS', actions: ['listing', 'show', 'offer', 'negotiate', 'inspect', 'close'] },
    { id: 'mentors', label: 'CREW', actions: ['brad', 'jeff', 'blake', 'tyler', 'ability'] },
  ],

  // Keep a useful next step highlighted without making it mandatory.
  suggestion() {
    const ready = id => G.State.actionAvailable(id).ok;
    const urgent = G.State.s.leads.some(l => l.stage === 'attendee' || ['AT RISK','ABOUT TO GHOST'].includes(G.State.leadRisk(l)));
    const order = ['close', 'inspect', 'negotiate', 'offer', 'listing', 'show'];
    if (urgent) order.splice(2, 0, 'followup');
    return order.concat('call','openhouse','video','followup').find(ready) || 'endday';
  },

  actionItem(a) {
    const avail = G.State.actionAvailable(a.id);
    return {
      label: a.label, id: a.id, kind: 'action', loc: a.loc,
      disabled: !avail.ok, note: avail.ok ? '-' + G.State.actionCost(a.id) + 'E' : avail.reason,
      desc: a.desc,
    };
  },

  mentorItems() {
    const s = G.State.s;
    const meet = (id, label, loc, cost, cooldown, desc) => {
      const reason = s.mentorUsedToday ? 'ONE MENTOR PER DAY' : cooldown > 0 ? 'BACK IN ' + cooldown + 'D' :
        s.energy < cost ? 'NO ENERGY' : null;
      return { id, label, kind: 'visit', loc, desc, disabled: !!reason, note: reason || (cost ? '-' + cost + 'E' : 'FREE') };
    };
    const ab = G.State.char().ability;
    return [
      meet('brad', 'Brad Nolan', 'bank', 0, s.bradUsed ? 1 : 0, 'Visit the Mortgage Wizard to help close pending deals. One mentor per day.'),
      meet('jeff', 'Jeff Nobleza', 'plaza', s.commercialUnlocked ? G.State.actionCost('commercial') : 0,
        s.commercialUnlocked ? s.jeffCooldown : 0, 'Unlock commercial deals for extra cash. These deals do not count as home sales.'),
      meet('blake', 'Blake Suddath', 'growthlab', 1, s.blakeCooldown, 'Boost lead generation with AI Overdrive, Scale Mode or a parking lot pep talk.'),
      meet('tyler', 'Tyler Lewis', 'systemslab', 1, s.tylerCooldown, 'Improve follow-up and build your systems with Tyler’s Cirql Scan.'),
      { id: 'ability', label: ab.name, kind: 'ability', disabled: s.abilityUsed, note: s.abilityUsed ? 'USED TODAY' : 'FREE', desc: ab.desc },
    ];
  },

  buildMenu(focus) {
    this.next = this.suggestion();
    const target = focus || this.menu?.items[this.menu.index]?.id || this.next;
    this.cat = this.CATS.find(c => c.actions.includes(target)) || this.CATS[0];
    const items = this.cat.id === 'mentors' ? this.mentorItems() :
      this.cat.actions.map(id => this.actionItem(G.Data.ACTIONS.find(a => a.id === id)));
    this.menu = new G.Menu(items, {
      x: 5, y: 76, w: 140, rowH: Math.floor((G.H-132) / items.length),
      onSelect: it => this.onMenuPick(it),
    });
    this.menu.index = Math.max(0, items.findIndex(it => it.id === target));
    if (!focus) this.menu.skipDisabled(1);
    this.menu._lastMx = G.Input.mouse.x;
    this.menu._lastMy = G.Input.mouse.y;
    this._builtH = G.H;
  },

  focusAction(id) {
    this.buildMenu(id);
    this.chosenSite = null;
    G.Audio.move();
  },

  // The office hosts both prospecting and deals. Prefer any recommended
  // office action, but keep an explicit choice when using the building.
  chooseSite(id) {
    const here = this.menu.items[this.menu.index];
    if (this.chosenSite === id && here.loc === id) {
      if (!here.disabled) { G.Audio.select(); this.onMenuPick(here); }
      else G.Audio.bad();
      return;
    }
    const list = G.Data.ACTIONS.filter(a => !a.hidden && a.loc === id).map(a => this.actionItem(a));
    const choices = list.concat(this.mentorItems().filter(i => i.loc === id));
    const pick = choices.find(a => a.id === this.next) || choices.find(a => !a.disabled) || choices[0];
    if (pick) { this.focusAction(pick.id); this.chosenSite = id; }
  },

  onMenuPick(it) {
    if (it.disabled) { G.Audio.bad(); return; }
    if (it.loc) {
      const loc = G.Data.MAP.locations[it.loc];
      this.pendingAction = it.kind === 'visit' ? {id: '_' + it.id, loc: it.loc} : G.Data.ACTIONS.find(a => a.id === it.id);
      this.waypoints = G.Town.route(this.carX, this.carY, loc);
      this.carTarget = this.waypoints.shift();
      this.mode = 'drive';
      this.chosenSite = null;
      G.Audio.swoosh();
    } else if (it.id === 'ability') {
      const res = G.State.useAbility();
      if (res) {
        G.Save.save(G.State.s);
        this.particles.spawn(74, 140, { count: 20, colors: [G.C.yellow, G.C.cyan, G.C.lime] });
        G.Popup.show({
          title: G.State.char().ability.name, lines: res.lines,
          color: G.C.purple, onClose: () => this.buildMenu(),
        });
      }
    } else if (it.id === 'shop') {
      G.Engine.goto('shop');
    } else if (it.id === 'stats') {
      this.mode = 'stats';
    } else if (it.id === 'pipeline') {
      this.mode = 'pipeline'; this.pipeScroll = 0;
    } else if (it.id === 'endday') {
      this.endDay();
    }
  },

  // ----------------------------------------------------------
  visitBrad() {
    const res = G.State.visitBrad();
    G.Save.save(G.State.s);
    if (res.sold) {
      G.Audio.cash();
      G.Engine.shake = 5;
      // golden paperwork everywhere
      this.particles.spawn(G.W / 2, 100, { count: 60, colors: [G.C.yellow, G.C.white, '#e6c86e'], life: 1.8, vyMin: -120, vyMax: -30 });
    }
    G.Popup.show({
      title: res.used ? 'THE BANK' : 'CLEAR TO CLOSE!',
      lines: res.lines,
      sprite: 'bradNolan',
      color: G.C.yellow, textColor: G.C.white,
      onClose: () => this.buildMenu(),
    });
  },

  visitJeff() {
    const res = G.State.visitJeff();
    if (res.unlock) G.Save.save(G.State.s);
    if (res.unlock) {
      G.Audio.fanfare();
      G.Engine.shake = 4;
      // commercial buildings rise from the ground (particles will do)
      this.particles.spawn(222, 200, { count: 40, colors: [G.C.slate, G.C.sky, G.C.cyan], life: 1.5, vyMin: -100, vyMax: -40 });
      G.Popup.show({
        title: 'COMMERCIAL TAKEOVER!',
        lines: res.lines,
        sprite: 'jeffNobleza',
        color: G.C.purple,
        onClose: () => this.buildMenu(),
      });
    } else if (res.deal) {
      G.Popup.show({
        title: 'JEFF HAS A DEAL',
        lines: [...res.lines, '', 'Win the negotiation to close it. Ready?'],
        sprite: 'jeffNobleza',
        color: G.C.purple,
        onClose: () => G.Engine.goto('negotiateGame', { actionId: 'commercial' }),
      });
    } else {
      G.Popup.show({
        title: 'NOBLEZA COMMERCIAL',
        lines: res.lines,
        sprite: 'jeffNobleza',
        color: G.C.slate,
        onClose: () => this.buildMenu(),
      });
    }
  },

  visitBlake() {
    const res = G.State.visitBlake();
    G.Save.save(G.State.s);
    const scaling = G.State.s.scaleMode > 0 && !res.used;
    if (!res.used) {
      G.Audio[scaling ? 'fanfare' : 'ability']();
      G.Engine.shake = scaling ? 5 : 3;
      // AI drones + holographic charts swirl out
      this.particles.spawn(278, 235, {
        count: scaling ? 50 : 28,
        colors: scaling ? [G.C.cyan, G.C.lime, G.C.sky, G.C.white] : [G.C.cyan, G.C.lime, G.C.sky],
        life: 1.6, vyMin: -110, vyMax: -30,
      });
    }
    G.Popup.show({
      title: res.used ? 'GROWTH LAB' : (scaling ? 'SCALE MODE!!' : 'AI OVERDRIVE!'),
      lines: res.lines,
      sprite: 'blakeSuddath',
      color: scaling ? G.C.cyan : G.C.lime,
      onClose: () => this.buildMenu(),
    });
  },

  visitTyler() {
    const before = { sys: G.State.s.systemOverride, oh: G.State.s.openHouseEngine };
    const res = G.State.visitTyler();
    G.Save.save(G.State.s);
    const override = G.State.s.systemOverride > before.sys;
    if (!res.used) {
      G.Audio[override ? 'fanfare' : 'ability']();
      G.Engine.shake = override ? 5 : 2;
      // holographic radar sweep + dashboards
      this.particles.spawn(185, 228, {
        count: override ? 44 : 24,
        colors: override ? [G.C.sky, G.C.cyan, G.C.white, G.C.teal] : [G.C.sky, G.C.cyan, G.C.teal],
        life: 1.6, vyMin: -100, vyMax: -30,
      });
    }
    G.Popup.show({
      title: res.used ? 'SYSTEMS LAB' : (override ? 'SYSTEM OVERRIDE!!' : 'CIRQL SCAN'),
      lines: res.lines,
      sprite: 'tylerLewis',
      color: override ? G.C.sky : G.C.teal,
      onClose: () => this.buildMenu(),
    });
  },

  // ----------------------------------------------------------
  resolveAction(actionId, score) {
    const res = G.State.performAction(actionId, score);
    G.Save.save(G.State.s);
    const a = G.Data.ACTIONS.find(x => x.id === actionId);
    if (res.sold > 0) {
      G.Audio.cash();
      G.Engine.shake = 4;
      this.particles.spawn(G.W / 2, G.H / 2, { count: 40, colors: [G.C.yellow, G.C.green, G.C.lime, G.C.white], life: 1.4 });
    }
    G.Popup.show({
      title: res.sold ? res.sold + (res.sold===1?' HOME SOLD!':' HOMES SOLD!') : (a ? a.label : 'RESULTS'),
      lines: res.lines,
      color: res.sold > 0 ? G.C.green : G.C.blue,
      onClose: () => {
        this.buildMenu(this.suggestion());
        if (G.State.s.energy <= 0) this.endDay();
      },
    });
  },

  // ----------------------------------------------------------
  endDay() {
    const s = G.State.s;
    let r;
    try {
      r = G.State.endDay();
    } catch (e) {
      // Never soft-lock the player if end-of-day processing throws:
      // force a minimal safe day advance so they can keep playing.
      G.Engine.reportError('endDay', e);
      s.dayOfMonth++;
      let bossTime = false;
      if (s.dayOfMonth > G.Data.SEASON.daysPerMonth) { s.pendingBoss = true; bossTime = true; }
      s.energy = G.State.maxEnergy();
      s.abilityUsed = false; s.bradUsed = false;
      if (s.jeffCooldown > 0) s.jeffCooldown--;
      if (s.blakeCooldown > 0) s.blakeCooldown--;
      if (s.tylerCooldown > 0) s.tylerCooldown--;
      try { G.State.rollWeather(); } catch (_) {}
      try { G.State.autosave(); } catch (_) {}
      r = { passiveLines: ['(An error was caught and the day advanced safely.)'], rivalLines: [], eventText: null, eventGood: false, bossTime };
    }
    const lines = [];
    if (r.passiveLines.length) lines.push(...r.passiveLines, '');
    // FOLLOW-UP REPORT: who you reached, who is slipping, who you lost
    const rep2 = r.report;
    if (rep2 && (rep2.contacted || rep2.due || rep2.atRisk || rep2.lost.length)) {
      lines.push('--- FOLLOW-UP REPORT ---');
      lines.push(rep2.contacted + ' lead(s) contacted today.');
      if (rep2.due) lines.push(rep2.due + ' due for follow-up tomorrow.');
      if (rep2.atRisk) lines.push(rep2.atRisk + ' AT RISK of walking. Check the PIPELINE!');
      for (const L of rep2.lost.slice(0, 4)) lines.push('LOST: ' + L);
      lines.push('');
    }
    if (r.rivalLines.length) {
      lines.push('MEANWHILE...', ...r.rivalLines);
    } else {
      lines.push('Your rival was suspiciously quiet today.');
    }
    lines.push('', 'SCORE: YOU ' + s.stats.homesSold + ' - RIVAL ' + s.rival.homesSold);

    G.Popup.show({
      title: 'END OF DAY', lines, color: G.C.navy,
      onClose: () => {
        const proceed = () => {
          if (r.bossTime) G.Engine.goto('boss');
          else G.Engine.goto('map', { newDay: true });
        };
        if (r.eventText) {
          G.Audio[r.eventGood ? 'good' : 'thud']();
          G.Popup.show({
            title: r.eventGood ? 'PLOT TWIST!' : 'UFF DA...',
            lines: [r.eventText],
            color: r.eventGood ? G.C.green : G.C.red,
            onClose: proceed,
          });
        } else proceed();
      },
    });
  },

  // ----------------------------------------------------------
  update(dt) {
    if (!G.Engine.reducedMotion) this.t += dt;
    if (this._builtH !== G.H) this.buildMenu();
    this.particles.update(dt);
    const I = G.Input, s = G.State.s;
    const hit = (x,y,w,h) => I.touch ? I.tappedRect(x,y,w,h) : I.clickedRect(x,y,w,h);
    const dy = G.Town.offset();
    if (this.deer.show && !G.Engine.reducedMotion) {
      this.deer.x += this.deer.vx * dt;
      if (this.deer.x > 458) this.deer.vx = -6;
      if (this.deer.x < 386) this.deer.vx = 6;
    }
    if (this.mode === 'menu') {
      if (this.bigfoot && !this.bigfoot.found) {
        if (!G.Engine.reducedMotion) this.bigfoot.t += dt;
        this.bigfoot.x += Math.sin(this.bigfoot.t * 0.7) * 4 * dt;
        if (hit(this.bigfoot.x - 6, this.bigfoot.y + dy - 6, 23, 25)) {
          this.bigfoot.found = true;
          s.bigfootToday = false;
          s.stats.followers += 500;
          G.Profile.award('squatch');
          G.Audio.fanfare();
          this.particles.spawn(this.bigfoot.x, this.bigfoot.y + dy, { count: 24, colors: [G.C.lime, G.C.yellow] });
          G.Popup.show({
            title: 'SQUATCH SPOTTED!',
            lines: ['You saw him. He saw you. He nodded.', 'You got a (blurry) photo. +500 FOLLOWERS.', 'He is a homeowner, by the way. Paid cash.'],
            sprite: 'bigfoot', color: G.C.green,
          });
          G.Save.save(s);
          return;
        }
      }
      const key = this.goldKey();
      if (key && (hit(key.x-11,key.y-11,22,22) || I.p('k'))) {
        s.goldKeyDay = G.State.totalDay();
        s.cash += 500;
        G.Audio.cash();
        this.particles.spawn(key.x,key.y,{ count:30, colors:[G.C.yellow,G.C.white] });
        G.Toast.push('GOLD KEY FOUND!  +$500', 'Spend it in the shop. New key tomorrow.');
        G.Save.save(s);
        return;
      }
    }

    if (this.mode === 'drive') {
      const tgt = this.carTarget;
      const d = G.dist(this.carX, this.carY, tgt.x, tgt.y);
      const step = 335 * dt;
      const skip = I.confirm() || I.mouse.clicked || G.Engine.reducedMotion;
      if (d <= step || skip) {
        if (skip) {
          this.carTarget = this.waypoints.pop() || this.carTarget;
          this.waypoints.length = 0;
        }
        this.carX = this.carTarget.x; this.carY = this.carTarget.y;
        this.carTarget = this.waypoints.shift();
        if (this.carTarget) return;
        this.mode = 'menu';
        const a = this.pendingAction;
        this.pendingAction = null;
        if (a.id === '_brad') { this.visitBrad(); return; }
        if (a.id === '_blake') { this.visitBlake(); return; }
        if (a.id === '_tyler') { this.visitTyler(); return; }
        if (a.id === '_jeff') { this.visitJeff(); return; }
        if (a.minigame) G.Engine.goto(a.minigame, { actionId: a.id });
        else this.resolveAction(a.id, null);
      } else {
        this.carX += (tgt.x - this.carX) / d * step;
        this.carY += (tgt.y - this.carY) / d * step;
      }
      return;
    }

    if (this.mode === 'stats' || this.mode === 'pipeline') {
      if (this.mode === 'pipeline') {
        if (I.up()) { this.pipeScroll = Math.max(0, this.pipeScroll - 1); return; }
        if (I.down()) { this.pipeScroll++; return; }
        if (I.touch && I.drag.active) {
          this._pipeDrag = (this._pipeDrag || 0) - I.drag.frameDY;
          while (this._pipeDrag >= 15) { this.pipeScroll++; this._pipeDrag -= 15; }
          while (this._pipeDrag <= -15) { this.pipeScroll = Math.max(0, this.pipeScroll - 1); this._pipeDrag += 15; }
        }
      }
      if (I.cancel() || I.confirm() || (I.touch ? I.mouse.tapped : I.mouse.clicked)) {
        this.mode = 'menu'; G.Audio.back();
      }
      return;
    }

    if (I.p('p') || hit(5,G.H-51,69,22)) { this.mode='pipeline'; this.pipeScroll=0; this._pipeDrag=0; G.Audio.select(); return; }
    if (I.p('t') || hit(76,G.H-51,69,22)) { this.mode='stats'; G.Audio.select(); return; }
    if (I.p('b') || hit(5,G.H-26,69,22)) { G.Engine.goto('shop'); G.Audio.select(); return; }
    if (I.p('z') || hit(76,G.H-26,69,22)) { this.endDay(); return; }
    if (hit(150,0,94,29)) {
      const weather = G.State.weatherData();
      G.Popup.show({title:weather.label, lines:[weather.desc], color:G.C.blue});
      return;
    }
    if (hit(150,G.H-29,104,29) || I.p('n')) {
      if (this.next==='endday') this.endDay();
      else this.focusAction(this.next);
      return;
    }
    if (I.left() || I.right()) {
      const index = (this.CATS.indexOf(this.cat) + (I.left() ? 2 : 1)) % 3;
      this.focusAction(this.CATS[index].actions[0]);
      this.menu.skipDisabled(1);
      return;
    }
    for (let i=0; i<3; i++) {
      if (hit(4+i*48,50,47,23)) {
        this.focusAction(this.CATS[i].actions[0]);
        this.menu.skipDisabled(1);
        return;
      }
    }
    const site = G.Town.nearest(I.mouse.x,I.mouse.y);
    if (site && (I.touch ? I.mouse.tapped : I.mouse.clicked) && I.mouse.y>29 && I.mouse.y<G.H-29) {
      this.chooseSite(site);
      return;
    }
    if (this.next==='endday' && I.confirm() && this.menu.items[this.menu.index]?.disabled) {
      this.endDay();return;
    }
    const prior = this.menu.index;
    if ((I.touch ? I.mouse.tapped : I.mouse.clicked) && I.inRect(5,76,140,this.menu.rowH*this.menu.items.length-1)) {
      this.menu.index = Math.floor((I.mouse.y - 76) / this.menu.rowH);
      const it = this.menu.items[this.menu.index];
      if (it.disabled) { G.Audio.bad(); return; }
      G.Audio.select();
      this.onMenuPick(it);
      return;
    }
    this.menu.update();
    if (this.menu.index !== prior) this.chosenSite=null;
  },

  goldKey() {
    const day = G.State.totalDay();
    if (G.State.s.goldKeyDay === day) return null;
    const list = G.Town.goldSpots;
    const [x,y] = list[(day * 7 + 8) % list.length];
    return { x: this.MAP_X + x, y: y + G.Town.offset() };
  },

  render(ctx) {
    if (!G.State.s) return;
    if (!this.menu) this.buildMenu();
    this.renderMap(ctx);
    this.renderSidebar(ctx);
    this.renderHud(ctx);
    this.particles.render(ctx);
    if (this.mode === 'stats') this.renderStats(ctx);
    if (this.mode === 'pipeline') this.renderPipeline(ctx);
  },

  renderMap(ctx) {
    const dy=G.Town.offset();
    G.Town.paint(ctx,this.t);
    if (this.deer.show) G.drawSprite(ctx,G.Sprites.deer,this.deer.x,this.deer.y+dy,1,this.deer.vx<0);
    if (this.bigfoot && !this.bigfoot.found) {
      ctx.globalAlpha=.77+Math.sin(this.bigfoot.t*2)*.18;
      G.drawSprite(ctx,G.Sprites.bigfoot,this.bigfoot.x,this.bigfoot.y+dy,1);
      ctx.globalAlpha=1;
    }
    G.Town.car(ctx,this.carX,this.carY,this.carTarget?.x<this.carX,G.State.has('vehicle') || G.State.has('luxsuv'));
    this.renderWeather(ctx);
    const it = this.menu.items[this.menu.index];
    const hover= !G.Input.touch && G.Town.nearest(G.Input.mouse.x,G.Input.mouse.y);
    const loc = this.pendingAction?.loc || hover || it.loc;
    if (loc) G.Town.pin(ctx,loc,this.t,loc===it.loc && !it.disabled);
    const key = this.goldKey();
    if(key) G.Town.key(ctx,key.x,key.y,this.t);
  },

  renderWeather(ctx) {
    const w = G.State.weatherData();
    const MX = this.MAP_X;
    if (w.snow) {
      ctx.fillStyle = '#a9e5ff20';
      ctx.fillRect(MX,0,G.W-MX,G.H);
      ctx.fillStyle = G.C.white;
      for (let i = 0; i < 40; i++) {
        const x = MX + ((i * 83 + this.t * 30) % (G.W - MX));
        const y = (i * 47 + this.t * 60) % G.H;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (w.rain) {
      ctx.fillStyle = w.id==='thunder' ? '#13265966' : '#2045844d';
      ctx.fillRect(MX,0,G.W-MX,G.H);
      ctx.strokeStyle = 'rgba(115,239,247,0.4)';
      for (let i = 0; i < 30; i++) {
        const x = MX + ((i * 97 + this.t * 140) % (G.W - MX));
        const y = (i * 53 + this.t * 240) % G.H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2, y + 5); ctx.stroke();
      }
    }
    if (w.fog) {
      ctx.fillStyle = 'rgba(148,176,194,0.28)';
      ctx.fillRect(MX, 0, G.W - MX, G.H);
    }
    if (w.aurora) {
      const field=G.Art.gradient(ctx,30,46,['#36199224','#13ffe36d','#44fc8c00']);
      ctx.fillStyle=field;
      for (let x=MX; x<G.W; x+=2) {
        const h=28+Math.sin(x*.06 + this.t*.8)*10+Math.cos(x*.025 + this.t)*8;
        ctx.fillRect(x,30,2,h);
      }
    }
    if (w.id === 'heat') {
      ctx.fillStyle = 'rgba(239,125,87,0.10)';
      ctx.fillRect(MX, 0, G.W - MX, G.H);
    }
  },

  // Keep control hitboxes in update so a dialog or transition always owns input.
  drawControl(ctx,x,y,w,h,label,accent=false,size=9) {
    const hover = !G.Input.touch && G.Input.inRect(x,y,w,h) && this.mode==='menu';
    const colors = accent ? ['#ffea87','#ffb638'] : hover ? ['#3a72b8','#1e457f'] : ['#244376','#14294c'];
    G.Art.bevel(ctx,x,y,w,h-1,G.Art.gradient(ctx,y,h,colors),hover?'#fcfadb':accent?'#fff1ad':'#496996',2);
    G.Art.type(ctx,label,x+w/2,y+(h-1)/2,size,accent?G.C.ink:G.C.white,w-7);
  },

  renderSidebar(ctx) {
    const ch = G.State.char(), s = G.State.s;
    const txt = (str,x,y,size,color,align) => G.UI.text(ctx,str,x,y,{size,color,align});
    const fill = (x,y,w,h,c) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    fill(0,0,150,G.H,G.C.ink);
    fill(4,4,37,40,'#345781');
    G.Art.portrait(ctx,ch.id,5,5,35,38);
    G.Art.type(ctx,ch.name,74,10,10,G.C.white,56);
    txt(G.money(s.cash),144,6,9,G.C.yellow,'right');
    const max = G.State.maxEnergy();
    txt('ENERGY',46,20,7.5,G.C.cyan);
    const step = 65/max;
    for(let i=0;i<max;i++) {
      const x=79+Math.round(i*step),w=Math.max(2,Math.floor(step)-2);
      fill(x,20,w,7,i<s.energy?'#47c697':G.C.dusk);
      if(i<s.energy) fill(x,20,w,4,'#a2f583');
    }
    const buffs=G.State.activeBuffs();
    if(G.State.perk()==='blake') buffs.unshift({t:'CF '+s.coffee,c:s.coffee>30?G.C.lime:G.C.orange});
    const label=buffs.length ? buffs.map(b=>b.t).join('  ') : s.leads.length + '/' + G.State.bal().maxActivePipeline + ' LEADS    ' + s.stats.followers.toLocaleString() + ' FANS';
    const size=Math.min(7.5,7.5*98/G.UI.measure(ctx,label,7.5));
    txt(label,46,33,size,buffs.length?buffs[0].c:'#c3d7f2');

    for (let i=0;i<3;i++) {
      const cat=this.CATS[i];
      this.drawControl(ctx,4+48*i,50,46,22,cat.label,this.cat.id===cat.id,8.5);
      if(cat!==this.cat && cat.actions.includes(this.next)) fill(43+i*48,53,4,4,G.C.lime);
    }
    const menu=this.menu;
    menu.items.forEach((item,i) => {
      const y=menu.y+menu.rowH*i, h=menu.rowH-2, sel=i===menu.index;
      const active=sel && !item.disabled;
      const fg=active?G.C.ink : item.disabled?'#93adca':G.C.white;
      fill(5,y,140,h,active?G.C.cyan : sel?'#2b4567':item.disabled?'#111f39':G.C.navy);
      fill(5,y,2,h,active?'#cbfaff': item.id===this.next?G.C.lime: '#294468');
      if(item.id===this.next) {
        const dy = Math.floor(y+h/2);
        G.Art.icon(ctx,'play',11.5,dy,active?G.C.ink:G.C.lime,6);
      }
      const title=item.label;
      const cost=item.disabled?'LOCKED':item.note.replace(/^-(\d+)E$/,'$1');
      const size=Math.min(9.5,9.5*88/G.UI.measure(ctx,title,9.5));
      txt(title,17,y+(h-size)/2,size,fg);
      const costColor=active ? G.C.ink : item.disabled?'#8ba3c5':G.C.yellow;
      if (item.disabled || cost==='FREE') {
        txt(cost,139,y+(h-7)/2,7,costColor,'right');
      } else {
        txt(cost,130,y+(h-9)/2,9,costColor,'right');
        G.Art.icon(ctx,'bolt',135,y+h/2,costColor,8);
      }
    });
    const hint = (name,key) => G.Input.touch?name:name+' ['+key+']';
    this.drawControl(ctx,5,G.H-51,69,21,hint('PIPELINE','P'),false,8.2);
    this.drawControl(ctx,76,G.H-51,69,21,hint('STATS','T'),false,8.2);
    this.drawControl(ctx,5,G.H-26,69,21,hint('SHOP','B'),false,8.2);
    this.drawControl(ctx,76,G.H-26,69,21,hint('END DAY','Z'),true,8.2);
  },

  renderHud(ctx) {
    const s=G.State.s, wd=G.State.weatherData();
    const text=(str,x,y,size,color,align)=>G.UI.text(ctx,str,x,y,{size,color,align});
    const fill=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h);};
    fill(150,0,330,29,G.C.navy);
    fill(150,29,330,1,G.C.ink);
    const day=G.State.monthName()+'   '+Math.min(s.dayOfMonth,G.Data.SEASON.daysPerMonth)+'/'+G.Data.SEASON.daysPerMonth;
    G.Art.type(ctx,day,191,9,9,G.C.white,68);
    text(wd.label,157,17,7.5,G.C.cyan);
    fill(243,5,1,19,'#3f5b7b');
    G.Art.type(ctx,'HOMES SOLD',305,8,7,'#b5d3e9',93);
    text('YOU  '+s.stats.homesSold,296,14,10,G.C.lime,'right');
    text('vs',305,17,7,G.C.gray,'center');
    text(s.rival.homesSold+'  '+G.State.rivalChar().name,314,14,10,'#ffae84');
    fill(379,5,1,19,'#3f5b7b');
    const claimed=!this.goldKey();
    text(claimed?'KEY  +$500':G.CT('FIND KEY [K]','FIND GOLD KEY'),429,5,8.5,G.C.yellow,'center');
    text(G.CT('Click a building','Tap a building'),429,16,8,G.C.white,'center');
    const y=G.H-29;
    fill(150,y,330,29,G.C.navy);
    fill(150,y,330,1,G.C.ink);
    const item=this.menu.items[this.menu.index];
    const next=G.Data.ACTIONS.find(a=>a.id===this.next)?.label || 'END DAY';
    this.drawControl(ctx,155,y+4,97,20,'NEXT  '+next,false,8.2);
    const desc=this.mode==='drive' ? 'Driving to '+G.Data.MAP.locations[this.pendingAction.loc].name+'. '+G.CT('Click','Tap')+' to skip.' :
      item.disabled ? item.note+'. '+item.desc : this.chosenSite===item.loc && item.loc ?
        G.CT('Click ','Tap ')+G.Data.MAP.locations[item.loc].name+' again for '+item.label+' or choose another action.' : item.desc;
    let size=8.5, lines;
    do {
      lines=G.UI.wrap(ctx,desc,215,size);
      if(lines.length<=2) break;
      size-=.5;
    } while(size>=6.5);
    const y0=y+(30-(size+2)*lines.length)/2;
    lines.forEach((l,i)=>text(l,259,y0+i*(size+2),size,item.disabled?'#ffbd93':'#e0f0ff'));
  },

  renderStats(ctx) {
    const s = G.State.s;
    ctx.fillStyle = 'rgba(26,28,44,0.85)';
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.panel(ctx, 90, 14, 300, G.H - 26, { title: 'SEASON STAT SHEET', titleBg: G.C.teal, bg: G.C.ink });

    const rows = [
      ['HOMES SOLD', s.stats.homesSold, G.C.lime],
      ['COMMISSION EARNED', G.money(s.stats.commission), G.C.yellow],
      ['COMMERCIAL DEALS', s.stats.commercialDeals, G.C.purple],
      ['LISTINGS TAKEN', s.stats.listings, G.C.white],
      ['BUYER CLIENTS', s.stats.buyers, G.C.white],
      ['REFERRALS', s.stats.referrals, G.C.white],
      ['ONLINE REVIEWS', s.stats.reviews + ' (5-STAR)', G.C.cyan],
      ['SOCIAL FOLLOWERS', s.stats.followers, G.C.sky],
      ['CLIENT HAPPINESS', s.stats.happiness + '/100', G.C.orange],
      ['REPUTATION', s.stats.reputation + '/100', G.C.yellow],
      ['LEADS RECEIVED', s.stats.leadsReceived, G.C.gray],
      ['CONVERSION RATE', G.pct(G.State.conversionRate()), G.C.lime],
      ['BOSS WINS', s.stats.bossWins, G.C.purple],
      ['RIVALRY LEVEL', ['FRIENDLY', 'SPICY', 'FULL FEUD'][Math.min(2, Math.floor(s.rivalry / 2))], G.C.red],
      ['CASH ON HAND', G.money(s.cash), G.C.yellow],
    ];
    let y = 32;
    for (const [label, val, color] of rows) {
      G.UI.text(ctx, label, 104, y, { size: 8, color: G.C.gray });
      G.UI.text(ctx, String(val), 376, y, { align: 'right', size: 8, color });
      y += 14;
    }
    G.UI.text(ctx, G.CT('[ESC] CLOSE', 'TAP TO CLOSE'), G.W / 2, y + 4, { align: 'center', size: 7, color: G.C.yellow });
  },

  renderPipeline(ctx) {
    const s = G.State.s;
    const cap = G.State.bal().maxActivePipeline;
    ctx.fillStyle = 'rgba(26,28,44,0.85)';
    ctx.fillRect(0, 0, G.W, G.H);
    G.UI.panel(ctx, 40, 12, 400, G.H - 24, { title: 'PIPELINE & FOLLOW-UP (' + s.leads.length + '/' + cap + ')', titleBg: G.C.blue, bg: G.C.ink });

    // sort: most at-risk first, then by stage depth
    const order = G.Data.STAGES;
    const riskRank = { 'ABOUT TO GHOST': 0, 'AT RISK': 1, 'DUE TODAY': 2, 'SAFE': 3 };
    const leads = s.leads.slice().sort((a, b) =>
      (riskRank[G.State.leadRisk(a)] - riskRank[G.State.leadRisk(b)]) ||
      (order.indexOf(b.stage) - order.indexOf(a.stage)));
    const perPage = Math.floor((G.H - 70) / 15); // rows fit above the footer
    const maxScroll = Math.max(0, leads.length - perPage);
    this.pipeScroll = G.clamp(this.pipeScroll, 0, maxScroll);
    const visible = leads.slice(this.pipeScroll, this.pipeScroll + perPage);

    // column headers
    G.UI.text(ctx, 'NAME', 48, 28, { size: 6, color: G.C.slate });
    G.UI.text(ctx, 'STAGE', 138, 28, { size: 6, color: G.C.slate });
    G.UI.text(ctx, 'WARMTH', 196, 28, { size: 6, color: G.C.slate });
    G.UI.text(ctx, 'IDLE', 248, 28, { size: 6, color: G.C.slate });
    G.UI.text(ctx, 'VALUE', 278, 28, { size: 6, color: G.C.slate });
    G.UI.text(ctx, 'RISK', 330, 28, { size: 6, color: G.C.slate });

    let y = 38;
    if (!leads.length) {
      G.UI.text(ctx, 'NO LEADS. HOST AN OPEN HOUSE OR MAKE A VIDEO!', G.W / 2, 120, { align: 'center', size: 8, color: G.C.gray });
    }
    for (const l of visible) {
      const risk = G.State.leadRisk(l);
      const riskCol = risk === 'SAFE' ? G.C.lime : risk === 'DUE TODAY' ? G.C.yellow : risk === 'AT RISK' ? G.C.orange : G.C.red;
      G.UI.text(ctx, l.name, 48, y, { size: 6, color: G.C.white });
      const sc = G.Data.STAGE_COLORS[l.stage];
      G.UI.text(ctx, G.Data.STAGE_LABELS[l.stage] + (l.issue ? '!' : ''), 138, y, { size: 6, color: l.issue ? G.C.red : sc });
      G.UI.bar(ctx, 196, y + 1, 40, 5, l.warmth / 100, l.warmth >= 65 ? G.C.lime : l.warmth >= 40 ? G.C.orange : G.C.red);
      G.UI.text(ctx, (l.daysSinceContact || 0) + 'D', 250, y, { size: 6, color: (l.daysSinceContact || 0) >= 2 ? G.C.red : G.C.gray });
      G.UI.text(ctx, G.money(l.value), 278, y, { size: 6, color: G.C.yellow });
      G.UI.text(ctx, l.stage === 'attendee' ? 'FOLLOW UP NOW' : risk, 330, y, { size: 6, color: riskCol });
      y += 15;
    }
    if (maxScroll > 0) {
      G.UI.text(ctx, G.CT('UP/DOWN TO SCROLL', 'SWIPE TO SCROLL') + ' (' + (this.pipeScroll + 1) + '-' + Math.min(leads.length, this.pipeScroll + perPage) + ' OF ' + leads.length + ')', G.W / 2, G.H - 32, { align: 'center', size: 6, color: G.C.slate });
    }
    G.UI.text(ctx, G.CT('[ESC] CLOSE', 'TAP TO CLOSE'), G.W / 2, G.H - 23, { align: 'center', size: 7, color: G.C.yellow });
  },
});
