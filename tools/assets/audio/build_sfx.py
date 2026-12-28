# 各奧義、元素與地圖環境的音檔產生器：把 CC0 素材疊層、補合成層，輸出 OGG 與 ledger.md（docs/ASSET_LEDGER.md 的列）。
#   python build_sfx.py <音源庫> <輸出資料夾> [名稱開頭…]
# 音源庫是本機的 C:/Git/_asset_staging/audio_sfx（只讀，不進版控）。亂數固定種子，重跑結果相同。
# 落地檔的起音要貼著檔頭（大招落地和傷害同一刻），所以每一層都先切到它的瞬態再對齊。
import datetime, glob, hashlib, os, re, subprocess, sys
import numpy as np
from scipy import signal

SR = 48000
LIB = OUT = ''
USED = {}
LEDGER = []
# 合集檔名尾巴的來源代號（音源庫的 LICENSES.txt），全部 CC0 1.0
PACKS = {'s01': "CoMiGo's Bleeps and Bloops", 's02': 'Kenney Impact Sounds', 's03': 'Kenney RPG Audio', 's04': 'Kenney Sci-fi Sounds',
         's06': 'lentikula Basic Spell Impacts', 's07': 'lentikula Druid Spell Impacts', None: 'lentikula Healing Spell Impacts'}


# ---------- 讀檔與基本處理 ----------
def load(name):
    hits = [p for p in glob.glob(LIB + '/**/*.wav', recursive=True) if os.path.basename(p).startswith(name)]
    if not hits: raise SystemExit(f'找不到素材 {name}')
    path = sorted(hits, key=len)[0]
    USED.setdefault('now', {})[os.path.basename(path)] = path
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x / max(1e-9, np.abs(x).max())


def seg(x, a, b): return x[int(a * SR):int(b * SR)]
def db(v): return 10 ** (v / 20)


def fade(x, a=0.002, b=0.05):
    x = x.copy(); n, m = min(len(x), int(a * SR)), min(len(x), int(b * SR))
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return x


def filt(x, lo=None, hi=None, order=2):
    if lo: x = signal.sosfilt(signal.butter(order, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = signal.sosfilt(signal.butter(order, hi, 'low', fs=SR, output='sos'), x)
    return x


def pitch(x, semis):
    r = 2 ** (semis / 12)
    return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)


def onset(x):
    """最陡的那一下在第幾個樣本：響度比前 20 毫秒跳最多的地方，只看最響處之前"""
    h = SR // 400; n = len(x) // h
    e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); top = int(np.argmax(np.convolve(e, np.ones(8) / 8, 'same')))
    lo = max(0, top - 60); rise = [e[i:i + 4].max() - e[max(0, i - 8):i + 1].mean() for i in range(lo, top + 1)]
    return (lo + int(np.argmax(rise))) * h


def hit(x, tail=None, out=0.3):
    """切到瞬態開始；後六成慢慢收掉，素材的底噪不會在結尾留一刀"""
    x = x[onset(x):]
    if tail: x = x[:int(tail * SR)]
    return fade(x, 0.001, max(out, .6 * len(x) / SR))


def mix(length, *layers):
    """(起點秒, dB, 波形)；每層先正規化到最響 60 毫秒的響度，dB 才有可比的意思"""
    y = np.zeros(int(length * SR))
    for at, gain, x in layers:
        w = int(0.06 * SR); p = np.convolve(x ** 2, np.ones(w) / w, 'same').max() if len(x) > w else (x ** 2).sum() / w
        x = x * db(gain) / np.sqrt(max(p, 1e-12)); i = int(at * SR); n = min(len(x), len(y) - i)
        if n > 0: y[i:i + n] += x[:n]
    return y


def rms150(x):
    w = int(0.15 * SR); return np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'full').max())


