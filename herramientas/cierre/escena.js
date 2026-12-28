// ¿Contra qué empuja un cohete?, versión 3D completa. Todo se calcula desde el tiempo: draw(f) no guarda estado.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, Effect, EffectAttribute, BlendFunction } from 'postprocessing';

const W = 1080, H = 1920, FPS = 30, FRAMES = 150, DUR = 5, TAU = Math.PI * 2;
const NAR = '#FF6B1A', BLA = '#FFFFFF', BG = '#0B1426';
// Tiempos heredados de la voz em_alex y de la mezcla de sonido actual
const T = { corte: 2.408, baja: 3.08, cambio: 3.36, sube: 3.84, pisa: 4.3, agacha: 4.78, salto: 5.27, cae: 5.89,
  morf: 7.959, corteB: 8.45, motor: 8.809, mucho: 11.047, lupa: 13.194, flGas: 14.044, flCohete: 16.207, cierra: 17.86, estorba: 19.542, sale: 20.885 };
const PALABRAS = await (await fetch('audio/palabras-base.json')).json();
T.final = PALABRAS[10].tiempos[5][0]; T.flFinal = T.final + .3;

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

// ================= ESCENA 1: espacio =================
const E1 = new THREE.Scene(); E1.environment = ENV; E1.environmentIntensity = .55; const cielo1 = cielo(0); E1.add(cielo1);
const lunaAzul = new THREE.DirectionalLight('#9dbcff', 2.6); lunaAzul.position.set(-6, 5, 5); E1.add(lunaAzul);
const contra = new THREE.DirectionalLight('#4d7dff', 3.2); contra.position.set(6, 2, -7); E1.add(contra);
const luzMotor = new THREE.PointLight('#ff6a1c', 0, 14, 1.6);
const estrellas = [[420, .75, [.7, .85, 1.3], 58], [500, .6, [.45, .6, 1.1], 75], [240, 1.3, [1, 1.1, 1.5], 100]].map(([n, s, c, d], k) => { const m = puntos(n, s, c, i => [(h2(i, k * 9 + 1) - .5) * d * 2.2, h2(i, k * 9 + 2) * 150 - 75, -d * (1 + .3 * h2(i, k * 9 + 3))]); m.userData = { v: [13, 6, 2.5][k], ancho: d * 2.2 }; m.geometry.userData = { base: m.geometry.attributes.position.array.slice() }; E1.add(m); return m; });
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

// rayas de velocidad
class Rayas { constructor(n, col) { this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), n); this.m.frustumCulled = false; this.n = n; this.M = new THREE.Matrix4(); }
  pon(k, avance, dir, largo) { this.m.visible = k > .01; if (!this.m.visible) return; const q = new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), dir), v = V3(0, 0, 0), e = V3(largo * k, .022, .022);
    for (let i = 0; i < this.n; i++) { const a = ((h2(i, 71) * 40 - avance * (.7 + .6 * h2(i, 72))) % 40 + 40) % 40 - 20, an = h2(i, 73) * TAU, R = 2.6 + 6 * h2(i, 74); v.set(a, Math.cos(an) * R, Math.sin(an) * R - 3).applyQuaternion(q); this.m.setMatrixAt(i, this.M.compose(v, q, e)); } this.m.material.opacity = k * .8; this.m.instanceMatrix.needsUpdate = true; } }
