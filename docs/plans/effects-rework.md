# 特效重做：研究結論與做法（2026-12-26）

使用者 12-26：「你是不是應該先上網研究不是一直硬幹」「擋路的都拆掉」。這份是動手前的研究。第 1 塊（貼地特效）12-26 做完，和這裡寫的做法不同的地方以 [ADR 0085](../adr/0085-one-ground-kind-per-hex.md) 為準，數字在 [phone-perf §14](phone-perf.md)；第 3 塊（地面花紋烘貼圖）查過不做，理由在同一節。下面的數字都是別人的，除非寫明是我們量的。

## 結論

1. **引擎留著，畫法換掉。** three.js 的 `WebGLRenderer` 撐得住我們的量，拖慢的是沿用 2D 時代的特效畫法。
2. **不換 WebGPU。** three 的 WebGPU 版每次繪製的主程式成本是 WebGL 版的兩倍多，手機案例試過又換回來。
3. **要換的三塊**，照效果排：
   1. 貼地特效：不再「每個特效 × 每一格」各貼一片。格子標示、火場毒池、預警範圍改成每格一筆資料，由地面自己畫；圓環、法陣用共用的實例池。
   2. 重複的狀態、火花、光環：出生時送一次資料，之後由顯示卡照時間算位置與影格。
   3. 不會動的地面花紋：換地圖時烘成貼圖，每幀只取樣。

## 我們現在（自己量的）

- 40 隻加奧義一幀 3645 片特效，貼地的（危害、鋪設、格子標示）佔 2898 片（80%）；40 隻 2097 片裡佔 1546 片（74%）。
- 鋪設（`BridgeDrape`）是每個成員乘上每個蓋到的格，各複製一份再裁成六角。
- 記錄加排成頂點：40 隻約 1.5 毫秒，加奧義約 2.3 毫秒。整包特效關掉，主程式省 2.1～2.5 毫秒。
- 40 隻時主程式與顯示卡都約 4.4 毫秒，要一起減（[phone-perf §13](phone-perf.md)）。

## 別人怎麼做（標「核對」的是主席自己打開原文看過數字）

| 出處 | 做法與數字 |
| :-- | :-- |
| [Last Stand](https://www.neolisk.blog/posts/2026-12-06-last-stand-a-browser-arpg-on-its-own-engine/)（核對） | 最接近的網頁遊戲。預警、震波、圓環改成共用的實例池，粒子放顯示卡。離開 three 自寫 WebGPU 引擎後，4070 Ti 同一場 31.6 → 11.7 毫秒（約 85 FPS）。 |
| [英雄聯盟的繪製流程](https://www.riotgames.com/en/news/trip-down-lol-graphics-pipeline)（核對） | 靜態物件的影子預先烘進貼圖；射程圈是疊在地面上的簡單平面；戰爭迷霧是 128×128 的格資料放大成貼圖，地面取樣；一隻英雄約 6300 個三角形。 |
| [Catlike Coding 六角地形](https://catlikecoding.com/unity/tutorials/hex-map/part-20/) | 每格的狀態放一張資料貼圖，地面著色器用格的編號查。 |
| [Far Cry 5 地形演講](https://media.gdcvault.com/gdc2018/presentations/TerrainRenderingFarCry5.pdf) | 地表材質、道路、貼花合成到貼圖，畫的時候只取樣。 |
| [Niagara 輕量發射器](https://dev.epicgames.com/documentation/unreal-engine/niagara-lightweight-emitters-overview)、[GDC 百萬粒子](https://media.gdcvault.com/gdc04/slides/building_a_million.pdf) | 無狀態粒子：位置、大小由出生資料與時間直接算，主程式平時不更新。 |
| [五引擎對比](https://github.com/endel/webgpu-webgl-benchmarks)（核對） | M1 Pro、60 FPS 的上限：three 合批物件 12.3 萬、骨架角色 545。獨立物件 WebGL 版 9100、WebGPU 版 2500。 |
| [繪製成本對比](https://github.com/mvaligursky/web-engines-compare/blob/main/results/2026-10-01/README.md)（核對） | RTX 2070，每次繪製的主程式微秒：three WebGL 2.10、WebGPU 4.68；PlayCanvas 1.66、1.22。 |
| [Destruction Cars](https://blitzwreck.com/devlog/destruction-cars-why-we-stayed-on-webgl/)（核對） | iPhone 15 Pro Max：兩種都約 60 FPS，WebGPU 主程式多 1.5～1.7 倍、第一幀 6～13 秒，最後留在 WebGL。 |

**沒有找到**任何公開的網頁遊戲，在 4070、1440p、幾十個角色加大量特效時跑到 240 FPS，也沒有 iPhone 14 Pro 跑到 60 的同類案例。

## 看過、先不做

- WebGPU：上面的理由。等 three 的每次繪製成本追上再看。
- 換 PlayCanvas：每次繪製較省，但我們的瓶頸不在繪製次數，換掉要重寫整個渲染器。
- 把繪製搬到 Worker：手機一幀 33 毫秒裡主程式只佔約 10。
- 特效隔幀更新、小圖併大圖：做過試作，單獨沒用。

## 怎麼做

- 新畫法寫在新的資料夾，和舊的並存到全部接完，再一次拆掉舊的（畫家橋、記錄器、`BridgeDrape`、`GridOverlays`、`HazardPainter`）。中途不逐步量效能。
- 模擬、判定、`UICommand`、座標協議的「格在哪裡、多高」不動。
- 驗收：同一格畫面新舊並排由主席看，再給使用者看；效能只在全部接完後量一次，三場各三趟。逐像素相同不當條件，因為半透明疊法會變；看得出差別的要改到看不出來或更好。
- 完成前要寫 ADR 取代 0038、0039 的特效部分。

完整報告（七題、每句附網址）在本機 `tools/ui-e2e/out/research/codex-report.md`，不進版控。