def master(x, crest=7.5, tail=0.35, head=0.001, hp=30, peak=-5.8):
    """軟削到「峰值比最響 150 毫秒高 crest 分貝」：引擎的單聲峰值上限是 −7 dB，太尖的檔會被它壓小聲"""
    x = filt(x, hp); x = x / np.abs(x).max(); y = x
    for drive in np.geomspace(1, 40, 60):
        y = np.tanh(x * drive); y /= np.abs(y).max()
        if -20 * np.log10(rms150(y)) <= crest: break
    return fade(y, head, tail) * db(peak)


# ---------- 合成層 ----------
def rng(seed): return np.random.default_rng(seed)
def t_(s): return np.arange(int(s * SR)) / SR


def thump(s=0.5, a=110, b=42, sweep=0.05, tau=0.16):
    t = t_(s); return np.sin(2 * np.pi * np.cumsum(b + (a - b) * np.exp(-t / sweep)) / SR) * np.exp(-t / tau)


def burst(seed, s, tau, lo, hi):
    t = t_(s); return filt(rng(seed).standard_normal(len(t)), lo, hi) * np.exp(-t / tau)


def thunder(seed, s=2.4):
    """劈裂：密集的寬頻脈衝；後面接起伏的滾雷"""
    r = rng(seed); t = t_(s); y = np.zeros(len(t))
    for at in np.sort(r.exponential(0.045, 16)):
        n = burst(int(r.integers(1e9)), 0.05, 0.007, 900, 14000); i = int(at * SR)
        if i + len(n) < len(y): y[i:i + len(n)] += n * np.exp(-at / 0.08)
    roll = filt(r.standard_normal(len(t)), 35, 260); env = np.zeros(len(t))
    for at, a in ((0.02, 1), (0.28, .6), (0.55, .75), (0.95, .5), (1.4, .35)): env += a * np.where(t > at, (1 - np.exp(-(t - at) / 0.03)) * np.exp(-(t - at) / 0.22), 0)
    return y / np.abs(y).max() * 0.9 + roll / np.abs(roll).max() * env * 0.8


def bell(f, s=2.2, tau=0.8, seed=0, soft=0.0):
    """敲鐘：不成整數倍的泛音，高的先消失，每個泛音帶一點拍頻"""
    r = rng(seed); t = t_(s); y = np.zeros(len(t))
    for k, a in ((0.5, .5), (1, 1), (1.19, .55), (1.5, .4), (2, .7), (2.74, .45), (3.76, .3), (5.4, .2), (6.8, .12)):
        fk = f * k; d = tau / (0.6 + 0.4 * k)
        for det in (-0.6, 0.7): y += a / 2 * np.exp(-t / d) * np.sin(2 * np.pi * (fk + det) * t + r.uniform(0, 6.28))
    return y * (np.clip(t / soft, 0, 1) if soft else 1)


def pings(seed, s, n, lo, hi, tau, spread):
    """碎屑：很多短的共鳴，密度隨時間變疏（冰渣、金屬屑、碎石）"""
    r = rng(seed); y = np.zeros(int(s * SR))
    for at in r.exponential(spread, n):
        f = np.exp(r.uniform(np.log(lo), np.log(hi))); d = tau * r.uniform(.5, 1.6); m = min(int(6 * d * SR), len(y) - int(at * SR))
        if m > 0:
            t = np.arange(m) / SR; i = int(at * SR)
            y[i:i + m] += r.uniform(.3, 1) * np.exp(-at / spread / 2) * np.exp(-t / d) * (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.63 * t))
    return y


def bubbles(seed, s, n, lo, hi, start=0.0, even=False):
    """氣泡：頻率往上翹、很快消失"""
    r = rng(seed); y = np.zeros(int(s * SR)); ats = r.uniform(start, s, n) if even else start + r.exponential((s - start) / 3, n)
    for at in ats:
        f = np.exp(r.uniform(np.log(lo), np.log(hi))); d = r.uniform(4, 11) / f; m = int(7 * d * SR); i = int(at * SR)
        if 0 < i + m < len(y):
            t = np.arange(m) / SR; y[i:i + m] += r.uniform(.25, 1) * np.exp(-t / d) * (1 - np.exp(-t / .0008)) * np.sin(2 * np.pi * (f * t + f * .35 / (2 * 5 * d) * t ** 2))
    return y


