# 毀滅隕石（`mr_u1`）換成 #4911 slagfall

你在獨立 clone `C:\Git\_wt_slagfall`，分支 `feat/meteor-slagfall`。先讀 `AGENTS.md`、`docs/adr/0059-live-ultimates-in-3d.md`、`tools/assets/vfx-film/`（`bake.mjs`、`build-live.mjs`、`recipes.mjs`）、`engine/render3d/fx/LiveUlts.ts`。

## 目標
使用者覺得現在的隕石（#2779 Meteor Heart）「有點微妙」，親自選了特效庫的 #4911 `atlas:slagfall`。它只有新版才有：
- 現用：`C:/Git/_refs/sunnev-eteru-threejs-vfx`（`e3044a5`，three 0.180）。其他 56 支都用它打包。
- 新版：`C:/Git/_refs/sunnev-eteru-threejs-vfx-2026.12.24`（`a97ab4e`，three 0.187，沒有 `node_modules`；three 用本 repo 的 `node_modules/three`）。效果資料在 `src/packs/atlas/impactsData.js`。

做完後：`mr_u1` 的即時 3D 版與連續圖版都是 slagfall，落地那一刻對準傷害（`MR_U1_IMPACT`，照舊由配方的 `hit` 決定）。

## 硬限制
1. **其他特效一個位元組都不變**：`eteru-ults/index.js` 不重新打包；`ults.json` 與 `filmManifest.ts` 只有 `mr_u1` 那一筆能變；不重烘其他圖。新版的引擎另外打成一包（例如 `engine/render3d/fx/eteru-atlas/index.js`），由 `LiveUlts` 照配方選用哪一包。
2. 兩個參考包資料夾只讀，不安裝套件。
3. 新的一包也要延後載入、在讀取畫面後面準備好（ADR 0067），暖機要涵蓋它用到的著色器。舊包因為少了 #2779 而多出來的程式不用清。
4. 模擬、判定、傷害時間、`constants/combat.ts` 的高度不動。顏色維持熔岩橘紅，不和 `rb_u2`（#1525）、`rr_u3`（#2223）撞臉。
5. `bake.mjs`、`build-live.mjs` 用「每筆配方可以指定用哪一版參考包與 three」的方式支援，不要複製出第二份腳本。版本照舊釘 commit，對不上就報錯。
6. 授權（Apache-2.0）：新包的 LICENSE、NOTICE 放 `public/licenses/` 下自己的資料夾，檔頭標明修改；`docs/ASSET_LEDGER.md` 補一列。
7. 不 commit、不 push、不跑 npm install、不開瀏覽器、不跑整套測試與建置。`docs/HANDOFF.md`、`docs/TODO.md`、`docs/DECISIONS.md`、`docs/adr/**`、`CLAUDE.md`、`AGENTS.md` 不改。

## 你跑不了、留給主席跑的
烘連續圖（`bake.mjs mr_u1`）要開瀏覽器。把指令、會改到哪些檔、怎麼判斷 `hit` 寫在回報裡。`ults.json` 的 `mr_u1` 若能不開瀏覽器就算出來（`--live` 那段只讀目錄資料），請直接算好；不行就說明。
`hit`（落地占整段的比例）請從效果原始碼的階段時間推出來，寫清楚依據；主席會看圖校正。

## 驗收
- `npx tsc --noEmit` 0；相關單支測試（`LiveUlts`、`FilmPrepare`、`FilmWarm`、`SkillFilms`、`ultContact` 等）過。
- 新測試：`mr_u1` 用新包、其餘用舊包；兩包都算進載入清單。
- `git diff` 證明 `eteru-ults/index.js` 沒變、`ults.json` 只差 `mr_u1`。
- 回報：改檔清單、新包大小（原始與 gzip）、留給主席的指令、你沒把握的地方。先寫結論，300 字內，細節用表。

長指令照 `AGENTS.md` 的方式分段跑。遇到硬限制互相衝突就停下回報，不要自己放寬。
