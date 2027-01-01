import { TEAM_COLORS } from '../../constants';
import { Team } from '../../types';

/**
 * Converts a hex color string (e.g., '#3b82f6') to space-separated RGB channel string ('59 130 246')
 * for CSS variable alpha channel support: rgb(var(--token) / <alpha-value>).
 */
export function hexToRgbChannels(hex: string): string {
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16);
        const g = parseInt(clean[1] + clean[1], 16);
        const b = parseInt(clean[2] + clean[2], 16);
        return `${r} ${g} ${b}`;
    }
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `${r} ${g} ${b}`;
}

/**
 * Converts an RGB channel string ('59 130 246') back to a hex color string ('#3b82f6').
 */
export function rgbChannelsToHex(channels: string): string {
    const [r, g, b] = channels.trim().split(/\s+/).map(Number);
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * 材質（完整 CSS 值，輸出成 --mat-*）。分級規則見 docs/DECISIONS.md「UI」：
 * 外殼才有真模糊，內部元件只用半透明底、細邊框、頂部高光。
 * 數值來自 2026-11-04 GPT 視覺審查，外殼不透明度由主代理依白色爆閃的對比調整。
 */
export const UI_MATERIAL_TOKENS = {
    shell: {
        window: 'rgba(16, 24, 38, 0.82)',
        hud: 'rgba(16, 24, 38, 0.74)',
        popover: 'rgba(16, 24, 38, 0.88)',
        border: 'rgba(220, 235, 255, 0.18)',
        highlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.12)',
        shadow: '0 12px 32px rgba(0, 0, 0, 0.36), 0 2px 8px rgba(0, 0, 0, 0.24)',
    },
    solid: {
        inactive: '#141c29',
        maximized: '#101826',
        highlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
    },
    control: {
        bg: 'rgba(255, 255, 255, 0.04)',
        border: 'rgba(220, 235, 255, 0.16)',
        hoverBg: 'rgba(255, 255, 255, 0.08)',
        hoverBorder: 'rgba(220, 235, 255, 0.28)',
        pressBg: 'rgba(0, 0, 0, 0.18)',
        pressBorder: 'rgba(220, 235, 255, 0.24)',
        onBg: 'rgba(103, 217, 232, 0.14)',
        onBorder: 'rgba(103, 217, 232, 0.55)',
        offBg: 'rgba(255, 255, 255, 0.02)',
        offBorder: 'rgba(220, 235, 255, 0.08)',
        // 上緣亮線加外框在手機上像塑膠凸邊（2026-11-04 GPT 樣張審查），只留邊框
        highlight: 'none',
    },
    card: {
        bg: 'rgba(255, 255, 255, 0.035)',
        border: 'rgba(220, 235, 255, 0.10)',
    },
    well: {
        bg: 'rgba(0, 0, 0, 0.18)',
        border: 'rgba(220, 235, 255, 0.16)',
        shadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.20)',
    },
    primary: {
        bg: '#67d9e8',
        hover: '#83e3ef',
        press: '#4cc5d6',
        fg: '#10202b',
        border: 'rgba(255, 255, 255, 0.24)',
    },
    danger: {
        bg: 'rgba(255, 143, 154, 0.12)',
        hover: 'rgba(255, 143, 154, 0.20)',
        press: 'rgba(255, 143, 154, 0.28)',
        fg: '#ffb4bc',
        border: 'rgba(255, 143, 154, 0.45)',
    },
    play: {
        ink: '#0a1221', slate: '#1d3049', rim: '#647990',
        gold: '#ffda90', bronze: '#ad793d', ivory: '#fff3ca', onGold: '#34200e',
        sky: '#194365', haze: '#78d8e5', rock: '#152841',
        hp: '#117555', hpTrack: '#1d403e', mp: '#2059ac', mpTrack: '#243d68',
    },
    focus: '#67d9e8',
    scrollThumb: 'rgba(166, 178, 194, 0.40)',
    scrollThumbHover: 'rgba(166, 178, 194, 0.65)',
} as const;

/**
 * 真模糊的值。必須直接寫進 CSS，不能走 custom property：
 * Safari 18.2 起 -webkit-backdrop-filter 的值來自變數時不會生效（WebKit bug 289149）。
 */
export const UI_GLASS_BLUR = 'blur(20px) saturate(130%)';

