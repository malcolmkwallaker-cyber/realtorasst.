'use strict';

(() => {
  const ND = globalThis.ND;
  const SAVE = 'north-desk-fieldwork-v1';
  const DAY = 1440;
  const OPENING_MINUTE = 8*60+8;
  const OPENING_FLOAT = 1650;
  const COIN_VALUE = 20;
  const COFFEE_SECONDS = 10;
  const STAR_SECONDS = 15;
  const BRIDGER_DELAY = 15;
  const SHOWING_REMINDER = 15;
  const LATE_SHOWING_TRUST = 2;
  // Continue the existing saved showingAlert sequence (reminder, late, missed).
  const CHECKED_IN_ON_TIME=4, CHECKED_IN_IN_GRACE=5;
  const checkedIn=r=>r.showingAlert===CHECKED_IN_ON_TIME || r.showingAlert===CHECKED_IN_IN_GRACE;
  const events = [
    { id:'steady', title:'Clear roads', detail:'Normal showing windows and light traffic in the morning.' },
    { id:'snow', title:'Morning flurries', detail:'Snow crossings and shaded pavement stay slick into late morning.' },
    { id:'rain', title:'Afternoon rain', detail:'Rain moves across the Northland after lunch.' },
    { id:'fog', title:'Lake fog', detail:'Visibility drops near Lake Superior in the morning.' },
    { id:'bidding', title:'Another buyer is in', detail:'A competing offer gives sellers more room to hold their price.' },
    { id:'hesitant', title:'Seller asks for more time', detail:'Build in an extra 35 minutes when scheduling a new visit.' },
    { id:'contractor', title:'Contractor calls back', detail:'Same-day estimates shorten inspection follow-up.' },
  ];

  const showingDelays = [
    { title:'Wrong driveway', minutes:8, trust:-2,
      line:'A second open-house sign pointed your buyer to the house next door. Your client is waiting there for directions.' },
    { title:'Calendar mix-up', minutes:6, trust:-1,
      line:'Your client got a reminder with the wrong start time. They are waiting for you to confirm access.' },
    { title:'Lockbox code changed', minutes:12, trust:-2,
      line:'The code on file no longer opens the lockbox. The listing office has the updated code.' },
    { title:'Two showings overlap', minutes:15, trust:-2,
      line:'Another agent is still finishing their walkthrough. Your client is at the door. Split Pine’s agent is still inside.' },
  ];

  function makeDay(index,seed) {
    let hash = (seed^Math.imul(index,0x9e3779b9)) >>> 0;
    hash = Math.imul(hash^(hash>>>16),0x7feb352d) >>> 0;
    const random=(hash^(hash>>>15))>>>0;
    const event = index===0 ? 0 : index===1 ? 1+random%(events.length-1) : random%events.length;
    return { index,event,files:0,showings:0,missed:0,delegated:0,offers:0,inspections:0,titles:0,closings:0,lost:0,
      miles:0,trust:0,roadNotes:0,showingDelays:0 };
  }

  const eventForDay=report=>events[report?.event]||events[0];

  function worked(day) {
    return Boolean(day.net || day.files || day.showings || day.missed || day.delegated || day.offers || day.inspections ||
      day.titles || day.closings || day.lost || day.miles>.01 || day.trust || day.roadNotes || day.showingDelays || day.rivals);
  }

  function openingEntry() {
    return { label:'Pemberton office expense float',amount:OPENING_FLOAT,day:OPENING_MINUTE,kind:'opening' };
  }

  const files = [
    {
      id: 'ramble', contact: 'Emily · buyer referral', staff: 'emily', advisor: 'jordan',
      client: 'Mara Chen', photo: 0, beds: '3 beds · 1 bath · 1,250 sq ft',
      list: 249000, low: 239000, high: 253000, limit: 251000, reserve: 245000, repair: 2100, fee: .024,
      intake: 'Mara wants a starter home within a short drive of work. She asked about the basement and wants an inspection even if the seller gets another offer.',
      notes: [
        ['living', 'Living room & front windows', 'The front window opens freely. The lower sash has light staining from condensation.',
          false,'Light condensation on a working sash is a routine condition.'],
        ['kitchen', 'Kitchen & plumbing', 'The cabinets are dry below the sink. The water heater date is in the seller’s disclosure.',
          false,'Dry cabinets and a documented heater age call for a routine note.'],
        ['rear', 'Basement entry & grading', 'At the basement stairwell, there’s a water mark under the rear window. The outside grade runs toward that wall.',
          true,'The water mark and grade point to possible water intrusion.'],
      ],
      report: 'The inspector found a disconnected downspout and soil sloped toward the foundation. The buyer wants a written drainage plan.',
      guidance: 'Recent closes cluster near $246,000. Keep the inspection contingency and leave room to negotiate the drainage separately.',
    },
    {
      id: 'cabin', contact: 'Kaila · acreage inquiry', staff: 'kaila', advisor: 'bridger',
      client: 'Nora and Ben Ortiz', photo: 1, beds: '2 beds · 1 bath · 0.8 acres',
      list: 399000, low: 368000, high: 397000, limit: 398000, reserve: 386500, repair: 4800, fee: .021,
      intake: 'Nora and Ben want year-round access without committing to a full renovation. They need a clear answer on the shared lane, private well, and septic system.',
      notes: [
        ['living', 'Porch & access', 'The gravel lane serves two lots. The seller provided a recorded maintenance agreement.'],
        ['kitchen', 'Well & water supply', 'The pressure tank is labeled. The last water test in the disclosure is two years old.', true],
        ['rear', 'Septic & shore setback', 'The seller’s sketch locates the drain field uphill, away from the shoreline.'],
      ],
      report: 'The well sample came back clear. A contractor found that the septic connection needs a new section before winter.',
      guidance: 'The easement and septic details matter more than another photo of the lake. Price it from the year-round comps.',
    },
    {
      id: 'range', contact: 'Tania · local buyer', staff: 'tania', advisor: 'matt',
      client: 'Rowan Fields', photo: 3, beds: '3 beds · 1 bath · 1,460 sq ft',
      list: 169500, low: 151000, high: 172000, limit: 165000, reserve: 159000, repair: 3100, fee: .025,
      intake: 'Rowan can do cosmetic work and has a firm financing ceiling. They need to know what to plan for before they commit to a fixer.',
      notes: [
        ['living', 'Plaster & old windows', 'One window sash sticks. The plaster cracks above it are narrow, with no visible movement at the frame.'],
        ['kitchen', 'Outlets & service', 'The seller’s disclosure identifies an older panel and a few ungrounded outlets.', true],
        ['rear', 'Back room & floor', 'A section of finish flooring is soft near the rear threshold.', true],
        ['roof', 'Roof & flashing', 'From the front walk, you can see missing shingles and a lifted edge on the chimney flashing.', true],
      ],
      report: 'The electrical service needs work. The electrician supplied a quote and flagged a few ungrounded outlets.',
      guidance: 'Give the buyer separate numbers for work they can do and work they need to hire out. Their financing ceiling is firm.',
    },
    {
      id: 'hoyt', side:'seller', contact: 'Stephanie · seller referral', staff: 'stephanie', advisor: 'tania',
      client: 'Avery Lund', photo: 4, beds: '2 beds · 1 bath · 1,190 sq ft',
      list: 179500, low: 170000, high: 181000, limit: 181000, reserve: 176500, repair: 1250, fee: .023,
      intake: 'Avery is relocating and wants you to list the house. Review the furnace records and the rear door before setting a price. Avery needs at least $176,500 before fees and expenses.',
      notes: [
        ['living', 'Daylight & layout', 'Two front windows light the main room. The second bedroom opens off the hall.'],
        ['kitchen', 'Heating controls', 'The thermostat responds. The seller included a furnace service sticker and the last two winter bills.'],
        ['rear', 'Weather sealing', 'Cold air is visible on the inspector’s thermal photo of the back door frame.', true],
      ],
      report: 'The furnace passed. A damaged exterior door and weather seal are the open items.',
      guidance: 'The renovated comps go higher than this house. Price it to bring buyers through and include the furnace service record in the disclosure packet.',
    },
    {
      id: 'duluth', contact: 'Adam · hillside inquiry', staff: 'adam', advisor: 'bekkah',
      client: 'Lena and Sam Patel', photo: 2, beds: '3 beds · 2 baths · 1,740 sq ft',
      list: 349900, low: 334000, high: 355000, limit: 352000, reserve: 341500, repair: 3600, fee: .0225,
      intake: 'Lena and Sam like the hillside and the view. Their lender wants the retaining wall checked, and the buyers want to know who can actually use the driveway.',
      notes: [
        ['living', 'View & window condition', 'The view opens downhill. A fogged pane in the side window looks like a failed seal.'],
        ['kitchen', 'Mechanical disclosure', 'The boiler was serviced last fall. The seller disclosed no changes to the boiler since purchase.'],
        ['rear', 'Retaining wall & driveway', 'The wall leans slightly at one corner. The parcel sketch shows the driveway crossing the property line.', true],
      ],
      report: 'A mason priced a small retaining wall repair. Title found a recorded shared-drive easement that needs to be delivered to the buyer.',
      guidance: 'Review the recorded driveway easement and keep the retaining wall in the inspection scope.',
    },
  ];

  const visitors = {
    ramble: { id:'mara',outfit:'trench',name:'Mara Chen',title:'Buyer',hair:'#24262b',shirt:'#46676d',skin:'#cc9a77',style:'bob',
      greeting:'Hi, I’m Mara. Can we take a look at the basement before we talk numbers?',
      reactions:{ living:'I can see the condensation on the sash. Let’s ask how often that happens.',
        kitchen:'That cabinet looks dry. I’d still like to see the water heater’s service date.',
        rear:'Good catch on that water mark. Let’s have the inspector trace where the water is coming from.' } },
    cabin: { id:'nora',outfit:'cardigan',name:'Nora Ortiz',title:'Buyer',hair:'#3e2c26',shirt:'#77634b',skin:'#b97d5c',style:'long',
      greeting:'Ben asked me to check the well and septic before we make a decision.' },
    range: { id:'rowan',outfit:'workshirt',name:'Rowan Fields',title:'Buyer',hair:'#6d493d',shirt:'#406064',skin:'#d3a783',style:'short',
      greeting:'I can handle paint and flooring. Tell me if you see anything that needs a specialist.' },
    hoyt: { id:'avery',outfit:'vest',name:'Avery Lund',title:'Seller',hair:'#806b55',shirt:'#827568',skin:'#ca9476',style:'short',
      greeting:'I pulled the furnace records. Let’s make sure we have the right details for the listing.' },
    duluth: { id:'lena',outfit:'skirt-suit',name:'Lena Patel',title:'Buyer',hair:'#29292e',shirt:'#8e654d',skin:'#a66c50',style:'long',
      greeting:'Sam and I are both curious about the retaining wall and who gets to use the driveway.' },
    inspector: { id:'inspector',outfit:'workshirt',name:'Riley Morgan',title:'Inspector',hair:'#685644',shirt:'#827444',style:'shortbeard',
      greeting:'Come take a look. I’ll point out what I found, then we can review the estimate.' },
  };

  const status = {
    upcoming:'Upcoming listing', lead: 'New inquiry', schedule: 'Book showing', booked: 'Showing booked', tour: 'Walkthrough',
    offer: 'Write offer', market: 'Listed', counter: 'Negotiation', inspection: 'Inspection', title: 'Title & lender',
    sign: 'Ready to close', closed: 'Closed', lost: 'File closed without sale',
  };

  const clockFormat = new Intl.DateTimeFormat('en-US', { hour:'numeric',minute:'2-digit',timeZone:'UTC' });
  const weekdayFormat = new Intl.DateTimeFormat('en-US', { weekday:'short',timeZone:'UTC' });
  const usd = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', maximumFractionDigits:0 });
  const money = (value) => usd.format(value);
  const time = (minute, date = false) => {
    if (!Number.isFinite(minute)) return '';
    const local = new Date(Date.UTC(2026,10,23,0,Math.floor(minute)));
    const clock = clockFormat.format(local);
    if (!date) return clock;
    const weekday = weekdayFormat.format(local);
    return weekday + ' · ' + clock;
  };

  for(const home of ND.marketHomes){
    const source=files.find(f=>f.id===home.baseId);
    files.push({...structuredClone(source),id:home.id,marketSlot:true,baseId:home.baseId,oneLevel:home.oneLevel,internet:home.internet,workspace:home.workspace,category:home.category,list:Math.round(source.list*home.priceScale/500)*500});
    visitors[home.id]={...structuredClone(visitors[home.baseId]),id:home.id+'-client'};
  }
  const baseFiles = structuredClone(files);
  ND.splitPine=[
    {id:'split-alex',name:'Alex Reed',short:'Alex',title:'Split Pine managing broker',hair:'#624439',shirt:'#53655c',skin:'#bb8f71',outfit:'workshirt',style:'short',line:'A paper map still works when we lose signal up the Range.'},
    {id:'split-june',name:'June Pike',short:'June',title:'Split Pine agent',hair:'#292623',shirt:'#a14a41',skin:'#a57b65',outfit:'blazer',style:'bob',line:'I keep two sets of comps. Summer cabins and year-round houses draw different buyers.'},
    {id:'split-lee',name:'Lee Finch',short:'Lee',title:'Split Pine agent',hair:'#817162',shirt:'#5b7090',skin:'#deb393',outfit:'vest',style:'short',line:'I like to see the inspection calendar before we book the showing.'}
  ];
  const propertyDefects={
    ramble:{rear:['Downspout discharge','The downspout ends in a hollow against the foundation.'],living:['Window well','A window well tilts inward and holds standing water.']},
    cabin:{rear:['Dock footings','One shore-side dock footing has heaved above the others.'],kitchen:['Well pressure','The well pump short-cycles when the tap opens.']},
    range:{rear:['Back-room joists','A soft patch follows an old plumbing cut across a floor joist.'],roof:['Chimney apron','The metal apron is loose where the chimney meets the shingles.']},
    hoyt:{living:['Air return','The furnace return is blocked behind a built-in bookcase.'],rear:['Rear threshold','The lower door jamb is soft where snowmelt collects.']},
    duluth:{rear:['Retaining wall','A retaining block has shifted toward the side steps.'],living:['Hillside window','A diagonal crack runs from the uphill window toward the sill.']}
  };
  const baseVisitors = structuredClone(visitors);
  const DEAL_PEOPLE = {
    first:['Jess','Marcus','Dana','Kyle','Priya','Tom','Hannah','Luis','Grace','Owen','Bri','Cole','Nina','Derek','Sofia',
      'Wes','Tara','Gabe','Ellie','Reid','Maya','Jonah','Ruth','Andre'],
    last:['Halvorsen','Lindqvist','Okafor','Brennan','Moreau','Nyberg','Castillo','Dahl','Fischer','Ramos','Larsen','Quinn',
      'Kowalski','Sandberg','Whitfield','Aune','Moreno','Kask','Berg','Tollefson','Nguyen','Ostby'],
    hair:['#24262b','#3e2c26','#6d493d','#806b55','#29292e','#a07a4e','#4a3a2e','#b8a079'],
    shirt:['#46676d','#77634b','#406064','#827568','#8e654d','#5d6e4a','#6c5a7a','#7a4a44','#4d5f7a'],
    skin:['#cc9a77','#b97d5c','#d3a783','#ca9476','#a66c50','#e0b694','#8d5a3f'],
    style:['bob','long','short'],
  };
  const NOTE_POOL = {
    living: [
      ['Front windows & trim','Two sashes stick and the paint on the sills is checking.',false,'Sticky sashes and worn paint are routine upkeep.'],
      ['Ceiling stain','There’s a brown ring on the living room ceiling right below the upstairs bathroom.',true,
        'A stain under a bathroom can point to an active leak.',
        'The inspector traced the ceiling stain to a failed seal under the upstairs toilet. A plumber quoted the repair and a drywall patch.'],
      ['Floors & layout','The hardwood is worn near the entry but feels solid underfoot.',false,'Surface wear on solid flooring is cosmetic.'],
      ['Fireplace & damper','The firebox mortar is cracked and the damper won’t close all the way.',true,
        'Cracked firebox mortar is a fire safety item for a chimney sweep.',
        'A chimney sweep found cracked firebox mortar and a damaged damper. The fireplace needs repair before anyone uses it.'],
      ['Smoke detectors','Two smoke detectors chirp for new batteries and the hallway unit is missing.',false,
        'Detectors are a cheap, routine fix before closing.'],
      ['Wall crack','A diagonal crack runs from the corner of the front window toward the floor.',true,
        'A diagonal crack at a window corner can mean the house is settling.',
        'A structural engineer measured minor settling at the front wall and recommended a gutter extension and monitoring.'],
    ],
    kitchen: [
      ['Kitchen & sink','The cabinet under the sink is dry and the faucet runs clean.',false,'A dry sink base is a routine note.'],
      ['Sink cabinet','The cabinet floor under the sink is swollen and soft, with a water ring around the drain.',true,
        'A soft cabinet floor means a slow leak that needs a plumber.',
        'The plumber found a leaking drain trap and some subfloor damage under the kitchen sink.'],
      ['Water heater','The water heater label says it is twelve years old, and there’s rust at the base.',true,
        'An aging, rusting water heater is near the end of its life.',
        'The inspector confirmed the water heater is past its expected life and recommended replacing it.'],
      ['Appliances','The range and fridge are older but they work. The seller is leaving both.',false,
        'Working older appliances are a routine note.'],
      ['Electrical panel','The panel in the utility corner has a double-tapped breaker and a scorched label.',true,
        'Double taps and scorch marks are an electrician item.',
        'The electrician found a double-tapped breaker and a loose neutral. The panel needs a service call before closing.'],
      ['Furnace & filter','The furnace filter is dusty but the unit runs quietly. The service sticker is from last year.',false,
        'A recent service sticker makes this a routine note.'],
    ],
    rear: [
      ['Back door & deck','The back door sticks a little and two deck boards are weathered.',false,
        'Weathered boards and a sticky door are routine upkeep.'],
      ['Basement wall','There’s a white chalky line on the basement wall about a foot off the floor.',true,
        'A mineral line on a foundation wall points to past water.',
        'The inspector found grading that slopes toward the foundation and a short downspout. The buyer wants a drainage fix.'],
      ['Back steps','The concrete back steps have pulled about an inch away from the house.',true,
        'Steps separating from the house can mean soil movement.',
        'A contractor priced new footings for the back steps and recommended regrading.'],
      ['Back yard','The yard is level and the shed is in fair shape.',false,'A level yard and a fair shed are routine notes.'],
      ['Rear window','The window by the back door has a fogged pane from a failed seal.',false,
        'A failed window seal is a routine cosmetic note.'],
      ['Sump pit','The sump pump runs nonstop and the pit is nearly full.',true,
        'A pump that never stops can mean high groundwater or a failed check valve.',
        'The plumber found a failed check valve and high groundwater. The buyer wants a backup pump added.'],
    ],
    roof: [
      ['Roof & gutters','From the front walk, the shingles look even and the gutters are clear.',false,
        'Even shingles and clear gutters are routine notes.'],
      ['Roof & flashing','From the front walk, you can see curled shingles and lifted flashing at the chimney.',true,
        'Curled shingles and lifted flashing can let water in.',
        'A roofer found worn shingles and failed chimney flashing and quoted a partial reroof.'],
      ['Ice dam marks','There are water stains on the fascia boards below the eaves.',true,
        'Fascia stains point to ice dams from thin attic insulation.',
        'The inspector found thin attic insulation and ice dam damage along the eaves.'],
    ],
  };
  const DEAL_REASONS = {
    buyer:['{be} starting a new job at the hospital in town','{be} moving up from an apartment','{want} to be closer to family',
      '{be} downsizing now that the kids are grown','{want} a place close to the lakes','{be} moving back home after a few years away'],
    seller:['{be} relocating for work','{be} moving into a bigger place across town','{be} heading south for retirement',
      '{be} settling a family estate','{be} buying a lake place up north'],
  };
  const DEAL_GREETINGS = {
    buyer:['Thanks for meeting me. I want to know what an inspector would find before we write anything.',
      'I like the street. Walk me through anything that would worry you.',
      'I can handle paint. Tell me if something needs a pro.',
      'I drove by twice this week. Let’s see what it looks like inside.'],
    seller:['I pulled every record I could find. Let’s figure out what this place is worth.',
      'Be honest with me about what buyers are going to notice.',
      'I want this priced right the first time. Show me what you see.'],
  };

  const careerRanks=[
    {title:'Rookie',closings:0,volume:0,unlock:'Grand Rapids main office'},
    {title:'Associate',closings:1,volume:150000,unlock:'Regional referral board and the Nashwauk partner desk',town:'Nashwauk'},
    {title:'Senior Agent',closings:3,volume:500000,unlock:'Premium referral book · $650,000–$850,000 leads in Coleraine and Duluth'},
    {title:'Lead Agent',closings:5,volume:1250000,unlock:'Lead a showing team · Sam covers a second appointment, accept files by phone and use the Tower desk',town:'Tower'},
    {title:'Broker',closings:8,volume:2000000,unlock:'Broker office and mobile closing desk · clear title, handle settlement and assign files'},
  ];

  function makeDeal(id, gen, seed, premium=false) {
    const base = baseFiles.find((file) => file.id === id);
    const host = baseVisitors[id];
    let state = (seed ^ Math.imul(gen+7,0x9e3779b9) ^ Math.imul(id.charCodeAt(0)*131+id.length,0x85ebca6b))|0;
    const roll = () => {
      state = state+0x6d2b79f5|0;
      let t = Math.imul(state^state>>>15,1|state);
      t = t+Math.imul(t^t>>>7,61|t)^t;
      return ((t^t>>>14)>>>0)/4294967296;
    };
    const pick = (list) => list[Math.floor(roll()*list.length)];
    const range = (a,b) => a+(b-a)*roll();
    const step = (value,size=500) => Math.round(value/size)*size;
    const sellerRoll=roll(),seller=id==='virginia-birch'?true:id==='quarry-row' || ND.buyerBriefs[id]?false:base.category==='Foreclosure'?false:sellerRoll<.32;
    const list = ND.buyerBriefs[id]?.title==='Starter-home couple'?step(range(165000,197000)):premium ? step(range(650000,850000)) : step(base.list*(ND.marketArea?.[id]?1+(ND.marketArea[id].walk+ND.marketArea[id].access-6)*.005:1)*(base.category==='Foreclosure'?.72:1)*(1+.035*Math.min(gen,8))*range(.92,1.1));
    const low = step(list*range(.925,.96));
    const high = step(list*range(1.012,1.035));
    const reserve = step(list*(seller?range(.965,.982):range(.955,.985)),250);
    const limit = seller ? step(list*range(1.004,1.015),250) : Math.max(reserve+2500,step(list*range(.975,1.02),250));
    const last = pick(DEAL_PEOPLE.last);
    const first = pick(DEAL_PEOPLE.first);
    let partner = pick(DEAL_PEOPLE.first);
    if (partner===first) partner = DEAL_PEOPLE.first[(DEAL_PEOPLE.first.indexOf(first)+5)%DEAL_PEOPLE.first.length];
    const couple = roll()<.3;
    const client = couple ? first+' and '+partner+' '+last : first+' '+last;
    const words = (text) => text.replace('{be}',couple?'are':'is').replace('{want}',couple?'want':'wants');
    const reason = words(pick(DEAL_REASONS[seller?'seller':'buyer']));
    const notes = ['living','kitchen','rear'].map((loc) => [loc,...pick(NOTE_POOL[loc])]);
    if (!notes.some((note) => note[3])) {
      const index = Math.floor(roll()*3);
      const loc = notes[index][0];
      notes[index] = [loc,...pick(NOTE_POOL[loc].filter((note) => note[2]))];
    }
    if (roll()<.4) notes.push(['roof',...pick(NOTE_POOL.roof)]);
    const findings = notes.filter((note) => note[3] && note[5]).map((note) => note[5]);
    const mid = step((low+high)/2);
    const file = {
      ...structuredClone(base),
      contact: base.contact.split(' · ')[0]+' · '+(seller ? pick(['seller referral','past client referral']) :
        pick(['buyer referral','open house lead','website inquiry','past client referral'])),
      client, list, low, high, limit:ND.buyerBriefs[id]?.title==='Starter-home couple'?Math.min(limit,199999):ND.buyerBriefs[id]?.title==='Single parent'?Math.min(limit,reserve+1750):limit, reserve,
      repair: step(list*range(.007,.018),50),
      fee: pick([.021,.0225,.023,.024,.025]),
      intake: seller ?
        client+' '+reason+' and '+(couple?'want':'wants')+' you to list the house. They need at least '+money(reserve)+' before fees and expenses.' :
        client+' '+reason+'. Their lender approved them up to '+money(limit)+', and they want to keep the inspection contingency.',
      notes: notes.map((note) => note.slice(0,5)),
      report: findings.slice(0,2).join(' ') || 'The inspection came back clean apart from routine maintenance.',
      guidance: seller ?
        'Comparable sales run '+money(low)+' to '+money(high)+'. Price it inside that range and let the buyer come to you.' :
        'Recent closes cluster near '+money(mid)+'. Keep the inspection contingency, and don’t show the seller your client’s full approval.',
      gen,
    };
    if(!seller && base.marketSlot)file.loan=ND.buyerBriefs[id]?.loan||['Cash','Conventional','FHA','VA'][(id.length+gen)%4];
    if(ND.buyerBriefs[id]?.title==='Snowbird'){
      const factor=[1.02,.98,1.04,.97][(gen-1)%4];
      for(const key of ['list','low','high','limit','reserve'])file[key]=step(file[key]*factor);
      file.seasonFactor=factor;
    }
    if(ND.buyerBriefs[id]){file.brief=ND.buyerBriefs[id];file.intake+=' '+file.brief.detail;}
    if(id==='quarry-row'){
      delete file.side;file.flip=true;file.intake=client+' wants to buy this fixer, renovate it and list it again through North Desk.';
    }
    if(base.category==='Foreclosure')file.intake+=' Bank-owned, sold as-is. The bank requires written estimates for all repairs.';
    if (premium) file.contact+=' · premium referral';
    if (seller && !file.flip) file.side = 'seller';
    else delete file.side;
    const visitor = {
      id: host.id.split('~')[0]+'~'+gen, name: first+' '+last, title: seller ? 'Seller' : 'Buyer',
      hair: pick(DEAL_PEOPLE.hair), shirt: pick(DEAL_PEOPLE.shirt), skin: pick(DEAL_PEOPLE.skin), style: pick(DEAL_PEOPLE.style),
      greeting: pick(DEAL_GREETINGS[seller?'seller':'buyer']),
    };
    return { gen, file, visitor };
  }

  function applyDeal(id, deal) {
    const file = files.find((entry) => entry.id === id);
    const next = structuredClone(deal?.file || baseFiles.find((entry) => entry.id === id));
    for (const key of Object.keys(file)) delete file[key];
    Object.assign(file,next,{ id });
    const visitor = visitors[id];
    const person = structuredClone(deal?.visitor || baseVisitors[id]);
    for (const key of Object.keys(visitor)) delete visitor[key];
    if(!person.outfit){
      // Recreate the wardrobe of generated clients when reopening an existing file.
      const index=DEAL_PEOPLE.first.indexOf(person.name.split(' ')[0]);
      const looks=['cardigan','workshirt','trench','vest','skirt-suit','suit'];
      person.outfit=looks[Math.max(0,index)%looks.length];
    }
    Object.assign(visitor,person);
  }

  function fresh(agent) {
    return {
      version:1, agent, minute:OPENING_MINUTE, cash:OPENING_FLOAT, tank:88, mileage:0, active:'ramble', ledger:[openingEntry()],
      files:Object.fromEntries(files.map((f) => [f.id, { stage:f.marketSlot?'upcoming':'lead', notes:[], attempt:0, reviewed:false, trust:50 }])),
    };
  }

  function validSave(saved) {
      const v = saved?.career;
      if (!ND.agents[v?.agent] || v.version !== 1 || !Number.isFinite(v.minute) ||
        !Number.isFinite(v.cash) || !Number.isFinite(v.tank) || !Number.isFinite(v.mileage) ||
        !files.some((f) => f.id === v.active) || !Array.isArray(v.ledger) ||
        !v.files || !files.every(file => (file.marketSlot && !v.files[file.id]) || (status[v.files[file.id]?.stage] && Array.isArray(v.files[file.id].notes)))) return false;
      return true;
  }

  const autosaveKeys=[SAVE,SAVE+'-previous',SAVE+'-older'];

  function readSnapshot(raw) {
    try {
      const data=JSON.parse(raw);
      return validSave(data)?data:null;
    }catch{return null;}
  }

  function restore(index) {
    try {
      for(const key of index===undefined?autosaveKeys:[autosaveKeys[index]]){
        const saved=readSnapshot(localStorage.getItem(key));
        if(saved)return saved;
      }
    }catch{}
    return null;
  }

  function persist(data) {
    try {
      const raw=JSON.stringify(data),old=localStorage.getItem(SAVE);
      if(old===raw)return true;
      // Write the playable save first. A quota error in the history must not lose progress.
      const removed=[];
      for(let slot=2; ;slot--){
        try{localStorage.setItem(SAVE,raw);break;}
        catch(error){
          if(error.name!=='QuotaExceededError' || slot===0){
            for(const [key,value] of removed)localStorage.setItem(key,value);
            return false;
          }
          const key=autosaveKeys[slot],value=localStorage.getItem(key);
          if(value!==null){removed.push([key,value]);localStorage.removeItem(key);}
        }
      }
      if(readSnapshot(old)){
        const previous=localStorage.getItem(autosaveKeys[1]);
        try{
          if(previous && previous!==old && readSnapshot(previous))localStorage.setItem(autosaveKeys[2],previous);
          localStorage.setItem(autosaveKeys[1],old);
        }catch{}
      }
      return true;
    }catch{return false;}
  }

  class Career {
    constructor(agent, saved, seed) {
      this.state = saved || fresh(agent);
      this.showingAlerts = [];
      this.trustUpdates = [];
      this.recentTrust = new WeakMap();
      const s = this.state;
      if (!Number.isInteger(s.seed)) s.seed = seed ?? Math.floor(Math.random()*4294967296);
      if (!s.ledger.some((line)=>line.kind==='opening')) s.ledger.unshift(openingEntry());
      for (const line of s.ledger) {
        if (line.kind==='office-theft') {
          line.kind='float-adjustment';
          line.label='Expense float adjustment';
        } else if (line.kind==='office-theft-return') {
          line.kind='float-reconciled';
          line.label='Expense float reconciled';
        }
      }
      const index = Math.floor(s.minute/DAY);
      s.day = { ...makeDay(index,s.seed),...(s.day?.index===index?s.day:null) };
      s.recaps ||= [];
      const arcade = s.arcade;
      s.arcade = {
        collected:Array.isArray(arcade?.collected) ? arcade.collected : [],
        coffee:ND.clamp(Number(arcade?.coffee)||0,0,COFFEE_SECONDS),
        star:ND.clamp(Number(arcade?.star)||0,0,STAR_SECONDS),
      };
      this.newLeads = [];
      this.marketOffers = [];
      if (!s.deals || typeof s.deals !== 'object') s.deals = {};
      for (const file of files) {
        const deal = s.deals[file.id];
        if (deal && !(deal.file && deal.visitor)) delete s.deals[file.id];
        applyDeal(file.id,s.deals[file.id]);
      }
      for (const file of files) {
        const record = s.files[file.id] ||= {stage:'upcoming',notes:[],attempt:0,reviewed:false,trust:50};
        if (!Number.isFinite(record.trust)) record.trust=50+Math.min(35,record.notes.length*9);
        if (['closed','lost'].includes(record.stage) && !Number.isFinite(record.nextAt)) record.nextAt=this.nextWorkday;
      }
      const closedNow = files.filter((file) => s.files[file.id].stage==='closed');
      if (!Number.isFinite(s.totalClosed)) s.totalClosed = closedNow.length;
      if (!Number.isFinite(s.volume)) s.volume = closedNow.reduce((sum,file) => sum+(s.files[file.id].price||0),0);
      this.checkShowings(s.minute);
      this.refreshDeals();
    }

    get tired(){
      const last=this.state.ledger.findLast(l=>l.kind==='day-off' || l.kind==='vacation');
      return this.day.index-(last?(last.restThrough??Math.floor(last.day/DAY))+1:0)>=3;
    }

    vacation(){
      if(this.state.cash<1000)return false;
      const state=this.state,returnDay=this.day.index+7;
      state.cash-=1000;state.ledger.push({kind:'vacation',label:'Seven days at the lake',restThrough:returnDay-1,amount:-1000,day:state.minute});
      this.advanceTo(returnDay*DAY+480);this.day.creative=true;
      state.ledger.push({kind:'client-referral',label:'Lake vacation referral',from:'A neighbor at the lake',source:'vacation',amount:0,day:state.minute});return true;
    }

    dayOff(){
      const state=this.state;
      state.ledger.push({kind:'day-off',label:'Rest and recharge',amount:0,day:state.minute});
      this.advanceTo(this.nextWorkday);this.day.creative=true;return true;
    }

    weekendShift(){
      if(this.day.index%7!==5 || this.day.sideShift)return false;
      this.day.sideShift=true;this.state.cash+=100;this.state.ledger.push({kind:'side-shift',label:'Saturday open house shift',amount:100,day:this.state.minute});
      this.advanceTo(this.nextWorkday);return true;
    }

    get slowWeek(){return Math.floor(this.day.index/7)%8===6;}

    refreshDeals() {
      const s = this.state;
      for(const home of ND.marketHomes){
        const existing=s.files[home.id];
        if(existing.stage!=='upcoming' || (home.season && home.season!==ND.marketSeason(this.day.index)) || this.slowWeek || this.day.index<home.week*7 || this.rankIndex<home.minRank)continue;
        const deal=makeDeal(home.id,1,s.seed);if(home.customClient)deal.file.client=home.customClient;
        if(home.season==='winter' && new Date(Date.UTC(2026,10,23+this.day.index)).getUTCMonth()===11 && home.id==='winter-0'){
          const current=new Date(Date.UTC(2026,10,23+this.day.index)),days=24-current.getUTCDate();
          if(days>=0){existing.holidayDue=(this.day.index+days)*DAY+17*60;deal.file.loan=null;deal.file.intake+=' Our family would like the keys before Christmas Eve.';}
        }
        if(home.season){deal.file.season=home.season;deal.file.intake+= ' This '+home.season+' listing is showing now.';}
        s.deals[home.id]=deal;applyDeal(home.id,deal);existing.stage='lead';
        this.newLeads.push(files.find(f=>f.id===home.id));
      }
      for (const file of files) {
        const r = s.files[file.id];
        if(r.mystery && r.stage==='tour' && !r.revealed){r.revealed=true;this.trustUpdates.push(file.client+' is the morning host on Northland radio. They chose a private showing.');}
        const incident=r.incident;
        if(incident?.stage==='waiting' && ((incident.type==='pipe' && r.stage==='tour')||(incident.type==='cold' && r.stage==='sign' && s.minute>=Math.floor(r.closeAt/DAY)*DAY-6*60)||(incident.type==='bid' && r.stage==='offer'))){
          incident.stage='open';incident.at=s.minute;this.trustUpdates.push(file.client+' called about '+({pipe:'a burst pipe',cold:'closing worries',bid:'a competing offer'})[incident.type]+'. Open the Deal tab.');
        }
        if(incident?.stage==='open' && incident.type==='pipe' && s.minute>incident.at+10){
          incident.stage='resolved';incident.choice='timeout';s.cash-=500;s.ledger.push({kind:'water-damage',label:'Uncontained pipe damage · '+file.client,amount:-500,day:s.minute});this.trust(-10,'The ten-minute emergency repair window passed.',r);
        }
        if(r.backupArranged && r.primaryReview && !r.primaryReleased && s.minute>=r.primaryReview){
          r.primaryReleased=true;this.trustUpdates.push('The primary buyer withdrew. '+file.client+' can now submit the backup contract.');
        }
        if(r.homeSaleDue && !r.homeSold && s.minute>r.homeSaleDue && !['lost','closed','lead'].includes(r.stage)){
          r.stage='lost';r.outcome='The buyer could not release the home-sale contingency in time.';r.nextAt=this.nextWorkday;this.day.lost++;this.trust(-2,r.outcome,r);
        }
        if(r.moveDeadline && s.minute>r.moveDeadline && ['schedule','booked','tour','offer','counter','inspection','title','sign'].includes(r.stage)){
          r.stage='lost';r.outcome='The relocation deadline passed.';r.nextAt=this.nextWorkday;this.day.lost++;this.trust(-3,r.outcome,r);
        }
        if(!r.poach && !this.slowWeek && this.day.index%7===3 && ['booked','tour','offer','counter','inspection'].includes(r.stage)){
          r.poach={at:s.minute,status:'open',agent:ND.splitPine[(this.day.index+files.indexOf(file))%3].name};
          this.trustUpdates.push(r.poach.agent+' from Split Pine called '+file.client+'. Open the Deal tab to respond.');
        }
        if(r.disclosure==='summary' && r.complaintAt && s.minute>=r.complaintAt){
          delete r.complaintAt;r.disclosure='complaint';this.trust(-10,'A client complaint followed an incomplete inspection disclosure.',r);
          s.cash-=200;s.ledger.push({kind:'disclosure-complaint',label:file.client+' · incomplete report complaint',amount:-200,day:s.minute});
        }
        if(r.stage==='lost' && r.backup && s.minute>=r.backupAt){
          r.backup=false;
          if(ND.rng(s.seed^file.list^Math.floor(r.backupAt))()<.55){
            r.backupActivated=true;r.returnAt=s.minute;
          }
        }
        if(r.stage==='lost' && Number.isFinite(r.returnAt) && s.minute>=r.returnAt){
          delete r.returnAt;delete r.decisionAt;delete r.competition;
          const last=r.sellerAsk||file.list;
          r.counter=Math.max(file.reserve-500,Math.min(last-250,Math.round((last-1000)/250)*250));
          r.counterCredit=0;r.sellerAsk=r.counter;r.final=true;r.stage='counter';r.returned=true;this.marketOffers.push(file);
          (r.log??=[]).push({by:'seller',amount:r.counter,kind:'returned'});
        }
        if(['offer','counter'].includes(r.stage)){
          if(!Number.isFinite(r.decisionAt))r.decisionAt=(Math.floor(s.minute/DAY)+(this.negotiationDifficulty==='Standard'?2:1))*DAY+17*60;
          if(file.side!=='seller' && (this.event.id==='bidding'||this.negotiationDifficulty==='Cutthroat') && !r.competition){
            r.competition={amount:Math.min(file.limit,Math.round((file.reserve+1000)/250)*250),until:s.minute+120,responded:false};
          }
          if(s.minute>r.decisionAt || (r.competition && !r.competition.responded && s.minute>r.competition.until)){
            r.stage='lost';r.outcome=r.competition && !r.competition.responded && s.minute>r.competition.until?'A competing buyer secured the property before you responded.':'The seller decision deadline passed.';r.nextAt=this.nextWorkday;
            this.day.lost++;this.trust(-4,r.outcome,r);
          }
        }
        if (r.stage==='market' && s.minute>=r.offerAt) {
          r.stage='counter';
          this.marketOffers.push(file);
        }
        if (!['closed','lost'].includes(r.stage) || !Number.isFinite(r.nextAt) || s.minute<r.nextAt) continue;
        if(this.slowWeek || (file.flip && file.side!=='seller' && r.stage==='closed'))continue;
        const gen = (s.deals[file.id]?.gen||0)+1;
        const waiting=s.ledger.find(l=>l.kind==='client-referral' && !l.matched && l.source!==file.id);
        const advertised=this.owns('marketing') && ['cabin','duluth'].includes(file.id);
        s.deals[file.id] = makeDeal(file.id,gen,s.seed,advertised || waiting?.premium);
        if(waiting){
          waiting.matched=file.id;const next=s.deals[file.id].file;
          if(waiting.relative){next.client=waiting.relative;s.deals[file.id].visitor.name=waiting.relative;}
          next.contact=waiting.from+' · past client referral';next.intake=waiting.from+' recommended North Desk. '+next.intake;
        }
        applyDeal(file.id,s.deals[file.id]);
        const campaign=s.ledger.findLast(l=>l.kind==='monthly-bill' && l.item==='ads' && l.month===Math.floor(this.day.index/30));
        const reviews=s.ledger.filter(l=>l.kind==='client-review'),avg=reviews.length?reviews.reduce((n,l)=>n+l.stars,0)/reviews.length:3;
        const quality=ND.clamp(1+Math.floor(-(campaign?.amount||0)/125)+(avg>=4?1:avg<2?-1:0),1,5);
        s.files[file.id] = { stage:'lead', notes:[], attempt:0, reviewed:false, trust:50+(waiting?.intakeTrust||0),quality };
        if(waiting?.intakeTrust)this.trustUpdates.push(file.client+' · +'+waiting.intakeTrust+' starting trust from the reception introduction.');
        this.newLeads.push(file);
      }
    }

    relationship(id){
      const points=this.rapport(id);return points>=8?'Trusted':points>=4?'Friend':points>=1?'Acquaintance':'Stranger';
    }
    rapport(id){return this.state.ledger.filter(l=>l.person===id).reduce((v,l)=>v+(l.rapport||0),0);}
    meetPerson(person){
      if(!person?.id || this.state.ledger.some(l=>l.kind==='met-person' && l.person===person.id))return;
      this.state.ledger.push({kind:'met-person',rapport:1,person:person.id,name:person.name,bio:person.title||'Northland resident',day:this.state.minute,amount:0});
    }

    get chapters(){
      const completed=new Set(this.state.ledger.filter(l=>l.kind==='moving-day').map(l=>l.site));
      return [{title:'The first keys',site:'ramble'},{title:'A place by the water',site:'cabin'},{title:'The old Range house',site:'range'},{title:'A bigger table',site:'luxury'}].map((chapter,i)=>({...chapter,number:i+1,done:completed.has(chapter.site)||(i===3 && this.state.ledger.some(l=>l.kind==='luxury-finale'))}));
    }

    get totalClosed() {
      return this.state.totalClosed || 0;
    }

    get rankIndex() {
      return careerRanks.findLastIndex(rank=>this.totalClosed>=rank.closings && (this.state.volume||0)>=rank.volume);
    }

    get rankProgress(){
      const i=this.rankIndex,current=careerRanks[i],next=careerRanks[i+1];
      if(!next)return 100;
      const count=(this.totalClosed-current.closings)/(next.closings-current.closings);
      const volume=((this.state.volume||0)-current.volume)/(next.volume-current.volume);
      return Math.floor(100*ND.clamp(Math.min(count,volume),0,1));
    }

    advanceQuote(){
      const r=this.record;if(r.advanced || !Number.isFinite(r.price) || !['inspection','title','sign'].includes(r.stage))return null;
      const amount=Math.floor(this.payout().spendable*.4);
      return amount>0?{amount,fee:Math.ceil(amount*.1)}:null;
    }

    thankReferrer(line){
      if(!this.state.ledger.includes(line) || line.kind!=='client-referral' || !files.some(f=>f.id===line.source) || line.thanked || this.state.cash<200)return false;
      line.thanked=true;this.state.cash-=200;
      if(ND.rng(this.state.seed^Math.floor(line.day)^this.state.ledger.indexOf(line))()<.4){
        this.state.ledger.push({kind:'client-referral',source:'repeat',from:line.from,label:'Second introduction from '+line.from,amount:0,day:this.state.minute});
        this.trustUpdates.push(line.from+' sent a second introduction after your thank-you.');
      }
      this.state.ledger.push({kind:'referral-fee',label:'Referral thank-you · '+line.from,amount:-200,day:this.state.minute});return true;
    }

    drawAdvance(){
      const q=this.advanceQuote();if(!q)return false;
      this.record.advanced=true;this.state.cash+=q.amount;
      this.state.ledger.push({kind:'commission-advance',label:'Advance · '+this.file.client,amount:q.amount,fee:q.fee,remaining:q.amount+q.fee,day:this.state.minute});return true;
    }

    pendingPayouts(){
      return files.flatMap(file=>{
        const r=this.state.files[file.id];
        if(!Number.isFinite(r.price)||!['inspection','title','sign'].includes(r.stage))return [];
        const p=this.payout(r.price,r.trust,file,r);
        return [{client:file.client,amount:p.spendable,date:r.closeAt}];
      });
    }

    donateAtGala(){
      const day=this.day.index,month=Math.floor(day/30);
      if(day%30!==5 || this.state.cash<500 || this.state.ledger.some(l=>l.kind==='gala-gift' && l.month===month))return false;
      this.state.cash-=500;this.state.ledger.push({kind:'gala-gift',label:'Northland community gala donation',month,amount:-500,day:this.state.minute});return true;
    }

    get reputation(){
      const deals=this.state.ledger.filter(l=>l.kind==='moving-day');
      const average=deals.length?deals.reduce((n,l)=>n+l.trust,0)/deals.length:50;
      const referrals=this.state.ledger.filter(l=>l.kind==='client-referral').length;
      const year=Math.floor(this.day.index/360);
      const disputes=this.state.ledger.filter(l=>l.kind==='disputed-review').reduce((n,l)=>n+(l.response==='report'?2:l.response==='ignore'?-2:0),0);
      const holiday=this.state.ledger.some(l=>l.kind==='holiday-mail' && l.year===year-1)?3:0;
      return ND.clamp(Math.round(this.state.ledger.reduce((n,l)=>n+(l.standing||0),0)+disputes+holiday+average*.8+10+Math.min(10,referrals)+this.anniversaryScore+Math.min(12,this.state.ledger.filter(l=>l.kind==='gala-gift').length*3)),0,100);
    }

    get anniversaryScore(){
      return this.state.ledger.filter(l=>l.kind==='moving-day' && this.state.minute>=l.day+365*DAY).reduce((n,l)=>n+(l.trust>=75?3:-3),0);
    }

    get followers() {
      return this.state.ledger.reduce((sum,line)=>sum+(Number(line.followers)||0),0);
    }

    get marketingBudget(){return this.state.ledger.findLast(l=>l.kind==='ad-budget')?.budget||0;}

    setMarketingBudget(amount){
      if(!Number.isInteger(amount) || amount<0 || amount>500 || amount===this.marketingBudget)return false;
      this.state.ledger.push({kind:'ad-budget',label:'Monthly marketing budget · '+money(amount),budget:amount,amount:0,day:this.state.minute});return true;
    }

    socialCampaign(){
      if(this.state.cash<100)return false;
      this.state.cash-=100;
      this.state.ledger.push({kind:'campaign',label:'Local social campaign · five new followers',followers:5,amount:-100,day:this.state.minute});
      this.state.ledger.push({kind:'client-referral',label:'Social inquiry · awaiting a matching listing',from:'North Desk social campaign',source:'social',amount:0,day:this.state.minute});
      return true;
    }

    useShowcase(){
      const event=this.state.ledger.find(l=>l.kind==='big-listing' && l.result==='won' && !l.claimed);
      if(!event || this.record.stage!=='lead')return false;
      const id=this.file.id,gen=(this.state.deals[id]?.gen||0)+1,deal=makeDeal(id,gen,this.state.seed,true);
      event.claimed=true;this.state.deals[id]=deal;applyDeal(id,deal);this.record.showcase=event.round||1;return true;
    }

    jointListing(){
      const r=this.record,f=this.file;
      if(r.stage!=='lead' || !this.state.ledger.some(l=>l.kind==='rival-apology' && l.friendly))return false;
      const gen=(this.state.deals[f.id]?.gen||0)+1,deal=makeDeal(f.id,gen,this.state.seed,true);
      deal.file.contact='North Desk and Split Pine · joint listing';deal.file.intake+=' Alex Reed is sharing the client work and commission on this file.';
      this.state.deals[f.id]=deal;applyDeal(f.id,deal);r.joint=true;return true;
    }

    requestLakefront(){
      const f=this.file,r=this.record;
      if(!this.owns('boat') || f.id!=='cabin' || r.stage!=='lead' || r.lakefront)return false;
      const gen=(this.state.deals.cabin?.gen||0)+1,deal=makeDeal('cabin',gen,this.state.seed);
      deal.file.contact='Boat-access lakefront referral';
      deal.file.intake+=' The buyer needs dock access and wants the boat lift checked during the viewing.';
      deal.file.notes=deal.file.notes.map(note=>note[0]!=='rear'?note:['rear','Dock and boat lift','The lift cable is frayed at the waterline. Record the condition and arrange a marine contractor inspection.',true]);
      this.state.deals.cabin=deal;applyDeal('cabin',deal);r.lakefront=true;return true;
    }

    requestRural(){
      const f=this.file,r=this.record;
      if(!this.owns('truck') || f.id!=='cabin' || r.stage!=='lead' || r.rural)return false;
      const gen=(this.state.deals[f.id]?.gen||0)+1,deal=makeDeal(f.id,gen,this.state.seed);
      deal.file.contact='Range pickup · rough-driveway referral';
      deal.file.intake+=' The long, rutted gravel access needs a field visit with the truck.';
      this.state.deals[f.id]=deal;applyDeal(f.id,deal);r.rural=true;return true;
    }

    get canRequestPremium() {
      return (this.rankIndex>=2 || this.owns('marketing') || this.followers>=25 || this.anniversaryScore>=6) && ['cabin','duluth'].includes(this.file.id) &&
        this.record.stage==='lead' && !this.file.contact.endsWith(' · premium referral');
    }

    requestPremium() {
      if (!this.canRequestPremium) return false;
      const id=this.file.id,gen=(this.state.deals[id]?.gen||0)+1;
      const deal=makeDeal(id,gen,this.state.seed,true);
      this.state.deals[id]=deal;
      applyDeal(id,deal);
      this.state.files[id]={stage:'lead',notes:[],attempt:0,reviewed:false,trust:50};
      return true;
    }

    get file() {
      return files.find((file) => file.id === this.state.active);
    }

    get record() {
      return this.state.files[this.state.active];
    }

    get perk() {
      return ND.agents[this.state.agent].perk;
    }

    get day() {
      return this.state.day;
    }

    get nextWorkday() {
      return (this.day.index+1)*DAY+8*60;
    }

    get lastWorkingRecap() {
      return this.state.recaps.findLast(worked) || this.state.recaps.at(-1);
    }

    get bridgerVisit() {
      const cabin = this.state.files.cabin;
      const meeting = cabin.stage==='inspection' ? cabin.inspectAt :
        ['booked','tour'].includes(cabin.stage) ? cabin.showAt : null;
      const minute = this.state.minute;
      const atCabin = Number.isFinite(meeting) && minute>=meeting && minute<meeting+75;
      const scheduled = atCabin ? meeting : this.day.index*DAY+8*60;
      const arrival = scheduled+BRIDGER_DELAY;
      return { site:atCabin?'cabin':'office',scheduled,arrival,late:minute<arrival };
    }

    get event() {
      return events[this.day.event] || events[0];
    }

    get fleet(){
      return [{id:'suv',name:'North Desk SUV',price:0,rate:1},
        {id:'new-suv',name:'Northland hybrid SUV',price:15000,rate:.80},
        {id:'sedan',name:'Touring sedan',price:8000,rate:.50},
        {id:'truck',name:'Range pickup',price:12000,rate:1.18}];
    }

    get officeShop(){
      return [
        ['espresso','Office coffee machine',325,'Coffee for each showing. The client arrives comfortable and gains 1 trust.'],
        ['gallery','SOLD gallery',450,'Mount an oak photo display.'],
        ['outdoor-sign','Roadside office sign',800,'A second sign faces traffic and brings one walk-in referral each Monday.'],
        ['meeting-room','Conference space',1800,'Hold a weekly team meeting for 15 minutes and earn a $50 office bonus.'],
        ['shelf','Client bookshelf',190,'Bound volumes for the waiting area.'],
        ['desk-lamp','Brass reading lamp',95,'Warm light at the client desk.'],
        ['fern','Indoor fern',65,'A broad-leaf fern in a ceramic pot.'],
        ['wall-clock','Wall clock',135,'A brass clock above the workroom.'],
        ['runner','Woven entry rug',85,'A patterned runner at the entrance.']
      ].map(([id,name,price,detail])=>({id,name,price,detail}));
    }

    get shop() {
      const gallery=this.owns('gallery')?[{id:'gallery-2',name:'Gallery expansion',price:600,detail:'Expand the photo wall from 12 to 21 frames.'}]:[];
      const home=[{id:'starter-home',name:'Starter home down payment',price:4500,detail:'Move into a Grand Rapids home. Mortgage is $650 every 30-day game month.'},...(this.owns('starter-home')?[{id:'home-furniture',name:'Starter home furnishings',price:800,detail:'Add a sofa, a rug and a reading table at home.'}]:[])];
      const clothing=[{id:'style-suit',name:'Sharp suit',price:240,detail:'A tailored charcoal suit. Wear it to your next showing for +1 trust.'},{id:'style-blazer',name:'Lake blazer',price:165,detail:'A navy blazer with bright lapels.'},{id:'style-jacket',name:'Branded jacket',price:115,detail:'North Desk green work jacket.'}];
      const cabin=[{id:'boat',name:'Lake showing boat',price:5000,detail:'Unlock boat-access lakefront referrals in the White Spruce cabin file with a 20% commission premium.'},{id:'lake-retreat',name:'Private lake cabin',price:25000,detail:'Your own cabin retreat with its own furnishing collection.'}];
      if(this.owns('lake-retreat'))cabin.push({id:'retreat-quilt',name:'Lake cabin star quilt',price:140,detail:'Hang a hand-pieced star quilt above the bench.'},{id:'retreat-paddles',name:'Crossed ash paddles',price:190,detail:'Mount a pair of lake paddles on the cabin wall.'},{id:'retreat-lamp',name:'Amber reading lamp',price:90,detail:'Light the window bench in the evening.'});
      return [...this.officeShop,...gallery,...clothing,...home,...cabin,{id:'office-desk',name:'Oak client desk',price:700,detail:'An oak workstation. Each 20 positive trust points accrues one extra point.'},{id:'tires',name:'Touring tires',price:650,detail:'Use 15% less fuel on every drive.'},
        ...this.fleet.filter(v=>v.price && (v.id!=='sedan' || this.totalClosed>=10)).map(v=>({...v,detail:'Base fuel cost $'+(.36*.48*v.rate).toFixed(2)+' per mile.'})),
        {id:'tank',name:'Extended-range tank',price:850,detail:'A 25% larger fuel tank extends your range.'},
        {id:'rack',name:'Cargo roof rack',price:325,detail:'A steel cargo basket above the SUV.'},
        {id:'paint',name:'Lake blue paint',price:240,detail:'Refinish the SUV in deep lake blue.'},
        {id:'fuel-pass',name:'Monthly fuel-delivery pass',price:30,detail:'$30 a month waives the $7 delivery fee. Five deliveries would otherwise cost $35.'},
        {id:'mentor',name:'Retain a negotiation mentor',price:200,detail:'$200 today and every 30-day billing period. One additional specific price consultation per buyer file.'},
        {id:'showing-assistant',name:'Hire Sam, showing assistant',price:600,detail:'$85 weekly salary. Sam can handle an overlapping showing while you or Liz work another file.'},
        {id:'assistant',name:'Transaction coordinator',price:1100,detail:'$110 weekly salary. Cut inspection paperwork by up to ten minutes.'},
        {id:'marketing',name:'Regional advertising',price:450,detail:'Request premium referrals now and attract $650,000–$850,000 returning leads two days sooner in Coleraine and Duluth.'}];
    }
    owns(id) { return this.state.ledger.some(line=>line.kind==='upgrade' && line.item===id); }
    purchase(id) {
      const item=this.shop.find(option=>option.id===id);
      if (!item || this.owns(id) || this.state.cash<item.price) return false;
      this.state.cash-=item.price;
      this.state.ledger.push({label:item.name,kind:'upgrade',item:id,amount:-item.price,day:this.state.minute});
      if(id.startsWith('style-'))this.equipStyle(id);
      if(id==='marketing'){
        for(const site of ['cabin','duluth']){
          const record=this.state.files[site];
          if(record.stage==='closed' && Number.isFinite(record.nextAt))record.nextAt=Math.max(this.state.minute,record.nextAt-2*DAY);
        }
        this.refreshDeals();
      }
      return true;
    }

    get deliveryFee(){return this.owns('fuel-pass')?0:7;}

    get fuelCost() {
      return Math.ceil((100-this.state.tank)*.48*(this.perk.fuelFactor??1));
    }

    get repairCredit() {
      const prefix='evidence-'+this.visitorKey()+'-';
      const photos=this.state.ledger.filter(l=>l.kind==='inspection-photo' && l.item.startsWith(prefix)).length;
      const requested=this.file.repair+(this.perk.repair??0)+photos*500;
      if (this.file.side==='seller') {
        return Math.max(0,Math.min(requested,this.record.price-this.record.credit-this.file.reserve));
      }
      return requested;
    }

    get showingGrace() {
      return 50+(this.perk.grace??0);
    }

    checkIn(file=this.file) {
      const r=this.state.files[file.id], now=Math.floor(this.state.minute);
      if (r.stage!=='booked' || r.coveredBy || checkedIn(r) || !Number.isFinite(r.showAt) ||
          Math.floor(now/DAY)!==Math.floor(r.showAt/DAY) || now>r.showAt+this.showingGrace) return false;
      this.checkShowings(now);
      r.showingAlert=now<=r.showAt+8 ? CHECKED_IN_ON_TIME : CHECKED_IN_IN_GRACE;
      return true;
    }

    showing(file = this.file) {
      const r = this.state.files[file.id];
      if (r.stage==='schedule' && Number.isFinite(r.missedAt)) {
        return { state:'missed',file,at:r.missedAt };
      }
      if (r.stage!=='booked' || !Number.isFinite(r.showAt)) return null;
      const left = r.showAt-Math.floor(this.state.minute);
      return { state:r.coveredBy?'covered':checkedIn(r)?'attended':left<0?'late':left===0?'due':left<=SHOWING_REMINDER?'soon':'booked',
        file,at:r.showAt,left,closes:r.showAt+this.showingGrace };
    }

    get nextShowing() {
      const upcoming = files.map((file)=>this.showing(file))
        .filter((showing)=>showing && !['missed','covered'].includes(showing.state)).sort((a,b)=>a.at-b.at);
      return upcoming[0] || this.showing();
    }

    checkShowings(minute) {
      for (const file of files) {
        const r = this.state.files[file.id];
        if (r.stage!=='booked' || !Number.isFinite(r.showAt)) continue;
        if (r.coveredBy) {
          if (minute>=r.showAt+25) {
            r.stage='offer';
            r.notes=file.notes.map((note)=>note[0]);
            r.flags=[];
            this.day.showings++;
            this.day.delegated++;
            this.trust(9,'A teammate completed the showing.',r);
            this.showingAlerts.push({level:4,file,coveredBy:r.coveredBy});
          }
          continue;
        }
        if (checkedIn(r)) continue;
        const left = r.showAt-Math.floor(minute);
        const level = left < -this.showingGrace ? 3 : left < 0 ? 2 : left <= SHOWING_REMINDER ? 1 : 0;
        const steps=Math.floor(Math.min(this.showingGrace,Math.max(0,-left))/10);
        const charged=r.lateIntervals??((r.showingAlert||0)>=2?steps:0);
        const lost=steps>charged?-this.trust(-(steps-charged)*LATE_SHOWING_TRUST,'Each ten minutes late costs two trust.',r):0;
        r.lateIntervals=steps;
        if (level <= (r.showingAlert || 0) && !lost) continue;
        r.showingAlert = level;
        if (level===3) {
          r.missedAt = r.showAt;
          r.stage = 'schedule';
          this.day.missed++;
        }
        this.showingAlerts.push({ level,file,left,lost,closes:r.showAt+this.showingGrace });
      }
    }

    get showingEnd() {
      return 18*60+(this.perk.afterHours??0);
    }

    get closed() {
      return files.filter((file) => this.state.files[file.id].stage === 'closed').length;
    }

    select(id) {
      if (this.assignedFile && id!==this.assignedFile)return;
      if (files.some((f) => f.id === id)) this.state.active = id;
    }

    role(id) {
      if(id==='showing-assistant')return 'Sam, your showing assistant';
      if (id !== this.state.agent) return ND.agents[id].short;
      return id === 'malcolm' ? 'Liz' : 'Malcolm';
    }

    addTime(minutes) {
      if (Number.isFinite(minutes) && minutes>0) this.advanceTo(this.state.minute+minutes);
    }

    advanceTo(minute) {
      if (!Number.isFinite(minute) || minute<=this.state.minute) return;
      const previous = this.state.minute;
      const index=Math.floor(minute/DAY);
      while (this.day.index<index) {
        const day = this.day;
        this.state.minute=(day.index+1)*DAY-1;
        this.checkShowings(this.state.minute);
        this.refreshDeals();
        const reviewWar=this.reviewCampaign();
        if(reviewWar?.day===3)this.state.ledger.push({kind:'review-result',label:'Verified reviews '+reviewWar.real+' · disputed posts '+reviewWar.fake,real:reviewWar.real,fake:reviewWar.fake,amount:0,day:this.state.minute});
        this.simulateRivalSale(day.index);
        this.awardDailyGoals();this.settleWeeklyGoal(day.index);
        const net = this.state.ledger.filter((line)=>line.kind!=='opening' && line.kind!=='travel-time' && Math.floor(line.day/DAY)===day.index)
          .reduce((sum,line)=>sum+line.amount,0);
        this.state.recaps.push({...day,net,worked:worked({...day,net})});
        if(day.index%7===6){
          const days=this.state.recaps.filter(d=>d.index>=day.index-6 && d.index<=day.index),sum=k=>days.reduce((n,d)=>n+(d[k]||0),0);
          this.state.ledger.push({kind:'weekly-report',week:Math.floor(day.index/7)+1,label:'Weekly performance report',net:sum('net'),miles:sum('miles'),trust:sum('trust'),closed:sum('closings'),kept:sum('showings')+sum('inspections'),missed:sum('missed'),amount:0,day:this.state.minute});
        }
        if (this.state.recaps.length>21) this.state.recaps.shift();
        this.state.day=makeDay(day.index+1,this.state.seed);
        if(this.day.index%30===0){
          const month=this.day.index/30-1,board=this.rivalSales(month*30,(month+1)*30);
          const margin=board.office.closings-board.pines.closings || board.office.volume-board.pines.volume;
          const winner=margin>0?'North Desk':margin<0?'Split Pine':'Tie';
          const prize=margin>0?500:0;this.state.cash+=prize;
          this.state.ledger.push({kind:'office-month',label:winner+' · monthly office standings',winner,month,board,amount:prize,day:this.day.index*DAY});
          this.trustUpdates.push('Month '+(month+1)+' office standings · '+winner+(margin?' wins $500.':'.'));
          const interest=Math.floor(this.fundBalance('investment')*.05);
          if(interest>0)this.state.ledger.push({kind:'fund-interest',item:'investment',label:'Monthly investment interest',principal:interest,amount:0,day:this.day.index*DAY});
        }
        if(this.owns('starter-home'))this.monthlyBill('mortgage','Starter home mortgage',650);
        else this.monthlyBill('apartment','Apartment rent',800);
        this.monthlyBill('office','Office rent',500);
        this.monthlyBill('vehicle','SUV loan payment',Math.min(300,this.loanBalance('vehicle')));
        this.monthlyBill('licence','Licence classes loan payment',Math.min(150,this.loanBalance('licence')));
        if(this.loanBalance('vehicle')===0 && !this.state.ledger.some(l=>l.kind==='car-payoff')){
          this.state.ledger.push({kind:'car-payoff',label:'SUV paid in full · title received',amount:0,day:this.day.index*DAY});
          this.trustUpdates.push('You own the SUV outright! Monthly cash flow improves by $300.');
        }
        if(!this.loanBalance('licence') && !this.loanBalance('vehicle') && !this.state.ledger.some(l=>l.kind==='debt-free')){
          this.state.ledger.push({kind:'debt-free',label:'Debt-free badge · both original loans paid',amount:0,day:this.day.index*DAY});
          this.trustUpdates.push('Debt-free badge earned. Your two original loans now save $450 each month.');
        }
        if(this.owns('fuel-pass'))this.monthlyBill('fuel-pass','Fuel delivery subscription',30);
        this.monthlyBill('ads','Monthly marketing campaign',this.marketingBudget);
        if(this.owns('mentor'))this.monthlyBill('mentor','Negotiation mentor retainer',200);
        if(this.day.index%90===0){
          const board=this.rivalSales(this.day.index-90,this.day.index);
          const margin=board.office.closings-board.pines.closings || board.office.volume-board.pines.volume;
          const winner=margin>0?'North Desk':margin<0?'Split Pine':'Tie',season=this.day.index/90;
          this.state.ledger.push({kind:'season-final',label:'Season '+season+' · '+winner,season,winner,board,amount:0,day:this.day.index*DAY});
          if(winner!=='Tie')this.state.ledger.push({kind:'season-trophy',label:'Northland Season '+season+' Champion · '+winner,winner,season,amount:0,day:this.day.index*DAY});
          this.state.rivalScores={office:0,pines:0};
          const q=this.quarterChallenge(this.day.index-1),prize=q.volume>=q.target?1000:0;
          this.state.cash+=prize;this.state.ledger.push({kind:'quarter-target',label:'Quarter '+(q.quarter+1)+' broker challenge',target:q.target,volume:q.volume,amount:prize,day:this.day.index*DAY});
          this.trustUpdates.push(prize?'Quarterly target met · $1,000 broker bonus.':'The broker has your quarterly report.');
        }
        if(this.day.index%90===83 && this.taxReserve>0)this.trustUpdates.push('Quarter ends in seven days. '+money(this.taxReserve)+' is already set aside.');
        if(this.day.index%90===0 && this.taxReserve>0){
          const paid=this.taxReserve;
          this.state.ledger.push({kind:'tax-payment',label:'Quarterly taxes paid from reserve · '+money(paid),reserved:paid,amount:0,day:this.day.index*DAY});
          this.trustUpdates.push('Quarterly taxes paid from your reserve: '+money(paid)+'.');
        }
        if(this.day.index%30===0 && this.state.ledger.some(l=>l.kind==='gala-gift' && l.month===Math.floor(this.day.index/30)-1)){
          this.state.ledger.push({kind:'client-referral',label:'Community gala referral',from:'Northland community volunteers',source:'gala',amount:0,day:this.day.index*DAY+480});
          this.trustUpdates.push('A gala volunteer sent you a referral for the new month.');
        }
        for(const review of this.state.ledger.filter(l=>l.kind==='client-review' && l.stars===5 && l.trust>=90 && !l.sentReferral && Math.floor(l.day/DAY)<this.day.index)){
          review.sentReferral=true;this.state.ledger.push({kind:'client-referral',label:'Five-star client referral',from:review.client,source:review.site,amount:0,day:this.day.index*DAY});
        }
        if(this.day.index%21===4)this.state.ledger.push({kind:'walk-in',label:'Mystery walk-in',name:'A. Pine',spy:true,arrives:this.day.index*DAY+9*60,amount:0,day:this.day.index*DAY});
        if(this.day.index%30===12)this.state.ledger.push({kind:'disputed-review',label:'Disputed review from Split Pine',amount:0,day:this.day.index*DAY});
        if(this.day.index%30===21)this.state.ledger.push({kind:'big-listing',label:'Northland showcase listing contest',round:1,amount:0,day:this.day.index*DAY});
        if(this.day.index%30===15 && !this.state.ledger.some(l=>l.kind==='rival-recruit' && l.signed)){
          const candidate=ND.splitPine[(1+Math.floor(this.day.index/30))%3];
          this.state.ledger.push({kind:'rival-recruit',label:'Confidential recruiting inquiry · '+candidate.name,agent:candidate.id,amount:0,day:this.day.index*DAY});
          this.trustUpdates.push(candidate.name+' wants to talk about joining your office.');
        }
        if(this.day.index%30===10){
          const sprint=this.salesSprint(this.day.index-1),won=sprint.home>sprint.away;
          const prize=won?200:0;this.state.cash+=prize;
          this.state.ledger.push({kind:'sprint-result',label:'Monthly sprint · '+(won?'North Desk wins':sprint.home===sprint.away?'Tie':'Split Pine wins'),won,home:sprint.home,away:sprint.away,amount:prize,day:this.day.index*DAY});
          this.trustUpdates.push(won?'North Desk won the sprint. $200 and a pizza party!':'The sales sprint ended '+sprint.home+' to '+sprint.away+'.');
        }
        if(this.day.index%30===0 && this.state.ledger.some(l=>l.kind==='range-champion')){
          const opponent=ND.splitPine[Math.floor(this.day.index/30)%3];
          this.state.ledger.push({kind:'title-defense',label:'Title challenge · '+opponent.name,opponent:opponent.name,amount:0,day:this.day.index*DAY});
          this.trustUpdates.push(opponent.name+' challenges your title. Open the Ledger to defend it.');
        }
        if(this.day.index%30===27)this.trustUpdates.push('Office reminder · $500 rent is due in three days.');
        if(this.day.index%7===0){
          for(const [id,name,salary] of [['assistant','Transaction coordinator',110],['showing-assistant','Showing assistant',85]]){
            if(!this.owns(id))continue;
            this.state.cash-=salary;this.state.ledger.push({kind:'payroll',item:id,label:name+' weekly salary',amount:-salary,day:this.day.index*DAY});
          }
          const paidAds=this.state.ledger.findLast(l=>l.kind==='monthly-bill' && l.item==='ads' && l.month===Math.floor(this.day.index/30));
          const adCount=Math.floor(-(paidAds?.amount||0)/100);
          for(let i=0;i<adCount;i++)this.state.ledger.push({kind:'client-referral',label:'Monthly campaign inquiry',from:'Regional marketing campaign',source:'campaign',amount:0,day:this.day.index*DAY+480});
          const walkIns=Math.floor(this.townFavorite/25);
          for(let i=0;i<walkIns;i++)this.state.ledger.push({kind:'walk-in',label:'Office walk-in',name:['Pat Larkin','Terry Lane','Morgan Birch','Casey Hill'][i],fromRival:i===0 && Math.floor(this.day.index/7)%2===0,arrives:(this.day.index+i)*DAY+9*60,amount:0,day:this.day.index*DAY});
          if(this.isChampion)this.state.ledger.push({kind:'client-referral',label:'Champion premium inquiry',premium:true,from:'Iron Range championship desk',source:'champion',amount:0,day:this.day.index*DAY+480});
          const leads=Math.floor(this.followers/100);
          for(let i=0;i<leads;i++)this.state.ledger.push({kind:'client-referral',label:'Weekly social inquiry',from:'North Desk social audience',source:'social',amount:0,day:this.day.index*DAY+480});
        }
        if(this.owns('outdoor-sign') && this.day.index%7===0)this.state.ledger.push({kind:'client-referral',label:'Walk-in from roadside sign',from:'North Desk roadside sign',source:'office',amount:0,day:this.day.index*DAY+480});
      }
      this.state.minute=minute;
      if (Math.floor(minute)!==Math.floor(previous)) {
        this.checkShowings(minute);
        this.refreshDeals();
      }
    }

    endDay() {
      this.advanceTo(this.nextWorkday);
      return this.state.recaps.at(-1);
    }

    canWait(at) {
      return Number.isFinite(at) && at>this.state.minute && at<=this.nextWorkday+DAY-1 && Math.floor(at/DAY)<=this.day.index+1;
    }

    waitFor(at) {
      if (!this.canWait(at)) return false;
      this.advanceTo(at);
      return true;
    }

    recapEvent(report) {
      return eventForDay(report);
    }

    weather(nearLake,minute=this.state.minute) {
      const hour = minute%DAY/60;
      const event = this.event.id;
      if (event==='snow' && this.day.index%2===1 && hour>=9 && hour<10) return {label:'Snowstorm',intensity:.95,snow:true,storm:true};
      if (event==='snow' && hour<12) return { label:'Snow flurries', intensity:hour<10.5?.67:.39, snow:true };
      if (event==='rain' && hour>=12) return { label:'Rain',intensity:.71 };
      if ((nearLake || event==='fog') && hour<(event==='fog'?13:10)) return { label:'Lake mist',intensity:event==='fog'?(nearLake?.77:.43):.38 };
      return { label:'Clear',intensity:0 };
    }

    trust(points, reason, record = this.record) {
      const before = record.trust;
      if(points>0 && (record.fit===5 || record.fit===1)){
        record.fitRemainder=(record.fitRemainder||0)+points;
        const units=Math.floor(record.fitRemainder/10);record.fitRemainder%=10;
        if(units){const delta=record.fit===5?units:-units;points+=delta;reason+=' Property fit '+(delta>0?'+':'')+delta+'.';}
      }
      if(points>0 && this.teamMorale>=75){
        record.moraleRemainder=(record.moraleRemainder||0)+points;
        const bonus=Math.floor(record.moraleRemainder/20);record.moraleRemainder%=20;
        if(bonus){points+=bonus;reason+=' High team morale +'+bonus+'.';}
      }
      if(points>0 && record.quality===5 && points>=3){points++;reason+=' Five-star lead +1.';}
      if(points>0 && this.day.creative){
        this.day.creative=false;points++;reason+=' Rested creativity +1.';
      }
      if(points>0 && this.tired){
        record.fatigueRemainder=(record.fatigueRemainder||0)+points;
        const loss=Math.floor(record.fatigueRemainder/10);record.fatigueRemainder%=10;points-=loss;
        if(loss)reason+=' Fatigue −'+loss+'.';
      }
      if(points>0 && this.owns('office-desk')){
        const accumulated=(record.deskTrustRemainder||0)+points*5;
        const boost=Math.floor(accumulated/100);record.deskTrustRemainder=accumulated%100;points+=boost;
        if(boost)reason+=' Oak desk bonus +'+boost+'.';
      }
      record.trust = ND.clamp(before+points,0,100);
      const change = record.trust-before;
      this.day.trust += change;
      if (change) {
        const file = files.find((item)=>this.state.files[item.id]===record);
        const line = (change>0?'+':'−')+Math.abs(change)+' trust · '+reason;
        const event={minute:this.state.minute,client:file.client,line,total:record.trust};
        (this.day.trustLog??=[]).push(event);
        this.state.ledger.push({kind:'trust-history',item:file.id,...event,label:reason,amount:0,day:this.state.minute});
        this.trustUpdates.push(file.client+' · '+line);
        this.recentTrust.set(record,line);
      }
      if(change<0 && before>=30 && record.trust<30 && !['closed','lost','lead'].includes(record.stage)){
        record.withdrawnForTrust=true;
        record.outcome='Your client withdrew after trust fell below 30.';
        record.stage='lost';record.nextAt=this.nextWorkday;this.day.lost++;
        this.trustUpdates.push(record.outcome);
      }
      return change;
    }

    hasPrize(id) {
      return this.state.arcade.collected.includes(id);
    }

    tickArcade(seconds) {
      const a = this.state.arcade;
      if (a.coffee>0) a.coffee = Math.max(0,a.coffee-seconds);
      if (a.star>0) a.star = Math.max(0,a.star-seconds);
    }

    collectPrize({id,kind}) {
      if (this.hasPrize(id)) return '';
      const s = this.state;
      let message;
      switch (kind) {
        case 'coin': {
          const dates=new Set(s.ledger.filter(l=>l.kind==='daily-run').map(l=>Math.floor(l.day/DAY)));let streak=0;
          for(let d=this.day.index-1;dates.has(d);d--)streak++;
          this.roadCoins((this.sunsetDrive?2:1)*(streak>=3?2:1),streak>=3?'Three-day highway streak · double coins':this.sunsetDrive?'Sunset highway pickup · double coins':'Highway coin pickup');
          s.cash += COIN_VALUE;
          const today = s.ledger.find((line) => line.kind==='arcade-coins' && Math.floor(line.day/DAY)===this.day.index);
          if (today) today.amount += COIN_VALUE;
          else s.ledger.push({ label:'Commission coins',amount:COIN_VALUE,day:s.minute,kind:'arcade-coins' });
          message = 'Commission coin · +'+money(COIN_VALUE)+' · '+this.roadWallet+' road coins in your wallet.';
          break;
        }
        case 'coffee':
          s.arcade.coffee = COFFEE_SECONDS;
          message = 'Road pickup · Caribou Coffee. Faster acceleration and walking for '+COFFEE_SECONDS+' seconds.';
          break;
        case 'star':
          s.arcade.star = STAR_SECONDS;
          message = 'Top Producer Star · '+STAR_SECONDS+' seconds of snowbank clearance';
          break;
        case 'snow':
          if (!s.arcade.star) return '';
          message = 'Top Producer Star · Snowbank cleared';
          break;
        case 'approval': {
          const buyer = [this.file,...files].find((file) =>
            file.side!=='seller' && s.files[file.id].stage==='lead' && !s.files[file.id].arcadeApproval);
          if (buyer) {
            s.files[buyer.id].arcadeApproval = true;
            message = 'Buyer pre-approval · '+buyer.client+' is ready in your phone inbox';
          } else {
            message = 'Buyer pre-approval · Every buyer file already has approval';
          }
          break;
        }
        case 'septic':
          s.files.cabin.arcadeSeptic = true;
          this.addTime(12);
          message = 'Failed septic report · 12 minutes to call the contractor';
          break;
        default: return '';
      }
      s.arcade.collected.push(id);
      if (kind === 'coin' && id.startsWith('daily/')) {
        const course = id.slice(0, id.lastIndexOf('-') + 1);
        if (Array.from({length:6}, (_,i) => course+i).every(key => this.hasPrize(key))) {
          s.cash += 25;
          s.ledger.push({kind:'daily-run', label:'Daily highway coin run', amount:25, day:s.minute});
          message += ' · Run complete! $25 bonus';
        }
      }
      return message;
    }

    review() {
      if (this.record.reviewed) return;
      this.record.reviewed=true;
      this.trust(4,'An advisor reviewed the file.');
      this.addTime(7);
    }

    homeFit(id,priority=this.clientPriority()){
      const fits={ramble:[4,5,1,5,2],cabin:[4,1,5,3,3],range:[3,3,1,2,5],hoyt:[5,3,2,4,4],duluth:[2,4,4,1,2]};
      const context=ND.marketArea?.[id];
      if(context && priority==='Short commute')return Math.round((context.walk+context.access)/2);
      const i=['Room for a garden','Short commute','Lake access','Single-level rooms','Workshop space'].indexOf(priority);
      return fits[files.find(f=>f.id===id)?.baseId||id]?.[i]||3;
    }

    matchHome(id){
      const state=this.state,source=this.file,target=files.find(f=>f.id===id);
      if(!target || source.id===id || source.side==='seller' || target.side==='seller' || this.record.stage!=='lead' || state.files[id].stage!=='lead' || target.list>(source.brief?.title==='Starter-home couple'?Math.min(source.limit,199999):source.limit*1.10))return false;
      const left={...(state.deals[source.id]||{gen:0}),file:structuredClone(source),visitor:structuredClone(visitors[source.id])};
      const right={...(state.deals[id]||{gen:0}),file:structuredClone(target),visitor:structuredClone(visitors[id])};
      const sourcePriority=this.clientPriority(source),targetPriority=this.clientPriority(target);
      for(const key of ['client','limit','intake','brief','loan']){const tmp=left.file[key];left.file[key]=right.file[key];right.file[key]=tmp;}
      [left.visitor,right.visitor]=[right.visitor,left.visitor];
      state.deals[source.id]=left;state.deals[id]=right;state.files[id].priority=sourcePriority;state.files[source.id].priority=targetPriority;
      applyDeal(source.id,left);applyDeal(id,right);state.active=id;return true;
    }

    clientPriority(file=this.file){
      const record=this.state.files[file.id];if(record.priority)return record.priority;
      const priorities=['Room for a garden','Short commute','Lake access','Single-level rooms','Workshop space'];
      let hash=this.state.seed;for(const char of file.client)hash=Math.imul(hash^char.charCodeAt(0),16777619);
      return priorities[(hash>>>0)%priorities.length];
    }

    respondToIncident(choice){
      const f=this.file,r=this.record,event=r.incident;
      if(event?.stage!=='open' || !['act','pass',...(event.type==='cold'?['listen']:[])].includes(choice))return false;
      event.stage='resolved';event.choice=choice;
      if(event.type==='pipe'){
        if(this.state.minute>event.at+10)choice='pass';
        if(choice==='act'){this.addTime(10);this.trust(2,'You coordinated an emergency repair.');}
        else{this.state.cash-=500;this.state.ledger.push({kind:'water-damage',label:'Uncontained pipe damage',amount:-500,day:this.state.minute});this.trust(-10,'A burst pipe was left unattended.');}
       }else if(event.type==='cold'){if(choice==='listen'){this.addTime(5);return true;}this.trust(choice==='act'?3:-3,choice==='act'?'You listened to the buyer’s worries.':'The buyer felt rushed.');}
      else if(choice==='act'){r.competingMatch=Math.min(f.limit,f.reserve+1500);r.competition={amount:r.competingMatch,until:this.state.minute+120,responded:false};this.trust(1,'You reviewed a competing offer together.');}
      else this.loseDeal('The seller chose the competing offer.',-3);
      return true;
    }

    giftPreference(file=this.file){
      const priority=this.clientPriority(file);
      if(/garden/i.test(priority))return 'Garden tools';
      if(/lake/i.test(priority))return 'Lake map print';
      if(/workshop/i.test(priority))return 'Workshop kit';
      return 'Northland coffee';
    }
    relistFlip(){
      const f=this.file,r=this.record;
      if(!f.flip || r.stage!=='closed' || f.side==='seller' || !r.renovationSurvey?.every(Boolean) || r.renovationSurvey.length!==3)return false;
      const deal=this.state.deals[f.id],price=r.price,trust=r.trust;
      const renovations=(r.renovationChoices||[]).reduce((gain,scope,i)=>gain+scope*[.008,.021,.013][i],0);
      deal.file.side='seller';deal.file.acquiredAt=price;deal.file.renovationGain=Math.round(price*renovations);
      deal.file.list=Math.round((price*1.04+deal.file.renovationGain)/500)*500;
      deal.file.low=price;deal.file.high=Math.round((deal.file.list+price*.05)/500)*500;
      deal.file.reserve=price;deal.file.limit=deal.file.high;
      deal.file.intake=f.client+' is ready to list the renovated property. Review the repairs and set an asking price.';
      deal.visitor.title='Seller';deal.visitor.greeting='We have the keys. Help us get ready to list.';
      this.state.files[f.id]={stage:'schedule',attempt:0,notes:[],trust,reviewed:false,renovated:true};
      applyDeal(f.id,deal);return true;
    }

    prepareSurvey(){
      const f=this.file,old=this.state.deals[f.id];
      if(old?.survey)return;
      const gen=old?.gen||0,deal=old||{gen,file:structuredClone(f),visitor:structuredClone(visitors[f.id])};
      const roll=ND.rng(this.state.seed^f.list^Math.imul(gen+1,4177));
      const slots=deal.file.notes.map(n=>n[0]),chosen=slots.slice();
      for(let i=chosen.length-1;i>0;i--){const j=Math.floor(roll()*(i+1));[chosen[i],chosen[j]]=[chosen[j],chosen[i]];}
      const defects=new Set(chosen.slice(0,Math.min(2,chosen.length)));
      const reports=[];
      deal.file.notes=deal.file.notes.map(note=>{
        const key=note[0],major=defects.has(key);
        if(Boolean(note[3])===major && !gen && roll()<.65)return note;
        const pool=NOTE_POOL[key]?.filter(v=>!!v[2]===major);
        if(!pool?.length)return note;
        const local=propertyDefects[f.id]?.[key];
        if(major && local)pool.push([local[0],local[1],true,'The condition merits professional follow-up.',local[1]]);
        const sampled=pool[Math.floor(roll()*pool.length)];if(major && sampled[4])reports.push(sampled[4]);
        return [key,...sampled.slice(0,4)];
      });
      const typed=ND.propertySurveys[f.category];
      if(typed){
        deal.file.notes=['living','kitchen','rear'].map((key,i)=>{
          const [label,bad,normal]=typed[i],major=defects.has(key);
          return [key,label,major?bad:normal,major,major?'Document it and ask for a specialist review.':'The records and site condition agree.'];
        });
        if(deal.file.notes.filter(n=>n[3]).length<2){const n=deal.file.notes.find(n=>!n[3]),i=deal.file.notes.indexOf(n);n[2]=typed[i][1];n[3]=true;n[4]='Document it and ask for a specialist review.';}
        reports.length=0;reports.push(...deal.file.notes.filter(n=>n[3]).map(n=>n[2]));
      }
      const subtle=deal.file.notes.find(n=>n[3] && /crack|water|moist|stain/i.test(n[1]+' '+n[2]));
      if(subtle && roll()<.5){subtle[2]=/crack/i.test(subtle[2])?'A hairline crack is visible at the corner. Compare both sides of the opening before deciding.':'In the side light, a faint tide line is visible above the trim.';subtle[5]='subtle';}
      const alternatives=[[/water mark/ig,'tide line'],[/dark stain/ig,'discolored patch'],[/cracks/ig,'fissures'],[/There’s a /g,'There is a '],[/worn/ig,'weathered'],[/near the /ig,'beside the '],[/missing/ig,'absent']];
      for(const note of deal.file.notes){
        if(roll()<.5)continue;
        for(const [pattern,word] of alternatives)note[2]=note[2].replace(pattern,word);
      }
      if(reports.length)deal.file.report=reports.join(' ');
      delete deal.visitor.reactions;deal.survey=true;
      this.state.deals[f.id]=deal;applyDeal(f.id,deal);
    }

    accept() {
      if (this.record.stage !== 'lead') return;
      this.prepareSurvey();
      if(this.file.brief?.title==='Demanding client')this.record.lastClientUpdate=this.state.minute;
      if(this.file.marketSlot && !this.record.incident && this.file.side!=='seller'){
        const random=ND.rng(this.state.seed^this.file.list^Math.imul(this.file.gen||1,8713)),roll=random();
        if(roll<.68)this.record.incident={type:['pipe','cold','bid'][Math.floor(random()*3)],stage:'waiting'};
      }
      if(this.file.brief?.title==='Backup buyer')this.record.primaryReview=this.state.minute+2*DAY;
      if(this.file.brief?.title==='Contingent buyer')this.record.homeSaleDue=this.state.minute+12*DAY;
      if(this.file.loan && this.file.loan!=='Cash')this.record.preapprovalUntil=this.state.minute+30*DAY;
      if(this.file.brief?.days)this.record.moveDeadline=this.state.minute+this.file.brief.days*DAY;
      if(this.file.brief?.title==='Private appointment')this.record.mystery=true;
      this.record.fit=this.homeFit(this.file.id);
      if(this.file.side!=='seller')this.trustUpdates.push(this.file.client+' · '+this.record.fit+'/5 fit for '+this.clientPriority().toLowerCase()+'.');
      this.record.stage = 'schedule';
      if(this.file.id==='range' && this.totalClosed>=2 && this.state.ledger.some(l=>l.kind==='moving-day' && l.site==='ramble') && !this.state.ledger.some(l=>l.kind==='mara-family')){
        this.state.ledger.push({kind:'mara-family',label:'Mara introduced her sister',amount:0,day:this.state.minute},{kind:'client-referral',source:'ramble',from:'Mara Chen',relative:'Tessa Chen',label:'Mara’s sister Tessa',amount:0,day:this.state.minute});
      }
      this.day.files++;
      this.trust(this.perk.leadTrust??0,'Your buyer-care perk helped at intake.');
      this.addTime(this.perk.intake??9);
    }

    showingSlot(travelMinutes, tomorrow = false) {
      const now = this.state.minute;
      const open = Math.floor(now / DAY) * DAY + 9 * 60;
      const delay = this.event.id==='hesitant' ? 35 : 0;
      const travel = travelMinutes + 12 + delay;
      const next = Math.max(open, Math.ceil((now+travel)/15)*15);
      return tomorrow || next >= open+this.showingEnd-9*60 ? open+DAY : next;
    }

    showingConflict(at, coveredBy = undefined) {
      return files.find((file) => file!==this.file && this.state.files[file.id].stage==='booked' &&
        this.state.files[file.id].coveredBy===coveredBy && Math.abs(this.state.files[file.id].showAt-at)<75);
    }

    book(at) {
      if (this.record.stage!=='schedule') return false;
      this.record.showAt = at;this.record.lateIntervals=0;
      const weekday=Math.floor(at/DAY)%7;
      this.record.rivalListing=!!this.rivalListing(this.file.id);
      delete this.record.contest;
      if(this.record.rivalListing || [2,4].includes(weekday)){
        const index=(Math.floor(at/DAY)+files.indexOf(this.file))%ND.splitPine.length;
        this.record.contestedAt=at;this.record.contest={index,status:'open',need:['condition','timing','price'][index]};
      }
      this.record.stage = 'booked';
      this.record.showingAlert = 0;
      delete this.record.missedAt;
      this.addTime(3);
      return true;
    }

    get coveringAgent() {
      const fallback=this.state.agent==='liz'?'malcolm':'liz';
      if((this.owns('showing-assistant') || this.rankIndex>=3) && !this.showingConflict(this.record.showAt,'showing-assistant'))return 'showing-assistant';
      return fallback;
    }

    delegateShowing() {
      const r = this.record;
      const agent = this.coveringAgent;
      if (r.stage!=='booked' || checkedIn(r) || r.coveredBy || this.state.minute>=r.showAt || this.showingConflict(r.showAt,agent)) return false;
      r.coveredBy = agent;
      this.addTime(3);
      return true;
    }

    salesSprint(day=this.day.index){
      const month=Math.floor(day/30),start=month*30+7,end=start+3,board=this.rivalSales(start,end);
      const events=this.state.ledger.filter(l=>l.kind==='rival-contest' && l.day>=start*DAY && l.day<end*DAY);
      const home=board.office.closings*3+events.filter(l=>l.won).length;
      const away=board.pines.closings*3+events.filter(l=>!l.won).length;
      return {month,start,end,ongoing:day>=start && day<end,home,away};
    }

    get teamMorale(){
      return ND.clamp(this.state.ledger.reduce((n,l)=>n+(l.morale||0)+(l.kind==='rival-contest'?(l.won?3:-3):l.kind==='moving-day'?2:l.kind==='poach-loss'?-2:0),50),0,100);
    }

    get brokerTrust(){return ND.clamp(50+this.state.ledger.reduce((n,l)=>n+(l.brokerTrust||0),0),0,100);}

    officeTalk(risky){
      const week=Math.floor(this.day.index/7),ledger=this.state.ledger;
      if(ledger.some(l=>l.kind==='locker-talk' && l.week===week))return null;
      const success=!risky || ND.rng(this.state.seed^Math.imul(week+1,76561))()>=.4;
      ledger.push({kind:'locker-talk',label:risky?'Rival trash talk':'Positive team pep talk',week,success,risky,brokerTrust:success?0:-5,morale:success?(risky?4:1):-2,amount:0,day:this.state.minute});
      return success;
    }

    get rivalWeakness(){
      const options=[{key:'timing',label:'Slow appointment paperwork'},{key:'condition',label:'Rushed first-time buyer explanations'},{key:'price',label:'Thin local comparable-sale research'}];
      return options[Math.floor(this.day.index/7)%options.length];
    }

    get isChampion(){
      const latest=this.state.ledger.findLast(l=>l.kind==='title-defense' && l.result);
      return this.state.ledger.some(l=>l.kind==='range-champion') && latest?.result!=='lost';
    }

    get rivalOfWeek(){return ND.splitPine[Math.floor(this.day.index/7)%ND.splitPine.length];}

    rivalListing(id){
      const ids=['cabin','range','hoyt','duluth','ramble'],week=Math.floor(this.day.index/7);
      if(id!==ids[week%ids.length])return null;
      return ND.splitPine[(week+1)%ND.splitPine.length];
    }

    rivalSales(start,end){
      const totals={office:{closings:0,volume:0},pines:{closings:0,volume:0}};
      for(const l of this.state.ledger){
        if(l.day<start*DAY || l.day>=end*DAY || !['moving-day','rival-sale'].includes(l.kind))continue;
        const row=l.kind==='moving-day'?totals.office:totals.pines;row.closings++;row.volume+=l.price||0;
      }return totals;
    }

    simulateRivalSale(day){
      if(![1,4].includes(day%7))return;
      const rand=ND.rng(this.state.seed^Math.imul(day+1,17431)),agent=ND.splitPine[Math.floor(rand()*ND.splitPine.length)];
      const price=1000*Math.round(140+rand()*260);
      this.state.ledger.push({kind:'rival-sale',label:'Split Pine closing · '+agent.name,agent:agent.name,price,amount:0,day:day*DAY+15*60});
    }

    quarterChallenge(day=this.day.index){
      const quarter=Math.floor(day/90),start=90*quarter;
      return {quarter,target:750000+quarter*50000,volume:this.rivalSales(start,start+90).office.volume,end:start+90};
    }

    get walkIn(){return this.state.ledger.find(l=>l.kind==='walk-in' && !l.accepted && l.arrives<=this.state.minute);}

    acceptWalkIn(){
      const person=this.walkIn;if(!person)return false;person.accepted=true;
      this.state.ledger.push({kind:'client-referral',label:'Walk-in prospect · '+person.name,from:person.name,source:'reception',intakeTrust:person.fromRival?4:2,amount:0,day:this.state.minute});this.addTime(5);return true;
    }

    get townFavorite(){
      return ND.clamp(this.state.ledger.reduce((score,l)=>{
        if(l.kind==='rival-contest')return score+(l.won?5:-4);
        if(l.kind==='fundraiser')return score+3;
        if(l.kind==='poach-loss')return score-2;
        if(l.kind==='office-month')return score+(l.winner==='North Desk'?4:l.winner==='Split Pine'?-2:0);
        return score;
      },50),0,100);
    }

    get tvPoll(){
      const spot=this.state.ledger.find(l=>l.kind==='tv-spot' && l.poll);if(!spot)return null;
      const age=ND.clamp(this.day.index-spot.poll.start+1,1,7),home=spot.poll.homeBase*age+(spot.poll.vote==='home'?1:0),away=spot.poll.rivalBase*age+(spot.poll.vote==='away'?1:0);
      return {spot,home,away,closed:this.day.index>=spot.poll.end};
    }

    get fundraiserDay(){return this.day.index%30===5;}

    reviewCampaign(){
      const age=this.day.index%30;
      if(age<12 || age>=15)return null;
      const start=this.day.index-age+12;
      const responses=this.state.ledger.filter(l=>l.kind==='review-verified' && l.day>=start*DAY);
      return {day:age-11,start,real:responses.length,fake:age-11};
    }

    solicitReview(contact){
      const war=this.reviewCampaign();if(!war || !this.sphere.includes(contact))return false;
      const exists=this.state.ledger.some(l=>l.kind==='review-verified' && l.client===contact.client && l.day>=war.start*DAY);
      if(exists)return false;this.addTime(5);this.state.ledger.push({kind:'review-verified',label:'Verified review · '+contact.client,client:contact.client,amount:0,day:this.state.minute});return true;
    }

    defendClient(){
      const r=this.record;if(r.poach?.status!=='open')return false;
      r.poach.status='retained';this.addTime(10);
      this.state.ledger.push({kind:'poach-defense',label:'Client retained · '+this.file.client,amount:0,day:this.state.minute});return true;
    }

    stealBack(){
      const r=this.record;if(r.stage!=='lost' || r.contest?.status!=='lost' || r.contest.recovery || this.state.cash<100)return null;
      this.state.cash-=100;r.contest.recovery=true;
      this.state.ledger.push({kind:'rival-recovery',label:'Listing recovery campaign · '+this.file.client,amount:-100,day:this.state.minute});
      const won=ND.rng(this.state.seed^Math.floor(r.showAt)^this.file.list)()<this.recoveryChance;
      if(won){r.stage='schedule';r.contest.status='recovered';delete r.nextAt;delete r.showAt;delete r.outcome;}
      return won;
    }

    get recoveryChance(){return ND.clamp(.35+this.record.trust/200,.35,.85);}

    resolveContest(pitch){
      const r=this.record,x=r.contest;if(r.stage!=='booked' || x?.status!=='open')return null;
      const week=Math.floor(this.day.index/7);
      const researched=pitch==='intel-'+this.rivalWeakness.key && this.state.ledger.some(l=>l.kind==='intel' && l.week===week);
      const won=pitch===x.need || researched;x.status=won?'won':'lost';
      if(researched)this.trust(2,'Your research addressed Split Pine’s weak spot.');
      const scores=this.state.rivalScores??={office:0,pines:0};scores[won?'office':'pines']++;
      this.state.ledger.push({kind:'rival-contest',label:(won?'Won':'Lost')+' showing · '+this.file.client,site:this.file.id,rival:ND.splitPine[x.index].name,won,amount:0,day:this.state.minute});
      if(won){
        if(ND.splitPine[x.index].id===this.rivalOfWeek.id){
          this.state.ledger.push({kind:'rival-badge',label:'Beat '+this.rivalOfWeek.name,agent:this.rivalOfWeek.name,amount:0,day:this.state.minute});
          this.trustUpdates.push('Rival of the week badge earned · '+this.rivalOfWeek.name+'.');
          if(this.state.ledger.filter(l=>l.kind==='rival-badge').length===5){
            this.state.ledger.push({kind:'range-champion',label:'Iron Range Champion',amount:0,day:this.state.minute});
            this.trustUpdates.push('Five rival badges · Iron Range Champion title earned!');
          }
        }
        this.trust(10,'The client chose your pitch over Split Pine.');
        this.state.cash+=75;this.state.ledger.push({kind:'contest-bonus',label:'Contested showing won',amount:75,day:this.state.minute});
      }else{
        r.stage='lost';r.outcome='Split Pine won the client at the contested appointment.';
        r.nextAt=this.nextWorkday+4*DAY;this.day.lost++;this.trust(-5,r.outcome);
      }
      return won;
    }

    showingDelay() {
      const r = this.record;
      if (r.stage!=='booked' || !Number.isFinite(r.showAt) || r.rivalVisit===r.showAt || r.verifiedFor===r.showAt) return null;
      const fileNumber = files.indexOf(this.file)+1;
      const roll = ND.rng(this.state.seed^Math.imul(r.showAt,0x9e3779b9)^Math.imul(fileNumber,0x85ebca6b));
      if (roll()>=.48) return null;
      const delay = showingDelays[Math.floor(roll()*showingDelays.length)];
      return delay;
    }

    resolveDelay(choice) {
      const incident=this.showingDelay();
      if (!incident || !['wait','call'].includes(choice)) return false;
      this.record.rivalVisit=this.record.showAt;
      this.day.showingDelays++;
      if (incident.title==='Two showings overlap') {
        this.record.contestedAt=this.record.showAt;
        const scores=this.state.rivalScores??={office:0,pines:0};
        if(choice==='wait') scores.pines++;else scores.office++;
      }
      if (choice==='wait') this.trust(incident.trust,incident.title+' delayed the showing.');
      this.addTime(choice==='wait'?incident.minutes:3);
      return true;
    }

    openShowing() {
      const r = this.record;
      if (r.stage!=='booked' || this.state.minute<r.showAt) return false;
      delete r.coveredBy;
      r.stage = 'tour';
      r.unlocked = true;
      this.day.showings++;
      const style=this.state.ledger.findLast(l=>l.kind==='equipped-style');
      const calm=this.state.ledger.findLast(l=>l.kind==='bird' && !l.claimed);
      if(calm){for(const l of this.state.ledger)if(l.kind==='bird')l.claimed=true;this.trust(1,'A quiet birdwatching outing helped you welcome the client.');}
      if(style?.item==='style-suit' && !this.state.ledger.some(l=>l.kind==='suit-bonus')){this.trust(1,'A sharp suit made a good first impression.');this.state.ledger.push({kind:'suit-bonus',label:'Suit showing bonus',day:this.state.minute,amount:0});}
      if(this.owns('espresso')){r.clientMood='Comfortable';this.trust(1,'Fresh office coffee put the client at ease.');}
      if (r.showingAlert===CHECKED_IN_ON_TIME || (!checkedIn(r) && this.state.minute<=r.showAt+8)) this.trust(7,'You met the client on time.');
      return true;
    }

    skipObservation(key){
      const r=this.record;
      if(r.stage!=='tour' || r.notes.includes(key) || !this.file.notes.some(n=>n[0]===key) || this.state.ledger.some(l=>l.kind==='skipped-note' && l.item===this.visitorKey()))return false;
      this.state.ledger.push({kind:'skipped-note',item:this.visitorKey(),label:'Skipped observation · '+key,amount:0,day:this.state.minute});
      this.trust(-3,'One walkthrough observation was skipped.');r.notes.push(key);
      if(r.stage==='tour' && r.notes.length===this.file.notes.length)r.stage='offer';
      return true;
    }

    visitorKey(){return this.file.id+'~'+(this.file.gen||0);}

    observe(item, flag) {
      const note = this.file.notes.find((entry)=>entry[0]===item);
      if (!note || this.record.stage !== 'tour' || this.record.notes.includes(item)) return null;
      const matched = Boolean(note[3])===flag;
      const regional = this.perk.markets?.includes(this.file.id) ? this.perk.marketTrust : 0;
      const structural = ['rear','roof'].includes(item) ? (this.perk.structuralTrust??0) : 0;
      const reason = note[3] ? (flag?'You flagged a defect for inspection.':'A significant defect went unflagged.') :
        (flag?'The client expected this routine wear.':'You correctly identified a routine condition.');
      const gained = this.trust(matched ? (note[3]?14:9)+regional+structural : (note[3] ? (this.file.category==='Foreclosure'?-8:-5) : -2),
        reason+(this.file.category==='Foreclosure' && !flag && note[3]?' Bank-owned property requires extra due diligence.':'')+(matched && regional+structural?' Your agent specialty helped.':''));
      this.record.flags ||= [];
      if (flag) this.record.flags.push(item);
      this.record.notes.push(item);
      this.day.observations=(this.day.observations||0)+1;
      if (this.record.stage==='tour' && this.record.notes.length === this.file.notes.length) this.record.stage = 'offer';
      this.addTime(this.perk.noteTime??5);
      return { matched,gained,important:Boolean(note[3]),bonus:matched ? regional+structural : 0 };
    }

    publish(price) {
      const f = this.file;
      const r = this.record;
      if (f.side !== 'seller' || r.stage !== 'offer' || !Number.isFinite(price) || price < f.low-10000 || price > f.high+20000) {
        return false;
      }
      r.ask = price;
      delete r.counterCredit;
      r.attempt++;
      this.day.offers++;
      const competition=this.event.id==='bidding' ? 1250 : 0;
      const bump=this.perk.buyerBump??0;
      const step=(value) => Math.round(value/250)*250;
      const pace=this.perk.publishTime??1;
      let market='fair';
      let expectedDelay=2*60;
      if (price>f.high) {
        market='high';
        expectedDelay=6*60;
        this.trust(-5,'The asking price exceeded the local comps.');
        r.incoming=Math.min(f.limit,step(f.limit-3000+competition+bump));
      } else if (price<f.low) {
        market='low';
        expectedDelay=75;
        r.incoming=Math.min(f.limit,step(price+3500+competition+bump));
      } else {
        r.incoming=Math.min(f.limit,step(price-2000+competition+bump));
      }
      const now = this.state.minute;
      const staging=(r.stagingMoves||[]).filter((choice,i)=>choice===i).length;
      if(staging)r.incoming=Math.min(Math.round(f.limit*(1+staging/60)),step(r.incoming*(1+staging/60)));
      const at = now+31+Math.ceil(expectedDelay*pace);
      r.offerAt = at%DAY >= 18*60 || Math.floor(at/DAY)>this.day.index ? this.nextWorkday+60 : at;
      r.buyerCosts = 1500;
      r.market = market;
      r.patience = 2;
      r.log = [{ by:'you',amount:price,kind:'list' },{ by:'buyer',amount:r.incoming,credit:r.buyerCosts }];
      delete r.rejectedIncoming;
      r.stage = 'market';
      this.addTime(31);
      return market;
    }

    sellerCounter(price) {
      const f = this.file;
      const r = this.record;
      if (r.stage!=='counter' || f.side!=='seller' || !Number.isInteger(price) || price<f.low-10000 || price>f.high+20000) {
        return { result:'invalid' };
      }
      if (price<f.reserve) return { result:'ownerDeclined' };
      this.day.offers++;
      this.addTime(41);
      r.log ||= [];
      r.log.push({ by:'you',amount:price });
      if (price<=f.limit) {
        r.log.push({ by:'buyer',amount:price,kind:'accept' });
        return { result:'accepted',price,...this.contract(price,0) };
      }
      r.patience=(Number.isFinite(r.patience)?r.patience:2)-1;
      if (r.patience<=0) {
        return this.loseDeal('The buyer moved on after the second counter.',-4);
      }
      r.incoming=Math.min(f.limit,Math.round((r.incoming+price)/2/250)*250);
      r.log.push({ by:'buyer',amount:r.incoming,credit:r.buyerCosts });
      return { result:'countered',incoming:r.incoming };
    }

    get negotiationDifficulty(){return this.state.ledger.findLast(l=>l.kind==='difficulty')?.item||'Standard';}

    setDifficulty(level){
      if(!['Standard','Tough','Cutthroat'].includes(level)||this.record.round || level===this.negotiationDifficulty)return;
      if(level!=='Standard' && Number.isFinite(this.record.decisionAt))this.record.decisionAt=Math.min(this.record.decisionAt,(this.day.index+1)*DAY+17*60);
      this.state.ledger.push({kind:'difficulty',label:'Negotiation difficulty',item:level,amount:0,day:this.state.minute});
      this.refreshDeals();
    }

    get sellerStyle() {
      const personalities=['Firm','Sentimental','Investor','Flexible','Relocating'];
      return personalities[(files.indexOf(this.file)+(this.state.deals[this.file.id]?.gen||0))%personalities.length];
    }

    get sellerMood(){
      const r=this.record,last=r.log?.filter(l=>l.by==='you').at(-1);
      if(!last)return ND.clamp(52+(r.moodBonus||0),0,100);
      const distance=(last.amount-(last.credit||0)-this.reserve())/Math.max(1,this.file.list);
      return ND.clamp(Math.round(61+distance*450-(r.lowballCount||0)*7+(r.moodBonus||0)),0,100);
    }

    mentorPrice(){
      const r=this.record,round=Math.min((r.round||0)+1,3);
      if(r.final)return r.counter;
      return Math.min(this.file.limit,Math.max(r.competition?.amount||0,Math.min(r.sellerAsk??Infinity,this.reserve()+[3000,1500,0][round-1])));
    }

    get moodReason(){
      return {Firm:'The seller has a firm payoff amount on the current mortgage.',
        Flexible:'An extra week on the market would interfere with the move.',
        Sentimental:'The seller raised a family here and wants to know the home will be cared for.',
        Investor:'Carrying costs keep climbing while financing is uncertain.',
        Relocating:'The seller has already accepted a job out of town and needs a clear move date.'}[this.sellerStyle];
    }

    sellerMove() {
      const style=this.sellerStyle,terms=this.record.offerTerm;
      return {Firm:.28,Flexible:.55,Sentimental:terms==='Personal letter'?.53:.31,
        Investor:terms==='Proof of funds'?.55:.32,Relocating:terms==='Quick close'?.58:terms==='Flexible closing date'?.53:.33}[style];
    }

    reserve() {
      return this.file.reserve+(this.event.id==='bidding'?1250:0);
    }

    offer(price, credit, escalation=0) {
      const f = this.file;
      const r = this.record;
      if (r.stage!=='offer' || f.side==='seller' || !Number.isInteger(price) || price < f.low - 40000 || price > f.limit ||
        ![0,1500,3000].includes(credit)) return { result:'invalid' };
      if(f.brief?.title==='Backup buyer' && !r.primaryReleased)return {result:'invalid',reason:'Arrange the backup and wait for the primary contract release.'};
      if(f.loan && f.loan!=='Cash' && (!r.loanReady || r.preapprovalUntil<this.state.minute))return {result:'invalid',reason:'The buyer needs a current preapproval. See financing on the Deal tab.'};
      if(r.competition && !r.competition.responded){
        if(Number.isInteger(escalation) && escalation>=price && escalation<=f.limit && price-credit<=r.competition.amount){
          const adjusted=Math.min(escalation,r.competition.amount+credit+250);
          if(adjusted>price){r.escalation={base:price,cap:escalation,used:adjusted};price=adjusted;}
        }
        if(price-credit<r.competition.amount)return {result:'outbid',amount:r.competition.amount};
        r.competition.responded=true;
      }
      if(r.offerTerm==='Personal letter' && !r.letterEarned){this.trust(1,'You included your buyer’s personal note.');r.letterEarned=true;}
      delete r.counterCredit;
      r.attempt++;
      this.day.offers++;
      this.addTime(18);
      if(r.stage==='lost')return {result:'walked',reason:r.outcome,lost:4};
      const reserve=this.reserve();
      const net=price-credit;
      r.log ||= [];
      r.log.push({ by:'you',amount:price,credit });
      if (r.final && net<r.counter) {
        return this.loseDeal('The seller let their final counter expire and moved on.',-7);
      }
      r.round=(r.round||0)+1;
      const round=Math.min(r.round,3);
      const ask=Number.isFinite(r.sellerAsk) ? r.sellerAsk : f.list+(this.event.id==='bidding'?1250:0);
      const margin=Math.max(0,[3000,1500,0][round-1]-(r.financing==='waive'?900:0));
      if (net>=reserve+margin || net>=ask) {
        if (round>1) {
          const reason=net<ask?'The improved net meets the seller’s target before the decision deadline.':'You met the seller’s asking terms.';
          r.log.push({by:'seller',amount:price,credit,kind:'accept',reason});
          return {result:'accepted',reason,...this.contract(price,credit)};
        }
        r.counter=price;r.counterCredit=credit;r.sellerAsk=net;r.stage='counter';
        r.log.push({by:'seller',amount:price,credit,kind:'confirm'});
        return {result:'counter',counter:price};
      }
      const lowball=net<reserve-f.list*.08;
      if(lowball){
        r.lowballCount=(r.lowballCount??(r.lowball?1:0))+1;r.lowball=true;
        if(r.lowballCount>=3)return this.loseDeal('The seller ended negotiations after three low offers.',-8);
      }
      const floor=reserve+[1500,0,0][round-1];
      const prior=r.log.filter(line=>line.by==='you').at(-2);
      const concession=prior?Math.max(0,net-(prior.amount-(prior.credit||0))):0;
      const gap=Math.max(0,ask-net);
      const tempo=(round>=3?Math.max(.5,this.sellerMove()):this.sellerMove())*(.83+this.sellerMood/300);
      const move=Math.min(gap*.78,Math.max(gap*tempo,concession*.65))*(this.negotiationDifficulty==='Standard'?1:.68);
      const next=lowball?ask:Math.max(floor,ask-move);
      const counter=Math.min(f.limit,Math.round(next/250)*250);
      if (counter<=net) return { result:'accepted',...this.contract(price,credit) };
      r.sellerAsk=counter;
      r.counter=counter;
      r.final=round>=3;
      r.stage='counter';
      r.log.push({ by:'seller',amount:counter,kind:r.final?'final':lowball?'hold':'' });
      return { result:lowball?'firm':'counter',counter,final:r.final };
    }

    loseDeal(reason, points = 0) {
      const r = this.record;
      if (!['offer','counter','inspection','sign'].includes(r.stage)) return null;
      const lost = -this.trust(points,reason);
      if(!r.withdrawnForTrust)this.day.lost++;
      r.stage = 'lost';
      r.outcome = reason;
      const ledger=this.state.ledger;
      ledger.push({kind:'lost-listing',label:this.file.client+' · Split Pine took the listing',item:this.file.id,trust:-lost,amount:0,day:this.state.minute});
      r.outcome+=' Split Pine took the listing.';
      r.nextAt = this.nextWorkday;
      return { result:'walked',lost,reason:r.outcome };
    }

    acceptCounter() {
      const r = this.record;
      if (r.stage!=='counter') return null;
      if (this.file.side!=='seller') {
        r.log?.push({by:'you',amount:r.counter,kind:'accept'});
        return this.contract(r.counter,r.counterCredit||0);
      }
      if (r.incoming-r.buyerCosts<this.file.reserve) {
        r.rejectedIncoming = true;
        return null;
      }
      r.log?.push({by:'you',amount:r.incoming,credit:r.buyerCosts,kind:'accept'});
      return this.contract(r.incoming,r.buyerCosts);
    }

    offerTrust(price,credit) {
      const net=price-credit;
      const gap=this.file.side==='seller'?this.file.limit-net:net-this.reserve();
      return gap<=1000?6:gap<=3000?2:-Math.min(15,Math.round((gap-3000)/700));
    }

    offerRead(price,credit=0) {
      if (!Number.isInteger(price)) return 'Enter a price to preview how this offer is likely to land.';
      if (price>this.file.limit) return 'This price is over the buyer’s approval. Reduce it before you submit.';
      const net=price-credit,band=Math.floor(this.reserve()/5000)*5000;
      if (net<band) return 'Seller net sits below the advisor range. Expect a counter, or a walk-away if you stay this low.';
      if (net>band+5000) return 'Seller net sits above the advisor range. The seller may accept, and your buyer may overpay.';
      return 'Seller net sits in the advisor range. The seller can still counter, so leave room for the next round.';
    }

    contract(price, credit) {
      const f = this.file;
      const r = this.record;
      r.price = price;
      r.credit = credit;
      r.stage = 'inspection';
      if(f.loan){r.contractAt=this.state.minute;r.loanDays=({Cash:7,Conventional:30,FHA:45,VA:35})[f.loan];}
      r.inspectAt = this.nextWorkday+2*60;
      if(f.side!=='seller')r.remorseAt=this.nextWorkday;
      const points = this.offerTrust(price,credit);
      const delta = this.trust(points,points>0?'The agreed price worked in your client’s favor.':'The negotiated price left value on the table.');
      if(r.log?.length)r.log.at(-1).trustDelta=delta;
      r.dealScore = { delta };
      return { delta };
    }

    get creditSupported() {
      const r = this.record;
      return this.file.side==='seller' || r.inspectionPrepared || !Array.isArray(r.flags) ||
        this.file.notes.some((note)=>note[3] && r.flags.includes(note[0]));
    }

    prepareInspection(item) {
      const r = this.record;
      if (r.stage!=='inspection' || r.inspectionBriefed) return null;
      const note = this.file.notes.find((entry)=>entry[0]===item);
      if (!note) return null;
      r.inspectionBriefed = true;
      r.inspectionPrepared = Boolean(note[3]);
      this.addTime(9);
      if (r.inspectionPrepared) this.trust(3,'You briefed Riley on a significant concern.');
      return { prepared:r.inspectionPrepared, reason:note[4] };
    }

    get inspectionMinutes(){
      const normal=Math.max(7,(this.perk.inspectionTime??28)-(this.event.id==='contractor'?9:0));
      return Math.max(1,normal-(this.owns('assistant')?10:0)-(this.record.lizHelp || this.relationship('liz')==='Trusted'?5:0));
    }

    inspection(decision) {
      const r = this.record;
      const partial=Number.isInteger(decision) && decision>0 && decision<=Math.min(this.repairCredit,r.inspectionOffer||this.repairCredit);
      if (r.stage!=='inspection' || !r.inspectionWalk || this.state.minute<r.inspectAt ||
          (!partial && !['as-is','full','counter','repair'].includes(decision)) || (decision==='counter' && !r.inspectionOffer) ||
          (decision==='full' && r.inspectionOffer)) return null;
      const credit = this.repairCredit;
      if ((decision==='full' || (partial && decision>credit/2 && !r.inspectionOffer)) && credit && !this.creditSupported) {
        r.inspectionOffer = Math.max(1,Math.round(credit*.5));
        this.addTime(12);
        this.trust(-3,'The request lacked evidence for the full credit.');
        return r.stage==='lost'?{lost:true}:{counter:r.inspectionOffer};
      }
      const repair=decision==='repair';
      if(repair && !credit)return null;
      if(repair){r.repairRounds=(r.repairRounds||0)+1;this.addTime(12);}
      const agreed = partial?decision:decision==='full' ? credit : decision==='counter' ? r.inspectionOffer : 0;
      this.addTime(this.inspectionMinutes);
      r.credit += agreed;
      r.inspectionCredit=agreed;
      r.inspection = repair?'Seller signed a written repair agreement':agreed ? 'Seller credit confirmed in writing' : 'Buyer accepted condition after review';
      if(r.disclosure!=='full')this.trust(repair?5:agreed ? 5 : credit && this.file.side!=='seller' ? -3 : 3,
        repair?'You secured a written repair commitment.':agreed ? 'You secured a documented repair credit.' : credit && this.file.side!=='seller' ? 'The buyer took on the repair cost.' : 'You resolved the inspection terms.');
      this.day.inspections++;
      if(r.stage==='lost')return {lost:true};
      r.stage = 'title';
      return { agreed };
    }

    startInspection() {
      if (this.record.stage!=='inspection' || !Number.isFinite(this.record.inspectAt) || this.state.minute<this.record.inspectAt) {
        return false;
      }
      this.record.inspectionWalk = true;
      return true;
    }

    appraisalRisk(price){
      return ND.clamp((price-this.file.low)/(Math.max(1,this.file.high-this.file.low))*.55,0,.85);
    }

    appraisal(){
      const r=this.record;
      if(r.appraisal)return r.appraisal;
      const middle=(this.file.low+this.file.high)/2;
      const low=ND.rng(this.state.seed ^ this.file.list ^ Math.floor(r.inspectAt))()<this.appraisalRisk(r.price);
      const value=low?Math.max(0,Math.min(r.price-250,Math.round((middle+r.price*.98)/500)*250)):r.price;
      return r.appraisal={value,cleared:value>=r.price};
    }

    checkClosingFile(key){
      const r=this.record;
      if(r.stage!=='title' || !['title','financing','insurance'].includes(key))return false;
      if(key==='title' && r.homeSaleDue && !r.homeSold)return false;
      if(key==='financing' && this.file.loan && !r.loanReady)return false;
      if(key==='title' && this.file.brief?.title==='Local business owner' && !r.zoning)return false;
      if(key==='financing' && (this.file.brief?.loan==='VA' && this.record.vaSteps?.length!==3 || !this.appraisal().cleared))return false;
      r.clearance??=[];
      if(r.clearance.includes(key))return false;
      if(key==='financing' && r.financing==='waive' && ND.rng(this.state.seed ^ this.file.list ^ Math.floor(r.inspectAt))()<.15){
        r.stage='lost';r.outcome='Funding fell through after the financing contingency was waived.';r.nextAt=this.nextWorkday;this.day.lost++;this.trust(-5,r.outcome,r);return false;
      }
      r.clearance.push(key);
      this.addTime(key==='insurance'?Math.max(1,(this.perk.titleTime??31)-20):10);return true;
    }

    title(later=false) {
      const r = this.record;
      if (r.stage!=='title' || !['title','financing','insurance'].every(k=>r.clearance?.includes(k))) return false;
      r.stage = 'sign';
      const today = this.day.index*DAY+(this.perk.closeEarlier ? 14 : 15)*60;
      r.closeAt = this.state.minute+20 <= today ? today : this.nextWorkday+2*60;
      if(r.luxuryStart)r.closeAt=Math.max(r.closeAt,r.luxuryStart+14*DAY);
      if(r.loanDays)r.closeAt=Math.max(r.closeAt,(Math.floor(r.contractAt/DAY)+r.loanDays)*DAY+15*60);
      if(later)r.closeAt+=this.file.brief?.title==='Snowbird'?7*DAY:DAY;
      if(r.incident?.type==='cold' && r.incident.stage==='waiting' && this.state.minute>=Math.floor(r.closeAt/DAY)*DAY-360)this.refreshDeals();
      r.closingPreference=later?'Extra preparation day for the buyer':'Earliest available slot for the seller';
      this.day.titles++;
      return true;
    }

    reviewClosing(credit) {
      const r = this.record;
      if (r.stage!=='sign') return false;
      if (r.closingReviewed) return true;
      if(credit!==r.credit){this.addTime(5);this.trust(-1,'A settlement credit mismatch needed correction.');return false;}
      this.addTime(6);
      r.closingReviewed = true;
      return true;
    }

    payout(price=this.record.price, trust=this.record.trust, file=this.file, record=this.record) {
      const earningBase=file.side==='seller'?price:Math.min(price,file.reserve);
      const gross=Math.max(0,earningBase)*file.fee*(file.category==='Foreclosure'?1.15:1)*(record.lakefront?1.20:1)*(record.quality===5?1.10:1)*(record.joint?.5:1)*(record.showcase?3+Math.min(2,(record.showcase-1)*.5):1);
      const commission=Math.round(gross*.70*(record.backupActivated?1.10:1)*(record.contest?.status==='won'?1.10:1));
      const patient=Number.isFinite(record.lastClientUpdate) && this.state.minute-record.lastClientUpdate<=300;
      const bonus=Math.round(gross*(trust>=90?.10:trust>=80?.06:trust>=70?.03:0)*(patient?2:1));
      const withheld=Math.round(commission*.20);
      return {commission,bonus,withheld,spendable:commission+bonus-withheld};
    }

    close() {
      const r = this.record;
      if (r.stage!=='sign' || !r.closingReviewed || !Number.isFinite(r.closeAt) || this.state.minute<r.closeAt) return null;
      if(r.luxuryStart && (r.luxuryVisits?.length||0)<3)return null;
      if(r.luxuryStart)this.state.ledger.push({kind:'luxury-finale',label:'Three previews and the luxury gala closing',site:this.file.id,amount:0,day:this.state.minute});
      if(r.closingGift && r.closingGift===this.giftPreference() && !r.giftDelivered){r.giftDelivered=true;this.trust(3,'You chose a closing gift that suits the client.');}
      const beforeRank=this.rankIndex;
      this.addTime(45);
      const { commission,bonus,withheld,spendable:earned } = this.payout();
      const cashBefore = this.state.cash;
      let repaid=0;
      for(const advance of this.state.ledger.filter(l=>l.kind==='commission-advance' && l.remaining>0)){
        const payment=Math.min(earned-repaid,advance.remaining);
        advance.remaining-=payment;repaid+=payment;
      }
      this.state.cash += earned-repaid;
      if(repaid)this.state.ledger.push({kind:'advance-repayment',label:'Commission advance repayment',amount:-repaid,day:this.state.minute});
      this.state.ledger.push({ label:this.file.client+' closing',amount:commission,day:this.state.minute });
      if (bonus) this.state.ledger.push({ label:this.file.client+' trust bonus',amount:bonus,day:this.state.minute });
      if(withheld)this.state.ledger.push({kind:'tax-hold',label:'Quarterly tax reserve · '+this.file.client,amount:-withheld,day:this.state.minute});
      this.day.closings++;
      r.stage = 'closed';
      r.nextAt = this.nextWorkday+(this.owns('marketing') && ['cabin','duluth'].includes(this.file.id)?2:4)*DAY;
      this.state.totalClosed = (this.state.totalClosed||0)+1;
      this.state.volume = (this.state.volume||0)+r.price;
      const f = this.file;
      this.state.ledger.push({kind:'moving-day',label:'Moving day · '+f.client,client:f.client,site:f.id,trust:r.trust,price:r.price,at:this.state.minute+7*DAY,amount:0,day:this.state.minute});
      if(r.revealed){
        this.state.ledger.push({kind:'press-clipping',label:'Northland radio host buys a lake home',body:f.client+' celebrated the closing with five listeners looking for an agent.',amount:0,day:this.state.minute});
        for(let i=0;i<5;i++)this.state.ledger.push({kind:'client-referral',label:'Radio listener '+(i+1),source:f.id,from:f.client+'’s listener '+(i+1),amount:0,day:this.state.minute});
      }
      if(f.season==='spring')this.state.ledger.push({kind:'planting-day',label:'Planting day with '+f.client,site:f.id,client:f.client,day:this.state.minute,amount:0});
      if(f.season==='fall')this.state.ledger.push({kind:'campfire-party',label:'Campfire at '+f.client+'’s cabin',site:f.id,client:f.client,day:this.state.minute,amount:0});
      if(f.season==='summer')this.state.ledger.push({kind:'dock-party',label:f.client+' invited the office to a dock party',site:f.id,client:f.client,day:this.state.minute,amount:0});
      if(this.totalClosed===3 && !this.state.ledger.some(l=>l.kind==='luxury-invite')){
        this.state.ledger.push({kind:'luxury-invite',label:'Chapter 4 · Invitation to list a luxury home',amount:0,day:this.state.minute});
      }
      const week=Math.floor(this.day.index/7);
      if(this.state.ledger.filter(l=>l.kind==='moving-day' && Math.floor(l.day/(7*DAY))===week).length>=3 && !this.state.ledger.some(l=>l.kind==='broker-praise' && l.week===week)){
        this.state.ledger.push({kind:'broker-praise',week,label:'Three closings in one week',amount:0,day:this.state.minute});this.trustUpdates.push('Your broker commended three closings this week.');
      }
      if(r.trust>=75){const quote=r.flags?.length?'They documented the problem before it became our problem.':'They explained every number before we signed.';
        this.state.ledger.push({kind:'testimonial',client:f.client,quote,label:'Client testimonial',amount:0,day:this.state.minute});}
      if(this.totalClosed===1)this.state.ledger.push({kind:'family-drawing',label:'A drawing of the office from home',amount:0,day:this.state.minute});
      const stars=ND.clamp(Math.ceil(r.trust/20),1,5);
      this.state.ledger.push({kind:'client-review',label:f.client+' reviewed North Desk',client:f.client,site:f.id,stars,trust:r.trust,day:this.state.minute,amount:0});
      if((r.price>=350000 || r.contest?.status==='won') && !this.state.ledger.some(l=>l.kind==='rival-apology'))this.state.ledger.push({kind:'rival-apology',label:'A call from Alex Reed',amount:0,day:this.state.minute});
      if(r.showcase)this.state.ledger.push({kind:'press-clipping',label:'North Desk closes Northland showcase',body:f.client+' completed a showcase transaction at '+money(r.price)+'.',amount:0,day:this.state.minute});
      if(r.price>=350000)this.state.ledger.push({kind:'radio-invite',label:'Local radio interview · '+f.client,client:f.client,answers:[],amount:0,day:this.state.minute});
      const referralOdds=r.trust>=90?.80:r.trust>=75?.30:.05;
      const referralEarned=ND.rng(this.state.seed ^ Math.imul(this.totalClosed,0x9e3779b1))()<referralOdds;
      if(referralEarned)this.state.ledger.push({kind:'client-referral',label:'New referral from '+f.client,source:f.id,from:f.client,amount:0,day:this.state.minute});
      for(const rank of careerRanks.slice(beforeRank+1,this.rankIndex+1))this.state.ledger.push({kind:'promotion',label:rank.title,unlock:rank.unlock,day:this.state.minute,amount:0});
      return { id:f.id,client:f.client,side:f.side,photo:f.photo,price:r.price,list:f.list,credit:r.credit,commission,bonus,
        earned:earned-repaid,withheld,repaid,referralOdds,referralEarned,trust:r.trust,cashBefore,cashAfter:this.state.cash,totalClosed:this.state.totalClosed,
        volume:this.state.volume,nextAt:r.nextAt,promotions:careerRanks.slice(beforeRank+1,this.rankIndex+1) };
    }

    logTravelTime(minutes){
      if(!(minutes>0))return;
      const day=this.day.index,book=this.state.ledger;
      let entry=this.travelEntry;
      if(!entry || Math.floor(entry.day/DAY)!==day || !book.includes(entry)){
        entry=book.find(line=>line.kind==='travel-time' && Math.floor(line.day/DAY)===day);
        if(!entry){entry={kind:'travel-time',label:'Driving minutes',amount:0,item:'0',day:this.state.minute};book.push(entry);}
        this.travelEntry=entry;
      }
      entry.item=String((Number(entry.item)||entry.amount||0)+minutes);entry.amount=0;
    }

    weeklyMileage() {
      const period = Math.floor(this.day.index/7)-1;
      if(period<0)return null;
      const miles=this.mileageReport().filter(row=>Math.floor(row.day/7)===period).reduce((n,row)=>n+row.miles,0);
      const paid=this.state.ledger.some(line=>line.kind==='mileage-allowance' && line.week===period);
      return {period,miles,amount:miles>=50?Math.min(50,Math.floor(miles/5)):0,paid};
    }

    settleWeeklyGoal(day=this.day.index){
      const week=Math.floor(day/7),entries=this.state.ledger;
      if(entries.some(l=>l.kind==='weekly-closing' && l.week===week) || !entries.some(l=>l.kind==='moving-day' && Math.floor(l.day/(7*DAY))===week))return false;
      this.state.cash+=200;entries.push({kind:'weekly-closing',label:'Weekly closing goal',week,amount:200,day:this.state.minute});
      this.trustUpdates.push('One closing this week · $200 bonus deposited.');return true;
    }

    get goalStreak(){
      const paid=new Set(this.state.ledger.filter(l=>l.kind==='daily-goals').map(l=>Math.floor(l.day/DAY)));
      let day=this.day.index;if(!paid.has(day))day--;
      let streak=0;while(paid.has(day--))streak++;return streak;
    }

    awardDailyGoals(){
      const day=this.day;
      if(day.goalsPaid || !this.dailyGoals(day).every(g=>g.count===g.target))return false;
      day.goalsPaid=true;this.state.cash+=50;
      this.state.ledger.push({kind:'daily-goals',label:'Three daily goals · streak point',amount:50,day:this.state.minute});
      if(this.goalStreak>0 && this.goalStreak%7===0){
        this.state.cash+=250;this.state.ledger.push({kind:'streak-badge',label:'Seven-day streak badge',amount:250,day:this.state.minute});
        this.trustUpdates.push('Seven-day goal streak badge · $250!');
      }
      this.trustUpdates.push('All three daily goals complete · +$50 and one streak point.');return true;
    }

    dailyGoals(day=this.day){
      const sets=[[['files',1,'Accept a client file'],['observations',2,'Log two walkthrough observations'],['offers',1,'Submit an offer']],
        [['miles',1,'Drive one mile'],['inspections',1,'Finish an inspection'],['trust',3,'Earn three net client trust']],
        [['files',1,'Pick up a new file'],['showings',1,'Attend or cover a showing'],['observations',2,'Log two walkthrough observations']]];
      return sets[day.index%sets.length].map(([key,target,label])=>({label,target,count:Math.max(0,Math.min(target,Math.floor(day[key]||0)))}));
    }

    monthlyRecords(){
      const rows=new Map();
      for(const line of this.state.ledger){
        const index=Math.floor(line.day/(30*DAY));
        if(!rows.has(index))rows.set(index,{index,closed:0,volume:0,trust:0,income:0,expenses:0});
        const row=rows.get(index);
        if(line.kind==='moving-day'){row.closed++;row.volume+=line.price||0;row.trust+=line.trust||0;}
        if(!['opening','fund-transfer'].includes(line.kind) && Number.isFinite(line.amount)){if(line.amount>=0)row.income+=line.amount;else row.expenses-=line.amount;}
      }
      return [...rows.values()].sort((a,b)=>b.closed-a.closed || b.volume-a.volume || a.index-b.index);
    }

    sendHolidayCards(){
      const year=Math.floor(this.day.index/360);
      if(Math.floor(this.day.index/30)%12!==11 || !this.sphere.length || this.state.cash<50 || this.state.ledger.some(l=>l.kind==='holiday-mail' && l.year===year))return false;
      this.state.cash-=50;this.state.ledger.push({kind:'holiday-mail',label:'Holiday cards to '+this.sphere.length+' past clients',year,amount:-50,day:this.state.minute});return true;
    }

    sendBirthdayCard(client){
      const contact=this.sphere.find(l=>l.client===client),year=Math.floor(this.day.index/360);
      if(!contact || contact.cardYear===year || this.state.cash<5)return false;
      contact.cardYear=year;this.state.cash-=5;
      this.state.ledger.push({kind:'birthday-card',label:'Birthday card · '+client,amount:-5,day:this.state.minute});
      if(ND.rng(this.state.seed^Math.floor(contact.day)^Math.imul(year+1,6733))()<.35)this.state.ledger.push({kind:'client-referral',label:'Birthday card referral',from:client,source:contact.site,amount:0,day:this.state.minute});
      return true;
    }

    pastClientCall(client){
      const contact=this.sphere.find(l=>l.client===client),week=Math.floor(this.day.index/7);
      if(!contact || contact.lastCallWeek===week)return null;
      contact.lastCallWeek=week;this.addTime(10);
      const probability=ND.clamp((contact.trust||50)/125-.15,.1,.65),received=ND.rng(this.state.seed^Math.floor(contact.day)^Math.imul(week+1,9137))()<probability;
      if(received)this.state.ledger.push({kind:'client-referral',label:'Past client check-in referral',from:client,source:contact.site,amount:0,day:this.state.minute});
      return received;
    }

    get sphere(){
      const latest=new Map();
      for(const line of this.state.ledger)if(line.kind==='moving-day')latest.set(line.client,line);
      return [...latest.values()].reverse();
    }

    careerStats(){
      const entries=this.state.ledger.filter(l=>l.kind==='moving-day'),priced=entries.filter(l=>Number.isFinite(l.price));
      const dates=[...new Set(entries.map(l=>Math.floor(l.day/DAY)))].sort((a,b)=>a-b);
      let longest=0,run=0,prior=-2;
      for(const day of dates){run=day===prior+1?run+1:1;longest=Math.max(run,longest);prior=day;}
      return {closed:this.totalClosed,volume:this.state.volume||0,trust:entries.length?Math.round(entries.reduce((sum,l)=>sum+l.trust,0)/entries.length):null,best:priced.sort((a,b)=>b.price-a.price)[0],longest};
    }

    stockMarket(week=Math.floor(this.day.index/7)){
      const companies=[['mill','Range Timber',42],['marine','Pokegama Marine',28],['freight','North Shore Freight',65]];
      return companies.map(([id,name,base],i)=>{
        const quote=w=>Math.max(5,Math.round(base*(.78+.42*ND.rng(this.state.seed^Math.imul(w+1,2654435761)^((i+1)*317))())));
        const count=this.state.ledger.reduce((sum,l)=>l.kind==='stock-trade' && l.item===id?sum+l.shares:sum,0);
        return {id,name,price:quote(week),prior:week?quote(week-1):base,count};
      });
    }

    tradeStock(id,shares){
      if(!Number.isSafeInteger(shares) || !shares)return false;
      const stock=this.stockMarket().find(s=>s.id===id);
      if(!stock || stock.count+shares<0 || shares>0 && stock.price*shares>this.state.cash)return false;
      const amount=-stock.price*shares;this.state.cash+=amount;
      this.state.ledger.push({kind:'stock-trade',item:id,label:(shares>0?'Buy ':'Sell ')+stock.name,shares,price:stock.price,amount,day:this.state.minute});return true;
    }

    fundBalance(fund){
      return this.state.ledger.filter(l=>['fund-transfer','fund-interest'].includes(l.kind) && l.item===fund).reduce((sum,l)=>sum+(l.principal||0),0);
    }

    transferFund(fund,deposit){
      if(!['investment','rainy-day'].includes(fund) || !Number.isSafeInteger(deposit) || !deposit || deposit>this.state.cash && deposit>0 || -deposit>this.fundBalance(fund))return false;
      this.state.cash-=deposit;this.state.ledger.push({kind:'fund-transfer',item:fund,principal:deposit,label:fund+' · '+(deposit>0?'deposit':'withdrawal'),amount:-deposit,day:this.state.minute});return true;
    }

    get savingsGoal(){
      return this.state.ledger.findLast(line=>line.kind==='savings-goal');
    }

    setSavingsGoal(target){
      if(!Number.isSafeInteger(target) || target<=Math.max(0,this.state.cash) || target>100000000)return false;
      this.state.ledger.push({kind:'savings-goal',label:'Savings target · '+money(target),target,amount:0,day:this.state.minute});
      return true;
    }

    awardSavingsGoal(){
      const goal=this.savingsGoal;
      if(!goal || goal.met || this.state.cash<goal.target)return false;
      goal.met=true;
      const prior=this.state.ledger.filter(l=>l.kind==='savings-bonus');
      if(prior.some(l=>goal.target<=l.target+50))return false;
      this.state.cash+=50;this.state.ledger.push({kind:'savings-bonus',label:'Savings milestone · '+money(goal.target),target:goal.target,amount:50,day:this.state.minute});
      return true;
    }

    get taxReserve(){
      return this.state.ledger.reduce((balance,line)=>line.kind==='tax-hold'?balance-line.amount:line.kind==='tax-payment'?balance-(line.reserved||0):balance,0);
    }

    loanBalance(item){
      const initial={vehicle:3000,licence:1500}[item]||0;
      const payments=this.state.ledger.filter(l=>l.kind==='monthly-bill' && l.item===item);
      return Math.max(0,initial+payments.reduce((n,l)=>n+l.amount,0));
    }

    monthlyBill(item,label,amount){
      const day=this.day.index;if(day===0 || day%30!==0 || amount<=0)return;
      const state=this.state,month=day/30;
      if(state.ledger.some(line=>line.kind==='monthly-bill' && line.item===item && line.month===month))return;
      state.cash-=amount;state.ledger.push({kind:'monthly-bill',item,label,month,amount:-amount,day:day*DAY});
    }

    mileageReport() {
      const days = new Map();
      const row = day => {
        if (!days.has(day)) days.set(day,{day,miles:0,fuel:0,fees:0});
        return days.get(day);
      };
      for (const report of [...this.state.recaps,this.day]) {
        if(Number.isInteger(report.index))row(report.index).miles=report.miles||0;
      }
      for(const line of this.state.ledger){
        const day=Math.floor(line.day/DAY);
        if(line.label==='SUV fuel')row(day).fuel-=line.amount;
        if(line.kind==='local-ride'||line.label?.startsWith('Fast Travel · '))row(day).fees-=line.amount;
      }
      return [...days.values()].sort((a,b)=>b.day-a.day);
    }

    tripFuel(miles) { return Math.max(0,miles)*.36*({sedan:.5,'new-suv':.80,truck:1.18}[this.activeVehicle]||1)*(this.owns('tires')?.85:1)/(this.owns('tank')?1.25:1); }
    travelFee(miles){if(this.state.ledger.some(l=>l.item==='fare-voucher' && !l.used))return 0;const fare=miles<10?6:miles<=30?10:15;return this.activeVehicle==='sedan'?Math.ceil(fare/2):fare;}
    tripEstimate(miles){return {fare:this.travelFee(miles),fuel:this.tripFuel(miles),minutes:this.driveMinutes(miles)};}

    tripCondition(){
      const lines=this.state.ledger,i=lines.findLastIndex(l=>l.kind==='car-wash');
      return {washed:i>=0,trips:lines.slice(i+1).filter(l=>l.kind==='vehicle-trip').length};
    }

    carPresentation(record){
      if(this.tripCondition().trips>=5){this.trust(-1,'Arrived in a dirty vehicle after five trips.',record);return;}
      const last=this.state.ledger.findLast(l=>l.kind==='car-wash' || l.kind==='wash-bonus');
      if(last?.kind==='car-wash'){this.trust(1,'Arrived with a freshly washed vehicle.',record);this.state.ledger.push({kind:'wash-bonus',label:'Freshly washed arrival',amount:0,day:this.state.minute});}
    }

    get sunsetDrive(){const hour=this.state.minute%DAY/60;return hour>=18 && hour<20;}

    get hasFlat(){
      const last=this.state.ledger.findLast(l=>['flat-tire','spare-fitted','vehicle-repaired'].includes(l.kind) && (l.item||'suv')===this.activeVehicle);
      return last?.kind==='flat-tire';
    }

    get vehicleDamage(){
      const events=this.state.ledger,latest=events.findLastIndex(v=>v.kind==='vehicle-repaired' && v.item===this.activeVehicle);
      return Math.min(4,events.slice(latest+1).filter(v=>v.kind==='traffic-repair' && (v.item||'suv')===this.activeVehicle).length);
    }

    equipStyle(id){
      if(id!=='original' && (!id.startsWith('style-') || !this.owns(id)))return false;
      this.state.ledger.push({kind:'equipped-style',item:id,label:'Wardrobe change',day:this.state.minute,amount:0});return true;
    }

    get activeVehicle(){return this.state.ledger.findLast(l=>l.kind==='selected-car')?.item||'suv';}
    selectVehicle(id){
      if(!this.fleet.some(v=>v.id===id) || (id!=='suv' && !this.owns(id)) || this.activeVehicle===id)return false;
      const ledger=this.state.ledger,previous=ledger.findLast(l=>l.kind==='vehicle-fuel' && l.item===id);
      ledger.push({kind:'vehicle-fuel',label:'Parked vehicle fuel',item:this.activeVehicle,fuel:this.state.tank,amount:0,day:this.state.minute});
      this.state.tank=previous?.fuel??100;
      ledger.push({kind:'selected-car',label:'Selected '+this.fleet.find(v=>v.id===id).name,item:id,amount:0,day:this.state.minute});
      return true;
    }

    get roadWallet(){
      return this.state.ledger.reduce((n,line)=>n+(line.kind==='road-wallet'?(line.coins||0):0),0);
    }

    roadCoins(count,label){
      if(!count || this.roadWallet+count<0)return false;
      const s=this.state,last=s.ledger[s.ledger.length-1];
      if(last?.kind==='road-wallet' && last.label===label && Math.floor(last.day/DAY)===this.day.index)last.coins+=count;
      else s.ledger.push({kind:'road-wallet',label,coins:count,amount:0,day:s.minute});
      return true;
    }

    drive(meters, assisted = false, scenic = false) {
      const miles = meters * ND.MILES;
      if(!assisted && miles>0){
        let entry=this.state.ledger.find(l=>l.kind==='manual-odometer');
        if(!entry){entry={kind:'manual-odometer',miles:0,amount:0,label:'Manual driving mileage',day:this.state.minute};this.state.ledger.push(entry);}
        const before=Math.floor(entry.miles);entry.miles+=miles;
        const gained=Math.floor(entry.miles)-before;if(gained)this.roadCoins(gained*(this.sunsetDrive || scenic?2:1),scenic?'Scenic mileage · double road coins':this.sunsetDrive?'Sunset mileage · double road coins':'Mileage road coins');
      }
      this.state.mileage += miles;
      this.day.miles += miles;
      this.state.tank = Math.max(0,this.state.tank - this.tripFuel(miles));
      if(assisted){const minutes=this.driveMinutes(miles);this.logTravelTime(minutes);this.addTime(minutes);}
    }

    rideMinutes(miles) { return Math.ceil(this.driveMinutes(miles)*1.15)+8; }

    driveMinutes(miles) {
      return Math.max(3,miles*1.37*(this.perk.driveTime??1));
    }

    refill(station=false) {
      if(this.state.tank>=100)return 0;
      const fuel=this.fuelCost,delivery=station?0:this.deliveryFee,cost=fuel+delivery;
      if (cost <= 0 || cost > this.state.cash) return 0;
      this.state.cash -= cost;
      this.state.tank = 100;
      this.state.ledger.push({label:'SUV fuel',amount:-fuel,day:this.state.minute});
      if(!station)this.state.ledger.push({kind:'delivery',label:'Roadside fuel delivery',amount:-delivery,day:this.state.minute});
      this.addTime(8);
      return cost;
    }

    get floatAdjustment() {
      if (this.state.ledger.some((line)=>line.kind==='float-reconciled')) return undefined;
      return this.state.ledger.find((line)=>line.kind==='float-adjustment');
    }

    reconcileFloat() {
      const adjustment=this.floatAdjustment;
      if (!adjustment || this.state.cash<adjustment.amount) return 0;
      const amount=-adjustment.amount;
      this.state.cash+=amount;
      this.state.ledger.push({ label:'Expense float reconciled',amount,day:this.state.minute,kind:'float-reconciled' });
      return amount;
    }

    get availableAllowance() {
      if (this.state.ledger.some((line)=>['expense-allowance','float-adjustment'].includes(line.kind))) return 0;
      return this.perk.expenseAllowance || 0;
    }

    expenseAllowance() {
      const amount = this.availableAllowance;
      if (!amount) return 0;
      this.state.cash+=amount;
      this.state.ledger.push({label:'Approved field expense allowance',amount,day:this.state.minute,kind:'expense-allowance'});
      return amount;
    }

    goal(world) {
      const f = this.file;
      const r = this.record;
      const site = world.features[f.id];
      const desk = world.features.office;
      if (r.stage==='lead' && r.arcadeApproval) {
        return { title:'Accept the approved buyer file',detail:f.client+' · Open Deal on your phone.',point:null };
      }
      if (r.stage==='schedule' && Number.isFinite(r.missedAt)) {
        return { title:'Rebook the missed showing',detail:f.client+' · Open Deal on your phone.',point:null };
      }
      if (r.stage==='booked' && r.coveredBy) {
        return { title:this.role(r.coveredBy)+' is covering',detail:f.client+' · Notes due '+time(r.showAt+25,true)+'.',point:null };
      }
      const [title, detail, point] = {
        lead: ['Review the inquiry', this.role(f.staff) + ' left a file at Liz’s desk.', desk.entry],
        schedule: [f.side === 'seller' ? 'Book the listing visit' : 'Book the showing', site.name + ' · Open your phone to schedule.', site.entry],
        booked: ['Meet at the property', site.name + ' · ' + time(r.showAt, true), site.entry],
        tour: ['Walk through the property', r.notes.length + '/' + f.notes.length + ' observations logged.', site.entry],
        offer: f.side === 'seller' ? ['Price and publish the listing','Use your phone to review comparable sales.',site.entry] :
          ['Write the offer', 'Review the comps and buyer’s approval on your phone.', site.entry],
        market: ['Listing is live','First offer review · '+time(r.offerAt,true)+'.',null],
        counter: [f.side === 'seller' ? 'Review the buyer’s offer' : 'Review the seller’s counter', 'Open the deal on your phone.', site.entry],
        inspection: ['Attend the inspection', site.name + ' · ' + time(r.inspectAt, true), site.entry],
        title: ['Clear title and financing', 'Take the file to the North Desk.', desk.entry],
        sign: ['Close the transaction', 'North Desk · ' + time(r.closeAt, true), desk.entry],
        closed: [this.closed === files.length ? 'Every open file is closed' : 'Transaction closed',
          this.closed === files.length ? 'New leads land at '+time(Math.min(...files.map((file) => this.state.files[file.id].nextAt||Infinity)),true)+'. Keep exploring.' :
            'Open your phone to pick up another lead.', null],
        lost: ['File closed without a sale','Open Phone for another file. A new inquiry lands '+time(r.nextAt,true)+'.',null],
      }[r.stage];
      return { title, detail, point };
    }
  }

  Object.assign(ND, { eventForDay,coinValue:COIN_VALUE,careerRanks,files, visitors, Career, status, validSave, restore, persist, money, time });
})();
