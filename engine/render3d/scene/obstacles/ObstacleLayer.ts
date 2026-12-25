// ╔══════════════════════════════════════════════════════════╗
// ║  ObstacleLayer — 障礙物的真模型（受光、投影）              ║
// ║  職責：每幀照排好的 OBSTACLE op 擺模型；每個模型檔         ║
// ║        一個 InstancedMesh（一次繪製）。造形與朝向依結構角色║
// ║        挑（obstacleRole）。                                ║
// ║  上游：RenderPipeline.worldOps（GridRenderStrategy 提交的  ║
// ║        OBSTACLE op：op.ty＝頂面的繪製 Y，已含地形高度、轉場║
// ║        位移與漂浮；op.ttype＝障礙物種類）；造形表           ║
// ║        R3D_OBSTACLE.MODELS；路格與高度讀 MapSystem。        ║
// ║  [ARCH] 座標協議 RenderSpec §15「障礙物模型」：位置只經    ║
// ║  WorldSpace.fromTileOp(q, r, mapConfig, op.ty, 0)，模型底  ║
// ║  落在所屬格的頂面中心；不查地形高度、不呼叫漂浮函式。      ║
// ║  [ARCH] 預設開；?obst3d=0 關（回精靈）。某一種的模型全部   ║
// ║  載好以前 handles() 回 false，畫家橋照舊畫精靈；載好之後   ║
// ║  橋略過那一種（BridgeCapture.setObstacleSkip），不會畫兩次。║
// ║  載入失敗就一直走精靈，並留一行警告。                      ║
// ║  [ARCH] 角色與造形的快取只在地圖版本、障礙物數或路格數變了 ║
// ║  才重算，不在每幀配置。                                    ║
// ║  [ARCH] 接地：模型往下沉 SINK × 高度、                     ║
// ║  繞格心歪 TILT_MIN～MAX_RAD（每格雜湊固定）；              ║
// ║  地塊不變色、不墊碎石墩（ADR 0063 取代 0045 的岩地格）。   ║
// ║  [ARCH] 連接件（造形表 link）：相鄰兩格同類、高低差在      ║
// ║  LINK.MAX_TIERS 內，沿連線補一件，讀成一整片；不擋路。     ║
// ║  [ARCH] 葉片：頂點 _LEAF＝圖集座標與積雪，片段照圖集挖空， ║
// ║  影子也挖空（customDepthMaterial）；圖集 leaves.webp 共用。║
// ║  模型底部頂點色壓暗（R3D_OBSTACLE.FOOT_SHADE／FOOT_FADE）。║
// ║  [ARCH] 載入與暖機（ADR 0041）：開關開著時 preload() 在開門║
// ║  前把造形表的模型全部要來（Render3D.preload 等它，逾時照開）；║
// ║  createWarmupMesh 給 ShaderWarmup 編這個材質的實例著色器與 ║
// ║  陰影；幾何的位元組記進 LoadLedger（OBSTACLE_LEDGER_OWNER，║
// ║  常駐、不淘汰）。                                          ║
// ║  被模型擋住的單位：模型寫深度，單位剪影（UnitXray）的反向  ║
// ║  深度測試直接生效；頭肩範圍內擋在前面的模型片段丟掉        ║
// ║  （局部淡出，RevealZones，和精靈版同式；syncReveal 每幀    ║
// ║  收 Render3D 的範圍）。投影不跟著挖（上層主席 12-09：     ║
// ║  挖洞會改到單位框外的地面，違反 r3d:xray-check）。          ║
// ║  [ARCH] 發光：模型檔的 _GLOW（每頂點 0～1；黑曜柱的熔岩裂 ║
// ║  縫與底帶、虛空石碑的紋路與符文環、冰晶整體微亮）在共用材  ║
// ║  質裡加進自發光（× 底色 × R3D_OBSTACLE.GLOW_STRENGTH），   ║
// ║  沒有 _GLOW 的檔全 0；仍是一支著色器。發光的面不壓暗。     ║
// ║  [ARCH] 受光兩態（每頂點 baked 屬性）：照常、明暗已烘在頂  ║
// ║  點色（造形標 baked：                                      ║
// ║  TreeGen 樹，直射光＝底色×主光色×BAKED_LIGHT，不看法線）；║
// ║  開局地形的 baked 佈景模型在 preload 一起要來；換地形時由 ║
// ║  SetDress 經 isSettled 在換圖那一幀要，載完才一起長出。   ║
// ║  baked 的直射光乘主光的陰影項（吃投影，影子裡留            ║
// ║  BAKED_SHADOW），也會投影。                                ║
// ║  脈動照舊精靈 OBSTACLE_SPRITE.ANIM（glow 類的週期與振幅， ║
// ║  每頂點屬性 glowPulse），時鐘 setTime（戰鬥時間）。        ║
// ║  [ARCH] 平面著色的法線來自幾何（normalise 逐面算好），不用 ║
// ║  flatShading 的螢幕導數；載入時丟掉沒有面積的三角形。兩者 ║
// ║  都會算出 NaN，一個壞像素經泛光擴成整塊純黑（沙漠閃黑，    ║
// ║  2026-12-19；檢查：npm run r3d:nan-check）。               ║
// ║  [ARCH] 額外的 instance（setExtras；S4 島緣佈景 SetDress   ║
// ║  給的）：位置、朝向、大小已是場景座標，照樣擺進同一批     ║
// ║  InstancedMesh，不讀 op、不沉不歪。                        ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, MathUtils, Matrix4, MeshDepthMaterial, MeshLambertMaterial, Quaternion, RGBADepthPacking, SRGBColorSpace, TextureLoader, Vector3, type Mesh, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../../../renderers/assetUrl';
import type { LoadLedger } from '../../loading/LoadLedger';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOCK_HEIGHT, HEX_SIZE, OBSTACLE_SPRITE } from '../../../../constants';
import { R3D_BRIDGE, R3D_LUMA_709, R3D_OBSTACLE, R3D_SETDRESS, R3D_UNIT, type R3dObstacleShape, type R3dObstacleSpec } from '../../../../constants/render3d';
import { floatXorHash2 } from '../../../math/hash';
import { RenderOpType, type RenderOpsView } from '../../../renderers/RenderList';
import type { MapSystem } from '../../../systems/map';
import type { TerrainAmbienceBiome } from '../../../../types';
import { HexMath } from '../../../math/HexMath';
import { HexUtils, type MapConfig } from '../../../utils';
import { WorldSpace } from '../../WorldSpace';
import { REVEAL_FRONT_MARGIN, REVEAL_MIN_OPACITY, RevealZones } from '../units/RevealZones';
import { obstacleRole, pickObstacle, type ObstaclePick, type ObstacleSurroundings } from './obstacleRole';
import { pullTowardLuma } from '../vertexColor';
import { uploadIfChanged } from '../instanceUpload';

