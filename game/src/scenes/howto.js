'use strict';
// A short, browsable guide. Everything here works offline.
G.Engine.register('howto',{
  enter(){this.page=0;},
  pages:[
    {title:'YOUR FIRST DAY',icon:'home',rows:[
      ['Pick an agent','Sell more homes than your rival over 24 days. A new season starts in April and ends in June.'],
      ['Start with calls','Open Leads and choose Call Leads. Stop the needle in green. Gold gets you a bonus. Call again to book appointments.'],
      ['Find your next move','Choose Next on the map to highlight a useful action. Pick a building to see what happens there, then pick it again to go.']
    ]},
    {title:'GET TO SOLD',icon:'ranks',rows:[
      ['Warm up a lead','Call, text or follow up. Check Pipeline for people who might walk. Reach open house visitors by the next day.'],
      ['Turn an appointment into a client','Use Show Homes for a buyer or Listing Appt for a seller. Write an offer when ready, then negotiate to go pending.'],
      ['Collect your commission','Fix inspection issues, wait for the closing date, then choose Close Sales. Spend cash in the shop for lasting upgrades.']
    ]},
    {title:'BEAT YOUR RIVAL',icon:'cup',rows:[
      ['Use your crew','Your agent has a free daily ability. You can also visit one mentor per day. Brad can help you get a deal closed.'],
      ['Hunt for the gold key','Get $500 for finding a key each day. Earn S ranks in a row for up to $1,000 per round. Look out for Bigfoot, too.'],
      ['Win the month','Energy refreshes overnight. Your rival works too. At month-end, face a boss for bonuses. Commercial deals pay cash but don’t count as homes.']
    ]},
    {title:'CLOSING RUSH',icon:'bolt',rows:[
      ['Race for 60 seconds','Pick a driver. Tap either side of the highway, swipe, or use Left and Right to change lanes. You have three lanes.'],
      ['Build a streak','Grab three keys to sell a home. Keep collecting to reach a 5× multiplier. A lightning bolt collects for you for 4.5 seconds.'],
      ['Watch the road','Missing a key breaks your streak. Hitting a roadblock costs up to 200 points. Beat your best without affecting your season.']
    ]},
    {title:'CONTROLS',icon:'guide',rows:[
      ['Keyboard','Move with arrows or WASD. Enter or Space selects. Esc goes back or pauses. M toggles sound and F toggles full screen where available.'],
      ['Map shortcuts','Use Left and Right to change tabs. N highlights the next action. P opens Pipeline, T shows stats, B opens the shop and Z ends the day.'],
      ['On your phone','Tap the game directly. In portrait, use the arrows, A to select and B to go back. Turn sideways for larger text. Saves stay in this browser.']
    ]}
  ],
  update(){
    const I=G.Input;
    const forward=I.confirm()||I.right()||I.down()||I.clickedRect(286,G.H-42,149,29);
    const back=I.left()||I.up()||I.clickedRect(45,G.H-42,122,29);
    if(I.cancel()||I.clickedRect(12,10,61,21)||back&&this.page===0||forward&&this.page===this.pages.length-1){
      G.Audio.back();G.Engine.goto('title');return;
    }
    if(forward||back){this.page+=forward?1:-1;G.Audio.move();}
  },
  render(ctx){
    const p=this.pages[this.page],A=G.Art,C=G.C;
    A.backdrop(ctx,.82);
    A.button(ctx,'MENU',12,10,61,21,false);
    A.type(ctx,p.title,240,21,17,C.white,308);
    const step=(G.H-93)/3;
    p.rows.forEach(([name,info],i)=>{
      const y=40+i*step;
      A.bevel(ctx,35,y,410,step-4,C.navy,'#4a699a');
      A.type(ctx,'0'+(i+1),62,y+(step-4)/2,16,i===0?C.yellow:C.cyan);
      G.UI.text(ctx,name.toUpperCase(),90,y+6,{color:C.yellow,size:10});
      G.UI.wrap(ctx,info,340,9.6).forEach((l,j)=>G.UI.text(ctx,l,90,y+21+j*11,{color:C.white,size:9.6}));
    });
    A.button(ctx,this.page?'PREVIOUS':'MAIN MENU',45,G.H-42,122,29,false);
    A.type(ctx,(this.page+1)+' / '+this.pages.length,222,G.H-28,11,C.cyan);
    A.button(ctx,this.page===this.pages.length-1?'GOT IT':'NEXT',286,G.H-42,149,29,true,'play');
  }
});
