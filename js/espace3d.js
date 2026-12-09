'use strict';
/* ===================================================================
   Espace 3D : montée vers l'orbite et amarrage au Galilée, en WebGL pur (aucune bibliothèque).
   Appelé par scene.js pendant le décollage. Sans WebGL, scene.js garde sa version 2D.

   Unités : kilomètres. Mars est une sphère de rayon 3 390 km centrée en (0, −R, 0) ;
   la base est à l'origine, au sud de Valles Marineris. Repère au niveau de la base :
   x vers l'est, y vers le haut, z vers le sud. Tout est dessiné relativement à la caméra.

   Une image se fait en trois passes :
   1. le monde (Mars, tempête, nuages, atmosphère) par lancer de rayons, dans une image
      de résolution réduite (ajustée en continu pour garder l'animation fluide) ;
   2. en pleine résolution : cette image agrandie, plus la Voie lactée, les étoiles et le Soleil ;
   3. en pleine résolution, anticrénelés : la navette, le Galilée, les flammes et les particules.

   Images : carte de Mars, Solar System Scope (CC BY 4.0, d'après les données de la NASA) ;
   Voie lactée, ESO/S. Brunier (CC BY 4.0). Les deux sont recadrées et réduites.
   =================================================================== */
const Space3D = (() => {
  const R = 3390, KM = 0.001, D2R = Math.PI / 180;
  const SUN_DIR = norm([0.6, 0.37, 0.72]);   /* Soleil à l'est-sud-est : il éclaire de face le front de la tempête, tourné vers la base */
  /* la base : sur le plateau au sud de Valles Marineris (22° S ; 58° O) ; depuis l'orbite, le canyon
     apparaît au nord-ouest, comme sur les photos de la sonde Viking */
  const LAT0 = -22 * D2R, LON0 = -58 * D2R;
  const REG = [-100.0195, -4.043, 10.0195, -37.969];   /* zone détaillée de la carte : longitudes, latitudes (degrés) */
  const STORM_C = [-420, 60];                        /* centre de la tempête, en km (est, sud) depuis la base */
  const IMG = { map: 'img/mars-carte.webp', reg: 'img/mars-region.webp', mw: 'img/voie-lactee.webp' };
  let cv = null, gl = null, failed = false, P = {}, MESH = {}, TEX = {}, quadBuf = null, partBuf = null, ext = {};
  let parts = [], lastTm = -1, docked = false, flashT = -1, lastNoz = null, seeded = false;
  let stormR = 410, flashes = [], noiseData = null;
  const imgs = {};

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

  /* matrices 4×4 en colonnes (convention WebGL) */
  function mmul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
  function viewRot(fw, up) { const z = norm(mul(fw, -1)), x = norm(cross(up, z)), y = cross(z, x); return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1]), x, y, z }; }
  function model(pos, X, Y, Z, sx, sy, sz) {
    if (sy == null) { sy = sx; sz = sx; }
    return new Float32Array([X[0] * sx, X[1] * sx, X[2] * sx, 0, Y[0] * sy, Y[1] * sy, Y[2] * sy, 0, Z[0] * sz, Z[1] * sz, Z[2] * sz, 0, pos[0], pos[1], pos[2], 1]);
  }

  /* repère de Mars : du repère de la scène vers latitude et longitude (colonnes : est, haut, sud) */
  const BODY = (() => {
    const cl = Math.cos(LAT0), sl = Math.sin(LAT0), co = Math.cos(LON0), so = Math.sin(LON0);
    const U = [cl * co, cl * so, sl], E = [-so, co, 0], S = [sl * co, sl * so, -cl];
    return new Float32Array([E[0], E[1], E[2], U[0], U[1], U[2], S[0], S[1], S[2]]);
  })();
  /* repère galactique : le centre de la Voie lactée au-dessus du Galilée dans les plans de l'amarrage */
  const YAW = 0.3;
  const GAL = (() => {
    const c = Math.cos(YAW), s = Math.sin(YAW), l = [-0.30, -0.14, -0.94];
    const X = norm([c * l[0] + s * l[2], l[1], -s * l[0] + c * l[2]]);
    let Z = [0.55, 0.83, 0.1]; Z = norm(sub(Z, mul(X, dot(Z, X))));
    const Y = cross(Z, X);
    return new Float32Array([X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]);
  })();

  /* ---------- shaders ---------- */
  const NOISE = `
    float hs(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
      return mix(mix(mix(hs(i),hs(i+vec3(1.,0.,0.)),f.x),mix(hs(i+vec3(0.,1.,0.)),hs(i+vec3(1.,1.,0.)),f.x),f.y),
                 mix(mix(hs(i+vec3(0.,0.,1.)),hs(i+vec3(1.,0.,1.)),f.x),mix(hs(i+vec3(0.,1.,1.)),hs(i+vec3(1.,1.,1.)),f.x),f.y),f.z); }
    vec3 tone(vec3 c){ c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;

  const VS_QUAD = `attribute vec2 aQ; varying vec2 vQ; void main(){ vQ=aQ; gl_Position=vec4(aQ,0.,1.); }`;

  /* la tempête : distance au front et hauteur du sommet, communes au shader du monde et à la passe de la carte */
  const STORM_GLSL = `
    /* distance (km) au front de la tempête, positive à l'intérieur */
    float stormDist(vec2 s){
      vec2 q=s-SC; float r=length(q);
      float a=1.7*exp(-r/240.), c=cos(a), sn=sin(a);
      vec2 w=vec2(c*q.x-sn*q.y, sn*q.x+c*q.y);
      float e=(nz(w/1100.+vec2(.31,.17)).a-.5)*240.+(nz(w/190.+vec2(.6,.2)).r-.5)*45.
             +(nz(w/38.+vec2(.2,.7)).g-.5)*22.+(nz(w/11.+vec2(.5,.1)).b-.5)*6.;
      return uStormR+e-r;
    }
    float cover(vec2 s){ return smoothstep(-8.,40.,stormDist(s)); }
    /* hauteur du sommet de la tempête (km), d'après la distance dd au front (positive à l'intérieur) :
       un bourrelet de gros rouleaux le long du front, puis une masse plus basse ; les rouleaux bouillonnent */
    float stormH(vec2 s, float dd){
      float edge=smoothstep(-10.,30.,dd);
      float ridge=exp(-pow((dd-45.)/40.,2.));
      float d0=texture2D(uDome,s/900.+.37).b;
      float r1=texture2D(uDome,s/320.+vec2(uTime*.0016,uTime*.0006)).r;
      float r2=texture2D(uDome,s/290.+vec2(-uTime*.0011,uTime*.0014)+.41).r;
      float r3=nz(s/700.+vec2(uTime*.0004,-uTime*.0003)).r*.6+nz(s/260.+vec2(-uTime*.0008,0.)).g*.4;
      float d2=texture2D(uDome,s/110.+vec2(-uTime*.0024,uTime*.0016)).g;
      float rr=max(r1,r2);
      /* le front : un mur de gros rouleaux jusqu'à 30 km d'altitude (les tempêtes martiennes montent à 40 km et plus) */
      return edge*(4.+3.*d0+ridge*(17.*rr*rr+4.*d0)+(1.-ridge)*(5.*r3+2.*d2));
    }
    vec2 storm(vec2 s){ float dd=stormDist(s); return vec2(smoothstep(-8.,40.,dd),stormH(s,dd)); }`;
  /* passe de la carte de la tempête : couverture, hauteur (km / 20), distance au front ((km + 400) / 800) */
  const FS_SMAP = `precision highp float;
    varying vec2 vQ;
    uniform vec2 uSMapC; uniform float uSMapR, uTime, uStormR;
    uniform sampler2D uNoise, uDome;
    const vec2 SC=vec2(${STORM_C[0]}.,${STORM_C[1]}.);
    vec4 nz(vec2 p){ return texture2D(uNoise,p); }
    ${STORM_GLSL}
    void main(){
      vec2 s=uSMapC+vQ*uSMapR; float dd=stormDist(s);
      gl_FragColor=vec4(smoothstep(-8.,40.,dd),clamp(stormH(s,dd)/40.,0.,1.),clamp(dd/800.+.5,0.,1.),1.);
    }`;

  /* passe 1 : Mars, tempête, nuages de glace, atmosphère. Sortie : couleur et transparence du ciel (pour les étoiles) */
  const FS_WORLD = `precision highp float;
    varying vec2 vQ;
    uniform vec3 uFwd, uRight, uUp, uC, uL;
    uniform vec2 uLs;
    uniform float uTanX, uTanY, uR, uH, uPix, uExp, uTime, uStormR, uDust, uQ;
    uniform mat3 uBody;
    uniform vec4 uRegB;
    uniform vec4 uFl[8];
    uniform float uFk[8];
    uniform sampler2D uMap, uReg, uNoise, uDome, uSMap;
    uniform vec2 uSMapC; uniform float uSMapR;
    const float PI=3.14159265, HS=11., HTOP=32., HICE=36.;
    const vec3 SCAT=vec3(.60,.33,.18), SUN=vec3(2.3,2.15,1.95);
    const vec2 SC=vec2(${STORM_C[0]}.,${STORM_C[1]}.);
    ${NOISE}
    vec4 nz(vec2 p){ return texture2D(uNoise,p); }
    /* coquille sphérique d'altitude hs : entrée t0, sortie t1 (o : caméra depuis le centre de Mars) */
    bool shell(vec3 o, vec3 d, float hs0, out float t0, out float t1){
      float b=dot(o,d), c=(uH-hs0)*(2.*uR+uH+hs0), h=b*b-c;
      t0=0.; t1=0.;
      if(h<0.) return false;
      h=sqrt(h); t1=-b+h; t0=c>0.&&b<0.?c/(-b+h):-b-h;
      return t1>0.;
    }
    /* la tempête : couverture (0 à 1) et hauteur du sommet (km), en coordonnées locales s = (est, sud) */
    ${STORM_GLSL}
    /* carte de la tempête (calculée dans une passe à part) : couverture, hauteur du sommet (km), distance au front (km) */
    vec3 smap(vec2 s){
      vec2 uv=(s-uSMapC)/(2.*uSMapR)+.5;
      if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec3(0.,0.,-400.);
      vec4 t=texture2D(uSMap,uv);
      return vec3(t.r,t.g*40.,t.b*800.-400.);
    }
    /* relief fin des volutes, seulement pour l'éclairage */
    /* relief fin des volutes (choux-fleurs), seulement pour l'éclairage : pas de stries vues de biais */
    vec2 bump(vec2 s){
      vec2 q=s/110.+vec2(-uTime*.0024,uTime*.0016), q2=s/38.+vec2(uTime*.004,-uTime*.003);
      float e=.012;
      float a=texture2D(uDome,q).g, ax=texture2D(uDome,q+vec2(e,0.)).g, az=texture2D(uDome,q+vec2(0.,e)).g;
      float b=texture2D(uDome,q2).g, bx=texture2D(uDome,q2+vec2(e,0.)).g, bz=texture2D(uDome,q2+vec2(0.,e)).g;
      return vec2(a-ax,a-az)*1.25+vec2(b-bx,b-bz)*.35;
    }
    /* éclairs : lueur dans le nuage, large halo, et éclairs rampants (traits fins qui serpentent sur le sommet) */
    float flash(vec2 s){
      float f=0.;
      for(int k=0;k<8;k++){
        vec4 F=uFl[k];
        if(F.w>.01){
          vec2 d=s-F.xy; float r2=dot(d,d)/(F.z*F.z);
          if(r2<16.){
            vec2 q=d/F.z+uFk[k]*vec2(7.31,3.17);
            float n=nz(q*.09).r*.6+nz(q*.23).g*.4;
            float line=exp(-pow((n-.5)/.012,2.))*exp(-r2*.22);
            f+=F.w*(exp(-r2)+.3*exp(-r2*.2)+1.8*line);
          }
        }
      }
      return f;
    }
    /* nuages de glace d'eau, fins et étirés par le vent */
    float ice(vec2 s){
      vec2 q=vec2(s.x*.8+s.y*.6,-s.x*.6+s.y*.8);
      float a=nz(q*vec2(1./380.,1./85.)+.13).r, b=nz(q*vec2(1./180.,1./45.)).g, m=nz(s/1700.+vec2(.7,.4)).a+.45*exp(-pow(length(s-vec2(70.,-10.))/160.,2.));
      float wv=.5+.5*sin(q.x/3.2+a*7.);
      return smoothstep(.52,.84,a*.62+b*.38)*smoothstep(.25,.95,wv)*smoothstep(.40,.64,m);
    }
    /* relief fin du sol (bruit à plusieurs échelles, atténué tout seul au loin par les mipmaps) */
    /* relief fin du sol : chaque octave s'efface quand elle devient plus petite que le pixel (pas de stries au loin) */
    float oct(float sc, float foot){ return clamp(log2(sc/(foot*6.)),0.,1.); }
    float det(vec2 s, float foot){
      return (nz(s/95.).g-.5)*.5*oct(95.,foot)+(nz(s/21.).b-.5)*.42*oct(21.,foot)+(nz(s/4.3).g-.5)*.34*oct(4.3,foot)
            +(nz(s/.9).b-.5)*.26*oct(.9,foot)+(nz(s/.19).r-.5)*.2*oct(.19,foot)+(nz(s/.045).g-.5)*.14*oct(.045,foot);
    }
    vec2 crater(vec2 p){
      vec2 i=floor(p), f=fract(p);
      float ex=step(.55,hs(vec3(i,7.)));
      vec2 c=.5+(vec2(hs(vec3(i,1.7)),hs(vec3(i,5.3)))-.5)*.4;
      float r=.1+.22*hs(vec3(i,9.2));
      vec2 dv=f-c; float d=length(dv);
      float inside=1.-smoothstep(r*.8,r,d);
      float rim=smoothstep(r*.7,r,d)*(1.-smoothstep(r,r*1.4,d));
      float side=dot(dv/max(d,1e-4),uLs);
      return vec2(ex*(inside*side*.7+rim*.4), ex*inside*.12);
    }
    vec3 haze(vec3 c, float t, float nd){
      float davg=uH<.5?1.:HS/uH*(1.-exp(-uH/HS));
      float od=davg*t*mix(.011,.006,smoothstep(60.,300.,uH));
      vec3 ins=vec3(.44,.29,.18)*SUN*.36*smoothstep(-.2,.35,nd);
      return c*exp(-od)+ins*(1.-exp(-od));
    }
    vec3 ground(vec3 n, float t){
      float foot=max(t*uPix,1e-4);
      vec3 g=uBody*n;
      float lat=asin(clamp(g.z,-1.,1.)), lon=atan(g.y,g.x);
      vec3 a=texture2D(uMap,vec2(lon/(2.*PI)+.5,.5-lat/PI)).rgb;
      vec2 ur=vec2((degrees(lon)-uRegB.x)/(uRegB.y-uRegB.x),(uRegB.z-degrees(lat))/(uRegB.z-uRegB.w));
      vec3 ar=texture2D(uReg,clamp(ur,0.,1.)).rgb;
      float wr=smoothstep(0.,.05,ur.x)*(1.-smoothstep(.95,1.,ur.x))*smoothstep(0.,.08,ur.y)*(1.-smoothstep(.92,1.,ur.y));
      a=mix(a,ar,wr);
      float orbF=smoothstep(90.,260.,uH);
      a=pow(a,vec3(2.2)); float l=dot(a,vec3(.3,.55,.15)); a=mix(vec3(l),a,mix(1.05,.8,orbF))*mix(.92,1.,orbF);
      vec2 s=n.xz*uR;
      /* depuis l'orbite, la photo seule (le relief inventé ferait des stries) */
      float orb=1.-.9*orbF;
      float dd=det(s,foot)*orb, off=clamp(foot*3.,.03,30.);
      float rel=1.+(dd-det(s+uLs*off,foot)*orb)*2.6;
      vec2 k2=crater(s/1.2+3.7)*clamp(log2(1.2/(foot*5.)),0.,1.)*.6*orb;
      a*=(1.+dd*.9)*(1.-k2.y);
      float nd=dot(n,uL);
      float diff=max(nd,0.)*.9+smoothstep(-.12,.15,nd)*.08;
      float relief=clamp(rel*(1.+k2.x*.8),.4,1.9);
      /* ombre portée par le mur de poussière, du côté opposé au Soleil */
      relief*=1.-.55*smoothstep(.15,.5,smap(s+uLs*9.).x);
      vec3 c=(a*diff*SUN*relief+a*SCAT*.1*smoothstep(-.2,.3,nd))*.62;
      /* voile de poussière autour de la tempête : le bord n'est jamais net, vu de loin */
      float veil=smoothstep(-110.,10.,smap(s).z)*.6;
      return mix(c,vec3(.50,.37,.24)*SUN*(.15+.55*max(nd,0.))*.62,veil);
    }
    /* poussière soulevée près du sol par la tempête (épaisse au pas de tir, elle s'éclaircit en altitude) */
    float dustOD(float t, float mu){
      float HD=2.6, k=.26*uDust, h0=max(uH,0.); t=min(t,60.);   /* même portée au-dessus et au-dessous de l'horizon : pas de cassure */
      if(abs(mu)<.02) return k*exp(-h0/HD)*t;
      float h1=max(h0+mu*t,0.);
      return k*HD/mu*(exp(-h0/HD)-exp(-h1/HD));
    }
    vec4 sky(vec3 d, vec3 o, float b, float cosT){
      float ha, path; vec3 upA;
      if(b>=0.){ ha=uH; path=HS/(max(dot(d,normalize(o)),0.)+.04); upA=normalize(o); }
      else { ha=sqrt(max(dot(o,o)-b*b,0.))-uR; path=HS/.04; upA=normalize(o-b*d); }
      float dens=exp(-max(ha,0.)/HS), od=dens*path*mix(.12,.045,step(b,0.)*smoothstep(60.,300.,uH));
      float sl=smoothstep(-.18,.25,dot(upA,uL));
      vec3 s=(SCAT*1.25+vec3(.16,.30,.55)*pow(max(cosT,0.),10.)*1.4)*(1.-exp(-od))*sl*SUN*.62;
      /* couches de brume détachées au-dessus du limbe, vues depuis l'orbite */
      if(b<0.&&uH>60.) s+=vec3(.45,.53,.68)*(exp(-pow((ha-38.)/4.,2.))*.5+exp(-pow((ha-62.)/5.,2.))*.25)*sl*.10;
      float vis=exp(-od*3.);
      s+=vec3(1.,.97,.92)*(exp(-(1.-cosT)*2500.)*1.2*vis+exp(-(1.-cosT)*90.)*.08);
      return vec4(s,vis);
    }
    void main(){
      vec3 d=normalize(uFwd+vQ.x*uTanX*uRight+vQ.y*uTanY*uUp);
      vec3 o=-uC;
      float b=dot(o,d), cc=uH*(2.*uR+uH), disc=b*b-cc, cosT=dot(d,uL);
      float tg=disc>0.&&b<0.?cc/(-b+sqrt(disc)):-1.;
      vec4 sk=sky(d,o,b,cosT);
      vec3 col=sk.rgb; float vis=sk.a, tSurf=1e9, stA=0., cvMax=0.;
      /* sol, avec un bord de planète lissé sur un pixel */
      float cov=0.;
      if(b<0.){ float hc=sqrt(max(dot(o,o)-b*b,0.))-uR, w=uPix*max(-b,.5)*1.1; cov=1.-smoothstep(-w,w,hc); }
      if(cov>.002){
        float t=tg>0.?tg:-b; vec3 n=normalize(o+t*d);
        /* près de l'horizon, le sol se fond dans la couleur du ciel : pas de ligne nette */
        vec3 gc=haze(ground(n,t),t,dot(n,uL)); gc=mix(gc,sk.rgb,smoothstep(.45,1.,t/sqrt(cc))*.85);
        col=mix(col,gc,cov); vis*=1.-cov; tSurf=t;
      }
      /* la tempête : poussière en volume, lue dans la carte (couverture, hauteur du sommet) recalculée à chaque image ;
         éclairage avec ombres internes (deux échantillons vers le Soleil) et éclairs qui illuminent la masse */
      float t0, t1;
      if(shell(o,d,HTOP+1.,t0,t1)){
        bool above=uH>HTOP+1.;
        float tA=above?t0:0., tB=tg>0.?min(t1,tg):t1;
        tB=min(tB,tA+(above?260.:220.));
        vec3 pM=o+d*(.5*(tA+tB));
        if(tB>tA&&length(normalize(pM).xz*uR-uSMapC)<uSMapR*1.45){
          float T=1., tHit=-1.; vec3 acc=vec3(0.);
          /* motif de Bayer 4×4 (régulier, fondu par l'agrandissement) plutôt qu'un bruit au hasard : pas de grain */
          vec2 fc=mod(floor(gl_FragCoord.xy),4.);
          float jit=(mod(fc.x+fc.y*2.,4.)*4.+mod(fc.y,2.)*2.+mod(floor(fc.x*.5)+floor(fc.y*.5)*2.,4.)*.25)/16.;
          /* 1. recherche grossière de l'entrée dans la poussière (seulement vue d'au-dessus ;
             dans la couche, la marche fine part de la caméra avec des pas qui s'allongent) */
          float tE=above?-1.:tA, tPrev=tA;
          for(int i=0;i<26;i++){
            if(!above) break;
            float k=(float(i)+jit)/26., t=mix(tA,tB,k*k);
            vec3 p=o+d*t; float lp=length(p); vec3 m=smap((p/lp).xz*uR);
            cvMax=max(cvMax,m.x);
            if(m.x>.01&&lp-uR<m.y+1.2){ tE=tPrev; break; }
            tPrev=t;
          }
          /* 2. marche fine à partir de l'entrée : la surface visible et l'intérieur proche */
          if(tE>=0.){
            float fp=max(tE*uPix,.05), ds=above?clamp(fp*2.5,.35,2.2):.5, gr=above?.08:1.15;
            /* éclairs : calculés une fois, au point d'entrée (ils éclairent la masse depuis l'intérieur) */
            vec3 pe=o+d*tE; float flE=flash((pe/length(pe)).xz*uR);
            float t=tE+ds*jit;
            float nMax=uQ>.5?13.:26.;
            for(int i=0;i<26;i++){
              if(t>tB||float(i)>=nMax) break;
              vec3 p=o+d*t; float lp=length(p); vec2 s=(p/lp).xz*uR; float h=lp-uR;
              vec3 m=smap(s);
              if(m.x>.01&&h<m.y+1.2){
                float den=m.x*smoothstep(m.y+1.2,m.y-1.8,h);
                /* bords effilochés : un bruit en volume ronge le sommet (effacé quand il devient plus fin que le pixel) */
                float er=clamp(3./(max(t*uPix,.05)*6.+.001),0.,1.);
                den*=mix(1.,smoothstep(.0,.55,nz(s*.019+vec2(h*.034+uTime*.004,uTime*.0025)).g+(m.y-h)*.22-.25),er);
                den*=1.1*(above?1.:1.-smoothstep(150.,215.,t));
                if(den>.002){
                  vec3 p1=p+uL*2.2, p2=p+uL*7., p3=p+uL*20.;
                  float l1=length(p1), l2=length(p2), l3=length(p3);
                  vec3 m1=smap((p1/l1).xz*uR), m2=smap((p2/l2).xz*uR), m3=smap((p3/l3).xz*uR);
                  float d1=m1.x*smoothstep(m1.y+1.2,m1.y-1.8,l1-uR), d2=m2.x*smoothstep(m2.y+1.2,m2.y-1.8,l2-uR), d3=uQ>.5?d2:m3.x*smoothstep(m3.y+1.2,m3.y-1.8,l3-uR);
                  float Tl=exp(-(d1*2.2+d2*4.8+d3*13.)*1.1);
                  float amb=mix(.22,1.,smoothstep(m.y-12.,m.y,h));
                  vec3 alb=vec3(.64,.48,.32)*mix(1.,.8,smoothstep(70.,220.,m.z));
                  vec3 cs=alb*(SUN*Tl*.8+vec3(.12,.11,.12)*.45*amb+SCAT*.06*amb);
                  if(flE>.001) cs+=vec3(.86,.9,1.)*flE*.6*exp(-max(m.y-h,0.)/6.);
                  float a=1.-exp(-den*ds);
                  acc+=T*a*cs; T*=1.-a;
                  if(tHit<0.&&T<.6) tHit=t;
                  if(T<.02) break;
                }
              }
              t+=ds*(1.+float(i)*gr)*(uQ>.5?1.8:1.);
            }
          }
          if(T<.999){
            float tt=tHit>0.?tHit:tB; vec3 nn=normalize(o+d*tt);
            col=haze(acc,tt,dot(nn,uL))*(1.-T)/max(1.-T,.001)+T*col; vis*=T; stA=1.-T;
            if(tHit>0.) tSurf=min(tSurf,tHit);
          }
        }
      }
      /* bord de la tempête : selon le tramage, un pixel entre dans la poussière et son voisin non ; tous deux sont marqués,
         pour que la passe 2 fonde aussi ce pointillé */
      stA=max(stA,.4*smoothstep(.02,.25,cvMax));
      /* nuages de glace (au-dessus de la tempête), vus d'en dessous ou d'au-dessus */
      if(shell(o,d,HICE,t0,t1)){
        float tc=uH>HICE?t0:t1;
        if(tc>0.&&tc<tSurf){
          vec3 n=normalize(o+d*tc); vec2 s=n.xz*uR;
          float dn=ice(s)*(1.-smoothstep(.0,.3,smap(s).x));
          if(dn>0.){
            float ld=dot(n,uL);
            vec3 cl=vec3(.84,.88,.97)*SUN*(.22+.5*max(ld,0.))*.5;
            float a=dn*.3;
            col=mix(col,haze(cl,tc,ld),a); vis*=1.-a;
          }
        }
      }
      if(uDust>0.){
        float mu=dot(d,normalize(o)), od=dustOD(tSurf,mu);
        vec3 dc=vec3(.25,.14,.083)*SUN*(.30+.15*max(cosT,0.));
        col=col*exp(-od)+dc*(1.-exp(-od)); vis*=exp(-od*1.5);
        /* sous la couche de poussière, le Soleil est voilé : tout est plus sombre près du sol */
        col*=exp(-uDust*.9*exp(-max(uH,0.)/2.6));
      }
      /* alpha : ciel visible (.51 à 1) ou, pour le sol et la tempête, opacité de la poussière (.49 à 0) ;
         la passe 2 s'en sert pour les étoiles et pour fondre le tramage de la tempête */
      gl_FragColor=vec4(tone(col*uExp),vis>.004?.51+.49*vis:.49*(1.-stA));
    }`;

  /* passe 2 : l'image du monde agrandie, la Voie lactée (photo), les étoiles et le Soleil en pleine résolution */
  const FS_COMP = `precision highp float;
    varying vec2 vQ;
    uniform sampler2D uWorld, uMW;
    uniform mat3 uGal;
    uniform vec3 uFwd, uRight, uUp, uL;
    uniform float uTanX, uTanY, uPix, uStars, uMWk, uQ, uMag;
    uniform vec2 uTx;
    const float PI=3.14159265;
    ${NOISE}
    void main(){
      vec2 uv=vQ*.5+.5;
      vec4 w=texture2D(uWorld,uv);
      vec3 c=w.rgb;
      float vis=w.a>.5?(w.a-.51)/.49:0., st=w.a<.5?1.-w.a/.49:0.;
      /* tempête : le motif de Bayer 4 × 4 des volutes est fait pour être fondu ; agrandi plus d'une fois et demie,
         il se voit (rayures, blocs, bords en escalier). Un flou (9 lectures sur deux couronnes),
         d'autant plus large que l'image est agrandie, le fond, seulement sur la tempête : le sol et la planète
         gardent leur netteté. */
      float kb=smoothstep(0.,.35,st)*smoothstep(1.2,1.8,uMag);   /* même un voile léger de poussière est tramé */
      if(kb>.01){
        /* deux couronnes de lectures tournées (pas d'axe privilégié : ni rayures ni quadrillage) */
        float r=clamp(uMag*.55,1.2,2.8);
        vec3 bl=c*2.;
        for(int k=0;k<8;k++){
          float an=.3927+float(k)*.7854, rr=(k-k/2*2==0)?r:r*.55;
          bl+=texture2D(uWorld,uv+uTx*rr*vec2(cos(an),sin(an))).rgb;
        }
        c=mix(c,bl*.1,kb);
      }
      if(vis>.004){
        vec3 d=normalize(uFwd+vQ.x*uTanX*uRight+vQ.y*uTanY*uUp);
        vec3 gd=uGal*d;
        float gl=atan(gd.y,gd.x), gb=asin(clamp(gd.z,-1.,1.));
        vec3 add=pow(texture2D(uMW,vec2(.5-gl/(2.*PI),.5-gb/PI)).rgb,vec3(2.2))*uMWk*uStars;
        for(int k=0;k<2;k++){
          if(k==1&&uQ>.5) break;
          float sc=k==0?230.:440.;
          vec3 p=d*sc, cell=floor(p);
          float h=hs(cell+float(k)*17.);
          if(h>(k==0?.986:.988)){
            vec3 cp=cell+.5+(vec3(hs(cell+3.1),hs(cell+5.7),hs(cell+8.3))-.5)*.5;
            float px=length(normalize(cp)-d)/uPix;
            float m=pow(hs(cell+11.3),4.)*(k==0?6.:2.)+.18;
            vec3 tint=mix(vec3(1.,.84,.7),vec3(.78,.87,1.),hs(cell+2.2));
            add+=tint*m*exp(-px*px*1.3)*uStars;
          }
        }
        float s2=1.-dot(d,uL);
        add+=vec3(1.,.97,.92)*(1.-smoothstep(1.4e-5,3.6e-5,s2))*30.;
        c+=(1.-exp(-add))*vis;
      }
      gl_FragColor=vec4(c,1.);
    }`;

  const VS_MESH = `attribute vec3 aP, aN; attribute vec2 aT;
    uniform mat4 uM, uVP;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vN=(uM*vec4(aN,0.)).xyz; vL=aP; vLN=aN; vT=aT; gl_Position=uVP*w; }`;
  /* fwidth (anticrénelage des motifs) si l'extension est là ; sinon une largeur fixe */
  const DERIV = `#extension GL_OES_standard_derivatives : enable
    #ifdef GL_OES_standard_derivatives
    #define AA(x) fwidth(x)
    #else
    #define AA(x) vec2(.02)
    #endif
    `;
  const FS_MESH = `${DERIV}precision highp float;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    uniform vec3 uCol, uEmis, uL, uSun, uAmbUp, uAmbDn, uUpW;
    uniform float uKind, uSpec, uShin, uHeat, uExp, uTime, uFire;
    uniform sampler2D uHull;
    ${NOISE}
    /* lignes d'une grille, adoucies selon la taille du pixel */
    float grid(vec2 g, vec2 fw, float wdt){ vec2 f=abs(fract(g)-.5)*2.; vec2 e=fw*2.+1e-4; vec2 l=smoothstep(1.-wdt-e,1.-wdt+e,f); return max(l.x,l.y); }
    void main(){
      vec3 n=normalize(vN), v=normalize(-vW);
      if(dot(n,v)<0.) n=-n;
      vec3 col=uCol; float spec=uSpec, shin=uShin;
      if(uKind>.5&&uKind<1.5){            /* panneaux solaires : cellules bleu nuit, cadre doré */
        vec2 g=vT*vec2(4.,16.), fw=AA(g);
        float line=grid(g,fw,.08);
        float edge=grid(vT,AA(vT),.03);
        col=mix(vec3(.014,.022,.06),vec3(.04,.045,.06),line*(1.-clamp(max(fw.x,fw.y)*3.,0.,1.)));
        col*=.85+.3*vn(vec3(floor(g),2.));
        col=mix(col,vec3(.36,.25,.10),edge);
        spec=1.4; shin=60.;
      } else if(uKind>1.5&&uKind<2.5){     /* couverture isolante blanche, nervurée */
        float r=fract(vT.y*.45);
        col*=.80+.20*smoothstep(.03,.10,r)*smoothstep(.03,.10,1.-r);
        col*=.90+.18*vn(vec3(vT*vec2(6.,2.),1.));
      } else if(uKind>2.5&&uKind<3.5){     /* poutre en treillis */
        vec2 g=vT/3., fw=AA(g);
        float fr=grid(g,fw,.16);
        vec2 f=fract(g); float dg=1.-smoothstep(.06-fw.x,.13+fw.x,abs(f.x-f.y));
        float bar=max(fr,dg);
        col=mix(col*vec3(.16,.15,.14),col*.92,bar); spec*=.3+.7*bar;
      } else if(uKind>3.5&&uKind<4.5){     /* feuille dorée froissée */
        float w=vn(vec3(vT*9.,3.))*.6+vn(vec3(vT*31.,5.))*.4;
        col=vec3(.70,.42,.10)*(.45+.95*w); spec=1.6; shin=22.;
      } else if(uKind>7.5&&uKind<8.5){     /* navette : peinture dessinée une fois dans une toile (panneaux, nom, suie) */
        vec4 t=texture2D(uHull,vT);
        col=pow(t.rgb,vec3(2.2))*1.1; spec=.25+.9*t.a; shin=mix(40.,90.,t.a);
      } else if(uKind>8.5&&uKind<9.5){     /* tuyère : métal bleui et doré par la chaleur */
        float k=clamp((-14.6-vL.y)/4.,0.,1.);
        col=mix(vec3(.32,.20,.10),vec3(.10,.11,.14),smoothstep(.05,.45,k));
        col=mix(col,vec3(.06,.06,.065),smoothstep(.6,1.,k));
        col*=.85+.3*vn(vec3(atan(vL.z,vL.x)*8.,vL.y*3.,1.));
        spec=1.3; shin=30.;
      } else if(uKind>6.5&&uKind<7.5){     /* navette : tuiles noires sur le ventre, lignes de panneaux */
        float belly=(1.-smoothstep(-.55,-.15,normalize(vLN).x))*step(vL.y,15.);
        col=mix(col,vec3(.03,.03,.035),belly);
        float pl=fract(vL.y/3.6), fy=AA(vec2(vL.y/3.6)).x;
        col*=1.-smoothstep(.965-fy,.975+fy,pl)*.22;
        spec=mix(spec,.25,belly);
      }
      float nd=dot(n,uL);
      vec3 amb=mix(uAmbDn,uAmbUp,dot(n,uUpW)*.5+.5);
      vec3 h=normalize(uL+v);
      float s=pow(max(dot(n,h),0.),shin)*spec*smoothstep(0.,.1,nd);
      float fr=pow(1.-max(dot(n,v),0.),5.);
      vec3 c=col*(max(nd,0.)*uSun+amb)+uSun*s*.5+fr*amb*.8;
      /* échauffement : le nez rougit puis blanchit, la chaleur gagne la coque vers l'arrière */
      if(uHeat>0.){
        float k=smoothstep(13.,23.,vL.y), fl=.8+.4*vn(vec3(vL*1.4+vec3(0.,uTime*9.,0.)));
        vec3 hc=mix(vec3(.9,.18,.04),vec3(1.,.75,.38),k*k);
        c+=hc*uHeat*k*k*fl*2.2;
      }
      /* intérieur de la tuyère porté au rouge pendant la poussée */
      if(uFire>0.&&uKind>8.5&&uKind<9.5) c+=vec3(1.,.45,.15)*uFire*smoothstep(-17.5,-14.6,vL.y)*1.4;
      c+=uEmis;
      gl_FragColor=vec4(tone(c*uExp),1.);
    }`;
  /* panache du moteur : un tube dont le profil s'évase avec l'altitude (vide = grande cloche translucide) */
  const VS_PLUME = `attribute vec3 aP;
    uniform mat4 uM, uVP; uniform float uR0, uR1, uShape;
    varying float vT; varying vec3 vN, vW;
    void main(){
      float t=-aP.y, r=mix(uR0,uR1,pow(t,uShape));
      float dr=(uR1-uR0)*uShape*pow(max(t,.02),uShape-1.);
      vec4 w=uM*vec4(aP.x*r,aP.y,aP.z*r,1.);
      vW=w.xyz; vT=t; vN=(uM*vec4(aP.x,dr*.02,aP.z,0.)).xyz;
      gl_Position=uVP*w;
    }`;
  const FS_PLUME = `precision highp float;
    varying float vT; varying vec3 vN, vW;
    uniform float uAlpha, uTime, uVac, uDia, uCore;
    uniform vec3 uAx;
    void main(){
      vec3 n=normalize(vN), v=normalize(-vW);
      float fz=abs(dot(n,v)), t=vT;
      float fl=.88+.12*sin(uTime*61.+t*31.)+.06*sin(uTime*37.-t*13.);
      float a=pow(fz,1.7)*pow(1.-t,1.2+1.3*uVac)*uAlpha*fl*(1.-smoothstep(.45,.95,t)*uVac);
      /* disques de Mach : des nœuds brillants régulièrement espacés dans le jet, en air dense */
      float dia=0.;
      for(int k=1;k<=5;k++){ float tk=.07*float(k)+.01*float(k*k); dia+=exp(-pow((t-tk)/.016,2.))*(1.-.16*float(k)); }
      a+=dia*uDia*pow(fz,2.5)*(1.-abs(dot(uAx,v)));
      a*=1.+2.5*exp(-t*12.)*uCore;
      vec3 c=mix(vec3(1.,.97,.9),vec3(1.,.56,.22),smoothstep(.02,.55,t)*(1.-uCore*.6));
      c=mix(c,vec3(.62,.72,1.),uVac*smoothstep(.0,.5,t)*.75);
      gl_FragColor=vec4(c*a,1.);
    }`;
  /* effets de vitesse autour de la navette : cône de vapeur, gaine de plasma, onde de choc */
  const FS_FX = `precision highp float;
    varying vec3 vN, vW, vL, vLN; varying vec2 vT;
    uniform float uMode, uAlpha, uTime; uniform vec3 uLight, uSunD; uniform vec2 uSeg;
    ${NOISE}
    void main(){
      vec3 n=normalize(vN), v=normalize(-vW); float fz=abs(dot(n,v));
      float ang=atan(vL.z,vL.x);
      if(uMode<.5){
        /* collerette de condensation au passage du mur du son (comme sur les photos de lancement) :
           l'air se détend derrière l'épaulement et sa vapeur condense ; l'onde de choc, en arrière,
           la fait disparaître d'un coup. Bord avant doux collé à la coque, nuage dense et cotonneux,
           bord arrière net qui vibre. uSeg : début de la collerette et position de l'onde de choc (repère de la navette). */
        float u=clamp((uSeg.x-vL.y)/(uSeg.x-uSeg.y),0.,1.);
        float shock=uSeg.y+.35*sin(uTime*95.+ang*2.)+.22*sin(uTime*61.+ang*5.)+.3*(vn(vec3(ang*4.,uTime*9.,2.))-.5);
        float cut=smoothstep(shock-.18,shock+.18,vL.y);
        float cot=vn(vec3(ang*3.,vL.y*.8+uTime*5.,1.))*.6+vn(vec3(ang*9.,vL.y*2.4+uTime*12.,3.))*.4;
        float dens=smoothstep(0.,.5,u)*cut*(.4+.6*u)*smoothstep(.22,.62,cot+.25*u);
        float a=clamp(uAlpha*dens*smoothstep(.0,.35,fz)*1.7,0.,.92);
        vec3 nn=dot(n,v)<0.?-n:n;
        float lit=.92+.3*max(0.,dot(nn,uSunD))+.25*pow(max(0.,dot(-v,uSunD)),6.);
        gl_FragColor=vec4(uLight*lit*a,a);
      } else if(uMode<1.5){
        /* gaine de plasma autour du nez : bords lumineux, filets qui filent vers l'arrière */
        float k=smoothstep(12.5,23.5,vL.y);
        float st=vn(vec3(ang*7.,vL.y*1.2+uTime*60.,2.))*.6+vn(vec3(ang*19.,vL.y*3.+uTime*90.,5.))*.4;
        float a=uAlpha*pow(1.-fz,1.4)*(.25+.9*k)*(.45+.9*st);
        gl_FragColor=vec4(mix(vec3(1.,.32,.07),vec3(1.,.82,.55),k)*a,1.);
      } else {
        /* onde de choc devant le nez : un arc incandescent */
        float t=clamp((25.2-vL.y)/13.,0.,1.);
        float a=uAlpha*pow(1.-fz,2.2)*(1.-smoothstep(.15,1.,t))*(.8+.2*sin(uTime*47.+ang*3.));
        gl_FragColor=vec4(vec3(1.,.6,.28)*a,1.);
      }
    }`;
  /* fumée et lueurs : panneaux toujours face à la caméra */
  const VS_PART = `attribute vec3 aP; attribute vec2 aT; attribute vec4 aC; attribute float aS;
    uniform mat4 uVP; varying vec2 vT; varying vec4 vC; varying float vS;
    void main(){ vT=aT; vC=aC; vS=aS; gl_Position=uVP*vec4(aP,1.); }`;
  const FS_PART = `precision mediump float;
    varying vec2 vT; varying vec4 vC; varying float vS;
    uniform float uPuff;
    uniform sampler2D uNoise;
    void main(){
      vec2 q=vT*2.-1.; float r=length(q);
      float a;
      if(uPuff>.5){ float n=texture2D(uNoise,vT*.2+vS*13.7).g*.65+texture2D(uNoise,vT*.44+vS*5.3).b*.35; a=1.-smoothstep(.15,1.,r+(n-.5)*.9); }
      else { a=exp(-r*r*5.)+exp(-r*18.)*.6; a*=step(r,1.); }
      gl_FragColor=vec4(vC.rgb*a*vC.a,a*vC.a);
    }`;

  /* ---------- compilation (en parallèle si le navigateur le permet) ---------- */
  function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(vs, fs) {
    const p = gl.createProgram(), a = shader(gl.VERTEX_SHADER, vs), b = shader(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    const u = {}, at = {};
    return { p, vs: a, fs: b, u: (name) => (name in u ? u[name] : (u[name] = gl.getUniformLocation(p, name))), a: (name) => (name in at ? at[name] : (at[name] = gl.getAttribLocation(p, name))) };
  }
  function checkProgram(pr) {
    if (gl.getProgramParameter(pr.p, gl.LINK_STATUS)) return;
    const log = gl.getShaderInfoLog(pr.fs) || gl.getShaderInfoLog(pr.vs) || gl.getProgramInfoLog(pr.p);
    throw new Error(log);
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

  /* surface de révolution autour de y : prof = [[rayon, y], ...] ; u = tour (0 à 1), v donné par vOf(y) */
  function lathe(g, T, prof, seg, vOf) {
    const base = g.v.length / 8, m = prof.length;
    for (let j = 0; j < m; j++) {
      const a0 = prof[Math.max(0, j - 1)], a1 = prof[Math.min(m - 1, j + 1)];
      const dr = a1[0] - a0[0], dy = a1[1] - a0[1], L = Math.hypot(dr, dy) || 1, nr = dy / L, ny = -dr / L;
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
        vert(g, T, [c * prof[j][0], prof[j][1], s2 * prof[j][0]], [c * nr, ny, s2 * nr], k / seg, vOf ? vOf(prof[j][1]) : prof[j][1]);
      }
    }
    for (let j = 0; j < m - 1; j++) for (let k = 0; k < seg; k++) { const a = base + j * (seg + 1) + k, b = a + seg + 1; g.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /* plaque plane épaisse (aileron) : contour dans le plan (x, y), épaisseur selon z */
  function plate(g, T, poly, th) {
    const n = poly.length, h = th / 2;
    for (const sz of [1, -1]) {
      const b = g.v.length / 8;
      poly.forEach(([x, y]) => vert(g, T, [x, y, sz * h], [0, 0, sz], x, y));
      for (let k = 1; k < n - 1; k++) g.i.push(b, b + k, b + k + 1);
    }
    for (let k = 0; k < n; k++) {
      const p = poly[k], q = poly[(k + 1) % n], d = norm([q[1] - p[1], -(q[0] - p[0]), 0]), b = g.v.length / 8;
      vert(g, T, [p[0], p[1], h], d, 0, 0); vert(g, T, [q[0], q[1], h], d, 1, 0); vert(g, T, [q[0], q[1], -h], d, 1, 1); vert(g, T, [p[0], p[1], -h], d, 0, 1);
      g.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  /* peinture de la navette, dessinée une fois : u = tour de la coque, v = hauteur (nez en haut de la toile).
     Mêmes couleurs que la fusée du gros plan 2D : coque blanc cassé, bande rouille, ailerons gris foncé. */
  const HULL_Y0 = -14.2, HULL_Y1 = 23.2;
  const hullV = (y) => (HULL_Y1 - y) / (HULL_Y1 - HULL_Y0);
  function makeHull() {
    const Wt = 1024, Ht = 2048, cv2 = document.createElement('canvas'); cv2.width = Wt; cv2.height = Ht;
    const g = cv2.getContext('2d'), Y = (y) => hullV(y) * Ht;
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    g.fillStyle = '#ebe5dc'; g.fillRect(0, 0, Wt, Ht);
    /* panneaux : 8 colonnes, rangées de 2,4 m, teinte très légèrement différente d'un panneau à l'autre */
    for (let y = -14.2; y < 14; y += 2.4) for (let c = 0; c < 8; c++) {
      const v = Math.round((rnd() - 0.5) * 10); g.fillStyle = 'rgba(' + (v > 0 ? '255,255,255,' : '60,50,40,') + Math.abs(v) / 100 + ')';
      g.fillRect(c * Wt / 8, Y(Math.min(y + 2.4, 14)), Wt / 8, Y(y) - Y(Math.min(y + 2.4, 14)));
    }
    /* nez : légère teinte grise, pointe ablative sombre */
    let gr = g.createLinearGradient(0, Y(23.2), 0, Y(14)); gr.addColorStop(0, '#3e3833'); gr.addColorStop(0.12, '#5a524b'); gr.addColorStop(0.2, '#d9d3ca'); gr.addColorStop(1, 'rgba(235,229,220,0)');
    g.fillStyle = gr; g.fillRect(0, Y(23.2), Wt, Y(14) - Y(23.2));
    /* joints et rivets */
    g.fillStyle = 'rgba(70,60,52,.38)';
    for (let y = -14.2 + 2.4; y < 14; y += 2.4) g.fillRect(0, Y(y) - 1, Wt, 2);
    for (let c = 0; c < 8; c++) g.fillRect(c * Wt / 8 - 1, Y(14), 2, Y(-14.2) - Y(14));
    g.fillStyle = 'rgba(70,60,52,.22)';
    for (let y = -14.2 + 2.4; y < 14; y += 2.4) for (let x = 6; x < Wt; x += 14) g.fillRect(x, Y(y) - 5, 2, 2);
    /* bande rouille (comme la 2D), bague sombre */
    gr = g.createLinearGradient(0, Y(7.4), 0, Y(6)); gr.addColorStop(0, '#b65a32'); gr.addColorStop(1, '#9c4a28');
    g.fillStyle = gr; g.fillRect(0, Y(7.4), Wt, Y(6) - Y(7.4));
    g.fillStyle = '#3a3430'; g.fillRect(0, Y(12.1), Wt, Y(11.5) - Y(12.1));
    /* nom écrit le long de la coque, côté caméra, et drapeau */
    const uName = 0.27 * Wt;
    g.save(); g.translate(uName, Y(-8.6)); g.rotate(-Math.PI / 2); g.scale(1, -1);   /* u tourne dans l'autre sens que la toile */
    g.fillStyle = '#2c2724'; g.font = 'bold 92px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('DU CHÂTELET', 0, 0);
    g.restore();
    const fy = Y(10.4), fh = Y(8.9) - Y(10.4);
    [['#c8303a', 0], ['#f4f2ee', 1], ['#22408f', 2]].forEach(([c, k]) => { g.fillStyle = c; g.fillRect(uName - 45 + k * 30, fy, 30, fh); });
    g.strokeStyle = 'rgba(40,35,30,.4)'; g.lineWidth = 2; g.strokeRect(uName - 45, fy, 90, fh);
    /* hublots du poste de pilotage (le canal alpha porte la brillance) */
    g.fillStyle = '#141619';
    for (const du of [-0.045, 0, 0.045]) { g.beginPath(); if (g.roundRect) g.roundRect(uName + du * Wt - 18, Y(16.2), 36, Y(15.2) - Y(16.2), 9); else g.rect(uName + du * Wt - 18, Y(16.2), 36, Y(15.2) - Y(16.2)); g.fill(); }
    /* suie et coulures au pied, salissures le long des joints */
    gr = g.createLinearGradient(0, Y(-6), 0, Y(-14.2)); gr.addColorStop(0, 'rgba(50,40,34,0)'); gr.addColorStop(0.6, 'rgba(50,40,34,.35)'); gr.addColorStop(1, 'rgba(35,28,24,.75)');
    g.fillStyle = gr; g.fillRect(0, Y(-6), Wt, Y(-14.2) - Y(-6));
    for (let k = 0; k < 90; k++) {
      const x = rnd() * Wt, len = (2 + rnd() * 7) * 55, w = 2 + rnd() * 6;
      const sg = g.createLinearGradient(0, Y(-14.2), 0, Y(-14.2) - len); sg.addColorStop(0, 'rgba(40,32,26,' + (0.2 + 0.25 * rnd()) + ')'); sg.addColorStop(1, 'rgba(40,32,26,0)');
      g.fillStyle = sg; g.fillRect(x, Y(-14.2) - len, w, len);
    }
    /* brillance : peinture satinée, hublots très brillants, suie mate */
    const img = g.getImageData(0, 0, Wt, Ht), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3, glass = d[i] < 30 && d[i + 2] < 35 && d[i + 2] >= d[i];
      d[i + 3] = glass ? 255 : Math.round(Math.max(0, Math.min(1, (l - 90) / 150)) * 110);
    }
    g.putImageData(img, 0, 0);
    return cv2;
  }
  /* la navette Du Châtelet : axe y, centre du corps à l'origine, pointe du nez à y = 23 m */
  function buildShip() {
    const hull = Geo(), dark = Geo(), bell = Geo(), fins = Geo(), grey = Geo();
    /* coque et nez en ogive, d'un seul tenant : jupe légèrement évasée en bas */
    const prof = [[2.3, -14.2], [2.27, -13.6], [2.2, -12.6]];
    for (let y = -12.6 + 1.2; y < 14; y += 1.2) prof.push([2.2, y]);
    prof.push([2.2, 14]);
    for (let k = 1; k <= 16; k++) { const f = k / 16; prof.push([Math.max(0.42, 2.2 * Math.pow(1 - Math.pow(f, 1.9), 0.6)), 14 + 9 * f]); }
    lathe(hull, ID, prof, 48, hullV);
    /* adaptateur d'amarrage à la pointe */
    lathe(grey, ID, [[0.46, 22.9], [0.5, 23.05], [0.5, 23.45], [0.32, 23.55], [0.01, 23.56]], 20);
    /* arrière : cône de poussée sombre, tuyère en cloche */
    lathe(dark, ID, [[2.3, -14.2], [1.7, -14.45], [1.0, -14.6], [0.01, -14.62]], 32);
    const bp = []; for (let k = 0; k <= 12; k++) { const t = k / 12; bp.push([0.62 + 1.38 * (1 - Math.pow(1 - t, 2.2)), -14.6 - 4.1 * t]); }
    lathe(bell, ID, bp, 36);
    /* quatre ailerons en flèche, gris foncé comme en 2D */
    const fin = [[2.15, -14.0], [2.15, -7.2], [4.9, -11.4], [4.9, -14.9]];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; plate(fins, rotY(a), fin, 0.3); }
    /* goulotte de câbles le long de la coque, propulseurs d'attitude, anneau de la bande */
    box(grey, rotY(Math.PI, [-2.28, -1, 0]), 0.22, 24, 0.5, false);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; box(dark, rotY(a, [Math.cos(a) * 2.25, 18.6, -Math.sin(a) * 2.25]), 0.45, 0.8, 0.8, false); }
    MESH.ship = { hull: upload(hull), dark: upload(dark), bell: upload(bell), fins: upload(fins), grey: upload(grey) };
    /* effets de vitesse : cône de vapeur, gaine de plasma et onde de choc devant le nez */
    /* collerettes de condensation : derrière l'épaulement du nez, et devant les ailerons ; elles s'évasent un peu */
    const collar = (y0, y1, r0, r1) => { const g = Geo(), pr = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pr.push([r0 + (r1 - r0) * Math.pow(t, 0.7), y0 - (y0 - y1) * t]); } lathe(g, ID, pr, 44); return g; };
    const vap = collar(14.2, 1.5, 2.34, 3.5), vapB = collar(-4.8, -11.2, 2.32, 3.2);
    const sh = Geo(), spf = [[2.5, 12.5]]; for (let k = 1; k <= 14; k++) { const f = k / 14; spf.push([Math.max(0.05, 2.5 * Math.pow(1 - Math.pow(f, 1.9), 0.6) + 0.25), 14 + 9.8 * f]); }
    lathe(sh, ID, spf, 36);
    const bw = Geo(), bwp = []; for (let k = 0; k <= 14; k++) { const t = k / 14, y = 25.2 - 13 * t * t; bwp.push([Math.sqrt(Math.max(0, (25.2 - y) * 3.4)) + 0.02, y]); }
    lathe(bw, ID, bwp, 40);
    MESH.fx2 = { vapor: upload(vap), vaporB: upload(vapB), sheath: upload(sh), bow: upload(bw) };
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

  /* panache : un tube de rayon 1, de y = 0 à y = −1, en anneaux (le profil est donné par le vertex shader) */
  function buildFx() {
    const v = [], idx = [], seg = 28, rings = 24;
    for (let j = 0; j <= rings; j++) for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; v.push(Math.cos(a), -j / rings, Math.sin(a), 0, 0, 0, 0, 0); }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const a = j * (seg + 1) + k, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    MESH.plume = upload({ v, i: idx });
  }

  /* ---------- textures ---------- */
  /* bruit de valeur périodique (256 × 256), quatre canaux à des fréquences différentes */
  const NOISE_CH = [[8, 5, 11], [16, 4, 23], [32, 3, 37], [4, 5, 51]];
  function makeNoise(N, only, d) {
    d = d || new Uint8Array(N * N * 4); const tmp = new Float32Array(N * N);
    const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vnoise = (x, y, per, s) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const m = (a) => ((a % per) + per) % per, x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
      const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), e = hash(x1, y1, s);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy;
    };
    NOISE_CH.forEach(([cells, oct, seed], ch) => {
      if (only != null && ch !== only) return;
      let lo = 1e9, hi = -1e9;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let s = 0, amp = 0.5, f = cells;
        for (let o = 0; o < oct; o++) { s += amp * vnoise(x / N * f, y / N * f, f, seed + o); amp *= 0.5; f *= 2; }
        tmp[y * N + x] = s; if (s < lo) lo = s; if (s > hi) hi = s;
      }
      for (let i = 0; i < N * N; i++) d[i * 4 + ch] = Math.round((tmp[i] - lo) / (hi - lo) * 255);
    });
    return d;
  }
  /* dômes arrondis (un par cellule, périodiques) : les volutes en chou-fleur du sommet de la tempête */
  function makeDomes(N, only, d) {
    d = d || new Uint8Array(N * N * 4);
    const hash = (x, y, s) => { let h = (x * 1597334677 + y * 3812015801 + s * 958282133) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    [[12, 3], [24, 5], [6, 7]].forEach(([cells, seed], ch) => {
      if (only != null && ch !== only) return;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * cells, fy = y / N * cells, cx = Math.floor(fx), cy = Math.floor(fy);
        let v = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const gx = ((cx + i) % cells + cells) % cells, gy = ((cy + j) % cells + cells) % cells;
          const px = cx + i + 0.15 + 0.7 * hash(gx, gy, seed), py = cy + j + 0.15 + 0.7 * hash(gx, gy, seed + 1), r = 0.6 + 0.5 * hash(gx, gy, seed + 2);
          const q = 1 - ((fx - px) * (fx - px) + (fy - py) * (fy - py)) / (r * r);
          if (q > 0) v = Math.max(v, Math.sin(q * Math.PI / 2) * (0.75 + 0.25 * hash(gx, gy, seed + 3)));
        }
        d[(y * N + x) * 4 + ch] = Math.round(v * 255);
      }
    });
    if (only == null || only === 2) for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
    return d;
  }
  /* lecture du bruit côté JavaScript (bilinéaire, périodique), pour placer le front de la tempête */
  function noiseAt(ch, u, v) {
    const N = 256, x = u * N - 0.5, y = v * N - 0.5, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const g = (i, j) => noiseData[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4 + ch] / 255;
    return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy;
  }
  /* bord de la tempête, comme dans le shader : distance signée (km) au front, positive à l'intérieur */
  function stormEdge(x, z) {
    const q = [x - STORM_C[0], z - STORM_C[1]], r = Math.hypot(q[0], q[1]), a = 1.7 * Math.exp(-r / 240), c = Math.cos(a), s = Math.sin(a);
    const w = [c * q[0] - s * q[1], s * q[0] + c * q[1]];
    const e = (noiseAt(3, w[0] / 1100 + 0.31, w[1] / 1100 + 0.17) - 0.5) * 240 + (noiseAt(0, w[0] / 190 + 0.6, w[1] / 190 + 0.2) - 0.5) * 45
      + (noiseAt(1, w[0] / 38 + 0.2, w[1] / 38 + 0.7) - 0.5) * 22 + (noiseAt(2, w[0] / 11 + 0.5, w[1] / 11 + 0.1) - 0.5) * 6;
    return stormR + e - r;
  }
  /* rayon de la tempête choisi pour que son front passe à 8 km à l'ouest de la base */
  function pinStorm() { stormR = 0; stormR = -stormEdge(-8, 0); }
  function texture(src, opt) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, opt.n, opt.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const wrap = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (opt.mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (ext.aniso) gl.texParameterf(gl.TEXTURE_2D, ext.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }
  function solid(rgb) { return texture(new Uint8Array([rgb[0], rgb[1], rgb[2], 255]), { n: 1 }); }
  /* les photos se chargent dès que scene.js le demande ; une couleur unie les remplace en attendant */
  function preload() {
    for (const k in IMG) if (!imgs[k]) {
      const im = new Image(); im.decoding = 'async';
      /* animations réduites : l'image finale n'est dessinée qu'une fois, on la redessine quand la photo arrive */
      im.onload = () => { try { if (gl && typeof Scene !== 'undefined' && Scene.reduce) Scene.redraw(); } catch (e) { /* */ } };
      im.src = IMG[k]; imgs[k] = im;
    }
  }
  function photo(k, opt) {
    const im = imgs[k];
    if (!TEX[k + 'Real'] && im && im.complete && im.naturalWidth) {
      try {
        let src = im;
        const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        if (im.naturalWidth > max) { const c = document.createElement('canvas'); c.width = max; c.height = max / 2; c.getContext('2d').drawImage(im, 0, 0, max, max / 2); src = c; }
        TEX[k] = texture(src, opt); TEX[k + 'Real'] = true;
      } catch (e) { TEX[k + 'Real'] = true; }
      return true;
    }
    return false;
  }

  /* ---------- préparation : une étape à la fois, en arrière-plan pendant la partie ----------
     Chaque étape prend quelques dizaines de millisecondes au plus. scene.js les lance quand le navigateur
     est libre (requestIdleCallback), longtemps avant le décollage ; s'il en reste au moment du décollage,
     elles se font pendant le gros plan 2D. */
  let stage = 0, domeData = null, costPx = 0, idleOn = false;
  const STEPS = [
    () => {
      cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
      gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL indisponible');
      /* contexte perdu (veille, pilote) : tout sera refait au prochain besoin */
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lostContext(); });
      ext.deriv = gl.getExtension('OES_standard_derivatives');
      ext.aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      ext.par = gl.getExtension('KHR_parallel_shader_compile');
      P.world = program(VS_QUAD, FS_WORLD); P.comp = program(VS_QUAD, FS_COMP); P.mesh = program(VS_MESH, FS_MESH);
      P.plume = program(VS_PLUME, FS_PLUME); P.part = program(VS_PART, FS_PART); P.fx = program(VS_MESH, FS_FX); P.smap = program(VS_QUAD, FS_SMAP);
    },
    () => {
      if (ext.par && Object.values(P).some((pr) => !gl.getProgramParameter(pr.p, ext.par.COMPLETION_STATUS_KHR))) return false;
      Object.values(P).forEach(checkProgram);
    },
    () => {
      quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      partBuf = gl.createBuffer();
      buildShip(); buildStation(); buildFx();
    },
    () => { TEX.hull = texture(makeHull(), { mip: true }); },
    () => { if (!noiseData) noiseData = makeNoise(256, 0); },
    () => { if (!noiseData.ready) makeNoise(256, 1, noiseData); },
    () => { if (!noiseData.ready) makeNoise(256, 2, noiseData); },
    () => { if (!noiseData.ready) { makeNoise(256, 3, noiseData); noiseData.ready = true; } pinStorm(); },
    () => { if (!domeData) domeData = makeDomes(256, 0); },
    () => { if (!domeData.ready) makeDomes(256, 1, domeData); },
    () => { if (!domeData.ready) { makeDomes(256, 2, domeData); domeData.ready = true; } },
    () => {
      TEX.noise = texture(noiseData, { n: 256, repeat: true, mip: true });
      TEX.domes = texture(domeData, { n: 256, repeat: true, mip: true });
      TEX.map = solid([196, 98, 60]); TEX.reg = solid([196, 98, 60]); TEX.mw = solid([0, 0, 0]);
      preload();
    },
    () => { photo('map', { repeat: true, mip: true }); },
    () => { photo('reg', { mip: true }); },
    () => { photo('mw', { repeat: true }); },
    () => { warm(); },
    () => { calibrate(); }
  ];
  function lostContext() {
    gl = null; cv = null; stage = 0; P = {}; MESH = {}; TEX = {}; fbo = null; fboTex = null; fboW = 0; fboH = 0; quadBuf = null; partBuf = null; smapFbo = null; smapTex = null; smapT = -1;
  }
  function step(sync) {
    if (gl === null && stage > 0) return false;
    try {
      while (stage < STEPS.length) {
        const r = STEPS[stage](sync);
        if (r === false) { if (!sync) return false; Object.values(P).forEach(checkProgram); }
        stage++;
        if (!sync) return stage >= STEPS.length;
      }
      return true;
    } catch (e) {
      try { console.warn('Espace 3D désactivé :', e.message); } catch (e2) { /* */ }
      failed = true; gl = null; stage = STEPS.length; return false;
    }
  }
  function ready() { if (failed) return false; if (stage < STEPS.length) step(true); if (!failed && gl) { photo('map', { repeat: true, mip: true }); photo('reg', { mip: true }); photo('mw', { repeat: true }); } return !failed && !!gl; }
  /* préparation en arrière-plan : une étape quand le navigateur est libre, sans gêner le jeu */
  function prepareIdle() {
    if (idleOn || failed) return;
    idleOn = true;
    const ric = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 200);
    const tick = () => {
      if (failed || stage >= STEPS.length) { idleOn = false; return; }
      step(false);
      setTimeout(() => ric(tick), 120);
    };
    ric(tick);
  }
  /* une image minuscule de chaque acte : force le pilote à finir de préparer shaders et textures */
  function warm() {
    const keep = [parts, lastTm, docked, flashT, lastNoz, seeded];
    render(6, 32, 18, { T: 1.6, A: 5, O: 19, D: 28, dpr: 1, warm: true });
    render(24, 32, 18, { T: 1.6, A: 5, O: 19, D: 28, dpr: 1, warm: true });
    [parts, lastTm, docked, flashT, lastNoz, seeded] = keep;
    gl.finish();
  }
  /* mesure de la vitesse de la carte graphique sur l'image la plus coûteuse (au-dessus de la tempête),
     pour choisir d'emblée la bonne résolution du monde au décollage */
  function calibrate() {
    /* on mesure les deux plans les plus coûteux (au pied de la tempête au départ, au-dessus d'elle ensuite) et on garde le pire */
    const W0 = 320, H0 = 180;
    cv.width = W0; cv.height = H0;
    const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let worst = 0;
    for (const t2 of [0.3, 9]) {
      const c = camAct2(t2);
      setCamera(c.pos, c.look, c.up, c.fov, W0, H0); cam.exp = 0.95; cam.dust = 1;
      /* lire un pixel oblige la carte graphique à finir l'image : la durée mesurée est réelle */
      drawWorld(1, W0, H0, 1, 12); sync();
      const t0 = performance.now(); drawWorld(1, W0, H0, 1, 12.2); sync();
      worst = Math.max(worst, performance.now() - t0);
    }
    costPx = worst / (W0 * H0);
    if (!(costPx > 2e-6)) costPx = 0;   /* mesure invraisemblable : on garde la valeur prudente par défaut */
  }

  /* ---------- rendu ---------- */
  let cam = null, fbo = null, fboTex = null, fboW = 0, fboH = 0;
  function setCamera(pos, look, up, fovY, W, H) {
    const fw = norm(sub(look, pos)), V = viewRot(fw, up), asp = W / H;
    cam = { pos, fw, right: V.x, up: V.y, fovY, asp, V: V.m, W, H, tanY: Math.tan(fovY / 2) };
  }
  function vp(n, f) { return mmul(persp(cam.fovY, cam.asp, n, f), cam.V); }
  function rel(p) { return sub(p, cam.pos); }
  function target(w, h) {
    if (fbo && fboW === w && fboH === h) return;
    if (!fbo) { fbo = gl.createFramebuffer(); fboTex = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); fboW = w; fboH = h;
  }
  /* carte de la tempête : 512 × 512 texels sur 1 520 km de côté, recalculée à chaque image (elle bouillonne) */
  const SMAP_R = 760, SMAP_N = 512;
  let smapFbo = null, smapTex = null, smapT = -1;
  function drawStormMap(time) {
    /* la tempête évolue lentement : la carte n'est refaite que tous les dixièmes de seconde */
    if (smapFbo && Math.abs(time - smapT) < 0.1) return;
    smapT = time;
    if (!smapFbo) {
      smapFbo = gl.createFramebuffer(); smapTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, smapTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SMAP_N, SMAP_N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, smapFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, smapTex, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, smapFbo); gl.viewport(0, 0, SMAP_N, SMAP_N);
    const pr = P.smap; gl.useProgram(pr.p);
    gl.uniform2f(pr.u('uSMapC'), STORM_C[0], STORM_C[1]); gl.uniform1f(pr.u('uSMapR'), SMAP_R);
    gl.uniform1f(pr.u('uTime'), time); gl.uniform1f(pr.u('uStormR'), stormR);
    bindTex(0, TEX.noise, pr, 'uNoise'); bindTex(1, TEX.domes, pr, 'uDome');
    quad(pr);
  }
  function bindTex(unit, t, pr, name) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u(name), unit); }
  function quad(pr) { gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); const a = pr.a('aQ'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); off(); }
  function camUniforms(pr) {
    gl.uniform3fv(pr.u('uFwd'), cam.fw); gl.uniform3fv(pr.u('uRight'), cam.right); gl.uniform3fv(pr.u('uUp'), cam.up);
    gl.uniform1f(pr.u('uTanX'), cam.tanY * cam.asp); gl.uniform1f(pr.u('uTanY'), cam.tanY); gl.uniform3fv(pr.u('uL'), SUN_DIR);
  }
  /* passes 1 et 2 : le monde en basse résolution, puis le ciel étoilé en pleine résolution */
  function drawWorld(stars, w, h, ws, time) {
    const ww = Math.max(48, Math.round(w * ws / 16) * 16), wh = Math.max(32, Math.round(ww * h / w));
    drawStormMap(time);
    target(ww, wh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ww, wh);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    let pr = P.world; gl.useProgram(pr.p); camUniforms(pr);
    const C = rel([0, -R, 0]), hh = len(sub(cam.pos, [0, -R, 0])) - R, ls = norm([SUN_DIR[0], 0, SUN_DIR[2]]);
    gl.uniform3fv(pr.u('uC'), C); gl.uniform2f(pr.u('uLs'), ls[0], ls[2]);
    gl.uniform1f(pr.u('uR'), R); gl.uniform1f(pr.u('uH'), hh); gl.uniform1f(pr.u('uPix'), 2 * cam.tanY / wh);
    gl.uniform1f(pr.u('uExp'), cam.exp); gl.uniform1f(pr.u('uTime'), time); gl.uniform1f(pr.u('uStormR'), stormR);
    gl.uniformMatrix3fv(pr.u('uBody'), false, BODY); gl.uniform4f(pr.u('uRegB'), REG[0], REG[1], REG[2], REG[3]);
    const FL = new Float32Array(32), FK = new Float32Array(8);
    flashes.slice(0, 8).forEach((f, k) => { FL.set([f.x, f.z, f.r, f.i], k * 4); FK[k] = f.seed || 0; });
    gl.uniform4fv(pr.u('uFl'), FL); gl.uniform1fv(pr.u('uFk'), FK); gl.uniform1f(pr.u('uDust'), cam.dust || 0); gl.uniform1f(pr.u('uQ'), qual);
    bindTex(0, TEX.map, pr, 'uMap'); bindTex(1, TEX.reg, pr, 'uReg'); bindTex(2, TEX.noise, pr, 'uNoise'); bindTex(3, TEX.domes, pr, 'uDome'); bindTex(4, smapTex, pr, 'uSMap');
    gl.uniform2f(pr.u('uSMapC'), STORM_C[0], STORM_C[1]); gl.uniform1f(pr.u('uSMapR'), SMAP_R);
    quad(pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    pr = P.comp; gl.useProgram(pr.p); camUniforms(pr);
    gl.uniformMatrix3fv(pr.u('uGal'), false, GAL);
    gl.uniform1f(pr.u('uPix'), 2 * cam.tanY / h); gl.uniform1f(pr.u('uStars'), stars); gl.uniform1f(pr.u('uMWk'), 0.55); gl.uniform1f(pr.u('uQ'), qual);
    gl.uniform1f(pr.u('uMag'), w / ww); gl.uniform2f(pr.u('uTx'), 1 / ww, 1 / wh);
    bindTex(0, fboTex, pr, 'uWorld'); bindTex(1, TEX.mw, pr, 'uMW');
    quad(pr);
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
    gl.uniform1f(pr.u('uHeat'), mat.heat || 0); gl.uniform1f(pr.u('uExp'), cam.exp); gl.uniform1f(pr.u('uTime'), light.time); gl.uniform1f(pr.u('uFire'), mat.fire || 0);
    if (mat.kind === 8 && TEX.hull) bindTex(0, TEX.hull, pr, 'uHull');
    gl.uniform3fv(pr.u('uL'), SUN_DIR); gl.uniform3fv(pr.u('uSun'), light.sun); gl.uniform3fv(pr.u('uAmbUp'), light.up); gl.uniform3fv(pr.u('uAmbDn'), light.dn); gl.uniform3fv(pr.u('uUpW'), light.upW);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); off();
  }
  /* o : rayon à la tuyère et en bout (m), forme (< 1 : cloche), longueur (m), opacité, vide (0 à 1), disques de Mach, cœur */
  let dbg = {};
  const gpx = new Uint8Array(4);
  function gsync() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, gpx); }   /* attend que la carte graphique ait fini (mesures) */
  function drawPlume(noz, B, o) {
    if (dbg.noPlume) return;
    const pr = P.plume; gl.useProgram(pr.p); bindMesh(pr, MESH.plume);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniformMatrix4fv(pr.u('uM'), false, model(rel(noz), B.X, B.Y, B.Z, KM, o.len * KM, KM));
    gl.uniform1f(pr.u('uR0'), o.r0); gl.uniform1f(pr.u('uR1'), o.r1); gl.uniform1f(pr.u('uShape'), o.shape);
    gl.uniform1f(pr.u('uAlpha'), o.alpha); gl.uniform1f(pr.u('uTime'), light.time); gl.uniform1f(pr.u('uVac'), o.vac || 0);
    gl.uniform1f(pr.u('uDia'), o.dia || 0); gl.uniform1f(pr.u('uCore'), o.core || 0); gl.uniform3fv(pr.u('uAx'), B.Y);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, MESH.plume.n, gl.UNSIGNED_SHORT, 0); off();
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  function drawFx(m, M, mode, alpha, col, seg) {
    if (alpha < 0.01) return;
    const pr = P.fx; gl.useProgram(pr.p); bindMesh(pr, m);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniformMatrix4fv(pr.u('uM'), false, M);
    gl.uniform2fv(pr.u('uSeg'), seg || [0, -1]); gl.uniform3fv(pr.u('uSunD'), SUN_DIR);
    gl.uniform1f(pr.u('uMode'), mode); gl.uniform1f(pr.u('uAlpha'), alpha); gl.uniform1f(pr.u('uTime'), light.time); gl.uniform3fv(pr.u('uLight'), col || [1, 1, 1]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, mode === 0 ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); off();
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  function frameOf(axis) { const Y = norm(axis), Z0 = Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], X = norm(cross(Y, Z0)), Z = cross(X, Y); return { X, Y, Z }; }
  /* o : heat (échauffement 0 à 1), fire (poussée), vapor (cône de vapeur), vapCol (couleur de la vapeur éclairée) */
  function drawShip(pos, axis, o) {
    o = o || {};
    const B = frameOf(axis), M = model(rel(pos), B.X, B.Y, B.Z, KM), s = MESH.ship, heat = o.heat || 0;
    drawMesh(s.hull, M, { col: [1, 1, 1], kind: 8, heat });
    drawMesh(s.fins, M, { col: [0.105, 0.088, 0.078], spec: 0.35, shin: 30 });
    drawMesh(s.dark, M, { col: [0.03, 0.028, 0.026], spec: 0.4, shin: 30 });
    drawMesh(s.grey, M, { col: [0.32, 0.31, 0.30], spec: 0.6, shin: 50 });
    drawMesh(s.bell, M, { col: [0, 0, 0], kind: 9, fire: o.fire || 0 });
    if (o.vapor) {
      /* l'onde de choc recule à mesure que la vitesse augmente (o.mach : 0 à 1 pendant le passage) */
      const mk = o.mach || 0;
      drawFx(MESH.fx2.vapor, M, 0, o.vapor, o.vapCol, [14.2, 8.2 - 6 * mk]);
      drawFx(MESH.fx2.vaporB, M, 0, o.vapor * 0.75, o.vapCol, [-4.8, -7.6 - 3.2 * mk]);
    }
    if (heat > 0.02) { drawFx(MESH.fx2.sheath, M, 1, 0.9 * heat); drawFx(MESH.fx2.bow, M, 2, 0.8 * heat); }
    return B;
  }
  function drawStation(S, yaw, dk, tm) {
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
    if (tm % 1.6 < 0.5) L([-57, 0, 0], [1, 0.25, 0.2], 4, 1);
    if (tm % 1.6 > 0.25) L([57, 0, 0], [0.3, 1, 0.5], 4, 1);
    if (tm % 2.2 < 0.12) L([0, 3, 0], [1, 1, 1], 12, 1);
    L([1.8, -10.8, 0], dk ? [0.35, 1, 0.6] : [1, 0.95, 0.85], 3.5, dk ? 1 : 0.5 + 0.5 * (tm % 1 < 0.5));
  }

  /* ---------- particules ---------- */
  let glows = [];
  function emit(p, v, life, size, grow, col, puff, age) { if (parts.length < (lowMode || ws < 0.35 ? 260 : 600)) parts.push({ p, v, age: age || 0, life, size, grow, col, puff, seed: Math.random() }); }
  function glow(p, col, size, a) {
    if (dbg.noGlow) return; glows.push({ p, v: [0, 0, 0], age: 0, life: 1, size, grow: 0, col: [col[0], col[1], col[2], a], puff: false, seed: 0, fixed: true }); }
  function stepParts(dt) {
    for (const q of parts) { q.p = add(q.p, mul(q.v, dt)); if (!q.nd) q.v = mul(q.v, Math.max(0, 1 - 0.9 * dt)); q.age += dt; }
    parts = parts.filter((q) => q.age < q.life);
  }
  function drawParts(list, puff) {
    if (!list.length) return;
    const pr = P.part; gl.useProgram(pr.p);
    const arr = new Float32Array(list.length * 6 * 10); let o = 0;
    const R0 = cam.right, U0 = cam.up;
    for (const q of list) {
      const c = rel(q.p), dc = len(c);
      const k = q.age / q.life;
      /* une bouffée tout près de la caméra couvrirait l'écran entier (très coûteux) : sa taille apparente est plafonnée */
      let sz = q.size + q.grow * q.age, a = q.fixed ? q.col[3] : q.col[3] * Math.pow(1 - k, 1.3) * Math.min(1, q.age * 10 + 0.15);
      if (puff && sz > dc * 0.13) { a *= Math.max(0.25, (dc * 0.13) / sz); sz = dc * 0.13; }
      if (a < 0.004) continue;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        arr[o++] = c[0] + (R0[0] * x + U0[0] * y) * sz; arr[o++] = c[1] + (R0[1] * x + U0[1] * y) * sz; arr[o++] = c[2] + (R0[2] * x + U0[2] * y) * sz;
        arr[o++] = (x + 1) / 2; arr[o++] = (y + 1) / 2; arr[o++] = q.col[0]; arr[o++] = q.col[1]; arr[o++] = q.col[2]; arr[o++] = a; arr[o++] = q.seed;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    const st = 40, at = (n, s, of) => { const l = pr.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, st, of); };
    at('aP', 3, 0); at('aT', 2, 12); at('aC', 4, 20); at('aS', 1, 36);
    gl.uniformMatrix4fv(pr.u('uVP'), false, VPo); gl.uniform1f(pr.u('uPuff'), puff ? 1 : 0); bindTex(0, TEX.noise, pr, 'uNoise');
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, puff ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, o / 10);
    gl.depthMask(true); gl.disable(gl.BLEND); off();
  }
  function drawAllParts() {
    const far = (a, b) => dot(rel(b.p), rel(b.p)) - dot(rel(a.p), rel(a.p));
    drawParts(parts.filter((q) => q.puff).sort(far), true);
    drawParts(parts.filter((q) => !q.puff).concat(glows), false); glows = [];
  }

  /* ---------- éclairs dans la tempête : nombreux, en grappes qui se répondent ---------- */
  let pending = [], flashScale = 1;
  function strike(t, x, z, big) {
    flashes.push({ x, z, r: (big ? 8 + 10 * Math.random() : 4 + 6 * Math.random()) * flashScale, t0: t, k: (big ? 3 : 1.8) + 2.5 * Math.random(), i: 0,
      seed: Math.random() * 50, life: 0.3 + 0.4 * Math.random() });
  }
  /* rate : éclairs principaux par seconde ; zone : [xmin, xmax, zmin, zmax] en km autour de la base */
  function stepFlashes(t, dt, rate, zone) {
    flashes = flashes.filter((f) => f.fixed || t - f.t0 < f.life + 0.05);
    if (dt > 0) {
      for (let n = rate * dt; n > 0; n -= 1) {
        if (Math.random() >= Math.min(1, n)) continue;
        for (let tries = 0; tries < 12; tries++) {
          const x = zone[0] + Math.random() * (zone[1] - zone[0]), z = zone[2] + Math.random() * (zone[3] - zone[2]);
          if (stormEdge(x, z) < 25) continue;
          strike(t, x, z, true);
          /* un éclair en appelle d'autres, tout près, dans les dixièmes de seconde qui suivent */
          for (let j = Math.floor(Math.random() * 4); j > 0; j--) {
            const a = Math.random() * 6.28, d = (8 + Math.random() * 35) * flashScale;
            pending.push({ t: t + 0.04 + Math.random() * 0.4, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d });
          }
          break;
        }
      }
      pending = pending.filter((q) => { if (q.t > t) return true; if (stormEdge(q.x, q.z) > 8) strike(t, q.x, q.z, false); return false; });
    }
    const g = (u, c, w) => Math.exp(-Math.pow((u - c) / w, 2));
    for (const f of flashes) { if (f.fixed) continue; const u = (t - f.t0) / f.life; f.i = f.k * (g(u, 0.06, 0.06) + 0.8 * g(u, 0.36, 0.08) + 0.45 * g(u, 0.72, 0.09)); }
    flashes.sort((a, b) => b.i - a.i);
    if (flashes.length > 24) flashes.length = 24;
  }

  /* ---------- acte 2 : du pas de tir jusqu'au-dessus de la tempête ---------- */
  /* trajectoire : 74 km en 10 s (temps accéléré), puis 4 s de plus au-dessus de la tempête */
  const ASC = 10, ASC_END = 14;
  function rocketAt(t2) {
    const f = clamp(t2 / ASC, 0, ASC_END / ASC + 0.1), f1 = Math.min(f, 1), x = Math.max(0, f - 1);
    const alt = 0.08 + 74 * Math.pow(f1, 2.6) + 160 * (1 - Math.exp(-1.5 * x)), down = 55 * Math.pow(f1, 2.9) + 160 * x + 60 * x * x;
    const pitch = 1.1 * Math.pow(f1, 1.5) + 0.35 * x;
    return { pos: [down, alt, 0], axis: [Math.sin(pitch), Math.cos(pitch), 0], alt, speed: 2.4 * Math.pow(f1, 1.6) + 2.4 * x };
  }
  /* caméra, dans le repère de la fusée (km) : le long de l'axe, côté sud, côté aval ; visée le long de l'axe, vers le bas ; champ */
  const K2 = [
    [0, -0.035, 0.035, 0.075, -0.022, 0, 0.98],
    [2.4, -0.05, 0.065, 0.035, 0.006, 0, 0.92],
    [4.6, 0.004, 0.075, 0.012, 0, 0, 0.86],
    [7.2, 0.085, 0.04, -0.035, -0.22, 0.03, 0.95],
    [10, 0.13, 0.03, -0.05, -0.32, 0.02, 1.02],
    [12, 0.18, 0.05, -0.075, -0.45, 0.03, 1.05],
    [14, 0.24, 0.075, -0.1, -0.58, 0.04, 1.08]];
  function keyed(K, t) {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], k = sm((t - a[0]) / (b[0] - a[0]));
    return a.map((v, j) => v + (b[j] - v) * k);
  }
  function camAct2(t2) {
    const r = rocketAt(t2), up = norm(sub(r.pos, [0, -R, 0])), sdir = [0, 0, 1], ndir = norm(cross(r.axis, sdir));
    const k = keyed(K2, Math.max(0, t2));
    let pos = add(add(add(r.pos, mul(r.axis, k[1])), mul(sdir, k[2])), mul(ndir, k[3]));
    let look = add(add(r.pos, mul(r.axis, k[4])), mul(up, -k[5])), fov = k[6];
    /* plan d'ouverture : caméra posée au sol à 200 m du pas de tir, comme le gros plan 2D (fusée à droite,
       mur de la tempête à gauche) ; elle s'envole ensuite pour passer sous la fusée */
    const w = sm((t2 - 0.2) / 1.7);
    if (w < 1) {
      const gp = [-0.08, 0.02, 0.18], D = len(sub(r.pos, gp)), gk = add(r.pos, mul([-0.45, -0.1, 0], D));
      pos = lerp(gp, pos, w); look = lerp(gk, look, w); fov = 0.75 + (fov - 0.75) * w;
    }
    return { r, up, pos, look, fov };
  }
  function act2(t2, dt, W, H, ws) {
    const c = camAct2(t2), r = c.r;
    const shake = lowMode || reduce ? 0 : 0.0012 * Math.exp(-Math.pow((t2 - 4.8) / 1.6, 2)) + 0.0006 * Math.exp(-t2 / 1.2);
    const jit = [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake];
    setCamera(add(c.pos, jit), c.look, c.up, c.fov, W, H);
    cam.exp = 0.95; cam.dust = 1;
    const dens = Math.exp(-r.alt / 11), att = Math.exp(-0.9 * Math.exp(-c.pos[1] / 2.6));   /* Soleil voilé par la poussière basse */
    light = { time: t2, sun: [2.2 * att, 2.05 * att, 1.9 * att], up: [(0.30 * dens + 0.015) * att, (0.17 * dens + 0.017) * att, (0.10 * dens + 0.025) * att], dn: [0.20 * att, 0.09 * att, 0.045 * att], upW: c.up };
    /* passage du mur du son (cône de vapeur), puis échauffement du nez dans l'air qui s'amincit */
    const mach = Math.min(1, Math.max(0, (t2 - 2.7) / 2.1));
    const vapor = (t2 > 2.6 && t2 < 5.1) ? 0.95 * sm((t2 - 2.65) / 0.35) * (1 - sm((t2 - 4.35) / 0.7)) * (0.86 + 0.14 * Math.sin(t2 * 31) * Math.sin(t2 * 17.3)) : 0;
    const heat = Math.min(1, 1.05 * Math.exp(-Math.pow((t2 - 6.3) / 1.7, 2)));
    const noz = add(r.pos, mul(r.axis, -18.6 * KM)), vel = mul(sub(rocketAt(t2 + 0.05).pos, r.pos), 20);
    /* première image : la colonne de fumée qui monte déjà du pas de tir */
    if (!seeded) {
      seeded = true;
      for (let i = 0; i < 22; i++) { const h = Math.random() * (r.alt - 0.06); emit([(Math.random() - 0.5) * 0.012, h, (Math.random() - 0.5) * 0.012], [(Math.random() - 0.5) * 0.003, 0, (Math.random() - 0.5) * 0.003], 6, 0.009 + 0.014 * (1 - h / r.alt), 0.008, [0.74, 0.62, 0.52, 0.45], true, Math.random() * 2); }
      for (let i = 0; i < 16; i++) { const a = Math.random() * 6.3, d = 0.03 + Math.random() * 0.12; emit([Math.cos(a) * d, 0.01, Math.sin(a) * d], [Math.cos(a) * 0.03, 0.002, Math.sin(a) * 0.03], 6, 0.03, 0.02, [0.7, 0.56, 0.45, 0.5], true, Math.random() * 1.5); }
    }
    if (dt > 0) {
      const n = Math.min(8, Math.ceil(dt * (lowMode || ws < 0.35 ? 35 : 70)));
      for (let i = 0; i < n; i++) {
        const p = lastNoz ? lerp(lastNoz, noz, (i + 1) / n) : noz, jt = () => (Math.random() - 0.5) * 0.004;
        if (r.alt < 28) emit(add(p, [jt(), jt(), jt()]), add(mul(vel, 0.08), mul(r.axis, -0.02)), 3.4, 0.005, 0.016 + 0.012 * (1 - dens), [0.74, 0.62, 0.52, 0.42 * Math.max(dens, 0.04)], true);
      }
      if (t2 < 2.2 && Math.random() < 0.5) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.3; emit([Math.cos(a) * 0.02, 0.008, Math.sin(a) * 0.02], [Math.cos(a) * 0.06, 0.003, Math.sin(a) * 0.06], 5, 0.02, 0.03, [0.7, 0.56, 0.45, 0.5], true); }
      /* la couche de nuages de glace : la fusée la traverse vers 26 km */
      if (Math.abs(r.alt - 26) < 2.2 && !lowMode) for (let i = 0; i < 2; i++) {
        const a = Math.random() * 6.3, d = 0.08 + Math.random() * 0.4;
        emit(add(r.pos, add(mul(r.axis, 0.15 + Math.random() * 0.5), [Math.cos(a) * d, 0, Math.sin(a) * d])), [0, 0, 0], 2.2, 0.06 + Math.random() * 0.12, 0.02, [0.85, 0.87, 0.93, 0.12], true);
      }
    }
    lastNoz = noz;
    stepParts(dt); flashScale = 1; stepFlashes(t2, dt, t2 < 5 ? 4 : 9, [-320, -25, -230, 230]);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const T0 = dbg.timing ? (gsync(), performance.now()) : 0;
    drawWorld(sm((r.alt - 22) / 45), W, H, ws, t2 + 4);
    if (dbg.timing) { gsync(); dbg.tWorld = performance.now() - T0; }
    VPo = vp(0.002, 80);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    /* lumières de la base, avalées par la poussière */
    if (r.alt < 12) { const a = 1 - sm((r.alt - 2) / 10); for (const [x, z] of [[0.08, 0.05], [-0.06, 0.09], [0.12, -0.04], [-0.1, -0.07], [0.02, 0.14]]) glow([x, 0.004, z], [1, 0.86, 0.66], 0.012, 0.8 * a); if (t2 % 1.2 < 0.35) glow([0, 0.06, 0], [1, 0.2, 0.15], 0.01, a); }
    const B = drawShip(r.pos, r.axis, { heat, fire: 1, vapor, mach, vapCol: [0.94 * att, 0.92 * att, 0.89 * att] });
    /* le nuage de condensation : bouffées blanches renouvelées sans cesse autour de la coque, entre l'épaulement
       et l'onde de choc, emportées à la vitesse de la navette ; plus denses et plus larges près de l'onde de choc.
       Elles vivent un dixième de seconde : la collerette scintille et suit la navette, comme sur les vidéos de lancement. */
    if (dt > 0 && vapor > 0.05) {
      const col = (k) => [0.97 * att * k, 0.96 * att * k, 0.94 * att * k, 0];
      const ring = (y0, y1, rate, rMax) => {
        const n = Math.min(lowMode ? 10 : 36, Math.ceil(dt * rate * vapor));
        for (let i = 0; i < n && parts.length < (lowMode || ws < 0.35 ? 260 : 600); i++) {
          const u = Math.pow(Math.random(), 0.7), a = Math.random() * 6.28, yy = y0 + (y1 - y0) * u, rr = 2.4 + (rMax - 2.4) * (0.3 + 0.7 * u) * Math.random();
          const out = [Math.cos(a), Math.sin(a)], p = add(add(r.pos, mul(B.Y, yy * KM)), add(mul(B.X, out[0] * rr * KM), mul(B.Z, out[1] * rr * KM)));
          const c = col(0.92 + 0.16 * Math.random()); c[3] = (0.38 + 0.5 * u) * vapor;
          /* sans freinage (nd) : la bouffée reste accrochée à la navette pendant sa courte vie */
          parts.push({ p, v: add(vel, add(mul(B.X, out[0] * 0.01), mul(B.Z, out[1] * 0.01))), age: 0, life: 0.12 + 0.08 * Math.random() + 1.2 * dt, size: (2 + 2.4 * u) * KM, grow: 0.006, col: c, puff: true, seed: Math.random(), nd: true });
        }
      };
      ring(13.6, 8.2 - 6 * mach, 520, 4.2);
      ring(-4.9, -7.6 - 3.2 * mach, 220, 3.6);
    }
    /* étincelles de la gaine de plasma, arrachées au nez et laissées derrière */
    if (dt > 0 && heat > 0.2 && !lowMode) for (let i = 0; i < Math.ceil(10 * heat); i++) {
      const a = Math.random() * 6.28, yy = 15 + Math.random() * 8, rr = 2.4 * Math.pow(1 - Math.pow((yy - 14) / 9.5, 1.9), 0.6) + 0.3;
      const p = add(add(r.pos, mul(B.Y, yy * KM)), add(mul(B.X, Math.cos(a) * rr * KM), mul(B.Z, Math.sin(a) * rr * KM)));
      emit(p, add(mul(vel, 0.85), mul(B.Y, -0.05)), 0.18 + 0.2 * Math.random(), (0.5 + Math.random()) * KM, 0.002, [1, 0.6 + 0.3 * Math.random(), 0.3, 0.9 * heat], false);
    }
    /* panache : étroit avec disques de Mach dans l'air épais, grande cloche bleutée dans le vide */
    const vac = sm((r.alt - 18) / 45), fl = 1 + 0.05 * Math.sin(t2 * 47);
    const dk = Math.pow(1 - vac, 3);
    drawPlume(noz, B, { r0: 1.9, r1: 3.2 + 22 * vac, shape: 1 - 0.45 * vac, len: (30 + 80 * vac) * fl, alpha: 1.0 - 0.9 * vac, vac, dia: 1.4 * dk });
    drawPlume(noz, B, { r0: 1.5, r1: 0.6 + 5 * vac, shape: 1, len: (16 + 10 * vac) * fl, alpha: 0.9 - 0.55 * vac, core: 1, dia: 0.8 * dk });
    glow(add(noz, mul(r.axis, -2 * KM)), [1, 0.7, 0.4], (14 + 10 * vac) * KM, 0.5);
    if (heat > 0.05) glow(add(r.pos, mul(r.axis, 23.5 * KM)), [1, 0.55, 0.22], 9 * KM, 0.75 * heat);
    const T1 = dbg.timing ? (gsync(), performance.now()) : 0;
    drawAllParts();
    if (dbg.timing) { gsync(); dbg.tParts = performance.now() - T1; dbg.nParts = parts.length; }
    return { alt: r.alt, speed: r.speed };
  }

  /* ---------- acte 3 : orbite et amarrage ---------- */
  const S0 = [0, 400, 0];
  /* caméra au-dessus du Galilée, plongée d'environ 38° vers le nord : Mars remplit l'image (Valles Marineris, la tempête),
     le limbe et la Voie lactée en haut, comme sur les photos prises depuis la Station spatiale */
  const K3 = [[0, 70, 120, 230, 0, -70, 0], [4, 55, 95, 190, 0, -55, 0], [8, 45, 70, 150, 0, -40, 0], [9.8, 40, 62, 135, 0, -36, 0], [13, 80, 118, 228, 0, -26, 0]];
  function stLocal(p) { const c = Math.cos(YAW), s = Math.sin(YAW); return add(S0, mul([c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]], KM)); }
  function shipPath(u, dockU) {
    const P0 = [-12, -140, 8], P1 = [-2, -72, -1], PD = [0, -34, 0];
    if (u < 5) { const q = 1 - Math.pow(1 - u / 5, 3); return { p: lerp(P0, P1, q), tilt: 0.22 * (1 - q), burn: clamp(1 - u / 2.8, 0, 1), rcs: u > 3.4 ? 0.7 : 0 }; }
    const q = sm((u - 5) / (dockU - 5));
    return { p: u >= dockU ? PD : lerp(P1, PD, q), tilt: 0, burn: 0, rcs: u < dockU ? 0.55 * (1 - q * 0.6) : 0 };
  }
  function act3(u, dockU, dt, W, H, ws) {
    const k = keyed(K3, u);
    setCamera(stLocal([k[1], k[2], k[3]]), stLocal([k[4], k[5], k[6]]), [0, 1, 0], 0.82, W, H);
    cam.exp = 1.0; cam.dust = 0;
    light = { time: u, sun: [2.3, 2.15, 1.95], up: [0.008, 0.01, 0.018], dn: [0.20, 0.085, 0.04], upW: [0, 1, 0] };
    const sp = shipPath(u, dockU), c = Math.cos(YAW), s = Math.sin(YAW);
    const pos = stLocal(sp.p), axis = norm([-Math.sin(sp.tilt) * c, Math.cos(sp.tilt), Math.sin(sp.tilt) * s]);
    const noz = add(pos, mul(axis, -18.6 * KM));
    if (dt > 0 && sp.rcs > 0 && Math.random() < dt * 14) {
      const side = Math.random() < 0.5 ? 1 : -1, dir = [side * c, 0, -side * s];
      emit(add(pos, add(mul(axis, 18.6 * KM), mul(dir, 2.6 * KM))), mul(dir, 0.004), 0.7, 0.0012, 0.004, [0.86, 0.88, 0.92, 0.55 * sp.rcs], true);
    }
    if (!docked && u >= dockU) { docked = true; flashT = u; }
    stepParts(dt); flashScale = 2.2; stepFlashes(u + 30, dt, 9, [-950, -20, -480, 560]);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawWorld(1, W, H, ws, u + 20);
    VPo = vp(0.003, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    drawStation(S0, YAW, docked, u);
    const B = drawShip(pos, axis, { fire: sp.burn });
    if (sp.burn > 0) {
      drawPlume(noz, B, { r0: 1.8, r1: 22, shape: 0.5, len: 70 * sp.burn, alpha: 0.55 * sp.burn, vac: 1 });
      drawPlume(noz, B, { r0: 1.4, r1: 3, shape: 1, len: 14 * sp.burn, alpha: 0.8 * sp.burn, core: 1, vac: 1 });
    }
    if (flashT >= 0 && u - flashT < 1.4) glow(stLocal([0, -11, 0]), [0.6, 1, 0.8], (6 + 30 * (u - flashT)) * KM, 1 - (u - flashT) / 1.4);
    drawAllParts();
    const tip = add(pos, mul(axis, 23 * KM)), port = stLocal([0, -11, 0]);
    return { dist: len(sub(tip, port)) / KM };
  }

  /* ---------- interface avec scene.js ---------- */
  let lowMode = false, reduce = false, info = null;
  let ws = 0.6, ema = 16.7, lastNow = 0, lastAdapt = 0, forced = null, slow = 0, slowN = 0, tooSlow = false, qual = 0, qualT = 0;
  const WS_MIN = 0.2;
  function render(tm, W, H, o) {
    if (!o.warm && (tooSlow || !ready())) return null;
    lowMode = !!o.low; reduce = !!o.reduce;
    /* toile en pixels réels de l'écran (plafonnée), le monde en résolution réduite ajustée à la fluidité */
    const dpr = o.dpr || 1, s = Math.min(1, 2200 / (W * dpr), Math.sqrt(2.4e6 / (W * H * dpr * dpr))) * (qual >= 2 ? 0.68 : 1);
    const w = Math.max(32, Math.round(W * dpr * s)), h = Math.max(18, Math.round(H * dpr * s));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const now = performance.now();
    /* vue finale (o.hold) : scene.js ne redessine plus qu'à 30 images/s. Ces images espacées ne sont pas de la lenteur :
       sans cette exception, la résolution du monde tombait au minimum et la tempête vue d'en haut se pixelisait
       (motif de Bayer des volutes agrandi cinq fois). On garde la résolution atteinte pendant le vol. */
    if (!o.warm && o.hold && lastNow) { lastNow = now; lastAdapt = now; }
    else if (!o.warm) {
      const top = lowMode ? 0.55 : (w * h > 2.5e6 ? 0.6 : 0.8);
      /* première image de la séquence : résolution choisie d'après la mesure faite pendant la préparation */
      if (!lastNow) { ws = costPx > 0 ? clamp(Math.sqrt(4.5 / (costPx * w * h)), WS_MIN, top) : 0.35; ema = 16.7; lastAdapt = now; slow = 0; slowN = 0; }
      else {
        const ft = now - lastNow;
        if (ft < 3000) {   /* au-delà, l'onglet était en arrière-plan : on ignore */
          ema = ft < 250 ? ema * 0.8 + ft * 0.2 : ft;
          /* image lente : la résolution du monde baisse tout de suite, en proportion */
          if (ft > 40 && !forced) { ws = Math.max(WS_MIN, ws * clamp(Math.sqrt(20 / ft), 0.35, 0.9)); lastAdapt = now; }
          /* encore trop lent à la résolution minimale : la suite de la séquence passe en 2D (comme sans WebGL) */
          /* à la résolution minimale et encore lent : on allège les calculs (palier 1), puis on réduit la toile (palier 2) ;
             en dernier recours seulement, la suite passe en 2D. Plusieurs images lentes de suite sont nécessaires
             (un à-coup isolé, au premier dessin par exemple, ne suffit pas). */
          if (!forced && ws <= WS_MIN + 1e-3 && ft > 45 && qual < 2 && now - qualT > 400) { qual++; qualT = now; ws = Math.min(0.4, ws * 1.6); }
          if (!forced && qual >= 2 && ws <= WS_MIN + 1e-3 && ft > 90 && now - qualT > 600) { slow += Math.min(ft, 400); slowN++; if (slowN >= 6 && slow > 1200) { tooSlow = true; lastNow = 0; return null; } } else { slow = 0; slowN = 0; }
        }
      }
      lastNow = now;
      if (now - lastAdapt > 250) {
        lastAdapt = now;
        if (ema > 26) ws = Math.max(WS_MIN, ws * 0.8); else if (ema > 19.5) ws = Math.max(WS_MIN, ws * 0.9); else if (ema < 17.3) ws = Math.min(top, ws * 1.05);
      }
    }
    const wsc = forced || (o.warm ? 0.3 : ws);
    gl.viewport(0, 0, w, h);
    let dt = lastTm < 0 ? 0 : tm - lastTm;
    if (dt < 0 || dt > 0.5) { parts = []; lastNoz = null; seeded = false; flashes = []; pending = []; dt = 0; }
    lastTm = tm;
    const dockU = o.D - o.O;
    if (tm < o.O) { if (docked) { docked = false; flashT = -1; } info = Object.assign({ act: 2, t: tm - o.T }, act2(tm - o.A, dt, w, h, wsc)); }
    else { if (tm - dt < o.O) parts = []; info = Object.assign({ act: 3, t: tm - o.T, docked: tm >= o.D }, act3(tm - o.O, dockU, dt, w, h, wsc)); }
    info.fade = Math.max(0, 1 - Math.abs(tm - o.O) / 0.5);
    return cv;
  }
  /* télémétrie et passage en orbite, dessinés en 2D par-dessus l'image 3D */
  function overlay(ctx, W, H, alpha) {
    if (!info) return;
    if (info.fade > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + info.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = alpha * Math.min(1, info.fade * 1.6); ctx.fillStyle = '#e9ddd0'; ctx.textAlign = 'center';
      ctx.font = Math.round(Math.max(15, Math.min(22, H / 34))) + 'px "LM Mono", ui-monospace, monospace';
      ctx.fillText('Moteur coupé, insertion en orbite', W / 2, H / 2); ctx.restore();
    }
    const fr = (x, d) => x.toFixed(d).replace('.', ',');
    const tt = Math.max(0, info.t), clock = 'T+' + String(Math.floor(tt / 60)).padStart(2, '0') + ':' + String(Math.floor(tt % 60)).padStart(2, '0');
    let rows;
    if (info.act === 2) rows = [['Altitude', fr(info.alt, 1) + ' km'], ['Vitesse', fr(info.speed, 2) + ' km/s']];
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
    /* vrai si la 3D peut être utilisée (termine la préparation si besoin) */
    available() { return !tooSlow && ready(); },
    /* à appeler à chaque image du gros plan 2D : prépare la 3D par petits morceaux, sans à-coup */
    /* pendant le gros plan 2D : une étape par image ; la mesure de la carte graphique (la plus longue) est sautée */
    prepare() { if (failed || stage >= STEPS.length) return; if (stage === STEPS.length - 1) { stage++; return; } step(false); },
    /* préparation en arrière-plan pendant la partie, quand le navigateur est libre */
    prepareIdle,
    preload,
    render, overlay,
    reset() { parts = []; glows = []; lastTm = -1; docked = false; flashT = -1; lastNoz = null; info = null; seeded = false; flashes = []; pending = []; lastNow = 0; },
    /* photos chargées (carte de Mars) : la version 2D de secours s'en sert aussi */
    images() { preload(); return imgs; },
    geo: { R, LAT0, LON0, REG, STORM_C, SUN_DIR, BODY },
    _debug(o) { if (o && 'ws' in o) forced = o.ws; if (o && o.dbg) dbg = o.dbg; if (o && o.flash) flashes.unshift({ x: o.flash[0], z: o.flash[1], r: 8, t0: 0, k: 0, i: 4, fixed: true }); return { tooSlow, qual, tWorld: dbg.tWorld, tParts: dbg.tParts, nParts: dbg.nParts, prepared: stage >= STEPS.length, parts: parts.length, fl: flashes.map((f) => [Math.round(f.x), Math.round(f.z), f.i.toFixed(2)]), stormR: Math.round(stormR), gl: !!gl, failed, ws: forced || ws, ema: Math.round(ema * 10) / 10, stage, costPx, tex: { map: !!TEX.mapReal, reg: !!TEX.regReal, mw: !!TEX.mwReal } }; }
  };
})();