type ObstacleMap = Pick<MapSystem, 'generation' | 'obstacles' | 'roads' | 'hasObstacle' | 'heightMap'>;

/** 一個模型檔：幾何已正規化成底在原點、高度 1；halfWidth＝水平半寬 ÷ 高度 */
interface Model {
    mesh: InstancedMesh;
    halfWidth: number;
    count: number;
    /** 帶葉子（會搖，影子跟著動） */
    leafy: boolean;
}

/** 一種障礙物用到的所有模型檔（各角色的造形＋連接件） */
/** 模型快取的鍵：同一個檔，保留材質色的版本和單色版本是兩份幾何 */
const modelKey = (shape: R3dObstacleShape): string => (shape.paint ? `${shape.file}|paint|${shape.chroma ?? 1}` : shape.file) + (shape.baked ? '|baked' : '');
const specShapes = (spec: R3dObstacleSpec): R3dObstacleShape[] => [...(spec.link ? [spec.link] : []), ...Object.values(spec.roles).flat()];

/** 每頂點的發光量（0～1）：幾何上的屬性名，以及模型檔裡的來源屬性（glTF 的 _GLOW，GLTFLoader 轉成小寫） */
const GLOW_ATTRIBUTE = 'glow';
const GLOW_SOURCE_ATTRIBUTE = '_glow';
/** 每頂點的葉片圖集座標與積雪（不是葉子是 −1）：來源屬性 _LEAF（tools/assets/scenery/bake_trees.mjs），圖集 R3D_OBSTACLE.LEAVES */
const LEAF_ATTRIBUTE = 'leaf';
const LEAF_SOURCE_ATTRIBUTE = '_leaf';
const LEAF_SIZE = 3;
/** 每頂點：1＝明暗已烘好（R3D_OBSTACLE.BAKED_LIGHT）、0＝照常受光 */
const BAKED_ATTRIBUTE = 'baked';
/** 每頂點的發光脈動（角頻率 rad/s、振幅）：沒有脈動的檔是 (0, 0) */
const PULSE_ATTRIBUTE = 'glowPulse';

/**
 * 發光脈動照舊精靈的正本（OBSTACLE_SPRITE.ANIM 的 glow 類：週期、振幅），依造形表把模型檔對到障礙物種類。
 * 發光量在 [1 − 振幅, 1] 之間起伏。
 */
const PULSE_BY_FILE: ReadonlyMap<string, { omega: number; amp: number }> = (() => {
    const out = new Map<string, { omega: number; amp: number }>();
    for (const [type, spec] of Object.entries(R3D_OBSTACLE.MODELS)) {
        const anim = OBSTACLE_SPRITE.ANIM[type];
        if (anim?.kind !== 'glow') continue;
        for (const shape of specShapes(spec)) out.set(shape.file, { omega: (Math.PI * 2) / anim.period, amp: anim.amp });
    }
    return out;
})();

/**
 * 不屬於任何一格的額外 instance（場景座標）：height＝立起來的高度；half＝水平半寬［模型 x, 模型 z］，null＝照模型原比例。
 */
export interface ObstacleExtra {
    shape: R3dObstacleShape;
    position: Vector3;
    rotation: Quaternion;
    height: number;
    half: readonly [number, number] | null;
}

