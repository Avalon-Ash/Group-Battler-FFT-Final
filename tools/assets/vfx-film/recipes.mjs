/**
 * 奧義連續圖的配方：奧義 id → 參考包（Eteru-ThreeJS-VFX，Apache-2.0）的現成特效。
 *  fx＝特效編號；colors＝換色（深、主、亮；不寫＝原色）；size＝畫面上的寬（世界像素，HEX_SIZE 48）；
 *  from／hit／to＝取用的片段（佔原特效長度的比例），hit 對齊傷害那一刻：填「碰到目標、開始爆」的那格，不是最亮的一格（最亮通常晚 0.1～0.6 秒，傷害會落在爆完之後）；
 *    多段奧義：hit 對第一下，post 取到收尾爆炸剛好落在最後一下；不寫 hit＝自動取第一次亮到九成的一刻；pre／post＝命中前後各播幾秒；
 *  loop＝循環一圈幾秒（身上的狀態，取 from～to 這段、首尾淡接，錨點是單位腳底，身後那一半會被人形擋住）；
 *  body＝人形的半徑（世界像素，0＝不擋，整個蓋在單位前面）；px＝影格邊長；half／top＝裁切上限（特效單位）；opts＝特效本身的參數（density、volume…）；
 *  ground＝true 保留貼地網格（預設藏掉，貼地的環與法陣由遊戲自己畫）；tail＝裁切時每邊可捨掉的亮度比例。
 *  source＝參考包與 three 的版本（references.mjs）；liveWidth＝可離線使用的對稱畫框寬（特效單位），正常烘圖仍量測實際畫面。
 */
const GOLD = ['#8a5a12', '#fcd34d', '#fffbeb'], BLUE = ['#123a9c', '#3fa9ff', '#e6f7ff'], ARCANE = ['#3a1f9e', '#7c6bff', '#ece4ff'];
const ICE = ['#2a6fc0', '#8fe3ff', '#ffffff'], TEAL = ['#0c5c66', '#3fe0d0', '#f0fffb'];
const BLOOD = ['#4a0610', '#d0142a', '#ff9a86'], FIRE = ['#8a1508', '#ff6a1a', '#ffe9a8'], VOID = ['#2a0f52', '#8b35d6', '#f0b8ff'];

const EMBER = ['#4a0610', '#e8501a', '#ffd9a0'], STEEL = ['#2a4f8a', '#9fd0ff', '#ffffff'];
/** 小招與命中特效的配方縮寫：size＝畫面上的寬（世界像素）；frames 依 pre＋post 算到每秒 ≥ 64 格；px＝影格邊長 */
const SK = (fx, size, colors, o = {}) => { const pre = o.pre ?? 0.04, post = o.post ?? 0.45; return { fx, size, ...(colors ? { colors } : {}), pre, post, px: Math.min(160, Math.max(96, Math.round(size * 0.8))), frames: Math.ceil((pre + post) * 64), live: true, ...o }; };

