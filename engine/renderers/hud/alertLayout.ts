// ╔══════════════════════════════════════════════════════════╗
// ║  alertLayout — 畫面上緣正中央的戰況警告放哪一個、放哪裡     ║
// ║  職責：SUDDEN DEATH 與 LAST STAND 共用一個位置（後者蓋過    ║
// ║        前者），避開地圖工具列；窄畫面把放不下的字縮小。     ║
// ║  上游：RenderPipeline（選警告）、HUDRenderer（照著畫）；    ║
// ║  導播框的標籤（TacticalRenderer）會避開回傳的範圍。         ║
// ║  [ARCH] 純計算。文字內容與預設高度在 BATTLE_ALERT，工具列   ║
// ║  的位置由 UI 用 SET_TOP_BAR 回報（DirectorSystem.topBar）。 ║
// ╚══════════════════════════════════════════════════════════╝

import { alertFont, BATTLE_ALERT, BATTLE_RULES } from '../../../constants';
import { overlaps, type ScreenRect } from '../../math/insets';

export type BattleAlertKind = 'SUDDEN_DEATH' | 'LAST_STAND';

/** 現在該出哪一個警告。LAST STAND 時治療已經全停，不必再說 SUDDEN DEATH 的「治療變少」 */
export function activeAlert(isLastStand: boolean, battleTime: number): BattleAlertKind | null {
    if (isLastStand) return 'LAST_STAND';
    return battleTime > BATTLE_RULES.SUDDEN_DEATH_START_S ? 'SUDDEN_DEATH' : null;
}

/** 一行字：字級與中線高度（CSS px）；水平一律置中 */
export interface AlertLine {
    px: number;
    y: number;
}

/** @param widthOf 這段字用這個 CSS font 畫出來多寬 */
export function layoutAlert(kind: BattleAlertKind, canvasWidth: number, topBar: ScreenRect | null, widthOf: (text: string, font: string) => number): { title: AlertLine; subtitle: AlertLine; box: ScreenRect } {
    const spec = BATTLE_ALERT[kind];
    const room = canvasWidth - BATTLE_ALERT.SIDE_CLEAR * 2;
    const fit = ({ TEXT, PX, IS_BOLD }: { TEXT: string; PX: number; IS_BOLD: boolean }) => {
        const width = widthOf(TEXT, alertFont(PX, IS_BOLD));
        return width <= room ? { px: PX, width } : { px: Math.floor(PX * room / width), width: room };
    };
    const title = fit(spec.TITLE);
    const subtitle = fit(spec.SUBTITLE);
    const half = Math.max(title.width, subtitle.width) / 2;
    const box = { left: canvasWidth / 2 - half, right: canvasWidth / 2 + half, top: spec.TOP, bottom: spec.BOTTOM };
    // 工具列上面放得下就留在原位，會壓到才排到它下面
    const shift = topBar && overlaps(box, topBar) ? topBar.bottom + BATTLE_ALERT.BAR_GAP - box.top : 0;
    box.top += shift;
    box.bottom += shift;
    return { title: { px: title.px, y: spec.TITLE.Y + shift }, subtitle: { px: subtitle.px, y: spec.SUBTITLE.Y + shift }, box };
}
