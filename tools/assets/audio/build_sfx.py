# 戰鬥、奧義與地圖環境的音檔產生器：把 CC0 素材疊層、補合成層，輸出 OGG 與 ledger.md（docs/ASSET_LEDGER.md 的列）。
#   python build_sfx.py <音源庫> <輸出資料夾> [名稱開頭…]
# 音源庫是本機的 C:/Git/_asset_staging/audio_sfx（只讀，不進版控）。亂數固定種子，重跑結果相同。
# 落地主擊貼著檔頭（和傷害同一刻），飛濺、碎屑與餘震依畫面延後。
import datetime, glob, hashlib, os, re, subprocess, sys
from functools import lru_cache
import numpy as np
from scipy import signal

SR = 48000
LIB = OUT = ''
USED = {}
LEDGER = []
# 合集檔名尾巴的來源代號（音源庫的 LICENSES.txt），全部 CC0 1.0
PACKS = {'s01': "CoMiGo's Bleeps and Bloops", 's02': 'Kenney Impact Sounds', 's03': 'Kenney RPG Audio', 's04': 'Kenney Sci-fi Sounds',
         's06': 'lentikula Basic Spell Impacts', 's07': 'lentikula Druid Spell Impacts', None: 'Still North Media – Medieval Sound Effects – Weapon Textures'}
FREESOUND = {'fs_588277': 'marchelonia', 'fs_182112': 'PixelsphereStudios', 'fs_251759': 'misosound', 'fs_231765': 'unfa', 'fs_560510': 'Nox_Sound'}


# ---------- 讀檔與基本處理 ----------
# 只索引已核對 CC0 的素材包，不掃音源庫其他目錄。
@lru_cache(None)
def sources(lib):
    return sorted(p for pack in ('untamedpixels_150_combat', 'stillnorth_medieval_weapon_textures', 'haeldb_male_grunts', 'freesound_cc0_2026-12-28')
                  for p in glob.glob(os.path.join(lib, pack, '**', '*.*'), recursive=True) if p.endswith(('.wav', '.ogg')))


def load(name):
    hits = [p for p in sources(LIB) if os.path.basename(p).startswith(name)]
    if len(hits) != 1: raise SystemExit(f'素材名稱必須唯一：{name} {hits}')
    path = hits[0]
    USED.setdefault('now', {})[os.path.basename(path)] = path
    return decode(path)


@lru_cache(None)
def decode(path):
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


def loudest(x, seconds):
    """最響一窗的均方根，短檔視為尾巴補零。"""
    w = int(seconds * SR)
    e = np.concatenate(([0.], np.cumsum(x*x)))
    return np.sqrt((np.max(e[w:] - e[:-w]) if len(x) >= w else e[-1]) / w)


def mix(length, *layers):
    """(起點秒, dB, 波形)；每層先正規化到最響 60 毫秒的響度，dB 才有可比的意思"""
    y = np.zeros(int(length * SR))
    for at, gain, x in layers:
        x = x * db(gain) / max(loudest(x, .06), 1e-6)
        i = int(round(at * SR)); n = min(len(x), len(y) - i)
        if n > 0: y[i:i + n] += x[:n]
    return y


def master(x, crest, hp, tail, edge=0):
    """短窗軟限幅。留住瞬態，避免把密集小招壓成一整片；峰值預留 Vorbis 編碼餘量。edge 是 4.5 kHz 以上多亮幾分貝：刃口、碎裂的清楚度"""
    x = filt(x, hp, 13500)
    if edge: x = x + (db(edge) - 1) * filt(x, 4500, None, 1)
    x /= np.abs(x).max()
    # 引擎取全檔最響 150 ms，單聲峰值上限 −7 dB。
    for drive in np.geomspace(.6, 9, 32):
        y = np.tanh(x * drive) / np.tanh(drive)
        if loudest(y, .15) >= db(-crest): break
    return fade(y, .0007, tail) * db(-5.8)


# ---------- 合成層 ----------
def rng(seed): return np.random.default_rng(seed)
def t_(s): return np.arange(int(s * SR)) / SR


def burst(seed, s, tau, lo, hi):
    t = t_(s); return filt(rng(seed).standard_normal(len(t)), lo, hi) * np.exp(-t / tau)


def pings(seed, s, n, lo, hi, tau, spread):
    """冰原環境音的遠處冰裂。戰鬥碎屑使用 scatter。"""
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


def air(seed, s, lo, hi):
    """頻帶隨時間移動的氣流"""
    n = int(s * SR); f, tt, Z = signal.stft(rng(seed).standard_normal(n), SR, nperseg=2048); c = np.exp(np.linspace(np.log(lo), np.log(hi), len(tt)))
    y = signal.istft(Z * np.exp(-(np.log2(np.maximum(f, 20))[:, None] - np.log2(c)[None]) ** 2 / 0.5), SR, nperseg=2048)[1]
    return y[:n]


# ---------- 戰鬥素材：起音、兵器動作與碎屑 ----------
def strike(x, length, semis=0, lo=45, hi=9000):
    """先對齊原音瞬態再降調，撞擊和碎屑的起點不跟音高走。"""
    x = x[onset(x):]
    if semis: x = pitch(x, semis)
    x = filt(seg(x, 0, length), lo, hi)
    return fade(x, .0007, len(x) / SR * .62)


def punch(i, heavy=True):
    return load(f'impact_punch_{"heavy" if heavy else "medium"}_00{i}')


def crack(i): return load(f'Break_0{i}')
def crunch(i): return load(f'explosion_crunch_00{i}')
def blast(i): return load(f'BlastImpact_0{i}')
def spell(kind, i): return load(f'{kind} Spell Impact {i}_')
# 重量用錄音裡真的低頻：重砲的短促一頂給近戰，低頻爆炸給奧義落地
def kick(i, length=.22): return strike(load(f'HeavyShot_0{i}'), length, 0, 38, 190)
def boom(i, length): return strike(load(f'low_frequency_explosion_00{i}'), length, 0, 34, 150)


