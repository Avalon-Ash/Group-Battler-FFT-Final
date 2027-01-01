/**
 * HeroStage — 選主角畫面的 3D 角色：和戰場同一批模型、材質與動作（HeroActor），畫在自己的小畫布上。
 * 自己一份 WebGL context（戰場那份的畫布在這個畫面後面、而且被模糊），關掉畫面就整個釋放。
 * 光用 R3D_HERO_STAGE.BIOME 那個地形的日光與曝光，不跟著後面的戰場變。
 */
import {
    ACESFilmicToneMapping, Color, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, OrthographicCamera,
    PCFShadowMap, PlaneGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three';
import { R3D_BIOMES, R3D_HERO_STAGE as S, R3D_LIGHT_DIR, R3D_LIGHT_LEVEL, R3D_LOAD, R3D_UNIT } from '../../../constants/render3d';
import type { Skill } from '../../../types';
import { LoadScheduler } from '../loading/LoadScheduler';
import { unitShading } from '../scene/units/UnitMaterial';
import { UnitModelStore } from '../scene/units/UnitModelStore';
import { HeroActor } from './HeroActor';

export interface HeroStage {
    /** 換成這幾隻（型錄檔名，前面的站後面）；全部載好才換，換好回 true，載入失敗或被下一次取代回 false */
    show(files: readonly string[]): Promise<boolean>;
    /** 站前面的演一次這一招的出手動作，演完回待機。後面的不跟著揮：兩人靠得近，武器會穿到對方身上 */
    play(skill: Skill): void;
    /** 舞台被隱藏（例如切去真戰場試演）時暫停繪製，避免手機同時跑兩張 3D 畫布 */
    setPaused(paused: boolean): void;
    dispose(): void;
}

/** @param still 不播動作，停在待機第一格（系統設定減少動態時） */
export function createHeroStage(host: HTMLElement, still: boolean): HeroStage {
    const canvas = document.createElement('canvas');
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: false });
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;
    const look = R3D_BIOMES[S.BIOME];
    renderer.toneMappingExposure = look.exposure;
    host.append(canvas);

    const scene = new Scene();
    const light = (dir: readonly [number, number, number], color: number, intensity: number): DirectionalLight => {
        const l = new DirectionalLight(color, intensity * R3D_LIGHT_LEVEL);
        l.position.set(...dir).normalize().multiplyScalar(S.LIGHT_DISTANCE);
        scene.add(l);
        return l;
    };
    const sun = light(R3D_LIGHT_DIR.SUN, look.sunColor, look.sunIntensity);
    light(R3D_LIGHT_DIR.FILL, look.fillColor, look.fillIntensity);
    scene.add(new HemisphereLight(new Color(look.hemiSky), new Color(look.hemiGround), look.hemiIntensity * R3D_LIGHT_LEVEL));
    const expose = Math.min(1, R3D_UNIT.LIT_TARGET / (sun.intensity * look.exposure));
    sun.castShadow = true;
    sun.shadow.mapSize.set(S.SHADOW_MAP, S.SHADOW_MAP);
    sun.shadow.bias = S.SHADOW_BIAS;
    sun.shadow.normalBias = S.SHADOW_NORMAL_BIAS;
    Object.assign(sun.shadow.camera, { left: -S.WIDTH, right: S.WIDTH, top: S.WIDTH, bottom: -S.WIDTH, near: 0, far: S.LIGHT_DISTANCE * 2 });
    const floor = new Mesh(new PlaneGeometry(S.WIDTH * 2, S.WIDTH * 2), new ShadowMaterial({ opacity: S.SHADOW_OPACITY }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const pitch = MathUtils.degToRad(S.PITCH_DEG);
    const camera = new OrthographicCamera();
    camera.near = 0;
    camera.far = S.LIGHT_DISTANCE * 2;
    const resize = (): void => {
        // 人站好時照外框的大小擺；畫布比外框大（index.css），揮起來的武器伸出外框也不會被切掉
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h || !host.clientHeight) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, S.MAX_PIXEL_RATIO));
        renderer.setSize(w, h, false);
        // 高和寬都要放得下，腳底貼近畫布下緣
        const unit = Math.max(S.HEIGHT / host.clientHeight, S.WIDTH / host.clientWidth);
        camera.left = -unit * w / 2;
        camera.right = unit * w / 2;
        camera.bottom = -S.FOOT_ROOM;
        camera.top = unit * h - S.FOOT_ROOM;
        camera.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(S.LIGHT_DISTANCE);
        camera.lookAt(new Vector3());
        camera.updateProjectionMatrix();
    };

    const store = new UnitModelStore((texture) => renderer.initTexture(texture), new LoadScheduler({ maxFetch: R3D_LOAD.MAX_FETCH, ledger: null }));
    const cast = new Group();
    scene.add(cast);
    let actors: HeroActor[] = [];
    let request = 0;
    let frame = 0;
    let paused = false;

    const draw = (timeMs: number): void => {
        for (const actor of actors) actor.update(still ? 0 : timeMs / 1000);
        // 單位的曝光是戰場共用的一格 uniform：畫這一張時換成自己的，畫完還回去
        const world = unitShading.expose.value;
        unitShading.expose.value = expose;
        renderer.render(scene, camera);
        unitShading.expose.value = world;
    };
    const loop = (timeMs: number): void => {
        if (paused) { frame = 0; return; }
        draw(timeMs);
        frame = requestAnimationFrame(loop);
    };
    const observer = new ResizeObserver(() => { resize(); if (!paused) draw(performance.now()); });
    observer.observe(host);
    resize();
    if (!still) frame = requestAnimationFrame(loop);

    return {
        async show(files) {
            const mine = ++request;
            const prototypes = await Promise.all(store.preload(files)).catch(() => null);
            if (!prototypes || mine !== request) return false;
            for (const actor of actors) actor.dispose();
            cast.clear();
            actors = prototypes.map((prototype, i) => {
                const actor = new HeroActor(prototype, still ? 0 : i * S.IDLE_OFFSET_S);
                const spot = i === prototypes.length - 1 ? S.FRONT : S.BACK;
                actor.body.position.set(spot.x, 0, spot.z);
                actor.body.rotation.y = MathUtils.degToRad(spot.yawDeg);
                cast.add(actor.body);
                return actor;
            });
            if (!paused) draw(performance.now());
            return true;
        },
        play(skill) {
            if (!still && !paused) actors.at(-1)?.play(skill, performance.now() / 1000);
        },
        setPaused(next) {
            if (paused === next) return;
            paused = next;
            if (paused) {
                cancelAnimationFrame(frame);
                frame = 0;
            } else {
                draw(performance.now());
                if (!still && frame === 0) frame = requestAnimationFrame(loop);
            }
        },
        dispose() {
            request++;
            cancelAnimationFrame(frame);
            observer.disconnect();
            store.dispose();
            floor.geometry.dispose();
            floor.material.dispose();
            sun.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}
