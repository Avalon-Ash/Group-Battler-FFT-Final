import { Role, Skill, Team } from '../../types';

// 🔴 RED BASIC: 25 VARIATIONS
// Balance Rule: Max Range = 6
export const RED_BASIC: Skill[] = [
    // --- TANK ---
    {
        id: 'tr_b1', role: Role.TANK, team: Team.RED, tag: 'BASIC',
        name: '碎骨重擊', desc: '重擊敵人，並依造成的傷害替自己回血',
        range: 1, cast: 0.6, cd: 1.0, cost: 0, gain: 25,
        type: 'SINGLE', power: 92, color: '#7f1d1d', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_HEAVY', element: 'PHYSICAL',
        onHit: [{ action: 'VAMP', value: 0.4 }],
    },
    {
        id: 'tr_b2', role: Role.TANK, team: Team.RED, tag: 'BASIC',
        name: '血鏈抽擊', desc: '揮出鎖鏈，打中兩格內的敵人，讓他走得變慢',
        range: 2, cast: 0.5, cd: 1.7, cost: 0, gain: 15,
        type: 'SINGLE', power: 75, color: '#991b1b', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_BLOOD', element: 'BLOOD',
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.35 }],
    },
    {
        id: 'tr_b3', role: Role.TANK, team: Team.RED, tag: 'BASIC',
        name: '尖刺防禦', desc: '攻擊後豎起尖刺，獲得少量護盾，並把受到的部分傷害彈回去',
        range: 1, cast: 0.4, cd: 1.0, cost: 0, gain: 20,
        type: 'SINGLE', power: 72, color: '#b91c1c', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_HEAVY', element: 'PHYSICAL',
        onEnd: [{ action: 'STATUS', status: 'SHIELD', force: 25 }, { action: 'STATUS', status: 'REFLECT', duration: 3, force: 25 }],
    },
    {
        id: 'tr_b4', role: Role.TANK, team: Team.RED, tag: 'BASIC',
        name: '野蠻頭槌', desc: '用頭撞擊敵人，把他打暈一下',
        range: 1, cast: 0.3, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 88, color: '#7f1d1d', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_HEAVY', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'STUN', duration: 0.5 }],
    },
    {
        id: 'tr_b5', role: Role.TANK, team: Team.RED, tag: 'BASIC',
        name: '兇殘撕咬', desc: '撕咬敵人，讓他持續掉少量的血',
        range: 1, cast: 0.5, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 72, color: '#ef4444', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_BLOOD', element: 'BLOOD',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 3, force: 8 }],
    },

    // --- WARRIOR ---
    {
        id: 'wr_b1', role: Role.WARRIOR, team: Team.RED, tag: 'BASIC',
        name: '裂傷斬擊', desc: '砍出傷口，讓敵人持續掉血',
        range: 1, cast: 0.4, cd: 0.8, cost: 0, gain: 25,
        type: 'SINGLE', power: 98, color: '#dc2626', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_BLOOD', element: 'BLOOD',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 3, force: 20 }],
    },
    {
        id: 'wr_b2', role: Role.WARRIOR, team: Team.RED, tag: 'BASIC',
        name: '飛斧投擲', desc: '丟出飛斧，隔著幾格也打得到敵人',
        range: 4, cast: 0.5, cd: 1.0, cost: 0, gain: 25,
        type: 'SINGLE', power: 92, color: '#b91c1c', visual: 'SMASH', projectileSpeed: 1000,
        visualHitEffect: 'FX_HIT_RED_PHYSICAL', visualProjectileEffect: 'PROJ_RED_AXE', element: 'PHYSICAL'
    },
    {
        id: 'wr_b3', role: Role.WARRIOR, team: Team.RED, tag: 'BASIC',
        name: '橫掃千軍', desc: '橫揮武器，目標和他旁邊的敵人都會受傷',
        range: 1, cast: 0.5, cd: 1.2, cost: 0, gain: 30,
        type: 'AOE', aoeRadius: 1, power: 87, color: '#ef4444', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_PHYSICAL', element: 'PHYSICAL'
    },
    {
        id: 'wr_b4', role: Role.WARRIOR, team: Team.RED, tag: 'BASIC',
        name: '重拳猛擊', desc: '揮出重拳，打斷敵人的招式，讓他短時間放不出技能',
        range: 1, cast: 0.2, cd: 1.0, cost: 0, gain: 20,
        type: 'SINGLE', power: 72, color: '#7f1d1d', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_HEAVY', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'SILENCE', duration: 0.7 }],
    },
    {
        id: 'wr_b5', role: Role.WARRIOR, team: Team.RED, tag: 'BASIC',
        name: '狂怒連斬', desc: '瘋狂揮砍，自己的血越少，傷害越高',
        range: 1, cast: 0.4, cd: 0.9, cost: 0, gain: 25,
        type: 'SINGLE', power: 98, color: '#b91c1c', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_RED_BLOOD', element: 'BLOOD',
        onHit: [{ action: 'RAGE', value: 1 }],
    },

    // --- RANGER ---
    {
        id: 'rr_b1', role: Role.RANGER, team: Team.RED, tag: 'BASIC',
        name: '破城重弩', desc: '用重弩射擊，讓敵人短時間內受到的傷害增加',
        range: 6, cast: 0.8, cd: 1.2, cost: 0, gain: 35,
        type: 'SINGLE', power: 90, color: '#ea580c', visual: 'BOMB', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_RED_MAGMA', visualProjectileEffect: 'PROJ_RED_HEAVY_BOLT', element: 'FIRE',
        onHit: [{ action: 'STATUS', status: 'VULNERABLE', duration: 1.5 }],
    },
    {
        id: 'rr_b2', role: Role.RANGER, team: Team.RED, tag: 'BASIC',
        name: '急速連射', desc: '快速連續射擊，每一箭的傷害較低',
        range: 6, cast: 0.2, cd: 0.6, cost: 0, gain: 10,
        type: 'SINGLE', power: 55, color: '#f87171', visual: 'BOLT', projectileSpeed: 1800,
        visualHitEffect: 'FX_HIT_RED_PHYSICAL', visualProjectileEffect: 'BOLT', element: 'PHYSICAL'
    },
    {
        id: 'rr_b3', role: Role.RANGER, team: Team.RED, tag: 'BASIC',
        name: '劇毒矢', desc: '射出毒箭，讓敵人持續掉血',
        range: 6, cast: 0.5, cd: 1.0, cost: 0, gain: 25,
        type: 'SINGLE', power: 57, color: '#a3e635', visual: 'ARROW', projectileSpeed: 1300,
        visualHitEffect: 'FX_HIT_RED_FEL', visualProjectileEffect: 'ARROW', element: 'POISON',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 3, force: 12 }],
    },
    {
        id: 'rr_b4', role: Role.RANGER, team: Team.RED, tag: 'BASIC',
        name: '燃燒箭', desc: '射出火箭，讓敵人著火，持續掉血',
        range: 6, cast: 0.6, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 68, color: '#f97316', visual: 'FIREBALL', projectileSpeed: 1200,
        visualHitEffect: 'FX_HIT_RED_MAGMA', visualProjectileEffect: 'FIREBALL', element: 'FIRE',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 2.5, force: 14 }],
    },
    {
        id: 'rr_b5', role: Role.RANGER, team: Team.RED, tag: 'BASIC',
        name: '狩獵陷阱', desc: '射出捕獸夾，把敵人短暫定在原地',
        range: 5, cast: 0.7, cd: 1.5, cost: 0, gain: 35,
        type: 'SINGLE', power: 66, color: '#7c3aed', visual: 'BOMB', projectileSpeed: 1000,
        visualHitEffect: 'FX_HIT_RED_HEAVY', visualProjectileEffect: 'BOMB', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'ROOT', duration: 1.2 }],
    },

    // --- MAGE ---
    {
        id: 'mr_b1', role: Role.MAGE, team: Team.RED, tag: 'BASIC',
        name: '混沌之球', desc: '丟出混沌能量，每次的傷害忽高忽低',
        range: 5, cast: 0.6, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 109, color: '#16a34a', visual: 'BOLT', projectileSpeed: 900,
        visualHitEffect: 'FX_HIT_RED_FEL', visualProjectileEffect: 'PROJ_RED_CHAOS_ORB', element: 'POISON',
        onHit: [{ action: 'RANDOM_POWER', min: 0.5, max: 1.5 }],
    },
    {
        id: 'mr_b2', role: Role.MAGE, team: Team.RED, tag: 'BASIC',
        name: '生命虹吸', desc: '吸取敵人的生命，依造成的傷害替自己回血',
        range: 5, cast: 0.5, cd: 0.9, cost: 0, gain: 25,
        type: 'SINGLE', power: 85, color: '#991b1b', visual: 'BOLT', projectileSpeed: 1000,
        visualHitEffect: 'FX_HIT_RED_BLOOD', visualProjectileEffect: 'PROJ_RED_BLOOD_ORB', element: 'BLOOD',
        onHit: [{ action: 'VAMP', value: 0.6 }],
    },
    {
        id: 'mr_b3', role: Role.MAGE, team: Team.RED, tag: 'BASIC',
        name: '燃燒餘燼', desc: '丟出火焰，讓敵人著火，持續掉血',
        range: 5, cast: 0.4, cd: 0.8, cost: 0, gain: 20,
        type: 'SINGLE', power: 78, color: '#fca5a5', visual: 'FIREBALL', projectileSpeed: 900,
        visualHitEffect: 'FX_HIT_RED_MAGMA', visualProjectileEffect: 'FIREBALL', element: 'FIRE',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 3, force: 12 }],
    },
    {
        id: 'mr_b4', role: Role.MAGE, team: Team.RED, tag: 'BASIC',
        name: '虛弱詛咒', desc: '詛咒敵人，讓他短時間內受到的傷害增加',
        range: 6, cast: 0.6, cd: 1.2, cost: 0, gain: 35,
        type: 'SINGLE', power: 78, color: '#581c87', visual: 'BOLT', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_RED_SHADOW', visualProjectileEffect: 'PROJ_RED_SHADOW', element: 'VOID',
        onHit: [{ action: 'STATUS', status: 'VULNERABLE', duration: 1.5 }],
    },
    {
        id: 'mr_b5', role: Role.MAGE, team: Team.RED, tag: 'BASIC',
        name: '暗影箭', desc: '射出暗影箭，一部分傷害會穿過護盾',
        range: 5, cast: 0.5, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 99, color: '#7c3aed', visual: 'BOLT', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_RED_SHADOW', visualProjectileEffect: 'PROJ_RED_SHADOW', element: 'VOID',
        onHit: [{ action: 'PIERCE', value: 0.5 }],
    },

    // --- SUPPORT ---
    {
        id: 'sr_b1', role: Role.SUPPORT, team: Team.RED, tag: 'BASIC',
        name: '血之祭儀', desc: '用血色光束攻擊敵人，並依造成的傷害替自己回血',
        range: 5, cast: 0.6, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 62, color: '#be123c', visual: 'BOLT', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_RED_BLOOD', visualProjectileEffect: 'PROJ_RED_HEAVY_BOLT', element: 'BLOOD',
        onHit: [{ action: 'VAMP', value: 0.6 }],
    },
    {
        id: 'sr_b2', role: Role.SUPPORT, team: Team.RED, tag: 'BASIC',
        name: '靈魂虛弱', desc: '攻擊敵人，並打掉他一些魔力',
        range: 5, cast: 0.4, cd: 0.9, cost: 0, gain: 25,
        type: 'SINGLE', power: 47, color: '#7c3aed', visual: 'BOLT', projectileSpeed: 1000,
        visualHitEffect: 'FX_HIT_RED_SHADOW', visualProjectileEffect: 'PROJ_RED_SHADOW', element: 'VOID',
        onHit: [{ action: 'MANA_BURN', value: 20 }],
    },
    {
        id: 'sr_b3', role: Role.SUPPORT, team: Team.RED, tag: 'BASIC',
        name: '痛苦妖術', desc: '詛咒敵人，隨機讓他持續掉血、走得變慢、攻擊常落空，或受到的傷害增加',
        range: 5, cast: 0.5, cd: 1.0, cost: 0, gain: 35,
        type: 'SINGLE', power: 57, color: '#a3e635', visual: 'BOLT', projectileSpeed: 900,
        visualHitEffect: 'FX_HIT_RED_FEL', visualProjectileEffect: 'PROJ_RED_CHAOS_ORB', element: 'POISON',
        onHit: [{ action: 'RANDOM_OF', options: [{ action: 'STATUS', status: 'DOT', duration: 2.5, force: 14 }, { action: 'STATUS', status: 'SLOW', duration: 2, force: 0.3 }, { action: 'STATUS', status: 'BLIND', duration: 1.5 }, { action: 'STATUS', status: 'VULNERABLE', duration: 2 }] }],
    },
    {
        id: 'sr_b4', role: Role.SUPPORT, team: Team.RED, tag: 'BASIC',
        name: '鮮血治癒', desc: '消耗自己一些血，替一名隊友或自己補血',
        range: 5, cast: 0.5, cd: 0.85, cost: 0, gain: 30,
        type: 'SINGLE', power: -140, color: '#991b1b', visual: 'BOLT', projectileSpeed: 950,
        visualHitEffect: 'FX_HIT_RED_BLOOD', visualProjectileEffect: 'PROJ_RED_BLOOD_MOTE', element: 'BLOOD',
        onHit: [{ action: 'SELF_DAMAGE', value: 30 }],
    },
    {
        id: 'sr_b5', role: Role.SUPPORT, team: Team.RED, tag: 'BASIC',
        name: '巫毒射擊', desc: '射出巫毒，讓敵人持續掉血，時間較長',
        range: 5, cast: 0.6, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 52, color: '#84cc16', visual: 'BOLT', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_RED_FEL', visualProjectileEffect: 'BOLT', element: 'POISON',
        onHit: [{ action: 'STATUS', status: 'DOT', duration: 4, force: 11 }],
    }
];
