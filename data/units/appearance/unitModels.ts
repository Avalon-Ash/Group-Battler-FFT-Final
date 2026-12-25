// ╔══════════════════════════════════════════════════════════╗
// ║  unitModels — 3D 單位模型的型錄（ADR 0037）                ║
// ║  職責：依皮膚陣營、職業、體型或活著時的外觀狀態選 glb。     ║
// ║        各檔的動作、縮放和換色都由規格提供。純資料，不匯入   ║
// ║        three，node 測試與型別檢查都讀得到。                ║
// ║  上游：tools/assets/blender/role_cfg.py 的 ROLE_CFG.anims  ║
// ║        是離線烘焙與匯出的正本；這裡的動作表是它的鏡像，    ║
// ║        tests/UnitModelCatalog.test.ts 逐項比對兩邊與每個   ║
// ║        glb 裡實際有的 clip，漂掉就紅。                     ║
// ║        羊由 tools/assets/blender/export_sheep_glb.py 匯出。║
// ║  [ARCH] 「現在是哪個動作」不在這裡判：selectUnitAnim       ║
// ║  （unitAnim.ts）。沒有 cast 的職業由它退回 attack。         ║
// ║  [ARCH] 沒有匯出檔的體型照 BODY_TYPE_PROFILE 的 fallback   ║
// ║  鏈退回，並回報 bodyFallback（探針計數）。換色相的陣營外觀   ║
// ║  用皮膚陣營的模型。一般模型按頭頂高度縮放、可換陣營色。     ║
// ║  外觀替換可直接指定縮放與換色，屍體沿用一般模型（§15）。    ║
// ╚══════════════════════════════════════════════════════════╝

import { Role, Team, type BodyTypeId, type FactionLook, type SpecialVisualStatus } from '../../../types';
import { BODY_TYPE_PROFILE, resolveBodyType } from './bodyTypes';
import type { UnitAnimName } from './unitAnim';

/** 模型檔所在的目錄（BASE_URL 之下） */
export const UNIT_MODEL_DIR = 'assets/units3d/';

/** 每個職業的動作 → glb 裡的 clip 名（role_cfg.py ROLE_CFG.anims 的鏡像）。沒列 cast 的職業施法時播 attack */
/** 被控場時的動作：自己擺的，五個職業同名（role_cfg.py 的 CONTROL） */
const CONTROL_CLIPS = { stun: 'Stunned', pushed: 'Pushed', pulled: 'Pulled', root: 'Rooted', flee: 'Fleeing' } as const;

export const UNIT_MODEL_CLIPS: Record<Role, Readonly<Partial<Record<UnitAnimName, string>>>> = {
    [Role.TANK]: { idle: 'Idle', walk: 'Walking_A', attack: '1H_Melee_Attack_Slice_Diagonal', hit: 'Hit_A', death: 'Death_A', ...CONTROL_CLIPS },
    [Role.WARRIOR]: { idle: '2H_Melee_Idle', walk: 'Walking_A', attack: '2H_Melee_Attack_Slice', hit: 'Hit_A', death: 'Death_B', ...CONTROL_CLIPS },
    [Role.RANGER]: { idle: 'Idle', walk: 'Walking_A', attack: '2H_Ranged_Shoot', hit: 'Hit_A', death: 'Death_A', ...CONTROL_CLIPS },
    [Role.MAGE]: { idle: 'Idle', walk: 'Walking_A', attack: 'Spellcast_Shoot', cast: 'Spellcasting', hit: 'Hit_A', death: 'Death_A', ...CONTROL_CLIPS },
    [Role.SUPPORT]: { idle: 'Idle', walk: 'Walking_A', attack: '1H_Ranged_Shoot', cast: 'Spellcast_Raise', hit: 'Hit_A', death: 'Death_A', ...CONTROL_CLIPS },
};

/** 右手的東西揮動時留下光弧的職業：從握把到尖端的幾成開始亮（刀幾乎整把，法杖只有杖頭） */
export const BLADE_FROM: Readonly<Partial<Record<Role, number>>> = { [Role.TANK]: 0.25, [Role.WARRIOR]: 0.25, [Role.MAGE]: 0.72 };

export interface UnitModelSpec {
    readonly clips: Readonly<Partial<Record<UnitAnimName, string>>>;
    /** null 用頭頂高度導出，數字直接用。 */
    readonly scale: number | null;
    /** 本體是否套用陣營色相。 */
    readonly recolor: boolean;
}

const ROLE_MODEL_SPECS = Object.fromEntries(
    Object.values(Role).map((role) => [role, { clips: UNIT_MODEL_CLIPS[role], scale: null, recolor: true }]),
) as Record<Role, UnitModelSpec>;

export const UNIT_BODY_SWAPS: Readonly<Partial<Record<SpecialVisualStatus, { file: string; spec: UnitModelSpec }>>> = {
    POLYMORPH: { file: 'sheep.glb', spec: { clips: { idle: 'Idle', walk: 'Walk' }, scale: 1, recolor: false } },
};

/**
 * 單位模型（tools/assets/units/build.py → pack.mjs，ADR 0065）：
 * [皮膚陣營][職業][體型] → 檔名。檔案裡只有這個變體要顯示的網格，全部共用一張圖集、一個材質。
 */