def swell(x, s, curve=2.2, end=0.03):
    """蓄力的形狀：一路變大，最後一瞬收掉"""
    x = np.resize(x, int(s * SR)); t = np.linspace(0, 1, len(x)); return x * t ** curve * np.clip((1 - t) * s / end, 0, 1)


def air(seed, s, lo, hi):
    """頻帶隨時間往上移的氣流"""
    n = int(s * SR); f, tt, Z = signal.stft(rng(seed).standard_normal(n), SR, nperseg=2048); c = np.exp(np.linspace(np.log(lo), np.log(hi), len(tt)))
    y = signal.istft(Z * np.exp(-(np.log2(np.maximum(f, 20))[:, None] - np.log2(c)[None]) ** 2 / 0.5), SR, nperseg=2048)[1]
    return y[:n]


# ---------- 奧義落地：每組兩個變體 ----------
def crunch(i): return load(f'explosion_crunch_00{i}')
def punch(i): return load(f'impact_punch_heavy_00{i}')
def spell(kind, i): return load(f'{kind} Spell Impact {i}')


def ult(name, v):
    k = v - 1; s = 10 * v
    if name == 'fire':       # 火球炸開，後面一口熱浪和劈啪
        roar = air(s, 2, [1300, 1050][k], [190, 160][k]) * np.exp(-t_(2) / .55) * (1 + .5 * filt(rng(s).standard_normal(2 * SR), None, 14) / .02).clip(.2, 2)
        return mix(2.3, (0, 0, hit(spell('Fire', [2, 5][k]), 2.1, .8)), (0, -4, hit(crunch([3, 1][k]))), (0, 1, roar), (0, 1, burst(s + 2, .9, .22, 45, 210)), (.03, -2, pings(s, 2.1, 260, 1100, 6500, .0025, .55)), (0, -3, burst(s, .4, .06, 500, 6000)))
    if name == 'meteor':     # 地面被砸開：更低、更長、石頭往外噴
        return mix(3.0, (0, 1, hit(crunch(4), 1.9, .8)), (0, 0, hit(load('low_frequency_explosion_000'), 1.7, .8)), (0, -2, hit(spell('Earth', [1, 3][k]), 2.4, .9)), (0, -5, hit(spell('Fire', [1, 3][k]), 2.2, .9)), (0, -5, burst(s, .5, .05, 300, 5000)), (.18, -8, pings(s, 2.7, 120, 160, 1100, .014, .7)), (.05, -5, burst(s + 1, 2.8, .8, 35, 140)), (0, 1, thump(1.2, 95, 32, .07, .42)))
    if name == 'ice':        # 冰塊裂開：玻璃和冰渣在上面，底下一聲悶響
        return mix(2.0, (0, 0, hit(spell('Ice', [3, 4][k]), 1.9, .7)), (0, -2, pitch(hit(load(f'BreakGlass_0{v}')), -5)), (.03, -5, pitch(hit(load(f'BreakGlass_0{3 - k}')), -9)), (0, -5, pings(s, 1.8, 130, 2200, 9000, .018, .3)), (0, 0, hit(punch(k))), (0, -2, thump(.4, 120, 50)), (0, -8, burst(s, .3, .03, 2500, 14000)))
    if name == 'lightning':  # 先劈再滾
        return mix(2.6, (0, 0, thunder(s)), (0, 0, hit(spell('Lightning', [4, 2][k]), 2.4, .9)), (0, -5, hit(crunch([1, 3][k]))), (0, 3, burst(s + 1, .16, .02, 1800, 15000)))
    if name == 'holy':       # 大鐘被砸了一下，光往外散
        return mix(2.8, (0, 1, bell([293.7, 261.6][k], 2.7, 1, s)), (0, -5, bell([146.8, 130.8][k], 2.7, 1.1, s + 1)), (0, 0, hit(spell('Healing', [14, 13][k]), 1.7, .8)), (0, -3, hit(load('impact_punch_medium_004'))), (0, 3, bell([73.4, 65.4][k], 1.6, .45, s + 2)), (.02, -8, pings(s, 2.4, 90, 2500, 8000, .05, .5)))
    if name == 'bless':      # 沒有撞擊：柔的鐘和往上亮起來的氣
        return mix(2.6, (0, 0, bell([392, 349.2][k], 2.5, .9, s, .012)), (.05, -6, bell([587.3, 523.3][k], 2.3, .8, s + 1, .02)), (0, -2, fade(spell('Healing', [9, 7][k])[int(.12 * SR):], .02, .8)), (0, -9, fade(pitch(spell('Wind', [5, 2][k])[int(.1 * SR):], 5), .03, .9)), (0, 1, thump(.6, 100, 58, .05, .2)))
    if name == 'arcane':     # 能量放出來：中頻的共鳴「嗡」加一層水晶
        w = np.sin(2 * np.pi * 5.5 * t_(2.2)) * .25 + 1
        return mix(2.3, (0, -3, hit(spell('Water', [5, 2][k]), 1.5, .7)), (0, 1, bell([311, 277][k], 2.2, .6, s) * w), (0, -1, bell([466, 415][k], 2.2, .45, s + 1) * w), (0, 0, hit(punch(k + 3))), (.02, -7, pings(s, 2, 90, 1200, 4200, .035, .4)), (0, 3, thump(.5, 150, 52)))
    if name == 'void':       # 往內塌：全部是暗的，頻率往下掉
        return mix(2.8, (0, 0, filt(pitch(hit(spell('Wind', [4, 1][k]), 1.6, .8), -7), None, 900)), (0, -4, hit(crunch(4), 1.2, .8)), (0, -1, thump(1.6, 190, 33, .3, .5)), (0, 0, air(s, 2, [1500, 1250][k], 75) * np.exp(-t_(2) / .75)), (.1, -5, bell([73.4, 65.4][k], 2.6, 1.1, s, .15)), (.04, -6, filt(pitch(hit(spell('Water', [1, 4][k]), 1.2, .6), -12), 90, 1300)), (0, -9, burst(s, .5, .1, 200, 1800)))
    if name == 'blood':      # 重砍入肉：刀鋒、悶響、濕的
        return mix(1.7, (0, 0, hit(punch([1, 4][k]))), (0, -2, hit(load(['knife_slice2', 'knife_slice_'][k]))), (.02, 3, filt(pitch(hit(spell('Water', [3, 1][k]), .8, .4), -8), None, 700, 4)), (.03, 3, filt(pitch(seg(load('slime_001'), 1.0 + k, 2.1 + k), -7), None, 600, 4)), (0, 0, thump(.25, 210, 62, .025, .05)), (0, -6, burst(s, .2, .025, 700, 5000)))
    if name == 'pact':       # 兩下心跳加一口低的氣：不是攻擊
        beat = hit(punch([2, 0][k]))
        return mix(2.3, (0, 0, beat), (0, -3, thump(.5, 80, 46, .06, .2)), (.27, -4, pitch(beat, -2)), (.27, -7, thump(.5, 74, 42, .06, .2)), (.02, -6, filt(pitch(hit(spell('Wind', [2, 5][k]), 1.4, .8), -5), 120, 1500)), (.05, -8, pitch(seg(load('slime_001'), .5 + k, 1.6 + k), -9)), (0, -10, bell([146.8, 130.8][k], 2, .7, s, .03)))
    if name == 'poison':     # 一大灘潑開，冒泡和嘶嘶聲留著
        return mix(2.5, (0, 0, hit(spell('Water', [5, 3][k]), 1.7, .7)), (0, -4, hit(spell('Plant', [1, 3][k]), 1.4, .6)), (.06, -4, bubbles(s, 2.3, 90, 260, 1500, .02)), (0, -5, pitch(seg(load('slime_001'), .4 + k, 2.2 + k), -4)), (.03, -13, burst(s, 2.2, .7, 3500, 9000)), (0, 0, hit(punch(k + 2))), (0, 1, thump(.5, 120, 48)))
    if name == 'quake':      # 石頭：撞擊、碎裂、掉下來
        return mix(2.3, (0, -2, hit(spell('Earth', [2, 4][k]), 1.1, .6)), (0, 1, hit(punch(k))), (0, -4, hit(crunch(0))), (0, -1, thump(.25, 150, 70, .03, .06)), *[(at, g, pings(s + i, .5, 40, 220, 2000, .009, .05)) for i, (at, g) in enumerate(((.02, -1), (.16, -3), (.31, -4), (.5, -7), (.74, -10)))], (0, -4, burst(s, .25, .03, 400, 5000)), (.05, -6, burst(s + 9, 1.8, .4, 35, 170)))
    if name == 'blade':      # 連砍：間隔和技能的 0.05 秒一樣，最後一下帶金屬餘音
        r = rng(s); knives = [hit(load('knife_slice2'), .2, .12), hit(load('knife_slice_'), .2, .12), hit(load('draw_knife1'), .25, .15)]
        cuts = [(i * .05 + (r.uniform(0, .008) if i else 0), -5 - (i % 3), pitch(knives[i % 3], r.uniform(-5, 2))) for i in range(8)]
        return mix(1.7, (0, 1, hit(punch([3, 1][k]))), *cuts, (.35, 0, hit(punch([4, 2][k]))), (.35, -6, bell([620, 560][k], 1.3, .25, s)), (.2, -5, hit(load('impact_punch_medium_004'))), (.35, 1, thump(.4, 110, 46)))
    raise KeyError(name)


