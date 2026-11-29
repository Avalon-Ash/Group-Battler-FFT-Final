// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/units — 載入角色、擺上戰場、播動作                      ║
// ║  職責：每個（陣營、職業）載一次 glb、併成一個骨架網格當原型；    ║
// ║        每隻單位是原型的骨架複本（共用幾何與材質），各自一個      ║
// ║        mixer。套皮膚開著時用陣營皮膚的匯出檔（unitCatalog 的     ║
// ║        SKINS），還沒匯出的退回原始 KayKit 並計數。               ║
// ║  [ARCH] 只用 three 兩個渲染器都支援的內建材質（開案書 §4.3）：   ║
// ║  卡通＝MeshToonMaterial、PBR＝MeshStandardMaterial；最低受光用   ║
// ║  自發光貼圖，描邊用外推的背面外殼。                              ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { FACTION, UNITS } from './config';
import type { Flags, UnitMaterialKind } from './flags';
import type { Terrain } from './terrain';
import { ROLES, ROLE_ORDER, SKINS, type RoleName, type TeamName } from './unitCatalog';
import { buildOutlineGeometry, mergeUnit } from './unitMerge';

export interface UnitAnchor {
    /** 頭頂上方（畫血條用）的世界座標 */
    head: THREE.Vector3;
    blue: boolean;
    hp: number;
}

interface UnitsInfo {
    count: number;
    /** 每隻單位的子網格數（合併後應為 1，加描邊為 2） */
    meshesPerUnit: number;
    trianglesPerUnit: number;
    /** 合併時留下沒併的零件數（0 才是全部併成一個） */
    keptParts: number;
    /** 套了陣營皮膚的隻數，與「套皮膚開著但那個陣營職業還沒匯出、退回原始模型」的隻數 */
    skinned: number;
    rawFallback: number;
}

export interface Units {
    group: THREE.Group;
    anchors: UnitAnchor[];
    info: UnitsInfo;
    /** 推進動作；回傳這一步花的毫秒（骨架動畫的 CPU 成本） */
    update(dt: number): number;
    dispose(): void;
}

interface Prototype {
    root: THREE.Object3D;
    clips: THREE.AnimationClip[];
    meshes: number;
    triangles: number;
    kept: number;
    skinned: boolean;
}

/** 卡通色帶：三階（0.50／0.80／1.00，同 docs/ART_STYLE_BIBLE.md §11.1 的烘焙色帶） */
const TOON_STEPS = [128, 204, 255] as const;

function toonGradient(): THREE.DataTexture {
    const tex = new THREE.DataTexture(new Uint8Array(TOON_STEPS), TOON_STEPS.length, 1, THREE.RedFormat);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
}

/** 來源材質裡要帶到即時材質的性質：底色貼圖、挖空門檻（皮膚的髮飾是挖空的）、雙面 */
interface SourceLook {
    map: THREE.Texture | null;
    alphaTest: number;
    side: THREE.Side;
}

function readSourceLook(root: THREE.Object3D): SourceLook {
    let found: SourceLook = { map: null, alphaTest: 0, side: THREE.FrontSide };
    root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && m.map && !found.map) found = { map: m.map, alphaTest: m.alphaTest, side: m.side };
    });
    return found;
}

function unitMaterial(kind: UnitMaterialKind, src: SourceLook, gradient: THREE.Texture): THREE.Material {
    const common = {
        map: src.map, emissive: 0xffffff, emissiveMap: src.map, emissiveIntensity: UNITS.MIN_LIGHT,
        alphaTest: src.alphaTest, side: src.side,
    };
    return kind === 'toon'
        ? new THREE.MeshToonMaterial({ ...common, gradientMap: gradient })
        : new THREE.MeshStandardMaterial({ ...common, roughness: 0.75, metalness: 0 });
}

const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();

function loadGltf(file: string): Promise<GLTF> {
    let p = gltfCache.get(file);
    if (!p) {
        p = loader.loadAsync(`${import.meta.env.BASE_URL}proto3d/units/${file}`);
        gltfCache.set(file, p);
    }
    return p;
}

const HEX_SIDES = 6;

