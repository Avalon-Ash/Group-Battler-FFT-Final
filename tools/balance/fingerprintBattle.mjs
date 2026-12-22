// ╔══════════════════════════════════════════════════════════╗
// ║  fingerprintBattle — sim-fingerprint 的一場戰鬥            ║
// ║  在 worker 裡執行（runner.mjs）。情境、佈陣、狀態欄位、步長 ║
// ║  讀 simFingerprint.ts（和契約驗收共用），不另外定義。      ║
// ╚══════════════════════════════════════════════════════════╝
import { createHash } from 'node:crypto';
import { DT, SIM_SCENARIOS, buildBattle, fingerprintFrame } from './simFingerprint';
import { stepSimulation } from '../../engine/core/Replay';

export { SIM_SCENARIOS };

/** 取樣間隔（秒），依步長換算成 tick 數 */
const SAMPLE_S = 0.5;
const SAMPLE_TICKS = Math.round(SAMPLE_S / DT);
const MAX_TIME = 120;
const SALT = 12345;

export const createRunner = ({ DUMP }) => ({ id, b, seed }) => {
    let engine;
    try {
        engine = buildBattle(id, seed, SALT);
    } catch (err) {
        throw new Error(`battle ${b}: ${err.message}`, { cause: err });
    }
    let over = false;
    const casts = {};
    engine.bus.on('GAME_OVER', () => { over = true; });
    engine.bus.on('GAME_EVENT', (e) => { if (e.type === 'CAST_FINISH' && e.skill?.id) casts[e.skill.id] = (casts[e.skill.id] ?? 0) + 1; });
    engine.play();
    const hash = createHash('sha1');
    const lines = DUMP ? [] : null;
    let t = 0, tick = 0;
    while (!over && t < MAX_TIME) {
        stepSimulation(engine);
        t += DT;
        if (++tick % SAMPLE_TICKS === 0) {
            const frame = fingerprintFrame(engine, tick);
            hash.update(frame);
            lines?.push(frame);
        }
    }
    const alive = engine.agents.filter((a) => a.hp > 0 && !a.outOfBounds).length;
    hash.update(`end ${tick} ${alive}`);
    return { hash: hash.digest('hex'), ticks: tick, alive, casts, lines };
};
