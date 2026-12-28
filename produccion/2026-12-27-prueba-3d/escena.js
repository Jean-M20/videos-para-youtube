// Prueba 3D: gancho y salto (8 s). Todo se calcula desde el tiempo: draw(f) no guarda estado.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, Effect, EffectAttribute, BlendFunction } from 'postprocessing';

const W = 1080, H = 1920, FPS = 30, FRAMES = 240, TAU = Math.PI * 2;
const NAR = '#FF6B1A', BLA = '#FFFFFF', BG = '#0B1426';
// Tiempos heredados de la voz em_alex y de la mezcla de sonido actual
const T = { corte: 2.408, baja: 3.08, cambio: 3.36, sube: 3.84, pisa: 4.3, agacha: 4.78, salto: 5.27, cae: 5.89 };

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
  return new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: suelo } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform float s; ${RUIDO}
      void main(){ vec3 n = normalize(d); vec3 c = vec3(.0033,.007,.019);
        float a = fbm(n*3.+4.), b = fbm(n*5.+a*2.);
        c += vec3(.012,.035,.11) * smoothstep(.42,.8,a) * 1.5; c += vec3(.16,.045,.012) * smoothstep(.5,.8,b) * smoothstep(.4,.7,a) * (1.-s*.6);
        if (s > .5) { float y = max(n.y, 0.); c += vec3(.02,.05,.14) * exp(-y*5.); c += vec3(.55,.15,.03) * exp(-y*17.) * (.45 + .55*smoothstep(.2,-.9,n.x)); }
        gl_FragColor = vec4(c, 1.); }` }));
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

// ================= ESCENA 1: espacio =================
const E1 = new THREE.Scene(); E1.environment = ENV; E1.environmentIntensity = .55; E1.add(cielo(0));
const lunaAzul = new THREE.DirectionalLight('#9dbcff', 2.6); lunaAzul.position.set(-6, 5, 5); E1.add(lunaAzul);
const contra = new THREE.DirectionalLight('#4d7dff', 3.2); contra.position.set(6, 2, -7); E1.add(contra);
const luzMotor = new THREE.PointLight('#ff6a1c', 0, 14, 1.6);
const estrellas = [[420, .75, [.7, .85, 1.3], 58], [500, .6, [.45, .6, 1.1], 75], [240, 1.3, [1, 1.1, 1.5], 100]].map(([n, s, c, d], k) => { const m = puntos(n, s, c, i => [(h2(i, k * 9 + 1) - .5) * d * 2.2, h2(i, k * 9 + 2) * 150 - 75, -d * (1 + .3 * h2(i, k * 9 + 3))]); m.userData = { v: [13, 6, 2.5][k] }; m.geometry.userData = { base: m.geometry.attributes.position.array.slice() }; E1.add(m); return m; });
// planeta con atmósfera
const planeta = new THREE.Mesh(new THREE.SphereGeometry(34, 96, 64), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 n, v, p; void main(){ p = position; n = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); v = normalize(cameraPosition-w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec3 n, v, p; ${RUIDO} void main(){ float f = max(dot(n,v),0.), l = max(dot(n, normalize(vec3(-.7,.55,.1))), 0.); float q = smoothstep(.42,.6, fbm(p*.11+3.)), nub = smoothstep(.5,.75, fbm(p*.2*vec3(1,2.2,1)+9.));
    vec3 c = mix(vec3(.008,.035,.13), vec3(.02,.075,.15), q); c = mix(c, vec3(.3,.42,.65), nub*.65); c *= .06 + 1.5*l; c += vec3(.12,.38,1.1) * pow(max(1.-f,0.), 3.5) * (.15+1.6*l); gl_FragColor = vec4(c,1.); }` }));
planeta.position.set(21, -33, -46); E1.add(planeta);

