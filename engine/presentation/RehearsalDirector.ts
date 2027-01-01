// ╔══════════════════════════════════════════════════════════╗
// ║  RehearsalDirector — 技能試演的鏡頭運鏡與收尾判定（表現層）║
// ║  職責：把主角、木樁與技能範圍放進面板沒蓋住的區域；奧義先  ║
// ║        特寫再拉開、命中推近（減少動態時固定在全景）；      ║
// ║        確認爆發特效收乾淨才通知回舞台。                    ║
// ║  上游：hooks/usePlayRehearsal.ts。                         ║
// ║  [ARCH] 屬表現層，延後載入不進進入點；只讀模擬與 VFX，     ║
// ║  透過 UI_COMMAND（CAMERA_SNAP）寫鏡頭。                    ║
// ╚══════════════════════════════════════════════════════════╝

import type { Agent, GameEngine } from '../game';
import { HEX_SIZE, ISO_SCALE_Y } from '../../constants';
import { HexUtils } from '../utils';
import { VisualMath } from '../math/VisualMath';
import { castMotion } from '../core/SkillQueries';
import { effectiveViewport } from './ViewInsets';
import { boxOf, fitBox, type Box } from './cameraFraming';
import type { RehearsalCast } from '../systems/match/PlayRehearsal';

const HEX_STEP = HEX_SIZE * Math.sqrt(3);

const REHEARSAL_CAM = {
    UNIT_MARGIN_X: 58,
    /** 單位頭頂還有血條、狀態圖示、玩家箭頭與喊招字，上方留白比下方多 */
    UNIT_HEADROOM_PX: 96,
    UNIT_FOOTROOM_PX: 60,
    AOE_MARGIN_PX: 20,
    /** 大範圍技取景的半徑上限（格），避免全圖 10 格奧義把畫面拉得太遠看不清角色 */
    MAX_FRAMED_AOE_HEX: 4.2,
    LARGE_AOE_THRESHOLD: 3,
    MIN_ZOOM: 0.45,
    /** 全景再大就沒有特寫的落差；特寫再大模型的貼圖會糊 */
    MAX_ACTION_ZOOM: 1.35,
    MAX_CLOSE_ZOOM: 2.1,
    CLOSE_MARGIN_X: 80,
    CLOSE_HEADROOM_PX: 92,
    CLOSE_FOOTROOM_PX: 66,
    /** 奧義詠唱到這個比例才拉開：前半看人，後半看範圍 */
    CLOSE_UNTIL_CAST_RATIO: 0.5,
    /** 開場比該停的倍率寬一點，邊演邊推進去 */
    OPENING_ZOOM: 0.86,
    /** 命中後框住主角與目標，最多比全景推近這麼多倍 */
    IMPACT_PUSH_MAX: 1.3,
    /** 大範圍的爆發先看完整圈，隔一下再推進去看誰中了 */
    LARGE_AOE_PUSH_MAX: 1.8,
    LARGE_AOE_WAIT_S: 0.3,
    IMPACT_MARGIN_X: 44,
    /** 鏡頭追到目標大約要的秒數 */
    CLOSE_SMOOTH_S: 0.55,
    ACTION_SMOOTH_S: 0.26,
    IMPACT_SMOOTH_S: 0.2,
    LARGE_AOE_SMOOTH_S: 0.5,
    MAX_FRAME_S: 0.05,
} as const;

export interface RehearsalCameraShot {
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
}

function bodyPoint(engine: GameEngine, a: Agent): { x: number; y: number } {
    return {
        x: a.px + a.physics.x,
        y: VisualMath.getVisualBodyCenterY(a.py + a.physics.y, a.physics.z)
            - VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig),
    };
}

function aoeBounds(engine: GameEngine, cast: RehearsalCast): { x: number; y: number }[] {
    const radius = cast.skill.aoeRadius ?? 0;
    if (cast.skill.type !== 'AOE' || radius <= 0) return [];
    const framedRadius = Math.min(radius, REHEARSAL_CAM.MAX_FRAMED_AOE_HEX);
    const centerHex = cast.skill.range === 0
        ? (engine.agents.find((a) => a.id === cast.heroId) ?? cast.focusHex)
        : cast.focusHex;
    const at = HexUtils.toPx(centerHex.q, centerHex.r, engine.mapConfig);
    const y = at.y - engine.getTerrainHeight(centerHex.q, centerHex.r);
    const reach = framedRadius * HEX_STEP;
    return [
        { x: at.x - reach, y: y - reach * ISO_SCALE_Y },
        { x: at.x + reach, y: y + reach * ISO_SCALE_Y },
    ];
}