const X_AXIS = new Vector3(1, 0, 0);
/** 六個方向裡互不相反的三個 */
const LINK_DIRECTIONS = HexMath.directions.slice(0, 3);
/** InstancedMesh 一次配幾個；不夠就加倍重配 */
const INITIAL_CAPACITY = 32;
const UP = new Vector3(0, 1, 0);
/** 三角形的高 ÷ 最長邊低於它＝32 位元浮點分不出面積（模型檔裡幾乎共線的三點） */
const SLIVER_ASPECT = 1e-6;

/** 丟掉沒有面積的三角形：看不到，但法線算不出來（非索引幾何；回傳的也是非索引） */
function withoutSlivers(geometry: BufferGeometry): BufferGeometry {
    const pos = geometry.getAttribute('position');
    const a = new Vector3(), ab = new Vector3(), ac = new Vector3();
    const kept: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        ab.fromBufferAttribute(pos, i + 1).sub(a);
        ac.fromBufferAttribute(pos, i + 2).sub(a);
        const longestSq = Math.max(ab.lengthSq(), ac.lengthSq(), ab.distanceToSquared(ac));
        if (ab.cross(ac).length() > longestSq * SLIVER_ASPECT) kept.push(i, i + 1, i + 2);
    }
    return kept.length === pos.count ? geometry : geometry.setIndex(kept).toNonIndexed();
}

/** tipGlow＝發光只留尖端（R3D_OBSTACLE.GLOW_TIP） */
function normalise(parts: BufferGeometry[], tipGlow: boolean): { geometry: BufferGeometry; halfWidth: number } | null {
    const joined = mergeGeometries(parts, false);
    if (!joined) return null;
    const merged = withoutSlivers(joined);
    merged.computeBoundingBox();
    const box = merged.boundingBox;
    if (!box) return null;
    const height = box.max.y - box.min.y;
    if (!(height > 0)) return null;
    // 先算再正規化：translate／scale 會就地重算同一個 boundingBox
    const halfWidth = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 / height;
    merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    merged.scale(1 / height, 1 / height, 1 / height);
    // 非索引幾何：每個三角形的三個頂點都是同一個面法線，材質照它畫就是平面著色
    merged.computeVertexNormals();
    // 貼地的暗部：底部頂點壓暗、往上漸回原色（乘在每塊的底色上，再和 instance 顏色相乘）
    const pos = merged.getAttribute('position');
    const color = merged.getAttribute('color');
    const glow = merged.getAttribute(GLOW_ATTRIBUTE);
    for (let i = 0; i < pos.count; i++) {
        if (tipGlow) glow.setX(i, glow.getX(i) * MathUtils.smoothstep(pos.getY(i), R3D_OBSTACLE.GLOW_TIP.FROM, 1));
        const up = Math.min(1, pos.getY(i) / R3D_OBSTACLE.FOOT_FADE);
        // 發光的面不壓暗（熔岩底帶就在最底下）
        const shade = Math.max(glow.getX(i), R3D_OBSTACLE.FOOT_SHADE + (1 - R3D_OBSTACLE.FOOT_SHADE) * up);
        color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
    }
    return { geometry: merged, halfWidth };
}

/** 常數寫進著色器原始碼時留幾位小數 */
const GLSL_DECIMALS = 6;

/** 局部淡出的 uniform：範圍與地面線直接用 RevealZones 的陣列（syncReveal 每幀換成 Render3D 那一份的參照與個數） */
interface RevealUniforms {
    revealCount: { value: number };
    revealZones: { value: RevealZones['ellipses'] };
    revealGroundZ: { value: number[] };
}

const f = (n: number): string => n.toFixed(GLSL_DECIMALS);

/**
 * 局部淡出的那一段（主材質與投影用的深度材質共用：模型被挖掉的地方，影子也一起挖掉）。
 * vertexExtra 插在 begin_vertex 之後（主材質放發光與 baked 的 varying）。
 */
