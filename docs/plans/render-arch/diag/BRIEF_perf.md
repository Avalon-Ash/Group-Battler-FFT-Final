# 新渲染器卡關診斷（只讀，兩位評審各自獨立作答）

無人值守：不要寫計畫、不要等確認、不要提問。現在就讀檔，把完整結果直接輸出在最後的回覆裡。
**只讀**：不准改任何檔案、不准跑瀏覽器量測（`perf:*`、`r3d:*`、`ios:sim`、e2e 都不跑）、不准結束任何行程。讀檔、列目錄、搜尋一律用檔案工具，不用終端機指令。

## 背景
專案把世界從 Canvas 2D 換成 three.js 的全 3D 即時渲染器（旗標 `?r3d=1`，分支 `feat/r3d-bridge`）。第 1～5 步做完、第 6 步（外觀）做到一半，然後固定回放量測發現**效能硬條件全紅**，而且第 4 步（畫家橋）做完時就已經紅了：

| 回放 | 繪製呼叫中位數（門檻） | 貼圖＋renderbuffer 峰值（上限 192 MB） | FPS |
| :-- | :-- | :-- | :-- |
| 20 人 | 451（90） | 179 | — |
| 40 人 | 1,037（140） | 220 | — |
| 40 人加奧義 | 2,472（140） | 240～256 | 內顯 23、RTX 4070 22（紅線 30），瓶頸在 CPU |

使用者認為**開案書本身可能有問題**；另外一天的量測就燒掉主代理大量額度。你的任務是獨立判斷：卡在哪、開案書錯在哪、接下來怎麼走最省。

## 要讀的（依重要性）
- 交接現況：`docs/HANDOFF.md` §2 的「0. 換架構」整節
- 開案書與架構：`docs/plans/render-arch.md`、`docs/plans/render-arch/ARCHITECTURE.md`、`docs/plans/render-arch/MEASUREMENT.md`（過關表、§9 閘門）
- 決策：`docs/adr/0035`～`0040`
- 量測：`docs/plans/render-arch/measure-fixed-replays.md`、`measure-cpu-breakdown.md`、`bridge-measure.md`
- 現行計畫草稿：`docs/plans/render-arch/bridge-batching.md`
- 程式：`engine/render3d/**`（尤其 `bridge/`、`scene/units/`、`backend/`）、`engine/renderers/bridge/**`、`engine/renderers/lighting/MaskRecorder.ts`、`MaskStream.ts`、`engine/renderer.ts`
- 歷程（需要時）：`docs/archive/WORKLOG.md` §2 EM～EW

## 要回答的
1. **根因**：繪製呼叫、CPU、記憶體三項各自的主要來源，用程式碼位置佐證（檔案:行號）。
2. **開案書的問題**：架構選擇（尤其「painter 不重寫、經畫家橋記錄成 GL 四邊形」）、過關表門檻、步驟順序（外觀排在效能前、固定回放到第 4 步後才量）裡，哪些是根本錯誤、哪些只是執行問題。要明確說「ADR 0040 的三包做完能不能過關」，依據是 `measure-cpu-breakdown.md` 的上限（只做合批約 32 FPS、整個橋不跑 49）與單位側約 145 次繪製。
3. **替代路線**：至少比較兩條（例如照 ADR 0040 繼續；高頻 painter 改寫成原生 GL／instanced 系統、只留低頻的走橋；或其他你認為更好的），每條寫：預期效果（有依據的數字或明說是推測）、工作量、風險、要推翻哪幾條 ADR。
4. **量測流程**：為什麼量測這麼貴（看 MEASUREMENT.md 與量測報告的流程），提出更省的流程（例如什麼量測可以由便宜的代理或腳本跑、主代理只看哪幾個數字）。
5. **建議**：你推薦的下一步，排成 3～6 個包，每包寫目標、檔案範圍、可跑的紅色驗收、建議執行者等級（主代理／中階／低階）。

## 輸出格式
- 繁體中文，markdown，總長 ≤ 2,500 字。
- 每個結論標 **[已查證]**（附檔案:行號或文件章節）或 **[推測]**。數字只引用 repo 裡查得到的，不自己編。
- 最後一節「阻礙」：缺檔、讀不到、看不懂的地方照實寫，不要略過。