export const UNIT_MODEL_FILES: Record<Team, Record<Role, Readonly<Partial<Record<BodyTypeId, string>>>>> = {
    [Team.BLUE]: {
        [Role.TANK]: { MALE: 'skin_blue_tank_male.glb', FEMALE: 'skin_blue_tank_female.glb' },
        [Role.WARRIOR]: { MALE: 'skin_blue_warrior_male.glb', FEMALE: 'skin_blue_warrior_female.glb' },
        [Role.RANGER]: { MALE: 'skin_blue_ranger_male.glb', FEMALE: 'skin_blue_ranger_female.glb' },
        [Role.MAGE]: { MALE: 'skin_blue_mage_male.glb', FEMALE: 'skin_blue_mage_female.glb' },
        [Role.SUPPORT]: { MALE: 'skin_blue_support_male.glb', FEMALE: 'skin_blue_support_female.glb' },
    },
    [Team.RED]: {
        [Role.TANK]: { MALE: 'skin_red_tank_male.glb', FEMALE: 'skin_red_tank_female.glb' },
        [Role.WARRIOR]: { MALE: 'skin_red_warrior_male.glb', FEMALE: 'skin_red_warrior_female.glb' },
        [Role.RANGER]: { MALE: 'skin_red_ranger_male.glb', FEMALE: 'skin_red_ranger_female.glb' },
        [Role.MAGE]: { MALE: 'skin_red_mage_male.glb', FEMALE: 'skin_red_mage_female.glb' },
        [Role.SUPPORT]: { MALE: 'skin_red_support_male.glb', FEMALE: 'skin_red_support_female.glb' },
    },
};

const MODEL_SPECS_BY_FILE = new Map<string, UnitModelSpec>();
for (const byRole of Object.values(UNIT_MODEL_FILES)) {
    for (const role of Object.values(Role)) {
        for (const file of Object.values(byRole[role])) {
            if (file) MODEL_SPECS_BY_FILE.set(file, ROLE_MODEL_SPECS[role]);
        }
    }
}
/** 有減面版的檔（tools/assets/units/lite.mjs 從同名原檔產生，放在 LITE_DIR）：二十隻單位；外觀替換（羊）本來就小，沒有 */
const LITE_DIR = 'lite/';
const LITE_FILES: ReadonlySet<string> = new Set(MODEL_SPECS_BY_FILE.keys());

/** 模型檔的路徑（BASE_URL 之下）。lite＝手機版：骨架、動作、圖集都一樣，三角形約四分之一 */
export function unitModelPath(file: string, lite: boolean): string {
    return UNIT_MODEL_DIR + (lite && LITE_FILES.has(file) ? LITE_DIR : '') + file;
}

for (const swap of Object.values(UNIT_BODY_SWAPS)) MODEL_SPECS_BY_FILE.set(swap.file, swap.spec);

/** 型錄裡的所有模型檔（去重、排序）：載入流程的必備清單由它導出（ADR 0041） */
export function unitModelManifest(): string[] {
    return [...MODEL_SPECS_BY_FILE.keys()].sort();
}

/** 依檔名取模型規格。查不到時回 null。 */
export function unitModelSpec(file: string): UnitModelSpec | null {
    return MODEL_SPECS_BY_FILE.get(file) ?? null;
}

/** 沒有任何體型可退時用的體型（每個陣營職業都一定有這個體型的檔，測試會驗） */
const BASE_BODY: BodyTypeId = 'MALE';
const BODY_TYPE_COUNT = Object.keys(BODY_TYPE_PROFILE).length;

export interface UnitModelChoice {
    /** UNIT_MODEL_DIR 底下的檔名 */
    file: string;
    spec: UnitModelSpec;
    /** 要的體型沒有匯出檔，退回了別的體型 */
    bodyFallback: boolean;
}

/** 建立可重用的輸出，選模型時會填入所有欄位。 */
export function createUnitModelChoice(): UnitModelChoice {
    return { file: '', spec: ROLE_MODEL_SPECS[Role.WARRIOR], bodyFallback: false };
}

/** 選出單位要用的模型。可重用 out。 */
export function resolveUnitModel(
    agent: {
        team: Team;
        role: Role;
        bodyType?: BodyTypeId;
        look?: FactionLook | null;
        view?: { visualStatus: SpecialVisualStatus };
        hp?: number;
    },
    out: UnitModelChoice = createUnitModelChoice(),
): UnitModelChoice {
    const swap = agent.view && (agent.hp === undefined || agent.hp > 0)
        ? UNIT_BODY_SWAPS[agent.view.visualStatus]
        : undefined;
    if (swap) {
        out.file = swap.file;
        out.spec = swap.spec;
        out.bodyFallback = false;
        return out;
    }

    const skinTeam = agent.look?.skinTeam ?? agent.team;
    const files = UNIT_MODEL_FILES[skinTeam][agent.role];
    const wanted = resolveBodyType(agent);
    let body: BodyTypeId | null = wanted;
    // 體型的退路鏈很短（現在是 FEMALE → MALE）；走到底還沒有檔就用 BASE_BODY
    for (let hops = BODY_TYPE_COUNT; body && !files[body] && hops > 0; hops--) {
        body = BODY_TYPE_PROFILE[body]?.fallback ?? null;
    }
    const used: BodyTypeId = body && files[body] ? body : BASE_BODY;
    out.file = files[used] ?? '';
    out.spec = ROLE_MODEL_SPECS[agent.role];
    out.bodyFallback = used !== wanted;
    return out;
}
