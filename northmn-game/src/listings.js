'use strict';
(() => {
  const catalog = [
    ['cedar-court','Cedar Court bungalow','Grand Rapids','ramble',550,360],
    ['miners-porch','Miners’ porch house','Hibbing','range',-650,340]
  ];
  ND.marketHomes=catalog.map(([id,name,town,baseId,dx,dz],index)=>({
    id,name,town,baseId,dx,dz,index,week:index+1,minRank:0,number:String(120+index*17),
    type:['home','brick','cabin'][index%3],w:9.5+(index%4)*.55,d:8.8+(index%3)*.5,
    wallTone:['#d1c0a9','#b1937c','#a8aba0','#c3ae95','#9facaf'][index%5],
    hallX:[0,.85,-.8][index%3],partitionZ:[.63,-.42,1.15][index%3],priceScale:.9+(index%7)*.045
  }));
})();