# 特效全面重評（2026-12-19 使用者指定）

## 結論（12-19 重評）

做法是先換共用零件：所有招都由零件拼成，底換好，100 多個配方一起變。造形照參考包重畫，沒搬它的程式或著色器（出處在[素材帳](../ASSET_LEDGER.md) §6c）。

| 類別 | 結論 | 內容 |
| :-- | :-- | :-- |
| 衝擊波 | 換 | 新零件 `wave`：亮前緣、往內的絲狀尾流、圓角六角；灰燼側是撕裂的火舌邊。接手所有「炸開」的環 |
| 命中爆閃 | 換 | 新零件 `burst`：熱芯、薄亮殼、長短不一的飛針 |
| 重擊地裂 | 新做 | 新零件 `crack`：分岔焦溝、溝底發光；接重擊、戰爭踐踏 |
| 火、煙 | 換 | 從描邊色塊改成雜訊算的火舌與煙團；危險格火場同步換 |
| 刀光 | 換 | 亮刃緣加往後淡掉的絲；揮砍、旋風、斷罪、處決共用 |
| 光柱、治療 | 換 | 光柱從兩條平色塊改成亮芯加絲狀光幕；治療加一圈往上升的光鞘 |
| 閃電 | 換 | 加粗、加外暈與分岔 |
| 奧義 | 換底 | 跟著零件換；光砲五招與六角罩維持上一輪的成品 |
| 格框、法陣 | 留 | 要貼齊六角格、要在原尺寸認得出來，乾淨的線比雜訊邊好 |
| 漩渦 | 換 | 順著旋臂的光絲加中心亮圈；黑洞、血月、惡靈附身共用。「時間凝結」詠唱中原本幾乎看不見的細弧也改用它 |
| 冰爆、碎石、槍口、傳送、投射物 | 留 | 參考版並排後不合用：冰是單向噴射、碎石是平面菱形、傳送壓過單位；我們的已經跟著新爆閃變好 |
| 待機餘燼、全域光環、地形氛圍 | 留 | 常駐的東西要安靜，參考版會一直亮在單位身上 |
| 勝利畫面 | 新做 | 原本只有文字；加兩個陣營的徽記（Nano Banana 3 出的透明圖，各約 60 kB，打完那一刻才載）。三個以上陣營的場不顯示 |
| 部署警告 | 換 | 從一直上下彈改成滑入一次 |
| 血條、飄字、狀態列、喊招 | 留 | 資訊用途，參考包沒有對應；使用者定過的口味（不堆圖示、橫幅太廉價）照舊 |
| 沒用到的網頁動畫 | 刪 | `index.css` 四組沒有任何元件使用 |

[六招總覽](eteru/parts-summary.jpg)。各情境對照圖（左兩格現行、右兩格新版）：[熔岩](eteru/parts-magma.jpg)、[冰原](eteru/parts-ice.jpg)、[混戰](eteru/parts-crowd.jpg)、[手機](eteru/parts-phone.jpg)、[2.5D](eteru/parts-25d.jpg)、[勝利畫面](eteru/victory.jpg)、[命中](eteru/parts-hit.jpg)與[近戰](eteru/parts-melee.jpg)和參考包並排、[剩餘類別和參考包並排](eteru/parts-rest.jpg)。真手機沒驗。

毒沼與重力場生成時不再每格播一次命中爆閃：範圍技一次鋪十幾格會疊成一片毛球，場地本身的淡入已經夠。

**六角的取捨**：藍方波前是圓角六角，看得出六角；灰燼側邊緣撕裂，底是六角但遠看接近圓。ART_SPEC §0 說不用圓形取代六角，這裡換來的是火舌感；要更六角就調小 `WAVE.ROUGH_DEPTH`、`ROUGH_RIM`。

**退回**：一整包是 `feat/vfx-shared-parts` 的提交，反向提交即可。只退一種零件：把配方裡的 `wave` 改回 `ring`（補 `thickness`）、`burst` 改回 `glow`；`flame`、`smoke`、`slashArc`、`pillar`、`spiral` 的畫法在 `FieldBakers.ts`，舊畫法在 `dbcec84e` 的 `PartBakers.ts`。

