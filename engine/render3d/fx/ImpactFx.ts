// ╔══════════════════════════════════════════════════════════╗
// ║  ImpactFx — 命中時場景的反應（只有 3D）                     ║
// ║  職責：讀 ImpactStore，每一下噴出火花、碎石、餘燼與塵浪     ║
// ║        （全部同一次繪製，位置在頂點著色器照時間算），        ║
// ║        並算出這一刻的衝擊波與閃光。                         ║
// ║  上游：ultFeelStore.hits；參數 data/vfx/impact_fx.ts。      ║
// ║  下游：閃光寫進 EventLightCandidates（單位、障礙物、地面    ║
// ║        一起受光）；衝擊波給 Backend 的後製。                ║
// ║  [ARCH] 時間是戰鬥時間：暫停就停，倒退就不畫未來的。        ║
// ║  [ARCH] 粒子有深度測試、落到地面會停：躲在岩柱後面的看不到。║
// ║  [ARCH] 預乘混合：發光的 alpha 是 0（加法），塵與石頭有      ║
// ║        alpha（遮住後面）。不寫 HDR 緩衝的 alpha（特效權重）。║
// ║  [ARCH] 建構時就掛進場景（數量 0），開門前的暖機會編到它。   ║
// ╚══════════════════════════════════════════════════════════╝

import { AddEquation, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, ZeroFactor, type OrthographicCamera, type Scene } from 'three';
import { IMPACT_FX as F } from '../../../data/vfx/impact_fx';
import { R3D_LIVE_ULT } from '../../../constants/render3d';
import { createRandomStream } from '../../math/rng';
import { ultFeelStore } from '../../presentation/vfx/UltFeelStore';
import type { Impact } from '../../presentation/vfx/ImpactStore';
import type { EventLightCandidates } from '../../renderers/bridge/EventLightCandidates';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import { WorldSpace } from '../WorldSpace';

const KIND = { SPARK: 0, ROCK: 1, EMBER: 2, DUST: 3, CHARGE: 4 } as const;
type Kind = typeof KIND[keyof typeof KIND];
/** 一顆粒子的浮點數：起點 3、離地 1｜速度 3、阻力 1｜出生、壽命、大小、種類｜顏色 3、種子 1 */
const STRIDE = 16;

