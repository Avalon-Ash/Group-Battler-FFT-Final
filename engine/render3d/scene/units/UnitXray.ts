// ╔══════════════════════════════════════════════════════════╗
// ║  UnitXray — 被擋住的單位的剪影（舊管線的 SilhouetteMask）  ║
// ║  職責：每隻單位的主網格多一個「剪影網格」（同一份幾何與   ║
// ║        骨架），單色、半透明，只畫在被地塊或障礙物擋住的    ║
// ║        像素上；沒被擋住的像素不畫。顏色是單位的陣營色。    ║
// ║  上游：UnitLayer 在 createInstance 時呼叫 addXrayMeshes；   ║
// ║        陣營色取自 getAgentSkin(agent).pedestal.topBase（    ║
// ║        三個以上陣營時是換色後的）往白色混 R3D_UNIT.          ║
// ║        XRAY_TINT_WHITE_MIX、不透明度 XRAY_ALPHA；其餘繪製   ║
// ║        參數在 R3D_UNIT（XRAY_*）、R3D_STENCIL。舊管線的     ║
// ║        白色剪影（UNIT_SPRITE.silhouetteFill）不動。         ║
// ║  [ARCH] 規則（RenderSpec §15「單位」）：深度測試反過來     ║
// ║  （比已有深度遠才畫，不寫深度）＋模板：單位本體畫到的像素  ║
// ║  是 UNIT（單位互相擋、自己擋自己都不出剪影）；障礙物寫      ║
// ║  深度的段把它蓋住的像素清回 NONE；剪影只畫 NONE 的像素，    ║
// ║  畫了加一（同一像素一層，不疊深）。地塊柱擋住的像素本來就   ║
// ║  是 NONE（單位在那裡通不過深度測試）。                     ║
// ║  [ARCH] 「誰有剪影、誰有局部淡出」的單位條件只有一處：      ║
// ║  isOcclusionVisible（活著、沒出界；舊管線 drawSilhouette）。║
// ║  「誰擋住誰」只由深度順序決定（剪影＝深度測試、淡出＝      ║
// ║  RevealZones 與橋著色器比同一條地面線），舊管線的           ║
// ║  GridSpatial 範圍預篩不用（RenderSpec §15）。              ║
// ║  [ARCH] 排在橋那一層之後（R3D_UNIT.XRAY_RENDER_ORDER）。    ║
// ║  [ARCH] 材質每個陣營色一個（不是每隻一份，由 UnitLayer      ║
// ║  依顏色字串快取）；網格共用單位的幾何與骨架，所以釋放單位   ║
// ║  時不另外釋放這裡的東西。                                  ║
// ╚══════════════════════════════════════════════════════════╝

import {
    Color,
    EqualStencilFunc,
    GreaterDepth,
    IncrementStencilOp,
    Mesh,
    MeshBasicMaterial,
    type Material,
    type Object3D,
} from 'three';
import { R3D_STENCIL, R3D_UNIT } from '../../../../constants/render3d';
import type { Agent } from '../../../game';
import { getAgentSkin } from '../../../../data/units/factionTint';

const WHITE_HEX = 0xffffff;
const WHITE = new Color(WHITE_HEX);

/** 這隻單位有沒有剪影與局部淡出：活著、沒出界（舊管線 UnitRenderSystem.drawSilhouette 的規則；屍體沒有） */
export function isOcclusionVisible(agent: Agent): boolean {
    return agent.hp > 0 && !agent.fullyDead && !agent.outOfBounds;
}

/** 這隻單位的剪影用哪個陣營色（CSS 色碼，也是 UnitLayer 快取材質的鍵）：陣營外觀的唯一入口 getAgentSkin */
export function xrayCssColor(agent: Agent): string {
    return getAgentSkin(agent).pedestal.topBase;
}

/** 一個陣營色的剪影材質：陣營色往白色混、半透明、深度反向測試、不寫深度；模板只畫 NONE 的像素 */
export function createXrayMaterial(cssColor: string): MeshBasicMaterial {
    return new MeshBasicMaterial({
        color: new Color(cssColor).lerp(WHITE, R3D_UNIT.XRAY_TINT_WHITE_MIX),
        transparent: true,
        opacity: R3D_UNIT.XRAY_ALPHA,
        depthTest: true,
        depthWrite: false,
        // 比已有深度遠才畫
        depthFunc: GreaterDepth,
        polygonOffset: true,
        polygonOffsetFactor: R3D_UNIT.XRAY_DEPTH_OFFSET_FACTOR,
        polygonOffsetUnits: R3D_UNIT.XRAY_DEPTH_OFFSET_UNITS,
        stencilWrite: true,
        stencilFunc: EqualStencilFunc,
        stencilRef: R3D_STENCIL.NONE,
        stencilZPass: IncrementStencilOp,
        fog: false,
        toneMapped: false,
    });
}

/**
 * 給這隻單位底下每個用 mainMaterial 的網格（合併後通常只有一個）加一個剪影網格，掛在 parent（UnitLayer 的剪影群組，
 * 不在單位的根底下）。SkinnedMesh.clone 共用骨架與幾何；蒙皮是 attached 模式，最後的位置只由骨頭的世界矩陣決定，
 * 和網格自己掛在哪無關，所以動畫與位置跟著單位。回傳剪影網格，UnitLayer 依「活著」開關它們。
 */
export function addXrayMeshes(root: Object3D, mainMaterial: Material, xrayMaterial: Material, parent: Object3D): Mesh[] {
    const sources: Mesh[] = [];
    root.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.isMesh && mesh.material === mainMaterial) sources.push(mesh);
    });
    const out: Mesh[] = [];
    for (const source of sources) {
        const xray = source.clone();
        xray.material = xrayMaterial;
        xray.castShadow = false;
        xray.receiveShadow = false;
        xray.renderOrder = R3D_UNIT.XRAY_RENDER_ORDER;
        xray.visible = false;
        parent.add(xray);
        out.push(xray);
    }
    return out;
}