**畫法延後載入**：`PartBakers` 改成另一包（約 13.5 kB），啟動後才載；載到前零件是空白，載完自動重烘（真瀏覽器擋住那一包測過，3D 與 2.5D 都會自己補上）。主程式檔 263.5 → 約 253 kB。

**代價**：雜訊零件逐像素算，第一次用到時同步烘。同一招的零件會在同一幀一起烘，所以看單招加總（桌機、150 個特效、新舊各量兩次）：最久的「血月」舊 170／187 ms、新 151／170 ms；中位數舊 3～9 ms、新 4～5 ms；前一成舊 8～17 ms、新 15～16 ms。最久的幾招沒變慢，中段的招略慢。烘焙邊長上限 `FIELD.MAX_SIDE` 300 就是為了壓這個。要根治是交接裡的「VFX 零件預載」。手機沒量；`perf:guard` 的幀時間只量空地形，不能當特效的證據。

以下是開工時的交辦，留著查界線與工具。

## 使用者要的

原話（12-19）：

> 下一班把所有特效重新評估一次。我們畫的沒現在用這包好就萃取過來換掉，我們那是前幾代模型畫的暫代品本來就不太行
> 包含2D的UI特效，現在有NB3可以直接出透明圖該換就換。

「這包」是 Eteru v2026.12.7 的特效積木；NB3 是 Nano Banana 3（出圖工具，能出透明背景）。

## 這改變了什麼

- 現行特效是暫代品，不是要保護的基準。以前「已有同類零件就不做」的判斷作廢：[eteru-eval](eteru-eval.md) 表裡「不做：已有同類零件」「先不做：現行零件夠」共 23 個都要重比。`beam-tube` 就是這樣被誤判的。
- 比較一律放進真戰場並排看，不看總覽圖下結論。
- 參考版比較好就換。哪些換、怎麼換由主席看圖決定；合併進 `main` 與 push 仍要用卡片問使用者（兩題放同一張）。

## 範圍

| 類別 | 在哪 |
| :-- | :-- |
| 奧義 | `data/vfx/registry/ult_parts*.ts`、`data/vfx/ult_visuals.ts` |
| 小招、普攻、近戰、投射物 | `data/vfx/registry/` 的 `active_parts`、`basic_parts`、`melee_parts`、`shared_parts`；`data/vfx/projectile_visuals.ts` |
| 狀態、光環、危險格、地形氛圍 | `data/vfx/` 的 `status_parts`、`statusArt`、`faction_visuals`、`hazard_visuals`、`terrainAmbience` |
| 零件本身（上面全部的底） | `engine/renderers/vfxparts/PartBakers.ts`、`data/vfx/parts/partConfig.ts` |
| 2D 介面特效：戰場上 | `engine/renderers/hud/`、`engine/renderers/ult/`、`engine/renderers/status/`、`engine/presentation/hud.ts` |
| 2D 介面特效：網頁介面 | `index.css` 的動畫、`components/ui/`（`FactionWarning`、`VictoryOverlay`、`SystemMenu` 等） |

零件是共用的：改好一種零件，用到它的招一起變好。所以先比零件，再比個別的招。

## 已經換好，不重做

聖光結界（六角罩）、聚輝光柱（光砲）、灰燼穿心、血腥獵殺、死亡宣告、光速斬擊。做法與對照圖在 [eteru-eval](eteru-eval.md)。

## 建議的起點（可以換做法）

1. 先做一張總盤點：每種零件、每類介面特效各拍一張現況，和參考積木並排，標「換」「留」「要新做」。
2. 從用得最多的零件開始（環、火花、閃光、法陣、煙、火），再做分岔地裂（待辦已有做法），最後是個別的招與介面。
3. 透明貼圖可以考慮用 NB3 出：煙、火焰、法陣、刀光、飛濺、介面的勝利與警告裝飾。出圖前讀全域 `agy-call` 與 `gemini-api-call`；新檔記進 `docs/ASSET_LEDGER.md`。貼圖要能依陣營換色，也要算下載量。

## 不能動的