/** 尺度（輸出成 --ui-*）。手機版在 index.css 的 coarse 媒體查詢覆寫。 */
export const UI_SCALE_TOKENS = {
    radius: { window: '16px', card: '10px', control: '8px', tag: '4px', pill: '999px' },
    controlH: '36px',
    controlHSm: '28px',
    font: {
        num: '11px', numLh: '16px',
        label: '12px', labelLh: '16px',
        body: '13px', bodyLh: '20px',
        title: '16px', titleLh: '22px',
        display: '40px', displayLh: '44px',
        hero: '72px', heroLh: '76px',
    },
    status: { row: '48px', rowMobile: '56px', icon: '24px', iconMobile: '32px', time: '56px', timeFont: '14px', inset: '8px', progress: '2px', action: '44px' },
    scrollbar: '8px',
    /**
     * PLAY 選主角與戰鬥技能列（index.css 的 .play-type、.play-hud、.play-setup）。
     * font：這兩個畫面最小的字級（.play-type 把 --ui-font-num／label／body 都換成它）。
     * 桌機技能列高 146＝框 2＋pad×2＋slot＋2＋fontLh＋gap＋bar×2＋4：改了要跟著改 UI_WINDOW.PLAY_BAR_CLEAR_PX。
     * 手機：slotUlt（奧義）與 slotTouch 繞著右下角；開著底部面板時全部排成一列、縮成 slotRow（不小於 44 的觸控下限）。
     * pick、pickTouch：選主角畫面技能圖示的邊長。
     */
    play: {
        font: '14px', fontLh: '18px',
        slot: '60px', slotTouch: '56px', slotUlt: '76px', slotRow: '44px',
        bar: '16px', meter: '252px', face: '96px', faceTouch: '44px', status: '196px', statusWide: '250px',
        rule: '1px', edge: '2px', tight: '4px', inset: '6px', gap: '8px', pad: '10px', gutter: '12px', space: '16px',
        title: '24px', actionFont: '20px', action: '60px', actionTouch: '48px',
        pick: '64px', pickTouch: '44px', pickSmall: '52px', portrait: '72px', badge: '16px',
        layout: '1280px', stage: '620px', stageMin: '96px', detail: '100px', detailTouch: '84px',
        barTouch: '20px', crown: '20px', slotRise: '30px', slotOffset: '64px',
        gem: 'polygon(0 12%, 12% 0, 88% 0, 100% 12%, 100% 88%, 88% 100%, 12% 100%, 0 88%)',
    },
} as const;

export const UI_TOKENS = {
    fg: {
        primary: '241 245 249',
        secondary: '205 213 224',
        muted: '166 178 194',
        disabled: '135 147 163',
    },
    surface: {
        base: '2 6 23',        // slate-950 (app root background)
        panel: '15 23 42',     // slate-900 (windows, modals, cards)
        slot: '30 41 59',      // slate-800 (inner slots, tabs, chips)
        subtle: '51 65 85',    // slate-700 (card hover, active pill)
        dark: '0 0 0',         // black (overlays, deep backdrops)
    },
    line: {
        subtle: '255 255 255', // white (used with /10, /20 opacity in liquid borders)
        default: '71 85 105',  // slate-600
        accent: '6 182 212',   // cyan-500
    },
    text: {
        base: '226 232 240',    // slate-200
        accent: '34 211 238',   // cyan-400
        danger: '248 113 113',  // red-400
        warn: '251 191 36',     // amber-400
    },
    accent: {
        DEFAULT: '103 217 232',
        hover: '131 227 239',
    },
    danger: {
        DEFAULT: '239 68 68',  // red-500
        hover: '248 113 113',   // red-400
    },
    warn: {
        DEFAULT: '245 158 11', // amber-500
    },
    success: {
        DEFAULT: '16 185 129', // emerald-500
        hover: '52 211 153',    // emerald-400
    },
    team: {
        blue: {
            primary: hexToRgbChannels(TEAM_COLORS[Team.BLUE].primary),
            secondary: hexToRgbChannels(TEAM_COLORS[Team.BLUE].secondary),
            armorLight: hexToRgbChannels(TEAM_COLORS[Team.BLUE].armorLight),
        },
        red: {
            primary: hexToRgbChannels(TEAM_COLORS[Team.RED].primary),
            secondary: hexToRgbChannels(TEAM_COLORS[Team.RED].secondary),
            armorLight: hexToRgbChannels(TEAM_COLORS[Team.RED].armorLight),
        },
    },
} as const;