function cohete() {
  const g = new THREE.Group(), blanco = mat('#e9eef8', .32, .05), azul = mat('#33507f', .35, .3), acero = mat('#8a97b0', .28, .9), osc = mat('#1a2338', .4, .8);
  const pts = []; for (let k = 0; k <= 60; k++) { const x = lerp(-1.43, 1.89, k / 60), u = Math.max(0, (x - .1) / 1.79); pts.push(new THREE.Vector2(Math.max(.001, .64 * Math.pow(Math.max(0, 1 - u * u), .75) * (x < -1.2 ? lerp(.93, 1, (x + 1.43) / .23) : 1)), x)); }
  g.add(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, -1.43), ...pts], 72), blanco));
  const aro = (y, r, a, m) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, a, 12, 72), m); o.rotation.x = Math.PI / 2; o.position.y = y; g.add(o); };
  aro(-1.2, .643, .035, azul); aro(-.78, .642, .012, acero); aro(.86, .565, .03, azul); aro(.16, .642, .01, acero);
  const tob = new THREE.Mesh(new THREE.LatheGeometry([[.26, -1.4], [.24, -1.5], [.3, -1.6], [.43, -1.84], [.46, -1.86], [.4, -1.84], [.26, -1.6], [.1, -1.5]].map(p => new THREE.Vector2(...p)), 48), new THREE.MeshStandardMaterial({ color: '#76839c', roughness: .3, metalness: .9, side: 2, emissive: '#ff5a14', emissiveIntensity: 0 })); g.add(tob); g.userData.tob = tob;
  const s = new THREE.Shape(); s.moveTo(0, .55); s.quadraticCurveTo(.42, .18, .66, -.42); s.lineTo(.66, -.86); s.quadraticCurveTo(.35, -.62, 0, -.55); s.closePath();
  const fg = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 5, curveSegments: 20 }); fg.translate(0, 0, -.035);
  for (let i = 0; i < 4; i++) { const p = new THREE.Group(), m = new THREE.Mesh(fg, azul); m.position.set(.59, -.95, 0); p.add(m); p.rotation.y = i * TAU / 4 + .5; g.add(p); }
  const v = new THREE.Group(); v.position.set(0, .38, .6); v.rotation.x = -.1; const anillo = new THREE.Mesh(new THREE.TorusGeometry(.27, .06, 20, 56), acero); v.add(anillo);
  const vid = new THREE.Mesh(new THREE.SphereGeometry(.27, 40, 24), mat('#0a1833', .06, .2, { emissive: '#12306a', emissiveIntensity: .5 })); vid.scale.z = .3; v.add(vid); g.add(v);
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8, r = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), osc); r.position.set(Math.cos(a) * .27, Math.sin(a) * .27, .055); v.add(r); }
  const puerta = new THREE.Mesh(new THREE.TorusGeometry(.645, .008, 6, 40, .8), osc); puerta.rotation.set(Math.PI / 2, 0, 1.15); puerta.position.y = -.4; g.add(puerta);
  return g;
}
const coh = cohete(); E1.add(coh); luzMotor.position.set(0, -2.25, 0); coh.add(luzMotor);
const nucleo = new THREE.Mesh(new THREE.LatheGeometry([...Array(24).keys()].map(k => { const u = k / 23; return new THREE.Vector2(.36 * Math.pow(1 - u, .7) * (1 + .5 * Math.sin(u * 3)), -u * 1.9); }), 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5.2, 2.4), side: 2 })); nucleo.position.y = -1.78; coh.add(nucleo);
const fuego = new Nubes(620); E1.add(fuego.m);
const chispas = puntos(170, .1, [6, 2.2, .5], () => [0, 0, 0]); E1.add(chispas);