const rayas = new Rayas(70, [.5, .75, 1.5]); E1.add(rayas.m);
const G0 = { largo: 7.6, abre: 1.75, tam: 1 }, G1 = { largo: 10.5, abre: 3.3, tam: 1.5 }, mezG = (a, b, k) => ({ largo: lerp(a.largo, b.largo, k), abre: lerp(a.abre, b.abre, k), tam: lerp(a.tam, b.tam, k) });
function motorYgas(t, desde, hasta, g, comp = 0) {
  coh.updateMatrixWorld(true); const on = t >= desde && t < hasta, q = t - hasta, fl = .85 + .15 * Math.sin(t * 71) + .1 * Math.sin(t * 43 + 1), arr = on ? clamp((t - desde) / .12) : 0, golpe = on && desde > 0 ? 1 + 1.6 * Math.exp(-(t - desde) * 7) : 1;
  luzMotor.intensity = on ? 60 * fl * arr * golpe * g.tam : q >= 0 ? 60 * Math.exp(-q * 14) : 0; nucleo.visible = on; nucleo.scale.set(g.tam * arr, fl * (.4 + .6 * arr) * g.tam, g.tam * arr);
  coh.userData.tob.material.emissiveIntensity = on ? 1.2 * arr : q >= 0 ? .75 * Math.exp(-q * 2.6) : 0;
  fuego.inicia(t); const R = 330, vida = 1.05, eje = V3(0, -1, 0).applyQuaternion(coh.quaternion), a1 = V3(1, 0, 0).applyQuaternion(coh.quaternion), a2 = V3(0, 0, 1).applyQuaternion(coh.quaternion), boca = coh.localToWorld(V3(0, -1.85, 0)), v = V3(0, 0, 0);
  for (let i = Math.floor((t - vida) * R); i <= t * R; i++) { const te = i / R; if (te < desde) continue; if (te > hasta) break; const u = (t - te) / (vida * (.6 + .4 * h2(i, 3))); if (u < 0 || u >= 1) continue;
    const an = h2(i, 4) * TAU, r = Math.sqrt(h2(i, 5)) * (.2 + g.abre * (1 - .68 * comp) * Math.pow(u, .85)), l = g.largo * (1 - .5 * comp) * u * (.75 + .5 * h2(i, 6));
    v.copy(boca).addScaledVector(eje, l).addScaledVector(a1, Math.cos(an) * r).addScaledVector(a2, Math.sin(an) * r);
    fuego.pon(v, (.13 + .5 * (1 - .35 * comp) * Math.pow(u, .7)) * (.55 + .7 * h2(i, 7)) * (1 - Math.pow(u, 3)) * g.tam, Math.max(.012, 1.12 - 1.22 * u - .32 * r / (1 + u) + .15 * h2(i, 8)), h2(i, 9)); }
  const c = chispas.geometry.attributes.position; for (let i = 0; i < c.count; i++) { const T0 = .75, n = Math.floor(t / T0 + h2(i, 11)), te = (n - h2(i, 11)) * T0, u = (t - te) / T0; if (te > hasta || te < desde) { c.setXYZ(i, 0, 999, 0); continue; } const an = h2(i, 12 + n) * TAU, r = u * 1.6 * g.abre * (1 - .6 * comp) * h2(i, 13 + n); v.copy(boca).addScaledVector(eje, u * 1.3 * g.largo * (1 - .4 * comp) * (.4 + .6 * h2(i, 14))).addScaledVector(a1, Math.cos(an) * r).addScaledVector(a2, Math.sin(an) * r); c.setXYZ(i, v.x, v.y, v.z); } c.needsUpdate = true;
  return { boca, eje, a1, a2, v };
}
function mueveEstrellas(dx, dy) { for (const m of estrellas) { const p = m.geometry.attributes.position, b = m.geometry.userData.base, k = m.userData.v, A = m.userData.ancho; for (let i = 0; i < p.count; i++) { p.array[i * 3] = ((b[i * 3] + A / 2 - dx * k) % A + A) % A - A / 2; p.array[i * 3 + 1] = ((b[i * 3 + 1] + 75 - dy * k) % 150 + 150) % 150 - 75; } p.needsUpdate = true; } }
function poseVertical(t, on) { coh.scale.setScalar(1); const q = Math.max(0, t - T.corte); coh.position.set(Math.sin(t * 91) * .012 * on, Math.sin(t * 2.2) * .07 + Math.sin(t * 83) * .01 * on, 0); coh.rotation.set(.1 + Math.sin(t * 1.3) * .02 - q * .05, .25 + t * .16, -.2 + q * .07); }
function escena1(t) {
  poseVertical(t, t < T.corte ? 1 : 0); mueveEstrellas(0, t); rayas.pon(0); aireM.visible = false; cielo1.material.uniforms.aire.value = 0; planeta.position.set(21, -33, -46);
  const { boca, eje, a1, a2, v } = motorYgas(t, -99, T.corte, G0);
  // tos del motor: dos bocanadas que no encuentran nada
  for (const [k, t0] of [[0, T.corte + .2], [1, T.corte + .5]]) for (let i = 0; i < 9; i++) { const u = (t - t0) / .55; if (u < 0 || u > 1) continue; v.copy(boca).addScaledVector(eje, out(u) * (.4 + .7 * h2(i, 60 + k))).addScaledVector(a1, (h2(i, 61 + k) - .5) * 1.1 * u).addScaledVector(a2, (h2(i, 62 + k) - .5) * 1.1 * u); fuego.pon(v, .16 * Math.sin(Math.PI * Math.pow(u, .6)), 0, h2(i, 63)); }
  fuego.cierra();
}
// ---------- escena 3: el cohete vuela de lado, igual que la patineta ----------
const INC = .24, DIR = V3(Math.cos(INC), Math.sin(INC), 0);
function escena3(t) {
  const u = t - T.corteB, k = io(pr(t, T.mucho - .1, .6)), giro = 1.9 + 9 * Math.exp(-u * 3.4) + t * .12, on = t > T.motor ? 1 : 0;
  coh.quaternion.setFromAxisAngle(V3(0, 0, 1), INC - Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(Y, giro)); coh.scale.setScalar(.45 + .55 * out(u / .45) + .06 * Math.exp(-u * 5) * Math.sin(u * 18));
  const emp = on * (.55 * Math.exp(-(t - T.motor) * 1.6) * Math.sin(Math.min(1, (t - T.motor) * 5) * Math.PI / 2)) + .35 * k * Math.exp(-Math.max(0, t - T.mucho) * .5);
  coh.position.copy(DIR).multiplyScalar(emp); coh.position.x += on * Math.sin(t * 83) * (.012 + .02 * k); coh.position.y += Math.sin(t * 2) * .05 + on * Math.sin(t * 97) * (.01 + .02 * k);
  const av = Math.max(0, t - T.motor), av2 = Math.max(0, t - T.mucho), d = .6 + av * 1.5 + av2 * 2.6; mueveEstrellas(d * DIR.x, d * DIR.y); rayas.pon(.35 * io(av / .8) + .65 * k, av * 16 + av2 * 30, DIR, 2.6); aireM.visible = false; cielo1.material.uniforms.aire.value = 0; planeta.position.set(-9 - av * .5, -39, -50);
  motorYgas(t, T.motor, 99, mezG(G0, G1, k)); fuego.cierra();
}
// ---------- escenas 5 y 6: el aire estorba; fuera de él, el gas se abre. Usa el tiempo hasta el final para enlazar con el inicio ----------
const NA = 520, aireM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .22, metalness: .05, emissive: '#2f5bb0', emissiveIntensity: .7 }), NA); aireM.frustumCulled = false; E1.add(aireM); aireM.setColorAt(0, new THREE.Color('#fff'));
const CA = new THREE.Color('#bcd2ff'), CB = new THREE.Color(1.5, 1.6, 1.9), Maire = new THREE.Matrix4();
function escena56(t) {
  const z = t - DUR, sal = pr(t, T.sale, 1.25), fuera = io(pr(t, T.sale + .05, .8)), temb = t > T.estorba && t < T.sale ? 1 : 0;
  poseVertical(z, 1); if (temb) { coh.position.x += Math.sin(t * 67) * .035; coh.rotation.z += Math.sin(t * 53) * .012; } const e = t > T.sale ? t - T.sale : 0; coh.position.y += e ? .5 * Math.sin(Math.min(1, e / .35) * Math.PI / 2) * Math.exp(-e * 1.5) : -.12 * io(pr(t, T.estorba, .5)); if (e) coh.position.y -= .12 * (1 - out(e / .3));
  mueveEstrellas(0, z); planeta.position.set(21, -33, -46); cielo1.material.uniforms.aire.value = 1 - fuera; rayas.pon(fuera * (1 - io(pr(t, 23.6, 1.6))), e * 34, V3(0, 1, 0), 2.8);
  motorYgas(z, -99, 99, G0, 1 - fuera); fuego.cierra();
  aireM.visible = sal < 1; if (!aireM.visible) return; aireM.position.copy(coh.position); aireM.quaternion.copy(coh.quaternion);
  for (let i = 0; i < NA; i++) { const lx = (h2(i, 61) - .5) * 13, lz = (h2(i, 62) - .5) * 10 - 1.4; let y = ((h2(i, 63) * 24 - (t - T.cierra) * 4.6) % 24 + 24) % 24 - 12; y -= 27 * inn(sal) + 4 * sal;
    let R = Math.hypot(lx, lz) || .01; const Rz = y > 3 ? 0 : y > 1.5 ? .8 * Math.sqrt((3 - y) / 1.5) : y > -1.9 ? (y < -.4 ? 1.35 : .85) : y > -6.5 ? .95 : .3, choca = R < Rz + .15 && (y < -1.9 && y > -6 || y > 1.3 && y < 3) ? 1 : 0, f = R < Rz ? (Rz + R * .28) / R : 1, j = choca * .05, s = (.075 + .085 * h2(i, 64)) * (1 + .3 * choca);
    aireM.setMatrixAt(i, Maire.makeScale(s, s, s).setPosition(lx * f + Math.sin(t * 47 + i) * j, y + Math.sin(t * 41 + i * 2) * j, lz * f)); aireM.setColorAt(i, choca ? CB : CA); }
  aireM.instanceMatrix.needsUpdate = aireM.instanceColor.needsUpdate = true;
}

