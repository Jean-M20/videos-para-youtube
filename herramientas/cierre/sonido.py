"""Mezcla del cierre: voz em_alex desde 0,5 s y efectos propios. Crea audio/mezcla.wav (5 s, 48 kHz, estéreo)."""
import json, subprocess, wave
from pathlib import Path
import numpy as np
D = Path(__file__).parent; SR = 48000; N = 5 * SR; V0 = .5
v = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"audio/voz.wav"),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
x = np.zeros((N, 2)); i = int(V0*SR); x[i:i+len(v)] += v[:N-i, None] * .8
T2 = json.loads((D/"audio/palabras.json").read_text(encoding="utf-8"))[1]["tiempos"][0][0] + V0
rng = np.random.default_rng(5)
def pon(t0, s, g, pan=0.):
    i = int(t0*SR); s = s[:N-i]; x[i:i+len(s)] += s[:,None]*g*np.array([1-pan, 1+pan])
n = int(.55*SR); u = np.arange(n)/SR; r = rng.standard_normal(n); lento = np.convolve(r, np.ones(40)/40, "same"); k = u/.55
pon(0, (lento*3*(1-k) + (r-np.convolve(r,np.ones(6)/6,"same"))*k*.5)*np.sin(np.pi*k)**1.5, .10)   # la lupa se abre
def pop(t0, f, g): u = np.arange(int(.16*SR))/SR; pon(t0, np.sin(2*np.pi*np.cumsum(f*(1+.9*np.exp(-u*45)))/SR)*np.exp(-u*30)*np.minimum(1,u*600), g)
pop(.22, 300, .16); pop(T2+.25, 420, .14)
def nota(t0, f, g, pan): u = np.arange(int(1.5*SR))/SR; pon(t0, sum(a*np.sin(2*np.pi*f*m*u)*np.exp(-u*d) for m,a,d in ((1,1,3.2),(2,.35,5),(3.01,.12,8)))*np.minimum(1,u*300), g, pan)
for j, f in enumerate((587.33, 739.99, 880.0, 1174.66)): nota(T2 + 1.78 + j*.09, f, .07, (-.4,-.1,.2,.4)[j])  # campanitas después de «Curiosópatas»
x[-int(.08*SR):] *= np.linspace(1,0,int(.08*SR))[:,None]; x = np.clip(x, -.89, .89)
with wave.open(str(D/"audio/mezcla.wav"),"wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes())
