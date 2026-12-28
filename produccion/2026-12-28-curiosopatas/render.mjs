// node render.mjs -> perfil.png en listos/ y banner.png aquí; después, bash revisa.sh crea banner.jpg y la hoja de recortes
import http from 'node:http'; import { createRequire } from 'node:module'; import { dirname, join, extname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), RAIZ = join(D, '../..'), BASE = join(RAIZ, 'produccion/2026-12-27-cohete-3d'), SAL = join(RAIZ, 'listos/2026-12-28-curiosopatas'), { chromium } = createRequire(join(RAIZ, 'package.json'))('playwright-core');
const orig = readFileSync(join(BASE, 'escena.js'), 'utf8'), corte = orig.indexOf('const gl = renderer.getContext()');
const js = (w, h) => orig.slice(0, corte).replace('W = 1080, H = 1920', `W = ${w}, H = ${h}`).replace("'audio/palabras.json'", "'/produccion/2026-12-27-cohete-3d/audio/palabras.json'") + readFileSync(join(D, 'marca.js'), 'utf8');
const html = (w, h, m) => readFileSync(join(BASE, 'video.html'), 'utf8').replace('width="1080" height="1920"', `width="${w}" height="${h}"`).replace('src="escena.js"', `src="/escena-${w}-${h}.js?marca=${m}"`);
const TIPO = { '.js': 'text/javascript', '.ttf': 'font/ttf', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), m = u.pathname.match(/^\/(pagina|escena)-(\d+)-(\d+)/);
  if (m) { r.writeHead(200, { 'Content-Type': m[1] === 'pagina' ? 'text/html' : 'text/javascript' }); return r.end(m[1] === 'pagina' ? html(m[2], m[3], u.searchParams.get('marca')) : js(m[2], m[3])); }
  const f = join(RAIZ, decodeURIComponent(u.pathname)); if (!f.startsWith(RAIZ) || !TIPO[extname(f)] || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TIPO[extname(f)] }); r.end(readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
await Promise.all([['perfil', 1080, 1080], ['banner', 2560, 1440]].map(async ([m, w, h]) => { const p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', m, e.message)); await p.goto(`http://127.0.0.1:${srv.address().port}/pagina-${w}-${h}?marca=${m}`); await p.waitForFunction('window.listo', null, { timeout: 50000 });
  writeFileSync(join(m === 'banner' ? D : SAL, m + '.png'), Buffer.from(await p.evaluate(() => document.getElementById('c').toDataURL('image/png').split(',')[1]), 'base64')); console.log(m, 'anchos', await p.evaluate('window.ANCHOS')); }));
await b.close(); srv.close();