- 使用者定過的口味：奧義是半透明發光的能量構造體，不做實心物件；狀態表現在模型上，不在單位上堆圖示；播放列與工具列只有圖示、單列；介面標題不用中文；光束只給奧義。
- 授權：Eteru 是 Apache-2.0。照它的造形重畫只要在素材帳 §6c 記出處；直接搬程式或著色器，要附授權與版權聲明。授權不清楚的 6 個積木不用（名單在 eteru-eval）。
- 2.5D 和 3D 共用特效，兩邊都要看。新著色器要預熱，否則第一次施放會卡。
- 主程式檔只剩約 1 kB 就到上限（264.7 kB）。大量新增之前先騰空間，或讓特效資料延後載入；上限不放寬。
- 渲染工作同一時間只開一條。

## 工具

- 參考（只讀）：`C:\Git\_refs\sunnev-eteru-threejs-vfx-2026.12.7`，積木在 `src/blocks/`。
- 並排探針在 `tools/ui-e2e/out/blocks/`（不進版控，從專案根目錄執行）：`PORT=3301 node tools/ui-e2e/out/blocks/duel.mjs <招> <now|blk> <地形> [phone]`，環境變數 `R3D=0`、`CROWD=1`、`SPAN=1`、`FRAMES=1`。要比別的招，在檔案開頭的 `SET` 加一列。`sheet.mjs` 拍總覽，`board.py` 拼圖。
- 改畫面前先存現行版的圖，再動程式。
- 3D 的裁切外形要是凸的、邊不能退化，否則整個不裁切（`tests/LanceBeam.test.ts` 有例子）。

## 怎樣算完成

- 範圍表每一類都有結論，附真戰場對照圖；換掉的在森林、熔岩、冰原、混戰、手機尺寸、2.5D 都看過。
- lint、測試、建置、兩條管線實跑、`perf:guard` 通過；3D 另跑 `render-verify` 列的檢查，已知紅看 [交接](../HANDOFF.md)。
- 可以分批上線，每批送一次對照圖。

## 奧義全面換新（使用者 2026-12-19 要求）

做法在 [ADR 0058](../adr/0058-ultimates-play-prebaked-films.md)。44 招換成參考包的特效，每招用哪一個如下（編號是參考包的特效編號）：

| 奧義 | 換成 | 奧義 | 換成 |
| :-- | :-- | :-- | :-- |
| 王者之風 `tb_u2` | #1517 Throne of Dawn | 絕對防禦 `tb_u3` | #805 Cathedral Ward |
| 泰坦降臨 `tb_u4` | #717 Divine Hammer | 鋼鐵長城 `tb_u5` | #4509 Glass phalanx |
| 雷霆之怒 `wb_u1` | #4799 Five-pronged bolt | 破曉聖擊 `wb_u2` | #663 Supernova |
| 誓約勝利 `wb_u3` | #1685 Judgment of Dawn | 劍刃風暴 `wb_u4` | #964 Thousand Cuts in Stilled Time |
| 極地冰河 `rb_u1` | #458 Frozen Shatter | 星辰墜落 `rb_u2` | #1525 Rain of Ashes |
| 穿日神矢 `rb_u3` | #575 Solar Beam | 六芒封鎖 `rb_u4` | #1693 Constellation of Ashes |
| 疾風百矢 `rb_u5` | #2171 Constellation Bow · Crown | 奧術漩渦 `mb_u1` | #660 Gravity Well |
| 絕對零度 `mb_u2` | #474 Absolute Zero | 時間停止 `mb_u3` | #4731 Thirteenth hour |
| 奧術洪流 `mb_u4` | #656 Arcane Mandalas | 神聖干涉 `sb_u1` | #710 Angelic Wings |
| 復活之光 `sb_u2` | #711 Resurrection Pillar | 英勇讚美 `sb_u3` | #705 Healing Nova |
| 神之怒火 `sb_u4` | #1577 Gates of Dawn | 寧靜之雨 `sb_u5` | #487 Frost Aurora |
| 處決斷頭台 `tr_u1` | #273 Crimson Slash | 亡靈瘟疫 `tr_u2` | #629 Plague Burst |
| 不朽屍王 `tr_u3` | #815 Bone Armor | 永恆夢魘 `tr_u4` | #4741 Abyssal gaze |
| 鮮血之牆 `tr_u5` | #812 Blood Barrier | 諸神黃昏 `wr_u1` | #409 Fire Pillar |
| 血腥旋風 `wr_u2` | #412 Fire Tornado | 惡魔降臨 `wr_u3` | #433 Wings of Fire |
| 千刃魔相 `wr_u4` | #1537 Arsenal of Ashes | 毀滅重擊 `wr_u5` | #416 Inner Combustion |
| 焦土衝擊 `rr_u2` | #402 Fireball Detonation | 煉獄火雨 `rr_u3` | #2223 Meteor Cascade · Blaze |
| 末日審判 `rr_u5` | #1729 Apotheosis of Ashes | 毀滅隕石 `mr_u1` | #4911 Slagfall（2026-12-28 使用者改選，原 #2779） |
| 時間凝結 `mr_u3` | #1638 Hourglass of Night | 末世毒雨 `mr_u4` | #2226 Meteor Cascade · Venom |
| 靈魂爆燃 `mr_u5` | #1717 Heart of Ashes | 靈魂連結 `sr_u1` | #4749 Six poles |
| 鮮血契約 `sr_u2` | #641 Blood Nova | 靈魂放逐 `sr_u3` | #794 Shadow Passage |
| 猩紅血月 `sr_u4` | #1561 Eclipse of Ashes | 惡靈附身 `sr_u5` | #2234 Soul Pressure · Void |

