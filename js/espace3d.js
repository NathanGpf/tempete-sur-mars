'use strict';
/* ===================================================================
   Espace 3D : montée vers l'orbite et amarrage au Galilée, en WebGL pur (aucune bibliothèque).
   Appelé par scene.js pendant le décollage. Sans WebGL, scene.js garde sa version 2D.

   Unités : kilomètres. Mars est une sphère de rayon 3 390 km centrée en (0, −R, 0) ;
   la base est à l'origine. Tout est dessiné relativement à la caméra (précision des nombres).
   La planète, le ciel et l'atmosphère sont calculés par lancer de rayons dans un seul shader ;
   la navette et le Galilée sont des maillages (décrits en mètres) éclairés par le Soleil
   et par la lumière orangée renvoyée par Mars.
   =================================================================== */
const Space3D = (() => {
  const R = 3390, KM = 0.001;
  const SUN_DIR = norm([-0.35, 0.75, 0.56]);
  let cv = null, gl = null, failed = false, P = {}, MESH = {}, quadBuf = null, partBuf = null;
  let parts = [], lastTm = -1, docked = false, flashT = -1, lastShipP = null, lastNoz = null;

  /* ---------- petits outils vectoriels ---------- */
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function lerp(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function rnd(s) { let x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /* matrices 4×4 en colonnes (convention WebGL) */
  function mmul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
  function viewRot(fw, up) { const z = norm(mul(fw, -1)), x = norm(cross(up, z)), y = cross(z, x); return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1]), x, y, z }; }
  function model(pos, X, Y, Z, sx, sy, sz) {
    if (sy == null) { sy = sx; sz = sx; }
    return new Float32Array([X[0] * sx, X[1] * sx, X[2] * sx, 0, Y[0] * sy, Y[1] * sy, Y[2] * sy, 0, Z[0] * sz, Z[1] * sz, Z[2] * sz, 0, pos[0], pos[1], pos[2], 1]);
  }

  /* ---------- shaders ---------- */
  const NOISE = `
    float hs(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
      return mix(mix(mix(hs(i),hs(i+vec3(1.,0.,0.)),f.x),mix(hs(i+vec3(0.,1.,0.)),hs(i+vec3(1.,1.,0.)),f.x),f.y),
                 mix(mix(hs(i+vec3(0.,0.,1.)),hs(i+vec3(1.,0.,1.)),f.x),mix(hs(i+vec3(0.,1.,1.)),hs(i+vec3(1.,1.,1.)),f.x),f.y),f.z); }
    vec3 tone(vec3 c){ c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;

  const VS_QUAD = `attribute vec2 aQ; varying vec2 vQ; void main(){ vQ=aQ; gl_Position=vec4(aQ,0.,1.); }`;
  /* ciel + planète + atmosphère + étoiles + Soleil, par pixel */
  const FS_WORLD = `precision highp float;
    varying vec2 vQ;
    uniform vec3 uFwd, uRight, uUp, uC, uL, uLq;
    uniform float uTanX, uTanY, uR, uH, uPix, uExp, uStars;
    ${NOISE}
    float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec3(5.1,1.3,7.7); a*=.5; } return s; }
    float fbmL(vec3 p, float lod){ float s=0., a=.5; for(int i=0;i<7;i++){ s+=a*clamp(lod-float(i),0.,1.)*(vn(p)-.5); p=p*2.02+vec3(1.7,9.2,3.1); a*=.55; } return s; }
    /* cratères : une cuvette par cellule 3D (rebord clair, fond ombré côté Soleil) */
    vec2 crater(vec3 p, float lod){
      vec3 i=floor(p), f=fract(p);
      float ex=step(.38,hs(i+3.1));
      vec3 c=.5+(vec3(hs(i),hs(i+1.7),hs(i+5.3))-.5)*.3;
      float r=.12+.2*hs(i+9.2);
      vec3 dv=f-c; float d=length(dv);
      float inside=1.-smoothstep(r*.82,r,d);
      float rim=smoothstep(r*.7,r,d)*(1.-smoothstep(r,r*1.35,d));
      float side=dot(dv/max(d,1e-4),uLq);
      float w=ex*clamp(lod,0.,1.);
      return vec2(w*(inside*side*.8+rim*.45), w*inside*.14);
    }
    const float HS=11.;
    const vec3 SCAT=vec3(.60,.33,.18);
    const vec3 SUN=vec3(2.3,2.15,1.95);
    vec3 rotq(vec3 n){ return vec3(n.x, n.y*.82-n.z*.57, n.y*.57+n.z*.82); }
    /* sol de Mars vu dans la direction d, à la distance t (point n de la sphère) */
    vec3 ground(vec3 d, float t, vec3 n){
      vec3 q=rotq(n);
      float big=fbm(q*2.6), mid=fbm(q*19.+3.), reg=fbm(q*7.+11.);
      float foot=max(t*uPix,1e-4);
      float lod=log2(uR/160./(foot*2.5))+1.;
      float det=fbmL(q*160., lod), det2=fbmL(q*160.+uLq*.22, lod);
      vec3 bright=vec3(.47,.17,.065), dark=vec3(.10,.045,.03), ochre=vec3(.62,.29,.11), grey=vec3(.16,.11,.085);
      float dm=smoothstep(.48,.62,big+(mid-.5)*.35);
      vec3 alb=mix(bright,dark,dm*.88);
      /* régions sombres moyennes (roches basaltiques) et traînées de vent */
      float dr=smoothstep(.50,.64,reg+(mid-.5)*.5)*(1.-dm);
      alb=mix(alb,grey,dr*.62);
      alb=mix(alb,ochre,smoothstep(.55,.8,mid)*.30*(1.-dr));
      alb*=1.+det*1.15;
      vec2 k1=crater(q*55., log2(uR/55./(foot*3.))), k2=crater(q*260.+7., log2(uR/260./(foot*3.)));
      float crat=1.+k1.x+k2.x*.8; alb*=1.-k1.y-k2.y;
      alb=mix(alb,vec3(.7,.6,.55),smoothstep(.958,.975,q.y+(mid-.5)*.04));
      /* la tempête qui a frappé la base : grande tache de poussière claire, en spirale */
      float sd=dot(n,normalize(vec3(-.04,1.,.02)));
      float sw=fbm(q*14.+vec3(sd*40.,0.,0.));
      alb=mix(alb,vec3(.66,.38,.2),smoothstep(.972,.995,sd+(sw-.5)*.025)*.85);
      float nd=dot(n,uL);
      float diff=max(nd,0.)*.88+smoothstep(-.12,.15,nd)*.1;
      float relief=clamp((1.+(det-det2)*3.4)*crat,.45,1.8);
      vec3 c=(alb*diff*SUN*relief+alb*SCAT*.10*smoothstep(-.2,.3,nd))*.56;
      float davg=uH<.5?1.:HS/uH*(1.-exp(-uH/HS));
      float od=davg*t*.011;
      vec3 ins=vec3(.46,.22,.11)*SUN*.38*smoothstep(-.2,.35,nd);
      return c*exp(-od)+ins*(1.-exp(-od));
    }
    vec3 sky(vec3 d, vec3 oc, float b, float cosT){
      float ha, path; vec3 upA;
      if(b>=0.){ ha=uH; path=HS/(max(dot(d,normalize(oc)),0.)+.04); upA=normalize(oc); }
      else { float dm2=dot(oc,oc)-b*b; ha=sqrt(max(dm2,0.))-uR; path=HS/.04; upA=normalize(oc-b*d); }
      float dens=exp(-max(ha,0.)/HS);
      float od=dens*path*.12;
      float sl=smoothstep(-.18,.25,dot(upA,uL));
      /* brume haute du limbe, plus froide (cristaux de glace d'eau) */
      float hi=exp(-max(ha-28.,0.)/9.)*(1.-exp(-max(ha,0.)/14.));
      vec3 s=(SCAT*1.25+vec3(.16,.30,.55)*pow(max(cosT,0.),10.)*1.4)*(1.-exp(-od))*sl*SUN*.62;
      s+=vec3(.30,.32,.36)*hi*sl*.22*step(b,0.)*smoothstep(80.,200.,uH);
      float vis=exp(-od*3.);
      vec3 sp=d*700.; vec3 cell=floor(sp);
      float st=step(.9975,hs(cell))*(.35+.65*hs(cell+7.))*(1.-smoothstep(.05,.38,length(fract(sp)-.5)));
      s+=vec3(.9,.93,1.)*st*vis*uStars*1.6;
      float s2=1.-cosT;
      s+=vec3(1.,.97,.92)*((1.-smoothstep(1.5e-5,4e-5,s2))*30.+exp(-s2*2500.)*1.2*vis+exp(-s2*90.)*.08);
      return s;
    }
    void main(){
      vec3 d=normalize(uFwd+vQ.x*uTanX*uRight+vQ.y*uTanY*uUp);
      vec3 oc=-uC;
      float b=dot(oc,d);
      float cc=uH*(2.*uR+uH);
      float disc=b*b-cc;
      float cosT=dot(d,uL);
      /* bord de la planète lissé sur un pixel (pas d'escalier sur l'horizon) */
      float cov=0.;
      if(b<0.){
        float hc=sqrt(max(dot(oc,oc)-b*b,0.))-uR;
        float w=uPix*max(-b,.5)*1.1;
        cov=1.-smoothstep(-w,w,hc);
      }
      vec3 col;
      if(cov<.002) col=sky(d,oc,b,cosT);
      else {
        float t=disc>0.?cc/(-b+sqrt(disc)):-b;
        vec3 g=ground(d,t,normalize(oc+t*d));
        col=cov>.998?g:mix(sky(d,oc,b,cosT),g,cov);
      }
      gl_FragColor=vec4(tone(col*uExp),1.);
    }`;

  const VS_MESH = `attribute vec3 aP, aN; attribute vec2 aT;
    uniform mat4 uM, uVP;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vN=(uM*vec4(aN,0.)).xyz; vL=aP; vLN=aN; vT=aT; gl_Position=uVP*w; }`;
  const FS_MESH = `precision highp float;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    uniform vec3 uCol, uEmis, uL, uSun, uAmbUp, uAmbDn, uUpW;
    uniform float uKind, uSpec, uShin, uHeat, uExp, uTime;
    ${NOISE}
    void main(){
      vec3 n=normalize(vN), v=normalize(-vW);
      if(dot(n,v)<0.) n=-n;
      vec3 col=uCol; float spec=uSpec, shin=uShin;
      if(uKind>.5&&uKind<1.5){            /* panneaux solaires : cellules, cadre doré */
        vec2 g=fract(vT*vec2(4.,16.)); float line=smoothstep(.93,.98,max(g.x,g.y));
        float edge=smoothstep(.965,.985,max(abs(vT.x*2.-1.),abs(vT.y*2.-1.)));
        col=mix(vec3(.014,.022,.06),vec3(.035,.04,.055),line);
        col*=.85+.3*vn(vec3(vT*vec2(4.,16.),2.));
        col=mix(col,vec3(.36,.25,.10),edge);
        spec=1.4; shin=60.;
      } else if(uKind>1.5&&uKind<2.5){     /* couverture isolante blanche, nervurée */
        float r=fract(vT.y*.45);
        col*=.80+.20*smoothstep(.03,.10,r)*smoothstep(.03,.10,1.-r);
        col*=.90+.18*vn(vec3(vT*vec2(6.,2.),1.));
      } else if(uKind>2.5&&uKind<3.5){     /* poutre en treillis */
        vec2 g=fract(vT/3.);
        float fr=smoothstep(.80,.92,max(max(g.x,g.y),1.-min(g.x,g.y)));
        float dg=1.-smoothstep(.05,.13,abs(g.x-g.y));
        float bar=max(fr,dg);
        col=mix(col*vec3(.16,.15,.14),col*.92,bar); spec*=.3+.7*bar;
      } else if(uKind>3.5&&uKind<4.5){     /* feuille dorée froissée */
        float w=vn(vec3(vT*9.,3.))*.6+vn(vec3(vT*31.,5.))*.4;
        col=vec3(.70,.42,.10)*(.45+.95*w); spec=1.6; shin=22.;
      } else if(uKind>6.5&&uKind<7.5){     /* navette : tuiles noires sur le ventre, lignes de panneaux */
        float belly=(1.-smoothstep(-.55,-.15,normalize(vLN).x))*step(vL.y,15.);
        col=mix(col,vec3(.03,.03,.035),belly);
        col*=1.-step(.965,fract(vL.y/3.6))*.22;
        spec=mix(spec,.25,belly);
      }
      float nd=dot(n,uL);
      vec3 amb=mix(uAmbDn,uAmbUp,dot(n,uUpW)*.5+.5);
      vec3 h=normalize(uL+v);
      float s=pow(max(dot(n,h),0.),shin)*spec*smoothstep(0.,.1,nd);
      float fr=pow(1.-max(dot(n,v),0.),5.);
      vec3 c=col*(max(nd,0.)*uSun+amb)+uSun*s*.5+fr*amb*.8;
      if(uHeat>0.){ float k=smoothstep(15.5,23.,vL.y); c+=vec3(1.,.36,.09)*uHeat*k*k*(2.2+1.6*vn(vec3(vL*1.6+vec3(0.,uTime*6.,0.)))); }
      c+=uEmis;
      gl_FragColor=vec4(tone(c*uExp),1.);
    }`;
  /* flamme, onde de choc : maillages additifs */
  const FS_FLAME = `precision highp float;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    uniform float uMode, uAlpha, uTime, uVac;
    void main(){
      vec3 n=normalize(vN), v=normalize(-vW);
      float fz=abs(dot(n,v));
      vec3 c; float a;
      if(uMode<.5){
        float t=clamp(-vL.y,0.,1.);
        float fl=.85+.15*sin(uTime*57.+vL.y*23.)+.08*sin(uTime*31.-vL.y*9.);
        a=pow(1.-t,1.5)*pow(fz,1.3)*fl*uAlpha;
        c=mix(vec3(1.,.96,.86),vec3(1.,.52,.16),smoothstep(0.,.45,t));
        c=mix(c,vec3(.55,.65,1.),uVac*smoothstep(.05,.6,t)*.6);
        a*=1.+3.*exp(-t*14.);
      } else {
        a=pow(1.-fz,2.2)*uAlpha*(.8+.2*sin(uTime*40.+vL.y*12.))*smoothstep(-1.,-.3,vL.y);
        c=vec3(1.,.55,.22);
      }
      gl_FragColor=vec4(c*a,1.);
    }`;
  /* fumée et lueurs : panneaux toujours face à la caméra */
  const VS_PART = `attribute vec3 aP; attribute vec2 aT; attribute vec4 aC; attribute float aS;
    uniform mat4 uVP; varying vec2 vT; varying vec4 vC; varying float vS;
    void main(){ vT=aT; vC=aC; vS=aS; gl_Position=uVP*vec4(aP,1.); }`;
  const FS_PART = `precision highp float;
    varying vec2 vT; varying vec4 vC; varying float vS;
    uniform float uPuff;
    ${NOISE}
    void main(){
      vec2 q=vT*2.-1.; float r=length(q);
      float a;
      if(uPuff>.5){ float n=vn(vec3(vT*3.2,vS*17.))*.65+vn(vec3(vT*7.,vS*5.))*.35; a=1.-smoothstep(.15,1.,r+(n-.5)*.9); }
      else { a=exp(-r*r*5.)+exp(-r*18.)*.6; a*=step(r,1.); }
      gl_FragColor=vec4(vC.rgb*a*vC.a,a*vC.a);
    }`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, at = {};
    return { p, u: (name) => (name in u ? u[name] : (u[name] = gl.getUniformLocation(p, name))), a: (name) => (name in at ? at[name] : (at[name] = gl.getAttribLocation(p, name))) };
  }

  /* ---------- géométrie (modèles en mètres) ---------- */
  function Geo() { return { v: [], i: [] }; }
  const ID = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
  function tr(o, X, Y, Z) { return { o, X: X || [1, 0, 0], Y: Y || [0, 1, 0], Z: Z || [0, 0, 1] }; }
  function rotY(a, o) { const c = Math.cos(a), s = Math.sin(a); return tr(o || [0, 0, 0], [c, 0, -s], [0, 1, 0], [s, 0, c]); }
  function rotX(a, o) { const c = Math.cos(a), s = Math.sin(a); return tr(o || [0, 0, 0], [1, 0, 0], [0, c, s], [0, -s, c]); }
  function rotZ(a, o) { const c = Math.cos(a), s = Math.sin(a); return tr(o || [0, 0, 0], [c, s, 0], [-s, c, 0], [0, 0, 1]); }
  function ap(T, p) { return [T.o[0] + T.X[0] * p[0] + T.Y[0] * p[1] + T.Z[0] * p[2], T.o[1] + T.X[1] * p[0] + T.Y[1] * p[1] + T.Z[1] * p[2], T.o[2] + T.X[2] * p[0] + T.Y[2] * p[1] + T.Z[2] * p[2]]; }
  function an(T, n) { return norm([T.X[0] * n[0] + T.Y[0] * n[1] + T.Z[0] * n[2], T.X[1] * n[0] + T.Y[1] * n[1] + T.Z[1] * n[2], T.X[2] * n[0] + T.Y[2] * n[1] + T.Z[2] * n[2]]); }
  function vert(g, T, p, n, u, v) { const P = ap(T, p), N = an(T, n); g.v.push(P[0], P[1], P[2], N[0], N[1], N[2], u, v); return g.v.length / 8 - 1; }
  function cyl(g, T, r0, r1, y0, y1, seg, caps) {
    const base = g.v.length / 8, sl = (r0 - r1) / (y1 - y0);
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = norm([c, sl, s]);
      vert(g, T, [c * r0, y0, s * r0], n, k / seg * 2 * Math.PI * Math.max(r0, r1), y0);
      vert(g, T, [c * r1, y1, s * r1], n, k / seg * 2 * Math.PI * Math.max(r0, r1), y1);
    }
    for (let k = 0; k < seg; k++) { const a = base + k * 2; g.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    if (caps) for (const [r, y, d] of [[r0, y0, -1], [r1, y1, 1]]) {
      if (r <= 0) continue;
      const c0 = vert(g, T, [0, y, 0], [0, d, 0], .5, .5);
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; vert(g, T, [Math.cos(a) * r, y, Math.sin(a) * r], [0, d, 0], .5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a)); }
      for (let k = 0; k < seg; k++) g.i.push(c0, c0 + 1 + k, c0 + 2 + k);
    }
  }
  /* boîte : uv en mètres (uvN faux) ou de 0 à 1 sur chaque face (uvN vrai) */
  function box(g, T, sx, sy, sz, uvN) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const F = [[[1, 0, 0], [0, 0, -1], [0, 1, 0], hx, sz, sy], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], hx, sz, sy], [[0, 1, 0], [1, 0, 0], [0, 0, -1], hy, sx, sz],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1], hy, sx, sz], [[0, 0, 1], [1, 0, 0], [0, 1, 0], hz, sx, sy], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], hz, sx, sy]];
    for (const [n, u, v, d, lu, lv] of F) {
      const b = g.v.length / 8;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [n[0] * d + u[0] * a * lu / 2 + v[0] * c * lv / 2, n[1] * d + u[1] * a * lu / 2 + v[1] * c * lv / 2, n[2] * d + u[2] * a * lu / 2 + v[2] * c * lv / 2];
        vert(g, T, p, n, uvN ? (a + 1) / 2 : (a + 1) / 2 * lu, uvN ? (c + 1) / 2 : (c + 1) / 2 * lv);
      }
      g.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  function sphere(g, T, r, la, lo) {
    const b = g.v.length / 8;
    for (let i = 0; i <= la; i++) { const th = i / la * Math.PI; for (let j = 0; j <= lo; j++) { const ph = j / lo * Math.PI * 2, n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; vert(g, T, mul(n, r), n, j / lo * 6, i / la * 3); } }
    for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = b + i * (lo + 1) + j, c = a + lo + 1; g.i.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  function upload(g) {
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.v), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i), gl.STATIC_DRAW);
    return { vb, ib, n: g.i.length };
  }

  /* la navette Du Châtelet : axe y, centre du corps à l'origine, pointe du nez à y = 23 m */
  function buildShip() {
    const body = Geo(), orange = Geo(), dark = Geo(), bell = Geo();
    cyl(body, ID, 2.2, 2.2, -14, 14, 32, false);
    let prev = 2.2;
    for (let k = 1; k <= 10; k++) { const y0 = 14 + (k - 1) * 0.9, y1 = 14 + k * 0.9, r = 2.2 * Math.pow(1 - Math.pow(k / 10, 1.9), 0.62); cyl(body, ID, prev, Math.max(r, 0.05), y0, y1, 32, false); prev = Math.max(r, 0.05); }
    cyl(orange, ID, 2.23, 2.23, 6, 7.4, 32, false);
    cyl(dark, ID, 2.23, 2.23, 11.5, 12.1, 32, false);
    cyl(dark, ID, 0.45, 0.45, 22.6, 23.05, 12, true);               /* collerette d'amarrage */
    cyl(bell, ID, 1.15, 2.0, -14, -18.2, 28, false);
    cyl(dark, ID, 2.2, 1.2, -14, -14.2, 28, true);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; box(dark, rotY(a, [Math.cos(a) * 3.7, -10.5, -Math.sin(a) * 3.7]), 3.2, 6.5, 0.32); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; box(dark, rotY(a, [Math.cos(a) * 2.25, 18.6, -Math.sin(a) * 2.25]), 0.5, 0.9, 0.9); }   /* propulseurs d'attitude */
    MESH.ship = { body: upload(body), orange: upload(orange), dark: upload(dark), bell: upload(bell) };
  }
  /* le Galilée : poutre selon x, modules sous la poutre, port d'amarrage en (0, −11, 0) tourné vers le bas */
  function buildStation() {
    const truss = Geo(), panel = Geo(), mast = Geo(), mli = Geo(), dark = Geo(), gold = Geo(), rad = Geo();
    box(truss, ID, 112, 3, 3, false);
    for (const x of [-48, -34, 34, 48]) {
      cyl(mast, tr([x, 0, 0]), 0.6, 0.6, -36, 36, 10, true);
      box(dark, tr([x, 0, 0]), 4, 4, 4, false);
      for (const sgn of [-1, 1]) box(panel, rotY(-0.3, [x, sgn * 19.5, 0]), 11, 33, 0.14, true);   /* ailes tournées vers le Soleil autour du mât */
    }
    for (const x of [-21, 21]) { box(rad, tr([x, 0, -12]), 7, 0.25, 19, false); box(dark, tr([x, 0, -2.5]), 1.2, 1.2, 2.5, false); }
    box(gold, tr([-8, 2.2, 0]), 5, 1.6, 2.4, true); box(gold, tr([9, 2.0, 0.6]), 3.6, 1.2, 2, true); box(gold, tr([27, -2.2, 0]), 3, 1.4, 2.6, true);
    box(dark, tr([0, -3.2, 0]), 2.4, 3.6, 2.4, false);
    sphere(mli, tr([0, -6, 0]), 3.3, 16, 24);
    const along = (o, dir, l, r) => { const T = dir === 'z' ? rotX(Math.PI / 2, o) : rotZ(-Math.PI / 2, o); cyl(mli, T, r, r, 0, l, 28, true); cyl(dark, T, r * 1.03, r * 1.03, l - 0.25, l, 28, false); };
    along([0, -6, 2.8], 'z', 13, 2.25); along([0, -6, -2.8], 'z', -16, 2.25); along([2.8, -6, 0], 'x', 11, 2.05); along([-2.8, -6, 0], 'x', -9, 2.0);
    cyl(dark, tr([0, -6, 0]), 1.25, 1.25, -3.1, -5.0, 20, true);   /* port d'amarrage, face en y = −11 */
    MESH.station = { truss: upload(truss), panel: upload(panel), mast: upload(mast), mli: upload(mli), dark: upload(dark), gold: upload(gold), rad: upload(rad) };
  }
  function buildFx() {
    const plume = Geo(), shock = Geo();
    cyl(plume, ID, 1, 1.7, 0, -1, 28, false);
    cyl(shock, ID, 1, 0.02, -1, 0, 28, false);
    MESH.plume = upload(plume); MESH.shock = upload(shock);
  }

  function init() {
    if (gl || failed) return !!gl;
    try {
      cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
      gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL indisponible');
      P.world = program(VS_QUAD, FS_WORLD); P.mesh = program(VS_MESH, FS_MESH); P.flame = program(VS_MESH, FS_FLAME); P.part = program(VS_PART, FS_PART);
      quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      partBuf = gl.createBuffer();
      buildShip(); buildStation(); buildFx();
      return true;
    } catch (e) { try { console.warn('Espace 3D désactivé :', e.message); } catch (e2) { /* */ } failed = true; gl = null; return false; }
  }

  /* ---------- rendu ---------- */
  let cam = null;
  function setCamera(pos, look, up, fovY, W, H) {
    const fw = norm(sub(look, pos)), V = viewRot(fw, up), asp = W / H;
    cam = { pos, fw, right: V.x, up: V.y, fovY, asp, V: V.m, W, H, tanY: Math.tan(fovY / 2) };
  }
  function vp(n, f) { return mmul(persp(cam.fovY, cam.asp, n, f), cam.V); }
  function rel(p) { return sub(p, cam.pos); }

  function drawWorld(stars) {
    const pr = P.world; gl.useProgram(pr.p);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    const C = rel([0, -R, 0]), h = len(sub(cam.pos, [0, -R, 0])) - R;
    const q = (n) => [n[0], n[1] * 0.82 - n[2] * 0.57, n[1] * 0.57 + n[2] * 0.82];
    gl.uniform3fv(pr.u('uFwd'), cam.fw); gl.uniform3fv(pr.u('uRight'), cam.right); gl.uniform3fv(pr.u('uUp'), cam.up);
    gl.uniform3fv(pr.u('uC'), C); gl.uniform3fv(pr.u('uL'), SUN_DIR); gl.uniform3fv(pr.u('uLq'), q(SUN_DIR));
    gl.uniform1f(pr.u('uTanX'), cam.tanY * cam.asp); gl.uniform1f(pr.u('uTanY'), cam.tanY);
    gl.uniform1f(pr.u('uR'), R); gl.uniform1f(pr.u('uH'), h); gl.uniform1f(pr.u('uPix'), 2 * cam.tanY / cam.H);
    gl.uniform1f(pr.u('uExp'), cam.exp); gl.uniform1f(pr.u('uStars'), stars);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); const a = pr.a('aQ'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); off();
  }
  function off() { for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); }
  function bindMesh(pr, m) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    const ap = pr.a('aP'), an = pr.a('aN'), at = pr.a('aT');
    gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 32, 0);
    if (an >= 0) { gl.enableVertexAttribArray(an); gl.vertexAttribPointer(an, 3, gl.FLOAT, false, 32, 12); }
    if (at >= 0) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 32, 24); }
  }
  let VPo = null, light = null;
  function drawMesh(m, M, mat) {
    const pr = P.mesh; gl.useProgram(pr.p); bindMesh(pr, m);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniformMatrix4fv(pr.u('uM'), false, M);
    gl.uniform3fv(pr.u('uCol'), mat.col); gl.uniform3fv(pr.u('uEmis'), mat.emis || [0, 0, 0]);
    gl.uniform1f(pr.u('uKind'), mat.kind || 0); gl.uniform1f(pr.u('uSpec'), mat.spec == null ? 0.35 : mat.spec); gl.uniform1f(pr.u('uShin'), mat.shin || 40);
    gl.uniform1f(pr.u('uHeat'), mat.heat || 0); gl.uniform1f(pr.u('uExp'), cam.exp); gl.uniform1f(pr.u('uTime'), light.time);
    gl.uniform3fv(pr.u('uL'), SUN_DIR); gl.uniform3fv(pr.u('uSun'), light.sun); gl.uniform3fv(pr.u('uAmbUp'), light.up); gl.uniform3fv(pr.u('uAmbDn'), light.dn); gl.uniform3fv(pr.u('uUpW'), light.upW);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); off();
  }
  function drawFlame(m, M, mode, alpha, vac) {
    const pr = P.flame; gl.useProgram(pr.p); bindMesh(pr, m);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniformMatrix4fv(pr.u('uM'), false, M);
    gl.uniform1f(pr.u('uMode'), mode); gl.uniform1f(pr.u('uAlpha'), alpha); gl.uniform1f(pr.u('uTime'), light.time); gl.uniform1f(pr.u('uVac'), vac || 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); off();
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  const WHITE = { col: [0.80, 0.79, 0.76], kind: 7, spec: 0.5, shin: 50 };
  function drawShip(pos, axis, heat) {
    const Y = norm(axis), Z0 = Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], X = norm(cross(Y, Z0)), Z = cross(X, Y);
    const M = model(rel(pos), X, Y, Z, KM);
    const s = MESH.ship;
    drawMesh(s.body, M, Object.assign({}, WHITE, { heat }));
    drawMesh(s.orange, M, { col: [0.62, 0.14, 0.03], spec: 0.3 });
    drawMesh(s.dark, M, { col: [0.05, 0.05, 0.055], spec: 0.4, shin: 30 });
    drawMesh(s.bell, M, { col: [0.16, 0.13, 0.11], spec: 1.0, shin: 28 });
    return { X, Y, Z };
  }
  function drawStation(S, yaw, docked, tm) {
    const c = Math.cos(yaw), s = Math.sin(yaw), X = [c, 0, -s], Y = [0, 1, 0], Z = [s, 0, c];
    const M = model(rel(S), X, Y, Z, KM), st = MESH.station;
    drawMesh(st.truss, M, { col: [0.42, 0.42, 0.44], kind: 3, spec: 0.6, shin: 40 });
    drawMesh(st.panel, M, { col: [0, 0, 0], kind: 1 });
    drawMesh(st.mast, M, { col: [0.55, 0.53, 0.5], spec: 0.8, shin: 50 });
    drawMesh(st.mli, M, { col: [0.78, 0.78, 0.76], kind: 2, spec: 0.25, shin: 20 });
    drawMesh(st.dark, M, { col: [0.06, 0.06, 0.065], spec: 0.5, shin: 35 });
    drawMesh(st.gold, M, { col: [0.7, 0.42, 0.1], kind: 4 });
    drawMesh(st.rad, M, { col: [0.86, 0.86, 0.85], kind: 2, spec: 0.5, shin: 60 });
    /* feux de position */
    const L = (p, col, size, a) => glow(add(S, add(add(mul(X, p[0] * KM), mul(Y, p[1] * KM)), mul(Z, p[2] * KM))), col, size * KM, a);
    if (tm % 1.6 < 0.5) L([-57, 0, 0], [1, 0.25, 0.2], 5.5, 1);
    if (tm % 1.6 > 0.25) L([57, 0, 0], [0.3, 1, 0.5], 5.5, 1);
    if (tm % 2.2 < 0.12) L([0, 3, 0], [1, 1, 1], 16, 1);
    L([1.8, -10.8, 0], docked ? [0.35, 1, 0.6] : [1, 0.95, 0.85], 5, docked ? 1 : 0.5 + 0.5 * (tm % 1 < 0.5));
    return { X, Y, Z };
  }

  /* ---------- particules ---------- */
  let glows = [];
  function emit(p, v, life, size, grow, col, puff) { if (parts.length < (lowMode ? 450 : 1100)) parts.push({ p, v, age: 0, life, size, grow, col, puff, seed: Math.random() }); }
  function glow(p, col, size, a) { glows.push({ p, v: [0, 0, 0], age: 0, life: 1, size, grow: 0, col: [col[0], col[1], col[2], a], puff: false, seed: 0, fixed: true }); }
  function stepParts(dt) {
    for (const q of parts) { q.p = add(q.p, mul(q.v, dt)); q.v = mul(q.v, Math.max(0, 1 - 0.9 * dt)); q.age += dt; }
    parts = parts.filter((q) => q.age < q.life);
  }
  function drawParts(list, puff) {
    if (!list.length) return;
    const pr = P.part; gl.useProgram(pr.p);
    const arr = new Float32Array(list.length * 6 * 10); let o = 0;
    const R0 = cam.right, U0 = cam.up;
    for (const q of list) {
      const k = q.age / q.life, sz = q.size + q.grow * q.age;
      const a = q.fixed ? q.col[3] : q.col[3] * Math.pow(1 - k, 1.3) * Math.min(1, q.age * 10 + 0.15);
      const c = rel(q.p);
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (const [x, y] of cs) {
        arr[o++] = c[0] + (R0[0] * x + U0[0] * y) * sz; arr[o++] = c[1] + (R0[1] * x + U0[1] * y) * sz; arr[o++] = c[2] + (R0[2] * x + U0[2] * y) * sz;
        arr[o++] = (x + 1) / 2; arr[o++] = (y + 1) / 2; arr[o++] = q.col[0]; arr[o++] = q.col[1]; arr[o++] = q.col[2]; arr[o++] = a; arr[o++] = q.seed;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    const st = 40, at = (n, s, off) => { const l = pr.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, st, off); };
    at('aP', 3, 0); at('aT', 2, 12); at('aC', 4, 20); at('aS', 1, 36);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniform1f(pr.u('uPuff'), puff ? 1 : 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, puff ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, list.length * 6);
    gl.depthMask(true); gl.disable(gl.BLEND); off();
  }

  /* ---------- acte 2 : traversée de l'atmosphère ---------- */
  const ASC = 8;   /* durée de l'acte en secondes */
  function rocketAt(t2) {
    const f = clamp(t2 / ASC, 0, 1.2);
    const alt = 1.5 + 150 * Math.pow(f, 2.2), down = 170 * Math.pow(f, 2.8), pitch = 1.15 * Math.pow(Math.min(f, 1), 1.4);
    return { pos: [down, alt, 0], axis: [Math.sin(pitch), Math.cos(pitch), 0], alt, speed: 3.36 * Math.pow(Math.min(f, 1), 1.5) };
  }
  const K2 = [[0, -0.075, 0.042, -0.016, 0.012], [2.6, -0.028, 0.08, 0.004, 0.004], [5.2, -0.05, 0.15, -0.055, 0], [8, -0.2, 0.42, -0.24, -0.03]];
  function keyed(K, t) {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], k = sm((t - a[0]) / (b[0] - a[0]));
    return a.map((v, j) => v + (b[j] - v) * k);
  }
  function act2(t2, dt, W, H) {
    const r = rocketAt(t2), up = norm(sub(r.pos, [0, -R, 0])), sdir = [0, 0, 1], ndir = norm(cross(r.axis, sdir));
    const k = keyed(K2, t2);
    const shake = lowMode || reduce ? 0 : 0.0016 * Math.exp(-Math.pow((t2 - 3.6) / 1.3, 2));
    const jit = [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0];
    const cpos = add(add(add(add(r.pos, mul(r.axis, k[1])), mul(sdir, k[2])), mul(ndir, k[3])), jit);
    setCamera(cpos, add(r.pos, add(mul(r.axis, k[4]), mul(up, k[4] < 0 ? k[4] : 0))), up, 0.86, W, H);
    cam.exp = 0.95;
    const dens = Math.exp(-r.alt / 11);
    light = { time: t2, sun: [2.2, 2.05, 1.9], up: [0.30 * dens + 0.015, 0.17 * dens + 0.017, 0.10 * dens + 0.025], dn: [0.20, 0.09, 0.045], upW: up };
    const heat = Math.exp(-Math.pow((t2 - 3.8) / 1.15, 2));
    /* particules : fumée dans l'air épais, lueur au pied de la flamme */
    const noz = add(r.pos, mul(r.axis, -18.2 * KM)), vel = mul(sub(rocketAt(t2 + 0.05).pos, r.pos), 20);
    if (dt > 0) {
      const n = Math.min(14, Math.ceil(dt * (lowMode ? 60 : 130)));
      for (let i = 0; i < n; i++) {
        const p = lastNoz ? lerp(lastNoz, noz, (i + 1) / n) : noz, jt = () => (Math.random() - 0.5) * 0.004;
        if (r.alt < 45) emit(add(p, [jt(), jt(), jt()]), add(mul(vel, 0.08), mul(r.axis, -0.02)), 3.2, 0.005, 0.016 + 0.01 * (1 - dens), [0.52, 0.4, 0.32, 0.6 * Math.max(dens, 0.12)], true);
      }
      emit(noz, mul(r.axis, -0.02), 0.18, 0.012, 0.02, [1, 0.62, 0.28, 0.7], false);
    }
    lastNoz = noz;
    stepParts(dt);
    /* rendu */
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawWorld(sm((r.alt - 25) / 60));
    VPo = vp(0.002, 60);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    const B = drawShip(r.pos, r.axis, heat);
    const vac = sm((r.alt - 50) / 60), fl = 1 + 0.06 * Math.sin(t2 * 47);
    drawFlame(MESH.plume, model(rel(noz), B.X, B.Y, B.Z, (1.4 + 4 * vac) * KM, (26 + 50 * vac) * fl * KM, (1.4 + 4 * vac) * KM), 0, 1.1 - 0.4 * vac, vac);
    if (heat > 0.03) drawFlame(MESH.shock, model(rel(add(r.pos, mul(r.axis, 25 * KM))), B.X, B.Y, B.Z, 7.5 * KM, 17 * KM, 7.5 * KM), 1, 0.42 * heat);
    const sm2 = parts.filter((q) => q.puff).sort((a, b) => dot(rel(b.p), rel(b.p)) - dot(rel(a.p), rel(a.p)));
    drawParts(sm2, true);
    drawParts(parts.filter((q) => !q.puff).concat(glows), false); glows = [];
    return { alt: r.alt, speed: r.speed };
  }

  /* ---------- acte 3 : orbite et amarrage ---------- */
  const S0 = [0, 400, 0], YAW = 0.3;
  const K3 = [[0, 85, 70, 205, 0, -42, 0], [4, 72, 52, 168, 0, -40, 0], [8, 58, 26, 125, 0, -24, 0], [9.8, 52, 20, 112, 0, -20, 0], [13, 98, 58, 205, 0, -14, 0]];
  function stLocal(p) { const c = Math.cos(YAW), s = Math.sin(YAW); return add(S0, mul([c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]], KM)); }
  function shipPath(u, dockU) {
    const P0 = [-12, -140, 8], P1 = [-2, -72, -1], PD = [0, -34, 0];
    if (u < 5) { const q = 1 - Math.pow(1 - u / 5, 3); return { p: lerp(P0, P1, q), tilt: 0.22 * (1 - q), burn: clamp(1 - u / 2.8, 0, 1), rcs: u > 3.4 ? 0.7 : 0 }; }
    const q = sm((u - 5) / (dockU - 5));
    return { p: u >= dockU ? PD : lerp(P1, PD, q), tilt: 0, burn: 0, rcs: u < dockU ? 0.55 * (1 - q * 0.6) : 0 };
  }
  function act3(u, dockU, dt, W, H) {
    const k = keyed(K3, u);
    setCamera(stLocal([k[1], k[2], k[3]]), stLocal([k[4], k[5], k[6]]), [0, 1, 0], 0.82, W, H);
    cam.exp = 1.0;
    light = { time: u, sun: [2.3, 2.15, 1.95], up: [0.008, 0.01, 0.018], dn: [0.20, 0.085, 0.04], upW: [0, 1, 0] };
    const sp = shipPath(u, dockU), c = Math.cos(YAW), s = Math.sin(YAW);
    const pos = stLocal(sp.p), axis = norm([-Math.sin(sp.tilt) * c, Math.cos(sp.tilt), Math.sin(sp.tilt) * s]);
    const noz = add(pos, mul(axis, -18.2 * KM));
    if (dt > 0) {
      if (sp.burn > 0) emit(noz, mul(axis, -0.01), 0.2, 0.01, 0.02, [1, 0.66, 0.35, 0.7 * sp.burn], false);
      if (sp.rcs > 0 && Math.random() < dt * 14) {
        const side = Math.random() < 0.5 ? 1 : -1, dir = [side * c, 0, -side * s];
        emit(add(pos, add(mul(axis, 18.6 * KM), mul(dir, 2.6 * KM))), mul(dir, 0.004), 0.7, 0.0012, 0.004, [0.86, 0.88, 0.92, 0.55 * sp.rcs], true);
      }
    }
    if (!docked && u >= dockU) { docked = true; flashT = u; }
    stepParts(dt);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawWorld(1);
    VPo = vp(0.003, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    drawStation(S0, YAW, docked, u);
    const B = drawShip(pos, axis, 0);
    if (sp.burn > 0) drawFlame(MESH.plume, model(rel(noz), B.X, B.Y, B.Z, 3.5 * KM, 45 * sp.burn * KM, 3.5 * KM), 0, 0.7 * sp.burn, 1);
    if (flashT >= 0 && u - flashT < 1.4) glow(stLocal([0, -11, 0]), [0.6, 1, 0.8], (6 + 30 * (u - flashT)) * KM, 1 - (u - flashT) / 1.4);
    const puffs = parts.filter((q) => q.puff).sort((a, b) => dot(rel(b.p), rel(b.p)) - dot(rel(a.p), rel(a.p)));
    drawParts(puffs, true);
    drawParts(parts.filter((q) => !q.puff).concat(glows), false); glows = [];
    const tip = add(pos, mul(axis, 23 * KM)), port = stLocal([0, -11, 0]);
    return { dist: len(sub(tip, port)) / KM };
  }

  /* ---------- interface avec scene.js ---------- */
  let lowMode = false, reduce = false, info = null;
  function render(tm, W, H, o) {
    if (!init()) return null;
    lowMode = !!o.low; reduce = !!o.reduce;
    const scale = Math.min(1, 1150 / W) * (lowMode ? 0.62 : 1), w = Math.max(64, Math.round(W * scale)), h = Math.max(64, Math.round(H * scale));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    let dt = lastTm < 0 ? 0 : tm - lastTm;
    if (dt < 0 || dt > 0.5) { parts = []; lastNoz = null; dt = 0; }
    lastTm = tm;
    const dockU = o.D - o.O;
    if (tm < o.O) { if (docked) { docked = false; flashT = -1; } info = Object.assign({ act: 2, t: tm - o.T }, act2(tm - o.A, dt, w, h)); }
    else { if (tm - dt < o.O) parts = []; info = Object.assign({ act: 3, t: tm - o.T, docked: tm >= o.D }, act3(tm - o.O, dockU, dt, w, h)); }
    info.fade = Math.max(0, 1 - Math.abs(tm - o.O) / 0.45);
    return cv;
  }
  /* télémétrie et fondu au noir, dessinés en 2D par-dessus l'image 3D */
  function overlay(ctx, W, H, alpha) {
    if (!info) return;
    if (info.fade > 0) { ctx.fillStyle = 'rgba(0,0,0,' + info.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    const fr = (x, d) => x.toFixed(d).replace('.', ',');
    const tt = Math.max(0, info.t), clock = 'T+' + String(Math.floor(tt / 60)).padStart(2, '0') + ':' + String(Math.floor(tt % 60)).padStart(2, '0');
    let rows;
    if (info.act === 2) rows = [['Altitude', fr(info.alt, 0) + ' km'], ['Vitesse', fr(info.speed, 2) + ' km/s']];
    else if (!info.docked) rows = [['Distance au port d\'amarrage', fr(Math.max(0, info.dist), 0) + ' m'], ['Orbite', '400 km, 3,36 km/s']];
    else rows = [['Amarrage confirmé', ''], ['Orbite', '400 km, 3,36 km/s']];
    const s = Math.max(0.8, Math.min(1.25, H / 768)), x = 26 * s, y = H - 30 * s - rows.length * 22 * s;
    ctx.save(); ctx.globalAlpha = alpha * (1 - info.fade);
    ctx.font = Math.round(13 * s) + 'px "LM Mono", ui-monospace, monospace'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(8,10,14,.45)'; ctx.fillRect(x - 12 * s, y - 24 * s, 330 * s, (rows.length + 1) * 22 * s + 6 * s);
    ctx.fillStyle = 'rgba(143,189,240,.95)'; ctx.fillText('Du Châtelet  ' + clock, x, y - 4 * s);
    rows.forEach(([a, b], i) => { ctx.fillStyle = 'rgba(241,227,211,.75)'; ctx.fillText(a, x, y + (i + 1) * 22 * s); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.textAlign = 'right'; ctx.fillText(b, x + 306 * s, y + (i + 1) * 22 * s); ctx.textAlign = 'left'; });
    ctx.restore();
  }
  return {
    available() { return init(); },
    render, overlay,
    reset() { parts = []; glows = []; lastTm = -1; docked = false; flashT = -1; lastNoz = null; info = null; },
    _debug() { return { parts: parts.length, gl: !!gl, failed }; }
  };
})();
