# Approved faction skin profiles

These three JSON profiles are offline Blender inputs, not runtime appearance data.
They preserve the approved Lionheart / Ashen five-role male and female designs.
The shared warrior profile resolves source textures from the repository root.

The sprite atlases baked from them, and the scripts that baked those, were removed with the 2.5D
renderer (ADR 0066); the last copy is under the local tag `archive/last-25d`. Today only
`tools/assets/blender/lionheart_skin.py` and `lionheart_roles.py` read these files, for the prototype
page export.