// ================= ESCENA 4: el motor por dentro =================
const E4 = new THREE.Scene(); E4.environment = ENV; E4.environmentIntensity = .7; E4.add(cielo(0)); { const a = new THREE.DirectionalLight('#dfe8ff', 2.4); a.position.set(-3, 6, 9); const b = new THREE.DirectionalLight('#4d7dff', 2.5); b.position.set(4, 3, -7); E4.add(a, b); }
const rayas4 = new Rayas(80, [.35, .55, 1.2]); E4.add(rayas4.m); const mot = new THREE.Group(); E4.add(mot);
const mX = x => (x - 560) / 180, PERF = new THREE.CatmullRomCurve3([[930, 200], [760, 201], [650, 198], [590, 172], [535, 104], [490, 84], [440, 100], [330, 180], [190, 262]].map(([x, q]) => V3(mX(x), q / 180, 0)), false, 'centripetal').getPoints(70);
const radio = x => { if (x >= PERF[0].x) return PERF[0].y; for (let i = 0; i < 70; i++) { const a = PERF[i], b = PERF[i + 1]; if (x <= a.x && x >= b.x) return lerp(a.y, b.y, (a.x - x) / (a.x - b.x || 1)); } return PERF[70].y + (PERF[70].x - x) * .5; };
const luz4 = [new THREE.PointLight('#ff7a26', 9, 6, 1.8), new THREE.PointLight('#ff6a1c', 5, 6, 1.8)]; luz4[0].position.set(1.1, 0, .7); luz4[1].position.set(-1.7, 0, .9); mot.add(...luz4);
{ const G = .24, int = PERF.map(q => new THREE.Vector2(q.y, q.x)), ext = PERF.map(q => new THREE.Vector2(q.y + G, q.x)), fx = mX(930); ext[0].y = fx + .3;
  const lazo = [new THREE.Vector2(.001, fx), ...int, ...ext.slice().reverse(), new THREE.Vector2(.001, fx + .3)];
  const c = new THREE.Mesh(new THREE.LatheGeometry(lazo, 72, Math.PI / 2, Math.PI), mat('#7d8bab', .35, .55, { side: 2 })); c.rotation.z = -Math.PI / 2; mot.add(c);
  for (const s of [1, -1]) { const f = new THREE.Shape(lazo.map(q => new THREE.Vector2(q.y, q.x * s))); const m = new THREE.Mesh(new THREE.ShapeGeometry(f), new THREE.MeshBasicMaterial({ color: '#dbe3f3', side: 2 })); m.position.z = .004; mot.add(m); }
  const casco = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 5, 72), mat('#e9eef8', .32, .05)); casco.rotation.z = Math.PI / 2; casco.position.x = fx + .3 + 2.5; mot.add(casco); const ar = new THREE.Mesh(new THREE.TorusGeometry(1.625, .07, 14, 72), mat('#33507f', .35, .3)); ar.rotation.y = Math.PI / 2; ar.position.x = fx + .5; mot.add(ar); }
