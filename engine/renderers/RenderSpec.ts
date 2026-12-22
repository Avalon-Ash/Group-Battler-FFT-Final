// ╔══════════════════════════════════════════════════════════╗
// [ARCH] §11: ultimate contact rotates/compresses the body about the existing stun pivot, without changing placement. Contact shards share the overlay after outlines, before HUD.
// [ARCH] §3: capped corpse slide endpoint uses fixed initial velocity direction.
// [ARCH] Section 12 also defines per-cell ground information priority.
// [ARCH] §4: approved status attachments are part of the UNIT assembly.
// [ARCH] §15: new renderer (engine/render3d/) coordinate contract K1/K2/K3; §1 and §2 apply to the old renderer only.
// [ARCH] §15: 3D tiles read TERRAIN ops via RenderPipeline.worldOps; screen shifts become height only in WorldSpace.fromTileOp.
// [ARCH] §15: ground decor borrows terrain instance data and cannot write depth or stencil; terrain markings are sampled in tile-local coordinates.
// [ARCH] §15: ground cover (GroundCover, last-mile 4a v3, ?cover=0 off) replaces the decor sprites on biomes in R3D_GROUND_COVER.BIOMES once its models and atlas are preloaded (public/assets/cover3d, camera-facing plant cards baked from TreeGen by tools/assets/scenery/bake_cover.mjs, ADR 0063), one InstancedMesh per species sharing one material; every instance belongs to the tile it stands on and sits on that tile's top from WorldSpace.fromTileOp (standing tiles only, collapsing tiles drop theirs); points cover the whole hex, a world-space noise picks meadow vs bare, cliff-edge sides are inset; eligible tiles from GroundDecor.groundCoverCells; each tile's cover amount tints its top toward GROUND_TINT and fades its rim lines (aTileCover, colour only); writes depth but never over unit-stencil pixels (no silhouette), renderOrder between units and xray; instances on a slope sit at rampHeightAt (same formula as the shader); wind and unit-foot squash change shape only, never the tile anchor, height or order.
// [ARCH] §15: live ultimates (fx/LiveUlts, ADR 0059): a VFX op whose part is an ultimate film is drawn as a real 3D effect instead of a bridge record. Anchor = WorldSpace.fromDrawn(op.tx, op.y + op.sortBias, op.ty): same screen position and front ground line as the film billboard; scale, fade and progress come from the particle; renderOrder sits after bridge add-overlap and before xray; colour only, never writes HDR alpha.
// [ARCH] §15: painter bridge records are 2D-world parallelograms + explicit plane marks; WorldSpace.fromGroundPlane / fromUprightPlane decide depth only.
// [ARCH] §15: clipped bridge quads (drape per-tile hex, hazard) are shrunk to the bounding box of their clip region in BridgeGeometry (BridgeCrop, margin = R3D_BRIDGE.CROP_MARGIN_BUFFER_PX buffer px); only the rasterised extent changes, uv/world stay the same affine function of the original quad, records/order/blend/colour untouched, the shader still anti-aliases every clip edge.
// [ARCH] §15: 3D units read UNIT/CORPSE ops (op.unitFrame); WorldSpace.fromUnitFrame shares fromDrawn with tiles; pose is derived per frame (UnitPose), no cross-frame animation state.
// [ARCH] §15: occlusion silhouette in the new renderer (UnitXray): reversed depth test + stencil, tinted with the unit's faction colour; only OBSTACLE OVER bridge runs write depth; brightness/colour only, never position, height or order.
// [ARCH] §15：主角輪廓用獨立模板位元，在剪影後畫。外擴只用投影後的 CSS 像素。
// [ARCH] §15: obstacle local fade (RevealZones + bridgeShader): obstacle fragments inside a unit's head/shoulder ellipse and nearer than the unit's ground line fade, below R3D_BRIDGE.OBSTACLE_ALPHA_CUT they are dropped (depth and stencil yield); opacity/depth only, never position, height or order.
// [ARCH] §15: obstacle models (ObstacleLayer, on by default, ?obst3d=0 turns it off): read OBSTACLE ops; base sits at WorldSpace.fromTileOp(q, r, mapConfig, op.ty, 0) (op.ty already holds height, transition and float); the bridge skips those obstacle types once their models are loaded.
// [ARCH] §15: obstacle grounding: the model sinks by R3D_OBSTACLE.SINK x its height and leans TILT_MIN_RAD..TILT_MAX_RAD about the tile centre (per-tile hash); base vertices are darkened (FOOT_SHADE/FOOT_FADE); the tile under it is not recoloured (ADR 0063). Link pieces (MODELS[type].link) are drawn between two neighbouring obstacles of one type whose tops differ by at most LINK.MAX_TIERS, on the line between their fromTileOp positions; picture only, they block nothing.
// [ARCH] §15: slopes (tileRamp, R3D_RAMP): where a neighbour is one tier higher the lower tile grows a ramp from the wall foot. Picture only: tile height, unit ground, decals, picking and simulation keep the flat top; the tile centre stays flat.
// [ARCH] §15: obstacle reveal: a model fragment is discarded when its drawn 2D position (WorldSpace.drawnFromScene) is inside a unit's head ellipse (RevealZones) and the obstacle's ground line (instance origin Z) is REVEAL_FRONT_MARGIN nearer the camera than the unit's; same formula and constants as the sprite path (bridgeShader), hard cut instead of a soft ring; the cast shadow keeps the whole model (cutting it would change ground outside the unit box). Acceptance: npm run r3d:xray-check.
// [ARCH] §15: obstacle glow: a model file's per-vertex _GLOW (0..1) is added as emissive (base colour x _GLOW x R3D_OBSTACLE.GLOW_STRENGTH) in ObstacleLayer's one shared material; files without it get 0. Glow does not move anything; specs whose glow sits at the base (obsidian band, void rune plinth) use settle 0 so it is not buried. The glow pulses between (1 - amp) and 1 with the sprite path's OBSTACLE_SPRITE.ANIM period and amp, phase hashed from the instance position.
// [ARCH] §15: depth-writing obstacle bridge runs are multiplied by the biome's obstacleTint (colour only).
// [ARCH] §15: the procedural backdrop draws first in screen space; no depth, stencil, fog or shadow pass.
// [ARCH] §15: event lights use the painter bridge's clipped part anchors and plane marks, converted only in WorldSpace.
// [ARCH] §15: fx ground pools (FxPools) reuse those candidates: ground xz only, nominal 2D part-light height, terrain shader only; light only, never position, height or order.
// [ARCH] §15: unit material (UnitMaterial) multiplies baked vertex occlusion (COLOR_0.r) into the lit result and adds a rim light; brightness only, never position, height or order.
// ║  RenderSpec — 渲染座標協議 SSOT（層序、排序鍵、座標、錨點）║
// ║  職責：記錄所有「位置／高度／排序／發射點」規則的唯一文件 ║
// ║  [ARCH] 改到任何一條規則，必須在同一個 commit 更新本檔與  ║
// ║  受影響檔案的方框檔頭；tests/CoordinateProtocol.test.ts   ║
// ║  以只減不增的基準擋住偏離。                                ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_LIST_PARAM, VISUAL_MATH_PARAM } from '../../constants';

const R = RENDER_LIST_PARAM;

