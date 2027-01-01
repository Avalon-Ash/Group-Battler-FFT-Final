import { Skill, Role, Team } from '../../types';

// 🔵 BLUE BASIC: 25 VARIATIONS
// Balance Rule: Max Range = 5 to prevent High Ground OP
export const BLUE_BASIC: Skill[] = [
    // --- TANK ---
    {
        id: 'tb_b1', role: Role.TANK, team: Team.BLUE, tag: 'BASIC',
        name: '鎮壓打擊', desc: '用盾牌撞擊敵人，讓他走得變慢',
        range: 1, cast: 0.5, cd: 1.0, cost: 0, gain: 25,
        type: 'SINGLE', power: 70, color: '#60a5fa', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_PHYSICAL', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.35 }],
    },
    {
        id: 'tb_b2', role: Role.TANK, team: Team.BLUE, tag: 'BASIC',
        name: '聖雷杖擊', desc: '用雷光杖敲打敵人，有機會把他打暈一下',
        range: 1, cast: 0.4, cd: 1.2, cost: 0, gain: 20,
        type: 'SINGLE', power: 65, color: '#93c5fd', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', element: 'LIGHTNING',
        onHit: [{ action: 'CHANCE', chance: 0.3, then: [{ action: 'STATUS', status: 'STUN', duration: 0.5 }] }],
    },
    {
        id: 'tb_b3', role: Role.TANK, team: Team.BLUE, tag: 'BASIC',
        name: '聖印衝擊', desc: '攻擊敵人，傷害較低，但自己回復的魔力比較多',
        range: 1, cast: 0.6, cd: 1.0, cost: 0, gain: 35,
        type: 'SINGLE', power: 54, color: '#1e3a8a', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', element: 'PHYSICAL'
    },
    {
        id: 'tb_b4', role: Role.TANK, team: Team.BLUE, tag: 'BASIC',
        name: '沉默盾擊', desc: '用盾牌重擊敵人，打斷他的招式，讓他短時間放不出技能',
        range: 1, cast: 0.3, cd: 1.5, cost: 0, gain: 25,
        type: 'SINGLE', power: 75, color: '#60a5fa', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_HOLY', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'SILENCE', duration: 1 }],
    },
    {
        id: 'tb_b5', role: Role.TANK, team: Team.BLUE, tag: 'BASIC',
        name: '震地猛擊', desc: '重擊地面，目標和他旁邊的敵人都會受傷',
        range: 1, cast: 0.8, cd: 1.5, cost: 0, gain: 35,
        type: 'AOE', aoeRadius: 1, power: 50, color: '#3b82f6', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_PHYSICAL', element: 'PHYSICAL'
    },

    // --- WARRIOR ---
    {
        id: 'wb_b1', role: Role.WARRIOR, team: Team.BLUE, tag: 'BASIC',
        name: '輝光劍刃', desc: '快速揮劍，出手間隔很短',
        range: 1, cast: 0.3, cd: 0.7, cost: 0, gain: 25,
        type: 'SINGLE', power: 85, color: '#e0f2fe', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', element: 'PHYSICAL'
    },
    {
        id: 'wb_b2', role: Role.WARRIOR, team: Team.BLUE, tag: 'BASIC',
        name: '弱點刺擊', desc: '從兩格外刺擊敵人，一部分傷害會穿過護盾',
        range: 2, cast: 0.4, cd: 1.0, cost: 0, gain: 25, // Reach 2 for Spear feel
        type: 'SINGLE', power: 80, color: '#bae6fd', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_PHYSICAL', element: 'PHYSICAL',
        onHit: [{ action: 'PIERCE', value: 0.5 }],
    },
    {
        id: 'wb_b3', role: Role.WARRIOR, team: Team.BLUE, tag: 'BASIC',
        name: '弧光斬', desc: '揮出弧形劍光，目標和他旁邊的敵人都會受傷',
        range: 1, cast: 0.5, cd: 1.2, cost: 0, gain: 25,
        type: 'AOE', aoeRadius: 1, power: 70, color: '#60a5fa', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_ARCANE', element: 'LIGHTNING'
    },
    {
        id: 'wb_b4', role: Role.WARRIOR, team: Team.BLUE, tag: 'BASIC',
        name: '劍柄重擊', desc: '用劍柄敲擊敵人，把他打暈一下',
        range: 1, cast: 0.2, cd: 1.0, cost: 0, gain: 20,
        type: 'SINGLE', power: 60, color: '#94a3b8', visual: 'SMASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_PHYSICAL', element: 'PHYSICAL',
        onHit: [{ action: 'STATUS', status: 'STUN', duration: 0.5 }],
    },
    {
        id: 'wb_b5', role: Role.WARRIOR, team: Team.BLUE, tag: 'BASIC',
        name: '絕對招架', desc: '攻擊後擺出招架姿勢，獲得少量護盾，並把受到的部分傷害彈回去',
        range: 1, cast: 0.4, cd: 1.0, cost: 0, gain: 30,
        type: 'SINGLE', power: 75, color: '#fbbf24', visual: 'SLASH', projectileSpeed: 0,
        visualHitEffect: 'FX_HIT_BLUE_HOLY', element: 'HOLY',
        onEnd: [{ action: 'STATUS', status: 'SHIELD', force: 40 }, { action: 'STATUS', status: 'REFLECT', duration: 2, force: 30 }],
    },

    // --- RANGER (Nerfed Ranges 7/8 -> 5) ---
    {
        id: 'rb_b1', role: Role.RANGER, team: Team.BLUE, tag: 'BASIC',
        name: '精準射擊', desc: '朝遠處的敵人射出一箭',
        range: 5, cast: 0.5, cd: 0.9, cost: 0, gain: 25, // Nerf Range 6->5
        type: 'SINGLE', power: 80, color: '#38bdf8', visual: 'BOLT', projectileSpeed: 2000,
        visualHitEffect: 'FX_HIT_BLUE_PHYSICAL', visualProjectileEffect: 'PROJ_BLUE_LIGHT_ARROW', element: 'PHYSICAL'
    },
    {
        id: 'rb_b2', role: Role.RANGER, team: Team.BLUE, tag: 'BASIC',
        name: '寒冰箭', desc: '射出寒冰箭，讓敵人走得變慢',
        range: 5, cast: 0.6, cd: 1.2, cost: 0, gain: 30, // Nerf Range 6->5
        type: 'SINGLE', power: 75, color: '#e0f2fe', visual: 'ARROW', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_BLUE_ICE', visualProjectileEffect: 'PROJ_BLUE_ICE_ARROW', element: 'ICE',
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.3 }],
    },
    {
        id: 'rb_b3', role: Role.RANGER, team: Team.BLUE, tag: 'BASIC',
        name: '獅眼印記', desc: '射出一定會命中的箭，就算自己看不清楚也不會落空',
        range: 5, cast: 0.3, cd: 0.8, cost: 0, gain: 20, // Nerf Range 6->5
        type: 'SINGLE', power: 60, color: '#ef4444', visual: 'BOLT', projectileSpeed: 2200,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', visualProjectileEffect: 'PROJ_BLUE_LIGHT_ARROW', element: 'PHYSICAL',
        onHit: [{ action: 'TRUE_STRIKE' }],
    },
    {
        id: 'rb_b4', role: Role.RANGER, team: Team.BLUE, tag: 'BASIC',
        name: '震盪箭', desc: '射出帶電的箭，讓敵人走得變慢，出手間隔較長',
        range: 4, cast: 0.8, cd: 1.5, cost: 0, gain: 35, // Nerf Range 5->4
        type: 'SINGLE', power: 70, color: '#fbbf24', visual: 'BOLT', projectileSpeed: 1300,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', visualProjectileEffect: 'PROJ_BLUE_LIGHT_ARROW', element: 'LIGHTNING',
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.4 }],
    },
    {
        id: 'rb_b5', role: Role.RANGER, team: Team.BLUE, tag: 'BASIC',
        name: '虛無射擊', desc: '射出虛無箭，打掉敵人一些魔力',
        range: 5, cast: 0.6, cd: 1.0, cost: 0, gain: 25, // Nerf Range 6->5
        type: 'SINGLE', power: 65, color: '#8b5cf6', visual: 'ARROW', projectileSpeed: 1600,
        visualHitEffect: 'FX_HIT_BLUE_ARCANE', visualProjectileEffect: 'PROJ_BLUE_LIGHT_ARROW', element: 'VOID',
        onHit: [{ action: 'MANA_BURN', value: 20 }],
    },

    // --- MAGE (Nerfed Ranges -> 4) ---
    {
        id: 'mb_b1', role: Role.MAGE, team: Team.BLUE, tag: 'BASIC',
        name: '追跡魔彈', desc: '放出追著敵人飛的魔法彈',
        range: 5, cast: 0.5, cd: 1.0, cost: 0, gain: 30, // Range 5->4
        type: 'SINGLE', power: 62, color: '#8b5cf6', visual: 'BOLT', projectileSpeed: 700,
        visualHitEffect: 'FX_HIT_BLUE_ARCANE', visualProjectileEffect: 'PROJ_BLUE_ORB', element: 'ARCANE'
    },
    {
        id: 'mb_b2', role: Role.MAGE, team: Team.BLUE, tag: 'BASIC',
        name: '閃電束', desc: '射出一道閃電，出手很快',
        range: 5, cast: 0.3, cd: 0.8, cost: 0, gain: 20,
        type: 'SINGLE', power: 65, color: '#60a5fa', visual: 'BOLT', projectileSpeed: 2000,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', visualProjectileEffect: 'PROJ_BLUE_LIGHTNING_BOLT', element: 'LIGHTNING'
    },
    {
        id: 'mb_b3', role: Role.MAGE, team: Team.BLUE, tag: 'BASIC',
        name: '霜噬術', desc: '射出冰霜，讓敵人走得變慢',
        range: 5, cast: 0.45, cd: 0.85, cost: 0, gain: 25, // Range 5->4
        type: 'SINGLE', power: 78, color: '#bae6fd', visual: 'BOLT', projectileSpeed: 1200,
        visualHitEffect: 'FX_HIT_BLUE_ICE', visualProjectileEffect: 'PROJ_BLUE_FROST_BOLT', element: 'ICE',
        onHit: [{ action: 'STATUS', status: 'SLOW', duration: 1.5, force: 0.3 }],
    },
    {
        id: 'mb_b4', role: Role.MAGE, team: Team.BLUE, tag: 'BASIC',
        name: '奧術彈射', desc: '放出魔法彈，打中後會再彈到附近的敵人，每彈一次傷害就降低',
        range: 5, cast: 0.5, cd: 1.2, cost: 0, gain: 30,
        type: 'SINGLE', power: 44, color: '#d8b4fe', visual: 'BOLT', projectileSpeed: 900,
        visualHitEffect: 'FX_HIT_BLUE_ARCANE', visualProjectileEffect: 'PROJ_BLUE_ORB', element: 'ARCANE',
        onHit: [{ action: 'CHAIN', jumps: 2, radius: 2, falloff: 0.7 }],
    },
    {
        id: 'mb_b5', role: Role.MAGE, team: Team.BLUE, tag: 'BASIC',
        name: '魔力虹吸', desc: '攻擊敵人，並打掉他一些魔力',
        range: 5, cast: 0.4, cd: 0.95, cost: 0, gain: 25,
        type: 'SINGLE', power: 50, color: '#818cf8', visual: 'BOLT', projectileSpeed: 1200,
        visualHitEffect: 'FX_HIT_BLUE_ARCANE', visualProjectileEffect: 'PROJ_BLUE_ORB', element: 'ARCANE',
        onHit: [{ action: 'MANA_BURN', value: 18 }],
    },

    // --- SUPPORT (Range 4) ---
    {
        id: 'sb_b1', role: Role.SUPPORT, team: Team.BLUE, tag: 'BASIC',
        name: '神聖懲戒', desc: '用聖光攻擊遠處的敵人，自己回復的魔力比較多',
        range: 5, cast: 0.6, cd: 1.0, cost: 0, gain: 35,
        type: 'SINGLE', power: 65, color: '#fef08a', visual: 'BOLT', projectileSpeed: 1400,
        visualHitEffect: 'FX_HIT_BLUE_HOLY', visualProjectileEffect: 'PROJ_BLUE_HOLY_BOLT', element: 'HOLY'
    },
    {
        id: 'sb_b2', role: Role.SUPPORT, team: Team.BLUE, tag: 'BASIC',
        name: '靈泉湧流', desc: '攻擊敵人，傷害較低，但自己的魔力回復得很快',
        range: 5, cast: 0.4, cd: 0.8, cost: 0, gain: 38, // Range 5->4
        type: 'SINGLE', power: 50, color: '#bfdbfe', visual: 'BOLT', projectileSpeed: 1000,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', visualProjectileEffect: 'BOLT', element: 'LIGHTNING'
    },
    {
        id: 'sb_b3', role: Role.SUPPORT, team: Team.BLUE, tag: 'BASIC',
        name: '聖盾投影', desc: '替一名隊友或自己加上護盾，不會造成傷害',
        range: 5, cast: 0.5, cd: 1.0, cost: 0, gain: 25,
        type: 'SINGLE', power: 0, color: '#e0f2fe', visual: 'BOLT', projectileSpeed: 1400,
        visualHitEffect: 'FX_HIT_BLUE_LIGHTNING', visualProjectileEffect: 'PROJ_BLUE_HOLY_ORB', element: 'LIGHTNING',
        onHit: [{ action: 'STATUS', status: 'SHIELD', force: 75 }],
    },
    {
        id: 'sb_b4', role: Role.SUPPORT, team: Team.BLUE, tag: 'BASIC',
        name: '淨化之光', desc: '攻擊敵人，並消除他身上的強化效果',
        range: 5, cast: 0.5, cd: 1.2, cost: 0, gain: 30, // Range 5->4
        type: 'SINGLE', power: 40, color: '#a7f3d0', visual: 'BOLT', projectileSpeed: 1500,
        visualHitEffect: 'FX_HIT_BLUE_HOLY', visualProjectileEffect: 'BOLT', element: 'HOLY',
        onHit: [{ action: 'DISPEL', polarity: 'BUFF' }], // 傷害技打在敵人身上：驅散它的增益（G1 第三輪，原本驅散減益等於沒有效果）
    },
    {
        id: 'sb_b5', role: Role.SUPPORT, team: Team.BLUE, tag: 'BASIC',
        name: '預言術', desc: '從遠處射出聖光，出手較慢，但自己回復的魔力比較多',
        range: 5, cast: 0.8, cd: 1.0, cost: 0, gain: 35, // Range 6->5
        type: 'SINGLE', power: 65, color: '#fcd34d', visual: 'BOLT', projectileSpeed: 1100,
        visualHitEffect: 'FX_HIT_BLUE_HOLY', visualProjectileEffect: 'FIREBALL', element: 'HOLY'
    }
];
