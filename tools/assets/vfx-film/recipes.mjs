/**
 * 奧義連續圖的配方：奧義 id → 參考包（Eteru-ThreeJS-VFX，Apache-2.0）的現成特效。
 *  fx＝特效編號；colors＝換色（深、主、亮；不寫＝原色）；size＝畫面上的寬（世界像素，HEX_SIZE 48）；
 *  from／hit／to＝取用的片段（佔原特效長度的比例），hit 對齊命中（不寫＝自動取最亮的一刻）；pre／post＝命中前後各播幾秒；
 *  ground＝true 保留貼地網格（預設藏掉，貼地的環與法陣由遊戲自己畫）；tail＝裁切時每邊可捨掉的亮度比例。
 */
const GOLD = ['#8a5a12', '#fcd34d', '#fffbeb'], BLUE = ['#123a9c', '#3fa9ff', '#e6f7ff'], ARCANE = ['#3a1f9e', '#7c6bff', '#ece4ff'];
const ICE = ['#2a6fc0', '#8fe3ff', '#ffffff'], TEAL = ['#0c5c66', '#3fe0d0', '#f0fffb'];
const BLOOD = ['#4a0610', '#d0142a', '#ff9a86'], FIRE = ['#8a1508', '#ff6a1a', '#ffe9a8'], VOID = ['#2a0f52', '#8b35d6', '#f0b8ff'];