function patchReveal(shader: WebGLProgramParametersWithUniforms, reveal: RevealUniforms, vertexExtra: string): void {
    const drawn = WorldSpace.drawnFromScene();
    Object.assign(shader.uniforms, reveal);
    shader.vertexShader = `varying vec2 vRevealWorld;
varying float vRevealGroundZ;
${shader.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>
${vertexExtra}
#ifdef USE_INSTANCING
vec4 revealAt = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
vRevealGroundZ = (modelMatrix * instanceMatrix[3]).z;
#else
vec4 revealAt = modelMatrix * vec4(transformed, 1.0);
vRevealGroundZ = modelMatrix[3].z;
#endif
vRevealWorld = vec2(revealAt.x * ${f(drawn.perUnit)}, revealAt.z * ${f(drawn.yPerZ)} - revealAt.y * ${f(drawn.yPerY)});`);
    shader.fragmentShader = `varying vec2 vRevealWorld;
varying float vRevealGroundZ;
uniform int revealCount;
uniform vec4 revealZones[${R3D_UNIT.REVEAL_MAX_ZONES}];
uniform float revealGroundZ[${R3D_UNIT.REVEAL_MAX_ZONES}];
${shader.fragmentShader}`
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float revealFade = 1.0;
for (int i = 0; i < ${R3D_UNIT.REVEAL_MAX_ZONES}; i++) {
    if (i >= revealCount) break;
    vec4 zone = revealZones[i];
    float inside = 1.0 - smoothstep(${f(R3D_UNIT.REVEAL_CORE_RATIO)}, 1.0, length((vRevealWorld - zone.xy) / zone.zw));
    float inFront = step(revealGroundZ[i] + ${f(REVEAL_FRONT_MARGIN)}, vRevealGroundZ);
    revealFade = min(revealFade, mix(1.0, ${f(REVEAL_MIN_OPACITY)}, inside * inFront));
}
if (revealFade < ${f(R3D_BRIDGE.OBSTACLE_ALPHA_CUT)}) discard;`);
}

/**
 * 障礙物共用的材質：平面著色（法線見 normalise）、頂點色。
 * 發光：發光量 × 脈動 × 底色（含 instance 顏色）× GLOW_STRENGTH 加進自發光，不吃光照。脈動照 PULSE_BY_FILE，
 * 時間是 uObstacleTime（畫面時間），相位由 instance 位置雜湊。
 * 局部淡出（RenderSpec §15，和精靈版 bridgeShader 同一條式子、同一組常數）：片段的 2D 世界座標在某隻單位的頭肩橢圓內，
 * 而且這個障礙物的地面線（instance 原點的場景 Z）比單位的地面線靠鏡頭 REVEAL_FRONT_MARGIN 以上，淡出係數低於
 * OBSTACLE_ALPHA_CUT 的片段整個丟掉（模型不透明，不做半透明那一圈）；投影照完整模型（不挖洞，否則會改到單位框外的地面）。
 */
/** 葉片：頂點隨風輕晃，片段照圖集挖空。主材質與投影用的深度材質共用 */
const LEAF_VERTEX_HEAD = `attribute vec3 ${LEAF_ATTRIBUTE};
varying vec3 vLeaf;
uniform float uObstacleTime;
`;
const LEAF_VERTEX = `vLeaf = ${LEAF_ATTRIBUTE};
#ifdef USE_INSTANCING
if (vLeaf.x >= 0.0) {
    float leafPhase = uObstacleTime * ${f(R3D_OBSTACLE.LEAVES.SWAY_RATE)} + dot(instanceMatrix[3].xz + position.xz * 3.0, vec2(1.7, 2.3));
    transformed.xz += vec2(sin(leafPhase), cos(leafPhase * 0.83)) * ${f(R3D_OBSTACLE.LEAVES.SWAY)} * position.y;
}
#endif`;
const LEAF_FRAGMENT_HEAD = `varying vec3 vLeaf;
uniform sampler2D uLeaves;
`;
const LEAF_CUT = `vec4 leafTexel = vec4(1.0);
if (vLeaf.x >= 0.0) {
    leafTexel = texture2D(uLeaves, vLeaf.xy);
    if (leafTexel.a < ${f(R3D_OBSTACLE.LEAVES.CUT)}) discard;
}`;

/** 投影用的深度材質：葉片照圖集挖空，樹影才是一片片光斑 */
function leafDepthMaterial(time: { value: number }, leaves: { value: Texture | null }): MeshDepthMaterial {
    const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uObstacleTime = time;
        shader.uniforms.uLeaves = leaves;
        shader.vertexShader = LEAF_VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${LEAF_VERTEX}`);
        shader.fragmentShader = LEAF_FRAGMENT_HEAD + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${LEAF_CUT}`);
    };
    return material;
}

function obstacleMaterial(reveal: RevealUniforms, time: { value: number }, leaves: { value: Texture | null }): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uObstacleTime = time;
        shader.uniforms.uLeaves = leaves;
        shader.vertexShader = `${LEAF_VERTEX_HEAD}attribute float ${GLOW_ATTRIBUTE};
attribute float ${BAKED_ATTRIBUTE};
attribute vec2 ${PULSE_ATTRIBUTE};
varying float vObstacleGlow;
varying float vObstacleBaked;
${shader.vertexShader}`;
        shader.fragmentShader = `${LEAF_FRAGMENT_HEAD}varying float vObstacleGlow;
varying float vObstacleBaked;
${shader.fragmentShader}`;
        patchReveal(shader, reveal, `#ifdef USE_INSTANCING
vec2 pulseAt = (modelMatrix * instanceMatrix[3]).xz;
#else
vec2 pulseAt = modelMatrix[3].xz;
#endif
float pulsePhase = fract(sin(dot(pulseAt, vec2(12.9898, 78.233))) * 43758.5453) * ${f(Math.PI * 2)};
vObstacleGlow = ${GLOW_ATTRIBUTE} * (1.0 - ${PULSE_ATTRIBUTE}.y * (0.5 - 0.5 * sin(uObstacleTime * ${PULSE_ATTRIBUTE}.x + pulsePhase)));
vObstacleBaked = ${BAKED_ATTRIBUTE};
${LEAF_VERTEX}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
${LEAF_CUT}
diffuseColor.rgb *= mix(leafTexel.rgb, vec3(1.0), max(vLeaf.z, 0.0));`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vObstacleGlow * ${f(R3D_OBSTACLE.GLOW_STRENGTH)};`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (vObstacleBaked > 0.5) {
    vec3 bakedKey = directionalLights[0].color;
    bakedKey = mix(vec3(dot(bakedKey, vec3(${R3D_LUMA_709.map(f).join(', ')}))), bakedKey, ${f(R3D_OBSTACLE.BAKED_HUE)});
    // 投影：和 lights_fragment_begin 對第 0 盞同一條（投影的平行光排在最前面，所以第 0 盞就是主光）
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    bakedKey *= receiveShadow ? mix(${f(R3D_OBSTACLE.BAKED_SHADOW)}, 1.0, getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0])) : 1.0;
    #endif
    reflectedLight.directDiffuse = BRDF_Lambert(diffuseColor.rgb) * bakedKey * ${f(R3D_OBSTACLE.BAKED_LIGHT)};
}
#endif`);
    };
    return material;
}

