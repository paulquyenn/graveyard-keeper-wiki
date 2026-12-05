"""Pack all icons into one sprite sheet (site/public/data/icons.png) + index (icons.json): one request instead of 700."""
import json, math, pathlib
from PIL import Image
S = 48
src = sorted(pathlib.Path("data/icons").glob("*.png"))
cols = math.ceil(math.sqrt(len(src)))
sheet = Image.new("RGBA", (cols * S, math.ceil(len(src) / cols) * S), (0, 0, 0, 0))
index = {}
for i, f in enumerate(src):
    im = Image.open(f).convert("RGBA"); im.thumbnail((S, S), Image.NEAREST if max(im.size) <= S else Image.LANCZOS)
    x, y = (i % cols) * S, (i // cols) * S
    sheet.paste(im, (x + (S - im.width) // 2, y + (S - im.height) // 2))
    index[f.stem] = i
out = pathlib.Path("site/public/data"); out.mkdir(parents=True, exist_ok=True)
sheet.save(out / "icons.webp", quality=88, method=6)
json.dump({"size": S, "cols": cols, "index": index}, open(out / "icons.json", "w"), separators=(",", ":"))
print(len(index), "icons ->", (out / "icons.webp").stat().st_size // 1024, "KB")
