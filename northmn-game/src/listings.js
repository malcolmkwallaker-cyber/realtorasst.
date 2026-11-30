'use strict';
(() => {
  const catalog = [
    ['cedar-court','Cedar Court bungalow','Grand Rapids','ramble',550,360],
    ['miners-porch','Miners’ porch house','Hibbing','range',-650,340]
  ];
  ND.marketHomes=catalog.map(([id,name,town,baseId,dx,dz],index)=>({
    id,name,town,baseId,dx,dz,index,week:index+1,minRank:0,number:String(120+index*17)
  }));
})();