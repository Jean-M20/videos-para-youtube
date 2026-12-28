
// ---------- marca: foto de perfil y banner (se añade al final de una copia de la escena del cohete) ----------
const Q = new URLSearchParams(location.search).get('marca');
fuego.m.visible = chispas.visible = rayas.m.visible = aireM.visible = coh.visible = false; mueveEstrellas(0, 0);
E1.add(per); E1.environmentIntensity = .75;
const cal = new THREE.DirectionalLight('#ffe2cc', 2.6); cal.position.set(3, 5, 9); E1.add(cal);
const anillo = (R, a, rx, rz, pos, bola, ang) => { const g = new THREE.Group(), blanco = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .35, emissive: '#bcd0ff', emissiveIntensity: .55 }); g.add(new THREE.Mesh(new THREE.TorusGeometry(R, a, 20, 200), blanco)); const b = new THREE.Mesh(new THREE.SphereGeometry(bola, 40, 30), mat('#ff7a2a', .4, 0, { emissive: '#ff5a10', emissiveIntensity: .45 })); b.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0); g.add(b); g.rotation.set(rx, 0, rz, 'ZXY'); g.position.copy(pos); E1.add(g); return g; };
const halo = (r, x, y, z, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: discoSuave, color: new THREE.Color('#2f6bff'), transparent: true, opacity: a, depthWrite: false })); m.position.set(x, y, z); E1.add(m); };
const discoSuave = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); return new THREE.CanvasTexture(c); })();
if (Q === 'perfil') {
  planeta.visible = false; posa(POSE.pie, [0, .02], 1.25, 0);
  per.rotation.y = -Math.PI / 2 + .3; per.updateMatrixWorld(true);
  const c = M.cabeza.getWorldPosition(V3(0, 0, 0)); halo(1.15, c.x, c.y, c.z - 1.6, .6);
  anillo(.46, .017, 1.28, .3, c, .075, .62);
  cam.fov = 24; cam.position.set(c.x, c.y + .1, c.z + 2.75); cam.lookAt(c.x, c.y - .05, c.z);
} else {
  coh.visible = fuego.m.visible = chispas.visible = true; planeta.position.set(16, -36.3, -40);
  coh.quaternion.setFromAxisAngle(V3(0, 0, 1), .1 - Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(Y, .3)); coh.position.set(-8.3, -.1, 0);
  motorYgas(1.7, -99, 99, { largo: 7, abre: .75, tam: .8 }); fuego.cierra();
  posa(POSE.gana, [0, .05], 1.2, 0); per.scale.setScalar(1.4); per.rotation.set(0, -Math.PI / 2 - .35, .12); per.position.set(4.1, -1.34, 0); halo(4, 4.1, 0, -4, .4);
  cam.fov = 34; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0);
}
cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); E1.updateMatrixWorld(true);
pinta(E1, 0, [0, 1], 0); ctx.drawImage(renderer.domElement, 0, 0, W, H);
if (Q === 'banner') {
  const x = W / 2 - 600, tx = (s, y, size, col, peso) => { ctx.font = `${peso} ${size}px SG`; ctx.shadowColor = 'rgba(4,9,22,.9)'; ctx.shadowBlur = 22; ctx.fillStyle = col; ctx.fillText(s, x, y); return ctx.measureText(s).width; };
  window.ANCHOS = [tx('ÓRBITA', H / 2 - 40, 130, BLA, 700), tx('PORQUÉ', H / 2 + 72, 130, '#FF8A3D', 700), tx('Curiosidades que no sabías que querías saber', H / 2 + 142, 38, BLA, 500)];
}
window.listo = true;
