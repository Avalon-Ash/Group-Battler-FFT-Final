// ╔══════════════════════════════════════════════════════════╗
// ║  DirectorSystem — 自動運鏡（ADR 0086）                     ║
// ║  職責：決定鏡頭現在看什麼，每 tick 發一次 CAMERA_MOVE。    ║
// ║  兩種鏡頭：有玩家操控的單位就跟著它（followPlayer）；      ║
// ║  沒有就站定看全場（SpectatorRig），奧義才推近。            ║
// ║  使用者參數（CAMERA_USER）的值存在 user，唯一寫入口是      ║
// ║  UICommandSystem 的 SET_CAMERA_USER → applyCameraUser。    ║
// ║  觀看陣營 getWatchSide：擊殺播報與連殺字只給這個陣營      ║
// ║  [ARCH] 奧義直傷重音在當次視覺事件送完就消耗震動，         ║
// ║  不重跑導播決策。其他衝擊仍隨 update 消耗。               ║
// ║  [ARCH] targetId 只在 update 改，擊殺不換主角。            ║
// ║  [ARCH] 契約 R3：取景依 effectiveViewport（扣掉被 UI 蓋住  ║
// ║  的四邊），看的東西落在有效區域中央。                      ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEngine, Agent } from "../game";
import { HexUtils } from "../utils";
import type { CameraSafeFrame, EventMap } from "../../types";
import { CAMERA_FALL_DEPTH, CAMERA_PLAYER, CAMERA_SHAKE, CAMERA_SPECTATE, HEX_SIZE, ISO_SCALE_Y, type CameraUserValues } from "../../constants";
import { readCameraUser } from "../settings/cameraUser";
import { castAim } from "../systems/combat/SkillStateMachine";
import { VisualMath } from "../math/VisualMath";
import { boxOf, landBox, landFrame, type Box, type ShotFrame } from "./cameraFraming";
import { CameraWindow } from "./CameraWindow";
import { ShakeDirector } from "./ShakeDirector";
import { SpectatorRig, type RigView } from "./SpectatorRig";
import { effectiveViewport, type EffectiveViewport, type ViewInsets } from "./ViewInsets";
import type { ScreenRect } from "../math/insets";

/** 相鄰兩格中心的距離（未投影 px） */
const HEX_STEP = HEX_SIZE * Math.sqrt(3);

export class DirectorSystem {
    /** 使用者參數的現值（CAMERA_USER）；只經 SET_CAMERA_USER 改 */
    public readonly user: CameraUserValues = readCameraUser();
    /** [契約 R3] 畫面四邊被 UI 蓋住的寬度（CSS px）。唯一寫入者 UICommandSystem（SET_VIEW_INSETS） */
    public viewInsets: ViewInsets = { top: 0, right: 0, bottom: 0, left: 0 };
    /** 地圖工具列在畫面上的位置；沒有工具列是 null。只給畫布上緣的警告讓位（HUDRenderer），不參與取景。唯一寫入者 UICommandSystem（SET_TOP_BAR） */
    public topBar: ScreenRect | null = null;
    public shakeDirector = new ShakeDirector();

    private rig = new SpectatorRig();
    private window = new CameraWindow();
    /** 正在跟的玩家單位；null＝觀戰 */
    private followedId: string | null = null;
    private last: ShotFrame | null = null;
    private land: { key: number; box: Box | null } = { key: NaN, box: null };

    /** 自動運鏡關閉時的觀看陣營：玩家點選的單位（UICommand SET_WATCH_AGENT） */
    private pickedSide: number | null = null;
    /** 玩家點選的單位（同一個指令）：場上有多個玩家操控的單位時，鏡頭優先跟它 */
    private pickedId: string | null = null;
    /** 上次發出的 WATCH_SIDE；undefined＝還沒發過 */
    private publishedWatchSide: number | null | undefined = undefined;

    /** 正推近看一招奧義（這時不保證看得到所有人） */
    public get rigShowsUlt(): boolean { return this.rig.ultId !== null; }

    public reset(engine: GameEngine) {
        engine.state.director.targetId = null;
        this.rig.reset();
        this.window.reset();
        this.followedId = null;
        this.last = null;
        this.land.key = NaN;
        this.shakeDirector.reset();
        this.publishedWatchSide = undefined;
        // user 是使用者的設定，重開局不動
    }

    public bind(engine: GameEngine) {
        engine.bus.on('CAMERA_IMPACT', (data) => {
            this.shakeDirector.report(data, this.followedId ?? this.rig.ultId);
        });
    }

    public setPicked(agentId: string | null, side: number | null): void {
        this.pickedId = agentId;
        this.pickedSide = side;
    }

