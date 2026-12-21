/**
 * SpriteUnitRenderer — 2.5D 預渲染精靈單位繪製器
 * -----------------------------------------------------------------------------
 * 說明：
 *  - 簽章為 draw(ctx, agent, t, isSilhouette)。
 *  - 依 ECS 精神，純粹消費 Agent 資料與外觀 SSOT 設定。
 *  - 繪製位置以腳底為錨點 (0, 0)，加上 frame.ox / frame.oy 乘以全域縮放。
 *  - 依縮放選用預烘焙層級（UNIT_SPRITE.mipLevels，目前只有 0.5），零執行期離屏分配。
 *  - 受擊閃白直接 blit 預烘焙之白色剪影，被遮擋輪廓以 low alpha 剪影 blit。
 *  - 嚴格遵守零 magic number、零體型字面值、無 shadowBlur。
 *  - [ARCH] 重用選格／矩形；POISON 只取固定材質頁，缺頁畫原圖。
 *  - [ARCH] 剪影的貼圖經 SpriteCapture.blit：打光幾何遮罩（GL）查同一塊切片與變換，不另算。
 */

import { ultFeelStore } from '../../../presentation/vfx/UltFeelStore';
import { Agent } from '../../../core/Agent';
import { UNIT_SPRITE, UNIT_SCALE } from '../../../../constants';
import { spriteAtlasStore, selectMipLevel, UnitFrameDef } from '../SpriteAtlasStore';
import { resolveBodyType, BODY_TYPE_PROFILE } from '../../../../data/units/appearance/bodyTypes';
import { lookupSpriteAppearance } from '../../../../data/units/appearance/sprite';
import { selectSpriteFrame, type SpriteFrameSelection } from '../../../../data/units/appearance/selectSpriteFrame';
import { variantKey } from '../../../../data/units/factionTint';
import { poisonMaterialStore } from '../../status/PoisonMaterialStore';
import { isStatusVisible } from '../../status/StatusActivity';
import { UnitOutlinePass } from '../UnitOutlinePass';
import { SpriteCapture } from '../../SpriteCapture';

/** 受擊抖動頻率（弧度／秒） */
const HIT_SHAKE_FREQ = 80;
/** 受擊閃白時間後備值（秒） */
const HIT_FLASH_FALLBACK_S = 0.15;

export interface SpriteDrawRect {
    dx: number;
    dy: number;
    dw: number;
    dh: number;
    screenScale: number;
    localScale: number;
}

/**
 * 計算精靈在螢幕（世界座標、未受 UNIT_SCALE 影響）之縮放比例
 */
export function computeSpriteScreenScale(
    refHeight: number = UNIT_SPRITE.referenceHeightPx,
    heightScale: number = 1.0,
    targetHeightCanvasUnits: number = UNIT_SPRITE.targetHeightCanvasUnits
): number {
    return (targetHeightCanvasUnits / refHeight) * heightScale;
}

/**
 * 計算精靈在已套用 ctx.scale(UNIT_SCALE, UNIT_SCALE) 的局部座標系中之補償縮放比例
 */
export function computeSpriteLocalScale(
    refHeight: number = UNIT_SPRITE.referenceHeightPx,
    heightScale: number = 1.0,
    targetHeightCanvasUnits: number = UNIT_SPRITE.targetHeightCanvasUnits
): number {
    return computeSpriteScreenScale(refHeight, heightScale, targetHeightCanvasUnits) / UNIT_SCALE;
}

/**
 * 計算精靈於局部座標系（原點為 VisualBodyCenterY）之繪製矩形，使腳底精確落在 surfaceY
 */
export function computeSpriteDrawRect(
    frame: Pick<UnitFrameDef, 'w' | 'h' | 'ox' | 'oy'>,
    refHeight: number = UNIT_SPRITE.referenceHeightPx,
    heightScale: number = 1.0,
    anchorYOffset: number = 0,
    targetHeightCanvasUnits: number = UNIT_SPRITE.targetHeightCanvasUnits,
    out?: SpriteDrawRect
): SpriteDrawRect {
    const screenScale = computeSpriteScreenScale(refHeight, heightScale, targetHeightCanvasUnits);
    const localScale = screenScale / UNIT_SCALE;
    const dx = frame.ox * localScale;
    const dy = (frame.oy + anchorYOffset) * localScale + UNIT_SPRITE.footOffsetLocal;
    const dw = frame.w * localScale;
    const dh = frame.h * localScale;
    const result = out ?? { dx, dy, dw, dh, screenScale, localScale };
    result.dx = dx; result.dy = dy; result.dw = dw; result.dh = dh;
    result.screenScale = screenScale; result.localScale = localScale;
    return result;
}

