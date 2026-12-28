// Dibuja el arte con las mismas funciones del video y captura la portada HTML.
import { createRequire } from 'node:module'; import { resolve, dirname, join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { writeFileSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(process.cwd() + '/')('playwright-core');
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto(pathToFileURL(join(D, 'video.html')).href + '?render');
const png = await p.evaluate(() => { ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha = 1; ctx.fillStyle = BG; ctx.fillRect(0,0,W,H); estrellas(0, 0);
  const q = { x: 690, y: 1090, r: -1.02, s: 1.2 }; gas(2, q, { vel: 1500, vida: .8, abre: 820, tam: 62 }); cohete(q); return cv.toDataURL('image/png').split(',')[1]; });
writeFileSync(join(D, 'portada-arte.png'), Buffer.from(png, 'base64'));
await p.goto(pathToFileURL(join(D, 'portada.html')).href); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: join(D, 'portada.png') }); await b.close();