const VERTEX = /* glsl */ `
attribute vec4 aFrom;   // xyz 起點、w 地面高度
attribute vec4 aVel;    // xyz 初速、w 阻力
attribute vec4 aTime;   // 出生、壽命、大小、種類
attribute vec4 aTint;   // rgb、種子
uniform float uTime;
uniform vec4 uGravity;  // 依種類
uniform float uStretch;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vLife;     // 進度、種類、年齡
void main() {
    float age = uTime - aTime.x;
    float u = age / aTime.y;
    vUv = uv * 2.0 - 1.0;
    vTint = aTint;
    vLife = vec3(u, aTime.w, age);
    if (age < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    int kind = int(aTime.w + 0.5);
    float g = kind == 0 ? uGravity.x : kind == 1 ? uGravity.y : kind == 2 ? uGravity.z : uGravity.w;
    float drag = aVel.w;
    float slow = exp(-drag * age);
    vec3 pos = aFrom.xyz + aVel.xyz * (1.0 - slow) / drag;
    pos.y -= 0.5 * g * age * age;
    vec3 vel = aVel.xyz * slow;
    vel.y -= g * age;
    if (kind == 2) pos.xz += sin(age * vec2(5.1, 4.3) + aTint.w * 40.0) * 0.12 * age;
    // 落地就停在地上（碎石留著、火花貼地熄掉）
    float size = aTime.z;
    if (kind < 3 && pos.y < aFrom.w) { pos.y = aFrom.w + size * 0.3; vel *= 0.0; }
    if (kind == 4) {
        // 聚氣：aVel 是目標點；先慢後快，邊收邊轉
        float k = u * u;
        vec3 off = aFrom.xyz - aVel.xyz;
        float turn = k * aVel.w;
        off.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * off.xz * (1.0 - k);
        off.y *= 1.0 - k;
        pos = aVel.xyz + off;
        vel = -off * (2.0 * u + 0.2) * 3.0;
    }
    vec4 view = viewMatrix * vec4(pos, 1.0);
    vec2 corner = position.xy;
    if (kind == 0 || kind == 4) {
        vec2 dir = (viewMatrix * vec4(vel, 0.0)).xy;
        float speed = length(dir);
        dir = speed > 0.001 ? dir / speed : vec2(1.0, 0.0);
        float thin = size * (kind == 4 ? smoothstep(0.0, 0.3, u) : 1.0 - u * 0.7);
        corner = dir * corner.x * (thin + speed * uStretch) + vec2(-dir.y, dir.x) * corner.y * thin;
    } else if (kind == 3) {
        corner *= size * (0.55 + ${F.DUST.GROW.toExponential()} * (1.0 - pow(1.0 - u, 2.5)));
    } else {
        float a = aTint.w * 6.2831 + (kind == 1 ? age * (aTint.w - 0.5) * 24.0 * slow : 0.0);
        corner = mat2(cos(a), sin(a), -sin(a), cos(a)) * corner * size;
        if (kind == 1) corner *= 1.0 - smoothstep(0.75, 1.0, u);
    }
    view.xy += corner;
    gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uDust;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vLife;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
    float u = vLife.x;
    int kind = int(vLife.y + 0.5);
    if (kind == 0) {
        // 前端亮、尾巴收細；冷下來從白熱變回本色
        float body = (1.0 - abs(vUv.y)) * smoothstep(-1.0, 0.7, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
        float heat = 1.0 - u;
        vec3 c = mix(vTint.rgb, vec3(1.0, 0.96, 0.88), smoothstep(0.75, 1.0, heat) * 0.7 * (1.0 - abs(vUv.y)));
        gl_FragColor = vec4(c * body * heat * ${F.SPARK.HEAT.toExponential()}, 0.0);
    } else if (kind == 1) {
        // 有稜角的石片：上面受光、剛飛出來時被閃光照亮
        vec2 p = vUv; float a = atan(p.y, p.x);
        float edge = 0.72 + 0.2 * cos(a * 3.0 + vTint.w * 20.0) + 0.1 * cos(a * 5.0 + vTint.w * 7.0);
        if (length(p) > edge) discard;
        float lit = p.y * 0.5 + p.x * 0.25 > 0.05 ? 1.0 : 0.5;
        gl_FragColor = vec4(uDust * lit * 0.8 + vTint.rgb * exp(-vLife.z * 9.0) * 0.9, 1.0);
    } else if (kind == 2) {
        float d = length(vUv);
        float flicker = 0.65 + 0.35 * sin(vLife.z * 31.0 + vTint.w * 50.0);
        gl_FragColor = vec4(vTint.rgb * exp(-d * d * 4.0) * (1.0 - u) * flicker * ${F.EMBER.HEAT.toExponential()}, 0.0);
    } else if (kind == 4) {
        float body = (1.0 - abs(vUv.y)) * smoothstep(-1.0, 0.6, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
        gl_FragColor = vec4(vTint.rgb * body * (0.3 + 2.2 * u * u), 0.0);
    } else {
        // 塵：用雜訊咬出團塊的邊，當成球面打光（上亮下暗），剛炸開時迎光面染一點技能色
        float d = length(vUv);
        float n = noise(vUv * 2.2 + vTint.w * 60.0 + vLife.z * 0.6) * 0.6 + noise(vUv * 5.3 - vTint.w * 30.0) * 0.4;
        float a = smoothstep(0.95, 0.35, d + (n - 0.5) * 1.3) * (1.0 - u) * (1.0 - u) * smoothstep(0.0, 0.06, u) * ${F.DUST.ALPHA.toExponential()};
        if (a < 0.004) discard;
        float lit = clamp(0.5 + vUv.y * 0.45 + (n - 0.5) * 1.1, 0.12, 1.0);
        vec3 c = uDust * lit + vTint.rgb * exp(-vLife.z * 11.0) * 0.35 * lit;
        gl_FragColor = vec4(c * a, a);
    }
}`;

/** 一道衝擊波：畫面 uv 的中心、半徑（畫面高的比例）、強度 */
export interface ScreenWave { x: number; y: number; radius: number; width: number; power: number }

interface Live { x: number; y: number; z: number; at: number; force: number; reach: number; rgb: readonly [number, number, number] }

const TAU = Math.PI * 2;
const L = WorldSpace.groundLength;

export class ImpactFx {
    private readonly capacity = isMemoryConstrainedDevice() ? F.CAPACITY_CONSTRAINED : F.CAPACITY;
    private readonly data: InstancedBufferAttribute[];
    private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
    private drawn = true;
    private readonly live: Live[] = [];
    private readonly waves: ScreenWave[] = [];
    private readonly rand = createRandomStream(F.SEED);
    private readonly point = new Vector3();
    private readonly color = new Color();
    private seen = 0;
    private next = 0;
    private used = 0;
    /** 最後一顆熄掉的時刻：之後整層不畫 */
    private until = -Infinity;
    private lastTime = -Infinity;

