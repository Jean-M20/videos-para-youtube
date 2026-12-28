"""Genera la voz de un guion con Kokoro (em_alex, la voz del canal): una línea por escena, medida frase por frase.
Uso: herramientas/voz/kokoro/venv/Scripts/python.exe generar_voz.py <voz.txt> <carpeta_salida> [velocidad]
Mismo formato que el generador de Piper: [segundos] fija una pausa, por ejemplo: ¿Y el aire? [0.4] Estorba.
Crea voz.wav, tiempos.json y tiempos.js."""
import json, os, re, sys, wave
from pathlib import Path
os.environ["HF_HUB_OFFLINE"] = "1"  # todo está descargado; no se conecta a internet
import numpy as np
from kokoro import KModel, KPipeline
from misaki.espeak import EspeakG2P

texto, salida = Path(sys.argv[1]), Path(sys.argv[2])
velocidad = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
VOZ, SR, INICIO, PAUSA_FRASE, PAUSA_ESCENA = "em_alex", 24000, 0.12, 0.28, 0.45
M, R = Path(__file__).parent / "modelos", "hexgrad/Kokoro-82M"
salida.mkdir(parents=True, exist_ok=True)
modelo = KModel(repo_id=R, config=str(M / "config.json"), model=str(M / "kokoro-v1_0.pth")).eval()
tubo = KPipeline(lang_code="e", repo_id=R, model=modelo)
tubo.g2p = EspeakG2P(language="es-419")  # pronunciación latina, no la z de España
sil = lambda s: np.zeros(int(s * SR), np.float32)

def decir(frase):
    a = np.concatenate([r.audio.numpy() for r in tubo(frase, voice=str(M / "voices" / f"{VOZ}.pt"), speed=velocidad)])
    nz = np.where(np.abs(a) > 0.01)[0]
    return a[max(0, nz[0] - 300):nz[-1] + 900]

partes, escenas, t = [sil(INICIO)], [], INICIO
for linea in (l.strip() for l in texto.read_text(encoding="utf-8").splitlines() if l.strip()):
    frases, pausa = [], 0.0
    for p, f in re.findall(r"\[([\d.]+)\]|([^\[\]]+?[.?!])(?=\s|$)", linea):
        if p: pausa = float(p); continue
        if frases:
            partes.append(sil(pausa)); t += pausa
        a = decir(f.strip()); d = len(a) / SR
        frases.append({"ini": round(t, 3), "fin": round(t + d, 3), "texto": f.strip()})
        partes.append(a); t += d; pausa = PAUSA_FRASE
    escenas.append(frases)
    partes.append(sil(PAUSA_ESCENA)); t += PAUSA_ESCENA
x = np.concatenate(partes[:-1])
x = x / np.abs(x).max() * 0.89  # Kokoro sale bajo: sube toda la toma por igual, sin saturar
with wave.open(str(salida / "voz.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())
j = json.dumps(escenas, ensure_ascii=False, indent=1)
(salida / "tiempos.json").write_text(j, encoding="utf-8")
(salida / "tiempos.js").write_text("window.VOZ = " + j + ";\n", encoding="utf-8")
for e in escenas:
    for f in e: print(f["ini"], f["fin"], f["texto"])
