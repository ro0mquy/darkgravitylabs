// The Dark Gravity Labs black hole, alive (Yannik 2026-11-28: variant B "Ember", "the most fun to play with", made
// into glowing streaks; https://ampcode.com/threads/T-01a2226c-2360-775e-9785-5fa7c5d9bc6b). Tens of thousands of
// grains orbit the hole on the GPU, inner ones faster, each leaving a short trail of light; their light is bent round
// the hole (lens equation), so the far side of the disk shows as the arc over the top and a faint ring below, like
// the header picture. It lives in the footer's stage, data-bh="stage" (the pointer is a second, small mass; holding
// pulls a stream off the disk, gas viscosity winds it back in). The look is "film" (Yannik 2026-11-28: "fix the film
// style as we have it ... thats the final look"), with his slider numbers baked into the shaders: exposure 7.3,
// teal 1, grain .3, grain size 1.85, rim 5.5, reach 3, falloff .65, trail .7, grain speed 7.
// Our own code: no library, no requests. It runs at 30 frames a second, only while its element is on screen. Without
// WebGL2 float targets, or with reduced motion, nothing starts and the CSS keeps the still picture.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const COARSE = matchMedia('(pointer:coarse)').matches;
  const QUAD = `#version 300 es
  in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`;
  // grain state, two textures: position (x, y, z) and velocity; units: horizon radius 1, GM .5
  const SIM = `#version 300 es
  precision highp float;in vec2 v;layout(location=0) out vec4 oP;layout(location=1) out vec4 oV;
  uniform sampler2D X,U;uniform float dt,t;uniform vec4 pm;
  float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec3 p=texture(X,v).xyz,u=texture(U,v).xyz;
    for(int k=0;k<4;k++){float r=max(length(p),1.2);vec3 a=-.5*p/(r*r*r);
      vec3 d=pm.xyz-p;float dd=dot(d,d)+2.5;a+=pm.w*d/(dd*sqrt(dd));
      float rp=length(p.xz);vec3 vc=vec3(-p.z,0,p.x)/rp*sqrt(.5/rp);
      u+=(vc-u)*(1.-exp(-.02*dt));a.y-=.0025*p.y;
      u+=a*dt*.5;float sp=length(u);if(sp>.7)u*=.7/sp;p+=u*dt*.5;}
    float r=length(p);
    if(r<1.7||r>42.){float q=h(v+fract(t)),w=h(v*1.7+fract(t*1.3))*6.2832;r=15.+q*10.;p=vec3(r*cos(w),0,r*sin(w));u=vec3(-p.z,0,p.x)/r*sqrt(.5/r);}
    oP=vec4(p,1);oV=vec4(u,1);}`;
  // one draw of 2N points: grain id first as its main image, then as N+id the faint image bent round the other side
  const DRAW = `#version 300 es
  precision highp float;uniform sampler2D X;uniform int S;uniform float asp,ps,zoom,pk;out vec3 c;
  float h(float q){return fract(sin(q*12.9898)*43758.5453);}
  void main(){int N=S*S,id=gl_VertexID%N;bool lens=gl_VertexID>=N;
    vec3 s3=texelFetch(X,ivec2(id%S,id/S),0).xyz;vec2 s=s3.xz;float r=length(s),fid=float(id);
    float y=s3.y+(h(fid*.37)-.5)*(.05+.025*r)*1.6;vec3 P=vec3(s.x,y,s.y);
    // camera 30 out, .15 rad above the disk
    vec3 ro=vec3(0,sin(.15),-cos(.15))*30.,fw=-ro/30.,rt=vec3(1,0,0),up=cross(fw,rt);
    vec3 rel=P-ro;float z=dot(rel,fw);vec2 b=vec2(dot(rel,rt),dot(rel,up))/z;
    float dls=z-30.,th=.0866,bl=length(b);vec2 n=b/max(bl,1e-5),q=b;float vis=1.,mag=1.;
    // the main image, bent along the light's whole way out, not only once it is past the hole: a thin lens bends the
    // light of a grain behind the hole by its depth dls and that of a grain in front not at all, which put a corner in
    // every ring where it crosses the plane through the hole (the horns at the disk's inner edge). The bend of light
    // leaving a point at depth dls, passing the hole at impact parameter p, is that of a thin lens at depth
    // L = (dls + sqrt(dls^2 + p^2)) / 2: dls far behind, p/2 beside the hole, fading to nothing far in front. This also
    // lifts gas pulled into the disk's gap out of the shadow. p is taken at the image, one step from the grain's offset.
    // No snapping onto the shadow's edge (grains piled up there as a bright seam): a grain whose image falls into the
    // shadow fades out, the more the further behind the hole it is
    if(!lens){float L=.5*(dls+sqrt(dls*dls+900.*bl*bl)),qq=.5*(bl+sqrt(bl*bl+.6*L/z));
      L=.5*(dls+sqrt(dls*dls+900.*qq*qq));qq=.5*(bl+sqrt(bl*bl+.6*L/z));
      q=n*qq;mag=clamp(qq/max(bl,1e-4),1.,7.);vis=mix(1.,smoothstep(th*.95,th*1.2,qq),smoothstep(0.,2.,dls));}
    // the faint image round the other side, only for grains behind the hole, as bright as the lens makes it (point-lens
    // magnification, u = offset / Einstein radius): grains not far behind the hole's sides have a faint one, else they
    // pile up as a bright horn where the lower ring meets the shadow
    else if(dls>0.){float e2=4.5*dls/(30.*z),sq=sqrt(bl*bl+4.*e2),qq=(sq-bl)*.5,u=max(bl,1e-5)/sqrt(e2);q=-n*qq;
      mag=clamp(qq/max(bl,1e-4),1.,7.);vis=.75*smoothstep(th,th*1.35,qq)*min(1.,((u*u+2.)/(2.*u*sqrt(u*u+4.))-.5)*2.);}
    else vis=0.;
    gl_Position=vis==0.||z<2.?vec4(9,9,9,1):vec4(q.x*zoom/(.235*asp),q.y*zoom/.235,0,1);
    float hot=pow(2.6/max(r,2.6),.65);vec3 tg=normalize(vec3(-s.y,0,s.x));
    float dop=1./(1.-min(.6,sqrt(.5/max(r,2.))*.75)*dot(tg,-normalize(rel)));
    float I=min(3.,hot)*mix(1.,dop*dop*dop,.42)*(.15+1.9*pow(h(mod(fid,700.)*1.91+.3),2.5))*(.6+.8*h(fid*1.3))*vis;
    c=mix(vec3(.5,.03,.005),vec3(1.,.24,.04),smoothstep(0.,.55,hot));c=mix(c,vec3(1.,.6,.28),smoothstep(.7,1.,hot));
    float mg=min(mag,4.);c*=I*pk*pow(mg,.3)*(lens?.5:1.);gl_PointSize=ps*(.8+.7*h(fid*3.3))*sqrt(mg);}`;
  const DOT = `#version 300 es
  precision mediump float;in vec3 c;out vec4 o;void main(){vec2 d=gl_PointCoord-.5;o=vec4(c*exp(-dot(d,d)*10.),1);}`;
  const FADE = `#version 300 es
  precision mediump float;out vec4 o;void main(){o=vec4(0);}`;
  // The wide blur is smooth, so it is worked out once per texel of mip level 3 (1/64 of the pixels) and the full
  // pass reads it back with one filtered tap: rgb the far part of the glow, alpha the strength of the teal haze.
  // A blurred level is read through nine taps one texel apart (a tent filter), so its coarse texels never show as blocks.
  const BLUR = `#version 300 es
  precision mediump float;precision mediump sampler2D;in highp vec2 v;out vec4 o;uniform sampler2D T;
  vec3 soft(float l){highp vec2 d=.9/vec2(textureSize(T,int(l)));vec3 a=vec3(0);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)a+=textureLod(T,v+vec2(i,j)*d,l).rgb*(2.-abs(float(i)))*(2.-abs(float(j)));return a/16.;}
  void main(){o=vec4(textureLod(T,v,3.).rgb*.45+soft(4.5)*.4,dot(soft(5.)*.6+soft(6.5),vec3(.33)));}`;
  const POST = `#version 300 es
  precision mediump float;precision mediump sampler2D;in highp vec2 v;out vec4 o;
  // T and R are both the light: T is read at whole mip levels through a sampler that skips the blend between two
  // levels (half the cost on many phone GPUs), R with the texture's own trilinear filter for the rim's in-between levels
  uniform sampler2D T,R,B,G;uniform float gain;uniform highp float asp,rs,gs;uniform vec3 gw;uniform highp vec4 go[3];
  vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
  // the blurred light, read back as a smooth cubic B-spline (four filtered taps) instead of one bilinear tap: a bilinear
  // read of a 1/8-size picture shows its texels as soft blocks wherever the glow is bright
  vec4 bsp(highp vec2 u){highp vec2 sz=vec2(textureSize(B,0)),p=u*sz-.5,i=floor(p),f=p-i,f2=f*f,f3=f2*f;
    highp vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.,g0=w0+w1,g1=w2+w3,
      h0=(i-.5+w1/g0)/sz,h1=(i+1.5+w3/g1)/sz;
    return g0.y*(g0.x*texture(B,h0)+g1.x*texture(B,vec2(h1.x,h0.y)))+g1.y*(g0.x*texture(B,vec2(h0.x,h1.y))+g1.x*texture(B,h1));}
  // smooth value noise, four independent fields at once (one per channel of the noise texture): the hardware's
  // bilinear filter with the position inside the cell eased, so clumps are a few pixels across and round
  vec4 vn(highp vec2 p){highp vec2 i=floor(p),f=p-i;return texture(G,(i+f*f*(3.-2.*f)+.5)/256.);}
  void main(){vec3 base=texelFetch(T,ivec2(gl_FragCoord.xy),0).rgb*gain,l1=textureLod(T,v,1.).rgb*gain,l2=textureLod(T,v,2.).rgb*gain;vec4 lo=bsp(v);
    highp float dc=length((v-.5)*vec2(asp,1.));float out_=smoothstep(.92,1.25,dc/(rs*1.45));
    // mostly the slightly blurred image, so neighbouring trails melt into smooth bands, not fine lines; the level 1.5
    // read of the glow is the mean of levels 1 and 2
    vec3 glow=(l1+l2)*.25+lo.rgb*gain;
    vec3 f=(base*.15+l1*.35+l2*.5+glow*vec3(1.,.5,.3)*mix(.25,.8,out_))*7.3;
    // teal haze outside the disk where the gas is thin, and a wide teal halo
    highp float hl=dc/(rs*3.6);
    f+=vec3(.1,1.3,1.15)*lo.a*gain*4.*out_*(1.-smoothstep(0.,.25,dot(base,vec3(.3,.6,.1))))+vec3(.03,.2,.18)*exp(-hl*hl)*.7*smoothstep(rs*1.6,rs*2.6,dc);
    // the shadow's edge lit by the gas itself: the blurred light outside it, pulled onto a thin band at the edge,
    // so it is as uneven as the disk and moves with it. It reads three distances out: only the bottom has gas right
    // at the edge, while the arch on top sits further out past the disk's inner gap. Off the band it adds nothing,
    // so only the band's pixels pay for the reads
    highp float e=(dc-rs)/rs;
    if(e>-.01&&e<.5){highp vec2 ar=normalize((v-.5)*vec2(asp,1.)+1e-6)*rs/vec2(asp,1.);
      vec3 rl=textureLod(R,.5+ar*1.36,3.).rgb*.5+textureLod(R,.5+ar*2.35,3.5).rgb*.3+textureLod(R,.5+ar*3.7,4.).rgb*.2;
      f+=rl*gain*5.5*smoothstep(-.01,.02,e)*exp(-max(e,0.)/.06);}
    // a plain filmic curve: denser gas is brighter and the hottest turns a little yellow, as in the picture
    vec3 g=aces(f*1.15)+.012;vec2 w=v-.5;g*=1.-.4*dot(w,w);
    // film grain: clumps at two sizes, strongest in the midtones and the dim glow (the rough teal of the picture),
    // faint in deep black and the brightest gas, each channel a little apart like colour stock. Three layers fade
    // in and out in turn (weights gw) and take a new pattern (offsets go) while invisible, so it never pauses or jumps;
    // grain strength .3 gives the .48 and .0036 at the end
    float L=dot(g,vec3(.3,.55,.15)),amt=.035+.28*smoothstep(0.,.1,L)*(1.-smoothstep(.4,.9,L));
    highp vec2 p=gl_FragCoord.xy*gs;vec3 d=vec3(0);
    for(int k=0;k<3;k++){vec4 n=vn(p/1.25+go[k].xy)*.6+vn(p/2.7+go[k].zw)*.4-.5;d+=(n.x*.75+n.yzw*.25)*gw[k];}
    g=g*(1.+d*amt*.48)+d*.0036;o=vec4(max(g,0.),1);}`;

  function start(el) {
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true'); cv.className = 'dgl-bh-canvas';
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;
    const S = COARSE ? 224 : 384, N = S * S, R0 = 3.3;
    const comp = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, comp(gl.VERTEX_SHADER, vs)); gl.attachShader(p, comp(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); } return { p, u }; };
    let Sim, Dr, Fd, Bl, Po;
    try { Sim = prog(QUAD, SIM); Dr = prog(DRAW, DOT); Fd = prog(QUAD, FADE); Bl = prog(QUAD, BLUR); Po = prog(QUAD, POST); } catch (e) { return; }
    const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const empty = gl.createVertexArray();
    const tex = (fmt, w, h, filter, levels = 1) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const fbo = (...ts) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); return f; };
    // seed the disk in clumps, so the differential rotation shears them into streaks; spread evenly over its surface
    // from a gap outside the shadow (R0) out to 32, so the disk runs wide and its far side bends up into a high arc
    const P0 = new Float32Array(N * 4), V0 = new Float32Array(N * 4), cl = [];
    for (let i = 0; i < 700; i++) cl.push([Math.sqrt(R0 * R0 + Math.random() * (32 * 32 - R0 * R0)), Math.random() * 6.2832]);
    for (let i = 0; i < N; i++) { const c = cl[i % 700], r = Math.max(R0 - .4, c[0] + (Math.random() - .5) * (.08 + .025 * c[0])), w = c[1] + (Math.random() - .5) * 2.2, x = r * Math.cos(w), z = r * Math.sin(w), vv = Math.sqrt(.5 / r);
      P0.set([x, 0, z, 1], i * 4); V0.set([-z / r * vv, 0, x / r * vv, 1], i * 4); }
    // two copies of the state to ping-pong between; a plain loop, not a closure, so the seed arrays are freed after
    const SS = [];
    for (let i = 0; i < 2; i++) { const t = tex(gl.RGBA32F, S, S, gl.NEAREST), u = tex(gl.RGBA32F, S, S, gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA, gl.FLOAT, P0);
      gl.bindTexture(gl.TEXTURE_2D, u); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA, gl.FLOAT, V0); SS.push({ t, u, f: fbo(t, u) }); }
    // a sampler for reading the light at whole mip levels (POST's T)
    const lvl = gl.createSampler(); gl.samplerParameteri(lvl, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.samplerParameteri(lvl, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(lvl, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(lvl, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // the grain's noise: four independent random fields, tiled
    const noise = gl.createTexture(), NB = new Uint8Array(256 * 256 * 4); for (let i = 0; i < NB.length; i++) NB[i] = Math.random() * 256;
    gl.bindTexture(gl.TEXTURE_2D, noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, NB);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    el.prepend(cv); el.classList.add('bh-live');
    let hdr, hfb, lo, lfb, W = 0, H = 0, D = 1, zoom = 1, raf = 0, vis = false, last = 0, cur = 0, dead = false, DM = 1.5, tt = -1500, nf = 0;
    // the GPU dropped the context (a driver reset, a phone reclaiming memory): every texture is gone and the canvas
    // would stay black, so stop for good and give the footer its still picture back
    const quit = () => { dead = true; vis = false; cancelAnimationFrame(raf); raf = 0; cv.remove(); el.classList.remove('bh-live'); };
    cv.addEventListener('webglcontextlost', quit);
    const t0 = performance.now(), M = { x: 0, y: 0, in: false, hold: false, m: 0 };
    function size() {
      W = el.offsetWidth; H = el.offsetHeight; if (!W || !H) return false;
      D = Math.min(DM, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
      zoom = Math.min(1.25, Math.max(.7, W / H / 2.4)) * .78;
      if (hdr) { gl.deleteTexture(hdr); gl.deleteFramebuffer(hfb); gl.deleteTexture(lo); gl.deleteFramebuffer(lfb); }
      // the light, in HDR, with mip levels 0 to 7 for the blurs (the deepest read is level 6.5)
      hdr = tex(gl.RGBA16F, cv.width, cv.height, gl.LINEAR, Math.min(8, 1 + Math.floor(Math.log2(Math.max(cv.width, cv.height))))); hfb = fbo(hdr);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      lo = tex(gl.RGBA16F, Math.max(1, cv.width >> 3), Math.max(1, cv.height >> 3), gl.LINEAR); lfb = fbo(lo);
      return true;
    }
    // the pointer as a point on the plane through the hole that faces the camera
    const plane = () => { const qx = M.x * 2 * .235 / zoom * (W / H), qy = M.y * 2 * .235 / zoom; return [qx * 30, qy * 30 * Math.cos(.15), qy * 30 * Math.sin(.15)]; };
    const grainOfs = new Float32Array(12), grainW = new Float32Array(3);
    function frame(now) {
      const t = (now - t0) / 1000, dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      M.m += ((M.in ? (M.hold ? .9 : .15) : 0) - M.m) * (1 - Math.exp(-dt * 6));
      const [px, py, pz] = plane();
      gl.disable(gl.BLEND); gl.bindVertexArray(quad); gl.useProgram(Sim.p); gl.bindFramebuffer(gl.FRAMEBUFFER, SS[1 - cur].f); gl.viewport(0, 0, S, S);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, SS[cur].u); gl.uniform1i(Sim.u.U, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, SS[cur].t); gl.uniform1i(Sim.u.X, 0);
      gl.uniform1f(Sim.u.dt, dt * 6); gl.uniform1f(Sim.u.t, t); gl.uniform4f(Sim.u.pm, px, py, pz, M.m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); cur = 1 - cur;
      // light trails: the last frame fades a little instead of being cleared, so each grain draws a streak along its orbit
      gl.bindFramebuffer(gl.FRAMEBUFFER, hfb); gl.viewport(0, 0, cv.width, cv.height);
      const keep = Math.exp(-dt / .7); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
      gl.useProgram(Fd.p); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(Dr.p); gl.bindVertexArray(empty);
      gl.bindTexture(gl.TEXTURE_2D, SS[cur].t); gl.uniform1i(Dr.u.X, 0); gl.uniform1i(Dr.u.S, S);
      gl.uniform1f(Dr.u.asp, W / H); gl.uniform1f(Dr.u.zoom, zoom); gl.uniform1f(Dr.u.pk, (1 - keep) * 9); gl.uniform1f(Dr.u.ps, Math.max(1.2, cv.height / 380) * .7);
      gl.drawArrays(gl.POINTS, 0, 2 * N);
      gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, hdr); gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindVertexArray(quad); gl.useProgram(Bl.p); gl.bindFramebuffer(gl.FRAMEBUFFER, lfb); gl.viewport(0, 0, Math.max(1, cv.width >> 3), Math.max(1, cv.height >> 3));
      gl.uniform1i(Bl.u.T, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // the grain's three layers: weight and pattern of each, the same for every pixel; a third of a step apart,
      // each fading in and out (sin²), divided by their joint spread so the grain keeps its strength
      const ph0 = t * 7 * .45; let n2 = 0;
      for (let k = 0; k < 3; k++) { const ph = ph0 + k / 3, L = Math.floor(ph) * 3 + k; grainW[k] = Math.sin(Math.PI * (ph - Math.floor(ph))) ** 2; n2 += grainW[k] ** 2;
        for (let j = 0; j < 4; j++) grainOfs[k * 4 + j] = Math.imul(L * 4 + j, 0x9E3779B1) >>> 24; }
      for (let k = 0; k < 3; k++) grainW[k] /= Math.sqrt(n2);
      gl.useProgram(Po.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lo); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, hdr); gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, lvl);
      gl.uniform1i(Po.u.T, 0); gl.uniform1i(Po.u.R, 3); gl.uniform1i(Po.u.B, 1); gl.uniform1i(Po.u.G, 2);
      gl.uniform1f(Po.u.asp, W / H); gl.uniform1f(Po.u.rs, .0866 * zoom / .235 * .5); gl.uniform1f(Po.u.gain, .103 * 147456 / N * Math.pow(zoom / 1.13, 2));
      gl.uniform1f(Po.u.gs, 1 / (D * 1.85)); gl.uniform3fv(Po.u.gw, grainW); gl.uniform4fv(Po.u['go[0]'], grainOfs);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindSampler(0, null);
    }
    // 30 frames a second (Yannik asked for it for the film look), whatever the screen's refresh rate
    // A GPU that cannot keep up shows as frames arriving late. Every 2.5 s of drawing (after 1.5 s to warm up; gaps over
    // a second, a hidden tab or the footer scrolled away, do not count), under 20 frames a second it draws at 2/3 the
    // resolution, and once that would go under .6 pixels per CSS pixel it stops and leaves the still picture, so an
    // old computer or phone keeps scrolling smoothly
    const pace = now => { const d = now - last; if (!last || d > 1000) return; tt += d; nf++;
      if (tt > 2500) { if (tt / nf > 50) { DM = Math.min(DM, devicePixelRatio || 1) / 1.5; if (DM < .6) return quit(); size(); } tt = nf = 0; } };
    const loop = now => { raf = vis ? requestAnimationFrame(loop) : 0; if (W && now - last > 30) { pace(now); if (!dead) frame(now); } };
    const rel = e => { const r = el.getBoundingClientRect(); M.x = (e.clientX - r.left) / r.width - .5; M.y = .5 - (e.clientY - r.top) / r.height; };
    el.addEventListener('pointermove', e => { rel(e); M.in = true; });
    el.addEventListener('pointerleave', () => { M.in = false; M.hold = false; });
    el.addEventListener('pointerdown', e => { rel(e); M.in = true; M.hold = true; });
    addEventListener('pointerup', () => { M.hold = false; if (COARSE) M.in = false; });
    addEventListener('pointercancel', () => { M.hold = false; M.in = false; });
    // The footer sits under the page (brand.css: sticky, behind <main>), so it is "on screen" all the time. It runs
    // once the end of <main> has scrolled into view and the paper has lifted off it; on the night look, whose page is
    // translucent, it glows through the whole page.
    let onScreen = false, revealed = false;
    const night = () => { const v = document.documentElement.dataset.v; return v === 'night' || (v !== 'ivory' && matchMedia('(prefers-color-scheme: dark)').matches); };
    const wake = () => { vis = !dead && onScreen && (revealed || night()); if (vis && !raf && size()) { last = 0; raf = requestAnimationFrame(loop); } };
    // a passive scroll check, not an IntersectionObserver on the page's end: a fast fling or a jump to the bottom
    // can carry the end from below the screen to above it between two frames, and an observer reports nothing then
    const main = document.querySelector('main'), foot = el.closest('footer');
    const check = () => { const r = !main || main.getBoundingClientRect().bottom < innerHeight;
      foot?.classList.toggle('bh-under', !r); if (r !== revealed) { revealed = r; wake(); } };
    addEventListener('scroll', check, { passive: true }); addEventListener('resize', check); check();
    // and when the page grows or shrinks after load (pictures, the booking calendar), with no scroll to tell us
    if (main) new ResizeObserver(check).observe(main);
    new IntersectionObserver(es => { onScreen = es[0].isIntersecting; wake(); }).observe(el);
    new ResizeObserver(() => size()).observe(el);
  }
  // after the page has loaded, so the hole never delays the first paint or the ads
  const go = () => document.querySelectorAll('[data-bh="stage"]').forEach(start);
  if (document.readyState === 'complete') setTimeout(go, 50); else addEventListener('load', () => setTimeout(go, 50));
})();
