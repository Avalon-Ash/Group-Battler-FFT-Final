// ╔══════════════════════════════════════════════════════════╗
// ║  audioField — 音訊系統要看的戰場現況（唯讀查詢）           ║
// ║  職責：存活單位數、世界 X 落在畫面的哪裡（左右聲像）       ║
// ║  上游：GameEngine（單位、畫面寬、鏡頭）                   ║
// ║  [ARCH] 世界座標以地圖中心為 0，左半邊是負值；聲像一定要   ║
// ║  經鏡頭投影（PointerProjector），不能拿世界 X 當螢幕 X     ║
// ╚══════════════════════════════════════════════════════════╝

import type { GameEngine } from '../../game';
import { PointerProjector } from '../../math/PointerProjector';
import { resolveBodyType } from '../../../data/units/appearance/bodyTypes';
import type { BodyTypeId, Role } from '../../../types';

export interface AudioField {
    sceneId(): string;
    /** 現在還活著的單位數 */
    aliveCount(): number;
    /** 世界 X 在畫面上的水平比例（0 左緣、1 右緣，畫面外夾到邊緣）；沒有鏡頭（無畫面）是 undefined */
    screenRatioX(worldX: number): number | undefined;
    /** 單位畫出來的體型（和渲染同一套後備規則）；找不到單位時是 MALE */
    bodyTypeOf(agentId: string): BodyTypeId;
    roleOf(agentId: string): Role | undefined;
}

export function engineAudioField(engine: GameEngine): AudioField {
    return {
        sceneId: () => engine.currentScene.id,
        aliveCount: () => engine.agents.filter((a) => a.hp > 0).length,
        bodyTypeOf: (agentId) => resolveBodyType(engine.agents.find((a) => a.id === agentId)),
        roleOf: (agentId) => engine.agents.find((a) => a.id === agentId)?.role,
        screenRatioX: (worldX) => {
            const camera = engine.renderer?.camera;
            if (!camera || engine.screenW <= 0) return undefined;
            const x = PointerProjector.worldToCanvas(worldX, 0, engine.screenW, engine.screenH, camera).x;
            return Math.max(0, Math.min(1, x / engine.screenW));
        },
    };
}