const gas4 = new Nubes(560); mot.add(gas4.m);
function flecha3(col, em) { const L = 2.3, w = .17, s = new THREE.Shape([[0, -w], [L - .62, -w], [L - .62, -.42], [L, 0], [L - .62, .42], [L - .62, w], [0, w]].map(q => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 5 }), m = new THREE.Mesh(g, mat(col, .4, 0, { emissive: col, emissiveIntensity: em })); E4.add(m); return m; }
const fGas = flecha3(NAR, .4), fCoh = flecha3('#ffffff', .12); fGas.rotation.z = Math.PI; fGas.position.set(-.28, 2.36, .2); fCoh.position.set(.08, -2.36, .2);
function escena4(t) {
  const e2 = Math.max(0, t - T.flCohete), k = out(e2 / .45), sh = Math.sin(t * 90) * .012; mot.position.set(.26 * k + .05 * Math.exp(-e2 * 6) * Math.sin(e2 * 30) + sh, Math.sin(t * 77) * .01, 0);
  gas4.inicia(t); const v = V3(0, 0, 0); for (let i = 0; i < 540; i++) { const u = (t * 1.15 + h2(i, 51)) % 1, x = mX(918 - 330 * u - 1050 * Math.pow(u, 3.2)), R = radio(x), an = h2(i, 52) * TAU, q = Math.sqrt(h2(i, 53)) * Math.max(.05, R - .13), y = Math.cos(an) * q, z = Math.sin(an) * q, pared = clamp(1 - u * 7) * k; if (x < -5.5) continue;
    v.set(x + .03 * Math.sin(t * 31 + i), y + .035 * Math.sin(t * 27 + i * 2), z > 0 ? z * .3 : z); gas4.pon(v, (.13 + .1 * h2(i, 54)) * (1 + .5 * clamp((-1 - x) / 3)) * (1 + .35 * pared), clamp(.56 - .3 * clamp((.4 - x) / 4.5) + .2 * h2(i, 55) + .38 * pared, .05, 1.1), h2(i, 56)); }
  gas4.cierra(); luz4[0].intensity = 9 + 2 * Math.sin(t * 40) + 5 * k; rayas4.pon(.55 + .45 * k, t * 15 + e2 * 22, V3(1, 0, 0), 1.7);
  const a = out((t - T.flGas) / .35), b = out((t - T.flCohete) / .35), pul = x => 1 + .05 * Math.sin(Math.max(0, x) * 9) * Math.exp(-Math.max(0, x) * .8); fGas.visible = a > .01; fCoh.visible = b > .01; fGas.scale.set(Math.max(.01, a * pul(t - T.flGas)), 1, 1); fCoh.scale.set(Math.max(.01, b * pul(t - T.flCohete)), 1, 1);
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
const lejos = cohete(); lejos.scale.setScalar(2.1); lejos.position.set(-19.1, 5.6, -18.2); E2.add(lejos);
const torre = new THREE.Mesh(new THREE.BoxGeometry(.7, 10, .7), mat('#1a2c52', .7)); torre.position.set(-18.4, 5, -21.4); E2.add(torre);
for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, .16, .16), torre.material); b.position.set(-18.8, 3.4 + i * 1.7, -20.4); b.rotation.y = 1.2; E2.add(b); }
const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 1.7, 8), mat('#22355f', .8)); base.position.set(-19.1, .85, -18.2); E2.add(base);
const baliza = new THREE.PointLight('#ff6a1c', 90, 16, 1.7); baliza.position.set(-15, 1.4, -15.2); E2.add(baliza);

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
const CUB = .265, polvo = new Nubes(340); polvo.m.material.uniforms.humo.value.set('#a9bde8'); E2.add(polvo.m);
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
  // la persona se vuelve gas y la patineta despega girando
  const w = t - T.morf; per.visible = w < .1; if (w > 0) { const s = pr(t, T.morf, .55); pat.position.y += 1.25 * io(s); pat.rotation.x = 15 * s * s; pat.rotation.z += .24 * io(s); per.scale.multiplyScalar(Math.max(.01, 1 - w / .1));
    for (let i = 0; i < 150; i++) { const u = clamp((w - h2(i, 160) * .1) / .5), h = h2(i, 161), an = h2(i, 162) * TAU; if (u <= 0) continue; v.set(per.position.x + Math.cos(an) * .2 - out(u) * (1 + 2.6 * h2(i, 163)), .1 + h * 1.75 + (h2(i, 164) - .4) * u * 1.2, Math.sin(an) * .22 + (h2(i, 165) - .5) * u * 1.6); polvo.pon(v, .19 * (.5 + h2(i, 166)) * Math.sin(Math.PI * Math.min(1, .18 + u * .82)), .42 + .3 * h2(i, 167) - .25 * u, h2(i, 168)); } } else pat.rotation.x = 0;
  polvo.cierra(); foco.target.position.set(.4, 0, 0); baliza.intensity = 50 + 12 * Math.sin(t * 5);
}

// ---------- cámara: curva suave entre claves ----------
const CAM1 = [ // t, posición, mira, fov
  [-.4, [2.4, -4.6, 11.6], [.35, .1, 0], 44], [0, [2.2, -4.2, 13], [.3, .15, 0], 44], [.6, [1.4, -3.4, 15.2], [.2, .3, 0], 44], [1.6, [-.6, -2.8, 15.6], [.15, .35, 0], 43], [2.4, [-2.4, -2.8, 15], [.1, .4, 0], 42], [2.75, [-3.0, -3.6, 14], [.1, .35, 0], 42], [3.1, [-3.2, -4.0, 13.6], [.1, .3, 0], 42], [3.5, [-3.2, -4.2, 13.4], [.1, .3, 0], 42]];
const CAM2 = [
  [3.3, [3.2, 1.5, 7.1], [-.5, .62, 0], 36], [3.8, [3.5, 1.25, 6.7], [-.5, .66, 0], 36], [4.3, [4.0, 1.0, 5.6], [-.1, .9, 0], 36], [4.8, [4.6, .85, 5.0], [0, .85, 0], 36], [5.2, [4.9, .75, 4.7], [.05, .85, 0], 37], [5.6, [6.0, .8, 5.6], [.05, .9, 0], 39], [6.1, [7.3, 1.1, 5.7], [.4, .75, 0], 39], [7, [8.3, 1.4, 5.5], [.85, .7, 0], 39], [7.95, [8.7, 1.6, 5.1], [1.08, .7, 0], 38.5], [8.5, [7.2, 1.7, 5.6], [2.25, 1.3, 0], 38]];
const CAM3 = [
  [8.4, [6.4, .6, 10.2], [.1, .1, 0], 42], [8.85, [6.2, -.2, 11], [-.2, .1, 0], 42], [9.4, [5.2, -.8, 12.4], [-.55, .1, 0], 43], [10.9, [2.6, -1.1, 12.6], [-.6, .1, 0], 43], [11.5, [-1.5, -1.4, 13.4], [-.8, .05, 0], 46], [12.6, [-3.6, -1.0, 13], [-.7, .1, 0], 46], [13.2, [-3.9, -.6, 12.2], [-.8, .1, 0], 45], [14, [-3.9, -.4, 9.5], [-1.4, -.1, 0], 44]];
