# Asset Processing Tools

Standalone tools for making and checking art assets. Nothing here runs in the game.

| Folder / script | What it makes |
| :-- | :-- |
| `units/` | The 3D unit models (`docs/plans/unit-remodel.md`, ADR 0065) |
| `scenery/` | Trees, hedges and ground plants for the 3D renderer |
| `blender/` | Obstacle sprites, the polymorph sheep, cover decimation; see `tools/assets/blender/README.md` |
| `vfx-film/` | Effect film sheets |
| `scorch/` | The scorch mark texture |
| `app-icon/build.py` | The browser-tab and home-screen icons in `public/`, cut from the unit concept painting |
| `gen-skill-glyphs.mjs`, `status-icons.py` | UI glyphs and status icons |

## Art Candidate Board (`art-board.py`)

Pastes candidate images onto real game captures at their on-screen height, plus a grayscale cell and a nearest-neighbor zoom per candidate. Used by the `art-round` skill for the hero-asset gate. Exit 1 when a candidate has no transparent pixel (baked background).

### Command:
Run `npm run r3d:shots` first to make the backgrounds (terrain only: obstacle models, ground cover, sky, haze and colour grading are off, so the ground is plainer than in the shipped game).

```bash
python tools/assets/art-board.py <candidate.png ...> --bg tools/ui-e2e/out/r3d-shots/FOREST.png tools/ui-e2e/out/r3d-shots/MAGMA.png --height 43 --out tools/ui-e2e/out/board.png
```