function escena1(t) {
  const on = t < T.corte ? 1 : 0, fl = .85 + .15 * Math.sin(t * 71) + .1 * Math.sin(t * 43 + 1), q = Math.max(0, t - T.corte);
  coh.position.set(Math.sin(t * 91) * .012 * on, Math.sin(t * 2.2) * .07 + Math.sin(t * 83) * .01 * on, 0); coh.rotation.set(.1 + Math.sin(t * 1.3) * .02 - q * .05, .25 + t * .16, -.2 + q * .07); coh.updateMatrixWorld(true);
  luzMotor.intensity = on ? 60 * fl : 60 * Math.exp(-q * 14); nucleo.visible = on > 0; nucleo.scale.set(1, fl, 1);
  coh.userData.tob.material.emissiveIntensity = on ? 1.2 : .75 * Math.exp(-q * 2.6);
  for (const m of estrellas) { const p = m.geometry.attributes.position, b = m.geometry.userData.base; for (let i = 0; i < p.count; i++) p.array[i * 3 + 1] = ((b[i * 3 + 1] + 75 - t * m.userData.v) % 150 + 150) % 150 - 75; p.needsUpdate = true; }
  // gas: cada bola nace en la tobera y depende solo de su edad
  fuego.inicia(t); const R = 330, vida = 1.05, eje = V3(0, -1, 0).applyQuaternion(coh.quaternion), a1 = V3(1, 0, 0).applyQuaternion(coh.quaternion), a2 = V3(0, 0, 1).applyQuaternion(coh.quaternion), boca = coh.localToWorld(V3(0, -1.85, 0)), v = V3(0, 0, 0);
  for (let i = Math.floor((t - vida) * R); i <= t * R; i++) { const te = i / R; if (te > T.corte) break; const u = (t - te) / (vida * (.6 + .4 * h2(i, 3))); if (u < 0 || u >= 1) continue;
    const an = h2(i, 4) * TAU, r = Math.sqrt(h2(i, 5)) * (.2 + 1.75 * Math.pow(u, .85)), l = 7.6 * u * (.75 + .5 * h2(i, 6));
    v.copy(boca).addScaledVector(eje, l).addScaledVector(a1, Math.cos(an) * r).addScaledVector(a2, Math.sin(an) * r);
    fuego.pon(v, (.13 + .5 * Math.pow(u, .7)) * (.55 + .7 * h2(i, 7)) * (1 - Math.pow(u, 3)), Math.max(.012, 1.12 - 1.22 * u - .32 * r / (1 + u) + .15 * h2(i, 8)), h2(i, 9)); }
  // tos del motor: dos bocanadas que no encuentran nada
  for (const [k, t0] of [[0, T.corte + .2], [1, T.corte + .5]]) for (let i = 0; i < 9; i++) { const u = (t - t0) / .55; if (u < 0 || u > 1) continue; v.copy(boca).addScaledVector(eje, out(u) * (.4 + .7 * h2(i, 60 + k))).addScaledVector(a1, (h2(i, 61 + k) - .5) * 1.1 * u).addScaledVector(a2, (h2(i, 62 + k) - .5) * 1.1 * u); fuego.pon(v, .16 * Math.sin(Math.PI * Math.pow(u, .6)), 0, h2(i, 63)); }
  fuego.cierra();
  const c = chispas.geometry.attributes.position; for (let i = 0; i < c.count; i++) { const T0 = .75, n = Math.floor(t / T0 + h2(i, 11)), te = (n - h2(i, 11)) * T0, u = (t - te) / T0; if (te > T.corte) { c.setXYZ(i, 0, 999, 0); continue; } const an = h2(i, 12 + n) * TAU, r = u * 2.8 * h2(i, 13 + n); v.copy(boca).addScaledVector(eje, u * 10 * (.4 + .6 * h2(i, 14))).addScaledVector(a1, Math.cos(an) * r).addScaledVector(a2, Math.sin(an) * r); c.setXYZ(i, v.x, v.y, v.z); } c.needsUpdate = true;
}

// ================= ESCENA 2: la patineta =================
const E2 = new THREE.Scene(); E2.environment = ENV; E2.environmentIntensity = .5; E2.fog = new THREE.Fog('#152748', 16, 75); E2.add(cielo(1));
const foco = new THREE.DirectionalLight('#ffd9b8', 3.6); foco.position.set(3.5, 7.5, 5); foco.castShadow = true; foco.shadow.mapSize.set(2048, 2048); Object.assign(foco.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 }); foco.shadow.radius = 5; foco.shadow.bias = -.0004; foco.shadow.normalBias = .02; E2.add(foco, foco.target);
const c2 = new THREE.DirectionalLight('#5c8aff', 2.6); c2.position.set(-7, 2.2, -4); E2.add(c2); E2.add(new THREE.HemisphereLight('#4666a8', '#0b1426', .8));
{ // suelo de losas
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#25375e'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${h2(i, 1) > .5 ? '150,180,235' : '6,12,28'},${.03 + .07 * h2(i, 2)})`; const r = 1 + 4 * h2(i, 3); x.fillRect(h2(i, 4) * 1024, h2(i, 5) * 1024, r, r); }
  x.strokeStyle = '#0d1a34'; x.lineWidth = 9; x.strokeRect(0, 0, 1024, 1024); x.strokeStyle = 'rgba(140,175,240,.28)'; x.lineWidth = 3; x.strokeRect(8, 8, 1008, 1008);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(75, 75); tx.anisotropy = 8;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({ map: tx, roughness: .82, metalness: 0, envMapIntensity: .35 })); s.rotation.x = -Math.PI / 2; s.receiveShadow = true; E2.add(s);
}
for (let k = 0; k < 3; k++) { // montañas en capas, alrededor
  const R = [46, 58, 72][k], n = 220, p = [], ix = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, h = [2.6, 5.5, 9][k] * (.45 + .3 * Math.sin(a * 5 + k * 2) + .22 * Math.sin(a * 13 + k) + .12 * Math.sin(a * 31 + k * 5)); p.push(Math.cos(a) * R, -1, Math.sin(a) * R, Math.cos(a) * R, Math.max(.4, h), Math.sin(a) * R); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); E2.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: ['#070e1f', '#0d1a36', '#16294f'][k], side: 2, fog: false }))); }
