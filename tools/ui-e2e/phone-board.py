"""Phone comparison board composer for `npm run r3d:phone-board`.

Reads the frozen phone screenshots and `result.json` produced by
`tools/ui-e2e/r3d-phone-board.mjs` (default `docs/plans/render-arch/look/phone/`)
and writes one three-column board JPEG per moment:
  `board_<moment>.jpg`

Columns (equal height, left to right):
  1. Old pipeline with lighting (`lit=1`) - native pixel size, never scaled
  2. New renderer (`r3d=1`, phone defaults) - native pixel size, never scaled
  3. Cinderwatch reference (`docs/plans/render-arch/benchmark/cw_*.jpg`) -
     center-cropped to the phone aspect ratio and resized to match the phone height

Usage:
  python tools/ui-e2e/phone-board.py [--dir <phone_out_dir>] [--ref <cw_image.jpg>]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Dict, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT_DIR = ROOT / "docs" / "plans" / "render-arch" / "look" / "phone"
BENCHMARK_DIR = ROOT / "docs" / "plans" / "render-arch" / "benchmark"

# Biome -> Cinderwatch benchmark reference image filename
BIOME_REF_MAP: Dict[str, str] = {
    "MAGMA": "cw_ember.jpg",
    "FOREST": "cw_fen.jpg",
    "ICE": "cw_frost.jpg",
    "DESERT": "cw_dunes.jpg",
    "VOID": "cw_ashen.jpg",
}
DEFAULT_REF_NAME = "cw_ember.jpg"

# Layout constants (native DPR 3 phone screenshots are 1179x2085)
HEADER_H = 48
COL_GAP = 12
PAD = 12
TEXT_PAD_X = 10
TEXT_PAD_Y = 10
FONT_SIZE = 24
JPEG_QUALITY = 92
BG_COLOR = (18, 20, 26)
HEADER_BG = (28, 32, 42)
FG_COLOR = (236, 240, 248)

FONT_CANDIDATES = (
    "consola.ttf",
    "C:/Windows/Fonts/consola.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "DejaVuSansMono.ttf",
)


def load_font(size: int) -> ImageFont.ImageFont:
    for candidate in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    return ImageFont.load_default()


def resolve_reference(ref_arg: Optional[str], scene_id: Optional[str]) -> Path:
    if ref_arg:
        path = Path(ref_arg)
        if not path.is_absolute():
            path = ROOT / path
        if not path.is_file():
            raise FileNotFoundError(f"Cinderwatch reference not found: {path}")
        return path

    preferred = BIOME_REF_MAP.get(str(scene_id or "").upper(), DEFAULT_REF_NAME)
    candidate = BENCHMARK_DIR / preferred
    if candidate.is_file():
        return candidate

    matches = sorted(BENCHMARK_DIR.glob("cw_*.jpg"))
    if matches:
        return matches[0]
    raise FileNotFoundError(f"No cw_*.jpg reference image found under {BENCHMARK_DIR}")


def crop_to_aspect_and_size(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Center-crop `img` to match target_w:target_h, then resize to (target_w, target_h)."""
    src_w, src_h = img.size
    target_ratio = target_w / target_h
    src_ratio = src_w / src_h

    if src_ratio > target_ratio:
        crop_h = src_h
        crop_w = max(1, round(src_h * target_ratio))
    else:
        crop_w = src_w
        crop_h = max(1, round(src_w / target_ratio))

    left = (src_w - crop_w) // 2
    top = (src_h - crop_h) // 2
    cropped = img.crop((left, top, left + crop_w, top + crop_h))
    resample = getattr(Image, "Resampling", Image).LANCZOS
    return cropped.resize((target_w, target_h), resample)


def compose_board(
    old_img: Image.Image,
    r3d_img: Image.Image,
    ref_img: Image.Image,
    headers: Tuple[str, str, str],
    font: ImageFont.ImageFont,
) -> Image.Image:
    if old_img.size != r3d_img.size:
        raise ValueError(
            f"Phone shots must share native size: old_lit={old_img.size} vs r3d={r3d_img.size}"
        )

    col_w, col_h = old_img.size
    ref_col = crop_to_aspect_and_size(ref_img, col_w, col_h)
    columns = (old_img, r3d_img, ref_col)

    board_w = PAD * 2 + col_w * 3 + COL_GAP * 2
    board_h = PAD * 2 + HEADER_H + col_h
    board = Image.new("RGB", (board_w, board_h), BG_COLOR)
    draw = ImageDraw.Draw(board)

    for idx, (col_img, title) in enumerate(zip(columns, headers)):
        x = PAD + idx * (col_w + COL_GAP)
        y_header = PAD
        y_img = PAD + HEADER_H
        draw.rectangle((x, y_header, x + col_w - 1, y_img - 1), fill=HEADER_BG)
        draw.text((x + TEXT_PAD_X, y_header + TEXT_PAD_Y), title, fill=FG_COLOR, font=font)
        board.paste(col_img, (x, y_img))

    return board


def main() -> int:
    parser = argparse.ArgumentParser(description="Build 3-column phone comparison boards.")
    parser.add_argument("--dir", type=Path, default=DEFAULT_OUT_DIR, help="Directory with phone PNGs and result.json")
    parser.add_argument("--ref", type=str, default=None, help="Optional Cinderwatch reference jpg path")
    args = parser.parse_args()

    out_dir = args.dir if args.dir.is_absolute() else (ROOT / args.dir)
    meta_path = out_dir / "result.json"
    if not meta_path.is_file():
        print(f"phone-board: missing {meta_path}", file=sys.stderr)
        return 1

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    moments = meta.get("moments") or []
    if not moments:
        print(f"phone-board: no moments in {meta_path}", file=sys.stderr)
        return 1

    ref_path = resolve_reference(args.ref, meta.get("sceneId"))
    ref_img = Image.open(ref_path).convert("RGB")
    font = load_font(FONT_SIZE)

    r3d_meta = meta.get("r3d") or {}
    world_scale = r3d_meta.get("worldScale")
    msaa = r3d_meta.get("msaa")
    scale_label = f"scale {world_scale:.2f}" if isinstance(world_scale, (int, float)) else "phone default"
    msaa_label = f"MSAA {msaa}" if isinstance(msaa, int) else "MSAA ?"

    written = []
    for entry in moments:
        name = entry["name"]
        tick = entry.get("tick")
        old_file = out_dir / entry["files"]["oldLit"]
        r3d_file = out_dir / entry["files"]["r3d"]
        if not old_file.is_file() or not r3d_file.is_file():
            print(f"phone-board: missing PNGs for {name}: {old_file}, {r3d_file}", file=sys.stderr)
            return 1

        old_img = Image.open(old_file).convert("RGB")
        r3d_img = Image.open(r3d_file).convert("RGB")

        headers = (
            f"OLD PIPELINE (lit=1) | {name} t={tick}",
            f"NEW RENDERER (r3d=1, {scale_label}, {msaa_label}) | {name} t={tick}",
            f"CINDERWATCH REF ({ref_path.stem}, cropped)",
        )
        board = compose_board(old_img, r3d_img, ref_img, headers, font)
        dest = out_dir / f"board_{name}.jpg"
        board.save(dest, format="JPEG", quality=JPEG_QUALITY, subsampling=0)
        written.append((dest, board.size, old_img.size))
        print(f"[phone-board] wrote {dest} ({board.size[0]}x{board.size[1]}, phone cols native {old_img.size[0]}x{old_img.size[1]}, ref {ref_path.name})")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