def steel(i, length=.15, semis=-7):
    """取摩擦、卡榫和入鞘的短瞬態，降低亮度，保留粗糙的刃口。"""
    name, peak = [('Katana Sheath Fast', 2.63), ('Sabre Draw Fast', 1.88),
                  ('Dagger Sheath Fast', .54), ('Crossbow Lever Trigger', 4.92),
                  ('Seax Draw Fast', .74), ('Katana Draw Fast', .43)][i]
    return strike(seg(load(name), peak - .085, peak + .26), length, semis, 380, 6500)


def swing(i):
    # 取單次揮動，保留最強點前的破風。原音幾乎全在 80 Hz 以下，另外取出中段的氣流。
    name, peak = [('Seax', 3.35), ('Axe', 6.01), ('Spear', 2.38), ('Katana', 8.00)][i]
    x = seg(load(name + ' Swing'), peak - .085, peak + .18)
    return fade(mix(.265, (0, 0, filt(x, 87, 420, 4)), (0, -4, filt(x, 350, 2600))), .047, .14)


def bow(i):
    name, peak = [('English Longbow', 1.28), ('Scythian Recurve', 3.42), ('Crossbow', 2.50)][i]
    return strike(seg(load(name + ' Shoot'), peak - .09, peak + .29), .29, [-5, -3, -8][i], 180, 5600)


def knock(i, length, semis, lo, hi):
    """劍打在盾上的實錄：短、寬頻，沒有餘音"""
    at = [9.04, 14.0, 17.81, 2.46, 21.9][i]
    return strike(seg(load('fs_588277'), at, at + .3), length, semis, lo, hi)


def scatter(x, seed, length, count, lo, hi, size=.05):
    """同一材質的隨機小段。後半段落得較疏，速度與大小不一，沒有固定共鳴。"""
    r = rng(seed); pieces = []
    for at in np.sort(r.power(.76, count)) * (length - size):
        start = int(r.uniform(0, .82) * len(x))
        part = pitch(x[start:start + int(size * SR)], r.uniform(-9, 5))
        part = fade(part, .001, .8 * len(part) / SR)
        pieces.append((at, r.uniform(-8, 0) - 7 * at / length, part))
    return fade(filt(mix(length, *pieces), lo, hi), .002, size)


def rush(seed, length, start, end, attack=.006, release=.65):
    """寬頻掃過。補償上行氣流頻寬變寬的增益，讓包絡決定最響處。"""
    x = air(seed, length, start, end)
    x *= np.geomspace(1, np.sqrt(start / end), len(x))
    return fade(x, attack, length * release)


def flame(seed, length):
    t = t_(length); r = rng(seed)
    knots = np.arange(0, length, .021)
    flutter = np.interp(t, knots, r.uniform(.35, 1, len(knots)))
    return rush(seed + 1, length, 610, 175, .016) * flutter


def forks(seed, length, count):
    """雷弧斷續分叉，單一脈衝只有幾毫秒。"""
    r = rng(seed); y = np.zeros(int(length * SR))
    for at in r.power(.68, count) * length:
        x = burst(int(r.integers(1e9)), .032, r.uniform(.001, .006), 1050, 10400)
        i = int(at * SR); n = min(len(x), len(y) - i)
        y[i:i+n] += x[:n] * r.uniform(.2, 1)
    return fade(y, .0006, .045)


def wet(i, length=.25):
    start = [.55, 1.42, 2.6, 3.53][i]
    return fade(filt(pitch(seg(load('slime_001'), start, start + length), -6), 180, 1600), .006, length * .7)


# ---------- 爆炸的尾音 ----------
# 真的爆炸亮的那一段很快收掉，低的還滾 1～3 秒；只留撞擊聽起來像氣球破掉。
# 名稱 → 全長秒數、尾音到頂時比撞擊小幾分貝（之後直線退到 TAIL_END）、滾動降幾個半音、碎石多大聲（和滾動比，None 是沒有）
TAIL_END = -28
TAILS = {'meteor': (3.0, -4, -5, -3), 'quake': (2.7, -4, -3, -1), 'fire': (2.4, -4, -1, -8), 'lightning': (2.7, -4, -2, None),
         'holy': (2.1, -6, 0, -7), 'void': (2.4, -6, -6, None), 'ice': (2.2, -7, 1, -6), 'arcane': (1.9, -6, 1, None),
         'poison': (1.8, -8, -3, None), 'blood': (1.5, -9, -4, None),
         # 小招與落地一秒來好幾次，尾音短而低，疊起來才不會糊成一片
         'magic_fire': (1.2, -8, 2, None), 'magic_lightning': (1.2, -8, 2, None), 'magic_ice': (1.0, -11, 4, None), 'magic_arcane': (1.0, -9, 3, None),
         'magic_holy': (1.0, -10, 3, None), 'magic_dark': (1.1, -9, -1, None), 'magic_poison': (.9, -12, 1, None),
         'impact_ground': (1.2, -8, 1, -5), 'rumble': (1.2, -8, -1, None), 'collapse': (1.7, -7, -1, -3)}


def echo(x, seed, length, tau):
    """這一聲自己在戰場上的回響：先是幾道疏密不一的反射，後面越來越暗。等距的反射會聽成金屬聲，所以間隔用亂數"""
    r = rng(seed); t = t_(length); ir = filt(r.standard_normal(len(t)), 45, 900) * np.exp(-t / tau) + .6 * filt(r.standard_normal(len(t)), 900, 3200) * np.exp(-t / (tau * .35))
    ir *= np.clip(t / .05, 0, 1); ir /= np.sqrt((ir ** 2).sum())
    for at in np.cumsum(r.uniform(.045, .13, 5)): ir[int(at * SR)] += r.choice([-1, 1]) * .5 * np.exp(-at / tau)
    return signal.fftconvolve(x, ir)[:len(t)]


