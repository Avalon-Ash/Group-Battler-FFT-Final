# 森林星芒疊白第二版

`fix/forest-white`（起點 `9ec18e45`）。本輪改動留在工作樹。[對照板](board.jpg) · [逐圖數據](board-stats.json) · [正式彩度檢查 JSON](fxtone-official.json)

## 彩度增益下降的原因

前一輪正式檢查的彩度增益由 main 的 0.0084 降到 0.0048。上一版的 ADD 合成式是 `S + D × (1 − a)`。`a` 只看新片段的線性峰值。它保留了新片段的 RGB，但會壓低下方已有的色，包括單層星芒底下的場景色。冰原單層控制組也量到上一版平均亮度降低 1.22（0～255）。[前一輪報告](../shots-forest/REPORT.md)

沙漠 `bench-20.json` tick 420 使用正式檢查的手機尺寸、鏡頭、遮罩條件和 GL 截圖方式，在同一凍結幀切換參數。上一版讓關閉 `fxTone` 時的平均彩度由 0.29736 升到 0.30490，開啟時由 0.30256 升到 0.30760。兩邊都更飽和，關閉時升得更多，開啟 `fxTone` 的增益因此縮小。

| 版本 | 版本自身遮罩 px | 自身遮罩彩度差（開 − 關） | 固定 main 遮罩彩度差（開 − 關） |
| --- | ---: | ---: | ---: |
| main | 57,787 | 0.00520 | 0.00520 |
| 上一版 | 56,470 | 0.00269 | 0.00260 |
| 這一版 | 63,763 | 0.01151 | 0.01294 |

在固定的 57,787 px 中，關閉 `fxTone` 時有 20,395 px 因上一版衰減而至少一個 RGB 通道值改變 ≥2。這批像素平均暗 4.27，彩度差由 0.01826 降到 0.01090。其餘 37,392 px 的彩度差都約 −0.00192。固定遮罩已重現差距，變動像素也解釋了整體降幅。用這個探針固定渲染呼叫只為控制 A/B 的畫面，正式檢查另行執行。[探針數值](probe-board.json)

## 修法與畫面

提高 ADD 增益以恢復光暈的色調映射作用，再等比限制來源 RGB 峰值，以保住色相。目的色衰減用限制前的增益後峰值與 RGB 最小通道加權。RGB 最小通道代表三色共有的中性光，讓同峰值的有色來源少衰減一些。`fxTone` 權重讀限制後的峰值，對應實際寫入色彩。參數全部在 `R3D_BRIDGE`，增益 `1.75`、峰值上限 `0.95`、中性光權重 `0.5`、衰減區間 `[0.56, 0.73]`、倍率 `3`。同一混合狀態下完成，沙漠凍結幀的 draw calls 仍為開 180／關 136。

對照板以相同渲染幀比較 `origin/main`（`9396e741`，ADD 增益 1、無衰減）、上一版 `0604e9c6`（增益 1、峰值衰減 1.6）和正式著色器的本版預設。森林用前報告的固定 4,198 px 遮罩，三個 8-bit 通道都 ≥235 才算近白。冰原用相同單層 `LION_HOLY` rays 四邊形和 1,526 px 遮罩。每欄使用 GL 畫布原尺寸裁切。

| 畫面 | 指標 | main | 上一版 | 這一版 |
| --- | --- | ---: | ---: | ---: |
| 森林 tick 198 | 近白 px | 59 | 2 | **0** |
| 森林 tick 198 | 平均亮度／HSV 彩度 | 189.08／0.141 | 178.94／0.209 | 190.32／0.185 |
| 冰原 tick 432 單層 | 近白 px | 0 | 0 | **0** |
| 冰原 tick 432 單層 | 平均亮度／色相 | 162.39／36.70° | 161.17／37.75° | 171.49／37.73° |

前一份報告的森林截圖為 55 → 7 px。這一組用同一張舊遮罩重新同幀拍攝，兩個對照欄重拍為 59 → 2 px。新版森林比上一版亮，彩度由 0.209 降至 0.185，仍高於 main 的 0.141。冰原單層平均亮度比 main 高 5.6%，色相偏移約 1.0°。

重跑凍結探針與對照板可用 `node tools/ui-e2e/out/forest-white2/probe.mjs final all board screenshot`，再跑 `node tools/ui-e2e/out/forest-white2/board.mjs`。

## 驗收紀錄

正式 `r3d:fxtone-check` 印出彩度增益 **0.01478 ≥ 0.0084**。整支檢查退出 1。原有的增益門檻 0.03 與凍結幀穩定性前提仍未滿足。隱藏橋時切換開關前後差 844 px，上一版同環境重跑為 904 px。歷史 main 記錄也有 978 px。隔離同一渲染幀的 A/B 增益是 0.01151，同樣高於本輪目標。正式測試、驗收門檻與 baseline 檔均無變更。

| 指令 | 結果 |
| --- | --- |
| `npm run lint` | 通過。[日誌](../agent-logs/fw2-lint.log) |
| `npx vitest run --exclude "**/AgentRunner.test.ts"` | 單獨重跑通過，247 個檔案、2,156 通過、1 跳過。首次並跑時 `ToolsReferenced` 與 `StatusResume` 逾時。[重跑](../agent-logs/fw2-tests-isolated.log) · [首次](../agent-logs/fw2-tests.log) |
| `npm run build` | 通過。初始 JavaScript gzip 388.4 kB，預算 388.5 kB。[日誌](../agent-logs/fw2-build.log) |
| `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1` | 通過。遊戲時間 0.52 → 4.70 秒，頁面錯誤 0，WebGL context 還原成功。觸控對位最大偏差 0.116 px。[日誌](../agent-logs/fw2-smoke.log) |
| `npm run perf:guard` | 通過。2.5D 無光與有光各六張逐像素零差異。五地形的效能比為 0.99～1.00，門檻 1.15。[日誌](../agent-logs/fw2-guard.log) |
| `npm run perf:fidelity` | 通過。2.5D 六張皆為逐像素零差異。[日誌](../agent-logs/fw2-fidelity.log) |
| `npm run r3d:fxtone-check` | 退出 1，增益 0.01478，開／關彩度 0.29413／0.27935，多出的 44 次 draw calls 等於 44 個 ADD／SCREEN 段，FBO／RBO 為 21／1。[新版](../agent-logs/fw2-tone.log) · [上一版重跑](../agent-logs/fw2-tone-prior.log) · [歷史 main](../agent-logs/sf-main-tone.log) |
| `npm run r3d:unit-washout` | 退出 1。三個有上限的場景洗白值都是 0.000。無上限組最高 0.000，未觸發洗白前提。歷史 main 的無上限組最高 0.053，也未達前提。[新版](../agent-logs/fw2-wash.log) · [歷史 main](../agent-logs/sf-main-wash.log) |
| `npm run knip` | 退出 1。1 個檔、6 個 export、8 個型別，逐項與上一輪相同。[本輪](../agent-logs/fw2-knip.log) · [上一輪](../agent-logs/sf-knip.log) |
| `git -c safe.directory=C:/Git/_wt_lava-top diff --check` | 通過。 |

Windows WMI 拒絕啟動背景程序，repo runner 自動改用 `spawn`，各項均已取得退出碼。
