"""Role table shared by the offline unit scripts (export_unit_glb.py, ../units/build.py).

One place for: which KayKit glb a role uses, which mesh nodes are shown, and which clips map to
the game animations.
No Blender imports here, so both scripts can load it before touching bpy.
"""

ROLE_CFG = {
    'TANK': {
        'glb': 'Knight.glb',
        'show': ['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Cape', 'Knight_Head',
                 'Knight_Helmet', 'Knight_LegLeft', 'Knight_LegRight', '1H_Sword', 'Badge_Shield'],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Melee_Attack_Slice_Diagonal',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'WARRIOR': {
        'glb': 'Barbarian.glb',
        'show': ['Barbarian_ArmLeft', 'Barbarian_ArmRight', 'Barbarian_Body', 'Barbarian_Cape', 'Barbarian_Hat',
                 'Barbarian_Head', 'Barbarian_LegLeft', 'Barbarian_LegRight', '2H_Axe'],
        'anims': {'idle': '2H_Melee_Idle', 'walk': 'Walking_A', 'attack': '2H_Melee_Attack_Slice',
                  'hit': 'Hit_A', 'death': 'Death_B'},
    },
    'RANGER': {
        'glb': 'Rogue_Hooded.glb',
        'show': ['Rogue_ArmLeft', 'Rogue_ArmRight', 'Rogue_Body', 'Rogue_Cape', 'Rogue_Head_Hooded',
                 'Rogue_LegLeft', 'Rogue_LegRight', '2H_Crossbow'],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '2H_Ranged_Shoot',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'MAGE': {
        'glb': 'Mage.glb',
        'show': ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Hat', 'Mage_Head',
                 'Mage_LegLeft', 'Mage_LegRight', '2H_Staff'],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': 'Spellcast_Shoot', 'cast': 'Spellcasting',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'SUPPORT': {
        'glb': 'Mage.glb',
        'show': ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Head',
                 'Mage_LegLeft', 'Mage_LegRight', '1H_Wand', 'Spellbook'],
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Ranged_Shoot', 'cast': 'Spellcast_Raise',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
}
