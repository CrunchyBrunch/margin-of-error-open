/* Margin of Error — the stage: the rooms of a dive, as places. Used by js/scene.js, which owns the canvas, the lantern and the clock.

   How it works. A room is carved once, on the graphics card: a ray per pixel finds the rock, the cut stone and the openings, and what it
   finds is kept in two pictures (which way the surface faces and how far it is; how hidden, how pale and what it is). After that a frame is only
   lighting, so the lantern can move, throw shadows and send a ring of light through the room for very little work. While you solve
   nothing is drawn at all.

   A Warden or a nemesis is its own mask from js/art.js, pressed into relief, so every one of them stays on model and takes the same light.

   Units are css pixels. x goes right, y goes down, z comes towards you. The wall is at z = 0. */
(function (G) {
  'use strict';
  const M = G.MOE, ST = (M.stage = { ok: false });
  const ZN = 780, ZR = 1400; // the depths a room can hold: -780 to 620

  // ---------- shared ----------
  const ARCH = `
    // distance to the opening of a door: straight sides, round top. q: from the middle of its foot, y up
    float arch(vec2 q,float w,float h){ float s=h-w; return q.y>s ? length(vec2(q.x,q.y-s))-w : abs(q.x)-w; }`;

  // Soft lumps for the big shapes. The fine rock of js/scene.js shows its grain when it is stretched.
  const SOFT = `precision highp float; uniform float N;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float noise(vec2 x,vec2 per){ vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(mod(i,per)),hash(mod(i+vec2(1,0),per)),f.x),mix(hash(mod(i+vec2(0,1),per)),hash(mod(i+vec2(1,1),per)),f.x),f.y); }
    float fbm(vec2 u,vec2 per){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(u*per,per); u+=.37; per*=2.; a*=.5; } return s; }
    void main(){ vec2 u=gl_FragCoord.xy/N; gl_FragColor=vec4(fbm(u,vec2(4.)),fbm(u+.43,vec2(7.)),fbm(u+.1*vec2(0.,fbm(u,vec2(3.))),vec2(3.,15.)),fbm(u+.77,vec2(5.))); }`;

  // ---------- carving ----------
  // One program for each kind of room (k), so that each stays small: the graphics driver needs seconds for one that can do everything.
  // 0 cave, 1 doors, 2 the bottom, 3 the hollow, 4 crystal (a vault), 5 still water (an echo), 6 three pillars (a trial), 7 doors with one of those behind them
  const CARVE = (k) => `precision highp float; uniform sampler2D T,Q; uniform vec2 R; uniform float S,FL,CE,SD,PASS,DP; uniform vec3 C; uniform vec2 SI; uniform vec4 D[3]; uniform vec3 PL,DK;
    #define K ${k}
    const float TL=940.;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float tx(vec2 p){ return texture2D(T,(p+SD)/TL).w; }
    vec4 so(vec2 p){ p=(p+SD*7.)/1500.*512.+.5; vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return texture2D(Q,(i+f-.5)/512.); }
    float rock(vec2 p){ vec4 a=so(p), b=so(p*2.7+300.); return (a.x-.47)*190.+(b.y-.47)*64.+(b.z-.47)*46.+(tx(p*1.1)-.45)*13.; }
    float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
    ${ARCH}
    vec2 un(vec2 a,vec2 b){ return a.x<b.x?a:b; }
    #if K==4||K==7
    // one crystal: six sides and a point. a: which way it grows, L: how long, r: how thick
    float gem(vec3 p,vec3 a,float L,float r){ float y=dot(p,a); vec3 u=normalize(cross(a,vec3(.31,.17,.93))), v=cross(a,u); vec2 h=abs(vec2(dot(p,u),dot(p,v))); float x=max(h.x*.866+h.y*.5,h.y), t=clamp((L-y)/(r*1.9),0.,1.); return max(max((x-r*t)*(t<1.?.62:.95),y-L),-y-12.); }
    // a handful of them out of one root
    float druse(vec3 p,vec3 c,vec3 d,float z,float sd){ p-=c; float o=length(p)-z*1.25; if(o>z*.5) return o; o=1e3; for(int i=0;i<7;i++){ float f=float(i); vec3 h=vec3(hash(vec2(f,sd)),hash(vec2(f,sd+3.1)),hash(vec2(f,sd+7.7)))-.5; vec3 a=normalize(d+h*(f<.5?.25:1.25)); float L=z*(f<.5?1.:.38+.42*hash(vec2(f,sd+9.))); o=min(o,gem(p-h*z*.38,a,L,z*(f<.5?.125:.055+.055*hash(vec2(f,sd+5.))))); } return o; }
    #endif
    // x: distance, y: what it is. 0 rock, 1 cut stone, 2 inside an opening, 3 a plinth, 4 crystal, 5 water
    vec2 map(vec3 p){
      float wall=(p.z-rock(p.xy))*.8, ce=p.y-CE-rock(p.xz*1.1+400.)*.9;
      #if K==5
      float lump=so(p.xz*2.1+33.).x, fl=FL+20.-p.y-max(0.,lump-.50)*150.-(tx(p.xz*1.2)-.45)*8.;
      #else
      float fl=FL-p.y-(so(p.xz*1.6+33.).x-.47)*34.-(tx(p.xz*1.2)-.45)*8.;
      #endif
      float si=min(p.x-SI.x,SI.y-p.x)-rock(p.zy+250.)*.7, d=smin(smin(wall,fl,34.),smin(ce,si,120.),90.);
      // loose rock where the wall meets the floor
      float id=floor(p.x/150.), hs=hash(vec2(id,SD)); vec3 b=vec3((id+.3+.4*hash(vec2(id,2.+SD)))*150.,FL+4.,46.+130.*hash(vec2(id,7.+SD))); float br=hs>.42?12.+26.*hs*hs:-30.;
      d=smin(d,(length((p-b)*vec3(1.,1.35,1.))-br-(tx(p.xy*1.6+p.z)-.45)*16.)*.72,14.);
      // teeth of rock from the roof
      float is=floor(p.x/190.), hh=hash(vec2(is,5.+SD));
      #if K==2||K==3||K==6
      if(hh>.35&&abs((is+.5)*190.-C.x)>300.){
      #else
      if(hh>.35){
      #endif
        vec2 sc=vec2((is+.3+.4*hash(vec2(is,1.+SD)))*190.,60.+190.*hash(vec2(is,3.+SD))); float ln=70.+130.*hh, k=clamp((p.y-CE)/ln,0.,1.2); d=smin(d,(length(p.xz-sc)-(30.+16.*hh)*(1.-k)-(tx(p.xy*1.2+p.z)-.45)*10.)*.7,36.); }
      vec2 o=vec2(d,0.);
      #if K==1||K==2||K==7
      for(int i=0;i<${k === 2 ? 1 : 3};i++){ vec4 q=D[i]; if(q.w<1.) continue; vec2 u=vec2(p.x-q.x,q.y-p.y); float w=q.z,h=q.w,t=clamp(w*.36,16.,54.);
      #if K==2
        float a=arch(u,w,h), rb=0.;
      #else
        float back=max(0.,-p.z-20.), a=arch(vec2(u.x,u.y+back*.17),w,h), rb=6.+5.*smoothstep(9.,14.,abs(fract((p.z+26.)/112.)-.5)*112.-28.);
      #endif
        float ro=(tx(p.zy*1.3+p.x*.6)-.45)*7.+13.-rb*1.2, hole=max(a+ro*step(p.z,-26.),p.z-90.);
        if(-hole>o.x) o=vec2(-hole,2.);
        if(a<30.&&p.z<30.){ float st=q.y-5.-p.y-(tx(p.xz*.9)-.45)*7.;
      #if K!=2
          float n=max(0.,floor((-p.z-20.)/56.)); st=q.y-5.+n*9.5-p.y-(tx(p.xz*1.1)-.45)*4.;
      #endif
          o=un(o,vec2(st,2.)); o=un(o,vec2((p.z+DP-rock(p.xy+77.)*.12)*.8,2.)); }
      #if K==7
        float dk=i==0?DK.x:i==1?DK.y:DK.z; // what is behind it shows at the door
        if(dk>.5&&dk<1.5){ o=un(o,vec2(druse(p,vec3(q.x-w*.62,q.y-2.,-34.),vec3(.30,-1.,.42),w*.95,3.+SD),4.)); o=un(o,vec2(druse(p,vec3(q.x+w*.70,q.y-2.,-70.),vec3(-.34,-1.,.30),w*.72,8.+SD),4.)); }
        if(dk>1.5&&dk<2.5&&a<20.&&p.z<4.) o=un(o,vec2(q.y-9.-p.y,5.));
        if(dk>2.5&&dk<3.5){ vec3 e=p-vec3(q.x,q.y,-96.); e.x=e.x-clamp(floor(e.x/(w*.62)+.5),-1.,1.)*w*.62; o=un(o,vec2((max(length(e.xz)-w*.13-4.*smoothstep(-h*.36,-h*.42,e.y),-h*.42-e.y))*.8,1.)); }
      #endif
        // the ring of cut stones: straight blocks up to the spring, wedges above it
        float s=h-w, up=step(s,u.y), an=atan(u.y-s,u.x), len=clamp(w*.52,26.,58.), nW=floor(3.1416*(w+t*.5)/len/2.)*2.+1., wd=3.1416*(w+t*.5)/nW;
        float v=mix(u.y/len+(u.x>0.?.5:0.),an/3.1416*nW,up), bl=mix(len,wd,up), id2=floor(v)+up*40.+step(0.,u.x)*13.*(1.-up), jn=(.5-abs(fract(v)-.5))*bl, r2=hash(vec2(id2,i)+SD), key=up*step(abs(v-nW*.5),.5);
        float band=abs(a-t*.5-key*5.)-t*.5-key*8.-r2*3., ext=abs(p.z-10.-key*7.-(r2-.5)*12.)-26.; vec2 e=vec2(band,ext)+6.; float sn=length(max(e,0.))+min(max(e.x,e.y),0.)-6.; sn+=4.5*smoothstep(4.5,0.,jn)-(tx(p.xy*1.5+id2*31.)-.45)*8.; if(u.y>-6.) o=un(o,vec2(sn*.75,1.));
        vec3 bx=abs(p-vec3(q.x,q.y+3.,20.))-vec3(w+t+12.,9.,38.); o=un(o,vec2((length(max(bx+4.,0.))-4.-(tx(p.xz*1.2)-.45)*6.)*.8,1.));
      #if K!=2
        if(PL.x>0.){ vec3 b2=abs(p-vec3(q.x,q.y+PL.x*.5+6.,-60.))-vec3(PL.y,PL.x*.5,132.); o=un(o,vec2((length(max(b2+5.,0.))+min(max(b2.x,max(b2.y,b2.z)),0.)-5.-(tx(p.xy*1.3+q.x)-.45)*7.-(so(p.xy*3.).y-.47)*9.)*.75,3.)); }
      #endif
      }
      #endif
      #if K==2 // the bottom: two pillars
        float px=abs(p.x-D[0].x)-D[0].z*2.35, cap=smoothstep(60.,0.,p.y-CE-30.)*20.+smoothstep(40.,0.,FL-p.y)*16., jy=abs(fract(p.y/92.)-.5)*92.; float pl=length(vec2(px,p.z-70.))-D[0].z*.36-cap-(tx(p.xy*1.1)-.45)*10.+4.*smoothstep(4.,0.,46.-jy); o=un(o,vec2(pl*.75,1.));
      #endif
      #if K==3 // the hollow: a ring of stones round a fire
        vec3 q=p-vec3(D[0].x,FL-6.,150.); float a=atan(q.z,q.x), n=9., k=floor(a/6.2832*n+.5), aa=k*6.2832/n; vec3 c=vec3(cos(aa)*78.,0.,sin(aa)*52.); o=un(o,vec2((length((q-c)*vec3(1.,1.25,1.))-19.-6.*hash(vec2(k,3.))-(tx(p.xy*2.)-.45)*9.)*.7,1.));
        vec3 l=q-vec3(0.,-6.,0.); l.xy=mat2(.94,-.34,.34,.94)*l.xy; float lg=length(vec2(length(l.yz),max(abs(l.x)-44.,0.)))-8.; l=q-vec3(0.,-8.,4.); l.xy=mat2(.92,.39,-.39,.92)*l.xy; lg=min(lg,length(vec2(length(l.yz),max(abs(l.x)-40.,0.)))-7.); o=un(o,vec2(lg*.8,0.));
      #endif
      #if K==4 // a vault: crystal grows out of the rock, thickest over the slate, and in the corners of the floor
        float z=clamp(R.x*.125,100.,180.); o=un(o,vec2(druse(p,vec3(C.x-z*.1,PL.x+4.,4.),vec3(.08,-1.,.34),z*1.08,SD),4.)); o=un(o,vec2(druse(p,vec3(C.x-z*.95,PL.x+6.,-6.),vec3(-.42,-1.,.30),z*.78,SD+2.),4.)); o=un(o,vec2(druse(p,vec3(C.x+z*.98,PL.x+6.,0.),vec3(.46,-1.,.36),z*.86,SD+4.),4.));
        o=un(o,vec2(druse(p,vec3(R.x*.045,FL+12.,170.),vec3(.42,-1.,.30),z*1.25,SD+6.),4.)); o=un(o,vec2(druse(p,vec3(R.x*.955,FL+10.,150.),vec3(-.5,-1.,.36),z*1.4,SD+8.),4.)); o=un(o,vec2(druse(p,vec3(R.x*.36,FL+8.,230.),vec3(-.3,-1.,.6),z*.5,SD+10.),4.));
      #endif
      #if K==5 // an echo: the floor is under water, with flat stones to stand on
        float ix=floor(p.x/170.), h5=hash(vec2(ix,11.+SD)); vec3 sp=p-vec3((ix+.35+.3*h5)*170.,FL+4.,120.+190.*hash(vec2(ix,13.+SD))); if(h5>.38) o=un(o,vec2((length(sp*vec3(1.,3.2,1.25))-34.-16.*h5-(tx(p.xz*1.7)-.45)*12.)*.42,0.)); o=un(o,vec2(FL-p.y,5.));
      #endif
      #if K==6 // a trial: three pillars, each with a bowl for one sealed answer. D: x, top, half width
        for(int i=0;i<3;i++){ vec4 q=D[i]; vec3 e=p-vec3(q.x,q.y,18.); float jy=abs(fract(e.y/74.)-.5)*74., fl2=.5+.5*cos(atan(e.z,e.x)*14.); float c=length(e.xz)-q.z*.74-smoothstep(34.,0.,e.y)*q.z*.30-smoothstep(46.,0.,FL-p.y)*q.z*.4+fl2*2.6*smoothstep(20.,44.,e.y)+4.*smoothstep(4.,0.,37.-jy)-(tx(p.xy*1.4+q.x)-.45)*6.; o=un(o,vec2(max(c,-e.y)*.7,1.));
          vec3 f=e+vec3(0.,4.,0.); float dish=max(length(f*vec3(1.,1.5,1.))-q.z*1.22,-(length((f+vec3(0.,q.z*.34,0.))*vec3(1.,1.15,1.))-q.z*1.02)); o=un(o,vec2(max(dish,-f.y-q.z*.62)*.6,1.)); }
      #endif
      return o; }
    void main(){
      vec2 px=vec2(gl_FragCoord.x,R.y*S-gl_FragCoord.y)/S; vec3 ro=C, rd=normalize(vec3(px-C.xy,-C.z)); float t=C.z-600.; t/=-rd.z; vec2 h=vec2(1.);
      for(int i=0;i<120;i++){ h=map(ro+rd*t); if(h.x<.35||t>2600.) break; t+=h.x*.82; }
      vec3 p=ro+rd*t; if(PASS<.5){ vec3 n=vec3(0.); for(int i=0;i<4;i++){ vec3 e=i==0?vec3(1.,-1.,-1.):i==1?vec3(-1.,-1.,1.):i==2?vec3(-1.,1.,-1.):vec3(1.); n+=e*map(p+e*1.1).x; } n=normalize(n); float v=clamp((p.z+${ZN.toFixed(1)})/${ZR.toFixed(1)},0.,.99999)*255.; gl_FragColor=vec4(n.xy*.5+.5,floor(v)/255.,fract(v)); }
      else { vec3 n=vec3(0.); float ao=0.,k=1.; for(int i=0;i<9;i++){ if(i<4){ vec3 e=i==0?vec3(1.,-1.,-1.):i==1?vec3(-1.,-1.,1.):i==2?vec3(-1.,1.,-1.):vec3(1.); n+=e*map(p+e*1.1).x; if(i==3) n=normalize(n); } else { float f=float(i-4), s=5.+f*f*6.5; ao+=k*max(0.,s-map(p+n*s).x)/s; k*=.62; } } ao=clamp(1.-ao*.62,0.,1.);
        vec3 w=abs(n); vec2 uv=w.z>max(w.x,w.y)?p.xy:w.y>w.x?p.xz:p.zy; vec4 a=texture2D(T,(uv+SD)/TL), b=texture2D(T,(uv*2.6+SD+300.)/TL); float al=.10+.62*a.w+.46*b.w; if(h.y>.5&&h.y<1.5) al=al*.55+.42; if(h.y>2.5&&h.y<3.5) al=.10+.12*b.w+.05*a.w; if(h.y<.5) al*=.72+.6*so(uv*1.3+90.).y; float ve=a.z; if(h.y>3.5){ al=.62+.75*hash(floor(n.xy*9.)+SD); ve=0.; } gl_FragColor=vec4(ao,clamp(al*.62,0.,1.),ve,h.y/6.); }
    }`;

  // ---------- lighting ----------
  const LIT = `precision highp float; uniform sampler2D A,B,F,F2; uniform vec2 R; uniform float S,FL,DP,DEEP,FADE,CLK,KN,SMK,TINT; uniform vec3 C,ZM,FIRE; uniform vec4 L,W,D[3],SL; uniform vec4 DL[3]; uniform float SA; uniform vec4 PB[3],DROP; // the bowls of a trial: x, top, half width, how high the flame stands. A drop on still water: x, z, radius, strength
    uniform vec4 FP,FQ; uniform vec4 EY[2]; uniform vec4 FH; uniform vec3 GZ; // figure: x, foot y, height, z / tilt, robe, crack, there / eyes / hue and heat / gaze and lids
    const vec3 warm=vec3(1.,.55,.17), hot=vec3(1.,.80,.46);
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(hash(vec2(i,3.)),hash(vec2(i+1.,3.)),f); }
    ${ARCH}
    float dep(vec4 a){ return (floor(a.z*255.+.5)/255.+a.w/255.)*${ZR.toFixed(1)}-${ZN.toFixed(1)}; }
    vec2 uvOf(vec2 px){ return vec2(px.x/R.x,1.-px.y/R.y); }
    vec2 scr(vec3 p){ return C.xy+(p.xy-C.xy)*C.z/(C.z-p.z); }
    // where a point on the figure's own plane falls in its picture
    vec2 fig(vec2 q){ vec2 d=q-vec2(FP.x,FP.y-FP.z*.5); float a=FQ.x; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; return vec2(d.x/(FP.z*.981)+.5,d.y/FP.z+.5); }
    float inn(vec2 u){ return step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); }
    float slab(vec2 p){ vec2 c=SL.xy+SL.zw*.5, d=abs(p-c)-SL.zw*.5+9.; float e=(n1(p.x*.045+p.y*.031)-.5)*7.+(n1(p.x*.19-p.y*.17)-.5)*3.; return length(max(d,0.))+min(max(d.x,d.y),0.)-9.-e; }
    void main(){
      vec2 px=vec2(gl_FragCoord.x,R.y*S-gl_FragCoord.y)/S; vec2 p0=ZM.yz+(px-ZM.yz)/ZM.x; vec4 a=texture2D(A,uvOf(p0)), b=texture2D(B,uvOf(p0));
      float z=dep(a); vec3 n=vec3(a.xy*2.-1.,0.); n.z=sqrt(max(0.,1.-dot(n.xy,n.xy))); vec3 P=vec3(C.xy+(p0-C.xy)*(C.z-z)/C.z,z), V=normalize(C-P);
      float mat=floor(b.w*6.+.5), glow=L.w, lz=mix(150.,230.,clamp(L.z/600.,0.,1.)); vec3 Lp=vec3(C.xy+(L.xy-C.xy)*(C.z-lz)/C.z,lz);
      vec3 to=Lp-P; float d=length(to); vec3 ld=to/d; float dif=max(dot(n,ld),0.), wrap=max(dot(n,ld)*.6+.4,0.);
      float at=glow/(1.+pow(d/(L.z*.86),2.)*3.4)*smoothstep(L.z*3.6,L.z*.3,d);
      // shadows: walk towards the lantern and look whether rock stands in between
      float sh=1.; if(at>.004){ float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec3 P2=P+n*5.; for(int i=0;i<18;i++){ float k=(float(i)+.25+j*.9)/18.4; k*=k*.35+.65; vec3 q=P2+(Lp-P2)*k; vec2 s=scr(q); if(s.x<0.||s.y<0.||s.x>R.x||s.y>R.y) continue; float zz=dep(texture2D(A,uvOf(s))), o=zz-q.z; if(o>3.+k*8.&&o<240.) sh=min(sh,1.-smoothstep(3.+k*8.,22.+k*60.,o)); } }
      // the figure and the slate stand in the light too
      float fsh=1.; if(FQ.w>.01&&P.z<FP.w&&Lp.z>FP.w){ float k=(FP.w-P.z)/(Lp.z-P.z); vec2 q=P.xy+to.xy*k; float s=0.; float bl=5.+26.*k; for(int i=0;i<5;i++){ float an=float(i)*1.2566; vec2 u=fig(q+vec2(cos(an),sin(an))*bl); if(inn(u)>.5) s+=texture2D(F,u).z; } fsh=1.-s/5.*FQ.w*FQ.y*.94; }
      if(SA>.01&&P.z<40.&&Lp.z>40.){ float k=(40.-P.z)/(Lp.z-P.z); vec2 q=scr(vec3(P.xy+to.xy*k,40.)); fsh*=1.-SA*.8*smoothstep(26.,-26.,slab(q)); }
      vec3 cool=mix(vec3(.150,.205,.315),vec3(.070,.096,.185),DEEP)*TINT; float ao=b.x, al=b.y; vec3 rock=mix(vec3(1.,.96,.90),vec3(.86,.90,1.),DEEP*.6)*al; if(mat>.5&&mat<1.5) rock*=vec3(1.03,1.,.95); if(mat>2.5&&mat<3.5) rock*=vec3(.92,.97,1.10);
      vec3 col=rock*cool*(.32+.68*ao)*ao*(.42+.58*max(0.,n.z*.55+n.y*-.62+.35))*(.18+.82*smoothstep(-300.,40.,z)); // a little light from nowhere, so that you see the shape of the dark
      vec3 hv=normalize(ld+V); float sp=pow(max(dot(n,hv),0.),26.); float lit=at*sh*fsh; col+=rock*mix(vec3(1.,.50,.15),hot,clamp(at*.75,0.,.72))*lit*(dif*2.5+wrap*.16*ao)+hot*sp*lit*.26*al;
      col+=rock*warm*at*ao*.10; // it bounces
      // light out of the doorways: it falls through the opening, so it has the shape of the opening
      for(int i=0;i<3;i++){ vec4 q=D[i]; float g=DL[i].x; if(q.w<1.||g<.003) continue; vec3 Ld=vec3(q.x,q.y-q.w*.40,-190.), t2=Ld-P; float d2=length(t2); vec3 l2=t2/d2; float f=1.; if(P.z>-8.){ float k=(0.-P.z)/(Ld.z-P.z); vec2 c=P.xy+t2.xy*k; f=smoothstep(7.+d2*.035,-7.-d2*.02,arch(vec2(c.x-q.x,q.y-c.y),q.z,q.w)); } else f=step(abs(P.x-q.x),q.z*1.6)*(.35+.65*smoothstep(-20.,-330.,P.z));
        float u=d2/(q.w*.95); col+=rock*vec3(1.,.54,.19)*g*f*(max(dot(n,l2),0.)*.85+.15)*2.5/(1.+u*u*1.7)*(.5+.5*ao);
        float ar=arch(vec2(P.x-q.x,q.y-P.y),q.z,q.w); if(P.z<0.&&abs(P.x-q.x)<q.z*1.8) col+=vec3(1.,.50,.15)*g*(.04+.62*pow(smoothstep(-60.,-620.,P.z),1.4))*(.8+.4*al); col+=warm*g*.05*exp(-max(ar,0.)/60.); col+=vec3(.95,.12,.24)*DL[i].y*(P.z<-20.?.16*al:.0); }
      // the fire in the hollow
      if(FIRE.z>.003){ vec3 Lf=vec3(FIRE.xy,150.), t3=Lf-P; float d3=length(t3); col+=rock*vec3(1.,.47,.13)*FIRE.z*(max(dot(n,t3/d3),0.)*.9+.1)*3.4/(1.+pow(d3/150.,2.))*(.35+.65*ao);
        vec2 f=(p0-scr(Lf)-vec2(0.,14.))/vec2(46.,104.); f.y=-f.y; if(abs(f.x)<1.3&&f.y>-.15&&f.y<1.5){ float t=CLK*2.6, wv=(n1(f.y*3.2-t)-.5)*.7*f.y+(n1(f.y*7.-t*1.9+f.x*2.)-.5)*.32; float b2=1.-smoothstep(.0,1.,abs(f.x+wv)/(.70*(1.-pow(max(f.y,0.),.8)*.86)+.02)), v=b2*smoothstep(-.15,.08,f.y)*smoothstep(1.35,.25,f.y+n1(f.x*4.+t)*.35); col+=FIRE.z*(vec3(1.,.36,.06)*pow(v,.8)*1.7+vec3(1.,.72,.30)*pow(v,2.6)*2.6); } }
      // three bowls: a low flame is a sealed answer, a high one was right, a dark one was not
      for(int i=0;i<3;i++){ vec4 q=PB[i]; if(q.w<.004) continue; vec3 Lf=vec3(q.x,q.y-q.z*1.1,24.), t3=Lf-P; float d3=length(t3), tall=.55+.5*q.w; col+=rock*vec3(1.,.50,.16)*q.w*(max(dot(n,t3/d3),0.)*.9+.1)*1.7/(1.+pow(d3/(q.z*3.4),2.))*(.35+.65*ao);
        vec2 f=(p0-scr(Lf)-vec2(0.,q.z*.45))/vec2(q.z*.66,q.z*1.9*tall); f.y=-f.y; if(abs(f.x)<1.3&&f.y>-.15&&f.y<1.5){ float t=CLK*2.3+float(i)*7., wv=(n1(f.y*3.2-t)-.5)*.6*f.y+(n1(f.y*7.-t*1.9+f.x*2.)-.5)*.26, b2=1.-smoothstep(.0,1.,abs(f.x+wv)/(.72*(1.-pow(max(f.y,0.),.8)*.86)+.02)), v=b2*smoothstep(-.15,.08,f.y)*smoothstep(1.35,.25,f.y+n1(f.x*4.+t)*.35), g=min(1.,q.w*1.4); col+=g*(vec3(1.,.36,.06)*pow(v,.8)*1.6+vec3(1.,.74,.34)*pow(v,2.4)*2.6); } }
      // a ball of light that opens through the whole room
      float wd=length(vec3(W.xy,60.)-P), ring=W.w*exp(-pow((wd-W.z)/(40.+W.z*.11),2.)), wake=W.w*smoothstep(W.z,W.z*.2,wd)*.55; vec3 wl=normalize(vec3(W.xy,90.)-P); col+=rock*mix(warm,hot,.4)*(ring*3.2+wake*1.5)*(.3+.7*max(dot(n,wl),0.))*(.4+.6*ao);
      // crystal: it lets your light through and throws it back in pieces
      if(mat>3.5&&mat<4.5){ float h0=al*1.4; vec3 tint=mix(vec3(.50,.72,1.),vec3(1.,.70,.94),fract(h0*5.7)); float thru=pow(max(dot(-ld,normalize(V+n*.6))*.5+.5,0.),2.5), fr=pow(1.-max(dot(n,V),0.),2.6), fc=pow(max(dot(n,hv),0.),18.);
        float a4=glow/(1.+pow(d/(L.z*1.5),2.)*1.9); // it gathers light from further away than stone does
        col=tint*cool*(.55+1.9*fr)*(.35+.65*ao)*(.45+h0*.75)+tint*mix(vec3(1.),hot,.42)*a4*(thru*1.15*(.25+.85*h0)+dif*1.05*h0+fr*.35)*(.4+.6*ao)+vec3(1.,.95,.86)*a4*fc*2.8+tint*(ring*4.2+wake*1.8)*(.3+h0*.9)*(.4+.65*fr+.5*thru); }
      // still water: it shows the room upside down, until a drop or a wave of light runs over it
      if(mat>4.5){ vec2 w1=vec2(P.x-W.x,P.z-60.), w2=P.xz-DROP.xy; float r1=length(w1)+1., r2=length(w2)+1., e1=W.w*exp(-pow((r1-W.z)/(50.+W.z*.10),2.))*sin((r1-W.z)*.15)*.17, e2=DROP.w*exp(-pow((r2-DROP.z)/42.,2.))*sin((r2-DROP.z)*.21)*.22;
        vec2 kk=vec2(n1(P.x*.012+n1(P.z*.021)*3.)-.5,n1(P.z*.016+9.)-.5)*.030+w1/r1*e1+w2/r2*e2; vec3 wn=normalize(vec3(kk.x,-1.,kk.y)), rv=reflect(-V,wn), c2=vec3(0.); float F=pow(1.-max(dot(V,wn),0.),3.);
        if(rv.z<-.01){ float t=-P.z/rv.z; vec3 Q=P+rv*t; for(int i=0;i<2;i++){ float zz=dep(texture2D(A,uvOf(clamp(scr(Q),vec2(1.),R-1.)))); t=clamp((zz-P.z)/rv.z,0.,3000.); Q=P+rv*t; } vec2 sq=scr(Q); vec4 a2=texture2D(A,uvOf(clamp(sq,vec2(1.),R-1.))), b2=texture2D(B,uvOf(clamp(sq,vec2(1.),R-1.))); vec3 n3=vec3(a2.xy*2.-1.,0.); n3.z=sqrt(max(0.,1.-dot(n3.xy,n3.xy))); vec3 l3=Lp-Q; float dd=length(l3), a3=glow/(1.+pow(dd/(L.z*.86),2.)*3.4);
          c2=b2.y*(cool*(.30+.5*b2.x)*b2.x+mix(warm,hot,.4)*a3*(max(dot(n3,l3/dd),0.)*2.4+.12)); float r3=exp(-pow((length(vec3(W.xy,60.)-Q)-W.z)/(40.+W.z*.11),2.))*W.w; c2+=b2.y*mix(warm,hot,.4)*r3*2.4; c2*=smoothstep(-40.,60.,sq.y);
          if(SA>.01&&P.z>47.){ vec3 Qs=P+rv*((46.-P.z)/rv.z); float s2=slab(scr(vec3(Qs.xy,46.))); c2=mix(c2,vec3(.010,.011,.014)+warm*glow*.10*smoothstep(-15.,-1.,s2),smoothstep(2.,-2.,s2)*SA); } }
        c2+=hot*glow*(pow(max(dot(rv,ld),0.),220.)*5.+pow(max(dot(rv,ld),0.),26.)*.16); col=vec3(.0035,.0075,.012)*(1.+DEEP*-.3)+c2*(.42+.58*F)+hot*ring*.05; }
      // what you know glows in the rock
      float vn=b.z*(1.-step(.5,mat)), on=clamp(KN*1.3+ring*2.+wake*.8,0.,2.2); col+=on*(mix(warm,hot,.45)*smoothstep(.82,1.,vn+.04)*1.5+warm*pow(vn,4.)*.4);
      // who stands here
      if(FQ.w>.01){ vec2 q=C.xy+(p0-C.xy)*(C.z-FP.w)/C.z, u=fig(q); if(inn(u)>.5&&FP.w>z){ vec4 f=texture2D(F,u), f2=texture2D(F2,u); float mk=f2.y; vec3 fn=vec3(f.xy*2.-1.,0.); fn.xy=mat2(cos(FQ.x),sin(FQ.x),-sin(FQ.x),cos(FQ.x))*fn.xy; fn.z=sqrt(max(.02,1.-dot(fn.xy,fn.xy)));
          float ds=n1(u.x*37.+n1(u.y*31.)*7.)*.6+hash(floor(u*190.))*.4, robe=f.z*(1.-mk)*smoothstep(ds-.06,ds+.10,FQ.y*1.2-.04)*(1.-smoothstep(.80,.975,u.y)); vec3 Q=vec3(q,FP.w+f2.z*70.), tf=Lp-Q; float df=length(tf); vec3 lf=tf/df; float fa=glow/(1.+pow(df/(L.z*1.15),2.)*2.6), w2=max(dot(fn,lf),0.), rim=pow(1.-fn.z,2.2);
          vec3 fam=FH.xyz; vec3 rc=vec3(.012,.010,.016)*(1.+fn.y*-.5)+vec3(.15,.105,.085)*mix(warm,hot,.4)*fa*w2*2.2+cool*.045*(.3+.7*fn.z)+fam*rim*(.07+.34*FH.w)+warm*rim*fa*max(0.,dot(fn,lf)+.3)*.55; float wr=exp(-pow((length(vec3(W.xy,60.)-Q)-W.z)/(60.+W.z*.11),2.))*W.w; rc+=hot*wr*(.25*w2+rim);
          float hb=.5+.5*max(dot(fn,normalize(lf+vec3(0.,0.,1.))),0.); vec3 mc=vec3(.92,.86,.77)*f.w; mc=mc*(cool*1.25*(.5+.5*fn.z)+fam*FH.w*.10+mix(warm,hot,.72)*fa*(w2*1.75+.05)+hot*wr*1.3)+hot*pow(hb,30.)*fa*.35*f.w; mc*=.55+.45*smoothstep(.0,.5,fn.z);
          vec3 au=vec3(1.,.60,.23)*(.35+.65*f.w); float hq=max(dot(fn,normalize(lf+vec3(0.,0.,1.))),0.); mc=mix(mc,au*(cool*1.7*(.25+.75*fn.z)+mix(warm,hot,.55)*fa*(w2*1.35+.07))+hot*fa*(pow(hq,10.)*.42+pow(hq,70.)*1.7)+au*hot*wr*1.5+fam*FH.w*.04,f2.w); // tarnished brass: it glints where the lantern finds it
          float ct=1.-FQ.z*.74, ck=smoothstep(ct-.10,ct+.05,f2.x)*step(.01,FQ.z); mc=mix(mc,fam*(.16+FH.w*.75),ck); // the breaks open one after the other, and his own light leaks out
          vec3 fc=mix(rc,mc,mk); float cov=max(robe,mk*f.z)*FQ.w; cov*=mix(1.,smoothstep(-40.,10.,FL+24.-q.y),.0);
          col=mix(col,fc,cov);
          for(int i=0;i<2;i++){ vec4 e=EY[i]; if(e.z<=0.) continue; vec2 v=(u-e.xy-GZ.xy*e.zw*.42); v.x*=.981; float ry=e.w*max(.04,GZ.z), r=length(v/vec2(e.z,ry)), dim=(i==1&&FQ.z>.5)?.45:1., op=smoothstep(0.,.25,GZ.z)*FQ.w*dim; col+=mk*op*fam*smoothstep(1.05,.55,r)*1.9+mk*op*vec3(1.)*smoothstep(.5,.12,r)*1.8; } }
        // eyes shine out of the dark
        vec2 ug=fig(C.xy+(p0-C.xy)*(C.z-FP.w)/C.z); for(int i=0;i<2;i++){ vec4 e=EY[i]; if(e.z<=0.) continue; vec2 v=ug-e.xy; col+=FH.xyz*FQ.w*GZ.z*(.05+.26*FH.w)*exp(-dot(v,v)*150.)*((i==1&&FQ.z>.5)?.4:1.); } }
      if(mat>2.5&&mat<3.5) col/=1.+dot(col,vec3(1.))*5.; // names stand on the plinth: it takes the colour of your light, but never its full strength
      // the slate: smooth and dark, because you read on it. Its edge is broken stone and catches the light
      float sd=SA>.01?slab(px):99.; if(sd<1.){ float cov=SA*smoothstep(1.,-.6,sd), ed=smoothstep(-13.,-1.,sd); vec2 g=vec2(slab(px+vec2(1.5,0.))-slab(px-vec2(1.5,0.)),slab(px+vec2(0.,1.5))-slab(px-vec2(0.,1.5)))/3.; vec4 tb=texture2D(B,uvOf(px*.35+R*.3)); vec3 sn=normalize(vec3(g*ed*1.5,1.)); vec3 Q=vec3(px,46.), tl=vec3(L.xy,130.)-Q; float dl=length(tl); float la=glow/(1.+pow(dl/(L.z*.8),2.)*3.);
        float df=max(dot(sn,tl/dl),0.); vec3 sc=vec3(.0205,.0218,.0268)*(.62+.38*n1(px.y*.021+n1(px.x*.013)*4.)+.42*tb.y); sc+=vec3(.034,.0185,.0066)*la*df*(.7+.6*tb.y); sc+=warm*la*ed*pow(max(dot(sn,normalize(tl/dl+vec3(0.,0.,1.))),0.),6.)*df*.30+vec3(.05,.06,.085)*ed*max(0.,-g.y)*.8*TINT; float rl=length(vec2(W.x,W.y)-px); sc+=warm*W.w*(exp(-pow((rl-W.z)/(40.+W.z*.11),2.))*.10*(1.-smoothstep(200.,900.,rl))+ed*.25*exp(-pow((rl-W.z)/90.,2.))); col=mix(col,sc,cov); }
      // dust near the flame, mist on the floor
      vec2 gd=(px+vec2(0.,-CLK*9.))/74., ci=floor(gd); float r=hash(ci+3.1); vec2 at2=vec2(hash(ci+.7),hash(ci+5.3)); float mt=smoothstep(.012+.016*hash(ci+1.9),.0,length(fract(gd)-.12-.76*at2))*step(.52,r)*(sd>0.?1.:0.); col+=hot*mt*glow*.6*exp(-pow(length(px-L.xy)/(L.z*.85),2.))*(1.-smoothstep(1.,1.3,ZM.x));
      col+=(sd>0.?1.:.0)*warm*glow*.055*exp(-length(px-L.xy)/(L.z*.55)); float ms=smoothstep(FL-90.,FL+130.,P.y)*n1(px.x*.006+CLK*.05+n1(px.y*.011)*3.); col+=(sd>0.?1.:0.)*(cool*.10+warm*at*.05)*ms*(1.-FQ.w*.4);
      vec2 vg=(px/R-.5)*vec2(1.05,1.); col*=1.-.62*smoothstep(.34,.86,length(vg)); col*=FADE; col=1.-exp(-col*1.55); col+=(hash(gl_FragCoord.xy+CLK)-.5)/210.; gl_FragColor=vec4(col,1.);
    }`;

  // Stone edges: the picture is lit into a texture first, then every hard step between a light and a dark pixel is softened along the edge (FXAA).
  const EDGE = `precision highp float; uniform sampler2D I; uniform vec2 P;
    void main(){ vec2 u=gl_FragCoord.xy*P; const vec3 l=vec3(.299,.587,.114); vec3 m=texture2D(I,u).xyz; float a=dot(texture2D(I,u-P).xyz,l), b=dot(texture2D(I,u+vec2(P.x,-P.y)).xyz,l), c=dot(texture2D(I,u+vec2(-P.x,P.y)).xyz,l), d=dot(texture2D(I,u+P).xyz,l), e=dot(m,l), lo=min(e,min(min(a,b),min(c,d))), hi=max(e,max(max(a,b),max(c,d)));
      if(hi-lo<max(.018,hi*.10)){ gl_FragColor=vec4(m,1.); return; }
      vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); g=clamp(g/(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03125,.0078)),-8.,8.)*P;
      vec3 s=.5*(texture2D(I,u-g/6.).xyz+texture2D(I,u+g/6.).xyz), w=s*.5+.25*(texture2D(I,u-g*.5).xyz+texture2D(I,u+g*.5).xyz); float q=dot(w,l); gl_FragColor=vec4(q<lo||q>hi?s:w,1.); }`;

  let gl = null, rockTex = null, pE = null, UE = {}, lit = null, pC = {}, pL = null, UL = {}, set = [null, null], live = 0, size = [0, 0, 1], cur = null, job = null, figs = new Map(), softTex = null, blank = null;
  const f32 = (a) => new Float32Array(a);

  // make(source, then): js/scene.js builds a program without holding up the page, and calls then when it is ready. The doors come first.
  // ready(): some kind of room can now be drawn.
  ST.build = function (g, rock, make, ready) {
    gl = g; rockTex = rock; ST.ok = false; pC = {}; pL = null; set = [null, null]; size = [0, 0, 1]; cur = null; job = null; figs.forEach((x) => { x.tex = null; });
    const all = (p, l) => { const o = { p }; l.split(' ').forEach((k) => { o[k] = gl.getUniformLocation(p, k); }); return o; }, some = () => { ST.ok = !!(softTex && pL); if (ST.ok) ready(); };
    pE = null; lit = null; make(EDGE, (p) => { pE = p; UE = all(p, 'I P'); });
    softTex = null; make(SOFT, (p) => { soft(p); some(); }); make(LIT, (p) => { pL = p; UL = all(p, 'A B F F2 R S FL DP DEEP FADE CLK KN SMK TINT C ZM FIRE L W D SL DL SA PB DROP FP FQ EY FH GZ'); some(); });
    [1, 0, 2, 3, 4, 5, 6, 7].forEach((k) => make(CARVE(k), (p) => { pC[k] = all(p, 'T Q R S FL CE SD PASS DP C SI D PL DK'); some(); }));
  };
  ST.can = (k) => ST.ok && !!pC[k];
  ST.ready = () => ST.ok && Object.keys(pC).length === 8;
  function soft(pS) {
    blank = tex(1, 1, new Uint8Array([128, 128, 0, 0]));
    softTex = tex(512, 512, null, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, softTex, 0); gl.viewport(0, 0, 512, 512); gl.useProgram(pS); gl.uniform1f(gl.getUniformLocation(pS, 'N'), 512); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
  }
  function tex(w, h, data, smooth) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const f = smooth ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null); return t; }
  function target(w, h) { return [0, 1].map(() => { const t = tex(w, h), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f }; }); }
  function resize(w, h, s) {
    if (size[0] === w && size[1] === h && size[2] === s) return; size = [w, h, s];
    set.forEach((x) => { if (x) x.g.forEach((q) => { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }); }); set = [null, null]; cur = null; job = null;
  }

  // ---------- a room is carved in strips, so that no single frame is long ----------
  const STRIPS = 10;
  // spec: { key, kind, fl, ce, si: [left, right], cx, cy, doors: [[x, foot, half width, height]], dp, seed }
  ST.carve = function (spec, w, h, s, now) {
    resize(w, h, s); const k = spec.key + '|' + w + 'x' + h + '@' + s; if (cur && cur.k === k && !job) return true; if (job && job.k === k) { if (now) finish(); return !job; }
    const i = 1 - live; if (!set[i]) set[i] = { g: target(Math.round(w * s), Math.round(h * s)) }; job = { k, spec, i, at: 0 }; if (now || (!cur && now !== null)) { finish(); return true; } return false; // now === null: in the background, even if no room stands yet
  };
  function step() {
    if (!job) return; const o = job.spec, UC = pC[o.kind], g = set[job.i].g, w = Math.round(size[0] * size[2]), h = Math.round(size[1] * size[2]), y0 = Math.floor((h * job.at) / STRIPS), y1 = Math.floor((h * (job.at + 1)) / STRIPS);
    gl.useProgram(UC.p); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, w, y1 - y0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rockTex); gl.uniform1i(UC.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, softTex); gl.uniform1i(UC.Q, 1); gl.activeTexture(gl.TEXTURE0); gl.uniform3fv(UC.PL, f32(o.plinth || [0, 0, 0])); gl.uniform2f(UC.R, size[0], size[1]); gl.uniform1f(UC.S, size[2]);
    gl.uniform1f(UC.FL, o.fl); gl.uniform1f(UC.CE, o.ce); gl.uniform1f(UC.SD, o.seed); gl.uniform3fv(UC.DK, f32(o.dk || [0, 0, 0])); gl.uniform1f(UC.DP, o.dp); gl.uniform3f(UC.C, o.cx, o.cy, 1000); gl.uniform2f(UC.SI, o.si[0], o.si[1]); gl.uniform4fv(UC.D, doorArr(o));
    for (let p = 0; p < 2; p++) { gl.bindFramebuffer(gl.FRAMEBUFFER, g[p].f); gl.uniform1f(UC.PASS, p); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); if (++job.at >= STRIPS) { live = job.i; cur = { k: job.k, spec: o }; job = null; }
  }
  const doorArr = (o) => { const a = f32(12); (o.doors || []).slice(0, 3).forEach((d, i) => a.set(d, i * 4)); return a; };
  function finish() { while (job) step(); }
  ST.step = function (n, hold) { for (let i = 0; i < (n || 1) && job && !(hold && job.at >= STRIPS - 1); i++) step(); return !!job; }; // hold: leave the last strip, so the old room stays on screen until you are through the door
  ST.busy = () => !!job;
  ST.room = () => cur && cur.spec;

  // ---------- the figure: a mask from the art kit, pressed into relief ----------
  function blur(src, w, h, r) { // three box blurs are a good bell curve
    let a = src, b = new Float32Array(w * h); r = Math.max(1, Math.round(r)); const n = 2 * r + 1;
    for (let k = 0; k < 2; k++) {
      for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      const c = new Float32Array(w * h); for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } } a = c;
    }
    return a;
  }
  const FW = 416, FH = 424;
  ST.figure = function (key, level, done) {
    const id = key + ':' + (level || 0); let f = figs.get(id);
    if (f) { figs.delete(id); figs.set(id, f); if (!f.ready && done) f.wait.push(done); return f; } // the last one used is the last to go
    f = { id, ready: false, eyes: [], hue: [1, 0.8, 0.3], wait: done ? [done] : [] }; figs.set(id, f);
    if (figs.size > 8) { const k = figs.keys().next().value, o = figs.get(k); if (o.tex && gl) o.tex.forEach((t) => gl.deleteTexture(t)); o.tex = null; figs.delete(k); } // still on screen? then ST.draw puts it back on the card
    const over = () => { const l = f.wait; f.wait = []; l.forEach((d) => d(f)); };
    const L = M.art.layers(key, level || 0), img = new Image(), P = [L.body, L.shape, L.mask, L.crack, L.rise, L.cut, L.line, L.gold], K = P.length;
    f.eyes = L.eyes; f.hue = L.hue; f.face = L.face;
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = FW * K; cv.height = FH; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, FW * K, FH); let d; try { d = x.getImageData(0, 0, FW * K, FH).data; } catch (e) { over(); return; }
      const N = FW * FH, pan = (k) => { const o = new Float32Array(N); for (let y = 0; y < FH; y++) for (let q = 0; q < FW; q++) { const i = (y * FW * K + k * FW + q) * 4; o[y * FW + q] = (d[i] * d[i + 3]) / 65025; } return o; };
      // A fifth of a second of work in all. In small pieces, so that no frame has to wait for more than one of them.
      let body, shape, mask, crack, gold, rise, cut, line, r1, r2, c1, l1, g1, b1, b2, b3, m1, m2, m3, wide, spots; const H = new Float32Array(N), px = new Uint8Array(N * 4), p2 = new Uint8Array(N * 4), B = (a, r) => blur(a, FW, FH, r), rows = (a, b, f) => { for (let y = Math.round(FH * a); y < Math.round(FH * b); y++) for (let q = 0; q < FW; q++) f(y * FW + q, q, y); };
      const press = (i, q, y) => { const u = (q / FW - 0.5) * 2, v = y / FH, fold = Math.sin(u * 15 / (0.42 + v * 0.75) + Math.sin(v * 7) * 0.8) * 0.5 + Math.sin(u * 31 / (0.5 + v * 0.7) + 2 + v * 5) * 0.25; H[i] = 60 * (b1[i] * 0.16 + b2[i] * 0.34 + b3[i] * 0.5) + fold * 3.4 * Math.max(0, v - 0.28) * b1[i] * (1 - m2[i]) + 13 * m1[i] + 15 * m2[i] + 16 * m3[i] + 11 * r1[i] + 13 * r2[i] - 19 * c1[i] - 5.5 * l1[i] + 6 * g1[i]; };
      // Old bone: dark where nothing ever rubbed it, pale on the edges that stand out, and never quite even.
      const age = (i) => { if (!mask[i]) return; const e = H[i] - wide[i]; mask[i] *= Math.max(0.2, Math.min(1.12, 0.84 + (e < 0 ? e * 0.060 : e * 0.035) + (spots[i] - 0.5) * 3.2)) * (1 - 0.35 * Math.min(1, l1[i] * 1.6)); };
      const write = (i, q, y) => { const gx = H[y * FW + Math.max(0, q - 1)] - H[y * FW + Math.min(FW - 1, q + 1)], gy = H[Math.max(0, y - 1) * FW + q] - H[Math.min(FH - 1, y + 1) * FW + q], l = Math.hypot(gx, gy, 1.5); px[i * 4] = (gx / l) * 127 + 128; px[i * 4 + 1] = (gy / l) * 127 + 128; px[i * 4 + 2] = Math.max(body[i], shape[i]) * 255; px[i * 4 + 3] = Math.min(255, mask[i] * 230); p2[i * 4 + 3] = gold[i] * 255; p2[i * 4] = crack[i] * 255; p2[i * 4 + 1] = shape[i] * 255; p2[i * 4 + 2] = Math.min(255, H[i] * 2.4); };
      const work = [() => { body = pan(0); shape = pan(1); mask = pan(2); crack = pan(3); }, () => { rise = pan(4); cut = pan(5); line = pan(6); gold = pan(7); d = null; }, () => { b1 = B(body, 5); b2 = B(body, 15); }, () => { b3 = B(body, 34); m1 = B(shape, 2); }, () => { m2 = B(shape, 9); m3 = B(shape, 24); }, () => { r1 = B(rise, 3); r2 = B(rise, 9); }, () => { c1 = B(cut, 6); l1 = B(line, 1); g1 = B(gold, 2); }, () => rows(0, 0.5, press), () => rows(0.5, 1, press),
        () => { const rn = M.makeRng(M.hashStr(id)); wide = B(H, 9); spots = B(Float32Array.from({ length: N }, () => rn.next()), 5); rows(0, 1, age); }, () => rows(0, 0.5, write), () => { rows(0.5, 1, write); f.px = [px, p2]; f.ready = true; over(); }];
      const next = () => { const wait = M.trip && M.trip.busy(); if (!wait) work.shift()(); if (work.length) setTimeout(next, wait ? 90 : 0); }; next(); // not in the middle of a fall
    };
    img.onerror = over;
    img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + FW * K + '" height="' + FH + '" viewBox="0 0 ' + 104 * K + ' 106">' + P.map((s, i) => '<svg x="' + i * 104 + '" y="0" width="104" height="106" viewBox="-2 -8 104 106">' + s + '</svg>').join('') + '</svg>');
    return f;
  };
  // A small picture of a figure for the page: the relief under one warm light, without the graphics card. state: full, wounded or dead.
  const pics = new Map(), wants = [];
  ST.portrait = function (key, level, state, done) {
    const id = key + ':' + level + ':' + (state === 'dead' ? 'd' : 'f'), have = pics.get(id); if (have) { if (typeof have === 'string') done(have); else have.push(done); return; }
    pics.set(id, [done]); wants.push([id, key, level, state === 'dead']); if (wants.length === 1) setTimeout(paint, 30);
  };
  const pow = (n) => Float32Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, n)), SHINE = [pow(18), pow(12), pow(60), Uint8Array.from({ length: 1024 }, (_, i) => Math.round(255 * Math.pow(1 - Math.exp((-i / 256) * 1.5), 1 / 1.25)))];
  function paint() { // one at a time, so that a wall of masks never blocks the page
    if (!wants.length) return; if (M.trip && M.trip.busy()) { setTimeout(paint, 1200); return; } /* it takes a tenth of a second: not in the middle of a fall */ const [id, key, level, dead] = wants[0], go = (f) => {
      if (!f.px) { pics.delete(id); wants.shift(); if (wants.length) setTimeout(paint, 12); return; } // no picture: the drawing stays
      const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const x = cv.getContext('2d', { willReadFrequently: true }) /* in main memory: reading it back from a busy graphics card stopped the page for half a second */, im = x.createImageData(FW, FH), o = im.data, a = f.px[0], b = f.px[1], h = f.hue.map((v) => Math.pow(v, 0.6) * (dead ? 0.05 : 0.34)), wm = dead ? [0.34, 0.35, 0.37] : [1, 0.86, 0.64], [P18, P12, P60, TONE] = SHINE, gs = dead ? 0.15 : 1, gb = dead ? 0.4 : 1, ss = dead ? 0.035 : 0.35;
      const part = (from, to) => { for (let i = from; i < to; i += 4) { // plain numbers and tables: this runs 176,000 times for each mask
        const al = a[i + 2] / 255; if (!al) continue; const nx = a[i] / 127.5 - 1, ny = a[i + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny)), mk = b[i + 1] / 255, alb = a[i + 3] / 255, au = b[i + 3] / 255;
        const k = Math.max(0, nx * -0.42 + ny * -0.58 + nz * 0.70), c = Math.max(0, nx * 0.62 + ny * 0.30 + nz * 0.45), rim = (1 - nz) * (1 - nz), t = Math.min(255, (k * 255) | 0), sp = P18[t] * ss * alb, w = 0.10 + 0.95 * k, cl = c * 0.55, g1 = gb * (0.06 + 0.5 * k + 0.10 * c), g2 = (P12[t] * 0.4 + P60[t] * 0.9) * gs, kr = k * 0.55, r1 = 1 - mk, u1 = 1 - au;
        const R = (0.016 + 0.10 * kr + h[0] * rim) * r1 + ((alb * (wm[0] * w + 0.10 * cl) + sp) * u1 + au * (g1 + g2)) * mk, G2 = (0.013 + 0.065 * kr + h[1] * rim) * r1 + ((alb * (wm[1] * w + 0.14 * cl) + sp) * u1 + au * (0.60 * g1 + 0.80 * g2)) * mk, B2 = (0.022 + 0.045 * kr + h[2] * rim) * r1 + ((alb * (wm[2] * w + 0.24 * cl) + sp) * u1 + au * (0.23 * g1 + 0.46 * g2)) * mk;
        o[i] = TONE[Math.min(1023, (R * 256) | 0)]; o[i + 1] = TONE[Math.min(1023, (G2 * 256) | 0)]; o[i + 2] = TONE[Math.min(1023, (B2 * 256) | 0)]; o[i + 3] = 255 * al * (dead ? 0.34 + 0.6 * mk : 1);
      } };
      part(0, FW * (FH / 2) * 4); setTimeout(() => { part(FW * (FH / 2) * 4, FW * FH * 4);
      x.putImageData(im, 0, 0); const url = cv.toDataURL('image/webp', 0.92), l3 = pics.get(id); pics.set(id, url); l3.forEach((d) => d(url)); wants.shift(); if (wants.length) setTimeout(paint, 12); }, 0);
    };
    const f = ST.figure(key, level, go); if (f.ready) go(f);
  }
  function upload(f) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); f.tex = f.px.map((p) => tex(FW, FH, p, true)); }

  // ---------- a frame ----------
  // o: { L: [x, y, r, strength], W: wave, deep, fade, zoom: [k, x, y], clk, known, tint, doors: [[lit, red]...], slab: [x, y, w, h], slabA, fire, fig: { f, x, y, h, z, tilt, robe, crack, there, heat, gx, gy, lid } }
  ST.draw = function (o) {
    if (!cur) return false; if (o.fig && o.fig.f && o.fig.f.px && !o.fig.f.tex) upload(o.fig.f); // its first frame, or the graphics card was lost and came back
    const g = set[live].g, r = cur.spec, F = o.fig && o.fig.there > 0.01 && o.fig.f && o.fig.f.tex ? o.fig : null, bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    gl.useProgram(pL); bind(1, g[1].t); bind(2, F ? F.f.tex[0] : blank); bind(3, F ? F.f.tex[1] : blank); bind(0, g[0].t); gl.uniform1i(UL.A, 0); gl.uniform1i(UL.B, 1); gl.uniform1i(UL.F, 2); gl.uniform1i(UL.F2, 3);
    gl.uniform2f(UL.R, size[0], size[1]); gl.uniform1f(UL.S, size[2]); gl.uniform1f(UL.FL, r.fl); gl.uniform1f(UL.DEEP, o.deep); gl.uniform1f(UL.FADE, o.fade); gl.uniform1f(UL.CLK, o.clk % 1000); gl.uniform1f(UL.KN, o.known); gl.uniform1f(UL.TINT, o.tint == null ? 1 : o.tint);
    gl.uniform3f(UL.C, r.cx, r.cy, 1000); gl.uniform3fv(UL.ZM, f32(o.zoom || [1, 0, 0])); gl.uniform3fv(UL.FIRE, f32([r.fire ? r.fire[0] : 0, r.fire ? r.fire[1] : 0, r.fire ? o.fire || 0 : 0])); gl.uniform4fv(UL.L, f32(o.L)); gl.uniform4fv(UL.W, f32(o.W)); gl.uniform4fv(UL.D, r.kind === 1 || r.kind === 7 ? doorArr(r) : f32(12)); gl.uniform4fv(UL.PB, r.kind === 6 ? f32(r.doors.flatMap((q, i) => [q[0], q[1], q[2], (o.bowls && o.bowls[i]) || 0])) : f32(12)); gl.uniform4fv(UL.DROP, f32(o.drop || [0, 0, 0, 0]));
    const dl = f32(12); (o.doors || []).slice(0, 3).forEach((d, i) => dl.set(d, i * 4)); gl.uniform4fv(UL.DL, dl); gl.uniform4fv(UL.SL, f32(o.slab || [0, 0, 1, 1])); gl.uniform1f(UL.SA, o.slabA || 0);
    if (F) { const e = f32(8); F.f.eyes.slice(0, 2).forEach((q, i) => e.set(q, i * 4)); gl.uniform4f(UL.FP, F.x, F.y, F.h, F.z); gl.uniform4f(UL.FQ, F.tilt, F.robe, F.crack, F.there); gl.uniform4fv(UL.EY, e); gl.uniform4f(UL.FH, F.f.hue[0], F.f.hue[1], F.f.hue[2], F.heat); gl.uniform3f(UL.GZ, F.gx, F.gy, F.lid); } else { gl.uniform4f(UL.FQ, 0, 0, 0, 0); gl.uniform4fv(UL.EY, f32(8)); }
    const soften = pE && !ST.raw; if (soften) { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; if (!lit || lit.w !== w || lit.h !== h) { if (lit) { gl.deleteTexture(lit.t); gl.deleteFramebuffer(lit.f); } gl.activeTexture(gl.TEXTURE0 + 4); const t = tex(w, h, null, true), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); lit = { t, f, w, h }; } gl.bindFramebuffer(gl.FRAMEBUFFER, lit.f); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (soften) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pE); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lit.t); gl.uniform1i(UE.I, 0); gl.uniform2f(UE.P, 1 / lit.w, 1 / lit.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.activeTexture(gl.TEXTURE0); return true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
