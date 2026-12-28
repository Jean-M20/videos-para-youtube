// ¿Cómo lee música una aguja? Todo se calcula desde el tiempo: draw(f) no guarda estado.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, Effect, EffectAttribute, BlendFunction } from 'postprocessing';

const W = 1080, H = 1920, FPS = 30, FRAMES = 1800, DUR = 60, TAU = Math.PI * 2, NAR = '#FF8A3D', BLA = '#FFFFFF';
const ff = new FontFace('SG', 'url(/herramientas/fuentes/SpaceGrotesk.ttf)', { weight: '300 700' }); document.fonts.add(await ff.load());
const PALABRAS = await (await fetch('audio/palabras.json')).json(), MUS = await (await fetch('audio/musica.json')).json();
const w = (f, i) => PALABRAS[f].tiempos[i][0];
const T = { abre: 5.2, cierra: 10.1, brazo: 11.3, baja: 13.5, toca: 14.95, dentro: 19.05, pelo: 21.7, vuelo: 23.5, punta: 28.0, cap: 34.75, amp: 40.85, sube: w(14, 2), parl: 45.6, r1: 50.42, r2: w(16, 3) - .12, r3: w(16, 7) - .2, r4: w(16, 9) - .05, fin: 55.0 };
const CORTES = [[T.dentro, 2], [T.cap, 1], [T.amp, 0], [T.r1, 0], [T.r2, 0], [T.r3, 1], [T.r4, 0], [T.fin, 0]];

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, pr = (t, a, d) => clamp((t - a) / d);
const io = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); }, out = t => 1 - Math.pow(1 - clamp(t), 3), inn = t => Math.pow(clamp(t), 3);
const h2 = (a, b) => { let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), enF = (a, t) => { const x = clamp(t * FPS, 0, FRAMES - 1.001), i = Math.floor(x); return lerp(a[i], a[i + 1], x - i); };
const ns2 = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (a, b) => h2(a + s * 57, b + s * 131); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
const RUIDO = `float hh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

// ---------- motor de imagen ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NoToneMapping;
const cam = new THREE.PerspectiveCamera(40, W / H, .05, 90);
const mat = (color, roughness = .5, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const pon = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
const cil = (r, h, n = 48, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n), caja = (a, b, c) => new THREE.BoxGeometry(a, b, c);
// reflejos de una sala: ventana clara, lámpara cálida, paredes crema
const envS = new THREE.Scene(); envS.background = new THREE.Color('#6b6660');
const panel = (c, k, x, y, z, a, b) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envS.add(m); };
panel('#eef3ff', 6, -8, 5, 4, 4, 6); panel('#ffffff', 3, 5, 9, 3, 6, 3); panel('#ffdcb0', 4, -2, 3, -8, 2, 2); panel('#4a4038', 1, 0, -9, 0, 14, 14); panel('#fff8ee', 2.6, 8, 2, 3, 1.2, 7);
const ENV = new THREE.PMREMGenerator(renderer).fromScene(envS, .02).texture;

// ---------- texturas propias ----------
function lienzo(a, b, f, rep) { const c = document.createElement('canvas'); c.width = a; c.height = b; f(c.getContext('2d'), a, b); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; if (rep) { x.wrapS = x.wrapT = THREE.MirroredRepeatWrapping; x.repeat.set(...rep); } return x; }
const madera = (osc, cla, s, rep, vetas = 9) => lienzo(768, 512, (x, a, b) => { const im = x.createImageData(a, b), A = new THREE.Color(osc), B = new THREE.Color(cla), c1 = [A, B].map(q => { const k = q.getHex(); return [k >> 16, k >> 8 & 255, k & 255]; });
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const u = i / a, v = j / b, on = ns2(u * 2.2, v * 3, s) * 1.4 + ns2(u * 5, v * 9, s + 1) * .3, an = .5 + .5 * Math.sin((v * vetas + on * 3) * TAU), poro = ns2(u * 26, v * 210, s + 2), k = clamp(.14 + .5 * an * (.6 + .4 * ns2(u * 9, v * 60, s + 3)) + .4 * ns2(u * 4, v * 40, s + 4) - (poro > .72 ? .3 * (poro - .72) / .28 : 0)); for (let q = 0; q < 3; q++) im.data[(j * a + i) * 4 + q] = lerp(c1[0][q], c1[1][q], k); im.data[(j * a + i) * 4 + 3] = 255; } x.putImageData(im, 0, 0); }, rep);
const NOGALt = madera('#2c1608', '#8a5229', 1, [1, 1]), ROBLEt = madera('#a98056', '#d9bc93', 5, [7, 2], 6);
const nogal = mat('#ffffff', .38, 0, { map: NOGALt }), roble = mat('#ffffff', .62, 0, { map: ROBLEt });
const alu = mat('#dfe2e5', .3, .85), aluMate = mat('#d2d5d8', .48, .6), cromo = mat('#e6e8ea', .1, 1), goma = mat('#121212', .85), negro = mat('#17171a', .45), laton = mat('#c79a3e', .25, 1), cobre = mat('#c8703c', .28, 1), motorM = mat('#9a9ea3', .4, .5);
const sombra = o => { o.traverse(m => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// ================= ESCENA 1: la sala =================
const E1 = new THREE.Scene(); E1.environment = ENV; E1.environmentIntensity = .8; E1.background = new THREE.Color('#2a1d12');
const sol = new THREE.DirectionalLight('#fff7ec', 2.6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); sol.shadow.radius = 5; sol.shadow.bias = -.0004; sol.shadow.normalBias = .02; E1.add(sol, sol.target);
const lampL = new THREE.PointLight('#ffd9b0', 7.5, 14, 1.7); lampL.position.set(-1.75, 2.7, -2.9); E1.add(lampL);
{ const mesa = pon(E1, caja(46, 6, 8.2), roble, 2, -3, -.5); mesa.receiveShadow = true;
  const pared = pon(E1, new THREE.PlaneGeometry(60, 22), mat('#d5cbb9', .95, 0, { map: lienzo(512, 512, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(110,95,75,${.05 * h2(i, 1)})`; const r = 2 + 9 * h2(i, 2); x.fillRect(h2(i, 3) * 512, h2(i, 4) * 512, r, r); } }, [24, 9]) }), 2, 8, -4.5); pared.receiveShadow = true;
  // lámpara
  const l = new THREE.Group(); l.position.set(-1.75, 0, -3.3); l.scale.setScalar(.82); E1.add(l); pon(l, new THREE.LatheGeometry(new THREE.SplineCurve([[.5, 0], [.5, .06], [.24, .2], [.36, .6], [.44, 1.05], [.3, 1.5], [.1, 1.8], [.05, 2.1], [.05, 2.5]].map(q => new THREE.Vector2(...q))).getPoints(60), 56), mat('#3f6f73', .25)); 
  const p = pon(l, new THREE.CylinderGeometry(.72, 1.12, 1.35, 56, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 1.12, .8), side: 2 }), 0, 3.15, 0); for (const [y, r] of [[2.48, 1.12], [3.82, .72]]) { const o = pon(l, new THREE.TorusGeometry(r, .02, 8, 56), laton, 0, y, 0); o.rotation.x = Math.PI / 2; }
  // planta
  const m = new THREE.Group(); m.position.set(3.35, 0, -3.1); E1.add(m); pon(m, cil(.55, .95, 40, .4), mat('#b5583a', .85), 0, .48, 0); pon(m, cil(.5, .04, 32), mat('#3a2718', 1), 0, .93, 0);
  const hg = new THREE.PlaneGeometry(.42, 2, 4, 14), q = hg.attributes.position; for (let i = 0; i < q.count; i++) { const y = (q.getY(i) + 1) / 2, x = q.getX(i) * Math.pow(Math.sin(Math.PI * Math.min(.999, .06 + y * .94)), .7); q.setXYZ(i, x, y * 2.1 - .5 * y * y * y, y * y * .95 - Math.abs(x) * .5); } hg.computeVertexNormals();
  for (let i = 0; i < 17; i++) { const o = pon(m, hg, mat(['#3d7a35', '#2f6630', '#568f3c'][i % 3], .5, 0, { side: 2 }), 0, .9, 0); o.rotation.y = i * 2.4; o.scale.setScalar(.7 + .55 * h2(i, 5)); o.rotation.order = 'YXZ'; o.rotation.x = .1 + .35 * h2(i, 6); }
  // discos guardados junto a la planta
  for (let i = 0; i < 26; i++) pon(E1, caja(.09, 2.9 + .06 * h2(i, 8), 2.6), mat(['#a33b2a', '#e2d6bc', '#2f4d6b', '#c99a3a', '#3a3a3a', '#6d7f52'][Math.floor(h2(i, 9) * 6)], .8), -6.4 + i * .1, 1.45, -3);  sombra(m); }