# 主體響完才開始收的時間（秒）：連砍的最後一下、心跳的第二下比較晚
HOLD_S = {'blade': .5, 'pact': .42}


def settle(x, hold, floor=-10, tau=.1):
    """主體過後餘韻先退 floor 分貝再自然散掉。混戰每秒一招，餘韻太響會一招接一招把空檔填滿，下一招就沒有重量"""
    return x * (db(floor) + (1 - db(floor)) * np.exp(-np.maximum(np.arange(len(x)) / SR - hold, 0) / tau))


ULTS = ['fire', 'meteor', 'ice', 'lightning', 'holy', 'bless', 'arcane', 'void', 'blood', 'pact', 'poison', 'quake', 'blade']


# ---------- 蓄力：一個元素一個，1.45 秒，結束在落地前一瞬 ----------
def charge(name):
    s = 1.45; rev = lambda x: x[::-1]; n = int(s * SR); body = lambda x: rev(np.pad(x[:n], (0, max(0, n - len(x)))))
    parts = {
        'fire': lambda: [(-0, body(hit(spell('Fire', 2)))), (-5, air(1, s, 200, 1600)), (-12, rev(pings(1, s, 80, 900, 4500, .004, .3)))],
        'ice': lambda: [(-3, body(hit(spell('Ice', 1)))), (-2, rev(pings(2, s, 110, 2500, 9000, .02, .4))), (-5, air(2, s, 900, 5200))],
        'lightning': lambda: [(-3, body(hit(spell('Lightning', 1)))), (-2, burst(3, s, 9, 1800, 12000) * (rng(3).random(n) > .9965).astype(float).cumsum() % 2), (-5, air(3, s, 300, 4200))],
        'holy': lambda: [(0, rev(bell(392, s, .6, 4))), (-4, body(hit(spell('Healing', 5)))), (-7, air(4, s, 700, 4800))],
        'arcane': lambda: [(0, rev(bell(277, s, .5, 5))), (-3, body(hit(spell('Water', 2)))), (-6, air(5, s, 350, 2600))],
        'void': lambda: [(0, filt(pitch(body(hit(spell('Wind', 4))), -4), None, 1000)), (-3, air(6, s, 900, 120)), (-6, rev(bell(98, s, .7, 6)))],
        'blood': lambda: [(0, body(pitch(hit(spell('Water', 3)), -8))), (-4, air(7, s, 160, 900)), (-5, mix(s, *[(a, -i, hit(punch(2))) for i, a in enumerate((1.2, .95, .65, .3))][::-1]))],
        'poison': lambda: [(-1, bubbles(8, s, 110, 200, 1300, 0, True)), (-4, body(hit(spell('Plant', 1)))), (-6, air(8, s, 300, 1500))],
        'physical': lambda: [(0, body(hit(spell('Earth', 3)))), (-3, air(9, s, 140, 1100)), (-9, rev(pings(9, s, 60, 200, 1800, .008, .4)))],
    }[name]()
    y = mix(s, *[(0, g, x[:n]) for g, x in parts]); return swell(y, s)