/** 帳本上的擁有者名：障礙物模型的幾何（常駐，不登記淘汰） */
const OBSTACLE_LEDGER_OWNER = 'obstacleModels';

/** 一份幾何佔多少位元組（各頂點屬性的陣列長度相加） */
function geometryBytes(geometry: BufferGeometry): number {
    let bytes = 0;
    for (const name of Object.keys(geometry.attributes)) bytes += (geometry.attributes[name].array as Float32Array).byteLength;
    return bytes;
}

export class ObstacleLayer {
    public readonly group = new Group();
    private readonly enabled: boolean;
    /** 還沒有人給範圍以前用的空範圍（個數 0） */
    private readonly revealUniforms: RevealUniforms = (() => {
        const none = new RevealZones();
        return { revealCount: { value: 0 }, revealZones: { value: none.ellipses }, revealGroundZ: { value: none.groundZ } };
    })();
    /** 發光脈動的時間（畫面時間，秒；setTime 每幀寫） */
    private readonly time = { value: 0 };
    private readonly leaves: { value: Texture | null } = { value: null };
    private readonly material = obstacleMaterial(this.revealUniforms, this.time, this.leaves);
    private readonly depthMaterial = leafDepthMaterial(this.time, this.leaves);
    private leavesPromise: Promise<void> | null = null;
    private readonly models = new Map<string, Model>();
    /** 檔名 → 載入結束（成功或失敗都 resolve；閘門只等結束） */
    private readonly requested = new Map<string, Promise<void>>();
    private ledgerBytes = 0;
    private readonly failed = new Set<string>();
    /** 載入結束（成功或失敗）的模型鍵（modelKey） */
    private readonly settled = new Set<string>();
    /** 問過（已開始載）的障礙物種類、模型全部載好的種類 */
    private readonly askedTypes = new Set<string>();
    private readonly readyTypes = new Set<string>();
    private readonly loader = new GLTFLoader();

    /** 格（HexUtils.hash）→ 這一格用哪個造形、轉幾步；地圖變了才重算 */
    private readonly picks = new Map<number, { shape: R3dObstacleShape; turn: number; settle: number }>();
    private pickMap: ObstacleMap | null = null;
    private pickGeneration = -1;
    private pickObstacles = -1;
    private pickRoads = -1;
    private pickReady = -1;

    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3();
    private readonly tint = new Color();
    private readonly leanAxis = new Vector3();
    private readonly leanTurn = new Quaternion();
    private readonly pickScratch: ObstaclePick = { shape: 0, turn: 0 };
    private extras: readonly ObstacleExtra[] = [];
    /** 這一幀站著的障礙物（連接件用） */
    private readonly standing = new Map<number, { q: number; r: number; type: string; at: Vector3 }>();
    private readonly linkSpan = new Vector3();

    constructor(search = '', private readonly ledger: LoadLedger | null = null) {
        this.enabled = new URLSearchParams(search).get(R3D_OBSTACLE.QUERY_KEY) !== '0';
    }

    /** 這一種障礙物現在是不是由模型畫（是＝畫家橋要略過它的精靈） */
    public readonly handles = (type: string): boolean => {
        if (!this.enabled) return false;
        if (this.readyTypes.has(type)) return true;
        if (!this.askedTypes.has(type)) {
            this.askedTypes.add(type);
            const spec = R3D_OBSTACLE.MODELS[type];
            if (spec) for (const shape of specShapes(spec)) this.request(shape);
        }
        return false;
    };

    /** 這個造形的模型載完了沒（成功或失敗都算）；沒要過的順手要來。關著時一律 true（不會有模型） */
    public readonly isSettled = (shape: R3dObstacleShape): boolean => {
        if (!this.enabled) return true;
        this.request(shape);
        return this.settled.has(modelKey(shape));
    };

    /** 這一幀之後要多畫的額外 instance（島緣佈景）；模型還沒載的會先要來，載好才畫 */
    public setExtras(extras: readonly ObstacleExtra[]): void {
        this.extras = extras;
    }

