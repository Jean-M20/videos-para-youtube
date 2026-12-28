"""Genera una frase con las tres voces españolas de Kokoro.
Uso: python muestras.py <carpeta_salida> "<texto>" """
import sys, time
from pathlib import Path
import numpy as np, soundfile as sf
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline
from misaki.espeak import EspeakG2P
R = "hexgrad/Kokoro-82M"
B = Path(__file__).parent / "modelos"
f = lambda n: hf_hub_download(R, n, local_dir=B)
salida, texto = Path(sys.argv[1]), sys.argv[2]
salida.mkdir(parents=True, exist_ok=True)
modelo = KModel(repo_id=R, config=f("config.json"), model=f("kokoro-v1_0.pth")).eval()
p = KPipeline(lang_code="e", repo_id=R, model=modelo)
p.g2p = EspeakG2P(language="es-419")  # seseo latino, no la z de España
for v in ("ef_dora", "em_alex", "em_santa"):
    ruta = f(f"voices/{v}.pt"); t = time.time()
    rs = list(p(texto, voice=str(ruta)))
    a = np.concatenate([r.audio.numpy() for r in rs])
    sf.write(salida / f"{v}.wav", a, 24000)
    print(v, f"{len(a)/24000:.2f}s de audio en {time.time()-t:.1f}s", rs[0].phonemes)
