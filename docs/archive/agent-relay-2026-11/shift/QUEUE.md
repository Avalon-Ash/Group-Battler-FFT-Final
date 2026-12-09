# 工作佇列（由上往下做；每包做完照 PROTOCOL「做完一包」）

狀態：待做／進行中（誰、交接檔）／完成（合併 commit、一句結果）／擱置（原因、分支）。

## 已知事實（不要重新發現）
- 開案書與量到的數字：`docs/plans/lighting-cost.md`（§2～§4；§3 是方向）。打光的額外成本約 3.1 ms（RTX 4070、2560×1440、開發伺服器），幾乎都花在用 Canvas 2D 把東西再畫一次進三張半解析度遮罩與上傳；著色器很小；畫面等價的小優化都在雜訊內（§4.2 列了試過的）。
- 量測工具 `npm run perf:lit-cost` 會先暖身一頁；用 `--repeat 2`，只比同一次執行裡的差。
- 讀碼盤點：`docs/plans/gpu-sprites-survey.md`。
- 已合併：ADR 0030 打光常開、C1 直立物遮罩、ADR 0031 柔邊光暈零件改成光（`LIGHTING.PART_LIGHT`）。
- `e2e:ui`／`e2e:play` 在 main 上有偶發紅，都是 PLAY 的觸控或瞄準：K4 點擊、點己方身後地面、拖放技能鈕、瞄準時點敵人、Quick Cast 目標不同、「畫面裡沒有敵人」。打光開關各 5 次分不出差別（WORKLOG §2 DT 的 P5）。`fix/e2e-play-flake` 合併後這些應該不再出現（10 次 0 紅，WORKLOG §2 DX）；合併後還看到 PLAY 紅就不能再當偶發放行，先讀失敗訊息裡的局面與 `settled`。
- 這台機器副螢幕接 AMD 內顯（56 Hz）；量測工具已加 `--force_high_performance_gpu`。
- 2026-11-28 起 main 的 `npm run perf:fidelity` 是 VOID 0.207、FOREST 0.695、ICE 0.359、MAGMA 0.668、DESERT 0.529、battle_frozen 0.000（以前記的 0.296／0.659／0.302／0.614／0.500／0.177 重現不出來；瀏覽器 158.0.4370.45；WORKLOG §2 DV）。比 main 時同一天各跑一次。
- `e2e:ui` 的 PLAY 偶發也出現過「桌機 K3 左鍵拖曳只送一個指令、不拖鏡頭」（WORKLOG §2 DV，三次一次）；DX 查到 K3 一串紅多半是前一項留下的瞄準，已在 K3 開頭清掉。
- iPhone 實機沒有任何數字；手機相關的改動都是假設，要寫明。

---

## 1. gpu-geo-mask：幾何遮罩改由顯示卡畫（第一片）
- 狀態：**完成**（合併 `3c3b869a`，Pages 部署成功；指揮在 main 與分支各跑一次 `perf:fidelity`，兩邊相同。成本沒有變便宜，價值在地基；開案書 `docs/plans/gpu-geo-mask.md` §4 有 G2～G4）。
- 目標：打光開啟時幾何遮罩（單位、障礙物）由 GL instanced quad 直接畫進貼圖，不再經 Canvas 2D 暫存畫布與上傳；單位剪影的來源矩形有單一出處的查詢介面；新舊比對過了就刪掉舊的 Canvas 2D 幾何遮罩程式與旗標（不保留並行）。
- 驗收：新舊幾何遮罩逐像素比只差邊緣；`perf:lit` 最終畫面只差單位與障礙物邊緣；`perf:lit-cost` 的 `full − direct` 不變大；ADR 採用。外觀不變的包。
- 分支：`feat/gpu-geo-mask`。

