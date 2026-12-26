"""The long gold key: our digital-key art laid flat, with its round head lengthened so a title fits across it.
Run: python3 scripts/build-long-key.py  ->  public/images/side/long-key.webp"""
import base64, io, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parent.parent
d = json.loads((ROOT / 'public/lottie/digital-key.json').read_text())
art = Image.open(io.BytesIO(base64.b64decode(d['assets'][0]['p'].split(',')[1]))).convert('RGBA')
S = 2
art = art.resize((art.width * S, art.height * S), Image.LANCZOS)
# premultiply so turning it leaves no pale edges
a = np.asarray(art).astype('float32'); a[..., :3] *= a[..., 3:] / 255
k = Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').rotate(41.5, expand=True, resample=Image.BICUBIC)
k = ImageOps.flip(k.rotate(90, expand=True))  # ring and bow on the left, teeth pointing down
k = k.crop(k.getbbox())
k.save('/tmp/flat.png')
CUT0, CUT1, LONG = 502, 506, 1130  # a plain slice of the head, past the ring hole, and how long it becomes
A = np.asarray(k)
mid = np.asarray(Image.fromarray(A[:, CUT0:CUT1], 'RGBA').resize((LONG, A.shape[0]), Image.BICUBIC))
out = np.concatenate([A[:, :CUT0], mid, A[:, CUT1:]], 1).astype('float32')
al = np.maximum(out[..., 3:], 1) / 255; out[..., :3] = (out[..., :3] / al).clip(0, 255)
o = Image.fromarray(out.astype('uint8'), 'RGBA'); o = o.crop(o.getbbox())
o.thumbnail((1500, 600), Image.LANCZOS)
o.save(ROOT / 'public/images/side/long-key.webp', quality=90, method=6)
print(k.size, o.size)
