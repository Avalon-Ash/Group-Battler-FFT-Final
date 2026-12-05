<div align="center">

# TACTICAL.OS — Group Battler FFT

**一套以企劃為主導的自驅動戰術模擬引擎**  
Vite 6 + React 19 + TypeScript｜GitHub Pages 全球即時部署

[![Play Online](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

![TACTICAL.OS Gameplay](https://github.com/user-attachments/assets/a38770c9-05c8-4c21-ac86-c1da71650f45)

</div>

---

## 這是什麼

TACTICAL.OS 是一套可在瀏覽器中執行的 **5v5 Hex 戰術設計驗證平台**。核心目標不是「做出一款遊戲」，而是讓企劃在不依賴工程資源的情況下，自行建構戰場、調整參數、即時觀察 AI 決策行為，並透過戰鬥 LOG 驗證設計是否符合預期。

這個工具誕生的原因：**企劃需要一個不依賴工程資源就能驗證戰鬥手感的環境。**

---

## 這套工具能驗證什麼

### 展示模式（開機自動啟動）

開機即進入展示模式，引擎將自動生成地形、隨機配置圖場，並由兩隊 AI 開始戰鬥。`DirectorSystem` 依單位正在做的事排分選出主角，鏡頭框住主角和它的目標，依兩者距離切特寫、中景、全景，全程以「觀眾視角」自動播出。

### PLAY 模式（主畫面的 PLAY）

選一個職業與四個技能槽（可留隨機）當主角，自動佈陣後開打：其他隊友與敵人都是 AI。點地面移動、點敵人攻擊；按技能鈕（或 1～4）時間會放慢，戰場標出可選目標，點目標施放；S 停下、空白鍵暫停、Esc／右鍵取消。主角沒有指令時原地堅守，被打就反擊攻擊者；倒下後可以觀戰到結束。打完顯示勝負，可以再來一場或回主畫面。設計見 `docs/plans/play-mode.md` 與 `docs/adr/0025-play-mode-and-aim-slowdown.md`。

### 回放

每一場都記錄「開戰快照＋種子＋開戰後的指令」，結算畫面可以回放這一場或存成檔案，系統選單可以載入回放；網址加 `?replay=<檔名>` 開機直接播 `public/replays/` 裡的檔案。

### 戰場編輯器（`MapEditorToolbar`）

點選進入遊玩模式後，可切換至戰場編輯狀態，操作包含：

- 在區格上放置 / 刪除藍、紅兩隊單位
- 放置不同類型的障礙物
- 自定義地圖大小與 Hex 排列方式
- 隊容確認後點擊一鍵啟動 / 重置戰鬥

### 單位調整（`UnitInspectorBody` + `UnitStatusTab`）

在編輯模式下點選任意單位，可即時調整：

- HP / MP / 移動速度等基礎數值
- 職業類型（TANK / WARRIOR / RANGER / MAGE / SUPPORT）
- 攜帶技能組（BASIC / ACTIVE / ULT / MOBILITY）
- 技能屬性：元素、範圍、冷卻、控場類型與持續時間

### 技能資料庫（`SkillDbTab`）

全域技能資料庫可即時編輯。支援 19 種狀態（控場與增減益）、9 種元素屬性、多種彈道軌跡與範圍技能參數。對技能的任何調整將在下一場戰鬥中直接生效，不需重新建置場景。

### 時間流速控制（`PlaybackHUD`）

戰鬥進行中可即時調整時間流速（支援慢動作至 4× 加速）。慢動作後可仔細觀察單位在關鍵幀的決策行為，找出設計盲點。

### 大逃殺縮圈（`ZoneSystem`）

可在 `SystemMenu` 開啟縮圈模式（預設開啟）並設定每輪倒數秒數。  
地塊站不下所有活人，或只剩少數人在很小的地上時進入背水一戰：地圖不再縮小，打到剩一方。陣營數 3 以上時，大招與主動技能跨職業與隊伍隨機抽，普攻照職業，血量差距減半。
系統以 Flood-fill 從地圖邊界往內計算每格深度，倒數結束後最外層網格依序崩落。  
站在崩落格上的單位隨地板墜入虛空出局，並觸發完整的死亡特效管線。  
最終圈進入隨機格子模式，逐格縮減至設定的最小安全格數。

### AI 行為樹透明化（`BehaviorTreeWindow`）

戰鬥進行中點選任意單位，可即時查看 AI 的狀態拓樸：狀態機在幾個模式之間切換（接敵、交戰、逃離、被困、脫困、背水一戰…），每個模式一棵小樹。

- 顯示目前模式與最近的模式轉換，以及轉換的原因
- 目前模式那棵小樹的節點執行狀態（SUCCESS / FAILURE / RUNNING）即時標示
- 確認單位行為是否符合企劃意圖，而非「感覺上好像對了」

### 戰鬥 LOG 查核（`LogTab`）

完整戰鬥紀錄可依時間軸、事件類型、單位篩選。每個事件包含時間戳記、位置、行動類型與目標資訊，可用於驗證「單位在特定時間點對誰發動了什麼技能」此類設計問題。

### 導播監控（`DirectorMonitorHUD`）

即時顯示 `DirectorSystem` 目前的主角：血量、能量、交戰目標與 AI 執行流程，方便觀察導播選了誰、那個單位在做什麼。

### VFX 地圖（`VFXMapTab`）

特效展示庫：零件的實際烘焙縮圖、登記特效依前綴分組（發射器數與用到的零件），以及狀態零件。內容全部讀現行資料。

---

## 系統架構

整個引擎以 `GameEngine` 為核心，採 **單一真相來源（SSOT）** 原則設計。要改別的系統擁有的狀態，呼叫擁有者開的 API；`EventBus` 只做通知，模擬層不訂閱（`UI_COMMAND` 除外）。UI 只能透過 `UICommandSystem` 寫入引擎（`docs/adr/0027-direct-owner-calls-and-order-intake.md`）。

```
├── engine/
│   ├── game.ts              ← [Facade] 主引擎：系統整合與 tick 迴圈
│   ├── renderer.ts          ← [Facade] 渲染器根節點（持有 RenderPipeline、VFX、HUD）
│   ├── behaviorTree.ts      ← 行為樹框架（Selector / Sequence / Leaf）
│   ├── core/                ← 單位資料與跨系統共用件（指令、回放、快照、效果槽位）
│   │   └── Agent.ts         ← 單位實體（純資料：狀態、技能、AI 樹掛載點）
│   ├── ai/
│   │   ├── ModeMachine.ts       ← 狀態拓樸：依 data/ai_profiles.ts 的 AI_MODE_GRAPH 切模式
│   │   ├── BTRegistry.ts        ← 行為樹的條件與動作節點實作
│   │   ├── TargetingSystem.ts   ← 目標選擇與合法性判定
│   │   └── Pathfinder.ts        ← A* 路徑搜尋
│   ├── systems/
│   │   ├── grid.ts / map.ts     ← [Facade] 網格查詢、地圖資料（實作在 grid/、map/）
│   │   ├── combat/              ← 戰鬥：技能執行、傷害公式、彈道、施法、控場（combat.ts 為轉發 barrel）
│   │   ├── movement/            ← Hex 移動、逐幀位移、同格碰撞排解
│   │   ├── status/              ← 冷卻、持續效果、控場計時（效果槽位 agent.effects，規則表 data/status/effect_defs.ts）
│   │   ├── unit/RagdollFactory.ts ← Ragdoll 快照
│   │   ├── audio/AudioSystem.ts ← 遊戲事件 → 音效 Cue、BGM 切換
│   │   ├── ui/UICommandSystem.ts← UI 寫入引擎的唯一閘門（UI_COMMAND 事件）
│   │   ├── orders/OrderIntake.ts← 玩家指令的套用點（打斷前搖、停步、寫入指令）
│   │   ├── match/               ← 對局流程（展示回合、隨機戰場、PLAY）與佈陣
│   │   ├── agentManager.ts      ← 單位生命週期：生成、唯一死亡入口、死亡計時、回收
│   │   ├── ZoneSystem.ts        ← 大逃殺縮圈：Flood-fill 深度、地形崩落、墜落出局
│   │   ├── PhysicsSystem.ts     ← 物理積分：衝量、重力、自由落體
│   │   ├── HazardSystem.ts      ← 地面危機區域（毒、火、冰、重力）
│   │   ├── VictorySystem.ts     ← 勝負判定（含平局收尾）
│   │   └── BattleLogger.ts / AnnouncerSystem.ts ← 戰鬥紀錄 / 戰況播報
│   ├── presentation/            ← 表現層（模擬端不得 import，tests/LayerBoundary.test.ts）
│   │   ├── vfx/                 ← 特效系統：登記特效播放、零件粒子、光束、物理、天氣
│   │   ├── visuals/             ← 遊戲事件 → 特效／浮字對應、技能序列
│   │   ├── unit/UnitSystem.ts   ← 單位渲染提交
│   │   ├── AnimationSystem.ts   ← 動畫狀態推導（tick 最末層；外觀欄位在 agent.view）
│   │   ├── DirectorSystem.ts / CameraSystem.ts ← 導播決策 / 鏡頭執行
│   │   ├── DirectorRoster.ts    ← 導播排分清單（選主角）
│   │   ├── DirectorFight.ts / DirectorShot.ts ← 要框的那一對 / 景別與取景計算
│   │   ├── hud.ts               ← 浮動文字
│   │   └── DesignExporter.ts    ← 白皮書與座標規格下載
│   ├── renderers/
│   │   ├── RenderSpec.ts        ← 座標協議 SSOT：層序、sortBias、三種 Y、腳下高度、發射點／受擊點
│   │   ├── RenderPipeline.ts    ← 渲染主管線：提交、深度排序、分層繪製
│   │   ├── RenderQuality.ts     ← 品質階層與自動降階
│   │   ├── frame/UnitFrame.ts   ← 每幀一份單位繪製座標快照（所有渲染只讀它）
│   │   ├── GroundDrape.ts       ← 貼地／懸空平面的逐格鋪設（法陣、詠唱環不被前景誤蓋）
│   │   ├── vfxparts/            ← 六角零件：參數量化、烘焙、快取（VFXPartStore）、零件層繪製
│   │   ├── units/               ← 精靈單位（SpriteUnitRenderer、SpriteAtlasStore）、詠唱光環、AOE 預警、死亡
│   │   ├── grid/                ← 地形（烘焙快取）、格線疊層、危害（零件層）
│   │   ├── status/              ← 狀態零件層（腳下／身體／頭頂）、護盾稜柱
│   │   ├── hud/                 ← 血條（預烘焙 sprite）、量表、浮動文字
│   │   └── lighting/            ← WebGL2 打光與後製通道、GL 遮罩
│   ├── render3d/            ← 新的全 3D 渲染器（three.js，旗標 ?r3d=1；backend/、lighting/、scene/terrain/）
│   ├── graphics/            ← 程序化材質（materials/NoiseLib、MaterialPainter）、Token／環境 Sprite 工廠
│   ├── audio/AudioEngine.ts ← Web Audio 共享引擎（擁有者計數、BGM 請求序號、手勢與被打斷後喚醒）
│   ├── events/              ← EventBus、GameEventPool（事件工廠 createGameEvent，沒有物件池）
│   ├── math/                ← VisualMath（ISO 座標 SSOT）、PointerProjector（指標逆投影）、rng（可注入確定性隨機源）
│   └── physics/             ← 單位物理、碰撞
├── components/              ← React UI：GameCanvas、HUD、戰場編輯器、Inspector 分頁、視窗系統、展示頁
├── hooks/                   ← 引擎與 React 的接合層（useGameApp、useGameLoop、相機與輸入）
├── data/
│   ├── units/appearance/    ← 單位外觀 SSOT：精靈圖集對應、體型、影格選擇、死亡擊飛（deathMotion）
│   ├── skills/              ← 各陣營技能資料
│   ├── status/effect_defs.ts ← 狀態效果規則（極性、硬控、施加清洗）
│   ├── ai_profiles.ts       ← 行為樹定義（資料驅動）
│   ├── audio/               ← 音效 Cue 與 BGM 定義
│   ├── vfx/                 ← 特效登記（零件配方）、零件色階與參數（parts/）、投射物／危害／狀態零件表、光束樣式
│   └── scenes.ts            ← 場景主題（森林、冰原、熔岩…）
├── public/assets/           ← 精靈單位、障礙物／地表裝飾圖集、地形貼圖、音訊（授權見 CREDITS.md、docs/ASSET_LEDGER.md）
├── tests/                   ← Vitest 確定性單元測試
├── tools/                   ← UI e2e、效能量測與渲染保真腳本、特效截圖、批次對戰平衡模擬（balance/）、音訊預覽
├── types.ts                 ← 全域型別契約（VFX schema 另見 types/VFXSchema.ts）
├── constants/               ← 全域參數 SSOT，依領域分檔（geometry、combat、palette、units、hud、terrain、vfx、ui、render、lighting、audio、ai；新渲染器的 render3d）
├── constants.ts             ← 只轉發 constants/*.ts（import 一律從這裡；render3d 不經這裡，直接匯入）
└── .github/workflows/       ← GitHub Pages 自動部署
```

---

## 核心設計原則

### 1. SSOT（Single Source of Truth）
單位狀態集中在 `Agent`，渲染層與 UI 層**只讀取，不寫入**（UI 的修改經 `UICommandSystem` 提交）。
動畫狀態在 `tick()` 最後由 `AnimationSystem` 統一推導，確保視覺與邏輯一致。
參數與顏色在 `constants/*.ts`（依領域分檔），單位外觀在 `data/units/appearance/`，渲染器只消費資料、不定義資料。

### 2. 單一寫入者
每個狀態欄位只由一個系統寫入。例如死亡計時 `deathTimer` 與回收旗標 `fullyDead` 只由 `agentManager.updateDeathState` 寫入；曾經有兩個系統同時寫它，結果計時永遠歸零、死亡動畫從不播放。

### 3. Mutation Gate
核心屬性變更（HP、位置、狀態）透過系統入口執行。
地形造成的死亡（縮圈崩落、墜入深淵）不走傷害管線（屬於「地形判定」），但仍經過唯一的死亡入口 `agentManager.handleDeadState`，確保事件、地圖佔位、死亡演出都完整收尾。

### 4. Data Contract
`types.ts` 是整個系統的資料契約。TypeScript 靜態型別確保擴充時，介面斷層在編譯期就被捕捉。

### 5. Director-Camera 分離
`DirectorSystem` 負責**決策**（主角是誰、框多大），`CameraSystem` 負責**執行**（平滑插值、跟隨），兩者可各自調整。

### 6. 視覺管線：座標協議＋預烘焙零件
- **座標**：`engine/renderers/RenderSpec.ts` 是唯一的座標協議（層序、排序鍵、腳下高度、發射點＝受擊點＝投影中心）。單位座標每幀算一次放進 `UnitFrame`，狀態、HUD、護盾、光環都讀它，不各自算高度。`tests/CoordinateProtocol.test.ts` 以只減不增的基準擋住偏離。
- **特效**：所有技能特效、投射物、光束、詠唱光環、護盾、危害、狀態都是「六角零件」——參數量化後烘焙成 sprite 快取（`VFXPartStore`），執行期只做 `drawImage`／透明度／變換，不建漸層、不用 `shadowBlur`。色階依陣營×技能屬性（`data/vfx/element_ramps.ts`），不吃技能顏色字串；亮地表（冰、沙）上的加法零件有群系增益。
- **驗證**：`tools/vfx/fx-shot.mjs` 單一特效逐格截圖（可指定地圖）、`npm run verify:coords` 執行期座標守門（漂浮、下沉、閃爍、景深順序）、`npm run perf:fidelity` 像素保真。

---

## 技術棧

| 層級 | 技術 |
|------|------|
| 框架 | React 19 + TypeScript 5.8 |
| 建置 | Vite 6 |
| 測試 | Vitest 單元測試、Playwright（`playwright-core` + Edge）UI e2e 與渲染保真比對 |
| 渲染 | HTML5 Canvas 2D 畫世界（自製 2.5D Isometric 渲染器），打光開啟時之上有 WebGL2 打光與後製通道；新的全 3D 渲染器（three.js＋`postprocessing`，`engine/render3d/`）在旗標 `?r3d=1` 後面，功能還沒搬齊（進度見 `docs/plans/render-arch.md`；`docs/adr/0037-realtime-3d-world-renderer.md`） |
| 美術 | KayKit／Kenney 3D 模型預渲染的單位、障礙物與地表裝飾圖集，貼圖地形（CC0／CC-BY，見 `CREDITS.md`）；特效與天氣是程式烘焙的六角零件 |
| 音訊 | Web Audio（共享 AudioContext，事件驅動音效與 BGM） |
| AI 協作開發 | 企劃主導：設計決策 → AI 實作 → 模擬器驗證（見下方「開發協作」） |
| 部署 | GitHub Pages（CI/CD 自動化） |

---

## 職業與技能系統

技能資料在 `data/skills/`，共 **170 招**：紅藍兩陣營 × 5 職業，每個職業 BASIC 5、ACTIVE 5、ULT 5、MOBILITY 2。每個單位帶 4 個槽（ULT／ACTIVE／BASIC／MOBILITY），各從自己職業的池子抽一招；大逃殺的 ULT、ACTIVE 改從全職業抽，MOBILITY 一定是自己職業的（它是職業定位）。

| 職業 | 定位 | 特色機制 | 機動技（MOBILITY） |
|------|------|----------|--------------------|
| TANK | 前排承傷 | 嘲諷、護盾、反射、擊暈 | 鉤鎖拉人、震退貼身敵人 |
| WARRIOR | 近戰輸出 | 處決、破甲、吸血、閃現突進 | 突進、飛爪拉人 |
| RANGER | 遠程輸出 | 陷阱與危害區、貫穿、緩速、持續傷害、致盲 | 後躍脫離、擊退 |
| MAGE | 爆發法傷 | 範圍技、彈跳、易位、恐懼／變形／放逐 | 閃現脫離、斥力推開 |
| SUPPORT | 輔助治療 | 治療、護盾、無敵、驅散、以血換療 | 震波推開、後撤 |

技能是四個時機的動作清單（設計見 `docs/SKILL_PIPELINE_DESIGN.md`）：

| 時機 | 動作 |
|------|------|
| `onCast` 出手 | 突進、閃現、後撤 |
| `onImpact` 落點 | 危害區（火、冰、毒、重力；可做成陷阱） |
| `onHit` 每個命中目標 | 19 種狀態、吸血、燒魔、處決、穿透、彈跳、貫穿直線、換位等 17 種動作 |
| `onEnd` 結算後對自己 | 狀態 |

另有 9 種元素屬性、20 種彈道外觀（6 種形狀、4 種飛行軌跡）；12 招奧義是多段命中（4 或 8 段）。AI 依技能的意圖（突進、拉人、推開、脫離）與施放條件挑招。

---

## 本地執行與測試

```bash
npm install          # 安裝依賴
npm run dev          # 開發伺服器 http://localhost:3000
npm run lint         # TypeScript 靜態檢查（0 errors）
npm test             # 單元測試
npm run build        # 生產環境打包（dist/）
npm run e2e:ui       # UI e2e（無頭 Edge）
npm run perf:guard   # 渲染保真與效能回歸檢查（改渲染時必跑）
npm run balance:sim  # 雙陣營批次模擬（技能與勝率）
npm run balance:mobility # 機動技位移、落點與墜落死的實戰驗收
npm run balance:idle # AI 發呆、繞圈、職業勝率（--scenario=TEAMS|MELEE|ROYALE|TANK_ROYALE）
npm run verify:coords # 執行期座標守門（加 --order 跑景深順序預言）
npm run perf:frames  # 真實幀間隔（平穩戰鬥／特效壓力／展示，2560×1440，請放在高更新率主螢幕）
```

網址參數：`?perf` 顯示效能 HUD（含尖峰記錄），`?mute` 關閉音訊。

> **注意**：本專案為 100% 純前端客戶端應用，**不需**在本地設定任何 API Key 或後端服務。

---

## 開發協作（代理合約）

這個專案以 AI 代理協作開發，規則寫成「合約」檔案，**修改程式前請先讀對應的合約**：

| 檔案 | 給誰 | 內容 |
|------|------|------|
| `AGENTS.md` | 實作代理（IDE 的 Gemini 等） | 嚴格的架構不變式、禁止事項、Git 與測試紀律、驗證流程 |
| `CLAUDE.md` | 主代理（Claude Code） | 角色分工、少數鐵律、子代理與模型分級 |
| `.claude/agents/*.md` | Claude Code 子代理 | 搜尋／執行／審查三種子代理，各自鎖定模型與權限 |
| [交接](docs/HANDOFF.md) | 主代理 | 目前進度與等使用者回答的事。 |
| [待辦](docs/TODO.md) | 主代理 | 做法已定、還在排隊的事。 |
| [封存紀錄](docs/WORKLOG.md) | 主代理 | 查舊紀錄。新紀錄寫在提交訊息。 |
| `docs/*_AGENT_PROMPT.md` | 實作代理 | 單輪任務合約（合併後刪除，歷史在 git） |

分工：主代理負責設計、審查與合併；長時間的機械性實作交給實作代理，在獨立分支完成後由主代理審查 diff 並本機實跑驗證，經使用者同意才合併進 `main`。

---

## 關於這個專案的開發方式

這個專案由**遊戲企劃主導，以 AI 協作方式建構**。設計流程是：先定義資料結構與系統邊界，再由 AI 代理實作各子系統（早期以 Gemini／AI Studio，現在由 Claude Code 主導設計與審查、Gemini 負責實作），最後在模擬器中直接驗證戰鬥手感是否符合設計意圖。

這不是「工程師做了一個遊戲」，而是「企劃用可執行的系統來驗證設計決策」。

---

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