E2.add(puntos(420, .55, [.8, .95, 1.5], i => { const a = h2(i, 1) * TAU, e = .12 + 1.2 * h2(i, 2); return [Math.cos(a) * Math.cos(e) * 150, Math.sin(e) * 150, Math.sin(a) * Math.cos(e) * 150]; }));
E2.add(puntos(34, 2, [1.5, .5, .11], i => { const a = Math.PI * (.85 + .75 * h2(i, 31)); return [Math.cos(a) * 40, .6 + 1.5 * h2(i, 32), Math.sin(a) * 40]; }));
// cohete esperando a lo lejos: enlaza con la escena siguiente
const lejos = cohete(); lejos.scale.setScalar(2.1); lejos.position.set(-21.3, 5.6, -15.2); E2.add(lejos);
const torre = new THREE.Mesh(new THREE.BoxGeometry(.7, 10, .7), mat('#1a2c52', .7)); torre.position.set(-20.6, 5, -18.4); E2.add(torre);
for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, .16, .16), torre.material); b.position.set(-21, 3.4 + i * 1.7, -17.4); b.rotation.y = 1.2; E2.add(b); }
const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 1.7, 8), mat('#22355f', .8)); base.position.set(-21.3, .85, -15.2); E2.add(base);
const baliza = new THREE.PointLight('#ff6a1c', 90, 16, 1.7); baliza.position.set(-17.2, 1.4, -12.2); E2.add(baliza);

const sombra = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const pat = new THREE.Group(), ruedas = []; E2.add(pat);
{ const g = new THREE.BoxGeometry(1.3, .05, .4, 60, 2, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), a = Math.max(0, Math.abs(x) - .42) / .23, z = p.getZ(i); p.setZ(i, z * Math.sqrt(Math.max(.03, 1 - Math.pow(Math.min(1, a), 2.4)))); p.setY(i, p.getY(i) + .13 * a * a + .02 * Math.pow(p.getZ(i) / .2, 2)); } g.computeVertexNormals();
  const tabla = new THREE.Mesh(g, mat('#f2f5fb', .38)); tabla.position.y = .235; pat.add(tabla);
  const lija = new THREE.Mesh(new THREE.BoxGeometry(.8, .006, .34), mat('#2a3c63', .95)); lija.position.y = .266; pat.add(lija);
  for (const x of [-.36, .36]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .36, 14), mat('#93a2bd', .25, .9)); e.rotation.x = Math.PI / 2; e.position.set(x, .1, 0); pat.add(e); const b = new THREE.Mesh(new THREE.BoxGeometry(.13, .1, .13), mat('#93a2bd', .3, .9)); b.position.set(x, .165, 0); pat.add(b);
    for (const z of [-.17, .17]) { const w = new THREE.Group(); w.position.set(x, .092, z); const n = new THREE.Mesh(new THREE.CylinderGeometry(.092, .092, .085, 32), mat('#dfe6f4', .45)); n.rotation.x = Math.PI / 2; w.add(n); const h = new THREE.Mesh(new THREE.CylinderGeometry(.042, .042, .092, 20), mat('#22345c', .4, .4)); h.rotation.x = Math.PI / 2; w.add(h); for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 8), mat('#22345c')); d.position.set(Math.cos(k * TAU / 3) * .067, Math.sin(k * TAU / 3) * .067, Math.sign(z) * .043); w.add(d); } pat.add(w); ruedas.push(w); } }
  sombra(pat); }