function growBox(box: Box, p: { x: number; y: number }, side: number, up: number, down: number): void {
    box.minX = Math.min(box.minX, p.x - side);
    box.maxX = Math.max(box.maxX, p.x + side);
    box.minY = Math.min(box.minY, p.y - up);
    box.maxY = Math.max(box.maxY, p.y + down);
}

const emptyBox = (): Box => ({ minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });

function growByUnits(engine: GameEngine, box: Box): void {
    for (const a of engine.agents) {
        if (a.hp <= 0 || a.banished || a.outOfBounds) continue;
        growBox(box, bodyPoint(engine, a), REHEARSAL_CAM.UNIT_MARGIN_X, REHEARSAL_CAM.UNIT_HEADROOM_PX, REHEARSAL_CAM.UNIT_FOOTROOM_PX);
    }
}

/** 這一招會把目標推開幾格；不推是 0 */
function knockTiles(cast: RehearsalCast): number {
    const knock = cast.skill.onHit?.find((a) => a.action === 'STATUS' && a.status === 'KNOCKBACK');
    return knock?.action === 'STATUS' ? knock.force ?? 0 : 0;
}

/** 起手時就把範圍、推飛與後撤的落點算進去，演到一半不用再為它們退開 */
function openingBox(engine: GameEngine, cast: RehearsalCast, hero: Agent): Box {
    const box = emptyBox();
    growByUnits(engine, box);
    const aoe = boxOf(aoeBounds(engine, cast), REHEARSAL_CAM.AOE_MARGIN_PX);
    if (aoe) {
        growBox(box, { x: aoe.minX, y: aoe.minY }, 0, 0, 0);
        growBox(box, { x: aoe.maxX, y: aoe.maxY }, 0, 0, 0);
    }
    const tiles = knockTiles(cast);
    for (const a of tiles > 0 ? engine.agents.filter((u) => cast.targetIds.includes(u.id)) : []) {
        const far = tiles / Math.max(1, HexUtils.dist(hero, a));
        const from = bodyPoint(engine, hero);
        const at = bodyPoint(engine, a);
        growBox(box, { x: at.x + (at.x - from.x) * far, y: at.y + (at.y - from.y) * far },
            REHEARSAL_CAM.UNIT_MARGIN_X, REHEARSAL_CAM.UNIT_HEADROOM_PX, REHEARSAL_CAM.UNIT_FOOTROOM_PX);
    }
    const retreat = castMotion(cast.skill) === 'BACK' ? cast.skill.onCast?.find((a) => a.action === 'RETREAT') : undefined;
    if (retreat?.action === 'RETREAT') {
        const land = HexUtils.toPx(hero.q - retreat.tiles, hero.r, engine.mapConfig);
        box.minX = Math.min(box.minX, land.x - REHEARSAL_CAM.UNIT_MARGIN_X);
    }
    return box;
}

interface Spring { value: number; speed: number }

/** 臨界阻尼彈簧：起步和煞車都有緩衝、不衝過頭，和畫面更新率無關 */
function springTo(s: Spring, target: number, smoothS: number, dt: number): void {
    const omega = 2 / smoothS;
    const decay = Math.exp(-omega * dt);
    const offset = s.value - target;
    const push = (s.speed + omega * offset) * dt;
    s.speed = (s.speed - omega * push) * decay;
    s.value = target + (offset + push) * decay;
}

export interface RehearsalCamera {
    /** 每個畫面呼叫一次；回傳這一格鏡頭該在哪 */
    update(dt: number): RehearsalCameraShot;
}

/**
 * 一招一支鏡頭：奧義先特寫主角，詠唱過半拉開看整個範圍，命中推向目標；其他招詠唱短，從全景邊推邊演、命中再推。
 * 減少動態時固定在全景。
 */
