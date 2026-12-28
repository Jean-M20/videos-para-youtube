import json,subprocess,sys
from pathlib import Path
import numpy as np
A=Path(__file__).parent/'audio'
def lee(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',str(f),'-ac','1','-ar','48000','-f','f32le','-'],capture_output=True).stdout,np.float32)
m=lee(A/'mezcla.wav'); V=[f for e in json.loads((A/'tiempos.json').read_text(encoding='utf-8')) for f in e]; db=lambda x:20*np.log10(np.sqrt(np.mean(x**2))+1e-9)
for i,f in enumerate(V):
    a=m[int(f['ini']*48000):int(f['fin']*48000)]; fin=V[i+1]['ini'] if i+1<len(V) else 26.733; b=m[int((f['fin']+.05)*48000):int((fin-.03)*48000)]
    print(f"{db(a):6.1f} voz | {db(b):6.1f} pausa | {f['texto']}")
