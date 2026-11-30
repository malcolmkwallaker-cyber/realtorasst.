'use strict';

(() => {
  const ND = globalThis.ND;
  const F32 = Float32Array;
  const TAU = 2 * Math.PI;
  const white = [1, 1, 1];
  const graphicsKey = 'north-desk-graphics';
  const autoGraphicsKey = 'north-desk-auto-graphics';
  const lightingKey = 'north-desk-lighting';

  function preferredGraphics() {
    try {
      const saved = localStorage.getItem(graphicsKey);
      if (['low','medium','high'].includes(saved)) return saved;
    } catch {}
    return 'high';
  }

  function softwareRenderer(gl) {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    return /swiftshader|llvmpipe|softpipe|software|warp/i.test(renderer);
  }

  const SURFACE = Object.freeze({
    asphalt: 0, grass: 1, concrete: 2, siding: 3, shingles: 4, brick: 5,
    oak: 6, bark: 7, gravel: 8, water: 9, needles: 10, cedar: 11, drywall: 12,
    granite: 13, boards: 14, cloth: 15, glass: -2, lamp: -3, sign: -4, shade: -5, paint: -6, plate: -7, streetLetter: -8, windshield: -9, skin:-10, paper:-11, roadPaint:-12, halo:-13, reflector:-14, shrubNear:-15, shrubFar:-16, garment:-17,
  });

  function color(hex) {
    const rgb = Number.parseInt(hex.slice(1), 16);
    return [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function unit(v) {
    const len = Math.hypot(...v) || 1;
    return v.map((n) => n / len);
  }

  function angle(yaw, pitch = 0) {
    return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  }

  function frame(eye, yaw, pitch, aspect, fov) {
    const forward = angle(yaw, pitch);
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    return { eye, forward, right, up: cross(right, forward), aspect, zoom: 1 / Math.tan(fov * 0.5) };
  }

  function project(camera, point) {
    const d = point.map((n, i) => n - camera.eye[i]);
    const depth = dot(d, camera.forward);
    if (depth < 0.09) return null;
    return [0.5 + dot(d, camera.right) * camera.zoom / (depth * camera.aspect * 2),
      0.5 - (dot(d, camera.up) * camera.zoom / depth+(camera.shiftY||0))*.5];
  }

  function rng(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  class Mesh {
    constructor() {
      this.data = [];
      this.poses = [[0, 0, 0, 1, 0]];
    }

    // Geometry is authored with the front at negative Z.
    position(point) {
      const [x, y, z, c, s] = this.poses[this.poses.length - 1];
      return [x + c * point[0] - s * point[2], y + point[1], z + s * point[0] + c * point[2]];
    }

    at(x, y, z, yaw, draw) {
      const [px, py, pz] = this.position([x, y, z]);
      const [, , , c, s] = this.poses[this.poses.length - 1];
      this.poses.push([px, py, pz, c * Math.cos(yaw) - s * Math.sin(yaw),
        s * Math.cos(yaw) + c * Math.sin(yaw)]);
      draw(this);
      this.poses.pop();
    }

    triangle(a, b, c, tint = white, material = -1, coords = [[0, 0], [1, 0], [0, 1]], normals) {
      const p = this.position(a);
      const q = this.position(b);
      const r = this.position(c);
      const face = normals ? null : unit(cross(q.map((n, i) => n - p[i]), r.map((n, i) => n - p[i])));
      const [,,,cos,sin] = this.poses[this.poses.length-1];
      for (const [index, point] of [p, q, r].entries()) {
        const n = normals?.[index];
        const normal = n ? [n[0]*cos-n[2]*sin,n[1],n[0]*sin+n[2]*cos] : face;
        this.data.push(...point, ...normal, ...tint, ...coords[index], material);
      }
    }

    quad(a, b, c, d, tint = white, material = -1, u = 1, v = 1, normals) {
      this.triangle(a, b, c, tint, material, [[0, 0], [u, 0], [u, v]], normals);
      this.triangle(a, c, d, tint, material, [[0, 0], [u, v], [0, v]],
        normals && [normals[0],normals[2],normals[3]]);
    }

    floor(x, y, z, w, d, tint, material, tile = 2) {
      this.quad([x, y, z + d], [x + w, y, z + d], [x + w, y, z], [x, y, z],
        tint, material, w / tile, d / tile);
    }

    box(x, y, z, w, h, d, tint, material = -1, tile = 1.7) {
      const a = [x, y, z];
      const b = [x + w, y, z];
      const c = [x + w, y + h, z];
      const e = [x, y + h, z];
      const f = [x, y, z + d];
      const g = [x + w, y, z + d];
      const k = [x + w, y + h, z + d];
      const l = [x, y + h, z + d];
      this.quad(b, a, e, c, tint, material, w / tile, h / tile);
      this.quad(f, g, k, l, tint, material, w / tile, h / tile);
      this.quad(a, f, l, e, tint, material, d / tile, h / tile);
      this.quad(g, b, c, k, tint, material, d / tile, h / tile);
      this.quad(e, l, k, c, tint, material, d / tile, w / tile);
      this.quad(f, a, b, g, tint, material, d / tile, w / tile);
    }

    round(x, y, z, bottom, top, height, tint, material = -1, sides = 10) {
      if(Mesh.compactCurves)sides=Math.min(sides,7);
      for (let i = 0; i < sides; i++) {
        const a = i * TAU / sides;
        const b = (i + 1) * TAU / sides;
        const [ax, az, bx, bz] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
        this.quad([x + bx * bottom, y, z + bz * bottom], [x + ax * bottom, y, z + az * bottom],
          [x + ax * top, y + height, z + az * top], [x + bx * top, y + height, z + bz * top],
          tint, material, 1 / sides, height);
        if (top > 0) {
          this.triangle([x, y + height, z], [x + bx * top, y + height, z + bz * top],
            [x + ax * top, y + height, z + az * top], tint, material);
        }
      }
    }

    ellipsoid(x, y, z, rx, ry, rz, tint, material = -1, slices = 10, rows = 5) {
      if(Mesh.compactCurves){slices=Math.min(slices,7);rows=Math.min(rows,4);}
      const ring = (j) => {
        const b = j*Math.PI/rows;
        const sin = Math.sin(b);
        const cos = Math.cos(b);
        return Array.from({length:slices+1},(_,i) => {
          const a = i*TAU/slices;
          const px = Math.cos(a)*sin;
          const pz = Math.sin(a)*sin;
          return { point:[x+rx*px,y+ry*cos,z+rz*pz],normal:unit([px/rx,cos/ry,pz/rz]) };
        });
      };
      let upper = ring(0);
      for (let j = 0; j < rows; j++) {
        const lower = ring(j+1);
        for (let i = 0; i < slices; i++) {
          const [a,b,c,d] = [upper[i],upper[i+1],lower[i+1],lower[i]];
          // Each polar cap has only one non-degenerate triangle per segment.
          if(j>0)this.triangle(a.point,b.point,c.point,tint,material,[[0,0],[1/slices,0],[1/slices,1/rows]],[a.normal,b.normal,c.normal]);
          if(j<rows-1)this.triangle(a.point,c.point,d.point,tint,material,[[0,0],[1/slices,1/rows],[0,1/rows]],[a.normal,c.normal,d.normal]);
        }
        upper = lower;
      }
    }
  }

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPosition;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColor;
    layout(location=3) in vec2 aUV;
    layout(location=4) in float aMaterial;
    uniform vec3 uEye, uRight, uUp, uForward, uOffset;
    uniform vec2 uLens, uYaw;
    uniform float uShiftY;
    out vec3 vPosition, vNormal, vColor;
    out vec2 vUV;
    flat out int vMaterial;
    void main() {
      mat2 r = mat2(uYaw.x, uYaw.y, -uYaw.y, uYaw.x);
      vec3 p = aPosition;
      p.xz = r * p.xz;
      p += uOffset;
      vec3 n = aNormal;
      n.xz = r * n.xz;
      vec3 d = p - uEye;
      float depth = dot(d, uForward);
      gl_Position = vec4(dot(d, uRight) * uLens.x, dot(d, uUp) * uLens.y + uShiftY * depth,
        depth * 1.000045 - 0.18, depth);
      if(aMaterial==-12. || aMaterial==-14.)gl_Position.z-=min(.0015,depth*.000012);
      vPosition = p;
      vNormal = n;
      vColor = aColor;
      vUV = aUV;
      vMaterial = int(aMaterial);
    }
  `;

  const atmosphere = `
    uniform vec3 uSun, uHaze, uZenith, uSunTint;
    uniform float uDay, uRain, uTime;
    uniform bool uLow;
    float hash(vec2 p) {
      p = fract(p * vec2(.1031,.11369));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
        mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
    }
    vec3 skyColor(vec3 ray) {
      float up = max(0., ray.y);
      vec3 sky = mix(uHaze, uZenith, pow(up, .52));
      float radial = max(0., dot(ray,uSun));
      sky += uSunTint*.41 * pow(radial, 22.) * uDay * (1. - uRain*.81);
      return sky;
    }
  `;

  const fragment = `#version 300 es
    precision highp float;
    precision highp sampler2D;
    precision highp sampler2DArray;
    in vec3 vPosition, vNormal, vColor;
    in vec2 vUV;
    flat in int vMaterial;
    uniform sampler2DArray uMaterials;
    uniform sampler2D uSign;
    uniform sampler2D uPlate, uStreetLetters;
    uniform sampler2D uShadow;
    uniform vec3 uEye, uShadowCenter,uForward;
    uniform vec3 uHeadlight, uBeam;
    uniform vec3 uRoomCenter;
    uniform vec2 uRoomAxis, uRoomHalfSize;
    uniform float uRoomCeiling, uExposure, uWetness;
    uniform float uSnow, uMist;
    uniform mat3 uShadowBasis;
    uniform bool uShadows, uHeadlights, uRoom, uHillside,uSpeaking,uArcade;
    ${atmosphere}
    out vec4 oColor;
    float sunlight(float facing) {
      if (!uShadows || facing < .01) return 1.;
      vec3 q = uShadowBasis * (vPosition-uShadowCenter);
      float edge = max(abs(q.x),abs(q.y));
      if (edge >= .99 || abs(q.z) >= 1.) return 1.;
      vec2 uv = q.xy*.5+.5;
      vec2 texel = 1. / vec2(textureSize(uShadow,0));
      float depth = q.z*.5+.5 - (.00084 + (1.-facing)*.00103);
      float blocker=texture(uShadow,uv).r;
      float gap=max(0.,depth-blocker);
      float penumbra=mix(1.03,3.15,smoothstep(.0007,.075,gap));
      float cameraDistance=length(vPosition-uEye);
      float seen = 0.;
      for (int y=0;y<2;y++) {
        for (int x=0;x<2;x++) {
          vec2 offset = (vec2(x,y)-.5)*texel*penumbra;
          seen += step(depth,texture(uShadow,uv+offset).r);
        }
      }
      float shade=mix(.13,1.,seen*.25);
      if(vMaterial==10)shade=mix(shade,1.,smoothstep(28.,95.,cameraDistance)*.62);
      return mix(shade,1.,smoothstep(.77,.99,edge));
    }

    void main() {
      vec3 view = vPosition - uEye;
      float dist = length(view);
      vec3 dir = normalize(view);
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n *= -1.;
      bool indoors = false;
      if (uRoom) {
        vec3 offset = vPosition-uRoomCenter;
        vec2 local = vec2(dot(offset.xz,uRoomAxis),dot(offset.xz,vec2(-uRoomAxis.y,uRoomAxis.x)));
        indoors = all(lessThanEqual(abs(local),uRoomHalfSize)) && offset.y>=-.04 && offset.y<=uRoomCeiling;
      }
      vec3 paint = vColor;
      if(vMaterial==-15 || vMaterial==-16){
        float swap=smoothstep(24.,37.,dist),sampleAt=hash(floor(gl_FragCoord.xy));
        if((vMaterial==-15 && sampleAt<swap) || (vMaterial==-16 && sampleAt>=swap))discard;
        paint*=texture(uMaterials,vec3(vUV,10.)).rgb;
      }
      if(vMaterial==-17 && !uLow){
        float weave=texture(uMaterials,vec3(vUV,15.)).g;
        paint*=.94+.21*weave;
      }
      if (vMaterial >= 0) {
        vec2 uv = vUV;
        if (vMaterial == 9) uv += vec2(uTime * .027, uTime * .013);
        vec3 tex = texture(uMaterials, vec3(uv, float(vMaterial))).rgb;
        paint *= tex;
        if (vMaterial == 6 || vMaterial == 14 || vMaterial == 11) {
          if(vMaterial==6 || vMaterial==11){
            vec2 across=vPosition.xz*.91;
            if(abs(n.y)>.92 && vMaterial==11){
              float rings=sin(length((fract(across)-.5)*vec2(1.,1.24))*65.);
              paint*=1.+.051*rings*(1.-smoothstep(5.,19.,dist));
            }else if(abs(n.y)<.24)uv=vec2(vPosition.y,abs(n.x)>.7?vPosition.z:vPosition.x);
          }
          float bend=noise(vec2(uv.x*.9,uv.y*2.7));
          float phase=uv.y*92.+bend*7.0+sin(uv.x*3.3);
          float detail=(1.-smoothstep(.35,2.5,fwidth(phase)))*(1.-smoothstep(18.,75.,dist));
          paint *= 1.+.048*detail*sin(phase);
        }
        if(vMaterial==3 || vMaterial==11 || vMaterial==5) {
          vec2 surface=abs(n.x)>.6?vPosition.zy:vPosition.xy;
          if(vMaterial==5){
            float course=vPosition.y/.103;
            float row=floor(course);
            vec2 cell=vec2((vPosition.x+vPosition.z)/.228+mod(row,2.)*.5,course);
            vec2 seam=min(fract(cell),1.-fract(cell));
            float mortar=1.-smoothstep(.014,.105,min(seam.x,seam.y));
            float detail=1.-smoothstep(.05,.48,max(fwidth(cell.x),fwidth(cell.y)));
            float cluster=hash(floor(vec2(cell.x*.18,row*.34)));
            float pale=smoothstep(.974,.99,hash(floor(cell)+.73))*detail;
            paint=mix(paint*(.95+.075*hash(floor(cell))+.043*cluster),vec3(.52,.48,.405),mortar*detail*.38);
            paint=mix(paint,paint*.91+vec3(.13,.115,.092),pale);
            float lip=(1.-smoothstep(.018,.10,seam.y))*detail;
            n=normalize(n+vec3(0.,lip*(fract(cell.y)<.5?.16:-.10),0.));
          }else{
            float course=surface.y/.17,visible=1.-smoothstep(.08,.5,fwidth(course));
            float board=surface.x/3.4+hash(vec2(floor(course),1.37)),joint=min(fract(board),1.-fract(board));
            float end=(1.-smoothstep(.0007,.0029+fwidth(board),joint))*visible*(1.-smoothstep(10.,38.,dist));
            float knots=noise(vec2(surface.x*2.,course*.17+hash(vec2(floor(course),4.87))*3.));
            paint*=1.+visible*(.035-.094*exp(-fract(course)*14.)-.096*end)+.025*(knots-.5);
            float ledge=exp(-fract(course)*14.)*visible;
            n=normalize(n+vec3(0.,ledge*.13,0.));
            paint*=1.+.022*max(0.,n.x)*uDay;
            if(uRoom){
              float grade=vPosition.y-uRoomCenter.y;
              float splash=(1.-smoothstep(.02,.48,grade))*(.45+.55*noise(surface*vec2(3.1,1.47)));
              paint=mix(paint,paint*vec3(.77,.74,.67),splash*.57);
            }
          }
        } else if (vMaterial == 4) {
          vec2 row=uv*vec2(3.,6.);
          row.x+=mod(floor(row.y),2.)*.5;
          vec2 cell=fract(row);
          float edge=min(cell.x,cell.y);
          float visible=1.-smoothstep(.05,.27,max(fwidth(uv.x)*3.,fwidth(uv.y)*6.));
          paint *= 1.+visible*(.044*(noise(floor(row))-.5)-.057*(1.-smoothstep(.012,.09,edge)));
        } else if (vMaterial == 1 && uLow) {
          paint *= .94+.12*noise(vPosition.xz*.13);
        }
      }
      if(vMaterial==13 || vMaterial==2){
        vec2 surface=abs(n.y)>.55?vPosition.xz:abs(n.x)>.60?vPosition.zy:vPosition.xy;
        float grain=noise(surface*4.6);
        if(vMaterial==13 && !indoors){float moss=smoothstep(.48,.89,abs(n.y))*noise(surface*.23);paint=mix(paint,paint*vec3(.77,.86,.64),moss*.37);
          float frost=uSnow*smoothstep(.20,.52,abs(n.y))*(1.-smoothstep(.58,.90,abs(n.y)));paint=mix(paint,vec3(.72,.78,.76),frost*(.35+.37*grain));}
        paint*=.96+.075*grain;
        if(!uLow && dist<42.){
          float a=noise(surface*12.0),b=noise(surface*12.0+vec2(.27,0.));
          n=normalize(n+vec3(b-a,0.,a-b)*.058*(1.-smoothstep(9.,42.,dist)));
        }
      }
      if (vMaterial == -4) paint = texture(uSign,vUV).rgb;
      if (vMaterial == -7) paint = texture(uPlate,vec2(1.0-vUV.x,vUV.y)).rgb;
      if (vMaterial == -8){
        vec3 glyph=texture(uStreetLetters,vUV).rgb;
        float oblique=1.-abs(dot(n,-dir));
        if(!uLow && dist<23.){
          vec3 neighbor=texture(uStreetLetters,vUV+fwidth(vUV)*.21).rgb;
          glyph=max(glyph,neighbor*oblique*.86);
        }
        paint=mix(glyph,vec3(.20,.38,.31),smoothstep(uLow?24.:55.,uLow?42.:90.,dist)*.86);
      }
      if (!indoors && uSnow>.02 && (vMaterial==1 || vMaterial==4 || vMaterial==10 || vMaterial==11 || vMaterial==14 || vMaterial==8)) {
        float shelterNoise=noise(vPosition.xz*.42);
        float surfaceUp=vMaterial==1 || vMaterial==4?abs(n.y):max(0.,n.y);
        float cover=uSnow*(.31+.69*shelterNoise)*smoothstep(.12,.66,surfaceUp);
        if(vMaterial==8)cover*=.43+.35*noise(vPosition.xz*vec2(.82,.23));
        paint = mix(paint,vec3(.81,.87,.89),cover*(vMaterial==10?.43:.88));
      }
      float bounce = .07 + .17 * max(n.y, 0.);
      float shadow = max(dot(n,uSun), 0.);
      float sun = sunlight(shadow);
      vec3 light = mix(vec3(.26,.31,.42), vec3(.42,.47,.54), uDay) + bounce;
      light += uSunTint * (shadow * sun * uDay * (1. - uRain * .68));
      if(!indoors && (vMaterial==3 || vMaterial==11 || vMaterial==5)){
        float shade=(1.-shadow*sun)*max(0.,-n.z);
        light+=vec3(-.012,.011,.052)*shade*uDay;
        float east=max(0.,n.x)*max(0.,uSun.x)*(1.-smoothstep(.20,.74,uSun.y));
        light+=vec3(.13,.058,.014)*east*uDay;
        if(uRoom){float upper=smoothstep(1.75,2.9,vPosition.y-uRoomCenter.y);light+=vec3(.055,.046,.031)*upper*uDay;}
      }
      if (indoors) {
        vec2 delta=vPosition.xz-uRoomCenter.xz;
        vec2 axis=vec2(-uRoomAxis.y,uRoomAxis.x);
        float fromFront=dot(delta,axis)+uRoomHalfSize.y;
        float daylight=uDay*(1.-uRain*.32)*exp(-max(0.,fromFront)*.23);
        float across=dot(delta,uRoomAxis);
        float drift=fromFront*.20*dot(uSun.xz,uRoomAxis);
        float spread=.63+.135*max(0.,fromFront);
        vec2 panes=(vec2(across-drift)+vec2(-1.,1.)*uRoomHalfSize.x*.55)/spread;
        float leftPool=exp(-panes.x*panes.x*.48),rightPool=exp(-panes.y*panes.y*.48);
        float windowGlow=daylight*(.065+.73*min(1.35,leftPool+rightPool));
        vec3 localPoint=vec3(across,vPosition.y-uRoomCenter.y,fromFront);
        float lamp=1./(1.+dot(localPoint-vec3(-uRoomHalfSize.x+.43,1.48,1.89),localPoint-vec3(-uRoomHalfSize.x+.43,1.48,1.89))*.55);
        float recess=smoothstep(1.6,2.5,localPoint.y)*smoothstep(.65,1.,abs(across)/uRoomHalfSize.x);
        float stripes=1.-smoothstep(.016,.065,abs(fract((across+fromFront*uSun.x)*.84)-.5));
        float shadeEdge=1.-smoothstep(.04,.48,abs(fromFront-(1.62+.32*uSun.x)));
        float floorBeam=windowGlow*smoothstep(.65,.98,n.y)*(1.-stripes*.58)*(1.-shadeEdge*.12);
        float roomDepth=smoothstep(.28,.90,fromFront/(uRoomHalfSize.y*2.));
        float overhead=1./(1.+dot(localPoint-vec3(0.,2.65,2.2),localPoint-vec3(0.,2.65,2.2))*.55);
        vec3 fill=mix(vec3(.57,.58,.59),vec3(.94,.925,.90),uDay)*(1.-recess*.13-roomDepth*.045);
        light=mix(light,fill,.88)+vec3(.58,.65,.70)*windowGlow+uSunTint*floorBeam*.44;
        light+=vec3(.85,.55,.29)*(lamp+.28*overhead)*(1.10-.45*uDay);
        float utility=smoothstep(.08,.72,across/uRoomHalfSize.x)*smoothstep(.22,.76,roomDepth);
        light+=vec3(-.035,.013,.056)*utility*uDay;
        if(uHillside)light+=vec3(-.025,.005,.037)*(1.-windowGlow);
        float threshold=smoothstep(0.,.85,fromFront);
        light+=vec3(.052,.032,.014)*(1.-smoothstep(0.,1.1,localPoint.y))*threshold;
      }
      vec3 lit = paint * light;
      if (!indoors && uHeadlights && dist<73.) {
        vec3 beamRay = vPosition-uHeadlight;
        float travel = length(beamRay);
        float cone = smoothstep(vMaterial==8?.881:.91,.989,dot(beamRay/max(travel,.01),uBeam));
        float elevation=beamRay.y/max(1.,length(beamRay.xz));
        float cutoff=1.-smoothstep(.012,.075,elevation);
        float glow=cone*cutoff*(1.-smoothstep(4.,65.,travel))*(.55+.45*max(n.y,0.));
        float reflective=(vMaterial==-8 || vMaterial==-7 || vMaterial==-12 || vMaterial==-4 || vMaterial==-14)?1.65:1.;
        lit+=paint*vec3(.92,.80,.61)*glow*reflective*(1.-.55*uDay);
        lit+=vec3(.26,.27,.25)*uSnow*glow*.17;
      }
      if(vMaterial==0){
        float longSeam=abs(fract(vUV.y*1.27+.027*noise(vUV*.95))-.16);
        float seam=(1.-smoothstep(.001,.011+fwidth(vUV.y),longSeam))*smoothstep(.46,.62,noise(vPosition.xz*.055));
        float local=1.-smoothstep(.10,.28,abs(fract(vUV.y*2.65)-.49));
        vec2 cell=vPosition.xz*.64;float web=abs(fract(cell.x+sin(cell.y*3.0)*.15)-.5);
        float crack=(1.-smoothstep(.006,.028+fwidth(cell.x),web))*local*smoothstep(.60,.79,noise(vPosition.xz*.083))*(1.-smoothstep(9.,44.,dist));
        float ribbon=abs(sin(vPosition.x*.46+vPosition.z*.67+.70*sin(vPosition.z*.91)+.22*sin(vPosition.x*1.94)));
        float tar=(1.-smoothstep(.009,.031+fwidth(ribbon),ribbon))*smoothstep(.63,.75,noise(vPosition.xz*.075))*(1.-smoothstep(11.,48.,dist));
        lit=mix(lit,lit*vec3(.58,.56,.54),tar*.65);
        lit*=(1.-uWetness*.28)*(1.-seam*.28-crack*.22);
        lit=mix(lit,vec3(dot(lit,vec3(.26,.56,.18)))*vec3(.94,.98,.99),.13*smoothstep(.04,.30,length(fwidth(vPosition.xz))));
      }else if(vMaterial==8){
        lit*=1.-uRain*.22;
        lit*=.94+.13*noise(vPosition.xz*.33);
      }
      if (!uLow && vMaterial == 1) {
        float ground = noise(vPosition.xz*.066);
        float detail = noise(vPosition.xz*1.5);
        lit *= mix(vec3(.66,.72,.60),vec3(1.23,1.16,.96),ground)*mix(.88,1.12,detail);
      }
      if (!indoors && !uLow && n.y>.70 && (vMaterial == 0 || vMaterial == 2 || vMaterial==8 || vMaterial==14)) {
        float grain = noise(vPosition.xz * .31);
        float hollow=grain+.065*noise(vPosition.xz*.83);
        float damp=uWetness*(.16+.84*smoothstep(.23,.70,hollow));
        float fresnel = pow(1.-max(0.,dot(n,-dir)),3.);
        lit *= .88 + grain*.19;
        float pool=smoothstep(.86-uWetness*.36,.96-uWetness*.32,hollow)*uWetness;
        float rippleCell=max(length(fract(vPosition.xz*.81)-.5),.001);
        float ring=cos(rippleCell*51.-uTime*6.)*exp(-rippleCell*5.)*uRain;
        vec3 reflected=skyColor(reflect(dir,n));
        if(uRoom && dist<32.){
          vec2 toward=uRoomCenter.xz-vPosition.xz;float len=max(.1,length(toward));
          float wall=pow(max(0.,dot(normalize(reflect(dir,n).xz),toward/len)),6.)*(1.-smoothstep(4.,23.,len));
          reflected=mix(reflected,vec3(.60,.57,.46)*(.46+.54*uDay),wall*.49);
        }
        reflected=mix(reflected,uHaze,abs(ring)*.21);
        lit=mix(lit,vec3(.65,.72,.73),uSnow*damp*.31);
        lit=mix(lit,reflected*(1.+ring*.055),damp*(.07+.33*fresnel)+pool*.13);
        lit=mix(lit,vec3(.49,.45,.37),.055*damp*(1.-pool));
      }
      if(!indoors && (vMaterial==6 || vMaterial==11 || vMaterial==14)){
        float shelter=0.;
        if(uRoom){
          vec3 offset=vPosition-uRoomCenter;
          vec2 site=vec2(dot(offset.xz,uRoomAxis),dot(offset.xz,vec2(-uRoomAxis.y,uRoomAxis.x)));
          vec2 beyond=abs(site)-uRoomHalfSize;
          shelter=(1.-smoothstep(.06,.64,max(beyond.x,beyond.y)))*smoothstep(.50,1.70,offset.y);
        }
        float wet=uWetness*(.28+.72*smoothstep(.24,.86,n.y))*(1.-.87*shelter);
        lit*=1.-wet*.16;
      }
      if (vMaterial == 9) {
        float reflectivity = .23;
        if (!uLow) {
          vec2 wave = vPosition.xz;
          float shelter=.48+.52*noise(wave*.025);
          float calm=(1.-uRain)*smoothstep(.10,.63,abs(dir.y))*(1.-shelter);
          float morning=smoothstep(.03,.24,uSun.y)*(1.-smoothstep(.32,.65,uSun.y))*smoothstep(-.15,.35,uSun.x);
          float footprint=1.-smoothstep(36.,420.,dist);
          float offshore=mix(.67,1.,shelter);
          float crest=sin(dot(wave,vec2(.54,.31))*offshore+uTime*1.17);
          float crosswind=cos(dot(wave,vec2(.24,-.71))+uTime*.94);
          n=normalize(n+vec3(crest,0.,crosswind)*(.020+.039*footprint)*shelter);
          lit=mix(lit,uHaze,(.04+.025*crest)*shelter*(1.-uMist*.35));
          float shoreReflection=smoothstep(.50,.73,noise(vec2(wave.x*.031+crest*.008,wave.y*.009)));
          lit*=1.-shoreReflection*.12*(1.-footprint*.56);
          lit=mix(lit,vec3(.28,.35,.28)*(.42+.58*uDay),.12*shelter*footprint*max(0.,-dir.y));
          reflectivity = (.24+.55*pow(1.-max(0.,dot(n,-dir)),4.)+calm*morning*.20)*(1.-uMist*.32);
        }
        float glint = uLow ? 0. : pow(max(0., dot(reflect(dir,n),uSun)), mix(175.,104.,clamp(uSun.y,0.,1.)));
        vec3 reflection=reflect(dir,n);
        float moon=uLow?0.:pow(max(0.,dot(reflection,normalize(vec3(-uSun.x,.30,-uSun.z)))),174.);
        vec3 reflectedWater=uLow?mix(uHaze,uZenith,smoothstep(.02,.85,reflection.y)):skyColor(reflection);
        lit = mix(lit,reflectedWater,reflectivity)+glint*.78*uDay*sun+vec3(.34,.42,.52)*moon*(1.-uDay)*(1.-uRain);
      }
      if (vMaterial == -2 || vMaterial == -9) {
        float reflectivity = .26 + .46 * pow(1. - max(0.,dot(n,-dir)),3.);
        vec3 reflected=reflect(dir,n);
        if(uSpeaking && dist<8.)reflectivity*=.73;
        float dusty=vMaterial==-2?noise(vPosition.xz*.77+vPosition.y*.33):0.;
        vec3 sheen=mix(skyColor(reflected),uHaze,.33*dusty+.22*smoothstep(8.,75.,dist));
        lit=mix(lit,sheen,min(.61,reflectivity)*(1.-dusty*.17));
        if(!indoors)lit*=.70+.30*uDay;
      }
      if (!uLow && vMaterial == -6) {
        float angle = max(0.,dot(n,-dir));
        float shine = pow(max(0.,dot(reflect(dir,n),uSun)),64.);
        lit = mix(lit,skyColor(reflect(dir,n)),.08+.24*pow(1.-angle,3.)) +
          vec3(.95,.78,.56)*(shine * sun * uDay * (1.-uRain*.58)*.55);
      }
      if(vMaterial==9)lit=mix(lit,vec3(dot(lit,vec3(.24,.63,.13))),uRain*.14);
      if(uSnow>.05 && !indoors && (vMaterial==1 || vMaterial==4)){
        float wind=noise(vPosition.xz*vec2(.17,.036));
        float bare=1.-smoothstep(.19,.37,wind);
        float cover=clamp(uSnow*1.2,0.,1.)*(1.-.83*bare)*smoothstep(.20,.70,abs(n.y));
        float snowLight=.68+.22*max(n.y,0.)*uDay*sun;
        vec3 snowTint=mix(vec3(.63,.72,.79),vec3(.91,.925,.90),snowLight*uDay);
        if(uRoom){vec3 local=vPosition-uRoomCenter;float d=length(local.xz-uRoomAxis*(-1.17)-vec2(-uRoomAxis.y,uRoomAxis.x)*(-uRoomHalfSize.y-.6));snowTint+=vec3(.12,.057,.01)*exp(-d*1.2)*(1.-uDay);}
        lit=mix(lit,snowTint*snowLight,cover);
      }
      if(uSnow>.05 && !indoors && vMaterial==4){
        vec3 winter=lit/(1.+max(lit-vec3(.82),vec3(0.))*.40);
        lit=mix(lit,winter,uSnow);
      }
      if(vMaterial==-10){float luminance=dot(light,vec3(.23,.65,.12));lit=mix(lit,paint*max(.62,luminance),.26+.18*uSnow);}
      if(vMaterial==-11)lit=paint*mix(vec3(dot(light,vec3(.23,.65,.12))),light,.27);
      if(vMaterial==-13)lit=paint*(1.-.44*uDay);
      if (vMaterial == -3) lit = paint * (1.04-.045*uDay)*(1.-uMist*smoothstep(20.,140.,dist)*.20);
      if(vMaterial==-8 && !indoors)lit=max(lit,paint*(.64+.16*uDay));
      if((vMaterial==-8 || vMaterial==-14) && !indoors){
        float peripheral=(1.-smoothstep(.63,.94,dot(dir,uForward)))*smoothstep(36.,115.,dist);
        lit=mix(lit,uHaze,peripheral*.40);
      }
      if (!indoors) {
        if(vMaterial==3 || vMaterial==6){float lobe=pow(max(0.,dot(reflect(dir,n),uSun)),vMaterial==3?13.:28.);lit+=vec3(.06,.055,.046)*lobe*uDay*sun*(vMaterial==3?.36:1.);}
        if(vMaterial==10)lit+=paint*vec3(.055,.045,.024)*smoothstep(.32,.87,n.y)*uDay*(1.-uRain);
        if(vMaterial==3 || vMaterial==11){float recess=(1.-sun)*smoothstep(.1,.9,uRain);lit*=1.-.075*recess;}
        float groundHaze=exp(-max(0.,vPosition.y-uEye.y+1.1)*.12);
        if(vMaterial==9)groundHaze*=1.29;
        if(vMaterial==1 || vMaterial==13)groundHaze*=1.-.22*(1.-smoothstep(8.,65.,dist));
        groundHaze*=1.-.22*max(0.,dot(dir,uSun))*uDay;
        float dust = (uLow ? 0. : .00017*groundHaze)+uMist*groundHaze*.00146;
        float fogWeight = 1. - exp(-dist * (.00037 + uRain * .0017 + dust));
        if(vMaterial==-8 || vMaterial==-4)fogWeight*=mix(.64,1.,smoothstep(12.,70.,dist));
        vec3 fogColor=skyColor(dir)+vec3(.037,.014,0.)*uMist*max(0.,dot(dir,uSun))*uDay;
        lit = mix(lit, fogColor, fogWeight);
      }
      if(vMaterial==10 && !indoors){
        float silhouette=1.-smoothstep(.012,.16,abs(dot(n,dir)));
        lit=mix(lit,uHaze,silhouette*.095*smoothstep(12.,65.,dist));
      }
      if(uArcade)lit=mix(vec3(dot(lit,vec3(.23,.64,.13))),lit,1.16);
      if(uLow)lit=lit/(1.+max(lit-vec3(.83),vec3(0.))*.23);
      lit *= 1. + uExposure * (indoors ? .10 : .035);
      oColor = vec4(lit, vMaterial == -5 ? mix(.235,.105,(!indoors?uSnow:0.)) : vMaterial == -9 ? .36 : vMaterial==-13 ? (1.-uDay*.9)*.12 : 1.);
    }
  `;

  // Software WebGL rasterizes every fragment on the CPU. Keep the existing atlas,
  // room lighting, sun/shadows and gameplay markings in a single-sample path.
  const softwareFragment = `#version 300 es
    precision highp float;
    precision highp sampler2DArray;
    in vec3 vPosition, vNormal, vColor;
    in vec2 vUV;
    flat in int vMaterial;
    uniform sampler2DArray uMaterials;
    uniform sampler2D uSign, uPlate, uStreetLetters, uShadow;
    uniform vec3 uEye, uSun, uSunTint, uHaze, uRoomCenter, uShadowCenter, uHeadlight, uBeam;
    uniform vec2 uRoomAxis, uRoomHalfSize;
    uniform mat3 uShadowBasis;
    uniform float uDay, uRain, uSnow, uMist, uRoomCeiling, uWetness, uTime;
    uniform bool uRoom, uHeadlights, uShadows;
    out vec4 oColor;
    void main() {
      vec3 delta=vPosition-uEye;
      float dist=length(delta);
      vec3 n=gl_FrontFacing ? normalize(vNormal) : -normalize(vNormal);
      vec3 base=vColor;
      if(vMaterial>=0) {
        vec2 uv=vMaterial==9 ? vUV+vec2(.023,.011)*uTime : vUV;
        base*=texture(uMaterials,vec3(uv,float(vMaterial))).rgb;
      } else if(vMaterial==-4) base=texture(uSign,vUV).rgb;
      else if(vMaterial==-7) base=texture(uPlate,vec2(1.-vUV.x,vUV.y)).rgb;
      else if(vMaterial==-8) base=texture(uStreetLetters,vUV).rgb;
      else if(vMaterial==-15 || vMaterial==-16) {
        if((vMaterial==-15 && dist>32.) || (vMaterial==-16 && dist<=32.)) discard;
        base*=texture(uMaterials,vec3(vUV,10.)).rgb;
      }
      vec3 offset=vPosition-uRoomCenter;
      vec2 local=vec2(dot(offset.xz,uRoomAxis),dot(offset.xz,vec2(-uRoomAxis.y,uRoomAxis.x)));
      bool indoors=uRoom && all(lessThanEqual(abs(local),uRoomHalfSize)) && offset.y>=-.04 && offset.y<=uRoomCeiling;
      float sun=max(0.,dot(n,uSun));
      if(uShadows && !indoors && sun>.01) {
        vec3 q=uShadowBasis*(vPosition-uShadowCenter);
        if(all(lessThan(abs(q),vec3(.99)))) sun*=mix(.38,1.,step(q.z*.5+.4986,texture(uShadow,q.xy*.5+.5).r));
      }
      vec3 light=mix(vec3(.33,.38,.46),vec3(.51,.55,.60),uDay)+.13*max(n.y,0.);
      light+=uSunTint*(sun*uDay*(1.-.62*uRain));
      if(indoors) {
        float depth=clamp((local.y+uRoomHalfSize.y)/max(1.,2.*uRoomHalfSize.y),0.,1.);
        light=mix(vec3(.73,.66,.55),vec3(1.10,1.09,1.06),uDay)*(1.-.13*depth);
      } else {
        if(vMaterial==0 || vMaterial==8) base*=1.-.18*uWetness;
        if(vMaterial==1 || vMaterial==4 || vMaterial==11 || vMaterial==14)
          base=mix(base,vec3(.85,.89,.91),uSnow*max(0.,n.y)*.87);
        if(uHeadlights && dist<67.) {
          vec3 ray=vPosition-uHeadlight;
          light+=vec3(.95,.85,.66)*smoothstep(.91,.98,dot(normalize(ray),uBeam))*(1.-smoothstep(3.,65.,length(ray)));
        }
        if(vMaterial==9 || vMaterial==-2 || vMaterial==-9) base=mix(base,uHaze,vMaterial==9?.23:.16);
      }
      vec3 lit=(vMaterial==-3 || vMaterial==-8) ? base : base*light;
      if(!indoors) lit=mix(lit,uHaze,clamp(dist*(.00032+.0014*uRain+.0013*uMist),0.,.95));
      float alpha=vMaterial==-5?.22:vMaterial==-9?.36:vMaterial==-13?(1.-.9*uDay)*.12:1.;
      oColor=vec4(lit,alpha);
    }
  `;

  const shadowVertex = `#version 300 es
    layout(location=0) in vec3 aPosition;
    layout(location=4) in float aMaterial;
    uniform vec3 uOffset, uShadowCenter;
    uniform vec2 uYaw;
    uniform mat3 uShadowBasis;
    flat out int vMaterial;
    void main() {
      mat2 r = mat2(uYaw.x,uYaw.y,-uYaw.y,uYaw.x);
      vec3 p = aPosition;
      p.xz = r*p.xz;
      gl_Position = vec4(uShadowBasis*(p+uOffset-uShadowCenter),1.);
      vMaterial = int(aMaterial);
    }
  `;

  const shadowFragment = `#version 300 es
    precision highp float;
    flat in int vMaterial;
    void main() {
      if (vMaterial == -5 || vMaterial==-13 || vMaterial==-16 || vMaterial == 9) discard;
    }
  `;

  const skyVertex = `#version 300 es
    out vec2 vScreen;
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.;
      vScreen = p;
      gl_Position = vec4(p, .99999, 1.);
    }
  `;

  const skyFragment = `#version 300 es
    precision highp float;
    in vec2 vScreen;
    uniform vec3 uRight, uUp, uForward;
    uniform vec2 uLens;
    uniform float uShiftY;
    ${atmosphere}
    out vec4 oColor;
    void main() {
      vec3 ray = normalize(uForward + uRight * vScreen.x / uLens.x + uUp * (vScreen.y-uShiftY) / uLens.y);
      vec3 sky = skyColor(ray);
      float h = max(.028, ray.y);
      float warmBand=exp(-abs(ray.y-.035)*12.)*(1.-smoothstep(.24,.91,uDay));
      sky+=vec3(.12,.045,.012)*warmBand;
      if(!uLow){
      vec2 high=ray.xz/(h+.19)*5.1+vec2(uTime*.0019,-uTime*.0008);
      float cirrus=smoothstep(.56,.83,noise(high*vec2(1.,3.))+noise(high*.49)*.12)*smoothstep(.025,.26,ray.y);
      sky=mix(sky,uHaze*.93+uSunTint*.16,cirrus*.28*(1.-uRain));
      vec2 cell=ray.xz/max(.17,h+.1)*185.;
      float starHash=hash(floor(cell));
      float star=step(.993,starHash)*(1.-smoothstep(.01,.14,length(fract(cell)-.5)));
      sky+=vec3(.69,.76,.86)*star*(1.-smoothstep(.18,.39,uDay))*smoothstep(.11,.55,ray.y)*(1.-uRain);
      }
      vec2 p = ray.xz / (h+.12) * 2.6 + vec2(uTime*.013, uTime*.006);
      float c = uLow ? noise(p)*.66 + .16 :
        noise(p)*.57 + noise(p*2.09)*.25 + noise(p*4.13)*.13 + noise(p*8.41)*.05;
      float density = smoothstep(.49-uRain*.31, .77-uRain*.23, c)
        * smoothstep(.017,.13,ray.y);
      vec3 cloud = mix(vec3(.33,.39,.48), vec3(.93,.91,.83), uDay);
      cloud = mix(cloud, uHaze * .89, uRain * .52);
      if (!uLow && density > .01) {
        float shade = noise(p+.36*uSun.xz) - noise(p-.29*uSun.xz);
        cloud *= .86 + .30*smoothstep(-.28,.28,shade);
        cloud += vec3(.14,.08,.03)*uDay*pow(max(0.,dot(ray,uSun)),12.)*(1.-uRain);
      }
      float sun = smoothstep(.99953, .99988, dot(ray, uSun)) * uDay * (1.-uRain*.85);
      sky = mix(sky, cloud, density * .76) + sun * (.43+uSunTint);
      oColor = vec4(sky,1.);
    }
  `;

  // Software WebGL can reuse the static street and furniture while people, vehicles
  // and prompts keep updating. Restore depth along with color so actors occlude correctly.
  // Keep the triangle order and draw ranges. A shared vertex must also match its
  // normal, color, UV and material so seams and flat-shaded faces stay distinct.
  function indexVertices(data) {
    const stride=12,count=data.length/stride;
    const indices=count<=65535?new Uint16Array(count):new Uint32Array(count);
    const slots=new Uint32Array(2**Math.ceil(Math.log2(Math.min(count,65536))));
    const bits=new Uint32Array(data.buffer,data.byteOffset,data.length),packed=new Uint32Array(data.length);
    let unique=0;
    for(let vertex=0;vertex<count;vertex++){
      const start=vertex*stride;
      let hash=2166136261;
      for(let k=0;k<stride;k++)hash=Math.imul(hash^bits[start+k],16777619);
      const slot=(hash^(hash>>>16))&(slots.length-1);
      let index=slots[slot]-1;
      if(index>=0){
        for(let k=0;k<stride;k++)if(packed[index*stride+k]!==bits[start+k]){index=-1;break;}
      }
      if(index<0){
        index=unique++;
        slots[slot]=index+1;
        for(let k=0;k<stride;k++)packed[index*stride+k]=bits[start+k];
      }
      indices[vertex]=index;
    }
    if(unique*48+indices.byteLength>=data.byteLength)return null;
    return {positions:new Float32Array(packed.buffer,0,unique*stride),indices};
  }

  class StaticView {
    constructor(gl){this.gl=gl;}

    target(w,h){
      const gl=this.gl,frame=gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      const attachment=(format,where)=>{
        const buffer=gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
        gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,where,gl.RENDERBUFFER,buffer);
        return buffer;
      };
      const color=attachment(gl.RGBA8,gl.COLOR_ATTACHMENT0),depth=attachment(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT);
      // Both targets use the same WebGL 2 renderable formats. Rechecking after every
      // resolution change forces Chrome to wait for the entire GPU command queue.
      this.formatSupported??=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      return {frame,color,depth,valid:this.formatSupported};
    }

    begin(view,now,revision){
      const gl=this.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const pose=[...view.eye,...view.forward,view.zoom,view.shiftY||0];
      const still=this.pose && pose.every((n,i)=>Math.abs(n-this.pose[i])<(i<3?.002:.0003));
      this.pose=pose;this.active=false;this.reuse=false;
      if(!still){this.stamp=null;return;}
      if(this.w!==w || this.h!==h){
        for(const t of [this.background,this.scene])if(t){
          gl.deleteRenderbuffer(t.depth);gl.deleteRenderbuffer(t.color);gl.deleteFramebuffer(t.frame);
        }
        this.w=w;this.h=h;this.background=this.target(w,h);this.scene=this.target(w,h);this.stamp=null;
        gl.bindRenderbuffer(gl.RENDERBUFFER,null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      }
      if(!this.scene.valid || !this.background.valid)return;
      this.active=true;
      this.reuse=this.stamp!==null && now-this.stamp<.25 && this.revision===revision &&
        this.capturedPose.every((n,i)=>Math.abs(n-pose[i])<(i<3?.002:.0003));
      if(!this.reuse){this.stamp=now;this.revision=revision;this.capturedPose=pose;}
      gl.bindFramebuffer(gl.FRAMEBUFFER,(this.reuse?this.scene:this.background).frame);
    }

    copy(from,to,mask){
      const gl=this.gl;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,from.frame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,to?.frame||null);
      gl.blitFramebuffer(0,0,this.w,this.h,0,0,this.w,this.h,mask,gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,to?.frame||null);
    }

    drawActors(){if(this.active)this.copy(this.background,this.scene,this.gl.COLOR_BUFFER_BIT|this.gl.DEPTH_BUFFER_BIT);}
    present(){if(this.active){this.copy(this.scene,null,this.gl.COLOR_BUFFER_BIT);this.active=false;}}
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      if(window.ResizeObserver){
        this.viewportObserver=new ResizeObserver(([entry])=>{
          const {width,height}=entry.contentRect;
          if(width && height)this.displaySize={width,height};
        });
        this.viewportObserver.observe(canvas);
      }
      this.gl = canvas.getContext('webgl2', {
        alpha: false, antialias: false, powerPreference: 'high-performance',
      });
      if (!this.gl) throw new Error('WebGL 2 is required to render North Desk.');
      const gl = this.gl;
      this.quality = preferredGraphics();
      this.meshBytes=0;this.drawCalls=0;this.lastFrameCalls=0;
      this.adaptiveGraphics=true;
      try { this.adaptiveGraphics=localStorage.getItem(autoGraphicsKey)==='1' || !localStorage.getItem(graphicsKey); } catch {}
      this.software = softwareRenderer(gl);
      Mesh.compactCurves=this.software;
      if(this.software)this.staticView=new StaticView(gl);
      try{const saved=localStorage.getItem('north-desk-simple-scenery');this.simpleScenery=saved===null?this.software:saved==='1';}
      catch{this.simpleScenery=this.software;}
      try{
        const ext=gl.getExtension('WEBGL_debug_renderer_info');
        const id=String(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))+' / '+gl.getParameter(gl.VERSION);
        const key='north-desk-display-device',previous=localStorage.getItem(key);
        if(previous && previous!==id){this.adaptiveGraphics=true;this.quality='high';localStorage.setItem(autoGraphicsKey,'1');localStorage.setItem(graphicsKey,'high');}
        localStorage.setItem(key,id);
      }catch{}
      this.lighting = 'natural';
      try { if (localStorage.getItem(lightingKey)==='golden') this.lighting='golden'; } catch {}
      this.landPrograms={};
      this.selectLandProgram();
      this.sky = this.program(skyVertex, skyFragment);
      this.skyVao = gl.createVertexArray();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.createSign();
      this.createPlate();
      this.createStreetLetters();
    }

    get low() {
      return this.quality === 'low';
    }

    selectLandProgram() {
      const fast=this.software || this.low;
      const key=fast ? 'fast' : 'detailed';
      this.land=this.landPrograms[key]??=this.program(vertex,fast ? softwareFragment : fragment);
    }

    get qualityLabel() {
      return this.quality[0].toUpperCase()+this.quality.slice(1);
    }

    setQuality(mode,automatic=false) {
      if (!['high','medium','low'].includes(mode)) return false;
      this.adaptiveGraphics=automatic;
      try { localStorage.setItem(graphicsKey,mode);localStorage.setItem(autoGraphicsKey,automatic?'1':'0'); } catch {}
      if (this.quality===mode) return false;
      this.quality = mode;
      this.selectLandProgram();
      return true;
    }

    setLighting(mode) {
      this.lighting = mode==='golden' ? 'golden' : 'natural';
      try { localStorage.setItem(lightingKey,this.lighting); } catch {}
    }

    program(vs, fs) {
      const gl = this.gl;
      const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        return shader;
      });
      const program = gl.createProgram();
      for (const shader of shaders) gl.attachShader(program, shader);
      gl.linkProgram(program);
      for (const shader of shaders) gl.deleteShader(shader);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      const uniforms = {};
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(program, i);
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      return { program, uniforms };
    }

    createSign() {
      const gl = this.gl;
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(1,.5);
      ctx.fillStyle = '#b3261e';
      ctx.fillRect(0, 0, 1024, 512);
      ctx.strokeStyle = '#f4efe2';
      ctx.lineWidth = 14;
      ctx.strokeRect(26, 30, 972, 452);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 250px Georgia';
      ctx.fillText('SOLD', 512, 300);
      ctx.font = 'bold 46px system-ui';
      ctx.fillText('PEMBERTON REAL ESTATE', 512, 420);
      ctx.restore();
      ctx.translate(0, 256);
      ctx.fillStyle = '#203630';
      ctx.fillRect(0, 0, 1024, 256);
      ctx.strokeStyle = '#86998a';
      ctx.lineWidth = 3;
      ctx.strokeRect(15, 15, 994, 226);
      ctx.fillStyle = '#f1ecda';
      ctx.textAlign = 'center';
      ctx.font = 'bold 80px Georgia';
      ctx.fillText('PEMBERTON', 512, 119);
      ctx.font = '31px system-ui';
      ctx.fillText('REAL ESTATE  /  NORTH DESK', 512, 180);
      this.sign = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sign);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.software?gl.LINEAR_MIPMAP_NEAREST:gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    createStreetLetters() {
      const canvas=document.createElement('canvas');
      canvas.width=512; canvas.height=256;
      const ink=canvas.getContext('2d');
      ink.fillStyle='#32624e'; ink.fillRect(0,0,512,256);
      ink.font='bold 25px monospace'; ink.fillStyle='#f5f5de';
      ink.textAlign='center'; ink.textBaseline='middle';
      for (let i=0;i<95;i++) ink.fillText(String.fromCharCode(i+32),(i%16)*32+16,Math.floor(i/16)*32+16);
      const gl=this.gl;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,this.software?gl.LINEAR_MIPMAP_NEAREST:gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    createPlate() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 112;
      const ink = canvas.getContext('2d');
      ink.fillStyle = '#e3e9de';
      ink.fillRect(0,0,256,112);
      ink.strokeStyle = '#456a80';
      ink.lineWidth = 8;
      ink.strokeRect(8,8,240,96);
      ink.textAlign = 'center';
      ink.fillStyle = '#35566a';
      ink.font = 'bold 20px system-ui';
      ink.fillText('MINNESOTA',128,32);
      ink.fillStyle = '#233744';
      ink.font = 'bold 55px monospace';
      ink.fillText('ND-163',128,81);
      const gl = this.gl;
      this.plate = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,this.plate);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,this.software?gl.LINEAR_MIPMAP_NEAREST:gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    async loadMaterials() {
      const gl = this.gl;
      const image = new Image();
      image.src = globalThis.ND_MATERIALS;
      await image.decode();
      const canvas = document.createElement('canvas');
      const tileSize=image.width/4;
      const size=this.software?Math.min(128,tileSize):tileSize;
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      this.materials = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.materials);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1 + Math.floor(Math.log2(size)), gl.RGBA8, size, size, 16);
      for (let i = 0; i < 16; i++) {
        ctx.drawImage(image,i%4*tileSize,Math.floor(i/4)*tileSize,tileSize,tileSize,0,0,size,size);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      }
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, this.software?gl.LINEAR_MIPMAP_NEAREST:gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const filter = gl.getExtension('EXT_texture_filter_anisotropic');
      if (filter && !this.software) gl.texParameterf(gl.TEXTURE_2D_ARRAY, filter.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    }

    upload(mesh) {
      const gl = this.gl;
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const data=mesh.data instanceof F32?mesh.data:new F32(mesh.data);
      const indexed=this.software && data.length>=12*12?indexVertices(data):null;
      const attributes=indexed?.positions||data;
      gl.bufferData(gl.ARRAY_BUFFER,attributes,gl.STATIC_DRAW);
      let indexBuffer=null;
      if(indexed){
        indexBuffer=gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indexed.indices,gl.STATIC_DRAW);
      }
      for (const [id, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9], [4, 1, 11]]) {
        gl.enableVertexAttribArray(id);
        gl.vertexAttribPointer(id, size, gl.FLOAT, false, 48, offset * 4);
      }
      const bytes=attributes.byteLength+(indexed?.indices.byteLength||0);
      this.meshBytes+=bytes;
      return {vao,buffer,bytes,count:data.length/12,indexBuffer,indexSize:indexed?.indices.BYTES_PER_ELEMENT||0};
    }

    release(mesh) {
      this.meshBytes=Math.max(0,this.meshBytes-mesh.bytes);
      if(mesh.indexBuffer)this.gl.deleteBuffer(mesh.indexBuffer);
      this.gl.deleteBuffer(mesh.buffer);
      this.gl.deleteVertexArray(mesh.vao);
    }

    sampleResolution(now,active,draw) {
      if(!this.software || this.quality!=='medium' || !active){this.resolutionWindow=null;return;}
      if(!draw)return;
      const w=this.resolutionWindow;
      if(!w || now-w.last>1000){this.resolutionWindow={start:now,last:now,frames:0};return;}
      w.last=now;w.frames++;
      const span=now-w.start;
      if(span<1000)return;
      const fps=1000*w.frames/span,current=this.mediumWidth||320;
      if(fps<38){this.mediumWidth=Math.max(320,current-64);this.fastSeconds=0;}
      else if(fps>55){
        this.fastSeconds=(this.fastSeconds||0)+1;
        if(this.fastSeconds>=5){this.mediumWidth=Math.min(448,current+64);this.fastSeconds=0;}
      }else this.fastSeconds=0;
      w.start=now;w.frames=0;
    }

    resize() {
      const canvas = this.canvas;
      const cssWidth=this.displaySize?.width || canvas.clientWidth || 1;
      const cssHeight=this.displaySize?.height || canvas.clientHeight || 1;
      const softwareWidth=this.low?320:this.quality==='medium'?(this.mediumWidth||320):720;
      const scale = this.software ? Math.min(1,softwareWidth/cssWidth,softwareWidth*.625/cssHeight) : this.low ? Math.min(.72,800/cssWidth,500/cssHeight) :
        this.quality==='medium' ? Math.min(.86,960/cssWidth,600/cssHeight) :
          Math.min(devicePixelRatio||1,1.25,1920/cssWidth);
      const width = Math.max(1, Math.floor(cssWidth * scale));
      const height = Math.max(1, Math.floor(cssHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        this.gl.viewport(0, 0, width, height);
      }
      return width / height;
    }

    cameraUniforms(current, camera, time, atmosphere) {
      const gl = this.gl;
      const u = current.uniforms;
      gl.useProgram(current.program);
      if (u.uEye) gl.uniform3fv(u.uEye, camera.eye);
      gl.uniform3fv(u.uRight, camera.right);
      gl.uniform3fv(u.uUp, camera.up);
      gl.uniform3fv(u.uForward, camera.forward);
      gl.uniform2f(u.uLens, camera.zoom / camera.aspect, camera.zoom);
      gl.uniform1f(u.uShiftY,camera.shiftY||0);
      gl.uniform3fv(u.uSun, atmosphere.sun);
      this.sunDirection=atmosphere.sun;
      gl.uniform3fv(u.uSunTint, atmosphere.sunTint);
      gl.uniform3fv(u.uHaze, atmosphere.haze);
      gl.uniform3fv(u.uZenith, atmosphere.zenith);
      gl.uniform1f(u.uDay, atmosphere.day);
      gl.uniform1f(u.uRain, atmosphere.rain);
      gl.uniform1f(u.uTime, time);
      gl.uniform1i(u.uLow,Number(this.low || this.software || (this.quality==='medium' && current===this.sky)));
    }

    createShadowMap() {
      const gl = this.gl;
      const size = this.software ? 384 : 1536;
      const texture = gl.createTexture();
      const framebuffer = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      const valid = gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if (!valid) {
        gl.deleteTexture(texture);
        gl.deleteFramebuffer(framebuffer);
        return false;
      }
      return { texture,framebuffer,size,shader:this.program(shadowVertex,shadowFragment),at:-Infinity };
    }

    renderShadows(camera, seconds, sun, cast) {
      if (this.shadowMap===undefined) this.shadowMap = this.createShadowMap();
      const map = this.shadowMap;
      if (!map) return null;
      const center = camera.eye.map((v,i) => v + (i===1?-1.6:camera.forward[i]*23));
      const interval=this.software?(this.quality==='medium'?.75:.48):this.quality==='medium'?.22:.075;
      if (seconds-map.at<interval && Math.hypot(...center.map((v,i)=>v-map.center[i]))<4 &&
          dot(sun,map.sun)>.9999) return map;

      const span = this.quality==='medium'?59:82;
      const depth = 110;
      const right = unit(cross([0,1,0],sun));
      const up = unit(cross(sun,right));
      const texel = 2*span/map.size;
      for (const axis of [right,up]) {
        const along = dot(center,axis);
        const drift = Math.round(along/texel)*texel-along;
        for (let i=0;i<3;i++) center[i]+=drift*axis[i];
      }
      const basis = new F32([0,1,2].flatMap((i) => [right[i]/span,up[i]/span,-sun[i]/depth]));
      const gl = this.gl;
      const shader = map.shader;
      gl.bindFramebuffer(gl.FRAMEBUFFER,map.framebuffer);
      gl.viewport(0,0,map.size,map.size);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.2,2);
      gl.useProgram(shader.program);
      gl.uniform3fv(shader.uniforms.uShadowCenter,center);
      gl.uniformMatrix3fv(shader.uniforms.uShadowBasis,false,basis);
      this.current = shader;
      cast(center);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
      Object.assign(map,{center,basis,sun,at:seconds});
      return map;
    }

    begin(camera, seconds, minutes, rain, castShadows, { world=false,snow=0,mist=0,headlights,room,exposure=0,arcade=false,staticRevision=null } = {}) {
      const gl = this.gl;
      const naturally = minutes % 1440 / 60;
      const goalHour=world && this.lighting==='golden'?18.95:naturally;
      const elapsed=Math.max(0,seconds-(this.lightTime??seconds));
      const delta=((goalHour-(this.lightHour??goalHour)+36)%24)-12;
      const hour=world && this.lightHour!==undefined?(this.lightHour+delta*(1-Math.exp(-elapsed*3.1))+24)%24:goalHour;
      if(world){
        const rainfall=ND.clamp(rain-mist*.21-snow*.45,0,1);
        this.wetness=(this.wetness??rainfall)+(rainfall-(this.wetness??rainfall))*(1-Math.exp(-elapsed*(rainfall>(this.wetness||0)?.9:.074)));
        this.lightTime=seconds;this.lightHour=hour;this.snowCover=snow;this.rainAmount=rainfall;
      }
      const solar = Math.sin((hour - 5.9) / 14.8 * Math.PI);
      const day = ND.clamp(solar * 1.95 + .16, .115, 1);
      const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
      const dawn = Math.max(0, 1 - Math.abs(hour - 6.8) / 3, 1 - Math.abs(hour - 20) / 3);
      const warm = ND.clamp(dawn+(world && this.lighting==='golden'?.30:0),0,1);
      const color = {
        sun: angle((hour - 6) * .23 + .98, Math.max(.04, solar * .98)),
        sunTint:blend([.86,.78,.64],[1.08,.68,.39],warm),
        haze: blend(blend([.17,.22,.31], [.67,.77,.79], day), [.94,.66,.48], warm * .64),
        zenith: blend([.025,.039,.091], [.21,.47,.72], day),
        day, rain,
      };
      color.haze = blend(color.haze, [.54,.62,.67], rain * .64);
      color.zenith = blend(color.zenith, [.38,.47,.55], rain * .66);
      const shadow = !this.low && castShadows && solar>.08 ?
        this.renderShadows(camera,seconds,color.sun,castShadows) : null;
      // Windshields, halos and contact shadows use alpha on every preset.
      gl.enable(gl.BLEND);
      if(this.staticView){
        if(staticRevision!==null)this.staticView.begin(camera,seconds,staticRevision);
        else{this.staticView.active=false;this.staticView.reuse=false;this.staticView.stamp=null;}
      }
      if(!this.staticView?.reuse){
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(this.skyVao);
        this.cameraUniforms(this.sky, camera, seconds, color);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.enable(gl.DEPTH_TEST);
      this.cameraUniforms(this.land, camera, seconds, color);
      this.current = this.land;
      const u = this.land.uniforms;
      gl.uniform1i(u.uMaterials,0);
      gl.uniform1i(u.uSign,1);
      gl.uniform1i(u.uPlate,3);
      gl.uniform1i(u.uStreetLetters,4);
      gl.uniform1f(u.uSnow,snow);
      gl.uniform1f(u.uMist,mist);
      gl.uniform1f(u.uExposure,exposure);
      gl.uniform1f(u.uWetness,world?(this.wetness||0):0);
      gl.uniform1i(u.uRoom,Number(Boolean(room)));
      gl.uniform1i(u.uHillside,Number(room?.id==='duluth'));
      if (room) {
        gl.uniform3f(u.uRoomCenter,room.x,room.y,room.z);
        gl.uniform2f(u.uRoomAxis,Math.cos(room.yaw),Math.sin(room.yaw));
        gl.uniform2f(u.uRoomHalfSize,room.w/2-.12,room.d/2-.12);
        gl.uniform1f(u.uRoomCeiling,room.id==='office'?2.91:2.53);
      }
      gl.uniform1i(u.uArcade,Number(arcade));
      gl.uniform1i(u.uSpeaking,Number(Boolean(this.speaking)));
      gl.uniform1i(u.uHeadlights,Number(Boolean(headlights)));
      if (headlights) {
        gl.uniform3fv(u.uHeadlight,headlights.position);
        gl.uniform3fv(u.uBeam,headlights.forward);
      }
      gl.uniform1i(u.uShadow,shadow?2:1);
      gl.uniform1i(u.uShadows,Number(Boolean(shadow)));
      if (shadow) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D,shadow.texture);
        gl.uniform3fv(u.uShadowCenter,shadow.center);
        gl.uniformMatrix3fv(u.uShadowBasis,false,shadow.basis);
      }
    }

    drawDistantTerrain(tiles) {
      // Give the detailed terrain and its connected surfaces priority over coarse hills.
      this.gl.depthRange(.76,1);
      for (const {mesh} of tiles) this.draw(mesh);
      this.gl.depthRange(0,1);
    }

    draw(mesh, x = 0, y = 0, z = 0, yaw = 0, first = 0, count = mesh.count) {
      if (!mesh.count) return;
      this.drawCalls++;
      const gl = this.gl;
      gl.uniform3f(this.current.uniforms.uOffset, x, y, z);
      gl.uniform2f(this.current.uniforms.uYaw, Math.cos(yaw), Math.sin(yaw));
      gl.bindVertexArray(mesh.vao);
      if(mesh.indexBuffer)gl.drawElements(gl.TRIANGLES,count,mesh.indexSize===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,first*mesh.indexSize);
      else gl.drawArrays(gl.TRIANGLES,first,count);
    }
  }

  Object.assign(ND, { Renderer, Mesh, SURFACE, color, frame, angle, project, rng });
})();