## 2. lit-baseline：打光畫面的保真基準
- 狀態：**完成**（合併 `12cb277a`，2026-11-28 22:31；指揮在分支尾端重跑 `perf:guard` 過。原分支 `feat/lit-baseline`，5 commit，最後 `b7417e2d`；WORKLOG §2 DW）。打光那組六張同版本重拍全 0，門檻 mean 0.01／bad 0.01%，`EMISSIVE_GAIN` 1.1 讓三張紅；漂移來源是無頭 Edge 選到不同顯示卡（推論），工具改成固定高效能 GPU（`7cfc66c1`，可單獨拿掉）。
- 合併注意：main 上的 `render-fidelity` 沒固定顯示卡，比對時 main 的 `[fidelity] gpu:` 那行要是 RTX 4070 才和分支的數字可比。
- 為什麼排這麼前面：後面的包會改外觀；現在打光開啟的畫面沒有任何基準，壞了只能靠人看。
- 目標：`tools/ui-e2e/render-fidelity.mjs` 多一組打光開啟的基準（另存，不蓋掉 Canvas 2D 那組），`npm run perf:guard` 兩組都驗。先讀 `.claude/skills/rebaseline-fidelity/SKILL.md`：這是新增一組，不是重錄；commit 訊息寫明新增了哪些檔、Canvas 2D 那組 0 差異。打光畫面同版本連拍差 0～2 個像素（已量過），門檻照 Canvas 2D 那組的寫法、依實測雜訊定，寫明怎麼定的。
- 之後每個會改外觀的包：在它的 commit 裡照 `rebaseline-fidelity` 取證後重錄這一組（新舊差異圖、哪些元素變了）。
- 驗收：`perf:guard` 過；故意把 `LIGHTING.EMISSIVE_GAIN` 暫改一次確認打光那組會紅（驗完還原）。外觀不變的包。
- 分支：`feat/lit-baseline`。

## 3. e2e-play-flake：PLAY e2e 的偶發紅
- 狀態：**完成**（合併 `efa46dea`，push 後 main＝`2899d5b1`；指揮重跑 lint、test、build、`perf:guard`、`e2e:play` 一次全過。「瞄準時點敵人」改在暫停中做，即時瞄準點擊 e2e 不再涵蓋。原分支 `fix/e2e-play-flake`，2 commit：`5a28f976`、`911bb57e`；WORKLOG §2 DX）。根因全在測試取樣（鏡頭還在緩動、敵人的點不是產品身體框、瞄準點敵人在即時中做、留下的瞄準連帶 K3 紅）；`e2e:play` 10 次 0 紅、`e2e:ui` 352 項全過；只改 `tools/ui-e2e/windows.e2e.mjs`，斷言沒改。
- 目標：找出根因並修（先假設：測試用 `a.px` 算螢幕座標、單位在移動，點下去時已經不在那裡；先驗證再修）。優先修測試的取樣方式（例如在點之前暫停模擬、或取當幀的 `UnitFrame`）；發現是產品的錯就修產品並補測試。
- 驗收：`npm run e2e:play` 連跑 10 次 0 紅（每次的結果列表進 WORKLOG）；`npm run e2e:ui` 一次全過。不碰渲染。
- 分支：`fix/e2e-play-flake`。

## 4. lit-defects：打光看得到的缺陷（會改外觀，一項一個 commit，各自對照板與盲評）
- 狀態：**完成**（合併 `d2e89615` 並 push，Pages 成功；指揮抽查 lint、test、build、e2e:play 過；`perf:guard` 今晚在 main 上就紅（文字反鋸齒，環境），4a 對 main 逐像素 10/12 張 0 差、ICE 9 px 差 1 級。成本驗收未驗；4a 外觀沒有基準保護（第一個死亡在第 310 幀）。原分支 `feat/lit-defects`，WORKLOG §2 DZ）。4a 做了（`fee39db1`）；4b 不做（盲評一位判較差，本機分支 `backup/lit-defects-4b`）；4c 擱置（兩輪盲評各有一位判某場景較差，`backup/lit-defects-4c` `54606caa`）；4d 未做，提案不必動排序與座標、可以直接照做（`docs/plans/lighting-pass.md` §7 G，交接 `.agent/handoffs/session-012.md`）。來源：`docs/HANDOFF.md` §2 O 第 3 點。
- 4a 單位死亡時腳下的光瞬間熄掉 → 跟著死亡動畫淡出。
- 4b 狀態層（護盾、燃燒、中毒，`statusOrchestrator.draw`）被當成環境壓暗 → 讓它們不被壓暗（進特效或玩法標示的分類；注意成本，先用 `perf:lit-cost` 量）。
- 4c 影子是橢圓腳印 → 用精靈的形狀（gpu-geo-mask 做完後，投影物可以取樣同一張圖集）。
- 4d 地塊側面和頂面一樣吃月光 → 側面受光不同（需要地塊的分類；評估後覺得要動 `RenderSpec` 的排序或座標就只寫提案）。
- 驗收：每項 `perf:lit` 前後對照板＋`--walk 60`；`perf:lit-cost` 的 `full − direct` 不增加超過 0.2 ms；盲評照 PROTOCOL；打光基準照 `rebaseline-fidelity` 重錄。
- 分支：`feat/lit-defects`（一項一個 commit，一項一次合併也可以）。