CHARGES = ['fire', 'ice', 'lightning', 'holy', 'arcane', 'void', 'blood', 'poison', 'physical']


# ---------- 小招的元素音：短，讓得出位置 ----------
def small(name, v):
    k = v - 1; s = 100 + 10 * v
    return {
        'magic_lightning': lambda: mix(.9, (0, 0, thunder(s, .8)), (0, -4, hit(spell('Lightning', [1, 4, 2][k]), .8, .4)), (0, -4, burst(s, .1, .01, 1500, 14000))),
        'magic_holy': lambda: mix(1.1, (0, 0, bell([440, 392, 493.9][k], 1.1, .35, s)), (0, -2, hit(spell('Healing', [13, 15, 7][k]), .8, .4)), (0, -6, thump(.3, 130, 70, .03, .08))),
        'magic_dark': lambda: mix(1.1, (0, 0, filt(pitch(hit(spell('Wind', [1, 3, 5][k]), .8, .5), -6), 80, 1400)), (0, -2, thump(.6, 170, 60, .15, .2)), (.01, -4, filt(pitch(hit(spell('Water', [4, 1, 2][k]), .5, .3), -10), 100, 1600))),
        'magic_poison': lambda: mix(1.1, (0, 0, hit(spell('Water', [4, 2, 5][k]), .8, .4)), (.03, -3, bubbles(s, 1, 40, 350, 1700, .01)), (0, -6, hit(load('slime_000'), .3, .1)), (0, -15, burst(s, 1, .35, 3500, 9000))),
        'magic_arcane': lambda: mix(1.0, (0, 0, bell([370, 330, 415][k], .9, .2, s)), (0, -1, hit(spell('Water', [2, 3, 5][k]), .7, .35)), (0, -5, thump(.3, 180, 80, .03, .09)), (.01, -12, pings(s, .8, 30, 1200, 4000, .03, .2))),
        'wind': lambda: mix(.6, (0, 0, fade(air(s, .5, [500, 420, 620][k], [1700, 1400, 2100][k]) * np.hanning(int(.5 * SR)) ** .6, .01, .2)), (.03, -5, hit(pitch(spell('Wind', [5, 1, 3][k]), 4), .5, .3))),
        'shield': lambda: mix(1.0, (0, 0, bell([520, 465, 585][k], .9, .16, s)), (0, 0, hit(punch(k))), (0, -5, burst(s, .2, .03, 1200, 7000)), (.02, -7, hit(spell('Healing', [15, 14, 7][k]), .7, .4))),
        'cast_dark': lambda: mix(1.0, (0, 0, filt(swell(air(s, .8, 700, 180), .8, .8, .3), None, 1500)), (0, -6, pitch(hit(spell('Water', [1, 4, 3][k]), .6, .3), -9)), (0, -9, bell([110, 98, 123][k], .9, .4, s, .05))),
    }[name]()


