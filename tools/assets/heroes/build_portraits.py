"""角色原畫：設定稿正面圖（白底）→ 去背全身與方形頭像，寫進 public/assets/ui/heroes/。
用法：python tools/assets/heroes/build_portraits.py [設定稿資料夾]
來源只讀。輸出檔名的規則在 data/ui/heroArt.ts。
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[3]
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else 'C:/Git/_asset_staging/units3d_src')
OUT = ROOT / 'public/assets/ui/heroes'
KEY = (255, 0, 255)
FIGURE_PX = 900
POCKET_WHITE = 253
FACE_PX = 256
# 頭像：邊長佔全身高的比例；上緣從哪裡開始（帽子高的往下移，臉才在中間）
FACE_SHARE = 0.37
FACE_TOP = {'mage': 0.10, 'ranger': 0.04}
FACE_TOP_DEFAULT = 0.0


def cut_out(path: Path) -> Image.Image:
    im = Image.open(path).convert('RGB')
    w, h = im.size
    flood = im.copy()
    edge = [(x, y) for x in range(0, w, 6) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 6) for x in (0, w - 1)]
    for p in edge:
        if min(flood.getpixel(p)) > 235:
            ImageDraw.floodfill(flood, p, KEY, thresh=40)
    # 被頭髮、箭袋、手臂圍住的白底，從邊緣灌不進去：整塊純白又夠大的才算底，衣服的白有陰影不會中
    for y in range(4, h - 4, 8):
        for x in range(4, w - 4, 8):
            if min(min(flood.getpixel((x + dx, y + dy))) for dx in (-4, 0, 4) for dy in (-4, 0, 4)) >= POCKET_WHITE:
                ImageDraw.floodfill(flood, (x, y), KEY, thresh=12)
    r, g, b = ImageChops.difference(flood, Image.new('RGB', im.size, KEY)).split()
    mask = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v else 0)
    im.putalpha(mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
    return im.crop(im.getbbox())


def head_center(im: Image.Image, top: int, side: int) -> int:
    """頭部那一段的水平重心：武器或披風伸出去時，臉仍在正中"""
    row = im.getchannel('A').crop((0, top, im.width, top + side // 2)).resize((im.width, 1), Image.BOX)
    weights = [row.getpixel((x, 0)) for x in range(im.width)]
    return round(sum(x * v for x, v in enumerate(weights)) / max(1, sum(weights)))


OUT.mkdir(parents=True, exist_ok=True)
for team in ('blue', 'red'):
    for role in ('tank', 'warrior', 'ranger', 'mage', 'support'):
        for body in ('male', 'female'):
            name = f'{team}_{role}_{body}'
            im = cut_out(SRC / f'{name}_front.png')
            side = round(im.height * FACE_SHARE)
            top = round(im.height * FACE_TOP.get(role, FACE_TOP_DEFAULT))
            left = head_center(im, top, side) - side // 2
            im.crop((left, top, left + side, top + side)).resize((FACE_PX, FACE_PX), Image.LANCZOS).save(OUT / f'{name}_face.webp', quality=84)
            im.thumbnail((FIGURE_PX, FIGURE_PX), Image.LANCZOS)
            im.save(OUT / f'{name}.webp', quality=86)
            print(name, im.size)