// personaje propio: traje naranja y casco con visor
const POSE = { //      pieI       pieD       rodI        rodD        cadera     hombro      cabeza     codoI       manoI       codoD      manoD
  pie:   [[-62, 0], [62, 0], [-48, -125], [72, -128], [0, -250], [6, -425], [16, -545], [-72, -335], [-64, -232], [82, -340], [112, -245]],
  agacha:[[-62, 0], [62, 0], [-2, -122], [112, -118], [-40, -170], [48, -318], [92, -425], [-46, -290], [-138, -262], [0, -238], [-86, -200]],
  sube:  [[-66, -14], [54, -46], [6, -136], [122, -168], [4, -250], [34, -422], [56, -540], [-74, -450], [-136, -545], [128, -446], [204, -530]],
  aire:  [[92, -6], [166, -44], [52, -128], [118, -168], [-8, -258], [-62, -428], [-66, -546], [-168, -470], [-236, -560], [44, -484], [118, -556]],
  cae:   [[-88, 0], [80, 0], [-100, -112], [96, -112], [-20, -186], [-10, -356], [14, -470], [-124, -372], [-210, -430], [98, -372], [184, -424]],
  gana:  [[-66, 0], [66, 0], [-52, -126], [72, -128], [0, -252], [4, -430], [20, -550], [-86, -350], [-70, -240], [96, -510], [84, -630]],
};
const per = new THREE.Group(); E2.add(per);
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
const CUB = .265, polvo = new Nubes(170); polvo.m.material.uniforms.humo.value.set('#a9bde8'); E2.add(polvo.m);
const xPat = t => t < T.salto ? 0 : 2.6 * (1 - Math.exp(-(t - T.salto) * 1.05));
const golpeA = (t, t0, f, k) => t < t0 ? 0 : Math.exp(-(t - t0) * k) * Math.sin((t - t0) * f);
function escena2(t) {
  const xp = xPat(t), j = t - T.salto;
  pat.position.set(xp, 0, 0); pat.rotation.z = (j > 0 && j < .34 ? Math.sin(j / .34 * Math.PI) * .13 : 0) + golpeA(t, T.pisa, 24, 7) * .05; pat.position.y = Math.max(0, pat.rotation.z) * .3; ruedas.forEach(r => r.rotation.z = -xp / .092);
  let P, x, y, s = 1, mira = [0, 0];
  if (t < T.sube) { P = mix(POSE.pie, POSE.agacha, io(pr(t, T.sube - .4, .32))); x = -1.2; y = 0; s = 1 - .06 * io(pr(t, T.sube - .3, .25)); }
  else if (t < T.pisa) { const u = (t - T.sube) / (T.pisa - T.sube); x = lerp(-1.2, 0, u); y = lerp(0, CUB, u) + 4 * .42 * u * (1 - u); P = u < .4 ? mix(POSE.agacha, POSE.sube, out(u / .4)) : mix(POSE.sube, POSE.cae, io((u - .55) / .45)); s = 1 + .09 * Math.sin(u * Math.PI); }
  else if (j < 0) { x = 0; y = CUB; const q = t - T.pisa, eq = Math.sin(q * 15) * Math.exp(-q * 3.2); P = mix(POSE.cae, POSE.pie, io(q / .38)); P = P.map((p, i) => i > 6 ? [p[0], p[1] + (i < 9 ? 1 : -1) * eq * 60] : i > 3 ? [p[0] + eq * 16, p[1]] : p); P = mix(P, POSE.agacha, io(pr(t, T.agacha, .4))); s = 1 - .13 * Math.exp(-q * 9) * Math.cos(q * 22) - .05 * io(pr(t, T.agacha, .4)); }
  else if (t < T.cae) { const u = j / (T.cae - T.salto); x = lerp(0, -1.25, u); y = lerp(CUB, 0, u) + 4 * .62 * u * (1 - u); P = u < .25 ? mix(POSE.agacha, POSE.aire, out(u / .25)) : u < .68 ? POSE.aire : mix(POSE.aire, POSE.cae, io((u - .68) / .32)); s = 1 + .1 * Math.sin(u * Math.PI); mira = [0, -.1]; }
  else { const q = t - T.cae; x = -1.25 - .22 * out(q / .5); y = 0; P = mix(POSE.cae, POSE.gana, io(pr(q, .28, .5))); const b = Math.sin((q - .5) * 9) * pr(q, .7, .3); P = P.map((p, i) => i === 10 ? [p[0] + b * 26, p[1] + Math.abs(b) * 26] : i === 9 ? [p[0], p[1] + Math.abs(b) * 12] : i > 3 ? [p[0], p[1] + b * 5] : p); s = 1 - .17 * Math.exp(-q * 8) * Math.cos(q * 19); mira = [-.55 * io(pr(q, .5, .5)), -.08]; }
  if (t < T.salto) mira = [-.45 * (1 - io(pr(t, T.sube - .3, .3))) - .3 * io(pr(t, T.pisa + .1, .3)) * (1 - io(pr(t, T.agacha, .3))), 0];
  const pz = [3.72, 4.62, 6.55, 7.5].some(b => t > b && t < b + .1) ? .12 : 1; posa(P, mira, pz, t > T.sube && t < T.pisa ? Math.sin(Math.PI * pr(t, T.sube, T.pisa - T.sube)) : t > T.salto && t < T.cae ? Math.sin(Math.PI * pr(t, T.salto, T.cae - T.salto)) : 0); per.position.set(x, y, 0); per.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  polvo.inicia(t); const v = V3(0, 0, 0), soplo = (t0, x0, n, k, r, dur, dir) => { const u = (t - t0) / dur; if (u < 0 || u >= 1) return; for (let i = 0; i < n; i++) { const a = h2(i, k) * TAU, d = out(u) * r * (.45 + .8 * h2(i, k + 1)); v.set(x0 + Math.cos(a) * d + dir * out(u) * .5, .05 + out(u) * .3 * h2(i, k + 2), Math.sin(a) * d * .8); polvo.pon(v, .13 * (.5 + h2(i, k + 3)) * Math.sin(Math.PI * Math.pow(u, .45)), 0, h2(i, k + 4)); } };
  soplo(T.sube, -1.2, 12, 100, .4, .6, -.4); soplo(T.pisa, 0, 14, 110, .7, .6, 0); soplo(T.salto, .1, 18, 120, .6, .8, .3); soplo(T.cae, -1.3, 30, 130, .95, 1, -.6);
  for (let i = 0; i < 40; i++) { const te = T.salto + i * .045, u = (t - te) / .55; if (u < 0 || u >= 1) continue; v.set(xPat(te) - .45, .05 + .12 * u, (h2(i, 141) - .5) * .45 * (1 + u)); polvo.pon(v, .07 * Math.exp(-i * .035) * Math.sin(Math.PI * Math.pow(u, .5)), 0, h2(i, 142)); }
  polvo.cierra(); foco.target.position.set(.4, 0, 0); baliza.intensity = 50 + 12 * Math.sin(t * 5);
}

