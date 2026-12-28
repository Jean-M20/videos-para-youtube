"""Melodía original, efectos y mezcla con la voz. Todo se sintetiza aquí; no hay audio de terceros.
Crea audio/mezcla.wav y audio/musica.json (nivel por fotograma y la forma de onda que se ve en el surco)."""
import json, subprocess, wave
from pathlib import Path
import numpy as np
D = Path(__file__).parent; SR = 48000; DUR = 60; N = DUR * SR; rng = np.random.default_rng(7); TAU = 2 * np.pi
INI, COMPAS = 15.1, 2.873; BEAT = COMPAS / 4; CONTACTO = 14.95
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def pon(x, t0, s, pan=0.):
    i = int(t0 * SR); n = min(len(s), N - i)
    if n > 0 and i >= 0: x[i:i+n, 0] += s[:n] * np.sqrt((1 - pan) / 2) * 1.414; x[i:i+n, 1] += s[:n] * np.sqrt((1 + pan) / 2) * 1.414
def eje(d): return np.arange(int(d * SR)) / SR
def filtro(x, lo, hi):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6; g = 1 / np.sqrt(1 + (f / hi) ** 6) / np.sqrt(1 + (lo / f) ** 4)
    return np.fft.irfft(F * (g[:, None] if x.ndim > 1 else g), len(x), axis=0)
def piano(m, d, v):  # piano eléctrico por FM
    u = eje(d + .5); f = hz(m); e = np.exp(-u * 1.7) * np.minimum(1, u * 250) * np.clip((d + .5 - u) / .4, 0, 1)
    return v * e * (np.sin(TAU*f*u + 1.3*np.exp(-u*5)*np.sin(TAU*f*u)) + .16*np.exp(-u*9)*np.sin(TAU*f*7*u)) * (1 + .1*np.sin(TAU*4.6*u))
def vibra(m, d, v):  # melodía tipo vibráfono
    u = eje(d + .9); f = hz(m); e = np.exp(-u * 2.1) * np.minimum(1, u * 400) * np.clip((d + .9 - u) / .5, 0, 1)
    return v * e * (np.sin(TAU*f*u) + .32*np.exp(-u*5)*np.sin(TAU*f*4*u) + .1*np.sin(TAU*f*2*u)) * (1 + .16*np.sin(TAU*5.4*u))
def bajo(m, d, v):
    u = eje(d); f = hz(m); return v * np.minimum(1, u*120) * np.clip((d-u)/.06, 0, 1) * np.exp(-u*1.2) * np.tanh(1.6*(np.sin(TAU*f*u) + .35*np.sin(TAU*2*f*u)))
def bombo(v):
    u = eje(.34); f = 48 + 90*np.exp(-u*38); return v*np.sin(TAU*np.cumsum(f)/SR)*np.exp(-u*11)
def ruido(d, k, lo, hi, v): u = eje(d); return v * filtro(rng.standard_normal(len(u)), lo, hi) * np.exp(-u*k)

m = np.zeros((N, 2)); golpes = np.zeros((N, 2))
AC = [(41,[57,60,64,67]), (40,[55,59,62,67]), (38,[53,57,60,64]), (43,[53,57,59,64]), (36,[52,55,59,64]), (45,[55,60,64,67]), (38,[53,57,60,65]), (43,[53,57,60,62])]
MEL = [[(0,76,1),(1,79,.5),(1.5,81,1),(3,79,.8)], [(0,74,1.5),(2,71,.5),(2.5,74,1)], [(0,72,.5),(.5,74,.5),(1,77,1),(2.5,76,1)], [(0,74,2),(2.5,71,.5),(3,72,.5)],
       [(0,76,1),(1.5,79,.5),(2,83,1.5)], [(0,81,1),(1,79,.5),(1.5,76,1.5)], [(.5,77,.5),(1,76,.5),(1.5,74,.5),(2,72,1.5)], [(0,74,1),(1.5,76,.5),(2,79,1.5)]]
for c in range(15):
    t = INI + c * COMPAS; b, ac = AC[c % 8]
    for q, d in [(0, 1.6), (2.5, 1.2)]:
        for i, n in enumerate(ac): pon(m, t + q*BEAT + i*.012, piano(n, d*BEAT, .085), (i-1.5)*.3)
    for q, n, d in [(0,b,1.3),(1.5,b+12,.4),(2,b+7,.9),(3.5,b+(5 if c%2 else 12),.4)]: pon(m, t + q*BEAT, bajo(n, d*BEAT, .19))
    for q, n, d in MEL[c % 8]: pon(m, t + q*BEAT + (.045 if q % 1 else 0), vibra(n, d*BEAT, .15), .15)
    if c:
        for q in (0, 1.75, 2.5): s = bombo(.36); pon(m, t+q*BEAT, s); pon(golpes, t+q*BEAT, s)
        for q in (1, 3): pon(m, t+q*BEAT, ruido(.22, 22, 900, 7000, .32), -.05)
        for q in range(8): pon(m, t+(q/2+(.06 if q%2 else 0))*BEAT, ruido(.07, 60, 6000, 14000, .1 if q%2 else .15), .3)
