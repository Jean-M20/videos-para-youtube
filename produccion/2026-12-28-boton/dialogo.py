"""Voz de un diálogo con Kokoro. A = astronauta (em_alex), V = Voltio (ayudante).
Uso: herramientas/voz/kokoro/venv/Scripts/python.exe dialogo.py <voz_ayudante> <tono> <salida.wav>
tono > 1 sube la voz del ayudante. Crea también <salida>.json con el tiempo de cada línea."""
import json, os, sys, wave
from pathlib import Path
os.environ["HF_HUB_OFFLINE"] = "1"
import numpy as np
from kokoro import KModel, KPipeline
from misaki.espeak import EspeakG2P
aqui = Path(__file__).parent
M, R, SR = aqui.parents[1] / "herramientas/voz/kokoro/modelos", "hexgrad/Kokoro-82M", 24000
ayud, tono, salida = sys.argv[1], float(sys.argv[2]), Path(sys.argv[3])
modelo = KModel(repo_id=R, config=str(M / "config.json"), model=str(M / "kokoro-v1_0.pth")).eval()
tubo = KPipeline(lang_code="e", repo_id=R, model=modelo)
tubo.g2p = EspeakG2P(language="es-419")
def decir(txt, voz, vel, tono=1.0):
    a = np.concatenate([r.audio.numpy() for r in tubo(txt, voice=str(M / "voices" / f"{voz}.pt"), speed=vel / tono)])
    nz = np.where(np.abs(a) > 0.01)[0]
    a = a[max(0, nz[0] - 300):nz[-1] + 900]
    if tono != 1: a = np.interp(np.arange(0, len(a) - 1, tono), np.arange(len(a)), a).astype(np.float32)
    return a / np.sqrt(np.mean(a ** 2)) * 0.1  # ambas voces al mismo volumen
t, partes, tiempos = 0.12, [np.zeros(int(0.12 * SR), np.float32)], []
for l in (aqui / "dialogo.txt").read_text(encoding="utf-8").splitlines():
    if not l.strip(): continue
    q, txt = l.split("|", 1)
    a = decir(txt, "em_alex", 1.05) if q == "A" else decir(txt, ayud, 1.1, tono)
    d = len(a) / SR
    tiempos.append({"quien": q, "ini": round(t, 2), "fin": round(t + d, 2), "texto": txt})
    partes += [a, np.zeros(int(0.25 * SR), np.float32)]; t += d + 0.25
x = np.concatenate(partes); x = x / np.abs(x).max() * 0.89
with wave.open(str(salida), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())
salida.with_suffix(".json").write_text(json.dumps(tiempos, ensure_ascii=False, indent=1), encoding="utf-8")
for f in tiempos: print(f["quien"], f["ini"], f["fin"], f["texto"])