const CAM4 = [[13.1, [-4.6, 1.5, 20.6], [.1, -.42, 0], 30], [14.2, [-3.4, 1.2, 20.4], [.12, -.42, 0], 30], [16, [-.6, .9, 20.2], [.15, -.42, 0], 30], [16.6, [1.6, .6, 19.8], [.25, -.42, 0], 30], [18.4, [3.2, .4, 20], [.3, -.42, 0], 30]];
const CAM5 = [ // tiempo contado hacia atrás desde el final
  [-9.2, [-4.6, -1.2, 14.6], [.1, .3, 0], 44], [-7.4, [-3.2, -.6, 15], [.1, .35, 0], 43], [-7, [-2.6, -.9, 14], [.1, .4, 0], 42], [-5.9, [-1.6, -1.6, 13.8], [.1, .4, 0], 42], [-5.2, [-.2, -4, 16.4], [.15, .3, 0], 45], [-3.4, [2.4, -4.8, 16.4], [.25, .25, 0], 44], [-1.7, [2.9, -4.9, 14.8], [.3, .15, 0], 44], CAM1[0], CAM1[1], CAM1[2]];
function curva(K, t) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[Math.max(0, i - 1)], n = K[Math.min(K.length - 1, i + 2)], d = b[0] - a[0], u = clamp((t - a[0]) / d), H1 = 2 * u ** 3 - 3 * u * u + 1, H2 = u ** 3 - 2 * u * u + u, H3 = -2 * u ** 3 + 3 * u * u, H4 = u ** 3 - u * u;
  const e = (f) => { const m0 = p === a ? (f(b) - f(a)) / d : (f(b) - f(p)) / (b[0] - p[0]), m1 = n === b ? (f(b) - f(a)) / d : (f(n) - f(a)) / (n[0] - a[0]); return H1 * f(a) + H2 * d * m0 + H3 * f(b) + H4 * d * m1; };
  return { pos: [0, 1, 2].map(k => e(q => q[1][k])), look: [0, 1, 2].map(k => e(q => q[2][k])), fov: e(q => q[3]) }; }
