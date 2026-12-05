# 讀取與地面特效：Codex 的獨立判斷（gpt-6.1-sol medium，只讀，2026-12-02）

**最大錯誤是把「排程載入、降低常駐、減少繪製」當成同一件事。A 可能增加閃退風險；C 是有條件成立的渲染改造，不能當成等價替換。** ADR 0041 將 jetsam 寫成定論，也超過目前證據：重新載入相關性很強，但尚未量到行程記憶體或系統終止原因。

1. **讀取：保留一次開門，但拒絕全部常駐。**

依序處理能降低暫存尖峰，無法降低最後留下來的 CPU＋GPU 副本。取消淘汰、預載全遊戲，反而把未使用資產一起留下；「全遊戲張數」也不是合理預算，尺寸、影格、倍率才決定位元組。換場不顯示讀取頁，可以靠背景預取與有限工作集，不代表永不釋放。

**詠唱環可以列舉。** [UnitAuraPainter.ts:46](/C:/Git/_wt_r3d_seams/engine/renderers/units/painters/UnitAuraPainter.ts:46) 的規格只取固定半徑、陣營、色階、固定 seed；91 行由技能屬性選色。[element_ramps.ts:13](/C:/Git/_wt_r3d_seams/data/vfx/element_ramps.ts:13) 是有限表。時間改的是旋轉、透明度等繪製參數。這不能推廣成「全部 VFX 可列舉」：[VFXSystem.ts:117](/C:/Git/_wt_r3d_seams/engine/presentation/vfx/VFXSystem.ts:117) 的光束 seed 仍來自執行時座標。

優先做固定法陣的**建置期圖集＋GPU 壓縮**：省烘焙，並有機會省 GPU 常駐；普通 PNG 圖集只省切換，不保證省解碼記憶體。著色器重算法陣會重做美術與增加片段成本，暫不選。

2. **閃退：目前更直接的缺口被漏掉。**

- A：可能改善載入尖峰；全載全留可能惡化，不能估成確定收益。
- B：對「重載後才當」最值得驗證，但不能保證瀏覽器立即回收，也救不了當前前景超額。
- C：主要改善提交與填充；會新增 RT，對閃退可能正也可能負。

兩個實際缺陷比改 loading HTML 更優先：

**預算拒絕無效。** [VFXPartStore.ts:242](/C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts:242)、[BridgeTextures.ts:125](/C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeTextures.ts:125) 忽略 `makeRoom(false)`，照樣配置；而零件 146 行先扣帳，148 行才排入延後釋放，帳面空間不等於實際已釋放。

**銷毀不完整。** [Render3D.ts:262](/C:/Git/_wt_r3d_seams/engine/render3d/Render3D.ts:262) 沒有銷毀 backend／composer；[Backend.ts:31](/C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts:31) 甚至沒有 disposal 介面。因此不應只補 `pagehide` 丟 context。

B 還必須處理返回快取：`pagehide` 也可能是暫存頁面，歸零後返回需要重建；手機終止時事件也不保證觸發。[生命週期文件](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)

3. **C：可做貼頂面子集，但不是整個 DRAPE。**

- **screen／HDR：**目前是預乘來源、線性 HDR，`S＋D(1−S)`；同一像素、相同可見性下可結合，HDR 本身不使代數失效。但有限精度、重採樣會有誤差；不能換成 sRGB／8-bit 合成，再聲稱等價。[bridgeShader.ts:91](/C:/Git/_wt_r3d_seams/engine/render3d/bridge/bridgeShader.ts:91)
- **材質位置：**塞入 diffuse 會受照明、陰影；塞入 emissive 加法也不等於 screen。必須對正確的已著色底色套公式，且留在 bloom／AgX 前；後製後 screen 不等價。[Backend.ts:99](/C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts:99)
- **先後：**現況 TILE_OVERLAY → DRAPE，其他 OVERLAY、HAZARD、棋座依 op 序交錯。移進不透明地塊後，預警與半透明危害的混合底色會變；單位、障礙物還需維持深度、淡出與模板。[BridgeCapture.ts:107](/C:/Git/_wt_r3d_seams/engine/renderers/bridge/BridgeCapture.ts:107)
- **懸空環：**有獨立高度，必須保留獨立幾何；不能壓進頂面。[BridgeDrape.ts:384](/C:/Git/_wt_r3d_seams/engine/renderers/bridge/BridgeDrape.ts:384)
- **崩塌／漂浮：**目前 `op.z<0` 不鋪設，高度包含格子位移。新路徑須保留停畫條件，UV 用邏輯足跡，避免漂浮造成圖樣滑動。[BridgeDrape.ts:302](/C:/Git/_wt_r3d_seams/engine/renderers/bridge/BridgeDrape.ts:302)
- **崖側／倒角：**現在裁到擴張六角；只貼內縮頂面會縮邊，投影到側面則會多畫。[TerrainMesh.ts:97](/C:/Git/_wt_r3d_seams/engine/render3d/scene/terrain/TerrainMesh.ts:97)
- **裝置成本：**RGBA16F 2048² 單張約 32 MiB，尚未算深度、雙緩衝、MSAA。合成仍有成員重疊填充與每幀清除，不能只算省下多少 draw call。

4. **「誰蓋誰」不能只看層數。**

screen 九層仍各自改色，不能刪下面八層。現有 [GroundPriority.ts:2](/C:/Git/_wt_r3d_seams/engine/renderers/grid/GroundPriority.ts:2) 已有逐格優先權；它調的是填色倍率，不代表零件被完全遮住。危害只降低液面，保留零件。

確定不可見的部分已有剔除：掉落格、四邊形外框不相交、零 alpha 液面。仍可加強凸多邊形精確相交，排除「外框相交、實際六角不相交」的提交；但未量到數量。**目前沒有證據支持大量整層完全遮蔽可直接刪除。**

5. **現成工具與邊界。**

確定存在：[KTX2Loader／Basis Universal](https://threejs.org/docs/pages/KTX2Loader.html)、[BatchedMesh](https://threejs.org/docs/pages/BatchedMesh)、three 的 InstancedMesh、DataTexture。前者處理壓縮，後兩類處理批次／逐格資料；都不會自動解決透明排序。Catlike 方法可借資料布局，並非可直接裝入 three 的完整方案。

6. **順序與可跑驗收。**

- **先修預算與完整銷毀，再做 B。**跑 `r3d:load-check`，另加強迫拒絕配置、延後釋放記帳驗收；實機至少重做同分頁六次 reload，另驗返回與 context 還原。只驗三次冷啟動漏掉已知觸發條件。
- **固定資產圖集／壓縮＋有限預載。**跑同回放比較 CPU／GPU 位元組、開門時間、miss／重傳；要求峰值下降且無空圖。
- **D，再 E 批次。**沿用 GroundPriority；液面不能只剩純色而丟掉動畫。跑 `r3d:hazard-check`、`r3d:hazard-order`、`r3d:bench-gate:worst`。
- **C 最後小範圍試作。**跑 `r3d:drape-check`、`r3d:drape-clip`，補上述高度、遮擋、HDR 對照；GPU 時間及記憶體都下降才採用。

**不做全遊戲永久常駐、不把懸空環烘進地面。最大遺漏是實際記憶體預算尚未被執行，卻準備增加常駐與 RT，並用冷啟動驗收重載故障。**
