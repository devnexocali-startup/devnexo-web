// El cubo de DevNexo: el logo es un cubo visto desde la esquina.
// WebGL2 sin librerías. Cada pieza es una instancia que viaja entre "dispersa" (0) y "armada" (1).
(() => {
  const canvas = document.getElementById("cubo");
  const stages = [...document.querySelectorAll("[data-stage]")];
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!gl) { document.documentElement.classList.add("sin-webgl"); return; }

  const VS = `#version 300 es
  layout(location=0) in vec3 v; layout(location=1) in vec3 n;
  layout(location=2) in vec3 home; layout(location=3) in vec3 size;
  layout(location=4) in vec4 seed; layout(location=5) in float kind;
  uniform float uT,uP,uAspect,uScale,uSpread; uniform vec2 uCenter,uMouse; uniform mat3 uR;
  out vec3 vN; out vec3 vHome; out vec3 vL; flat out float vK;
  mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t),k=1.-c;return mat3(
    c+a.x*a.x*k,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,
    a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.y*a.z*k+a.x*s,
    a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k);}
  vec2 proj(vec3 p){return p.xy*(16./(16.-p.z))*uScale;}
  void main(){
    float t=clamp(uP*1.85-seed.w*.75,0.,1.); t=t*t*(3.-2.*t); float o=1.-t;
    vec3 axis=normalize(seed.xyz+vec3(.001,.002,.003));
    vec3 far=home*1.5+axis*(2.2+seed.w*3.4)*uSpread;
    far+=vec3(sin(uT*.5+seed.x*9.),cos(uT*.4+seed.y*9.),sin(uT*.45+seed.z*9.))*.22;
    vec3 c=mix(far,home,t);
    vec2 s=proj(uR*c)+uCenter*vec2(uAspect,1.);
    float d=length(s-uMouse*vec2(uAspect,1.))/uScale;
    float push=exp(-d*d*2.6)*(kind<.5?.62:.18);
    c+=normalize(home+.0001)*push;
    mat3 r=rot(axis,o*(3.+seed.w*4.)+o*uT*.25+push*.5);
    vec3 p=uR*(c+r*(v*size));
    vec2 q=proj(p)+uCenter*vec2(uAspect,1.);
    gl_Position=vec4(q.x/uAspect,q.y,-p.z*.06,1.);
    vN=r*n; vHome=home; vL=v; vK=kind;
  }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vN; in vec3 vHome; in vec3 vL; flat in float vK; out vec4 o;
  void main(){
    vec3 n=normalize(vN);
    float light=.44+.62*max(n.y,0.)+.40*max(n.x,0.)+.16*max(n.z,0.);
    float g=smoothstep(-1.5,1.5,vHome.x-vHome.z+vHome.y*.35);
    vec3 col=mix(vec3(.13,.50,.66),vec3(.25,.88,.50),g);
    if(vK>1.5){col=vec3(.27,.92,.54);light=max(light,.85);}
    else if(vK>.5){col=vec3(.97,.985,1.);light=.60+.42*max(n.y,0.)+.30*max(n.x,0.)+.12*max(n.z,0.);}
    vec3 a=abs(vL); float m=max(a.x,max(a.y,a.z)); float mid=a.x+a.y+a.z-m-min(a.x,min(a.y,a.z));
    if(vK<.5) light+=smoothstep(.40,.5,mid)*.16;
    o=vec4(min(col*light,1.),1.);
  }`;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = Object.fromEntries(["uT", "uP", "uSpread", "uAspect", "uScale", "uCenter", "uMouse", "uR"].map(k => [k, gl.getUniformLocation(prog, k)]));

  // Geometría de un cubo unitario
  const verts = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const b = (ax + 1) % 3, c = (ax + 2) % 3;
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [i, j] of quad) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[ax] = s / 2; p[b] = i / 2; p[c] = j / 2; n[ax] = s;
      verts.push(...p, ...n);
    }
  }
  // Piezas: gema 6x6x6 (solo la cáscara), anillo abierto y punto verde
  let h = 7;
  const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647;
  const inst = [];
  const add = (p, s, k) => inst.push(...p, ...s, rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1, rnd(), k);
  const N = 6, step = 2 / N;
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++)
    if ([x, y, z].some(q => q === 0 || q === N - 1))
      add([x, y, z].map(q => -1 + step * (q + .5)), [step * .93, step * .93, step * .93], 0);
  const R = 1.62, W = .24;
  const edges = [ // eje que recorre, los otros dos fijos, desde, hasta
    [0, { 1: R, 2: -R }, -R, .55], [2, { 0: -R, 1: R }, -R, R], [1, { 0: -R, 2: R }, -R, R],
    [0, { 1: -R, 2: R }, -R, R], [2, { 0: R, 1: -R }, -R, R], [1, { 0: R, 2: -R }, -R, R - .5],
  ];
  for (const [ax, fix, from, to] of edges) {
    const a = from - W / 2, b = to + W / 2, k = 6, len = (b - a) / k;
    for (let i = 0; i < k; i++) {
      const p = [0, 0, 0], s = [W, W, W];
      for (const f in fix) p[f] = fix[f];
      p[ax] = a + len * (i + .5); s[ax] = len;
      add(p, s, 1);
    }
  }
  add([R, R + .12, -R], [.36, .36, .36], 2);

  const buffer = (data, stride, attrs, div) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const [loc, n, off] of attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4);
      gl.vertexAttribDivisor(loc, div);
    }
  };
  buffer(verts, 6, [[0, 3, 0], [1, 3, 3]], 0);
  buffer(inst, 11, [[2, 3, 0], [3, 3, 3], [4, 4, 6], [5, 1, 10]], 1);
  const count = inst.length / 11;
  gl.enable(gl.DEPTH_TEST);

  const mouse = { x: 9, y: 9, tx: 0, ty: 0 }, look = { x: 0, y: 0 };
  addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2;
    mouse.tx = mouse.x; mouse.ty = mouse.y;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { mouse.x = mouse.y = 9; mouse.tx = mouse.ty = 0; });

  const mul = (a, b) => a.map((r, i) => r.map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
  const Ry = t => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]];
  const Rx = t => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
  const ISO = mul(Rx(Math.asin(1 / Math.sqrt(3))), Ry(-Math.PI / 4));

  const state = { form: 0, p: quiet.matches ? 1 : 0, m: { x: 9, y: 9 } };
  window.cuboFormulario = v => { state.form = v; };
  let last = performance.now(), time = 0, current = null, dirty = true;

  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .1); last = now;
    let stage = null, rect, best = 0;
    for (const s of stages) {
      const host = s.closest("section").getBoundingClientRect();
      const seen = Math.min(host.bottom, innerHeight) - Math.max(host.top, 0);
      if (seen > best) { best = seen; stage = s; }
    }
    if (!stage) { if (dirty) { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); dirty = false; } current = null; return; }
    rect = stage.getBoundingClientRect(); dirty = true;
    const still = quiet.matches, contact = stage.dataset.stage === "contacto";
    if (!still) time += dt;
    const leave = contact ? 0 : Math.min(Math.max(scrollY / (innerHeight * .9), 0), 1);
    const target = contact ? .56 + .44 * state.form : 1 - leave * .75;
    if (current !== stage) { if (current === null && contact) state.p = target; current = stage; }
    state.p = still ? (contact ? target : 1) : state.p + (target - state.p) * (1 - Math.exp(-dt * 2.4));
    const e = 1 - Math.exp(-dt * 5);
    look.x += (mouse.tx - look.x) * e; look.y += (mouse.ty - look.y) * e;
    // sale de reposo (9) sin barrer toda la pantalla
    if (state.m.x > 5 || mouse.x > 5) { state.m.x = mouse.x; state.m.y = mouse.y; }
    state.m.x += (mouse.x - state.m.x) * e; state.m.y += (mouse.y - state.m.y) * e;

    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), hh = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    gl.viewport(0, 0, w, hh);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const o = 1 - state.p;
    const yaw = still ? 0 : look.x * .3 + Math.sin(time * .45) * .13 + o * 2.2;
    const pitch = still ? 0 : -look.y * .2 + Math.sin(time * .33) * .06 + o * .5;
    const M = mul(mul(Rx(pitch), Ry(yaw)), ISO);
    const VW = canvas.clientWidth, VH = canvas.clientHeight;
    gl.uniform1f(U.uT, time); gl.uniform1f(U.uSpread, contact ? .2 : 1); gl.uniform1f(U.uP, state.p); gl.uniform1f(U.uAspect, VW / VH);
    gl.uniform1f(U.uScale, Math.min(rect.width, rect.height) / VH / 2.95 * (contact ? .66 + .34 * Math.max(0, (state.p - .56) / .44) : 1));
    gl.uniform2f(U.uCenter, (rect.left + rect.width / 2) / VW * 2 - 1, 1 - (rect.top + rect.height / 2) / VH * 2);
    gl.uniform2f(U.uMouse, still ? 9 : state.m.x, still ? 9 : state.m.y);
    gl.uniformMatrix3fv(U.uR, true, M.flat());
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
  };
  requestAnimationFrame(frame);
  canvas.addEventListener("webglcontextlost", () => document.documentElement.classList.add("sin-webgl"));
})();
