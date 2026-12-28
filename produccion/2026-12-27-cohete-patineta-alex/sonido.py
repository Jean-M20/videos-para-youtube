"""Efectos sintetizados (sin audio de terceros) y mezcla con la voz. Los tiempos salen de tiempos.json."""
import json, subprocess, wave
from pathlib import Path
import numpy as np
A = Path(__file__).parent / "audio"; SR = 48000; DUR = 802 / 30; N = int(DUR * SR)
V = json.loads((A / "tiempos.json").read_text(encoding="utf-8")); rng = np.random.default_rng(7)
S = [0] + [e[0]["ini"] - .25 for e in V[1:]]; ini = lambda i, k: V[i][k]["ini"]
corte = V[0][0]["fin"] - .62; salto = ini(1, 1) + .12; morf = S[2] - .1; motor = S[2] + .75
t = np.arange(N) / SR; L = np.zeros(N); R = np.zeros(N)
def ruido(n, lo, hi):                       # ruido filtrado por bandas, con bordes suaves
    f = np.fft.rfftfreq(n, 1 / SR); X = np.fft.rfft(rng.standard_normal(n))
    X *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4); x = np.fft.irfft(X, n); return x / (np.std(x) + 1e-9) * .25
def pon(x, a, g=1., pan=0.):
    i = int(a * SR); 
    if i < 0: x = x[-i:]; i = 0
    x = x[:max(0, N - i)]; L[i:i + len(x)] += x * g * (1 - max(0, pan)); R[i:i + len(x)] += x * g * (1 + min(0, pan))
def env(*p): return np.interp(t, [a for a, _ in p], [b for _, b in p])
# motor: encendido al inicio, corte seco, vuelve con el gas y enlaza con el comienzo
e = env((0, .8), (corte, .8), (corte + .03, 0), (motor, 0), (motor + .15, .9), (motor + 1, .6), (ini(2, 1), .7), (ini(2, 1) + .4, 1), (S[3], 1), (S[3] + .4, .75), (S[4], .75), (S[4] + .5, .45), (ini(4, 2), .45), (ini(4, 2) + .7, .95), (S[5] + .6, .7), (DUR, .8))
rug = ruido(N, 35, 170) + .35 * ruido(N, 200, 900); L += rug * e * .5; R += np.roll(rug, 400) * e * .5
# aire: viento que desaparece de golpe
v = ruido(N, 500, 2600) * (1 + .4 * np.sin(2 * np.pi * .9 * t)) * env((S[4] + .1, 0), (S[4] + .7, 1), (ini(4, 1), 1.5), (ini(4, 2) + .1, 1.5), (ini(4, 2) + .8, 0)); L += v * .16; R += np.roll(v, 900) * .16
def soplo(d, lo, hi, pico=.5):
    n = int(d * SR); u = np.arange(n) / n; return ruido(n, lo, hi) * np.where(u < pico, (u / pico) ** 2, ((1 - u) / (1 - pico)) ** 2)
def golpe(f0, f1, d):
    n = int(d * SR); u = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-u * 28); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u * 5 / d) * np.minimum(1, u * 400)
pon(soplo(.8, 200, 1500), S[1] - .15, .55)                                  # la cámara baja
pon(soplo(.45, 500, 3500, .25), salto - .04, .7, -.4)                       # salto
n = int((morf - salto) * SR); u = np.arange(n) / SR; clic = 1 + .7 * (np.sin(2 * np.pi * np.cumsum(17 * np.exp(-u * 1.2)) / SR) > .6)
pon(ruido(n, 180, 1100) * clic * np.minimum(1, u * 20) * np.exp(-u * 1.3), salto, .75, .5)     # ruedas
pon(golpe(170, 65, .3), salto + .62, .6, -.4)                               # cae de pie
pon(soplo(.9, 250, 4000, .65), morf, .6); pon(golpe(150, 45, .6), motor, .75)      # transformación y encendido
pon(soplo(.6, 400, 3000), S[3] - .1, .5); pon(soplo(.5, 400, 2500), S[4] - .2, .45)  # lupa
for a, pan in ((ini(3, 0) + .45, -.35), (ini(3, 1) + .45, .35)): pon(golpe(190, 52, .55), a, 1., pan); pon(soplo(.12, 900, 5000, .05), a, .5, pan)
pon(golpe(120, 60, .35), ini(4, 1) - .05, .7); pon(golpe(190, 52, .6), ini(5, 0) + 1.5, .95)
x = np.stack([L, R], 1); x *= .5 / np.max(np.abs(x))
with wave.open(str(A / "efectos.wav"), "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(A / "voz.wav"), "-i", str(A / "efectos.wav"), "-filter_complex",
  f"[0]aresample=48000,volume=7dB,highpass=f=75,equalizer=f=3000:t=q:w=1.2:g=2,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2,volume=1.5,apad=whole_dur={DUR},asplit[v][k];"
  "[1]volume=2.0[e];[e][k]sidechaincompress=threshold=0.03:ratio=3:attack=20:release=260[d];[v][d]amix=inputs=2:normalize=0:duration=first,"
  f"loudnorm=I=-14:TP=-1.5:LRA=9,aresample=48000,atrim=0:{DUR}[o]", "-map", "[o]", "-ac", "2", str(A / "mezcla.wav")], check=True)
