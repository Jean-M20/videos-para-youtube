// node render.mjs            -> video completo, midiendo el tiempo
// node render.mjs 0 1.5 3    -> solo una hoja con esos segundos (revision/hoja.jpg)
import http from 'node:http'; import { createRequire } from 'node:module'; import { dirname, join, extname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawn, execFileSync } from 'node:child_process'; import { writeFileSync, rmSync, createReadStream, existsSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), RAIZ = join(D, '../..'), { chromium } = createRequire(join(RAIZ, 'package.json'))('playwright-core');
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(RAIZ) || !existsSync(f) || !extname(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPO[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const URL_ = `http://127.0.0.1:${srv.address().port}/produccion/2026-12-27-tocadiscos/video.html?render`;
async function abre() { const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message)); p.on('console', m => { if (m.type() === 'error' || /THREE/.test(m.text())) console.log('consola:', m.text().slice(0, 1500)); }); await p.goto(URL_); await p.waitForFunction('window.listo', null, { timeout: 60000 }); return [b, p]; }
const t0 = Date.now(), seg = process.argv.slice(2).map(Number);
if (seg.length) {
  const [b, p] = await abre(); console.log('GPU:', await p.evaluate('GPU'));
  const r = await p.evaluate(seg => { const C = Math.min(6, seg.length), an = seg.length > 6 ? 320 : 480, al = an * 16 / 9, s = document.createElement('canvas'); s.width = C * (an + 4); s.height = Math.ceil(seg.length / C) * (al + 4); const x = s.getContext('2d'), ms = []; seg.forEach((t, i) => { const a = performance.now(); draw(Math.round(t * FPS)); x.drawImage(cv, (i % C) * (an + 4), Math.floor(i / C) * (al + 4), an, al); x.getImageData(0, 0, 1, 1); ms.push(Math.round(performance.now() - a)); }); return { ms, img: s.toDataURL('image/jpeg', .9).split(',')[1] }; }, seg);
  writeFileSync(join(D, 'revision/' + (process.env.HOJA || 'hoja') + '.jpg'), Buffer.from(r.img, 'base64')); console.log('ms por fotograma:', r.ms.join(' ')); await b.close();
} else {
  const K = +(process.env.K || 2), F = 1800;
  await Promise.all([...Array(K).keys()].map(async k => { const [b, p] = await abre(); if (!k) console.log('GPU:', await p.evaluate('GPU'));
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-profile:v', 'high', '-color_range', 'tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', join(D, `parte${k}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = Math.round(k * F / K); f < Math.round((k + 1) * F / K); f++) { const j = Buffer.from(await p.evaluate(f => { draw(f); return cv.toDataURL('image/jpeg', .95).split(',')[1]; }, f), 'base64'); if (!ff.stdin.write(j)) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await new Promise((r, x) => ff.on('close', c => c ? x(new Error('ffmpeg ' + c)) : r())); await b.close(); }));
  writeFileSync(join(D, 'partes.txt'), [...Array(K).keys()].map(k => `file 'parte${k}.mp4'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-i', join(D, 'partes.txt'), '-i', join(D, 'audio/mezcla.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', join(D, 'tocadiscos.mp4')]);
  for (let k = 0; k < K; k++) rmSync(join(D, `parte${k}.mp4`)); rmSync(join(D, 'partes.txt'));
}
console.log(`total: ${((Date.now() - t0) / 1000).toFixed(1)} s`); srv.close();
