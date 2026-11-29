// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/unitCatalog — 職業對應到哪個模型、哪些零件、哪些動作    ║
// ║  職責：這一頁的職業表。內容抄自離線烘焙的 ROLE_CFG               ║
// ║        （tools/assets/blender/render_unit.py），讓即時模型和     ║
// ║        現役精靈用同一組零件與動作。                              ║
// ║  [ARCH] 這是試作頁的副本；M2 要把職業表收成一份，烘焙腳本與      ║
// ║  即時渲染都讀它（開案書 §5 M2）。                                ║
// ╚══════════════════════════════════════════════════════════════════╝

export type RoleName = 'TANK' | 'WARRIOR' | 'RANGER' | 'MAGE' | 'SUPPORT';

export interface RoleSpec {
    /** public/proto3d/units/ 底下的檔名 */
    file: string;
    /** 要顯示的網格節點名（其餘是同一個檔裡別的武器、配件） */
    show: readonly string[];
    /** 循環播放的動作（KayKit glb 裡的 clip 名） */
    clips: readonly string[];
}

export const ROLES: Record<RoleName, RoleSpec> = {
    TANK: {
        file: 'knight.glb',
        show: ['Knight_ArmLeft', 'Knight_ArmRight', 'Knight_Body', 'Knight_Cape', 'Knight_Head', 'Knight_Helmet', 'Knight_LegLeft', 'Knight_LegRight', '1H_Sword', 'Badge_Shield'],
        clips: ['Idle', 'Walking_A', '1H_Melee_Attack_Slice_Diagonal', 'Hit_A'],
    },
    WARRIOR: {
        file: 'barbarian.glb',
        show: ['Barbarian_ArmLeft', 'Barbarian_ArmRight', 'Barbarian_Body', 'Barbarian_Cape', 'Barbarian_Hat', 'Barbarian_Head', 'Barbarian_LegLeft', 'Barbarian_LegRight', '2H_Axe'],
        clips: ['2H_Melee_Idle', 'Walking_A', '2H_Melee_Attack_Slice', 'Hit_A'],
    },
    RANGER: {
        file: 'rogue_hooded.glb',
        show: ['Rogue_ArmLeft', 'Rogue_ArmRight', 'Rogue_Body', 'Rogue_Cape', 'Rogue_Head_Hooded', 'Rogue_LegLeft', 'Rogue_LegRight', '2H_Crossbow'],
        clips: ['Idle', 'Walking_A', '2H_Ranged_Shoot', 'Hit_A'],
    },
    MAGE: {
        file: 'mage.glb',
        show: ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Hat', 'Mage_Head', 'Mage_LegLeft', 'Mage_LegRight', '2H_Staff'],
        clips: ['Idle', 'Walking_A', 'Spellcast_Shoot', 'Spellcasting'],
    },
    SUPPORT: {
        file: 'mage.glb',
        show: ['Mage_ArmLeft', 'Mage_ArmRight', 'Mage_Body', 'Mage_Cape', 'Mage_Head', 'Mage_LegLeft', 'Mage_LegRight', '1H_Wand', 'Spellbook'],
        clips: ['Idle', 'Walking_A', '1H_Ranged_Shoot', 'Spellcast_Raise'],
    },
};

export const ROLE_ORDER: readonly RoleName[] = ['TANK', 'WARRIOR', 'RANGER', 'MAGE', 'SUPPORT'];

export type TeamName = 'BLUE' | 'RED';

/**
 * 已經匯出的陣營皮膚（tools/assets/blender/export_unit_glb.py → build-proto-units.mjs --skins）。
 * 檔案裡只有這個變體要顯示的網格（藏起來的在匯出時就刪了），全部共用一張圖集、一個材質。
 * 沒列在這裡的陣營職業在「套皮膚」開著時退回原始 KayKit 模型，統計面板會顯示退回了幾隻。
 */
export const SKINS: Partial<Record<TeamName, Partial<Record<RoleName, string>>>> = {
    BLUE: {
        TANK: 'skin_blue_tank_male.glb',
        WARRIOR: 'skin_blue_warrior_male.glb',
        RANGER: 'skin_blue_ranger_male.glb',
        MAGE: 'skin_blue_mage_male.glb',
        SUPPORT: 'skin_blue_support_male.glb',
    },
    RED: {
        TANK: 'skin_red_tank_male.glb',
        WARRIOR: 'skin_red_warrior_male.glb',
        RANGER: 'skin_red_ranger_male.glb',
        MAGE: 'skin_red_mage_male.glb',
        SUPPORT: 'skin_red_support_male.glb',
    },
};
