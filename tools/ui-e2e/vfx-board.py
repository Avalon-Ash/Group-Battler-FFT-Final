"""Comparison boards and numbers from `perf:vfx-strip` runs (e.g. lit=0 vs lit=1, or blue vs red counterparts).

usage:
  pair boards:   python tools/ui-e2e/vfx-board.py --a <stripDirA> --b <stripDirB> --pair <idA>[:<idB>] ... --out <dir>
                 [--blind --seed N [--invert] --key <answers.json>] [--metrics <numbers.json>]
  contact sheet: python tools/ui-e2e/vfx-board.py --sheet <stripDir> --ids <id> ... --out <file.png>

Each strip dir is a `vfx-strip --out` folder (strips.json + <id>_<BIOME>.png). Every image stays within
MAX_SIDE px so a reviewer reading it sees native size (a unit is about 40 px tall).
Pair board, two images per pair:
  <name>_1.png  key frames of A then B at native size, wrapped KEY_PER_ROW per row, each frame labelled with its
                index (one frame = 0.05 s, HIT = impact). Key frames are picked per side from its own impact:
                first frame after the cast, half way to impact, impact-2, impact, impact+3, impact+8, last frame.
  <name>_2.png  impact frame of A and of B at ZOOM x in colour and grayscale, then both impact frames as full
                screens at FULL_SCALE.
--blind labels the sides X/Y in a seeded random order, names the files board_NN_*.png and writes which run is X
to --key (keep that file away from the reviewers). --invert with the same seed swaps every board for the second
reviewer. --metrics writes, per side: brightPeak / whitePeak (pixels above BRIGHT_LUMA / WHITE_MIN more than frame
0), whiteFrames, coverFramesAfterHit (frames from the hit on where the target's body box changed by more than
COVER_DIFF on average against frame 0) and the 99th luma percentile at the hit.
Contact sheet: for each id the half-way-to-impact frame, the impact frame and impact+3, centre-cropped to TILE.
"""
import argparse
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

MAX_SIDE = 2000        # px: Read tools downscale anything larger, so boards stay within this on both sides
LABEL_H = 16           # px of the text strip above each row
GAP = 6                # px between frames
KEY_PER_ROW = 4        # key frames per row (7 key frames -> two rows per side)
ZOOM = 2               # magnification of the impact close-up
FULL_SCALE = 0.5       # scale of the full-screen impact frame
POST_IMPACT = (3, 8)   # frames after impact shown in the key rows (0.15 s and 0.4 s)
TILE = (300, 200)      # contact-sheet crop per frame (native px, centred on the caster-target midpoint)
SHEET_COLS = 2         # skills per contact-sheet row (3 frames each)
WHITE_MIN = 235        # a pixel is "white" when its darkest channel is at least this (8-bit)
BRIGHT_LUMA = 200      # a pixel is "bright" (bloom, tinted wash) when its luma is at least this
WHITE_FRAME_PX = 200   # a frame counts as washed out when it has this many more white pixels than frame 0
BODY_HALF_W = 14       # target body box around the target's footX / bodyCenterY at frame 0 (px at DPR 1): half width,
BODY_UP, BODY_DOWN = 26, 18   # and how far it reaches above (head) and below the body centre
COVER_DIFF = 35        # mean |RGB change| vs frame 0 inside the body box above which the target counts as covered
BG = (24, 24, 28)
FG = (235, 235, 235)


def load(strip_dir):
    meta = json.loads((Path(strip_dir) / 'strips.json').read_text(encoding='utf-8'))
    return meta, {row['id']: row for row in meta['strips']}


def frames_of(strip_dir, row):
    sheet = Image.open(Path(strip_dir) / row['file']).convert('RGB')
    cw, ch = row['crop']['width'], row['crop']['height']
    crops = [sheet.crop((i * cw, 0, (i + 1) * cw, ch)) for i in range(row['frameCount'])]
    w = row['canvas']['width']
    impact_full = sheet.crop((w, ch, 2 * w, ch + row['canvas']['height']))
    return crops, impact_full


def hit_of(row):
    return row['impactIndex'] if row['impactIndex'] is not None else (row['frameCount'] - 1) // 2


