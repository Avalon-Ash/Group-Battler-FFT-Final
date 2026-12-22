# Offline Blender Scripts

Offline only; the game never imports these. Run them with Blender 4.2+ (`blender -b -P <script> -- <args>`); each script's header has its exact usage.

| Script | Purpose |
| :-- | :-- |
| `render_obstacle.py` → `pack_obstacles.py` | Obstacle and small ground-decor sprites (`public/assets/obstacles/`); camera, light and toon ramp come from `bake_common.py` |
| `export_sheep_glb.py` | The polymorph sheep model (`public/assets/units3d/sheep.glb`) |
| `decimate_cover.py` | Face reduction for the ground-cover plants; called by `tools/assets/bake_ground_cover.py` |
| `role_cfg.py` | Role table: which KayKit parts and clips each role uses. Read by `tools/assets/units/build.py` and checked by `tests/UnitModelCatalog.test.ts` |
| `export_unit_glb.py` with `lionheart_skin.py`, `lionheart_roles.py`, `ashen_hair.py` | Faction-skinned glb export for the real-time prototype page (`proto3d/`) |

The unit models the game uses are built by `tools/assets/units/` (ADR 0065).
