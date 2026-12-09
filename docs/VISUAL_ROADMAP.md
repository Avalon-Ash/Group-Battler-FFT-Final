# 視覺路線圖：VFX、障礙物與場景狀態摘要

> 關聯文件：`docs/VFX_PIPELINE_MAP.md`（現行管線拓樸）、`docs/DECISIONS.md`（定案決策）、[交接](HANDOFF.md)（目前進度）、[待辦](TODO.md)（排程）。
> 核心鐵律：渲染／座標工作同一時間只開一條；修改位置／高度／排序須同 commit 更新 `RenderSpec.ts` 與檔頭；保真基準重錄須附新舊差異圖與獨立 commit。
>
> **目前主線（2026-11-30）**：世界改為全 3D 即時渲染（ADR 0035～0038，開案書 `docs/plans/render-arch.md`）。新渲染器在旗標 `?r3d=1` 後面，功能還沒搬齊（進度看開案書與 `docs/HANDOFF.md`）。下面各項描述的是現行 Canvas 2D 管線（含打光通道）。

## 1. 歷史階段完成狀態摘要（已落地並核對 source）

| 階段代號 | 範圍與重點 | 狀態與落地證據 |
| :--- | :--- | :--- |
| **V1–V3** | 特效守門、剩餘活資產零件化、死碼清理 | ✅ `PARTICLE_TRAITS` 單一特性表；舊後端資產歸零；`tests/VFXBackend.test.ts` 鎖定推導集合。 |
| **V4** | 投射物零件化 | ✅ `ProjectilePartPainter` 依 `data/vfx/projectile_visuals.ts` 繪製 `missile` 零件與拖尾。 |
| **V5** | 直接繪製器零件化 | ✅ `UnitAuraPainter`（法陣）、`ShieldPainter`（稜柱）、`HazardPainter`（零件層）。 |
| **V6–V7** | 外觀調校、生物群系增益與保真基準驗證 | ✅ `VFX_BIOME_GAIN`（防止亮底發白）、隕石落影、光束端點；battle_frozen 重錄於 `359bc66`。 |
| **O1–O4** | 場景障礙物 CC0 3D 預渲染 | ✅ KayKit 與 Kenney 模型於 Blender 離線渲染，`ObstacleSpriteStore` 依 manifest 錨點載入；`ad64afd`。 |
| **T0–T5** | 地形調色盤、熔岩重繪、裝飾與天氣零件化 | ✅ `TERRAIN_SKIN.lumaBudget`、`TERRAIN_AMBIENCE.edge` 崖邊裝飾、PART 天氣粒子；`f312187`。 |
| **UA / UF / MF** | 奧義時序反饋、命中光爆、近戰揮擊命中包 | ✅ `tests/UltSpec.test.ts`、`UltFeelStore` 命中局部光爆（`c7df349`）、`tests/MeleeFxSpec.test.ts`（`3c9d06f`）。 |
| **打光（11-28～29）** | WebGL2 打光與後製通道、GL 遮罩、特效保色相、單位受光 | ✅ ADR 0029～0034；打光那組保真基準 `tools/ui-e2e/baseline/fidelity-lit/`；暫緩項目見 [待辦](TODO.md#等證據才動)。 |

## 2. 有效未完成／待驗證事項

1. **高障礙剪影驗證（待驗證）**：
   - 高障礙擋住單位時的剪影繪製（`drawSilhouette`）與動態遮擋體感仍需更多實機戰鬥觀察。
2. **戰場視覺混亂度收斂（暫緩）**：
   - 技能特效、反傷／狀態浮字與場地疊層同時出現時的資訊密度收斂，目前暫緩維持現狀。
3. **靜態地形分層烘焙（不實作）**：
   - 見 `docs/BAKED_RENDERING_DESIGN.md`（2.5D 管線的設計藍圖，已凍結；雙管線並存，ADR 0048），高度分帶雙層烘焙不實作。
