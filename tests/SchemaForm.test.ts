import { describe, it, expect, vi } from 'vitest';
import {
    DIRECTOR_SETTINGS_SCHEMA,
    ZONE_SETTINGS_SCHEMA,
    GAMEPLAY_SETTINGS_SCHEMA,
    ToggleSettingField,
    SliderSettingField,
} from '../data/ui/settingsSchema';
import { CAMERA_USER, UI_SETTINGS } from '../constants';

describe('settingsSchema SSOT (E4)', () => {
    describe('DIRECTOR_SETTINGS_SCHEMA', () => {
        it('lists exactly the user parameters of CAMERA_USER, each writing its own field', () => {
            const fields = DIRECTOR_SETTINGS_SCHEMA.filter((f) => f.kind !== 'heading');
            expect(fields.map((f) => f.id)).toEqual(Object.keys(CAMERA_USER));
            const auto = fields[0] as ToggleSettingField;
            expect(auto.createCommand(false)).toEqual({ type: 'SET_CAMERA_USER', auto: false });
            for (const field of fields.slice(1) as SliderSettingField[]) {
                const def = CAMERA_USER[field.id as 'closeness' | 'follow' | 'shake'];
                expect([field.kind, field.label, field.min, field.max, field.step]).toEqual(['slider', def.label, def.min, def.max, def.step]);
                expect(field.createCommand(1.2)).toEqual({ type: 'SET_CAMERA_USER', [field.id]: 1.2 });
            }
        });
    });

    describe('GAMEPLAY_SETTINGS_SCHEMA', () => {
        it('puts the faction controls first, then the zone fields', () => {
            expect(GAMEPLAY_SETTINGS_SCHEMA.map((f) => f.id)).toEqual([
                'headingFactions',
                'battleFactions',
                'battleUnitsPerFaction',
                'battleApply',
                'headingZone',
                ...ZONE_SETTINGS_SCHEMA.map((f) => f.id),
            ]);
            const factions = GAMEPLAY_SETTINGS_SCHEMA.find((f) => f.id === 'battleFactions') as SliderSettingField;
            expect(factions.min).toBe(UI_SETTINGS.BATTLE_FACTIONS.min);
            expect(factions.createCommand(3)).toEqual({ type: 'SET_BATTLE_SETUP', setup: { factions: 3 } });
            const units = GAMEPLAY_SETTINGS_SCHEMA.find((f) => f.id === 'battleUnitsPerFaction') as SliderSettingField;
            expect(units.createCommand(1)).toEqual({ type: 'SET_BATTLE_SETUP', setup: { unitsPerFaction: 1 } });
        });
    });

    describe('ZONE_SETTINGS_SCHEMA', () => {
        it('has valid zone config fields matching UI_SETTINGS bounds', () => {
            const toggle = ZONE_SETTINGS_SCHEMA.find((f) => f.id === 'zoneEnabled') as ToggleSettingField;
            expect(toggle.createCommand(true)).toEqual({
                type: 'SET_ZONE_CONFIG',
                config: { enabled: true },
            });

            const initial = ZONE_SETTINGS_SCHEMA.find((f) => f.id === 'initialRadius') as SliderSettingField;
            expect(initial.min).toBe(UI_SETTINGS.ZONE_INITIAL_RADIUS.min);
            expect(initial.max).toBe(UI_SETTINGS.ZONE_INITIAL_RADIUS.max);
            expect(initial.createCommand(12)).toEqual({
                type: 'SET_ZONE_CONFIG',
                config: { initialRadius: 12 },
            });

            const interval = ZONE_SETTINGS_SCHEMA.find((f) => f.id === 'shrinkInterval') as SliderSettingField;
            expect(interval.min).toBe(UI_SETTINGS.ZONE_SHRINK_INTERVAL.min);
            expect(interval.max).toBe(UI_SETTINGS.ZONE_SHRINK_INTERVAL.max);
            expect(interval.createCommand(25)).toEqual({
                type: 'SET_ZONE_CONFIG',
                config: { shrinkInterval: 25 },
            });

            const minR = ZONE_SETTINGS_SCHEMA.find((f) => f.id === 'minRadius') as SliderSettingField;
            expect(minR.min).toBe(UI_SETTINGS.ZONE_MIN_RADIUS.min);
            expect(minR.max).toBe(UI_SETTINGS.ZONE_MIN_RADIUS.max);
            expect(minR.createCommand(2)).toEqual({
                type: 'SET_ZONE_CONFIG',
                config: { minRadius: 2 },
            });
        });
    });
});
