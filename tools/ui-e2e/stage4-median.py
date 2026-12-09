# 階段 4（2.5D 對齊 3D）的取樣：1600x900 截圖（tools/ui-e2e/out/deliver/board2.mjs，ZOOM 0.8）上固定區塊的中位數 RGB。
# 用法：python tools/ui-e2e/stage4-median.py <ground|sky|red|canopy> a.png [b.png ...]
#   ground：地面框 x 450-1150、y 200-560 的中位數與 Rec.709 luma（含地被、單位，兩邊同框比）
#   sky：左上 (40-200, 60-160)、左中 (20-120, 420-520)、左下 (40-300, 800-880) 三塊
#   canopy：樹冠框 x 420-700、y 140-280 裡葉色像素（綠 > 藍 + 15、綠 ≥ 紅 − 10、RGB 和 > 150）的中位數
#   red：紅格格心小塊（FOREST tick 198 左前一格 (1265,330)，3D 同格 (1250,330)；第二張起用 RED_AT 環境變數覆寫 "x,y"）
# 係數與目標值記在 data/terrain/align25.ts。
import os
import sys

import numpy as np
from PIL import Image

LUMA = np.array([0.2126, 0.7152, 0.0722])


def med(a, y0, y1, x0, x1):
    return tuple(int(v) for v in np.median(a[y0:y1, x0:x1].reshape(-1, 3), axis=0))


mode, paths = sys.argv[1], sys.argv[2:]
for i, p in enumerate(paths):
    a = np.asarray(Image.open(p).convert('RGB')).astype(float)
    name = os.path.basename(p)
    if mode == 'ground':
        box = a[200:560, 450:1150].reshape(-1, 3)
        print(name, 'ground', tuple(int(v) for v in np.median(box, axis=0)), 'luma %.1f' % np.median(box @ LUMA))
    elif mode == 'sky':
        print(name, 'sky TL', med(a, 60, 160, 40, 200), 'mid L', med(a, 420, 520, 20, 120), 'bottom', med(a, 800, 880, 40, 300))
    elif mode == 'red':
        x, y = (1265, 330) if 'r3d' not in name else (1250, 330)
        if os.environ.get('RED_AT'):
            x, y = (int(v) for v in os.environ['RED_AT'].split(','))
        print(name, 'red cell', (x, y), med(a, y - 5, y + 5, x - 6, x + 6))
    elif mode == 'canopy':
        box = a[140:280, 420:700].reshape(-1, 3)
        leaf = box[(box[:, 1] > box[:, 2] + 15) & (box[:, 1] >= box[:, 0] - 10) & (box.sum(axis=1) > 150)]
        print(name, 'canopy', len(leaf), tuple(int(v) for v in np.median(leaf, axis=0)))
