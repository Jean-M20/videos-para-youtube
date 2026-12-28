"""Genera la voz de un guion con Piper: una línea por escena, medida frase por frase.
Uso: python generar_voz.py <voz.txt> <carpeta_salida> [length_scale]
Una pausa entre frases se fija con [segundos], por ejemplo: ¿Y el aire? [0.4] Estorba.
Crea voz.wav y tiempos.json (y tiempos.js para la página de animación)."""
import json, re, sys, wave
from pathlib import Path
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

texto, salida = Path(sys.argv[1]), Path(sys.argv[2])
escala = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
INICIO, PAUSA_FRASE, PAUSA_ESCENA = 0.12, 0.28, 0.45
salida.mkdir(parents=True, exist_ok=True)
voz = PiperVoice.load(Path(__file__).parent / "modelos" / "es_MX-claude-high.onnx")
sr = voz.config.sample_rate
sil = lambda s: np.zeros(int(s * sr), np.int16)

def decir(frase):
    a = np.concatenate([c.audio_int16_array for c in voz.synthesize(frase, SynthesisConfig(length_scale=escala))])
    nz = np.where(np.abs(a.astype(np.int32)) > 300)[0]
    return a[max(0, nz[0] - 300):nz[-1] + 900]

partes, escenas, t = [sil(INICIO)], [], INICIO
for linea in (l.strip() for l in texto.read_text(encoding="utf-8").splitlines() if l.strip()):
    trozos = re.findall(r"\[([\d.]+)\]|([^\[\]]+?[.?!])(?=\s|$)", linea)
    frases, pausa = [], 0.0
    for p, f in trozos:
        if p: pausa = float(p); continue
        if frases:
            partes.append(sil(pausa)); t += pausa
        a = decir(f.strip()); d = len(a) / sr
        frases.append({"ini": round(t, 3), "fin": round(t + d, 3), "texto": f.strip()})
        partes.append(a); t += d; pausa = PAUSA_FRASE
    escenas.append(frases)
    partes.append(sil(PAUSA_ESCENA)); t += PAUSA_ESCENA
with wave.open(str(salida / "voz.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(np.concatenate(partes[:-1]).tobytes())
j = json.dumps(escenas, ensure_ascii=False, indent=1)
(salida / "tiempos.json").write_text(j, encoding="utf-8")
(salida / "tiempos.js").write_text("window.VOZ = " + j + ";\n", encoding="utf-8")
for e in escenas:
    for f in e: print(f["ini"], f["fin"], f["texto"])