## 5. unit-normals：單位的烘焙法線圖（會改外觀）
- 狀態：**拆成兩段**（2026-11-28 21:35，指揮）。
  - **5a 離線段**：**做完，關卡沒過**（2026-11-28 22:20 回報；分支 `feat/unit-normals` 尾端 `bfcc00e4`，未合併；工作樹 `C:\Git\_wt_unit_normals` 留著）。管線、檢查腳本、20 張法線圖集（男女各十，WebP 無損 6 bit，13.6 MB，解碼 59 MiB）都在分支上，逐格對位過（2352/2352）。**盲評**：三輪六位評審，一般鏡頭（單位約 40 px 高）下烘焙法線和現在由遮罩估的法線幾乎分不出來（12 次判斷烘焙高 9 次、低 3 次，差多半 ≤ 1 分）；指揮自己看對照板也是同一個結論。原因（子代理的分析）：引擎現在的單位腳前光＋`UNIT_FILL`＋曝光把單位打到接近飽和，法線的方向差被壓掉。文件 `docs/plans/unit-normals.md`（在分支上）。
  - **5b 接進著色器**：**擱置**（指揮 2026-11-28）。只接法線不改光看不出差別、還多 59 MiB；要有用得先重新設計單位的受光（降腳前光與補光、加方向性的主光），那是定調工作，而且要另外盲評「光池外還認不認得出單位」。排在 4、6、8 之後再評估；重開時從 `feat/unit-normals` 接，先在引擎裡用 `perf:lit` 做一組改光的對照板，再決定載不載法線（記憶體可用兩分量或半尺寸降到 15～30 MiB，都還沒做）。下面的目標、要量、驗收是 5b 的。
- 來源：HANDOFF §2 O 第 2 點（盲評「體積感與材質」打光開關同分，輪廓法線是由遮罩估的）。依賴 gpu-geo-mask。
- 目標：Blender 多烘一張法線圖集（圖集矩形和原圖集逐一相同；烘焙腳本在 `tools/assets/blender/`，先讀 `docs/PROJECT_MAP.md` 找管線），打光的著色器對單位改用它算受光。先做一個職業的一個方向當代表素材，過了再量產（`.claude/skills/art-round/SKILL.md` 的關卡流程）。
- 要量：圖集多出來的記憶體（`npm run perf:mem`，iPhone 解析度）、`perf:lit-cost`。記憶體增加超過 60 MB 就只在桌機載入並寫明。
- 驗收：代表素材的對照板（原尺寸，不放大）盲評體積感分數高於現在；量產後全部職業重拍；打光基準重錄。
- 分支：`feat/unit-normals`。

## 6. drape-mask：貼地鋪設重畫進特效遮罩約 1 ms 的成因
- 狀態：**併進第 13 包**（C 線開案書 `docs/plans/gpu-vfx-mask.md`：成因找到一半，修法是 S1、S2）。以下為原文。來源：`docs/plans/lighting-cost.md` §4.2（每幀約 90 次貼圖、58 次 save、7 次 clip，比呼叫數該有的貴；成因沒查明）。
- 目標：查明成因；有畫面等價的修法就做。gpu-geo-mask 之後可以考慮把鋪設的分類也搬到顯示卡。
- 驗收：`perf:lit-cost` 的 `terrain_no_drape` 差距縮小超過雜訊；`perf:lit` 逐像素差 0～數個像素。
- 分支：`perf/drape-mask`。

