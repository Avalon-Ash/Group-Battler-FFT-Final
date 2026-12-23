
import { Team } from '../../types';
import { THEME_IMPERIAL, THEME_COVENANT } from '../../constants';

// =========================================================================================
// 🚩 FACTION VISUAL CONFIGURATION
// 
// Defines the "Look and Feel" specific to each team.
// Replaces hardcoded "if (team === BLUE)" checks in renderers.
// =========================================================================================

export interface FactionVisualDef {
    // Theme Colors
    primaryColor: string;
    
    // Visual Preferences
    defaultHitEffect: string; // VFX Registry Key
    
    // Death VFX
    deathSpiritColor: string;     // Color of rising soul/energy

    deathBloodColor: string;      // UnitShatter 血滴色
}

export const FACTION_VISUALS: Record<Team, FactionVisualDef> = {
    [Team.BLUE]: {
        primaryColor: THEME_IMPERIAL.primary,
        
        defaultHitEffect: 'FX_HIT_BLUE_PHYSICAL', // Updated
        
        deathSpiritColor: '#60a5fa',

        deathBloodColor: '#60a5fa',
    },
    
    [Team.RED]: {
        primaryColor: THEME_COVENANT.primary,
        
        defaultHitEffect: 'FX_HIT_RED_PHYSICAL', // Updated
        
        deathSpiritColor: '#ef4444',

        deathBloodColor: '#dc2626',
    }
};