// disco: surcos de verdad según la distancia, con el brillo en abanico del vinilo
const uS = { sol: { value: V3(0, 1, 0) }, lam: { value: V3(0, 1, 0) } };
const vinilo = mat('#08080a', .34, 0, { envMapIntensity: .6 }); vinilo.onBeforeCompile = s => { Object.assign(s.uniforms, uS);
  s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vO, vX, vZ; void main() { vO = position; vX = normalMatrix * vec3(1.,0.,0.); vZ = normalMatrix * vec3(0.,0.,1.);');
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vO, vX, vZ; uniform vec3 sol, lam; float estr = 0.; void main() {')
    .replace('#include <normal_fragment_maps>', `float r = length(vO.xz); vec2 d = vO.xz / max(r, .001); float zona = smoothstep(.6,.61,r) * (1.-smoothstep(1.46,1.465,r)); float hueco = 0.; for (int i = 0; i < 4; i++) hueco = max(hueco, 1.-smoothstep(.004,.008, abs(r - (.78 + float(i)*.17))));
      float fr = fwidth(r), sl = 0., f = 30.; for (int i = 0; i < 4; i++) { sl += sin(r*f*6.2832) * (1.-smoothstep(.07,.26,fr*f)) * (i == 3 ? 1.1 : .11); f *= 3.1; } zona *= 1.-hueco*.85;
      vec3 rad = normalize(vX*d.x + vZ*d.y), tg = normalize(cross(normal, rad)); vec3 nb = normal; normal = normalize(normal + rad*sl*zona*.55);
      vec3 vv = normalize(vViewPosition), ha = normalize(vv + normalize((viewMatrix*vec4(sol,0.)).xyz)), hb = normalize(vv + normalize((viewMatrix*vec4(lam,0.)).xyz)); float ta = dot(tg,ha), tb = dot(tg,hb);
      float gr = .75 + .25*sin(r*260.)*(1.-smoothstep(.07,.3,fr*42.)) ; estr = zona * gr;
      vec3 brillo = (vec3(1.,.97,.92)*.3*pow(max(1.-ta*ta,0.), 380.)*max(dot(nb,ha),0.) + vec3(1.,.82,.62)*.16*pow(max(1.-tb*tb,0.), 420.)*max(dot(nb,hb),0.)) * estr;`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += brillo;'); };
const YR = 1.06, giraA = new THREE.Group(), toca = new THREE.Group(); E1.add(toca);
{ const b = new THREE.Group(); toca.add(b); for (const x of [-1.9, 1.9]) for (const z of [-1.45, 1.45]) pon(b, cil(.2, .18, 32), goma, x, .09, z);
  pon(b, caja(4.6, .06, 3.7), mat('#b08d5f', .8), 0, .21, 0); pon(b, caja(4.6, .5, .14), nogal, 0, .43, 1.78); pon(b, caja(4.6, .5, .14), nogal, 0, .43, -1.78); pon(b, caja(.14, .5, 3.42), nogal, -2.23, .43, 0); pon(b, caja(.14, .5, 3.42), nogal, 2.23, .43, 0); pon(b, caja(1.14, .08, 3.42), nogal, 1.59, .64, 0);
  // motor, polea, correa y plato interior
  const cj = pon(b, cil(.1, .5, 24), laton, 0, .45, 0); pon(b, cil(.42, .34, 48), motorM, -1.45, .41, -.75); pon(b, cil(.43, .04, 48), negro, -1.45, .3, -.75); for (let i = 0; i < 3; i++) pon(b, cil(.035, .03, 12), cromo, -1.45 + .32 * Math.cos(i * TAU / 3), .59, -.75 + .32 * Math.sin(i * TAU / 3)); }
const tapa = pon(toca, caja(3.18, .08, 3.42), nogal, -.57, .64, 0);
const polea = new THREE.Group(); polea.position.set(-1.45, .76, -.75); toca.add(polea); pon(polea, cil(.13, .16, 32), laton); pon(polea, cil(.155, .02, 32), laton, 0, .08, 0); pon(polea, cil(.155, .02, 32), laton, 0, -.08, 0); pon(polea, caja(.05, .03, .1), negro, .07, .085, 0);
const sub = new THREE.Group(); sub.position.y = .76; toca.add(sub); { const s = new THREE.Shape(); s.absarc(0, 0, 1, 0, TAU); for (let i = 0; i < 6; i++) { const h = new THREE.Path(); h.absarc(.62 * Math.cos(i * TAU / 6), .62 * Math.sin(i * TAU / 6), .2, 0, TAU, true); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 72 }); const o = pon(sub, g, aluMate, 0, .05, 0); o.rotation.x = Math.PI / 2; pon(sub, cil(.16, .2, 32), laton); }
// correa: recorrido tangente entre polea y plato interior
const Pp = [-1.45, -.75], Dp = Math.hypot(...Pp), aP = Math.atan2(Pp[1], Pp[0]), dA = Math.acos((1.005 - .135) / Dp);
class Correa extends THREE.Curve { getPoint(u, v = V3(0, 0, 0)) { const a0 = aP + dA, l1 = 1.005 * (TAU - 2 * dA), l3 = .135 * 2 * dA, l2 = Math.sqrt(Dp * Dp - .87 * .87), L = l1 + l3 + 2 * l2; let s = (u % 1) * L; const c = (o, r, a) => v.set(o[0] + r * Math.cos(a), 0, o[1] + r * Math.sin(a)), re = (a, k, ini) => { const p = [1.005 * Math.cos(a), 1.005 * Math.sin(a)], q = [Pp[0] + .135 * Math.cos(a), Pp[1] + .135 * Math.sin(a)]; const e = ini ? k : 1 - k; return v.set(lerp(p[0], q[0], e), 0, lerp(p[1], q[1], e)); };
  if (s < l1) return c([0, 0], 1.005, a0 + s / 1.005); s -= l1; if (s < l2) return re(aP - dA, s / l2, true); s -= l2; if (s < l3) return c(Pp, .135, aP - dA + s / .135); return re(aP + dA, (s - l3) / l2, false); } }
const curvaC = new Correa(), correa = pon(toca, new THREE.TubeGeometry(curvaC, 260, .03, 8, true), goma, 0, .76, 0); correa.scale.y = 1.5;
const marcas = new THREE.InstancedMesh(caja(.05, .06, .012), mat('#8d8d8d', .8), 24); marcas.position.y = .76; toca.add(marcas); marcas.frustumCulled = false;
giraA.position.y = 0; toca.add(giraA); { pon(giraA, cil(1.52, .17, 120), alu, 0, .915, 0); const o = pon(giraA, new THREE.TorusGeometry(1.52, .018, 8, 120), cromo, 0, .99, 0); o.rotation.x = Math.PI / 2; pon(giraA, cil(1.47, .03, 96), goma, 0, 1.015, 0);
  const bd = pon(giraA, cil(1.5, .03, 160), mat('#0b0b0c', .25), 0, YR - .0165, 0); const g = new THREE.CircleGeometry(1.5, 160); g.rotateX(-Math.PI / 2); pon(giraA, g, vinilo, 0, YR, 0);
  const et = lienzo(768, 768, x => { x.fillStyle = '#efe3c6'; x.fillRect(0, 0, 768, 768); x.translate(384, 384); x.strokeStyle = '#8a3b22'; x.lineWidth = 9; for (const r of [366, 352]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); x.lineWidth = 3; } x.fillStyle = '#8a3b22'; x.beginPath(); x.arc(0, 0, 340, Math.PI * 1.12, Math.PI * 1.88); x.closePath(); x.fill(); x.fillStyle = '#efe3c6'; x.textAlign = 'center'; x.font = '700 66px SG, sans-serif'; x.fillText('LADO A', 0, -190); x.fillStyle = '#3b2314'; x.font = '700 44px SG, sans-serif'; x.fillText('33⅓', -215, 20); x.fillText('ESTÉREO', 205, 20); x.font = '700 40px SG, sans-serif'; x.fillText('Melodía original', 0, 150); for (let i = 0; i < 4; i++) x.fillRect(-150 + i * 8, 190 + i * 32, 300 - i * 16, 7); });
  const e = new THREE.CircleGeometry(.5, 72); e.rotateX(-Math.PI / 2); pon(giraA, e, mat('#fff', .75, 0, { map: et }), 0, YR + .003, 0); }
const eje = pon(toca, cil(.036, .16, 20), cromo, 0, YR + .06, 0); 
// brazo
const PV = [1.78, -1.2], LB = 2.3, brazoY = new THREE.Group(), brazo = new THREE.Group(); toca.add(brazoY); brazoY.position.set(PV[0], YR + .2, PV[1]); brazoY.add(brazo);
{ const b = new THREE.Group(); b.position.set(PV[0], 0, PV[1]); toca.add(b); pon(b, cil(.34, .07, 48), aluMate, 0, .715, 0); pon(b, cil(.15, .42, 36), cromo, 0, .93, 0); for (const z of [-.17, .17]) pon(brazoY, caja(.12, .3, .035), cromo, 0, 0, z);
  const t = pon(brazo, cil(.036, LB - .3 + .5, 24), cromo, (LB - .3 - .5) / 2, 0, 0); t.rotation.z = Math.PI / 2; pon(brazo, new THREE.SphereGeometry(.1, 28, 20), cromo); const c = pon(brazo, cil(.17, .3, 40), negro, -.46, 0, 0); c.rotation.z = Math.PI / 2; const c2 = pon(brazo, cil(.172, .05, 40), alu, -.33, 0, 0); c2.rotation.z = Math.PI / 2;
  const cu = pon(brazo, cil(.05, .12, 24), aluMate, LB - .36, 0, 0); cu.rotation.z = Math.PI / 2; pon(brazo, caja(.5, .028, .2), aluMate, LB - .08, -.02, 0); const de = pon(brazo, cil(.012, .2, 10), cromo, LB + .08, 0, .17); de.rotation.x = 1.2;
  pon(brazo, caja(.27, .1, .17), negro, LB - .06, -.085, 0); pon(brazo, caja(.13, .035, .12), mat('#7b1f1a', .4), LB + .0, -.148, 0); const v = pon(brazo, cil(.007, .13, 8), alu, LB - .035, -.17, 0); v.rotation.z = 1.25; pon(brazo, new THREE.ConeGeometry(.012, .035, 12), mat('#e8f1ff', .05, 0, { emissive: '#8899aa', emissiveIntensity: .5 }), LB + .02, -.184, 0).rotation.x = Math.PI;
  const an = -(Math.atan2(-PV[1], -PV[0]) - .9), ap = new THREE.Group(); ap.position.set(PV[0] + 1.3 * Math.cos(an), 0, PV[1] - 1.3 * Math.sin(an)); toca.add(ap); pon(ap, cil(.04, .5, 20), cromo, 0, .92, 0); pon(ap, caja(.1, .05, .16), negro, 0, 1.19, 0);
  const pe = pon(toca, cil(.16, .07, 36), alu, 1.75, .715, 1.45); pon(toca, caja(.02, .02, .12), negro, 1.75, .757, 1.4); }
const angB = r => { const P = Math.hypot(...PV); return Math.atan2(-PV[1], -PV[0]) - Math.acos((P * P + LB * LB - r * r) / (2 * P * LB)); }, REST = Math.atan2(-PV[1], -PV[0]) - .9;
sombra(toca); marcas.castShadow = false;

// amplificador
const amp = new THREE.Group(); amp.position.set(6.1, 0, -.4); E1.add(amp); const agujas = [];
{ pon(amp, caja(3.2, 1.25, 2.4), mat('#1c1c1e', .5, .4), 0, .8, -.05); for (const x of [-1.68, 1.68]) pon(amp, caja(.16, 1.38, 2.6), nogal, x, .8, 0); pon(amp, caja(3.2, 1.3, .08), aluMate, 0, .8, 1.2); for (const x of [-1.3, 1.3]) pon(amp, cil(.14, .14, 24), goma, x, .07, .8);
  for (const x of [-.95, .05]) { pon(amp, caja(.92, .56, .03), negro, x, 1.04, 1.245); const f = pon(amp, new THREE.PlaneGeometry(.84, .48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.05, .9), map: lienzo(420, 240, c => { c.fillStyle = '#ffe3a6'; c.fillRect(0, 0, 420, 240); c.strokeStyle = '#2b1a10'; c.lineWidth = 4; c.beginPath(); c.arc(210, 270, 190, -2.35, -.79); c.stroke(); c.strokeStyle = '#b3261a'; c.lineWidth = 9; c.beginPath(); c.arc(210, 270, 190, -1.12, -.79); c.stroke(); c.strokeStyle = '#2b1a10'; c.lineWidth = 3; for (let i = 0; i < 11; i++) { const a = -2.35 + i * .156; c.beginPath(); c.moveTo(210 + 190 * Math.cos(a), 270 + 190 * Math.sin(a)); c.lineTo(210 + 208 * Math.cos(a), 270 + 208 * Math.sin(a)); c.stroke(); } c.fillStyle = '#2b1a10'; c.font = '700 34px SG, sans-serif'; c.textAlign = 'center'; c.fillText('VU', 210, 175); }) }), x, 1.04, 1.262);
    const a = new THREE.Group(); a.position.set(x, .83, 1.27); amp.add(a); pon(a, caja(.012, .36, .006), new THREE.MeshBasicMaterial({ color: '#1a0f08' }), 0, .2, 0); agujas.push(a); }
  for (let i = 0; i < 4; i++) { const o = pon(amp, cil(.1, .16, 32), alu, -1.25 + i * .42, .45, 1.3); o.rotation.x = Math.PI / 2; } }