## 7. dead-pipeline：被取代的舊管線清掉
- 狀態：待做。使用者：「舊的管線真的沒用了可以拔掉不需要併行。」
- 目標：盤點只在已被取代的路徑上用到的程式、旗標、工具與常數（例：只給舊幾何遮罩用的東西、已經沒有呼叫者的網址旗標、打光之後不再跑的後製、量測工具裡修補已不存在成員的做法），`git grep` 證明零引用後刪除。**不刪**：打光關閉時的 Canvas 2D 直接路徑（WebGL2 拿不到與 context 遺失的退路、Canvas 2D 保真基準在用）。拿不準的列成清單寫進 HANDOFF，不刪。
- 驗收：閘門全過、保真兩組 0 變化、進入點變小多少寫出來。
- 分支：`chore/dead-pipeline`。

## 8. gpu-next：顯示卡路徑的下一片（開案，可動手）
- 狀態：**由第 13 包取代**（S0～S3）。以下為原文。依賴 gpu-geo-mask。
- 目標：照 `docs/plans/gpu-geo-mask.md` 的分階段，做下一片最划算的（候選：玩法標示遮罩不再由直立物挖洞、改在著色器用幾何遮罩擋；特效遮罩的分類；地塊）。先量再選，寫進開案書。
- 驗收：同 gpu-geo-mask。
- 分支：`feat/gpu-next`。

## 11. vfx-mask-plan：打光成本剩下那 3 ms 的量測與開案（C 線，不改渲染程式）
- 狀態：**完成**（合併 `b088a059` 並 push；開案書 `docs/plans/gpu-vfx-mask.md`，工具 `lit-cost.mjs` 加 `--paired`、`--ult`、拆解階梯）。
- 目標：把第 6 包（貼地鋪設約 1 ms 的成因）與第 8 包（顯示卡路徑下一片）的「先量再選」先做掉，交一份 A 線可以直接照做的開案書（每一片：改哪裡、預期省多少與依據、驗收、風險），並單獨量光暈多的奧義。只加量測工具的對照組與寫文件，不改渲染程式。
- 做完後第 6、8 包照它的結論改寫或合併。

## 10. soak-hang：換很多場之後頁面會當（B 線，不改渲染程式）
- 狀態：**完成**（合併 `7f7f258d`＋文件 `498329f0`，push、Pages 成功；WORKLOG §2 DY。產品沒有當，是探針的錯；renderer 工作集 0.9～1.1 GB 慢慢長，手機沒驗；提案在 `docs/plans/soak-hang.md` §7）。
- 來源：`docs/HANDOFF.md` §2「瀏覽器探針換很多場（約 20～30 場）後頁面會當，main 也一樣，原因未查」（WORKLOG 記在第 27 輪左右）。
- 目標：做一個會以退出碼失敗的長跑探針重現它，找出根因（哪一種資源隨場數累積），判斷真實使用者（展示模式自動換場、PLAY 連玩）會不會碰到。根因在渲染程式以外就修；在渲染程式（`engine/renderers/**`、`engine/graphics/**`、打光）裡就只寫提案與證據，由 A 線排進去。
- 驗收：修之前探針紅、修之後連跑 60 場綠；閘門全過。成品留在分支，由指揮抽查後合併。

## 9. mobile-tier：手機依品質階層降打光成本（假設，等實機）
- 狀態：待做，排最後。iPhone 沒有實機數字，這包只做「階層 2、3 時打光通道自己降規格」（遮罩倍率、泛光次數、投影取樣），階層 0、1 不動；用 `npm run perf:mobile` 與內顯（`--force_low_power_gpu`）量，寫明這些都不是實機。
- 驗收：階層 0、1 的畫面與成本不變；階層 3 的 `full − direct` 下降；`runtime-smoke` 過。
- 分支：`perf/mobile-tier`。