    /**
     * 觀看陣營：自動運鏡開著看主角的陣營，關著看玩家點選的單位；都沒有回 null（不播）。
     * 擊殺不換主角，所以同一個 tick 稍後讀到的仍是擊殺發生前的主角。
     */
    public getWatchSide(engine: GameEngine): number | null {
        if (!this.user.auto) return this.pickedSide;
        const id = engine.state.director.targetId;
        const target = id ? engine.agents.find(a => a.id === id) : undefined;
        return target ? target.side : null;
    }

    /** 觀看陣營改變才發 WATCH_SIDE（AudioSystem 只能經 bus 取得） */
    private publishWatchSide(engine: GameEngine): void {
        const side = this.getWatchSide(engine);
        if (side === this.publishedWatchSide) return;
        this.publishedWatchSide = side;
        engine.bus.emit('WATCH_SIDE', { side });
    }

    public flushShake(engine: GameEngine) {
        const shake = this.shakeDirector.consume(this.user.shake);
        if (shake >= CAMERA_SHAKE.MIN_OUTPUT) {
            engine.bus.emit('CAMERA_SHAKE', { intensity: shake });
        }
    }

    public update(engine: GameEngine, dt: number) {
        this.flushShake(engine);
        if (this.user.auto) {
            const vp = effectiveViewport(engine.screenW, engine.screenH, this.viewInsets);
            const player = this.playerAnchor(engine);
            const move = player ? this.followPlayer(engine, player, vp) : this.spectate(engine, vp, dt);
            this.last = { x: move.x + vp.shiftX / move.zoom, y: move.y + vp.shiftY / move.zoom, zoom: move.zoom };
            engine.bus.emit('CAMERA_MOVE', move);
        }
        this.publishWatchSide(engine);
    }

    /** 活著、在場上、沒有正在墜落（避免鏡頭被帶走） */
    private isOnField(engine: GameEngine, a: Agent): boolean {
        return a.hp > 0 && !a.outOfBounds && a.physics.z >= -CAMERA_FALL_DEPTH && engine.isValid(a.q, a.r);
    }

    /** 能上鏡：在場上，而且沒被放逐（看不到） */
    private isEligible(engine: GameEngine, a: Agent): boolean {
        return !a.banished && this.isOnField(engine, a);
    }

