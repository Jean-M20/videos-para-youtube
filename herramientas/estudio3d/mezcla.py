"""Mezcla de un video: voz em_alex + fondo suave + efectos propios, todo por código.
Uso: herramientas/voz/kokoro/venv/Scripts/python.exe mezcla.py <carpeta>. Lee audio/eventos.json: {"dur":s,"acorde":[Hz],"ev":[[t,tipo,volumen,extra]]}"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
D = Path(sys.argv[1])/"audio"; SR = 48000; J = json.loads((D/"eventos.json").read_text(encoding="utf-8")); N = round(J["dur"]*SR); T = np.arange(N)/SR
v = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"voz.wav"),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)[:N]
voz = np.zeros(N); voz[:len(v)] = v; rng = np.random.default_rng(11); fx = np.zeros((N,2))
def suave(x, k): c = np.cumsum(np.concatenate([np.zeros(k), x])); return (c[k:]-c[:-k])/k
def pon(t0, s, g, pan=0.):
    i = max(0, int(t0*SR)); s = s[:max(0,N-i)]; fx[i:i+len(s)] += s[:,None]*g*np.array([1-pan,1+pan])
def u(d): return np.arange(int(d*SR))/SR
def barrido(x=None): d = x or .5; q = u(d); k = q/d; r = rng.standard_normal(len(q)); return (suave(r,50)*4*(1-k)+suave(r,8)*1.3*k)*np.sin(np.pi*k)**2
def pop(x=None): q = u(.16); return np.sin(2*np.pi*np.cumsum((x or 380)*(1+.9*np.exp(-q*45)))/SR)*np.exp(-q*30)*np.minimum(1,q*600)
def burbuja(x=None): q = u(.22); return np.sin(2*np.pi*np.cumsum((x or 260)*(1+1.6*(q/.22)**2))/SR)*np.sin(np.pi*q/.22)**.7
def golpe(x=None): q = u(.5); return np.sin(2*np.pi*np.cumsum(48+(x or 110)*np.exp(-q*26))/SR)*np.exp(-q*8)*np.minimum(1,q*400)
def campana(x=None): q = u(1.6); f = x or 880; return sum(a*np.sin(2*np.pi*f*m*q)*np.exp(-q*d) for m,a,d in ((1,1,3),(2,.35,5),(3.01,.12,8)))*np.minimum(1,q*300)
def zumbido(x=None): d = x or 2; q = u(d); return (np.sin(2*np.pi*110*q)+.5*np.sin(2*np.pi*220.7*q)+.3*np.sin(2*np.pi*331*q)*np.sin(2*np.pi*5*q))*np.sin(np.pi*q/d)**.6*.5
def soplo(x=None): d = x or 1.2; q = u(d); r = rng.standard_normal(len(q)); return (r-suave(r,5))*.35*np.sin(np.pi*q/d)**.8 + suave(r,14)*1.2*np.sin(np.pi*q/d)
def piedra(x=None): d = x or 1.; q = u(d); r = suave(rng.standard_normal(len(q)),90)*7; return r*(.5+.5*np.abs(np.sin(2*np.pi*9*q)))*np.sin(np.pi*q/d)
def tic(x=None): q = u(.05); return np.sin(2*np.pi*(x or 2100)*q)*np.exp(-q*110)
F = {k: globals()[k] for k in ("barrido","pop","burbuja","golpe","campana","zumbido","soplo","piedra","tic")}
for e in J["ev"]: pon(e[0], F[e[1]](e[3] if len(e) > 3 else None), e[2], .25*np.sin(e[0]*7))
fondo = np.zeros((N,2))
for i, f in enumerate(J["acorde"]):
    for c, d in ((0,-.35),(1,.35)): fondo[:,c] += np.sin(2*np.pi*(f+d)*T+i)*(.6+.4*np.sin(2*np.pi*(.07+.023*i)*T+i*1.7))/(1+i*.35)
fondo += np.stack([suave(rng.standard_normal(N),220),suave(rng.standard_normal(N),220)],1)*2.5; fondo *= (np.minimum(1,T/.6)*np.minimum(1,(J["dur"]-T)/.5))[:,None]*.018
env = np.clip(suave(np.abs(voz),4800)*9,0,1)[:,None]; x = voz[:,None]*.86 + fx*(1-.45*env) + fondo*(1-.4*env); x = np.tanh(x*1.05)/np.tanh(1.05)*.92; x *= min(1,.89/np.abs(x).max())
with wave.open(str(D/"mezcla.wav"),"wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes())