def roll(name, v, length, semis):
    """低沉的滾動。雷用雷聲本身，其他用森林裡實錄的爆炸，墊一層更低的長尾。"""
    if name.endswith('lightning'): x = filt(pitch(seg(load('Lightning Spell Impact 1_'), .5, 3.6), semis), 55, 1100)
    else: x = filt(pitch(seg(load('fs_251759'), .16 + .05 * v, 2.9), semis - v), 45, 1500)
    return mix(length, (0, 0, x), (0, -3, filt(pitch(load('fs_231765'), semis + 2 * v), 40, 240)))


def stones(v, length):
    a, b = [(3.2, 7.4), (8.2, 10.8)][v % 2]
    return filt(seg(load('fs_560510'), a, min(b, a + length)), 480, 5200)


def tail(x, name, v):
    """接在壓縮之後：先接再壓，尾音會被一起推亮。撞擊過了才進來（引擎用最響的 0.15 秒定音量，尾音擠進去整招會變小聲），之後每 0.25 秒的響度照直線往下退，主體收掉時才不會有斷崖"""
    if name not in TAILS: return x
    length, level, semis, debris = TAILS[name]; t = t_(length); hit = loudest(x, .06); top = min(.36, length * .2)
    layers = [(0, 0, echo(x, 70 + v + len(name), length, length * .16)), (0, -1, roll(name, v, length, semis))]
    if debris is not None: layers.append((.1, debris, stones(v, length - .1)))
    y = mix(length, *layers); w = int(.25 * SR)
    level_now = np.sqrt(signal.fftconvolve(np.pad(y ** 2, w, mode='reflect'), np.ones(w) / w, 'same')[w:-w].clip(1e-9))
    y *= hit * db(level + (TAIL_END - level) * (t - top) / (length - top)) / level_now * np.clip((t - top * .5) / (top * .5), 0, 1)
    dark = filt(y, None, 700); y = dark + (y - dark) * np.exp(-t / (length * .3))
    body = np.pad(x, (0, max(0, len(y) - len(x)))); room = np.abs(x).max() * 1.0001 - np.abs(body)
    return body + room * np.tanh(fade(y, .001, length * .3) / room)      # 尾音只用主體剩下的空間：峰值變高，引擎會把整招壓小聲


# ---------- 肉搏、兵器、地面 ----------
def shear(i, length, semis=0, lo=700, hi=11000):
    """刀刃劃過去：割皮、快抽刀的摩擦聲，寬頻、沒有金屬共鳴。從最響處起，直接收掉。"""
    name, a = [('knife_slice2', .014), ('knife_slice_', .2), ('draw_knife1', .13),
               ('knife_slice2', .245), ('draw_knife2', .085), ('knife_slice_', .045)][i]
    x = pitch(seg(load(name), a, a + .22), semis)
    return fade(filt(seg(x, 0, length), lo, hi), .0007, length * .75)


def rip(seed, length, lo=500, hi=5200):
    """皮與布被扯開：羽片摩擦切成密集小段，越後面越疏。"""
    return scatter(seg(load('Arrow Fletching'), 9.05, 9.9), seed, length, int(length * 190), lo, hi, .022)


def cut(v, heavy):
    """劍與斧砍中：先聽到刃切進去，再撕開，重量晚十幾毫秒才墊上來。重量先到就會變成拳頭。"""
    k = v - 1; s = 420 + 19 * v + 100 * heavy
    if heavy:
        x = mix(.37, (0, 0, shear([0, 2, 5, 4][k], .11, [-5, -8, -4, -9][k])),
                (.012, 0, shear([1, 3, 1, 3][k], .15, [-9, -7, -11, -10][k], 420)),
                (.02, -4, rip(s, .24)), (.026, -9, wet([1, 3, 2, 0][k], .13)),
                (.016, -1, strike(crack(1 + k % 2), .13, -5, 190, 1900)),
                (.018, 4, burst(s, .24, .055, 70, 210)), (.014, 1, burst(s + 7, .16, .036, 210, 620)))
    else:
        x = mix(.24, (0, 0, shear([0, 5, 4, 2][k], .07, [-2, -4, -5, -3][k])),
                (.008, -1, shear([3, 1, 3, 1][k], .1, [-4, -6, -8, -3][k], 520)),
                (.014, -5, rip(s, .15)), (.02, -11, wet([0, 2, 1, 3][k], .09)),
                (.012, 1, burst(s, .13, .03, 90, 250)), (.01, -1, burst(s + 7, .1, .024, 250, 700)))
    # 亮的那一段很快收掉，後半只剩撕開和重量；一路亮到底會像撕紙
    bright = filt(x, 2600); t = np.arange(len(x)) / SR
    return x - bright * (1 - np.exp(-t / (.075 if heavy else .05)))


def arrow(i):
    start = [1.54, 2.20, 2.83][i]
    flight = seg(load('Scythian Recurve Heavy Arrow Pass.wav'), start, start + .25)
    return fade(filt(flight, 320, 4900), .04, .14)


