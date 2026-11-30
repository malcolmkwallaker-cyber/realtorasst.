'use strict';

(() => {
  const ND = globalThis.ND;
  const { Mesh, color, SURFACE: M } = ND;
  const c = color;
  const ivory = c('#e2dccc');
  const wood = c('#be9a6e');
  const charcoal = c('#222a29');
  const steel = c('#626d69');
  const glass = c('#273f42');

  function beam(mesh, a, b, width, tint, material = -1) {
    const along = b.map((n, i) => n - a[i]);
    const len = Math.hypot(...along) || 1;
    const side = Math.abs(along[1] / len) > .9 ? [1, 0, 0] : [-along[2], 0, along[0]];
    const sideLength = Math.hypot(...side) || 1;
    const [i, j, k] = side.map((n) => n / sideLength * width / 2);
    const [u, v, w] = [
      (along[1] * k - along[2] * j) / len,
      (along[2] * i - along[0] * k) / len,
      (along[0] * j - along[1] * i) / len,
    ];
    const corner = (p, s, t) => [p[0] + i * s + u * t, p[1] + j * s + v * t, p[2] + k * s + w * t];
    for (const [s, t, s2, t2] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) {
      mesh.quad(corner(a, s, t), corner(a, s2, t2), corner(b, s2, t2), corner(b, s, t), tint, material, 1, len);
    }
  }

  function roof(mesh, w, d, h, rise, tint = [.84, .88, .89]) {
    const x = w / 2 + .32;
    const z = d / 2 + .42;
    mesh.quad([-x, h, z], [-x, h, -z], [0, h + rise, -z], [0, h + rise, z],
      tint, M.shingles, d / 1.35, w / 3);
    mesh.quad([0, h + rise, z], [0, h + rise, -z], [x, h, -z], [x, h, z],
      tint, M.shingles, d / 1.35, w / 3);
    for (const s of [-1, 1]) {
      mesh.box(s*x-.081,h-.115,-z,.162,.147,z*2,ivory);
      mesh.triangle([-x, h, z * s], [x, h, z * s], [0, h + rise, z * s], tint, M.siding,
        [[0, 0], [w / 1.8, 0], [w / 3.6, rise / .9]]);
    }
  }

  function window(mesh, x, y, z, w, h, lit = false, through = false) {
    if (through) {
      mesh.box(x+.06,y+.045,z-.036,w-.12,.020,.026,c('#aec6c9'),M.glass);
      for (const edge of [x-.045,x+w-.025]) mesh.box(edge,y,z-.023,.07,h,.09,ivory);
      for (const edge of [y-.06,y+h-.03]) mesh.box(x-.045,edge,z-.023,w+.09,.09,.09,ivory);
    } else {
      mesh.box(x - .045, y - .06, z - .023, w + .09, h + .12, .09, ivory);
      mesh.box(x + .045, y + .045, z - .032, w - .09, h - .09, .02,
        lit ? c('#71664a') : glass, lit ? -1 : M.glass);
    }
    mesh.box(x + w / 2 - .023, y, z - .05, .046, h, .039, ivory);
    mesh.box(x, y + h / 2 - .018, z - .05, w, .036, .037, ivory);
    mesh.box(x - .10, y - .08, z - .09, w + .20, .07, .14, ivory);
  }

  function landing(mesh, w, z, height = .32, deep = 1.22) {
    mesh.box(-w / 2, -.52, z - deep, w, height + .52, deep, [.80, .80, .77], M.concrete);
    mesh.box(-w / 2 - .035, -.16, z - deep - .38, w + .07, height / 2 + .16, .43,
      [.79, .79, .76], M.concrete);
  }

  function door(mesh, x, z, w, tint, open = false, height = 2.14) {
    for (const side of [x - .06, x + w]) mesh.box(side, 0, z - .02, .06, height + .06, .10, ivory);
    mesh.box(x - .06, height, z - .02, w + .12, .075, .10, ivory);
    const hingeX=open==='moving'?x+w:x, latchX=open==='moving'?x:x+w;
    mesh.box(latchX-.012,.90,z-.046,.034,.16,.06,steel);
    for(const hinge of [.31,1.78])mesh.box(hingeX-.022,hinge,z-.018,.045,.14,.041,steel);
    if (open === 'moving') return;
    if (open === 'outside') {
      const edge = x+w+.045;
      mesh.box(edge,.015,z-.14,w*.92,height-.01,.065,tint,M.oak);
      mesh.box(edge+.035,.08,z-.16,w*.92-.07,.21,.025,c('#847e69'),M.paint);
      mesh.box(edge+.15,1.22,z-.156,w*.92-.30,.64,.020,glass,M.glass);
      mesh.box(edge+w*.81,.97,z-.18,.085,.062,.052,steel);
    } else if (open) {
      mesh.box(x + w - .04, .015, z, .049, height - .01, w * .92, tint, M.oak);
      mesh.box(x + w - .071, .97, z + w * .81, .065, .06, .15, steel);
    } else {
      mesh.box(x, 0, z + .007, w, height, .06, tint, M.oak);
      mesh.box(x + .13, 1.29, z - .015, w - .26, .60, .025, glass, M.glass);
      mesh.box(x + w - .17, .93, z - .027, .09, .065, .07, steel);
    }
  }

  function table(mesh, x, y, z, w, d, tall = .75, tint = wood) {
    mesh.ellipsoid(x,y+.026,z,w*.44,.008,d*.43,c('#958d7d'),M.shade,12,3);
    mesh.box(x - w / 2, y + tall, z - d / 2, w, .07, d, tint, M.oak);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        mesh.box(x + (w / 2 - .085) * a - .027, y, z + (d / 2 - .085) * b - .027,
          .055, tall, .055, steel);
      }
    }
  }

  function chair(mesh, x, y, z, yaw, tint) {
    mesh.at(x, y, z, yaw, () => {
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]){
          mesh.ellipsoid(a*.20,.020,b*.18,.047,.005,.041,c('#827e6b'),M.shade,7,3);
          mesh.box(a*.20-.024,0,b*.18-.024,.048,.48,.048,steel);
        }
      }
      mesh.box(-.25, .46, -.24, .50, .085, .48, tint, M.cloth);
      mesh.box(-.25, .54, .17, .50, .43, .081, tint, M.cloth);
    });
  }

  function swivelChair() {
    const m=new Mesh(),cloth=c('#85796a');
    m.round(0,.06,0,.034,.042,.40,steel,-1,8);
    for(let j=0;j<5;j++){const t=j*Math.PI*.4,dx=Math.sin(t)*.26,dz=Math.cos(t)*.26;
      beam(m,[0,.14,0],[dx,.068,dz],.046,steel);m.ellipsoid(dx,.044,dz,.044,.041,.044,charcoal,-1,6,3);}
    m.box(-.251,.452,-.237,.502,.091,.474,cloth,M.cloth);
    m.box(-.21,.55,.16,.42,.40,.075,cloth,M.cloth);return m;
  }

  function plant(mesh, x, y, z, scale = 1) {
    mesh.round(x, y, z, .17 * scale, .21 * scale, .27 * scale, c('#877d64'), M.concrete, 9);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3999;
      const point = [x + Math.cos(a) * .29 * scale, y + (.59 + i % 4 * .11) * scale, z + Math.sin(a) * .29 * scale];
      beam(mesh, [x, y + .25 * scale, z], point, .024 * scale, c('#4c6749'));
      mesh.ellipsoid(...point, .19 * scale, .11 * scale, .17 * scale, [.7, .94, .63], M.needles, 6, 3);
    }
  }

  function papers(mesh, x, y, z) {
    mesh.box(x, y, z, .30, .012, .23, ivory,M.paper);
    mesh.triangle([x+.253,y+.013,z+.23],[x+.30,y+.031,z+.23],[x+.30,y+.013,z+.18],ivory,M.paper);
    for (let i = 0; i < 4; i++) mesh.box(x + .035, y + .013, z + .047 + i * .034, .19, .002, .004, steel);
  }

  function officeInterior(mesh) {
    const w = c('#9e9b8b');
    mesh.box(-7.1, 0, 1.2, 4.7, 2.95, .12, w, M.drywall);
    mesh.box(2.45, 0, 1.2, 4.65, 2.95, .12, w, M.drywall);
    for (const x of [-5.1, .3, 5.1]) {
      mesh.box(x - .70, 2.81, -3.44, 1.4, .033, .34, c('#f5ebce'), M.lamp);
      mesh.box(x - .70, 2.81, 2.56, 1.4, .033, .34, c('#f5ebce'), M.lamp);
    }
    // Two opposing laser-tag vests flank the mint beam on the invitation poster.
    mesh.box(3.48,1.25,1.137,.68,.89,.043,c('#49395c'));
    for(const side of [-1,1]){
      const x=3.81+side*.161,ink=c(side<0?'#7ad1c7':'#d2a5de');
      mesh.box(x-.072,1.55,1.109,.144,.206,.024,ink);
      mesh.box(x-.042,1.75,1.109,.084,.058,.024,ink);
    }
    mesh.box(3.55,1.96,1.11,.54,.046,.021,c('#e4dab9'));
    for(const side of [-1,1])mesh.floor(3.62+side*.27,.029,.65,.15,.037,c('#afad93'));
    table(mesh, 3.72, 0, -1.93, 2.50, .93, .91);
    mesh.ellipsoid(4.79,.986,-2.00,.105,.016,.095,c('#7c7e6a'),M.paint,8,4);
    mesh.round(4.79,.995,-2.00,.023,.020,.37,steel,-1,8);
    mesh.round(4.79,1.34,-2.00,.127,.076,.157,c('#d9c9a0'),M.cloth,10);
    mesh.round(4.79,1.337,-2.00,.102,.097,.019,c('#fbe5ba'),M.lamp,10);
    mesh.box(2.55,.984,-2.33,.55,.004,.047,c('#c5bf9f'),M.paint);
    mesh.box(3.25, .98, -1.72, .59, .37, .052, charcoal);
    mesh.box(3.30, 1.02, -1.781, .47, .28, .018, c('#44665f'), M.lamp);
    mesh.box(3.51, .92, -1.72, .078, .12, .09, steel);
    mesh.box(2.89,.982,-2.35,.93,.010,.53,c('#40574e'),M.cloth);
    for(const [dx,tint] of [[0,'#baa983'],[.39,'#899d8e']])for(let i=0;i<4;i++){
      mesh.box(3.98+dx+i*.008,.985+i*.014,-2.22+i*.008,.33,.012,.24,c(tint));
      mesh.box(4.01+dx+i*.008,.998+i*.014,-2.18+i*.008,.27,.004,.17,ivory);
    }
    mesh.at(3.14,.999,-2.24,.35,()=>{mesh.box(.009,.001,.008,.016,.003,.19,c('#524d40'));mesh.box(0,.005,0,.014,.013,.19,steel);});
    mesh.box(3.37,.989,-1.99,.51,.025,.16,charcoal);
    for(const x of [3.40,3.82])mesh.box(x,.981,-1.865,.036,.012,.028,charcoal);
    mesh.box(3.27,1.295,-1.783,.52,.009,.018,c('#78a397'),M.lamp);
    for(let j=0;j<3;j++)for(let i=0;i<11;i++)mesh.box(3.39+i*.042,1.013,-1.98+j*.042,.034,.005,.029,c('#687371'));
    papers(mesh, 4.1, 1.057, -2.22);
    mesh.box(3.03,.983,-2.38,.41,.038,.28,c('#e7c17e'));
    mesh.box(3.09,1.022,-2.34,.29,.005,.178,ivory);
    chair(mesh, 3.75, 0, -1.15, Math.PI, [.85, .87, .85]);
    table(mesh, -3.6, 0, -2.05, 2.1, .76, .72);
    papers(mesh, -3.95, .8, -2.26);
    mesh.box(-3.35,.793,-2.13,.27,.027,.19,c('#ad723f'));
    // Bethany’s swivel chair is drawn with her conversation pose.
    table(mesh, -.1, 0, 3.2, 3.34, 1.22, .74);
    for (const x of [-1.15, .12, 1.23]) {
      chair(mesh, x, 0, 2.29, Math.PI, [.80, .78, .71]);
      chair(mesh, x, 0, 4.11, 0, [.80, .78, .71]);
    }
    papers(mesh, -.52, .814, 2.90);
    for (const x of [-1.16,1.14]) {
      mesh.box(x-.18,.817,3.18,.36,.035,.24,charcoal);
      mesh.box(x-.18,.85,3.37,.36,.24,.025,c('#557a80'),M.glass);
      mesh.round(x+.30,.816,3.26,.058,.061,.12,c('#ab765b'),-1,10);
    }
    mesh.box(-2.8,1.06,4.71,2.50,1.12,.05,steel);
    mesh.box(-2.75,1.11,4.69,2.4,1.02,.04,ivory);
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      if(row===1 && col===2)continue;
      const x=-1.42+col*.33,y=1.26+row*.34;
      mesh.box(x,y,4.65,.27,.21,.026,c(row?'#d1c49f':'#e5d9b7'));
      mesh.box(x+.036,y+.08,4.634,.17,.012,.012,c(row?'#aa9a80':'#758176'));
      if(row)mesh.triangle([x+.21,y,4.648],[x+.27,y+.043,4.638],[x+.259,y+.001,4.623],c('#e3d9bc'));
      if(col<2)beam(mesh,[x+.13,y+.17,4.675],[x+.42,y+.13,4.675],.006,c('#9e9789'));
      mesh.ellipsoid(x+.13,y+.19,4.626,.022,.024,.018,c(col%2?'#936149':'#4e796f'),-1,6,3);
    }
    for(let i=0;i<5;i++)mesh.box(-2.63,1.23+i*.17,4.67,1.28-i*.12,.026,.02,c('#557571'));
    for (const x of [-6.64, 6.66]) {
      plant(mesh, x, 0, -4.35, 1.5);
      mesh.box(x - .57, 0, 3.80, 1.1, .96, .59, wood, M.oak);
      mesh.box(x - .55, .35, 3.766, 1.06, .04, .045, charcoal);
      mesh.box(x - .55, .66, 3.766, 1.06, .04, .045, charcoal);
    }
  }

  function kitchen(mesh,lot) {
    const {w,d}=lot;
    const x = w/2-2.8;
    const z = -d/2+.20;
    const oak=c(({cabin:'#895931',range:'#81988a',duluth:'#e8dcc6',hoyt:'#a5b3b1'})[lot.id]||'#bdab91');
    const counter = c('#b9b6a8');
    mesh.floor(.72,.014,z,w/2-.96,2.91,c('#a1a69e'),M.concrete,1.46);
    for (let dx=.87;dx<w/2-.3;dx+=.49) {
      mesh.floor(dx,.017,z,.012,2.91,c('#747973'),-1);
    }
    for (let dz=z+.42;dz<z+2.9;dz+=.47) {
      mesh.floor(.72,.017,dz,w/2-.96,.011,c('#747973'),-1);
    }
    mesh.box(x,.07,z,1.29,.82,.61,oak,M.oak);
    mesh.box(x+1.93,.07,z,.66,.82,.61,oak,M.oak);
    mesh.box(x+1.29,.07,z,.64,.82,.06,oak,M.oak);
    mesh.box(x+1.29,.12,z,.64,.045,.62,c('#ded2b3'),M.oak);
    const plumbing=c('#b4b8a9');
    const trap=[[1.43,.89,.32],[1.43,.43,.32],[1.47,.36,.32],[1.54,.34,.32],[1.61,.39,.32],[1.62,.47,.32],[1.62,.47,.11]];
    for(let i=1;i<trap.length;i++)beam(mesh,[x+trap[i-1][0],trap[i-1][1],z+trap[i-1][2]],[x+trap[i][0],trap[i][1],z+trap[i][2]],.064,plumbing);
    for(const [dx,tint] of [[1.34,'#a66a58'],[1.84,'#668c9a']]){
      mesh.box(x+dx-.05,.54,z+.061,.10,.10,.018,steel);
      beam(mesh,[x+dx,.59,z+.076],[x+dx,.83,z+.24],.025,steel);
      if(dx<1.5)mesh.round(x+dx,.61,z+.14,.04,.04,.025,c(tint),-1,8);
      else mesh.box(x+dx-.049,.61,z+.14,.098,.024,.03,c(tint));
    }
    mesh.box(x,.026,z+.025,2.59,.063,.55,c('#676052'),M.oak);
    for (const i of [0,1,2,3]) {
      const face = x+.033+i*.646;
      if(i!==2){
        mesh.box(face,.18,z+.613,.581,.62,.040,oak,M.oak);
        if(i===0 || i===3){
          const widths=i===0?[.252,.296]:[.548];
          let start=face+.018;
          for(const width of widths){
            mesh.box(start,.62,z+.657,width,.154,.021,oak,M.oak);
            mesh.box(start+width*.25,.684,z+.682,width*.50,.023,.030,steel);
            mesh.box(start+width*.26,.703,z+.709,width*.22,.004,.004,c('#b9b3a0'));
            start+=width+.013;
          }
        }else{
          mesh.box(face+.133,.716,z+.657,.28,.033,.035,steel);
          mesh.box(face+.154,.744,z+.691,.112,.005,.005,c('#b7b4a5'));
        }
      }
      if (lot.id==='cabin' && i<3) {
        mesh.box(face,1.83,z+.015,.62,.045,.34,oak,M.oak);
        mesh.round(face+.23,1.875,z+.20,.07,.068,.13,ivory,-1,9);
      } else if (i<3) {
        mesh.box(face,1.995,z+.015,.61,.425,.32,oak,M.oak);
        mesh.box(face+.477,2.049,z+.338,.036,.13,.032,steel);
        mesh.box(face+.008,1.979,z+.042,.59,.019,.28,c('#64695a'),M.shade);
      }
    }
    for(const [wide,offset] of [[1.32,0],[.62,1.97]]){
      mesh.quad([x+offset,.903,z+.638],[x+offset+wide,.903,z+.638],[x+offset+wide,.917,z+.624],[x+offset,.917,z+.624],counter);
    }
    mesh.box(x,.957,z+.006,2.59,.17,.032,c('#b6c1b4'),M.concrete);
    for(let dx=.03;dx<2.59;dx+=.21)mesh.box(x+dx,.957,z+.04,.009,.168,.006,c('#8e9c8e'));
    for(let i=0;i<4;i++){
      if(i===2)continue;
      const sx=x+.033+i*.646;
      for(const edge of [sx+.014,sx+.54])mesh.box(edge,.20,z+.657,.027,.56,.014,oak);
      for(const edge of [.21,.744])mesh.box(sx+.03,edge,z+.657,.53,.022,.014,oak);
    }
    mesh.box(x-.95,.04,z+.03,.80,.89,.64,c('#e5e3da'),M.paint);
    mesh.box(x-.89,.20,z+.654,.67,.46,.04,charcoal,M.glass);
    mesh.box(x-.94,.923,z+.04,.78,.025,.58,charcoal);
    for(const dx of [-.75,-.38]) for(const dz of [.19,.43]) mesh.round(x+dx,.95,z+dz,.105,.105,.014,steel,-1,10);
    mesh.at(w/2-.28,0,z+2.57,Math.PI/2,()=>{
      mesh.box(-.31,.025,0,.63,1.73,.61,c('#a9b7b5'),M.paint);
      mesh.box(-.29,1.19,.61,.57,.023,.018,charcoal);
      mesh.box(.21,.74,.62,.036,.37,.045,steel);
    });
    for (const [start,width] of [[0,1.045],[1.78,.84]]) {
      mesh.box(x+start,.891,z-.018,width,.065,.66,counter,M.granite);
    }
    for (const rim of [-.018,.52]) {
      mesh.box(x+1.012,.891,z+rim,.78,.065,.124,counter,M.granite);
    }
    mesh.box(x+1.044,.899,z+.104,.736,.024,.42,c('#555c5a'));
    for (const side of [1.044,1.754]) {
      mesh.box(x+side,.911,z+.102,.029,.044,.423,steel);
    }
    mesh.box(x+1.042,.911,z+.101,.738,.044,.032,steel);
    mesh.box(x+1.042,.911,z+.499,.738,.044,.030,steel);
    mesh.round(x+1.413,.927,z+.295,.032,.032,.006,c('#414948'),-1,8);
    beam(mesh,[x+1.46,.955,z+.078],[x+1.46,1.186,z+.078],.044,steel);
    beam(mesh,[x+1.46,1.175,z+.078],[x+1.46,1.164,z+.263],.036,steel);
    mesh.ellipsoid(x+1.46,1.18,z+.088,.024,.022,.033,c('#cad0c5'),M.paint,9,4);
  }

  function waterHeater(mesh,x,z) {
    const casing = c('#b5b8b0');
    mesh.round(x,.025,z,.277,.269,1.10,casing,M.paint,12);
    mesh.round(x,1.112,z,.268,.21,.082,casing,-1,12);
    mesh.box(x-.273,.055,z-.21,.067,.10,.42,c('#635e56'));
    mesh.box(x-.17,.46,z+.263,.34,.29,.032,c('#727c70'),M.concrete);
    mesh.box(x-.118,.64,z+.299,.236,.044,.012,c('#ddd7b4'));
    mesh.box(x-.081,.553,z+.298,.163,.028,.012,c('#505854'));
    for(let i=0;i<6;i++)mesh.box(x-.089+i*.033,.477,z+.300,.016,.046,.012,c('#626b5e'));
    beam(mesh,[x+.08,1.17,z],[x+.08,1.51,z],.033,steel);
    beam(mesh,[x-.09,1.17,z],[x-.09,1.43,z],.031,c('#9d6a48'));
  }

  function waterMark(mesh,z) {
    // Survey the wall in strips so the dried edge and mineral band follow the same contour.
    const sections = 36, random = ND.rng(6193);
    const rows = [0,.46,.83,.92,.96,1];
    const colors = ['#a19682','#a99c86','#b7aa94','#d6c9ae','#bdb09a'];
    let previous;
    for (let i=0;i<=sections;i++) {
      const t=i/sections, x=-1.14+t*1.78;
      const shoulder=Math.min(1,t*10,(1-t)*13);
      const crest=.16+shoulder*(.44+.035*Math.sin(t*17)+.021*Math.sin(t*79))+.018*random();
      const column=rows.map(f=>[x,.12+(crest-.12)*f,z]);
      if (previous) for (let j=0;j<colors.length;j++)
        mesh.quad(previous[j],previous[j+1],column[j+1],column[j],c(colors[j]),M.drywall);
      if (i%3===0) mesh.box(x,.217+random()*.016,z-.006,.035+random()*.04,.009,.006,c('#d6cbb0'));
      previous=column;
    }
  }

  function bathroom(mesh,w,d,trim) {
    const x=w/2-2.38, z=d/2-2.32;
    const tile=c('#b7c5c0'), porcelain=c('#f5f2e4'), wall=c('#c8d3c9');
    mesh.floor(x,.019,z,2.15,2.06,tile,M.concrete);
    for(let row=0;row<5;row++)for(let col=0;col<5;col++)if((row+col*2)%4===1)
      mesh.floor(x+col*.38+.012,.021,z+row*.38+.012,.352,.352,c('#bbc7c1'),M.concrete);
    for (let i=1;i<=5;i++) mesh.floor(x+i*.38,.023,z,.014,2.06,c('#86938d'));
    for (let i=1;i<=5;i++) mesh.floor(x,.023,z+i*.38,2.15,.014,c('#86938d'));
    mesh.box(x,0,z,.10,2.48,2.07,wall,M.drywall);
    mesh.box(x+.10,.02,z,.05,.11,2.07,trim,M.oak);
    mesh.box(x+1.19,0,z,.96,2.48,.10,wall,M.drywall);
    for (const post of [.09,1.15]) mesh.box(x+post,0,z-.03,.075,2.08,.17,trim,M.oak);
    mesh.box(x+.09,2.06,z-.03,1.14,.09,.17,trim,M.oak);
    mesh.box(x+.10,2.15,z,1.09,.33,.10,wall,M.drywall);
    mesh.box(x+.23,.05,z+1.56,.83,.75,.46,c('#858f80'),M.oak);
    mesh.box(x+.19,.80,z+1.51,.91,.07,.51,porcelain);
    mesh.floor(x+1.33,.024,z+1.22,.56,.53,c('#718076'),M.shade);
    mesh.box(x+.13,1.08,z+.57,.04,.46,.31,c('#7a8478'));
    mesh.box(x+.16,1.11,z+.53,.07,.42,.31,c('#b89779'),M.cloth);
    mesh.box(x+.16,1.51,z+.50,.074,.035,.38,steel);
    // Keep the central basin lower than the raised oval lip.
    for(let i=0;i<20;i++){
      const v=i*Math.PI/10,w=(i+1)*Math.PI/10;
      const p=(angle,rx,rz,y)=>[x+.65+Math.cos(angle)*rx,y,z+1.76+Math.sin(angle)*rz];
      mesh.quad(p(v,.226,.177,.889),p(w,.226,.177,.889),p(w,.185,.14,.888),p(v,.185,.14,.888),porcelain);
      mesh.quad(p(v,.185,.14,.888),p(w,.185,.14,.888),p(w,.053,.04,.873),p(v,.053,.04,.873),c('#a9bbb4'));
    }
    mesh.round(x+.65,.873,z+1.76,.037,.031,.004,charcoal,-1,12);
    mesh.box(x+.62,.87,z+1.94,.045,.13,.05,steel);
    mesh.box(x+.62,.986,z+1.85,.045,.026,.14,steel);
    mesh.box(x+.25,1.09,z+2.00,.77,.81,.04,trim);
    mesh.box(x+.29,1.13,z+1.982,.69,.73,.025,c('#94a9ab'),M.glass);
    // A quiet reflection of the opposite door reveal, kept inside the mirror.
    mesh.box(x+.41,1.135,z+1.977,.22,.45,.005,c('#899793'));
    mesh.box(x+.40,1.14,z+1.973,.019,.46,.004,c('#b6bdb2'));
    mesh.box(x+.40,1.59,z+1.973,.25,.015,.004,c('#b7beb4'));
    for(const edge of [x+.268,x+.977])mesh.box(edge,1.114,z+1.975,.012,.755,.014,c('#aeb9b2'));
    for(const h of [1.114,1.858])mesh.box(x+.268,h,z+1.975,.721,.012,.014,c('#acb7af'));
    const splash=c('#bdc9c0'),grout=c('#96a49c');
    mesh.box(x+.111,.88,z+1.997,1.08,.88,.018,splash,M.concrete);
    mesh.box(x+.101,.88,z+1.41,.014,.88,.601,splash,M.concrete);
    for(let row=0;row<=4;row++){
      const y=.88+row*.215;
      mesh.box(x+.111,y,z+1.993,1.08,.010,.004,grout);
      mesh.box(x+.115,y,z+1.41,.005,.010,.586,grout);
    }
    for(let col=1;col<5;col++)mesh.box(x+.111+col*.215,.88,z+1.993,.009,.87,.004,grout);
    for(let col=1;col<3;col++)mesh.box(x+.115,.88,z+2.0-col*.215,.005,.87,.009,grout);
    mesh.box(x+.34,2.02,z+1.93,.59,.09,.12,c('#ffebc4'),M.lamp);
    mesh.round(x+1.60,.045,z+1.48,.14,.23,.33,porcelain,-1,14);
    mesh.round(x+1.60,.35,z+1.45,.235,.257,.09,porcelain,-1,16);
    mesh.round(x+1.60,.44,z+1.45,.17,.17,.009,c('#b4c3bc'),-1,16);
    mesh.box(x+1.35,.40,z+1.75,.49,.41,.25,porcelain);
    mesh.box(x+1.32,.81,z+1.72,.55,.045,.30,porcelain);
  }

  function homeInterior(mesh, lot) {
    const { w,d } = lot;
    const cabin = lot.type === 'cabin';
    const paint = cabin ? wood : c('#ddd4c4');
    const mat = cabin ? M.cedar : M.drywall;
    const trim = cabin ? c('#9f8568') : c('#eee4cc');
    const rear = d/2-.247;
    mesh.box(-w/2+.224,0,rear,w-.448,2.49,.036,paint,mat);
    mesh.box(-w/2+.224,.012,rear-.047,w-.448,cabin?.155:.103,.048,trim,M.oak);
    mesh.box(-w/2+.226,cabin?.156:.103,rear-.060,w-.452,cabin?.029:.019,cabin?.065:.046,trim,M.oak);
    for (const x of [-w/2+.217,w/2-.257]) {
      if(lot.id==='duluth' && x>0){
        mesh.box(x,0,-d/2+.213,.041,2.49,-1.18+d/2-.213,paint,mat);
        mesh.box(x,0,-1.18,.041,1.06,2.64,paint,mat);
        mesh.box(x,2.16,-1.18,.041,.33,2.64,paint,mat);
        mesh.box(x,0,1.46,.041,2.49,d/2-1.68,paint,mat);
      }else mesh.box(x,0,-d/2+.213,.041,2.49,d-.428,paint,mat);
      mesh.box(x-.015,.012,-d/2+.215,.075,.115,d-.43,trim,M.oak);
    }
    mesh.at(0,0,-d/2+.267,Math.PI,()=>{
      for (const side of [-1,1]) window(mesh,side*w*.27-1.01,.92,0,2.02,1.02,false,true);
      const fabric=c(cabin?'#a45741':lot.id==='range'?'#627060':'#dfc798');
      for (const side of [-1,1]) {
        mesh.box(side*w*.27-1.13,1.99,-.07,2.26,.04,.06,steel);
        for (const edge of [-1,1]) for(let fold=0;fold<4;fold++)
          mesh.box(side*w*.27+edge*.92+fold*.035,.78,-.082-(fold%2)*.02,.05,1.20,.045,fabric,M.cloth);
      }
      if (lot.id==='ramble') {
        for(const side of [-1,1])for(let i=0;i<7;i++){
          const x=w*.27+side*(.88-i*.037);
          mesh.box(x,.916,-.071,.025,.038+(7-i)*.009,.012,c(i%2?'#999482':'#b5ab94'));
        }
        mesh.box(w*.27-.12,.96,-.082,.23,.035,.046,c('#777567'));
        mesh.box(w*.27-.03,.995,-.095,.13,.025,.034,c('#b6ab8e'));
      }
    });
    mesh.box(-w/2+.24,0,lot.partitionZ-.06,w/2-1.38+lot.hallX,2.47,.12,paint,mat);
    mesh.box(lot.hallX+1.24,0,lot.partitionZ-.06,w/2-1.48-lot.hallX,2.47,.12,paint,mat);
    // A framed Northland lake print faces the sofa.
    mesh.at(-w*.28,1.22,lot.partitionZ-.10,0,()=>{
      mesh.box(-.74,-.069,.028,1.56,.887,.017,c('#ada596'));
      mesh.box(-.77,-.045,0,1.54,.88,.046,wood,M.oak);
      mesh.box(-.70,.025,-.012,1.4,.74,.018,c(cabin?'#ddb98d':'#a8c7c9'));
      mesh.box(-.70,.025,-.020,1.4,.25,.010,c('#769697'));
      for (const [x,y,width] of [[-.69,.59,.48],[-.33,.48,.59],[.14,.61,.53]]) {
        mesh.triangle([x,.27,-.022],[x+width*.53,y,-.022],[x+width,.27,-.022],c('#58746c'));
      }
      mesh.box(-.6,.156,-.025,.67,.012,.009,ivory);
    });
    mesh.box(-w / 2 + .25, .01, -d / 2 + .76, 2.63, .61, .81, [.78, .82, .76], M.cloth);
    mesh.box(-w / 2 + .25, .53, -d / 2 + .76, 2.63, .42, .27, [.78, .82, .76], M.cloth);
    mesh.box(-w / 2 + .25, .55, -d / 2 + 1.01, .23, .23, .55, [.80, .85, .81], M.cloth);
    mesh.box(-w / 2 + 2.65, .55, -d / 2 + 1.01, .23, .23, .55, [.80, .85, .81], M.cloth);
    for(let i=0;i<3;i++)mesh.ellipsoid(-w/2+.84+i*.74,.615,-d/2+1.27,.37,.058,.25,c('#b0b9a8'),M.cloth,10,4);
    for (const [offset,tint] of [[.62,'#a77853'],[1.38,'#667d72'],[2.04,'#cab29b']]) {
      mesh.box(-w/2+offset,.61,-d/2+1.01,.36,.28,.17,c(tint),M.cloth);
    }
    plant(mesh,w/2-.66,0,lot.partitionZ-.53,cabin?.86:.62);
    const lampX = -w/2+.43;
    const lampZ = -d/2+1.89;
    mesh.round(lampX,.014,lampZ,.17,.15,.03,steel,-1,10);
    mesh.round(lampX,.041,lampZ,.024,.024,1.42,steel,-1,8);
    mesh.round(lampX,1.43,lampZ,.165,.108,.25,c('#ecd7b2'),M.cloth,12);
    mesh.round(lampX,1.447,lampZ,.155,.155,.025,c('#ffecd0'),M.lamp,12);
    mesh.round(lampX,1.432,lampZ,.14,.103,.052,c('#f8d897'),M.lamp,12);
    mesh.ellipsoid(lampX,1.449,lampZ,.046,.052,.046,c('#fff3ce'),M.lamp,8,4);
    const shelfZ=lot.partitionZ-.42,shelfX=-w/2+.32;
    mesh.box(shelfX,.09,shelfZ,1.63,.44,.29,wood,M.oak);
    if (cabin) {
      for(let i=0;i<5;i++)mesh.box(shelfX+.15+i*.17,.54,shelfZ,.13,.28+(i%3)*.05,.19,c(i%2?'#7f5345':'#596e78'),M.cloth);
      mesh.round(shelfX+1.19,.54,shelfZ+.1,.14,.10,.28,c('#a36947'),-1,8);
    } else {
      mesh.box(shelfX+.16,.61,shelfZ+.16,1.20,.68,.07,charcoal);
      mesh.box(shelfX+.20,.66,shelfZ+.14,1.12,.58,.014,c('#526d79'),M.glass);
      mesh.box(shelfX+.67,.53,shelfZ+.17,.12,.14,.09,steel);
    }
    table(mesh, -w / 2 + 2.3, 0, -.88, 1.28, .62, .44);
    mesh.box(-w/2+2.05,.444,-1.04,.29,.039,.19,c('#6e7e75'),M.cloth);
    mesh.box(-w/2+2.055,.453,-1.03,.277,.021,.176,c('#e1d5ba'));
    mesh.floor(-w / 2 + .55, .021, -2.12, 3.12, 1.85, c('#b79574'), M.cloth);
    kitchen(mesh,lot);
    if(lot.id==='range') {
      for(const x of [-w/2+.48,-w/2+.91]){mesh.round(x,.02,.18,.17,.17,.29,c('#899a92'),-1,12);mesh.round(x,.31,.18,.17,.17,.02,steel,-1,12);}
    }
    table(mesh, w / 2 - 2.38, 0, -1.11, 1.37, .84);
    chair(mesh, w / 2 - 2.4, 0, -.39, 0, [.94, .86, .76]);
    papers(mesh, w / 2 - 2.69, .826, -1.13);
    const stoveX=w/2-3.75, stoveZ=-d/2+.23;
    mesh.box(stoveX,1.85,stoveZ,.80,.15,.59,steel);
    mesh.box(stoveX+.25,2.00,stoveZ+.04,.30,.49,.24,steel);
    mesh.box(stoveX+.08,1.84,stoveZ+.14,.64,.017,.35,c('#ffe6ae'),M.lamp);
    bathroom(mesh,w,d,trim);
    mesh.box(-w / 2 + .41, .05, d / 2 - 2.20, 1.62, .37, 1.87, wood, M.oak);
    mesh.box(-w / 2 + .42, .41, d / 2 - 2.19, 1.60, .20, 1.84, c('#b3b7a8'), M.cloth);
    mesh.box(-w / 2 + .51, .61, d / 2 - 2.03, .62, .12, .37, ivory, M.drywall);
    mesh.box(-w/2+.39,.05,d/2-.38,1.67,1.02,.10,wood,M.oak);
    for(const x of [-w/2+.83,-w/2+1.61]) mesh.ellipsoid(x,.67,d/2-.66,.34,.11,.22,ivory,M.cloth,10,5);
    const quilt=c(cabin?'#b65f48':lot.id==='range'?'#65778a':'#81967c');
    mesh.box(-w/2+.40,.612,d/2-2.20,1.64,.055,.76,quilt,M.cloth);
    waterHeater(mesh,w/2-.63,-d/2+1.58);
    if (lot.id === 'ramble') {
      window(mesh,-.64,1.06,rear-.045,1.28,.64);
      waterMark(mesh,rear-.049);
      mesh.floor(-1.20,.009,d/2-2.05,2.33,1.79,c('#b8b0a0'),M.concrete);
      mesh.box(-.64,.012,d/2-1.61,1.34,.039,1.28,c('#635746'),M.oak);
      mesh.box(.37,.094,d/2-1.45,.18,.039,.11,steel);
      const damp = [[-.68,-.32],[-.72,-.67],[-.81,-.94],[-.77,-1.18],[-.92,-1.30],[-1.09,-1.02],[-1.12,-.68],[-1.01,-.38]];
      for (let i=0;i<damp.length;i++) {
        const [x,z]=damp[i], [nx,nz]=damp[(i+1)%damp.length];
        mesh.triangle([-.89,.018,d/2-.79],[x,.018,d/2+z],[nx,.018,d/2+nz],c('#736b59'),M.concrete);
      }
      const pipe = c('#9aa49d');
      mesh.box(-w/2+.54,.48,d/2+.02,.097,2.21,.12,pipe);
      mesh.box(-w/2+.52,1.04,d/2+.136,.136,.047,.026,steel);
      beam(mesh,[-w/2+.59,.19,d/2+.06],[-w/2+.74,.05,d/2+.79],.095,pipe);
      const outlet=-w/2+.61,wall=d/2+.10;
      const profile=[[-.52,.05],[-.19,-.13],[.21,-.17],[.63,.04],[1.0,.09]];
      for(let i=1;i<profile.length;i++){
        const [x0,y0]=profile[i-1],[x1,y1]=profile[i];
        mesh.quad([outlet+x0,y0,wall],[outlet+x0,y0+.13,wall+1.65],
          [outlet+x1,y1+.13,wall+1.65],[outlet+x1,y1,wall],c('#958366'),M.gravel);
      }
      const scatter=ND.rng(742);
      for(let i=0;i<17;i++){
        const r=.025+scatter()*.045;
        mesh.ellipsoid(outlet+(scatter()-.50)*.55,.007+scatter()*.042,wall+.14+scatter()*.77,r,r*.50,r*1.3,c(i%2?'#7c7464':'#a79a80'),M.granite,5,2);
      }
    } else if (lot.id==='range') {
      const px=w/2-1.80,pz=lot.partitionZ-.15;
      mesh.box(px-.27,1.06,pz,.54,.62,.10,c('#748277'),M.paint);
      mesh.box(px-.22,1.11,pz-.018,.44,.51,.022,c('#505b55'));
      for(let row=0;row<5;row++)for(let col=0;col<2;col++)
        mesh.box(px-.15+col*.18,1.16+row*.079,pz-.037,.108,.047,.022,c('#333d37'));
      mesh.box(px-.21,1.52,pz-.042,.37,.055,.016,c('#d5c6a3'));
      mesh.box(px+.34,.72,pz,.19,.26,.036,ivory);
      for(const dy of [.78,.89])for(const dx of [.39,.45])mesh.box(px+dx,dy,pz-.011,.019,.049,.014,charcoal);
      for(let j=0;j<5;j++){
        const x=-.94+j*.29,y=.034-Math.sin(j*Math.PI/4)*.024;
        mesh.box(x,y,rear-.70,.277,.027,.65,c(j%2?'#997a5c':'#aa8968'),M.boards);
        mesh.quad([x,y+.027,rear-.702],[x+.277,y+.027,rear-.702],[x+.277,y+.019,rear-.708],[x,y+.017,rear-.708],c(j===2?'#c0a284':'#b89e81'),M.oak);
      }
      for(const side of [-1,1]){
        let x=-w*.27+side*.88, y=1.98;
        for(let j=0;j<5;j++){const nx=x+side*(j%2?.025:.086),ny=y+.047;
          beam(mesh,[x,y,-d/2+.255],[nx,ny,-d/2+.255],.008,c('#756f62'));x=nx;y=ny;}
      }
    }
    if (lot.id==='hoyt') {
      const z=rear-.085;
      mesh.box(-.59,.012,z,1.18,2.19,.054,trim,M.oak);
      mesh.box(-.52,.025,z-.031,1.04,2.09,.036,c('#798879'),M.boards);
      mesh.box(.49,.43,z-.039,.026,1.25,.016,charcoal);
      mesh.box(.34,.98,z-.083,.14,.04,.08,steel);
      mesh.box(-.39,1.23,z-.044,.76,.67,.016,c('#859eab'),M.glass);
      mesh.box(w/2-.31,1.32,-1.91,.075,.18,.28,ivory);
      mesh.box(w/2-.325,1.368,-1.875,.014,.076,.135,c('#506858'));
      mesh.box(w/2-.316,.94,-2.44,.025,.34,.43,wood);
      for(const [i,tint] of ['#ddd0ab','#e5dbba','#ddd5c3'].entries()){
        mesh.box(w/2-.328-i*.006,1.00+i*.025,-2.42+i*.095,.018,.21,.16,c(tint));
      }
      mesh.triangle([w/2-.356,1.04,-2.20],[w/2-.356,1.09,-2.20],[w/2-.356,1.04,-2.16],c('#958166'));
    }
    if (cabin) {
      const cx=.83, tankZ=-d/2+.56;
      mesh.round(cx,.02,tankZ,.23,.22,.79,c('#497682'),M.paint,14);
      mesh.ellipsoid(cx,.80,tankZ,.223,.125,.223,c('#527f88'),M.paint,14,5);
      const onTank=(a,y,r=.232)=>[cx+Math.sin(a)*r,y,tankZ+Math.cos(a)*r];
      for(let j=0;j<8;j++){
        const a=-.69+j*.17,b=a+.17;
        mesh.quad(onTank(a,.40),onTank(b,.40),onTank(b,.58),onTank(a,.58),ivory);
        for(let i=0;i<3;i++)if(j<7-i)mesh.quad(onTank(a,.437+i*.036,.235),onTank(b,.437+i*.036,.235),onTank(b,.449+i*.036,.235),onTank(a,.449+i*.036,.235),steel);
      }
      beam(mesh,[cx,.21,tankZ],[cx,.21,-d/2+.20],.046,steel);
      mesh.round(cx+.30,.039,tankZ+.16,.06,.06,.10,c('#7c9eac'),-1,12);
      mesh.round(cx+.30,.139,tankZ+.16,.060,.058,.06,c('#c4d0c2'),-1,12);
      mesh.round(cx+.30,.199,tankZ+.16,.038,.038,.032,ivory,-1,12);
      mesh.box(-.84,.95,rear-.037,1.41,.88,.035,wood);
      mesh.box(-.79,1.00,rear-.052,1.31,.78,.02,ivory);
      const stroke=(a,b,tint,thick=.011)=>beam(mesh,[a[0],a[1],rear-.07],[b[0],b[1],rear-.07],thick,c(tint));
      for(let i=0;i<4;i++)stroke([-.54,1.62-i*.045],[-.12,1.59-i*.045],'#60785b');
      for(let i=0;i<6;i++)stroke([-.60+i*.137,1.10+i*.031],[-.53+i*.137,1.118+i*.031],'#8a765e');
      const shore=[[.04,1.72],[.11,1.60],[.085,1.47],[.19,1.35],[.17,1.23],[.36,1.06]];
      for(let i=1;i<shore.length;i++)stroke(shore[i-1],shore[i],'#5e8796',.022);
      stroke([-.31,1.38],[.09,1.27],'#758995');stroke([.09,1.27],[.015,1.34],'#758995');stroke([.09,1.27],[.002,1.26],'#758995');
      mesh.box(-.56,1.252,rear-.075,.15,.071,.012,c('#b6a17c'));
      mesh.round(cx,.81,tankZ,.055,.048,.14,steel,-1,8);
      mesh.box(cx-.06,.938,tankZ-.04,.118,.070,.077,c('#b09265'));
    }
  }


  function officePorchLayout(w,d) {
    const front = -d/2;
    const z = front-2.16;
    const end = w/2+1.9;
    return { z,end,
      steps:[[-1.04,-.55,z-.52,2.08,.32,.55],[-1.11,-.62,z-.92,2.22,.24,.43],[-1.24,-.71,z-2.50,2.48,.15,1.68]],
    };
  }

  function officePorch(mesh, front, { z,end,steps }) {
    const planks = [.71,.63,.52];
    const painted = c('#83928b');
    const fascia = c('#c3cab9');
    mesh.box(-3.36,-.29,z,6.72,.29,2.24,planks,M.cedar);
    for (const step of steps) mesh.box(...step,[.88,.85,.79],M.concrete);
    for (const side of [-1,1]) {
      const x=side*3.10,cz=z+.19;
      const contour=[[-.081,-.10],[.081,-.10],[.10,-.081],[.10,.081],[.081,.10],[-.081,.10],[-.10,.081],[-.10,-.081]];
      for(let k=0;k<contour.length;k++){
        const [ax,az]=contour[k],[bx,bz]=contour[(k+1)%contour.length];
        mesh.quad([x+ax,0,cz+az],[x+bx,0,cz+bz],[x+bx,2.27,cz+bz],[x+ax,2.27,cz+az],painted,M.siding,.16,2.27);
      }
      mesh.box(side*2.1-1.05,.86,z+.13,2.1,.095,.102,painted,M.siding);
      for (let i=0;i<6;i++) {
        mesh.box(side*(1.17+i*.35)-.029,.10,z+.155,.058,.78,.06,painted,M.siding);
      }
    }
    mesh.floor(-.53,.006,z+.12,1.06,1.87,c('#aa8e6e'),M.boards);
    mesh.box(1.08,1.30,front-.09,.37,.27,.048,c('#594f40'));
    mesh.at(1.27,0,front-.12,0,()=>{for(let i=0;i<3;i++)mesh.box(-.128,1.35+i*.052,-.011,.23-i*.035,.012,.01,ivory);});
    mesh.box(-1.25,1.77,front-.19,.19,.31,.13,charcoal);
    mesh.box(-1.232,1.82,front-.223,.15,.19,.039,c('#ffdc9c'),M.lamp);
    for(const side of [-1,1]){
      mesh.box(side*3.10-.12,0,z+.07,.24,.068,.24,steel);
      for(const dz of [.093,.255])mesh.round(side*3.10+.093,.068,z+dz,.017,.017,.014,steel,-1,6);
      mesh.box(side*3.1-.113,.88,z+.073,.226,.052,.232,wood,M.boards);
    }
    for(const [x,y,sz,w,h] of steps)mesh.box(x,y+h-.008,sz,w,.018,.052,c('#cfc5ab'));
    // A gabled shelter and a side ramp are characteristic of the Pokegama storefront.
    mesh.quad([-3.6,2.26,z-.15],[-3.6,2.26,front+.25],[0,3.55,front+.25],[0,3.55,z-.15],
      [.80,.84,.82],M.shingles,2.15,2.8);
    mesh.quad([0,3.55,z-.15],[0,3.55,front+.25],[3.6,2.26,front+.25],[3.6,2.26,z-.15],
      [.80,.84,.82],M.shingles,2.15,2.8);
    const signZ = z-.18;
    mesh.triangle([-3.54,2.26,z-.13],[3.54,2.26,z-.13],[0,3.55,z-.13],painted,M.siding,
      [[0,0],[4.4,0],[2.2,1.8]]);
    beam(mesh,[-3.62,2.24,signZ],[0,3.57,signZ],.14,fascia);
    beam(mesh,[3.62,2.24,signZ],[0,3.57,signZ],.14,fascia);
    mesh.quad([2.03,2.30,signZ],[-2.03,2.30,signZ],[-2.03,2.96,signZ],[2.03,2.96,signZ],
      ivory,M.sign,1,.5);
    mesh.quad([3.32,0,z+.28],[end,-.58,z+.28],[end,-.58,z+1.73],[3.32,0,z+1.73],planks,M.cedar,3,1);
    for (const k of [z+.29,z+1.72]) {
      beam(mesh,[3.35,.93,k],[end,.35,k],.105,painted);
      for (let x = 3.55; x < end; x += .67) {
        const y = -.58*(x-3.32)/(end-3.32);
        mesh.box(x,y+.019,k-.043,.08,.92,.08,painted,M.siding);
      }
    }
    mesh.box(-7.30,-.60,front-1.7,3.20,.55,1.40,[.83,.84,.80],M.granite);
    mesh.box(-7.24,-.084,front-1.62,3.08,.046,1.22,[.51,.49,.42],M.gravel);
    for (let i=0;i<3;i++) plant(mesh,-6.7+i*.93,-.12,front-.91,.66);
  }

  function featured(mesh, lot, interiorGeometry) {
    const { w, d, type } = lot;
    const office = type === 'office';
    const cabin = type === 'cabin';
    const brick = type === 'brick';
    const h = office ? 3.11 : type === 'brick' ? 5.60 : 2.74;
    const wall = lot.wallTone ? c(lot.wallTone) : lot.id === 'range' ? [.94,.88,.78] : lot.id === 'hoyt' ? [.51,.63,.66] : office ? [.58,.64,.64] : brick ? [.97,.90,.85] : cabin ? [.86,.68,.48] : [.80,.88,.76];
    const material = brick ? M.brick : cabin ? M.cedar : M.siding;
    if(lot.category){
      const front=-d/2,metal=c('#434d54');
      if(lot.season==='winter'){
        for(let i=0;i<13;i++)mesh.box(-w*.45+i*w*.072,2.53,front-.12,.07,.09,.06,c(i%2?'#e9cf80':'#bc5553'),M.lamp);
        mesh.box(1.49,.01,front-.72,.43,.32,.40,c('#a64245'),M.cloth);mesh.box(1.67,.012,front-.73,.07,.33,.42,c('#d4b96d'));
      }
      if(['Duplex','Townhouse','Condo'].includes(lot.category)){
        const units=lot.category==='Duplex'?2:lot.category==='Condo'?5:3;
        for(let unit=0;unit<units;unit++)mesh.box(1.55+unit*.25,1.14,front-.17,.20,.25,.11,metal,M.paint);
      }else if(lot.category==='Lakefront'){
        for(let i=0;i<8;i++)mesh.box(-w/2-2,.25,d/2+i*.36,1.46,.10,.33,c('#97734f'),M.oak);
        for(const x of [-w/2-2.2,-w/2-3.7])mesh.box(x,.07,d/2+2.4,.10,1.55,.10,metal);
        mesh.box(-w/2-3.7,1.52,d/2+2.4,1.60,.10,.12,metal);
      }else if(lot.category==='Vacant land'){
        for(const x of [-w*.72,w*.72])for(const z of [-d*.72,d*.72]){mesh.box(x,0,z,.07,.85,.07,c('#85765e'),M.oak);mesh.box(x,.65,z,.27,.16,.04,c('#ed8648'));}
      }else if(lot.category==='Commercial storefront'){
        mesh.box(-w*.43,2.2,front-.9,w*.86,.18,.92,c('#597e71'),M.cloth);
      }
    }
    const width = office ? 1.62 : 2.12;
    const wallDepth = .21;
    const front = -d / 2;
    mesh.box(-w / 2, -1.55, front, w, 1.55, d, [.78,.77,.73], M.concrete);
    mesh.floor(-w / 2 + .14, .003, front + .16, w - .28, d - .32,
      office ? [.82,.73,.61] : [.92,.83,.70], M.oak, 1.55);
    mesh.box(-w / 2, 0, d / 2 - wallDepth, w, h, wallDepth, wall, material, 1.25);
    for (const x of [-w / 2, w / 2 - wallDepth]) {
      if(lot.id==='duluth' && x>0){
        const l=-1.18,r=1.46;
        mesh.box(x,0,front,wallDepth,h,l-front,wall,material,1.25);
        mesh.box(x,0,l,wallDepth,1.06,r-l,wall,material,1.25);
        mesh.box(x,2.16,l,wallDepth,h-2.16,r-l,wall,material,1.25);
        mesh.box(x,0,r,wallDepth,h,d/2-r,wall,material,1.25);
      }else mesh.box(x, 0, front, wallDepth, h, d, wall, material, 1.25);
    }
    const sill=office?.83:.92, windowW=office?3.88:2.02, lintel=sill+(office?1.39:1.02);
    const facade=(x,y,span,rise)=>{
      mesh.box(x,y,front,span,rise,wallDepth,wall,material,1.25);
      mesh.box(x,y,front+.212,span,rise,.025,[.91,.88,.80],M.drywall);
    };
    for (const sign of [-1,1]) {
      const left=sign===-1?-w/2:width/2, right=sign===-1?-width/2:w/2;
      const pane=sign*w*.27-windowW/2;
      facade(left,0,pane-left,h);
      facade(pane,0,windowW,sill);
      facade(pane,lintel,windowW,h-lintel);
      facade(pane+windowW,0,right-pane-windowW,h);
    }
    mesh.box(-width / 2, 2.16, front, width, h - 2.16, wallDepth, wall, material, 1.25);
    door(mesh, -width / 2, front + .038, width, cabin ? c('#715c46') : c('#556058'), office?'outside':'moving');
    if (!office) landing(mesh, width + .77, front, 0, 1.38);
    for (const s of [-1, 1]) {
      const windowWidth = office ? 3.88 : 2.02;
      window(mesh, s * w * .27 - windowWidth / 2, office ? .83 : .92, front, windowWidth, office ? 1.39 : 1.02,false,true);
      if(office){
        const x=s*w*.27-windowWidth/2;
        mesh.box(x+.04,2.160,front-.043,windowWidth-.08,.040,.027,c('#8c9c9b'),M.glass);
        for(const edge of [x+.04,x+windowWidth-.07])mesh.box(edge,.85,front+.035,.027,1.36,.038,charcoal);
        for(let i=0;i<(s<0?4:2);i++)mesh.box(x+.05,2.17-i*.092,front+.12,windowWidth-.1,.052,.05,c('#b7b4a1'));
      }
      if (type==='brick'){const upperFloor=2.55,upperSill=upperFloor+.92;window(mesh,s*w*.27-1,upperSill,front,2,1.25);}
      mesh.at(s * (w / 2 + .01), 0, .14, s * Math.PI / 2, () => {
        window(mesh, -1.32, 1.06, 0, 2.64, 1.1,false,lot.id==='duluth' && s===1);
        if(lot.id==='duluth' && s===1){
          mesh.box(-1.23,1.15,-.097,1.12,.87,.02,c('#a6b5b5'),M.glass);
          const random=ND.rng(853);
          for(let i=0;i<32;i++){
            const x=-1.21+random()*1.05,y=1.17+random()*.73;
            mesh.box(x,y,-.112,.011+random()*.023,.015+random()*.058,.006,c('#c5cec8'));
          }
          mesh.box(.08,1.15,-.096,.024,.87,.018,c('#bfcecd'),M.glass);
        }
      });
    }
    for(const side of [-1,1]){
      if(!office && side===1){
        mesh.box(.83,1.73,front-.13,.14,.26,.10,charcoal);
        mesh.box(.851,1.78,front-.164,.098,.15,.037,c('#ffe3a5'),M.lamp);
      }
      if(!brick){
        mesh.box(side*w/2-(side===1?.14:.015),.015,front-.047,.16,h-.015,.13,ivory,M.boards);
        mesh.box(side*w/2-(side===1?.035:.016),.018,d/2-.14,.05,h-.018,.18,ivory,M.boards);
      }else{
        const cx=side*w*.27;
        for(const height of [2.02,4.74])for(let i=0;i<11;i++)
          mesh.box(cx-1.075+i*.196,height,front-.047,.183,.21,.071,c(i%4?'#a89283':'#c2ac91'),M.brick);
        mesh.box(cx-1.13,.81,front-.17,2.26,.105,.24,c('#aea18c'),M.concrete);
        mesh.box(cx-1.12,.795,front-.098,2.24,.018,.11,c('#695f54'));
      }
    }
    if (office) {
      roof(mesh, w, d, h, 2.0, [.74,.80,.82]);
      officePorch(mesh,front,lot.porch);
      mesh.box(-w / 2 + .23, 2.89, front + .19, w - .46, .062, d - .42, [.84,.83,.78], M.drywall);
      mesh.box(-w / 2 + .23, .075, d / 2 - .28, w - .46, 2.78, .065, [.87,.85,.79], M.drywall);
      for (const x of [-w/2+.239,w/2-.283]) {
        mesh.box(x,.075,front+.239,.045,2.78,d-.48,[.86,.84,.78],M.drywall);
      }
      if(interiorGeometry)interiorGeometry(()=>officeInterior(mesh));else officeInterior(mesh);
    } else {
      const rise = cabin ? 2.5 : 1.68;
      roof(mesh, w, d, h, rise);
      mesh.box(2.19,h+.29,1.9,.55,1.80,.52,[.80,.83,.79],M.brick,.84);
      mesh.box(2.135,h+2.079,1.845,.66,.073,.63,c('#98958a'),M.concrete);
      mesh.box(2.268,h+2.144,1.994,.36,.116,.31,c('#9a715c'));
      mesh.box(2.306,h+2.251,2.026,.286,.012,.244,c('#544b43'));
      if(brick){
        for(const side of [-1,1]){
          mesh.box(side*w/2-.014,-.056,front+.03,.032,.19,d-.06,c('#776e65'),M.brick);
          const left=side<0?-w/2:width/2;
          mesh.box(left,-.05,front-.018,(w-width)/2,.195,.027,c('#827569'),M.brick);
        }
      }
      mesh.box(-w / 2 + .14, 2.49, front + .18, w - .28, .06, d - .29, [.76,.77,.73], M.drywall);
      if(interiorGeometry)interiorGeometry(()=>homeInterior(mesh,lot));else homeInterior(mesh,lot);
      if (lot.id === 'range') {
        const pitch = (x) => h+rise*(1-x/(w/2+.32))+.032;
        for(const x of [2.14,2.47,2.80])mesh.quad([x,pitch(x),front+.22],[x+.31,pitch(x+.31),front+.22],[x+.31,pitch(x+.31),front+.71],[x,pitch(x),front+.71],c('#a27a50'),M.boards);
        mesh.quad([2.29,pitch(2.29),.94],[2.86,pitch(2.86),.94],[2.86,pitch(2.86),1.61],
          [2.29,pitch(2.29),1.61],c('#675b50'),M.granite);
        const course=.235,firstCourse=.925;
        for(const [x,j,t] of [[2.06,0,'#787063'],[2.38,1,'#746b61'],[2.70,1,'#918579']]){const z=firstCourse+j*course;
          mesh.quad([x,pitch(x)+.012,z],[x+.31,pitch(x+.31)+.012,z],[x+.31,pitch(x+.31)+.012,z+.24],[x,pitch(x)+.012,z+.24],c(t),M.shingles);}
        const heel=[2.39,pitch(2.39),1.67], lip=[2.97,pitch(2.97)+.22,1.54];
        mesh.quad([2.4,pitch(2.4)+.004,1.62],[2.99,pitch(2.99)+.004,1.54],
          [2.99,pitch(2.99)+.004,2.04],[2.4,pitch(2.4)+.004,2.04],c('#4b4540'));
        mesh.quad(heel,lip,[2.97,pitch(2.97)+.09,2.09],[2.39,pitch(2.39),2.09],c('#777a73'));
        beam(mesh,heel,lip,.018,c('#afb4aa'));
        mesh.box(2.15,h+2.09,1.84,.64,.08,.64,c('#545c59'));
      }
      if (cabin) {
        mesh.box(-w / 2 + .16, -.27, front - 2.5, w - .32, .27, 2.64, wood, M.cedar);
        for (const x of [-w / 2 + .42, w / 2 - .42]) mesh.box(x, 0, front - 2.21, .16, 2.37, .16, wood, M.oak);
        mesh.quad([-w / 2, 2.22, front - 2.55], [w / 2, 2.22, front - 2.55],
          [w / 2, 2.59, front + .03], [-w / 2, 2.59, front + .03], [.87,.88,.83], M.shingles, w, 2);
      }
    }
    if (lot.id==='duluth') {
      for(let j=0;j<4;j++)mesh.box(w/2-.055,-.22-j*.20,-d/2+j*d/4,.13,.26+j*.20,d/4-.015,c('#958c7b'),M.concrete);
      const end=w/2+.68;
      for(let row=0;row<4;row++)for(let i=0;i<7;i++){
        const tilt=Math.max(0,i-3)*.042;
        const x=end+tilt*(row+1), z=-2.8+i*.88+row%2*.13;
        mesh.box(x,-.23+row*.275-tilt*.46,z,.44,.263,.85,c(['#817c70','#968f80','#77776e'][(row+i)%3]),M.granite);
        if(row===3)mesh.box(x-.025,.85-tilt*.46,z-.04,.55,.10,.85,c('#b7ae99'),M.concrete);
      }
      for(const z of [-2.95,3.73])mesh.box(end+.73,-.2,z,.037,1.36,.037,wood);
      beam(mesh,[end+.73,1.02,-2.95],[end+.73,1.02,3.73],.016,c('#dec877'));
    }
    if (!office) {
      mesh.box(-1.25,-.18,front-3.76,2.5,.15,2.45,[.88,.88,.83],M.concrete);
      for(const side of [-1,1]) {
        const x=side*(w/2-.80);
        mesh.box(x-.51,-.04,front-.66,1.03,.27,.46,wood,M.oak);
        for(const dx of [-.31,.11]) plant(mesh,x+dx,.23,front-.43,.42);
      }
      if(cabin){chair(mesh,-w/2+1.2,0,front-1.23,.35,wood);table(mesh,-w/2+1.82,0,front-1.20,.50,.46,.42);}
      const x = w / 2 + 1.3;
      mesh.box(x, -.06, front - 4.12, .085, 1.48, .085, ivory);
      mesh.box(x - .49, 1.21, front - 4.13, 1.0, .07, .08, ivory);
      mesh.box(x - .37, .80, front - 4.15, .74, .38, .065, c('#587d70'));
    }
  }

  const houseTints = ['#d5cbb5','#b4c3be','#d4d6ce','#b5a696','#d9dac3','#92a4a1'].map(c);

  function house(mesh, r, dense, low = false) {
    const w = 6.9 + r() * 5.0;
    const d = 6.8 + r() * 3.4;
    const h = r() < .24 ? (dense ? 6.05 : 4.65) : 2.67 + r() * .63;
    const brick = dense && r() < .48;
    const tint = houseTints[Math.floor(r() * houseTints.length)];
    const mat = brick ? M.brick : M.siding;
    mesh.box(-w / 2, -1.17, -d / 2, w, 1.52, d, [.81,.79,.73], M.concrete);
    mesh.box(-w / 2, .35, -d / 2, w, h - .35, d, tint, mat, 1.37);
    roof(mesh, w, d, h, 1.37 + r() * 1.13, [.78 + r() * .19,.88,.86]);
    const z = -d / 2;
    const leftWindow=1.21+r()*.5;
    const rightWindow=1.23+r()*.54;
    const chimney=r()<.4;
    if (low) {
      mesh.box(-.46,.35,z-.037,.92,2.1,.05,c('#54615b'));
      mesh.box(-w*.34,1.03,z-.041,1.52,.96,.04,glass,M.glass);
      mesh.box(w*.23,1.03,z-.041,1.50,.96,.04,glass,M.glass);
      return { w,d };
    }
    door(mesh, -.46, z - .03, .92, c('#68726a'));
    landing(mesh, 1.49, z);
    window(mesh, -w * .34, 1.03, z - .025, leftWindow, .93);
    window(mesh, w * .23, 1.03, z - .025, rightWindow, .93);
    if (h > 4) {
      window(mesh, -w * .34, 3.35, z - .03, 1.21, .96);
      if(!brick){mesh.box(-w*.34+.055,3.405,z-.070,1.10,.32,.016,c('#c0c9c6'),M.cloth);}
      window(mesh, w * .23, 3.35, z - .03, 1.23, .96);
    }
    if (chimney) {
      mesh.box(w * .26, h - .10, d * .19, .54, 1.84, .47, [.90,.84,.77], M.brick, .86);
    }
    return { w, d };
  }

  function pine(mesh,h,r,low=false,clustered=false) {
    const sample=r();
    // Tall open-trunk red pine, narrow black spruce, and a full balsam fir skirt.
    const [spread,base,spacing,taper,tip]=sample<.33 ? [.24,.50,.075,.115,.76] :
      sample<.67 ? [.16,.30,.135,.163,.63] : [.245,.12,.165,.168,.51];
    const width=h*spread;
    mesh.round(0, -.21, 0, h * .034, h * .009, h * .91, [.80,.80,.72], M.bark, 6);
    const shades = [[.87,1.10,.80], [.93,1.20,.89], [.94,1.13,.80]];
    const offset = r() * 6.28;
    const tiers=clustered?(low?[1,2,4]:[1,2,3,4]):low?[0,2,4]:[0,1,2,3,4];
    for (const tier of tiers) {
      const y = h*(base+tier*spacing);
      const rad = width*(1-tier*taper);
      const top = h*(tip+tier*(1-tip)/4);
      const lean=(tier+1)*h*.004,stagger=Math.sin(offset+tier*4.1)*h*.012;
      const n = low ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const a = offset + (i + tier / 3) * Math.PI * 2 / n;
        const b = a + Math.PI * 2 / n;
        const t = [.88,.58,1,.71][i % 4];
        const u = [.88,.58,1,.71][(i + 1) % 4];
        mesh.triangle([Math.cos(b) * rad * u, y + h * (.03 + .035 * u), Math.sin(b) * rad * u],
          [Math.cos(a) * rad * t, y + h * (.03 + .035 * t), Math.sin(a) * rad * t],
          [lean, top+stagger, -lean*.46], shades[tier % 3].map((v,k)=>v*(.84+tier*.044)+(k===2?.036:0)), M.needles, [[0,0],[.91,0],[.54,1.17]]);
      }
    }
  }

  function birch(mesh, h, r, low = false) {
    mesh.round(0,-.15,0,low?.215:.17,low?.103:.07,h*.87,c('#e4dfcb'),-1,low?5:8);
    if(!low){
      for(let i=0;i<9;i++){
        const a=i*2.397,at=h*(.07+i*.075),rad=.168-i*.008;
        mesh.at(0,at,0,a,()=>{
          mesh.box(-.055,0,rad*.91,.11,.018,.012,c('#615e54'));
          if(i%3===0) mesh.triangle([-.06,.019,rad],[.075,.085,rad-.005],[.048,.041,rad+.047],c('#d1c4ad'));
        });
      }
      if(Math.sin(h*42)>.35)beam(mesh,[.1,-.12,0],[.51,h*.64,-.22],.15,c('#c6c1ae'));
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 2.399;
      const end = [Math.cos(a) * h * .126, h * (.58 + r() * .32), Math.sin(a) * h * .126];
      if (low && (i===1 || i===3)) continue;
      beam(mesh, [0,h * (.34 + i * .07),0], end, .08, [.72,.70,.62]);
      if(!low){
        const fork=[end[0]*.66,end[1]-.24,end[2]*.66];
        beam(mesh,fork,[end[0]*1.12,end[1]+.38,end[2]*.84],.036,c('#baa98a'));
        mesh.ellipsoid(Math.cos(a)*.103,h*(.34+i*.07)-.055,Math.sin(a)*.103,.073,.046,.072,c('#676251'),-1,7,3);
      }
      mesh.ellipsoid(...end, h*(low?.171:.157), h*.149, h*.148, [.98,1.30,.79], M.needles, low?5:8, 3);
    }
  }

  function pole(mesh, tall = 7.0, power = false) {
    mesh.round(0, -.15, 0, .13, .068, tall, power ? [.67,.68,.58] : steel, power ? M.bark : -1, 7);
    if (power) {
      mesh.box(-.99, tall - .54, -.049, 1.98, .10, .10, steel);
      for (const s of [-1, 1]) {
        mesh.round(s*.86,tall-.44,0,.059,.053,.22,steel,-1,6);
        for(const h of [0,.073,.143])mesh.round(s*.86,tall-.43+h,0,.093,.061,.035,c('#aeb9ac'),M.glass,8);
      }
    } else {
      beam(mesh, [0,tall-.43,0], [0,tall-.12,-1.28], .073, steel);
      mesh.box(-.11, tall - .187, -1.52, .22, .086, .47, steel);
      mesh.box(-.079, tall - .202, -1.47, .158, .016, .36, c('#e0cf9c'), M.lamp);
      for(const radius of [.22,.32])mesh.ellipsoid(0,tall-.196,-1.30,radius,radius*.53,radius*1.16,c('#f0d4a2'),M.halo,8,4);
      mesh.box(-.055,.80,-.132,.11,.075,.02,c('#d2c496'),M.reflector);
    }
  }

  function suv(tint, compact = false) {
    const mesh = new Mesh();
    const width = compact ? .87 : .98;
    const long = compact ? 1.93 : 2.26;
    const base = compact ? .68 : .91;
    const top = compact ? 1.39 : 1.74;
    const hood = long * .59;
    const darkTrim = c('#303432');
    // The body narrows at each wheel well. The painted fenders follow the tires.
    const waist=width*.73, wheelZ=long*.632, arch=.421, axle=.352;
    mesh.box(-waist,.34,-long,waist*2,base-.34,long*2,tint,M.paint);
    const panels=[[-long,-wheelZ-arch],[-wheelZ+arch,wheelZ-arch],[wheelZ+arch,long]];
    for(const side of [-1,1]){
      const x=side*width,inside=side*waist;
      for(const [start,end] of panels)mesh.box(Math.min(x,inside),.34,start,width-waist,base-.34,end-start,tint,M.paint);
      for(const mid of [-wheelZ,wheelZ])for(let i=0;i<12;i++){
        const a=Math.PI*i/12,b=Math.PI*(i+1)/12,z1=mid+Math.cos(a)*arch,z2=mid+Math.cos(b)*arch;
        const y1=Math.min(base-.006,axle+Math.sin(a)*arch),y2=Math.min(base-.006,axle+Math.sin(b)*arch);
        mesh.quad([x,y1,z1],[x,y2,z2],[x,base,z2],[x,base,z1],tint,M.paint);
        mesh.quad([inside,y1,z1],[inside,y2,z2],[x,y2,z2],[x,y1,z1],darkTrim);
        mesh.quad([inside,base,z1],[x,base,z1],[x,base,z2],[inside,base,z2],tint,M.paint);
        if(i>0 && i<11)beam(mesh,[x,y1,z1],[x,y2,z2],.023,darkTrim);
      }
    }
    mesh.box(-width * .97, .30, -long - .079, width * 1.94, .16, .17, darkTrim);
    mesh.box(-width * .96, .29, long - .068, width * 1.92, .16, .17, darkTrim);
    mesh.box(-width * .94, base - .12, -long - .014, width * 1.88, .12, .068, darkTrim);
    mesh.box(-.33, base - .10, -long - .054, .66, .093, .067, steel);
    mesh.box(-.152, .44, -long - .052, .304, .10, .016, ivory);
    mesh.box(-.152, .49, long + .012, .304, .10, .016, ivory);
    if (!compact) {
      mesh.quad([-.265,.418,-long-.079],[.265,.418,-long-.079],[.265,.618,-long-.079],[-.265,.618,-long-.079],ivory,M.plate);
      mesh.quad([.265,.468,long+.041],[-.265,.468,long+.041],[-.265,.668,long+.041],[.265,.668,long+.041],ivory,M.plate);
    }
    if(compact){
      mesh.ellipsoid(-.34,base+.34,-.21,.13,.16,.12,c('#bb8c70'),-1,9,5);
      mesh.ellipsoid(-.34,base+.14,-.18,.24,.19,.17,c('#7c6e64'),M.cloth,8,4);
      mesh.ellipsoid(-.34,base+.45,-.19,.14,.065,.12,charcoal,-1,8,4);
    }
    if(!compact){
      for(const s of [-1,1]){
        for(const z of [-.51,1.15])mesh.box(s*.69-.035,top+.03,z,.07,.082,.11,darkTrim);
        mesh.box(s*.69-.036,top+.105,-.59,.072,.045,1.89,steel);
        beam(mesh,[s*.42,base+.027,-hood-.012],[s*.21,base+.115,-hood+.095],.025,darkTrim);
        for(const z of [.21,1.47])mesh.box(s*width-.007,.39,z,.015,.48,.018,darkTrim);
        mesh.box(s*width-.008,.78,.30,.018,.032,.17,steel);
      }
    }
    mesh.quad([-width*.93,base,-hood], [width*.93,base,-hood], [width*.73,top,-hood+.57],
      [-width*.73,top,-hood+.57], glass, compact?M.windshield:M.glass);
    mesh.quad([width*.93,base,long-.15], [-width*.93,base,long-.15], [-width*.73,top,long-.49],
      [width*.73,top,long-.49], glass, M.glass);
    mesh.box(-width*.74, top - .02, -hood+.55, width*1.48, .081, long+hood-.97, tint,M.paint);
    for (const side of [-1,1]) {
      const x = side * width;
      mesh.quad([x*.93,base,-hood],[x*.73,top,-hood+.57],[x*.73,top,long-.49],[x*.93,base,long-.15],
        glass, M.glass);
      beam(mesh,[x*.93,base,-hood],[x*.73,top,-hood+.57],.062,darkTrim);
      beam(mesh,[x*.73,top,long-.49],[x*.93,base,long-.15],.074,darkTrim);
      beam(mesh,[x*.94,base,-hood],[x*.94,base,long-.15],.046,steel);
      beam(mesh, [x*.94,base,.19],[x*.735,top,.25],.079,tint);
      mesh.box(x-.049,.34,-wheelZ+arch,.098,.102,2*(wheelZ-arch),darkTrim);
      mesh.box(side * (width - .19) - .13, base-.075, -long-.06, .26, .11, .045, c(compact?'#c9dfec':'#f2e1bb'), M.lamp);
      mesh.box(side * (width - .135) - .10, base-.05, long-.03, .20, .145, .085, c('#902e23'), M.lamp);
      beam(mesh,[x*.89,base+.18,-hood+.43],[x*1.19,base+.27,-hood+.49],.06,darkTrim);
      mesh.box(x*1.19-.14,base+.24,-hood+.40,.28,.16,.17,tint,M.paint);
      mesh.box(x*1.19-.139,base+.235,-hood+.407,.278,.041,.163,darkTrim);
      mesh.box(x*1.19-.12,base+.26,-hood+.57,.24,.12,.015,c('#b9d5e2'),M.reflector);
      if(!compact)mesh.box(x*1.19-.10,base+.342,-hood+.585,.18,.016,.012,c('#e5f2ef'),M.reflector);
      for (const t of [-1,1]) {
        const z = t * long * .632;
        if(!compact && t<0)continue;
        mesh.ellipsoid(x*.91,.353,z,.169,.344,.368,c('#242726'),M.cloth,14,7);
        mesh.box(x*.91-.115,.004,z-.11,.23,.043,.22,c('#272a28'),M.cloth);
        mesh.ellipsoid(x*1.028,.353,z,.039,.283,.299,c('#353735'),-1,14,6);
        mesh.ellipsoid(x * 1.047, .365, z, .035,.207,.207, steel, -1, 12, 6);
        mesh.ellipsoid(x * 1.074, .365, z, .017,.077,.077, darkTrim, -1, 8, 4);
      }
    }
    return mesh;
  }

  function cockpit(steer=0,handsFree=false) {
    const mesh = new Mesh();
    const dash = c('#30373a');
    const cloth = c('#525651');
    const trim = c('#7a847c');
    mesh.box(-.948,.65,-1.45,1.896,.42,.55,dash,M.cloth);
    mesh.box(-.938,1.07,-1.42,1.876,.057,.51,dash,M.cloth);
    if(handsFree){
      mesh.box(-.128,1.126,-1.21,.038,.124,.042,charcoal);
      handset(mesh,-.110,1.285,-1.19,0,true);
    }
    mesh.box(-.698,1.13,-1.31,.60,.16,.23,dash);
    mesh.box(-.666,1.155,-1.075,.536,.105,.021,c('#182528'),M.glass);
    mesh.box(.028,1.173,-1.295,.216,.113,.105,dash);
    mesh.box(.033,1.179,-1.188,.206,.099,.007,c('#1c2a29'));
    mesh.box(-.380,1.201,-1.050,.132,.012,.012,c('#cdb47c'),M.lamp);
    mesh.box(-.145,.908,-1.031,.305,.194,.124,c('#182120'));
    mesh.box(-.123,.939,-.904,.254,.127,.026,c('#456b65'),M.glass);
    mesh.box(-.092,1.016,-.875,.173,.009,.007,c('#a3cfab'),M.lamp);
    mesh.box(-.167,.35,-.94,.334,.60,1.39,dash,M.cloth);
    mesh.box(-.105,.95,-.55,.21,.024,.34,trim);
    mesh.round(0,.975,-.39,.043,.041,.06,trim,-1,8);
    for (const side of [-1,1]) {
      const x = side*.86;
      mesh.box(x-.07,.47,-.94,.14,.56,1.62,cloth,M.cloth);
      mesh.box(x-.099,1.03,-.90,.197,.054,1.48,dash);
      beam(mesh,[x,1.059,-1.39],[side*.725,1.78,-.72],.084,dash);
      mesh.box(side*.553-.14,1.085,-1.307,.28,.009,.099,c('#252c2b'));
      for (let i=0;i<6;i++) {
        mesh.box(side*.553-.133+i*.043,1.097,-1.286,.015,.008,.057,trim);
      }
    }
    const wheel = (angle) => [-.426+Math.cos(angle)*.179,1.239+Math.sin(angle)*.179,-.767-Math.sin(angle)*.06];
    for (let i=0;i<16;i++) beam(mesh,wheel(i*Math.PI/8),wheel((i+1)*Math.PI/8),.039,c('#222526'));
    beam(mesh,[-.426,1.17,-1.04],[-.426,1.239,-.778],.075,dash);
    mesh.box(.21,.47,-.36,.54,.14,.63,cloth,M.cloth);
    mesh.box(.24,.56,.19,.48,.51,.10,cloth,M.cloth);
    mesh.box(-.76,1.095,-1.79,1.53,.045,.27,c('#596e62'),M.paint);
    for (const spokes of [.42,2.70,4.72].map(a=>a+steer*1.22)) {
      beam(mesh,[-.426,1.239,-.778],wheel(spokes),.051,dash);
    }
    mesh.ellipsoid(-.426,1.24,-.763,.073,.062,.035,dash,-1,10,6);
    mesh.box(-.167,1.629,-1.165,.334,.112,.039,charcoal);
    mesh.box(-.155,1.644,-1.123,.31,.084,.008,c('#768d96'),M.glass);
    // The moving road reflection is painted onto this face by the world.
    return mesh;
  }

  function dashboardDigit(value) {
    const mesh=new Mesh(), lit=c('#baeace');
    const strokes=[[0,.069,.036,.008],[.031,.036,.007,.035],[.031,.004,.007,.033],
      [0,0,.036,.008],[-.002,.004,.007,.033],[-.002,.036,.007,.035],[0,.034,.036,.008]];
    const digits=['012345','12','01643','01623','5612','05623','056432','012','0123456','012356'];
    for (const index of digits[value]) {
      const [x,y,w,h]=strokes[Number(index)];
      mesh.box(x,y,0,w,h,.003,lit,M.lamp);
    }
    return mesh;
  }

  function mailbox(mesh) {
    mesh.box(-.069,-.064,-.056,.138,1.12,.112,wood,M.oak);
    mesh.box(-.071,-.045,-.058,.142,.25,.118,c('#79705d'),M.bark);
    mesh.ellipsoid(.224,1.016,-.020,.020,.023,.019,steel,-1,6,4);
    mesh.box(-.202,.89,-.171,.404,.203,.386,c('#586764'),M.paint);
    mesh.box(-.177,1.09,-.171,.354,.072,.386,c('#586764'),M.paint);
    mesh.box(-.181,.908,-.193,.362,.176,.027,c('#6f8074'),M.paint);
    mesh.box(.205,1.004,-.038,.033,.16,.041,c('#974a34'));
    mesh.box(.209,1.149,-.106,.028,.057,.101,c('#974a34'));
  }

  function streetMarker(mesh,name,crossStreet) {
    mesh.round(0,-.045,0,.041,.037,2.45,steel,-1,7);
    const blade=(name,y,rotation)=>{
      const letters=Array.from(name);
      const suffix=/\s(?:Avenue|Ave|Street|St|Road|Rd|Drive|Dr|Boulevard|Blvd|Lane|Ln|Way|Trail|Trl)\.?$/i.exec(name);
      const pitch=Math.min(.112,2.20/letters.length);
      const advances=letters.map((l,i)=>pitch*(suffix && i>suffix.index?.82:1));
      const width=advances.reduce((sum,n)=>sum+n,.12);
      mesh.at(0,y,0,rotation,()=>{
        mesh.box(-width/2,0,-.037,width,.225,.074,c('#32624e'));
        mesh.box(-.062,.04,.042,.124,.115,.039,steel);
        mesh.box(-.061,.059,-.063,.122,.077,.026,steel);
        for(const edge of [-1,1])mesh.box(edge*(width*.5-.04)-.014,.095,-.042,.028,.028,.083,c('#98a398'));
        mesh.box(-.046,-.018,-.06,.092,.018,.122,c('#949e94'));
        for (const angle of [0,Math.PI]) mesh.at(0,0,0,angle,()=>{
          let x=-width/2+.06;
          for (const [i,letter] of letters.entries()) {
            const n=Math.max(0,Math.min(94,letter.charCodeAt(0)-32));
            const u=(n%16+.22)/16,v=1-(Math.floor(n/16)+1)/8;
            const u2=u+.56/16,v2=v+1/8;
            const advance=advances[i],suffixLetter=suffix && i>suffix.index;
            const cap=suffixLetter?.182:!crossStreet?.218:.209,base=suffixLetter?.029:.014;
            const a=[x,base,.041], b=[x+advance,base,.041], d=[x,cap,.041], e=[x+advance,cap,.041];
            x+=advance;
            mesh.triangle(a,b,e,ivory,M.streetLetter,[[u,v],[u2,v],[u2,v2]]);
            mesh.triangle(a,e,d,ivory,M.streetLetter,[[u,v],[u2,v2],[u,v2]]);
          }
        });
      });
    };
    blade(name,2.13,0);
    if (crossStreet) blade(crossStreet,2.38,Math.PI/2);
  }

  function shrub(mesh,low=false) {
    mesh.ellipsoid(0,.27,0,.43,.28,.34,c('#758767'),low?M.needles:M.shrubFar,6,3);
    if(low)return;
    for (const [x,y,z,w] of [[0,.21,0,.27],[-.21,.26,.08,.21],[.23,.28,-.06,.24],[.03,.41,.07,.23]]) {
      mesh.ellipsoid(x,y,z,w,w*.77,w*.90,c('#758767'),M.shrubNear,7,4);
    }
  }

  // Ring measurements are height, half-width and depth. The same cut is used at both distances.
  function garment(mesh, rings, tint, segments) {
    const point=(ring,i)=>[ring[1]*Math.sin(i*2*Math.PI/segments),ring[0],-ring[2]*Math.cos(i*2*Math.PI/segments)];
    for(let j=1;j<rings.length;j++){
      const low=rings[j-1],high=rings[j];
      for(let i=0;i<segments;i++){
        mesh.quad(point(low,i+1),point(low,i),point(high,i),point(high,i+1),tint,M.garment);
      }
    }
  }

  function outfitMesh(mesh,agent,h,width,depth,cloth,trousers,distant) {
    const cut=agent.outfit || 'workshirt';
    const skirt=cut==='skirt-suit',coat=cut==='trench',cardigan=cut==='cardigan',vest=cut==='vest',plaid=cut==='workshirt';
    const hem=coat?.64:cardigan?.71:.79,flare=coat?1.21:cardigan?1.11:skirt?1.01:.96;
    const waist=coat || skirt?.83:cardigan?.91:1,segments=distant?8:12;
    const shade=cloth.map(v=>v*.64),trim=cloth.map(v=>Math.min(1,v*1.33+.035));
    if(skirt){
      garment(mesh,[[.50*h,width*1.19,.158],[.77*h,width*1.05,.142],[.94*h,width*.86,.128]],trousers,segments);
    }
    garment(mesh,[[hem*h,width*flare,depth],[.98*h,width*waist,depth],[1.24*h,width,depth],
      [1.30*h,width*.91,depth*.86],[1.36*h,.071,.066]],cloth,segments);
    if(coat){
      garment(mesh,[[.950*h,width*.87,depth*1.03],[.989*h,width*.86,depth*1.03]],shade,segments);
      if(!distant)mesh.box(-.026,.953*h,-depth-.010,.052,.031*h,.012,c('#b39a65'),M.paint);
    }
    if(vest || plaid){
      const bands=plaid?[1.01,1.09,1.17,1.25]:[1.00,1.10,1.20];
      for(const y of bands){
        if(distant && y<1.15)continue;
        const w=y>1.24?width*.99:width;
        garment(mesh,[[y*h,w*1.011,depth*1.012],[(y+(plaid?.020:.011))*h,w*1.011,depth*1.012]],shade,segments);
      }
      if(plaid && !distant)for(const a of [-1.05,-.46,.46,1.05,2.1,2.7,3.6,4.2]){
        const pt=(angle,y)=>[Math.sin(angle)*width*1.015,y*h,-Math.cos(angle)*depth*1.025];
        mesh.quad(pt(a+.055,.98),pt(a,.98),pt(a,1.24),pt(a+.055,1.24),trim,M.garment);
      }
    }
    const open=cardigan?.35:skirt || cut==='suit'?.22:.13;
    const base=cardigan?.81:vest?1.22:1.08;
    const inner=c(cardigan || skirt?'#e8dac0':vest?'#c0b59f':'#b6c5c6');
    const neck=[0,1.35*h,-.076],front=-(depth+.008);
    for(const side of [-1,1]){
      const lapel=[side*width*open,1.245*h,front];
      const bottom=[side*(cardigan?width*.30:.005),base*h,front];
      mesh.quad(neck,[side*.069,1.334*h,-.081],lapel,[0,1.245*h,front],inner,M.garment);
      mesh.quad([0,1.245*h,front],lapel,bottom,[0,base*h,front],inner,M.garment);
      if(!distant && !plaid)mesh.triangle([side*.073,1.323*h,-.091],[side*width*.56,1.257*h,-depth*.88],bottom,trim,M.garment);
    }
    if(distant)return;
    if(cut==='suit'){
      mesh.quad([-.024,1.287*h,front-.004],[.020,1.287*h,front-.004],[.030,1.115*h,front-.004],[0,1.088*h,front-.004],c('#81505b'),M.garment);
    }else if(cardigan || coat){
      for(const y of [1.085,1.16])mesh.ellipsoid(coat?.066:width*.39,y*h,front,.011,.010,.006,c('#bda47b'),M.paint,6,3);
    }else if(vest){
      mesh.box(-.005,.80*h,front,.010,.43*h,.009,c('#b7a787'),M.paint);
    }
  }

  function phoneActivity(seconds) {
    const cycle=seconds%12;
    if(cycle>=8)return 'call';
    return cycle%1.3<.42?'scroll':'text';
  }

  // The screen faces positive Z so it faces its owner when held in front of the chest.
  function handset(mesh,x,y,z,yaw,call,distant=false) {
    mesh.at(x,y,z,yaw,()=>{
      const rim=c('#bc9465'),caseColor=c('#313b42');
      mesh.box(-.047,-.080,-.010,.094,.160,.020,rim,M.paint);
      mesh.box(-.043,-.076,-.014,.086,.152,.005,caseColor);
      mesh.box(-.040,-.071,.011,.080,.142,.004,c(call?'#538884':'#7ca6b4'),M.lamp);
      if(distant)return;
      mesh.box(-.034,.040,-.019,.023,.026,.006,charcoal);
      mesh.box(-.027,.049,-.021,.010,.010,.004,steel);
      if(call){
        mesh.ellipsoid(0,.015,.017,.021,.021,.003,c('#cce9d8'),M.lamp,8,4);
        mesh.box(-.012,-.047,.016,.024,.010,.003,c('#d48271'),M.lamp);
      }else{
        mesh.box(-.032,.022,.016,.046,.019,.003,ivory,M.lamp);
        mesh.box(-.005,-.003,.016,.038,.017,.003,c('#315954'),M.paint);
      }
    });
  }

  function phoneInHand(activity) {
    const mesh=new Mesh(),skin=c('#c69173');
    handset(mesh,0,0,0,-.10,activity==='call');
    mesh.ellipsoid(.043,-.061,.003,.031,.053,.025,skin,M.skin,8,5);
    const tip=activity==='scroll'?[.001,.017,.020]:[.022,-.014,.020];
    beam(mesh,[.054,-.040,.020],tip,.019,skin,M.skin);
    beam(mesh,[.051,-.090,0],[.084,-.155,.010],.061,c('#ada996'),M.garment);
    return mesh;
  }

  function phoneArms(mesh,h,width,skin,sleeve,activity,step,distant) {
    const call=activity==='call',swipe=activity==='scroll';
    const shoulderY=1.25*h;
    function arm(side,elbow,hand){
      beam(mesh,[side*width*.92,shoulderY,0],elbow,.104,sleeve,M.garment);
      beam(mesh,elbow,hand,.083,sleeve,M.garment);
      mesh.ellipsoid(...hand,.041,.045,.037,skin,M.skin,distant?5:8,4);
    }
    if(call){
      arm(1,[width+.076,1.13*h,-.071],[.145,1.51*h,-.031]);
      arm(-1,[-width-.030,1.01*h,step*.038],[-width-.045,.82*h,step*.086]);
      handset(mesh,.124,1.54*h,-.025,Math.PI/2,true,distant);
    }else{
      arm(-1,[-width-.019,1.042*h,-.052],[-.008,1.205*h,-.245]);
      arm(1,[width+.023,1.06*h,-.039],[.104,1.206*h,-.235]);
      handset(mesh,.041,1.257*h,-.267,-.16,false,distant);
      if(!distant)beam(mesh,[.095,1.219*h,-.249],[swipe?.035:.059,(swipe?1.275:1.241)*h,-.250],.017,skin,M.skin);
    }
  }

  function person(agent,step = 0,gesture = '',activity = 'text') {
    const mesh = new Mesh();
    const short = agent.style === 'small';
    const longBeard = agent.style === 'bald-long-beard';
    const heavy = agent.style === 'heavy';
    const usesPhone=agent.id==='malcolm';
    const nod=!usesPhone && gesture==='nod';if(nod)gesture='';
    const signing=gesture.startsWith('seated-sign'),stroke=gesture==='seated-sign-b'?.045:0;
    const seated=gesture==='seated'||signing;if(seated)gesture=signing?'sign':'file';
    const carryingTV = agent.id === 'brother-malcolm';
    mesh.ellipsoid(0,.014,0,.144,.006,.125,c('#655f54'),M.shade,8,3);
    const h = short ? .78 : heavy ? 1.065 : agent.id === 'gaige' ? 1.045 : agent.id==='parker'?1.08:agent.id==='inspector'?.95:1;
    const jacket = c(agent.shirt);
    const hair = c(agent.hair);
    const skin = c(agent.skin || '#c69173');
    const skirt=agent.outfit==='skirt-suit',vest=agent.outfit==='vest';
    const denim=c(skirt?'#453d48':agent.outfit==='suit'?'#393f4c':vest?'#746454':'#394955');
    const legCloth=skirt?c('#514853'):denim;
    const sleeve=vest?c('#ada996'):jacket;
    const shoe = c('#3a3532');
    const signature=Array.from(agent.id||'').reduce((total,ch)=>(total*7+ch.charCodeAt(0))%113,0);
    const torso = heavy ? .363 : (agent.style === 'long' || agent.style === 'bob' || short ? .195 : .215)+(signature%11-5)*.0035;
    const distant=gesture==='distance';
    outfitMesh(mesh,agent,h,torso,heavy?.246:.141,jacket,denim,distant);
    if(usesPhone)phoneArms(mesh,h,torso,skin,sleeve,activity,step,distant);
    if(distant){
      mesh.ellipsoid(0,1.548*h,-.006,.106,.143*h,.111,skin,M.skin,7,4);
      if(!longBeard && agent.style!=='bald')mesh.ellipsoid(0,1.643*h,.014,.110,.066,.111,hair,-1,7,3);
      if(['long','bob','small'].includes(agent.style))mesh.ellipsoid(0,1.51*h,.062,.106,.137,.083,hair,-1,6,3);
      if(longBeard)mesh.ellipsoid(0,1.37*h,-.094,.139,.208,.109,hair,-1,6,4);
      if(carryingTV)mesh.box(-.30,1.02,-.325,.60,.35,.088,charcoal);
      for(const side of [-1,1]){
        const stride=step*side*.13;
        beam(mesh,[side*.10,.78*h,0],[side*.10,.105,stride],skirt?.101:.143,legCloth);
        mesh.box(side*.10-.072,.021,stride-.13,.144,.095,.23,shoe);
        if(!usesPhone)beam(mesh,[side*torso*.86,1.25*h,0],[side*(torso+.041),.84*h,-stride*.54],.105,sleeve);
      }
      return mesh;
    }
    for (const side of [-1, 1]) {
      const x = side * (heavy ? .137 : .10);
      const stride = step*side*.15;
      mesh.ellipsoid(x,.076+Math.max(0,stride)*.28,-.044+stride,heavy?.113:.087,.071,.153,shoe,-1,8,4);
      const leg = heavy ? .133 : skirt ? .071 : .091;
      const knee=[x,.40*h+Math.max(0,stride)*.13,stride*.58-.021];
      beam(mesh,[x,.76*h,0],knee,leg*1.47,legCloth);
      beam(mesh,knee,[x,.126*h,-.022+stride],leg*1.32,legCloth);
      mesh.ellipsoid(...knee,leg*.86,.105*h,leg*.82,legCloth,M.garment,8,4);
      if(usesPhone)continue;
      if (carryingTV) {
        mesh.ellipsoid(side*.239,1.12,-.018,.070,.178,.077,jacket,-1,10,6);
        beam(mesh,[side*.253,1.002,-.026],[side*.302,1.133,-.269],.095,jacket);
        mesh.ellipsoid(side*.302,1.147,-.290,.043,.050,.055,skin,-1,8,5);
      } else if(gesture && (side===1 || gesture==='cold' || gesture==='file')){
        const shoulder=[side*torso,1.25*h,-.012];
        const poses={
          sign:[[torso+.07,.992,-.079],[.091+stroke,.827,-.239]],
          sip:[[torso+.08,1.11,-.06],[.09,1.43,-.16]],
          keys:[[torso+.04,1.02,-.12],[.12,1.02,-.27]],
          sketch:[[torso+.03,1.095,-.16],[-.055,1.116,-.27]],
          phone:[[torso+.046,1.015,-.058],[.16,1.19,-.22]],
          call:[[torso+.105,1.204,-.042],[.133,1.527,-.037]],
          watch:[[torso+.050,1.045,-.054],[-.016,1.118,-.20]],
          point:[[torso+.09,1.15,-.15],[torso+.145,1.17,-.42]],
          low:[[torso+.04,.94,-.085],[.15,.84,-.30]],
          wave:[[torso+.11,1.17,-.06],[torso+.18,1.44,-.10]],
          file:[[side*(torso+.035),1.03,-.04],[side*.12,1.095,-.218]],
          cold:[[side*(torso+.068),.991,-.023],[side*torso*.71,.919,-.094]]
        };
        const [e,p]=poses[gesture],elbow=[e[0],e[1]*h,e[2]],hand=[p[0],p[1]*h,p[2]];
        beam(mesh,shoulder,elbow,.109,sleeve);beam(mesh,elbow,hand,.085,sleeve);
        mesh.ellipsoid(...hand,.046,.049*h,.038,skin,-1,7,4);
        if(side===1 && gesture==='phone'){mesh.box(p[0]-.043,p[1]*h-.025,p[2]-.06,.086,.134,.016,charcoal);mesh.box(p[0]-.036,p[1]*h-.016,p[2]-.064,.072,.113,.006,c('#73938c'),M.glass);}
        if(side===1 && gesture==='call'){
          mesh.box(p[0]-.013,p[1]*h-.046,p[2]-.039,.017,.139,.072,charcoal);
          mesh.box(p[0]-.015,p[1]*h-.035,p[2]-.035,.004,.115,.063,c('#718783'),M.glass);
        }
        if(side===1 && gesture==='phone')mesh.ellipsoid(p[0]-.035,p[1]*h+.025,p[2]-.030,.016,.023,.018,c('#c2a994'),M.skin,6,3);
        if(side===1 && gesture==='file'){mesh.box(-.125,1.03*h,-.242,.26,.19,.026,c('#b69668'),M.paint);
          mesh.box(-.126,1.04*h,-.247,.244,.159,.006,c('#e0dac6'),M.paper);
          mesh.ellipsoid(.122,1.118*h,-.249,.024,.045,.018,skin,M.skin,6,4);mesh.box(.039,1.214*h,-.244,.079,.035,.024,c('#c5a579'));}
        if(side===1 && gesture==='sign')mesh.box(.085+stroke,.805*h,-.27,.014,.087,.016,steel);
        if(side===1 && gesture==='sip')mesh.round(p[0],p[1]*h-.035,p[2]-.015,.047,.049,.09,c('#c9bea0'),M.paint,7);
        if(side===1 && gesture==='sketch'){mesh.box(-.13,1.075*h,-.297,.244,.013,.169,c('#e5dec8'),M.paper);mesh.box(-.061,1.090*h,-.28,.103,.003,.011,c('#846e51'));}
        if(side===1 && gesture==='watch')mesh.box(p[0]+.022,p[1]*h+.026,p[2]+.008,.043,.014,.05,steel);
      } else {
        mesh.ellipsoid(side*torso*.91,1.201*h,-.008,.058,.083*h,.066,sleeve,M.garment,9,5);
        mesh.ellipsoid(side*(torso+.034),1.04*h,-.015-stride*.40,heavy?.105:.064,.27*h,heavy?.11:.068,sleeve,M.garment,8,5);
        mesh.round(side*(torso+.034),.831*h,-.024-stride*.59,.055,.061,.035*h,sleeve.map(v=>v*.74),M.garment,8);
        mesh.ellipsoid(side*(torso+.038),.795*h,-.026-stride*.67,heavy?.060:.048,.078*h,.041,skin,-1,8,5);
      }
    }
    if(signing){
      beam(mesh,[-.028,1.491*h,-.109],[0,1.482*h,-.118],.008,c('#764d42'));
      beam(mesh,[0,1.482*h,-.118],[.028,1.491*h,-.109],.008,c('#764d42'));
    }
    if (agent.id==='mara') {
      mesh.ellipsoid(0,1.294*h,-.043,.092,.063,.089,c('#c98654'),M.garment,10,5);
      beam(mesh,[.032,1.284*h,-.116],[.063,1.151*h,-.151],.053,c('#c98654'),M.garment);
    }
    if (carryingTV) {
      mesh.box(-.305,1.029,-.325,.610,.346,.088,charcoal);
      mesh.box(-.290,1.051,-.333,.580,.305,.009,c('#2b3b44'),M.glass);
      mesh.box(-.168,1.108,-.243,.336,.171,.029,c('#45484b'));
      mesh.box(.260,1.038,-.334,.014,.007,.008,c('#73c4a7'),M.lamp);
    }
    if (agent.id==='inspector') {
      mesh.box(-.19,1.03*h,-.140,.38,.038,.019,c('#ecc35a'));
      mesh.box(-.16,.85*h,-.135,.32,.105,.06,c('#735037'),M.garment);
    } else if (agent.id==='parker') {
      mesh.box(-.025,1.10*h,-.145,.050,.19,.020,c('#853a43'));
      mesh.box(.067,1.18*h,-.127,.065,.027,.015,ivory);
    }
    if (agent.id === 'tanya') {
      const scarf = c('#f1d9b7');
      mesh.ellipsoid(0,1.302,-.036,.083,.067,.089,scarf,-1,10,5);
      beam(mesh,[-.039,1.284,-.108],[.032,1.106,-.124],.042,scarf);
    }
    const headStart=mesh.data.length;
    mesh.round(0, 1.268 * h, -.008, .066, .059, .236 * h, skin, -1, 8);
    mesh.ellipsoid(0, 1.55 * h, -.005, .101, .139 * h, .112, skin, -1, 14, 8);
    mesh.ellipsoid(0, 1.555*h, -.112, .027, .037, .037, skin, -1, 8, 5);
    for (const side of [-1, 1]) {
      mesh.ellipsoid(side * .102, 1.55*h, -.004, .024, .043, .025, skin, -1, 6, 4);
      mesh.ellipsoid(side*.043,1.574*h,-.109,.023,.013,.013,c('#dcd6bf'),-1,8,5);
      mesh.ellipsoid(side*.043,1.574*h,-.121,.010,.010,.007,c('#413f38'),-1,8,5);
      mesh.box(side*.041-.017,1.592*h,-.111,.036,.008,.012,hair);
    }
    if(['inspector','gene','liz'].includes(agent.id)){
      for(const s of [-1,1]){
        const x=s*.047;
        mesh.box(x-.037,1.588*h,-.129,.074,.006,.011,c('#c0bba3'));
        mesh.box(x-.037,1.554*h,-.127,.074,.006,.010,charcoal);
        for(const k of [-1,1])mesh.box(x+k*.035,1.554*h,-.127,.006,.036*h,.010,charcoal);
        beam(mesh,[s*.082,1.583*h,-.122],[s*.106,1.576*h,.012],.006,charcoal);
      }
      mesh.box(-.014,1.58*h,-.131,.028,.005,.009,steel);
    }
    mesh.ellipsoid(.003,1.504*h,-.113,.035,.009,.010,c('#895e52'),-1,8,4);
    if (agent.style === 'bald' || longBeard) {
      for (const side of [-1,1]) mesh.ellipsoid(side * .087, 1.583*h, .033, .027,.076,.079,hair,-1,8,5);
      if (longBeard) mesh.ellipsoid(0,1.534*h,.063,.096,.073*h,.063,hair,-1,12,5);
    } else {
      mesh.ellipsoid(0, 1.648*h, .015, .107,.067+(signature%5)*.004,.110,hair,-1,12,6);
      mesh.ellipsoid((signature%5-2)*.006,1.579*h,.073,.082,.062+(signature%7)*.006,.054,hair,-1,10,5);
      mesh.ellipsoid(-.024,1.635*h,-.062,.080,.042,.060,hair,-1,10,5);
      if (['long','bob','small'].includes(agent.style)) {
        mesh.ellipsoid(0, 1.498*h, .066, .103, agent.style === 'long' ? .218 : .127, .067, hair,-1,12,6);
        for (const side of [-1,1]) mesh.ellipsoid(side*.091,1.532*h,.052,.028,.125,.064,hair,-1,8,5);
      }
    }
    if (agent.style === 'broccoli') {
      for (const [x, y, z] of [[-.063,.011,-.045],[.048,.032,-.047],[-.006,.059,.006],[.068,-.01,.004],[-.067,.019,.048]]) {
        mesh.ellipsoid(x, 1.677*h+y,z,.065,.063,.069,hair,-1,8,5);
      }
      mesh.ellipsoid(-.118,1.516*h,-.005,.009,.011,.010,ivory,-1,6,4);
    }
    if (longBeard) {
      const beard = c('#392921');
      const highlights = c('#46352c');
      mesh.ellipsoid(0,1.395*h,-.093,.128,.166*h,.109,beard,-1,14,8);
      mesh.ellipsoid(0,1.298*h,-.126,.081,.130*h,.067,beard,-1,14,7);
      for (const side of [-1,1]) {
        mesh.ellipsoid(side*.077,1.446*h,-.066,.052,.103*h,.087,beard,-1,10,6);
        mesh.ellipsoid(side*.043,1.338*h,-.153,.040,.113*h,.052,highlights,-1,10,6);
        mesh.ellipsoid(side*.027,1.522*h,-.145,.049,.018*h,.036,highlights,-1,8,4);
      }
    } else if (agent.style === 'beard' || agent.style === 'shortbeard') {
      mesh.ellipsoid(0,1.475*h,-.052,.090,.073,.082,
        agent.style === 'beard' ? c('#261f1c') : c('#9b795c'), -1,12,6);
    } else if (heavy) {
      mesh.ellipsoid(0,1.454*h,-.062,.108,.096,.091,c('#8e8e88'),-1,12,7);
      mesh.ellipsoid(0,1.521*h,-.127,.067,.027,.034,hair,-1,10,5);
    }
    if(usesPhone && activity!=='call'){
      const pitch=activity==='scroll'?.31:.27,cos=Math.cos(pitch),sin=Math.sin(pitch),pivot=1.39*h;
      for(let i=headStart;i<mesh.data.length;i+=12){
        const y=mesh.data[i+1]-pivot,z=mesh.data[i+2],ny=mesh.data[i+4],nz=mesh.data[i+5];
        mesh.data[i+1]=pivot+y*cos+z*sin;mesh.data[i+2]=z*cos-y*sin;
        mesh.data[i+4]=ny*cos+nz*sin;mesh.data[i+5]=nz*cos-ny*sin;
      }
    }
    for(let i=0;i<mesh.data.length;i+=12)if(mesh.data[i+6]===skin[0] && mesh.data[i+7]===skin[1] && mesh.data[i+8]===skin[2])mesh.data[i+11]=M.skin;
    if(nod)for(let i=0;i<mesh.data.length;i+=12){const amount=Math.max(0,(mesh.data[i+1]-1.38*h)/.30);mesh.data[i+1]-=.026*amount;mesh.data[i+2]-=.032*amount;}
    if(seated){
      // Fold at the hip and knee while keeping the shoe soles on the floor.
      for(let i=0;i<mesh.data.length;i+=12){
        const y=mesh.data[i+1],t=Math.min(1,Math.max(0,(y-.40*h)/(.36*h)));
        mesh.data[i+1]-=t*.25*h;
        mesh.data[i+2]-=.38*(1-t);
      }
    }
    return mesh;
  }

  function yardSign(mesh) {
    const post = c('#efece2');
    mesh.box(-.62,0,-.05,.09,1.62,.09,post,M.oak);
    mesh.box(-.62,1.53,-.05,1.36,.08,.09,post,M.oak);
    for (const x of [-.44,.56]) mesh.box(x,1.25,-.02,.025,.29,.025,steel);
    mesh.box(-.5,.66,-.02,1.18,.6,.05,c('#8f1f19'));
    const z = -.035, x0 = -.47, x1 = .65, y0 = .69, y1 = 1.23;
    mesh.triangle([x1,y0,z],[x0,y0,z],[x0,y1,z],ivory,M.sign,[[0,.5],[1,.5],[1,1]]);
    mesh.triangle([x1,y0,z],[x0,y1,z],[x1,y1,z],ivory,M.sign,[[0,.5],[1,1],[0,1]]);
    return mesh;
  }

  function doorNumber(mesh,x,y,z,number){
    const segments=[[0,.18,.08,.014],[.07,.09,.014,.09],[.07,0,.014,.09],[0,0,.08,.014],[0,0,.014,.09],[0,.09,.014,.09],[0,.087,.08,.014]];
    const digits=['012345','12','01643','01623','5612','05623','054623','012','0123456','012356'];
    const str=String(number||'');
    mesh.box(x-.05,y-.04,z-.025,str.length*.12+.07,.27,.038,c('#28392f'),M.paint);
    for(let i=0;i<str.length;i++)for(const j of digits[Number(str[i])]){
      const [dx,dy,w,h]=segments[Number(j)];mesh.box(x+i*.12+dx,y+dy,z-.042,w,h,.016,ivory,M.paint);
    }
  }

  function stairFlight(mesh,x,z,steps=5){
    const tread=.27,rise=.145;
    for(let i=0;i<steps;i++)mesh.box(x-.5,0,z+i*tread,1,(i+1)*rise,tread,c(i%2?'#ab835e':'#977658'),M.oak);
    for(const i of [0,steps-1])mesh.box(x+.47,(i+1)*rise,z+i*tread+.08,.044,.80,.044,steel);
    beam(mesh,[x+.49,rise+.80,z+.09],[x+.49,steps*rise+.80,z+(steps-1)*tread+.09],.055,c('#74583d'),M.oak);
  }

  function lockedDoor(lot) {
    const mesh = new Mesh();
    mesh.box(-2.12,.013,0,2.12,2.13,.061,lot.type==='cabin'?c('#6e5136'):c('#58635b'),M.oak);
    for(const face of [-.012,.062]){
      mesh.box(-.90,1.24,face,.76,.66,.015,glass,M.glass);
      mesh.box(-1.95,1.24,face,.76,.66,.015,glass,M.glass);
      mesh.box(-1.008,.081,face,.973,.203,.014,c('#837f71'),M.paint);
      const knob=face<0?-.061:.074;
      mesh.box(-.96,.886,face,.066,.170,.015,steel);
      mesh.box(-.944,.954,knob,.036,.037,.068,steel);
      mesh.box(-.943,.964,face<0?-.079:.127,.141,.032,.023,steel);
    }
    mesh.box(-1.005,.015,-.003,.971,.042,.064,c('#574d3c'),M.oak);
    for(const z of [-.066,.14]){
      mesh.ellipsoid(-.811,.979,z,.021,.016,.016,c('#9aa29a'),M.paint,8,4);
      mesh.ellipsoid(-.94,.978,z,.025,.021,.021,steel,-1,8,4);
    }
    for(let i=0;i<9;i++)mesh.floor(-.99+i*.103,.015,-.004,.046,.063,c(i%3?'#756046':'#978066'),M.boards);
    return mesh;
  }

  function loggingTruck(part='both') {
    const mesh=new Mesh(),paint=c('#84917e');
    function tire(side,z){
      mesh.ellipsoid(side*1.05,.52,z,.205,.51,.51,charcoal,-1,10,5);
      mesh.ellipsoid(side*1.244,.52,z,.045,.26,.26,steel,-1,9,4);
    }
    if(part!=='trailer'){
      mesh.box(-1.17,.55,-5.4,2.34,.44,3.50,charcoal);
      mesh.box(-.64,.60,-2.1,1.28,.23,1.34,charcoal);
      mesh.box(-1.17,.93,-5.35,2.34,1.12,2.96,paint);
      mesh.box(-1.12,1.98,-3.86,2.24,1.24,1.70,paint);
      mesh.box(-.99,2.13,-3.878,1.98,.79,.026,glass,M.glass);
      mesh.box(-1.23,.70,-5.54,2.46,.25,.21,steel);
      mesh.box(-.73,1.18,-5.37,1.46,.69,.043,charcoal);
      for(const side of [-1,1]){
        mesh.box(side*.94-.12,1.38,-5.406,.24,.19,.056,c('#fff3cf'),M.lamp);
        for(const z of [-4.43,-2.18])tire(side,z);
      }
    }
    if(part!=='cab'){
      for(const side of [-1,1]){
        mesh.box(side*.66-.082,.58,-.98,.164,.36,6.31,charcoal);
        mesh.box(side*.94-.13,.79,5.40,.26,.17,.053,c('#a22822'),M.lamp);
        for(const z of [3.2,4.45])tire(side,z);
        for(const z of [-.69,1.8,4.7])mesh.box(side*1.07-.061,1.10,z,.122,1.35,.12,steel);
      }
      for(const z of [-.76,1.82,4.67])mesh.box(-1.14,.93,z,2.28,.22,.25,steel);
      for(const z of [.20,3.64]){
        beam(mesh,[-1.03,1.36,z],[-.50,2.18,z],.062,c('#a57a43'));
        beam(mesh,[-.50,2.18,z],[.51,2.18,z],.062,c('#a57a43'));
        beam(mesh,[.51,2.18,z],[1.03,1.36,z],.062,c('#a57a43'));
        for(const s of [-1,1])mesh.box(s*1.16-.032,1.02,z,.064,.055,.15,c('#dd9a4a'),M.lamp);
      }
      for (let row=0;row<3;row++) {
        for (let i=0;i<5-row;i++) {
          const x=(i-(4-row)/2)*.39;
          const y=1.35+row*.284;
          const rear=4.77+i*.071;
          beam(mesh,[x,y,-.74+row*.15],[x+.018,y,rear],.30,[.82,.75,.64],M.bark);
          const r=.14+((row+i*3)%5)*.011;
          mesh.ellipsoid(x+.018,y,rear,r,r,.082,wood,M.oak,9,4);
          for(const factor of [.68,.41])mesh.ellipsoid(x+.018,y,rear+.068+(1-factor)*.015,r*factor,r*factor,.017,c(factor>.5?'#8e704c':'#b5966f'),-1,8,3);
        }
      }
    }
    return mesh;
  }

  function trailerWheelMarks(phase) {
    const mesh=new Mesh();
    for(const z of [3.2,4.45])for(const side of [-1,1])for(let spoke=0;spoke<3;spoke++){
      const theta=phase+spoke*2*Math.PI/3;
      mesh.ellipsoid(side*1.29,.52+.17*Math.sin(theta),z+.17*Math.cos(theta),.012,.043,.039,c('#455052'),-1,6,3);
    }
    return mesh;
  }

  function deer(phase=0,distant=false) {
    const mesh=new Mesh();
    const coat=c('#9b7550');
    const hoof=c('#3d332b');
    mesh.ellipsoid(0,.94,.09,.29,.31,.67,coat,-1,distant?6:9,distant?3:4);
    beam(mesh,[0,.98,-.37],[0,1.44,-.60],.26,coat);
    mesh.ellipsoid(0,1.47,-.70,.174,.181,.295,coat,-1,9,4);
    if(!distant)mesh.ellipsoid(0,1.39,-.94,.104,.079,.092,hoof,-1,7,4);
    mesh.ellipsoid(0,1.04,.65,.094,.13,.145,ivory,-1,6,4);
    for (const side of [-1,1]) {
      mesh.ellipsoid(side*(.145+.026*Math.sin(phase+side)),1.63+side*.019*Math.sin(phase),-.59,.079,.12,.066,coat,-1,7,4);
      for (const z of [-.32,.40]) {
        const stride=Math.sin(phase)*side*Math.sign(z)*.19,lift=Math.max(0,stride)*.45;
        beam(mesh,[side*.16,.87,z],[side*.18,.44,z+stride*.50],.09,coat);
        beam(mesh,[side*.18,.44,z+stride*.50],[side*.19,.095+lift,z+stride],.063,coat);
        mesh.box(side*.19-.046,.039+lift,z+stride-.039,.091,.089,.10,hoof);
      }
    }
    return mesh;
  }

  Object.assign(ND, { Models: { beam, featured, house, pine, birch, pole, suv, person, phoneActivity, phoneInHand, doorNumber, stairFlight, lockedDoor, yardSign, loggingTruck, trailerWheelMarks, deer,
    officePorchLayout,swivelChair,cockpit,dashboardDigit,mailbox,streetMarker,shrub } });
})();
