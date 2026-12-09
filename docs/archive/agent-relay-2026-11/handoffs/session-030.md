# 交接 session-030（2026-12-04 深夜）

## 目標（同 029）
3D 光影追平 2D。順序：中央單位偏白 → 障礙物偏灰 → 熔岩少紅 → 草隨風擺 → 盲評。

## 這棒做了什麼（沒改程式，工作樹 `C:/Git/_wt_r3d_seams` 仍是 `6774e92a`＝`fd74f6d3` 內容）
- 數字與假說已寫進 `docs/HANDOFF.md` §2「中央單位偏白」那段。
- 重點：多出來的白全在加法段（沙漠：2D +25、3D +39）；一般混合不是原因；仿光效核心縮小沒差。
- 假說：有色加法光暈在線性 HDR 相加 × 曝光後進 ACES 肩部去飽和成白。未證實。

## 精確中斷點
1. 判定實驗：`Backend.ts` 的 `ToneMappingMode.ACES_FILMIC` 換成不映射（用 `REPL`，例如換成 `LINEAR`），沙漠拍 `k0`／`a3d`（全部／不含加法），跑 `split.py` 看加法倍率是否回到約 1。所有變體同一個 `IDX`（建議 `IDX=0,4`，0 當拋棄張），並先確認各 JSON 的 `tick`、`boxes` 數一致、肉眼看沒有多出飄字。
2. 若是 ACES：寫提案（粒子段移到色調映射之後、顯示空間合成；單位深度、多重取樣、ADR 0039），用 SendMessage 問指揮，不直接做。
3. 若不是：再用螢幕位置找個別粒子（`board6.mjs` 的 `probeOut` 還是排序位置，要改成實際螢幕矩形）。

## 工具（`C:/Git/_wt_r3d_seams/tools/ui-e2e/out/`，不進版控，要在工作樹根目錄執行）
- `node tools/ui-e2e/out/board6.mjs "標籤=&r3d=1" "標籤2d="`；`REPL` 內容不能有 `|`。
- 拿掉加法：`REPL="VFXPartStore|const blend = opts.blend ?? sprite.blend;=>const blend = opts.blend ?? sprite.blend; if (blend === 'lighter') return false;"`；拿掉全部零件：換成 `return false;`。
- `split.py`（改裡面的標籤）、`aces.py`（灰階試算）。

## 額度
- 週 93%（96% 停），重設 12/6 21:00。
