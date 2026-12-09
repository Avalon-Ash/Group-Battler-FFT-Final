// ╔══════════════════════════════════════════════════════════╗
// ║ AlignedIslets — 2.5D 對齊 3D 時的島外小浮島（階段 4）     ║
// ║ 職責：位置照 3D 的島緣佈景（setDressPlan 的 ISLET 與       ║
// ║   LANDMARK 錨點，同一張圖同一組位置）；每座小島＝一塊縮小  ║
// ║   的地塊（TerrainRenderer.bakeBlock，帶島底尖角）＋一棵    ║
// ║   2.5D 樹（障礙物圖集影格），外觀讀對齊後的主題色。         ║
// ║ 上游：RenderPipeline.drawWorld 在 render list 之前經       ║
// ║   TerrainAlign.drawAlignedIslets 呼叫（旗標開才動態載入本  ║
// ║   檔），畫在世界畫布（跟相機、進 2.5D 打光）。             ║
// ║ [ARCH] 要不要畫只問 TerrainAlign.setDressAlignedOf；本檔   ║
// ║   不讀網址。setDressPlan 動態載入（它讀 constants/render3d，║
// ║   靜態 import 會把 3D 常數拉進 2.5D 入口）。              ║
// ║ [ARCH] 不進 RenderList、不占排序鍵：一律畫在島的後面       ║
// ║   （RenderSpec §15「島緣佈景」的 2.5D 註記）。位置只在     ║
// ║   map.generation 換時重算，縮圈不動。                      ║
// ╚══════════════════════════════════════════════════════════╝
import { HEX_SIZE, ISO_SCALE_Y, RENDER_CACHE, TERRAIN_SKIN } from '../../../constants';
import { ALIGNED_ISLETS } from '../../../data/terrain/alignedIslets';
import type { GameEngine } from '../../game';
import { floatXorHash2 } from '../../math/hash';
import { createCanvas } from '../../graphics/CanvasUtils';
import { getRenderDpr } from '../RenderQuality';
import { TerrainRenderer } from './TerrainRenderer';
import type { TerrainSpriteEntry } from './TerrainBlockCache';
import { obstacleSpriteStore } from './ObstacleSpriteStore';
import { setDressAlignedOf, terrainThemeOf } from './TerrainAlign';

type PlanModule = typeof import('../../render3d/scene/setdress/setDressPlan');

interface Islet {
    /** 頂面中心（2.5D 世界座標，已投影、已扣高度） */
    x: number;
    y: number;
    scale: number;
    variant: number;
    trees: number;
}

const I = ALIGNED_ISLETS;

class AlignedIsletsLayer {
    private mod: PlanModule | null = null;
    private loading = false;
    private generation = -1;
    private type = '';
    private islets: Islet[] = [];
    /** 每個 variant 一張烘好的地塊（主題色在載入時就定了，換地形才清） */
    private blocks = new Map<number, TerrainSpriteEntry>();

    draw(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
        const type = engine.currentScene.textureType;
        if (!setDressAlignedOf(type)) return;
        if (!this.mod) {
            if (!this.loading) {
                this.loading = true;
                void import('../../render3d/scene/setdress/setDressPlan').then((m) => { this.mod = m; });
            }
            return;
        }
        if (engine.map.generation !== this.generation || type !== this.type) this.rebuild(engine, this.mod);
        for (const islet of this.islets) this.drawIslet(ctx, islet, type, engine);
    }