def combat(name, v):
    k = v - 1; s = 300 + 17 * v
    if name == 'hit_light':
        # 短的皮革拍擊，四種接觸面；擦甲只佔起音，讓出下一刀。
        skin = strike(punch(k, False), .081, [-4, 1, -6, -2][k], 92)
        edge = [lambda: steel(4, .078), lambda: wet(1, .08), lambda: steel(3, .08, -5),
                lambda: strike(crack(1), .075, -2, 420, 3200)][k]()
        return mix(.215, (0, 0, skin), (0, -1, kick(1 + k % 3, .12)), (.004, -3, edge),
                   (0, -2, burst(s, .13, .028, 106, 245)),
                   (.009, -5, strike(crack(1 + k % 2), .135, -3, 340, 1900)))
    if name == 'hit_heavy':
        # 先破甲，再傳到身體；第二、四種偏入肉。用實錄低中頻取代持續的低音音符。
        edge = steel([0, 4, 2, 5][k], .12, -10) if k % 2 == 0 else wet(k, .14)
        return mix(.335, (0, 4, kick(1 + k % 3)), (.005, 0, strike(punch(v), .29, [-2, 0, -1, -3][k], 63)),
                   (0, -2, strike(crack(1 + k % 2), .14, -v, 225, 2600)),
                   (.009, -6, edge), (.023, -7, strike(crunch([2, 1, 0, 3][k]), .24, -3, 90, 780)))
    if name.startswith('cut_'): return cut(v, name == 'cut_heavy')
    if name == 'hit_arrow':
        # 箭頭釘進皮甲：一聲又短又實的悶響，刃口只有一點。
        return mix(.17, (0, 0, strike(crack(1 + k % 2), .075, [1, 3, 2][k], 330, 3900)),
                   (0, -3, shear([0, 5, 0][k], .035, [2, 4, -1][k], 1100)),
                   (.004, -2, burst(s, .09, .018, 105, 300)), (.012, -13, wet(k, .06)))
    if name == 'block':
        # 盾是木板包鐵框：木頭悶響，盾往回撞到手臂再悶一聲；那第二下是混戰裡和「砍中」分得開的地方。鐵框只跟著震一下，不留金屬餘音。
        at = [.1, .6, 1.37, 1.83][k]
        rim = strike(seg(load('fs_182112'), at, at + .14), .05, -5, 600, 3800)
        back = [.098, .108, .092, .115][k]
        return mix(.36, (0, 0, knock(k, .1, [-7, -9, -6, -10][k], 150, 3000)),
                   (0, 4, strike(crack(1 + k % 2), .1, [-9, -7, -11, -8][k], 190, 950)),
                   (.002, 2, burst(s, .1, .03, 85, 230)), (.01, -11, rim),
                   (back, -2, strike(crack(2 - k % 2), .16, -11 - k, 150, 800)),
                   (back, -9, knock((k + 2) % 5, .07, -11, 200, 1800)),
                   (back, -4, burst(s + 1, .14, .036, 80, 210)))
    if name == 'block_arrow':
        # 箭釘進盾板：比打在身上硬，箭桿跟著顫幾下，越顫越小。
        step = [.036, .032, .04][k]
        shaft = [(.052 + step * j, -7 - 3 * j, strike(crack(1 + (k + j) % 2), .055, [-5, -3, -7][k] - .5 * j, 220, 1500)) for j in range(6)]
        return mix(.33, (0, 0, knock(k + 1, .06, [-3, -5, -2][k], 260, 3000)),
                   (0, 3, strike(crack(1 + k % 2), .06, [-4, -6, -8][k], 230, 1400)),
                   (.002, 0, burst(s, .08, .02, 110, 300)), *shaft)
    if name == 'slash':
        # 刀往下揮就響，比打到早 0.1 秒：只有刀風與刃口，低頻留給打中那一下，不然會先悶一聲。
        return mix(.29, (0, 0, filt(swing(k), 240)), (.017, -3, rush(s, .24, [950, 610, 1250, 830][k], 240, .054, .72)),
                   (.043, -10, steel([4, 1, 5, 2][k], .11, [-3, -12, -5, -8][k])))
    if name == 'bow':
        return mix(.38, (0, -2, bow(k)), (.003, 0, burst(s, .19, .042, 135, 420)),
                   (.055, -6, arrow(k)))
    if name == 'shield':
        # 盾面接住，短促的扣鎖隨後合上。
        return mix(.34, (0, 1, kick(v, .18)), (0, 0, strike(punch([2, 3, 1][k]), .26, 2, 84)),
                   (0, -3, steel([0, 2, 4][k], .14, -11)), (.054, -6, steel(3, .086, -5-k)),
                   (.012, -4, rush(s, .28, 780, 200, .035, .85)))
    if name == 'cc_stun':
        # 額前一記乾裂，聽覺迅速變暗，隨後抽掉。
        return mix(.37, (0, -2, strike(crack(1 + k % 2), .105, 2, 290, 4200)),
                   (.006, 0, strike(punch(v), .22, 1, 80, 600)),
                   (.02, -2, rush(s, .32, 1150, 115, .013, .83)))
    if name == 'rumble':
        return mix(.43, (0, 0, strike(crunch([0, 3, 1][k]), .4, -3, 58, 450)),
                   (.013, -5, strike(spell('Earth', [3, 4, 2][k]), .34, -5, 170, 720)))
    if name == 'impact_ground':
        return mix(.47, (0, 0, strike(spell('Earth', [4, 1, 3][k]), .43, -2, 62)),
                   (0, -3, strike(crack(1 + k % 2), .16, -4, 160, 3100)),
                   (.045, -7, scatter(crunch(k), s, .34, 11, 220, 2400)))
    if name == 'collapse':
        return mix(.85, (0, 0, strike(crunch([3, 0, 1][k]), .65, -3, 57)),
                   (.057, -2, strike(spell('Earth', v), .69, -6, 145, 2400)),
                   (.12, -4, scatter(crack(1 + k % 2), s, .65, 19, 130, 3200, .08)))
    raise KeyError(name)


COMBAT = {'hit_light': 4, 'hit_heavy': 4, 'cut_light': 4, 'cut_heavy': 4, 'hit_arrow': 3, 'block': 4, 'block_arrow': 3, 'slash': 4, 'bow': 3, 'shield': 3, 'cc_stun': 3,
          'impact_ground': 3, 'rumble': 3, 'collapse': 3}


