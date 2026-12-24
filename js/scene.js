/* Margin of Error — the scene: rock, and the light you carry. One idea: amber is what you know.
   A rock wall is made once, on the graphics card, as a texture (bumps, veins, height). After that a frame is only lighting,
   which is cheap. The lantern is your bet: a hunch is a small light, Certain a big one. A right answer sends a ring of light
   through the rock and the veins glow as it passes. A miss puts the light out.

   Power rule (tests/stage.js checks it): nothing runs while you solve. A change animates for about a second, then the last frame
   stays on screen and no timer is left. Between problems the flame may flicker, at 12 fps and only around the lamp, while music plays or for a few
   seconds after a click or a key. Without WebGL, on a slow (software) renderer or with motion off, CSS draws a plain glow or the
   scene jumps to its end state. */
(function (G) {
  'use strict';
  const M = G.MOE, SC = (M.scene = { ok: false, calm: false });
  const $ = (q) => document.querySelector(q), MAXB = 12;

  // ---------- the rock, drawn once into a tiling texture: normal x, normal y, vein, height ----------
  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const ROCK = `precision highp float; uniform float N;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    vec2 hash2(vec2 p){ float n=hash(p); return vec2(n,hash(p+n+7.7)); }
    float noise(vec2 x,vec2 per){ vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.);
      float a=hash(mod(i,per)),b=hash(mod(i+vec2(1,0),per)),c=hash(mod(i+vec2(0,1),per)),d=hash(mod(i+vec2(1,1),per)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
    float fbm(vec2 u,vec2 per){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*noise(u*per,per); u+=.37; per*=2.; a*=.5; } return s; }
    // nearest and second nearest cell, and a tilt that belongs to the cell: flat facets, like split slate
    vec3 cells(vec2 u,vec2 per){ vec2 x=u*per,i=floor(x),f=fract(x); float d1=9.,d2=9.,tl=0.; for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){ vec2 g=vec2(k,y),id=mod(i+g,per),o=hash2(id),q=g+o-f; float d=dot(q,q); if(d<d1){d2=d1;d1=d;tl=dot(q,hash2(id+9.1)-.5)+(hash(id+4.4)-.5)*.35;}else if(d<d2)d2=d; } return vec3(sqrt(vec2(d1,d2)),tl); }
    float height(vec2 u){ vec2 w=u+.03*vec2(fbm(u,vec2(4.)),fbm(u+.5,vec2(4.)));
      float beds=fbm(w,vec2(2.,12.)), lumps=fbm(w,vec2(4.,5.)); vec3 c=cells(w,vec2(4.,9.)),e=cells(w+.21,vec2(11.,19.)); float grit=fbm(u,vec2(30.));
      return .5*beds+.42*lumps+.62*c.z+.26*e.z+.15*grit-.10*smoothstep(.07,.0,c.y-c.x); }
    float vein(vec2 u){ vec2 w=u+.10*vec2(fbm(u,vec2(3.)),fbm(u+.31,vec2(3.)))+.014*fbm(u,vec2(17.)); vec3 c=cells(w,vec2(3.,4.)),e=cells(w+.13,vec2(7.,8.));
      float big=(1.-smoothstep(0.,.17,c.y-c.x))*smoothstep(.38,.56,fbm(u+.2,vec2(4.))), small=(1.-smoothstep(0.,.15,e.y-e.x))*smoothstep(.47,.62,fbm(u+.7,vec2(4.)))*.82; return max(big,small); }
    void main(){ vec2 u=gl_FragCoord.xy/N; float e=1.3/N,h=height(u); vec2 n=vec2(height(u-vec2(e,0.))-height(u+vec2(e,0.)),height(u-vec2(0.,e))-height(u+vec2(0.,e)))*N/170.;
      gl_FragColor=vec4(clamp(n*.5+.5,0.,1.),vein(u),clamp(h*.72,0.,1.)); }`;

  // ---------- a frame: light on that rock ----------
  const LIGHT = `precision highp float; uniform sampler2D T; uniform vec2 R; uniform float S,D,B,H,X,E,V,Q,F,GY,TX,DW; uniform vec4 L,W,Z; // Z: on a trip, the corner of the view, how close it is, and how far the back of the shaft lags behind
    uniform vec3 A,K; uniform vec2 Y[${MAXB}]; uniform int NB;
    const float TILE=940.;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(hash(vec2(i,3.)),hash(vec2(i+1.,3.)),f); }
    vec4 tex(vec2 p){ vec2 u=p/TILE; if(B<1.) return texture2D(T,u); vec4 s=vec4(0.); for(int i=0;i<7;i++) s+=texture2D(T,u+vec2(0.,(float(i)-3.)*B/TILE/3.5)); return s/7.; }
    void main(){
      vec2 p=Z.xy+vec2(gl_FragCoord.x,R.y*S-gl_FragCoord.y)/S/Z.z; // css pixels, y down
      vec3 warm=vec3(1.,.55,.17), hot=vec3(1.,.80,.46); vec2 to=L.xy-p; float d=length(to), glow=L.w; float home=step(1.,GY);
      float ground=GY+(n1(p.x*.011)-.5)*20.+(n1(p.x*.05)-.5)*7.+(n1(p.x*.31)-.5)*2.;
      vec3 c;
      if(home>.5 && p.y<ground){ // night over the ground
        float t=clamp(p.y/GY,0.,1.); c=mix(vec3(.012,.018,.036),vec3(.052,.075,.118),t*t); c+=vec3(.16,.085,.03)*pow(t,7.)*.75; { vec4 k1=texture2D(T,vec2(p.x/3400.+.13,p.y/1150.+.31)), k2=texture2D(T,vec2(p.x/1500.+.61,p.y/620.+.07)); float cl=smoothstep(.40,.95,k1.w*.75+k2.w*.38)*smoothstep(.04,.42,t); c+=cl*(vec3(.018,.025,.040)*(1.+DW*2.)+vec3(.15,.075,.024)*glow*exp(-d/330.)); } c+=DW*(vec3(.03,.045,.085)+vec3(.46,.17,.20)*pow(t,1.9)*.62+vec3(1.,.44,.14)*pow(t,5.)*.85); // the exam is dawn
        float r1=GY-34.-46.*n1(p.x*.0042+3.)-10.*n1(p.x*.021), r2=GY-10.-40.*n1(p.x*.0075+9.)-7.*n1(p.x*.04+2.);
        c=mix(c,vec3(.03,.043,.066)*(1.+DW*1.6)+vec3(.05,.027,.01)*glow*exp(-d/420.),smoothstep(-1.,1.,p.y-r1)); c=mix(c,vec3(.016,.024,.038)+vec3(.09,.047,.015)*glow*exp(-d/300.),smoothstep(-1.,1.,p.y-r2));
        float mist=exp(-pow((p.y-(GY-30.+10.*n1(p.x*.004+1.)))/30.,2.))*(.45+.9*n1(p.x*.0068+2.)); c+=mist*(vec3(.021,.028,.042)*(1.+DW)+vec3(.30,.145,.045)*glow*exp(-d/290.)); // mist on the hill, with your light in it
        c+=warm*glow*(.5*exp(-d/46.)+.17*exp(-d/170.)+.035*exp(-d/480.)); c+=hot*glow*.12*exp(-abs(ground-p.y)/3.)*exp(-d/210.);
      } else {
        float bend=p.y; vec2 q=vec2(p.x,p.y+D); float lit=V, tone=1., seam=0., deep=clamp(D/2600.,0.,1.);
        if(home>.5){ deep=clamp((p.y-GY)/max(1.,H-GY),0.,1.); float off=0.; lit=0.;
          for(int i=0;i<${MAXB};i++){ if(i>=NB) break; float y=Y[i].x+(n1(p.x*.006+float(i)*7.)-.5)*22.+(n1(p.x*.034+float(i)*3.)-.5)*6.; if(p.y>y){ off=float(i)*317.; lit=Y[i].y; tone=.82+.36*hash(vec2(float(i),1.7)); } seam=max(seam,smoothstep(5.,0.,abs(p.y-y-2.))); }
          q.x+=off; q.y+=off*.7; }
        float inS=0., wall=0., face=1.;
        if(home>.5){ float wob=(n1(p.y*.03)-.5)*9.+(n1(p.y*.19)-.5)*3.; float shaft=max(abs(p.x-X+wob)-E,p.y-Q+60.); float cr=E*1.6; vec2 cv=vec2((p.x-X+wob*.6)/1.4,p.y-Q+cr*.95); float cave=(length(cv)-cr)*.9; float w=min(shaft,cave); // the shaft opens into a hollow where the Warden stands
          w=max(w,p.y-Q); inS=smoothstep(1.5,-1.5,w); wall=exp(-max(w,0.)/8.)*(1.-inS); face=mix(1.,Z.w>0.?.42:.16,inS); q.y-=inS*Z.w; q.x+=inS*140.*step(.001,Z.w); }
        vec4 a=tex(q), b=tex(q*.43+vec2(211.,97.)); vec3 n=normalize(vec3((a.xy*2.-1.)*1.25+(b.xy*2.-1.)*.5,.62)); float h=a.w*.65+b.w*.5;
        vec3 rock=mix(vec3(.36,.355,.37),vec3(.215,.215,.24),deep)*(.30+1.05*h)*tone; rock*=1.-.5*seam;
        // the lantern
        float z=70.+L.z*.16; vec3 ld=normalize(vec3(to,z)); float dif=max(dot(n,ld),0.), at=glow/(1.+pow(d/L.z,2.)*3.2); at*=smoothstep(L.z*4.2,0.,d);
        if(home>.5){ float beam=exp(-pow((p.x-X)/E,2.)*.9); at=mix(at*.75,at*.35+glow*beam*.9*exp(-(p.y-GY)/max(60.,(Q-GY)*.55)),inS); at+=wall*glow*.85*exp(-(p.y-GY)/max(60.,(Q-GY)*.5)); }
        vec3 col=rock*A*(.25+.75*n.z*n.z)*face; col+=rock*warm*dif*at*3.1*face; float sp=pow(max(dot(reflect(-ld,n),vec3(0.,0.,1.)),0.),22.); col+=hot*sp*at*.22*face;
        // a ring of light through the rock, after a right answer
        float wd=length(W.xy-p), ring=W.w*exp(-pow((wd-W.z)/(46.+W.z*.10),2.)), wake=W.w*smoothstep(W.z,W.z*.25,wd)*.42; col+=rock*warm*(ring*2.2+wake*1.1)*(.35+dif); col+=hot*ring*.10;
        // veins: they hold what you know
        float on=clamp(lit*1.2+ring*1.9+wake+at*.10,0.,2.2), pick=smoothstep(.42,.58,texture2D(T,q*.19/TILE+.37).w*.9+.06), vk=mix(a.z,texture2D(T,vec2(q.y,-q.x)*.81/TILE+vec2(.14,.43)).z,pick)*(1.-inS), core=smoothstep(.86,1.,vk+.05*h), halo=vk*vk; if(home>.5) on*=mix(.22,1.,smoothstep(40.,430.,p.x-TX)); col+=on*(mix(warm,hot,.45)*core*1.5+warm*halo*halo*.55+warm*halo*.10); col+=warm*lit*lit*.022*(1.-inS)*(.4+h);
        col+=K*(.35+n.y*-.5)*(.5+h)*face; // a colour in the dark: what waits there
        c=col*smoothstep(ground-1.,ground+1.5,p.y+(1.-home)*1e4);
        if(home>.5){ c+=hot*glow*.55*exp(-abs(p.y-ground)/2.6)*exp(-d/170.); }
      }
      // dust, only close to the flame
      vec2 gd=(p+vec2(0.,D*1.15-F*9.))/74., ci=floor(gd); float r=hash(ci+3.1); vec2 at2=vec2(hash(ci+.7),hash(ci+5.3)); float mt=smoothstep(.012+.016*hash(ci+1.9),.0,length(fract(gd)-.12-.76*at2))*step(.52,r); c+=hot*mt*glow*.55*exp(-pow(d/(L.z*.8),2.))*(1.-step(1.,B));
      c=1.-exp(-c*1.5); if(home>.5) c=mix(c,vec3(.0235,.0275,.0353),smoothstep(H-230.,H-4.,p.y)); c+=(hash(gl_FragCoord.xy+F)-.5)/200.; gl_FragColor=vec4(c,1.);
    }`;

  let cv = null, gl = null, tex = null, pR = null, pL = null, U = {}, W = 0, HH = 0, scale = 1, mode = '', raf = 0, slow = null, lastT = 0, lastTouch = 0, clock = 0;
  const keys = ['x', 'y', 'r', 'i', 'v', 'a', 'kr', 'kg', 'kb'];
  const cur = { x: 600, y: 700, r: 300, i: 0.3, v: 0, a: 0.5, kr: 0, kg: 0, kb: 0, d: 0 }, to = Object.assign({}, cur);
  const RATE = { x: 4.5, y: 4.5, r: 6, i: 7, v: 3, a: 3, kr: 3, kg: 3, kb: 3 };
  let fall = null, wave = null, snuff = null, breath = null, kick = 0, home = null;

  // The graphics driver needs up to five seconds for all these programs in a fresh browser. It works beside the page, and the page shows the
  // plain look until the first ones are ready. A browser remembers them, so this happens once after each update of the game.
  let par = null, jobs = [], asking = 0;
  function make(fs, then) {
    const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); jobs.push({ p, sh, then }); if (!asking) asking = setTimeout(poll, 0);
  }
  function poll() {
    asking = 0; if (!gl || gl.isContextLost()) { jobs = []; return; }
    try { const at = jobs.findIndex((j) => !par || gl.getProgramParameter(j.p, par.COMPLETION_STATUS_KHR)); // one at a time: without the extension this line waits for the driver
      if (at >= 0) { const j = jobs.splice(at, 1)[0]; if (!gl.getProgramParameter(j.p, gl.LINK_STATUS)) { if (gl.isContextLost()) { jobs = []; return; } throw new Error('shader: ' + (gl.getShaderInfoLog(j.sh[1]) || gl.getProgramInfoLog(j.p))); } j.then(j.p); }
      if (jobs.length) asking = setTimeout(poll, at >= 0 ? 0 : 25);
    } catch (e) { jobs = []; SC.off(String(e.message)); }
  }
  function build(done) {
    jobs = []; clearTimeout(asking); asking = 0; pR = pL = null; par = gl.getExtension('KHR_parallel_shader_compile'); const two = () => { if (pR && pL) { rockWall(); done(); } };
    make(ROCK, (p) => { pR = p; two(); }); make(LIGHT, (p) => { pL = p; two(); });
  }
  function rockWall() {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const N = 1024; tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, N, N); gl.useProgram(pR); gl.uniform1f(gl.getUniformLocation(pR, 'N'), N); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); // about one texel per pixel, so no smaller copies are needed
    M.stage.build(gl, tex, make, roomReady);
    gl.useProgram(pL); U = {}; ['T', 'R', 'S', 'D', 'B', 'H', 'X', 'E', 'V', 'Q', 'F', 'GY', 'TX', 'DW', 'L', 'W', 'Z', 'A', 'K', 'Y', 'NB'].forEach((k) => { U[k] = gl.getUniformLocation(pL, k); });
  }
  // A kind of room can be drawn now. If you already stand in one that had to do with the plain look, it comes up around you.
  function roomReady() { if (last && last.room && !stg.on && !trip && SC.ok) SC.sync(last); }
  const moving = () => M.motionOn();

  // ---------- size: the window for a run, the whole picture for home (so it scrolls with the page) ----------
  function size(w, h, abs) {
    const px = Math.min(1.5, G.devicePixelRatio || 1), s = Math.min(px, Math.sqrt(2.6e6 / (w * h)));
    cv.classList.toggle('abs', !!abs);
    if (w === W && h === HH && s === scale) return;
    W = w; HH = h; scale = s; cv.width = Math.round(w * s); cv.height = Math.round(h * s); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  }
  function draw(blur, near) { // near: only a square around the lamp, for the flicker
    if (!gl || !tex || !pL || gl.isContextLost()) return;
    const o = (snuff ? snuff.k : 1) * (breath ? breath.k : 1), flick = 1 + kick * 0.5;
    gl.viewport(0, 0, cv.width, cv.height);
    if (near) { const q = Math.round(cur.r * 1.5 * scale), x = Math.round(cur.x * scale) - q, y = cv.height - Math.round(cur.y * scale) - q; gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, 2 * q, 2 * q); }
    if (stg.on && stg.cur) { drawStage(o * flick); if (near) gl.disable(gl.SCISSOR_TEST); return; }
    ground(home, [cur.x, cur.y, cur.r * (1 + kick * 0.12), Math.max(0, cur.i * o * flick)], cur.a, blur || 0, home ? HH : 0, [0, 0, 1, 0]); if (near) gl.disable(gl.SCISSOR_TEST);
  }
  // The rock with the light on it. g: the ground of home and of a trip (gy, sx, sw, sy, x, dawn, bands), or null for plain rock.
  function ground(g, L, a, blur, H, Z) {
    gl.useProgram(pL); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.T, 0); gl.uniform2f(U.R, W, HH); gl.uniform1f(U.S, scale); gl.uniform1f(U.D, g ? 0 : cur.d); gl.uniform1f(U.B, blur); gl.uniform1f(U.F, clock); gl.uniform1f(U.V, cur.v);
    gl.uniform4fv(U.L, L); gl.uniform4f(U.W, wave ? wave.x : 0, wave ? wave.y : 0, wave ? wave.r : 0, wave ? wave.s : 0); gl.uniform4fv(U.Z, Z); gl.uniform3f(U.A, 0.27 * a, 0.35 * a, 0.52 * a); gl.uniform3f(U.K, g ? 0 : cur.kr, g ? 0 : cur.kg, g ? 0 : cur.kb);
    gl.uniform1f(U.GY, g ? g.gy : 0); gl.uniform1f(U.TX, g ? g.x : 0); gl.uniform1f(U.DW, g ? g.dawn : 0); gl.uniform1f(U.H, H); gl.uniform1f(U.X, g ? g.sx : 0); gl.uniform1f(U.E, g ? g.sw : 1); gl.uniform1f(U.Q, g ? g.sy : 0);
    const b = g ? g.bands : [], arr = new Float32Array(MAXB * 2); b.slice(0, MAXB).forEach((q, i) => { arr[i * 2] = q[0]; arr[i * 2 + 1] = q[1]; }); gl.uniform2fv(U.Y, arr); gl.uniform1i(U.NB, Math.min(MAXB, b.length)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- a trip between the campus and the rooms ----------
  // js/trip.js says what is in view at each moment; this file only draws it. The page has long changed. The next room is carved on the way.
  let trip = null; const stop = (t) => { clearTimeout(t.late); trip = null; };
  SC.can = () => SC.ok && !!gl && !!tex && !!pL && !gl.isContextLost() && moving() && !document.hidden;
  SC.geo = () => home && Object.assign({}, home, { L: [to.x, to.y, to.r, to.i], a: to.a });
  SC.away = false; // set before the page changes, so that the room waits for your arrival
  SC.travel = function (ms, view, free, done) { trip = { t: performance.now(), ms, view, free, done }; trip.late = setTimeout(() => SC.arrive(), ms + 900); /* a window that is hidden draws no frames: arrive all the same */ ask(); };
  SC.arrive = function () { const t = trip; if (!t) return; stop(t); SC.away = false; lastT = 0; t.free(); /* the page gets its scrollbar back before it is measured */ if (stg.wait) { const r = stg.wait; stg.wait = null; M.stage.carve(r.spec, W, HH, scale, true); adopt(r); stg.tr = moving() ? { t: performance.now(), out: 1, in: 900, fade: 0, z0: 1.5 } : null; } else if (last) { mode = last.mode; SC.sync(last); Object.assign(cur, to); } draw(0); t.done(); ask(); };
  function onTrip(now) { const t = trip, k = Math.min(1, Math.max(0, (now - t.t) / t.ms)); size(G.innerWidth, G.innerHeight, false); if (M.stage.busy()) M.stage.step(1); const v = t.view(k); gl.viewport(0, 0, cv.width, cv.height); ground(v.g, v.L, v.a, v.blur, v.H, v.Z); if (k < 1) ask(); else SC.arrive(); }
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  function frame(now) {
    raf = 0; if (!gl) return;
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now; clock += dt;
    if (trip) { onTrip(now); return; }
    let busy = false, blur = 0;
    const look = stg.on && stg.cur && stg.cur.late > now; keys.forEach((k) => { const g = look ? 0 : to[k] - cur[k]; if (look) return; if (Math.abs(g) > (k === 'x' || k === 'y' || k === 'r' ? 0.4 : 0.002)) { cur[k] += g * (1 - Math.exp(-RATE[k] * dt)); busy = true; } else cur[k] = to[k]; });
    if (fall) { const k = Math.min(1, (now - fall.t) / fall.ms), y = fall.from + (fall.to - fall.from) * ease(k); blur = Math.min(110, Math.abs(y - cur.d) * 1.6); cur.d = y; if (k >= 1) { fall = null; blur = 0; } busy = true; }
    if (wave) { const k = (now - wave.t) / wave.ms; if (k >= 1) wave = null; else if (k >= 0) { wave.r = wave.max * (1 - Math.pow(1 - k, 2.2)); wave.s = wave.pow * Math.pow(1 - k, 1.15); } busy = true; }
    if (snuff) { const k = (now - snuff.t) / 1000; snuff.k = k < 0.09 ? 1.35 - k * 14 : k < snuff.hold ? 0.0 : Math.min(1, (k - snuff.hold) / 0.9); if (snuff.k < 0) snuff.k = 0; if (k > snuff.hold + 0.9) snuff = null; busy = true; }
    if (breath) { const k = Math.max(0, (now - breath.t) / breath.ms); breath.k = 1 - 0.8 * Math.pow(Math.min(1, k), 1.7); if (k >= 1.05) breath = null; busy = true; }
    if (kick > 0.01) { kick *= Math.exp(-4.5 * dt); busy = true; } else kick = 0;
    if (stg.on && stageStep(now, dt)) busy = true;
    draw(blur);
    if (busy) ask(); else { lastT = 0; wake(); }
  }
  function ask() { if (!raf && gl && !document.hidden) raf = requestAnimationFrame(frame); }
  function settle() { if (trip) { SC.arrive(); return; } keys.forEach((k) => { cur[k] = to[k]; }); if (fall) cur.d = fall.to; fall = wave = snuff = breath = null; kick = 0; if (stg.on) stageSettle(); draw(0); }

  // ---------- the flame's idle life: 12 fps, never while you solve ----------
  function mayFlicker() {
    if (!gl || gl.isContextLost() || SC.calm || !/^(home|map|end)$/.test(mode) || document.hidden || !moving() || (document.hasFocus && !document.hasFocus())) return false;
    return Date.now() - lastTouch < 5000 || !!(M.audio && M.audio.musicPlaying && M.audio.musicPlaying());
  }
  function flicker() {
    slow = null; if (raf || !mayFlicker()) return;
    clock += 0.08; const lv = M.audio ? M.audio.level() : 0, t = clock * 2.1;
    kick = 0.04 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 3.1 + 1.3) + Math.min(0.22, lv * 1.2); draw(0, !(stg.on && stg.cur && stg.cur.fire)); kick = 0;
    slow = setTimeout(flicker, 80);
  }
  function wake() { if (!slow && !raf && mayFlicker()) slow = setTimeout(flicker, 50); }
  SC.wake = wake; SC.running = () => !!raf || !!slow;

  // ---------- what the game tells the scene ----------
  SC.set = function (o) { Object.assign(to, o); if (!gl) return; if (moving()) ask(); else settle(); };
  SC.fallTo = function (d) { const from = fall ? fall.to : cur.d; if (d === from) return; if (!gl || !moving()) { cur.d = d; fall = null; return; } fall = { from: cur.d, to: d, t: performance.now(), ms: Math.min(1500, 620 + Math.abs(d - cur.d) * 0.55) }; ask(); };
  SC.pulse = function (x, y, pow) { if (!gl || !moving()) return; wave = { x, y, r: 0, s: 0, pow, max: Math.hypot(W, G.innerHeight) * 1.05, t: performance.now(), ms: 1150 + 350 * pow }; ask(); };
  SC.hold = function (ms) { if (!gl || !moving() || ms < 60) return; breath = { t: performance.now(), ms, k: 1 }; ask(); }; // the light draws in until the verdict lets it go
  SC.snuff = function (hold) { if (!gl || !moving()) return; snuff = { k: 1, t: performance.now(), hold }; ask(); };
  const KICK = { pip: 0.16, line: 0.2, toll: 0.7, beacon: 1, chip: 0.35, spawn: 0.9, defeat: 0.9, start: 0.5, rankup: 0.8, tally: 0.12, feat: 0.4, total: 0.4 };
  SC.kick = function (name) { if (!KICK[name] || !gl || !moving()) return; kick = Math.min(1.1, kick + KICK[name]); ask(); };

  // Your lantern goes where you point: between rooms, at the end of a dive and on the quiet screens. Never while you solve.
  const FOLLOW = { map: 1, end: 1, quiet: 1 }, READ = [300, 0.26]; /* on a page you read, the lantern only glows (tests/stage.js measures the words under it) */ let ptr = null, chips = 0;
  SC.preview = function (c) { if (!gl || mode !== 'solve' || !moving()) return; const T = stg.on ? LAMPS : LIGHTS, a = T[chips], b = T[c == null ? chips : c]; to.r = a[0] + (b[0] - a[0]) * 0.7; to.i = a[1] + (b[1] - a[1]) * 0.7; ask(); };

  // Where an element sits on the page, without the entry animation that may be moving it.
  function at(el) { let x = 0, y = 0; for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; }

  // ---------- the rooms (js/stage.js): which one, what stands in it, and how you get there ----------
  // stg.cur is the room on screen, stg.next the one you are walking into. The page changes at once; the picture catches up.
  const stg = { on: false, cur: null, next: null, tr: null };
  const near01 = (a, b, k) => (Math.abs(b - a) < 0.002 ? b : a + (b - a) * k);
  const FIG0 = { tilt: 0, robe: 1, crack: 0, there: 1, heat: 0, lid: 1, dx: 0, dy: 0, k: 1 };
  function drawStage(light) {
    const c = stg.cur, t = stg.tr, f = c.fig, s = f && f.now;
    M.stage.draw({ L: [cur.x, cur.y, cur.r * (1 + kick * 0.12) * (breath ? 0.35 + 0.65 * breath.k : 1), Math.max(0, cur.i * light)], W: wave ? [wave.x, wave.y, wave.r, wave.s] : [0, 0, 0, 0], deep: c.deep, fade: t ? t.fade : 1, zoom: t && t.zoom ? t.zoom : [1, 0, 0], clk: clock, known: cur.v, tint: c.tint,
      doors: c.doors && c.doors.map((d) => [d.now, d.red || 0, 0, 0]), bowls: c.bowls && c.bowls.map((d) => d.now), drop: c.drop && [c.drop.x, c.drop.z, 14 + 620 * c.drop.k, Math.pow(1 - c.drop.k, 1.6)], slab: c.slabNow, slabA: c.slabA || 0, fire: c.fire ? c.fire * (1 + kick * 1.6) : 0,
      fig: f && { f: f.f, x: (f.px == null ? f.x : f.px) + s.dx * f.h / 300, y: (f.py == null ? f.y : f.py) + s.dy * f.h / 300, h: (f.ph == null ? f.h : f.ph) * s.k, z: f.z, tilt: s.tilt, robe: s.robe, crack: s.crack, there: s.there, heat: s.heat, gx: f.gx || 0, gy: f.gy || 0, lid: s.lid } });
  }
  function adopt(c) { // the new room takes the place of the old one
    stg.cur = c; if (c.doors) c.doors.forEach((d) => { d.now = d.lit; }); if (c.bowls) c.bowls.forEach((d) => { d.now = d.lit; }); if (c.water && moving()) c.drop = { x: c.water[0], z: c.water[1], k: 0, t: performance.now() + 260 }; if (c.slab) { c.slabNow = c.slab.slice(); c.late = c.special && moving() && document.body.classList.contains('special') ? performance.now() + 540 : 0; c.slabA = c.late ? 0 : 1; if (c.late) Object.assign(cur, { x: W * 0.5, y: HH * 0.5, r: Math.max(520, W * 0.5), i: 1.35 }); /* you hold the lantern up and look around */ } if (c.fig && !c.fig.now) c.fig.now = Object.assign({}, FIG0, c.fig.from || c.fig.to);
  }
  function stageStep(now, dt) {
    const S2 = M.stage; let busy = false; const t = stg.tr;
    if (t) { busy = true; const k = Math.max(0, (now - t.t) / t.out); // a frame can carry a time from just before the click
      if (stg.next && stg.cur.slabA) stg.cur.slabA = Math.max(0, 1 - k * 1.5); // the old slate goes first
      if (stg.next) { S2.step(t.out > 200 ? 1 : 2, true); t.fade = Math.max(0, 1 - Math.pow(Math.min(1, k), 1.6)); if (t.at) t.zoom = [1 + 1.7 * Math.pow(Math.min(1, k), 2), t.at[0], t.at[1]]; if (k >= 1) { S2.carve(stg.next.spec, W, HH, scale, true); adopt(stg.next); stg.next = null; t.zoom = null; t.z0 = t.at ? 1.16 : 1.05; t.t = now; t.fade = 0; if (t.light) Object.assign(cur, t.light); } }
      else { const q = Math.max(0, Math.min(1, (now - t.t) / t.in)); t.fade = 1 - Math.pow(1 - q, 2.4); if (t.z0) t.zoom = [1 + (t.z0 - 1) * Math.pow(1 - q, 3), W / 2, HH * 0.8]; if (q >= 1) stg.tr = null; } }
    const c = stg.cur; if (!c) return busy;
    (c.doors || []).forEach((d) => { const g = d.over ? Math.max(0.42, d.lit * 1.35) : d.lit; if (d.now !== g) { d.now = near01(d.now, g, 1 - Math.exp(-9 * dt)); busy = true; } });
    (c.bowls || []).forEach((d) => { if (d.now !== d.lit) { d.now = near01(d.now, d.lit, 1 - Math.exp(-6 * dt)); busy = true; } }); if (c.drop) { c.drop.k = Math.max(0, Math.min(1, (now - c.drop.t) / 2400)); if (c.drop.k >= 1) c.drop = null; busy = true; }
    if (c.late) { const k = (now - c.late) / 420; c.slabA = Math.max(0, Math.min(1, k)); if (k >= 1) c.late = 0; busy = true; }
    if (c.slab && c.slabNow) for (let i = 0; i < 4; i++) if (Math.abs(c.slab[i] - c.slabNow[i]) > 0.4) { c.slabNow[i] += (c.slab[i] - c.slabNow[i]) * (1 - Math.exp(-20 * dt)); busy = true; } else c.slabNow[i] = c.slab[i];
    const f = c.fig; if (f && f.now) { if (!f.f.ready) busy = true;
      if (f.px == null) { f.px = f.x; f.py = f.y; f.ph = f.h; } [['px', 'x'], ['py', 'y'], ['ph', 'h']].forEach(([a, b]) => { if (Math.abs(f[a] - f[b]) > 0.4) { f[a] += (f[b] - f[a]) * (1 - Math.exp(-7 * dt)); busy = true; } else f[a] = f[b]; });
      if (f.act) { const q = (now - f.act.t) / f.act.ms; if (q < 0) busy = true; else if (q >= 1) { Object.assign(f.now, f.to); f.act = null; busy = true; } else { ACT[f.act.k](f.now, f.to, q, f); busy = true; } }
      else Object.keys(FIG0).forEach((k) => { if (f.now[k] !== f.to[k]) { f.now[k] = near01(f.now[k], f.to[k], 1 - Math.exp(-(k === 'lid' ? 11 : 5) * dt)); busy = true; } }); }
    return busy;
  }
  // What a body does. He never walks: he leans, he recoils, he falls. The light does the rest.
  const bell = (q, a, b, c) => (q < a ? 0 : q < b ? (q - a) / (b - a) : q < c ? 1 - (q - b) / (c - b) : 0), out3 = (q) => 1 - Math.pow(1 - q, 3);
  const ACT = {
    hit: (n, to, q) => { const r = q < 0.12 ? q / 0.12 : Math.exp(-(q - 0.12) * 5) * Math.cos((q - 0.12) * 9); n.tilt = to.tilt - 0.24 * r; n.dx = -26 * r; n.dy = 14 * r; n.k = 1 - 0.07 * r; n.crack = q > 0.1 ? to.crack : n.crack; n.heat = 1.6 * bell(q, 0, 0.1, 0.6) + to.heat; n.lid = q < 0.3 ? 0.12 : 0.12 + (to.lid - 0.12) * Math.min(1, (q - 0.3) / 0.3); },
    lean: (n, to, q) => { const r = bell(q, 0, 0.34, 1), e = r * r * (3 - 2 * r); n.k = 1 + 0.26 * e; n.dy = 22 * e; n.heat = to.heat + 1.5 * e; n.lid = to.lid + 0.35 * e; n.tilt = 0.05 * e; },
    fall: (n, to, q) => { const a = Math.min(1, q / 0.16), b = Math.max(0, (q - 0.3) / 0.7), c = Math.min(1, b * 1.25); n.crack = 1; n.heat = 2.4 * bell(q, 0, 0.14, 0.42); n.tilt = -0.2 * a * (1 - b) + to.tilt * out3(b); n.lid = q < 0.2 ? 1.2 : Math.max(0, 1 - (q - 0.2) / 0.18); n.robe = 1 - out3(c); n.dy = to.dy * Math.pow(c, 2.2) - (c >= 1 ? 9 * Math.sin((b - 0.8) * 15.7) * (1 - b) * 5 : 0); n.dx = -20 * a * (1 - b); n.k = 1; },
    rise: (n, to, q) => { const e = out3(q); n.dy = to.dy + 190 * (1 - e); n.there = Math.min(1, q * 3); n.lid = q < 0.45 ? 0 : (q - 0.45) / 0.3 > 1 ? to.lid : (to.lid * (q - 0.45)) / 0.3; n.heat = to.heat + 1.4 * bell(q, 0.45, 0.65, 1); n.robe = 1; n.crack = to.crack; n.k = 1; n.tilt = to.tilt; },
    eyes: (n, to, q) => { n.there = 1; n.lid = Math.min(1, bell(q, 0.02, 0.22, 1) * 2.4); n.heat = 1.2 * n.lid; },
  };
  function stageSettle() {
    const c = stg.next || stg.cur; if (!c) return; document.body.classList.remove('special'); stg.next = stg.tr = null; M.stage.carve(c.spec, W, HH, scale, true); adopt(c); if (c.fig) { c.fig.act = null; c.fig.px = null; Object.assign(c.fig.now, c.fig.to); }
  }
  // Set the room. The same room keeps standing and only takes the new targets.
  function room(r, how) {
    { const o = stg.next || stg.cur || stg.wait; r.special = r.spec.kind > 3 && r.spec.kind < 7; document.body.classList.toggle('special', r.special && !!r.slab && moving() && (!o || o.spec.key !== r.spec.key)); } // a room with a character is seen before its problem comes up
    document.body.classList.toggle('walking', !!(how && how.at) && moving()); // the slate of the next room waits until you are through the door
    const old = stg.next || stg.cur, same = old && old.spec.key === r.spec.key && W === old.w && HH === old.h; r.w = W; r.h = HH; how = how || {}; stg.on = true; const far = SC.away && !(same && stg.cur); // you are still on the way
    if (r.fig) { r.fig.f = M.stage.figure(r.fig.key, r.fig.level, () => { if (moving()) ask(); else draw(0); }); const o = same && old.fig && old.fig.key === r.fig.key ? old.fig.now : null; r.fig.now = o || null; if (o) { r.fig.px = old.fig.px; r.fig.py = old.fig.py; r.fig.ph = old.fig.ph; r.fig.gx = r.fig.gy = 0; } if (r.fig.act && moving()) { r.fig.act = { k: r.fig.act, t: performance.now() + (r.fig.wait || 0), ms: r.fig.ms || 900 }; if (!o) r.fig.now = Object.assign({}, FIG0, r.fig.to, r.fig.act.k === 'rise' ? { there: 0, lid: 0 } : r.fig.act.k === 'eyes' ? { lid: 0 } : null); } else { r.fig.act = same && old.fig && old.fig.key === r.fig.key && old.fig.act ? old.fig.act : null; if (!o) r.fig.now = Object.assign({}, r.fig.to); } }
    if (far) { stg.cur = stg.next = stg.tr = null; stg.wait = r; M.stage.carve(r.spec, W, HH, scale, null); return; }
    if (same) { r.slabNow = old.slabNow || (r.slab && [r.slab[0], r.slab[1] + 90, r.slab[2], r.slab[3]]); r.slabA = r.slab ? 1 : 0; if (r.doors) r.doors.forEach((d, i) => { d.now = old.doors && old.doors[i] && old.doors[i].now != null ? old.doors[i].now : d.lit; }); if (r.bowls) r.bowls.forEach((d, i) => { d.now = old.bowls && old.bowls[i] && old.bowls[i].now != null ? old.bowls[i].now : d.lit; }); if (old.drop) r.drop = old.drop; if (stg.next) stg.next = r; else stg.cur = r; if (moving()) ask(); else stageSettle(); return; }
    if (!moving() || !stg.cur || stg.cur.w !== W || stg.cur.h !== HH) { stg.next = null; stg.tr = moving() ? { t: performance.now(), out: 1, in: how.fall ? 950 : 480, fade: 0, z0: how.fall ? 1.7 : 1.03 } : null; M.stage.carve(r.spec, W, HH, scale, true); adopt(r); if (stg.tr) ask(); return; }
    stg.next = r; if (!stg.tr || stg.tr.fade > 0.02) stg.tr = { t: performance.now() - (stg.tr ? 120 : 0), out: how.at ? 300 : 170, in: how.at ? 460 : 380, fade: 1, at: how.at || null }; M.stage.carve(r.spec, W, HH, scale, false); ask();
  }
  SC.redraw = () => draw(0); // for tests
  SC.stage = stg; SC.staged = () => stg.on && M.stage.ok && !!gl;
  SC.point = function (i) { const c = stg.next || stg.cur; if (!stg.on || !c || !c.doors) return; let ch = false; c.doors.forEach((d, k) => { const o = k === i; if (!!d.over !== o) { d.over = o; ch = true; } }); if (ch) { if (moving()) ask(); else { c.doors.forEach((d) => { d.now = d.over ? Math.max(0.42, d.lit * 1.35) : d.lit; }); draw(0); } } };
  SC.gaze = function (x, y) { const f = stg.on && !SC.calm && stg.cur && stg.cur.fig; if (!f || !moving()) return; const dx = x - f.x, dy = y - (f.y - f.h * 0.6), l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 260); f.gx = (dx / l) * k; f.gy = (dy / l) * k; ask(); };

  const LIGHTS = [[230, 0.34], [250, 0.42], [380, 0.85], [560, 1.5]]; // no bet yet, hunch, sure, certain: radius and strength

  const KINDS = { cave: 0, lair: 2, hollow: 3, crystal: 4, water: 5, pillars: 6 };
  const drawable = (q) => M.stage.can($('.door[data-lit] .dr-i') ? 1 : KINDS[q.kind] || 0);
  // Read the page and say which room it needs: where the openings are, where the slate stands, who is here.
  function describe(st, w, h) {
    const q = st.room, abs = cv.classList.contains('abs'), off = abs ? 0 : G.scrollY || 0, box = (el) => { const a = at(el); return { x: a.x, y: a.y - off, w: a.w, h: a.h }; };
    const deep = st.deep || 0, seed = (q.seed % 900) + 0.5, mid = w / 2, r = { deep, tint: q.tint, doors: null, slab: null, fig: null, fire: 0 }, spec = { kind: 0, fl: Math.round(h * 0.86), ce: 26, si: [-14, w + 14], cx: mid, cy: Math.round(h * 0.44), doors: [], dp: 640, seed };
    const arts = Array.from(document.querySelectorAll('.door[data-lit] .dr-i')), enc = $('.enc:not(.warm *), .dv, .on-slate');
    if (arts.length) {
      const b = arts.map(box); const names = Array.from(document.querySelectorAll('.door[data-lit] .dr-t')).map(box), foot = Math.max(...names.map((n) => n.y + n.h)); spec.kind = 1; spec.dk = arts.map((a) => { const c = a.parentNode.classList; return c.contains('k-vault') ? 1 : c.contains('k-echo') ? 2 : c.contains('k-trial') ? 3 : 0; }); if (spec.dk.some((x) => x) && M.stage.can(7)) spec.kind = 7; while (spec.dk.length < 3) spec.dk.push(0); spec.plinth = [Math.round(foot - b[0].y - b[0].h + 14), Math.round(Math.min(b[0].w * 0.5 + 1, 175)), 0]; spec.fl = Math.round(b[0].y + b[0].h + spec.plinth[0]); spec.doors = b.map((a) => { const hw = Math.min(a.w * 0.355, (a.h - 34) * 0.37); return [Math.round(a.x + a.w / 2), Math.round(a.y + a.h), Math.round(hw), Math.round(a.h - hw * 0.5)]; });
      spec.cx = Math.round((spec.doors[0][0] + spec.doors[spec.doors.length - 1][0]) / 2); spec.cy = Math.round(b[0].y + b[0].h * 0.42);
      if (q.fire) { spec.fire = null; }
      r.doors = arts.map((a) => { const d = a.parentNode; return { lit: +d.dataset.lit, red: d.classList.contains('k-den') ? 1 : 0, over: d.matches(':hover, :focus-visible') }; });
    } else if (q.kind === 'lair') { const fl = Math.round(h * 0.80), hw = Math.round(Math.min(w * 0.2, h * 0.2, 210)); spec.kind = 2; spec.fl = fl; spec.cy = Math.round(h * 0.46); spec.dp = 150; spec.doors = [[mid, fl, hw, Math.round(Math.min(hw * 2.9, h * 0.66))]]; }
    else if (q.kind === 'hollow') { spec.kind = 3; spec.fl = Math.round(h * 0.84); const o = $('.dive2-main'), a = o && box(o), x = Math.round(a ? a.x + a.w / 2 : mid); spec.cx = x; spec.doors = [[x, spec.fl, 0, 0]]; spec.fire = [x, spec.fl - 44]; r.fire = 1; }
    else if (KINDS[q.kind] > 3) { // a room with a character. Its sign stands over the slate, and what it is made of stands behind the sign
      const s = $('.enc > .roombar, .gauntlet-banner'), a = s && box(s); spec.kind = KINDS[q.kind]; spec.fl = Math.round(h * (q.kind === 'water' ? 0.80 : 0.86));
      if (q.kind === 'crystal') spec.plinth = [Math.round(a ? a.y + a.h + 6 : h * 0.4), 0, 0];
      if (q.kind === 'water') r.water = [Math.round(w * 0.5), 250];
      if (q.kind === 'pillars') { const d = a ? Math.min(w * 0.13, 190) : Math.min(w * 0.2, 300), R = Math.round(a ? Math.max(20, Math.min(34, w * 0.026)) : Math.max(30, Math.min(56, w * 0.045))), top = Math.round(a ? a.y + a.h * 0.70 : h * 0.46); spec.doors = [-1, 0, 1].map((k) => [Math.round(mid + k * d), top, R, 0]); r.bowls = [0, 1, 2].map((i) => ({ lit: [0, 0.5, 1.5, 0.03][(q.bowls || [])[i] || 0] })); } }
    if (enc) { const e = box(enc), bar = $('.enc > .bossbar, .enc > .roombar'), k = bar ? box(bar) : null, y = k ? k.y + k.h : e.y; r.slab = [e.x, y, e.w, e.y + e.h - y]; }
    if (q.fig) { const F = q.fig, spot = $('.fig-spot'), a = spot && box(spot), f = r.fig = { key: F.key, level: F.level, act: F.act, ms: F.ms, wait: F.wait, z: 116, to: Object.assign({}, FIG0, F.to) };
      if (a) { const face = f.face = M.art.layers(F.key, 0).face; f.h = Math.round(a.h * 1.86); f.x = Math.round(a.x + a.w / 2); f.y = Math.round(a.y + a.h * 0.54 + f.h * (1 - face)); }
      else { const face = M.art.layers(F.key, 0).face; f.h = Math.round(Math.min(h * 0.62, 560)); f.x = mid; f.y = Math.round(spec.fl + 26 - Math.max(0, face - 0.4) * f.h * 0.8); } // every body holds its face at the same height
      const back = 1 - f.z / 1000; f.x = spec.cx + (f.x - spec.cx) * back; f.y = spec.cy + (f.y - spec.cy) * back; f.h *= back; }
    spec.key = [spec.kind, spec.fl, spec.cx, spec.cy, spec.si, spec.doors.join(';'), spec.plinth, spec.dk, spec.fire && q.kind === 'hollow', seed].join('|'); r.spec = spec; return r;
  }
  let last = null;
  // The slate moves with the page.
  function onScroll() { const c = stg.next || stg.cur; if (!stg.on || !gl || !last || cv.classList.contains('abs') || !c || !c.slab) return; const r = describe(last, W, HH); if (!r.slab) return; c.slab = r.slab; if (c.slabNow) c.slabNow = r.slab.slice(); if (r.fig && c.fig) { c.fig.x = r.fig.x; c.fig.y = r.fig.y; c.fig.px = null; } if (!raf) draw(0); }

  // Read the page after each render and set the light to match.
  const LAMPS = [[250, 0.80], [310, 0.78], [440, 1.15], [620, 1.75]]; // the same four in a room: rock further away needs more
  SC.sync = function (st) {
    document.documentElement.style.setProperty('--lamp', String(st.light == null ? 0.4 : st.light)); last = st;
    if (!gl || !tex || !pL) return;
    const w = st.room ? G.innerWidth : document.documentElement.clientWidth, h = G.innerHeight, was = mode; mode = st.mode; // a room keeps its size when a scrollbar comes or goes, else it would have to be carved again
    const roomy = !!st.room && drawable(st.room); document.body.classList.toggle('staged', roomy);
    last = st; if (!roomy || st.mode === 'home') { stg.on = false; stg.cur = stg.next = stg.tr = stg.wait = null; }
    if (st.mode === 'home') {
      const world = $('.world'), shaft = $('.st-shaft'), lamp = $('.lantern'), rows = Array.from(document.querySelectorAll('.stratum')); if (!world || !shaft || !lamp) { mode = 'quiet'; return SC.sync({ mode: 'quiet', light: 0.3 }); }
      const a = at(world), s = at(shaft), l = at(lamp), ends = Array.from(document.querySelectorAll('.st-shaft')).map(at), end = ends[ends.length - 1];
      home = { dawn: st.dawn || 0, x: world.classList.contains('db-world') ? s.x - 400 : a.x, /* no bright vein behind words */ gy: a.y, sx: s.x + s.w / 2, sw: s.w / 2, sy: end.y + end.h - 6, bands: rows.map((r) => [at(r).y, parseFloat(r.style.getPropertyValue('--lit')) || 0]) };
      home.bands[0][0] = a.y - 40; const H = Math.min(document.documentElement.scrollHeight, a.y + a.h + 210); size(w, H, true);
      const o = { x: l.x + l.w * 0.6, y: l.y + l.h * 0.485, r: 330, i: 1.05, v: 0, a: 0.62 + 0.7 * (st.dawn || 0), kr: 0, kg: 0, kb: 0 }; Object.assign(to, o); if (was !== 'home') { Object.assign(cur, o, { i: moving() ? 0 : o.i }); cur.d = 0; fall = wave = snuff = null; }
    } else {
      const app = $('#app'), tall = st.room && app && $('.door[data-lit]') ? app.offsetHeight : 0, H = tall > h + 8 ? Math.min(tall, Math.round(h * 1.7)) : h;
      home = null; size(w, H, H > h); if (was === 'home') { wave = null; cur.y = h; }
      const box = st.at && $(st.at), r = box ? box.getBoundingClientRect() : null, L = LIGHTS[chips = Math.min(3, st.chips || 0)];
      let x = r ? r.left + r.width / 2 : w * 0.5, y = r ? Math.max(80, Math.min(h - 30, r.top + r.height / 2)) : h * 1.02, rad = L[0], i = L[1];
      if (st.mode === 'map') { x = w > 900 ? w * 0.62 : w * 0.5; y = h * 0.98; rad = 470; i = 0.95; }
      if (st.mode === 'quiet') { x = w * 0.5; y = -120; rad = 420; i = 0.42; }
      if (st.mode === 'right') { rad = 520; i = 0.95; } if (st.mode === 'wrong') { rad = 190; i = 0.24; } if (st.mode === 'half') { rad = 290; i = 0.5; } if (st.mode === 'relit') { rad = 470; i = 0.9; }
      if (st.mode === 'end') { x = w > 900 ? w * 0.27 : w * 0.5; y = 250; rad = 380; i = 0.6; }
      if (FOLLOW[st.mode] && ptr && moving()) { x = ptr.x; y = ptr.y; if (st.mode === 'quiet') { rad = READ[0]; i = READ[1]; } }
      const k = st.boss ? [0.17, 0.018, 0.045] : st.mode === 'wrong' ? [0.055, 0.006, 0.016] : st.tint || [0, 0, 0];
      Object.assign(to, { x, y, r: rad, i, v: st.known || 0, a: st.mode === 'quiet' ? 0.34 : st.boss ? 0.3 : 0.5 - 0.24 * (st.deep || 0), kr: k[0], kg: k[1], kb: k[2] });
      if (was === 'home' && st.mode === 'map' && moving()) cur.d = Math.round((st.deep || 0) * 2600) - 1100; // from the surface into the shaft
      if (roomy) {
        const own = ptr && FOLLOW[st.mode] && moving(), lair = st.room.kind === 'lair', on = st.mode === 'solve' && $('.betbtn.on .stack'), p = on && on.getBoundingClientRect();
        if (st.mode === 'map') { if (!own) { to.x = w * (lair ? 0.36 : 0.6); to.y = h * (lair ? 0.55 : 0.7); } to.r = 430; to.i = 1.15; }
        if (st.mode === 'solve') { const a = LAMPS[chips]; to.r = a[0]; to.i = a[1]; if (!chips) { to.x = w * 0.5 + Math.min(w * 0.32, 420); to.y = h - 74; } } // no bet yet: the lantern stands on the floor beside the slate
        if (p) { to.x = p.left + p.width / 2; to.y = p.top + p.height / 2; } const a = st.room.via, r = describe(st, w, H); room(r, { at: a, fall: was === 'home' && st.mode === 'map' }); if (!moving()) settle(); return; }
      if (st.deep != null) SC.fallTo(Math.round(st.deep * 2600)); else if (st.mode === 'quiet') cur.d = 300;
    }
    if (moving()) ask(); else settle();
  };

  SC.boot = function (canvas) {
    cv = canvas; const o = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true };
    const off = SC.off = (why) => { gl = null; SC.ok = false; SC.why = why; document.body.classList.add('noscene'); document.body.classList.remove('staged'); };
    try { gl = cv.getContext('webgl', o); if (!gl) return off('no fast WebGL'); const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!hp || hp.precision < 23) return off('precision'); document.body.classList.add('noscene'); build(() => { SC.ok = true; document.body.classList.remove('noscene'); if (last) SC.sync(last); }); } catch (e) { return off(String(e.message)); }
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = 0; document.body.classList.add('noscene'); });
    cv.addEventListener('webglcontextrestored', () => { try { build(() => { document.body.classList.remove('noscene'); if (last) SC.sync(last); }); } catch (e) { off(String(e.message)); } });
    ['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, () => { lastTouch = Date.now(); if (document.body.classList.contains('special')) { document.body.classList.remove('special'); const c = stg.next || stg.cur; if (c && c.late) { c.late = 1; ask(); } } wake(); }, { passive: true }));
    addEventListener('pointermove', (e) => { ptr = { x: e.clientX, y: e.clientY }; if (FOLLOW[mode] && gl && moving()) { to.x = ptr.x; to.y = ptr.y; if (mode === 'quiet') { to.r = READ[0]; to.i = READ[1]; } ask(); } }, { passive: true });
    addEventListener('focus', wake); addEventListener('scroll', onScroll, { passive: true }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastT = 0; ask(); } });
    setInterval(wake, 2000); // music can start or stop without an input event
  };
})(typeof window !== 'undefined' ? window : globalThis);
