import { WindowDef, WindowId } from '../../types';

export const WINDOW_DEFINITIONS: WindowDef[] = [
    {
        id: 'logs',
        title: 'COMBAT LOGS',
        icon: 'scroll',
        defaultRect: { x: 40, y: 80, width: 640, height: 420 },
        minSize: { width: 360, height: 240 },
        kind: 'window',
        modes: ['MANUAL', 'GAME_OVER'],
    },
    {
        id: 'db',
        title: 'SKILL DATABASE',
        icon: 'book',
        defaultRect: { x: 80, y: 80, width: 700, height: 500 },
        minSize: { width: 400, height: 300 },
        kind: 'window',
        modes: ['MANUAL'],
    },
    {
        id: 'inspector',
        title: 'UNIT INSPECTOR',
        icon: 'user',
        defaultRect: { x: 24, y: 80, width: 340, height: 520 },
        minSize: { width: 300, height: 240 },
        kind: 'window',
        modes: ['MANUAL'],
    },
    {
        id: 'behaviorTree',
        title: 'BEHAVIOR TREE',
        icon: 'tree',
        defaultRect: { x: 380, y: 80, width: 420, height: 560 },
        minSize: { width: 300, height: 260 },
        kind: 'window',
        modes: ['MANUAL'],
    },
    {
        id: 'directorSettings',
        title: 'DIRECTOR SETTINGS',
        icon: 'cpu',
        defaultRect: { x: 780, y: 120, width: 300, height: 380 },
        minSize: { width: 280, height: 260 },
        kind: 'window',
        modes: ['MANUAL'],
    },
    {
        id: 'zoneSettings',
        title: 'GAMEPLAY',
        icon: 'shield',
        defaultRect: { x: 780, y: 140, width: 300, height: 520 },
        minSize: { width: 280, height: 240 },
        kind: 'window',
        modes: ['MANUAL'],
    },
    {
        id: 'showcaseSettings',
        title: 'SHOWCASE SETTINGS',
        icon: 'sliders',
        defaultRect: { x: 24, y: 80, width: 400, height: 340 },
        minSize: { width: 280, height: 240 },
        kind: 'window',
        modes: ['SHOWCASE'],
    },
    {
        id: 'settings',
        title: 'SETTINGS',
        icon: 'sliders',
        defaultRect: { x: 720, y: 100, width: 400, height: 480 },
        minSize: { width: 300, height: 240 },
        kind: 'window',
        modes: ['SHOWCASE', 'MANUAL', 'PLAY'],
    },
];

export const WINDOW_DEF_MAP: Record<WindowId, WindowDef> = Object.fromEntries(
    WINDOW_DEFINITIONS.map((def) => [def.id, def])
) as Record<WindowId, WindowDef>;