SMALLS = {'magic_lightning': 3, 'magic_holy': 3, 'magic_dark': 3, 'magic_poison': 3, 'magic_arcane': 3, 'wind': 3, 'shield': 3, 'cast_dark': 2}


# ---------- 環境音：頭尾相接的循環，全部合成 ----------
LOOP_S = 16


def loop_noise(seed, shape):
    """shape(f, 相位 0～1) 回傳每個頻率的增益。雜訊當成環狀處理，頭尾天生相接"""
    n = LOOP_S * SR; pad = 8192; x = rng(seed).standard_normal(n); f, tt, Z = signal.stft(np.concatenate([x[-pad:], x, x[:pad]]), SR, nperseg=4096)
    y = signal.istft(Z * shape(np.maximum(f, 10)[:, None], ((tt - pad / SR) / LOOP_S % 1)[None]), SR, nperseg=4096)[1][pad:pad + n]
    return y / np.sqrt((y ** 2).mean())


def band(f, c, w): return np.exp(-(np.log2(f / c) / w) ** 2)


def gust(p, seed, k=5, depth=.8):
    """陣風：幾個整數頻率的慢波疊起來，循環一圈剛好接回去"""
    r = rng(seed); y = sum(np.sin(2 * np.pi * (i * p + r.random())) / i ** .5 for i in range(1, k + 1)); return np.exp(depth * y)


