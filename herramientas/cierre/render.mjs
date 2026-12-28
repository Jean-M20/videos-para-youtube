// node render.mjs            -> cierre.mp4 (150 fotogramas) y entrada/NN.png (la lupa que se abre, con transparencia)
// node render.mjs 0 1.5 3    -> solo una hoja con esos segundos (revision/hoja.jpg)
// Siempre comprueba que los textos estén en la zona segura y no choquen.
import http from 'node:http'; import { createRequire } from 'node:module'; import { dirname, join, extname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawn } from 'node:child_process'; import { writeFileSync, mkdirSync, createReadStream, existsSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), RAIZ = join(D, '../..'), { chromium } = createRequire(join(RAIZ, 'package.json'))('playwright-core');
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(RAIZ) || !existsSync(f) || !extname(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPO[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('consola:', m.text().slice(0, 800)); });
await p.goto(`http://127.0.0.1:${srv.address().port}/herramientas/cierre/video.html?render`); await p.waitForFunction('window.listo', null, { timeout: 60000 });
const revisa = () => { const mal = {}; LAYOUT.forEach((a, i) => { if (a.x < 78 || a.x + a.w > 922 || a.y < 285 || a.y + a.h > 1536) mal['fuera ' + a.id] = [a.x, a.y, a.w, a.h].map(Math.round); LAYOUT.slice(i + 1).forEach(c => { if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) mal[a.id + ' x ' + c.id] = 1; }); }); return mal; };
await p.evaluate(`window.revisa = ${revisa}`); const seg = process.argv.slice(2).map(Number), malos = [];
if (seg.length) {
  const r = await p.evaluate(seg => { const an = 340, al = an * 16 / 9, C = Math.min(5, seg.length), s = document.createElement('canvas'); s.width = C * (an + 4); s.height = Math.ceil(seg.length / C) * (al + 4); const x = s.getContext('2d'); x.fillStyle = '#777'; x.fillRect(0, 0, s.width, s.height); const m = []; seg.forEach((t, i) => { draw(Math.round(t * FPS)); m.push(revisa()); x.drawImage(cv, (i % C) * (an + 4), Math.floor(i / C) * (al + 4), an, al); }); return { m, img: s.toDataURL('image/jpeg', .9).split(',')[1], T2 }; }, seg);
  writeFileSync(join(D, 'revision/hoja.jpg'), Buffer.from(r.img, 'base64')); console.log(JSON.stringify(r.m), 'T2', r.T2);
} else {
  mkdirSync(join(D, 'entrada'), { recursive: true }); const n = await p.evaluate('FRAMES'), ent = await p.evaluate('ENTRADA');
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', '12', '-preset', 'medium', '-color_range', 'tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', join(D, 'cierre.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = 0; f < n; f++) { const r = await p.evaluate(({ f, png }) => { draw(f); return { m: revisa(), a: cv.toDataURL('image/jpeg', .96).split(',')[1], b: png ? cv.toDataURL('image/png').split(',')[1] : null }; }, { f, png: f < ent }); if (Object.keys(r.m).length) malos.push([f, r.m]); if (r.b) writeFileSync(join(D, 'entrada', String(f).padStart(2, '0') + '.png'), Buffer.from(r.b, 'base64')); if (!ff.stdin.write(Buffer.from(r.a, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r, x) => ff.on('close', c => c ? x(new Error('ffmpeg ' + c)) : r())); console.log('fotogramas:', n, '| textos con problema:', JSON.stringify(malos.slice(0, 5)), malos.length);
}
await b.close(); srv.close();