function camara(t, cual) {
  const c = curva([, CAM1, CAM2, CAM3, CAM4, CAM5][cual], cual === 5 ? t - DUR : t); let caida = 0, sac = 0, giro = 0; const imp = (t0, a, k) => t > t0 ? a * Math.exp(-(t - t0) * k) : 0;
  if (cual === 1) { caida = -26 * inn(pr(t, T.baja, T.cambio - T.baja)); sac = t < T.corte ? .05 + .12 * Math.exp(-t * 5) : imp(T.corte, .16, 9); giro = .03 * Math.sin(t * 1.4); }
  if (cual === 2) { caida = 11 * Math.pow(1 - pr(t, T.cambio, .48), 4); sac = imp(T.cae, .07, 9) + imp(T.pisa, .035, 10); giro = -.05 * io(pr(t, T.agacha, .4)) + .08 * io(pr(t, T.salto, .35)) - .03 * io(pr(t, T.cae, .6)); }
  if (cual === 3) { sac = imp(T.motor, .22, 6) + (t > T.motor ? .025 : 0) + imp(T.mucho, .16, 3) + .035 * io(pr(t, T.mucho, .4)); giro = -.06 * io(pr(t, T.mucho - .1, .6)); }
  if (cual === 4) { sac = .012 + imp(T.flGas, .08, 9) + imp(T.flCohete, .13, 8); giro = .02 * Math.sin((t - 13) * 1.2); }
  if (cual === 5) { const z = t - DUR; sac = .05 + (t > T.estorba && t < T.sale ? .05 : 0) + imp(T.sale, .2, 5) + imp(T.flFinal, .08, 8); giro = .03 * Math.sin(z * 1.4); }
  const sx = Math.sin(t * 97) * sac, sy = Math.sin(t * 121 + 1) * sac;
  cam.fov = c.fov; cam.position.set(c.pos[0] + sx, c.pos[1] + caida + sy, c.pos[2]); cam.up.set(Math.sin(giro), Math.cos(giro), 0); cam.lookAt(c.look[0] + sx * .6, c.look[1] + caida + sy * .6, c.look[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}

// ---------- posproceso ----------
class Barrido extends Effect { constructor() { super('Barrido', `uniform float k; uniform vec2 dir; vec4 sano(vec2 p){ vec4 c = texture2D(inputBuffer, clamp(p, .001, .999)); return (c.r >= 0. && c.r < 500. && c.g >= 0. && c.g < 500. && c.b >= 0. && c.b < 500.) ? c : vec4(0.,0.,0.,1.); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ if (k < .001) { o = sano(uv); return; } vec4 s = vec4(0.); float j = fract(sin(dot(uv*vec2(1080.,1920.), vec2(12.9898,78.233)))*43758.5453); for (int i = 0; i < 36; i++) s += sano(uv + dir*((float(i)+j)/36.-.5)*k); o = s/36.; }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['k', new THREE.Uniform(0)], ['dir', new THREE.Uniform(new THREE.Vector2(0, 1))]]) }); } }
class Acabado extends Effect { constructor() { super('Acabado', `uniform float s; float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ vec3 c = ic.rgb; float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, 1.1); c += vec3(.0,.004,.014)*(1.-l); float v = smoothstep(.95,.3,length((uv-.5)*vec2(.85,1.05))); c *= mix(.62,1.,v); c += (r(uv*vec2(1080.,1920.)+s)-.5)*.006; o = vec4(c, ic.a); }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['s', new THREE.Uniform(0)]]) }); } }
const comp = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 }); comp.setSize(W, H, false);
const paso = new RenderPass(E1, cam), bar = new Barrido(), pBar = new EffectPass(cam, bar), aca = new Acabado();
comp.addPass(paso); comp.addPass(pBar); comp.addPass(new EffectPass(cam, new BloomEffect({ mipmapBlur: true, intensity: .85, luminanceThreshold: .95, luminanceSmoothing: .3, radius: .72, levels: 7 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), aca));

// ---------- textos sobre la imagen ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d'); let LAYOUT = [];
const F = s => `700 ${s}px SG`, proy = (x, y, z) => { const v = V3(x, y, z).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
function texto(id, s, x, y, size, col, k, al = 'left') { if (k <= 0) return; ctx.save(); ctx.font = F(size); const w = ctx.measureText(s).width, x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(x0 + w / 2, y - size * .35); const e = lerp(.8, 1, k); ctx.scale(e, e); ctx.translate(-w / 2, size * .35); ctx.shadowColor = 'rgba(4,9,22,.85)'; ctx.shadowBlur = size * .22; ctx.shadowOffsetY = size * .04; ctx.fillStyle = col; ctx.fillText(s, 0, 0); ctx.restore(); LAYOUT.push({ id, x: x0, y: y - size * .74, w, h: size * .94 }); }
const GRUPOS = ['~¿Contra qué empuja|~un cohete|si en el espacio|no hay aire?', 'Súbete|a una patineta.', 'Saltas hacia atrás|y ella sale|hacia adelante.', 'El cohete|hace lo mismo,|pero lanza gas.', 'Muchísimo gas,|a toda velocidad.', 'Él empuja el gas|hacia atrás.', 'El gas lo empuja|hacia adelante.', '¿Y el aire?', '~Estorba.', 'Por eso funciona|mejor en el espacio.', 'O sea:|el cohete empuja|~contra su propio gas.'];
// «~»: esas palabras ya las dice el título grande
const PAL = GRUPOS.flatMap((s, f) => { let n = 0; return s.split('|').map(q => { const oculto = q[0] === '~'; return { f, oculto, ws: q.replace('~', '').split(' ').map(w => { const e = PALABRAS[f]; if (e.palabras[n] !== w) throw new Error(`guion: ${w} / ${e.palabras[n]}`); const [ini, fin] = e.tiempos[n++]; return { w, ini, fin }; }) }; }); });
function subtitulos(t) {
  const i = PAL.findIndex((g, n) => t >= g.ws[0].ini - .04 && t < (n + 1 < PAL.length && PAL[n + 1].f === g.f ? PAL[n + 1].ws[0].ini - .04 : g.ws.at(-1).fin + .12)); if (i < 0 || PAL[i].oculto) return;
  const g = PAL[i], arriba = g.f === 0 || g.f >= 7, size = 74, y = arriba ? 634 : 1492; ctx.font = F(size); const esp = ctx.measureText(' ').width, an = g.ws.map(w => ctx.measureText(w.w).width), tot = an.reduce((a, b) => a + b, 0) + esp * (an.length - 1); let x = arriba ? 84 : 500 - tot / 2;
  g.ws.forEach((w, n) => { const act = t >= w.ini - .03 && t < (g.ws[n + 1]?.ini ?? w.fin + .06) - .03; texto('sub' + n, w.w, x, y, size, act ? '#FF8A3D' : BLA, .6 + .4 * out((t - g.ws[0].ini + .08) / .12)); x += an[n] + esp; });
}
const fondoIzq = () => { let m = 1e4; for (const y of [-1.85, -.4, .8, 1.9]) for (let i = 0; i < 12; i++) { const a = i * TAU / 12, R = y < -.3 ? 1.28 : y < 1 ? .66 : .02, v = lejos.localToWorld(V3(Math.cos(a) * R, y, Math.sin(a) * R)); m = Math.min(m, proy(v.x, v.y, v.z)[0]); } return m; };
function rotulos4(t, k) { const n = (id, s, x, y, size, col, a, al) => { const p = proy(x, y, .3); texto(id, s, p[0], p[1] + size * .36, size, col, out((t - a) / .25) * k, al); }; if (t > T.flGas) n('gas', 'GAS', 0, 2.36, 112, '#FF8A3D', T.flGas, 'left'); if (t > T.flCohete) n('cohete', 'COHETE', -.17, -2.36, 96, BLA, T.flCohete, 'right'); }
function rotulos(t) {
  const gran = (id, l1, l2, a, b, c2 = BLA) => { if (t < a || t >= b) return; const k = out((t - a) / .22) * (b >= DUR ? 1 : 1 - inn(pr(t, b - .2, .2))); ctx.font = F(100); const s = Math.min(132, 83600 / Math.max(ctx.measureText(l1).width, l2 ? ctx.measureText(l2).width : 0)); texto(id + '1', l1, 84, 398, s, BLA, k); if (l2) texto(id + '2', l2, 84, 398 + s * 1.04, s, c2, k); };
  gran('lanza', 'LANZA GAS', '', T.motor + .05, T.lupa + .2); gran('aire', 'EL AIRE', 'ESTORBA', T.estorba - .05, T.sale + .8); gran('final', 'CONTRA SU', 'PROPIO GAS', T.final - .04, DUR, '#FF8A3D');
  if (t < T.cambio - .1) { const q = 1 - inn(pr(t, T.baja, .22)); ctx.font = F(100); const s = Math.min(132, 100 * 836 / ctx.measureText('¿CONTRA QUÉ').width); texto('t1', '¿CONTRA QUÉ', 84, 398, s, BLA, q); texto('t2', 'EMPUJA?', 84, 398 + s * 1.04, s, BLA, q); }
  const b = T.corte + .14; if (t > b && t < T.baja + .14) { // la flecha busca apoyo y no lo encuentra
    const q = t - b, n = coh.localToWorld(V3(0, -2.05, 0)), m = coh.localToWorld(V3(0, -4.3, 0)), A = proy(n.x, n.y, n.z), B = proy(m.x, m.y, m.z), L = Math.hypot(B[0] - A[0], B[1] - A[1]) * (q < .3 ? out(q / .2) : .8 + .2 * Math.cos((q - .3) * 13)), an = Math.atan2(B[1] - A[1], B[0] - A[0]) + Math.sin(q * 10) * .1, k = 1 - inn(pr(t, T.baja, .14));
    ctx.save(); ctx.globalAlpha = k; ctx.translate(...A); ctx.rotate(an); ctx.strokeStyle = BLA; ctx.lineWidth = 9; ctx.lineJoin = ctx.lineCap = 'round'; ctx.setLineDash([22, 20]); ctx.lineDashOffset = -t * 90; ctx.beginPath(); [[0, -26], [L - 78, -26], [L - 78, -66], [L, 0], [L - 78, 66], [L - 78, 26], [0, 26]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.stroke(); ctx.restore();
    texto('i1', '?', (A[0] + B[0]) / 2 - 215, Math.min(1490, (A[1] + B[1]) / 2 + 50), 180, '#FF8A3D', out((q - .1) / .2) * k, 'center'); texto('i2', '?', (A[0] + B[0]) / 2 + 215, Math.min(1490, (A[1] + B[1]) / 2 + 50), 180, '#FF8A3D', out((q - .2) / .2) * k, 'center'); }
  if (t > T.cae + .06 && t < T.morf) { // «TÚ» nunca pisa el cohete del fondo
    const p = proy(per.position.x, 2.12, 0), L = fondoIzq(); ctx.font = F(104); const w = ctx.measureText('← TÚ').width; window.LIBRE = L - 84 - w; texto('tu', '← TÚ', clamp(Math.min(p[0] - 60, L - 24 - w / 2), 84 + w / 2, 700), Math.max(400, p[1] - 30), 104, '#FF8A3D', out((t - T.cae - .06) / .2) * (1 - inn(pr(t, T.morf - .15, .15))), 'center'); }
  if (t > 6.5 && t < T.morf) { const p = proy(pat.position.x, .62, 0); texto('pat', 'PATINETA →', Math.min(916, p[0] + 230), p[1] - 30, 84, BLA, out((t - 6.5) / .25) * (1 - inn(pr(t, T.morf - .15, .15))), 'right'); }
  if (t >= T.flFinal) { const n = coh.localToWorld(V3(0, -2.15, 0)), m = coh.localToWorld(V3(0, -3.95, 0)), A = proy(n.x, n.y, n.z), B = proy(m.x, m.y, m.z), k = out((t - T.flFinal) / .3) * (1 - inn(pr(t, DUR - .25, .25))), L = Math.hypot(B[0] - A[0], B[1] - A[1]) * k * (1 + .05 * Math.sin((t - T.flFinal) * 11)); if (L > 80) { ctx.save(); ctx.translate(...A); ctx.rotate(Math.atan2(B[1] - A[1], B[0] - A[0])); ctx.fillStyle = BLA; ctx.strokeStyle = BG; ctx.lineWidth = 22; ctx.lineJoin = 'round'; ctx.beginPath(); [[0, -26], [L - 84, -26], [L - 84, -70], [L, 0], [L - 84, 70], [L - 84, 26], [0, 26]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); } }
}

const ff = new FontFace('SG', 'url(/herramientas/fuentes/SpaceGrotesk.ttf)', { weight: '300 700' }); document.fonts.add(await ff.load());
function pinta(E, k, dir, f) { paso.mainScene = E; bar.uniforms.get('k').value = k; bar.uniforms.get('dir').value.set(...dir); aca.uniforms.get('s').value = (f * 7.13) % 50; comp.render(1 / FPS); }
function drawBase(f) {
  const t = f / FPS; LAYOUT = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const cual = t < T.cambio ? 1 : t < T.corteB ? 2 : t < T.cierra ? 3 : 5; [, escena1, escena2, escena3, , escena56][cual](t); camara(t, cual); E1.updateMatrixWorld(); E2.updateMatrixWorld();
  const r = 2300 * io(pr(t, T.lupa, .8)) * (1 - io(pr(t, T.cierra, .55))), n = coh.localToWorld(V3(0, -1.85, 0)), C = proy(n.x, n.y, n.z);
  if (r < 2280) { let k = 0, dir = [0, 1]; if (cual === 1) k = .3 * inn(pr(t, T.baja, T.cambio - T.baja)); if (cual === 2) { k = .3 * Math.pow(1 - pr(t, T.cambio, .36), 3); if (t > T.morf) { k = .16 * inn(pr(t, T.morf + .12, T.corteB - T.morf - .12)); dir = [1, 0]; } } if (cual === 3) { k = .16 * Math.pow(1 - pr(t, T.corteB, .28), 3); dir = [1, 0]; }
    pinta(cual === 2 ? E2 : E1, k, dir, f); ctx.drawImage(renderer.domElement, 0, 0, W, H); }
  if (t < T.lupa + .3 || t >= T.cierra) rotulos(t);
  if (r > 2) { escena4(t); camara(t, 4); pinta(E4, 0, [0, 1], f); ctx.save(); ctx.beginPath(); ctx.arc(...C, r, 0, TAU); ctx.clip(); ctx.drawImage(renderer.domElement, 0, 0, W, H); ctx.restore(); if (r < 2280) { ctx.strokeStyle = BLA; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(...C, r, 0, TAU); ctx.stroke(); } rotulos4(t, 1 - inn(pr(t, T.cierra - .05, .2))); }
  subtitulos(t); window.LAYOUT = LAYOUT;
}

// ---------- marca Curiosópatas: se añade al final de una copia de la escena del cohete ----------

fuego.m.visible = chispas.visible = rayas.m.visible = aireM.visible = coh.visible = false; mueveEstrellas(0, 0);
E1.add(per); E1.environmentIntensity = .75;
const cal = new THREE.DirectionalLight('#ffe2cc', 2.6); cal.position.set(3, 5, 9); E1.add(cal);
const discoSuave = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); return new THREE.CanvasTexture(c); })();
const halo = (r, x, y, z, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: discoSuave, color: new THREE.Color('#2f6bff'), transparent: true, opacity: a, depthWrite: false })); m.position.set(x, y, z); E1.add(m); };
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

