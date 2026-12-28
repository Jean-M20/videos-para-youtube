"""Primeros 8 s de la mezcla original (em_alex + efectos propios) con el paso y la caída sobre la tabla."""
import subprocess, wave
from pathlib import Path
import numpy as np
D = Path(__file__).parent; SR = 48000; N = 8 * SR
x = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"mezcla-original.wav"),"-t","8","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32).reshape(-1,2)[:N].copy()
rng = np.random.default_rng(3)
def golpe(t0, f0, f1, d, g, ruido):
    n = int(d*SR); u = np.arange(n)/SR; f = f1+(f0-f1)*np.exp(-u*30)
    s = np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-u*6/d) + ruido*np.convolve(rng.standard_normal(n),np.ones(8)/8,"same")*np.exp(-u*45)
    i = int(t0*SR); x[i:i+n] += (s*np.minimum(1,u*500)*g)[:,None]
golpe(3.84, 130, 60, .2, .07, .8); golpe(4.30, 210, 75, .3, .16, 1.4)
x[-int(.12*SR):] *= np.linspace(1,0,int(.12*SR))[:,None]
with wave.open(str(D/"mezcla.wav"),"wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-.89,.89)*32767).astype("<i2").tobytes())