# ---------- 出手、小招 ----------
def small(name, v):
    k = v - 1; s = 600 + 13 * v
    if name == 'spell_cast':
        # 推出去的一股風：先強後散、由高往低。往上掃和倒放聽起來像卡通
        return mix(.34, (0, 0, rush(s, .33, [780, 640, 900][k], 210, .05, .7)),
                   (.012, -2, strike(spell('Wind', v), .28, -2, 120, 1900)))
    if name == 'cast_dark':
        return mix(.42, (0, 0, rush(s, .41, 670, 145, .18, .55)),
                   (.03, -5, wet(k, .22)))
    if name == 'magic_fire':
        return mix(.49, (0, 0, strike(spell('Fire', [5, 2, 3][k]), .43, 2, 85)),
                   (0, -2, flame(s, .44)), (.04, -11, forks(s+1, .32, 27)))
    if name == 'magic_ice':
        return mix(.43, (0, -2, strike(spell('Ice', [2, 4, 1][k]), .35, -6, 210, 6200)),
                   (0, 0, strike(crack(1 + k % 2), .23, 0, 86, 890)),
                   (.048, -8, scatter(spell('Ice', 1), s, .31, 17, 1500, 7600, .026)))
    if name == 'magic_heal':
        # 一口氣鬆開來，柔起、沒有弦擊與打點。不往上掃：往上掃聽起來像卡通
        return mix(.46, (0, 0, rush(s, .43, [640, 540, 700][k], 300, .11)),
                   (.02, -8, rush(s+1, .42, 2100, 1150, .14)),
                   (.015, -5, fade(strike(spell('Wind', v), .39, 5, 135, 580), .066, .26)))
    if name == 'magic_lightning':
        return mix(.36, (0, 0, strike(spell('Lightning', [1, 4, 2][k]), .32, 2, 83, 3300)),
                   (0, -6, forks(s, .14, 23)), (.017, -4, burst(s+1, .25, .06, 110, 260)))
    if name == 'magic_holy':
        return mix(.39, (0, 0, strike(spell('Wind', [3, 2, 5][k]), .31, 5, 115, 1100)),
                   (0, -6, steel([4, 5, 1][k], .095, -10)), (.015, -4, rush(s, .36, 590, 2100, .043)))
    if name == 'magic_dark':
        return mix(.44, (0, 0, strike(spell('Wind', [1, 3, 5][k]), .39, -5, 85, 730)),
                   (0, -3, rush(s, .38, 730, 130)), (.025, -8, wet(k, .18)))
    if name == 'magic_poison':
        return mix(.52, (0, 0, strike(spell('Water', [4, 2, 5][k]), .39, -4, 95, 2600)),
                   (.02, -7, bubbles(s, .45, 45, 270, 1250)), (0, -5, wet(k)),
                   (.04, -13, burst(s, .4, .15, 2700, 7500)))
    if name == 'magic_arcane':
        return mix(.36, (0, 0, strike(blast(v), .21, -4, 86, 1750)),
                   (.016, -3, rush(s, .32, 1800, 285)), (.01, -11, forks(s+1, .17, 18)))
    if name == 'wind':
        return mix(.42, (0, 0, rush(s, .38, [980, 640, 800][k], 260, .07, .72)),
                   (.017, -3, strike(spell('Wind', [5, 1, 3][k]), .38, 4, 108, 1400)))
    if name == 'spawn':
        return mix(.55, (0, -3, rush(s, .52, 1200, 210, .12)),
                   (.082, 0, strike(spell('Wind', v), .45, 2, 90, 1000)), (.12, -7, steel(k, .18)))
    raise KeyError(name)


SMALLS = {'magic_fire': 3, 'magic_ice': 3, 'magic_heal': 3, 'magic_lightning': 3,
          'magic_holy': 3, 'magic_dark': 3, 'magic_poison': 3, 'magic_arcane': 3,
          'wind': 3, 'cast_dark': 2, 'spell_cast': 3, 'spawn': 3}


# ---------- 蓄力：由檔尾回推，詠唱較短時引擎跳過檔頭 ----------
CHARGES = ['fire', 'ice', 'lightning', 'holy', 'arcane', 'void', 'blood', 'poison', 'physical', 'meteor']
CHARGE_S = 1.45


def ranks():
    """幾個錯開的短促出力聲，放在物理蓄力後方。混成遠處的一群，避開死亡語音。"""
    group = mix(.75, (0, -3, pitch(seg(load('3grunt6.wav'), .41, .95), -3)),
                (.078, -2, pitch(seg(load('3grunt3.wav'), .04, .46), 2)),
                (.16, -4, seg(load('3grunt2.wav'), .42, .91)),
                (.26, -3, pitch(seg(load('3grunt4.wav'), .20, .46), -2)))
    return fade(far(filt(group, 170, 1750), 94, .19, 1800)[:len(group)], .11, .29)


