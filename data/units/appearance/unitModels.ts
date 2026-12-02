// ╔══════════════════════════════════════════════════════════╗
// ║  unitModels — 3D 單位模型的型錄（新渲染器，ADR 0037）      ║
// ║  職責：哪個（皮膚陣營、職業、體型）用哪個 glb；每個職業的  ║
// ║        六種動作各播檔案裡的哪個 clip。純資料，不 import    ║
// ║        three，node 測試與型別檢查都讀得到。                ║
// ║  上游：tools/assets/blender/role_cfg.py 的 ROLE_CFG.anims  ║
// ║        是離線烘焙與匯出的正本；這裡的動作表是它的鏡像，    ║
// ║        tests/UnitModelCatalog.test.ts 逐項比對兩邊與每個   ║
// ║        glb 裡實際有的 clip，漂掉就紅。                     ║
// ║  [ARCH] 「現在是哪個動作」不在這裡判：selectUnitAnim       ║
// ║  （selectSpriteFrame.ts）。沒有 cast 的職業由它退回 attack。║
// ║  [ARCH] 沒有匯出檔的體型照 BODY_TYPE_PROFILE 的 fallback   ║
// ║  鏈退回，並回報 bodyFallback（探針計數）。換色相  ║
// ║  的陣營外觀（FactionLook.hue，三個以上陣營時）還沒有對應的 ║
// ║  模型做法：用皮膚陣營的原色並回報 hueIgnored。             ║
// ╚══════════════════════════════════════════════════════════╝

import { Role, Team, type BodyTypeId, type FactionLook } from '../../../types';
import { BODY_TYPE_PROFILE, resolveBodyType } from './bodyTypes';
import type { UnitAnimName } from './selectSpriteFrame';

/** 模型檔所在的目錄（BASE_URL 之下）；試作頁 proto3d 自己另有一份舊的匯出檔 */
export const UNIT_MODEL_DIR = 'assets/units3d/';

/** 每個職業的動作 → glb 裡的 clip 名（role_cfg.py ROLE_CFG.anims 的鏡像）。沒列 cast 的職業施法時播 attack */
export const UNIT_MODEL_CLIPS: Record<Role, Readonly<Partial<Record<UnitAnimName, string>>>> = {
    [Role.TANK]: { idle: 'Idle', walk: 'Walking_A', attack: '1H_Melee_Attack_Slice_Diagonal', hit: 'Hit_A', death: 'Death_A' },
    [Role.WARRIOR]: { idle: '2H_Melee_Idle', walk: 'Walking_A', attack: '2H_Melee_Attack_Slice', hit: 'Hit_A', death: 'Death_B' },
    [Role.RANGER]: { idle: 'Idle', walk: 'Walking_A', attack: '2H_Ranged_Shoot', hit: 'Hit_A', death: 'Death_A' },
    [Role.MAGE]: { idle: 'Idle', walk: 'Walking_A', attack: 'Spellcast_Shoot', cast: 'Spellcasting', hit: 'Hit_A', death: 'Death_A' },
    [Role.SUPPORT]: { idle: 'Idle', walk: 'Walking_A', attack: '1H_Ranged_Shoot', cast: 'Spellcast_Raise', hit: 'Hit_A', death: 'Death_A' },
};

/**
 * 已經匯出的皮膚模型（tools/assets/blender/export_unit_glb.py → tools/assets/gltf/build-units.mjs）：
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

/** 型錄裡的所有模型檔（去重、排序）：載入流程的必備清單由它導出（ADR 0041） */
export function unitModelManifest(): string[] {
    const files = new Set<string>();
    for (const byRole of Object.values(UNIT_MODEL_FILES)) {
        for (const byBody of Object.values(byRole)) {
            for (const f of Object.values(byBody)) if (f) files.add(f);
        }
    }
    return [...files].sort();
}

/** 這個模型檔是哪個職業的（載入時查動作表用）；型錄裡沒有這個檔回 null */
export function unitModelRole(file: string): Role | null {
    for (const byRole of Object.values(UNIT_MODEL_FILES)) {
        for (const role of Object.keys(byRole) as Role[]) {
            if (Object.values(byRole[role]).includes(file)) return role;
        }
    }
    return null;
}

/** 沒有任何體型可退時用的體型（每個陣營職業都一定有這個體型的檔，測試會驗） */
const BASE_BODY: BodyTypeId = 'MALE';

export interface UnitModelChoice {
    /** UNIT_MODEL_DIR 底下的檔名 */
    file: string;
    /** 要的體型沒有匯出檔，退回了別的體型 */
    bodyFallback: boolean;
    /** 這個單位的陣營外觀要換色相，模型沒換（用皮膚陣營的原色） */
    hueIgnored: boolean;
}

/** 這個單位用哪個模型檔。純函式；out 可重用。 */
export function resolveUnitModel(
    agent: { team: Team; role: Role; bodyType?: BodyTypeId; look?: FactionLook | null },
    out: UnitModelChoice = { file: '', bodyFallback: false, hueIgnored: false },
): UnitModelChoice {
    const skinTeam = agent.look?.skinTeam ?? agent.team;
    const files = UNIT_MODEL_FILES[skinTeam][agent.role];
    const wanted = resolveBodyType(agent);
    let body: BodyTypeId | null = wanted;
    // 體型的退路鏈很短（現在是 FEMALE → MALE）；走到底還沒有檔就用 BASE_BODY
    for (let hops = Object.keys(BODY_TYPE_PROFILE).length; body && !files[body] && hops > 0; hops--) {
        body = BODY_TYPE_PROFILE[body]?.fallback ?? null;
    }
    const used: BodyTypeId = body && files[body] ? body : BASE_BODY;
    out.file = files[used] ?? '';
    out.bodyFallback = used !== wanted;
    out.hueIgnored = (agent.look?.hue ?? null) !== null;
    return out;
}
