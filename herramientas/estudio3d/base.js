// Base común de los videos 3D del canal. Sale de la escena del cohete y del personaje de la marca. Todo se calcula desde el tiempo.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, Effect, EffectAttribute, BlendFunction } from 'postprocessing';
// el tamaño sale del lienzo de video.html: 1080x1920 en Shorts, 1920x1080 en videos largos
const W = document.getElementById('c').width, H = document.getElementById('c').height, FPS = 30, TAU = Math.PI * 2, NAR = '#FF6B1A', NARC = '#FF8A3D', BLA = '#FFFFFF', BG = '#0B1426';
const PALABRAS = await (await fetch('audio/palabras.json')).json();
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, pr = (t, a, d) => clamp((t - a) / d);
const io = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); }, out = t => 1 - Math.pow(1 - clamp(t), 3), inn = t => Math.pow(clamp(t), 3);
const h2 = (a, b) => { let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const mix = (p, q, t) => p.map((v, i) => Array.isArray(v) ? mix(v, q[i], t) : lerp(v, q[i], t));
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const RUIDO = `float hh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return .5*ns(p) + .25*ns(p*2.03) + .125*ns(p*4.1) + .0625*ns(p*8.2); }`;

// ---------- motor de imagen ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NoToneMapping;
const cam = new THREE.PerspectiveCamera(34, W / H, .1, 400);
const mat = (color, roughness = .5, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// reflejos: estudio sencillo con paneles azules y un panel cálido
const envS = new THREE.Scene(); envS.background = new THREE.Color('#060b18');
const panel = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envS.add(m); };
panel('#8fb4ff', 5, -8, 5, 3, 3, 9); panel('#ffffff', 5, 5, 9, 4, 6, 3); panel('#ff8a40', 3, 7, -2, -5, 5, 5); panel('#2b4a90', 2, 0, -9, 0, 14, 14);
const ENV = new THREE.PMREMGenerator(renderer).fromScene(envS, .03).texture;

// ---------- cielo común ----------
function cielo(suelo) {
  return new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: suelo }, aire: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform float s, aire; ${RUIDO}
      void main(){ vec3 n = normalize(d); vec3 c = vec3(.0033,.007,.019);
        float a = fbm(n*3.+4.), b = fbm(n*5.+a*2.);
        c += vec3(.012,.035,.11) * smoothstep(.42,.8,a) * 1.5; c += vec3(.16,.045,.012) * smoothstep(.5,.8,b) * smoothstep(.4,.7,a) * (1.-s*.6);
        if (s > .5) { float y = max(n.y, 0.); c += vec3(.02,.05,.14) * exp(-y*5.); c += vec3(.55,.15,.03) * exp(-y*17.) * (.45 + .55*smoothstep(.2,-.9,n.x)); }
        c = mix(c, vec3(.022,.075,.21) * (1.15 - .75*n.y) + c*.4, aire); gl_FragColor = vec4(c, 1.); }` }));
}
const discoTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function puntos(n, size, col, f) { const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set(f(i), i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ size, map: discoTex, color: new THREE.Color(...col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.frustumCulled = false; return m; }

// ---------- bolas de fuego, humo y polvo: instancias con «calor» ----------
class Nubes {
  constructor(n) {
    const g = new THREE.IcosahedronGeometry(1, 5); this.n = n; this.calor = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.sem = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('calor', this.calor); g.setAttribute('sem', this.sem);
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, luz: { value: V3(-.5, .75, .5).normalize() }, humo: { value: new THREE.Color('#5c74a8') } },
      vertexShader: `attribute float calor, sem; varying float c, r; varying vec3 n, v; uniform float t; ${RUIDO}
        void main(){ c = calor; r = ns(position*2.1 + sem*40. + vec3(0,t*1.6,0)); vec3 p = position * (.76 + .5*r); vec4 w = modelMatrix * instanceMatrix * vec4(p,1.); n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normalize(position + (r-.5)*.5)); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying float c, r; varying vec3 n, v; uniform vec3 luz, humo;
        void main(){ float f = max(dot(normalize(n), v), 0.); float k = clamp(c * (.62 + .5*f) + (r-.5)*.28*step(.001,c), 0., 1.2);
          vec3 fuego = mix(vec3(.10,.012,.004), vec3(1.0,.13,.012), smoothstep(.08,.4,k)); fuego = mix(fuego, vec3(2.3,.62,.07), smoothstep(.4,.72,k)); fuego = mix(fuego, vec3(5.,3.2,1.35), smoothstep(.74,1.05,k));
          float l = .22 + .78*max(dot(normalize(n), luz), 0.); vec3 polvo = humo * l + vec3(.5,.14,.03) * pow(max(1.-f,0.), 2.) * .5;
          gl_FragColor = vec4(mix(polvo, fuego, smoothstep(0.,.03,c)), 1.); }` }), n);
    this.m.frustumCulled = false; this.i = 0; this.M = new THREE.Matrix4();
  }
  inicia(t) { this.i = 0; this.m.material.uniforms.t.value = t; }
  pon(p, s, calor, sem) { if (this.i >= this.n || s <= .002) return; this.M.makeScale(s, s, s).setPosition(p); this.m.setMatrixAt(this.i, this.M); this.calor.array[this.i] = calor; this.sem.array[this.i] = sem; this.i++; }
  cierra() { this.m.count = this.i; this.m.instanceMatrix.needsUpdate = this.calor.needsUpdate = this.sem.needsUpdate = true; }
}

const sombra = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const POSE = { //      pieI       pieD       rodI        rodD        cadera     hombro      cabeza     codoI       manoI       codoD      manoD
  pie:   [[-62, 0], [62, 0], [-48, -125], [72, -128], [0, -250], [6, -425], [16, -545], [-72, -335], [-64, -232], [82, -340], [112, -245]],
  agacha:[[-62, 0], [62, 0], [-2, -122], [112, -118], [-40, -170], [48, -318], [92, -425], [-46, -290], [-138, -262], [0, -238], [-86, -200]],
  sube:  [[-66, -14], [54, -46], [6, -136], [122, -168], [4, -250], [34, -422], [56, -540], [-74, -450], [-136, -545], [128, -446], [204, -530]],
  aire:  [[92, -6], [166, -44], [52, -128], [118, -168], [-8, -258], [-62, -428], [-66, -546], [-168, -470], [-236, -560], [44, -484], [118, -556]],
  cae:   [[-88, 0], [80, 0], [-100, -112], [96, -112], [-20, -186], [-10, -356], [14, -470], [-124, -372], [-210, -430], [98, -372], [184, -424]],
  gana:  [[-66, 0], [66, 0], [-52, -126], [72, -128], [0, -252], [4, -430], [20, -550], [-86, -350], [-70, -240], [96, -510], [84, -630]],
};
const per = new THREE.Group(); 
const traje = mat(NAR, .62), trajeO = mat('#d9480c', .66), claro = mat('#f4f6fb', .4), oscM = mat('#16233f', .5, .2);
const M = {}; const esf = (r, m) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), m); per.add(o); return o; };
M.torso = new THREE.Mesh(new THREE.CapsuleGeometry(.205, .34, 12, 32), traje); per.add(M.torso);
M.cint = new THREE.Mesh(new THREE.TorusGeometry(.2, .03, 12, 40), oscM); per.add(M.cint);
M.cuello = new THREE.Mesh(new THREE.TorusGeometry(.15, .045, 14, 40), claro); per.add(M.cuello);
M.moch = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .22, 8, 24), claro); M.moch.scale.z = 1.35; per.add(M.moch);
M.cabeza = new THREE.Group(); per.add(M.cabeza); { const c = new THREE.Mesh(new THREE.SphereGeometry(.285, 48, 36), traje); c.scale.y = .97; M.cabeza.add(c);
  const marco = new THREE.Mesh(new THREE.SphereGeometry(.24, 40, 30), claro); marco.scale.set(.75, .82, 1.03); marco.position.x = .125; M.cabeza.add(marco);
  const vis = new THREE.Mesh(new THREE.SphereGeometry(.225, 48, 36), mat('#07122b', .05, .35, { envMapIntensity: 3 })); vis.scale.set(.82, .78, 1.0); vis.position.x = .147; M.cabeza.add(vis);
  for (const z of [-1, 1]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(.075, .085, .05, 28), claro); o.rotation.x = Math.PI / 2; o.position.set(-.03, 0, z * .285); M.cabeza.add(o); }
  // ojos: dos luces blancas en el visor dan expresión sin copiar caras ajenas
  M.ojos = [-1, 1].map(z => { const o = new THREE.Mesh(new THREE.SphereGeometry(.034, 20, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.7, 2.1) })); o.position.set(.327, .015, z * .078); o.scale.x = .35; M.cabeza.add(o); return o; }); }
M.lim = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(new THREE.BufferGeometry(), i % 2 ? traje : trajeO); per.add(m); return m; });
M.man = [esf(.088, claro), esf(.088, claro)]; M.hom = [esf(.118, trajeO), esf(.118, traje)];
M.bota = [0, 1].map(() => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CapsuleGeometry(.085, .13, 10, 24), claro); b.rotation.z = Math.PI / 2; b.position.set(.05, .085, 0); g.add(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(.092, .1, .13, 24), claro); c.position.set(-.01, .16, 0); g.add(c); const s = new THREE.Mesh(new THREE.CapsuleGeometry(.078, .15, 6, 20), oscM); s.rotation.z = Math.PI / 2; s.scale.set(.28, 1, 1.02); s.position.set(.05, .022, 0); g.add(s); per.add(g); return g; });
sombra(per);
const Y = V3(0, 1, 0), QQ = new THREE.Quaternion();
function posa(P, mira, parpado, aire) {
  const K = 1 / 350, sub = i => clamp((P[5][1] - P[i][1] + 30) / 130), z = [-.12, .12, -.14, .14, 0, 0, 0, -.29 - .14 * sub(8), -.3 - .4 * sub(8), .29 + .14 * sub(10), .3 + .4 * sub(10)], J = P.map((p, i) => V3(p[0] * K, -p[1] * K, z[i]));
  const eje = J[5].clone().sub(J[4]), L = eje.length(); eje.normalize(); QQ.setFromUnitVectors(Y, eje);
  M.torso.position.copy(J[4]).lerp(J[5], .5); M.torso.quaternion.copy(QQ); M.torso.scale.set(1, L / .5, 1.12);
  M.cint.position.copy(J[4]).addScaledVector(eje, .06); M.cint.quaternion.copy(QQ).multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2)); M.cint.scale.set(1.03, 1.15, 1);
  M.cuello.position.copy(J[5]).addScaledVector(eje, .13); M.cuello.quaternion.copy(M.cint.quaternion);
  M.moch.position.copy(J[4]).lerp(J[5], .62).add(V3(-.23, 0, 0).applyQuaternion(QQ)); M.moch.quaternion.copy(QQ);
  M.cabeza.position.copy(J[6]); const nk = J[6].clone().sub(J[5]).normalize(); M.cabeza.quaternion.setFromUnitVectors(Y, nk).slerp(new THREE.Quaternion(), .5).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, mira[0], mira[1])));
  M.ojos.forEach(o => o.scale.y = parpado);
  [[J[5].clone().setZ(-.21), J[7], J[8], .088], [J[5].clone().setZ(.21), J[9], J[10], .088], [J[4].clone().setZ(-.1), J[2], J[0].clone().add(V3(0, .17, 0)), .112], [J[4].clone().setZ(.1), J[3], J[1].clone().add(V3(0, .17, 0)), .112]].forEach(([a, b, c, r], i) => { M.lim[i].geometry.dispose(); M.lim[i].geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, c], false, 'centripetal'), 22, r, 18, false); });
  M.hom[0].position.copy(J[5]).setZ(-.2); M.hom[1].position.copy(J[5]).setZ(.2); M.man[0].position.copy(J[8]); M.man[1].position.copy(J[10]);
  [0, 1].forEach(i => { M.bota[i].position.copy(J[i]); M.bota[i].rotation.z = aire * (Math.atan2(J[i + 2].y - J[i].y, J[i + 2].x - J[i].x) - Math.PI / 2) * .75; });
}
// ---------- posproceso ----------
class Barrido extends Effect { constructor() { super('Barrido', `uniform float k; uniform vec2 dir; vec4 sano(vec2 p){ vec4 c = texture2D(inputBuffer, clamp(p, .001, .999)); return (c.r >= 0. && c.r < 500. && c.g >= 0. && c.g < 500. && c.b >= 0. && c.b < 500.) ? c : vec4(0.,0.,0.,1.); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ if (k < .001) { o = sano(uv); return; } vec4 s = vec4(0.); float j = fract(sin(dot(uv*vec2(1080.,1920.), vec2(12.9898,78.233)))*43758.5453); for (int i = 0; i < 36; i++) s += sano(uv + dir*((float(i)+j)/36.-.5)*k); o = s/36.; }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['k', new THREE.Uniform(0)], ['dir', new THREE.Uniform(new THREE.Vector2(0, 1))]]) }); } }
class Acabado extends Effect { constructor() { super('Acabado', `uniform float s; float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ vec3 c = ic.rgb; float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, 1.1); c += vec3(.0,.004,.014)*(1.-l); float v = smoothstep(.95,.3,length((uv-.5)*vec2(.85,1.05))); c *= mix(.62,1.,v); c += (r(uv*vec2(1080.,1920.)+s)-.5)*.006; o = vec4(c, ic.a); }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['s', new THREE.Uniform(0)]]) }); } }
const comp = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 }); comp.setSize(W, H, false);
const paso = new RenderPass(new THREE.Scene(), cam), bar = new Barrido(), pBar = new EffectPass(cam, bar), aca = new Acabado();
comp.addPass(paso); comp.addPass(pBar); comp.addPass(new EffectPass(cam, new BloomEffect({ mipmapBlur: true, intensity: .85, luminanceThreshold: .95, luminanceSmoothing: .3, radius: .72, levels: 7 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), aca));

// ---------- textos sobre la imagen ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d'); let LAYOUT = [];
const F = s => `700 ${s}px SG`, proy = (x, y, z) => { const v = V3(x, y, z).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
function texto(id, s, x, y, size, col, k, al = 'left') { if (k <= 0 || window.SINTEXTO) return; ctx.save(); ctx.font = F(size); const w = ctx.measureText(s).width, x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(x0 + w / 2, y - size * .35); const e = lerp(.8, 1, k); ctx.scale(e, e); ctx.translate(-w / 2, size * .35); ctx.shadowColor = 'rgba(4,9,22,.85)'; ctx.shadowBlur = size * .22; ctx.shadowOffsetY = size * .04; ctx.fillStyle = col; ctx.fillText(s, 0, 0); ctx.restore(); LAYOUT.push({ id, x: x0, y: y - size * .74, w, h: size * .94 }); }
const discoSuave = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); return new THREE.CanvasTexture(c); })();
const halo = (r, x, y, z, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: discoSuave, color: new THREE.Color('#2f6bff'), transparent: true, opacity: a, depthWrite: false })); m.position.set(x, y, z); return m; };
const brillo = (c, k) => new THREE.MeshStandardMaterial({ color: c, roughness: .35, emissive: c, emissiveIntensity: k }), negro = new THREE.MeshBasicMaterial({ color: '#050d22' }), luzOjo = new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .86, .95) });
// signo de interrogación en 3D, mira hacia +z
function signo(m) { const g = new THREE.Group(), c = new THREE.CatmullRomCurve3([[-.27, .3], [-.2, .5], [0, .58], [.21, .5], [.27, .3], [.17, .12], [.03, 0], [0, -.16]].map(p => V3(p[0], p[1], 0))); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 60, .085, 20), m));
  for (const [x, y] of [[-.27, .3], [0, -.16]]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.085, 24, 18), m); e.position.set(x, y, 0); g.add(e); } const p = new THREE.Mesh(new THREE.SphereGeometry(.105, 28, 20), m); p.position.y = -.42; g.add(p); return g; }
// antena en forma de «?»
{ const a = signo(brillo('#ffffff', .25)); a.scale.setScalar(.27); a.rotation.y = Math.PI / 2; a.position.set(0, .42, 0); a.rotation.z = 0; M.cabeza.add(a); }
// ojos desparejos con pupila y lupa que agranda uno
const ojo = (r, x, y, z, px, py) => { const g = new THREE.Group(), d = (R, m, X) => { const o = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), m); o.scale.x = .15; o.position.x = X; g.add(o); return o; }; d(r, luzOjo, 0); const p = d(r * .45, negro, r * .13); p.position.y = py * r; p.position.z = px * r; g.position.set(x, y, z); return g; };
M.ojos.forEach(o => o.visible = false);
M.cabeza.add(ojo(.056, .365, .02, -.128, .2, .15));
const lupa = new THREE.Group(); { const aro = new THREE.Mesh(new THREE.TorusGeometry(.165, .024, 18, 80), brillo('#ffffff', .2)); aro.rotation.y = Math.PI / 2; lupa.add(aro);
  const cr = new THREE.Mesh(new THREE.CircleGeometry(.165, 64), new THREE.MeshBasicMaterial({ color: '#0d2f7a' })); cr.rotation.y = Math.PI / 2; cr.position.x = -.01; lupa.add(cr); lupa.add(ojo(.118, .01, 0, 0, -.18, .12));
  const d = V3(0, -.72, .7).normalize(), mg = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .2, 10, 24), brillo('#dfe8ff', .1)); mg.quaternion.setFromUnitVectors(Y, d); mg.position.copy(d).multiplyScalar(.31); lupa.add(mg); lupa.scale.setScalar(.9); lupa.position.set(.46, .02, .125); M.cabeza.add(lupa); }
const LUPA = POSE.pie.map(p => [...p]); LUPA[9] = [70, -318]; LUPA[10] = [160, -437]; M.man.forEach(o => o.scale.setScalar(1.22));

const ojos = []; M.cabeza.traverse(o => { if (o.isGroup && o.children.length === 2 && o.children.every(c => c.isMesh && c.scale.x < .16)) ojos.push(o); });
const ff = new FontFace('SG', 'url(/herramientas/fuentes/SpaceGrotesk.ttf)', { weight: '300 700' }); document.fonts.add(await ff.load());
// escena de espacio con luces y estrellas que derivan
function espacio(ei = .55) { const E = new THREE.Scene(); E.environment = ENV; E.environmentIntensity = ei; const c = cielo(0); E.add(c); const a = new THREE.DirectionalLight('#9dbcff', 2.6); a.position.set(-6, 5, 5); const b = new THREE.DirectionalLight('#4d7dff', 3.2); b.position.set(6, 2, -7); E.add(a, b);
  const g = new THREE.Group(); [[420, .75, [.7, .85, 1.3], 58], [500, .6, [.45, .6, 1.1], 75], [240, 1.3, [1, 1.1, 1.5], 100]].forEach(([n, s, col, d], k) => g.add(puntos(n, s, col, i => [(h2(i, k * 9 + 1) - .5) * d * 2.2, (h2(i, k * 9 + 2) - .5) * d * 2.2, -d * (1 + .3 * h2(i, k * 9 + 3))]))); E.add(g); E.userData = { estrellas: g, cielo: c, luces: [a, b] }; return E; }
// el astronauta con la lupa, en primer plano
const EP = espacio(.75); EP.add(per); { const cal = new THREE.DirectionalLight('#ffe2cc', 2.6); cal.position.set(3, 5, 9); EP.add(cal); }
posa(LUPA, [0, 0], 1, 0); per.rotation.y = -Math.PI / 2 + .1; per.updateMatrixWorld(true); const CAB = M.cabeza.getWorldPosition(V3(0, 0, 0)); EP.add(halo(1.7, CAB.x, CAB.y + .05, CAB.z - 1.6, .7));
const golpe = (t, a, k = 9, w = 20) => t < a ? 0 : Math.exp(-(t - a) * k) * Math.sin((t - a) * w), muelle = (t, a, k = 8, w = 15) => t < a ? 0 : 1 - Math.exp(-(t - a) * k) * Math.cos((t - a) * w);
function astronauta(t, a, no = 0) { // no: instante en que niega con la cabeza
  const q = t - a, niega = no && t > no ? .3 * Math.sin((t - no) * 13) * Math.exp(-(t - no) * 2.2) : 0, r = Math.sin(t * 2.6);
  posa(LUPA.map((p, i) => i > 3 ? [p[0], p[1] - 3 * r] : p), [.16 * Math.sin(t * 1.7) + niega, .07 * r], 1, 0); per.position.y = -.5 * (1 - muelle(q, 0)); per.rotation.z = .035 * Math.sin(t * 2.1); ojos.forEach(o => o.scale.y = 1 - .92 * Math.max(0, 1 - Math.abs(q - .55) / .075));
  EP.userData.estrellas.rotation.z = t * .02; cam.fov = 34; cam.up.set(0, 1, 0); cam.position.set(CAB.x + .12 * Math.sin(t * .9), CAB.y + .29, CAB.z + 3.75 - .25 * io(q / 2)); cam.lookAt(CAB.x, CAB.y + .24, CAB.z); cam.updateProjectionMatrix(); return EP; }
// cámara por claves: [segundo, posición, mirada, fov]
function camara(t, K, sac = 0) { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const A = K[i], B = K[Math.min(i + 1, K.length - 1)], u = io(pr(t, A[0], (B[0] - A[0]) || 1)), p = mix(A[1], B[1], u), l = mix(A[2], B[2], u), sx = Math.sin(t * 97) * sac, sy = Math.sin(t * 121 + 1) * sac;
  cam.fov = lerp(A[3] ?? 34, B[3] ?? 34, u); cam.up.set(.02 * Math.sin(t * 1.3), 1, 0); cam.position.set(p[0] + sx + .05 * Math.sin(t * .9), p[1] + sy + .04 * Math.sin(t * 1.15), p[2]); cam.lookAt(l[0] + sx * .6, l[1] + sy * .6, l[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
function pinta(E, f, k = 0, dir = [0, 1]) { E.updateMatrixWorld(); cam.updateMatrixWorld(true); paso.mainScene = E; bar.uniforms.get('k').value = k; bar.uniforms.get('dir').value.set(...dir); aca.uniforms.get('s').value = (f * 7.13) % 50; comp.render(1 / FPS); ctx.drawImage(renderer.domElement, 0, 0, W, H); }
const corteK = (t, cortes) => Math.max(0, ...cortes.map(c => t < c ? .22 * inn(pr(t, c - .14, .14)) : .22 * Math.pow(1 - pr(t, c, .24), 3))); // barrido alrededor de cada corte
// subtítulos: un texto por frase, «|» separa grupos y «~» oculta lo que ya dice el título
function haceSub(G) { const PAL = G.flatMap((s, f) => { let n = 0; return s.split('|').map(q => ({ f, oculto: q[0] === '~', ws: q.replace('~', '').split(' ').map(w => { const e = PALABRAS[f]; if (e.palabras[n] !== w) throw new Error(`guion ${f}: ${w} / ${e.palabras[n]}`); const [ini, fin] = e.tiempos[n++]; return { w, ini, fin }; }) })); });
  return t => { const i = PAL.findIndex((g, n) => t >= g.ws[0].ini - .04 && t < (n + 1 < PAL.length && PAL[n + 1].f === g.f ? PAL[n + 1].ws[0].ini - .04 : g.ws.at(-1).fin + .12)); if (i < 0 || PAL[i].oculto) return; const g = PAL[i]; ctx.font = F(74); let s = 74; const m = ctx.measureText(g.ws.map(w => w.w).join(' ')).width; if (m > 830) s = 74 * 830 / m; ctx.font = F(s); const esp = ctx.measureText(' ').width, an = g.ws.map(w => ctx.measureText(w.w).width); let x = 500 - (an.reduce((a, b) => a + b, 0) + esp * (an.length - 1)) / 2;
    g.ws.forEach((w, n) => { const act = t >= w.ini - .03 && t < (g.ws[n + 1]?.ini ?? w.fin + .06) - .03; texto('sub' + n, w.w, x, 1492, s, act ? NARC : BLA, .6 + .4 * out((t - g.ws[0].ini + .08) / .12)); x += an[n] + esp; }); }; }
function titulo(t, id, l1, l2, a, b, c1 = BLA, c2 = NARC) { if (t < a || t >= b) return; const k = (a <= 0 ? 1 : out((t - a) / .22)) * (1 - inn(pr(t, b - .18, .18))); ctx.font = F(100); const s = Math.min(132, 83200 / Math.max(ctx.measureText(l1).width, l2 ? ctx.measureText(l2).width : 0)); texto(id + '1', l1, 84, 398, s, c1, k); if (l2) texto(id + '2', l2, 84, 398 + s * 1.04, s, c2, k); }
function etiqueta(t, id, s, p, a, b, size = 78, col = BLA, al = 'center') { if (t < a || t >= b) return; const q = Array.isArray(p) ? p : proy(p.x, p.y, p.z); ctx.font = F(size); const w = ctx.measureText(s).width, x = al === 'center' ? clamp(q[0], 84 + w / 2, 916 - w / 2) : al === 'left' ? Math.min(q[0], 916 - w) : Math.max(q[0], 84 + w); texto(id, s, x, q[1], size, col, out((t - a) / .22) * (1 - inn(pr(t, b - .15, .15))), al); }
function arranca(DUR, dibuja) { const FRAMES = Math.round(DUR * FPS), draw = f => { LAYOUT = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; dibuja(f / FPS, f); if (window.SINTEXTO) LAYOUT = []; window.LAYOUT = LAYOUT; }; Object.assign(window, { draw, FRAMES, FPS, cv, listo: true });
  if (!new URLSearchParams(location.search).has('render')) { const s = performance.now(); (function l() { draw(Math.floor((performance.now() - s) / 1000 * FPS) % FRAMES); requestAnimationFrame(l); })(); } }
export { THREE, W, H, FPS, TAU, NAR, NARC, BLA, BG, PALABRAS, clamp, lerp, pr, io, out, inn, h2, mix, V3, RUIDO, renderer, cam, mat, ENV, cielo, puntos, Nubes, ctx, cv, F, proy, texto, halo, espacio, astronauta, per, posa, POSE, LUPA, M, EP, golpe, muelle, camara, pinta, corteK, haceSub, titulo, etiqueta, arranca };
