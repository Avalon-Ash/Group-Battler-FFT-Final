# 文件分工整理報告

## 改動

- 重寫 `docs/HANDOFF.md`，25 行。新增 `docs/TODO.md`，含排程、擱置和實機細節。
- 原樣封存 HANDOFF。WORKLOG 依驗收退回原位，檔頭加一行封存標記，原文逐位元組保留。
- 更新 `AGENTS.md`、`README.md`、`DECISIONS.md`、`METHODOLOGY.md`、`PROJECT_MAP.md`、`ART_STYLE_BIBLE.md`、`BAKED_RENDERING_DESIGN.md`、`VISUAL_ROADMAP.md`。
- 更新 `docs/plans/` 的 `render-arch.md`、`render-arch/visual-backlog.md`、`optimization-2026-11.md`、`play-mode.md`、`play-leftovers.md`、`vfx-relook.md`。來源指到封存，現行工作指到交接或待辦。
- 更新 `.claude/skills/` 的 `agent-prompt`、`art-round`、`rebaseline-fidelity`、`review-round`。美術輪開工前定標，交圖給兩位沒看過前幾輪的評審各打一次，取低分。

## 舊待辦的去處

- 地基、地形、單位、畫家橋、HUD、固定回放與量測頁 → 已完成。查 WORKLOG EM～ER、`git show 59ca8d10`。
- iPhone 閃退、L0～L3、讀取頁釋放與重載 → 已完成本包。程式 clone `1fffc6ed`，文件 `7a0936c0`。後續整包長跑仍待實機。
- M1 減少畫布、MSAA 與地塊著色器早退 → 已完成。程式 clone `b1d1ef92`、`5cdd13f7`、`36809ae7`。
- M3 液面圖集 → 擱置。FIRE 危害區仍用它，查 `git show 153f3148:docs/HANDOFF.md` §2.0。
- 資料縫後續、recovery、0040 原三包與固定回放代理門檻 → 擱置。查 `seams.md` 實機更新、程式 clone `b10c69c2` 的 ADR 0042。
- 地面特效合批 → 已完成。程式 clone `b10c69c2`，文件 `6442bca3`。
- 拖曳光、小動態、轉向、冰原霜與崖邊 → 已完成。程式 clone `a5e32ef2`、`6ce9ba08`、`2f621420`。
- 手機同鏡位板工具、泛光與抗鋸齒量測 → 已完成。程式 clone `efe52460`、`6627a4b3`，查 `diag/post-iphone.md`。
- 沙漠影子與戰鬥中可讀性 → TODO。已有 `924dac6c`，但沙漠只有一位評審，單位盲評沒結論。查 session-017 第 5 點。
- 光束寬度歸零、裁切回傳與 drape-check → 已完成程式修正。法陣漏塊 → 擱置待重現。程式 clone `0ec08574`、session-017。
- 單位合批、單元驗證、著色器放置 ADR、編譯修正 → 已完成。程式 clone `f0432b8e`、`23c10908`。
- 合批整套桌機閘門 → TODO。session-017 中斷點 2。嚴格低縮放與偶發長幀、load-check、保真頁問題 → 擱置待重現。
- 女性模型 → TODO。session-017 中斷點 3，程式 clone 的 `git status -sb` 有打包草稿。
- 第三陣營起換色 → TODO。session-017 中斷點 4，型錄仍記 `hueIgnored`。
- 奧義爆光 → TODO。session-017 中斷點 4，仍畫在 2D 疊層。
- 主角輪廓光 → TODO。session-017 中斷點 4，3D 特效仍缺輪廓。
- 變羊 → TODO。session-017 中斷點 4，3D 尚未換羊模型。
- 剪影去模板、影邊閃動、拖曳光粗細、屍體影子 → 擱置。看實機和盲評，見 `visual-backlog.md`。
- 額外手機連續板、雲端 iOS 模擬、轉場讀取進度 → 擱置。查舊交接 §2.0、`MEASUREMENT.md` 和 `loading.md`。
- 實機 FPS 門檻、超預算時降畫質、部署、合併、push → 問使用者。照 session-017 與 `seams.md`。
- 預設渲染器與清舊程式 → TODO，手機過關後做。各 clone 清理 → TODO，內容回 `main` 後由開線主席查。依本輪指示。
- 四條稽核線已收下的項目、常數快照退役 → 已完成。查 WORKLOG EP、`e0d0db86`、`9560483e`。
- 稽核遺留 C2.8、C2.9、部分 C2.11、C2.13 後半、戰鬥測試缺口及聲場位置 → 擱置。查 WORKLOG EP、`walls-audit-response.md`。
- 稽核遺留 agy 白名單、npm 攔截、渲染提醒誤判、`touchmove`、高 DPR 預覽 → 擱置待重現。查舊交接 §2.0b。
- O.1、O.5～7 舊打光效能、裁切、重錄與平台量測 → 擱置。舊線只修阻礙上線的錯。查 `render-arch.md` §1、`ea5ebbfe`。
- O.2～4、O.8～9 舊受光、法線圖、月光影形、屍體跳變、狀態層、黃昏、特效和換模型 → 擱置。查 WORKLOG DZ、EA、EB、EC。已上線的小修不再排。
- PLAY 和 K1～K4、指令收斂、工具佈陣 → 已完成。查 WORKLOG CU～CY、DH～DJ、DN～DP，`6157717a`。
- 暫停取消詠唱、回放指紋自動閘門、PLAY 與 Inspector 偶發 → 擱置待重現。正常送出事件與回放提示已完成，見 `26c37fa9`、`102f4ba8`、`5a28f976`。
- G5 設計 → 問使用者。查舊交接 L.3 與開案書 G5。
- 手動復原與突進算不算瞬移 → 問使用者。查舊交接 L.1、D。
- 回放跳轉 → 已完成。拖曳時間軸 → 擱置待操作需求。查 WORKLOG BX、舊交接 L.1。
- J 技能平衡與低使用率機動技 → 擱置。使用者選不補刀。查 WORKLOG CV、CX。
- 大逃殺職業 → 擱置。使用者說職業先別動。查 WORKLOG CZ 與舊交接邏輯線。
- G、H 的過早逃跑、繞圈、戰士互彈，以及座標下陷與量測問題 → 擱置。查 WORKLOG BT、DECISIONS §5、舊交接 §1。
- I、P3、烘焙 Phase 2～3、轉場尖峰 → 擱置。看新瓶頸或新閃退。查 WORKLOG BH、BV、ED，`7f7f258d`。
- A、M、N 的小狀態零件、聖印衝擊、兩種持續傷害畫面 → 擱置到下一輪定標。查 WORKLOG BP、BR 與舊交接 N。
- E、F、J 的導播漏拍、擊殺播報、連線與多段命中 → 擱置待實機證據。導播底部避讓已完成，查 WORKLOG CL、BM。
- K 音檔重試 → 已完成，`b7e6905d`。真實網路缺聲 → 擱置待回報。
- 舊 §3 實機回饋 → 問使用者，操作細節在 TODO。遮罩串流的回饋只適用舊試驗版，查 `ea5ebbfe`。
- 交接瘦身與美術定標指引 → 已完成。查本次文件差異。

