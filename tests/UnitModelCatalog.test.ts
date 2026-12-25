// 3D 單位模型的型錄（data/units/appearance/unitModels.ts，開案書 render-arch §5.1 第 3 步）。
// 動作表是離線腳本 tools/assets/blender/role_cfg.py 的鏡像：這裡逐項比對兩邊，並打開每個 glb 驗 clip 真的在檔案裡。
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { UNIT_MODEL_CLIPS, UNIT_MODEL_DIR, UNIT_MODEL_FILES, resolveUnitModel, unitModelPath, unitModelSpec } from '../data/units/appearance/unitModels';
import { BODY_TYPE_PROFILE } from '../data/units/appearance/bodyTypes';
import { Role, Team, type BodyTypeId } from '../types';

const ROOT = path.resolve(__dirname, '..');
const ROLES = Object.values(Role) as Role[];
const TEAMS = [Team.BLUE, Team.RED];

/** role_cfg.py 裡每個職業的 'anims': {...}（Python 的字典字面值，單引號換雙引號就是 JSON） */
function pythonAnims(): Record<string, Record<string, string>> {
    const whole = readFileSync(path.join(ROOT, 'tools/assets/blender/role_cfg.py'), 'utf8');
    // 只看 ROLE_CFG 那張表（前面的 FACTION 也是大寫鍵的字典）
    const src = whole.slice(whole.indexOf('ROLE_CFG = {'));
    const out: Record<string, Record<string, string>> = {};
    const roleBlock = /'([A-Z]+)':\s*\{[\s\S]*?'anims':\s*(\{[\s\S]*?\})/g;
    for (let m = roleBlock.exec(src); m; m = roleBlock.exec(src)) {
        if (!(ROLES as string[]).includes(m[1])) continue;
        out[m[1]] = JSON.parse(m[2].replace(/'/g, '"'));
    }
    // 五個職業共用的那張：被控場時的動作
    const control = JSON.parse(/^CONTROL = (\{.*\})$/m.exec(whole)![1].replace(/'/g, '"')) as Record<string, string>;
    for (const role of Object.keys(out)) Object.assign(out[role], control);
    return out;
}

/** 減面版一隻的三角形上限：2026-12-10（iPhone 還穩 60 FPS）的中位數 */
const LITE_TRIANGLES_MAX = 5512;

/** glb 的 JSON chunk 裡有哪些動作 */
function glbClipNames(file: string): string[] {
    const buf = readFileSync(path.join(ROOT, 'public', UNIT_MODEL_DIR, file));
    const jsonLength = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as { animations?: { name: string }[] };
    return (json.animations ?? []).map((a) => a.name);
}

describe('3D 單位模型的型錄', () => {
    it('每個職業的動作表和 role_cfg.py 的 ROLE_CFG.anims 逐項相同', () => {
        const py = pythonAnims();
        expect(Object.keys(py).sort()).toEqual([...ROLES].sort());
        for (const role of ROLES) expect(UNIT_MODEL_CLIPS[role], role).toEqual(py[role]);
    });

    it('每個職業至少有待機、走路、攻擊、受擊、死亡（cast 可以沒有，施法時退回 attack）', () => {
        for (const role of ROLES) {
            for (const anim of ['idle', 'walk', 'attack', 'hit', 'death'] as const) {
                expect(UNIT_MODEL_CLIPS[role][anim], `${role} ${anim}`).toBeTruthy();
            }
        }
    });

    it('型錄列的每個檔都在，裡面有這個職業用到的每個 clip', () => {
        for (const team of TEAMS) {
            for (const role of ROLES) {
                const files = UNIT_MODEL_FILES[team][role];
                expect(files.MALE, `${Team[team]} ${role} 一定要有 MALE`).toBeTruthy();
                for (const file of Object.values(files)) {
                    expect(unitModelSpec(file)?.clips, `${file} 查得到自己的動作表`).toBe(UNIT_MODEL_CLIPS[role]);
                    expect(existsSync(path.join(ROOT, 'public', UNIT_MODEL_DIR, file)), file).toBe(true);
                    const clips = glbClipNames(file);
                    for (const clip of Object.values(UNIT_MODEL_CLIPS[role])) expect(clips, `${file} 缺 ${clip}`).toContain(clip);
                }
            }
        }
    });

    it('圖集的材質 alpha 都在 128 以上：接近 0 的話 Safari 上傳時顏色會變黑（pack.mjs 的 repaintAtlas）', async () => {
        const files = TEAMS.flatMap((t) => ROLES.flatMap((r) => Object.values(UNIT_MODEL_FILES[t][r]) as string[]));
        await Promise.all(files.map(async (file) => {
            const buf = readFileSync(path.join(ROOT, 'public', UNIT_MODEL_DIR, file));
            const json = buf.readUInt32LE(12);
            const doc = JSON.parse(buf.subarray(20, 20 + json).toString('utf8'));
            const view = doc.bufferViews[doc.images[0].bufferView];
            const start = 28 + json + (view.byteOffset ?? 0);
            const { channels } = await sharp(buf.subarray(start, start + view.byteLength)).stats();
            expect(channels[3].min, file).toBeGreaterThanOrEqual(128);
        }));
    });

    it('手機的減面版：二十隻都有，骨架、動作、圖集和原檔一樣，三角形不超過重捏前的量', () => {
        const read = (file: string) => {
            const buf = readFileSync(path.join(ROOT, 'public', file)), length = buf.readUInt32LE(12);
            const doc = JSON.parse(buf.subarray(20, 20 + length).toString('utf8'));
            const image = doc.bufferViews[doc.images[0].bufferView];
            return {
                joints: doc.skins[0].joints.map((n: number) => doc.nodes[n].name),
                clips: doc.animations.map((a: { name: string; channels: unknown[] }) => `${a.name}:${a.channels.length}`),
                atlas: image.byteLength,
                triangles: doc.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives).reduce((n: number, p: { indices: number }) => n + doc.accessors[p.indices].count / 3, 0),
            };
        };
        const files = TEAMS.flatMap((t) => ROLES.flatMap((r) => Object.values(UNIT_MODEL_FILES[t][r]) as string[]));
        expect(files).toHaveLength(20);
        for (const file of files) {
            const full = read(unitModelPath(file, false)), lite = read(unitModelPath(file, true));
            // 重做單位後忘了重跑 lite.mjs，這裡會不一樣
            expect({ joints: lite.joints, clips: lite.clips, atlas: lite.atlas }, file).toEqual({ joints: full.joints, clips: full.clips, atlas: full.atlas });
            expect(lite.triangles, file).toBeLessThanOrEqual(LITE_TRIANGLES_MAX);
        }
        expect(unitModelPath('sheep.glb', true)).toBe(unitModelPath('sheep.glb', false));
    });

    it('型錄裡沒有的檔查不到', () => {
        expect(unitModelSpec('nope.glb')).toBeNull();
    });

    it('沒有匯出檔的體型照 BODY_TYPE_PROFILE 的退路退回，並回報', () => {
        const bodies = Object.keys(BODY_TYPE_PROFILE) as BodyTypeId[];
        for (const body of bodies) {
            const choice = resolveUnitModel({ team: Team.RED, role: Role.MAGE, bodyType: body });
            const direct = UNIT_MODEL_FILES[Team.RED][Role.MAGE][body];
            expect(choice.file).toBe(direct ?? UNIT_MODEL_FILES[Team.RED][Role.MAGE].MALE);
            expect(choice.bodyFallback, body).toBe(direct === undefined);
        }
    });

    it('陣營外觀：用 look.skinTeam 的皮膚；色相不影響選哪個檔', () => {
        const plain = resolveUnitModel({ team: Team.BLUE, role: Role.TANK });
        expect(plain.file).toBe(UNIT_MODEL_FILES[Team.BLUE][Role.TANK].MALE);
        expect(plain.bodyFallback).toBe(false);
        const recolored = resolveUnitModel({ team: Team.BLUE, role: Role.TANK, look: { skinTeam: Team.RED, hue: 120 } });
        expect(recolored.file).toBe(UNIT_MODEL_FILES[Team.RED][Role.TANK].MALE);
    });
});