def wrap(events, gain):
    """單次的聲音放進循環，超出尾巴的接回開頭"""
    n = LOOP_S * SR; y = np.zeros(n)
    for at, x in events:
        i = int(at * SR) % n; idx = (i + np.arange(len(x))) % n; np.add.at(y, idx, x)
    return y / max(1e-9, np.abs(y).max()) * gain


def chirp(r, base):
    y = np.zeros(int(.5 * SR))
    for j in range(int(r.integers(2, 5))):
        t = t_(.07); f = base * (1 + .18 * np.sin(np.pi * t / .07 * r.uniform(.6, 1.4)) + r.uniform(-.05, .05)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.hanning(len(t)) ** 1.5; i = int(j * .1 * SR); y[i:i + len(x)] += x
    return y


def far(x, seed, s=.7, hi=3500):
    """拉遠：尾巴加長、高頻吃掉"""
    ir = burst(seed, s, s / 4, 200, hi); y = signal.fftconvolve(x, ir / np.sqrt((ir ** 2).sum())); return .4 * np.pad(filt(x, None, hi), (0, len(y) - len(x))) + y


def wind(seed, c, lo, hi, tilt, move, k=4, whistle=0.0, note=700):
    """連續的寬頻風：整段往高頻遞減，陣風來時高頻跟著亮；whistle 是縫隙的哨音"""
    def shape(f, p):
        g = np.log(gust(p, seed, k, 1)) / 2; g = g / 1.5          # 約 −1～1
        top = hi * 2 ** (move * g); body = (f / 200) ** -tilt / (1 + (lo / f) ** 4) / (1 + (f / top) ** 3)
        line = band(f, note * 2 ** (.45 * g + .2 * np.sin(2 * np.pi * (2 * p + .3))), .14) * np.exp(1.2 * g)
        return body * np.exp(.45 * g) + whistle * line
    return loop_noise(seed + c, shape)


def ambience(name, ch):
    c = ch * 50; r = rng(900 + len(name))          # 單次的聲音左右聲道同一個時間，風聲左右不同
    if name == 'void':
        return loop_noise(1 + c, lambda f, p: band(f, 55, .9) * gust(p, 1, 3, .3) + .10 * band(f, 300, 1.4) * gust(p, 2, 4, .4)) + .25 * loop_noise(4 + c, lambda f, p: band(f, 110, .07) + .5 * band(f, 164.8, .05) * gust(p, 5, 3, .4)) + .05 * wind(6, c, 200, 1600, .3, .8)
    if name == 'forest':
        birds = wrap([(at, far(chirp(r, b), 7 + i + c) * a) for i, (at, b, a) in enumerate(((1.3, 3400, .6), (4.9, 2700, .35), (6.1, 3500, .8), (10.4, 4100, .3), (12.7, 2800, .5)))], .5)
        return wind(11, c, 90, 3600, .85, .5) + .12 * loop_noise(12 + c, lambda f, p: band(f, 3600, .9) * gust(p, 11, 6, .35)) + birds
    if name == 'ice':
        ticks = wrap([(at, far(pings(int(at * 100) + c, .8, 7, 3000, 8000, .012, .15), 3, .9, 9000)) for at in (2.2, 5.7, 9.1, 13.6)], .3)
        return wind(21, c, 70, 1800, .75, .8, 4, .5, 760) + ticks
    if name == 'magma':
        blobs = wrap([(at, bubbles(int(at * 97) + c, .6, 3, 55, 190, 0)) for at in np.sort(r.uniform(0, LOOP_S, 26))], 1.6)
        crack = wrap([(at, burst(int(at * 91) + c, .08, .006 * r.uniform(.5, 2), 500, 5000) * r.uniform(.15, 1) ** 2) for at in r.uniform(0, LOOP_S, 90)], .6)
        return loop_noise(31 + c, lambda f, p: band(f, 60, .8) * gust(p, 31, 4, .3)) + .35 * wind(32, c, 60, 700, .8, .5) + blobs + crack
    if name == 'desert': return wind(41, c, 120, 2200, .7, .8, 5, .25, 520) + .06 * loop_noise(42 + c, lambda f, p: band(f, 6500, 1.1) * gust(p, 41, 5, .5))
    raise KeyError(name)


AMBIENCES = ['void', 'forest', 'ice', 'magma', 'desert']


# ---------- 輸出 ----------
def write(name, x, quality):
    p = os.path.join(OUT, name + '.ogg'); x = np.atleast_2d(x); ch = x.shape[0]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(quality), p], input=x.T.astype(np.float32).tobytes(), check=True)
    src = {os.path.basename(v): hashlib.sha256(open(v, 'rb').read()).hexdigest() for v in USED.pop('now', {}).values()}
    print(name, f'{os.path.getsize(p) / 1024:.0f} KB', f'{x.shape[1] / SR:.2f}s', ' + '.join(sorted(src)) or '全部合成', sep='\t')
    code = lambda f: (re.search(r'_(s\d\d)\.wav$', f) or [None, None])[1]
    layers = '＋'.join(f'{f}（{PACKS[code(f)]}）' for f in sorted(src)) or '沒有取樣，全部合成'
    folder, cue = ('ambience', 'AMBIENCE') if name.startswith('amb_') else ('sfx', re.sub(r'_\d$', '', name).upper())
    LEDGER.append(f'| `assets/audio/{folder}/{name}.ogg` | {cue} | 疊層與合成：{layers} | TACTICAL.OS mix | tools/assets/audio/build_sfx.py | CC0 1.0 | No (Public Domain) | {datetime.date.today()} |  | {" ".join(src[f] for f in sorted(src))} |')