def sustain(x, seed, length, semis=0, lo=60, hi=2400):
    """把一段實錄拉成持續的質地：隨機位置的短片段交疊、每片一樣響，音高的重心從頭到尾不動"""
    r = rng(seed); x = filt(pitch(x, semis), lo, hi); g = int(.16 * SR); w = np.sin(np.pi * np.arange(g) / g); y = np.zeros(int(length * SR) + 2 * g)
    for i in range(0, len(y) - g, g // 2):
        a = int(r.uniform(0, len(x) - g)); part = x[a:a + g]; y[i:i + g] += part * w / max(np.sqrt((part ** 2).mean()), 1e-6)
    return y[g:g + int(length * SR)]


def gather(x, seed, length, count, lo, hi, size=.06):
    """同一材質的碎裂聲，越接近落地越密，也越低沉。只變密不變低的話，亮的那層會越來越蓋過底，聽起來就是音高往上爬"""
    r = rng(seed); pieces = []
    for at in np.append(0, np.sort(r.power(1.6, count - 1))) * (length - size):
        start = int(r.uniform(0, .8) * (len(x) - size * SR)); part = fade(pitch(x[start:start + int(size * SR)], r.uniform(-4, 4) - 10 * at / length), .001, size * .7)
        pieces.append((at, r.uniform(-7, 0) - 5 * at / length, part))
    return filt(mix(length, *pieces), lo, hi)


def surges(seed, length):
    """蓄力的張力：底子慢慢變強，中間有幾陣突然湧上來，間隔不等"""
    r = rng(seed); t = t_(length); level = -21 + 15 * t / length
    for at in np.array([0, .3, .57, .8]) * length + r.uniform(-.04, .04, 4):
        d = t - max(at, 0); level += r.uniform(8, 11) * np.clip(d / .03, 0, 1) * np.exp(-np.clip(d, 0, None) / .11) * (d >= 0)
    return db(level)


def charge(name):
    """詠唱：起手一下、持續、放出。音高不往上走（往上掃和倒放聽起來像卡通），張力靠湧起、碎裂變密和低頻變重"""
    s = CHARGE_S; seed = 800 + CHARGES.index(name)
    rumble = sustain(seg(load('fs_231765'), .4, 5.5), seed, s, -2, 40, 230)
    after = lambda kind, i, a=.25, b=1.8: seg(load(f'{kind} Spell Impact {i}_'), a, b)      # 跳過撞擊那一下，只要後面的質地
    # (dB, 波形)，每層都是整段長
    layers = {
        'fire': lambda: [(0, sustain(after('Fire', 1, .3, 2.6), seed + 1, s, -3, 110, 2200)), (-7, gather(after('Fire', 4, .1), seed + 2, s, 34, 700, 6500))],
        'meteor': lambda: [(0, sustain(after('Fire', 2, .3, 2.6), seed + 1, s, -5, 90, 1500)), (-4, gather(after('Earth', 1, .1, 1.4), seed + 2, s, 18, 260, 2600, .09))],
        'ice': lambda: [(-9, sustain(after('Ice', 3), seed + 1, s, -7, 120, 900)), (0, gather(after('Ice', 1, .05), seed + 2, s, 30, 400, 3600, .075))],
        'lightning': lambda: [(-6, sustain(after('Lightning', 1, .5, 2.9), seed + 1, s, -3, 60, 500)), (2, gather(after('Lightning', 4, .02, 1.2), seed + 2, s, 22, 900, 7500, .045))],
        'holy': lambda: [(0, sustain(after('Wind', 3), seed + 1, s, 2, 420, 1900)), (-9, gather(steel(5, .3, -13), seed + 2, s, 9, 600, 4200, .09))],
        'arcane': lambda: [(-5, sustain(after('Wind', 5), seed + 1, s, -6, 110, 700)), (0, gather(after('Wind', 4, .05), seed + 2, s, 15, 420, 2800, .13))],
        'void': lambda: [(0, sustain(seg(load('fs_251759'), .5, 2.7), seed + 1, s, -7, 60, 700)), (-6, gather(after('Wind', 2, .1), seed + 2, s, 12, 200, 1500, .11))],
        'blood': lambda: [(-6, sustain(after('Water', 3), seed + 1, s, -9, 80, 600)), (0, gather(wet(1, .5), seed + 2, s, 12, 160, 1300, .13))],
        'poison': lambda: [(-5, sustain(after('Water', 2), seed + 1, s, -3, 200, 1800)), (0, gather(after('Water', 5, .05), seed + 2, s, 26, 260, 2600, .07))],
        'physical': lambda: [(-6, sustain(after('Earth', 2, .3), seed + 1, s, -4, 70, 600)), (0, gather(after('Earth', 4, .1, 1.4), seed + 2, s, 20, 260, 2800, .07))],
    }[name]()
    y = mix(s, (0, -14 if name == 'holy' else -3, rumble), *((0, gain, x) for gain, x in layers)) * surges(seed + 3, s)
    # 看得到東西從天上掉的才有呼嘯，而且是往下的；物理多幾聲出力
    if name == 'meteor': y = mix(s, (0, 0, y), (.35, -2, rush(15, 1.1, 1300, 230, .45, .02)))
    # 聖光這條十一招共用，只有光劍真的掉下來，所以壓低壓輕，別讓整段聽起來變亮
    if name == 'holy': y = mix(s, (0, 0, y), (.67, -7, rush(41, .78, 900, 280, .34, .08)))
    if name == 'physical': y = mix(s, (0, 0, y), (s - .79, -6, ranks()))
    return fade(y, .12, .023)


# ---------- 奧義：零點是傷害，攻擊的超低頻由引擎另補 ----------
ULTS = ['fire', 'meteor', 'ice', 'lightning', 'holy', 'bless', 'arcane', 'void',
        'blood', 'pact', 'poison', 'quake', 'blade']


# 落地最底下那一下比主體大幾分貝；祝福和血契沒有打人，不墊
BOOM_DB = {'meteor': 6, 'quake': 6, 'fire': 3, 'lightning': 3, 'holy': 4, 'void': 3, 'ice': 2, 'blood': 2, 'poison': 2, 'arcane': 2, 'blade': 1}
BLADE_STEP_S = .05
BLADE_ACCENTS = (0, -5, -3, -6, -2, -4, -5, 0)


def vortex_phase(t):
    return 2 * np.pi * (2.8*t + 3.3*t*t)


def landing(name, v):
    """低頻固定在中央。兩耳加減同一份高頻動作，手機合成單聲道時能還原原音。"""
    x = ult(name, v)
    if name in BOOM_DB: x = mix(len(x) / SR, (0, 0, x), (0, BOOM_DB[name], boom(0 if name in ('meteor', 'quake') else v - 1, min(.95, len(x) / SR))))
    mid = master(x, 7.6, 34, .14, 9)
    t = np.arange(len(mid)) / SR
    motion = filt(mid, 530, 8700)
    if name in ('arcane', 'blood'):
        side = motion * .44 * np.tanh((t - .115) / .073)
    elif name == 'blade':
        side = motion * .43 * np.cos(np.pi * t / BLADE_STEP_S)
    elif name == 'void':
        side = motion * .46 * np.sin(vortex_phase(t))
    else:
        # 落地後，反射聲隨爆開的碎屑向外展開。
        spread = np.clip((t - .02) / .16, 0, 1)
        side = spread * .23 * (np.roll(motion, int(.012*SR)) - np.roll(motion, int(.019*SR)))
    whole = tail(mid, name, v); rest = whole - np.pad(mid, (0, len(whole) - len(mid)))
    side = np.pad(side, (0, len(whole) - len(side))) + .45 * (np.roll(rest, int(.011*SR)) - np.roll(rest, int(.023*SR)))      # 尾音往兩邊散開
    # 左右差太大的瞬態會讓單聲峰值限制壓低整招。只在峰值附近縮窄，保留中間的重量。
    room = db(-5.3) - np.abs(whole)
    side = room * np.tanh(side / room)
    return np.stack([whole - side, whole + side])


def ult(name, v):
    k = v - 1; s = 1000 + 31 * ULTS.index(name) + v
    if name == 'fire':
        # 白熱爆燃後留一股持續的火柱，火星跟著收。
        return mix(.94, (0, 0, strike(spell('Fire', [2, 5][k]), .78, 0, 50)),
                   (0, -2, strike(crunch([3, 1][k]), .29, 1, 115, 3400)),
                   (.008, -2, flame(s, .82)), (.04, -12, forks(s+2, .72, 97)),
                   (.052, -4, burst(s+3, .76, .26, 77, 280)))
    if name == 'meteor':
        # 砸入、火浪、外圈衝擊。岩塊在火浪上面，最底下只留短震波。
        return mix(1.08, (0, 0, strike(crunch(4), .7, 0, 47, 580)),
                   (0, -1, strike(blast(v), .21, -6, 170, 2800)),
                   (.027, -2, strike(spell('Earth', [1, 3][k]), .62, -4, 112, 2200)),
                   (.072, -3, flame(s, .7)), (.103, -5, scatter(crack(v), s+1, .72, 26, 260, 4200, .084)),
                   (.25, -6, rush(s+2, .52, 360, 66, .052, .86)),
                   (.31, -15, forks(s+3, .64, 47)))
    if name == 'ice':
        # 厚冰先崩，碎片到外沿再裂一次。地表留一絲低得多的霜聲。
        return mix(1.48, (0, 0, strike(crack(v), .34, -7, 60, 1400)),
                   (0, -2, strike(spell('Ice', [2, 4][k]), .51, -5, 220, 7400)),
                   (.045, -4, strike(spell('Ice', [3, 5][k]), .42, -2, 90, 2400)),
                   (.16, -6, scatter(spell('Ice', 1), s, .42, 26, 1050, 8200, .046)),
                   (.248, -7, strike(crack(3-v), .25, 4, 420, 4000)),
                   (.31, -13, rush(s+1, .73, 2300, 720, .065)),
                   (.58, -24, scatter(spell('Ice', 4), s+2, .83, 11, 760, 5200)))
    if name == 'lightning':
        return mix(.73, (0, 0, strike(spell('Lightning', [4, 1][k]), .39, -3, 63, 5800)),
                   (0, -2, strike(blast(3-v), .186, 1, 135, 4600)),
                   (0, -7, forks(s, .177, 42)), (.019, -2, strike(crunch([1, 3][k]), .45, -3, 49, 520)),
                   (.103, -7, burst(s+1, .5, .126, 75, 350)), (.215, -9, rush(s+2, .46, 390, 92)))
    if name == 'holy':
        # 沉重的劍脊卡進石縫，高頻飛散，沒有長時間的金屬共鳴。
        return mix(.72, (0, 0, strike(punch([2, 4][k]), .34, -2)),
                   (0, -1, strike(crack(v), .31, -5, 125, 2300)),
                   (0, -4, steel([0, 2][k], .19, -12)), (.021, -5, steel([1, 5][k], .24, -6)),
                   (.033, -3, rush(s, .49, 405, 1880, .046)),
                   (.155, -9, scatter(load('draw_knife3'), s+1, .45, 24, 1350, 7000, .032)))
    if name == 'bless':
        # 由胸腔向外吐氣，綠環展開時第二層浮起，光柱最後收細。氣流由高往低沉下來，不往上掃
        return mix(1.0, (0, 0, rush(s, .74, [430, 500][k], 200, .052, .83)),
                   (0, -2, fade(strike(spell('Wind', [3, 5][k]), .68, 4, 100, 820), .068, .47)),
                   (.01, -5, rush(s+1, .8, 1700, 420, .07, .8)),
                   (.16, -4, rush(s+2, .56, 620, 240, .105, .76)),
                   (.06, -12, fade(strike(spell('Water', [2, 5][k]), .6, 0, 600, 3000), .1, .47)))
    if name == 'arcane':
        # 水平光束瞬間貫穿，熱流降溫。牽引漩渦依技能資料走 VOID。
        return mix(.71, (0, 0, strike(blast(v), .28, -6, 64, 2700)),
                   (0, -2, strike(load(f'HeavyShot_0{v}'), .37, 3, 65, 740)),
                   (.009, -3, rush(s, .56, 2250, 245, .017, .67)),
                   (.013, -8, forks(s+1, .32, 56)), (.058, -4, rush(s+2, .57, 485, 145, .033)))
    if name == 'void':
        # 負壓向內收，旋轉加速。最後一圈迅速變窄，留下抽空後的空氣。
        t = t_(1.28)
        spin = .58 + .42 * np.cos(vortex_phase(t))
        return mix(1.45, (0, 0, strike(load(f'GravityBomb_0{v}'), .54, 0, 49, 1050)),
                   (0, -1, rush(s, .54, 950, 93, .006, .84)),
                   (.032, -3, strike(spell('Wind', [4, 1][k]), .85, -4, 77, 510)),
                   (.014, -5, rush(s+1, 1.28, 280, 860, .036, .82) * spin),
                   (.033, -13, forks(s+2, 1.28, 95) * spin),
                   (.57, -11, rush(s+3, .82, 400, 84, .084)))
    if name == 'blood':
        return mix(.63, (0, 0, strike(punch([1, 4][k]), .29, -3)),
                   (0, -3, steel([5, 1][k], .16, -10)), (0, -3, rush(s, .42, 310, 1910, .022, .88)),
                   (.009, -2, strike(spell('Water', [3, 1][k]), .37, -8, 95, 1230)),
                   (.027, -5, wet(k)), (.109, -10, scatter(load('slime_001'), s+1, .39, 12, 360, 2400)))
    if name == 'pact':
        beat = strike(punch([2, 3][k]), .24, -3, 57, 265)
        return mix(.82, (0, -1, fade(beat, .011, .16)), (.012, -2, wet(k)),
                   (0, -3, fade(strike(spell('Water', [2, 5][k]), .51, -8, 93, 890), .016, .31)),
                   (.026, -4, rush(s+1, .35, 390, 1260, .052, .81)),
                   (.194, -6, pitch(beat, -3)), (.093, -5, rush(s, .685, 265, 1050, .136, .79)))
    if name == 'poison':
        return mix(.91, (0, 0, strike(spell('Water', [5, 3][k]), .61, -6, 59, 4200)),
                   (0, -2, strike(crunch([0, 1][k]), .32, -2, 74, 670)),
                   (.019, -4, wet(k, .34)), (.056, -7, bubbles(s, .66, 134, 225, 1350)),
                   (.17, -6, scatter(spell('Water', 2), s+1, .46, 36, 340, 4100, .061)),
                   (.105, -12, rush(s+2, .75, 4800, 2020, .15)))
    if name == 'quake':
        return mix(.88, (0, 0, strike(spell('Earth', [4, 1][k]), .55, -5, 49, 1450)),
                   (0, -1, strike(crack(v), .24, -6, 110, 3100)),
                   (.012, -1, strike(crunch([0, 3][k]), .51, -3, 57, 800)),
                   (.076, -4, scatter(spell('Earth', 3), s, .54, 14, 210, 2300, .105)),
                   (.138, -6, strike(crack(3-v), .19, -8, 135, 2100)),
                   (.283, -8, strike(crunch(2), .25, -4, 220, 2300)),
                   (.28, -11, rush(s+1, .54, 930, 240)))
    if name == 'blade':
        # 同一節奏的兩個指定版本：劍刃風暴、疾風百矢。
        cuts = []
        finish = (len(BLADE_ACCENTS) - 1) * BLADE_STEP_S
        for i, accent in enumerate(BLADE_ACCENTS):
            at = i * BLADE_STEP_S
            if v == 1:
                edge = steel([5, 2, 1, 4][i % 4], .082, [-8, -3, -7, -4, -9, -2, -6, -11][i])
            else:
                edge = strike(bow(i % 3), .075, i % 4 - 1)
                if i % 3 == 0: cuts.append((at, -5, pitch(arrow(i // 3), 5)))
            cuts.extend([(at, accent - 2, edge), (at, accent - 2, burst(s+i, .086, .019, 175, 490))])
        return mix(.68, *cuts, (0, 0, strike(punch(3), .2, -2)),
                   (.018, -4, rush(s, .38, 1200, 270, .012, .85)),
                   (finish, 0, strike(punch(2), .28, -4)), (finish, -2, strike(crack(v), .26, -3, 155, 2700)))
    raise KeyError(name)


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
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-bitexact', '-c:a', 'libvorbis', '-q:a', str(quality), p], input=x.T.astype(np.float32).tobytes(), check=True)
    src = {os.path.basename(v): hashlib.sha256(open(v, 'rb').read()).hexdigest() for v in USED.pop('now', {}).values()}
    print(name, f'{os.path.getsize(p) / 1024:.0f} KB', f'{x.shape[1] / SR:.2f}s', ' + '.join(sorted(src)) or '全部合成', sep='\t')
    code = lambda f: (re.search(r'_(s\d\d)\.wav$', f) or [None, None])[1]
    def credit(f):
        if f.startswith('3grunt'): return 'HaelDB – Male Grunt/Yelling sounds'
        if f.startswith('fs_'): return f'Freesound {f[3:-4]} – {FREESOUND[f[:-4]]}'
        return PACKS[code(f)]
    layers = '＋'.join(f'{f}（{credit(f)}）' for f in sorted(src)) or '沒有取樣，全部合成'
    folder, cue = ('ambience', 'AMBIENCE') if name.startswith('amb_') else ('sfx', re.sub(r'_\d$', '', name).upper())
    LEDGER.append(f'| `assets/audio/{folder}/{name}.ogg` | {cue} | 疊層與合成：{layers} | TACTICAL.OS mix | tools/assets/audio/build_sfx.py | CC0 1.0 | No (Public Domain) | {datetime.date.today()} |  | {" ".join(src[f] for f in sorted(src))} |')


def main():
    global LIB, OUT
    LIB, OUT = sys.argv[1], sys.argv[2]; want = tuple(sys.argv[3:]); os.makedirs(OUT, exist_ok=True)
    jobs = [(f'ult_{n}_{v}', lambda n=n, v=v: landing(n, v), 5)
            for n in ULTS for v in (1, 2)]
    jobs += [(f'charge_{n}', lambda n=n: master(charge(n), 10, 60, .014, 5), 4) for n in CHARGES]
    jobs += [(f'{n}_{v}', lambda n=n, v=v: tail(master(combat(n, v), 11, 38, .062, 2 if n.startswith('cut_') else 0 if n.startswith('block') else 7), n, v), 5)
             for n, count in COMBAT.items() for v in range(1, count + 1)]
    jobs += [(f'{n}_{v}', lambda n=n, v=v: tail(master(small(n, v), 10, 85, .08, 6), n, v), 4)
             for n, count in SMALLS.items() for v in range(1, count + 1)]
    # 環境音左右同一個增益；−26 dB 只是檔案本身的響度，遊戲裡多大聲由 constants/audio.ts 定
    jobs += [(f'amb_{n}', lambda n=n: (lambda y: y / np.sqrt((y ** 2).mean()) * db(-26))(np.stack([filt(np.tile(ambience(n, c), 2), 30)[LOOP_S * SR:] for c in (0, 1)])), 3) for n in AMBIENCES]
    for name, make, q in jobs:
        if not want or name.startswith(want): write(name, make(), q)
    open(os.path.join(OUT, 'ledger.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(LEDGER) + '\n')


if __name__ == '__main__': main()