export const FILMS = {
    // 獅心（藍方）
    tb_u2: { fx: 1517, size: 400, from: 0.1, to: 0.8, pre: 1.3, post: 0.9 },
    tb_u3: { fx: 805, size: 330, colors: GOLD, from: 0.05, hit: 0.5, to: 0.95, pre: 1.6, post: 0.8 },
    tb_u4: { fx: 717, size: 260, from: 0.02, hit: 0.42, to: 0.9, pre: 1.2, post: 0.7 },
    tb_u5: { fx: 4509, size: 300, colors: BLUE, from: 0.05, hit: 0.5, to: 0.97, pre: 1.3, post: 0.9 },
    wb_u1: { fx: 4799, size: 400, colors: BLUE, from: 0.05, to: 0.95, pre: 0.5, post: 0.9 },
    wb_u2: { fx: 663, size: 420, colors: GOLD, from: 0.02, to: 1, pre: 1.4, post: 0.7 },
    wb_u3: { fx: 1685, size: 200, colors: GOLD, from: 0.2, hit: 0.56, to: 0.9, pre: 1.2, post: 0.8 },
    wb_u4: { fx: 964, size: 360, colors: BLUE, from: 0, hit: 0.03, to: 1, pre: 0.04, post: 0.48 },
    rb_u1: { fx: 458, size: 280, colors: ICE, from: 0, hit: 0.04, to: 0.9, pre: 0.05, post: 1.05 },
    rb_u2: { fx: 1525, size: 460, colors: BLUE, from: 0.05, hit: 0.36, to: 0.92, pre: 0.9, post: 1.19 },
    rb_u3: { fx: 575, size: 200, colors: GOLD, from: 0, hit: 0.03, to: 0.98, pre: 0.06, post: 1.1 },
    rb_u4: { fx: 1693, size: 360, colors: BLUE, from: 0.1, hit: 0.645, to: 0.9, pre: 1.3, post: 0.9 },
    rb_u5: { fx: 2171, size: 420, colors: TEAL, from: 0.02, to: 0.98, pre: 1, post: 0.8 },
    mb_u1: { fx: 660, size: 360, colors: ARCANE, from: 0.05, hit: 0.66, to: 0.95, pre: 2.4, post: 0.4 },
    mb_u2: { fx: 474, size: 380, colors: ICE, from: 0.02, to: 1, pre: 1.4, post: 0.7 },
    mb_u3: { fx: 4731, tail: 0.03, size: 300, colors: ['#1b2f7a', '#6fa8ff', '#fff3c4'], from: 0.03, hit: 0.46, to: 0.97, pre: 1.35, post: 0.95 },
    mb_u4: { fx: 656, size: 300, colors: ARCANE, from: 0.02, hit: 0.4, to: 0.98, pre: 0.8, post: 1.4 },
    sb_u1: { fx: 710, size: 230, colors: GOLD, from: 0.02, hit: 0.5, to: 0.98, pre: 1.2, post: 1 },
    sb_u2: { fx: 711, size: 260, colors: GOLD, from: 0.02, hit: 0.3, to: 0.98, pre: 0.6, post: 1 },
    sb_u3: { fx: 705, size: 360, colors: GOLD, from: 0.02, to: 1, pre: 1.2, post: 0.8 },
    sb_u4: { fx: 1577, size: 420, colors: GOLD, from: 0.1, to: 0.9, pre: 1.2, post: 1 },
    sb_u5: { fx: 487, size: 460, colors: TEAL, from: 0.1, hit: 0.45, to: 0.95, pre: 0.9, post: 1.3 },
    // 灰燼（紅方）
    tr_u1: { fx: 273, size: 240, colors: BLOOD, from: 0, hit: 0.1, to: 0.95, pre: 0.08, post: 0.7 },
    tr_u2: { fx: 629, size: 320, from: 0, hit: 0.04, to: 0.95, pre: 0.05, post: 1.05 },
    tr_u3: { fx: 815, size: 170, from: 0.02, hit: 0.5, to: 0.98, pre: 1.1, post: 1 },
    tr_u4: { fx: 4741, size: 440, from: 0.05, hit: 0.57, to: 0.9, pre: 1.3, post: 0.8 },
    tr_u5: { fx: 812, size: 300, colors: BLOOD, from: 0.02, hit: 0.5, to: 0.98, pre: 1, post: 1 },
    wr_u1: { fx: 409, size: 260, from: 0.02, to: 0.95, pre: 0.5, post: 1.1 },
    wr_u2: { fx: 412, size: 300, colors: BLOOD, from: 0.02, hit: 0.35, to: 0.98, pre: 0.7, post: 1.5 },
    wr_u3: { fx: 433, size: 240, colors: BLOOD, from: 0.02, hit: 0.5, to: 0.98, pre: 1.2, post: 1 },
    wr_u4: { fx: 1537, size: 360, colors: BLOOD, from: 0.12, hit: 0.39, to: 0.88, pre: 1, post: 0.96 },
    wr_u5: { fx: 416, size: 340, from: 0, hit: 0.04, to: 0.95, pre: 0.05, post: 1.05 },
    rr_u2: { fx: 402, size: 440, from: 0, hit: 0.04, to: 0.95, pre: 0.05, post: 1.05 },
    rr_u3: { fx: 2223, size: 480, from: 0.03, hit: 0.17, to: 0.95, pre: 0.3, post: 0.99 },
    rr_u5: { fx: 1729, size: 300, from: 0.12, hit: 0.39, to: 0.9, pre: 1, post: 0.92 },
    // Slagfall：impactsData 的 0.42 是 Contact，atlasTime 保留這個時點，impactsSky 在這裡結束下墜並開始噴發碎屑。
    // Atlas 同一批網格混合空中與地面實例，保留整批。離線畫框取兩種 LOD 的最大水平半徑 4.08，加上烘圖留邊 0.32。
    mr_u1: { fx: 4911, source: 'atlas', size: 400, colors: ['#682619', '#e85a23', '#ffcc78'], from: 0.05, hit: 0.42, to: 0.93, pre: 1.3, post: 0.7, ground: true, liveWidth: 8.8 },
    mr_u3: { fx: 1638, size: 310, colors: VOID, from: 0.2, hit: 0.685, to: 0.95, pre: 1.3, post: 0.8 },
    mr_u4: { fx: 2226, size: 440, from: 0.02, hit: 0.61, to: 0.98, pre: 1.3, post: 0.8 },
    mr_u5: { fx: 1717, size: 260, colors: VOID, from: 0.2, hit: 0.575, to: 0.9, pre: 1.1, post: 0.9 },
    sr_u1: { fx: 4749, size: 360, colors: BLOOD, from: 0.05, hit: 0.585, to: 0.95, pre: 1.3, post: 0.9 },
    sr_u2: { fx: 641, size: 360, colors: BLOOD, from: 0.02, to: 1, pre: 1.3, post: 0.8 },
    sr_u3: { fx: 794, size: 170, from: 0.02, hit: 0.5, to: 0.98, pre: 1.1, post: 1 },
    sr_u4: { fx: 1561, size: 420, colors: BLOOD, from: 0.1, to: 0.85, pre: 1.5, post: 1 },
    sr_u5: { fx: 2234, size: 280, colors: VOID, from: 0.02, to: 0.95, pre: 1.1, post: 0.9 },

    // 小招（非奧義）：連續圖只當備援；影格邊長比奧義小，大小對齊現行零件的範圍；frames＝格數（每秒格數＝frames÷(pre+post)，要 ≥ 60）；center＝畫面中線對亮部中心；live＝進即時清單（ults.json）
    wr_a3: { fx: 408, size: 224, colors: BLOOD, from: 0.35, to: 0.95, pre: 0.08, post: 0.7, px: 128, frames: 48, live: true },
    wr_a4: { fx: 252, size: 150, colors: BLOOD, from: 0.06, to: 0.9, pre: 0.05, post: 0.55, px: 120, frames: 40, center: true, live: true },
    sr_a3: { fx: 703, size: 200, colors: ['#365314', '#84cc16', '#ecfccb'], from: 0, to: 0.9, pre: 0.08, post: 0.7, px: 112, frames: 48, live: true },
    // 小招與命中特效換新（feat/skill-renew）：fx_* ＝登記特效（FX id）整個換掉，平常即時運算、備援播連續圖；每秒格數＝frames÷(pre+post)，要 ≥ 60；lift＝特效整體抬高（特效單位），讓爆點落在身體高度
    fx_active_red_war_stomp: SK(408, 170, EMBER, { from: 0.35, to: 0.95, pre: 0.06, post: 0.7 }),
    fx_active_red_hamstring_strike: SK(297, 144, BLOOD, { from: 0.05, to: 0.8, pre: 0.06, post: 0.5, center: true }),
    fx_active_red_whirlwind: SK(257, 160, BLOOD, { from: 0.05, to: 0.9, pre: 0.06, post: 0.5 }),
    fx_active_red_blood_barrier: SK(822, 154, BLOOD, { from: 0.02, to: 0.45, pre: 0.06, post: 0.6 }),
    fx_active_red_shadow_scream: SK(752, 170, null, { from: 0.02, to: 0.5, pre: 0.06, post: 0.8 }),
    fx_active_blue_judgment_slash: SK(274, 168, GOLD, { from: 0.05, to: 0.8, pre: 0.06, post: 0.5, center: true }),
    fx_active_blue_prism_reflect: SK(317, 188, null, { from: 0.02, to: 0.5, pre: 0.06, post: 0.6 }),
    fx_hit_blue_lightning: SK(329, 125, null, { from: 0, to: 0.9, post: 0.3 }), // 普攻命中包最晚 0.35 s 結束（tests/MeleeFxSpec M2）
    fx_active_blue_arcane_ripple: SK(677, 150, ARCANE, { from: 0.02, to: 0.5, pre: 0.06, post: 0.7 }),
    fx_active_blue_radiant_burst: SK(742, 256, GOLD, { from: 0.02, to: 0.5, pre: 0.06, post: 0.7 }),
    // 身上的增減益（循環；顏色照 vfxPalette 的 STATUS_* 色帶）
    st_stun: { fx: 907, size: 84, loop: 1.2, px: 144, colors: ['#a16207', '#facc15', '#fffbeb'], opts: { density: 2, volume: 2 }, from: 0.1, to: 0.9 },
    st_silence: { fx: 913, size: 78, loop: 1.8, px: 144, colors: ['#3730a3', '#818cf8', '#ede9fe'], from: 0.3, to: 0.6 },
    st_taunt: { fx: 2594, size: 96, loop: 1.8, px: 144, colors: ['#7f1d1d', '#ef4444', '#fecaca'], from: 0.25, to: 0.7, ground: true },
    st_root: { fx: 564, size: 80, loop: 1.8, px: 144, colors: ['#3b2a10', '#65a30d', '#d9f99d'], body: 6, from: 0.3, to: 0.5 },
    st_frozen: { fx: 904, size: 92, loop: 1.8, px: 144, colors: ['#0e7490', '#67e8f9', '#ffffff'], from: 0.3, to: 0.6 },
    st_stasis: { fx: 848, size: 100, loop: 1.8, px: 144, colors: ['#92400e', '#f59e0b', '#fcd34d'], from: 0.25, to: 0.75, ground: true },
    st_banish: { fx: 829, size: 96, loop: 1.8, px: 144, colors: ['#475b66', '#a5c3cf', '#f8fafc'], from: 0.3, to: 0.6, ground: true },
    st_polymorph: { fx: 2585, size: 92, loop: 1.8, px: 144, colors: ['#9d174d', '#f472b6', '#fff1f2'], from: 0.3, to: 0.7, ground: true },
    st_burn: { fx: 901, size: 62, loop: 1.8, px: 144, colors: ['#dc2626', '#f97316', '#fde68a'], from: 0.3, to: 0.6 },
    st_poison: { fx: 925, size: 92, loop: 1.8, px: 144, colors: ['#365314', '#84cc16', '#d9f99d'], opts: { density: 4, volume: 2.4 }, from: 0.3, to: 0.65 },
    st_blind: { fx: 791, size: 60, loop: 1.8, px: 144, colors: ['#1e293b', '#475569', '#cbd5e1'], body: 0, from: 0.3, to: 0.7 },
    st_slow: { fx: 914, size: 92, loop: 1.8, px: 144, colors: ['#334155', '#7a9cc0', '#e2e8f0'], from: 0.3, to: 0.55, ground: true },
    st_vulnerable: { fx: 948, size: 92, loop: 1.8, px: 144, colors: ['#7c2d12', '#ea580c', '#ffedd5'], from: 0.3, to: 0.65, ground: true },
    st_regen: { fx: 918, size: 92, loop: 1.8, px: 144, colors: ['#166534', '#4ade80', '#f0fdf4'], from: 0.25, to: 0.75, ground: true },
    st_haste: { fx: 2603, size: 92, loop: 1.8, px: 144, colors: ['#0e7490', '#22d3ee', '#a5f3fc'], from: 0.25, to: 0.7, ground: true },
    st_reflect: { fx: 831, size: 100, loop: 1.8, px: 144, colors: ['#64748b', '#e2e8f0', '#ffffff'], from: 0.2, to: 0.8, ground: true },
    st_lifesteal: { fx: 924, size: 88, loop: 1.8, px: 144, colors: ['#7f0d2a', '#f43f5e', '#fda4af'], from: 0.3, to: 0.65, ground: true },
    st_invincible: { fx: 828, size: 104, loop: 1.8, px: 144, colors: ['#b45309', '#fbbf24', '#fde68a'], top: 4.2, from: 0.2, to: 0.8, ground: true },
    st_shield: { fx: 802, size: 100, loop: 1.8, px: 144, colors: ['#0369a1', '#38bdf8', '#bae6fd'], from: 0.2, to: 0.8, ground: true },
};