export const FILMS = {
    // 獅心（藍方）
    tb_u2: { fx: 1517, size: 400, from: 0.1, to: 0.8, pre: 1.3, post: 0.9 },
    tb_u3: { fx: 805, size: 330, colors: GOLD, from: 0.05, hit: 0.5, to: 0.95, pre: 1.6, post: 0.8 },
    tb_u4: { fx: 717, size: 260, from: 0.02, hit: 0.47, to: 0.98, pre: 1.2, post: 0.7 },
    tb_u5: { fx: 4509, size: 300, colors: BLUE, from: 0.05, hit: 0.5, to: 0.97, pre: 1.3, post: 0.9 },
    wb_u1: { fx: 4799, size: 400, colors: BLUE, from: 0.05, to: 0.95, pre: 0.5, post: 0.9 },
    wb_u2: { fx: 663, size: 420, colors: GOLD, from: 0.02, to: 1, pre: 1.4, post: 0.7 },
    wb_u3: { fx: 1685, size: 200, colors: GOLD, from: 0.2, hit: 0.56, to: 0.9, pre: 1.2, post: 0.8 },
    wb_u4: { fx: 964, size: 360, colors: BLUE, from: 0.02, hit: 0.4, to: 0.98, pre: 0.6, post: 1.2 },
    rb_u1: { fx: 1598, size: 240, colors: ICE, from: 0.12, to: 0.85, pre: 1.6, post: 1 },
    rb_u2: { fx: 1525, size: 460, colors: BLUE, from: 0.15, to: 0.85, pre: 1, post: 1 },
    rb_u3: { fx: 575, size: 200, colors: GOLD, from: 0.02, hit: 0.5, to: 0.98, pre: 0.5, post: 0.8 },
    rb_u4: { fx: 1693, size: 360, colors: BLUE, from: 0.1, to: 0.9, pre: 1.3, post: 0.9 },
    rb_u5: { fx: 2171, size: 260, colors: TEAL, from: 0.02, to: 0.98, pre: 1, post: 0.8 },
    mb_u1: { fx: 660, size: 360, colors: ARCANE, from: 0.05, hit: 0.66, to: 0.95, pre: 2.4, post: 0.4 },
    mb_u2: { fx: 474, size: 380, colors: ICE, from: 0.02, to: 1, pre: 1.4, post: 0.7 },
    mb_u3: { fx: 4731, tail: 0.03, size: 300, colors: ['#1b2f7a', '#6fa8ff', '#fff3c4'], from: 0.03, hit: 0.46, to: 0.97, pre: 1.35, post: 0.95 },
    mb_u4: { fx: 656, size: 300, colors: ARCANE, from: 0.02, hit: 0.4, to: 0.98, pre: 0.8, post: 1.4 },
    sb_u1: { fx: 710, size: 230, colors: GOLD, from: 0.02, hit: 0.5, to: 0.98, pre: 1.2, post: 1 },
    sb_u2: { fx: 711, size: 260, colors: GOLD, from: 0.02, hit: 0.3, to: 0.98, pre: 0.6, post: 1 },
    sb_u3: { fx: 705, size: 360, colors: GOLD, from: 0.02, to: 1, pre: 1.2, post: 0.8 },
    sb_u4: { fx: 1577, size: 420, colors: GOLD, from: 0.1, to: 0.9, pre: 1.2, post: 1 },
    sb_u5: { fx: 962, size: 320, colors: TEAL, from: 0.02, hit: 0.4, to: 0.98, pre: 0.8, post: 1.3 },
    // 灰燼（紅方）
    tr_u1: { fx: 273, size: 240, colors: BLOOD, from: 0, hit: 0.2, to: 0.95, pre: 0.15, post: 0.8 },
    tr_u2: { fx: 629, size: 320, from: 0, to: 0.95, pre: 0.2, post: 1.1 },
    tr_u3: { fx: 815, size: 170, from: 0.02, hit: 0.5, to: 0.98, pre: 1.1, post: 1 },
    tr_u4: { fx: 4741, size: 440, from: 0.05, hit: 0.57, to: 0.9, pre: 1.3, post: 0.8 },
    tr_u5: { fx: 812, size: 300, colors: BLOOD, from: 0.02, hit: 0.5, to: 0.98, pre: 1, post: 1 },
    wr_u1: { fx: 1597, size: 260, from: 0.12, to: 0.85, pre: 1.2, post: 0.9 },
    wr_u2: { fx: 412, size: 300, colors: BLOOD, from: 0.02, hit: 0.35, to: 0.98, pre: 0.7, post: 1.5 },
    wr_u3: { fx: 433, size: 240, colors: BLOOD, from: 0.02, hit: 0.5, to: 0.98, pre: 1.2, post: 1 },
    wr_u4: { fx: 1537, size: 360, colors: BLOOD, from: 0.12, to: 0.88, pre: 1, post: 1.2 },
    wr_u5: { fx: 416, size: 340, from: 0, to: 0.95, pre: 0.15, post: 1.1 },
    rr_u2: { fx: 956, size: 360, from: 0.02, hit: 0.4, to: 0.98, pre: 0.4, post: 1.1 },
    rr_u3: { fx: 1525, size: 460, from: 0.15, to: 0.85, pre: 1, post: 1 },
    rr_u5: { fx: 1729, size: 300, from: 0.12, to: 0.9, pre: 1, post: 1.1 },
    mr_u1: { fx: 1501, size: 380, colors: VOID, from: 0.12, to: 0.9, pre: 1.4, post: 0.9 },
    mr_u3: { fx: 4514, size: 150, colors: VOID, from: 0.03, hit: 0.5, to: 0.97, pre: 1.2, post: 1 },
    mr_u4: { fx: 2226, size: 440, from: 0.02, hit: 0.45, to: 0.98, pre: 1, post: 1 },
    mr_u5: { fx: 1717, size: 260, colors: VOID, from: 0.2, hit: 0.6, to: 0.85, pre: 1.1, post: 0.9 },
    sr_u1: { fx: 4749, size: 360, colors: BLOOD, from: 0.05, hit: 0.5, to: 0.95, pre: 1.3, post: 0.9 },
    sr_u2: { fx: 641, size: 360, colors: BLOOD, from: 0.02, to: 1, pre: 1.3, post: 0.8 },
    sr_u3: { fx: 794, size: 170, from: 0.02, hit: 0.5, to: 0.98, pre: 1.1, post: 1 },
    sr_u4: { fx: 1561, size: 420, colors: BLOOD, from: 0.1, to: 0.85, pre: 1.5, post: 1 },
    sr_u5: { fx: 781, size: 200, colors: BLOOD, from: 0.02, to: 0.98, pre: 1.2, post: 0.8 },
};
