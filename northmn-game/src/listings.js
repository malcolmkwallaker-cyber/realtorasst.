'use strict';
(() => {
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
  const kinds={'maple-step':'Duplex','northgate':'Townhouse','cedar-rise':'Condo','garden-lot':'Vacant land','range-shop':'Commercial storefront','virginia-grove':'Duplex','virginia-arch':'Condo'};
  ND.marketHomes=catalog.map(([id,name,town,baseId,dx,dz],index)=>({
    id,name,town,baseId,dx,dz,index,week:1+Math.floor((index<10?index:(index-10)%5)/3),minRank:({Duluth:1,Tower:2,Virginia:3})[town]||0,number:String(120+index*17),
    category:kinds[id]||({range:"Fixer",cabin:"Cabin",duluth:"Hillside house"})[baseId]||"Detached house",
    type:['home','brick','cabin'][index%3],w:9.5+(index%4)*.55,d:8.8+(index%3)*.5,
    wallTone:['#d1c0a9','#b1937c','#a8aba0','#c3ae95','#9facaf'][index%5],
    hallX:[0,.85,-.8][index%3],partitionZ:[.63,-.42,1.15][index%3],priceScale:.9+(index%7)*.045
  }));
})();