const perilla = new THREE.Group(); perilla.position.set(1.05, .85, 1.3); amp.add(perilla); { const o = pon(perilla, cil(.33, .22, 64), alu); o.rotation.x = Math.PI / 2; const p = pon(perilla, cil(.35, .04, 64), cromo, 0, 0, -.08); p.rotation.x = Math.PI / 2; pon(perilla, caja(.03, .15, .02), negro, 0, .22, .11); }
sombra(amp);
// cables
const cabA = new THREE.CatmullRomCurve3([V3(2.2, .45, -.6), V3(2.6, .3, -.3), V3(3.1, .07, 0), V3(3.7, .07, .1), V3(4.15, .3, -.2), V3(4.5, .55, -.5)]), cabB = new THREE.CatmullRomCurve3([V3(7.7, .55, -.5), V3(8.1, .3, -.2), V3(8.6, .07, .1), V3(9.1, .07, 0), V3(9.5, .3, -.2), V3(9.9, .5, -.5)]);
for (const c of [cabA, cabB]) { const m = pon(E1, new THREE.TubeGeometry(c, 60, .045, 12), goma); m.castShadow = true; }
class Senal { constructor(E, n, r) { this.n = n; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, .95, .12) }), n); this.m.frustumCulled = false; E.add(this.m); this.M = new THREE.Matrix4(); this.v = V3(0, 0, 0); }
  pinta(f, a, b) { this.m.visible = b > a; if (!this.m.visible) return; for (let i = 0; i < this.n; i++) { const u = lerp(a, b, i / (this.n - 1)); this.m.setMatrixAt(i, this.M.makeTranslation(...f(u, this.v))); } this.m.instanceMatrix.needsUpdate = true; } }
