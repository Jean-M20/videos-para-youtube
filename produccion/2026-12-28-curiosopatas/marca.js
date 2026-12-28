
// ---------- marca Curiosópatas: se añade al final de una copia de la escena del cohete ----------
const Q = new URLSearchParams(location.search).get('marca');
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
const copia = (x, y, s, ry, rz) => { const c = per.clone(true); c.position.set(x, y, 0); c.scale.setScalar(s); c.rotation.set(0, -Math.PI / 2 + ry, rz, 'ZXY'); E1.add(c); return c; };
const interroga = (x, y, z, s, rz, col) => { const g = signo(brillo(col, .35)); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.set(0, -.3 * Math.sign(rz), rz); E1.add(g); };
if (Q === 'perfil') {
  planeta.visible = false; posa(LUPA, [0, 0], 1, 0); per.rotation.y = -Math.PI / 2 + .1; per.updateMatrixWorld(true);
  const c = M.cabeza.getWorldPosition(V3(0, 0, 0)); halo(1.25, c.x, c.y + .05, c.z - 1.6, .7);
  cam.fov = 24; cam.position.set(c.x, c.y + .1, c.z + 3.0); cam.lookAt(c.x, c.y + .07, c.z);
} else {
  planeta.position.set(16, -36.3, -40); halo(4, 4.1, 0, -4, .4); halo(3.5, -8, 0, -4, .3);
  posa(LUPA, [0, 0], 1, 0); per.visible = true;
  copia(4.15, -1.34, 1.2, .1, 0); copia(-8.2, 1.4, 1.25, .1, 2.8); 
  posa(POSE.gana, [0, .05], 1, 0); lupa.visible = false; M.cabeza.add(ojo(.085, .365, .02, .1, -.2, .2)); copia(8.6, -1.55, 1.2, -.3, -.1); per.visible = false;
  interroga(-6.1, 1.1, -1, .7, .3, NAR); interroga(-10.6, 1, -1, .75, -.3, NAR); interroga(6.6, .75, -1, .6, -.25, NAR); interroga(10.3, .5, -1, .8, .3, NAR);
  for (const [x, y, s, r] of [[-7, 4.3, 1.5, -.3], [3, 4.4, 1.3, .3], [9.3, 3.9, 1.7, -.2], [-3, -4.2, 1.5, .25], [-9.5, -4.4, 1.4, -.2], [-2, 3.6, .8, .2]]) interroga(x, y, -2, s, r, '#2b5fd0');
  cam.fov = 34; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0);
}
cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); E1.updateMatrixWorld(true);
pinta(E1, 0, [0, 1], 0); ctx.drawImage(renderer.domElement, 0, 0, W, H);
if (Q === 'banner') { // las dos «o» son ojos; la tilde es una ceja levantada
  const S = 128, x0 = W / 2 - 600, by = H / 2 + 34; let x = x0; ctx.font = `700 ${S}px SG`; ctx.shadowColor = 'rgba(4,9,22,.9)'; ctx.shadowBlur = 22; const r = S * .385;
  const ojoT = (cx, px, py) => { const cy = by - S * .35; ctx.fillStyle = BLA; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.save(); ctx.shadowBlur = 0; ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(cx + px * r, cy + py * r, r * .5, 0, TAU); ctx.fill(); ctx.fillStyle = BLA; ctx.beginPath(); ctx.arc(cx + px * r + r * .17, cy + py * r - r * .17, r * .13, 0, TAU); ctx.fill(); ctx.restore(); };
  [...'CURIOSÓPATAS'].forEach((l, i) => { if (l === 'O' || l === 'Ó') { ojoT(x + r + 3, l === 'O' ? .3 : -.28, l === 'O' ? .22 : -.2); if (l === 'Ó') { ctx.save(); ctx.strokeStyle = '#FF8A3D'; ctx.lineWidth = 17; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + r - 16, by - S * .86); ctx.lineTo(x + r + 32, by - S * 1.02); ctx.stroke(); ctx.restore(); } x += 2 * r + 7; } else { ctx.fillStyle = i > 6 ? '#FF8A3D' : BLA; ctx.fillText(l, x, by); x += ctx.measureText(l).width; } });
  ctx.font = '500 46px SG'; ctx.fillStyle = BLA; ctx.fillText('Curiosidad sin remedio', x0 + 4, by + 76); window.ANCHOS = [x - x0];
}
window.listo = true;