    /** 開門前要等的載入：開關開著時把造形表每一種的模型都要來，加上這個地形島緣佈景裡 baked 的大模型；關著回空陣列 */
    public preload(biome?: TerrainAmbienceBiome): Promise<void>[] {
        if (!this.enabled) return [];
        for (const type of Object.keys(R3D_OBSTACLE.MODELS)) this.handles(type);
        // baked 的地標與小浮島的樹（TreeGen）只要開局這個地形的；換地形時 SetDress 在換圖那一幀要、載完才長出
        const landmark = biome ? R3D_SETDRESS.LANDMARKS[biome] : undefined;
        for (const p of [...(landmark?.pieces ?? []), ...(landmark?.islets ?? []).flat()]) if (p.baked) this.request({ file: p.file, heightPx: p.h, color: p.color, paint: p.paint, baked: true });
        return [...this.requested.values(), this.loadLeaves()];
    }

    /** 葉片圖集（開門前載好、由 Render3D 在載入窗上傳；context 復原時重傳） */
    public leafTexture(): Texture | null {
        return this.leaves.value;
    }

    private loadLeaves(): Promise<void> {
        return this.leavesPromise ??= new TextureLoader().loadAsync(assetUrl(R3D_OBSTACLE.DIR + R3D_OBSTACLE.LEAVES.FILE)).then((texture) => {
            texture.colorSpace = SRGBColorSpace;
            texture.flipY = false;
            texture.anisotropy = R3D_OBSTACLE.LEAVES.ANISOTROPY;
            this.leaves.value = texture;
        }, () => { console.warn('[ObstacleLayer] leaf atlas failed to load; leaf cards draw as solid quads'); });
    }

    /** 暖機用的一個實例（和戰鬥中同一個材質、同樣帶實例顏色與陰影）；沒開或還沒有模型回 null。用完由呼叫端 dispose（幾何是共用的，不會被釋放） */
    public createWarmupMesh(): InstancedMesh | null {
        const first = this.models.values().next();
        if (!this.enabled || first.done) return null;
        const mesh = new InstancedMesh(first.value.mesh.geometry, this.material, 1);
        mesh.setColorAt(0, this.tint.setScalar(1));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        return mesh;
    }

    /** 模型載好一個就重看哪些種類齊了 */
    private refreshReady(): void {
        for (const type of this.askedTypes) {
            const spec = R3D_OBSTACLE.MODELS[type];
            if (!spec || this.readyTypes.has(type)) continue;
            let ready = true;
            for (const shape of specShapes(spec)) if (!this.models.has(modelKey(shape))) ready = false;
            if (ready) this.readyTypes.add(type);
        }
    }

    public info(): { enabled: boolean; models: number; failed: number; drawn: number } {
        let drawn = 0;
        for (const m of this.models.values()) drawn += m.count;
        return { enabled: this.enabled, models: this.models.size, failed: this.failed.size, drawn };
    }

    private request(shape: R3dObstacleShape): void {
        const key = modelKey(shape);
        const file = shape.file;
        if (this.requested.has(key)) return;
        this.requested.set(key, new Promise<void>((resolve) => {
            this.loader.load(
                assetUrl(R3D_OBSTACLE.DIR + file),
                (gltf) => {
                    this.accept(key, file, gltf, shape.paint === true, shape.chroma ?? 1, shape.baked === true, PULSE_BY_FILE.get(file));
                    this.settled.add(key);
                    resolve();
                },
                undefined,
                (err) => {
                    this.fail(file, String(err));
                    this.settled.add(key);
                    resolve();
                },
            );
        }));
    }

    private accept(file: string, source: string, gltf: GLTF, paint: boolean, chroma: number, baked: boolean, pulse: { omega: number; amp: number } | undefined): void {
        gltf.scene.updateMatrixWorld(true);
        const parts: BufferGeometry[] = [];
        let leafy = false;
        gltf.scene.traverse((o) => {
            const mesh = o as Mesh;
            if (!mesh.isMesh) return;
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
            const own = paint ? g.getAttribute('color') : undefined;
            const ownGlow = g.getAttribute(GLOW_SOURCE_ATTRIBUTE);
            const ownLeaf = g.getAttribute(LEAF_SOURCE_ATTRIBUTE);
            leafy ||= ownLeaf !== undefined;
            for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
            g.applyMatrix4(mesh.matrixWorld);
            // 每個頂點先帶上這一塊的顏色：保留原色就取檔案的頂點色 × 材質色，否則白（之後只吃 instance 顏色）
            const paintColor = paint ? (mesh.material as MeshLambertMaterial).color : null;
            const base = new Float32Array(g.getAttribute('position').count * 3);
            for (let i = 0; i < base.length; i += 3) {
                const v = i / 3;
                base[i] = (paintColor?.r ?? 1) * (own?.getX(v) ?? 1);
                base[i + 1] = (paintColor?.g ?? 1) * (own?.getY(v) ?? 1);
                base[i + 2] = (paintColor?.b ?? 1) * (own?.getZ(v) ?? 1);
                pullTowardLuma(base, i, chroma);
            }
            g.setAttribute('color', new BufferAttribute(base, 3));
            // 每個模型都帶發光量（沒有 _GLOW 的檔全 0），所有模型共用同一支著色器
            const glow = new Float32Array(base.length / 3);
            if (ownGlow) for (let v = 0; v < glow.length; v++) glow[v] = ownGlow.getX(v);
            g.setAttribute(GLOW_ATTRIBUTE, new BufferAttribute(glow, 1));
            const leaf = new Float32Array(glow.length * LEAF_SIZE).fill(-1);
            if (ownLeaf) for (let v = 0; v < glow.length; v++) for (let k = 0; k < LEAF_SIZE; k++) leaf[v * LEAF_SIZE + k] = ownLeaf.getComponent(v, k);
            g.setAttribute(LEAF_ATTRIBUTE, new BufferAttribute(leaf, LEAF_SIZE));
            g.setAttribute(BAKED_ATTRIBUTE, new BufferAttribute(new Float32Array(glow.length).fill(baked ? 1 : 0), 1));
            const pulseAttr = new Float32Array(glow.length * 2);
            if (pulse) for (let v = 0; v < glow.length; v++) { pulseAttr[v * 2] = pulse.omega; pulseAttr[v * 2 + 1] = pulse.amp; }
            g.setAttribute(PULSE_ATTRIBUTE, new BufferAttribute(pulseAttr, 2));
            parts.push(g);
        });
        const model = parts.length ? normalise(parts, R3D_OBSTACLE.GLOW_TIP.FILES.includes(source)) : null;
        for (const g of parts) g.dispose();
        if (!model) {
            this.fail(file, 'no geometry');
            return;
        }
        const bytes = geometryBytes(model.geometry);
        this.ledger?.add(OBSTACLE_LEDGER_OWNER, bytes);
        this.ledgerBytes += bytes;
        this.models.set(file, { mesh: this.build(model.geometry, INITIAL_CAPACITY), halfWidth: model.halfWidth, count: 0, leafy });
        this.refreshReady();
    }

