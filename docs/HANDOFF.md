# 交接

> 更新 2026-12-17（TreeGen 收尾上線；音效換 SFX Kit）。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)，經過看 `git log`。
> 12-09～12-16 各班的經過、數字與對照板路徑在 [封存交接 12-16](archive/HANDOFF-2026-12-16.md)，查舊案才讀。

## 0. 下一棒從這裡開始

- **音效換成 SFX Kit（12-17，已提交、沒 push）**：進 repo 的 19 個音效有 16 個換成 SFX Kit（使用者試聽後選，SPELL_CAST、CC_STUN、UI_START、DEFEAT 由主席各留一個），gain 對齊換檔前的中位音量、單一聲部峰值不超過 -1 dBTP（HIT_LIGHT 比舊音小約 6 dB，DEATH、UI_START 約 3 dB），合成後備另用 `synthGain` 保留舊音量；調過音的不加音高隨機。保留：MAGIC_FIRE（套件沒有火）、UI_HOVER 與 VICTORY（程式沒在播）。試聽頁在 `tools/ui-e2e/out/sfx-audition/index.html`（不進版控；它照每個檔各自的建議 gain 播，和遊戲裡每個 cue 一個 gain 不同）。已知：RUMBLE、IMPACT_GROUND、COLLAPSE、擊殺時的 HIT_HEAVY 低音重，疊在擊殺播報人聲上沒有壓低；manifest 剛好 55 個檔，是 `tests/AudioAssets.test.ts` 的下限，刪 UI_HOVER 或 VICTORY 會撞到。
- **TreeGen 島緣地標（12-17，已上線）**：五個地形的島緣主地標各一棵 TreeGen 樹（離線烘成頂點色、不挖空），障礙物著色器加第三種受光（baked）。經過與後續在 [treegen-eval §6](plans/treegen-eval.md)，待辦在 TODO「TreeGen 地標」。
- **TreeGen 收尾（12-17 夜，已合併、push、部署 Cloud Run 與 GitHub Pages）**：樹吃投影（影子裡留 55%）、換地形時佈景等模型到齊才一起長、預設鏡頭拍得到主地標（改擺位，不動鏡頭）。lint／test／build／smoke、ios-sim 綠；2.5D 對齊版的小浮島共用 3D 的地標錨點，地標一移 2.5D 也跟著移；使用者 12-17 選「取證重錄」，兩組保真基準已重錄（`7fb927cc`），`perf:guard` 全綠。經過與沒驗證的範圍在 [treegen-eval §6](plans/treegen-eval.md)。
- **島外小浮島的樹（12-17，已上線）**：每個地形 6 個小浮島種主地標樹的減面版（每棵約 2 千三角形），低功耗內顯 u40 比 `main` 約 −3%（雜訊內）；手機實機沒量。見 [treegen-eval §6](plans/treegen-eval.md)。
- **剛上線（12-16）**：PLAY 手感線全部各包與嚴格空值檢查（[ADR 0057](adr/0057-strict-null-checks.md)），已合併、push、部署 Cloud Run 與 GitHub Pages。等使用者試玩，見 §2。
- **PLAY 回饋來了先讀**：[play-feel](plans/play-feel.md) §2.2、§2.3、§3 與 [ADR 0056](adr/0056-play-moba-mouse-and-touch-only-slowmo.md)。先重現，再分成缺陷、設計改動、調校；沒有證據的修正不做。
- **初始包只剩約 0.06 kB**（389,489／389,546 bytes，`tools/check-bundle-budget.mjs`；12-17 音效換檔經使用者同意加 100）：下一個動到初始包的包會撞線，先找可以延後載入的東西，再談加量測值。

## 1. 現況

