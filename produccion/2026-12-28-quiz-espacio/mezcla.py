"""Sonido del quiz: voz em_alex + música y efectos propios, todo por código. Usa float32 y trabaja por tramos para gastar poca memoria."""
import json, subprocess, wave
from pathlib import Path
import numpy as np
D=Path(__file__).parent/"audio"; SR=48000; J=json.loads((D/"bloques.json").read_text(encoding="utf-8")); PAL=json.loads((D/"palabras.json").read_text(encoding="utf-8")); DUR=J["dur"]; N=round(DUR*SR); LL=499.0; rng=np.random.default_rng(7)
v=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"voz.wav"),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)[:N]
voz=np.zeros(N,np.float32); voz[:len(v)]=v; mus=np.zeros((N,2),np.float32); fx=np.zeros((N,2),np.float32)
u=lambda d: np.arange(int(d*SR),dtype=np.float32)/SR
def suave(x,k): c=np.cumsum(np.concatenate([np.zeros(k),x])); return (c[k:]-c[:-k])/k
def pon(B,t0,s,g,pan=0.):
    i=int(t0*SR)
    if i<0 or i>=N: return
    s=s[:N-i]; B[i:i+len(s),0]+=s*g*(1-pan); B[i:i+len(s),1]+=s*g*(1+pan)
def barrido(d=.45): q=u(d); k=q/d; r=rng.standard_normal(len(q)); return (suave(r,50)*4*(1-k)+suave(r,8)*1.3*k)*np.sin(np.pi*k)**2
def pop(f=380): q=u(.16); return np.sin(2*np.pi*np.cumsum(f*(1+.9*np.exp(-q*45)))/SR)*np.exp(-q*30)*np.minimum(1,q*600)
def golpe(f=110): q=u(.6); return np.sin(2*np.pi*np.cumsum(48+f*np.exp(-q*26))/SR)*np.exp(-q*7)*np.minimum(1,q*400)
def campana(f,d=1.8): q=u(d); return sum(a*np.sin(2*np.pi*f*m*q)*np.exp(-q*k) for m,a,k in((1,1,3),(2,.35,5),(3.01,.12,8)))*np.minimum(1,q*300)
def tic(f): q=u(.09); return np.sin(2*np.pi*f*q)*np.exp(-q*60)
# música: acordes lentos y arpegio suave; más tensa durante la cuenta
AC=[[146.83,220,293.66,349.23],[116.54,174.61,233.08,293.66],[174.61,261.63,349.23,440],[130.81,196,261.63,329.63]]; COMP=8.0
for n in range(int(DUR/COMP)+1):
    a=AC[n%4]; q=u(COMP+2); e=np.minimum(1,q/2)*np.minimum(1,(COMP+2-q)/2)
    for i,f in enumerate(a): pon(mus,n*COMP,(np.sin(2*np.pi*f/2*q)+.5*np.sin(2*np.pi*f*1.002*q)+.18*np.sin(2*np.pi*f*2*q))*e*(.8+.2*np.sin(2*np.pi*.17*q+i)),.016,(-.4,.3,-.2,.45)[i])
    for k in range(16):
        f=a[(0,2,1,3,2,3,1,2)[k%8]]*(2 if k%8 in(3,5) else 1); q=u(.9); pon(mus,n*COMP+k*.5,np.sin(2*np.pi*f*q+.6*np.sin(2*np.pi*f*2*q)*np.exp(-q*9))*np.exp(-q*5)*np.minimum(1,q*250),.016 if k%4 else .024,.5*np.sin(k*2.1+n))
ini=np.minimum(1,np.arange(N)/SR/1.5); mus*=np.minimum(ini,np.clip((DUR-np.arange(N)/SR)/1.2,0,1))[:,None].astype(np.float32)
for b in J["b"]:
    if b["id"] not in("intro","fin"): pon(fx,b["ini"]-.3,barrido(),.16)
    if b["fase"]=="nivel": pon(fx,b["ini"],golpe(),.3); [pon(fx,b["ini"]+.1+i*.1,campana(f),.045,.3*(i-1)) for i,f in enumerate((293.66,440,587.33))]
    if b["fase"]=="pregunta":
        for i,t in enumerate(b["opT"]): pon(fx,t-.08,pop(330+70*i),.11)
        c=b["cta"]; paso=(b["rev"]-c)/8
        for k in range(8): pon(fx,c+k*paso,tic(880 if k<6 else 1175),.13); pon(fx,c+k*paso,golpe(40),.1+.02*k); pon(fx,c+(k+.5)*paso,tic(660),.05)
        i,j=int(c*SR),int(b["rev"]*SR); mus[i:j]*=.55
        pon(fx,b["rev"],golpe(120),.26)
        for i,f in enumerate((587.33,739.99,880.,1174.66)): pon(fx,b["rev"]+.04+i*.08,campana(f),.055,(-.4,-.1,.2,.4)[i])
def en(id,i): return [p for p in PAL if p["b"]==id and p["tipo"] in "he"][i]["ini"]
for id,i in (("intro",1),("intro",2),("intro",3),("q1",2),("q1",6),("q2",3),("q2",5),("q3",1),("q3",3),("q4",1),("q4",3),("q4",5),("q5",2),("q5",3),("q6",3),("q7",2),("q7",4),("q9",1),("q9",2),("q10",1),("q10",2),("q10",3),("q10",4)): pon(fx,en(id,i)-.3,barrido(.4),.1)
q=u(2.6); pon(fx,.35,barrido(2.2),.2,.3)                                                        # sale el rayo
T0,T1=en("q6",4),en("q6",5)-.2
for i in range(30): pon(fx,T0+(T1-T0)*(i/29)**.75,pop(300+14*i),.07,(i/29-.5))                       # treinta Tierras
rq=next(b["rev"] for b in J["b"] if b["id"]=="q8"); w=u(1.1); r=rng.standard_normal(len(w)); ag=(suave(r,10)*2.2)*np.exp(-w*4)*np.minimum(1,w*60)
pon(fx,rq+.78,ag,.3); pon(fx,rq+.78,golpe(90),.25); pon(fx,en("q8",3)+1.84,ag,.2)                       # chapuzones
q=u(6); s=np.sin(2*np.pi*np.cumsum(90+260*(q/6)**3)/SR)*(q/6)**2; pon(fx,LL-6,s,.09); pon(fx,LL,golpe(140),.5) # llega
for i,f in enumerate((293.66,440,587.33,739.99,880.,1174.66)): pon(fx,LL+.02+i*.05,campana(f,3),.06,(-.5,-.3,-.1,.1,.3,.5)[i])
env=np.clip(suave(np.abs(voz),7200)*9,0,1)[:,None].astype(np.float32)
x=voz[:,None]*.86+fx*(1-.4*env)+mus*(1-.45*env); x=np.tanh(x*2.1)/np.tanh(2.1)*.86; x*=min(1,.89/np.abs(x).max())
# cierre aprobado (5 s), con el volumen igualado al del video
c=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(D/"../../../herramientas/cierre/audio/mezcla.wav"),"-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32).reshape(-1,2)[:5*SR]
rms=lambda z: np.sqrt(np.mean(z[np.abs(z)>.03]**2)); c=np.clip(c*np.clip(rms(x)/rms(c),.5,1.6),-.89,.89); x=np.concatenate([x,c,np.zeros((5*SR-len(c),2),np.float32)])
with wave.open(str(D/"mezcla.wav"),"wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes())
print("mezcla",round(len(x)/SR,2),"s, pico",round(float(np.abs(x).max()),3))