    private fail(file: string, why: string): void {
        this.failed.add(file);
        console.warn(`[r3d] obstacle model ${file} failed: ${why}`);
    }

    private build(geometry: BufferGeometry, capacity: number): InstancedMesh {
        const mesh = new InstancedMesh(geometry, this.material, capacity);
        mesh.customDepthMaterial = this.depthMaterial;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.group.add(mesh);
        return mesh;
    }

    private grow(model: Model): void {
        const old = model.mesh;
        const capacity = old.instanceMatrix.count * 2;
        this.group.remove(old);
        model.mesh = this.build(old.geometry, capacity);
        old.dispose();
    }

    private refreshPicks(map: ObstacleMap): void {
        if (this.pickMap === map && this.pickGeneration === map.generation && this.pickObstacles === map.obstacles.size
            && this.pickRoads === map.roads.size && this.pickReady === this.models.size) return;
        this.pickMap = map;
        this.pickGeneration = map.generation;
        this.pickObstacles = map.obstacles.size;
        this.pickRoads = map.roads.size;
        this.pickReady = this.models.size;
        this.picks.clear();
        const around: ObstacleSurroundings = {
            isRoad: (q, r) => map.roads.has(HexUtils.key({ q, r })),
            isObstacle: (q, r) => map.hasObstacle(q, r),
            heightOf: (q, r) => map.heightMap.get(HexUtils.key({ q, r })),
        };
        const ridgeDropPx = R3D_OBSTACLE.RIDGE_DROP_TIERS * BLOCK_HEIGHT;
        for (const [key, type] of map.obstacles) {
            const spec = R3D_OBSTACLE.MODELS[type];
            if (!spec) continue;
            const { q, r } = HexUtils.parseKey(key);
            const shapes = spec.roles[obstacleRole(q, r, around, ridgeDropPx)];
            const pick = pickObstacle(q, r, shapes.length, floatXorHash2(q, r, R3D_OBSTACLE.FLIP_SEED), this.pickScratch);
            this.picks.set(HexUtils.hash(q, r), { shape: shapes[pick.shape], turn: pick.turn, settle: spec.settle ?? 1 });
        }
    }

