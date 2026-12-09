// 情境 e：把貼地鋪設（seg=DRAPE）抽成獨立一趟（先畫，地面層），其餘筆照原序、用情境 b 的切段規則。
// 鋪設那一趟內部仍依混合類別（screen／非 screen）切段，但不和其他筆穿插。
// 讀 R1 傾出的 JSON（C:/Git/_wt_r3d_floor/tools/r3d-floor/out），不開瀏覽器。
import { readFileSync } from 'node:fs';

const OUT = 'C:/Git/_wt_r3d_floor/tools/r3d-floor/out';
const SEG = ['TILE_OVERLAY', 'OVERLAY', 'HAZARD', 'OBSTACLE', 'PEDESTAL', 'CORE_BEHIND', 'UNIT_ATTACH', 'CORE_FRONT', 'AURA', 'VFX', 'PROJECTILE', 'STATUS', 'DRAPE'];
const SEG_DRAPE = SEG.indexOf('DRAPE');
const SEG_OBSTACLE = SEG.indexOf('OBSTACLE');
const BLEND_OVER = 0, BLEND_SCREEN = 2;

function segsB(s, keep) {
    let b = 0, pCls = -1, pDepth = null;
    for (let i = 0; i < s.n; i++) {
        if (!keep(i)) continue;
        const blend = s.blend[i];
        const depth = s.seg[i] === SEG_OBSTACLE && blend === BLEND_OVER;
        const cls = blend === BLEND_SCREEN ? 1 : 0;
        if (cls !== pCls || depth !== pDepth) { b++; pCls = cls; pDepth = depth; }
    }
    return b;
}
function idealUnits(s) {
    const byFile = new Map();
    for (const u of s.unitFiles) if (!byFile.has(u.file)) byFile.set(u.file, u);
    let body = 0, xray = 0;
    for (const u of byFile.values()) { body += u.meshes; xray += u.xray; }
    return { body, xray };
}
const median = (a) => { const x = [...a].sort((p, q) => p - q); return x[x.length >> 1]; };
const pct = (a, q) => { const x = [...a].sort((p, q2) => p - q2); return x[Math.min(x.length - 1, Math.floor(x.length * q))]; };

for (const id of ['u20', 'u40', 'u40ult']) {
    const g = JSON.parse(readFileSync(`${OUT}/${id}.json`, 'utf8'));
    const snaps = g.snaps.filter((s) => s.unitFiles.length >= 1 && s.n > 0);
    const rows = snaps.map((s) => {
        const c = s.cat;
        const bridgeNow = c.only_bridge_noShadow - c.noneNoShadow;
        const unitsBody = c.only_units_noShadow - c.noneNoShadow;
        const unitsShadow = c.only_units_shadow - c.only_units_noShadow;
        const xray = c.only_xray_noShadow - c.noneNoShadow;
        const other = c.allShadow - bridgeNow - unitsBody - unitsShadow - xray;
        const u = idealUnits(s);
        const unitsIdeal = u.body * 2 + u.xray;
        const bAll = segsB(s, () => true);
        const drapePass = segsB(s, (i) => s.seg[i] === SEG_DRAPE);
        const rest = segsB(s, (i) => s.seg[i] !== SEG_DRAPE);
        let restScreen = 0, drapeN = 0;
        for (let i = 0; i < s.n; i++) { if (s.seg[i] === SEG_DRAPE) drapeN++; else if (s.blend[i] === BLEND_SCREEN) restScreen++; }
        return {
            c: other + bAll + unitsIdeal,
            e: other + drapePass + rest + unitsIdeal,
            bridgeE: drapePass + rest, drapePass, rest, drapeN, restScreen,
        };
    });
    const col = (k) => rows.map((r) => r[k]);
    console.log(`${id}（凍結幀 ${rows.length}）`);
    for (const k of ['c', 'e', 'bridgeE', 'drapePass', 'rest', 'drapeN', 'restScreen']) {
        console.log(`  ${k.padEnd(11)} 中位 ${median(col(k))}  p95 ${pct(col(k), 0.95)}  最大 ${Math.max(...col(k))}`);
    }
}
