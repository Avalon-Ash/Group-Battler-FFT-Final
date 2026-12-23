import type { GameEngine } from '../engine/game';
import type { MatchSnapshot, UICommand } from '../types';
import { HexUtils } from '../engine/utils';
import { skillUpdates } from '../data/ui/skillEditor';

/** 快照是不是現在這張地圖：開戰後換過場景或重新生成，留著的格子就對不上 */
function isSameMap(engine: GameEngine, start: MatchSnapshot): boolean {
    const heights = new Map(start.tiles.map((t) => [HexUtils.key(t), t.h]));
    return start.sceneId === engine.currentScene.id
        && [...engine.map.mapKeys].every((key) => heights.get(key) === engine.map.getHeightByKey(key));
}

/** 清空戰場只拿掉單位：地形、障礙物、場景、玩法設定、改過的技能都留著 */
export function clearUnits(engine: GameEngine): void {
    const send = (cmd: UICommand) => engine.bus.emit('UI_COMMAND', cmd);
    send({ type: 'STOP_GAME' });
    const obstacles = [...engine.map.obstacles].map(([key, type]) => ({ ...HexUtils.parseKey(key), type }));
    const [zone, setup, skills] = [{ ...engine.zoneConfig }, { ...engine.battleSetup }, structuredClone(engine.skillDB)];

    // 縮圈塌掉的格子和上面的障礙物，只剩開戰快照裡有：先還原成開戰時的地圖。
    // shortcut: 開戰後換過地圖就沒有可還原的，塌掉的格子補不回來；要補得在引擎記下換圖當時的地圖
    const start = engine.commands.matchStart?.snapshot;
    const restore = start !== undefined && start.tiles.length > engine.map.mapKeys.size && isSameMap(engine, start);
    if (restore) {
        obstacles.push(...start.obstacles.filter((o) => !engine.map.isValid(o.q, o.r)));
        send({ type: 'RESET_GAME' });
    }

    // 不重生地圖；CLEAR_BOARD 連障礙物一起清，照原樣擺回去
    send({ type: 'CLEAR_BOARD', keepScene: true, skipRebuild: true });
    for (const { q, r, type } of obstacles) send({ type: 'SET_OBSTACLE', q, r, obstacleType: type });
    if (!restore) return;

    // 還原快照連設定和技能都退回開戰時：把現在的送回去
    send({ type: 'SET_ZONE_CONFIG', config: zone });
    send({ type: 'SET_BATTLE_SETUP', setup });
    for (const skill of skills) {
        const now = engine.skillDB.find((s) => s.id === skill.id);
        if (now) skillUpdates(now, skill).forEach(send);
    }
}
