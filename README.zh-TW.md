<div align="center">

# TACTICAL.OS

### 兩隊 AI、170 招，在一座邊打邊崩的雲海浮島上開戰。

<a href="https://avalon-ash.github.io/Group-Battler-FFT-Final/"><img src="docs/readme/hero.webp" alt="冰原浮島掉下最外圈，接著是三場戰鬥裡的血月、隕石、紅色巨眼與金色護罩" width="100%"></a>

[![看一場戰鬥](https://img.shields.io/badge/▶_看一場戰鬥-5fd7e6?style=for-the-badge&labelColor=0d1117)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

**給遊戲企劃用的戰鬥設計沙盒：讓兩隊 AI 自己打，邊看邊改數值。**

不用安裝、不用帳號，電腦手機都能開（瀏覽器要支援 WebGL 2）。

[English](README.md) · **繁體中文**

</div>

打開網頁，戰鬥已經在打了。每個單位自己挑目標、自己決定什麼時候放奧義，腳下快塌了會自己跑，鏡頭平常看著全場，有大招才推近。3D 畫面用 three.js 即時算出來。

## 50 招奧義

<img src="docs/readme/ultimates.webp" alt="六招奧義的施放畫面" width="100%">

<sub>上排是藍隊獅心騎士團：誓約勝利、時間停止、奧術漩渦。下排是紅隊灰燼軍團：毀滅隕石、猩紅血月、諸神黃昏。</sub>

## 地板會一圈一圈崩掉

<img src="docs/readme/collapse.webp" alt="兩隊在森林浮島上交戰，外圈一圈圈崩落" width="100%">

<sub>這段是加速播放。間隔可以調，也可以關掉。</sub>

預設每十秒崩掉最外圈，還站在上面的人一起掉下去。放三隊以上，就變成大逃殺。

## 20 個角色，兩支軍隊

<img src="docs/readme/cast.webp" alt="全部 20 個角色：上排藍色的獅心騎士團，下排紅色的灰燼軍團" width="100%">

坦克、戰士、遊俠、法師、輔助，每個職業都有男有女。每一個角色都從一張設定稿開始，轉成 3D 模型，再把原本的畫貼回身上。

## 邊打邊改規則

<img src="docs/readme/editor.webp" alt="戰鬥進行中，在視窗裡修改奧義的數值" width="100%">

一套戰鬥設計站不站得住腳，打一場就知道。開打之後還能直接改數值，下一次出手就用新的。

- **改任何一招**：威力、詠唱時間、消耗、冷卻、附帶的狀態。
- **看它為什麼這樣打**：行為樹會顯示單位現在在做什麼、是哪個條件讓它換了做法。
- **再打一次**：把一場存下來重播，同樣的種子、同樣的指令，打出來一模一樣。
- **放慢來看**：0.1 倍到 5 倍速，也可以暫停。
- **自己下場**：接手其中一名角色，看同一場戰鬥換自己來打是什麼感覺。

170 招全用同一套寫法，大到猩紅血月、小到一下普攻：在出手、落點、每次命中、結束這四個時機，各掛一串動作。戰場也能自己擺，有五種地形，障礙物和陣容隨你放。

## 一個企劃，加上一群 AI 代理

專案由遊戲企劃主導，程式由 AI 代理撰寫。企劃決定資料結構、劃清系統界線，再看著戰鬥跑起來，判斷打得對不對。代理有沒有改壞東西，靠兩道檢查抓：

- 180 場固定種子的戰鬥，結果要和先前記錄的一模一樣
- 7 個 3D 場景逐像素比對

代理遵守的規則寫在 [`AGENTS.md`](AGENTS.md)。到目前為止的 90 多份設計決策也都[留著紀錄](docs/adr/README.md)，包括後來推翻的。

## 想看細節的話

<details>
<summary><b>職業</b></summary>

| 職業 | 定位 | 特色機制 |
| :-- | :-- | :-- |
| TANK | 前排承傷 | 嘲諷、護盾、反射、擊暈、鉤鎖 |
| WARRIOR | 近戰輸出 | 處決、破甲、吸血、突進 |
| RANGER | 遠程輸出 | 陷阱、危害區、貫穿、緩速、致盲 |
| MAGE | 爆發法傷 | 範圍技、彈跳、換位、恐懼、變形 |
| SUPPORT | 輔助治療 | 治療、護盾、無敵、驅散 |

兩支軍隊的每個職業都有普攻、主動技、奧義與機動技，每個單位帶四招。另有 9 種元素與 17 種狀態效果。

</details>

<details>
<summary><b>技術</b></summary>

| 層級 | 用了什麼 |
| :-- | :-- |
| 應用 | React 19、TypeScript、Vite |
| 渲染 | three.js（WebGL 2）：五種地形各有自己的光與天氣，加上陰影、環境遮蔽、泛光與調色 |
| 特效 | 多數奧義與一部分小招在顯示卡上即時運算；其餘多是程式產生的零件，第一次用到時烘焙並快取 |
| 單位 | 設定稿轉成模型後把原畫貼回去，再用 Blender 綁骨架 |
| 模擬 | 單位是純資料、亂數有種子，所以同一份回放每次打出來都一樣 |
| 測試 | Vitest、Playwright 介面測試、3D 畫面逐像素比對，以及 180 場模擬的平衡指紋 |

</details>

<details>
<summary><b>程式怎麼分工</b></summary>

- **單一真相來源**：單位狀態放在 `Agent`，是純資料。渲染與介面只讀；介面只經 `UICommandSystem` 寫入。
- **一個欄位一個寫入者**：每個狀態欄位只屬於一個系統。要改別的系統的狀態，呼叫它開的 API。
- **一份座標協議**：`engine/renderers/RenderSpec.ts` 定義所有繪製物的層序、排序鍵與錨點。
- **導播與鏡頭分開**：一個決定拍哪裡，一個負責平滑移動。

</details>

<details>
<summary><b>在自己的電腦上跑</b></summary>

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint       # 型別檢查
npm run test:fast  # 單元測試
npm run build      # 正式建置，輸出到 dist/
```

需要 Node 22（22.12 以上）或 24。完整的 `npm test` 還需要 Windows 與 Microsoft Edge。

網址參數：`?perf` 顯示效能面板，`?mute` 關閉音訊。

</details>

## 致謝與授權

第三方素材與套件都列在 [CREDITS.md](CREDITS.md)。專案本身保留所有權利，見 [LICENSE](LICENSE)；第三方素材與套件依各自的授權。

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