- 沒換的 6 招已經是照參考包做、使用者採用過的：聖光結界 `tb_u1`、光速斬擊 `wb_u5`、聚輝光柱 `mb_u5`、灰燼穿心 `rr_u1`、血腥獵殺 `rr_u4`、死亡宣告 `mr_u2`。
- 沒有一招需要自己刻。
- 增減益圖示：20 個換成 NB3 出的圖集，血條上方與 Inspector 共用（`engine/renderers/hud/StatusIconSheet.ts`）；圓底與增減益色框不變，圖集載不到時退回零件字形。
- 退回方法：還原這一輪的合併提交；只退一招就把它的 `film(...)` 換回舊的 emitter。

### 3D 改即時運算（使用者 2026-12-20）

連續圖每招只有 24 格，播 1～2.8 秒等於每秒 8.6～25 格，和 60 FPS 的畫面對不上。3D 改成直接跑參考包的原始特效（[ADR 0059](../adr/0059-live-ultimates-in-3d.md)），2.5D 照舊播連續圖。

- 44 招都看過新舊同時刻並排：造形、大小、時間點對得上，細節比連續圖清楚。已知差別：`tb_u2` 爆開的塵雲比連續圖平、冰原上較淡；`mb_u3` 的罩子放大看比連續圖實。
- 手機尺寸（觸控、解析度 0.45 倍、降一級細節）另看 6 招並排和 2 招連續六幀，細線沒有閃爍；同一招兩份同時播也看過 3 招。
- 身上狀態的每秒 30 格只在品質第 0、1 級；手機跑不動、自動降到第 2 級以下時減半（仍有淡接）。
- 疊光照原特效的 sRGB 畫布換算，多層疊光停在 1；直接在線性空間加會把底盤糊成實心一片。
- 20 人混戰、人人連放奧義，和換之前的 `main` 交替量（RTX 4070，品質釘在第 0 級）：機器較安靜的三對，新版 20 秒內的幀數少 7%、11%、25%；另外五對被別的程式干擾，不採計。繪製次數多約 10～19%。手機尺寸只量一對，中位都是 6 ms，幀數少 7%，同時最多 10 招。手機實機的幀時間與開場等待沒量。
- 第一次載入多約 1.3 秒（桌機）、1.5 秒（手機尺寸、CPU 降速 4 倍），因為 44 招都在開門前編好，開戰後不會因編譯卡頓。
- 手機尺寸混戰（20 人、14 種狀態）：73 次施放全部即時，記憶體峰值 143 MB（換新前 175 MB），沒有零件被擠掉。桌機頂到 192 MB 上限是換新前就有的，重載次數多 5～18%，列在待辦。
- 冰原、熔岩、沙漠都對過；站在特效裡的單位沒有誤上陣營色剪影。
- 退回：網址加 `?ults=0`（不下載也不編譯）；要全面退回就把 `LiveUlts` 的預設改成關。