    private rebuild(engine: GameEngine, mod: PlanModule): void {
        const type = engine.currentScene.textureType;
        if (type !== this.type) this.blocks.clear();
        this.generation = engine.map.generation;
        this.type = type;
        this.islets = [];
        const site = mod.captureSetDressSite(engine.map, engine.mapConfig);
        if (!site) return;
        const plan = mod.planSetDress(type, site);
        plan.anchors.forEach((a, i) => {
            const h = (k: number) => floatXorHash2(Math.round(a.x), Math.round(a.y), I.SEED + k);
            const landmark = a.role === 'LANDMARK';
            const scale = landmark ? I.LANDMARK_SCALE : I.SCALE[0] + h(0) * (I.SCALE[1] - I.SCALE[0]);
            this.islets.push({
                x: a.x,
                y: a.y * ISO_Y - a.heightPx,
                scale,
                variant: i % TERRAIN_SKIN.foundation.tipScales.length,
                trees: landmark ? I.LANDMARK_TREES : (h(1) < I.TREE_CHANCE ? 1 : 0),
            });
        });
    }

    /** 一座小島的圖：地塊（不延伸島底）＋底下往下收尖的岩錐（3D 的小浮島是倒錐形岩塊） */
    private blockOf(variant: number, type: string, engine: GameEngine): TerrainSpriteEntry {
        let b = this.blocks.get(variant);
        if (b) return b;
        const scale = getRenderDpr() * I.BAKE_SCALE;
        const theme = terrainThemeOf(type);
        const block = TerrainRenderer.bakeBlock(createCanvas, HEX_SIZE, 0, theme, type, engine.mapConfig.layout, variant, 0, scale, 0, 0);
        const tips = TERRAIN_SKIN.foundation.tipScales;
        const depth = HEX_SIZE * (I.SPIKE_DEPTH[0] + (I.SPIKE_DEPTH[1] - I.SPIKE_DEPTH[0]) * tips[variant % tips.length]);
        const lean = HEX_SIZE * I.SPIKE_LEAN * (variant % 2 === 0 ? 1 : -1);
        const w = block.width;
        const h = block.height + depth;
        const { canvas, ctx } = createCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
        ctx.scale(scale, scale);
        // 岩錐：從地塊側面底端（最寬處＝外接半徑）收到一點；亮側在左（同地塊的 sideLight 面）
        const topY = block.height - RENDER_CACHE.SPRITE_PADDING;
        const half = HEX_SIZE * I.SPIKE_WIDTH;
        const cx = block.anchorX;
        const grad = ctx.createLinearGradient(0, topY, 0, topY + depth);
        grad.addColorStop(0, theme.sideLight);
        grad.addColorStop(1, TERRAIN_SKIN.sideShadeFloor);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx - half, topY);
        ctx.lineTo(cx + half, topY);
        ctx.lineTo(cx + lean, topY + depth);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = theme.sideDark;
        ctx.globalAlpha = I.SPIKE_SHADE;
        ctx.beginPath();
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx + half, topY);
        ctx.lineTo(cx + lean, topY + depth);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.drawImage(block.canvas, 0, 0, block.width, block.height);
        b = { canvas, anchorX: block.anchorX, anchorY: block.anchorY, width: w, height: h };
        this.blocks.set(variant, b);
        return b;
    }

    private drawIslet(ctx: CanvasRenderingContext2D, islet: Islet, type: string, engine: GameEngine): void {
        const b = this.blockOf(islet.variant, type, engine);
        const s = islet.scale;
        ctx.drawImage(b.canvas, islet.x - b.anchorX * s, islet.y - b.anchorY * s, b.width * s, b.height * s);
        for (let k = 0; k < islet.trees; k++) {
            const f = obstacleSpriteStore.getFrame(I.TREE_TYPE, islet.variant + k);
            if (!f) return;
            const kk = f.k * I.TREE_SCALE;
            const dx = (k - (islet.trees - 1) / 2) * HEX_SIZE * s * I.TREE_SPREAD;
            ctx.drawImage(f.image, f.sx, f.sy, f.sw, f.sh, islet.x + dx - f.ax * kk, islet.y - f.ay * kk, f.sw * kk, f.sh * kk);
        }
    }
}

const ISO_Y = ISO_SCALE_Y;

export const alignedIslets = new AlignedIsletsLayer();
