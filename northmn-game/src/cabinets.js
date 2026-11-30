'use strict';
(() => {
  const titles={ring:'Ring toss',claw:'Claw machine',race:'Cabinet racing',trivia:'Real estate trivia'};
  const questionBank=[['What does MLS mean?','Multiple Listing Service','Mortgage Lending Standard','Monthly Listing Sheet'],['What does an inspection contingency give a buyer?','Time to investigate condition','A guaranteed appraisal','The seller’s commission'],['What reduces the buyer’s cash due at settlement?','An agreed seller credit','A higher asking price','Changing the listing photo']];
  function start(ui,kind){
    const g=ui.game,c=g.career;
    if(!c.state.ledger.some(l=>l.kind==='arcade-pass' && l.item===c.day.index)){ui.arcadeLobby();return;}
    if(!titles[kind])return;
    let finished=false,attempt=0,points=0,aim=.5;
    function award(score,prize){
      if(finished)return;finished=true;
      const tickets=Math.max(0,Math.floor(prize));
      c.state.ledger.push({kind:'cabinet-result',game:kind,score,tickets,agent:c.state.agent,label:titles[kind],amount:0,day:c.state.minute});
      g.changed(tickets+' arcade tickets earned.');ui.dialog(titles[kind],[score+' points · '+tickets+' tickets.'],[ND.button('Play again',()=>start(ui,kind)),ND.button('Back to arcade',()=>ui.arcadeLobby())]);
    }
    if(kind==='trivia'){
      function ask(){const q=questionBank[attempt%questionBank.length],choices=q.slice(1).map((answer,i)=>ND.button(answer,()=>{if(i===0)points++;attempt++;const why=['Agents share listing information and cooperating market data through an MLS.','The contingency gives the buyer a written window to investigate and respond.','A negotiated seller credit appears on the settlement statement.'][attempt-1];ui.dialog(i===0?'Correct':'Answer review',[q[1]+'. '+why],[ND.button(attempt===Math.min(3,questionBank.length)?'Collect tickets':'Next question',()=>{if(attempt===Math.min(3,questionBank.length))award(points,points*2);else ask();})]);}));
        ui.dialog(titles[kind],[q[0]],choices.sort((a,b)=>a.label.localeCompare(b.label)));}
      ask();return;
    }
    const instructions={ring:'Aim at a bottle and toss three rings.',claw:'Move the claw over a toy, then drop it.',race:'Hold W or Up to accelerate. Steer with A and D or the arrows.'};
    ui.show(titles[kind],'dialog','<p>'+instructions[kind]+'</p><canvas width="480" height="230" tabindex="0" aria-label="'+titles[kind]+' play area"></canvas><p role="status"></p><div class="actions"></div>');
    const canvas=ui.content.querySelector('canvas'),ctx=canvas.getContext('2d'),status=ui.content.querySelector('[role=status]'),actions=ui.content.querySelector('.actions');
    canvas.style.cssText='width:100%;background:#182d34;touch-action:none';
    const keys=new Set();let landing=null,last=performance.now(),elapsed=0,velocity=0,progress=0,misses=0,lastGate=0;
    const gates=[.24,.67,.42,.77,.31,.57],spots=[.20,.42,.67,.82];
    const makeButton=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;actions.append(b);return b;};
    const power=()=>.5+.5*Math.sin(elapsed*3.1);
    function action(){
      if(finished)return;
      if(kind==='race'){velocity=Math.min(1,velocity+.25);canvas.focus();return;}
      const delta=Math.min(...spots.map(x=>Math.abs(x-aim)));
      const hit=delta<(kind==='claw'?.085:.11) && (kind!=='ring' || Math.abs(power()-.62)<.31);
      if(kind==='claw' && hit){const toys=['Loon','Moose','Bear','Otter','Fox','Hare','Walleye','Owl','Lynx','Beaver'],slot=spots.indexOf(spots.reduce((a,b)=>Math.abs(a-aim)<Math.abs(b-aim)?a:b)),toy=toys[(slot+attempt*3+c.day.index)%toys.length];if(!c.state.ledger.some(l=>l.kind==='plush' && l.toy===toy)){c.state.ledger.push({kind:'plush',toy,label:toy+' plush',amount:0,day:c.state.minute});g.save();}}
      landing={aim,at:elapsed,hit};if(hit)points++;attempt++;status.textContent=hit?'Scored!':'Missed the target.';
      if(attempt===3)award(points,points*(kind==='claw'?3:2));
    }
    makeButton('Left',()=>{aim=Math.max(.04,aim-.06);});makeButton(kind==='race'?'Accelerate':kind==='claw'?'Lower claw':'Toss ring',action);makeButton('Right',()=>{aim=Math.min(.96,aim+.06);});makeButton('Leave game',()=>ui.arcadeLobby());
    canvas.onpointermove=e=>{const box=canvas.getBoundingClientRect();aim=ND.clamp((e.clientX-box.left)/box.width,.04,.96);};
    canvas.onpointerdown=e=>{canvas.onpointermove(e);canvas.focus();action();};
    canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyA','KeyD','KeyW','KeyS','Enter'].includes(e.code)){e.preventDefault();keys.add(g.actionFor(e.code)||e.code);if(!e.repeat && ['Enter','Space'].includes(e.code))action();}};
    canvas.onkeyup=e=>keys.delete(g.actionFor(e.code)||e.code);canvas.onblur=()=>keys.clear();canvas.focus();
    function frame(now){
      if(finished || !canvas.isConnected)return;const dt=Math.min(.1,(now-last)/1000);last=now;elapsed+=dt;
      aim=ND.clamp(aim+dt*.65*(Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))),.04,.96);
      ctx.fillStyle='#182e33';ctx.fillRect(0,0,480,230);
      if(kind==='race'){
        velocity=ND.clamp(velocity+dt*(keys.has('KeyW')||keys.has('ArrowUp')?.8:keys.has('KeyS')||keys.has('ArrowDown')?-1.5:-.09),0,1);
        progress+=dt*velocity*.55;const gate=Math.floor(progress),next=gates[gate%gates.length];
        if(gate>lastGate){if(Math.abs(aim-gates[lastGate%gates.length])>.17)misses++;lastGate=gate;}
        if(progress>=6){award(Math.max(0,6-misses),Math.max(0,6-misses));return;}
        ctx.fillStyle='#506069';ctx.fillRect(20,0,440,230);ctx.strokeStyle='#ccd1c1';ctx.setLineDash([9,14]);ctx.lineDashOffset=-(progress*90)%23;ctx.beginPath();ctx.moveTo(240,0);ctx.lineTo(240,230);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#e1be69';ctx.fillRect(next*480-46,(progress%1)*210,92,6);
        ctx.fillStyle='#87b9ae';ctx.fillRect(aim*480-10,185,20,32);status.textContent='Gate '+(gate+1)+'/6 · '+Math.round(velocity*60)+' MPH · '+misses+' missed';
      }else{
        ctx.fillStyle='#6c5548';ctx.fillRect(0,167,480,14);
        spots.forEach((x,i)=>{ctx.fillStyle=['#c98060','#88a888','#e0bb71','#96a5c2'][i];ctx.beginPath();ctx.arc(x*480,150,kind==='claw'?17:9,0,Math.PI*2);ctx.fill();if(kind==='ring')ctx.fillRect(x*480-4,124,8,31);});
        ctx.strokeStyle='#f5d782';ctx.lineWidth=3;ctx.beginPath();ctx.arc(aim*480,kind==='claw'?101:133,15,0,Math.PI*2);ctx.stroke();
        if(kind==='claw'){const age=landing?elapsed-landing.at:1,depth=age<.7?Math.sin(Math.PI*age/.7)*65:0;ctx.strokeStyle='#bed5d1';ctx.beginPath();ctx.moveTo(aim*480,0);ctx.lineTo(aim*480,65+depth);ctx.lineTo(aim*480-13,80+depth);ctx.moveTo(aim*480,65+depth);ctx.lineTo(aim*480+13,80+depth);ctx.stroke();}
        if(kind==='ring'){ctx.fillStyle='#374b52';ctx.fillRect(120,205,240,10);ctx.fillStyle='#6a956e';ctx.fillRect(194,205,147,10);ctx.fillStyle='#f6db89';ctx.fillRect(120+power()*238,201,4,18);ctx.fillText('Power',55,215);}
        if(kind==='ring' && landing && elapsed-landing.at<.65){const t=Math.min(1,(elapsed-landing.at)*2.6);ctx.strokeStyle=landing.hit?'#ace9bd':'#bd9a77';ctx.beginPath();ctx.ellipse(landing.aim*480,84+t*69-Math.sin(t*Math.PI)*32,15,5,0,0,Math.PI*2);ctx.stroke();}
        ctx.fillStyle='#f5e5cb';ctx.font='15px sans-serif';ctx.fillText((attempt+1)+' / 3',12,22);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  ND.cabinets={titles,start};
})();