## 單位身上的增減益換新（使用者 2026-12-20 要求）

19 種都從參考包挑現成的，改成該狀態的色帶後算成循環圖（[ADR 0058](../adr/0058-ultimates-play-prebaked-films.md)）。一個單位最多同時畫兩組，控制優先。循環圖每秒 30 格，相鄰兩格淡接（ADR 0059）。

| 狀態 | 換成 | 狀態 | 換成 |
| :-- | :-- | :-- | :-- |
| 暈眩 | Paralysis #907＋頭上三顆立體星星（12-24） | 沉默 | Silenced #913 |
| 恐懼 | 頭上的立體小骷髏（12-24，原本是 Curse of Weakness #760） | 嘲諷 | Battle rage crimson #2594 |
| 禁錮 | Entangling Vines #564 | 凍結 | Frozen #904 |
| 凝滯 | Time Barrier #848 | 放逐 | Ghost Form #829 |
| 變羊 | Blessing amethyst #2585（羊保留） | 致盲 | Veil of Blindness #791 |
| 緩速 | Slowed #914 | 易傷 | Overheated Gear #948 |
| 燃燒 | Burning #901 | 中毒 | Diseased #925 |
| 再生 | Health Recovery #918 | 加速 | Haste storm #2603 |
| 反傷 | Orbiting Shields #831 | 吸血 | Cursed #924 |
| 無敵 | Invulnerability #828 | 護盾 | Hex Shield #802 |

- 退回：還原 `data/vfx/status_parts.ts`、`ShieldPainter.ts`，並從 `main` 的 `c2e2cca3` 取回附件圖集與 `FrozenPainter`。

## 小招與命中特效換新（使用者 2026-12-20 要求優先）

做法在 [ADR 0060](../adr/0060-live-skills-and-60fps-films.md)。盤點 48 個登記特效，27 個實烘後進戰場和現行並排，換 13 個：

| 特效 | 換成 | 特效 | 換成 |
| :-- | :-- | :-- | :-- |
| 鮮血怒吼 `wr_a3` | #408 Fire Nova | 殘忍處決 `wr_a4` | #252 Heavy Slash |
| 治療圖騰 `sr_a3` | #703 Healing Flash | 戰爭踐踏 | #408（餘燼色） |
| 斷筋打擊 | #297 | 旋風斬 | #257 |
| 鮮血護盾 | #822 | 暗影之怒 | #752 |
| 斷罪重斬 | #274 | 稜鏡反射 | #317 |
| 雷擊命中 | #329 | 奧術爆破 | #677 |
| 聖光震爆 | #742（不透明度 0.55） | | |

- 留現行的 17 個：熔岩、邪能、嗜血狂熱、奧術命中、冰命中、六稜壁障的候選是實心色塊；物理命中、聖光命中、制裁震擊、冰霜禁錮、易位術、神聖癒合的候選比現行淡。第二輪各再試兩個以上（編號在幫手報告，刀光弧 #258 等 12 個、火花 #209／#37／#973、#647、#310、#430、#182、#806、#830、#818、#820、#722、#386、#473、#733、#918、#889），都沒贏。
- 沒試：危險格生成那一下（候選 #309、#887、#677 只烘了圖）、揮擊（0.15～0.2 秒太短）、投射物本體。
- 主席看圖的保留意見：聖光震爆仍偏大偏實；奧術爆破白線偏多；2.5D 在亮地面上，戰爭踐踏、暗影之怒、旋風斬、聖光震爆比現行淡。
- 對照板在 `tools/ui-e2e/out/skill-renew/boards/`（不進版控）：`batch1`～`batch4`（27 個候選）、`A_resize`、`A2_25d`、`A2_ice`、`A2_crowd`、`A2_phone`、`live_vs_film_*`。盤點表 `tools/ui-e2e/out/skill-renew/INVENTORY.md`。
- 退回：單招的把 `impactFx` 與 `visualHitEffect` 改回舊 id；登記特效的刪掉 `FX_REPLACED` 那一列。
- 沒驗：真手機；冰原、混戰、手機尺寸的板主席沒逐格看；奧義在 2.5D 第一次施放的解碼延遲沒量。
