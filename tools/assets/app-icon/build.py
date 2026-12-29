"""Build the browser-tab and home-screen icons from the unit concept painting.

    python tools/assets/app-icon/build.py [--master out.png]

Writes public/favicon.ico, apple-touch-icon.png, icon-192.png and icon-512.png. index.html and
public/manifest.json point at them by name, so changing the picture needs no other edit.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[3]
PAINTING = ROOT / 'art-source/units/concept/lineup.jpg'
OUT = ROOT / 'public'
SIZE = 1024

# Boxes are fractions of the painting's width, so a rescan at another resolution still lines up.
BLUE_MAGE = (0.6058, 0.0316, 0.8002, 0.3617)
RED_MAGE = (0.6103, 0.4159, 0.7957, 0.7324)
# Height of the pasted figure and its top-left corner, in master pixels. Both faces must stay inside the
# centre 80% circle: Android may crop the icon to it (the manifest declares the same file as maskable).
BLUE_PLACE = (1980, -335, 48)
RED_PLACE = (1950, 122, 16)
SPLIT_TOP, SPLIT_BOTTOM, SPLIT_WIDTH = 650, 374, 22
NIGHT = (5, 8, 17)              # index.html's loading-screen background
SPLIT_COLOR = (255, 250, 235)
BLUE_GLOW, BLUE_EDGE = (92, 190, 250), (12, 34, 84)
RED_GLOW, RED_EDGE = (255, 158, 100), (96, 14, 22)

PAPER_MIN, PAPER_CHROMA = 236, 12   # the painting's paper is not pure white
PAPER_HOLE_PX = 900                 # enclosed paper larger than this is background (staff to hair); smaller is a highlight

# A 16 px tab icon cannot hold the hats, so the small sizes zoom in on the faces.
TAB_CROP = (120, 200, 904, 984)
TAB_SIZES = (16, 32, 48)
TAB_CORNER = 0.18


def cut_out(painting: Image.Image, box: tuple) -> Image.Image:
    rgb = np.asarray(painting.crop([round(v * painting.width) for v in box])).astype(int)
    paper = (rgb.min(2) > PAPER_MIN) & (rgb.max(2) - rgb.min(2) < PAPER_CHROMA)
    labels, count = ndimage.label(paper)
    size = np.bincount(labels.ravel())
    background = set(np.unique(np.concatenate([labels[0], labels[:, 0], labels[:, -1]]))) - {0}
    background |= {i for i in range(1, count + 1) if size[i] > PAPER_HOLE_PX}
    figure = ndimage.binary_opening(~np.isin(labels, list(background)), iterations=2)
    parts, _ = ndimage.label(figure)
    figure = parts == 1 + np.argmax(np.bincount(parts.ravel())[1:])
    figure = ndimage.binary_erosion(figure, iterations=2)
    cut = Image.fromarray(rgb.astype('uint8')).convert('RGBA')
    cut.putalpha(Image.fromarray((figure * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)))
    return cut


def glow(inner: tuple, outer: tuple, cx: int, cy: int, radius: int = 760) -> Image.Image:
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    d = np.clip(np.hypot(x - cx, y - cy) / radius, 0, 1)[..., None] ** 0.8
    return Image.fromarray((np.array(inner) * (1 - d) + np.array(outer) * d).astype('uint8')).convert('RGBA')


def paste(ground: Image.Image, figure: Image.Image, place: tuple, mirror: bool = False) -> Image.Image:
    height, x, y = place
    figure = figure.resize((round(figure.width * height / figure.height), height), Image.LANCZOS)
    if mirror:
        figure = figure.transpose(Image.FLIP_LEFT_RIGHT)
    layer = Image.new('RGBA', ground.size)
    layer.paste(figure, (x, y))
    shade = layer.getchannel('A').filter(ImageFilter.GaussianBlur(22)).point(lambda v: int(v * 0.75))
    ground.paste(Image.new('RGBA', ground.size, NIGHT + (255,)), (0, 0), shade)
    ground.alpha_composite(layer)
    return ground


def master() -> Image.Image:
    painting = Image.open(PAINTING).convert('RGB')
    icon = paste(glow(BLUE_GLOW, BLUE_EDGE, 300, 300), cut_out(painting, BLUE_MAGE), BLUE_PLACE, mirror=True)
    red = paste(glow(RED_GLOW, RED_EDGE, 720, 300), cut_out(painting, RED_MAGE), RED_PLACE)
    side = Image.new('L', (SIZE * 2, SIZE * 2))
    ImageDraw.Draw(side).polygon([(SPLIT_TOP * 2, 0), (SIZE * 2, 0), (SIZE * 2, SIZE * 2), (SPLIT_BOTTOM * 2, SIZE * 2)], fill=255)
    icon.paste(red, (0, 0), side.resize((SIZE, SIZE), Image.LANCZOS))
    line = Image.new('RGBA', (SIZE * 2, SIZE * 2))
    ImageDraw.Draw(line).line([(SPLIT_TOP * 2 + 16, -60), (SPLIT_BOTTOM * 2 - 16, SIZE * 2 + 60)], fill=SPLIT_COLOR + (255,), width=SPLIT_WIDTH * 2)
    line = line.resize((SIZE, SIZE), Image.LANCZOS)
    for blur in (44, 18):
        icon.alpha_composite(line.filter(ImageFilter.GaussianBlur(blur)))
    icon.alpha_composite(line)
    return icon.convert('RGB')


def tab_icon(icon: Image.Image, size: int) -> Image.Image:
    small = icon.crop(TAB_CROP).resize((size, size), Image.LANCZOS).filter(ImageFilter.UnsharpMask(0.6, 60, 0)).convert('RGBA')
    corner = Image.new('L', (size * 8, size * 8))
    ImageDraw.Draw(corner).rounded_rectangle([0, 0, size * 8 - 1, size * 8 - 1], radius=size * 8 * TAB_CORNER, fill=255)
    small.putalpha(corner.resize((size, size), Image.LANCZOS))
    return small


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument('--master', type=Path, help='also save the 1024 px picture here')
    opt = args.parse_args()
    icon = master()
    if opt.master:
        icon.save(opt.master)
    # iOS rounds the corners itself and shows transparency as black: the home-screen files stay square and opaque.
    for name, size in (('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)):
        icon.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
    tabs = [tab_icon(icon, size) for size in TAB_SIZES]
    tabs[-1].save(OUT / 'favicon.ico', sizes=[(s, s) for s in TAB_SIZES], append_images=tabs[:-1])


if __name__ == '__main__':
    main()
