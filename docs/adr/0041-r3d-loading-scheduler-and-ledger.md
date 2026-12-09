# 0041 新渲染器的載入流程：排程器、記憶體帳本、先淘汰再配置

狀態：採用
日期：2026-12-02

## 背景

新渲染器（`?r3d=1`）在 iPhone 14 Pro 上閃退（Safari「重複發生問題」，沒有 context 遺失）：12-02 凌晨 `efe52460` 跑最重回放第 3 段時當掉，引擎只比前一晚五段都沒當的 `c4558e1c` 多了 MSAA 預設值與量測旋鈕；上午 `c918b5c8` 在進頁後幾秒內當掉。顧問、Codex（`gpt-6.1-sol`）、Neon（`gemini-4-neon-high`）三方各自讀碼，結論一致：沒有單一壞掉的 commit，是分頁記憶體上限（jetsam）被載入期的尖峰頂破。使用者 12-02：「這樣看起來很單純是沒做 loading 流程……現在是一次塞爆。理論上應該是依序或安全的可以併發一起。」

讀碼查到的（三份報告存在 feat/r3d-bridge 分支的 render-arch 診斷資料夾：crash-rootcause-codex、crash-rootcause-neon）：

- 沒有載入階段：零件圖第一次畫到才烘、橋第一次用到才上傳、單位模型被問到才非同步載入、著色器第一次畫到才編譯。
- `VFXPartStore` **先烘新的、才淘汰舊的**；淘汰與 `clear()` 不把畫布歸零（`SpriteAtlasStore` 為了 WebKit 有歸零）；sprite 被粒子、`ShieldPainter`、投射物外觀快取長期持有，至少四處直接讀 `frames[]`。
- `BridgeTextures` 以來源畫布當鍵，閒置 600 幀才釋放，和零件快取各管各的上限。
- `UnitModelStore` 對每個新模型直接 `loadAsync`，沒有併發上限；下載、解碼、骨架複製、合併、圖集上傳交錯。
- 桌機替身的記帳在開打 30 秒內爬到 410 MB 後持平。

## 決定

1. **不變式**：非同步資產分兩段，抓檔（網路）與處理（解碼、合併、上傳、釋放來源）。處理同時只有一件；「在抓」加「抓好等處理」不超過 `R3D_LOAD.MAX_FETCH`。所以載入期的峰值＝常駐＋一件資產的暫存。排程器是 `engine/render3d/loading/LoadScheduler`，同一個 key 只跑一次，一件失敗不擋後面的。新渲染器的非同步資產只經它載入（單位模型改成自己抓檔、`parseAsync`，不用 `loadAsync`）。
2. **一本帳**：`engine/render3d/loading/LoadLedger` 記新渲染器持有的 CPU 來源與 GPU 副本，上限沿用過關表的換場峰值（`R3D_LOAD.PEAK_BYTES`，192 MiB）。要配置前 `makeRoom`：放得下就過；放不下依登記順序叫各擁有者淘汰（擁有者自己 `remove`，帳本是唯一的真相）；淘汰完還放不下就記一次降級、回 false，不硬塞。暫存用 `beginTransient` 記。
3. **零件快取先淘汰再烘**：新零件的位元組在烘之前就算得出來（外框 × 倍率 × 影格數），先騰空間再建畫布。接了帳本時同樣先 `makeRoom` 再烘、烘完 `add`、釋放時 `remove`。帳本的介面 `MemoryLedgerSink` 定義在零件快取那一側（它在進入點，帳本在延後載入的區塊）。
4. **釋放就歸零，持有者不受影響**：淘汰、`clear`、改倍率釋放的畫布一律歸零（寬高設 0），並經 `onRelease` 通知（每張一次）。被淘汰但仍被持有的 sprite，讀 `frames` 時重新向快取取（重烘），不得拿到 0×0 的圖；各 painter 不改。
5. **畫家橋隨來源釋放**：`Render3D` 把 `vfxPartStore.onRelease` 接到 `BridgeTextures.release`，對應貼圖立刻丟掉；通知點只有這一處。閒置 600 幀的規則留給零件以外的來源圖。
6. **同步工作不延後**：零件 `get()` 與橋的 `get()` 是同步契約，painter 當下就要結果（painter 不重寫，ADR 0039）。超出預算時只能降級並計數，不能回空或延到下一幀。
7. **必備清單、閘門、著色器暖機、換場先放後載、新渲染器不載舊 store** 是同一套流程的後兩步（L2、L3），各自的未定問題在下面「後果」。

