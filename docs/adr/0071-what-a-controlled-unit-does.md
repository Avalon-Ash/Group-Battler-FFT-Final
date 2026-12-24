# 0071 被控住的單位有自己的動作；還能打的只換待機

狀態：採用
日期：2026-12-24

## 背景

使用者 2026-12-24：「被cc時候沒有相對動作要補一下」。

用無畫面模擬打 24 場（3164 單位秒）量到：定身佔 4.5% 的時間（一次約 2 秒）、暈眩 3.2%（一次中位數 0.52 秒）、致盲 2.4%、嘲諷 1.9%、恐懼 1.4%、沉默 1.3%；被推被拉一場約 10 次，滑行中位數 0.33 秒。這些時候單位都播普通的待機、走路或攻擊，只有暈眩會整隻左右搖；冰凍的人在冰裡照樣呼吸。

上網找過：沒有現成的控場動作 skill；公開的做法一致的只有「輪廓在遊戲鏡頭下就要分得出來」「不能只靠圖示」。Valve 的工坊頁擋自動讀取，沒有讀到。

## 決定

1. **五個新動作，五職業同名**：`stun`（膝軟、垂頭打轉）、`pushed`（身體折起、腳拖在前面）、`pulled`（胸口先走、手腳落後，再踉蹌）、`root`（腳拔不起來，左右掙扎）、`flee`（縮頭護著頭跑，步子快 1.45 倍）。名字在 `role_cfg.py` 的 `CONTROL` 與 `unitModels.ts` 的 `CONTROL_CLIPS`，姿勢在 `stance.py` 的 `HELPLESS`。
2. **優先序修訂 [0070](0070-strikes-keep-their-own-time.md) 第 5 條**：死亡 > 冰凍 > 被推被拉 > 恐懼 > 暈眩 > 前搖 > 跟隨 > 受擊 > 移動 > 待機。出手中被推不換動作，因為模擬沒有打斷它。恐懼還沒跑起來時用 `stun`。
3. **定身只換待機**：定身的人有三分之一的時間在出手，蓋掉會看不到他在打。
4. **冰凍與時停定格**在 `pushed` 的四成（腳張開、手甩出去），不呼吸。先試過定在受擊動作，盲審說和待機分不出來。
5. **沉默、致盲、嘲諷、緩速不做身體動作**：一半以上的時間在走或在打，能換的待機各不到全部時間的 1%；它們有自己的特效。
6. **被推的時刻由事件帶出來**：`CC_APPLIED` 多一個 `shoved`，只在真的動了才有。衝刺寫的是同一組 physics 欄位，看速度分不出是自己衝還是被推。方向讀移動後留下的位移，和面向比對決定播 `pushed` 還是 `pulled`。
7. **暈眩只看計時**：整隻搖晃與「被打斷」的沿用標記都拿掉。它們讀 `aiState === CC_INTERRUPTED`，那個值在控場結束後會留著，量到 9% 的單位時間沒被暈卻在搖、頭上掛著暈眩標記。真的被控時，暈眩、恐懼、變羊、放逐本來就各自有特效。
8. **打包時拿掉不動的軌**（`pack.mjs`）：一個動作 123 條軌約一百條從頭到尾等於骨頭的預設值。

## 放棄的做法

- 倒地、起身：暈眩中位數半秒，倒下去就來不及站起來。
- 直接套 KayKit 的 `Sit_Floor`、`Lie_Down`：同上，而且對不上寬袍與手持物。
- 從速度推斷被推：分不出衝刺。
- 每種控場都做：見第 5 條。

## 後果

- 改姿勢要重做 20 隻；改秒數（`SHOVE_S`）與過渡（`R3D_UNIT.BLEND_S`）只改資料。
- 每隻模型檔反而變小（拿掉不動的軌）。
- 新增控場種類時，要在 `selectUnitAnim` 決定它蓋過什麼；顯示用的判斷讀 `effects`，不讀 `aiState`。
- 組裝用的快捷腳本以前漏了量過的手腕位置，線上 16 隻的手腕差 2～3 公分；這次 20 隻都用 `build.py` 重組，命中那一刻武器的方向更準。

## 證據

- `data/units/appearance/unitAnim.ts`、`data/units/appearance/unitModels.ts`、`data/vfx/ult_contact.ts`
- `engine/presentation/vfx/UnitBeats.ts`、`engine/systems/combat/CCManager.ts`
- `tools/assets/units/stance.py`、`tools/assets/units/pack.mjs`、`tools/assets/blender/role_cfg.py`
- `tests/ControlMotion.test.ts`、`tests/UnitAnimSelection.test.ts`、`tests/UnitModelCatalog.test.ts`
