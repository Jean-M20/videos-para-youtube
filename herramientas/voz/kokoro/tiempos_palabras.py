"""Tiempo real de cada palabra, según las duraciones que predice Kokoro para la misma voz y el mismo texto.
Uso: herramientas/voz/kokoro/venv/Scripts/python.exe tiempos_palabras.py <tiempos.json> <palabras.json>"""
import json, os, sys
from pathlib import Path
os.environ["HF_HUB_OFFLINE"] = "1"
import numpy as np
from kokoro import KModel, KPipeline
from misaki.espeak import EspeakG2P
M, R = Path(__file__).parent / "modelos", "hexgrad/Kokoro-82M"
modelo = KModel(repo_id=R, config=str(M / "config.json"), model=str(M / "kokoro-v1_0.pth")).eval()
tubo = KPipeline(lang_code="e", repo_id=R, model=modelo); tubo.g2p = EspeakG2P(language="es-419")
sal = []
for escena in json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")):
    for f in escena:
        rs = list(tubo(f["texto"], voice=str(M / "voices" / "em_alex.pt"))); assert len(rs) == 1
        r = rs[0]; a = r.audio.numpy(); ini = max(0, np.where(np.abs(a) > .01)[0][0] - 300) / 24000
        fon = [p for p in r.phonemes if p in modelo.vocab]; d = r.pred_dur.numpy() * .025; assert len(d) == len(fon) + 2
        t, grupos, act = d[0], [], None
        for p, x in zip(fon, d[1:]):
            if p == " ": act = None
            elif p not in "¿?.,:;!¡":
                if act is None: act = [t, t]; grupos.append(act)
                act[1] = t + x
            t += x
        w = f["texto"].split()
        print(len(w), len(grupos), round(f["fin"] - f["ini"], 3), f["texto"])
        sal.append({"ini": f["ini"], "fin": f["fin"], "n": len(grupos), "palabras": w, "tiempos": [[round(float(f["ini"] + q - ini), 3) for q in g] for g in grupos]})
Path(sys.argv[2]).write_text(json.dumps(sal, ensure_ascii=False, indent=1), encoding="utf-8")
