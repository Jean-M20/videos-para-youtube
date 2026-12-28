// Añade el cierre de suscripción (5 s) al final de un video vertical 1080x1920 a 30 fps.
// node herramientas/cierre/anadir.mjs <video.mp4> <salida.mp4>
// La lupa se abre sobre el último fotograma del video. El volumen del cierre se iguala al del video.
import { spawnSync } from 'node:child_process'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { existsSync } from 'node:fs';
const D = dirname(fileURLToPath(import.meta.url)), [ent, sal] = process.argv.slice(2);
if (!ent || !sal || !existsSync(ent) || resolve(ent).toLowerCase() === resolve(sal).toLowerCase()) { console.error('Uso: node anadir.mjs <video.mp4> <salida.mp4> (archivos distintos)'); process.exit(1); }
const corre = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status) { console.error(r.stderr); process.exit(1); } return r; };
const s = JSON.parse(corre('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,width,height,r_frame_rate,nb_read_packets', '-of', 'json', ent]).stdout).streams, v = s.find(x => x.codec_type === 'video');
if (v?.width !== 1080 || v.height !== 1920 || v.r_frame_rate !== '30/1' || !s.some(x => x.codec_type === 'audio')) { console.error('El video debe ser 1080x1920, 30 fps y tener audio.'); process.exit(1); }
const vol = f => +corre('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']).stderr.match(/I:\s+(-?[\d.]+) LUFS/)[1];
const N = +v.nb_read_packets, E = 14, mez = join(D, 'audio/mezcla.wav'), g = Math.max(-6, Math.min(5, vol(ent) - vol(mez)));
corre('ffmpeg', ['-y', '-v', 'error', '-i', ent, '-i', join(D, 'cierre.mp4'), '-framerate', '30', '-i', join(D, 'entrada/%02d.png'), '-i', mez, '-filter_complex',
  `[0:v]setpts=N/30/TB,tpad=stop=${E}:stop_mode=clone[b];[2:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,setpts=(N+${N})/30/TB[l];[b][l]overlay=eof_action=pass:format=yuv420,format=yuv420p,setsar=1[x];[1:v]trim=start_frame=${E},setpts=PTS-STARTPTS,setsar=1[y];[x][y]concat=n=2:v=1,fps=30[v];` +
  `[0:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${N / 30}[p];[3:a]volume=${g}dB,alimiter=limit=.89:level=0,aresample=48000,aformat=channel_layouts=stereo[q];[p][q]concat=n=2:v=0:a=1[a]`,
  '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-profile:v', 'high', '-color_range', 'tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', sal]);
console.log(`${sal}: ${N} + 150 fotogramas = ${((N + 150) / 30).toFixed(1)} s | ajuste de volumen del cierre: ${g.toFixed(1)} dB`);