// ---------- cámara: curva suave entre claves ----------
const CAM1 = [ // t, posición, mira, fov
  [-.4, [2.4, -4.6, 11.6], [.35, .1, 0], 44], [0, [2.2, -4.2, 13], [.3, .15, 0], 44], [.6, [1.4, -3.4, 15.2], [.2, .3, 0], 44], [1.6, [-.6, -2.8, 15.6], [.15, .35, 0], 43], [2.4, [-2.4, -2.8, 15], [.1, .4, 0], 42], [2.75, [-3.0, -3.6, 14], [.1, .35, 0], 42], [3.1, [-3.2, -4.0, 13.6], [.1, .3, 0], 42], [3.5, [-3.2, -4.2, 13.4], [.1, .3, 0], 42]];
const CAM2 = [
  [3.3, [3.2, 1.5, 6.9], [-.5, .85, 0], 36], [3.8, [3.5, 1.25, 6.5], [-.5, .85, 0], 36], [4.3, [4.0, 1.0, 5.6], [-.1, .9, 0], 36], [4.8, [4.6, .85, 5.0], [0, .85, 0], 36], [5.2, [4.9, .75, 4.7], [.05, .85, 0], 37], [5.6, [6.0, .8, 5.6], [.05, .9, 0], 39], [6.1, [7.3, 1.1, 5.7], [.4, .75, 0], 39], [7, [8.3, 1.4, 5.5], [.85, .7, 0], 39], [8.1, [8.7, 1.6, 5.1], [1.08, .7, 0], 38.5]];
function curva(K, t) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[Math.max(0, i - 1)], n = K[Math.min(K.length - 1, i + 2)], d = b[0] - a[0], u = clamp((t - a[0]) / d), H1 = 2 * u ** 3 - 3 * u * u + 1, H2 = u ** 3 - 2 * u * u + u, H3 = -2 * u ** 3 + 3 * u * u, H4 = u ** 3 - u * u;
  const e = (f) => { const m0 = p === a ? (f(b) - f(a)) / d : (f(b) - f(p)) / (b[0] - p[0]), m1 = n === b ? (f(b) - f(a)) / d : (f(n) - f(a)) / (n[0] - a[0]); return H1 * f(a) + H2 * d * m0 + H3 * f(b) + H4 * d * m1; };
  return { pos: [0, 1, 2].map(k => e(q => q[1][k])), look: [0, 1, 2].map(k => e(q => q[2][k])), fov: e(q => q[3]) }; }