export class RenderSpec {
    static generateSpec(): string {
        let s = "# TACTICAL.OS — 渲染管線座標協議 (Renderer v2.0, 2026-10-17)\n\n";
        s += "本文件是位置、高度、排序與發射點的唯一規格。各檔方框檔頭（職責／上游／[ARCH]）是它的局部說明。\n";
        s += "改到任何一條規則，必須在同一個 commit 同步更新本檔與受影響檔案的檔頭；tests/CoordinateProtocol.test.ts 擋住偏離。\n\n";

        s += "## 1. RenderOp 層序總表 (Layer Order SSOT)\n\n";
        s += "唯一定義點：RenderList.ts 的 SUB_LAYER。排序鍵：\n\n";
        s += "  finalSortY = op.y + op.sortBias ＋ tiebreak（CORPSE +0.5、VFX／PROJECTILE +1.0）\n";
        s += `  sortKey    = floor((finalSortY + ${R.SORT_Y_OFFSET}) * ${R.SORT_Y_SCALE}) + subLayer（RENDER_LIST_PARAM.SORT_Y_OFFSET／SORT_Y_SCALE）\n`;
        s += "             空中 VFX／PROJECTILE／AURA：**高度 z 不進鍵**；鍵 = 足跡 Y ＋ 固定前緣 AIR_SORT_BIAS（§2），對粒子壽命單調\n";
        s += `             ＋ UNIT：agent id 雜湊 * ${R.ID_TIEBREAK}（RENDER_LIST_PARAM.ID_TIEBREAK，同鍵決定性）\n`;
        s += `             ＋ 奧義或 z > ${R.TOP_Z_THRESHOLD}：+${R.TOP_SORT_BIAS}（RENDER_LIST_PARAM.TOP_Z_THRESHOLD／TOP_SORT_BIAS，永遠在最上層）\n\n`;
        s += "subLayer 只決定「同一個 Y 桶」內的先後；跨格遮擋由 finalSortY 決定（相鄰格 Y 差約 24 px，tiebreak 必須遠小於它）。\n\n";

        s += "| RenderOpType     | subLayer | 描述 |\n";
        s += "|------------------|----------|------|\n";
        s += "| TERRAIN          | 10       | 地塊本體＋地表細節＋狀態／區域／地塊光（§12 優先序）＋貼地鋪設特效（§9，不是獨立 op） |\n";
        s += "| HAZARD           | 30       | 持續性空間危害（熔岩、毒沼、冰封、重力場；HazardPainter 零件層，錨點＝格子頂面中心，flat 層 ≤ HAZARD_RENDER.FLAT_MAX_RADIUS） |\n";
        s += "| VFX (isGround)   | 32       | 一般貼地特效（小型平貼、直立的柱／光束／結界），不套 z-boost；大型平貼特效改走 §9 |\n";
        s += "| AURA             | 38       | 單位施法圈 |\n";
        s += "| OVERLAY          | 42       | 射程／懸停邊線、詠唱預警、縮圈警告、背水一戰（§12 優先序） |\n";
        s += "| OBSTACLE         | 44       | 地形障礙物 |\n";
        s += "| UNIT             | 46       | 角色（棋座＋核心＋角色投影） |\n";
        s += "| CORPSE           | 48       | 死亡單位（擊飛、淡出） |\n";
        s += "| VFX (air)        | 50       | 空中特效，套 z-boost |\n";
        s += "| PROJECTILE       | 50       | 投射物，套同一套 z-boost |\n\n";
        s += "RenderList 之外的螢幕層（RenderPipeline.draw 尾端，依序）：後製模糊 → 轉場黑幕（只在轉場中，OUT 漸黑、IN 漸亮，BACKGROUND_FX.BLACKOUT_FADE_S）。\n";
        s += "打光通道（ADR 0029，engine/renderers/lighting/）：啟用時整個 RenderList 與剪影、狀態層（drawWorld）畫進和主畫布同尺寸、同變換的世界畫布，\n";
        s += "畫完由 LightingPass.present 處理後貼回主畫布（背景之上、後製與疊層之前）。它不改 op 的任何座標與排序鍵；關閉或 WebGL2 拿不到時 drawWorld 直接畫主畫布。\n";
        s += "通道需要的每像素類別由 LightingPass.tag 取得：RenderPipeline 每分發完一個 op 呼叫一次，它用同一個 op（同一個繪製點）把特效、玩法標示\n";
        s += "另畫在半解析度的遮罩畫布上，並收集點光與投影物；單位的腳底與高度只讀 UnitFrame（footX、floorY、hudAnchorY、transition），障礙物讀精靈錨點，不自己算高度。地塊 op 不重畫。\n";
        s += "活著的單位的棋座（陣營色框，UnitRenderSystem.drawPedestal＝UnitShadowPainter.drawBase，同一個原點）以 LIGHTING.PEDESTAL_INFO 的權重另畫進玩法標示遮罩（不打光、不降彩），身體再把它挖掉；之後畫的地塊柱（世界畫布裡蓋在它上面）也在棋座矩形內把它挖掉（LightingPass.hidePedestalsBehind，外形同幾何遮罩的遮擋物 columnShape）；不改棋座的繪製點與任何排序。\n";
        s += "屍體（CORPSE op）和活著的單位同一類：剪影（UnitRenderSystem.drawCorpseSilhouette，同一個 UnitDeathPainter）進幾何遮罩，點光乘上倒下動畫的剩餘比例（deathMotion.computeDeathFade.fall，精靈淡出也讀它），不當投影物。\n";
        s += "幾何遮罩（單位剪影、障礙物，ADR 0032）由 GL 畫：painter 貼精靈經 SpriteCapture.blit，tag 在擷取畫布上跑同一個 painter（drawSilhouette、RenderDispatcher.dispatch），\n";
        s += "取得來源圖、來源矩形、目的矩形與當下變換，GeoMaskGpu 用 instanced quad 畫進同解析度的遮罩貼圖；位置與變換全部來自 painter，打光目錄不重算。\n";
        s += "幾何遮罩裡地塊 op 是遮擋物：外形與頂面中心和 §13 同一套（SilhouetteMask.columnShape、columnTopOf），只寫深度（深度＝本幀 op 順序），比它早畫的直立物被它蓋住的部分不進遮罩（畫面上那裡是地塊）；掉落中的地塊（z < 0）不當遮擋物。不改任何排序鍵與座標。\n";
        s += "仿光效零件（ADR 0031）：通道啟用時，柔邊加法的 glow（PartSpec.partLight 唯一定義）由 drawPart 在世界畫布上登記成一盞點光（中心＝drawPart 當下變換的畫點，不另算高度），\n";
        s += "只畫縮小核心（LIGHTING.PART_LIGHT.CORE_SCALE）；遮罩重畫同一個 op 時照世界那一趟的盞數一一對應。排不進上限、其他畫布（鋪設平面、主畫布）照舊貼圖。不改任何繪製點與排序鍵。\n\n";

        s += "--- \n\n";

        s += "## 2. sortBias 協議 (sortBias Protocol)\n\n";
        s += "sortBias 是「視覺前緣補償」：不改變 op.y 的意義，只把排序用的 Y 往前推。只抬不降（唯一例外：UNIT／CORPSE 的腳點死區，見下）。\n\n";
        s += "| 提交者 | op | sortBias |\n";
        s += "|--------|----|----------|\n";
        s += "| GridRenderStrategy | TERRAIN、OBSTACLE、HAZARD | 0 |\n";
        s += "| GridRenderStrategy | OVERLAY | 0（畫在格子頂面，同格先於障礙與單位；2026-10-18 拿掉半格前緣） |\n";
        s += "| UnitSystem | AURA | VFX_RENDER.AIR_SORT_BIAS（op.y＝UnitFrame.sortFootY，死區濾波後的足跡 Y，不含高度；光環是掛在施法者身上的空中效果，鍵比施法者高一個前緣，永遠排在施法者與腳下格之後） |\n";
        s += "| VFXRenderer | VFX (air)、PROJECTILE | VFX_RENDER.AIR_SORT_BIAS（HEX_SIZE * 0.5）：空中物件當作站在它飄過那一格的前緣；粒子高度 z 不進鍵 |\n";
        s += "| VFXRenderer | VFX（立體罩子 dome、奧義連續圖 film） | max(AIR_SORT_BIAS, PartSprite.footReach × 縮放)：鍵＝貼地前緣，罩子前半面畫在它罩住的地面、單位與障礙物之前；3D 的鉛直面也站在這條線上（2026-12-19） |\n";
        s += "| VFXRenderer | BEAM（光束） | AIR_SORT_BIAS ＋ max(0, 終點螢幕 Y − 起點螢幕 Y)：以兩端中最靠前的足跡排序，整條畫在經過的地塊之後（2026-10-18） |\n";
        s += "| UnitSystem（值來自 UnitFrame） | UNIT、CORPSE | max(死區濾波後的腳點 Y, 排序用腳下格格心 Y) − 腳 Y：腳進入前方格時，排在該格地塊之後（排序用腳下格帶滯後與腳點死區，見下）。濾波使它可為 ≥ −SORT_DEADBAND_PX 的小負值，但鍵永遠不低於腳下格格心 |\n";
        s += "| VFXRenderer | VFX (isGround) | gHalfH + VFX_RENDER.GROUND_SORT_BIAS（法陣前緣） |\n\n";
        s += "**排序用腳下格帶滯後**（UnitFrameStore 的視覺狀態：每個單位上一幀的排序格）：腳點原始所在格與記憶格不同時，\n";
        s += "新格在記憶格前方（格心 Y 較大）立即切換——腳壓在格界時排在前格，地塊遮擋永遠正確，排在後格則會被自己腳下的地塊蓋住（COORD-R1）；\n";
        s += "退回後格或同列側移時，只有「到新格格心的距離 + UNIT_FRAME.HEX_HYSTERESIS_PX < 到記憶格格心的距離」才切換（距離在未壓扁平面計算，dy 除以 ISO_SCALE_Y，與 HexUtils.fromPx 尺度一致，COORD-OSC-01），格界上的抖動因此收斂在前格；離記憶格超過一環（瞬移、擊飛）立即切換；\n";
        s += "腳點連續 UNIT_FRAME.HEX_RELEASE_FRAMES 幀待在同一個錨點 STILL_PX 內（累積位移）且原始格不變也切換（原始格在格界上抖動不算停住），每次靜止只放開一次（停在格界的單位／屍體不會卡在舊格而被自己腳下的地塊蓋住，也不會隨次像素抖動來回跳，2026-10-19）。\n";
        s += "否則 sortBias 在格界上是鋸齒函數（腳壓著格界走，鍵每幀跳約半格）。高度（getUnitGroundHeight）不受影響，只有排序格有滯後。\n";
        s += "記憶只在 UnitFrameStore 內，單位不在列表時清除。\n\n";
        s += "**腳點死區**（UNIT_FRAME.SORT_DEADBAND_PX＝2）：排序用腳點 Y 離上次採用的值不超過死區就不動，超過才跟隨（落後 ≤ 死區）。\n";
        s += "根因：受擊後退是 PhysicsEngine 的彈簧（applyImpulse 的 HIT_IMPULSE 衝量），physics.y 擺盪約 1～2 px——真實位移、不是 bug、肉眼不可分辨；\n";
        s += "連續的鍵卻會讓靜止的單位在鄰近的鍵（屍體 0.5 px 平局值、法陣粒子）兩側來回穿越。死區只作用在排序鍵：op.y／op.ty（繪製）仍是真實腳點。\n";
        s += "鍵＝max(濾波後腳點, 腳下格格心)，所以單位永遠排在自己腳下那格地塊之後。\n\n";
        s += "**空中物件的鍵（VFX air、PROJECTILE、AURA）= 足跡 Y ＋ 固定 AIR_SORT_BIAS，不含高度 z**。足跡 Y 是粒子在地面的投影（op.y），\n";
        s += "高度只影響繪製位置（op.ty）。舊的 `op.z * 20`（z > 0）與固定 `+60`（z == 0）和 y*100 互相抵銷，往下掉的碎片鍵在鄰居兩側來回，\n";
        s += "相對地塊／單位／疊層逐幀翻轉（docs/archive/COORD_GUARD_FINDINGS.md H3）。現在掉落的碎片 y 不變則鍵不變，水平移動則鍵單調，\n";
        s += `對任何靜止物件最多翻轉一次。投射物的 op.z = 5000 + 高度是刻意的：z > ${R.TOP_Z_THRESHOLD} 的 +${R.TOP_SORT_BIAS} 讓它永遠在最上層。\n`;
        s += "零件高度路徑（PartAnim.rise，ULT-V01 奧義主體的成形／抬起／砸落）只依生命進度改 z（VFXPhysics），足跡不動，所以同樣不進鍵；\n";
        s += "貼地零件（groundAnchored）以當前地面高度為基準加上路徑偏移。\n";
        s += "AURA 去掉舊的 `高度 * TERRAIN_SORT_SCALE`（證據：docs/archive/COORD_GUARD_FINDINGS.md §8，景深預言判 AURA 的穩定錯序 361 → 70）。\n\n";
        s += "**沒有「法陣抬升」**：舊規則（RenderList.sort 把站在大型法陣橢圓內的單位／屍體的鍵抬到法陣前緣之後）已移除——它隨法陣生滅、縮放而開關，\n";
        s += "是 docs/archive/COORD_GUARD_FINDINGS.md 量到的 85% 排序震盪。單位站在法陣後半需要「前緣格 < 法陣 < 單位 < 前方地塊」，這是環，沒有任何單一排序鍵能滿足；\n";
        s += "解法是讓法陣不再是獨立排序單位（§9）。\n\n";
        s += "**繪製時才套用的位移必須進排序鍵**（腳點 op.y 含 physics.y 與屍體擊飛滑行；腳下格以含位移的腳點判斷）。\n";
        s += "唯一例外是 §5 漂浮位移：整片地形一起起伏，相鄰格相位差很小，不改變前後關係，所以不進排序鍵。\n\n";

        s += "--- \n\n";

        s += "屍體滑行達 MAX_SLIDE 後，computeDeathOffset 以固定初速方向求封頂終點；不得從每幀滑行向量重新正規化，避免格界末位誤差造成腳下高度翻轉。\n";
        s += "## 3. 座標系 (Coordinate Spaces)\n\n";
        s += "世界座標（px, py）是 HexUtils.toPx 的輸出：已經是等角投影後的螢幕平面座標，高度另計。\n\n";
        s += "visualBaseY    = py + transitionOffset           地塊足跡 Y。TERRAIN／OVERLAY 的 op.y 與 op.ty\n";
        s += "visualSurfaceY = getIsoVisualY(visualBaseY, h)   地塊頂面 Y。OBSTACLE／HAZARD 的 op.ty\n";
        s += "OBSTACLE／HAZARD 的 op.y = visualBaseY：與地塊、單位同一把尺，高度不進排序鍵\n";
        s += "  （2026-10-18 依 docs/archive/DEPTH_ORDER_FINDINGS.md 拿掉 h*0.7：它讓高台上的障礙／危害蓋住同一座高台上前方的單位）\n";
        s += "OBSTACLE 精靈錨點＝格子中心地面點，對齊 (op.tx, op.ty)：預渲染圖集讀 public/assets/obstacles/manifest.json 的 ax／ay\n";
        s += "  （ObstacleSpriteStore，依 q,r 雜湊選變體）；未載入時退回程序化 ENV_SPRITE.ANCHOR_X／Y。精靈高度不影響排序。\n";
        s += "transitionOffset 的進度 T：進場（IN）在 GAME_APP_PARAM.TRANSITION_IN_MS − TRANSITION_IN_SETTLE_MS 走到 1（RenderPipeline.update），\n";
        s += "  落地位移、暗角、色差在 IN 結束前就歸零，IDLE 邊界沒有跳變；換地圖（進入 IN）時 TerrainRenderer 忘掉上一張地圖的逐格 sprite，不當借用品。\n";
        s += "AURA 的 op.y = 施法者腳點 Y（sortY）：同樣不含高度（§2）。TERRAIN_SORT_SCALE 與 terrainSortY 已不存在，沒有任何 op 的排序 Y 含高度。\n\n";
        s += "單位（UnitFrame 計算，UnitSystem 提交；見 §4）：\n";
        s += "  op.tx = px + physics.x（屍體再加擊飛滑行 x）\n";
        s += "  op.y  = py + physics.y + transitionOffset（屍體再加擊飛滑行 y）＝腳點，排序用\n";
        s += "  op.ty = op.y − 腳下地面高度（§4 getUnitGroundHeight；屍體用 computeDeathGround）\n";
        s += "  physics.z（跳躍、飛行）在繪製時再往上扣，不進 op.y。換格或位移讓腳下地面高度改變時，腳底世界高度（腳下地面高度 + physics.z）必須連續：\n";
        s += "  換格時 MapSystem.updateAgentPosition 經 PhysicsEngine.absorbGroundShift 吸收；位移中腳點跨出較高格時由 PhysicsEngine.stepPhysics 把落差轉入 physics.z 自然落下\n";
        s += "  （吸收量以安全落地速度為上限，地形落差不造成墜落傷害）；上坡突進由 MotionCommands.dashTo 給足以越過高差的起跳速度。\n";
        s += "  畫面插值（契約 R1）：上面的腳點（含擊飛滑行）與腳下地面高度，在 UnitFrameStore.build 裡先退回兩個模擬 tick 之間再算 op.y、sortBias、腳下格與殘影，\n";
        s += "  所以排序鍵本來就含這段位移，繪製端只讀 frames。畫面比模擬晚一個 tick：比例＝(gap − 1 + alpha) / gap（gap＝這一幀跨過的 tick 數，alpha＝遊戲迴圈累加餘量／步長）。\n";
        s += "  剛出現、tick 倒退、拖曳預覽、平均每 tick 移動超過 UNIT_FRAME.INTERP_SNAP_PX_PER_TICK 不插值；沒在跑或暫停時 alpha＝1（畫最新）；網址 ?interp=0 關閉。\n";
        s += "  不插值的：physics.z（跳躍高度）、投射物、跟著單位的粒子與發射點／受擊點（§4 讀模擬位置，比畫出來的單位早最多一個 tick）。\n\n";
        s += "VFX 粒子：p.y 是「未投影 Y」＝螢幕 Y / ISO_SCALE_Y（VFXPlayer 存入時除、VFXRenderer 提交時乘回）；p.z 是世界高度（含地形）。\n";
        s += "投射物：startY／endY 是螢幕 Y，ProjectileRenderer 內轉成未投影 Y 插值後再乘回。\n\n";
        s += "事件座標（GameEvent.pos）：xy 是「發生在哪」的世界座標；pos.z 若存在，**一律是世界高度**（模擬高度，\n";
        s += "engine.getTerrainHeight 的尺度，單位事件含 physics.z 空中高度），沒有 z＝地面上某處，由消費端查該格高度。\n";
        s += "發射端只能用 engine/events/EventPos.ts 的 unitEventPos／hexEventPos／pointEventPos 建構（§4），不手寫 pos 字面量。\n";
        s += "視覺端一律以 sourceId／targetId 經 §4 的 SSOT 函式解析活著的單位；單位已死／出局時才用 pos，\n";
        s += "並只加身體中心偏移，不再加地形高度（EventVFXMapper.resolvePoint）。\n\n";
        s += "像素對齊（2026-10-19）：RenderDispatcher 對 op.tx／op.ty 做「裝置像素」對齊——RenderPipeline.drawWorld 在套好相機變換後\n";
        s += "呼叫 RenderDispatcher.setDeviceGrid(ctx) 記下縮放與平移，snap(v)＝(round(v×縮放＋平移)−平移)／縮放；變換含旋轉／非等比時不對齊。\n";
        s += "以前在世界座標取整數，相機縮放非整數時每格各偏 0～1 個實際像素，格線參差、移動時抖動。TerrainRenderer.drawBlock 不再自行 Math.floor。\n";
        s += "只動繪製點，不動排序鍵 op.y。每幀繪製的主畫布與貼地離屏 imageSmoothingQuality＝RENDER_QUALITY.IMAGE_SMOOTHING（low；high 會讓幀時間加倍），\n";
        s += "一次性烘焙畫布（CanvasUtils.createCanvas）用 high。\n\n";

        s += "--- \n\n";

        s += "## 4. SSOT 錨點函式 (Anchor Helpers, engine/math/VisualMath.ts)\n\n";
        s += "禁止在繪製、特效、HUD 程式碼裡自己用 getTerrainHeight(agent.q, agent.r) 算單位高度。\n\n";
        s += "| 用途 | 函式 | 定義 |\n";
        s += "|------|------|------|\n";
        s += "| 單位腳下地面高度 | getUnitGroundHeight | 邏輯格高度；移動中依 UNIT_STEP_BLEND 過渡；精靈實際所在格較高時取較高者（腳不陷進柱子） |\n";
        s += "| 投影中心 | projectionCenterAt(x, y, 腳下高度, physics.z, 體型) | 腳下高度 + physics.z + projectionCenterHeight(體型)；高度＝精靈腳底懸浮 + 頭頂高度 × centerFraction（頭頂高度＝UNIT_SPRITE.targetHeightCanvasUnits × 體型 heightScale，data/units/appearance/projection.ts，從精靈資料推導，不依賴圖集，模擬端可直接讀）。**發射點、受擊點、核心寶石都是這一點** |\n";
        s += "| 受擊點／身體中心 | getUnitAnchor | ＝投影中心 |\n";
        s += "| 施法／投射物／光束起點 | getCoreAnchor | ＝投影中心（與受擊點同一點，沒有水平位移；飛行單位從身體中心發射，含 physics.z）。核心寶石投影成形後藏在這裡，所以「從核心出發」與「從投影中心出發」是同一件事 |\n";
        s += "| 投影中心（繪製） | getProjectionCenterY(腳底繪製 Y, physics.z, 體型) | 腳底繪製 Y − physics.z − projectionCenterHeight(體型)；UnitCorePainter 用，與上列同一個高度公式 |\n";
        s += "| 血條錨點 | UnitFrame.hudAnchorY（hudBarHeight） | 腳底繪製 Y − physics.z − (頭頂高度 + HUD_ANCHOR.barHeadMargin)；血條上緣在錨點之上 5px。詠唱量表（GaugePainter）、狀態圖示列（StatusStripPainter：圖示底緣在血條外框頂端之上 HUD_STATUS_STRIP.ABOVE_BAR，相機縮小時依 stripScale 放大；有圖示列時詠唱量表往上讓位）與頭頂狀態圖示（錨點之下 HUD_ANCHOR.overheadBelowBar，落在頭頂上方）都掛在它上面 |\n";
        s += "| 狀態零件層（StatusPartPainter） | GROUND／BODY／HEAD 三種錨點（data/vfx/status_parts.ts） | 全部讀 UnitFrame 與 projection SSOT：GROUND＝floorY − physics.z（腳下，貼地層半徑 ≤ STATUS_PART_RENDER.GROUND_MAX_RADIUS，因為狀態在單位之後的總覽層繪製、不做 §9 鋪設，必須待在腳下那格）；BODY＝投影中心（floorY − physics.z − projectionCenterHeight）；HEAD＝頭頂（projectionTopHeight）+ STATUS_PART_RENDER.HEAD_MARGIN，頭頂標記擠在頭與血條之間。疊加規則：頭頂標記（HEAD 層）與腳下圈（flat 的 GROUND 層）每個單位各只畫優先序最高的那個狀態，其餘狀態只留身上（BODY／立體 GROUND）的零件，全部狀態另列在圖示列。繪製順序：GROUND → BODY → HEAD。層格式與繪製共用 PartLayerPainter（危害也用）。護盾由 ShieldPainter 畫連續圖 st_shield，底部＝腳底、高度＝頭頂＋headMargin（computeShieldGeometry） |\n";
        s += "| 玩家單位標示（TacticalRenderer，契約 G3） | UnitFrame.footX／floorY／hudAnchorY；腳下那格＝agent.q／r | 腳下那格亮地塊光（GridRenderStrategy 寫 op.oLightCol／oLightInt，GridOverlays 的 LIGHT 層，優先序最低；UNIT_OUTLINE.TILE_LIGHT），不另畫圈。頭上箭頭：尖端在 hudAnchorY − TACTICAL_DRAW.PLAYER_ARROW_LIFT（開戰前只有核心時改用 floorY − PLAYER_ARROW_CORE_LIFT），畫在 HUD 之後（血條之上）。只讀 UnitFrame，不自己算高度；沒有玩家單位時不畫。輪廓光 UnitOutlinePass：沿用本體繪製當下的變換，血條之前補描邊（UNIT_OUTLINE.ALPHA），不進排序鍵。誰標示只看 outlineKindOf |\n";
        s += "| PLAY 瞄準目標圈（TacticalRenderer，P5） | UnitFrame.footX／floorY | engine.state.aim 有值時（aimedCast；PLAY 沒在瞄準時只圈游標格上的敵人），queryCastTargeting 的 unitIds 各畫一圈：中心 (footX, floorY)，半徑 TACTICAL_DRAW.AIM_RING_RADIUS、壓扁 DESTINATION_SQUASH，敵方 TARGET_ENEMY、友方 TARGET_ALLY；游標格（tapIntent.hoverHexOf＝點下去會施放的位置）上的那一個用 AIM_RING_FOCUS_WIDTH、不脈動；畫在 tactical overlay（血條之下）。只讀 UnitFrame |\n";
        s += "| 單位點擊命中（UnitPick，輸入層唯一入口 hooks/pickAgentAt.ts） | UnitFrame.footX／floorY／hudAnchorY／transition／sortY／sortBias | 身體框：腳底 (footX, floorY − physics.z + transition) 到血條錨點 (hudAnchorY + transition)，半寬 = 框高 × GAME_INPUT_PARAM.PICK_HALF_WIDTH_RATIO，向外加容差（螢幕像素 PICK_PAD_MOUSE_PX／PICK_PAD_TOUCH_PX ÷ 鏡頭縮放）；先選離身體框最近的（框內＝0），一樣近時選 sortY + sortBias 最大的（畫在最前面）；屍體與看不見的不算；都沒點到才退回格子判定。只讀 UnitFrame，不自己算高度 |\n";
        s += "| 浮動文字基準線 | hudTextHeight | 血條錨點 + HUD_ANCHOR.textGap（傷害數字、詠唱字、KILL_STREAK；EventHUDMapper 依事件主角的體型取值） |\n";
        s += "| 精靈繪製原點 | getVisualBodyCenterY(腳底繪製 Y, physics.z) | 腳底繪製 Y − physics.z − UNIT_BODY_OFFSET − UNIT_HOVER_OFFSET。**這是 UnitBodyPainter／護盾／包裹類狀態的繪製原點（精靈腳底落在它之下 42px，見 UNIT_SPRITE.footOffsetLocal），不是投影中心**：投影中心在腳底之上頭頂高度的一半（目前約 29.5px），繪製原點在腳底之上 42px。UNIT_BODY_OFFSET／UNIT_HOVER_OFFSET 只剩這個繪製慣例與護盾貼地在用，錨點不再讀它們 |\n";
        s += `| 地面目標點 | resolveTargetPoint（ground-q,r） | 格高 + ${VISUAL_MATH_PARAM.GROUND_TARGET_LIFT}（VISUAL_MATH_PARAM.GROUND_TARGET_LIFT） |\n`;
        s += "| 漂浮位移 | floatBobAt／isFloatingBiome | 見 §5 |\n";
        s += "| 單位事件位置 | unitEventPos（engine/events/EventPos.ts） | xy＝px+physics；z＝getUnitGroundHeight（模擬高度）+ physics.z |\n";
        s += "| 格子事件位置 | hexEventPos | 六角格中心；z＝getTerrainHeight(q, r) |\n";
        s += "| 純 2D 事件位置 | pointEventPos | 只有 xy（無 z），消費端自查該格高度 |\n\n";
        s += "**單位的繪製座標只有一個出處：UnitFrame**（engine/renderers/frame/UnitFrame.ts）。RenderPipeline 在 drawWorld 開頭用繪製用高度函式建一次\n";
        s += "UnitFrameStore，每個單位一份：footX／footY（含 physics、屍體擊飛）、transition、groundH（拖曳預覽＝游標格；屍體＝computeDeathGround）、\n";
        s += "floorY、drawY（＝UNIT op.ty）、sortY（＝op.y）、sortBias、bodyCenterY（繪製原點）、hudAnchorY（血條錨點）。UNIT／CORPSE／AURA 提交、剪影、血條、狀態、\n";
        s += "選取連線只讀 frames，**拿不到地形高度函式**，所以無法自己重算；engine/renderers 內只有 UnitFrame.ts 可以呼叫 getUnitGroundHeight（棘輪測試擋住）。\n";
        s += "HUD、狀態用不含轉場位移的 floorY／hudAnchorY（沿用原行為）。模擬端（EventVFXMapper、AgentVFXSystem、hud.ts SHOUT 跟隨）在 tick 內執行，\n";
        s += "讀不到每幀快照，維持用下表的模擬高度函式。\n\n";
        s += "**核心寶石（UnitCorePainter）**：投影可見（活著、出生動畫結束、非拖曳預覽）時畫在投影中心，**在角色之前畫（BEHIND 層，被角色擋住、不蓋住臉）**，\n";
        s += "光暈放大 CORE_VISUAL.behindGlowScale 從角色輪廓邊緣透出：平時很淡（projectedGlow），施法（projectedCastGlow）與受擊（hitGlow × hitFlashTimer 比例）時亮起；\n";
        s += "位置＝getProjectionCenterY，再加純繪製位移（受擊晃動 visualOffset），跟著 physics.z 與 §5 漂浮（單位整體一起浮）。只改繪製先後與外觀，發射點／受擊點不變。\n";
        s += "投影不可見（編輯模式拖曳預覽、放置幽靈、出生前）維持實體寶石，懸在棋座上（CORE_VISUAL.hoverHeight），在角色之後畫（FRONT 層）；出生動畫期間依 spawnTimer 從棋座升到投影中心，FRONT 淡出、BEHIND 淡入。\n\n";
        s += "高度有兩種：模擬高度 engine.getTerrainHeight（物理、AI、事件）與繪製用高度（RenderPipeline 傳給各繪製端的 getTerrainHeight，\n";
        s += "＝模擬高度 − 該格漂浮位移）。單位、屍體、狀態、HUD、貼地特效用繪製用高度；模擬端永遠不讀繪製用高度。\n\n";

        s += "### 4.1 目標錨點採樣與時點協議 (Target Anchor Sampling & Timing Protocol)\n\n";
        s += "- **CAST_START 單體序列動態目標綁定**：僅限 `skill.type === 'SINGLE'`、`cast > 0`、`projectileSpeed <= 0` 或缺席、非天降類（序列無 `HEAVEN_FALL` 動作，且 `ultImpactDelay(skill.id) === 0`；ownFallObject 的天降招落下物畫在資產裡、序列沒有該動作，仍屬天降類）且 `targetId` 指向現有單位的施法事件啟用動態綁定。\n";
        s += "- **取樣與鎖定邊界**：\n";
        s += "  - 詠唱期間（`battleTime < lockAt`，其中 `lockAt = battleTime + skill.cast`）：每次 `SequenceSystem.update` 在派發前以 `VisualMath.getUnitAnchor(target, engine)` 動態更新目標錨點（含地形高度與物理位移）。\n";
        s += "  - 結算幀（首次 `battleTime >= lockAt`）：取當幀錨點後永久鎖定（`binding.locked = true`）；後續同序列餘波動作使用鎖定快照，不追隨移動。\n";
        s += "  - 已生成的粒子：鎖定前由綁定序列派發出的粒子（充能式奧義在詠唱開始就生成全部粒子，命中發射器靠粒子 delay 倒數）每幀隨錨點平移（x、y 跟錨點，高度只補目標腳下地面的高低差；光束不動），鎖定後留在鎖定位置。\n";
        s += "  - 目標邊界：目標該幀被命中致死但在 `engine.agents` 中時仍可取錨點；目標移出集合則沿用最後有效快照。\n";
        s += "  - 排除對象：AOE 地面目標模式、正速度投射物、天降類（HEAVEN_FALL 動作或 ultImpactDelay > 0）與無有效目標者維持靜態快照。\n";
        s += "- **多段命中的落點時點**：畫面落點的時間與傷害同一刻——第 i 段＝第 0 段時刻＋`hitOffset(skill.hits, i)`（`engine/math/HitCadence.ts`，MultiHitScheduler 與 SkillSequences 共用的唯一偏移來源）。一般多段奧義排在施放序列（第 0 段＝hitAt）；投射物多段奧義（`VFXSequence.impact`，目前 rb_u5）排在 impact 時間軸，由 VisualSystem 在 PROJECTILE_HIT 事件起算（第 0 段＝抵達那一刻），綁定被打中的目標（`targetId`、`lockAt＝抵達＋最後一個動作的 delay`）：落點取樣與鎖定規則同上，已生成的落點粒子跟隨目標平移到最後一段，之後定在原地。\n";
        s += "- **詠唱取消**：每次 `SequenceSystem.run` 有編號，派發出的粒子記 `seqRun`。CAST_START 的序列（`castRun`）被 CAST_BREAK 取消時，清掉該施法者的待派發動作與該次序列已生成的粒子；同一施法者更早的序列餘波不受影響。\n\n";

        s += "--- \n\n";

        s += "## 5. 漂浮位移 (Floating Bob: VOID／MAGMA)\n\n";
        s += "唯一實作 VisualMath.floatBobAt(格心 x, 格心 y, battleTime)，參數 FLOAT_BOB（constants/geometry.ts），取整數像素，正值往下。\n";
        s += "- 地塊、障礙、危害、射程疊層：GridRenderStrategy 把位移加在 op.ty（不加在 op.y）。\n";
        s += "- 單位、屍體、狀態、HUD、剪影：從繪製用高度自動取得（RenderPipeline 的高度函式扣掉位移）。\n";
        s += "- 貼地特效、貼花：VFXRenderer 以「模擬高度 − 繪製用高度」補到 op.ty。\n";
        s += "- 不套用：空中特效粒子、發射點／受擊點（模擬端座標，不含漂浮）；排序鍵一律不含位移。\n";
        s += "- 發射點與投影中心的對齊（繪製時補償，模擬端不動）：位移取自「模擬高度 − 繪製用高度」（＝該格的 floatBobAt）。\n";
        s += "  投射物：ProjectileRenderer 把發射格目前的位移加在繪製位置與尾跡，權重由 1 線性淡出，飛行進度 t 到 FLOAT_BOB.LAUNCH_FADE_T 時為 0。\n";
        s += "  光束：VFXRenderer 把起點格位移加在 op.ty、終點格與起點格的位移差寫進 Particle.beamEndDy（PartPainter.drawBeam 讀），兩端各跟自己的投影中心。\n";
        s += "  光砲（BEAM_STYLES 的 lance）同一條線、同一個排序鍵：砲口盤、命中盤、前緣光頭都畫在起點→終點的螢幕向量上。\n";
        s += "- 地形 sprite 快取鍵不含位移（TerrainBlockCache 固定傳 0），否則每個縮放級距上千種組合（docs/archive/PERF_LIFECYCLE_FINDINGS.md）。\n";
        s += "驗證：node tools/ui-e2e/float-align-probe.mjs --biome=VOID（單位與腳下地塊的距離必須恆定）。\n\n";

        s += "--- \n\n";

        s += "## 6. 技能視覺欄位 → 繪製路徑 (Skill Visual Fields → Painter Route)\n\n";
        s += "技能（data/skills/**）有四個視覺欄位，每個都指向一張 SSOT 表；tests/ReferenceIntegrity.test.ts 與開機時的 VFXValidator 檢查全部引用：\n\n";
        s += "| 欄位 | 指向 | 繪製 |\n";
        s += "|------|------|------|\n";
        s += "| visualHitEffect | VFX_REGISTRY（data/vfx/registry/**，全部是零件） | 粒子 → ParticleRenderer → PartPainter（後端由 constants/vfx.ts PARTICLE_TRAITS 決定） |\n";
        s += "| visualProjectileEffect | PROJECTILE_VISUALS（data/vfx/projectile_visuals.ts） | ProjectileRenderer 提交 PROJECTILE op（§1、§3）→ 投射物繪製器 |\n";
        s += "| 奧義原型（ult_visuals.ts）／序列（SkillSequences.ts） | VFX_REGISTRY 鍵＋BEAM_STYLES 鍵（beam_styles.ts） | SequenceSystem 排動作；光束 → PartPainter.drawBeam（光束零件） |\n";
        s += "| visual（ARROW／FIREBALL／BOLT／SLASH／SMASH／BEAM／BOMB） | 圖示與後備外觀鍵 | 技能圖示（UIFactory，量表 GaugePainter 與 Inspector 共用）；沒有 visualProjectileEffect 時當投射物外觀鍵 |\n\n";
        s += "粒子後端只有一個出處：constants/vfx.ts 的 PARTICLE_TRAITS（PART／PART_GROUND／PART_DEBRIS 走零件；BEAM 掛光束零件；\n";
        s += "天氣也是 PART 粒子（VFXAmbience，T4）；其餘舊型別只畫洋紅除錯點，tests/VFXBackend.test.ts 以只減不增的棘輪擋住）。\n\n";
        s += "單位本體外觀不在本表：陣營外觀唯一入口是 data/units/factionTint.ts 的 getAgentSkin（三個以上陣營時換色，雙陣營等同 getFactionSkin），\n";
        s += "精靈圖集與體型在 data/units/appearance/（sprite.ts、bodyTypes.ts、projection.ts），棋座顏色在 appearance/imperial.ts、covenant.ts。\n\n";

        s += "--- \n\n";

        s += "## 7. isGround 旗標語意 (isGround Semantics)\n\n";
        s += "isGround 由 VFX_GROUND_TYPES 決定，是排序行為與 Painter 路徑的分類旗標。\n\n";
        s += "- isGround = true：subLayer 32，不套 z-boost；op.z = max(p.z + GROUND_Z_BIAS, GROUND_Z_BIAS)，\n";
        s += "  繪製位置再扣 GROUND_VISUAL_BIAS（只動 op.ty，不動排序用 op.y）。isGround 且型別在 GROUND_DRAPE.MODE、\n";
        s += "  gHalfH ≥ GROUND_DRAPE.MIN_HALF_H 的粒子不產生 op，走 §9 鋪設\n";
        s += "- isGround = false（空中特效、HEX_PRISM、護盾、平面空中 Billboard）：subLayer 50，sortBias = VFX_RENDER.AIR_SORT_BIAS（立體罩子用貼地前緣，§2），\n";
        s += "  z 不進排序鍵（z > 0 與 z == 0 同一規則；op.z 只用於 z > 600 的 +1e8 與繪製）\n\n";

        s += "--- \n\n";

        s += "## 8. 新增渲染類型或改座標規則的標準作業流程 (SOP)\n\n";
        s += "缺少任何一步均視為未完成：\n";
        s += "1. RenderList.ts：在 RenderOpType enum 新增值、在 SUB_LAYER 取得一個 subLayer\n";
        s += "2. RenderList.ts：確認 RenderOp.clear() 重設了新欄位\n";
        s += "3. 提交端（Strategy/System）：op.y＝足跡 Y（含所有繪製時位移，§2）、op.ty＝繪製 Y、高度取自 §4 的 SSOT 函式\n";
        s += "4. RenderDispatcher.ts：新增 case\n";
        s += "5. 本文件：更新層序表、sortBias 表或座標章節\n";
        s += "6. 受影響檔案的方框檔頭（職責／上游／[ARCH]）同步更新\n";
        s += "7. npm test（含 tests/CoordinateProtocol.test.ts）；動到畫面再本機實跑截圖\n";
        s += "※ 若涉及單位外觀（非 VFX），改 data/units/appearance/ 的 RoleAppearance，而非新增 RenderOpType。\n";

        s += "\n--- \n\n";

        s += "## 9. 貼地鋪設 (Ground Drape, FFT 風格)\n\n";
        s += "大型平貼特效（法陣、震波、龜裂…）是一張橫跨多格、高度可能不同的圖；它和站在上面的單位、前方高地塊之間沒有一致的單一排序。\n";
        s += "所以它不再是 RenderList 的 op，而是和 FFT 的範圍標記一樣**鋪在它蓋到的每一格頂面**：\n\n";
        s += "- 登記：VFXRenderer.submitRenderables 對符合條件的粒子呼叫 GroundDrapeLayer.add（engine/renderers/GroundDrape.ts，每幀 begin，池化）。\n";
        s += "  條件：粒子型別在 GROUND_DRAPE.MODE，且投影後半高 ≥ GROUND_DRAPE.MIN_HALF_H。其餘貼地特效維持 §1 的 VFX (isGround) op。\n";
        s += "- 繪製：RenderDispatcher 的 TERRAIN 在地塊、地表細節、基礎疊層之後呼叫 GroundDrapeLayer.drawOnTile：以足跡座標判斷哪些格被蓋到，\n";
        s += "  貼到該格頂面六邊形（半徑 + CLIP_EXPAND_PX，相鄰格重疊避免接縫），特效的地平面貼在該格頂面：\n";
        s += "  y = 特效足跡 Y（含轉場位移）+ 該格漂浮位移（TERRAIN op.ty − op.y）− 該格高度（op.th）。所以橫跨不同高度的法陣在每格各自貼合頂面，VOID／MAGMA 跟著地塊浮動。\n";
        s += "- 掉落中的地塊（op.z < 0）不畫鋪設特效。\n";
        s += "- 合成：貼頂面的鋪設每幀依混合模式合成一張圖（GroundDrapeLayer.renderPlanes，足跡座標、目前裝置縮放，觸控裝置單邊上限 GROUND_DRAPE.MAX_CANVAS_PX_TOUCH），\n";
        s += "  所以每幀成本不隨特效數量增加，同一格只貼一次。合成圖與預烘六角遮罩（engine/renderers/DrapeHexMask.ts）合成成三色層：tileMaskColor＝(q−r) mod 3，相鄰格必不同色，\n";
        s += "  逐格貼回時只用矩形，矩形只碰得到相鄰格，而相鄰格在該層透明。不得改回逐格路徑裁切：iPhone 實測每幀約 80 次六角裁切佔掉約三成幀時間（WORKLOG §2 BH）。\n";
        s += "  格子與特效的相對位置和格高無關，所以同一層能給所有同色格用；每格只差一個平移。\n";
    s += "  遮罩的位移與縮放走畫布變換，不得用 pattern.setTransform：iPhone Safari 上單位帶著環移動時遮罩會對不上格子（WORKLOG §2 BI）。\n";
        s += "- 分類（SSOT 在 constants/vfx.ts GROUND_DRAPE.MODE）：表內的粒子型別走鋪設，目前只有 PART_GROUND；施法 AOE 預警等繪製函式一律走鋪設。\n";
        s += "- 非粒子鋪設：施法 AOE 地面預警（UnitRenderSystem.paintAoeIndicator，GroundDrapeLayer.addPainted）和粒子一起進合成圖，逐格貼在頂面；\n";
        s += "- 懸空平面（GroundDrapeLayer.addPlane，planeZ＝腳下繪製高度＋UnitAuraPainter.RING_LIFT）：詠唱法陣（magicCircle 零件）、奧義聖域、AOE 擴張波紋是腰部高度的水平面，\n";
        s += "  以 screen 貼回（GROUND_DRAPE.PLANE_BLEND＝CAST_RING.BLEND，兩者必須一致，否則施法者那格的補畫與鋪設結果不同），\n";
        s += "  逐格以平面高度裁切繪製；格子頂面高過平面＝被擋住不畫（前景高地照樣遮擋）。施法者腳下那格只畫後半，\n";
        s += "  前半由 AURA op（UnitRenderSystem.drawAura）在施法者之後補畫，所以環繞在身體前後。垂直部分（上升粒子、能量柱）留在 AURA op。\n";
        s += "  不鋪設（直立或有高度，維持 VFX (isGround) op、前緣 sortBias、無抬升）：PILLAR、HEX_BEAM（立柱）、DOMAIN（80px 稜柱）、GIANT_HEX（懸浮三層＋角柱）、BLACK_HOLE（球狀核心）。\n";
        s += "- 排序後果：站在某格的單位在該格 TERRAIN 之後才畫（§2 sortBias），棋座壓在法陣上（ART_SPEC §13）；高地塊、障礙、危害、疊層都在鋪設之後，自然遮住法陣。\n";
        s += "  奧義（pIsUlt）的貼地法陣不再有 +1e8 的永遠最上層，因為它不再是排序單位。\n\n";

        s += "--- \n\n";

        s += "## 10. 衝刺／高速移動殘影 (Afterimages)\n\n";
        s += "殘影是**單位 op 的一部分**（沒有新的 op）：UnitBodyPainter 在畫本體之前、同一個 drawAssembly 的 ctx 裡畫，所以跟著單位排序。\n\n";
        s += "- 軌跡來源：Agent.trailHistory＝繪製位置 px + physics 的最近 AFTERIMAGE.HISTORY_LENGTH 點（每個物理 tick 一點），**唯一寫入者 PhysicsSystem**（AgentOwnership）。\n";
        s += "  衝刺是 MotionCommands.dashTo：px/py 設到終點、physics.x/y 設成反向差值，並注入順向爆發初速（PHYSICS.DASH_BURST_FACTOR）再由彈簧減速滑入，所以第 0 幀就有殘影、軌跡走過整段路徑；擊退滑行（teleportTo，無初速）同理。\n";
        s += "  起點：PhysicsSystem 在積分前、軌跡為空且速度超過門檻時先記下起點，殘影從起點格開始。近戰前衝（MotionCommands.lungeToward）只有約 10 px，不跨格。\n";
        s += "- 換算：UnitFrame.fill 呼叫 Afterimage.computeAfterimageGhosts，把軌跡點換成**相對單位目前腳底繪製點**的偏移：\n";
        s += "  dx = 點.x − footX；dy = (點.y − 該點腳下繪製用高度) − floorY；z = 點.physics.z。腳下高度用繪製用高度函式（已扣漂浮位移），VOID／MAGMA 上殘影跟著地塊浮。\n";
        s += "- 條件：物理速度 > VFX_PARAM.SPEED_TILT_THRESHOLD；屍體、拖曳預覽、剪影、變羊沒有殘影；距離本體不到 AFTERIMAGE.MIN_SEPARATION_PX 的點省略。\n";
        s += "- 停留：UnitFrameStore 以單位物件為鍵保存最後一組殘影的世界 x、繪製 Y（已扣該點繪製高度）、z 與原 alpha；高速期間峰值 ≥ AFTERIMAGE.LINGER_MIN_PEAK_SPEED 才在降速後停留 AFTERIMAGE.LINGER_SEC，依 battleTime 線性淡出，暫停不流逝。\n";
        s += "  停留每幀只減目前 footX／floorY 轉成局部偏移，不再重取地形高度，故殘影固定在原路徑。仍跟隨單位 op 排序及轉場；新高速軌跡取代舊記憶，死亡、移除、隱藏、拖曳或變羊清除記憶。槽位每單位初次高速時配置並重用，無每幀新增殘影物件；一般移動與近戰前衝不延長。\n";
        s += "- 繪製：UnitAfterimagePainter。原點＝腳底繪製點；每個殘影 translate(dx, getVisualBodyCenterY(dy, z))、scale(UNIT_SCALE)、同本體的旋轉與漂浮，\n";
        s += "  畫 SpriteUnitRenderer.resolveFrame 解析出的**同一張影格**（同朝向），染成陣營軌跡色（getAgentSkin(agent).projection.trailColor）的快取畫布。\n";
        s += "  染色影格每 (圖集, Mip, 影格, 顏色) 一張，第一次用到才建立，數量上限 AFTERIMAGE.MAX_TINTED_FRAMES；每幀零分配。\n";
        s += "- 品質階層：殘影數 ≤ AFTERIMAGE.GHOSTS_BY_TIER[tier]。\n";
        s += "- 舊的 assets.base 糊影（MaterialPainter.drawMotionTrail）與梯形預留圖形已移除。\n";
        s += "- 舊的 UnitFlightPainter（飛行緞帶與「引擎光點」）已移除：它在 UNIT_SCALE 與本體旋轉之後畫世界座標差，軌跡被縮成 0.65 倍並跟著傾斜轉，\n";
        s += "  15 個 tick 的軌跡在正常飛行速度下只有十幾 px；引擎光點是舊程序化身體的殘留。飛行單位的移動感由懸浮浮動（UNIT_BODY_MOTION）與衝刺殘影提供。\n\n";

        s += "## 11. 奧義專屬演出層 (Ultimate Feel Layers)\n\n";
        s += "奧義主特效的爆點對齊傷害那一刻，由連續圖配方的 hit 決定（tools/assets/vfx-film/recipes.mjs），執行期不調它的不透明度。UnitBodyPainter、UnitPose 將受擊回彈與暈眩共用原腳底支點，重音用原輪廓通道描暗邊，玩家金邊優先，不改地塊光。UnitFrame、排序、點選、發射與受擊點不變。落地在該批事件結尾由 DirectorSystem.flushShake 取最大值。兩管線的受擊破片以 UnitFrame.footX、bodyCenterY 為中心，在世界座標輪廓後、血條前繪製，不寫深度。\n";
        s += "奧義專屬演出（UF，ART_SPEC §6、DECISIONS §4）：\n";
        s += "同組透明網格依 R3D_BRIDGE 的畫序畫：畫家橋段色、特效權重、HDR 疊光扣除。扣光只讀當幀疊光，依扣除比例減少特效權重，暖機群組不畫扣光。\n";
        s += "- 奧義命中光爆：表現層狀態，畫在後製之後、tactical overlay 與 HUD 之前（世界座標）。奧義名稱沿用施法者頭頂的喊招文字。畫面橫幅與詠唱暗場＋聚光都已於 2026-10-21 依使用者回饋移除：詠唱短於 5 秒不得加全畫面亮度變化（來不及聚焦，只會亮暗交替）。\n\n";
        s += "--- \n\n";

        s += "## 12. Per-cell ground information priority\n\n";
        s += "GridRenderStrategy is the sole writer: begin clears reusable Uint8Array flags and per-cell casting colors before submit. Capacity grows only when map bounds grow. GridOverlays and HazardPainter read resolveGroundLayers; ZoneRenderer receives its fill multiplier. No coordinate or layer-order change.\n";
        s += "| Rank | Ground fill | When a higher rank is present |\n|---|---|---|\n| 1 | Shrink warning, final cell / last stand | Warning fill capped at 0.4; border pulse unchanged |\n| 2 | Telegraph | x0.35 |\n| 3 | Hazard liquid base | x0.5; smoke and part layers unchanged |\n| 4 | Unit status floor | x0.25 |\n| 5 | Zone inside tint, tile light | Hidden |\n";
        s += "Ties: last stand wins over warning fill (both keep borders); zone tint wins over light. Player hover and range are border-only and unrestricted, except that a range border yields to a cast footprint on the same cell (PLAY aim preview sits inside the range wash). Cast footprints blend with GRID_OVERLAY.RANGE.CAST_BLEND. AOE ground patterns and skill effects remain unrestricted. Parameter SSOT: GRID_OVERLAY.PRIORITY.\n";
        s += "3D (painter bridge): the shrink warning uses its own look R3D_WARNING_LOOK (constants/render3d.ts; thin dark-red fill plus bright inner edge plus a dark outline at the fill radius so the cell separates from warm cliffs; the 2D outline alpha is 0), swapped in by BridgeCapture via GridOverlays.setWarningLook for the capture and restored after; 2D keeps GRID_OVERLAY.WARNING. Priority and caps above are unchanged.\n";
        s += "Deduplication: for aoeRadius > 0, compare the telegraph target center (targetHex, otherwise target, otherwise caster; same source as CombatSystem) with caster q,r. If equal, omit the whole telegraph tint, preserving the existing caster-centered AOE ground indicator. Targeted AOE elsewhere retains its telegraph.\n";
        s += "Per-cell casting color: getAgentSkin(agent).fallbackBodyColor; first caster in agents order wins overlap deterministically.\n\n";

        s += "## 13. 遮擋剪影 (Occlusion Silhouette)\n\n";
        s += "戰鬥中（engine.isRunning），被擋住的單位在世界層最後補畫一層白色剪影（UNIT_SPRITE.silhouetteAlpha），讓玩家看得到被擋住的部分。\n";
        s += "- 判定：GridSpatial.getOcclusionSources——前方（格心螢幕 Y 較大）鄰格比單位腳下高出 UNIT_OCCLUSION.MIN_STEP；或障礙物在前方、水平 GRID_SPATIAL.OBSTACLE_OCCLUSION_X_RANGE、垂直 OBSTACLE_OCCLUSION_Y_RANGE 內。\n";
        s += "- 裁切（SilhouetteMask）：剪影只畫在擋住它的東西上，不再整個疊在單位上（以前露在外面的身體也變灰白）。\n";
        s += "  - 地塊：頂面中心＝本幀 TERRAIN op 的 snap(tx)、snap(ty) − th（含漂浮與轉場），外形＝頂面六角（HEX_SIZE）往下 SILHOUETTE_MASK.COLUMN_DEPTH 的凸包。\n";
        s += "  - 障礙物：本幀 OBSTACLE op 的 snap 位置減 sprite 錨點；剪影先畫在暫存畫布，再用障礙物圖 destination-in，只留不透明像素。\n";
        s += "- 座標一律取本幀 op，不自己重算高度或漂浮；判定寬鬆也不會讓露在外面的部分變色（裁切區和本體沒重疊就什麼都不畫）。\n\n";
        s += "\n## 14. 身上的狀態（§4）\n\n";
        s += "增減益與控制的身上特效是循環連續圖（零件 film，data/vfx/parts/filmManifest.ts 的 st_*，配方在 tools/assets/vfx-film/recipes.mjs），由 StatusPartPainter 在狀態零件層畫，錨點 GROUND＝腳底；繞到身後的那一半在烘焙時就被人形擋掉，所以整張畫在單位前面，不分前後帶、不新增 sortBias。護盾由 ShieldPainter 畫 st_shield，底部貼腳底、依頭頂高度縮放。暈眩時本體另外繞腳底搖晃（data/vfx/statusArt.ts，2.5D 與 3D 共用）。變羊的本體是羊。時間只有 battleTime，暫停不流逝。\n";
        s += "短腿羊四向各四幀，8fps，沿用 selectSpriteDirection；裁邊 draw rect 保留 Blender 腳錨，無項圈、無陣營上色、不另加跳躍。戰鬥毒材質固定 2048×1024（8MiB），八個完整外觀頁（每頁 512×512），以含 hue 的外觀鍵＋來源圖集／mip 識別，全頁準備後同時啟用全部動作／方向；活躍頁保護，僅 update 排程的分批 task 可準備，draw miss 畫原人物。\n";
        s += "\n## 15. 新渲染器的座標（engine/render3d/，ADR 0037；網址 ?r3d=1）\n\n";
        s += "適用範圍：新渲染器把世界畫成 3D 場景，不透明物的前後由深度緩衝決定，所以 §1 的層序與排序鍵、§2 的 sortBias、排序用腳下格與腳點死區**只適用舊渲染器**，直到它被刪除。\n";
        s += "§3、§4 的高度、腳點、錨點、發射點（VisualMath、UnitFrame）兩邊都有效：新渲染器只讀它們，不自己算。\n\n";
        s += "**K1 單一轉接**：engine/render3d/WorldSpace.ts 是唯一把世界座標換成場景位置、擺相機、把場景位置換回主畫布上的點的地方；engine/render3d/ 其他檔案不得碰 ISO_SCALE_Y、HexUtils.toPx、getIsoVisualY（tests/Render3DContract.test.ts）。\n";
        s += "- 場景座標 X 向右、Y 向上、Z 朝鏡頭。P＝R3D_SPACE.PX_PER_UNIT（＝HEX_SIZE，一格的外接圓半徑是 1 個場景單位），θ＝R3D_SPACE.ELEVATION_RAD（＝asin(ISO_SCALE_Y)）：\n";
        s += "  X＝px ÷ P；Z＝(py ÷ ISO_SCALE_Y) ÷ P（未投影的地面前後）；Y＝(高度 ÷ cos θ) ÷ P（高度在螢幕上仍是 1 單位＝1 像素）。\n";
        s += "- 兩種 Y 不混用：WorldSpace.fromProjected 吃投影後的 py（HexUtils.toPx、UnitFrame 的腳點），fromUnprojected 吃未投影 Y（特效粒子存的，§3）。\n\n";
        s += "**K2 相機等價**：正交相機、仰角 θ、看向畫面中心對到的地面點；畫面中心＝CameraSystem.getViewCenter()（鏡頭位置加震動，震動公式只有這一個出口，applyTransform 也讀它），一個邏輯像素＝1 ÷ zoom 個世界像素。\n";
        s += "場景點投到主畫布的位置因此等於 Canvas 2D 的公式：((px − 中心X) × zoom ＋ 寬 ÷ 2，(py − 高度 − 中心Y) × zoom ＋ 高 ÷ 2)，差距小於 R3D_SPACE.K2_TOLERANCE_PX。\n";
        s += "驗收：tests/WorldSpace.test.ts（隨機取樣，對 CameraSystem.applyTransform 與 getIsoVisualY）；tools/ui-e2e/runtime-smoke.mjs --query=r3d=1 的對位檢查（合成截圖上 GL 標記與 2D 公式的點重合）。\n";
        s += "點選（PointerProjector、UnitPick、tapIntent）、HUD 錨點、導播、鏡頭平移縮放因此不分新舊渲染器。\n\n";
        s += "**兩張畫布**：GL 畫布疊在主畫布下面；它的緩衝寬高直接抄主畫布的 width、height（不另乘 dpr、不另取整），CSS 尺寸抄主畫布的 style；同一幀裡 GL 的相機與 2D 疊層讀同一次鏡頭狀態。主畫布每幀清成透明，只畫疊層與 HUD，永遠不當貼圖來源。\n\n";
        s += "**K3 深度取代排序**：同高度時 py 越大（越靠畫面下方）離相機越近。透明物（之後經畫家橋畫的特效、貼花、玩法標示）彼此的先後沿用 RenderList 排好的順序，細則在接上時補進本節。\n\n";
        s += "**共用的每幀資料**：新舊渲染器都從 RenderPipeline.prepareWorld 取得 UnitFrame 與排好序的 RenderList（新渲染器經 RenderPipeline.worldOps 唯讀），疊層與 HUD 都由 RenderPipeline.drawOverlays 畫；新渲染器不另建一份。\n\n";
        s += "**地塊**（engine/render3d/scene/terrain/TerrainMesh）：每根六角柱對應 worldOps 裡的一個 TERRAIN op（一般格與崩塌中的格；GridRenderStrategy 提交，§3、§5），\n";
        s += "不另外列舉地圖、不查地形高度（engine.getTerrainHeight 是模擬高度）、不呼叫 §5 的漂浮函式（FLOAT_CALLERS 不增加）。\n";
        s += "外觀（側面地層色帶、頂面程序圖樣、格間暗縫、側面保底亮度、頂面與格線的影內保底、冰原階緣霜、熔岩裂紋發光；TerrainShading；主光陰影的柔邊半徑 R3D_SHADOW.RADIUS*，只影響亮度）只在著色器裡，用世界座標與 instance 屬性取樣，不查貼圖、不改位置與排序；數值在群系表與 R3D_TILE。\n";
        s += "op.ty − 格心 py＝這一幀的螢幕位移（轉場落下、漂浮、崩塌掉落；往下為正）。WorldSpace.fromTileOp 把位移全部換成高度：場景高度＝op.th − 位移，地面位置（X、Z）不動，\n";
        s += "所以頂面投回螢幕＝(op.tx, op.ty − op.th)，和 TerrainRenderer.drawBlock 畫的頂面同一點、同一個時間點；別處不換算。\n";
        s += "柱子是剛體：柱深＝op.th ＋ R3D_TILE.BASE_DEPTH ＋ 島底鐘形（R3D_TILE.BELL_*，格心離戰場中心越近越深，只往下長、不動頂面），位移只平移整根。崩塌中的格（op.z＜0）照 RenderList.terrainFallFade 變暗（舊管線拿同一個值當 alpha），到 0 不畫。\n";
        s += "戰場範圍（主光的陰影相機）看 GridCache.tileList，不看這一幀畫了幾根。驗收：tests/Render3DTerrain.test.ts、tests/Render3DContract.test.ts（不查地形高度）。\n\n";
        s += "**地表小物件與紋路（G1）**：?decor=0 同時關閉配件與紋路。配件的小圖與擺放點讀 TERRAIN_AMBIENCE；R3D_DECOR_SCATTER 有登記的地形（目前沙漠，S1 群落與留白）由 GroundDecor.groundDecorField 依崖腳、鄰接障礙物、路邊與雜湊決定每格放幾個，中心留白（CLEAR_CENTER_RADIUS）、路格、障礙物格為 0，相鄰格的組一定不同；其餘地形沿用舊版的 variantFor 與 MATERIAL_CONFIG.terrain.grain.variants，每個變體一組。森林草叢、沙漠碎石、冰原碎冰、虛空碎塊用舊版同一批小圖（ObstacleSpriteStore.getFrame），每個是一片直立面，站在小圖下緣的地面線上（WorldSpace.fromUprightPlane），投回螢幕和舊版同一點；法線朝上。熔岩保留原有裂縫。\n";
        s += "整張地圖重建（map.generation）、換地形或圖集載好時重建目前地形的一個 InstancedMesh。配件頂點依格頂局部座標擺放，逐幀借用 TerrainMesh 已上傳的矩陣、顏色與每格畫哪一組的 aTileDecor（0＝不畫），跟著 TERRAIN op 漂浮、崩塌、轉場及淡出；只取矩陣的位移，不吃柱深縮放。路格與障礙格每幀即時寫成 0。\n";
        s += "配件吃場景光、做深度測試，在透明單位之前畫，唯讀不透明單位的模板位元，且不寫深度或模板、不進陰影圖。沙紋、冰刮痕與靜態反光、虛空刻紋在 TerrainShading 以格頂局部座標取樣，沿用頂面同一次繪製。配件隨地塊過 WorldGate 暖機及釋放；貼圖每幀向 BridgeTextures 借（載入窗內上傳、context 還原後重傳），圖集還沒好就不畫，revision 變了重建。驗證：tests/GroundDecor.test.ts、tests/GroundDecorScatter.test.ts。\n";
        s += "**島緣佈景（S4，ADR 0046）**：每張圖一個主地標，在島後緣一側的島外，不占任何一格；?setdress=0 關，?obst3d=0 時也沒有（它畫在障礙物模型層）。擺位由 engine/render3d/scene/setdress/setDressPlan 算：開局當下（map.generation）記一次島的範圍，錨點照預設取景（useGameCamera.centerCamera，填充 GAME_CAMERA_FIT.PAD_HEXES）哪一軸有空挑：直立畫面＝後排正後方 BEHIND；橫向、島的取景長寬比（SetDressSite.fitAspect，螢幕 Y 經 WorldSpace.screenYOfUnprojected）小於 SIDE_ASPECT＝最側那一格外 GAP_PX、前後在後排到島心的 DEPTH；否則＝最側邊的格到後排端點那條島邊上、從側角算 ALONG 的那一點往外 GAP_PX；高度＝最高地面 × LEVEL（橫向再 × SIDE_LEVEL）；之後縮圈不重算。輸出是未投影的世界座標（x, y＝py ÷ ISO_SCALE_Y）加高度，換成場景位置只經 WorldSpace.fromUnprojected；不讀任何 op，不跟地塊的轉場、漂浮、崩塌動。\n";
        s += "2.5D 對齊版（?align25=1，階段 4，engine/renderers/grid/AlignedIslets）：同一組錨點（ISLET 與 LANDMARK，setDressPlan 動態載入）換成 2.5D 座標＝(x, y × ISO_SCALE_Y − heightPx)，每座畫一塊縮小的地塊加倒錐岩塊與樹；在 RenderPipeline.drawWorld 的 render list 之前經 TerrainAlign.drawAlignedIslets（旗標開才動態載入的 alignRuntime）畫進世界畫布（跟相機、進 2.5D 打光），不進 RenderList、不占排序鍵，所以一律在島的後面。\n";
        s += "地標的每一塊（R3D_SETDRESS.LANDMARKS）照畫面的左右、前後擺，不跟島緣轉；由 SetDress 換成位置、朝向、大小後交給 ObstacleLayer.setExtras，和障礙物同一批 InstancedMesh、同一支著色器，不加繪製次數；不沉不歪、不墊碎石墩。陰影相機範圍照 GridCache.tileList，不為它放大；地標大多落在範圍內，baked 的樹吃主光的陰影項（影子裡留 R3D_OBSTACLE.BAKED_SHADOW），範圍外的部分 getShadow 回 1（不加陰影）。驗證：tests/SetDress.test.ts。\n";
        s += "**一圈浮島、直立擺位、流沙瀑（ADR 0047）**：主地標之外，從島心往外照角度均分 R3D_SETDRESS.RING.COUNT 個位置，各在島於那個方向的邊緣（格心最遠的投影）再往外 RING.GAP_PX 放一個小浮島，離主地標不到 RING.CLEAR_PX 的空著；後方高度在 0～最高地面之間，前方再低 RING.FRONT_DROP_PX × 靠前的程度。畫面直立（寬 < 高）時主地標改放後排正後方（R3D_SETDRESS.BEHIND），直立橫向互換時重算一次。流沙瀑的源頭＝主地標錨點加 fall 的 a（正＝背對島心）、o、u；沙條的上下兩端由 setDressPlan.fallStreak(規格, 第幾條, 畫面時間) 每幀算，永遠在源頭與源頭下方 LENGTH_PX 之間，沒有跨幀狀態。全部仍是 ObstacleLayer 的額外 instance，不占格、不讀 op、縮圈不動。\n";
        s += "**單位**（engine/render3d/scene/units）：每隻模型對應 worldOps 裡的一個 UNIT 或 CORPSE op，位置只讀 op.unitFrame（§3、§4 的 UnitFrame，已含畫面插值、屍體擊飛滑行、腳下格高度與漂浮）。\n";
        s += "WorldSpace.fromUnitFrame(frame, 離地高度)：地面點＝(footX, footY)，腳底畫在 (footX, drawY − 離地高度)；它和 fromTileOp 都經 WorldSpace.fromDrawn（畫的 Y 與地面點的差全部算成高度），\n";
        s += "所以單位站在格心、沒離地時和那一格 TERRAIN op 的頂面中心是同一個場景點，轉場落下與漂浮時跟著地塊動。前後由深度決定：§2 的 sortBias、腳下格滯後、腳點死區在新渲染器不使用。\n";
        s += "姿勢（UnitPose.computeUnitPose）每幀由模擬狀態與戰鬥時間導出，沒有跨幀狀態：動作判定＝selectUnitAnim（精靈選格也讀它）、面向＝selectSpriteDirection 的四個方向查 R3D_UNIT.YAW_DEG、\n";
        s += "離地高度＝physics.z（屍體再加擊飛彈跳、減淡出下沉）、淡出＝computeDeathFade 與 unitFallAlpha。模型縮放讀型錄，scale 為 null 時先用 projectionHeadHeight 取頭頂高度，再以 WorldSpace.heightLength 換成場景高度，除以 R3D_UNIT.MODEL_HEAD_TOP。\n";
        s += "血條錨點、點選身體框與障礙物淡出範圍沿用頭頂高度（§4）。換模型沿用腳底位置與面向。本體的局部位移用當下模型縮放的倒數換算。\n";
        s += "材質（UnitMaterial）：底色貼圖的 alpha 是材質代碼（1 霧面、0.5 金屬、0 發光；ADR 0065），讀完設回 1；glb 的頂點色 COLOR_0 紅＝遮蔽（乘在整個受光結果上，新單位是 1）、綠＝1−柔高光、藍＝1−絨毛感；視角掠射處朝天的一側加邊緣光、其餘壓暗。\n";
        s += "強度、冪次與顏色是 R3D_UNIT 的 AO_STRENGTH、RIM_STRENGTH、RIM_POWER、RIM_COLOR；只影響單位本體的亮度，不改位置、高度、排序與任何座標換算。型錄允許換色的模型才套用 FactionLook.hue。材質照 FACTION_TINT 的門檻換底色的色相，只改顏色。\n";
        s += "被擋住的剪影（UnitXray，§13 的新渲染器版）：每隻活著的（hp > 0、沒 fullyDead、沒 outOfBounds；屍體沒有，同 UnitRenderSystem.drawSilhouette）單位多一個共用主網格幾何與骨架的剪影網格（掛在 UnitLayer.xrayGroup），單色（單位的陣營色 getAgentSkin(agent).pedestal.topBase 往白色混 R3D_UNIT.XRAY_TINT_WHITE_MIX；材質每個陣營色一個；舊管線的白色 UNIT_SPRITE.silhouetteFill 不動）、不透明度 R3D_UNIT.XRAY_ALPHA、不寫深度、深度測試反過來（比已有深度遠才畫；polygonOffset 往鏡頭 R3D_UNIT.XRAY_DEPTH_OFFSET_*），renderOrder R3D_UNIT.XRAY_RENDER_ORDER（橋之後）。模板緩衝（R3D_STENCIL）決定畫在哪：單位本體畫到的像素寫 UNIT；障礙物寫深度的段畫到的像素清回 NONE（它蓋住了單位）；剪影只畫 NONE 的像素、畫了加一（一個像素一層）。所以地塊柱與障礙物擋住的部分有剪影，沒被擋住的像素、單位自己擋自己、單位擋單位都沒有；舊管線的 GridSpatial 預篩（前方鄰格高出 UNIT_OCCLUSION.MIN_STEP、障礙物在範圍內）和 engine.isRunning 條件在這裡不用：深度測試本身就是精確判定。「有沒有剪影」的單位條件只有 UnitXray.isOcclusionVisible 一處。驗收：npm run r3d:xray-check、tests/Render3DUnits.test.ts。\n";
        s += "主角與奧義受擊輪廓（UnitOutline）：誰有只問 outlineKindOf。輪廓網格掛在 UnitLayer.outlineGroup，沿用本體的骨架、世界矩陣和貼圖透明裁切。透明繪製在剪影之後，依序畫本體遮罩、實線、光暈，都不測也不寫深度。遮罩不寫色。三步的模板讀寫遮罩都只用 R3D_STENCIL.OUTLINE。遮罩設這一位，實線與光暈只畫這一位未設的像素，畫了就設。\n";
        s += "實線和光暈用 UNIT_OUTLINE 的顏色、寬度與不透明度；光暈再乘 GLOW_ALPHA。兩圈各沿 UNIT_OUTLINE_SAMPLES 個方向實例化偏移。正交相機的裁切座標 w＝1，偏移量＝2 × CSS 像素寬度 ÷ 畫布對應軸的 CSS 尺寸，與緩衝倍率無關。驗收：tests/Render3DUnitOutline.test.ts。\n";
        s += "繪製合批（UnitBatches，ADR 0043）：同一個模型檔的不透明單位，本體、陰影、剪影各一次實例化繪製；骨架、位置、剪影的條件照舊由 UnitLayer 決定，合批只換畫法，不改任何座標。淡出中的照舊逐隻畫。\n";
        s += "障礙物局部淡出（RevealZones、BridgeLayer、bridgeShader）：UnitLayer.sync 把每隻 isOcclusionVisible 的單位收成一個範圍（最多 R3D_UNIT.REVEAL_MAX_ZONES 個，超過留離畫面中心近的）：2D 世界座標的橢圓，中心＝(footX, drawY − 離地高度 − 頭頂高度 ×（1 − REVEAL_CENTER_DROP）)，半寬、半高＝頭頂高度 × REVEAL_RX_RATIO、REVEAL_RY_RATIO，另帶單位腳下的地面線（場景 Z，＝單位根的 position.z）。\n";
        s += "橋的片段著色器只對寫深度的障礙物段（OBSTACLE 的 OVER）算：片段的 2D 世界座標在橢圓內（REVEAL_CORE_RATIO 以內全淡、往外柔邊），而且片段的地面線（直立面的頂點場景 Z 是常數）比單位的地面線更靠鏡頭至少 R3D_BRIDGE.UNIT_DEPTH_PX（一個身體厚度）才算擋在單位前面——這兩條線的先後就是深度測試的先後，不另外判誰擋誰；後面的樹、沒擋到單位的障礙物不變。淡出的係數乘在整個片段（顏色與不透明度）上，最低是 OBSTACLE_ALPHA_CUT × REVEAL_MIN_OF_CUT；乘完低於 OBSTACLE_ALPHA_CUT 的片段整個丟掉，所以中心透空、深度與模板讓出來（後面的單位不被它擋，也不出剪影），邊緣半透明。淡出用 uniform，不多切段、不多一次繪製。只改不透明度與深度，不改位置、高度、排序。驗收：npm run r3d:xray-check、tests/Render3DUnits.test.ts、tests/Render3DBridge.test.ts。\n";
        s += "模型檔、縮放、換色和各動作的 clip 都由 unitModels.ts 的型錄決定。活著的單位依外觀狀態查 UNIT_BODY_SWAPS。變羊時只畫 3D 羊。狀態結束或死亡就用原角色。狀態替換的檔也在必備清單裡。\n";
        s += "換檔時重建實例，輪廓、剪影與合批跟著新模型。缺 clip 的動作以 loopTime 播待機。畫家橋不記錄本體（精靈與 2D 羊）。舊管線沿用原繪製規則。\n";
        s += "單位測試見 tests/Render3DUnitPose.test.ts、tests/Render3DUnits.test.ts、tests/UnitModelCatalog.test.ts 和 tests/Render3DSheep.test.ts。實跑對位用 runtime-smoke --query=r3d=1。\n\n";
        s += "**天空雲海**（Backdrop3D）：一個全螢幕三角形，深度 1，排在不透明物件之後畫（被島擋住的像素不算）；不吃霧、不寫深度或模板、不進陰影圖。顏色讀 R3D_SKY，沿用 BiomeLook 的內插；鏡頭移動只有視差。隨世界場景過 WorldGate 暖機。\n";
        s += "**大氣與命中反應**（ADR 0062）：AtmosphereEffect 從深度算環境遮蔽與高度霧，不改任何位置；ImpactFx 的起點是事件座標（投影後 x、y＋世界高度 z，經 WorldSpace.fromProjected），粒子有深度測試、落到起點的地面高度就停；ShockwaveEffect 只折射世界那一層，HUD 不動。\n";
        s += "**畫家橋**（ADR 0038、0039）：特效、格線標示、危害區、棋座、核心、狀態外觀、障礙物不重寫。記錄端（engine/renderers/bridge/BridgeCapture）讓 painter 在記錄畫布上跑，\n";
        s += "每一筆貼圖寫成紀錄（BridgeFrame）：2D 世界座標的平行四邊形（和 painter 畫的同一個座標系，不含鏡頭、不對齊裝置像素）、平面標記、planeY、所屬的段。\n";
        s += "3D 那一側（engine/render3d/bridge）只吃紀錄：貼地的角＝WorldSpace.fromGroundPlane(x, 繪製 Y, planeY)，planeY＝所屬地面的高度；直立的角＝WorldSpace.fromUprightPlane(x, 繪製 Y, planeY, 推移)，\n";
        s += "planeY＝所屬 op 的排序鍵（op.y ＋ op.sortBias，§2 的鍵在這裡變成鉛直面站的那條地面線）。兩者投回螢幕都是 (x, 繪製 Y)：planeY 與推移只決定深度，不決定位置。\n";
        s += "平面是明確標記不照形狀猜：drawPart 的 ground（engine/renderers/bridge/PlaneMark）蓋過段的預設（BRIDGE_SEGMENT_PLANE）。四邊形做深度測試，彼此的先後＝紀錄的順序＝RenderList 的順序（K3）；只有障礙物（OBSTACLE 段）的不透明度混合（OVER）那幾段寫深度（片段不透明度 < R3D_BRIDGE.OBSTACLE_ALPHA_CUT 丟掉），其餘段（含障礙物的加法疊層）都不寫（BridgeGeometry 的 bridgeWritesDepth，寫不寫也是切段的條件之一）。障礙物寫深度是為了讓單位被它擋住的部分有深度可比（單位的剪影）；它之後才畫的透明四邊形（特效、棋座）因此被擋在它後面，和它們的直立面位置一致。\n";
        s += "障礙物的受光色：寫深度的障礙物段乘群系表的 obstacleTint（BridgeLayer.setLook；其他段乘白色），只改顏色。值由 BiomeLook 內插，目前只有沙漠不是白色。驗收：tests/Render3DBridge.test.ts。\n";
        s += "- 貼地鋪設與懸空平面（DRAPE 段，engine/renderers/bridge/BridgeDrape）：GroundDrapeLayer 的每個成員每幀只在記錄畫布上畫一次（原點＝成員中心），不合成離屏圖、不讀三色層。\n";
        s += "  貼頂面的成員：對每個蓋到的 TERRAIN op（掉落中的不畫；接在格線標示之後）複製紀錄，位置加 (成員 x, 成員足跡 Y − planeY)，plane＝GROUND、planeY＝op.y −（op.ty − op.th），裁成那一格頂面的六角（writeDrapeHexClip，半徑 DRAPE_HEX_RADIUS）。\n";
        s += "  懸空平面（詠唱環）：整個成員在施法者腳下那格的 TERRAIN op 記一次（那格這一幀沒有 op 就在最後補），planeY＝planeZ、不裁切；被較高的地塊與單位擋住交給深度測試，AURA op 不補畫環的前半。\n";
        s += "- 奧義命中光爆（ULT_IMPACT 段，UltWorldRenderer.drawImpact）：狀態零件層之後逐顆記，加法、UPRIGHT，planeY＝imp.y＋這一顆這一刻的半徑；畫的位置同 2D（imp.x, imp.y − imp.z）。新渲染器的 drawOverlays 不再畫它。\n";
        s += "- 來源圖的解析度：世界解析度比主畫布低時（受限裝置），像素數到 R3D_BRIDGE.DOWNSCALE_MIN_PIXELS 的來源圖先縮到世界解析度再上傳（engine/render3d/bridge/BridgeTextures）。\n";
        s += "- 頂點上傳（BridgeGeometry）：實體槽依裁切面數降序，索引仍逐筆沿用原畫序與兩個三角形。裁切距離維持原 Float32，分組各送本幀有效槽的連續前綴；未上傳的組由頂點著色器補回原缺省距離，片段裁切與反鋸齒照舊。其他屬性與索引也只送有效前綴；首次建立（含容量長大、GL context 還原）由 three 上傳整份。\n";
        s += "- 事件光（EventLights）：橋只從 PartSpec.partLight 的已記錄零件收候選。位置用四邊形內的零件錨點及同一個 planeY；貼地鋪設只取仍含錨點的一份。座標經 WorldSpace.fromGroundPlane／fromUprightPlane，點光在錨點上方，聚團後續接近處的光，並依遊戲時間淡入淡出（暫停時不動）；光色往 LIGHTING.UNIT_LIGHT.FALLBACK 混 WARM_MIX。點光數固定、不投影；橋不顯示時淡出，換地圖清空，?evlights=0 不建立點光與候選。\n";
        s += "- 單位光池（engine/render3d/lighting/UnitPools）：每個 UNIT／CORPSE 的 unitFrame 經 WorldSpace.fromUnitFrame 取腳底，往上 LIGHTING.UNIT_LIGHT.HEIGHT＋physics.z、往鏡頭 FRONT 放一盞光；光色依陣營、屍體依死亡淡出減弱，衰減同 2D lightFrag。寫在地形著色器（只照地面、不多繪製），上限 R3D_UNIT_POOLS.MAX，?pools=0 不收。多盞相加超過單盞光源正下方的亮度（UNIT_POOL_PEAK）後依最大分量等比壓縮，趨近它的 SUM_HEADROOM 倍（r3dUnitPoolsCapped，只壓單位光池）。強度乘整體光量 R3D_LIGHT_LEVEL（同時乘在場景三盞主光與事件點光上；泛光與特效光池不乘）。\n";
        s += "- 特效光池（engine/render3d/lighting/FxPools，fft-anchor 包 4）：讀事件光的同一份候選（EventLightCandidates，帶零件畫出來的半徑與不透明度），經 WorldSpace.fromGroundPlane／fromUprightPlane 只取地面 xz（直立零件的地面線含 sortBias，和 2D 把畫點往下 HEIGHT_AIR 當腳底同方向，不補正）；離地高度用 LIGHTING.PART_LIGHT.HEIGHT_AIR／HEIGHT_GROUND 名目值，範圍＝半徑 × RANGE_PER_RADIUS，強度＝主色 × 不透明度 × INTENSITY × R3D_FX_POOLS.GAIN。同一 MERGE_PX 格併一格；由強到弱挑格、每盞吸收 ABSORB_PX 內的格（光色相加、往質心收、範圍取大），最多 R3D_FX_POOLS.MAX 盞，還剩的才用第 MAX＋1 盞當軟門檻扣掉。和單位光池同一條衰減式（poolLightGlsl），只照地形、不多繪製；只要記錄端有跑就收（setBridgeVisible(false) 照收），?fxpools=0 不收；候選由事件光收，?evlights=0 也一起關掉光池。\n";
        s += "驗收：npm run r3d:capture-check（記到的＝舊管線這一幀真的畫的）、npm run r3d:drape-check（鋪設的平面、高度、裁切、位置）、tests/BridgeFrame.test.ts、tests/BridgeDrape.test.ts、tests/Render3DBridge.test.ts。\n";
        return s;
    }

    static downloadSpec() {
        const text = RenderSpec.generateSpec();
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'Tactical_OS_v2.0_Render_Pipeline_Spec.md';
        anchor.click();
        URL.revokeObjectURL(url);
    }
}
