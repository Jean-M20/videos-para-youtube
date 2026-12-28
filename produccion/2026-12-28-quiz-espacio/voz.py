"""Voz del quiz (em_alex) + tiempos de cada palabra y de cada fase. La llegada del rayo queda en el segundo 499,0 exacto."""
import hashlib, json, os, sys, time, wave
from pathlib import Path
os.environ["HF_HUB_OFFLINE"]="1"
import numpy as np
D=Path(__file__).parent; M=D/"../../herramientas/voz/kokoro/modelos"; R="hexgrad/Kokoro-82M"; SR=24000; LLEGA=499.0; CUENTA=8.0
CL=D/"audio/clips"; CL.mkdir(exist_ok=True)
modelo=tubo=None
def carga():
    global modelo,tubo
    if modelo: return
    from kokoro import KModel, KPipeline
    from misaki.espeak import EspeakG2P
    import torch; torch.set_num_threads(4)
    modelo=KModel(repo_id=R,config=str(M/"config.json"),model=str(M/"kokoro-v1_0.pth")).eval(); tubo=KPipeline(lang_code="e",repo_id=R,model=modelo); tubo.g2p=EspeakG2P(language="es-419")
def decir(txt):
    if "borrador" in sys.argv: w=txt.split(); L=.35+len(txt)/15.5; c=np.cumsum([0]+[len(x)+1 for x in w])/sum(len(x)+1 for x in w)*L; return np.zeros(int(L*SR)),w,[[c[k],c[k+1]] for k in range(len(w))]
    c=CL/(hashlib.md5(txt.encode()).hexdigest()+".npz")
    if c.exists(): z=np.load(c); return z["a"],txt.split(),z["g"].tolist()
    carga(); t0=time.time(); a,w,g=genera(txt); np.savez(c,a=a,g=np.array(g)); print(round(time.time()-t0,1),"s",txt,flush=True); return a,w,g
def genera(txt):
    rs=list(tubo(txt,voice=str(M/"voices/em_alex.pt"))); assert len(rs)==1,txt
    r=rs[0]; a=r.audio.numpy(); nz=np.where(np.abs(a)>.01)[0]; i0=max(0,nz[0]-300); ini=i0/SR
    fon=[p for p in r.phonemes if p in modelo.vocab]; d=r.pred_dur.numpy()*.025; t=d[0]; g=[]; act=None
    for p,x in zip(fon,d[1:]):
        if p==" ": act=None
        elif p not in "¿?.,:;!¡":
            if act is None: act=[t,t]; g.append(act)
            act[1]=t+x
        t+=x
    w=txt.split(); a=a[i0:nz[-1]+900]; g=[[max(0,p-ini),q-ini] for p,q in g]
    if len(g)!=len(w):   # espeak unió palabras: reparte el tiempo por letras
        print("reparto:",len(w),len(g),txt); L=len(a)/SR; c=np.cumsum([0]+[len(x)+1 for x in w])/sum(len(x)+1 for x in w)*L; g=[[c[k],c[k+1]] for k in range(len(w))]
    return a,w,g
G=json.loads((D/"guion.json").read_text(encoding="utf-8")); memo={}
def di(x): memo.setdefault(x,None); memo[x]=memo[x] or decir(x); return memo[x]
def monta(extra):
    t=.15; F=[]; B=[]; cola=[]
    def frase(x,tipo,b):
        nonlocal t
        a,w,g=di(x); F.append(dict(ini=round(t,3),fin=round(t+len(a)/SR,3),tipo=tipo,b=b,palabras=w,tiempos=[[round(t+p,3),round(t+q,3)] for p,q in g])); cola.append((t,a)); t+=len(a)/SR
    for s in G:
        b=dict(id=s["id"],fase=s["fase"],ini=round(t,3)); i=s["id"]
        if s["fase"]=="llegada": print("holgura antes de la llegada:",round(LLEGA-t,2)); t=LLEGA+.25; b["ini"]=LLEGA
        if s["fase"]=="nivel": t+=.5
        for x in s["t"]: frase(x,"q" if s["fase"]=="pregunta" else "h",i); t+=.34
        if s["fase"]=="pregunta":
            b.update(ok=s["ok"],texto=" ".join(s["t"]),op=s["op"],opT=[]); t+=.2
            for n,o in enumerate(s["op"]): b["opT"].append(round(t,3)); frase("ABC"[n]+": "+o[0].lower()+o[1:] if o.split()[0].strip(",.") not in("Mercurio","Venus","Marte","Saturno","Neptuno","Júpiter") else "ABC"[n]+": "+o,"o",i); t+=.32
            t+=.1; b["cta"]=round(t,3); t+=CUENTA; b["rev"]=round(t,3); t+=.55
            for x in s["exp"]: frase(x,"e",i); t+=.34+extra
            t+=.55
        else: t+=.35
        b["fin"]=round(t,3); B.append(b)
    return t,F,B,cola
n=[x for x in sys.argv[1:] if x!="borrador"]; e=float(n[0]) if n else 0
t,F,B,cola=monta(e); dur=round((t+1.2)*30)/30
if "borrador" not in sys.argv:
  x=np.zeros(int((dur+.1)*SR),np.float32)
  for i,a in cola: k=int(i*SR); x[k:k+len(a)]+=a
  x=x/np.abs(x).max()*.89
  with wave.open(str(D/"audio/voz.wav"),"wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype("<i2").tobytes())
(D/"audio/palabras.json").write_text(json.dumps(F,ensure_ascii=False),encoding="utf-8"); (D/"audio/bloques.json").write_text(json.dumps(dict(dur=dur,b=B),ensure_ascii=False,indent=1),encoding="utf-8")
print("dur",dur); [print(b["id"],b["ini"],b.get("rev",""),b["fin"]) for b in B]