function camara(t) {
  const uno = t < T.cambio, c = curva(uno ? CAM1 : CAM2, t); let caida = 0, sac = 0, giro = 0;
  if (uno) { caida = -26 * inn(pr(t, T.baja, T.cambio - T.baja)); sac = t < T.corte ? .05 + .12 * Math.exp(-t * 5) : .16 * Math.exp(-(t - T.corte) * 9); giro = .03 * Math.sin(t * 1.4); }
  else { caida = 11 * Math.pow(1 - pr(t, T.cambio, .48), 4); sac = .07 * Math.exp(-Math.max(0, t - T.cae) * 9) * (t > T.cae) + .035 * Math.exp(-Math.max(0, t - T.pisa) * 10) * (t > T.pisa); giro = -.05 * io(pr(t, T.agacha, .4)) + .08 * io(pr(t, T.salto, .35)) - .03 * io(pr(t, T.cae, .6)); }
  const sx = Math.sin(t * 97) * sac, sy = Math.sin(t * 121 + 1) * sac;
  cam.fov = c.fov; cam.position.set(c.pos[0] + sx, c.pos[1] + caida + sy, c.pos[2]); cam.up.set(Math.sin(giro), Math.cos(giro), 0); cam.lookAt(c.look[0] + sx * .6, c.look[1] + caida + sy * .6, c.look[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}

// ---------- posproceso ----------
class Barrido extends Effect { constructor() { super('Barrido', `uniform float k; vec4 sano(vec2 p){ vec4 c = texture2D(inputBuffer, clamp(p, .001, .999)); return (c.r >= 0. && c.r < 500. && c.g >= 0. && c.g < 500. && c.b >= 0. && c.b < 500.) ? c : vec4(0.,0.,0.,1.); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ if (k < .001) { o = sano(uv); return; } vec4 s = vec4(0.); float j = fract(sin(dot(uv*vec2(1080.,1920.), vec2(12.9898,78.233)))*43758.5453); for (int i = 0; i < 36; i++) s += sano(uv + vec2(0., ((float(i)+j)/36.-.5)*k)); o = s/36.; }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['k', new THREE.Uniform(0)]]) }); } }
class Acabado extends Effect { constructor() { super('Acabado', `uniform float s; float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ vec3 c = ic.rgb; float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, 1.1); c += vec3(.0,.004,.014)*(1.-l); float v = smoothstep(.95,.3,length((uv-.5)*vec2(.85,1.05))); c *= mix(.62,1.,v); c += (r(uv*vec2(1080.,1920.)+s)-.5)*.006; o = vec4(c, ic.a); }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['s', new THREE.Uniform(0)]]) }); } }
const comp = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 }); comp.setSize(W, H, false);
const paso = new RenderPass(E1, cam), bar = new Barrido(), pBar = new EffectPass(cam, bar), aca = new Acabado();
comp.addPass(paso); comp.addPass(pBar); comp.addPass(new EffectPass(cam, new BloomEffect({ mipmapBlur: true, intensity: .85, luminanceThreshold: .95, luminanceSmoothing: .3, radius: .72, levels: 7 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), aca));

// ---------- textos sobre la imagen ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d'); let LAYOUT = [];
const F = s => `700 ${s}px SG`, proy = (x, y, z) => { const v = V3(x, y, z).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
function texto(id, s, x, y, size, col, k, al = 'left') { if (k <= 0) return; ctx.save(); ctx.font = F(size); const w = ctx.measureText(s).width, x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(x0 + w / 2, y - size * .35); const e = lerp(.8, 1, k); ctx.scale(e, e); ctx.translate(-w / 2, size * .35); ctx.shadowColor = 'rgba(4,9,22,.85)'; ctx.shadowBlur = size * .22; ctx.shadowOffsetY = size * .04; ctx.fillStyle = col; ctx.fillText(s, 0, 0); ctx.restore(); LAYOUT.push({ id, x: x0, y: y - size * .74, w, h: size * .94 }); }
const FR = [[.12, 3.028, '¿Contra qué empuja|un cohete|si en el espacio|no hay aire?'], [3.478, 4.87, 'Súbete|a una patineta.'], [5.15, 7.859, 'Saltas hacia atrás|y ella sale|hacia adelante.']];
// tiempo por palabra estimado según su longitud dentro de cada frase
const PAL = FR.flatMap(([a, b, s], f) => { const g = s.split('|').map(q => q.split(' ')), tot = g.flat().reduce((n, w) => n + w.length + 1.2, 0); let u = 0; return g.map((ws, k) => ({ f, k, ws: ws.map(w => { const i = a + (b - a) * u / tot; u += w.length + 1.2; return { w, ini: i, fin: a + (b - a) * u / tot }; }) })); }).filter(g => g.f || g.k >= 2);
function subtitulos(t) {
  const i = PAL.findIndex((g, n) => t >= g.ws[0].ini - .04 && t < (n + 1 < PAL.length && PAL[n + 1].f === g.f ? PAL[n + 1].ws[0].ini - .04 : g.ws.at(-1).fin + .12)); if (i < 0) return;
  const g = PAL[i], size = 74, y = g.f ? 1492 : 634; ctx.font = F(size); const esp = ctx.measureText(' ').width, an = g.ws.map(w => ctx.measureText(w.w).width), tot = an.reduce((a, b) => a + b, 0) + esp * (an.length - 1); let x = g.f ? 500 - tot / 2 : 84;
  g.ws.forEach((w, n) => { const act = t >= w.ini - .04 && t < w.fin - .04; texto('sub' + n, w.w, x, y, size, act ? '#FF8A3D' : BLA, .6 + .4 * out((t - g.ws[0].ini + .08) / .12)); x += an[n] + esp; });
}
function rotulos(t) {
  if (t < T.cambio - .1) { const q = 1 - inn(pr(t, T.baja, .22)); ctx.font = F(100); const s = Math.min(132, 100 * 836 / ctx.measureText('¿CONTRA QUÉ').width); texto('t1', '¿CONTRA QUÉ', 84, 398, s, BLA, q); texto('t2', 'EMPUJA?', 84, 398 + s * 1.04, s, BLA, q); }
  const b = T.corte + .14; if (t > b && t < T.baja + .14) { // la flecha busca apoyo y no lo encuentra
    const q = t - b, n = coh.localToWorld(V3(0, -2.05, 0)), m = coh.localToWorld(V3(0, -4.3, 0)), A = proy(n.x, n.y, n.z), B = proy(m.x, m.y, m.z), L = Math.hypot(B[0] - A[0], B[1] - A[1]) * (q < .3 ? out(q / .2) : .8 + .2 * Math.cos((q - .3) * 13)), an = Math.atan2(B[1] - A[1], B[0] - A[0]) + Math.sin(q * 10) * .1, k = 1 - inn(pr(t, T.baja, .14));
    ctx.save(); ctx.globalAlpha = k; ctx.translate(...A); ctx.rotate(an); ctx.strokeStyle = BLA; ctx.lineWidth = 9; ctx.lineJoin = ctx.lineCap = 'round'; ctx.setLineDash([22, 20]); ctx.lineDashOffset = -t * 90; ctx.beginPath(); [[0, -26], [L - 78, -26], [L - 78, -66], [L, 0], [L - 78, 66], [L - 78, 26], [0, 26]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.stroke(); ctx.restore();
    texto('i1', '?', (A[0] + B[0]) / 2 - 215, Math.min(1490, (A[1] + B[1]) / 2 + 50), 180, '#FF8A3D', out((q - .1) / .2) * k, 'center'); texto('i2', '?', (A[0] + B[0]) / 2 + 215, Math.min(1490, (A[1] + B[1]) / 2 + 50), 180, '#FF8A3D', out((q - .2) / .2) * k, 'center'); }
  if (t > T.cae + .06) { const p = proy(per.position.x, 2.12, 0); texto('tu', '← TÚ', clamp(p[0] - 60, 210, 700), Math.max(400, p[1] - 30), 104, '#FF8A3D', out((t - T.cae - .06) / .25), 'center'); }
  if (t > 6.5) { const p = proy(pat.position.x, .62, 0); texto('pat', 'PATINETA →', Math.min(916, p[0] + 230), p[1] - 30, 84, BLA, out((t - 6.5) / .25), 'right'); }
}

const ff = new FontFace('SG', 'url(/herramientas/fuentes/SpaceGrotesk.ttf)', { weight: '300 700' }); document.fonts.add(await ff.load());
function draw(f) {
  const t = f / FPS, uno = t < T.cambio; LAYOUT = []; (uno ? escena1 : escena2)(t); camara(t);
  paso.mainScene = uno ? E1 : E2; const k = uno ? .3 * inn(pr(t, T.baja, T.cambio - T.baja)) : .3 * Math.pow(1 - pr(t, T.cambio, .36), 3); bar.uniforms.get('k').value = k; aca.uniforms.get('s').value = (f * 7.13) % 50;
  comp.render(1 / FPS); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(renderer.domElement, 0, 0, W, H); rotulos(t); subtitulos(t); window.LAYOUT = LAYOUT;
}
const gl = renderer.getContext(), inf = gl.getExtension('WEBGL_debug_renderer_info'); window.GPU = inf ? gl.getParameter(inf.UNMASKED_RENDERER_WEBGL) : '?';
Object.assign(window, { draw, FRAMES, FPS, cv, listo: true });
if (!new URLSearchParams(location.search).has('render')) { const s = performance.now(); (function l() { draw(Math.floor((performance.now() - s) / 1000 * FPS) % FRAMES); requestAnimationFrame(l); })(); }
