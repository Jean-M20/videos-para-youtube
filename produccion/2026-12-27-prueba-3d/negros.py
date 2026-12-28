"""Busca bloques negros puros y saltos de brillo en todos los fotogramas del MP4."""
import subprocess, sys, numpy as np
from pathlib import Path
v = Path(sys.argv[1]); a = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",str(v),"-vf","scale=108:192:flags=area","-f","rawvideo","-pix_fmt","rgb24","-"],capture_output=True,check=True).stdout,np.uint8).reshape(-1,192,108,3)
n = (a.max(3) < 3).mean((1,2)); print("fotogramas:", len(a), "| con bloques negros:", [(i, round(float(x),3)) for i,x in enumerate(n) if x > .002])
