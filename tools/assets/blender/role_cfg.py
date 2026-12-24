"""Which KayKit clips each role maps to the game animations. Read by ../units/build.py and, line by line, by
tests/UnitModelCatalog.test.ts.
"""

# What a unit does while something else has control of it: posed from scratch in ../units/stance.py, the same names for every role.
CONTROL = {'stun': 'Stunned', 'pushed': 'Pushed', 'pulled': 'Pulled', 'root': 'Rooted', 'flee': 'Fleeing'}

ROLE_CFG = {
    'TANK': {
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Melee_Attack_Slice_Diagonal',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'WARRIOR': {
        'anims': {'idle': '2H_Melee_Idle', 'walk': 'Walking_A', 'attack': '2H_Melee_Attack_Slice',
                  'hit': 'Hit_A', 'death': 'Death_B'},
    },
    'RANGER': {
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '2H_Ranged_Shoot',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'MAGE': {
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': 'Spellcast_Shoot', 'cast': 'Spellcasting',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
    'SUPPORT': {
        'anims': {'idle': 'Idle', 'walk': 'Walking_A', 'attack': '1H_Ranged_Shoot', 'cast': 'Spellcast_Raise',
                  'hit': 'Hit_A', 'death': 'Death_A'},
    },
}
