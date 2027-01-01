import { Role, Skill, Team } from '../../types';

// 🔴 RED MOBILITY: 鮮血/混沌風格 (Blood/Chaos)
export const RED_MOBILITY: Skill[] = [
    // --- TANK ---
    {
        id: 'tr_m1', role: Role.TANK, team: Team.RED, tag: 'MOBILITY',
        name: '奪命血鉤', desc: '丟出血鉤，把遠處的敵人拉到面前',
        range: 6, cast: 0.5, cd: 8.0, cost: 0, gain: 10,
        type: 'SINGLE', power: 100, color: '#7f1d1d', visual: 'BEAM', projectileSpeed: 1600,
        visualHitEffect: 'FX_HIT_RED_BLOOD', visualProjectileEffect: 'PROJ_RED_BLOOD_HOOK', element: 'BLOOD',
        onHit: [{ action: 'STATUS', status: 'PULL', force: 4 }],
        intents: ['HOOK'],
        activation: { targetBeyond: 1 },
    },
    {
        id: 'tr_m2', role: Role.TANK, team: Team.RED, tag: 'MOBILITY',
        name: '蠻力震退', desc: '用力踏地，把緊貼在身邊的敵人都推開',
        range: 0, cast: 0.3, cd: 7.5, cost: 0, gain: 10,
        type: 'AOE', aoeRadius: 1, power: 80, color: '#450a0a', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_WAR_STOMP', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'KNOCKBACK', force: 3 }],
        intents: ['PEEL'],
        activation: { enemyWithin: 1 },
    },

    // --- WARRIOR ---
    {
        id: 'wr_m1', role: Role.WARRIOR, team: Team.RED, tag: 'MOBILITY',
        name: '毀滅跳斬', desc: '跳到目標身旁，落地時傷害周圍一小圈敵人',
        range: 5, cast: 0.3, cd: 7.0, cost: 0, gain: 10,
        type: 'AOE', aoeRadius: 1, power: 120, color: '#b91c1c', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_WAR_STOMP', element: 'PHYSICAL',
        onCast: [{ action: 'DASH' }],
        intents: ['GAP_CLOSE'],
        activation: { targetBeyond: 1 },
    },
    {
        id: 'wr_m2', role: Role.WARRIOR, team: Team.RED, tag: 'MOBILITY',
        name: '奪魂戰鉤', desc: '揮出鎖鏈，把遠處的敵人拉到面前',
        range: 4, cast: 0.3, cd: 7.5, cost: 0, gain: 10,
        type: 'SINGLE', power: 90, color: '#7f1d1d', visual: 'BOLT', projectileSpeed: 1800,
        visualHitEffect: 'FX_HIT_RED_BLOOD', visualProjectileEffect: 'PROJ_RED_BLOOD_HOOK', element: 'BLOOD',
        onHit: [{ action: 'STATUS', status: 'PULL', force: 3 }],
        intents: ['HOOK'],
        activation: { targetBeyond: 1 },
    },

    // --- RANGER ---
    {
        id: 'rr_m1', role: Role.RANGER, team: Team.RED, tag: 'MOBILITY',
        name: '獵網後躍', desc: '丟出網子，讓一名靠近的敵人走得變慢，同時自己往後跳開',
        range: 4, cast: 0.2, cd: 7.5, cost: 0, gain: 10,
        type: 'SINGLE', power: 90, color: '#78350f', visual: 'BOLT', projectileSpeed: 1600,
        visualHitEffect: 'FX_HIT_RED_PHYSICAL', visualProjectileEffect: 'ARROW', element: 'PHYSICAL',
        onCast: [{ action: 'RETREAT', tiles: 3 }],
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.8, force: 0.4 }],
        intents: ['ESCAPE'],
        activation: { enemyWithin: 2 },
    },
    {
        id: 'rr_m2', role: Role.RANGER, team: Team.RED, tag: 'MOBILITY',
        name: '爆裂散射', desc: '近距離開火，把一名敵人推開',
        range: 4, cast: 0.2, cd: 7.0, cost: 0, gain: 10,
        type: 'SINGLE', power: 120, color: '#ea580c', visual: 'SMASH', projectileSpeed: 1600,
        visualHitEffect: 'FX_HIT_RED_HEAVY', visualProjectileEffect: 'PROJ_RED_SCATTER_SHOT', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'KNOCKBACK', force: 3 }],
        intents: ['PEEL'],
        activation: { enemyWithin: 2 },
    },

    // --- MAGE ---
    {
        id: 'mr_m1', role: Role.MAGE, team: Team.RED, tag: 'MOBILITY',
        name: '暗影遁形', desc: '讓一名靠近的敵人走得變慢，同時自己化成影子往後退開',
        range: 3, cast: 0.2, cd: 8.5, cost: 0, gain: 10,
        type: 'SINGLE', power: 80, color: '#581c87', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_SHADOW_SCREAM', element: 'VOID',
        onCast: [{ action: 'RETREAT', tiles: 3 }],
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.5 }],
        intents: ['ESCAPE'],
        activation: { enemyWithin: 2 },
    },
    {
        id: 'mr_m2', role: Role.MAGE, team: Team.RED, tag: 'MOBILITY',
        name: '混沌衝擊', desc: '放出衝擊波，把緊貼在身邊的敵人都推開，並讓他們走得變慢',
        range: 0, cast: 0.2, cd: 8.0, cost: 0, gain: 10,
        type: 'AOE', aoeRadius: 1, power: 90, color: '#a3e635', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_FEL_SPLASH', element: 'POISON',
        onHit: [{ action: 'STATUS', status: 'KNOCKBACK', force: 3 }, { action: 'STATUS', status: 'SLOW', duration: 2, force: 0.5 }],
        intents: ['PEEL'],
        activation: { enemyWithin: 1 },
    },

    // --- SUPPORT ---
    {
        id: 'sr_m1', role: Role.SUPPORT, team: Team.RED, tag: 'MOBILITY',
        name: '怨靈震波', desc: '放出怨靈的尖叫，把緊貼在身邊的敵人都推開，自己獲得加速',
        range: 0, cast: 0.2, cd: 8.5, cost: 0, gain: 10,
        type: 'AOE', aoeRadius: 1, power: 60, color: '#581c87', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_SHADOW_SCREAM', element: 'VOID',
        onHit: [{ action: 'STATUS', status: 'KNOCKBACK', force: 3 }],
        onEnd: [{ action: 'STATUS', status: 'HASTE', duration: 3, force: 35 }],
        intents: ['PEEL'],
        activation: { enemyWithin: 1 },
    },
    {
        id: 'sr_m2', role: Role.SUPPORT, team: Team.RED, tag: 'MOBILITY',
        name: '血霧後撤', desc: '攻擊一名靠近的敵人，同時化成血霧往後退開，自己獲得護盾',
        range: 3, cast: 0.2, cd: 8.5, cost: 0, gain: 10,
        type: 'SINGLE', power: 50, color: '#be123c', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_ACTIVE_RED_BLOOD_BARRIER', element: 'BLOOD',
        onCast: [{ action: 'RETREAT', tiles: 2 }],
        onEnd: [{ action: 'STATUS', status: 'SHIELD', force: 180 }],
        intents: ['ESCAPE'],
        activation: { enemyWithin: 2 },
    },
];