export async function createUnits(terrain: Terrain, flags: Flags, seed: number): Promise<Units> {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];
    const gradient = toonGradient();
    disposables.push(gradient);
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.BackSide });
    disposables.push(outlineMat);

    const prototypes = new Map<string, Prototype>();

    /** 一個（陣營、職業）的原型：套皮膚開著而且有匯出檔就用它，否則用原始 KayKit 加零件清單 */
    async function prototypeOf(team: TeamName, role: RoleName): Promise<Prototype> {
        const skinFile = flags.skin ? SKINS[team]?.[role] : undefined;
        // 原始模型不分陣營，同一個職業共用一個原型
        const key = skinFile ?? role;
        const cached = prototypes.get(key);
        if (cached) return cached;
        const spec = ROLES[role];
        const gltf = await loadGltf(skinFile ?? spec.file);
        const root = cloneSkinned(gltf.scene);
        // 匯出檔裡只有要顯示的網格；原始檔要照零件清單挑
        const show = skinFile ? null : spec.show;
        const material = unitMaterial(flags.material, readSourceLook(root), gradient);
        disposables.push(material);
        let meshes = 0;
        let triangles = 0;
        let kept = 0;
        if (flags.merge) {
            // 合併的前提是同一個材質：GLTFLoader 會給每個網格同一個材質物件
            const merged = mergeUnit(root, show);
            if (!merged) throw new Error(`mergeUnit failed: ${team} ${role}`);
            merged.mesh.material = material;
            merged.mesh.castShadow = merged.mesh.receiveShadow = true;
            merged.mesh.frustumCulled = false;
            disposables.push(merged.mesh.geometry);
            meshes = 1 + merged.kept;
            triangles = merged.triangles;
            kept = merged.kept;
            if (flags.outline) {
                const shellGeo = buildOutlineGeometry(merged.mesh.geometry, UNITS.OUTLINE_WIDTH);
                disposables.push(shellGeo);
                const shell = new THREE.SkinnedMesh(shellGeo, outlineMat);
                shell.name = 'UnitOutline';
                shell.frustumCulled = false;
                merged.mesh.parent?.add(shell);
                shell.bind(merged.mesh.skeleton, merged.mesh.bindMatrix);
                meshes++;
            }
        } else {
            const wanted = show ? new Set(show) : null;
            const drop: THREE.Object3D[] = [];
            root.traverse((o) => {
                const mesh = o as THREE.Mesh;
                if (!mesh.isMesh) return;
                if (wanted && !wanted.has(o.name)) {
                    drop.push(o);
                    return;
                }
                mesh.material = material;
                mesh.castShadow = mesh.receiveShadow = true;
                mesh.frustumCulled = false;
                meshes++;
                const g = mesh.geometry;
                triangles += (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
            });
            for (const o of drop) o.removeFromParent();
        }
        const clips = spec.clips
            .map((name) => THREE.AnimationClip.findByName(gltf.animations, name))
            .filter((c): c is THREE.AnimationClip => !!c);
        const proto: Prototype = { root, clips, meshes, triangles, kept, skinned: !!skinFile };
        prototypes.set(key, proto);
        return proto;
    }

    // 擺位：從空格裡依決定性順序取；排排站時改成兩排（藍在後、紅在前），每排五個職業
    const half = Math.floor(ROLE_ORDER.length / 2);
    const lineupCell = (row: number, slot: number) =>
        terrain.cells.find((c) => c.r === row && c.q === slot - half - Math.floor(row / 2));
    // 轉一圈：`BLUE:WARRIOR` 這種寫法，同一種單位站一排、每個多轉 90 度
    const [turnTeam, turnRole] = flags.turn.split(':') as [TeamName | undefined, RoleName | undefined];
    const turning = (turnTeam === 'BLUE' || turnTeam === 'RED') && !!turnRole && turnRole in ROLES;
    const cells = turning
        ? Array.from({ length: UNITS.TURN_COUNT }, (_, slot) => lineupCell(0, slot)).filter((c): c is NonNullable<typeof c> => !!c)
        : flags.lineup
        ? UNITS.LINEUP_ROWS.flatMap((row) => ROLE_ORDER.map((_, slot) => lineupCell(row, slot))).filter((c): c is NonNullable<typeof c> => !!c)
        : terrain.freeCells
            .map((cell, i) => ({ cell, key: Math.sin((i + 1) * 12.9898 + seed * 78.233) }))
            .sort((a, b) => a.key - b.key)
            .slice(0, flags.units)
            .map((e) => e.cell);

    const baseGeo = new THREE.RingGeometry(UNITS.BASE_INNER_RADIUS, UNITS.BASE_RADIUS, HEX_SIDES, 1);
    baseGeo.rotateX(-Math.PI / 2);
    baseGeo.rotateY(Math.PI / 6);
    baseGeo.translate(0, UNITS.BASE_HEIGHT, 0);
    const baseMat = new THREE.MeshBasicMaterial();
    const bases = new THREE.InstancedMesh(baseGeo, baseMat, cells.length);
    disposables.push(baseGeo, baseMat, bases);
    group.add(bases);

    const lineupYaw = THREE.MathUtils.degToRad(flags.yaw);
    const mixers: THREE.AnimationMixer[] = [];
    const cyclers: { actions: THREE.AnimationAction[]; current: number; timer: number }[] = [];
    const anchors: UnitAnchor[] = [];
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    let trianglesTotal = 0;
    let meshesTotal = 0;
    let keptTotal = 0;
    let skinnedTotal = 0;

    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const role = turning && turnRole ? turnRole : ROLE_ORDER[i % ROLE_ORDER.length];
        // 陣營與職業錯開循環（5 個職業 × 2 個陣營），每種組合都會出現
        const blue = turning ? turnTeam === 'BLUE' : Math.floor(i / ROLE_ORDER.length) % 2 === 0;
        const proto = await prototypeOf(blue ? 'BLUE' : 'RED', role);
        const unit = cloneSkinned(proto.root);
        unit.position.copy(cell.top);
        unit.position.y += UNITS.BASE_HEIGHT;
        unit.scale.setScalar(UNITS.SCALE);
        unit.rotation.y = turning ? lineupYaw + i * UNITS.TURN_STEP
            : flags.lineup ? lineupYaw
            : ((i * 2.399963) % (Math.PI * 2)) - Math.PI;
        group.add(unit);

        const mixer = new THREE.AnimationMixer(unit);
        const actions = proto.clips.map((clip) => mixer.clipAction(clip));
        // 轉一圈時全部停在待機動作的同一格，四個方向才比得起來
        const start = turning ? 0 : i % Math.max(1, actions.length);
        actions[start]?.play();
        if (turning) {
            mixer.update(0);
        } else {
            mixers.push(mixer);
            cyclers.push({ actions, current: start, timer: (i * 0.37) % UNITS.CLIP_HOLD_S });
            mixer.update((i * 0.53) % 1.5);
        }

        m.makeTranslation(cell.top.x, cell.top.y, cell.top.z);
        bases.setMatrixAt(i, m);
        bases.setColorAt(i, color.set(blue ? FACTION.BLUE : FACTION.RED).multiplyScalar(FACTION.BASE_EMISSIVE));
        anchors.push({
            head: new THREE.Vector3(cell.top.x, cell.top.y + UNITS.HUD_BAR_LIFT, cell.top.z),
            blue,
            hp: 0.35 + ((i * 0.618) % 0.65),
        });
        trianglesTotal += proto.triangles;
        meshesTotal += proto.meshes;
        keptTotal += proto.kept;
        if (proto.skinned) skinnedTotal++;
    }
    bases.instanceMatrix.needsUpdate = true;
    if (bases.instanceColor) bases.instanceColor.needsUpdate = true;

    const n = Math.max(1, cells.length);
    return {
        group,
        anchors,
        info: {
            count: cells.length,
            meshesPerUnit: meshesTotal / n,
            trianglesPerUnit: Math.round(trianglesTotal / n),
            keptParts: keptTotal,
            skinned: skinnedTotal,
            rawFallback: flags.skin ? cells.length - skinnedTotal : 0,
        },
        update(dt: number): number {
            const t0 = performance.now();
            for (let i = 0; i < mixers.length; i++) {
                const c = cyclers[i];
                c.timer += dt;
                if (c.timer >= UNITS.CLIP_HOLD_S && c.actions.length > 1) {
                    c.timer = 0;
                    const next = (c.current + 1) % c.actions.length;
                    c.actions[next].reset().play();
                    c.actions[c.current].crossFadeTo(c.actions[next], UNITS.CROSSFADE_S, false);
                    c.current = next;
                }
                mixers[i].update(dt);
            }
            return performance.now() - t0;
        },
        dispose() {
            for (const mx of mixers) mx.stopAllAction();
            for (const d of disposables) d.dispose();
            group.removeFromParent();
        },
    };
}