    constructor(scene: Scene) {
        const geometry = new InstancedBufferGeometry();
        const quad = new PlaneGeometry(2, 2);
        geometry.index = quad.index;
        geometry.setAttribute('position', quad.getAttribute('position'));
        geometry.setAttribute('uv', quad.getAttribute('uv'));
        this.data = ['aFrom', 'aVel', 'aTime', 'aTint'].map((name) => {
            const a = new InstancedBufferAttribute(new Float32Array(this.capacity * (STRIDE / 4)), 4);
            a.setUsage(DynamicDrawUsage);
            geometry.setAttribute(name, a);
            return a;
        });
        geometry.instanceCount = 0;
        const material = new ShaderMaterial({
            name: 'ImpactFx', vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
            uniforms: {
                uTime: { value: 0 }, uStretch: { value: F.SPARK.STRETCH },
                uGravity: { value: [L(F.SPARK.GRAVITY), L(F.ROCK.GRAVITY), -L(F.EMBER.RISE), 0] },
                uDust: { value: new Color(F.DUST_COLOR) },
            },
            blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
        });
        this.mesh = new Mesh(geometry, material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = R3D_LIVE_ULT.RENDER_ORDER + F.LAYER;
        scene.add(this.mesh);
    }

    /** 塵與碎石的顏色跟著地形的土色走（提亮：揚起來的塵比壓實的土亮） */
    public setGround(hex: number): void {
        this.mesh.material.uniforms.uDust.value.setHex(hex).multiplyScalar(F.DUST.LIGHTEN);
    }

    public sync(time: number): void {
        if (time < this.lastTime) this.clear();
        this.lastTime = time;
        this.seen = ultFeelStore.hits.since(this.seen, (i) => { if (time - i.at < F.WAVE.LIFE) this.spawn(i); });
        for (let i = this.live.length - 1; i >= 0; i--) {
            const age = time - this.live[i].at;
            if (age > F.WAVE.LIFE || age < 0) this.live.splice(i, 1);
        }
        this.mesh.material.uniforms.uTime.value = time;
        this.mesh.visible = this.drawn && time < this.until;
    }

    /** 畫不畫（量測用，Render3D.setLayerVisible）：碎石、火花與折射波；發的光照舊 */
    public setDrawn(drawn: boolean): void {
        this.drawn = drawn;
    }

    /** 戰鬥時間倒退（重開一局、回放往回拉）：粒子的出生時刻不再對得上，全部丟掉 */
    private clear(): void {
        this.live.length = 0;
        this.next = this.used = this.mesh.geometry.instanceCount = 0;
        this.until = -Infinity;
    }

    /** 閃光：照亮地面、單位與岩壁。在畫家橋收完零件光之後加 */
    public emitLights(candidates: EventLightCandidates, time: number): void {
        for (const i of this.live) {
            const age = time - i.at;
            if (age > F.FLASH.LIFE || i.force < F.FLASH.MIN_FORCE) continue;
            const radius = (i.reach > 0 ? F.FLASH.RADIUS_BURST : F.FLASH.RADIUS_HIT) * i.force;
            candidates.add(i.x, i.y - i.z, i.z, true, { radius, color: i.rgb }, 1, Math.exp(-age / F.FLASH.FALL));
        }
    }

    /** 這一刻的衝擊波（畫面座標）；最強的幾道 */
    public screenWaves(time: number, camera: OrthographicCamera): readonly ScreenWave[] {
        if (!this.drawn) return [];
        this.waves.length = 0;
        const W = F.WAVE;
        const height = camera.top - camera.bottom;
        for (const i of this.live) {
            if (i.reach <= 0 || i.force < F.WAVE.MIN_FORCE) continue;
            const u = (time - i.at) / F.WAVE.LIFE;
            const p = WorldSpace.fromProjected(i.x, i.y, i.z + F.BODY_Z, this.point).project(camera);
            const full = Math.max(F.WAVE.MIN_RADIUS, i.reach * F.WAVE.REACH);
            this.waves.push({
                x: p.x * 0.5 + 0.5, y: p.y * 0.5 + 0.5,
                radius: L(full) * (W.FROM + (1 - W.FROM) * (1 - (1 - u) ** W.EASE)) / height,
                width: L(W.WIDTH) * (W.THICKEN + u) / height,
                power: i.force * Math.min(1, u * W.RISE) * (1 - u) ** W.FADE * L(F.WAVE.BEND) / height,
            });
        }
        if (this.waves.length > F.WAVE.MAX) this.waves.sort((a, b) => b.power - a.power).length = F.WAVE.MAX;
        return this.waves;
    }

    private spawn(i: Impact): void {
        const c = this.color.set(i.color);
        const srgb = c.clone().convertLinearToSRGB();
        if (i.charge === 0) this.live.push({ x: i.x, y: i.y, z: i.z, at: i.at, force: i.force, reach: i.reach, rgb: [srgb.r, srgb.g, srgb.b] });
        // 粒子的顏色拉到最亮：暗紅、墨藍的技能也要噴得出光
        c.multiplyScalar(1 / Math.max(F.PEAK_MIN, c.r, c.g, c.b));
        if (i.charge > 0) this.gather(i, c);
        else if (i.reach > 0) this.burst(i, c);
        else this.hit(i, c);
        for (const a of this.data) a.needsUpdate = true;
        this.mesh.geometry.instanceCount = this.used;
    }

    private range([a, b]: readonly [number, number]): number {
        return a + (b - a) * this.rand();
    }

    /** 打在一個單位身上：火花順著攻擊方向噴出去；沒有方向就往四周 */
    private hit(i: Impact, c: Color): void {
        const H = F.HIT, base = Math.atan2(i.dirY, i.dirX), around = i.dirX === 0 && i.dirY === 0;
        const gain = H.GAIN[0] + (H.GAIN[1] - H.GAIN[0]) * i.force;
        for (let k = Math.round(H.COUNT + H.COUNT_FORCE * i.force); k > 0; k--) {
            const a = around ? this.rand() * TAU : base + (this.rand() + this.rand() - 1) * Math.PI * H.SPREAD;
            this.put(KIND.SPARK, i, F.BODY_Z, H.OUT, a, this.range(H.SPEED) * gain, this.range(H.UP), F.SPARK.DRAG, this.range(F.SPARK.LIFE) * gain, this.range(F.SPARK.SIZE), c);
        }
    }

    /** 詠唱聚氣：越接近放招越密，最後一顆剛好在放招時到 */
    private gather(i: Impact, c: Color): void {
        const G = F.CHARGE;
        for (let k = 0; k < G.COUNT; k++) {
            const travel = Math.min(i.charge, this.range(G.TRAVEL_S));
            const born = i.at + (i.charge - travel) * Math.sqrt(this.rand());
            const a = this.rand() * TAU, r = L(this.range(G.RADIUS));
            const p = WorldSpace.fromProjected(i.x, i.y, i.z, this.point);
            const y = p.y;
            this.write(p.x + Math.cos(a) * r, y + WorldSpace.heightLength(this.range(G.LIFT)), p.z + Math.sin(a) * r, y,
                p.x, y + WorldSpace.heightLength(G.AT_Z), p.z, Math.PI * G.SWIRL, born, travel, L(this.range(G.SIZE)), KIND.CHARGE, c);
        }
    }

    /** 範圍重擊：火花與碎石往上炸、塵浪貼地往外推、餘燼慢慢升起來 */
    private burst(i: Impact, c: Color): void {
        const wide = Math.sqrt(Math.max(1, i.reach / F.BURST.REACH_UNIT));
        for (const name of ['SPARK', 'ROCK', 'DUST', 'EMBER'] as const) {
            const b = F.BURST[name], look = F[name], n = Math.round(b.COUNT * i.force * (name === 'SPARK' ? 1 : Math.min(1, i.reach / F.BURST.REACH_FULL)));
            for (let k = 0; k < n; k++) {
                this.put(KIND[name], i, b.AT_Z, b.OUT * wide, (k + this.rand()) / n * TAU, this.range(b.SPEED) * wide, this.range(b.UP), look.DRAG,
                    this.range(look.LIFE) * b.LIFE_GAIN, this.range(look.SIZE) * b.SIZE_GAIN, c);
            }
        }
    }

    /** @param lift 起點離地；@param spread 起點往外散多遠；@param speed 水平速度；@param up 往上的速度（都是世界像素） */
    private put(kind: Kind, i: Impact, lift: number, spread: number, angle: number, speed: number, up: number, drag: number, life: number, size: number, c: Color): void {
        const p = WorldSpace.fromProjected(i.x, i.y, i.z, this.point);
        const cos = Math.cos(angle), sin = Math.sin(angle), out = L(spread) * this.rand();
        this.write(p.x + cos * out, p.y + WorldSpace.heightLength(lift), p.z + sin * out, p.y,
            cos * L(speed), L(up), sin * L(speed), drag, i.at, life, L(size), kind, c);
    }

    /** 寫進環狀緩衝的下一格（欄位見 VERTEX 開頭） */
    private write(fx: number, fy: number, fz: number, floor: number, vx: number, vy: number, vz: number, drag: number, born: number, life: number, size: number, kind: Kind, c: Color): void {
        const at = this.next;
        this.next = (this.next + 1) % this.capacity;
        this.used = Math.max(this.used, at + 1);
        const [from, vel, time, tint] = this.data;
        from.setXYZW(at, fx, fy, fz, floor);
        vel.setXYZW(at, vx, vy, vz, drag);
        time.setXYZW(at, born, life, size, kind);
        tint.setXYZW(at, c.r, c.g, c.b, this.rand());
        this.until = Math.max(this.until, born + life);
    }

    public info(): { waves: number; used: number; drawing: boolean } {
        return { waves: this.waves.length, used: this.used, drawing: this.mesh.visible };
    }

    public dispose(): void {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
