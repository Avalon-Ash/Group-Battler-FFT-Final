// ╔══════════════════════════════════════════════════════════╗
// ║  SpectatorRig — 觀戰的鏡頭（ADR 0086）                     ║
// ║  職責：平常站定看全場；重要奧義推近一次再退回；人變少、    ║
// ║  有人跑出畫面時重新取景一次。                              ║
// ║  [ARCH] 目標在起步那一刻就定死，不追著人跑：一次移動只有   ║
// ║  一個理由、一段緩進緩出、走到就停。                        ║
// ║  [ARCH] 純狀態機：不讀引擎，成員與奧義由 DirectorSystem 給。║
// ╚══════════════════════════════════════════════════════════╝

import { CAMERA_SPECTATE as S } from '../../constants';
import { VisualMath } from '../math/VisualMath';
import { fitBox, type Box, type LandFrame, type ShotFrame } from './cameraFraming';

export interface RigView {
    w: number;
    h: number;
    /** 使用者參數 CAMERA_USER.closeness */
    closeness: number;
}

/** 每隻單位的身體都在這個畫面裡（units 的外框含 UNIT_MARGIN_PX 的邊，這裡扣掉） */
function shows(f: ShotFrame, units: Box, view: RigView): boolean {
    const halfW = view.w / 2 / f.zoom + S.UNIT_MARGIN_PX, halfH = view.h / 2 / f.zoom + S.UNIT_MARGIN_PX;
    return units.minX >= f.x - halfW && units.maxX <= f.x + halfW && units.minY >= f.y - halfH && units.maxY <= f.y + halfH;
}

export class SpectatorRig {
    private current: ShotFrame | null = null;
    /** 站定的全景 */
    private home: ShotFrame | null = null;
    private move: { from: ShotFrame; to: ShotFrame; elapsed: number; duration: number } | null = null;
    private ult: { id: string; left: number } | null = null;
    /** 站定多久了 */
    private still = 0;
    private widenFor = 0;
    private ultGap = 0;
    private viewKey = '';

    /** from＝從哪裡接手（玩家主角倒下、改成觀戰時的鏡頭位置）；不給＝下一次直接站好 */
    public reset(from: ShotFrame | null = null): void {
        this.current = from;
        this.home = null;
        this.move = null;
        this.ult = null;
        this.still = 0;
        this.widenFor = 0;
        this.ultGap = 0;
        this.viewKey = '';
    }

    /** 正在推近看的施法者 */
    public get ultId(): string | null { return this.ult?.id ?? null; }

    public get readyForUlt(): boolean {
        return this.home !== null && this.ult === null && this.move === null && this.ultGap <= 0;
    }

    /** 推近看一次奧義；holdS＝到命中還要多久。範圍太大、推不近時回 false */
    public pushIn(id: string, box: Box, holdS: number, view: RigView): boolean {
        if (!this.readyForUlt || !this.home) return false;
        const fit = fitBox(box, view.w, view.h);
        const push = fit.zoom / this.home.zoom;
        if (push < S.ULT_PUSH_MIN) return false;
        this.ult = { id, left: Math.max(S.ULT_IN_S, holdS) + S.ULT_AFTER_S };
        // 推近是全景裡的一塊裁切：不會拍到全景以外的地方（島外的懸崖），平移也短
        const { home } = this, zoom = home.zoom * Math.min(S.ULT_PUSH_MAX, push);
        const dx = (view.w / 2) * (1 / home.zoom - 1 / zoom), dy = (view.h / 2) * (1 / home.zoom - 1 / zoom);
        this.start({
            x: Math.max(home.x - dx, Math.min(home.x + dx, fit.x)),
            y: Math.max(home.y - dy, Math.min(home.y + dy, fit.y)),
            zoom,
        }, S.ULT_IN_S);
        return true;
    }

    public update(dt: number, land: LandFrame, units: Box | null, view: RigView, mapKey: number): ShotFrame {
        const want = this.wanted(land, units, view);
        const viewKey = `${view.w}|${view.h}|${view.closeness}|${mapKey}`;
        if (!this.home || !this.current) {
            this.home = want;
            if (this.current) this.start(want, S.MOVE_S);
            else this.current = want;
        } else if (viewKey !== this.viewKey) {
            // 換地圖、轉手機、使用者調遠近：直接站到新的全景（CameraSystem 還會平滑）
            this.ult = null;
            this.move = null;
            this.current = this.home = want;
        }
        this.viewKey = viewKey;

        this.ultGap = Math.max(0, this.ultGap - dt);
        if (this.ult) {
            this.ult.left -= dt;
            if (this.ult.left <= 0) {
                this.ult = null;
                this.ultGap = S.ULT_GAP_S;
                this.goHome(want, S.ULT_OUT_S);
            }
        } else if (!this.move) {
            this.still += dt;
            // 有人在畫面外，而且換一個全景就看得到（直向手機放不下時不算）
            this.widenFor = units && !shows(this.home, units, view) && shows(want, units, view) ? this.widenFor + dt : 0;
            const drifted = Math.abs(want.x - this.home.x) * this.home.zoom > view.w * S.DRIFT
                || Math.abs(want.y - this.home.y) * this.home.zoom > view.h * S.DRIFT;
            if (this.widenFor >= S.WIDEN_HOLD_S
                || (this.still >= S.HOLD_S && (drifted || want.zoom > this.home.zoom * S.TIGHTEN_RATIO))) {
                this.goHome(want, S.MOVE_S);
            }
        }
        return this.advance(dt);
    }

    /** 這一刻最好的全景：全島，或人少時只框人 */
    private wanted(land: LandFrame, units: Box | null, view: RigView): ShotFrame {
        const fit = units && fitBox(units, view.w, view.h);
        const zoom = Math.max(land.zoom, Math.min(S.MAX_ZOOM, fit?.zoom ?? land.zoom));
        // 看得到全島就以島為中心（鏡頭完全不動）；看不到才以單位為中心
        const whole = !fit || (land.fits && zoom === land.zoom && view.closeness <= 1);
        const center = whole ? land : fit;
        return { x: center.x, y: center.y, zoom: zoom * view.closeness };
    }

    private goHome(to: ShotFrame, duration: number): void {
        this.home = to;
        this.start(to, duration);
    }

    private start(to: ShotFrame, duration: number): void {
        this.move = { from: this.current ?? to, to, elapsed: 0, duration };
        this.still = 0;
        this.widenFor = 0;
    }

    private advance(dt: number): ShotFrame {
        const m = this.move;
        if (m) {
            m.elapsed += dt;
            const s = VisualMath.smoothstep(0, 1, Math.min(1, m.elapsed / m.duration));
            this.current = {
                x: m.from.x + (m.to.x - m.from.x) * s,
                y: m.from.y + (m.to.y - m.from.y) * s,
                zoom: m.from.zoom * (m.to.zoom / m.from.zoom) ** s,
            };
            if (m.elapsed >= m.duration) this.move = null;
        }
        return this.current!;
    }
}