const sA = new Senal(E1, 420, .022), sB = new Senal(E1, 900, .038);
const NO = MUS.onda.length, OND = MUS.onda.map((v, i) => lerp(v, MUS.onda[0], io((i / NO - .82) / .18))), onda = s => { const x = ((s % 1) + 1) % 1 * NO, i = Math.floor(x); return lerp(OND[i], OND[(i + 1) % NO], x - i); };

// parlante
const par = new THREE.Group(); par.position.set(11.2, 0, -.5); E1.add(par); const CONO = V3(11.2, 1.65, .85);
{ pon(par, caja(2.7, .1, 2.3), nogal, 0, .1, 0); pon(par, caja(2.7, .1, 2.3), nogal, 0, 4.65, 0); for (const x of [-1.3, 1.3]) pon(par, caja(.1, 4.5, 2.3), nogal, x, 2.37, 0); { const f = new THREE.Shape([[-1.25, .15], [1.25, .15], [1.25, 4.6], [-1.25, 4.6]].map(q => new THREE.Vector2(...q))); for (const [y, R] of [[1.65, 1.03], [3.65, .4]]) { const h = new THREE.Path(); h.absarc(0, y, R, 0, TAU, true); f.holes.push(h); } pon(par, new THREE.ExtrudeGeometry(f, { depth: .1, bevelEnabled: false, curveSegments: 64 }), mat('#2a2a2c', .8), 0, 0, .97); pon(par, caja(2.5, 4.45, .05), negro, 0, 2.37, .2); } 
  for (const [y, r] of [[1.65, 1.1], [3.65, .42]]) { const o = pon(par, new THREE.TorusGeometry(r, .055, 16, 80), aluMate, 0, y, 1.09); for (let i = 0; i < 6; i++) { const q = pon(par, cil(.035, .03, 12), cromo, r * Math.cos(i * TAU / 6 + .3), y + r * Math.sin(i * TAU / 6 + .3), 1.15); q.rotation.x = Math.PI / 2; } } const d = pon(par, new THREE.SphereGeometry(.24, 36, 20, 0, TAU, 0, Math.PI / 2), mat('#c9c6bd', .35, .3), 0, 3.65, 1.06); d.rotation.x = Math.PI / 2; d.scale.y = .7; const e = pon(par, new THREE.CylinderGeometry(.4, .26, .05, 48), negro, 0, 3.65, 1.08); e.rotation.x = Math.PI / 2; }
const papel = mat('#5c5a57', .95), cono = new THREE.Group(); cono.position.set(0, 1.65, 1.06); par.add(cono); { const g = new THREE.LatheGeometry([...Array(40).keys()].map(i => { const u = i / 39; return new THREE.Vector2(lerp(.26, .86, u), -.42 * Math.pow(1 - u, 1.25) + .008 * Math.sin(u * 60)); }), 80); g.rotateX(Math.PI / 2); papel.side = 2; pon(cono, g, papel); const c = pon(cono, new THREE.SphereGeometry(.31, 40, 20, 0, TAU, 0, Math.PI / 2.4), mat('#77746f', .55), 0, 0, -.5); c.rotation.x = Math.PI / 2; }
const borde = pon(par, new THREE.TorusGeometry(.95, .1, 18, 90), mat('#161616', .5), 0, 1.65, 1.07); sombra(par);
// aire: puntos que se juntan y se separan, y frentes de onda
const NA = 420, aire = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, depthWrite: false }), NA); aire.frustumCulled = false; E1.add(aire);
const aros = [...Array(4).keys()].map(() => { const o = pon(E1, new THREE.TorusGeometry(1, .012, 8, 90), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })); o.frustumCulled = false; return o; });

const MM = new THREE.Matrix4(), QI = new THREE.Quaternion(), Y = V3(0, 1, 0);
const VEL = 33.3333 / 60 * TAU, giro = t => t < 50 ? VEL * t : VEL * (t - DUR);  // el final empalma con el inicio
function escena1(t) {
  const a = -giro(t), k = io(pr(t, T.abre, 1.3)) * (1 - io(pr(t, T.cierra, 1.1)));
  giraA.rotation.y = a; giraA.position.y = 1.75 * k; eje.position.y = YR + .06 + 1.75 * k; sub.rotation.y = a; polea.rotation.y = a * 1.005 / .135; tapa.position.set(-.57 - 4.6 * k, .64 + .5 * Math.sin(Math.PI * Math.min(1, k * 1.2)) * (k < .84 ? 1 : 0) , 0);
  marcas.visible = k > .02; if (marcas.visible) { const L = curvaC.getLength(), v = V3(0, 0, 0), q = V3(0, 0, 0); for (let i = 0; i < 24; i++) { const u = (((i / 24 + giro(t) * 1.005 / L) % 1) + 1) % 1; curvaC.getPoint(u, v); curvaC.getPoint((u + .002) % 1, q); QI.setFromAxisAngle(Y, -Math.atan2(q.z - v.z, q.x - v.x)); q.sub(v).normalize(); v.x += q.z * .03; v.z -= q.x * .03; marcas.setMatrixAt(i, MM.compose(v, QI, V3(1, 1, 1))); } marcas.instanceMatrix.needsUpdate = true; }
  const en = t > 17.7 ? 1 : 0, m1 = io(pr(t, T.brazo + .45, 1.75)), alza = en ? 0 : .062 * io(pr(t, T.brazo, .5)) * (1 - io(pr(t, T.baja, T.toca - T.baja))), th = lerp(REST, angB(1.4), en ? 1 : m1); brazoY.rotation.y = -th; brazo.rotation.z = alza + (t < T.brazo ? .012 : 0) + (t > T.toca ? .0012 * Math.sin(t * 60) + .005 * Math.exp(-(t - T.toca) * 9) * Math.sin((t - T.toca) * 45) : 0);
  // señal y amplificador
  const s1 = t > 40 && t < 46.5, ga = io(pr(t, T.sube, .75)); perilla.rotation.z = 2.2 - 3.2 * ga; const niv = enF(MUS.nivel, t); agujas.forEach((q, i) => q.rotation.z = .72 - 1.35 * clamp((.12 + .95 * niv * (i ? .94 : 1)) * (t > 40 ? .15 + .85 * ga : .1)));
  const flota = (c, am, fr, vel, alto, largo) => (u, v) => { c.getPoint(u, v); const e = Math.pow(Math.sin(Math.PI * clamp(u)), .6); return [v.x, v.y + alto * e + am * e * onda(u * fr - t * vel), v.z + .12]; };
  sA.pinta(flota(cabA, .1, .035, .028, .32), 0, s1 ? out(pr(t, 40.9, .9)) : 0); sB.pinta(flota(cabB, .72, .035, .028, 1.15), 0, t > 43 && t < 50.8 ? out(pr(t, T.sube + .1, .6)) : 0);
  // parlante
  const g = enF(MUS.golpe, t), act = t > 44 && t < 56 ? 1 : 0, z = act * (.2 * g * Math.cos(t * 34) + .05 * niv * Math.sin(t * 52)); cono.position.z = 1.06 + z; borde.position.z = 1.07 + z * .5;
  const ve = act * Math.max(io(pr(t, 46.4, 1)) * (t < T.r1 ? 1 : 0), t > T.r4 && t < T.fin ? 1 : 0); aire.visible = ve > .01; aros.forEach((o, i) => { const u = ((t * .62 + i / 4) % 1); o.visible = ve > .01; if (!o.visible) return; const r = .85 + 1.5 * u; o.position.set(CONO.x, CONO.y, CONO.z + .15 + 5.2 * u); o.scale.set(r, r, 1 + 2 * (1 - u)); o.material.opacity = ve * .4 * Math.sin(Math.PI * Math.pow(u, .6)); });
  if (aire.visible) { for (let i = 0; i < NA; i++) { const d = h2(i, 1) * 5.4, an = h2(i, 2) * TAU, r = Math.sqrt(h2(i, 3)) * (.9 + .32 * d), f = (d / 5.2 - t * .62) * 4 * TAU, dd = d + .11 * Math.sin(f), s = (.008 + .008 * h2(i, 4)) * ve * (1 + .7 * Math.max(0, -Math.cos(f))) * clamp(d * 3) * clamp((5.4 - d) * 1.2); aire.setMatrixAt(i, MM.makeScale(s, s, s).setPosition(CONO.x + Math.cos(an) * r, CONO.y + Math.sin(an) * r, CONO.z + .15 + dd)); } aire.instanceMatrix.needsUpdate = true; }
}