    /**
     * 這一幀的障礙物模型。
     * @param frame RenderPipeline.worldOps：只讀其中的 OBSTACLE op
     */
    public sync(frame: RenderOpsView, mapConfig: MapConfig, map: ObstacleMap): void {
        if (!this.enabled) return;
        for (const m of this.models.values()) m.count = 0;
        this.standing.clear();
        this.refreshPicks(map);
        const maxHalfWidth = R3D_OBSTACLE.FIT * WorldSpace.groundLength(HEX_SIZE);
        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.OBSTACLE || !this.handles(op.ttype)) continue;
            const pick = this.picks.get(HexUtils.hash(op.tq, op.tr));
            const model = pick ? this.models.get(modelKey(pick.shape)) : undefined;
            if (!pick || !model) continue;
            WorldSpace.fromTileOp(op.tq, op.tr, mapConfig, op.ty, 0, this.position);
            this.standing.set(HexUtils.hash(op.tq, op.tr), { q: op.tq, r: op.tr, type: op.ttype, at: this.position.clone() });
            this.rotation.setFromAxisAngle(UP, pick.turn * R3D_OBSTACLE.TURN_STEP_RAD);
            // 模型：半埋（往下沉 SINK × 高度）並繞格心歪一點，方向與角度每格固定
            const size = Math.min(WorldSpace.heightLength(pick.shape.heightPx), maxHalfWidth * (pick.shape.spread ?? 1) / model.halfWidth);
            const lean = floatXorHash2(op.tq, op.tr, R3D_OBSTACLE.FLIP_SEED + 1) * Math.PI * 2;
            this.leanAxis.set(Math.cos(lean), 0, Math.sin(lean));
            const tilt = (R3D_OBSTACLE.TILT_MIN_RAD + floatXorHash2(op.tq, op.tr, R3D_OBSTACLE.FLIP_SEED + 2) * (R3D_OBSTACLE.TILT_MAX_RAD - R3D_OBSTACLE.TILT_MIN_RAD)) * pick.settle;
            this.rotation.premultiply(this.leanTurn.setFromAxisAngle(this.leanAxis, tilt));
            this.position.y -= size * R3D_OBSTACLE.SINK * pick.settle;
            this.place(model, this.scale.setScalar(size), pick.shape.color);
        }
        this.placeLinks();
        for (const extra of this.extras) {
            const model = this.models.get(modelKey(extra.shape));
            if (!model) {
                this.request(extra.shape);
                continue;
            }
            this.position.copy(extra.position);
            this.rotation.copy(extra.rotation);
            if (extra.half) this.scale.set(extra.half[0] / model.halfWidth, extra.height, extra.half[1] / model.halfWidth);
            else this.scale.setScalar(extra.height);
            this.place(model, this.scale, extra.shape.color);
        }
        for (const m of this.models.values()) {
            m.mesh.count = m.count;
            // 數量 0 的批次 three 照樣設著色器、送參數，還會讓共用的材質來回重算（ADR 0084）
            m.mesh.visible = m.count > 0;
            uploadIfChanged(m.mesh.instanceMatrix, m.count);
            if (m.mesh.instanceColor) uploadIfChanged(m.mesh.instanceColor, m.count);
        }
    }

    /** 這一幀投影的模型（StaticShadows 決定重畫或貼回） */
    public collectCasters(out: InstancedMesh[]): void {
        for (const m of this.models.values()) out.push(m.mesh);
    }

    /** 影子會跟著搖的時鐘：場上有帶葉子的模型才走，否則固定 */
    public get swayClock(): number {
        for (const m of this.models.values()) if (m.leafy && m.count > 0) return this.time.value;
        return 0;
    }

    /** 發光脈動的時鐘（畫面時間，秒；暫停時照跳，和落瀑一樣） */
    public setTime(timeSec: number): void {
        this.time.value = timeSec;
    }

    /** 這一幀的局部淡出範圍（UnitLayer.sync 填完之後呼叫；沒有範圍＝個數 0，模型完整） */
    public syncReveal(zones: RevealZones): void {
        this.revealUniforms.revealCount.value = zones.count;
        this.revealUniforms.revealZones.value = zones.ellipses;
        this.revealUniforms.revealGroundZ.value = zones.groundZ;
    }

    /** 在 this.position／this.rotation 擺一個 instance */
    /** 相鄰的障礙格之間補連接件：沿兩格中心的連線擺，高低差一層以內跟著斜，差太多（崖）不接 */
    private placeLinks(): void {
        for (const here of this.standing.values()) {
            const link = R3D_OBSTACLE.MODELS[here.type]?.link;
            const model = link ? this.models.get(modelKey(link)) : undefined;
            if (!link || !model) continue;
            // 三個方向就把每一對走過一次
            for (const dir of LINK_DIRECTIONS) {
                const there = this.standing.get(HexUtils.hash(here.q + dir.q, here.r + dir.r));
                if (!there || there.type !== here.type || Math.abs(there.at.y - here.at.y) > WorldSpace.heightLength(BLOCK_HEIGHT) * R3D_OBSTACLE.LINK.MAX_TIERS) continue;
                const span = this.linkSpan.subVectors(there.at, here.at);
                const length = span.length();
                this.position.addVectors(here.at, there.at).multiplyScalar(0.5);
                this.rotation.setFromUnitVectors(X_AXIS, span.multiplyScalar(1 / length));
                const wide = length * R3D_OBSTACLE.LINK.OVERLAP / (2 * model.halfWidth);
                this.place(model, this.scale.set(wide, WorldSpace.heightLength(link.heightPx), wide), link.color);
            }
        }
    }

    private place(model: Model, scale: Vector3, color: number): void {
        // 有一軸是 0（落瀑沙條循環的起點）：看不到，而且 three 換算法線會除以 0
        if (scale.x * scale.y * scale.z === 0) return;
        if (model.count >= model.mesh.instanceMatrix.count) this.grow(model);
        model.mesh.setMatrixAt(model.count, this.matrix.compose(this.position, this.rotation, scale));
        model.mesh.setColorAt(model.count, this.tint.setHex(color));
        model.count++;
    }

    public dispose(): void {
        for (const m of this.models.values()) {
            m.mesh.geometry.dispose();
            m.mesh.dispose();
        }
        this.models.clear();
        this.ledger?.remove(OBSTACLE_LEDGER_OWNER, this.ledgerBytes);
        this.ledgerBytes = 0;
        this.material.dispose();
    }
}
