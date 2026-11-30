'use strict';
(() => {
  const token=location.hash.slice(1),el=id=>document.getElementById(id);
  async function refresh(){
    if(!token){el('status').textContent='Open a spectator link from a player.';return;}
    try{
      const r=await fetch('/api/watch',{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit'});
      if(r.status===403 || r.status===404){el('frame').hidden=true;el('deal').textContent='';el('agent').textContent='';el('status').textContent='Sharing has ended.';return;}
      if(!r.ok)throw Error();
      const {scene:s,updated}=await r.json();
      el('status').textContent=!s?'Waiting for the player…':Date.now()/1000-updated>20?'Player paused or offline':'Live · read only';
      if(s){
        el('agent').textContent=s.agent+' · '+s.town+' · Day '+(1+Math.floor(s.minute/1440));
        el('deal').textContent=s.client+' · '+s.stage+' · Trust '+s.trust+' · '+s.closings+' closings · $'+s.volume.toLocaleString()+' sold';
        if(s.frame){el('frame').src=s.frame;el('frame').hidden=false;}
      }
    }catch{el('status').textContent='Connection interrupted · retrying';}
    setTimeout(refresh,3500);
  }
  refresh();
})();