// ---------- cierre de 5 s: "¿Te picó la curiosidad? Suscríbete a Curiosópatas." ----------
const VOZ0 = .5, ENTRADA = 14, VP = (await (await fetch('audio/palabras.json')).json()).flatMap(f => f.palabras.map((w, i) => ({ w: w.toUpperCase().replace('.', ''), ini: f.tiempos[i][0] + VOZ0, fin: f.tiempos[i][1] + VOZ0 })));
const T2 = VP[4].ini; // empieza «Suscríbete»
planeta.visible = false; cam.fov = 34; cam.aspect = W / H; cam.updateProjectionMatrix();
posa(LUPA, [0, 0], 1, 0); per.rotation.y = -Math.PI / 2 + .1; per.updateMatrixWorld(true);
const CB0 = M.cabeza.getWorldPosition(V3(0, 0, 0)); halo(1.7, CB0.x, CB0.y + .05, CB0.z - 1.6, .7);
const ojos = [], antena = M.cabeza.children.find(o => o.isGroup && Math.abs(o.position.y - .42) < 1e-6);
M.cabeza.traverse(o => { if (o.isGroup && o.children.length === 2 && o.children.every(c => c.isMesh && c.scale.x < .16)) ojos.push(o); });
const rebote = (t, a, k = 9, w = 20) => t < a ? 0 : Math.exp(-(t - a) * k) * Math.sin((t - a) * w), muelle = (t, a) => t < a ? 0 : 1 - Math.exp(-(t - a) * 8) * Math.cos((t - a) * 15);
const parpadeo = t => 1 - .92 * Math.max(0, ...[1.55, 3.05, 4.3].map(a => 1 - Math.abs(t - a) / .075));
function titulo(id, ws, y, max, t, k) { // cada palabra aparece cuando se dice; la que suena va en naranja
  let s = 150; ctx.font = F(s); const L = ws.map(p => p.w).join(' '); s = Math.min(s, s * max / ctx.measureText(L).width); ctx.font = F(s); const esp = ctx.measureText(' ').width, tot = ctx.measureText(L).width; let x = 500 - tot / 2;
  ws.forEach((p, i) => { const w = ctx.measureText(p.w).width; texto(id + i, p.w, x, y, s, t >= p.ini && t < p.fin + .06 ? '#FF8A3D' : BLA, out((t - p.ini + .08) / .2) * k); ctx.font = F(s); x += w + esp; }); }
