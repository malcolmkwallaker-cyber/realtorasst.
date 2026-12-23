'use strict';
G.Engine.register('achievements',{
  enter(){this.page=0;this.count=7;this.pages=Math.ceil(G.Data.ACHIEVEMENTS.length/this.count);},
  update(){
    const I=G.Input;
    if(I.cancel()||I.confirm()||I.clickedRect(12,10,61,21)){G.Audio.back();G.Engine.goto('title');return;}
    const forward=I.right()||I.down()||I.clickedRect(350,G.H-41,105,26);
    const back=I.left()||I.up()||I.clickedRect(25,G.H-41,105,26);
    if(forward||back){this.page=(this.page+(forward?1:-1)+this.pages)%this.pages;G.Audio.move();}
  },
  render(ctx){
    const A=G.Art,C=G.C,profile=G.Profile.load(),list=G.Data.ACHIEVEMENTS;
    const done=list.filter(a=>profile.achievements[a.id]).length;
    const agents=Object.keys(G.Data.SECRET_CHARACTERS);
    A.backdrop(ctx,.83);
    A.button(ctx,'MENU',12,10,61,21,false);
    A.type(ctx,'TROPHY ROOM',240,18,17,C.yellow);
    G.UI.text(ctx,done+' / '+list.length+' TROPHIES      •      '+agents.filter(id=>profile.unlocks[id]).length+' / '+agents.length+' SECRET AGENTS',240,31,{align:'center',size:9,color:C.gray});
    const h=(G.H-97)/this.count;
    list.slice(this.page*this.count,(this.page+1)*this.count).forEach((a,i)=>{
      const y=46+h*i,yes=!!profile.achievements[a.id],cy=y+h/2-1;
      A.bevel(ctx,24,y,432,h-2,yes?'#18435a':C.navy,yes?C.green:'#334f79');
      A.icon(ctx,yes?'cup':'lock',38,cy,yes?C.yellow:C.slate,12);
      G.UI.text(ctx,a.name,51,cy-4.5,{size:8.5,color:yes?C.lime:C.white,maxWidth:124});
      G.UI.text(ctx,a.desc,181,cy-4.5,{size:8.3,color:C.gray,maxWidth:222});
      if(yes||a.stat)G.UI.text(ctx,yes?'WON':(profile.lifetime[a.stat]||0)+' / '+a.goal,446,cy-4.5,{align:'right',size:8.5,color:yes?C.lime:C.cyan,maxWidth:37});
    });
    A.button(ctx,'PREVIOUS',25,G.H-41,105,26,false);
    A.type(ctx,(this.page+1)+' / '+this.pages,240,G.H-28,11,C.cyan);
    A.button(ctx,'NEXT',350,G.H-41,105,26,true,'play');
  }
});
