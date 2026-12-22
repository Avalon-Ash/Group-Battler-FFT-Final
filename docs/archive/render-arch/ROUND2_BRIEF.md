# 研究派工單：第二輪（交叉審，求共識）

> 2026-11-29，主席 Fable 5.2。第一輪三份報告已交：`docs/archive/plans/render-arch/research-fable.md`、`research-codex.md`、`research-agy.md`。這一輪你要讀另外兩方的報告，逐決策點寫出最終立場。
> **不要為了達成共識而讓步。** 你認為對方錯就寫反對與理由；你被對方的證據說服就寫改判與是哪一條證據。談不攏的異議會原樣寫進開案書給使用者看。
> 只讀、不改檔、不提問，完整回覆直接輸出在最後的回覆裡。第一輪派工單（`RESEARCH_BRIEF.md`）的規則照舊：技術限制已全面取消。

## 1. 第一輪之後主席查證到的事實（三方都可以引用）

| # | 事實 | 出處 |
| :-- | :-- | :-- |
| F1 | KayKit Adventurers 的角色 glb：每隻 5,683～6,952 個三角形、41 根骨頭、12～15 個網格、1 個材質、1 張貼圖、**內含 76 組動作**（Idle、Walking、Running、各種攻擊、Hit、Death、Spellcast、Block、Dodge 都有）、檔案約 3.5 MB。現在的精靈圖集就是用這五個檔烘的（Knight、Barbarian、Rogue_Hooded、Mage） | 主席用腳本讀 glb 的 JSON；`tools/assets/blender/render_unit.py:61-106` |
| F2 | Cinderwatch 線上版 cinematic 模式實測（RTX 4070、1920×1080）：127～167 個 draw call、29～37 萬個三角形、16 張貼圖；幀率釘在 238 Hz 垂直同步，量不出真實 GPU 時間。手機沒量 | `docs/plans/render-arch/benchmark/cinderwatch-capture.json`、同資料夾的 `cw_*.jpg` |
| F3 | 現況與 Cinderwatch 五個地形的並排對照板 | `docs/plans/render-arch/benchmark/board_current_vs_cinderwatch.jpg` |
| F4 | three.js 論壇實測（r183.2、4000 個網格、RTX 4090 筆電）：WebGLRenderer 每幀 CPU 4.5 ms、WebGPURenderer 9.7 ms（WebGPU 後端）、10.3 ms（強制 WebGL 後端）；首幀 32／167／344 ms。討論串沒有修正結論 | https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904 （2026-05-29） |
| F5 | iOS 26.0～26.3 的 WebGPU 有畫面閃爍與 instancing 當機，Safari 26.4 修好（Construct 團隊 2026-03-26 確認） | https://bugs.webkit.org/show_bug.cgi?id=301627 |
| F6 | three.js r185 加叢集光（WebGPURenderer），r187 才補聚光燈與 WebGL2 退路；r186 加 `SSAONode`、`softParticles()`；這些只在 WebGPURenderer＋TSL。`pmndrs/postprocessing` 6.39.6（2026-11-01）只支援 WebGLRenderer | https://github.com/mrdoob/three.js/releases ；https://github.com/pmndrs/postprocessing/releases |
| F7 | agy 引用的 `felixturner/hex-map-wfc` 查證存在：MIT、449 顆星、2026-02-13 建立、2026-03-10 最後更新。`gunyakov/three-hex-map`（MPL-2.0）、`chongdashu/threejs-tactics-game`（沒有授權條款）、`yuletan/Low-Poly-Game`（MIT）、`marginsystems/the-lost-storm`（MIT）、`pixijs/3d`（MIT，2026-09-11 建立）也都存在 | 主席用 GitHub API 查 |
| F8 | 使用者之前看過 Canvas 2D 的壓暗試驗，說「夜景太暗、黃昏可以」 | `docs/HANDOFF.md` §2 O.4 |
| F9 | 使用者的 iPhone 14 Pro 的 iOS 版本仍然不知道（主席會在開案書結尾問） | — |
| F10 | 世界座標 (px, py) 是 `HexUtils.toPx` 的輸出，已經是等距投影後的螢幕平面座標；`RenderSpec` §1、§2 的排序鍵、sortBias、腳下格滯後、腳點死區都是為了用繪製順序模擬深度 | `engine/renderers/RenderSpec.ts:22-120` |

主席沒查證、請引用的一方自己再確認或撤回的：agy 的「Safari 27 內建 Safari MCP Server」「`three`／`three/webgpu` 143／237 KB gz」「PlayCanvas 2.23 CPU 幀時 3.8×」「`hex-map-wfc` 手機穩跑 60 FPS」；Codex 的「iOS 27 beta WebGL shader link 回歸（bug 321667）」「bug 331130、329399、331190」。

## 2. 三方的立場與分歧

