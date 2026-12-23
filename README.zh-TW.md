<div align="center">

# TACTICAL.OS

**遊戲企劃做的六角戰棋模擬器，在瀏覽器裡驗證戰鬥設計。**

[English](README.md) · **繁體中文**

[![線上開啟](https://img.shields.io/badge/線上開啟-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

![森林地形的一場戰鬥](docs/readme/hero.jpg)

</div>

## 這是什麼

TACTICAL.OS 是六角格自走戰棋的戰鬥引擎：搭好戰場、改數值、讓兩隊 AI 打一場，看結果和設計想的一不一樣。

全部在瀏覽器裡跑，不用安裝、不用帳號、沒有後端。打開就有一場展示戰鬥在打。

**[點這裡開啟](https://avalon-ash.github.io/Group-Battler-FFT-Final/)**，電腦或手機都可以，瀏覽器要支援 WebGL 2。

<div align="center">

<img src="docs/readme/battle-ice.jpg" alt="冰原地形的一場戰鬥" width="64%"> <img src="docs/readme/phone-1.jpg" alt="手機直向" width="17%"> <img src="docs/readme/phone-2.jpg" alt="手機直向" width="17%">

</div>

## 模式

| 模式 | 內容 |
| :-- | :-- |
| **展示** | 打開就開始。AI 在隨機地圖上對打，兩隊對戰或大逃殺，導播自動選主角、切鏡頭。 |
| **編輯** | 進來時已經發好一組陣容，可以清空自己擺。放單位與障礙物，選地形與六角方向，再開打。 |
| **PLAY** | 選一個職業與四個技能，操作一名主角，其他人都是 AI。用來確認同一套戰鬥換成玩家視角也成立。 |
| **縮圈** | 預設開啟、可以關掉的規則：地圖從邊緣往內崩落，站在崩落格上的單位出局。三隊以上就是大逃殺。 |
| **回放** | 每一場都記下開戰快照、種子與指令。在編輯模式的結算畫面可以重播或存成檔案，存下的檔案從選單載入。 |

## 給企劃的工具

- **單位檢視**：改任何單位的 HP、MP、職業、體型與四個技能槽。
- **技能資料庫**：改了技能，正在打的這一場馬上生效。換新戰場會保留；重新開始同一場，會回到它開戰時的數值。
- **行為樹檢視**：看單位目前的 AI 模式、為什麼切換、哪些節點正在執行。
- **戰鬥紀錄**：每一筆事件都有時間，可依事件類型與陣營篩選，並匯出 JSON。
- **播放控制**：暫停，或用 0.1 到 5 倍速播放。

## 職業與技能

共 **170 招**：兩個陣營 × 五個職業，各有普攻、主動技、奧義與機動技。每個單位帶四招。

| 職業 | 定位 | 特色機制 |
| :-- | :-- | :-- |
| TANK | 前排承傷 | 嘲諷、護盾、反射、擊暈、鉤鎖 |
| WARRIOR | 近戰輸出 | 處決、破甲、吸血、突進 |
| RANGER | 遠程輸出 | 陷阱、危害區、貫穿、緩速、致盲 |
| MAGE | 爆發法傷 | 範圍技、彈跳、換位、恐懼、變形 |
| SUPPORT | 輔助治療 | 治療、護盾、無敵、驅散 |

一招技能就是一串動作，在出手、落點、每次命中、結束四個時機觸發。另有 9 種元素與 17 種狀態效果。

## 技術

| 層級 | 用了什麼 |
| :-- | :-- |
| 應用 | React 19、TypeScript、Vite |
| 渲染 | three.js：五種地形各有自己的光與天氣，加上陰影、環境遮蔽、泛光與調色 |
| 單位 | 20 個角色，先畫設定稿，轉成模型後把原畫貼回去，再用 Blender 綁骨架 |
| 特效 | 多數奧義與一部分小招在顯示卡上即時運算；其餘多是程式產生的零件，第一次用到時烘焙並快取 |
| 模擬 | 單位是純資料、亂數有種子，所以同一份回放每次打出來都一樣 |
| 測試 | Vitest、Playwright 介面測試、3D 畫面逐像素比對，以及 180 場模擬的平衡指紋 |
| 部署 | GitHub Pages |

借用的素材與套件都列在 [CREDITS.md](CREDITS.md)。

## 本機執行

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint       # 型別檢查
npm run test:fast  # 單元測試
npm run build      # 正式建置，輸出到 dist/
```

需要 Node 22（22.12 以上）或 24。完整的 `npm test` 還需要 Windows 與 Microsoft Edge。

網址參數：`?perf` 顯示效能面板，`?mute` 關閉音訊。

## 架構摘要

- **單一真相來源**：單位狀態放在 `Agent`，是純資料。渲染與介面只讀；介面只經 `UICommandSystem` 寫入。
- **一個欄位一個寫入者**：每個狀態欄位只屬於一個系統。要改別的系統的狀態，呼叫它開的 API。
- **一份座標協議**：`engine/renderers/RenderSpec.ts` 定義所有繪製物的層序、排序鍵與錨點。
- **導播與鏡頭分開**：一個決定拍誰，一個負責平滑移動。

決策都記在 [`docs/adr/`](docs/adr/README.md)，包含後來推翻的。

## 開發方式

這個專案由遊戲企劃主導，程式由 AI 代理撰寫。企劃定義資料結構與系統邊界，代理實作，再用模擬器驗證戰鬥手感對不對。代理遵守的規則寫在 [`AGENTS.md`](AGENTS.md)。

## 授權

保留所有權利，見 [LICENSE](LICENSE)。第三方素材與套件依各自的授權。

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