fin = INI + 15*COMPAS
for i, n in enumerate([48,55,59,64,67,74]): pon(m, fin+i*.035, piano(n, 2.4, .12), (i-2.5)*.2)
pon(m, fin, bajo(36, 1.6, .22)); s = bombo(.38); pon(m, fin, s); pon(golpes, fin, s)
eco = np.zeros_like(m)
for d, g in [(.031,.18),(.047,.15),(.083,.12),(.131,.09),(.19,.06)]: k = int(d*SR); eco[k:] += g*m[:-k, ::-1]
m += eco; tt = np.arange(N)/SR; m *= np.clip((59.95-tt)/.9, 0, 1)[:, None]

def media(y, k): c = np.cumsum(np.pad(y, (k//2+1, k//2))); return (c[k:]-c[:-k])[:len(y)]/k
env = lambda ps: np.interp(tt, *zip(*ps))
voz = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"audio/voz.wav"),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
v = np.zeros(N); v[:min(N,len(voz))] = voz[:N]
nivel = np.sqrt(np.maximum(media(v**2, 4800), 0)); hueco = media((nivel > .02).astype(float), 14400)
grave, fino = filtro(m, 30, 520), filtro(m, 700, 3200)
kg = env([(0,0),(18.2,0),(19.2,1),(23.6,1),(24.6,.25),(28.8,.25),(35.2,.4),(36,0),(60,0)])
kf = env([(0,0),(35,0),(36,1),(43.3,1),(44.4,0),(50.7,0),(52.6,0),(52.8,.8),(53.6,.8),(53.9,0),(60,0)])
mus = m*(1-np.clip(kg+kf,0,1))[:,None] + grave*1.25*kg[:,None] + fino*.55*kf[:,None]
fuerza = env([(0,1),(43.3,.85),(45.2,1.15),(60,1.15)])
mus *= ((1 - .66*np.clip(hueco,0,1))*fuerza)[:,None]

fx = np.zeros((N,2))
c = filtro(rng.standard_normal((N,2)), 400, 5000)*.006; 
for _ in range(620):
    i = rng.integers(0,N-400); a = rng.exponential(.035); c[i:i+300] += (a*rng.standard_normal(300)*np.exp(-np.arange(300)/45))[:,None]*rng.uniform(.4,1,2)
fx += c * env([(0,1.2),(4.6,.9),(5.4,0),(14.9,0),(15,1.5),(17,.8),(35,.7),(36,.25),(45,.25),(55,.5),(57,1),(60,1.2)])[:,None]
def soplo(t0, d, v, a=300, b=2600):
    u = eje(d); s = filtro(rng.standard_normal(len(u)), a, b); pon(fx, t0, v*s*np.sin(np.pi*u/d)**2.2, 0)
for t0,d,g in [(0,1.6,.1),(4.7,.8,.14),(10.7,.8,.12),(17.5,1.3,.26),(28.2,.8,.13),(34.4,.9,.24),(40.5,.8,.22),(45.2,.8,.16),(50.4,.5,.2),(51.4,.5,.16),(52.4,.5,.18),(53.7,.5,.18),(54.8,.9,.2)]: soplo(t0,d,g)
u = eje(6.2); pon(fx, 5.1, .035*(np.sin(TAU*60*u)+.5*np.sin(TAU*120*u)+.25*np.sin(TAU*180*u))*np.clip(u/.6,0,1)*np.clip((6.2-u)/.7,0,1))
pon(fx, CONTACTO, .5*bombo(.7)); pon(fx, CONTACTO, ruido(.12, 45, 300, 4000, .5)); pon(fx, 11.25, ruido(.05,90,900,5000,.35))
for t0 in (39.35, 53.0):  # pulso eléctrico
    u = eje(.5); pon(fx, t0, .06*np.sign(np.sin(TAU*(180+500*u)*u))*np.exp(-u*7)*(.5+.5*np.sin(TAU*47*u)))
for t0,g in [(18.6,.5),(43.4,.55),(45.9,.4)]: u = eje(.9); pon(fx, t0, g*np.sin(TAU*np.cumsum(38+34*np.exp(-u*7))/SR)*np.exp(-u*4.5))

x = v[:,None]*.82 + mus*1.15 + fx; x = np.tanh(x*1.05/.95)*.95; x *= .89/np.abs(x).max()
x[-960:] *= np.linspace(1,.2,960)[:,None]
with wave.open(str(D/"audio/mezcla.wav"),"wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes())
F = 1600; rms = lambda y: np.sqrt((y[:N].reshape(-1,F,2)**2).mean((1,2)))
r = rms(m); g = rms(golpes); i = int((INI+2*COMPAS+.75)*SR); o = filtro(m[:,0],60,900)[i:i+int(.12*SR)][::3]; o /= np.abs(o).max()
(D/"audio/musica.json").write_text(json.dumps({"nivel":[round(float(q),3) for q in r/r.max()],"golpe":[round(float(q),3) for q in g/g.max()],"onda":[round(float(q),3) for q in o]}))
print("fin musica", round(fin,2), "rms musica bajo voz", [round(float(20*np.log10(np.sqrt((mus[a*SR:b*SR]**2).mean())+1e-9)),1) for a,b in [(15,17),(19,23),(25,28),(37,40),(46,50),(57,59)]])
