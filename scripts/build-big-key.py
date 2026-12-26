"""The gold digital key, big and laid on its side. Same art and same proportions as the animated key (never stretched).
Run: python3 scripts/build-big-key.py  ->  public/images/side/big-key.webp"""
import base64, io, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parent.parent
d = json.loads((ROOT / 'public/lottie/digital-key.json').read_text())
art = Image.open(io.BytesIO(base64.b64decode(d['assets'][0]['p'].split(',')[1]))).convert('RGBA')
art = art.resize((art.width * 2, art.height * 2), Image.LANCZOS)
a = np.asarray(art).astype('float32'); a[..., :3] *= a[..., 3:] / 255  # so turning it leaves no pale edges
k = Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').rotate(41.5, expand=True, resample=Image.BICUBIC)
k = ImageOps.flip(k.rotate(90, expand=True)); k = k.crop(k.getbbox())
o = np.asarray(k).astype('float32'); al = np.maximum(o[..., 3:], 1) / 255; o[..., :3] = (o[..., :3] / al).clip(0, 255)
o = Image.fromarray(o.astype('uint8'), 'RGBA')
o.save(ROOT / 'public/images/side/big-key.webp', quality=92, method=6); print(o.size)
