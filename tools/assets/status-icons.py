"""把 Nano Banana 3 出的狀態圖示總表切成執行期圖集 public/assets/ui/status-icons.webp。
用法：python tools/assets/status-icons.py <5×4 總表.png> <替換用的 1×3 表.png>
格子順序＝engine/renderers/hud/StatusIconSheet.ts 的 STATUS_ICON_CELLS；第二張依序換掉 TAUNT、REFLECT、SHIELD。來源與提示記在 docs/ASSET_LEDGER.md。"""
import sys
from PIL import Image

CELL, COLS, ROWS, REPLACE = 64, 5, 4, {5: 0, 16: 1, 19: 2}
ALPHA_MIN = 24  # 低於這個值的是去背殘影，不算進外框

def cut(sheet, cols, rows, i):
    w, h = sheet.width / cols, sheet.height / rows
    c, r = i % cols, i // cols
    im = sheet.crop((round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h)))
    im.putalpha(im.getchannel('A').point(lambda a: 0 if a < ALPHA_MIN else a))
    im = im.crop(im.getchannel('A').getbbox())
    k = CELL / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)

main, extra = (Image.open(p).convert('RGBA') for p in sys.argv[1:3])
out = Image.new('RGBA', (CELL * COLS, CELL * ROWS))
for i in range(COLS * ROWS):
    icon = cut(extra, 3, 1, REPLACE[i]) if i in REPLACE else cut(main, COLS, ROWS, i)
    out.paste(icon, (i % COLS * CELL + (CELL - icon.width) // 2, i // COLS * CELL + (CELL - icon.height) // 2))
out.save('public/assets/ui/status-icons.webp', quality=90, method=6)