def key_indices(row):
    last = row['frameCount'] - 1
    hit = hit_of(row)
    picks = [1, max(1, hit // 2), hit - 2, hit, hit + POST_IMPACT[0], hit + POST_IMPACT[1], last]
    return sorted({min(last, max(0, i)) for i in picks}), hit


def fit(img):
    """Shrink only when a board would exceed MAX_SIDE (logged, so a reviewer is told it is not native)."""
    scale = min(1.0, MAX_SIDE / img.width, MAX_SIDE / img.height)
    if scale < 1.0:
        print('  note: board scaled to %.2f to fit %d px' % (scale, MAX_SIDE))
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.BILINEAR)
    return img


def key_board(sides):
    """sides: [(label, crops, indices, hit)] -> key frames, KEY_PER_ROW per row, A's rows then B's rows."""
    cw, ch = sides[0][1][0].size
    cw = max(cw, max(s[1][0].width for s in sides))
    ch = max(ch, max(s[1][0].height for s in sides))
    rows_per_side = [(len(s[2]) + KEY_PER_ROW - 1) // KEY_PER_ROW for s in sides]
    width = KEY_PER_ROW * (cw + GAP)
    height = sum(r * (ch + LABEL_H) for r in rows_per_side) + len(sides) * LABEL_H
    out = Image.new('RGB', (width, height), BG)
    draw = ImageDraw.Draw(out)
    y = 0
    for (label, crops, indices, hit), nrows in zip(sides, rows_per_side):
        draw.text((2, y + 2), 'side %s' % label, fill=FG)
        y += LABEL_H
        for k, i in enumerate(indices):
            r, c = divmod(k, KEY_PER_ROW)
            x, yy = c * (cw + GAP), y + r * (ch + LABEL_H)
            draw.text((x + 2, yy + 2), '%s f%d%s' % (label, i, ' HIT' if i == hit else ''), fill=FG)
            out.paste(crops[i], (x, yy + LABEL_H))
        y += nrows * (ch + LABEL_H)
    return fit(out)


def impact_board(sides):
    """sides: [(label, crops, full, hit)] -> impact at ZOOM x colour+gray per side, then both full screens."""
    zooms = []
    for label, crops, full, hit in sides:
        big = crops[hit].resize((crops[hit].width * ZOOM, crops[hit].height * ZOOM), Image.NEAREST)
        zooms.append((label, hit, big, ImageOps.grayscale(big).convert('RGB')))
    zw = max(z[2].width for z in zooms)
    zh = max(z[2].height for z in zooms)
    fw, fh = int(sides[0][2].width * FULL_SCALE), int(sides[0][2].height * FULL_SCALE)
    width = max(2 * (zw + GAP), len(sides) * (fw + GAP))
    height = len(zooms) * (zh + LABEL_H) + fh + LABEL_H
    out = Image.new('RGB', (width, height), BG)
    draw = ImageDraw.Draw(out)
    y = 0
    for label, hit, colour, gray in zooms:
        draw.text((2, y + 2), 'side %s impact f%d at %dx: colour | grayscale' % (label, hit, ZOOM), fill=FG)
        out.paste(colour, (0, y + LABEL_H))
        out.paste(gray, (zw + GAP, y + LABEL_H))
        y += zh + LABEL_H
    for k, (label, _, full, hit) in enumerate(sides):
        draw.text((k * (fw + GAP) + 2, y + 2), 'side %s impact f%d, whole screen at %.1fx' % (label, hit, FULL_SCALE),
                  fill=FG)
        out.paste(full.resize((fw, fh), Image.BILINEAR), (k * (fw + GAP), y + LABEL_H))
    return fit(out)


def metrics(row, crops):
    """Numbers for one strip: washed-out area and how long the target's body stays covered after the hit."""
    import numpy as np
    arr = [np.asarray(c, dtype=np.int16) for c in crops]
    white = [int((a.min(axis=2) >= WHITE_MIN).sum()) for a in arr]
    luma = [0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2] for a in arr]
    bright = [int((l >= BRIGHT_LUMA).sum()) for l in luma]
    hit = hit_of(row)
    cx = row['positions'][0]['target']['x'] - row['crop']['x']
    cy = row['positions'][0]['target']['y'] - row['crop']['y']
    x0, x1 = int(cx - BODY_HALF_W), int(cx + BODY_HALF_W)
    y0, y1 = int(cy - BODY_UP), int(cy + BODY_DOWN)
    box0 = arr[0][y0:y1, x0:x1]
    cover = [float(np.abs(a[y0:y1, x0:x1] - box0).mean()) for a in arr]
    return {
        'brightPeak': max(b - bright[0] for b in bright),
        'whitePeak': max(w - white[0] for w in white),
        'whiteFrames': sum(1 for w in white if w - white[0] > WHITE_FRAME_PX),
        'coverFramesAfterHit': sum(1 for c in cover[hit:] if c > COVER_DIFF),
        'coverPeak': round(max(cover), 1),
        # mean chroma (max-min channel, 0-255) of the bright pixels at the hit: low = washed to white/cream
        'brightChromaAtHit': round(float((arr[hit].max(axis=2) - arr[hit].min(axis=2))[luma[hit] >= BRIGHT_LUMA].mean()
                                         if (luma[hit] >= BRIGHT_LUMA).any() else 0.0), 1),
        'lumaP99AtHit': round(float(np.percentile(luma[hit], 99)), 1),
        'frames': len(crops), 'hit': hit, 'capped': bool(row.get('capped')),
    }


def contact_sheet(strip_dir, ids, out_path):
    _, rows = load(strip_dir)
    tw, th = TILE
    cell_w = 3 * (tw + GAP)
    nrows = (len(ids) + SHEET_COLS - 1) // SHEET_COLS
    out = Image.new('RGB', (SHEET_COLS * (cell_w + GAP), nrows * (th + LABEL_H)), BG)
    draw = ImageDraw.Draw(out)
    for n, sid in enumerate(ids):
        row = rows[sid]
        crops, _ = frames_of(strip_dir, row)
        hit = hit_of(row)
        r, c = divmod(n, SHEET_COLS)
        x0, y0 = c * (cell_w + GAP), r * (th + LABEL_H)
        for k, i in enumerate((max(1, hit // 2), hit, min(len(crops) - 1, hit + POST_IMPACT[0]))):
            img = crops[i]
            left, top = max(0, (img.width - tw) // 2), max(0, (img.height - th) // 2)
            out.paste(img.crop((left, top, left + tw, top + th)), (x0 + k * (tw + GAP), y0 + LABEL_H))
            draw.text((x0 + k * (tw + GAP) + 2, y0 + 2), '%s f%d%s' % (sid, i, ' HIT' if i == hit else ''), fill=FG)
    fit(out).save(out_path)
    print(out_path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--a')
    ap.add_argument('--b')
    ap.add_argument('--pair', action='append', default=[], help='idA or idA:idB')
    ap.add_argument('--out', required=True)
    ap.add_argument('--blind', action='store_true')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--invert', action='store_true', help='same seed, every board with X and Y the other way round')
    ap.add_argument('--key')
    ap.add_argument('--prefix', default='board_', help='blind board file prefix')
    ap.add_argument('--metrics', help='write white-area and target-cover numbers for A and B to this json')
    ap.add_argument('--sheet', help='contact sheet of one strip dir instead of pair boards')
    ap.add_argument('--ids', nargs='*', default=[])
    args = ap.parse_args()
    if args.sheet:
        contact_sheet(args.sheet, args.ids, args.out)
        return
    meta_a, rows_a = load(args.a)
    meta_b, rows_b = load(args.b)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(args.seed)
    answers, numbers = [], []
    for n, pair in enumerate(args.pair, 1):
        id_a, _, id_b = pair.partition(':')
        id_b = id_b or id_a
        sides = [(args.a, id_a, rows_a[id_a]), (args.b, id_b, rows_b[id_b])]
        swapped = args.blind and ((rng.random() < 0.5) != args.invert)
        if swapped:
            sides.reverse()
        labels = ['X', 'Y'] if args.blind else ['A', 'B']
        data = []
        for (d, sid, row), label in zip(sides, labels):
            crops, full = frames_of(d, row)
            indices, hit = key_indices(row)
            data.append((label, crops, full, indices, hit, d, sid, row))
        name = '%s%02d' % (args.prefix, n) if args.blind else '%s_vs_%s' % (id_a, id_b)
        key_board([(l, c, i, h) for l, c, _, i, h, *_ in data]).save(out_dir / (name + '_1.png'))
        impact_board([(l, c, f, h) for l, c, f, _, h, *_ in data]).save(out_dir / (name + '_2.png'))
        answers.append({'board': name, **{l: {'dir': d, 'id': sid} for l, *_, d, sid, _ in data}})
        if args.metrics:
            numbers.append({'pair': pair, 'a': metrics(rows_a[id_a], frames_of(args.a, rows_a[id_a])[0]),
                            'b': metrics(rows_b[id_b], frames_of(args.b, rows_b[id_b])[0])})
        print(name)
    if args.metrics:
        Path(args.metrics).write_text(json.dumps({'a': args.a, 'b': args.b, 'rows': numbers}, indent=2),
                                      encoding='utf-8')
        def side(v):
            return 'bright %6d white %6d/%2df cover %2df p99 %5.1f chroma %5.1f' % (
                v['brightPeak'], v['whitePeak'], v['whiteFrames'], v['coverFramesAfterHit'], v['lumaP99AtHit'],
                v['brightChromaAtHit'])
        for m in numbers:
            print('%-12s A %s | B %s' % (m['pair'], side(m['a']), side(m['b'])))
    if args.key:
        Path(args.key).write_text(json.dumps({'a': meta_a.get('lit'), 'b': meta_b.get('lit'), 'boards': answers},
                                             indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
