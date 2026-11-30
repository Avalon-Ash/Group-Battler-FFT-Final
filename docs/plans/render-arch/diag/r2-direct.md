> 這份報告產生於獨立 clone `C:\Git\_wt_r3d_direct`（R2）；文中 `_wt_r3d_*/...` 開頭的路徑在那個 clone 裡，不在本分支。

# r3d-direct：直接提交實驗（exp/r3d-direct，未 commit）

目標：回答「危害區與一招奧義跳過記錄畫布、直接寫成 GL 實例」值不值得繼續。旗標 `?direct=`：不帶＝全開；`0`＝全關（對照）；`hazard,ult,light` 子集；`check`＝兩條路都跑逐筆比對。

## 做了什麼

1. 危害區直接提交（完成）。版面計算抽成共用的 sink（`HazardPainter.layout`、`placePart`、`layoutPartLayer`、`SurfacePainter.liquidPlacement`），Canvas 2D 與直接提交共用同一份，不會分叉。直接提交的紀錄用橋同一種 `BridgeFrame`，來源圖進圖集（`engine/render3d/direct/`），OVER／ADD 共用一個混合狀態（ADD 實例 mode=1），SCREEN 另一段。
2. 一招奧義直接提交（完成，但在這份回放幾乎量不到）：選 `rb_u2`（星墜）。原因：在 bench-40-ult 回放 80 個取樣中粒子取樣數最多（1463，次為 `mb_u5` 1031、`rr_u2` 980）。粒子用新欄位 `Particle.seqId` 辨識。
3. 事件光（完成，係數未調）：固定 4 盞無影點光（永遠在場景，intensity 0＝關，避免重編著色器），候選取自 `sprite.light` 加 lighter 的零件，按格合併、取最強、接最近舊槽、淡入淡出。

## 驗證

| 項目 | 指令 | 結果 |
| :-- | :-- | :-- |
| 逐筆比對 | `npm run perf:heavy -- --what=r3d-direct -- node _wt_r3d_direct/tools/ui-e2e/r3d-direct-check.mjs --sec=40` | GREEN：253,064 筆（危害 228,982、奧義 24,082）、1,752,346 個四邊形，筆數不符 0、欄位不符 0、最大幾何差 0、最大不透明度差 0 |
| lint／test | `npm run lint`、`npm test` | 通過（217 檔、1939 項；沒改既有測試） |
| build | `npm run build` | 通過，進入點 257.1 kB（預算 257.5） |
| 冒煙 | `node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1` | PASS |
| 橋擷取 | `npm run r3d:capture-check` | PASS（152,161 筆全對上） |

反向驗證（把直接提交的不透明度乘 0.5、確認工具變紅）：沒做。

## 數字（u40ult、手機條件 393x695 DPR3、CPU 降速 2 倍、內顯、同一趟交錯、`quality=0`）

指令：`npm run perf:heavy -- --what=r3d-direct -- node _wt_r3d_direct/tools/ui-e2e/r3d-direct-measure.mjs --variants=0,1,hazard,ult,light --reps=2 --sec=25 --warm=8`（原始 JSON `tools/ui-e2e/out/direct-measure/2026-11-30T17-14-34-283Z.json`）。舊管線 `lit=0` 的 FPS 來自同工具另一趟 `--variants=0,1,old`（11.5／12.7）。兩輪的數字以斜線分開，雜訊大，只在同一趟內比。

| 設定 | 繪製呼叫中位數 | capture ms | 橋同步 ms | 直接同步 ms | render（three 提交）ms | FPS | 貼圖＋renderbuffer 峰值 MB |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| direct=0（前） | 2532／2634 | 12.0／11.7 | 1.9／0.9 | 0.02 | 24.2／20.0 | 16.7／20.0 | 254.9／251.9 |
| direct=1（全開） | 2029／1889 | 9.2／7.8 | 1.1／0.6 | 0.29／0.13 | 20.7／15.1 | 19.7／26.2 | 275.6／270.3 |
| hazard only | 1865／1919 | 9.4／7.4 | 1.1／0.6 | 0.14／0.11 | 20.1／14.9 | 19.3／27.1 | 245.2／242.7 |
| ult only | 2523／2534 | -／10.3 | -／0.7 | -／0.01 | -／17.1 | 15.7／23.6 | -／271.4 |
| light only | 2513／2541 | 12.9／9.8 | 1.3／0.8 | 0.02／0.05 | 24.7／17.2 | 16.2／23.8 | 239.7／253.6 |
| 舊管線 lit=0（另一趟） | - | - | - | - | - | 11.5／12.7 | - |

重點：
- 危害區直接提交把繪製呼叫從約 2,550 降到約 1,900（約 -25%），capture 約 -3 ms，render 約 -4～5 ms，FPS 約 +16～35%（同一趟內）。
- 繪製呼叫離過關表（40 人 ≤ 140）還很遠：危害區之外的呼叫還有約 1,900。
- 圖集記帳峰值：全開約 +30 MB（2 頁 4096x1536，共 32 MB，275 MB，超過 192 MB 上限）；只開 hazard 時 1 頁，峰值在雜訊內沒變高（245）。
- 事件光自己不增加成本（雜訊內）；單獨開 light 沒有效果，因為候選取自直接提交的零件（要和 hazard 或 ult 一起開），已知設計限制。
- 穩態畫布上傳 0。
- 奧義那一招在這份回放的取樣窗只出現約 9 個四邊形：這輪量不到奧義的收益，結論不足。

## 畫面

`_wt_r3d_direct/docs/plans/render-arch/r3d-direct/u40ult_before.png`（direct=0）、`u40ult_after.png`（全開，4 盞光亮）、`u40ult_after_nolight.png`（hazard,ult，光關）。限制：沒有凍結在同一個 tick（`battleTime` 讀不到），是同一份回放在相近時間點的截圖，只能比大致外觀：火柱、液面、法陣位置與層次看起來一致；全開的版本腳邊有火光照亮鄰格地塊。逐筆等價靠 check 工具（欄位 0 差），不靠這些截圖。

## 和橋的外觀差異

- 直接提交那層整層畫在橋之前（renderOrder -1）：從前方格來的直立火焰可能被後方格的障礙物精靈蓋住，而原管線是畫在上面。危害的液面與地面層之間的相對順序保持原樣。
- 事件光係數沒調（`R3D_DIRECT.LIGHT`），強度、距離只是初值。

## 沒做完

- 反向驗證 check 工具。
- 同一 tick 的凍結對照圖；奧義施放瞬間的光開／關對照。
- 事件光的視覺調參與「遠處光穩定、前景遮擋」的專門驗證。
- 奧義收益量測（取樣窗內太少）；`r3d:drape-check`、`r3d:xray-check`、`perf:guard`、`e2e:ui:r3d` 沒跑。
- RenderSpec §15 與部分檔頭沒更新（直接提交層的繪製順序、事件光高度要補）。
- 圖集頁數預算與記憶體：全開比只開 hazard 多約 30 MB，常駐 128 MiB 那列放不下。
