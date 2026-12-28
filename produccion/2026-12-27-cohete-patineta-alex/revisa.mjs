// Hoja de momentos clave y control de textos: choques y zona segura, un fotograma de cada 3.
import { createRequire } from 'node:module'; import { dirname, join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { writeFileSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(process.cwd() + '/')('playwright-core');
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
await p.goto(pathToFileURL(join(D, 'video.html')).href + '?render');
const r = await p.evaluate(async () => { await document.fonts.load('700 50px SG'); await document.fonts.ready; const mal = {};
  for (let f = 0; f < FRAMES; f += 3) { draw(f); LAYOUT.forEach((a, i) => { if (a.x < 78 || a.x + a.w > 922 || a.y < 285 || a.y + a.h > 1536) (mal['fuera ' + a.id] ??= []).push(f);
    LAYOUT.slice(i + 1).forEach(c => { if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) (mal[a.id + ' x ' + c.id] ??= []).push(f); }); }); }
  const ts = [0, T.corte + .5, T.salto - .1, T.salto + .35, T.salto + 1.5, T.morf + .4, T.motor + .6, T.mucho + 1, T.flGas + .5, T.flCohete + .8, T.cierra + .5, T.estorba + .4, T.sale + .7, T.sale + 1.7, T.flFinal + .5, DUR - .04];
  const s = document.createElement('canvas'); s.width = 270 * 8; s.height = 480 * 2; const x = s.getContext('2d');
  ts.forEach((t, i) => { draw(Math.round(t * FPS)); x.drawImage(cv, (i % 8) * 270, (i >> 3) * 480, 268, 478); });
  return { mal, T, ts, img: s.toDataURL('image/jpeg', .9).split(',')[1] }; });
writeFileSync(join(D, 'revision/momentos.jpg'), Buffer.from(r.img, 'base64')); console.log(JSON.stringify(r.mal), JSON.stringify(r.T)); await b.close();
