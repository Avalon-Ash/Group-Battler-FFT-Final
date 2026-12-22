// ╔══════════════════════════════════════════════════════════╗
// ║  CanvasWarmup — 開門前把 2D 畫布的畫法各走一遍             ║
// ║  職責：瀏覽器的 2D 畫布也在顯示卡上畫，每種畫法（漸層、    ║
// ║        描邊字、光暈、裁切…）第一次出現時要現編一支程式，   ║
// ║        約 0.1 秒一支。讀取畫面蓋著時先把每種特效零件、     ║
// ║        全部棋座、一組血條與飄字畫過，開戰頭一秒才不會卡。  ║
// ║  上游：Render3D.preload() 在著色器暖機之後呼叫。           ║
// ║  [ARCH] 只畫在丟棄用的畫布上，不碰場上的單位與 HUD；不叫   ║
// ║  Math.random（量測用固定種子，多叫一次畫面就不同）。       ║
// ╚══════════════════════════════════════════════════════════╝

import { HUD_COLORS } from '../../../constants';
import { PART_SAMPLES } from '../../../data/vfx/parts/partSamples';
import { BODY_TYPE_PROFILE } from '../../../data/units/appearance/bodyTypes';
import { Role, Team, type BodyTypeId, type MapConfig } from '../../../types';
import { Agent } from '../../core/Agent';
import { createCanvas, releaseCanvas } from '../../graphics/CanvasUtils';
import { HUDSystem } from '../../presentation/hud';
import { UnitFrameStore } from '../../renderers/frame/UnitFrame';
import { GaugePainter } from '../../renderers/hud/GaugePainter';
import { HUDRenderer } from '../../renderers/HUDRenderer';
import { SpriteManager } from '../../sprites';
import { vfxPartStore } from '../../renderers/vfxparts/VFXPartStore';

const SIZE_PX = 256;
const TEXT_PX = 20;
const HALF = 0.5;

/** @param upload 把畫布送上顯示卡（瀏覽器這時才真的畫它） */
export function warmupCanvas2D(mapConfig: MapConfig, upload: (canvas: HTMLCanvasElement) => void): void {
    for (const spec of Object.values(PART_SAMPLES)) upload(vfxPartStore.get(spec).frames[0]);
    // 全部職業的棋座與核心：順便就是開戰要用的那一批
    for (const team of [Team.BLUE, Team.RED]) for (const role of Object.values(Role)) for (const body of Object.keys(BODY_TYPE_PROFILE) as BodyTypeId[]) {
        const { base, core } = SpriteManager.getUnitImages(role, team, body, mapConfig.layout);
        upload(base);
        upload(core.body);
        upload(core.glow);
    }

    const agent = new Agent('warmup', Team.BLUE, 0, 0, mapConfig);
    const frames = new UnitFrameStore();
    frames.build([agent], () => 0, mapConfig, 0, 'IDLE');
    const hud = new HUDSystem();
    const text = (type: 'CC' | 'SHOUT', isUlt = false, owner = ''): void => hud.addFloatingText(0, 0, `${TEXT_PX}`, HUD_COLORS.MP.top, TEXT_PX, type, isUlt, owner);
    text('CC');
    text('SHOUT', true, 'ult');
    text('SHOUT', false, 'done');
    hud.completeCastText('done');
    for (const t of hud.damageNumbers) t.time = t.totalDuration * HALF;

    const { canvas, ctx } = createCanvas(SIZE_PX, SIZE_PX);
    // 對齊像素的和縮放後落在像素之間的，瀏覽器走兩種畫法（邊緣要不要反鋸齒）
    for (const zoom of [1, 1 + HALF * HALF * HALF]) {
        ctx.setTransform(zoom, 0, 0, zoom, SIZE_PX * HALF - agent.px * zoom, SIZE_PX * HALF - agent.py * zoom);
        new HUDRenderer().draw(ctx, hud, frames, agent, 0);
        GaugePainter.drawCircularGauge(ctx, agent.px, agent.py, HALF, '', HUD_COLORS.MP.top);
    }
    upload(canvas);
    releaseCanvas(canvas);
}