export function createRehearsalCamera(engine: GameEngine, cast: RehearsalCast, reducedMotion: boolean): RehearsalCamera | null {
    const hero = engine.agents.find((a) => a.id === cast.heroId);
    if (!hero) return null;
    const box = openingBox(engine, cast, hero);
    const closeBox = emptyBox();
    growBox(closeBox, bodyPoint(engine, hero), REHEARSAL_CAM.CLOSE_MARGIN_X, REHEARSAL_CAM.CLOSE_HEADROOM_PX, REHEARSAL_CAM.CLOSE_FOOTROOM_PX);
    const largeAoe = cast.skill.type === 'AOE' && (cast.skill.aoeRadius ?? 0) >= REHEARSAL_CAM.LARGE_AOE_THRESHOLD;
    /** 推人的招看的是飛出去多遠，命中後不推近 */
    const pushesAway = knockTiles(cast) > 0;
    const closeUntil = cast.skill.tag === 'ULT' && !reducedMotion
        ? cast.startTime + cast.skill.cast * REHEARSAL_CAM.CLOSE_UNTIL_CAST_RATIO
        : -Infinity;
    const fit = (b: Box, max: number) => {
        const vp = effectiveViewport(engine.screenW, engine.screenH, engine.director.viewInsets);
        const f = fitBox(b, vp.w, vp.h);
        return { x: f.x, y: f.y, zoom: Math.max(REHEARSAL_CAM.MIN_ZOOM, Math.min(max, f.zoom)) };
    };
    const aim = (): { shot: RehearsalCameraShot; smoothS: number } => {
        if (engine.battleTime < closeUntil) return { shot: fit(closeBox, REHEARSAL_CAM.MAX_CLOSE_ZOOM), smoothS: REHEARSAL_CAM.CLOSE_SMOOTH_S };
        growByUnits(engine, box);
        const shot = fit(box, REHEARSAL_CAM.MAX_ACTION_ZOOM);
        const pushAt = cast.impactTime + (largeAoe ? REHEARSAL_CAM.LARGE_AOE_WAIT_S : 0);
        if (reducedMotion || pushesAway || engine.battleTime < pushAt) return { shot, smoothS: REHEARSAL_CAM.ACTION_SMOOTH_S };
        const hit = emptyBox();
        for (const a of engine.agents) {
            if (a.banished || !(a.id === cast.heroId || a.id === cast.primaryTargetId || (largeAoe && cast.targetIds.includes(a.id)))) continue;
            growBox(hit, bodyPoint(engine, a), REHEARSAL_CAM.IMPACT_MARGIN_X, REHEARSAL_CAM.UNIT_HEADROOM_PX, REHEARSAL_CAM.UNIT_FOOTROOM_PX);
        }
        if (hit.minX === Infinity) return { shot, smoothS: REHEARSAL_CAM.ACTION_SMOOTH_S };
        const tight = fit(hit, shot.zoom * (largeAoe ? REHEARSAL_CAM.LARGE_AOE_PUSH_MAX : REHEARSAL_CAM.IMPACT_PUSH_MAX));
        return { shot: tight, smoothS: largeAoe ? REHEARSAL_CAM.LARGE_AOE_SMOOTH_S : REHEARSAL_CAM.IMPACT_SMOOTH_S };
    };

    const opening = aim().shot;
    const x: Spring = { value: opening.x, speed: 0 };
    const y: Spring = { value: opening.y, speed: 0 };
    // 倍率取對數再追：推近和拉遠看起來一樣快
    const zoom: Spring = { value: Math.log(opening.zoom * (reducedMotion ? 1 : REHEARSAL_CAM.OPENING_ZOOM)), speed: 0 };
    return {
        update(dt) {
            const { shot, smoothS } = aim();
            const step = Math.min(dt, REHEARSAL_CAM.MAX_FRAME_S);
            springTo(x, shot.x, smoothS, step);
            springTo(y, shot.y, smoothS, step);
            springTo(zoom, Math.log(shot.zoom), smoothS, step);
            const vp = effectiveViewport(engine.screenW, engine.screenH, engine.director.viewInsets);
            const z = Math.exp(zoom.value);
            return { x: x.value - vp.shiftX / z, y: y.value - vp.shiftY / z, zoom: z };
        },
    };
}

/** 試演鏡頭送進引擎（一律經 UI_COMMAND）。 */
export function applyRehearsalCamera(engine: GameEngine, shot: RehearsalCameraShot): void {
    engine.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: shot.x, y: shot.y, zoom: shot.zoom });
}

/** 這一招是否已經從頭演完且爆發特效收乾淨（天候、常駐狀態與危害底圖不算阻塞）。 */
export function isRehearsalCastFinished(engine: GameEngine, cast: RehearsalCast): boolean {
    if (engine.battleTime >= cast.maxDoneTime) return true;
    const hero = engine.agents.find((a) => a.id === cast.heroId);
    if (hero && (hero.order !== null || hero.castingSkillIdx !== -1)) return false;
    if (engine.projectiles.length > 0) return false;
    if (engine.battleTime < cast.minDoneTime) return false;

    const particles = engine.renderer?.vfx.state.particles;
    if (!particles) return true;
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.active && p.weather === undefined && p.ownerId === undefined && p.lockReason !== 'HAZARD_FIELD') {
            return false;
        }
    }
    return true;
}
