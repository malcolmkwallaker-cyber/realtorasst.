'use strict';
(() => {
  const settings='north-desk-cloud-v1';
  class CareerCloud {
    constructor(game){
      this.game=game;this.pending=null;this.busy=false;this.state='Disconnected';
      try{const c=JSON.parse(localStorage.getItem(settings));if(c?.endpoint && c?.key){this.account=c;this.state='Ready to sync';}}catch{}
    }
    setStatus(text){
      this.state=text;
      const el=document.getElementById('cloud-status');if(el){el.setAttribute('aria-live','polite');el.textContent=text;}
    }
    remember(){try{if(this.account)localStorage.setItem(settings,JSON.stringify(this.account));else localStorage.removeItem(settings);}catch{this.setStatus('Browser storage unavailable. Copy your recovery code.');}}
    endpoint(value){
      const u=new URL(value);
      if((u.protocol!=='https:' && !(u.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(u.hostname))) || u.username || u.password)throw Error('Use HTTPS or a local development server.');
      return u.origin;
    }
    async request(account,path,method='GET',body){
      const headers={};if(account.key)headers.Authorization='Bearer '+account.key;
      if(body!==undefined)headers['Content-Type']='application/json';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
      try{
        const res=await fetch(account.endpoint+'/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        const json=await res.json().catch(()=>({}));
        if(!res.ok){const err=Error(json.error||'Server request failed ('+res.status+').');err.status=res.status;throw err;}
        return json;
      }finally{clearTimeout(timer);}
    }
    async connect(endpoint,key){
      if(this.account || this.connecting)return;
      this.connecting=true;
      try{
        const account={endpoint:this.endpoint(endpoint),key:key.trim(),revision:0};
        if(!account.key){const result=await this.request(account,'profile','POST',{});account.key=result.key;}
        const remote=await this.request(account,'save');
        if(remote.save && !ND.validSave(remote.save))throw Error('The remote career cannot be loaded by this version.');
        account.revision=remote.revision;account.paused=!!remote.save;
        this.account=account;this.remember();
        this.setStatus(remote.save?'Remote career found. Choose Load server save.':'Connected');
        if(!remote.save && this.game.saved)this.queue(this.game.saved);
      }finally{this.connecting=false;}
    }
    async load(){
      const account=this.account;if(!account || this.busy)return;
      account.paused=true;this.pending=null;
      const remote=await this.request(account,'save');
      if(account!==this.account)return;
      if(!ND.validSave(remote.save))throw Error('There is no compatible save on this server yet.');
      this.game.saved=remote.save;account.revision=remote.revision;account.paused=false;this.remember();
      this.game.start(true);this.setStatus('Synced');
    }
    async share(enable){
      const a=this.account;if(!a)return;
      const result=await this.request(a,'viewer',enable?'POST':'DELETE',enable?{}:undefined);
      if(a!==this.account)return;
      a.viewer=result.viewer;this.remember();this.lastFrame=0;
    }
    broadcast(now){
      const a=this.account,g=this.game;
      if(!a?.viewer || this.sending || now-(this.lastFrame||0)<4 || !g.started)return;
      this.lastFrame=now;this.sending=true;
      try{
        const c=g.career,p=g.player;
        this.preview??=document.createElement('canvas');const v=this.preview;
        v.width=384;v.height=Math.max(1,Math.round(384*g.canvas.height/g.canvas.width));
        if(v.height>384){v.width=Math.round(v.width*384/v.height);v.height=384;}
        v.getContext('2d').drawImage(g.canvas,0,0,v.width,v.height);
        const scene={frame:v.toDataURL('image/jpeg',.62),x:p.x,z:p.z,yaw:p.yaw,minute:c.state.minute,trust:c.record.trust,closings:c.state.totalClosed||0,
          volume:c.state.volume||0,agent:ND.agents[p.agent].name,town:g.geo.townFor(p.x,p.z).name,client:c.file.client,stage:ND.status[c.record.stage],file:c.file.id};
        this.request(a,'live','PUT',scene).catch(()=>{}).finally(()=>{this.sending=false;});
      }catch{this.sending=false;}
    }
    async disconnect(){
      if(this.account?.viewer)await this.share(false);
      this.account=null;this.pending=null;this.remember();this.setStatus('Disconnected');
    }
    queue(save){
      if(!this.account || this.account.paused)return;
      this.pending=JSON.stringify(save);if(!this.busy)this.flush();
    }
    async flush(){
      if(this.busy || !this.pending || !this.account || this.account.paused)return;
      this.busy=true;
      const account=this.account;
      try{
        while(account===this.account && this.pending && !account.paused){
          const payload=this.pending;this.pending=null;this.setStatus('Syncing…');
          const remote=await this.request(account,'save','PUT',{revision:account.revision,save:JSON.parse(payload)});
          if(account!==this.account)break;
          account.revision=remote.revision;this.remember();this.setStatus('Synced');
        }
      }catch(e){
        if(account===this.account){
          if(e.status===409){account.paused=true;this.remember();}
          this.setStatus(e.status===409?'Conflict · load server save or disconnect':'Sync failed · local save kept');
        }
      }finally{this.busy=false;if(this.account!==account && this.pending)this.flush();}
    }
  }
  class OfficeFileSession{
    constructor(cloud,file,revision){
      this.cloud=cloud;this.account=cloud.account;this.file=file;this.revision=revision;
      this.status='Synced';this.pending=null;this.inFlight=null;
      this.draftKey='north-desk-office-draft:'+this.account.endpoint+':'+this.account.key.slice(0,12)+':'+file;
    }
    save(data){
      this.pending=JSON.stringify(data);
      try{localStorage.setItem(this.draftKey,this.pending);}catch{}
      if(!this.inFlight && !this.conflict)this.flush().catch(()=>{});
    }
    async drain(){
      while(this.pending || this.inFlight){
        if(this.conflict)throw Error(this.status);
        await (this.inFlight||this.flush());
      }
    }
    flush(){
      if(this.inFlight)return this.inFlight;
      const data=this.pending;
      if(!data)return Promise.resolve();
      this.pending=null;this.status='Syncing';
      this.inFlight=this.cloud.request(this.account,'office/save','PUT',{revision:this.revision,save:JSON.parse(data)}).then(result=>{
        this.revision=result.revision;this.status='Synced';
        if(!this.pending)try{localStorage.removeItem(this.draftKey);}catch{}
      }).catch(e=>{
        this.pending??=data;this.conflict=e.status===409;this.status=e.message;throw e;
      }).finally(()=>{this.inFlight=null;});
      return this.inFlight;
    }
  }
  ND.OfficeFileSession=OfficeFileSession;
  ND.CareerCloud=CareerCloud;
})();
