# 焦痕貼圖（ADR 0053 地形手繪貼圖入口的第一張素材；docs/plans/floor-material.md §5 包 2）。
# 畫法：手繪的焦土形，不是噴槍漸層。三階（焦黑芯、褐色焦土、外緣碎點），邊緣不規則、芯裡有放射裂紋。
# RGB＝焦痕顏色（乘在地面上：越黑壓越暗），A＝覆蓋量。用法：python tools/assets/scorch/make_scorch.py
# 輸出 public/assets/terrain/scorch.png（256²）。改這個腳本就重跑並提交輸出。
import math, os, random
from PIL import Image, ImageDraw, ImageFilter

N = 256
SEED = 7
CORE = (34, 25, 20)      # 焦黑芯（12-10 從 18,13,11 調淺：乘在地面上不成黑洞，還讀得出底下的格線與地形）
SOIL = (124, 90, 64)     # 褐色焦土（乘在地面上偏暖；12-10 第二版從 58,40,28 提亮：盲評說整片近黑、單位被吞）
RIM = (92, 66, 46)      # 外緣碎點（比焦土深一點，碎點才讀得出）
EDGE_FROM = 0.88        # 外接圓半徑的比例：從這裡淡到圓邊
random.seed(SEED)
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', '..', '..', 'public', 'assets', 'terrain', 'scorch.png')


def blob(r_mean, wobble, n=48, phase=0.0):
    """不規則的封閉形：半徑隨角度用幾個低頻正弦起伏"""
    ks = [(random.uniform(0.4, 1) * wobble, random.randint(2, 7), random.uniform(0, 6.28)) for _ in range(4)]
    pts = []
    for i in range(n):
        a = i / n * 2 * math.pi + phase
        r = r_mean * (1 + sum(w * math.sin(k * a + p) for w, k, p in ks))
        pts.append((N / 2 + r * math.cos(a), N / 2 + r * math.sin(a)))
    return pts


def layer(pts, blur):
    m = Image.new('L', (N, N), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur))


# 三個階：外緣（碎點區）、焦土、焦黑芯
# 12-10 放大：焦土到外接圓約八成、芯約五成（舊版焦土六成、芯三成，只蓋到中心加第一圈）
outer = layer(blob(N * 0.46, 0.08), 3)
mid = layer(blob(N * 0.40, 0.12), 2)
core = layer(blob(N * 0.2, 0.22), 3)

# 外緣碎點：只落在焦土以外、外緣以內
flecks = Image.new('L', (N, N), 0)
d = ImageDraw.Draw(flecks)
for _ in range(140):
    a = random.uniform(0, 2 * math.pi)
    r = N * random.uniform(0.38, 0.49)
    x, y = N / 2 + r * math.cos(a), N / 2 + r * math.sin(a)
    s = random.uniform(1.5, 4.5)
    d.ellipse((x - s, y - s * 0.7, x + s, y + s * 0.7), fill=random.randint(140, 230))
flecks = flecks.filter(ImageFilter.GaussianBlur(0.8))

# 芯裡的放射裂紋（亮一點的細線，讀成龜裂的焦土）
cracks = Image.new('L', (N, N), 0)
d = ImageDraw.Draw(cracks)
for _ in range(9):
    a = random.uniform(0, 2 * math.pi)
    x, y, r = N / 2, N / 2, 0.0
    pts = [(x, y)]
    while r < N * random.uniform(0.25, 0.4):
        a += random.uniform(-0.45, 0.45)
        step = random.uniform(5, 10)
        x += step * math.cos(a); y += step * math.sin(a); r += step
        pts.append((x, y))
    d.line(pts, fill=200, width=2)
cracks = cracks.filter(ImageFilter.GaussianBlur(0.7))

img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
px = img.load()
o, m, c, f, k = outer.load(), mid.load(), core.load(), flecks.load(), cracks.load()
for yy in range(N):
    for xx in range(N):
        tm, tc, tf, tk = m[xx, yy] / 255, c[xx, yy] / 255, f[xx, yy] / 255, k[xx, yy] / 255
        to = o[xx, yy] / 255
        # 顏色：外緣碎點 → 焦土 → 芯；裂紋在芯裡露出焦土色
        col = [RIM[i] * (1 - tm) + SOIL[i] * tm for i in range(3)]
        col = [col[i] * (1 - tc) + CORE[i] * tc for i in range(3)]
        col = [col[i] * (1 - tk * tc) + SOIL[i] * tk * tc for i in range(3)]
        # 焦土由芯往外淡（第二版：盲評說整片一樣暗、三層讀不出）：芯邊約 0.85，焦土外緣約 0.45
        rr0 = math.hypot(xx + 0.5 - N / 2, yy + 0.5 - N / 2) / (N / 2)
        grad = 0.85 - 0.4 * max(0.0, min(1.0, (rr0 - 0.35) / 0.45))
        a = max(tm * grad + tc * (1 - grad), tf * to * 0.85)
        # 著色器在外接圓（半徑 N/2）外不取樣：外圈 EDGE_FROM～1 淡到 0，形狀超出圓時不會被切出硬邊
        rr = math.hypot(xx + 0.5 - N / 2, yy + 0.5 - N / 2) / (N / 2)
        a *= max(0.0, min(1.0, (1 - rr) / (1 - EDGE_FROM)))
        px[xx, yy] = (round(col[0]), round(col[1]), round(col[2]), round(min(1, a) * 255))

os.makedirs(os.path.dirname(out), exist_ok=True)
img.save(out, optimize=True)
print(out, os.path.getsize(out))