L0（本檔、型別殼、紅色驗收）由主席做；L1（第 1～5 條）、L2、L3 依序派。驗收：`tests/LoadLedger.test.ts`、`tests/LoadScheduler.test.ts`、`tests/LoadReleaseContract.test.ts`。

## 放棄的做法

- **只把淘汰的畫布歸零**（Neon 報告的修法 1）：持有者會畫出空白，舊管線保真基準會變、橋會拿 0×0 的來源建貼圖。改成第 4 條。
- **把 `TEXTURE_IDLE_FRAMES` 從 600 降到 120**：仍是猜的時間，不是跟著來源走；第 5 條讓它不需要。
- **用 three 的 `LoadingManager`**：只計數、不限併發，也不記記憶體；自己寫的排程器很小，放在延後載入的區塊不佔進入點。
- **再量一次找是哪個 commit**：三方讀碼都判斷是機率性的上限問題；使用者 12-02 停掉手機量測（「再測沒意義」）。
- **拿掉單位的出生淡入**：40 隻同幀切透明會多編一套著色器，但第 7 條的暖機把不透明與透明兩種變體都先編好，涵蓋它。

## 後果

- 進入點只多 `VFXPartStore` 的一小段；排程器與帳本在 `Render3D` 延後載入的區塊。
- 單位模型上傳後保留 CPU 端的圖：context 還原時 three 要拿它重傳（`runtime-smoke` 驗還原）。壓常駐量時再議。
- 被持有的 sprite 在快取塞滿時會反覆重烘（抖動）；降級計數看得到，真的發生時再定持有者的規則。
- **還沒定**（L2）：零件規格能不能在開打前從技能資料列舉（覆蓋率決定預載還是串流）；閘門擋在哪裡才不讓模擬依賴表現層（ADR 0027）；串流路徑每幀的上限。
- 行程層級的記憶體沒量過，帳本記的只是貼圖與畫布。流程做完手機若還會當，下一個槓桿是壓常駐量（零件影格數、單位圖集、後製緩衝的模板與泛光層數），不是再調順序。
- 上實機的過關條件（使用者 12-02）：連續 3 次冷啟動（每次開新分頁，從載入到打完最重回放）都不當。

## 證據

- `engine/renderers/vfxparts/VFXPartStore.ts`（`get` 先 `bake` 後淘汰）、`engine/render3d/bridge/BridgeTextures.ts`（`TEXTURE_IDLE_FRAMES`）、`engine/render3d/scene/units/UnitModelStore.ts`（`loadAsync`）、`engine/renderers/units/SpriteAtlasStore.ts`（歸零的前例）。
- 持有 sprite 的地方：`engine/presentation/vfx/state.ts`（`part`、`beamEnd`）、`engine/renderers/status/painters/ShieldPainter.ts`、`engine/presentation/vfx/renderers/painters/ProjectilePartPainter.ts`；直接讀 `frames[]`：`PartPainter.ts`、`ProjectilePartPainter.ts`、`engine/renderers/vfxparts/TrailStreak.ts`、`placePart`。
- 時間線與三方報告：feat/r3d-bridge 分支 render-arch 診斷資料夾的 post-iphone、soak-iphone、memory-desktop、crash-rootcause-codex、crash-rootcause-neon；開案書是同分支 render-arch 的 loading。
