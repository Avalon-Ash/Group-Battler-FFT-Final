---
name: rebaseline-fidelity
description: 3D 畫面基準（r3d:fidelity、perf:guard）或 UI 樣式基準（E2E_UPDATE_STYLE）因預期中的畫面變動而必須重錄時的取證流程。r3d:fidelity／e2e:ui 失敗、考慮重錄 baseline、或審查含基準檔變更的 diff 時使用。
---

# 重錄基準的取證流程

基準不得任意重錄、門檻不得放寬（CLAUDE.md 鐵律）。2026-10 一週內重錄 9 次，座標錯位就是這樣被收編成新標準。重錄指令跑完後，`tools/hooks/agent-guardrails.mjs` 會提醒這份取證清單（不擋，自動長鏈照跑）。

## 0. 先判斷該不該重錄
- 變動不是本輪刻意造成的 → **不重錄**，回頭找根因。
- 合併衝突時**不得**「取一邊再重錄」。
- 輸出寫「the battle itself differs」＝模擬、鏡頭或亂數用量變了，不只是畫面，先查那個。
- 五張地形照理只在動到地形、佈景、天空、打光或單位外觀時變；只動特效或狀態時只該有 `battle` 變。

## 1. 取證（重錄前）
1. `npm run r3d:fidelity`，記下每個場景兩張圖的差異像素數與最大差。沒過的，新、舊、差異三張圖在 `tools/ui-e2e/out/r3d-fidelity/<場景>_<gl|page>_{new,old,diff}.png`。
2. 放大看差異圖：只允許本輪預期的元素變動（例如單位、特效）。出現預期外區域（地塊、邊線、其他圖層）就停下。

## 2. 重錄
- 取證確認只有預期元素變動後才跑 `npm run r3d:fidelity:record`。它會先確認障礙物、單位、輪廓、剪影、危害區、特效都有入鏡，再拍第二次和自己比。
- 只能在 RTX 4070 上錄。別台機器不錄、不改 `meta.json`，照實回報「這台驗不了」。
- UI 樣式：`E2E_UPDATE_STYLE=1 npm run e2e:ui`，並確認 `tools/ui-e2e/style-baseline.json` 的 diff 只有預期的鍵。
- 重錄**獨立一個 commit**，訊息格式：
  ```
  test(fidelity): re-record <scene> after <原因>

  Changed: <哪些元素變了>
  0-diff: <哪些基準完全沒變>
  Evidence: tools/ui-e2e/out/<差異圖檔名>
  ```
- 重錄後再跑一次 `npm run r3d:fidelity`，全部通過才算完成。