- **部署**：Cloud Run `tactical-os-00036-zf6`（12-17，含 SFX Kit 音效），`https://tactical-os-450392589080.asia-east1.run.app`；GitHub Pages 是同一版。預設 3D，`?r3d=0` 看 2.5D，`?r3d=0&align25=0` 看 2.5D 舊外觀。Cloud Run 只在使用者要求時部署。
- **雙管線**：3D 預設，2.5D 長期保留並對齊（[ADR 0048](adr/0048-dual-pipeline-coexistence.md)、[0049](adr/0049-default-3d-and-display-options.md)、[0050](adr/0050-last-mile-proposals-default-on.md)）。沙漠岩柱在 3D 與 2.5D 顏色不同是已知狀態（使用者 12-15 定 2.5D 先不換）。
- **還留著的分支與資料夾**：熔池 `feat/melt-v2`。最新的是 clone `C:\Git\_wt_lava-top` 裡的 v9（`dcb202e9`），沒 push；主資料夾同名的本機分支停在第三版（`5453b4a7`）。使用者 12-13 定先放著，分支和 clone 都不要刪。接回來時要補型別，因為嚴格空值檢查已開。
- **未提交變更**：`.codex/config.toml` 多了 `threejs-devtools` 的 MCP 設定、少了兩行註解，不是本線改的，別收進提交。
- **3D 外觀的來源**：[fft-anchor](plans/render-arch/fft-anchor.md)（色調）、[scene-design](plans/render-arch/scene-design.md)（場景）、[ADR 0045](adr/0045-obstacle-models-and-rock-cells.md)（障礙物）、[last-mile §7](plans/render-arch/last-mile.md#7-代做的決定與退回方法2026-12-09-從交接搬來)（退回方法）。
- **教訓**：其餘地形的模型先用舊精靈的來源（`tools/assets/blender/render_obstacle.py` 的 TYPES），不另找素材。
- **量測**：每包只跑一次 lint、test、build、`runtime-smoke --query=r3d=1`；重量測只在階段結尾跑，跑的時候不改原始碼（熱重載會讓結果全 0）。

### 已知紅（不擋）

- `r3d:shots`：沙漠頂面亮度 90.9 > 90（跟抽到的地圖有關）；熔岩影子邊緣（裂紋自發光混進剖面）。冰原影緣 12-15 已修。
- `r3d:capture-check`：合併前就紅。
- `r3d:fxtone-check`：彩度沒過；凍結幀約 800 px 每幀不同，來源未查。
- `r3d:bench-gate` 繪製次數超過門檻，只當警示（ADR 0052）。
- PLAY e2e 3D，iPhone 直向「技能鈕拖到敵人」：偶發，12-15 夜間 4 次紅 1 次，找不到畫面內的敵人，原因未查明；失敗時會印敵人位置。
- 滿載偶發、單獨跑過：`AgentRunner`、`SetDress`、`StatusResume`。`e2e:ui` 有 touchmove 警告。

### 提案沒做

- VFX 零件預載（要量化種子與零件目錄，屬架構改動；最長單幀量過 116.5 ms）。
- 施法圈與警告格底下的地被壓暗；液面（新繪製與半透明著色器）。
- 中心點 `{0,0}` 有三處定義，要收成一處。

## 實機紀錄

- 12-09：穩 60 FPS，五個旗標全開（`cam`、`tilt`、`fall`、`dots`、`tonecurve`）。
- 12-10：iPhone 一次「3D 無法使用（init-failed）」退回 2.5D；12-11 重開沒再發生。再碰到時 DISPLAY 提示下方會有錯誤訊息，截圖後查。
- 12-15：3D 預設版長跑沒閃退、順；2.5D 對齊版五地形看過，技能光過曝可接受；草擺幅度夠了；PLAY 四類都卡（就是 12-16 上線那幾包要解的）。
- 12-16（PLAY 12-16 版試玩）：SF 框（鏡頭跟隨框）不該顯示，就算顯示也太醜；手機點冷卻中的技能鈕會進慢動作，冷卻中就不該能點；普攻改自動、點敵人就走過去打（MOBA 式）。已在 `fix/play-feedback-1216` 改：SF 框預設關、拿掉普攻鈕，見 play-feel §2.4。

## 2. 等使用者回答


0. **新音效實際玩一局聽**：音量是用數字對齊舊音的，遊戲裡沒人耳聽過；太大或太小說哪個音，改 `data/audio/cues.ts` 的 gain。

1. **PLAY 試玩**（12-16 版，還沒有回饋）：桌機右鍵下令、左鍵拖鏡頭順不順；手機縮放有沒有記住、擠在一起時點不點得準；走到一半改方向還會不會跳。存過 Quick Cast 的瀏覽器會照舊值。
   - 知情項：手動縮放過一次，PLAY 就不再回到自動縮放；改版前錄的 PLAY 回放可能走樣，而且不跳「舊規則」提示。
2. **順手看**：沙漠與混戰的單位、主角輪廓、3D 羊走路與被擋住。看到問題就解鎖待辦「等證據才動」對應的幾條。

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/ 預設 3D；?r3d=0 看 2.5D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
```
