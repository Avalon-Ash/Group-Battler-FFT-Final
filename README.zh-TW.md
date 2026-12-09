<div align="center">

# TACTICAL.OS

**企劃自己做的六角戰棋模擬器，在瀏覽器裡驗證戰鬥設計。**

[English](README.md) · **繁體中文**

[![線上試玩](https://img.shields.io/badge/線上試玩-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

![森林地形的一場戰鬥](docs/readme/hero.jpg)

</div>

## 這是什麼

TACTICAL.OS 是一款完全在瀏覽器裡跑的 5v5 六角格自走戰棋。做它的原因：企劃需要一個不必等工程資源，就能自己搭戰場、改數值、看 AI 打、對照設計的環境。

打開就是一場展示戰鬥。不用安裝、不用帳號、沒有後端。

**[點這裡試玩](https://avalon-ash.github.io/Group-Battler-FFT-Final/)**（電腦或手機都可以）。

<div align="center">

<img src="docs/readme/battle-ice.jpg" alt="冰原地形的一場戰鬥" width="64%"> <img src="docs/readme/phone-1.jpg" alt="手機直向" width="17%"> <img src="docs/readme/phone-2.jpg" alt="手機直向" width="17%">

</div>

## 可以玩什麼

| 模式 | 內容 |
| :-- | :-- |
| **展示** | 開機自動開始。兩隊 AI 在隨機地圖上對打，導播自動選主角、切鏡頭。 |
| **PLAY** | 選一個職業與四個技能，操作一名主角，隊友與敵人都是 AI。瞄準技能時時間會放慢。 |
| **大逃殺** | 地圖從邊緣往內崩落，站在崩落格上的單位出局。支援三個以上陣營。 |
| **回放** | 每一場都記下開戰快照、種子與指令。可以重播、存檔，或用 `?replay=<檔名>` 直接播放。 |

## 設計工具

- **戰場編輯器**：放單位與障礙物、設定地圖大小與六角方向、一鍵開打或重置。
- **單位調整**：改任何單位的 HP、MP、速度、職業與四個技能槽。
- **技能資料庫**：即時編輯技能，下一場戰鬥直接生效，不用重新建置。
- **行為樹檢視**：看單位目前的 AI 模式、為什麼切換、哪些節點正在執行。
- **戰鬥紀錄**：依時間、事件類型、單位篩選每一筆事件。
- **時間流速**：慢動作到 4 倍速。
- **導播監控與特效地圖**：看導播正在跟誰，以及瀏覽所有烘焙好的特效零件。

## 職業與技能

共 **170 招**：兩個陣營 × 五個職業，各有普攻、主動技、奧義與機動技。每個單位帶四招。

| 職業 | 定位 | 特色機制 |
| :-- | :-- | :-- |
| TANK | 前排承傷 | 嘲諷、護盾、反射、擊暈、鉤鎖 |
| WARRIOR | 近戰輸出 | 處決、破甲、吸血、突進 |
| RANGER | 遠程輸出 | 陷阱、危害區、貫穿、緩速、致盲 |
| MAGE | 爆發法傷 | 範圍技、彈跳、換位、恐懼、變形 |
| SUPPORT | 輔助治療 | 治療、護盾、無敵、驅散 |

技能是四個時機（出手、落點、每次命中、結束）的動作清單，另有 19 種狀態與 9 種元素。

## 技術

| 層級 | 技術 |
| :-- | :-- |
| 應用 | React 19、TypeScript、Vite |
| 渲染 | 自製 2.5D 等距渲染器（Canvas 2D），上面再加一層 WebGL2 打光與後製 |
| 特效 | 程式產生的六角「零件」烘焙成圖，執行時只做 `drawImage` |
| 美術 | 單位與場景物件由 KayKit、Kenney 的模型預先渲染（CC0／CC-BY，見 [CREDITS.md](CREDITS.md)） |
| 音訊 | Web Audio |
| 測試 | Vitest、Playwright 介面測試、像素保真與效能守門 |
| 部署 | GitHub Pages |

世界預設用全 3D（three.js）渲染；`?r3d=0`（或 DISPLAY 視窗）切回 2.5D Canvas 渲染器，WebGL2 不可用時自動退回 2.5D。兩種渲染器並存。

## 本機執行

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # 型別檢查
npm test         # 單元測試
npm run build    # 正式建置，輸出到 dist/
```

網址參數：`?perf` 顯示效能面板，`?mute` 關閉音訊。

## 架構摘要

- **單一真相來源**：單位狀態放在 `Agent`，是純資料。渲染與介面只讀；介面只經 `UICommandSystem` 寫入。
- **一個欄位一個寫入者**：每個狀態欄位只屬於一個系統。要改別的系統的狀態，呼叫它開的 API。
- **一份座標協議**：`engine/renderers/RenderSpec.ts` 定義所有繪製物的層序、排序鍵與錨點。
- **導播與鏡頭分開**：一個決定拍誰，一個負責平滑移動。

決策紀錄在 [`docs/adr/`](docs/adr/README.md)。

## 開發方式

這個專案由遊戲企劃主導，程式由 AI 代理撰寫。企劃定義資料結構與系統邊界，代理實作，最後用模擬器驗證戰鬥手感對不對。代理遵守的規則寫在 [`AGENTS.md`](AGENTS.md) 與 [`CLAUDE.md`](CLAUDE.md)。

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