    /** 身體中心在畫面上的世界位置：要扣腳下的地形高度（RenderSpec：getUnitGroundHeight），不扣的話站高地會偏到畫面上緣 */
    private bodyPoint(engine: GameEngine, a: Agent): { x: number; y: number } {
        return {
            x: a.px + a.physics.x,
            y: VisualMath.getVisualBodyCenterY(a.py + a.physics.y, a.physics.z)
                - VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig),
        };
    }

    // ── 跟著玩家的單位（契約 G3）────────────────────────────────

    /** 鏡頭要跟的玩家單位：玩家操控、在場上（被放逐也算，鏡頭留在原地等它回來）；有好幾個時優先點選中的那一個 */
    private playerAnchor(engine: GameEngine): Agent | undefined {
        let first: Agent | undefined;
        for (const a of engine.agents) {
            if (a.controller !== 'PLAYER' || !this.isOnField(engine, a)) continue;
            if (a.id === this.pickedId) return a;
            first ??= a;
        }
        return first;
    }

    /** 主角在中央，四周固定留 VIEW_RADIUS_PX：不看它現在打誰，跟著目標拉遠拉近會一直晃（使用者 2026-12-25） */
    private followPlayer(engine: GameEngine, hero: Agent, vp: EffectiveViewport): EventMap['CAMERA_MOVE'] {
        const P = CAMERA_PLAYER;
        if (this.followedId !== hero.id) {
            this.followedId = hero.id;
            this.window.reset();
        }
        engine.state.director.targetId = hero.id;

        const isPlay = engine.matchFlow?.isPlay === true;
        const at = this.bodyPoint(engine, hero);
        const half = Math.min(vp.w, vp.h) / 2;
        const fit = half / ((P.VIEW_RADIUS_PX + CAMERA_SPECTATE.UNIT_MARGIN_PX) * P.FRAME_PADDING);
        const floor = isPlay && engine.screenW < engine.screenH ? P.PORTRAIT_MIN_ZOOM : P.MIN_ZOOM;
        const zoom = Math.max(floor, Math.min(P.MAX_ZOOM, half / P.MAX_RADIUS_PX, fit));

        const focus = { ...at };
        if (isPlay) {
            // 往島心讓：離島心越遠讓越多，主角仍留在畫面中央那一塊
            const { w, h } = engine.mapConfig;
            const center = HexUtils.toPx(Math.floor((w - 1) / 2), Math.floor((h - 1) / 2), engine.mapConfig);
            const maxX = (vp.w / 2) * P.CENTER.X / zoom, maxY = (vp.h / 2) * P.CENTER.Y / zoom;
            focus.x += Math.max(-maxX, Math.min(maxX, (center.x - at.x) * P.CENTER.PULL));
            focus.y += Math.max(-maxY, Math.min(maxY, (center.y - at.y) * P.CENTER.PULL));
        }
        const p = this.window.update(focus.x, focus.y, zoom, vp.w, vp.h);
        const frame = { x: p.x - vp.shiftX / zoom, y: p.y - vp.shiftY / zoom, zoom };
        if (!isPlay) return frame;
        // PLAY 的安全框：鏡頭保證它的身體中心不離開（手動拖鏡頭與縮放也擋）；手動模式的玩家操控不鎖鏡頭
        const safe: CameraSafeFrame = {
            x: at.x,
            y: at.y,
            halfW: (vp.w / 2) * P.SAFE_FRAME.X,
            halfH: (vp.h / 2) * P.SAFE_FRAME.Y,
            shiftX: vp.shiftX,
            shiftY: vp.shiftY,
        };
        return { ...frame, safe };
    }

    // ── 觀戰 ────────────────────────────────────────────────────

    private spectate(engine: GameEngine, vp: EffectiveViewport, dt: number): EventMap['CAMERA_MOVE'] {
        if (this.followedId !== null) {
            // 玩家的單位倒下、改成觀戰：從現在的位置退回全景
            this.followedId = null;
            this.rig.reset(this.last);
        }
        const alive = engine.agents.filter(a => this.isEligible(engine, a));
        const view: RigView = { w: vp.w, h: vp.h, closeness: this.user.closeness };
        if (this.rig.readyForUlt) this.offerUlt(engine, alive, view);
        this.keepSubject(engine, alive);

        if (this.land.key !== engine.mapVersion) this.land = { key: engine.mapVersion, box: landBox(engine) };
        const units = boxOf(alive.map(a => this.bodyPoint(engine, a)), CAMERA_SPECTATE.UNIT_MARGIN_PX);
        const box = this.land.box ?? units ?? { minX: -HEX_SIZE, maxX: HEX_SIZE, minY: -HEX_SIZE, maxY: HEX_SIZE };
        const f = this.rig.update(dt, landFrame(box, engine.mapConfig.layout, vp.w, vp.h), units, view, engine.map.generation);
        return { x: f.x - vp.shiftX / f.zoom, y: f.y - vp.shiftY / f.zoom, zoom: f.zoom };
    }

    /** 正在詠唱的奧義裡，打到最多人的那一招推近看 */
    private offerUlt(engine: GameEngine, alive: readonly Agent[], view: RigView): void {
        const S = CAMERA_SPECTATE;
        let best: { caster: Agent; center: { q: number; r: number }; radius: number; hits: number } | null = null;
        for (const caster of alive) {
            const skill = caster.castingSkillIdx !== -1 ? caster.skills[caster.castingSkillIdx] : undefined;
            if (skill?.tag !== 'ULT') continue;
            const center = caster.targetHex ?? castAim(caster) ?? caster;
            const radius = skill.aoeRadius ?? 0;
            const hits = alive.reduce((n, a) => n + (a !== caster && HexUtils.dist(a, center) <= radius ? 1 : 0), 0);
            if (hits < S.ULT_MIN_HITS && alive.length > S.ULT_FEW_ALIVE) continue;
            if (!best || hits > best.hits) best = { caster, center, radius, hits };
        }
        if (!best) return;
        const { caster, center, radius } = best;
        const at = HexUtils.toPx(center.q, center.r, engine.mapConfig);
        const y = at.y - engine.getTerrainHeight(center.q, center.r);
        const reach = radius * HEX_STEP;
        const box = boxOf([
            this.bodyPoint(engine, caster),
            { x: at.x - reach, y: y - reach * ISO_SCALE_Y },
            { x: at.x + reach, y: y + reach * ISO_SCALE_Y },
        ], S.UNIT_MARGIN_PX);
        if (box && this.rig.pushIn(caster.id, box, caster.castTimer, view)) engine.state.director.targetId = caster.id;
    }

    /** 主角（擊殺播報看哪一隊）：推近過的施法者留著，倒下才換成它正在打的人 */
    private keepSubject(engine: GameEngine, alive: readonly Agent[]): void {
        const ds = engine.state.director;
        const current = ds.targetId ? engine.agents.find(a => a.id === ds.targetId) : undefined;
        if (current && alive.includes(current)) return;
        const opponent = current?.target && alive.includes(current.target) ? current.target : undefined;
        ds.targetId = (opponent ?? alive[0])?.id ?? null;
    }
}
