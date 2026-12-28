// node marca-agua.mjs -> marca-agua.png (150x150, transparente) en listos/ y prueba-agua.png sobre fotogramas reales
import { createRequire } from 'node:module'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const D = dirname(fileURLToPath(import.meta.url)), R = join(D, '../..'), S = join(R, 'listos/2026-12-28-curiosopatas/marca-agua.png'), { chromium } = createRequire(join(R, 'package.json'))('playwright-core');
const formas = `<path d="M53 108 L28 135"/><circle cx="83" cy="83" r="40"/><path d="M63 25 L103 16"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150" fill="none" stroke-linecap="round">
<g stroke="#0B1426" stroke-width="25">${formas}</g>
<path d="M53 108 L28 135" stroke="#FF6B1A" stroke-width="16"/><path d="M63 25 L103 16" stroke="#FF6B1A" stroke-width="13"/>
<circle cx="83" cy="83" r="40" fill="#0B1426" stroke="#fff" stroke-width="11"/><circle cx="83" cy="83" r="28" fill="#fff"/><circle cx="90" cy="77" r="15" fill="#0B1426"/><circle cx="96" cy="71" r="5" fill="#fff"/></svg>`;
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 150, height: 150 } });
await p.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`); await p.screenshot({ path: S, omitBackground: true }); await b.close();
const v = n => join(R, 'listos', n);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '1', '-i', v('2026-12-27-cohete-3d/cohete-3d.mp4'), '-ss', '19', '-i', v('2026-12-27-cohete-3d/cohete-3d.mp4'), '-ss', '25', '-i', v('2026-12-27-tocadiscos/tocadiscos.mp4'), '-i', S, '-filter_complex',
  'color=white:s=360x640:d=1[w];[3]split=5[a][b][c][d][e];[b]scale=60:-1[b1];[c]scale=60:-1[c1];[d]scale=60:-1[d1];[e]scale=60:-1[e1];[0]scale=360:640[x];[1]scale=360:640[y];[2]scale=360:640[z];[x][b1]overlay=290:570[x1];[y][c1]overlay=290:570[y1];[z][d1]overlay=290:570[z1];[w][a]overlay=105:200[w1];[w1][e1]overlay=290:570[w2];[x1][y1][z1][w2]hstack=4', '-frames:v', '1', join(D, 'prueba-agua.png')]);