## 12. lit-shadow：方塊暗影、屍體淡出跳變、4c 重評（A 線）
- 狀態：**分支驗收完成，待指揮合併**（A 線 2026-11-29 04:3x；分支 `feat/lit-shadow`：12a `c3d8c7f8`＋文件，WORKLOG §2 EA）。12a 做了（地塊在幾何遮罩當遮擋物，盲評兩位都沒判較差；Canvas 2D 保真在起點連拍容差內，打光那組五張只在障礙物被前方地塊擋住的地方變、待重錄；成本 +0.13 ms 雜訊內；runtime-smoke、perf-ab、e2e:play 過）。12b 不留（三版都修好跳變，但動到所有直立物的輪廓，一位評審偏好舊輪廓；本機 `backup/lit-shadow-12b`）。12c 擱置（接在 12a 上重評，一位四張低信心判較差；本機 `backup/lit-shadow-12c`）。
- 12a 岩柱、冰晶腳下方正、階梯邊的暗塊（新舊版都有，評審在 4c 的盲評裡看到）：查明來源並修。
- 12b 4a 淡出中段的跳變（覆蓋率 × 淡出值跌破著色器 0.5 門檻那一幀，保底受光與彩度一起掉）：單位權重改成連續值；順手讓 `UnitDeathPainter` 的不透明度和活人的覆蓋率一致（乘上去，不是設成）。
- 12c 12a 修好後，從 `backup/lit-defects-4c`（`54606caa`）拿第三版接上，重新盲評；兩位都不判較差才收。
- 今晚打光基準不重錄（文字漂移），只取證；重錄程序寫進 HANDOFF，白天由指揮做。

## 13. gpu-vfx-mask：照 C 線開案書一片一片做（A 線，排在第 12 包之後）
- 狀態：**S0、S2 分支驗收完成，待指揮合併；S1、S3、S0b 沒做**（A 線 gpu-vfx-mask-r2，2026-11-29 16:09；分支 `feat/gpu-vfx-mask` 尾端 `1e38eb81`：merge `da005094`、S0 `ec57a371`、S2 `863d3db8`＋`b20daead`＋文件；WORKLOG §2 EE；交接 `.agent/handoffs/session-014.md`）。`full − direct` main 3.19～3.48 → S2 2.22／2.27（平均 −1.13，相鄰一對 −0.92）；奧義 `mb_u2` 視窗 5 只少 0.86／0.98（未達 §5.4 的 1 ms）、`rr_u3` 少 1.34；打光保真仍過、沒重錄；50 招奧義記錄計數全 0。
- 依據：`docs/plans/gpu-vfx-mask.md` §5（每片的檔案、估值、驗收在 §5.2、§5.4，風險在 §5.5）。量測照 §5.4，改前改後各兩次獨占。
- 順序：**S1** 鋪設在非觸控裝置改逐格六角 clip（一幀省 0.9～1.4 ms；兩組保真都會紅、要取證重錄，所以排在螢幕開著、白天的基準重錄之後或一起做；新 ADR 部分取代 0011）→ **S0** GL 遮罩串流地基（外觀不變）→ **S0b** 表面遮罩（第 4 包 4d，會改外觀、要盲評，不擋效能片）→ **S2** 特效遮罩整張進串流（`full − direct` 估 1.4～1.8 ms）→ **S3** 玩法標示遮罩進串流、刪掉兩張 Canvas 2D 遮罩。
- 每片一個分支、一次合併。

## 14. vfx-relook：打光開啟下重看技能特效，寫修法規格（C 線，不改渲染程式）
- 狀態：C 線進行中（2026-11-29 03:0x 派出；工作樹 `C:\Git\_wt_lit_plan`，分支 `docs/vfx-relook`，鎖 `LOCK-C`，紀錄 `LOG-C.md`）。
- 來源：HANDOFF §2 O 第 8 點（F3 盲評：起手全是同一種同心圓環、七招在目標臉上疊白閃、六招藍方以金黃為主；建議先修 `sb_a1`、`rb_u1`、`wb_a1`；打光之後特效會發亮，修之前先用 `perf:vfx-strip` 加 `lit=1` 重看）。
- 成品：`docs/plans/vfx-relook.md`，給 A 線照做的修法規格（每招：改哪些 `data/vfx/**` 參數、預期外觀、對照板路徑、驗收）。

