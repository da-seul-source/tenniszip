import sys, os
from PIL import Image, ImageChops
a, b = sys.argv[1], sys.argv[2]; bad = 0
for n in sorted(os.listdir(a)):
    x, y = Image.open(f"{a}/{n}").convert("RGB"), Image.open(f"{b}/{n}").convert("RGB")
    if x.size != y.size: print("SIZE", n, x.size, y.size); bad += 1; continue
    bb = ImageChops.difference(x, y).getbbox()
    if bb: print("DIFF", n, bb); bad += 1
print("same" if not bad else f"{bad} differ")
