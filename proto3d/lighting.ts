// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/lighting — 環境光、投影主光、補光、點光池               ║
// ║  職責：照開案書 §4.4 的結構擺燈；點光池模擬技能特效的光          ║
// ║        （繞著戰場走、兩個頻率的閃爍）。明暗三檔由 Look 決定。    ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { LIGHT_POOL, SHADOW, type Look } from './config';
import type { Flags } from './flags';

export interface Lighting {
    group: THREE.Group;
    sun: THREE.DirectionalLight;
    update(timeS: number): void;
    dispose(): void;
}

/** 主光方向：左上、偏前（遊戲的光固定從左上來，docs/ART_SPEC.md §1） */
const SUN_DIR = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();
const FILL_DIR = new THREE.Vector3(0.6, 0.35, -0.5).normalize();

export function createLighting(look: Look, flags: Flags): Lighting {
    const group = new THREE.Group();

    const hemi = new THREE.HemisphereLight(look.hemiSky, look.hemiGround, look.hemiIntensity);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(look.sunColor, look.sunIntensity);
    sun.position.copy(SUN_DIR).multiplyScalar(SHADOW.SUN_DISTANCE);
    sun.castShadow = flags.shadows;
    sun.shadow.mapSize.set(SHADOW.MAP_SIZE, SHADOW.MAP_SIZE);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW.FRUSTUM;
    cam.right = cam.top = SHADOW.FRUSTUM;
    cam.near = SHADOW.NEAR;
    cam.far = SHADOW.FAR;
    sun.shadow.bias = SHADOW.BIAS;
    sun.shadow.normalBias = SHADOW.NORMAL_BIAS;
    // 陰影什麼時候更新由主迴圈決定（每幀或隔幀，開案書 §3 D4）
    sun.shadow.autoUpdate = false;
    group.add(sun, sun.target);

    const fill = new THREE.DirectionalLight(look.fillColor, look.fillIntensity);
    fill.position.copy(FILL_DIR).multiplyScalar(SHADOW.SUN_DISTANCE);
    group.add(fill);

    // 點光池：不投影。光球本體是自發光的小球，亮過泛光門檻
    const orbGeo = new THREE.SphereGeometry(LIGHT_POOL.ORB_RADIUS, 10, 8);
    const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.poolColor).multiplyScalar(LIGHT_POOL.ORB_EMISSIVE) });
    const pool: { light: THREE.PointLight; orb: THREE.Mesh; phase: number }[] = [];
    for (let i = 0; i < flags.lights; i++) {
        const light = new THREE.PointLight(look.poolColor, look.poolIntensity, LIGHT_POOL.DISTANCE, LIGHT_POOL.DECAY);
        const orb = new THREE.Mesh(orbGeo, orbMat);
        light.add(orb);
        group.add(light);
        pool.push({ light, orb, phase: (i / Math.max(1, flags.lights)) * Math.PI * 2 });
    }

    return {
        group,
        sun,
        update(timeS: number) {
            for (let i = 0; i < pool.length; i++) {
                const p = pool[i];
                const a = p.phase + timeS * LIGHT_POOL.ORBIT_SPEED * (i % 2 === 0 ? 1 : -0.7);
                const radius = LIGHT_POOL.ORBIT_RADIUS * (0.45 + 0.55 * ((i * 0.618) % 1));
                p.light.position.set(Math.cos(a) * radius, LIGHT_POOL.HEIGHT + 0.9, Math.sin(a) * radius);
                const flicker = LIGHT_POOL.FLICKER_BASE
                    + LIGHT_POOL.FLICKER_A * Math.sin(timeS * LIGHT_POOL.FLICKER_FREQ_A + p.phase)
                    + LIGHT_POOL.FLICKER_B * Math.sin(timeS * LIGHT_POOL.FLICKER_FREQ_B + p.phase * 2);
                p.light.intensity = look.poolIntensity * flicker;
            }
        },
        dispose() {
            orbGeo.dispose();
            orbMat.dispose();
            sun.shadow.map?.dispose();
            group.removeFromParent();
        },
    };
}
