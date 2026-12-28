// Render en 4 partes paralelas y unión con la mezcla de audio.
import { createRequire } from 'node:module'; import { dirname, join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { spawn, execFileSync } from 'node:child_process'; import { writeFileSync, rmSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(process.cwd() + '/')('playwright-core'), K = 4, F = 802;
await Promise.all([...Array(K).keys()].map(async k => {
  const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); await p.goto(pathToFileURL(join(D, 'video.html')).href + '?render');
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-profile:v', 'high', '-color_range', 'tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', join(D, `parte${k}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = Math.round(k * F / K); f < Math.round((k + 1) * F / K); f++) { const j = Buffer.from(await p.evaluate(f => { draw(f); return cv.toDataURL('image/jpeg', .95).split(',')[1]; }, f), 'base64'); if (!ff.stdin.write(j)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r, x) => ff.on('close', c => c ? x(new Error('ffmpeg ' + c)) : r())); await b.close();
}));
writeFileSync(join(D, 'partes.txt'), [...Array(K).keys()].map(k => `file 'parte${k}.mp4'`).join('\n'));
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-i', join(D, 'partes.txt'), '-i', join(D, 'audio/mezcla.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', join(D, 'cohete-patineta-alex.mp4')]);
for (let k = 0; k < K; k++) rmSync(join(D, `parte${k}.mp4`)); rmSync(join(D, 'partes.txt'));