// ================= ESCENA 2: dentro del surco =================
const E2 = new THREE.Scene(); E2.environment = ENV; E2.environmentIntensity = .8; E2.background = new THREE.Color('#0d0a08'); E2.fog = new THREE.Fog('#0d0a08', 14, 60);
const PASO = 3.2, LARGO = 130, centro = (z, n = 0) => .6 * onda(-z / LARGO * .55 + n * .37) * (1 + .15 * Math.sin(n * 9)), semi = (z, n = 0) => 1 + .16 * onda(-z / LARGO * .7 + .5 + n * .21);
const surcos = (() => { const Z0 = 26, Z1 = -136, NZ = 1250, pf = [-9, -.14, -.05, .03, .1, .5, .86, .95, 1, 1.05, 1.14, 1.5, 1.9, 1.97, 2.05, 2.14, 9], G = 7, C = pf.length, pos = new Float32Array((NZ + 1) * G * C * 3), col = new Float32Array(pos.length), ix = []; let q = 0;
  for (let j = 0; j <= NZ; j++) { const z = lerp(Z0, Z1, j / NZ); for (let g = 0; g < G; g++) { const n = g - 3, c = centro(z, n), h = semi(z, n); for (let i = 0; i < C; i++) { const u = pf[i]; let x, y; if (i === 0) { x = -PASO / 2; y = 0; } else if (i === C - 1) { x = PASO / 2; y = 0; } else { const e = Math.abs(u - 1); x = c + (u - 1) * h; y = -h * (e < .15 ? 1 - .075 - e * e * 3.3 : clamp(1 - e)); if (e > .96 && e < 1.06) y -= .012 * h; }
        pos.set([x + n * PASO, y, z], q); const k = lerp(1, .1, Math.pow(clamp(-y), .7)); col.set([k, k, k], q); q += 3; } } }
  const R = G * C; for (let j = 0; j < NZ; j++) for (let i = 0; i < R - 1; i++) { if (i % C === C - 1) continue; const a = j * R + i, b = a + R; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; })();
const vin2 = mat('#38373a', .42, 0, { vertexColors: true, envMapIntensity: 1 }); vin2.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vO; void main() { vO = position;'); s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vO; ${RUIDO} void main() {`).replace('#include <normal_fragment_maps>', 'vec3 pp = vO*vec3(5.,5.,2.2); normal = normalize(normal + (vec3(ns(pp), ns(pp+9.), ns(pp+19.))-.5)*.16);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + .16*(ns(vO*vec3(2.,2.,.7))-.5);').replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= vColor.r; reflectedLight.directSpecular *= .35 + .65*vColor.r;'); };
pon(E2, surcos, vin2).frustumCulled = false;
{ const a = new THREE.DirectionalLight('#fff0dc', 3.4); a.position.set(-5, 7, -4); const b = new THREE.DirectionalLight('#cfe0ff', 2); b.position.set(6, 5, -7); E2.add(a, b, new THREE.HemisphereLight('#e9eef8', '#2a221b', 1.3)); }
const luz2 = new THREE.PointLight('#ffd9a8', 30, 26, 1.5); E2.add(luz2);
const pelo = pon(E2, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(12).keys()].map(i => V3(.35 * Math.sin(i * .8), .12 * Math.sin(i * 1.7), 16 - i * 3.1))), 200, 1.05, 28), mat('#4b3526', .5)); pelo.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vO; void main() { vO = position;'); s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vO; ${RUIDO} void main() {`).replace('#include <color_fragment>', '#include <color_fragment>\n float an = atan(vO.y, vO.x); float es = fract(vO.z*.75 + .5*ns(vec3(an*2.5, vO.z*.4, 1.))); diffuseColor.rgb *= .85 + .22*smoothstep(0.,.25,es)*(1.-.6*es); '); };
const motas = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat('#b9a98c', .9), 46); motas.frustumCulled = false; E2.add(motas); for (let i = 0; i < 46; i++) { const s = .04 + .1 * h2(i, 3), n = Math.floor(h2(i, 1) * 6) - 3; motas.setMatrixAt(i, MM.makeScale(s, s * .7, s * 1.3).setPosition((n + .5) * PASO + (h2(i, 2) - .5) * .5, s * .5, 15 - i * 3.1)); }
// diamante casi incoloro
const diam = (E, esc) => { const g = new THREE.Group(); E.add(g); const pf = [...[0, .2, .4, .6, .8, 1].map(u => { const a = u * 1.05; return new THREE.Vector2(Math.max(.001, .5 * Math.sin(a)), -.5 * Math.cos(a)); }), new THREE.Vector2(2.1, 2.55), new THREE.Vector2(2.35, 3.2), new THREE.Vector2(2.35, 6.6), new THREE.Vector2(.001, 6.6)], G = new THREE.LatheGeometry(pf, 12);
  const f = (lado, op) => { const m = mat('#eaf3ff', .03, .0, { side: lado, transparent: true, opacity: op, flatShading: true, depthWrite: false, envMapIntensity: .7 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fz = pow(1.-abs(dot(normal, normalize(vViewPosition))), 2.); outgoingLight += vec3(.75,.88,1.)*fz*.22; outgoingLight = min(outgoingLight, vec3(1.6)); diffuseColor.a = clamp(diffuseColor.a + fz*.34 + dot(outgoingLight, vec3(.035)), 0., .8);\n#include <opaque_fragment>'); }; return m; };
  pon(g, G, f(THREE.BackSide, .07)).renderOrder = 1; pon(g, G, f(THREE.FrontSide, .05)).renderOrder = 2; g.scale.setScalar(esc); return g; };
const aguja = new THREE.Group(); E2.add(aguja); diam(aguja, 1); { const v = pon(aguja, new THREE.CylinderGeometry(1.7, 1.7, 40, 40), mat('#d3d6d9', .5, .7), 0, 8.6, -17); v.rotation.x = Math.PI / 2 + .12; pon(aguja, cil(2.75, .5, 40), mat('#c9b27a', .5), 0, 6.2, 0); }
const uv = t => { const u = Math.max(0, t - T.vuelo); return u - (1 - Math.exp(-u * 1.6)) / 1.6; }, ancla = t => t > 50 ? -76 - 5 * (t - T.r1) : -5 * uv(t);
const medio = z => { let s = 0; for (let i = -6; i <= 6; i++) s += centro(z + i * .6); return s / 13; };
function escena2(t) {
  const z = ancla(t) - 8, h = semi(z), baja = t > 50 ? (t > T.r2 - .02 ? 0 : 30) : 15 * (1 - out(pr(t, T.punta, .75))) + (t > T.punta + .75 ? .25 * Math.exp(-(t - T.punta - .75) * 7) * Math.abs(Math.sin((t - T.punta - .75) * 16)) : 0); aguja.visible = baja < 14.9; const d = (centro(z - .3) - centro(z + .3)) / .6; aguja.position.set(centro(z), -h + .707 + baja, z); aguja.rotation.z = -.1 * centro(z) + .05 * d; aguja.rotation.y = .1 * d;
  const c = pr(t, T.pelo, .8); pelo.visible = t > T.pelo && t < 30; pelo.position.set(-1.75, 1.06 + 13 * (1 - c * c) + (c >= 1 ? .5 * Math.exp(-(t - T.pelo - .8) * 5) * Math.abs(Math.sin((t - T.pelo - .8) * 9)) : 0), 0); pelo.rotation.set(.12 * (1 - c), .035 + .3 * (1 - c), 0);
}

// ================= ESCENA 3: la cápsula abierta =================
const E3 = new THREE.Scene(); E3.environment = ENV; E3.environmentIntensity = .75; E3.background = new THREE.Color('#3a332c'); E3.fog = new THREE.Fog('#3a332c', 16, 44);
{ const a = new THREE.DirectionalLight('#fff0dc', 3); a.position.set(-5, 8, 8); const b = new THREE.DirectionalLight('#d6e4ff', 2); b.position.set(6, 4, -5); const c = new THREE.PointLight('#ffe2c0', 24, 24, 1.6); c.position.set(-5, 4, -7); E3.add(a, b, c); }
const suelo3 = pon(E3, surcos, vin2, 0, -2.75, 0); suelo3.scale.setScalar(.45); suelo3.frustumCulled = false; const s3b = [-1, 1].map(s => { const o = pon(E3, surcos, vin2, s * 7 * PASO * .45, -2.75, 0); o.scale.setScalar(.45); o.frustumCulled = false; return o; });
{ const pl = mat('#19191b', .5), g = new THREE.Group(); E3.add(g); pon(g, caja(5, .16, 3), pl, 0, 3.75, -1); pon(g, caja(5, 5, .14), pl, 0, 1.3, -2.45); for (const x of [-2.45, 2.45]) pon(g, caja(.14, 5, 3), pl, x, 1.3, -1); for (const x of [-1.45, 1.45]) pon(g, caja(2.1, .14, 3), pl, x, -1.15, -1); pon(g, caja(5.6, .22, 3.4), aluMate, 0, 3.95, -1);
  const corte = mat('#3b3b40', .8); for (const x of [-2.45, 2.45]) pon(g, caja(.15, 5, .02), corte, x, 1.3, .51); }
const IMAN = mat('#9a9da1', .35, .55, { emissive: '#ffffff', emissiveIntensity: 0 }), palanca = new THREE.Group(); palanca.position.set(0, -.62, 1.15); E3.add(palanca); const PT = V3(0, -1.9, 3.5);
{ const L = PT.length(), v = pon(palanca, cil(.11, L + .5, 28), alu, ...PT.clone().multiplyScalar(.5 - .25 / L).toArray()); v.quaternion.setFromUnitVectors(Y, PT.clone().normalize()); const im = pon(palanca, cil(.36, 1.15, 40), IMAN, 0, .5, -1.55); im.rotation.x = Math.PI / 2 - .28; const vz = pon(palanca, cil(.11, 1.5, 24), alu, 0, .22, -.75); vz.rotation.x = Math.PI / 2 - .28; const d = diam(palanca, .1); d.position.copy(PT).add(V3(0, -.5, .02)); }
{ const o = pon(E3, new THREE.TorusGeometry(.22, .12, 18, 48), goma, 0, -.62, 1.15); o.rotation.x = -.45; const s = pon(E3, new THREE.TorusGeometry(.37, .045, 14, 48), laton, 0, -.62, 1.1); s.rotation.x = -.45; }
const bobM = [], hilos = [];
for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(0, -.33, -.62); g.rotation.z = -s * Math.PI / 4; E3.add(g); pon(g, caja(.34, 2.7, .34), mat('#8b8f94', .4, .9), 0, 1.9, 0); pon(g, caja(.5, .14, .5), mat('#8b8f94', .4, .9), 0, .62, 0); const m = mat('#c8703c', .26, 1, { emissive: '#ff5a10', emissiveIntensity: 0 }); bobM.push(m); pon(g, cil(.5, 1.5, 40), m, 0, 1.75, 0); const I = new THREE.InstancedMesh(new THREE.TorusGeometry(.53, .045, 10, 48), m, 18); for (let i = 0; i < 18; i++) I.setMatrixAt(i, new THREE.Matrix4().makeRotationX(Math.PI / 2 + .02).setPosition(0, 1.03 + i * .085, 0)); g.add(I); for (const y of [.94, 2.57]) pon(g, cil(.68, .08, 40), mat('#e7dfcf', .6), 0, y, 0);
  for (const k of [0, 1]) { const x = s * (1.05 + .55 * k), c = new THREE.CatmullRomCurve3([V3(s * (1.55 + .2 * k), 1.62 - .25 * k, -.1), V3(s * (1.8 + .1 * k), 2.3, .1), V3(x, 2.9, -.1), V3(x, 3.7, -.6), V3(x, 4.6, -.7), V3(x * .8, 6.4, -.6), V3(x * .5, 9, -.5)]); hilos.push(c); pon(E3, new THREE.TubeGeometry(c, 90, .055, 12), mat([['#e9e9e6', '#2c5fb3'], ['#c3271f', '#2f8a43']][s > 0 ? 1 : 0][k], .5)); pon(E3, cil(.09, .7, 20), laton, x, 4.25, -.68); } }
sombra(E3); const sS = hilos.map(() => new Senal(E3, 60, .075));
function escena3(t) {
  const u = (t > 50 ? t - 20 : t), s = u * .042, a = onda(s) , v = (onda(s + .002) - onda(s - .002)) * 2.2; palanca.rotation.set(.05 * onda(s + .4), .15 * a, 0); IMAN.emissiveIntensity = t < 50 ? .35 * Math.sin(Math.PI * pr(t, w(11, 5) - .1, .9)) : 0; [suelo3, ...s3b].forEach(o => o.position.z = 6 + (u - 34) * 2.6);
  const on = t > 50 ? 1 : io(pr(t, w(12, 5), .5)), el = t > 50 ? 1 : pr(t, w(12, 9) - .1, .35); bobM.forEach((m, i) => m.emissiveIntensity = on * (.02 + .11 * clamp(Math.abs(v + (i ? .1 : -.1))))); hilos.forEach((c, i) => { const q = V3(0, 0, 0); sS[i].m.visible = el > 0; if (el > 0) sS[i].pinta((x, o) => { const g = Math.floor(x * 5), l = (x * 5 - g) * .07; c.getPoint((g / 5 + l + t * .55 + i * .07) % 1 * el, o); return [o.x, o.y, o.z + .02]; }, 0, .9999); });
}

// ---------- cámara ----------
const C1 = [[-.6, [-1.02, 1.42, 1.85], [-.72, 1.08, -1], 46], [0, [-1.0, 1.44, 1.7], [-.7, 1.08, -1], 46], [1.4, [-.8, 1.5, 1.45], [-.6, 1.08, -1], 46], [2.6, [-.3, 1.9, 2.3], [-.5, 1.15, -1], 45], [4.2, [.2, 5.4, 9.3], [0, 1.15, -.3], 43], [5.3, [-.4, 5.7, 9.6], [-.05, 1.3, -.2], 43], [6.8, [-3.6, 5.2, 8.2], [-.2, 1.65, 0], 43], [8.6, [-5, 4.1, 5.2], [-.55, 1.25, -.15], 43], [10.1, [-3.8, 4.6, 6.6], [-.3, 1.4, 0], 43], [11.3, [2.2, 4.6, 7.4], [.75, 1.0, .1], 42], [12.6, [4.1, 3.1, 5.4], [1.05, 1.05, .35], 40], [13.8, [3.4, 1.8, 3.7], [1.05, 1.1, .8], 38], [15, [2.5, 1.36, 2.75], [1.03, 1.13, .97], 35], [17.4, [1.75, 1.3, 2.75], [1.02, 1.11, .97], 34], [18, [1.35, 1.45, 2.4], [.95, 1.08, 1.05], 36], [18.6, [.72, 1.42, 1.5], [.58, 1.06, 1.25], 38], [19.2, [.55, 1.085, 1.25], [.55, 1.06, 1.25], 40]];
const C1b = [[40.6, [2.4, 2.2, 6.4], [2.2, .8, -.2], 42], [41.3, [3.3, 2.1, 6.2], [3.35, .85, -.1], 42], [42.6, [4.2, 2, 6.8], [4.3, .95, 0], 42], [43.3, [6.1, 2.3, 8.8], [6.2, 1.15, 0], 42], [44.2, [8.0, 2.4, 8.8], [8.2, 1.25, 0], 42], [45.3, [9.0, 2.5, 9], [9.0, 1.6, 0], 42], [46.3, [12.6, 2.6, 8.4], [11.2, 2, .4], 42], [48, [15.6, 3, 7.2], [11.5, 1.9, 1.7], 43], [50.8, [15, 2.6, 8.4], [11.4, 1.8, 1.9], 43], [52, [14, 2.4, 8.6], [11.2, 1.8, 1.4], 43], [T.r4, [12.9, 2.1, 8.2], [11.2, 1.75, 1.2], 42], [T.fin, [12.2, 1.9, 6.4], [11.2, 1.7, 1], 42]];
const C1c = [[54.9, [3.2, 4.4, 8.6], [.3, 1.1, 0], 43], [56, [1.6, 4.0, 7.6], [.1, 1.08, -.1], 43], [57.4, [-.6, 2.5, 4.6], [-.4, 1.08, -.7], 44], [58.8, [-1.04, 1.52, 2.25], [-.72, 1.08, -1], 46], [59.4, [-1.02, 1.42, 1.85], [-.72, 1.08, -1], 46], [60, C1[1][1], C1[1][2], 46], [61.4, C1[2][1], C1[2][2], 46]];
const C2 = [ // respecto al ancla que avanza por el surco
  [19, [0, 36, .01], [0, 0, 0], 42], [19.5, [0, 25, 2], [0, 0, 0], 42], [20.6, [.4, 11, 9], [0, 0, -1], 44], [21.8, [2.4, 8, 10.5], [-.5, 0, -2], 44], [23.2, [2.2, 6.6, 9.5], [-.7, 0, -3], 45], [24.1, [.6, 2.4, 5], [0, -.1, -7], 52], [24.9, [.0, .42, 1.5], [0, -.25, -8], 60], [27.6, [.0, .3, 1], [0, -.1, -8], 60], [28.7, [1.6, 3, 3.6], [0, 1.6, -8], 50], [30.2, [3.8, 4.4, 3.8], [0, 1.0, -8], 45], [32, [.4, 4.8, 3.4], [0, .5, -8], 43], [33.9, [-3.6, 4.2, 3], [0, .9, -8], 44], [34.4, [-3.4, 5.4, 3.6], [0, 3, -8], 45], [34.9, [-2, 11, 5], [0, 11, -8], 46]];
const C3 = [[34.6, [2.6, -2.2, 10], [0, -2.6, 3.2], 42], [35.4, [2.8, -1.2, 11.4], [0, -1.6, 2.2], 42], [36.6, [3.6, 1.0, 12.6], [0, .2, 0], 42], [38.6, [1.0, 2.1, 12], [0, .9, 0], 42], [40.2, [-2.6, 2.2, 11.6], [0, 1.4, 0], 42], [40.9, [-2.8, 4.4, 11], [0, 4, 0], 42]];
function curva(K, t) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[Math.max(0, i - 1)], n = K[Math.min(K.length - 1, i + 2)], d = b[0] - a[0], u = clamp((t - a[0]) / d), H1 = 2 * u ** 3 - 3 * u * u + 1, H2 = u ** 3 - 2 * u * u + u, H3 = -2 * u ** 3 + 3 * u * u, H4 = u ** 3 - u * u;
  const e = (f) => { const m0 = p === a ? (f(b) - f(a)) / d : (f(b) - f(p)) / (b[0] - p[0]), m1 = n === b ? (f(b) - f(a)) / d : (f(n) - f(a)) / (n[0] - a[0]); return H1 * f(a) + H2 * d * m0 + H3 * f(b) + H4 * d * m1; };
  return { pos: [0, 1, 2].map(k => e(q => q[1][k])), look: [0, 1, 2].map(k => e(q => q[2][k])), fov: e(q => q[3]) }; }
function camara(t, cual) {
  let c, up = [0, 1, 0], sac = .004; const imp = (t0, a, k) => t > t0 ? a * Math.exp(-(t - t0) * k) : 0;
  if (cual === 1) { c = curva(t < 30 ? C1 : t < T.fin ? C1b : C1c, t); const k = io(pr(t, 18.1, .8)); if (t < 30 && k) up = [-.951 * k, 1 - k, .418 * k + .001]; sac = t < 17 ? imp(T.toca, .012, 9) : t > 40 && t < T.fin ? .006 + imp(T.sube, .05, 5) + .035 * (t > 46 ? enF(MUS.golpe, t) : 0) : 0; }
  else if (cual === 2) { if (t < 50) { c = curva(C2, t); const k = io(pr(t, 23.6, 1.2)) * (1 - io(pr(t, 28, 1))), z = ancla(t), y = 1 - io(pr(t, 19.2, 1)); c.pos[2] += z; c.look[2] += z; c.pos[0] += k * medio(c.pos[2]); c.look[0] += k * medio(c.look[2]); if (y > .001) up = [0, 1 - y, -y]; }
    else { const z = ancla(t), a = t < T.r2; c = a ? { pos: [medio(z), .3, z + 1], look: [medio(z - 8), -.1, z - 8], fov: 60 } : { pos: [3.4 - 2 * (t - T.r2), 4.3, z + 2.6], look: [0, .8, z - 8], fov: 43 }; }
    sac = .012 + imp(T.punta + .72, .1, 7); }
  else { c = curva(C3, t > 50 ? 38.4 + (t - T.r3) * .9 : t); sac = .008; }
  const sx = Math.sin(t * 97) * sac, sy = Math.sin(t * 121 + 1) * sac; cam.fov = c.fov; cam.near = cual === 1 ? (t > 18 && t < 30 ? .004 : .06) : cual === 2 ? .04 : .1; cam.far = cual === 1 ? 60 : 110;
  cam.position.set(c.pos[0] + sx, c.pos[1] + sy, c.pos[2]); cam.up.set(...up).normalize(); cam.lookAt(c.look[0] + sx * .5, c.look[1] + sy * .5, c.look[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  if (cual === 1) { sol.target.position.set(c.look[0], 0, 0); sol.position.set(c.look[0] - 6, 11, 7); uS.sol.value.set(-6, 9, 5).normalize(); uS.lam.value.copy(lampL.position).sub(V3(0, 1, 0)).normalize(); }
  if (cual === 2) { E2.fog.near = 14 + Math.max(0, c.pos[1]) * 1.4; E2.fog.far = 46 + Math.max(0, c.pos[1]) * 2; luz2.position.set(c.pos[0] * .4 - 1.4, 2.6, cam.position.z - 11); }
}

// ---------- posproceso ----------
class Barrido extends Effect { constructor() { super('Barrido', `uniform float k; uniform vec2 dir; uniform float rad; vec4 sano(vec2 p){ vec4 c = texture2D(inputBuffer, clamp(p, .001, .999)); return (c.r >= 0. && c.r < 500. && c.g >= 0. && c.g < 500. && c.b >= 0. && c.b < 500.) ? min(c, vec4(5.)) : vec4(0.,0.,0.,1.); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ if (k < .001) { o = sano(uv); return; } vec4 s = vec4(0.); vec2 d = mix(dir, (uv-.5)*1.6, rad); float j = fract(sin(dot(uv*vec2(1080.,1920.), vec2(12.9898,78.233)))*43758.5453); for (int i = 0; i < 28; i++) s += sano(uv + d*((float(i)+j)/28.-.5)*k); o = s/28.; }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['k', new THREE.Uniform(0)], ['rad', new THREE.Uniform(0)], ['dir', new THREE.Uniform(new THREE.Vector2(0, 1))]]) }); } }
class Acabado extends Effect { constructor() { super('Acabado', `uniform float s; float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void mainImage(const in vec4 ic, const in vec2 uv, out vec4 o){ vec3 c = ic.rgb; float v = smoothstep(.95,.3,length((uv-.5)*vec2(.85,1.05))); c *= mix(.6,1.,v); c = max(c, vec3(.012,.010,.009)); c += (r(uv*vec2(1080.,1920.)+s)-.5)*.006; o = vec4(c, ic.a); }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['s', new THREE.Uniform(0)]]) }); } }
const comp = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 }); comp.setSize(W, H, false);
const paso = new RenderPass(E1, cam), bar = new Barrido(), pBar = new EffectPass(cam, bar), aca = new Acabado();
comp.addPass(paso); comp.addPass(pBar); comp.addPass(new EffectPass(cam, new BloomEffect({ mipmapBlur: true, intensity: .5, luminanceThreshold: 1, luminanceSmoothing: .3, radius: .7, levels: 6 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), aca));

// ---------- textos ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d'); let LAYOUT = []; const F = s => `700 ${s}px SG`;
function texto(id, s, x, y, size, col, k, al = 'left') { if (k <= 0) return; ctx.save(); ctx.font = F(size); const w = ctx.measureText(s).width, x0 = al === 'center' ? x - w / 2 : x; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(x0 + w / 2, y - size * .35); const e = lerp(.8, 1, k); ctx.scale(e, e); ctx.translate(-w / 2, size * .35); ctx.shadowColor = 'rgba(15,8,3,.9)'; ctx.shadowBlur = size * .26; ctx.shadowOffsetY = size * .04; ctx.fillStyle = col; ctx.fillText(s, 0, 0); ctx.shadowBlur = size * .08; ctx.fillText(s, 0, 0); ctx.restore(); LAYOUT.push({ id, x: x0, y: y - size * .74, w, h: size * .94 }); }
const GRUPOS = ['En este disco hay|~casi medio kilómetro|~de música.', '¿Cómo la lee|una aguja?', 'El motor|gira el plato|siempre a la misma|velocidad:|~unas treinta y tres|~vueltas por minuto.', 'El brazo|baja la aguja,|con apenas|~un par de gramos|~de peso.', 'Y suena.', 'Acércate.', 'Esto no es|una línea:|~es un surco|~en espiral,|casi tan fino|como un cabello.', 'Sus paredes|tienen ondas.', 'Son la forma|~del sonido,|grabada en plástico.', '~La punta es de diamante.', 'Al recorrer|las ondas,|vibra cientos|o miles de veces|por segundo.', 'Al otro lado|hay un imán|diminuto.', 'Se mueve junto a|dos bobinas|de cobre|y crea|~electricidad.', 'Pero esa señal|es debilísima.', 'El amplificador|la hace crecer.', 'Y el parlante|la convierte|en movimiento:|~empuja el aire,|y el aire llega|a tu oído.', '~De onda a vibración, de vibración a electricidad, y otra vez a sonido.', '~Todo empieza en un surco.'];
// «~»: esas palabras ya las dice el título grande
const PAL = GRUPOS.flatMap((s, f) => { let n = 0; const r = s.split('|').map(q => ({ f, oculto: q[0] === '~', ws: q.replace('~', '').split(' ').map(p => { const e = PALABRAS[f]; if (e.palabras[n] !== p) throw new Error(`guion: ${p} / ${e.palabras[n]}`); const [ini, fin] = e.tiempos[n++]; return { w: p, ini, fin }; }) })); if (n !== PALABRAS[f].palabras.length) throw new Error('faltan palabras en ' + f); return r; });
function subtitulos(t) {
  const i = PAL.findIndex((g, n) => t >= g.ws[0].ini - .04 && t < (n + 1 < PAL.length && PAL[n + 1].f === g.f ? PAL[n + 1].ws[0].ini - .04 : g.ws.at(-1).fin + .15)); if (i < 0 || PAL[i].oculto) return;
  const g = PAL[i], size = 78, y = 1486; ctx.font = F(size); const esp = ctx.measureText(' ').width, an = g.ws.map(p => ctx.measureText(p.w).width), tot = an.reduce((a, b) => a + b, 0) + esp * (an.length - 1); let x = 500 - tot / 2;
  g.ws.forEach((p, n) => { const act = t >= p.ini - .03 && t < (g.ws[n + 1]?.ini ?? p.fin + .06) - .03; texto('sub' + n, p.w, x, y, size, act ? NAR : BLA, .6 + .4 * out((t - g.ws[0].ini + .08) / .12)); x += an[n] + esp; });
}
const TIT = [ // [líneas [texto, inicio, color], fin]
  [[['MEDIO KILÓMETRO', -1], ['DE MÚSICA', -1]], 4.75], [[['33 VUELTAS', w(2, 11)], ['POR MINUTO', w(2, 14)]], 11.1], [[['≈ 2 GRAMOS', w(3, 8)]], 17.7], [[['UN SURCO', w(6, 6)], ['EN ESPIRAL', w(6, 8)]], 23.7], [[['ESTO ES', w(8, 0)], ['EL SONIDO', w(8, 3)]], 28.5], [[['PUNTA DE', w(9, 0)], ['DIAMANTE', w(9, 3)]], 34.5],
  [[['IMÁN', w(11, 5)], ['+ COBRE', w(12, 5)], ['= ELECTRICIDAD', w(12, 10), NAR]], 40.8], [[['SEÑAL DÉBIL', w(13, 1)]], w(14, 0)], [[['SEÑAL FUERTE', w(14, 2)]], 45.5], [[['EMPUJA', w(15, 7)], ['EL AIRE', w(15, 8)]], T.r1], [[['ONDA', T.r1]], T.r2], [[['VIBRACIÓN', T.r2]], T.r3], [[['ELECTRICIDAD', T.r3, NAR]], T.r4], [[['SONIDO', T.r4]], T.fin], [[['TODO EMPIEZA', w(17, 0)], ['EN UN SURCO', w(17, 2)]], 59.7]];
function titulos(t) { for (const [ls, fin] of TIT) { if (t < ls[0][1] || t >= fin) continue; let y = 400; ctx.font = F(100); const s = Math.min(134, 83200 / Math.max(...ls.map(l => ctx.measureText(l[0]).width))), c = Math.min(.2, (fin - ls[0][1]) * .15); ls.forEach(([tx, a, col], i) => { const tam = ls.length === 3 && i < 2 ? 122 : s; if (t >= a) texto('tit' + i, tx, 84, y, tam, col || BLA, (a < 0 ? 1 : out((t - a + .03) / .2)) * (1 - inn(pr(t, fin - c, c)))); y += (ls.length === 3 ? 118 : s * 1.06); }); } }

giraA.children.forEach(o => { if (o.material.map) o.material.map.needsUpdate = true; });
const ESC = [, E1, E2, E3], FN = [, escena1, escena2, escena3];
function draw(f) {
  const t = f / FPS; LAYOUT = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const cual = t < T.dentro ? 1 : t < T.cap ? 2 : t < T.amp ? 3 : t < T.r1 ? 1 : t < T.r3 ? 2 : t < T.r4 ? 3 : 1; FN[cual](t); camara(t, cual);
  let k = 0, dir = 0; for (const [c, d] of CORTES) { const q = t < c ? inn(pr(t, c - .26, .26)) : Math.pow(1 - pr(t, c, .26), 3); if (t > c - .26 && t < c + .26 && q > k) { k = q; dir = d; } }
  const U = bar.uniforms; U.get('k').value = k * (dir === 2 ? .5 : .24); U.get('rad').value = dir === 2 ? 1 : 0; U.get('dir').value.set(dir === 0 ? 1 : 0, dir === 1 ? 1 : 0); aca.uniforms.get('s').value = (f * 7.13) % 50; paso.mainScene = ESC[cual]; comp.render(1 / FPS);
  ctx.drawImage(renderer.domElement, 0, 0, W, H); const g = ctx.createLinearGradient(0, 180, 0, 760); g.addColorStop(0, 'rgba(16,12,8,.5)'); g.addColorStop(1, 'rgba(18,10,4,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 760);
  if (!window.SINTEXTO) { titulos(t); subtitulos(t); } window.LAYOUT = LAYOUT;
}
const gl = renderer.getContext(), inf = gl.getExtension('WEBGL_debug_renderer_info'); window.GPU = inf ? gl.getParameter(inf.UNMASKED_RENDERER_WEBGL) : '?';
const textos = f => { LAYOUT = []; titulos(f / FPS); subtitulos(f / FPS); return LAYOUT; };
Object.assign(window, { draw, textos, FRAMES, FPS, cv, listo: true });
if (!new URLSearchParams(location.search).has('render')) { const s = performance.now(); (function l() { draw(Math.floor((performance.now() - s) / 1000 * FPS) % FRAMES); requestAnimationFrame(l); })(); }