| # | Fable | Codex | agy | 狀態 |
| :-- | :-- | :-- | :-- | :-- |
| D1 表示法 | (c) 全 3D | (b) 3D 地塊與障礙＋GPU 精靈單位；「全 3D 在 40 人實機通過且近景辨識更好就改採」 | (c) 全 3D，不過關升級成骨骼貼圖 instancing | **分歧** |
| D2 API | WebGL2，WebGPU 不當前提 | WebGL2 | WebGPU 為主、WebGL2 退路，實機雙測 | **分歧** |
| D3 函式庫 | three.js r187 `WebGLRenderer`，試作頁同時量 `WebGPURenderer` | three.js r187 `WebGLRenderer` | three.js r187 `WebGPURenderer`＋TSL，不穩才退 `WebGLRenderer` | **分歧**（同 D2） |
| D4 光照 | 半球＋投影主光＋補光＋光源池（手機 8／桌機 16）；單位卡通色帶加描邊與輪廓光 | 同構，手機光源池 4 盞；單位保留卡通色帶與輪廓 | 同構，手機 6～8 盞；**風格化 PBR**＋陣營色輪廓光 | 單位材質與光數有差 |
| D5 後製 | 遮蔽加霧、泛光、合成、反鋸齒；景深關 | 首版**不做螢幕空間遮蔽**（地表烘接觸遮蔽），其餘同；世界 DPR 上限 1.5 | 半解析度遮蔽加霧、泛光、AgX；手機 DPR ≤ 2 | 遮蔽要不要、DPR 上限 |
| D6 特效 | 序列留著；零件建置時烘成圖集；貼地改貼花；發光點進光源池 | 同 | 同 | 一致 |
| D7 素材 | glTF Transform＋meshopt；貼圖先 PNG／WebP，不過關才 KTX2；HUD 用疊在上面的 2D 畫布 | KTX2 優先；血條與數字用 GL 的四邊形與字形圖集 | 全部 KTX2；HUD 用疊在上面的 2D 畫布 | KTX2 是不是前提、HUD 放哪 |
| D8 遷移 | 新舊並存用旗標切，同等後刪舊；不留 Canvas 2D 退路 | **逐塊替換**；WebGL2 起不來時留**低階 Canvas 2D** | 平行新建、整體替換；不留退路 | 替換方式與退路 |
| D9 美術 | 黃昏的桌上模型，不到 Cinderwatch 那麼暗 | 冷色暮光、亮度可讀 | 暮色微縮劇場 | 一致 |

## 3. 主席整理的候選共識（請逐條同意、修改或反對）

- **C1（D1）**：以全 3D 為工作假設。理由是 F1（模型輕、動作齊）與三方都承認的事：只有真幾何拿得到完整的影子、遮蔽與霧。iPhone 試作頁 M0 只做 3D 單位；40 隻不過關時先改骨骼貼圖 instancing，再不過才退到 Codex 的混合路線（單位改精靈板）。Codex 提的座標重複投影風險寫成契約：新渲染器從格座標 (q, r)、高度與未投影的位移建立 3D 位置，只有一個轉接模組。
- **C2（D2、D3）**：基線是 WebGL2。M0 的場景只用 three.js 兩個渲染器都支援的內建材質與場景圖，在 iPhone 上三種組合都量：`WebGLRenderer`、`WebGPURenderer`（WebGL2 後端）、`WebGPURenderer`（WebGPU 後端，iOS 版本支援時）。正式實作用哪個渲染器由 M0 的數字決定：`WebGPURenderer` 在使用者的 iPhone 上幀時間不輸 `WebGLRenderer` 超過 10% 且 10 分鐘沒有裝置遺失 → 用 `WebGPURenderer`＋TSL（少一次搬遷、拿得到叢集光與節點後製）；否則用 `WebGLRenderer`＋`pmndrs/postprocessing`，自寫著色器集中在少數檔案。
- **C3（D4）**：光的結構照三方一致的部分。光源池手機先 6 盞、桌機 12 盞，M0 量 4／6／8 三檔。單位材質先做卡通色帶加描邊（接近現有畫風），同一個 M0 頁放風格化 PBR 當對照，交盲評決定。
- **C4（D5）**：螢幕空間遮蔽列為 M0 的量測項（開／關各量），不預設進手機；地塊先有烘進頂點的接觸遮蔽。世界解析度手機上限 DPR 2，動態往下降。色調映射在 M0 比 AgX 與自訂曲線。
- **C5（D7）**：KTX2 不當 M0 的前提（KayKit 貼圖很小）；零件圖集在接特效那一步量記憶體後決定。HUD 先用疊在上面的透明 2D 畫布（沿用現有血條與文字程式），實機量到每幀超過 2 ms 或記憶體異常才搬進 GL。
- **C6（D8）**：新渲染器平行新建，旗標切換，功能逐塊補進新渲染器（不是在舊的 Canvas 2D 世界裡逐塊替換），到同等後改預設並刪掉舊世界繪製。長期不留 Canvas 2D 世界退路；WebGL2 拿不到時顯示說明頁。

## 4. 你要交的

固定格式：

```
# 第二輪：<你的名稱與模型>
## 0. 我撤回或更正的第一輪說法（沒有就寫「無」）
## 1. 逐條表態 C1～C6（每條：同意／修改後同意／反對；理由；你要求的修改文字）
## 2. 候選共識沒涵蓋、你認為開案書一定要寫的（最多 5 條）
## 3. 殘留異議（要原樣寫進開案書的；沒有就寫「無」）
## 4. 對另外兩方報告裡你認為錯的或沒根據的說法（附理由或出處）
```

全文 2500 個中文字以內，繁體中文，不寫客套話。需要補查證的可以上網查，附網址與日期。
