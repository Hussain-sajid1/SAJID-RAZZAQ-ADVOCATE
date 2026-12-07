// Night model of central Faisalabad. Streets: © OpenStreetMap contributors (ODbL).
// 1 unit = 10 m, the Clock Tower is the origin, north is -z.
// Build: npx esbuild src/city.js --bundle --minify --outfile=assets/city.js  (needs three@0.170)
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeGlow } from './glow.js';
import data from './faisalabad.js';

const canvas = document.getElementById('city'), flight = document.getElementById('top');
const still = !document.documentElement.classList.contains('fly');
const small = matchMedia('(max-width: 760px)');
const NIGHT = new T.Color(0x0a1024);

function start() {
  const r = new T.WebGLRenderer({ canvas, antialias: small.matches, powerPreference: 'high-performance' });
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
  const scene = new T.Scene(); scene.background = NIGHT;
  const cam = new T.PerspectiveCamera(38, 1, .5, 420);
  const time = { value: 0 }, prog = { value: 0 }, wake = { value: 0 };

  // ---- sky: navy overhead, the warm haze of the city at the horizon, stars
  const sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){float y=max(d.y,0.);vec3 c=mix(vec3(.030,.034,.085),vec3(.004,.008,.028),smoothstep(0.,.4,y));
    c+=vec3(.105,.046,.020)*exp(-y*11.);vec3 q=floor(d*260.);float s=step(.9915,h(q))*smoothstep(.04,.3,y);
    vec3 f=fract(d*260.)-.5;c+=s*(1.-smoothstep(.0,.3,length(f)))*.8*h(q+3.);gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  sky.renderOrder = 2; scene.add(sky); // drawn last, only where nothing covers it

  const fogGLSL = `vec3 fogIt(vec3 c,vec3 w){float f=smoothstep(45.,165.,distance(w,cameraPosition))*(1.-.85*smoothstep(30.,60.,cameraPosition.y));return mix(c,vec3(.125,.080,.090),f);}`;

  const ground = new T.Mesh(new T.CircleGeometry(290, 48).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;${fogGLSL}void main(){float l=length(w.xz);vec3 c=vec3(.010,.014,.032)+vec3(.30,.14,.045)*exp(-l*.16);gl_FragColor=vec4(fogIt(c,w),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  ground.position.y = -.02; ground.renderOrder = 1; scene.add(ground);

  // ---- streets as ribbons of light, with traffic running along them
  function ribbon(lines, y) {
    const pos = [], col = [], uv = [], idx = [];
    for (const { p, w, c } of lines) {
      let L = Math.random() * 100;
      const base = pos.length / 3, n = p.length;
      for (let i = 0; i < n; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
        if (i) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        for (const s of [1, -1]) { pos.push(p[i][0] - dz * w * s / 2, y, p[i][1] + dx * w * s / 2); col.push(...c); uv.push(L, s); }
        if (i) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const W = [.34, .6, 1.0, .8], C = [[.075, .052, .042], [.34, .19, .075], [.50, .27, .10], [1.5, .78, .24]];
  const pts = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
  const lines = data.roads.map(x => ({ p: pts(x.slice(1)), w: W[x[0]], c: C[x[0]] })).sort((a, b) => a.w - b.w);
  scene.add(new T.Mesh(ribbon(lines, .02), new T.ShaderMaterial({
    vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: time, k: wake },
    vertexShader: 'varying vec3 c,w;varying vec2 u;void main(){c=color;u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t,k;varying vec3 c,w;varying vec2 u;
    float car(float x){float f=fract(x);return smoothstep(.0,.05,f)*(1.-smoothstep(.05,.16,f));}
    void main(){float e=1.-abs(u.y);float b=smoothstep(0.,.55,e);
    float m=step(.25,c.r);float a=car(u.x*.11-t*.16)*smoothstep(0.,.25,u.y)*(1.-smoothstep(.4,.8,u.y));
    float d=car(u.x*.09+t*.13)*smoothstep(0.,.25,-u.y)*(1.-smoothstep(.4,.8,-u.y));
    vec3 q=c*b*.62+m*(a*vec3(1.2,1.,.72)+d*vec3(1.15,.22,.10))*1.1;
    float l=length(w.xz);q*=smoothstep(l*.9-8.,l*.9+8.,k*130.);
    q*=1.-smoothstep(55.,150.,distance(w,cameraPosition))*.85;gl_FragColor=vec4(q,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })));

  // ---- the road to court: draws itself as you scroll
  const rp = new T.CatmullRomCurve3(data.route.map(p => new T.Vector3(p[0], 0, p[1])), false, 'catmullrom', .12);
  const rl = rp.getLength(), fine = rp.getSpacedPoints(160).map(v => [v.x, v.z]);
  const rg = ribbon([{ p: fine, w: .62, c: [1, 1, 1] }], .06);
  { const u = rg.attributes.uv, o = u.getX(0); for (let i = 0; i < u.count; i++) u.setX(i, (u.getX(i) - o) / rl); }
  scene.add(new T.Mesh(rg, new T.ShaderMaterial({
    side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { p: prog, t: time },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float p,t;varying vec2 u;void main(){if(u.x>p)discard;float e=smoothstep(0.,.6,1.-abs(u.y));
    float h=1.-smoothstep(0.,.06,p-u.x);gl_FragColor=vec4(vec3(2.6,.50,.20)*e*(1.+h*1.5+.25*sin(u.x*60.-t*5.)),1.);
    #include <colorspace_fragment>
    }` })));

  // ---- buildings
  const bg = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const bmat = new T.ShaderMaterial({
    uniforms: { t: time, k: wake },
    vertexShader: `uniform float k;varying vec3 n,w,o;varying float id;void main(){mat4 m=modelMatrix*instanceMatrix;vec3 c=m[3].xyz;
    float l=length(c.xz);float g=smoothstep(l*.9-6.,l*.9+16.,k*130.);vec3 q=position;q.y*=g;
    vec4 x=m*vec4(q,1.);w=x.xyz;n=normalize(mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))));
    o=position*vec3(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz));id=fract(sin(dot(c.xz,vec2(12.98,78.23)))*43758.5);
    gl_Position=projectionMatrix*viewMatrix*x;}`,
    fragmentShader: `uniform float t;varying vec3 n,w,o;varying float id;${fogGLSL}
    float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
    void main(){float top=step(.5,n.y);float l=length(w.xz);
    vec3 base=mix(vec3(.020,.028,.062),vec3(.036,.048,.098),id);
    base*=.75+.35*max(dot(n,normalize(vec3(-.5,.6,.6))),0.)+top*.35;
    vec3 tow=normalize(vec3(0.,3.5,0.)-w);float glow=exp(-l*.085);base+=vec3(.62,.28,.085)*glow*max(dot(n,tow),.08);
    float street=exp(-max(w.y,0.)*2.6)*(1.-top);base+=vec3(.26,.125,.045)*street*(.35+.65*id);
    float sx=abs(n.x)>.5||abs(n.z)>.5?1.:1.;vec2 g=vec2((dot(o.xz,vec2(1.))),o.y)*vec2(3.4,3.0);vec2 c=floor(g),f=fract(g);
    float on=step(.80,h(c+id*97.+floor(atan(n.x,n.z)*3.)));float tw=step(.04,fract(h(c+id*13.)*9.+t*.012));
    float win=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.75)*(1.-top)*on*tw*step(.4,c.y);
    base+=mix(vec3(1.,.62,.26),vec3(.75,.86,1.),step(.86,h(c*3.+id)))*win*.62*step(l,200.);
    gl_FragColor=vec4(fogIt(base,w),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  // in city blocks, so blocks off screen are skipped and near ones are drawn first
  const blocks = new Map(), S = small.matches ? 60 : 30; // bigger blocks on a phone: fewer draw calls
  for (const b of data.boxes) { const k = Math.round(b[0] / S) + ',' + Math.round(b[1] / S); blocks.has(k) ? blocks.get(k).push(b) : blocks.set(k, [b]); }
  const ob = new T.Object3D();
  for (const [k, list] of blocks) {
    const [x, z] = k.split(',').map(v => v * S), m = new T.InstancedMesh(bg, bmat, list.length); m.position.set(x, 0, z);
    list.forEach((b, i) => { ob.position.set(b[0] - x, 0, b[1] - z); ob.rotation.y = b[4]; ob.scale.set(b[2], b[5], b[3]); ob.updateMatrix(); m.setMatrixAt(i, ob.matrix); });
    m.computeBoundingSphere(); scene.add(m);
  }

  // ---- the Clock Tower
  const tower = new T.Group(); scene.add(tower);
  const stone = new T.MeshStandardMaterial({ color: 0xb0583c, roughness: .9 }), trim = new T.MeshStandardMaterial({ color: 0xe0a878, roughness: .85 }), dark = new T.MeshStandardMaterial({ color: 0x1b0d0a, emissive: 0xff9a3c, emissiveIntensity: .55 });
  const box = (w, h, y, m, d = w) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.y = y + h / 2; tower.add(b); return b; };
  const tap = (a, b, h, y, m) => { const g = new T.CylinderGeometry(a * Math.SQRT1_2, b * Math.SQRT1_2, h, 4, 1); g.rotateY(Math.PI / 4); const q = new T.Mesh(g.toNonIndexed(), m); q.geometry.computeVertexNormals(); q.position.y = y + h / 2; tower.add(q); };
  box(3.0, .18, 0, trim); box(2.5, .18, .18, trim); box(1.9, 1.35, .36, stone); box(2.1, .14, 1.71, trim);
  tap(1.28, 1.6, 2.3, 1.85, stone); box(1.5, .16, 4.15, trim); box(1.34, 1.3, 4.31, stone); box(1.6, .14, 5.61, trim);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const p = new T.Mesh(new T.BoxGeometry(.2, .75, .2), stone); p.position.set(x * .48, 6.12, z * .48); tower.add(p);
    const q = new T.Mesh(new T.ConeGeometry(.13, .42, 8), trim); q.position.set(x * .68, 5.95, z * .68); tower.add(q);
    const s = new T.Mesh(new T.CylinderGeometry(.16, .22, 1.4, 8), trim); s.position.set(x * .98, 1.05, z * .98); tower.add(s);
    const k = new T.Mesh(new T.SphereGeometry(.2, 12, 8), trim); k.position.set(x * .98, 1.85, z * .98); tower.add(k);
  }
  const lamp = box(.5, .6, 5.8, new T.MeshBasicMaterial({ color: new T.Color(1.6, .85, .3) }));
  box(1.25, .12, 6.5, trim);
  const dome = new T.Mesh(new T.SphereGeometry(.5, 20, 12, 0, 7, 0, 1.57), stone); dome.scale.y = 1.35; dome.position.y = 6.62; tower.add(dome);
  const fin = new T.Mesh(new T.ConeGeometry(.06, .7, 8), trim); fin.position.y = 7.6; tower.add(fin);
  const arch = new T.Shape(); arch.moveTo(-.3, 0); arch.lineTo(-.3, .62); arch.quadraticCurveTo(-.28, .92, 0, 1.08); arch.quadraticCurveTo(.28, .92, .3, .62); arch.lineTo(.3, 0);
  const slit = new T.Shape(); slit.moveTo(-.13, 0); slit.lineTo(-.13, .6); slit.quadraticCurveTo(0, .86, .13, .6); slit.lineTo(.13, 0);
  const cc = document.createElement('canvas'); cc.width = cc.height = 256; const cx = cc.getContext('2d'), ct = new T.CanvasTexture(cc); ct.colorSpace = T.SRGBColorSpace;
  const face = new T.MeshBasicMaterial({ map: ct, transparent: true });
  for (let i = 0; i < 4; i++) {
    const g = new T.Group(); g.rotation.y = i * Math.PI / 2; tower.add(g);
    const a = new T.Mesh(new T.ShapeGeometry(arch, 8), dark); a.position.set(0, .4, .96); g.add(a);
    const s = new T.Mesh(new T.ShapeGeometry(slit, 8), dark); s.position.set(0, 2.5, .765); s.rotation.x = -.07; g.add(s);
    const f = new T.Mesh(new T.CircleGeometry(.5, 40), face); f.position.set(0, 4.96, .69); g.add(f);
  }
  { // one mesh per material instead of about fifty
    tower.updateMatrixWorld(true); const by = new Map();
    tower.traverse(o => { if (o.isMesh) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); by.has(o.material) ? by.get(o.material).push(g) : by.set(o.material, [g]); } });
    tower.clear(); for (const [m, g] of by) tower.add(new T.Mesh(mergeGeometries(g), m));
  }
  scene.add(new T.HemisphereLight(0x5a70b8, 0x8a4a22, .8));
  for (const [x, z, i] of [[6, 7, 90], [-6, 6, 60], [5, -6, 50]]) { const l = new T.PointLight(0xffb469, i, 24, 1.7); l.position.set(x, 1.2, z); scene.add(l); }

  let shown = -1;
  function clock() {
    const d = new Date(Date.now() + 5 * 36e5), h = d.getUTCHours(), m = d.getUTCMinutes(); if (m === shown) return; shown = m;
    cx.clearRect(0, 0, 256, 256); cx.fillStyle = '#ffe9c4'; cx.beginPath(); cx.arc(128, 128, 126, 0, 7); cx.fill();
    cx.lineWidth = 10; cx.strokeStyle = '#4a2417'; cx.beginPath(); cx.arc(128, 128, 120, 0, 7); cx.stroke();
    cx.strokeStyle = cx.fillStyle = '#1b1210'; cx.lineCap = 'round';
    const ln = (a, r0, r1, w) => { cx.lineWidth = w; cx.beginPath(); cx.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0); cx.lineTo(128 + Math.sin(a) * r1, 128 - Math.cos(a) * r1); cx.stroke(); };
    for (let i = 0; i < 12; i++) ln(i * Math.PI / 6, 94, 108, i % 3 ? 6 : 11);
    ln((h % 12 + m / 60) * Math.PI / 6, -10, 58, 14); ln(m * Math.PI / 30, -14, 88, 9); ct.needsUpdate = true;
  }

  // ---- the office: a pulsing ring and a column of light
  const end = data.route[3], mk = new T.Group(); mk.position.set(end[0], 0, end[1]); scene.add(mk);
  const gm = f => new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: time, p: prog }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float t,p;varying vec2 u;void main(){float on=smoothstep(.9,1.,p);${f}
    #include <colorspace_fragment>
    }` });
  const beam = new T.Mesh(new T.CylinderGeometry(.05, .13, 9, 20, 1, true).translate(0, 4.5, 0), gm('gl_FragColor=vec4(vec3(2.4,.55,.22)*pow(clamp(1.-u.y,0.,1.),1.6)*on*.75,1.);'));
  const ring = new T.Mesh(new T.CircleGeometry(4, 48).rotateX(-Math.PI / 2), gm('float d=length(u-.5)*2.;float f=fract(t*.32);float q=(1.-smoothstep(0.,.07,abs(d-f)))*(1.-f)+(1.-smoothstep(0.,.22,d))*.7;gl_FragColor=vec4(vec3(2.4,.55,.22)*q*on,1.);'));
  ring.position.y = .1; mk.add(beam, ring);

  scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = false; // only the camera moves

  // ---- camera path: [progress, position, look at]
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const wide = [
    [0, V(13, 10.5, 34), V(11, 4.6, 0)], [.14, V(12, 14, 33), V(7, 3, 0)],
    [.28, V(-13, 66, 12), V(-13, 0, -1)], [.40, V(-13, 64, 11), V(-13, 0, -1)],
    [.56, V(-13, 12, 21), V(-2.5, 3.2, -8)], [.66, V(-10, 13.5, 18), V(1, 1.5, -16)],
    [.84, V(10, 14, -23), V(7, 0, -52)], [1, V(8, 12, -27), V(7.5, .5, -52)]];
  const tall = [
    [0, V(8, 12, 44), V(4, 3.2, 0)], [.14, V(5, 16, 44), V(0, 6, 0)],
    [.28, V(0, 96, 22), V(0, 0, 12)], [.40, V(0, 94, 21), V(0, 0, 12)],
    [.56, V(-9, 14, 24), V(3, -1, -6)], [.66, V(-2, 13, 15), V(10, -3, -14)],
    [.84, V(14, 19, -22), V(13, -3, -50)], [1, V(14, 17, -26), V(13, -3, -50)]];
  // one continuous curve through the points (monotone cubic): no stop and start at each one
  const A = V(), B = V();
  function curve(K) {
    const n = K.length, t = K.map(k => k[0]), v = K.map(k => [...k[1].toArray(), ...k[2].toArray()]), m = v.map(() => Array(6).fill(0));
    for (let c = 0; c < 6; c++) for (let i = 1; i < n - 1; i++) {
      const a = (v[i][c] - v[i - 1][c]) / (t[i] - t[i - 1]), b = (v[i + 1][c] - v[i][c]) / (t[i + 1] - t[i]); if (a * b > 0) m[i][c] = 2 * a * b / (a + b);
    }
    return p => {
      let i = 0; while (i < n - 2 && p > t[i + 1]) i++;
      const h = t[i + 1] - t[i], u = (p - t[i]) / h, q = u * u, w = q * u, f = c => (2 * w - 3 * q + 1) * v[i][c] + (w - 2 * q + u) * h * m[i][c] + (3 * q - 2 * w) * v[i + 1][c] + (w - q) * h * m[i + 1][c];
      A.set(f(0), f(1), f(2)); B.set(f(3), f(4), f(5));
    };
  }
  const goWide = curve(wide), goTall = curve(tall), pose = p => (cam.aspect < .9 ? goTall : goWide)(p);

  const glow = small.matches ? null : makeGlow(r, scene, cam);
  const pr = Math.min(devicePixelRatio, small.matches ? 1.6 : 1.5);
  let range = 1, cw = 0, ch = 0;
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; range = Math.max(1, flight.offsetHeight - h); if (w === cw && h === ch) return; cw = w; ch = h;
    r.setPixelRatio(pr); r.setSize(w, h, false); if (glow) glow.size(Math.floor(w * pr), Math.floor(h * pr));
    cam.aspect = w / h; cam.updateProjectionMatrix(); range = Math.max(1, flight.offsetHeight - h);
  }
  const ro = new ResizeObserver(() => { size(); if (still) draw(); }); ro.observe(canvas); ro.observe(flight); size();

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; }, { passive: true });
  const target = () => still ? 0 : Math.min(1, Math.max(0, scrollY / range));
  let p = target(), t0 = null, last = 0, raf = 0;
  function draw() {
    clock(); pose(p);
    const u = still ? 1 : 1 - Math.pow(1 - Math.min(1, time.value / 3.4), 4); wake.value = still ? 1 : Math.min(1, time.value / 2.6);
    A.y += (1 - u) * 46; A.z += (1 - u) * 12;
    cam.position.set(A.x + mouse.x * 3.2, A.y - mouse.y * 1.6, A.z); cam.lookAt(B);
    prog.value = still ? 0 : Math.min(1, Math.max(0, (p - .46) / .34));
    glow ? glow.render() : r.render(scene, cam);
    canvas.classList.add('on');
  }
  function tick(now) {
    raf = requestAnimationFrame(tick); if (t0 === null) { t0 = last = now; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; time.value += dt;
    p += (target() - p) * (1 - Math.exp(-dt * 13)); const e = 1 - Math.exp(-dt * 3.2); mouse.x += (mouse.tx - mouse.x) * e; mouse.y += (mouse.ty - mouse.y) * e; draw();
  }
  if (still) return draw();
  // compile the shaders off the main thread first, so the page never freezes while it loads
  const run = () => new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(tick); } }).observe(flight);
  clock(); pose(p); cam.position.copy(A); cam.lookAt(B);
  if (glow) r.setRenderTarget(glow.full);
  const ready = r.compileAsync(scene, cam); r.setRenderTarget(null); ready.then(run, run);
}
const off = e => { document.documentElement.classList.add('no-gl'); console.warn('City model off:', e.message); };
requestAnimationFrame(() => setTimeout(() => { try { start(); } catch (e) { off(e); } }, 0)); // after the first paint