## 決策與建議

- DECISIONS 刪掉舊渲染全面禁令、撤掉舊 Cloud Run 部署安排、舊遠端分支清單、素材等正式版再換、舊額度分工。舊 main 遮罩串流與棋座進遮罩改為回退狀態。近戰實機已確認，合併原本兩筆。
- 追加黃昏方向、手機特效圖縮小可接受、拖曳光、背水一戰先維持紅色、大逃殺先不調職業。
- ADR 候選一：文件分工與封存例外部分修訂 0004。依據為本輪指示與搬檔驗收。
- ADR 候選二：回放用規則指紋判相容，部分修訂 0018。依據為 `102f4ba8`、WORKLOG EJ。渲染 ADR 0041～0043 已在程式 clone。
- 建議改 CLAUDE.md「文件分工」：自動載入只留交接和工作方法。加入 TODO、ADR、小決定和封存的分工。移除 WORKLOG 加節規則。席位段落的額度改查全域額度指引，美術輪補定標關卡。維持原檔至使用者授權。
- 兩邊日後整合時，保留本次文件分工，併入程式 clone 的 ADR 0041～0043 與索引，再重驗封存路徑。

## 驗收與阻礙

- 使用下列指令。兩行 Git 都輸出 `88080a46052e67d70f2f365545815eeef2016576`。Node 輸出 `archiveMatchesGitBlob=true`。
```powershell
git -c safe.directory=C:/Git/Group-Battler-FFT-Final rev-parse HEAD:docs/HANDOFF.md
git -c safe.directory=C:/Git/Group-Battler-FFT-Final hash-object --no-filters docs/archive/HANDOFF-2026-12-02.md
node -e "const f=require('node:fs'); const g=require('node:child_process').execFileSync; const a=f.readFileSync('docs/archive/HANDOFF-2026-12-02.md'); const b=g('git',['-c','safe.directory=C:/Git/Group-Battler-FFT-Final','cat-file','blob','HEAD:docs/HANDOFF.md']); console.log('archiveMatchesGitBlob='+a.equals(b));"
```
- `npx vitest run tests/DocDrift.test.ts tests/AdrIndex.test.ts tests/HarnessContract.test.ts tests/ToolsReferenced.test.ts` 得 25 過、2 紅。AdrIndex、ToolsReferenced 全過。
- DocDrift 在改前就紅。原交接的 `UnitBatches.ts` 只存在程式 clone，逐位元組封存後仍會被掃到。搬 WORKLOG 又新增過時路徑和欄位錯誤，故已用原位封存方案。
- `node tools/agent/sync-codex-contracts.mjs` 寫入 `.agents` 時回 `EPERM`。目錄唯讀，四份副本未更新，HarnessContract 的同步檢查因此報紅。
- Git 因目錄擁有者不同拒跑，改用每次指令的 `-c safe.directory=...`。背景工具的 WMI 啟動被拒，備援已跑完。最終 PID 54124 已退出，紀錄在 `tools/ui-e2e/out/agent-logs/docs-split-delivery.log`。
- 交接 25 行，報告 76 行。
- `git diff --check` 退出 0。Git 提示兩份原有 LF 文件日後可能轉成 CRLF。既有行尾保持原樣。唯讀 clone、CLAUDE.md、程式、測試、設定與既有 ADR 無改動。