/** resolveFrame 的輸出（draw 與殘影共用；呼叫端自備或用模組內暫存，不跨呼叫保存） */
export interface ResolvedSpriteFrame {
    manifestKey: string;
    frame: UnitFrameDef | null;
    rect: SpriteDrawRect | null;
    mipLevel: number;
    flashStrength: number;
    animationFrames: readonly UnitFrameDef[] | null;
}

export function createResolvedSpriteFrame(): ResolvedSpriteFrame {
    return { manifestKey: '', frame: null, rect: null, mipLevel: 1, flashStrength: 1, animationFrames: null };
}

const scratchFrame = createResolvedSpriteFrame();
const scratchSelection: SpriteFrameSelection = { anim: 'idle', dir: 'SE', frameIndex: 0 };

export const SpriteUnitRenderer = {
    /**
     * 單位站姿「腳底到頭頂」的螢幕高度（世界座標、不受 UNIT_SCALE 影響）。
     * 供護盾等外框貼合實際角色高度（含體型縮放；飛行單位的升空位移由呼叫端的 body center Y 負責）。
     * 圖集未就緒或查無外觀時回傳 null，呼叫端應退回預設尺寸。
     */
    getHeadHeight(agent: Agent): number | null {
        if (!spriteAtlasStore.isReady()) return null;
        const bodyType = resolveBodyType(agent);
        const bodyProfile = BODY_TYPE_PROFILE[bodyType];
        const skinTeam = agent.look?.skinTeam ?? agent.team;
        const appearance = lookupSpriteAppearance(skinTeam, agent.role, bodyType);
        if (!appearance) return null;
        const unitDef = spriteAtlasStore.getUnitDef(variantKey(appearance.manifestKey, agent.look?.hue ?? null));
        if (!unitDef) return null;
        const manifest = spriteAtlasStore.getManifest();
        const refHeight = manifest?.referenceHeightPx ?? UNIT_SPRITE.referenceHeightPx;
        const screenScale = computeSpriteScreenScale(refHeight, bodyProfile?.heightScale ?? 1.0);
        return (unitDef.idleHeightPx - (bodyProfile?.anchorYOffset ?? 0)) * screenScale;
    },


    /**
     * 檢查指定單位是否可由精靈圖集繪製
     */
    canRender(agent: Agent): boolean {
        if (!spriteAtlasStore.isReady()) return false;
        const bodyType = resolveBodyType(agent);
        const skinTeam = agent.look?.skinTeam ?? agent.team;
        const appearance = lookupSpriteAppearance(skinTeam, agent.role, bodyType);
        if (!appearance) return false;
        return spriteAtlasStore.isReady(variantKey(appearance.manifestKey, agent.look?.hue ?? null));
    },

    /**
     * 解析單位本幀要畫的影格（影格選取、繪製矩形、Mip），寫進 out。draw 與殘影共用，
     * 殘影才會和本體畫同一張影格、同一個朝向。圖集未就緒或查無外觀時回傳 false。
     */
    resolveFrame(agent: Agent, t: number, out: ResolvedSpriteFrame): boolean {
        const bodyType = resolveBodyType(agent);
        const bodyProfile = BODY_TYPE_PROFILE[bodyType];
        const skinTeam = agent.look?.skinTeam ?? agent.team;
        const appearance = lookupSpriteAppearance(skinTeam, agent.role, bodyType);
        if (!appearance) return false;

        const manifestKey = variantKey(appearance.manifestKey, agent.look?.hue ?? null);
        const unitDef = spriteAtlasStore.getUnitDef(manifestKey);
        if (!unitDef) return false;

        const manifest = spriteAtlasStore.getManifest();
        const refHeight = manifest?.referenceHeightPx ?? UNIT_SPRITE.referenceHeightPx;
        const heightScale = bodyProfile?.heightScale ?? 1.0;
        const anchorYOffset = bodyProfile?.anchorYOffset ?? 0;

        // 影格選取
        const hasCastAnim = 'cast' in unitDef.anims;
        const selection = selectSpriteFrame(agent, t, hasCastAnim, undefined, scratchSelection);
        const frame = spriteAtlasStore.getFrame(
            manifestKey,
            selection.anim,
            selection.dir,
            selection.frameIndex
        );
        if (!frame) return false;

        // 目標繪製矩形（補償外層 UNIT_SCALE 並加上 footOffsetLocal 使腳底落在 surfaceY）
        const rect = computeSpriteDrawRect(frame, refHeight, heightScale, anchorYOffset,
            UNIT_SPRITE.targetHeightCanvasUnits, out.rect ?? undefined);
        out.manifestKey = manifestKey;
        out.frame = frame;
        out.animationFrames = unitDef.anims[selection.anim]?.frames[selection.dir] ?? null;
        out.rect = rect;
        // Mip 層級選取（以實際螢幕縮放 screenScale 為準）
        out.mipLevel = selectMipLevel(rect.screenScale);
        out.flashStrength = appearance.flashStrength || 1.0;
        return true;
    },

    /**
     * 核心繪製方法
     */
    draw(ctx: CanvasRenderingContext2D, agent: Agent, t: number, isSilhouette: boolean): void {
        const r = scratchFrame;
        if (!SpriteUnitRenderer.resolveFrame(agent, t, r) || !r.frame || !r.rect) return;
        const manifestKey = r.manifestKey;
        const frame = r.frame;
        const rect = r.rect;
        const mipLevel = r.mipLevel;
        let dx = rect.dx;
        const dy = rect.dy;
        const dw = rect.dw;
        const dh = rect.dh;

        // 來源圖集選取
        const atlasImage = isSilhouette
            ? spriteAtlasStore.getSilhouette(manifestKey, mipLevel)
            : spriteAtlasStore.getAtlas(manifestKey, mipLevel);
        if (!atlasImage) return;

        // 來源切片座標（轉換為該 Mip 解析度下之像素）
        const sx = frame.x * mipLevel;
        const sy = frame.y * mipLevel;
        const sw = frame.w * mipLevel;
        const sh = frame.h * mipLevel;

        // 受擊輕微抖動
        if (agent.view.hitFlashTimer > 0) {
            const hitShake = Math.sin(t * HIT_SHAKE_FREQ) * 2;
            dx += hitShake;
        }

        // 繪製本體
        // 剪影只畫形狀；透明度由呼叫端決定（遮擋剪影在 SilhouetteMask 設成半透明，打光遮罩要不透明）。
        // 經 SpriteCapture：打光的幾何遮罩用同一條路查「剪影貼哪一塊、貼在哪」，數字只在這裡
        if (isSilhouette) {
            SpriteCapture.blit(ctx, atlasImage, sx, sy, sw, sh, dx, dy, dw, dh);
            return;
        }

        if (!(isStatusVisible('POISON', agent) && r.animationFrames &&
            poisonMaterialStore.draw(ctx, manifestKey, r.animationFrames, frame, mipLevel, rect, dx))) {
            ctx.drawImage(atlasImage, sx, sy, sw, sh, dx, dy, dw, dh);
        }

        // 剪影切片：輪廓光（PLAY 主角；UnitOutlinePass 記下這一刻的切片與變換，世界層畫完再補）與受擊閃白共用
        const silhouetteAtlas = spriteAtlasStore.getSilhouette(manifestKey, mipLevel);
        if (!silhouetteAtlas) return;
        UnitOutlinePass.capture(ctx, agent, silhouetteAtlas, sx, sy, sw, sh, dx, dy, dw, dh, t);

        // 受擊閃白疊層（預烘焙剪影直接 blit）
        if (agent.view.hitFlashTimer > 0) {
            const flashAlpha = Math.min(1.0, agent.view.hitFlashTimer / (UNIT_SPRITE.hitFlashDuration || HIT_FLASH_FALLBACK_S));
            ctx.save();
            ctx.globalAlpha = flashAlpha * r.flashStrength * ultFeelStore.contact.flashGain(agent, t);
            ctx.drawImage(silhouetteAtlas, sx, sy, sw, sh, dx, dy, dw, dh);
            ctx.restore();
        }
    }
};
