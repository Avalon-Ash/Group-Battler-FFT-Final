# 0051 3D 定調期間 2.5D 色表改手動重取

狀態：採用
日期：2026-12-10

## 背景

[0048](0048-dual-pipeline-coexistence.md) 定了「素材與色表只有一份正本，新外觀先做 3D 再對齊 2.5D」。
階段 4 包 0 把它做成自動守衛：`data/terrain/biomePalette.generated.ts` 記下群系表 `R3D_BIOMES`／`R3D_BACKDROP_COLORS` 的雜湊，`tests/BiomePalette.test.ts` 比對，改群系表就要重拍、重取色表、重錄保真基準。
地板材質美術輪（`docs/plans/floor-material.md`）要在 3D 反覆調底色、側面色與每格抖動；每調一次都重錄基準不可行，所以這輪另開 `R3D_FLOOR_MATERIAL` 疊在群系表上，同一個概念（側面顏色）變成兩處定義（開案書 §9 第 1、2 條）。
使用者 2026-12-10 在卡片上核可第 1 條的提案。

## 決定

1. 修訂 0048 的「色表一份正本」的執行方式：3D 外觀定調期間，群系表直接調，2.5D 對齊色表不即時跟著重取。
2. 定調中與否只由 `data/terrain/biomePaletteHash.ts` 的 `BIOME_PALETTE_TUNING` 決定；true 時 `tests/BiomePalette.test.ts` 的雜湊比對跳過，其餘檢查（每個地形一列、顏色範圍）照跑。
3. 定調完在同一個提交：旗標改回 false、`npm run r3d:shots` 後 `npm run r3d:palette` 重取一次、照 `rebaseline-fidelity` 附證據板重錄保真基準。之後 3D 的顏色直接在群系表調，這輪疊上去的 `R3D_FLOOR_MATERIAL` 顏色欄收回群系表。
4. 旗標是 true 的分支不合併進 `main`。

## 放棄的做法

- 把 0048 整份標成已取代：0048 的雙管線並存、兩條管線讀同一份正本仍然有效，只改重取的時機。
- 拿掉雜湊比對：定調完之後仍需要它擋「改了群系表卻忘了重取」。
- 每次調群系表都重錄：一輪要調幾十次，每次重錄都會把中間狀態收編成基準（`CLAUDE.md` 重錄規則的理由）。

## 後果

- 定調期間 2.5D 與 3D 的顏色會分岔（開案書 §9 第 2 條），到定調完那一次重取才合回來。
- 定調期間每次改群系表後跑 `npm run perf:guard`，要維持 0 差異，證明改動沒漏進 2.5D。

## 證據

- `docs/plans/floor-material.md` §9 第 1、2 條
- `data/terrain/biomePaletteHash.ts`
- `tests/BiomePalette.test.ts`
- `docs/adr/0048-dual-pipeline-coexistence.md`
