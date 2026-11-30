'use strict';
(() => {
  ND.marketSeason=day=>['winter','winter','spring','spring','spring','summer','summer','summer','fall','fall','fall','winter'][new Date(Date.UTC(2026,10,23+day)).getUTCMonth()];
  const catalog = [
    ['cedar-court','Cedar Court bungalow','Grand Rapids','ramble',550,360],
    ['miners-porch','Miners’ porch house','Hibbing','range',-650,340],
    ["quarry-row","Quarry row house","Hibbing","range",610,-830],
    ["itaska-court","Itasca courtyard bungalow","Grand Rapids","ramble",-560,790],
    ["birch-run","Birch Run cottage","Coleraine","cabin",630,410],
    ["maple-step","Maple Step duplex","Grand Rapids","hoyt",-1220,75],
    ["northgate","Northgate townhouse","Hibbing","ramble",750,690],
    ["cedar-rise","Cedar Rise condo","Grand Rapids","duluth",1010,-620],
    ["garden-lot","Garden Lane parcel","Coleraine","hoyt",-680,-410],
    ["range-shop","Range corner storefront","Hibbing","range",-490,-710],
    ["harbor-view","Harbor View flat","Duluth","duluth",-790,330],
    ["skyline-court","Skyline court house","Duluth","hoyt",950,-520],
    ["hillside-gable","Hillside gable","Duluth","range",660,450],
    ["north-pier","North Pier cottage","Duluth","cabin",-1230,-250],
    ["lakeside-terrace","Lakeside terrace","Duluth","ramble",220,-940],
    ["tower-landing","Landing cabin","Tower","cabin",-540,230],
    ["tower-main","Main Street gable","Tower","range",590,-210],
    ["tower-maples","Maples cottage","Tower","ramble",290,510],
    ["tower-garden","Garden court","Tower","hoyt",-820,-440],
    ["tower-hill","Hilltop bungalow","Tower","duluth",810,360],
    ["virginia-grove","Grove Avenue duplex","Virginia","ramble",620,-220],
    ["virginia-arch","Archway loft","Virginia","duluth",-550,370],
    ["virginia-birch","Birch garden home","Virginia","hoyt",-820,-330],
    ["virginia-west","West Range bungalow","Virginia","range",360,740],
    ["virginia-pond","Pondside cottage","Virginia","cabin",735,-705]
  ];
  ND.propertySurveys={
  "Duplex": [
    [
      "Shared entrance",
      "A split door closer leaves the common entry unlatched.",
      "Both unit entry doors latch independently."
    ],
    [
      "Separate meters",
      "The utility diagram shows both furnaces on a single unallocated meter.",
      "The utility diagram labels both units separately."
    ],
    [
      "Fire separation",
      "A service penetration in the shared separation lacks a firestop.",
      "The common wall penetrations have documented firestopping."
    ]
  ],
  "Townhouse": [
    [
      "Party wall",
      "A long crack crosses an attached party-wall return.",
      "The common-wall joint is intact."
    ],
    [
      "Association systems",
      "The water branch has no documented isolation valve for this unit.",
      "The association diagram shows the unit shutoff."
    ],
    [
      "Common drainage",
      "The shared downspout discharges at the adjoining foundation.",
      "The shared drain discharges downhill."
    ]
  ],
  "Condo": [
    [
      "Common entry",
      "The common entry buzzer fails to release for a visitor.",
      "The common entry and buzzer operate."
    ],
    [
      "Riser isolation",
      "A shared riser valve leaks where it enters the service chase.",
      "The unit shutoff has its annual service tag."
    ],
    [
      "Association reserve",
      "The reserve study lists an unfunded roof assessment.",
      "The reserve report includes the next roof cycle."
    ]
  ],
  "Vacant land": [
    [
      "Boundary survey",
      "The survey in the site office shows a fence across the parcel line.",
      "The posted boundary pins agree with the survey."
    ],
    [
      "Utilities plan",
      "The signed utility drawing omits the service easement for the proposed pad.",
      "The utility route has written access."
    ],
    [
      "Access and soils",
      "The soil report identifies seasonal saturation in the planned building area.",
      "The access and soil reports agree on a dry building envelope."
    ]
  ],
  "Commercial storefront": [
    [
      "Accessible entry",
      "The entrance threshold has a raised lip at the customer door.",
      "The customer entrance has a level transition."
    ],
    [
      "Electrical capacity",
      "The service schedule omits a dedicated circuit for the proposed tenant equipment.",
      "The tenant equipment fits within the documented service."
    ],
    [
      "Loading access",
      "The recorded loading easement ends before the rear service door.",
      "The signed plan grants access all the way to the service door."
    ]
  ]
};
  ND.propertySurveys["Lakefront"]=[["Shore access","The shared-access agreement leaves a strip between the lot and shore.","The property survey reaches the shore."],["Boat lift","The lift service notes identify frayed cables and a bent guide.","The boat lift has a current service record."],["Dock cribbing","One crib supporting the dock has tipped after ice-out.","The dock cribbing is level and pinned."]];
  ND.propertySurveys["Historic home"]=[["Plaster keys","Loose plaster moves behind the finish coat.","The original plaster is well bonded."],["Knob-and-tube wiring","An attic insulation invoice conflicts with the disclosed knob-and-tube circuit.","A permitted rewire is documented."],["Stone foundation","A displaced stone and open mortar bed admit water.","The stone foundation has continuous lime mortar."]];
  ND.propertySurveys["New construction"]=[["Builder punch list","An unfinished entry transition remains on the builder punch list.","The builder signed off the entry transition."],["Commissioning records","The mechanical startup sheet is unsigned.","The commissioning record is complete."],["Warranty walkthrough","The builder warranty packet excludes a settling window without explanation.","The written warranty includes the scheduled callback visit."]];
  ND.propertySurveys["Foreclosure"]=[["Winterization tag","The bank’s winterization tag predates a failed pressure test.","The bank file includes a verified pressure test."],["Supply condition","The disclosed freeze split has an improvised patch.","A licensed repair is documented in the bank file."],["Vacancy damage","Unrepaired storm damage has allowed water through the sill.","The vacant property is dry on inspection."]];
  ND.buyerBriefs={'cedar-court':{title:'First-time buyer',detail:'Walk me through the lender ceiling and the inspection contingency.'}};
  ND.buyerBriefs["northgate"]={"title":"Relocating family","detail":"We need to move before the school term. Which district serves this property?","days":14};
  ND.buyerBriefs["garden-lot"]={"title":"Downsizer","detail":"I want to build on one level. Leaving the house where we raised our family is the hard part."};
  ND.buyerBriefs["virginia-birch"]={"title":"Downsizer","detail":"One-level living matters. Can you find someone who will care for our old garden?"};
  ND.buyerBriefs["virginia-grove"]={"title":"Income investor","detail":"Show me the annual rent and projected operating return."};
  ND.buyerBriefs["tower-main"]={"title":"Veteran buyer","detail":"I am using my VA benefit. Can we talk through the eligibility and appraisal steps?","loan":"VA"};
  ND.buyerBriefs["cedar-rise"]={"title":"Single parent","detail":"I have a fixed monthly budget. Please check the distance to school before we book."};
  ND.nearestSchool=site=>{
    let closest=null;
    for(const [name,x,z,grades] of ND.schools){
      const distance=Math.hypot(site.x-x,site.z-z);
      if(!closest || distance<closest.distance)closest={name,grades,distance,miles:distance*ND.MILES};
    }
    return closest;
  };
  ND.buyerBriefs["maple-step"]={"title":"Remote worker","detail":"My workday needs reliable broadband and space for a video call."};
  ND.buyerBriefs["tower-maples"]={"title":"Snowbird","detail":"We arrive in fall and leave in spring. Pick a flexible closing and show the seasonal price."};
  ND.buyerBriefs["range-shop"]={"title":"Local business owner","detail":"My studio needs customer access and a legal place to live upstairs."};
  ND.buyerBriefs["tower-garden"]={"title":"Retired couple","detail":"We want the kitchen, bath and bedroom on one level, with a step-free approach."};
  ND.buyerBriefs["itaska-court"]={"title":"Starter-home couple","detail":"We are looking for our first home together and must stay below $200,000."};
  ND.buyerBriefs['tower-hill']={title:'Contingent buyer',detail:'Our purchase depends on selling our current home. Call our listing agent before the contingency expires.'};
  ND.buyerBriefs['virginia-west']={title:'Backup buyer',detail:'Another buyer has the primary contract. Please arrange a backup and tell me when the first file is released.'};
  ND.buyerBriefs['north-pier']={title:'Private appointment',detail:'Please keep my name off the public showing board until we meet.'};
  ND.buyerBriefs['virginia-arch']={title:'Demanding client',detail:'Please check in regularly. I want an update even when nothing has changed.'};
  ND.giftMenu=[{name:'Northland coffee',price:25},{name:'Garden tools',price:55},{name:'Lake map print',price:80},{name:'Workshop kit',price:100}];
  ND.areaProfile=site=>{
    const school=ND.nearestSchool(site),wide=site.road.segment.width>=9;
    const access=school?Math.max(1,Math.min(5,5-Math.floor(school.miles))):1;
    const safety=site.setback>=8?4:wide?2:3,walk=wide?2:site.town==='Duluth'?5:4;
    return {school,access,safety,walk};
  };
  ND.buyerBriefs['lakeside-terrace']={title:'Old teacher',detail:'The buyer recognizes you from a Northland classroom. They have kept the school photo all these years.'};
  ND.buyerBriefs['birch-run']={title:'Old friend',detail:'We used to walk to school together. Could you help me buy a home and practice negotiating?'};
  const kinds={'north-pier':'Lakefront',"miners-porch":"Foreclosure","skyline-court":"New construction","hillside-gable":"Historic home","tower-landing":"Lakefront",'maple-step':'Duplex','northgate':'Townhouse','cedar-rise':'Condo','garden-lot':'Vacant land','range-shop':'Commercial storefront','virginia-grove':'Duplex','virginia-arch':'Condo'};
  const bySeason={"spring":["Garden beds","Greenhouse bungalow","Orchard corner"],"summer":["Birch dock","Swimmers’ cove","Summer landing"],"fall":["Hunting camp","Tamarack retreat","Maple trail cabin"],"winter":["Ski trail cottage","Snowshoe bungalow","Winter hearth"]};
  for(const [season,names] of Object.entries(bySeason)){
    const group=Object.keys(bySeason).indexOf(season);
    names.forEach((name,i)=>catalog.push([season+'-'+i,name,['Grand Rapids','Hibbing','Coleraine'][i],season==='summer'||season==='fall'?'cabin':'ramble',(group-1.5)*810+1650,1300+i*415+group*190]));
  }
  ND.validatePack=rows=>{
    if(!Array.isArray(rows)||rows.length>24)throw Error('Use an array with at most 24 properties.');
    const ids=new Set();return rows.map(p=>{if(!p || !/^mod-[a-z0-9-]{1,40}$/.test(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>80||/[<>\u0000-\u001f]/.test(p.name)||!['Grand Rapids','Hibbing','Coleraine','Duluth','Tower','Virginia'].includes(p.town)||!['ramble','range','cabin','hoyt','duluth'].includes(p.baseId)||![p.dx,p.dz].every(v=>Number.isFinite(v)&&Math.abs(v)<=3500)||(p.client!==undefined&&(typeof p.client!=='string'||p.client.length>60||/[<>\u0000-\u001f]/.test(p.client))))throw Error('Check listing names, unique IDs, town, house base and offsets within 3,500 m.');ids.add(p.id);return {id:p.id,name:p.name.trim(),town:p.town,baseId:p.baseId,dx:p.dx,dz:p.dz,client:p.client?.trim()};});
  };
  let userHomes=[];try{userHomes=ND.validatePack(JSON.parse(localStorage.getItem('north-desk-custom-pack')||'[]'));}catch{}
  for(const h of userHomes)catalog.push([h.id,h.name,h.town,h.baseId,h.dx,h.dz]);
  ND.marketHomes=catalog.map(([id,name,town,baseId,dx,dz],index)=>({
    id,name,town,baseId,dx,dz,index,customClient:userHomes.find(h=>h.id===id)?.client,season:Object.keys(bySeason).find(s=>id.startsWith(s+'-')),week:1+Math.floor((index<10?index:(index-10)%5)/3),minRank:({Duluth:1,Tower:2,Virginia:3})[town]||0,number:String(120+index*17),
    oneLevel:['ramble','hoyt','cabin'].includes(baseId),internet:[25,100,250,500,1000][index%5],workspace:index%4!==0,category:kinds[id]||({range:"Fixer",cabin:"Cabin",duluth:"Hillside house"})[baseId]||"Detached house",
    type:['home','brick','cabin'][index%3],w:9.5+(index%4)*.55,d:8.8+(index%3)*.5,
    wallTone:['#d1c0a9','#b1937c','#a8aba0','#c3ae95','#9facaf'][index%5],
    hallX:[0,.85,-.8][index%3],partitionZ:[.63,-.42,1.15][index%3],priceScale:.9+(index%7)*.045
  }));
})();