## 15. fidelity-text-drift：保真的文字漂移根因（B 線，等 04:07 額度重設後派，Sonnet high）
- 狀態：**完成**（合併 `90fdec3f` 並 push；成因：Chromium 在 Windows 從啟動當下主顯示器的登錄檔讀畫布文字 gamma／contrast（`ui/gfx/font_util_win.cc`），鎖定或休眠時主顯示器換成內顯 DISPLAY5（推論）；工具加 `--disable-features=UseGammaContrastRegistrySettings` 後兩組回到通過（battle_frozen 0.002）。白天驗證步驟在 `docs/plans/fidelity-text.md` §7，在旗標下重錄打光基準是提案）。原文：今晚約 01:30 起 main 的 `perf:guard` 紅，差異只在文字反鋸齒；推論是螢幕休眠（關閉逾時 10 分鐘，時間對得上；彩邊程度和基準一樣，不是次像素切灰階）。lit-shadow 與 S1 的基準重錄都押在「白天螢幕開著就回到 0」。
- 目標：查明原因，提出讓保真工具的文字不受螢幕狀態影響的做法（例如固定文字平滑的啟動旗標；旗標名稱查 Chromium switches 清單）。只改 `tools/ui-e2e/render-fidelity.mjs`，在分支上；今晚不重錄、不改門檻、不遮文字。

## 16. vfx-fix：打光下的技能特效（A 線，排在第 12 包之後、第 13 包 S1 之前）
- 狀態：**分支驗收完成，待指揮合併**（A 線 2026-11-29 06:55；分支 `feat/vfx-fix` 尾端 6e400878；交接 `.agent/handoffs/session-013.md`，WORKLOG §2 EB）。做了：S5 `9774c952`（ADR 0033）、S3 `51ac6eb3`、S4 `60ace32b`、`sb_a1` `0a1c1853`、knip 收尾 `20551ae6`。不留（本機分支）：`backup/vfx-fix-S1`、`backup/vfx-fix-S2`、`backup/vfx-fix-rb_u1`、`backup/vfx-fix-wb_a1`。S6 查因後只寫提案（單位受光）。S7 與其餘逐招沒做。打光基準待白天重錄（S5、S3、S4、`sb_a1` 都會動打光那組）。
- 依據：`docs/plans/vfx-relook.md`（C 線，合併 `ecfd7960`）。盲評兩位都偏好打光關的有 6 招、偏好打光開的 1 招；打光讓亮區變大 13～86%、命中彩度掉（`rb_u1` 50.9→28.9），評審盲看說「奶白平塗」；打光常數調不回色相。
- 順序：**S5 特效保色相（著色器）** 先做，它影響所有招；S6 護盾內頭部發白查因；再做只改資料的共用元件 S1～S4，最後逐招（`sb_a1`、`rb_u1`、`wb_a1`…）。S7 詠唱法陣分對象（painter）排最後。
- 驗收：照規格每項的數字門檻與盲評；`vfx-board.py` 前後板；打光基準照 `rebaseline-fidelity`（今晚的文字漂移規則照第 12 包）。

## 17. canvas-workset：renderer 工作集裡的畫布歸因（B 線，不改產品程式）
- 狀態：**完成**（合併 `bfa07024` 並 push）。畫布像素在 GPU 行程（約 4 B/px），不在 renderer；renderer 的約 500 MB 成長大半是未回收的垃圾（強制 GC 後掉一半），一部分來自 getImageData 讀回。提案 P1～P3 見第 19 包。
- 來源：`docs/plans/soak-hang.md` §7 提案：renderer 行程開頭幾分鐘長到 0.9～1.1 GB，懷疑 2D 畫布點陣（存活約 2,100 張、150 MPx）。手機預設開打光，分頁會不會被回收是使用者列過的擔心。
- 成品：依建立者列出畫布數、尺寸、總像素、`willReadFrequently`、是否在 GPU，隨場數的曲線；哪幾類可以設上限或改共用圖集的提案（給 A 線），附預期省多少。