def main():
    global LIB, OUT
    LIB, OUT = sys.argv[1], sys.argv[2]; want = tuple(sys.argv[3:]); os.makedirs(OUT, exist_ok=True)
    jobs = [(f'ult_{n}_{v}', lambda n=n, v=v: settle(master(ult(n, v), tail=.6), HOLD_S.get(n, .15)), 5) for n in ULTS for v in (1, 2)]
    jobs += [(f'charge_{n}', lambda n=n: master(charge(n), crest=9, tail=.01, head=.05), 4) for n in CHARGES]
    jobs += [(f'{n}_{v}', lambda n=n, v=v: settle(master(small(n, v), crest=9, tail=.25), .3 if n == 'cast_dark' else .12), 4) for n, c in SMALLS.items() for v in range(1, c + 1)]
    # 環境音左右同一個增益；−26 dB 只是檔案本身的響度，遊戲裡多大聲由 constants/audio.ts 定
    jobs += [(f'amb_{n}', lambda n=n: (lambda y: y / np.sqrt((y ** 2).mean()) * db(-26))(np.stack([filt(np.tile(ambience(n, c), 2), 30)[LOOP_S * SR:] for c in (0, 1)])), 3) for n in AMBIENCES]
    for name, make, q in jobs:
        if not want or name.startswith(want): write(name, make(), q)
    open(os.path.join(OUT, 'ledger.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(LEDGER) + '\n')


if __name__ == '__main__': main()
