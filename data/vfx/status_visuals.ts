
export interface StatusVisualDef {
    id: string;
    label: string;
    primaryColor: string;
    floorColor?: string;
    floorOpacity?: number;
}

export const STATUS_VISUALS: Record<string, StatusVisualDef> = {
    'STUN': {
        id: 'STUN', label: '暈眩',
        primaryColor: '#facc15',
    },
    'SILENCE': {
        id: 'SILENCE', label: '沉默',
        primaryColor: '#818cf8',
    },
    'BANISH': {
        id: 'BANISH', label: '放逐',
        primaryColor: '#a5c3cf',
    },
    'ROOT': {
        id: 'ROOT', label: '禁錮',
        primaryColor: '#84cc16',
        floorColor: '#65a30d', floorOpacity: 0.3,
    },
    'FEAR': {
        id: 'FEAR', label: '恐懼',
        primaryColor: '#8b5cf6',
    },
    'TAUNT': {
        id: 'TAUNT', label: '嘲諷',
        primaryColor: '#ef4444',
    },
    'BLIND': {
        id: 'BLIND', label: '致盲',
        primaryColor: '#94a3b8',
    },
    'SHIELD': {
        id: 'SHIELD', label: '護盾',
        primaryColor: '#bae6fd',
    },
    'POISON': {
        id: 'POISON', label: '中毒',
        primaryColor: '#84cc16',
    },
    'BURN': {
        id: 'BURN', label: '燃燒',
        primaryColor: '#f97316',
    },
    'IMMUNE': {
        id: 'IMMUNE', label: '免疫',
        primaryColor: '#9ca3af',
    },
    'KNOCKBACK': {
        id: 'KNOCKBACK', label: '擊退',
        primaryColor: '#60a5fa',
    },
    'PULL': {
        id: 'PULL', label: '牽引',
        primaryColor: '#c084fc',
    },
    'REGEN': {
        id: 'REGEN', label: '再生',
        primaryColor: '#4ade80',
        floorColor: 'rgba(74, 222, 128, 0.35)',
    },
    'POLYMORPH': {
        id: 'POLYMORPH', label: '變羊',
        primaryColor: '#f9a8d4',
        floorColor: '#f9a8d4', floorOpacity: 0.5,
    },
    'FROZEN': {
        id: 'FROZEN', label: '凍結',
        primaryColor: '#67e8f9',
        floorColor: '#67e8f9', floorOpacity: 0.6,
    },
    'STASIS': {
        id: 'STASIS', label: '凝滯',
        primaryColor: '#f59e0b',
        floorColor: 'rgba(245, 158, 11, 0.35)', floorOpacity: 0.5,
    },
    'VULNERABLE': {
        id: 'VULNERABLE', label: '虛弱',
        primaryColor: '#ea580c',
    },
    'HASTE': {
        id: 'HASTE', label: '加速',
        primaryColor: '#a5f3fc',
    },
    'REFLECT': {
        id: 'REFLECT', label: '反傷',
        primaryColor: '#e2e8f0',
    },
    'LIFESTEAL': {
        id: 'LIFESTEAL', label: '吸血',
        primaryColor: '#e11d48',
    },
    'SLOW': {
        id: 'SLOW', label: '緩速',
        primaryColor: '#7a9cc0',
    },
    'CAST_ULT': {
        id: 'CAST_ULT', label: '',
        primaryColor: '#fbbf24',
    },
    'CAST_ACTIVE': {
        id: 'CAST_ACTIVE', label: '',
        primaryColor: '#60a5fa',
    },
    'CC_INTERRUPT': {
        id: 'CC_INTERRUPT', label: '狀態',
        primaryColor: '#facc15',
    },
    'EVADING': {
        id: 'EVADING', label: '',
        primaryColor: '#fff',
    },
    'INVINCIBLE': {
        id: 'INVINCIBLE', label: '無敵',
        primaryColor: '#fde68a',
        floorColor: '#fde68a',
        floorOpacity: 0.4,
    },
    'DEFAULT': {
        id: 'DEFAULT', label: '狀態',
        primaryColor: '#fff',
    }
};