## 18. unit-light：重新設計單位受光（A 線，第 16 包之後）
- 狀態：**第四輪（最後一輪）做完，兩個 commit 都沒過通過條件，停在分支，等使用者決定**（A 線 2026-11-29 09:3x；分支 `feat/unit-light-r4`，從 main `bfa07024`：`c116898c` 工具與開案書（§6 通過條件）、`6fcc6d84` 光模型、`21c504a6` VOID 群系覆寫、`6968bf67` 棋座（含前方較高地塊不再透出棋座），之後四個文件 commit（`2d350b4c`、`a77a53e5` 前三輪的 WORKLOG；`b3ba4713` 只改 HANDOFF 的保真重錄程序，和 unit-light 收不收無關，可單獨 cherry-pick 進 main，已試過乾淨套上；`d93f6090` 第四輪紀錄）；尾端 `d93f6090` 再跑 `npm test` 1714 過、HEAD 不帶覆寫量頭部 228.5；WORKLOG §2 EC 第四輪）。盲評：光模型 A 8／12／4 差、B 1／13／10 差（一般鏡頭暗底上的紅方深色單位，舊的暖色腳前光較好認）；棋座 A 6／5／1 差（MAGMA 整體，低信心）、B 10／2／0。其餘條件過：頭部 228.5、屍體跳變 舊 8.33／新 3.66、成本合計 +0.09 ms、lint、test 1714、build 254.8 kB、runtime-smoke、perf-ab、perf:fidelity（Canvas 2D 同 main）、e2e:play ALL PASSED。舊分支 `feat/unit-light`、`backup/unit-light-r4-ped` 留著。
- 來源：HANDOFF §2 O 第 2 點（體積感與材質打光開關同分；單位腳前光＋`UNIT_FILL`＋曝光把單位打到接近飽和，法線方向差被壓掉）、vfx-fix S6（`tb_a1` 施法者頭部被 `UNIT_LIGHT` 打過曝：打光關 187、現況 236、關掉 UNIT_LIGHT 178）。
- 目標：單位有體積感（有方向的主光、暗面），頭部不過曝，光池外仍認得出職業與陣營；之後再評估 5b 法線圖（`feat/unit-normals`）值不值得接。

## 19. canvas-release：畫布記憶體的減量（A 線，第 18 包之後；依據 `docs/plans/canvas-workset.md` §6）
- 狀態：**分支驗收完成，未合併未推**（A 線 2026-11-29 11:4x；分支 `perf/canvas-release`，從 main `94e3e0e5`：`67fd96c3` P1 釋放、`59333af4` P2 換色讀回共用、`45f363a1`＋`6fdcf5cd` 文件；WORKLOG §2 ED）。P1：地塊、光暈字丟棄時寬高設 0（殘影本來就有），地塊快取不再借已釋放的 tileFallback；workset 地塊 sprite 最大 553 → 335／378 MB、GPU 峰值 3213 → 2570／2641（改前那次在 B 線帶子之上，只算方向）。P2：真實流程換色讀回省 31～33%，原圖像素最多留 1.2 s、≤13 MB；renderer 峰值量不出差別。P3 與中毒頁讀回沒做。不改外觀：Canvas 2D 保真同 main、打光保真有一組配對 0 px（其餘 ICE ≤10 px／1 級，main 自己也這樣）、walk ≤2 級雜訊。閘門 lint、test 1724、build 255.1 kB、knip、runtime-smoke、perf-ab、e2e:play 過；soak 52 場無 HANG/STALL/SLOW。沒跑 e2e:ui。
- P1 丟畫布前明確釋放（`width = height = 0`）：`TerrainBlockCache`（18 場建 6,286 張沒釋放）、`GlowTextCache`、`UnitAfterimagePainter`；桌機 GPU 峰值估省 300～400 MB。
- P2 減少 `SpriteAtlasStore`、`PoisonMaterialStore` 的 getImageData 讀回：renderer 峰值估省 120～230 MB。
- P3 `UnitIndicatorPainter`、`UnitAuraPainter` 的大畫布降解析度（會變糊，要盲評）。
- 預期值都是推算，沒實測；驗收用 `perf:soak`、`canvas-workset.mjs`、`perf:mem`。
