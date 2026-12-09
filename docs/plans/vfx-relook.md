# 打光下的技能特效重看與修法規格（vfx-relook，2026-11-29，C 線）

> 給 A 線（渲染線）直接照做的規格。本檔只量、只寫，不改 `engine/`、`data/`、`constants/`。前情見 [封存交接 O.8](../archive/HANDOFF-2026-12-02.md#2-下一步)與`docs/plans/visual-experiment/F3_vfx_blind_review_codex.md`（打光前、一位評審）。
> 對照板與數字都在不進版控的 `tools/ui-e2e/out/vfx-relook/`（工作樹 `C:\Git\_wt_lit_plan`）（11-29 工作樹拆掉，它的 `tools/ui-e2e/out/` 整個搬到 `C:\Git\_asset_staging\evidence\wt_lit_plan_out\`），用附錄 B 的指令可重產。

## 0. 摘要

**打光讓特效更糟，不是更好**：同一招打光開（lit=1）與關（lit=0）並排盲評，兩位評審都偏好 lit=0 的有 6 招（`mb_u2`、`tb_a1`、`wb_a1`、`tb_u1`、`sb_u1`、`rb_u1`），都偏好 lit=1 的只有 `mb_a1`；取兩位低分加總 lit=0 158、lit=1 153（12 招 × 20 分）。量到的原因是**打光把特效的亮區變大、色相洗掉**：12 招亮區（亮度 ≥ 200 的像素）都變大，多 13～86%；10 招命中時亮區的彩度明顯下降（例 `rb_u1` 50.9 → 28.9、`mb_a1` 58.3 → 26.8，另兩招差 < 1）。兩位評審都獨立說出同一句話：發光的大塊區域變成「奶白」平塗。調打光常數（泛光、特效餘光、分色、特效增益）都拉不回色相（§2.4），要改著色器（S5）。

F3 的三個共通問題在打光下**都還在**；打光另外帶來兩個新問題（特效奶白化、護盾裡的施法者頭部發白）。

| 規格 | 一句話 | 改什麼 | 只改資料？ |
| :-- | :-- | :-- | :-- |
| S1 起手預兆提前 | 主動技的陣營預兆在命中前 0.25 s 先出現在目標點，起手不再只有施法者腳下那個共用法陣 | `data/vfx/SkillSequences.ts` | 是 |
| S2 命中閃光 | `flash()` 改柔光、縮小，打光開時變成光＋小核心，不再在臉上貼硬白球 | `data/vfx/registry/basic_parts.ts` | 是 |
| S3 奧義命中包陣營色 | 藍方共用命中包的柔光改皇家藍，金色只留在環與放射 | `data/vfx/registry/ult_parts.ts` | 是 |
| S4 冰封危害 | 冰封格的地面光與冰塊降亮度，不再整片奶白 | `data/vfx/hazard_visuals.ts` | 是 |
| S5 打光的特效色調 | 特效像素保色相（根治）；`EMISSIVE_GAIN 1.2 → 1.0` 只縮亮區（暫解） | 著色器；暫解在 `constants/lighting.ts` | 暫解是，根治要改著色器 |
| S6 護盾裡的頭 | 打光開時護盾或光環裡的施法者頭部發白：先逐層找成因（已排除遮罩覆蓋率），再改 | 著色器（推測） | 否 |
| S7 詠唱法陣帶方向 | 施法者腳下法陣依目標方式（敵、友、自身）長得不一樣 | `UnitAuraPainter`（painter） | 否 |
| `sb_a1` 神聖癒合 | 換成自己的治療資產：從腳下升起、到肩高為止的短光柱，不落白閃、不衝到畫面頂 | 新資產＋`active_visuals.ts` 的 `impactFx` | 是 |
| `rb_u1` 極地冰河 | 前排冰稜降到肩線以下、0.4 s 起變半透明，冰稜底加一圈金色六角 | `ult_parts_blue.ts` | 是 |
| `wb_a1` 旋光劍舞 | 先把特效錨點從敵人移回施法者（射程 0 的技能現在畫在敵人身上），再換成自己的旋斬資產：兩道劍弧繞施法者一圈，白爆拿掉 | `VisualSystem.resolveSequenceTarget`；新資產＋`active_visuals.ts` 的 `impactFx` | 錨點是呈現層程式，其餘是 |
| `mb_u2` 絕對零度 | 冰封格照 S4、冰殼半透明，最亮點回到中心 | `ult_parts_blue.ts`＋S4 | 是 |
| `rb_a1` 霜寒法球 | 冰屑與閃光縮小，冰封格照 S4 | `active_parts.ts`＋S4 | 是 |
| `tb_u1` 聖光結界 | 光盾半透明、命中柔光改 S3 的藍 | `ult_parts_blue.ts` | 是 |
| `rr_u3` 煉獄火雨 | 火場每格的火舌與地面光減量，打光的零件光不再撞上限 | `hazard_visuals.ts` FIRE；上限排序是渲染程式 | 前半是 |
| `mb_u1` 奧術漩渦 | 奇點改藍方色階、白色碎片減半；洋紅地磚的來源沒查明 | `ult_parts_blue.ts` | 是 |

## 1. 怎麼量

- **拍法**：`npm run perf:vfx-strip`（`tools/ui-e2e/vfx-strip.mjs`），每格 0.05 s，最多 60 格。森林（FOREST，和 F3 同一個場景，接續比較用）、虛空（VOID，判讀主力：沒有樹冠擋住目標）、冰原（ICE，最亮的底）各拍 lit=1 與 lit=0。藍方 F3 十招＋上一包量到光暈最多的兩招奧義 `rr_u3`、`mb_u2`，再加紅方對應的十招（陣營對照）。基本拍攝 98 條、打光參數對照 31 條以上，全部拍到、0 失敗（各資料夾 `strips.json` 的 `failures` 皆空）。
- **顯示卡**：每次執行都印出並寫進 `strips.json` 的 `gpu`：`ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 …, D3D11)`（本包給 `vfx-strip` 加了這一欄）。
- **對照板**：新工具 `npm run perf:vfx-board`（`tools/ui-e2e/vfx-board.py`）。每招兩張：`_1` 關鍵格原尺寸（起手、起手中段、命中前 2 格、命中、命中後 3 格、命中後 8 格、最後一格），`_2` 命中格放大兩倍的彩色與灰階、整個畫面縮半。所有圖兩邊都 ≤ 2000 px，讀圖工具不會再縮。另有總表（每招起手中段、命中、命中後 3 格）。
- **數字**（`--metrics`，每條長條各一組；全部相對第 0 格）：
  - `bright`：亮度 ≥ 200 的像素最多多出幾個（亮區面積）。
  - `white`：最暗通道 ≥ 235 的像素最多多出幾個，括號是這種格的格數。
  - `chroma`：命中那一格亮區像素的平均彩度（最大減最小通道，0～255）；越低越接近白或奶白。
  - `cover`：命中後目標身體框（腳點上方 26 px、下方 18 px、左右 14 px）平均變化 > 35 的格數。**這個數字會把傷害數字、受擊動畫、狀態圖示也算進去**，只當輔助，判斷以看圖為準。
- **打光參數對照**：`vfx-strip --lighting '<json>'` 只在那次執行覆寫 `LIGHTING`，不動程式。

## 2. 重看的結果

### 2.1 F3 的三個共通問題，在打光下

| F3 的問題 | lit=0（VOID） | lit=1（VOID） | 證據 |
| :-- | :-- | :-- | :-- |
| 10／10 起手都是同一種同心環 | 還在 | 還在：環只差在顏色，打光後環境變暗，環反而更顯眼 | `sheets/lit1_VOID_blue.png`、`lit1_VOID_red.png` 第一格；兩位評審都把「起手環一樣」列進共通問題 |
| 7／10 在目標臉上疊白閃或光柱 | 還在 | 還在，而且白閃變大：白色硬核縮小（`white` 下降），但外圍的亮區更大（`bright` 上升 12～95%） | `boards_VOID/*_2.png`；表 2.2 |
| 6／10 藍方以金黃為主 | 還在 | 還在；奶白化讓金與藍都更淡 | 盲評陣營分、評審 r2 共通問題第 3 名 |

**起手為什麼全是同一種環**（讀碼）：主動技的序列（`data/vfx/SkillSequences.ts` `buildActiveOrMobilitySeq`）沒有 `hitAt`，`engine/presentation/VisualSystem.ts:93-94` 把序列延後到詠唱結束（＝傷害那一刻）才開始。所以序列裡的「起手預兆」（`FX_IMPERIAL_SCAN`、`FX_IMPERIAL_HALO`、`FX_COVENANT_*`、`GRID_PULSE`）其實和命中同時播在目標點上，詠唱期間畫面上只有 `UnitAuraPainter` 的共用法陣（`CAST_RING`，色階＝陣營×屬性）。這解釋了 F3 的 `wb_a1`「6 格仍是施法者身上的環，7 格已跳出傷害」。

### 2.2 打光帶來的新問題（數字）

`python tools/ui-e2e/vfx-board.py --a lit0_VOID --b lit1_VOID --pair <12 招> --metrics metrics_VOID.json`（`out/vfx-relook/metrics_VOID.json`）：

| 招 | bright lit0 → lit1 | white lit0 → lit1 | chroma lit0 → lit1 | cover lit0 → lit1 |
| :-- | --: | --: | --: | --: |
| `tb_u1` | 9787 → 13138 | 3652 → 4580 | 39.8 → 39.2 | 9 → 12 |
| `tb_a1` | 1527 → 2723 | 471 → 385 | 39.9 → 21.4 | 1 → 9 |
| `wb_u1` | 7299 → 12933 | 4291 → 2101 | 41.7 → 29.7 | 10 → 14 |
| `wb_a1` | 7902 → 10054 | 3693 → 200 | 23.5 → 15.8 | 7 → 8 |
| `rb_u1` | 5581 → 7260 | 2480 → 986 | 50.9 → 28.9 | 13 → 13 |
| `rb_a1` | 12871 → 14514 | 6814 → 1890 | 41.1 → 25.0 | 20 → 20 |
| `mb_u1` | 6507 → 12083 | 3440 → 3731 | 21.5 → 21.4 | 29 → 29 |
| `mb_a1` | 6465 → 8435 | 3968 → 253 | 58.3 → 26.8 | 10 → 11 |
| `sb_u1` | 4669 → 7261 | 1677 → 2050 | 37.7 → 25.4 | 29 → 29 |
| `sb_a1` | 7518 → 8983 | 4960 → 200 | 32.6 → 15.6 | 10 → 11 |
| `rr_u3` | 3568 → 6654 | 507 → 712 | 82.7 → 71.3 | 29 → 29 |
| `mb_u2` | 33050 → 42473 | 15712 → 11100 | 42.0 → 27.1 | 29 → 29 |

森林與冰原同方向（`metrics_FOREST.json`、`metrics_ICE.json`：12／12、5／5 招 `bright` 上升）。29 是長條上限（60 格、命中在 31 格）：奧義在拍攝結束時目標仍被蓋住，後面沒拍到。

1. **特效奶白化**：打光開時，特效像素在著色器裡是 `albedo × EMISSIVE_GAIN(1.2)`（`engine/renderers/lighting/shaders.ts:185`），之後整張畫面過逐通道的 filmic 色調映射與「亮部偏暖」分色（`shaders.ts:207-214`）。【推論，未驗】飽和的冰青、紫、金在高亮處三個通道一起被壓到接近 1、再被推暖，就成了奶白；另一個候選見 §2.4。打光參數對照（VOID，`sb_a1`、`wb_a1`、`rr_u3`、`mb_u2`）：
   - `BLOOM.STRENGTH 0`、`GLOW_LIGHT.STRENGTH 0`：亮區面積變化 < 1%（`metrics_ab_bloom0.json`、`metrics_ab_gl0.json`）。泛光與特效餘光不是主因。
   - `PART_LIGHT.MAX 0`：`mb_u2` 洗白格數 49 → 25，其餘 < 5%（`metrics_ab_pl0.json`）。
   - `EMISSIVE_GAIN 1.0`：亮區少 4～15%（`metrics_ab_em10.json`）。
   - `SPLIT_TONE`、`EMISSIVE_GAIN 0.9` 的結果見 §2.4。
2. **護盾或光環裡的施法者頭部發白**：`tb_a1` 打光開時施法者的頭在護盾稜柱裡變成一團白光（`boards_VOID/tb_a1_vs_tb_a1_2.png`，side B），`cover` 1 → 9 格、`chroma` 39.9 → 21.4；評審 r1 看到 f7～f59、r2 看到 f7～f15。`tb_u1`、`sb_u1` 也被兩位評審點到同一件事。【推論，未驗】稜柱與光環畫進特效遮罩，遮罩下的單位像素被當成發光（只乘 `EMISSIVE_GAIN`，不吃受光），[封存交接 O.3](../archive/HANDOFF-2026-12-02.md#2-下一步)的「狀態層被當成環境壓暗」是同一個問題的反面。已排除一項：`GLOW_COVERAGE 1.4 → 1.0` 頭部照樣發白（`out/vfx-relook/v_glowcov_tb_a1.png`，上＝現況、下＝覆寫，f7、f10；`metrics_ab_glowcov10.json`：`cover` 9 → 9、`chroma` 21.4 → 20.6），不是覆蓋率放大造成的。
3. **零件光撞上限**：`rr_u3` 的零件光一幀最多 64 盞（＝`PART_LIGHT.MAX`），60 格裡 29 格撞上限（`lit1_FOREST/strips.json` 的 `partLights`）。原因是火雨的危害（`aoeRadius 8`、`HAZARD FIRE` 3.5 s）每格都有一個柔光地面零件（`hazard_visuals.ts:43`），全場數十格同時登記成光；超過上限的照舊畫貼圖，同一個零件可能在光與貼圖之間跳。
4. **光池和特效顏色打架**：評審 r1 點到 `sb_u1` f59 目標腳下黃色光池與藍色六角框不一致、`tb_a1` 金六角暖光染黃周圍地面；r2 點到 `mb_a1` f25 目標外暈偏粉紅。數量少，併進 S3、S5 處理。

### 2.3 讀碼看到、規格要繞開的事

- **技能的 `color` 欄位對零件沒有作用**：零件的顏色只來自零件規格裡的 `ramp`（`data/vfx/registry/ult_parts.ts:10` 註解；`engine/presentation/vfx/VFXSystem.ts:112`「零件不吃 colorOverride」）。`active_visuals.ts`、`ult_visuals.ts` 的 `color`／`primaryColor`／`secondaryColor` 改了不會變色。例：`sb_a1` 寫的是綠 `#86efac`，畫面卻是 `LION_HOLY` 的金。**這是既有的死資料**，本規格不碰；要清掉是另一件事（提案：刪欄位或改成 ramp 引用，先問）。
- **主特效從哪裡來，依技能種類不同**（`engine/systems/combat/SkillExecutor.ts:280-281`）：普攻與有投射物的主動技，命中時播技能自己的 `visualHitEffect`；奧義與沒有投射物的主動技，命中時只播陣營預設小打擊（`FACTION_VISUALS.defaultHitEffect`，藍方 `FX_HIT_BLUE_PHYSICAL`），主特效由序列播：主動技取 `data/vfx/active_visuals.ts` 的 `impactFx`，奧義取 `ult_visuals.ts` 的 `vfxOverride`。所以 `sb_a1`、`wb_a1` 要改的是 `active_visuals.ts` 的 `impactFx`，改技能表的 `visualHitEffect` 不會有作用；奧義的 `visualHitEffect` 同理（例：`mb_u2` 寫的是 `rb_u1` 的 `FX_ULT_BLUE_GLACIAL_BURST`，但不會播）。這是 §2.3 第 1 點之外另一處畫面不讀的欄位。
- **同一個資產多招共用**（依上一點的實際來源）：`FX_ACTIVE_BLUE_HOLY_SMITE` 是 `sb_a1`、`tb_a2`、`wb_a2`、`wb_a4` 四招；`FX_ACTIVE_BLUE_RADIANT_BURST` 是 `wb_a1`、`wb_a3`、`tb_a4`、`tb_m1`、`sb_a5`、`sb_m1` 六招；`FX_ACTIVE_BLUE_FROST_SNAP` 是 `rb_a1`（投射物，逐目標播）、`rb_a4`、`mb_a2`。下面逐招的改法凡是只想改一招的，一律開新資產 id，不改共用的那一份。
- **`mb_u2` 的「十幾塊冰格同時最亮」是冰封危害**（範圍 3、2 秒，`data/skills/blue_ult.ts:178`）：每格一個柔光地面光、一塊實心矮冰塊、三片冰晶（`hazard_visuals.ts:61-68`）。`mb_u1` 的洋紅地磚同理，是重力危害（`hazard_visuals.ts:70-86`，環與中心光用 `ASH_VOID`，粉紫核心 `#f0abfc`）。危害的顏色是「兩隊同色＝同一種危害」的辨識色。
- **`LION_HOLY` 的暗部是暖橙 `#ea580c`**（`vfxPalette.ts:15`，照 `ART_SPEC` §5 HOLY 列）。`sb_a1` 光柱右側那條紅褐色帶（兩位評審都點到）就是這個暗部。122 處引用 `LION_HOLY`，不改這個色階本身。

### 2.4 打光參數對照第二輪（分色、特效增益）

VOID lit=1，五招 `sb_a1`、`wb_a1`、`rb_a1`、`mb_u2`、`rb_u1`，和同一次執行前的 lit=1（`lit1_VOID`）比（`metrics_ab_split0.json`、`metrics_ab_em09.json`、`metrics_ab_em09_split0.json`）：

| 覆寫 | 亮區 `bright` | 命中彩度 `chroma` |
| :-- | :-- | :-- |
| `SPLIT_TONE 0` | 變化 < 1% | 數字四招下降 1～5、`mb_u2` +1.2；但 `chroma` 是最大減最小通道，會把奶黃色調也算成彩度，拿掉暖色反而「變低」。看圖（`out/vfx-relook/v_split.png`，`rb_u1` f47、f50，上＝現況、下＝覆寫）兩者幾乎一樣，核心仍是奶白：**沒有效果** |
| `EMISSIVE_GAIN 0.9` | 少 7～16%（`rb_u1` 7260 → 6080） | 不變（差 ≤ 0.9） |
| 兩者一起 | 少 7～17% | 四招下降 |
| `GLOW_COVERAGE 1.0`（`tb_a1`、`rb_u1`、`sb_a1`） | 變化 < 3% | 差 ≤ 0.8 |
| 參考：lit=0 | 比 lit=1 少 11～23% | 高 7.7～22（`rb_u1` 50.9 對 28.9） |

看圖對照：`v_ref.png`（`rb_u1` f47、f50，上＝lit=0、下＝lit=1）lit=0 的冰塊核心帶冰青，lit=1 是奶白；`v_em09.png` 和 lit=1 一樣是奶白、只是小一點。結論：**常數調不回色相**。`EMISSIVE_GAIN` 只能把亮區面積拉回一部分，彩度的損失在著色器的流程裡（S5）。【推論，未驗】候選有兩個：`COMPOSITE_FRAG` 的逐通道 filmic；`SHADE` 裡 `albedo` 用 `mix(uEnvChroma, 1.0, max(s.unit, glow, info))` 降彩，柔光邊緣的特效遮罩覆蓋率低（`texture(tGlow).a × GLOW_COVERAGE` 未滿 1），那些像素被當成環境降彩。`GLOW_COVERAGE 1.4 → 1.0`（讓更多邊緣被降彩）彩度沒有變，第二個候選的可能性較低，但沒有排除（反方向的測試要改著色器）。A 線先各關一個看 `chroma`。

## 3. 定標

先定方向：**特效是「光的形狀」，不是「白的面積」**。打光上線後，照亮地面與單位交給光（零件光、特效餘光），精靈只負責形狀與一個小而熱的核心；命中時目標要比特效先被看見。

| 來源 | 看它哪一點 | 怎麼做到的 | 哪些不搬、為什麼 |
| :-- | :-- | :-- | :-- |
| League of Legends 的特效規範（Riot 2017 公開的 VFX Style Guide；https://www.vfxapprentice.com/blog/10-league-of-legends-vfx-design-tips 、https://www.leagueoflegends.com/en-us/news/dev/dev-behind-the-scenes-of-vfx-updates/ ） | 明度分層：效果本體用中間亮度，最亮的值只留給命中那一下；不用純白、純黑；移動物的前緣最亮；命中峰值在生命期的前四分之一，然後乾淨地散掉；殘留越短越好，殘留會遮住目標 | 二手：原 PDF 連結已轉址到首頁、讀不到；條文來自 VFX Apprentice 的整理〈10 Design Tips from the League of Legends VFX Style Guide〉與 Riot 的〈Behind the Scenes of VFX Updates〉（目標排序：玩法清楚 > 降低雜訊與調整份量 > 主題） | 隊伍相對色（友藍敵紅、依觀看者換色）：本專案的陣營色是固定的世界觀（`ART_SPEC` §3.2），不搬；MOBA 的俯視比例與技能指示器 UI 不搬 |
| Octopath Traveler（HD-2D；https://www.unrealengine.com/spotlights/octopath-traveler-s-hd-2d-art-style-and-story-make-for-a-jrpg-dream-come-true ） | 2D 精靈角色在 3D 場景裡，特效旁邊同時放一盞點光，環境被照亮、角色投出影子；特效本身不必負責照亮 | 二手：Unreal Engine 開發者訪談（2019），我們的抓取被擋（403），內容來自搜尋摘要；看圖推論的部分標在下一欄 | 特效光投影子（本專案零件光 `SHADOW_STEPS 0`，手機成本）；景深與移軸；寫實的體積霧 |
| Into the Breach（https://www.gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time- ） | 預兆畫在「會被打到的格子」上，而不是施法者身上；開發者說為了清楚寧可犧牲酷的點子 | 二手：Game Developer 的訪談報導（搜尋摘要）；格子標示的具體畫法沒查到 | 回合制的「全部意圖先亮出來」：本專案是即時制，只取「預兆在落點」 |
| 既有拆解 `C:\Git\_art_study\group-battler-fft.md` §4.4 | 「評審一定扣分」清單：平的奶白或白色閃光、均勻放射條紋、罩在目標上的光柱、把地面加亮成奶油色的塵環；有效的是小而熱的核心、往外拋的碎片、低而暗的塵、會冷卻的地痕 | 引用既有拆解（來源是 `game-dev-combat-skill-polish` skill） | 寫實熔岩、碎石不是本專案目標（世界觀是六角投影） |

### 本專案的標準（起手、飛行、命中、殘留）

| 階段 | 要的樣子 | 交給光 | 留在精靈 |
| :-- | :-- | :-- | :-- |
| 起手（詠唱期間） | 施法者腳下的法陣只說「誰在施法」，中間亮度；命中前 0.25 s 在**目標點**出現陣營預兆（六角紋章），說「打哪裡」（`ART_SPEC` §10 第 3 條） | 不需要 | 法陣、紋章 |
| 飛行 | 前緣最亮、尾跡短；顏色是陣營色 | 投射物頭部的柔光（已是零件光） | 本體、尾跡 |
| 命中 | 峰值在命中後 0～2 格內；最亮點在接觸點或腳下，不在臉上；白色核心 ≤ 單位身高的一半、≤ 2 格；命中後第 3 格（0.15 s）起目標的頭看得到；藍方同時看得到金與皇家藍 | 照亮地面與目標身上的光池（柔光零件、特效餘光） | 衝擊環、放射、碎片、縮小的核心 |
| 殘留 | 主動技 ≤ 0.4 s、奧義 ≤ 1 s 內淡到不擋單位；陣營的運動（獅心光點上飄、灰燼火星落下）；地上的痕跡 | 慢慢熄掉的光池 | 光點、碎屑、地痕 |

這張表加在盲評錨點後面就是驗收（§6）。和 `ART_SPEC` 的關係：§6 的時長、§10 的節制都不變；新增的是「最亮點不在臉上」「第 3 格看得到頭」「光與精靈分工」三條，A 線改完確認可行後再寫進 `ART_SPEC`。

## 4. 盲評

- **做法**：兩位 `reviewer` 子代理（Sonnet），各自只看自己的資料夾（`out/vfx-relook/blind_r1`、`blind_r2`），兩人看到的同一張板子 X、Y 對調（`vfx-board.py --blind --seed 11/12`，第二位加 `--invert`）。板子順序打亂。錨點寫在 `rubric.md`（評審資料夾內各一份），在任何評審看圖前定稿；陣營規格照 `ART_SPEC` §3.2（藍方主色是金＋皇家藍）。答案鍵與原始答案在 scratchpad（`key_r*_L.json`、`key_r*_F.json`、`blind_answers.md`），摘錄見附錄 A。
- **L 組**（同一招 lit=0 對 lit=1，VOID）：兩位低分，可讀／區分／陣營／美感：

| 招 | lit=0 | lit=1 | 偏好（r1／r2） |
| :-- | :-- | :-- | :-- |
| `rr_u3` | 3/4/4/2 | 3/4/4/2 | 平／平 |
| `wb_u1` | 3/4/4/3 | 3/4/4/3 | lit0／平 |
| `mb_u2` | 2/4/3/2 | 2/4/3/2 | lit0／lit0 |
| `mb_a1` | 4/4/4/3 | 4/4/4/4 | lit1／lit1 |
| `tb_a1` | 4/3/4/3 | 3/3/4/3 | lit0／lit0 |
| `wb_a1` | 3/3/4/3 | 2/3/4/2 | lit0／lit0 |
| `mb_u1` | 3/4/3/2 | 3/4/3/3 | 平／lit1 |
| `tb_u1` | 3/5/5/3 | 2/5/4/2 | lit0／lit0 |
| `sb_u1` | 3/4/5/4 | 3/4/5/3 | lit0／lit0 |
| `rb_a1` | 2/3/3/2 | 2/3/3/2 | lit0／平 |
| `rb_u1` | 2/4/3/3 | 2/4/3/2 | lit0／lit0 |
| `sb_a1` | 3/3/3/3 | 3/3/4/3 | 平／平 |

- **F 組**（lit=1，藍對紅同職業同類，遮住血條猜陣營）：兩位都 20／20 猜對。信心中或低的都是元素招：藍方冰與奧術（`rb_a1`、`rb_u1`、`mb_u1`，「沒有金、沒有六角結構」）、紅方毒與深淵（`mr_a1`、`tr_a1`、`sr_u1`，「毒綠本身沒有陣營色」）。陣營分低分 3 的：`rb_a1`、`rb_u1`、`mb_u1`、`sr_u1`、`mr_a1`、`tr_a1`、`sr_a1`。
- **限制**：血條會洩漏陣營，評審自述有遮住，但沒辦法驗。L 組兩側的環境明暗不同，評審看得出兩種畫法（沒人知道哪個是打光）。目標常站在虛空的黑曜柱後面（工具挑位置的規則沒避開障礙物），「蓋住單位」的判斷有一部分是柱子。

## 5. 共用元件的改法

順序建議：S5 暫解 → S2 → S1 → S3 → S4，各自一個 commit，每個 commit 跑 §6 的長條與盲評。S5 根治、S6、S7 是渲染程式，A 線評估。

### S1 主動技的目標預兆提前（資料）
- **問題**：詠唱期間只有共用法陣；陣營預兆和命中同時出現（§2.1）。
- **改**：`data/vfx/SkillSequences.ts` 的 `buildActiveOrMobilitySeq` 給序列 `hitAt = min(skill.cast, ACTIVE_OMEN_LEAD)`；陣營預兆那一個動作 `delay 0`，其餘動作的 `delay` 全部加 `hitAt`。新常數 `ACTIVE_OMEN_LEAD = 0.25`（秒，放在同檔的參數表或 `ULT_SEQUENCE` 旁；名字自訂，只要一處定義）。`VisualSystem` 已經會依 `hitAt` 把序列提前開始（`VisualSystem.ts:93-94`），不用改引擎。投射物主動技的序列只有預兆、序列從出手（詠唱結束）算起，提前後預兆在出手前 0.25 s 出現在落點（不是飛行中），仍符合 §3。
- **預期**：每招在命中前 5 格，目標點先浮出陣營紋章（獅心日輪、獅盾、六角脈衝；灰燼血刺、裂口）；起手不再全是同一種環。
- **影響**：全部藍、紅主動技與機動技（約 100 招）的命中前 0.25 s 多一層。保真基準若有施法中的畫面會變，照 `rebaseline-fidelity`。

### S2 命中閃光改柔光（資料）
- **問題**：`flash()`（`data/vfx/registry/basic_parts.ts:13`）是硬邊 glow，畫在目標身體中心；硬邊不算光（`PartSpec.partLight` 只收柔邊、加法的 glow），打光開時照樣是一顆貼在臉上的白球。34 處呼叫（含陣營預設小打擊 `FX_HIT_BLUE_PHYSICAL`，奧義與無投射物主動技每個目標都會播）。
- **改**：`flash()` 的 `hard: true` → 拿掉（柔光），半徑乘 `FLASH_RADIUS_SCALE 0.6`，`partAnim` 加 `alpha: 0.65`（和奧義命中包 `ultImpact` 的柔光同一個值，兩者改成讀同一個常數），`scaleTo 1.2 → 1.0`。
- **預期**：lit=1 時閃光變成照亮目標周圍的光＋原尺寸 35% 的小核心（`PART_LIGHT.CORE_SCALE`）；lit=0 時是較小、較柔的光，不再是白球。
- **注意**：柔光的零件光會多吃 `PART_LIGHT.MAX`；混戰時看 `framesAtCap`（`vfx-strip` 的 `partLights`）。

### S3 奧義共用命中包分兩色（資料）
- **問題**：藍方每個造成傷害的奧義都疊一包 `FX_ULT_IMPACT_BLUE`（`ult_parts.ts:64`），整包是 `LION_HOLY`（金）；F3 的「藍方金黃為主」有一半來自這裡。
- **改**：`ultImpact`／`ultImpactSingle` 多一個 `glowRamp` 參數；`FX_ULT_IMPACT_BLUE*` 的柔光與火星用 `LION_ARCANE`（白→皇家藍），環與放射留 `LION_HOLY`。紅方不變（`ASH_FIRE`）。
- **預期**：藍方命中時金環＋藍光，兩色都在（`ART_SPEC` §3.2 主色＝金＋皇家藍）。

### S4 冰封危害降亮度（資料）
- **問題**：冰封危害每格是柔光地面光（alpha 0.35）＋實心矮冰塊（alpha 0.7）＋冰晶（`hazard_visuals.ts:61-68`）；`mb_u2`（範圍 3）一次亮起數十格，lit=1 下整片奶白（`boards_VOID/mb_u2_vs_mb_u2_2.png`）。
- **改**：ICE 的地面光 `alpha 0.35 → 0.2`、冰塊 `alpha 0.7 → 0.45`、冰晶 `alpha 0.95 → 0.8`。用到它的：`rb_a1`、`rb_a4`、`mb_a4`、`mb_u2`（冰封危害是兩隊共用的辨識色，不分陣營）。
- **預期**：冰封格讀成「冰面」而不是「發光地磚」；命中處仍是最亮點。

### S5 打光的特效色調（暫解是資料，根治是著色器）
- **問題**：§2.2 第 1 點。
- **暫解（資料）**：`constants/lighting.ts` 的 `EMISSIVE_GAIN 1.2 → 1.0`，亮區少 4～15%（§2.2）；`0.9` 少 7～16%，但開始壓暗命中點（`p99` 241 → 235），取 1.0。`SPLIT_TONE` 不動（§2.4：關掉反而更灰）。**暫解不會讓色相回來**。
- **根治（著色器，A 線評估）**：先照 §2.4 的兩個候選各關一個量 `chroma`，再選做法：(a) `COMPOSITE_FRAG` 對特效像素改成以亮度做色調映射、三通道按比例縮放（保色相），composite 需要知道哪些像素是特效（把特效遮罩帶進 composite，或在 shade 把特效的 HDR 值先壓到 1 以內）；(b) `SHADE` 的降彩只看幾何遮罩判定的環境，特效遮罩的柔邊不降彩。
- **驗收**：`chroma` 回到 lit=0 的 80% 以上（`vfx-board --metrics`），`bright` 不高於 lit=0 的 1.2 倍。

### S6 特效遮罩下的單位本體照常受光（著色器，A 線評估）
- **問題**：§2.2 第 2 點。
- **先查成因**：`GLOW_COVERAGE` 降到 1.0 頭部照樣發白（§2.2 第 2 點），所以不是覆蓋率放大。A 線用逐層關閉（特效遮罩、單位光 `UNIT_LIGHT`、受擊閃）找出是哪一層把頭變白，再決定改法。
- **候選改法**（成因若確認是特效遮罩蓋住單位）：shade 那一步，幾何遮罩判定是單位本體（`s.unit`）的像素，`glow` 權重取 `glow × (1 − s.unit × UNIT_OVER_GLOW)`，讓護盾稜柱、光環後面的單位照受光公式算；稜柱本身的亮邊仍是特效。
- **驗收**：`tb_a1` lit=1 的 `cover` 回到 ≤ 2、`chroma` ≥ 32。

### S7 詠唱法陣帶出目標方式（painter，A 線評估）
- **問題**：S1 解決「打哪裡」後，施法者腳下的法陣仍是同一種（`UnitAuraPainter.drawRings`，只看 tag、type、屬性）。
- **建議**：依 `targetModeOf(skill)` 分三種：對敵單體＝法陣外緣多一個朝目標方向的六角箭頭；對友＝法陣改上升光點為主、環淡；自身＝法陣貼緊棋座。參數進 `CAST_RING`。只是描述，要不要做由 A 線看 S1 之後的盲評決定。

## 6. 逐招規格

每招的驗收共用這一段：
- **長條**：`node tools/ui-e2e/vfx-strip.mjs --skill <id> --biome VOID --lit --out vfx-relook/after_VOID`，同樣再拍 `--biome FOREST`、`--biome ICE`，以及不加 `--lit`（lit=0 不能變差）。
- **板子與數字**：`python tools/ui-e2e/vfx-board.py --a vfx-relook/lit1_VOID --b vfx-relook/after_VOID --pair <id> --out <dir> --metrics <json>`（改前的 `lit1_VOID` 在本工作樹的 `out/vfx-relook/`；A 線在自己的資料夾先重拍一份改前的）。
- **盲評**：兩位新的 Sonnet 評審（沒看過本輪），同一份 `rubric.md`、X/Y 隨機且兩人對調。**通過**：兩位都判改後較好或差不多，且兩位低分的「可讀」≥ 3、「美感」≥ 3，沒有一項比改前低。
- 下面各招另列自己的數字門檻（以 `--metrics` 量，VOID lit=1）。

### 6.1 `sb_a1` 神聖癒合（藍方輔助，單體治療）
- **現況**：f16 命中，光柱（`FX_ACTIVE_BLUE_HOLY_SMITE` 的 `pillar` 40×176）從畫面頂罩下來，f16～f24 目標在柱裡；f19 是峰值（命中後 3 格），白爆與 8 道放射把目標整個蓋住；柱右側紅褐色帶。lit=1 時柱心變奶白，`chroma` 32.6 → 15.6。兩位低分 3/3/3/3（lit0）、3/3/4/3（lit1）。板：`boards_VOID/sb_a1_vs_sb_a1_1.png`、`_2.png`；F3 對照 `boards_FOREST/sb_a1_vs_sb_a1_*.png`。
- **改**（只改資料）：
  - 新資產 `FX_ACTIVE_BLUE_HOLY_MEND`（放 `active_parts.ts`），`data/vfx/active_visuals.ts:75` 的 `impactFx` 改指它。`blue_active.ts:182` 的 `visualHitEffect` 畫面不讀（§2.3），只回報、不在本規格裡改。`HOLY_SMITE` 留給 `tb_a2`、`wb_a2`、`wb_a4`（傷害技，下壓可以）。
  - 內容（治療＝上升、聚合，`ART_SPEC` §6）。尺寸以**畫面 px** 為準：`BUFF_AURA` 序列會再乘 `scale 1.2`（`active_visuals.ts:75`、`SkillSequences.ts:99`），單位約 40 px 高、肩約 28 px。`pillar` 寬 20、高 24（×1.2 ≈ 29 px，到肩為止）、`groundAnchored`、`partAnim scaleFrom 0.2 → scaleTo 1`（由下往上長）、`fadeOut 0.5`、ramp 用 `LION_LIGHTNING`（白→金→皇家藍，暗部是藍不是橙）；`groundRing('LION_HOLY', 26, 1.0, 0.4)`（×1.2 ≈ 一格）；**不放** `flash`、`rays`、獅盾紋章與上升光點：S1 之後陣營預兆 `FX_IMPERIAL_HALO`（獅盾＋上升光點）會在命中前 0.25 s 先播在目標腳下，這裡再放就重複。
- **預期**：命中前目標腳下浮出金色獅盾與光點（S1），命中時一道矮的金藍光從腳下升到肩、一圈金環；目標的臉一直看得到；整段沒有到畫面頂的白帶。
- **門檻**：`cover` ≤ 3（現 11）、`white` ≤ 200、`chroma` ≥ 30。

### 6.2 `rb_u1` 極地冰河（藍方遊俠奧義，單體凍結）
- **現況**：f47 命中，三根主冰稜（高 64）＋五根矮冰脊在目標周圍破土，f47～f59（拍攝結束）目標都在冰裡；冰稜在 lit=1 下柱面奶白（`chroma` 50.9 → 28.9）。兩位都偏好 lit=0；陣營分 3（「沒有金、沒有六角結構」）。板：`boards_VOID/rb_u1_vs_rb_u1_*.png`、`blind_r1/board_F04_1.png`。
- **改**（只改資料，`ult_parts_blue.ts` `FX_ULT_BLUE_GLACIAL_BURST`；以 `vfxOverride` 播它的只有 `rb_u1`）：
  尺寸以畫面 px 為準：奧義序列再乘 `min(MAX_FX_SCALE 1.4, scale 1.6) = 1.4`（`SkillSequences.ts:222`），現在主冰稜 64 → 畫面約 90 px、矮冰脊 36 → 約 50 px，都比單位（約 40 px）高。
  - 主冰稜 3 根：`height 64 → 20`（×1.4 ≈ 28 px，肩線以下），`shapeRadius 14 → 22`（往外推；三根擠在 14 px 內時看起來是一整塊罩住目標的冰），`fadeOut 0.35 → 0.55`、`partAnim` 加 `alpha: 0.75`。
  - 外圈矮冰脊 5 根：`height 36 → 14`（≈ 20 px）。
  - 新增一層：`ring` r32 `LION_HOLY`、`thickness 3`、`delay RB_U1_IMPACT`、`lifetime 0.6`（金色細六角，陣營腔調）。
- **預期**：冰從目標四周破土，目標的頭與肩露在冰稜之上；金色細六角在冰底一閃，看得出是獅心。
- **門檻**：`cover` ≤ 6（現 13）；`chroma` ≥ 40（S5 之前 lit=1 達不到，先看 lit=0 的 50.9 不掉）。

### 6.3 `wb_a1` 旋光劍舞（藍方戰士，周圍一格 AOE）
- **現況**：射程 0、範圍 1 的自身周圍斬（F3 建議的「由持劍側掃向目標」不適用：這招是旋斬）。f7 命中時是陣營預設小打擊 `FX_HIT_BLUE_PHYSICAL`（含 `flash`）的白閃；f8～f10 序列的 `RADIANT_BURST`（再一個 `flash` r64＋12 道放射＋日輪）才出來，白爆蓋住目標 4～6 格（r1）；lit=1 `white` 3693 → 200 但 `bright` 7902 → 10054、`chroma` 23.5 → 15.8。兩位都偏好 lit=0；兩位低分 2/3/4/2（lit1）。板：`boards_VOID/wb_a1_vs_wb_a1_*.png`、`boards_FOREST/wb_a1_vs_wb_a1_*.png`、`blind_r1/board_F03_1.png`（紅方 `wr_a1` 旋風斬兩位都打得比它高）。
- **錨點錯位（讀碼，A 線先修）**：序列畫在 `CAST_START` 的 `targetId` 上（`VisualSystem.resolveSequenceTarget`，`VisualSystem.ts:127-139`）。`CombatSystem.ts:64` 的 `targetId` 取 `castAim(a)`＝`castTarget ?? target`，對射程 0 的自身技能也是敵人；但傷害範圍的中心是施法者（`targetModeOf` 射程 0＝`SELF`）。所以這招的特效畫在敵人身上、傷害繞著施法者，板子上的日輪就是畫在敵人腳下。修法（呈現層程式，不動模擬）：`resolveSequenceTarget` 對 `targetModeOf(skill) === 'SELF'` 的技能改用施法者的位置。同一個錯位影響所有射程 0 的範圍主動技與奧義（例 `tb_u1` 自身範圍 3），A 線改完要一起拍。這是位置規則的改動，照 `CLAUDE.md` 先讀 `RenderSpec.ts`、同一個 commit 更新檔頭。
- **改**（資料，接在錨點修好之後）：
  - 新資產 `FX_ACTIVE_BLUE_BLADE_WHIRL`，`active_visuals.ts:48` 的 `impactFx` 改指它（`blue_active.ts:53` 的 `visualHitEffect` 同 6.1 的說明）；`RADIANT_BURST` 留給其他五招。
  - 內容（畫面 px：`BURST_AOE` 序列乘 `scale 1.3`）：`slashArc`（零件庫已有，`hazard_visuals.ts:80` 用過）r37（×1.3 ≈ 48 px＝一格）、`arcDeg 150`、`thickness 6`、ramp `LION_PHYSICAL`（白→鋼銀→深藍，`ART_SPEC` §5 獅心物理劍弧），2 道、`PART_GROUND`、`vRotation 18`（0.15 s 轉約一圈半）、`lifetime 0.18`；`groundRing('LION_LIGHTNING', 37, 1.0, 0.3)`（範圍＝1 格）；金色小火花 `spray('LION_HOLY', [4, 6], [140, 260])`；**不放** `flash`、`rays`、`sigil`。
  - S1 之後預兆（`GRID_PULSE`）在 f2 先亮。
- **預期**：f7 兩道銀藍劍弧繞施法者一圈、掃過目標所在的那一格，金火花往外濺；目標全程看得到。
- **門檻**：`cover` ≤ 3、`bright` ≤ lit0 的值（7902）；`white` ≤ 300 要等 S2（f7 的白閃是預設小打擊裡的 `flash`）。

### 6.4 `mb_u2` 絕對零度（藍方法師奧義，範圍 3 凍結）
- **現況**：f31 命中，玻璃冰殼（`prism r64 glass`）＋冰環＋冰封危害數十格同時亮；lit=1 `bright` 33050 → 42473（全場最大），盲評兩位低分 2/4/3/2。板：`boards_VOID/mb_u2_vs_mb_u2_*.png`、`boards_ICE/mb_u2_vs_mb_u2_*.png`。
- **改**（只改資料）：冰封危害照 S4；`FX_ULT_BLUE_ABSOLUTE_ZERO`（`ult_parts_blue.ts:307`）的冰封殼加 `partAnim alpha: 0.6`。（`blue_ult.ts:177` 的 `visualHitEffect` 指向 `rb_u1` 的資產、畫面不讀，只回報。）
- **預期**：一個大冰殼＋冰環＋冰面，不是滿地發光冰柱；最亮點在中心。
- **門檻**：`bright` ≤ 25000、`whiteFrames` ≤ 20（現 49）。

### 6.5 `rb_a1` 霜寒法球（藍方遊俠主動，範圍 1）
- **現況**：兩位低分 2/3/3/2，12 招最低；命中 f17～f25 目標包在冰柱與發光冰格裡。板：`boards_VOID/rb_a1_vs_rb_a1_*.png`。
- **改**（只改資料）：S4；`FX_ACTIVE_BLUE_FROST_SNAP` 的 `flash('LION_ICE', 48, 0.25)` 由 S2 處理；冰晶尖刺 `size 16 → 12`、`vz [220, 380] → [160, 260]`（不飛過頭頂）。`FROST_SNAP` 也是 `rb_a4`、`mb_a2` 的命中特效，三招一起變小是要的（同屬冰屬主動技）。
- **門檻**：`cover` ≤ 8（現 20）、`chroma` ≥ 35。

### 6.6 `tb_u1` 聖光結界（藍方坦克奧義，自身範圍 3 暈眩）
- **現況**：三面金盾＋招名字樣＋命中爆光同時疊在施法者與目標上（兩位都點到）；lit=1 低分 2/5/4/2，比 lit=0 的 3/5/5/3 低，施法者頭部發白（S6）。區分度兩位都給 5：盾牌是這組最清楚的辨識，保留。板：`boards_VOID/tb_u1_vs_tb_u1_*.png`。
- **改**（只改資料，`ult_parts_blue.ts:184-190`）：光盾 `construct towerShield` 加 `partAnim alpha: 0.55`；`HIT` 的柔光 `glow r40` 改 `LION_ARCANE`（S3 同一個方向）；六向貼地光芒 `rays r112` 加 `alpha: 0.7`。頭部發白等 S6。
- **門檻**：`white` ≤ lit0 的值（3652）、`chroma` ≥ 39。

### 6.7 `rr_u3` 煉獄火雨（紅方遊俠奧義，全場火雨）
- **現況**：範圍 8 的火焰危害鋪滿全場，每格三根火舌＋柔光地面光；兩位低分 3/4/4/2（美感最低：「沒有主次」「火舌尖都是白點」）；零件光 64 盞撞上限 29 格（§2.2 第 3 點）。範圍是玩法，不改；改的是每格的密度。板：`boards_VOID/rr_u3_vs_rr_u3_*.png`、`boards_FOREST/rr_u3_vs_rr_u3_*.png`。
- **讀碼**：危害每格的零件層由 `HazardPainter` → `drawPartLayer` → `drawPart` 畫，柔光地面層和特效零件一樣會登記成光。【推論，未量】撞上限的 64 盞大部分是這些格子的地面光；沒有逐盞統計。
- **改**：
  - 資料（`hazard_visuals.ts` FIRE，熔岩危害兩隊共用，5 招會產生）：火舌 `count 3 → 2`、`alpha 0.9 → 0.75`；地面柔光 `alpha 0.28 → 0.18`；上升火星（`decor`）`count 4 → 2`。這些只降亮度與密度，**不會讓光的盞數變少**（每格仍有一個柔光層）。
  - 渲染程式（A 線評估）：零件光超過上限時的取捨目前是先到先得，改成依強度（半徑 × 不透明度）排序，並讓同一個零件在連續幾幀內維持同一種畫法（光或貼圖），避免閃。要盞數真的降下來，得讓危害的地面光不登記成光（`partLight` 加條件，或危害改用不是 glow 的零件），這也是渲染程式。
- **門檻**：`bright` ≤ lit0 的 1.2 倍（4280）；連續格看不到地面光在亮與暗之間跳（`partLights.framesAtCap` 只記錄、不當門檻：資料改法不會讓它歸零）。

### 6.8 `mb_u1` 奧術漩渦（藍方法師奧義，範圍 3 牽引）
- **現況**：命中時一片洋紅六角地磚（粉色實心光＋紫色虛線六角框，`boards_VOID/mb_u1_vs_mb_u1_2.png`）＋白核＋白色碎片；r2 判洋紅「會讓人懷疑是紅方的紫」，陣營分兩位都 3。上空的奇點用的是紅方的 `ASH_VOID`（`ult_parts_blue.ts:268`）。**地磚由誰畫沒查明**：候選是重力危害（`hazard_visuals.ts:70-86`，但它每格只有暗色煙斑與 3 px 細環，和實心地磚對不上）或範圍預警格；A 線先查清楚再決定改哪裡（若是重力危害，那是兩隊共用、紅方 6 招也會產生的辨識色，改了會動到紅方）。板：`boards_VOID/mb_u1_vs_mb_u1_*.png`、`blind_r1/board_F07_1.png`。
- **改**（只改資料）：
  - 奇點 ramp `ASH_VOID → LION_VOID`（藍方自己的資產，用藍方色階）。
  - 向心碎晶 `count [20, 26] → [10, 13]`；第一段初爆 `glow r96 alpha 0.5` 不動（已是柔光）。
  - 地磚：查明來源後另寫。
- **門檻**：F 組盲評兩位的陣營信心都到「高」；`cover` 不增加。

### 沒排進來的
`wb_u1`（命中白團 f46，兩位都點到）、`sb_u1`（命中星芒）由 S2、S3 先處理，改完再看；`mb_a1` 兩位都偏好 lit=1，不動。紅方毒系（`mr_a1`、`tr_a1`）陣營信心低，是元素配色規則（毒綠兩隊同色）的取捨，不在本輪。

## 7. 只改資料與要改渲染程式的分界

| 項目 | 檔案 | 類別 |
| :-- | :-- | :-- |
| S1、S2、S3、S4，6.1、6.2、6.4～6.6、6.8，6.3 與 6.7 的資料部分 | `data/vfx/**` | 只改資料 |
| S5 暫解 | `constants/lighting.ts` | 只改資料（常數） |
| S5 根治、S6 | `engine/renderers/lighting/shaders.ts`、`LightingPass.ts` | 著色器 |
| S7 | `engine/renderers/units/painters/UnitAuraPainter.ts`、`constants/vfx.ts` `CAST_RING` | painter |
| 6.3 錨點（射程 0 技能的序列位置） | `engine/presentation/VisualSystem.ts` `resolveSequenceTarget` | 呈現層程式（動位置：先讀 `RenderSpec.ts`，同一個 commit 更新檔頭） |
| 6.7 零件光排序與危害光 | `engine/renderers/lighting/PartLightSink.ts`、`VFXPartStore.ts` 或 `PartSpec.partLight` | 渲染程式 |

全部都會讓保真基準變（Canvas 2D 那組與打光那組），照 `rebaseline-fidelity`。除了 6.3 的錨點，都不動位置、高度、排序、發射點，不需要改 `RenderSpec` 或座標協議。6.3 的錨點不改座標協議本身（序列仍用 `resolveTargetPoint` 這類 SSOT 求點），只改「射程 0 的技能錨在誰身上」；是不是要在 `RenderSpec` 記一條，由 A 線判斷。S1 動的是時序：`hitAt` 的語意不變（序列開始到命中的時間），只是主動技第一次用到它。

## 8. 沒驗的事

- 只在桌機 RTX 4070 的無頭 Edge 上拍；**iPhone 沒看**，WebKit 上的色調映射、零件光數量都沒驗。
- **lit=0 的手機外觀**：只拍了桌機的 lit=0（Canvas 2D 路徑），沒有拍手機解析度與手機縮放。
- 看的是**連續格**（每 0.05 s 一格、最長 3 s），不是只看凍結幀；但奧義 60 格就到上限，命中後 1.4 s 之後的殘留沒拍到（`capped`）。
- 單位沒有移動、沒有混戰（一對一、兩人都不動）；20 人混戰下的亮度與零件光上限沒量。
- 工具挑的站位常讓目標站在障礙物（森林的樹、虛空的黑曜柱）後面，「蓋住單位」有一部分是障礙物。
- §5、§6 所有建議值都**沒試過**（只有 §2.2、§2.4 的打光參數有拍）。畫面 px 的換算假設序列的 `scale` 直接乘在零件尺寸上（讀 `SkillSequences.ts` 推的，沒有量）。S6 的成因、`mb_u1` 洋紅地磚的來源都沒查明。
- 定標的三個外部來源都是二手（§3 表內各自註明），沒有直接讀到原始規範 PDF 或訪談全文。

## 9. 偏離協議

- 第一次與第二次占 `HEAVY` 只隔 53 秒（協議要 2 分鐘）；之後包裝腳本強制間隔。
- 第二次執行中我改了包裝腳本，bash 重讀位移後的內容，同一指令又啟動一次（重複工作約 20 秒），以 `taskkill /T` 結束我記下的 node PID 46568 那棵行程樹；輸出用第一次的、PNG 全部可讀。細節在 `.agent/shift/LOG-C.md`。
- `npm test` 第一次（在 `HEAVY` 下）`AgentRunner` 逾時 1 項（Windows 專用的時序測試，METHODOLOGY §6 記過會偶發）；單獨重跑那個檔與完整重跑都過（186 檔 1714 項）。重跑那兩次沒有占 `HEAVY`。
- 有一次組板子的指令把輸出寫到 msys 的 `/tmp`（工作樹外）；已刪除。

## 附錄 A 盲評原始答案摘錄

全文在 scratchpad `blind_answers.md`（解盲表）；下面是兩位的共通問題與最常見的「下一步」，原文摘錄。

- r1 共通問題：「命中核心過曝，且大塊發光區域褪成平的奶白，色相消失……暗側最嚴重（L03、L10、L11：冰青磚面變奶白色塊）」；「目標被特效蓋住超過 6 格」；「每招起手都是同一種同心環……招名字樣橫穿施法者身體……暗側另有施法者或目標的頭被暖光吃白」。
- r2 共通問題：「命中時的白色大核或星芒，把目標的頭和身體蓋住 3–6 格，灰階是整塊白……L06、L08、L09、L12 用的是同一種白星芒，同時拉低這幾招的區分度」；「一次點亮太多處，沒有單一最亮點」；「藍方元素招（冰、奧術）缺少金，而且有色偏離……L07 與 F07 X 的洋紅地磚偏離規格；L12 的 X 光柱有紅棕邊」。
- 兩位對畫法差異的描述（不知道哪邊是打光）：r1「特效的大塊光區會被壓成奶白、單位頭部會被暖光吃掉」；r2「A 把發光零件畫成奶白平塗……B 保留色相並有彩色外暈」（解盲：有標 A 的 10 張裡 8 張 A 是打光開）。
- `sb_a1`：r1「f8–f14 加一條金色線從施法者延伸到目標；光柱右側紅褐色帶刪掉」；r2「f19 星芒改成往上的金色細光，目標身體保留可見」。
- `wb_a1`：r1「把 f10 的白團縮到只有一個核心點，外圈改金色六角線」；r2「核心縮到約一半，改成劍弧狀，f10 目標身體要看得見」。
- `rb_u1`：r1「f47 白核心縮小，f50 起冰柱改半透明，f55 起目標頭露出一半」；r2「整段完全看不到金或六角結構。f47 命中前後在冰柱周圍加一圈六角金邊」。
- `rr_u3`：r1「把火舌密度降到只剩目標周圍一圈，留一個最亮點在目標腳下」；r2「火舌尖亮度壓到中間值，只留目標腳下一個最亮點」。

## 附錄 B 指令

工作樹 `C:\Git\_wt_lit_plan`，輸出在 `tools/ui-e2e/out/vfx-relook/`。每次都在 `HEAVY` 獨占下跑（包裝腳本 `out/vfx-relook/heavy.sh`，記 PID、放掉後隔 2 分鐘）。

```
# 長條（B＝藍 12 招，R＝紅 10 招，I＝冰原 5 招）
node tools/ui-e2e/vfx-strip.mjs $B --lit --out vfx-relook/lit1_FOREST
node tools/ui-e2e/vfx-strip.mjs $B $R --out vfx-relook/lit0_FOREST
node tools/ui-e2e/vfx-strip.mjs $R --lit --out vfx-relook/lit1_FOREST_red
node tools/ui-e2e/vfx-strip.mjs $B $R --biome VOID --lit --out vfx-relook/lit1_VOID
node tools/ui-e2e/vfx-strip.mjs $B $R --biome VOID --out vfx-relook/lit0_VOID
node tools/ui-e2e/vfx-strip.mjs $I --biome ICE --lit --out vfx-relook/lit1_ICE
node tools/ui-e2e/vfx-strip.mjs $I --biome ICE --out vfx-relook/lit0_ICE
# 打光參數對照（VOID；r4 四招 sb_a1 wb_a1 rr_u3 mb_u2，r5 五招 sb_a1 wb_a1 rb_a1 mb_u2 rb_u1）
node tools/ui-e2e/vfx-strip.mjs <招> --biome VOID --lit --lighting '{"EMISSIVE_GAIN":1.0}' --out vfx-relook/ab_em10
#   同樣：'{"BLOOM":{"STRENGTH":0}}' ab_bloom0、'{"PART_LIGHT":{"MAX":0}}' ab_pl0、'{"GLOW_LIGHT":{"STRENGTH":0}}' ab_gl0、
#   '{"SPLIT_TONE":0}' ab_split0、'{"EMISSIVE_GAIN":0.9}' ab_em09、'{"EMISSIVE_GAIN":0.9,"SPLIT_TONE":0}' ab_em09_split0、
#   r6 三招 tb_a1 rb_u1 sb_a1：'{"GLOW_COVERAGE":1.0}' ab_glowcov10
# 看圖用的局部放大（out/vfx-relook/view.py，不進版控）：python view.py <dirA> <dirB> <id> <格號,格號> <out.png>（上 A、下 B，放大 2 倍）
# 板子、數字、總表
python tools/ui-e2e/vfx-board.py --a <lit0 dir> --b <lit1 dir> --pair <id> ... --out boards_<BIOME> --metrics metrics_<BIOME>.json
python tools/ui-e2e/vfx-board.py --a lit1_VOID --b ab_<v> --pair <id> ... --out ab_boards_<v> --metrics metrics_ab_<v>.json
python tools/ui-e2e/vfx-board.py --sheet lit1_VOID --ids <id> ... --out sheets/lit1_VOID_blue.png
# 盲評板（第二位加 --invert）
python tools/ui-e2e/vfx-board.py --a lit0_VOID --b lit1_VOID <打亂的 --pair> --out blind_r1 --blind --seed 11 --prefix board_L --key <scratchpad>/key_r1_L.json
python tools/ui-e2e/vfx-board.py --a lit1_VOID --b lit1_VOID <打亂的 藍:紅 --pair> --out blind_r1 --blind --seed 12 --prefix board_F --key <scratchpad>/key_r1_F.json
```
