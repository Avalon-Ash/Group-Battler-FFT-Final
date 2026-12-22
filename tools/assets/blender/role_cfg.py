"""Role table shared by the offline unit scripts (render_unit.py, export_unit_glb.py, ../units/build.py).

One place for: which KayKit glb a role uses, which mesh nodes are shown, which parts take the
faction cloth / robe tint in the non-skin bake, and which clips map to the game animations.
No Blender imports here, so both scripts can load it before touching bpy.
"""

FACTION = {
    'BLUE': {'cloth': (0.06, 0.16, 0.46), 'armor': (0.92, 0.96, 1.08), 'robe_support': (1.55, 1.50, 1.35)},
    'RED':  {'cloth': (0.42, 0.04, 0.03), 'armor': (0.62, 0.54, 0.52), 'robe_support': (0.75, 0.60, 0.55)},
}

ROLE_CFG = {
    'TANK': {
        'glb': 'Knight.glb',
        'show': ['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Cape', 'Knight_Head',
                 'Knight_Helmet', 'Knight_LegLeft', 'Knight_LegRight', '1H_Sword', 'Badge_Shield'],
        'cloth': ['Knight_Cape'], 'support_robe': [],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Melee_Attack_Slice_Diagonal',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'WARRIOR': {
        'glb': 'Barbarian.glb',
        'show': ['Barbarian_ArmLeft', 'Barbarian_ArmRight', 'Barbarian_Body', 'Barbarian_Cape', 'Barbarian_Hat',
                 'Barbarian_Head', 'Barbarian_LegLeft', 'Barbarian_LegRight', '2H_Axe'],
        'cloth': ['Barbarian_Cape'], 'support_robe': [],
        'anims': {'idle': '2H_Melee_Idle', 'walk': 'Walking_A', 'attack': '2H_Melee_Attack_Slice',
                  'hit': 'Hit_A', 'death': 'Death_B'},
    },
    'RANGER': {
        'glb': 'Rogue_Hooded.glb',
        'show': ['Rogue_ArmLeft', 'Rogue_ArmRight', 'Rogue_Body', 'Rogue_Cape', 'Rogue_Head_Hooded',
                 'Rogue_LegLeft', 'Rogue_LegRight', '2H_Crossbow'],
        'cloth': ['Rogue_Cape'], 'support_robe': [],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '2H_Ranged_Shoot',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'MAGE': {
        'glb': 'Mage.glb',
        'show': ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Hat', 'Mage_Head',
                 'Mage_LegLeft', 'Mage_LegRight', '2H_Staff'],
        'cloth': ['Mage_Cape', 'Mage_Hat'], 'support_robe': [],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': 'Spellcast_Shoot', 'cast': 'Spellcasting',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'SUPPORT': {
        'glb': 'Mage.glb',
        'show': ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Head',
                 'Mage_LegLeft', 'Mage_LegRight', '1H_Wand', 'Spellbook'],
        'cloth': ['Mage_Cape'], 'support_robe': ['Mage_Body', 'Mage_ArmLeft', 'Mage_ArmRight'],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Ranged_Shoot', 'cast': 'Spellcast_Raise',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
}