function flecha(t) { const k = muelle(t, T2 + .25); if (k <= 0) return; const y = 1410 + 20 * Math.sin((t - T2) * 7.5); ctx.save(); ctx.translate(690, y); ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(4,9,22,.8)'; ctx.shadowBlur = 26;
  const tr = () => { ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, 62); ctx.moveTo(-56, 8); ctx.lineTo(0, 64); ctx.lineTo(56, 8); ctx.stroke(); }; ctx.strokeStyle = BG; ctx.lineWidth = 58; tr(); ctx.shadowBlur = 0; ctx.strokeStyle = BLA; ctx.lineWidth = 32; tr(); ctx.restore(); LAYOUT.push({ id: 'flecha', x: 605, y: y - 88, w: 170, h: 182 }); }
function draw(f) {
  const t = f / FPS; LAYOUT = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
  const pide = io(pr(t, T2 - .1, .35)), sale = muelle(t, .1), res = Math.sin(t * 2.6);
  const P = LUPA.map((p, i) => i > 3 ? [p[0], p[1] - 3 * res] : p); // respira
  posa(P, [.16 * Math.sin(t * 1.7) * (1 - pide), .07 * res * (1 - pide) - .13 * pide - .12 * rebote(t, T2 + .3)], 1, 0);
  per.position.y = -.75 * (1 - sale) + .1 * Math.max(0, rebote(t, T2, 5, 11)); per.rotation.z = .035 * Math.sin(t * 2.1);
  ojos.forEach(o => o.scale.y = parpadeo(t)); antena.rotation.z = .16 * Math.sin(t * 5) + .5 * rebote(t, .3, 4, 14) + .5 * rebote(t, T2, 4, 14);
  mueveEstrellas(.12 * t, .3 * t);
  const z = 3.75 - .22 * io(pr(t, 0, 5)), sac = .012 * rebote(t, T2, 9, 48);
  cam.position.set(CB0.x + .1 * Math.sin(t * .9), CB0.y + .29 + sac, CB0.z + z); cam.lookAt(CB0.x, CB0.y + .24 + sac, CB0.z); cam.updateMatrixWorld(); E1.updateMatrixWorld(true);
  pinta(E1, 0, [0, 1], f);
  const r = f >= ENTRADA ? 1e4 : 60 + 1700 * inn((f + 1) / ENTRADA) + 160 * out(f / 5), C = [500, 1000]; // la lupa se abre sobre el video anterior
  ctx.save(); if (r < 5000) { ctx.beginPath(); ctx.arc(...C, r, 0, TAU); ctx.clip(); } ctx.drawImage(renderer.domElement, 0, 0, W, H);
  const v1 = 1 - inn(pr(t, T2 - .26, .16)); if (v1 > 0) { titulo('a', VP.slice(0, 3), 400, 640, t, v1); titulo('b', VP.slice(3, 4), 535, 830, t, v1); }
  if (t > T2 - .1) { titulo('c', VP.slice(4, 5), 415, 830, t, 1); titulo('d', VP.slice(5), 535, 800, t, 1); } flecha(t); ctx.restore();
  if (r < 5000) { ctx.strokeStyle = BLA; ctx.lineWidth = 34; ctx.beginPath(); ctx.arc(...C, r, 0, TAU); ctx.stroke(); }
  window.LAYOUT = LAYOUT;
}
Object.assign(window, { draw, FRAMES, FPS, ENTRADA, cv, T2, listo: true });
if (!new URLSearchParams(location.search).has('render')) { const s = performance.now(); (function l() { draw(Math.floor((performance.now() - s) / 1000 * FPS) % FRAMES); requestAnimationFrame(l); })(); }
