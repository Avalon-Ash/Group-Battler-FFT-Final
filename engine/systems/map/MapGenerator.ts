import { GameEngine } from "../../game";
import { MapSystem } from "../map";
import { SCENE_DB } from "../../../data/scenes";
import { BLOCK_HEIGHT, FIELD_CENTER, MAP_GENERATION } from "../../../constants";
import { HexUtils } from "../../utils";
import { random } from "../../math/rng";
import { pickMapRecipe, planMap } from "./recipes/planMap";

/** 試演場地中央保留平坦、無樹石的半徑（格） */
const REHEARSAL_ARENA_CLEAR = { FLAT_RADIUS: 4, OBSTACLE_RADIUS: 5, FRONT_HALF_Q: 3 } as const;

export class MapGenerator {
    public static randomize(system: MapSystem, engine: GameEngine) {
        const layout = engine.mapConfig.layout;
        let cols, rows;

        if (layout === 'FLAT') {
            cols = MAP_GENERATION.FLAT_MIN_COLS + Math.floor(random() * 2);
            rows = 10 + Math.floor(random() * 2);
        } else {
            cols = MAP_GENERATION.POINTY_MIN_COLS + Math.floor(random() * 2);
            rows = MAP_GENERATION.POINTY_MIN_ROWS + Math.floor(random() * 2);
        }

        engine.mapConfig.w = cols;
        engine.mapConfig.h = rows;
        engine.currentScene = SCENE_DB[Math.floor(random() * SCENE_DB.length)];
        this.rebuild(system, engine);
    }

    public static rebuild(system: MapSystem, engine: GameEngine) {
        system.resetData();

        const radius = Math.floor(Math.max(engine.mapConfig.w, engine.mapConfig.h) / 2) + 1;

        engine.log(null, 'SYSTEM', '地圖重建', null, `半徑: ${radius}, 佈局: ${engine.mapConfig.layout}`);

        const biome = engine.currentScene.textureType;
        const recipe = pickMapRecipe(biome, random);
        const plan = planMap({
            recipe,
            radius,
            mapConfig: engine.mapConfig,
            biome,
            rand: random,
        });

        plan.tiers.forEach((tier, key) => {
            const [q, r] = key.split(',').map(Number);
            system.registerTile(q, r);
            const flat = engine.isRehearsal && HexUtils.dist({ q, r }, FIELD_CENTER) <= REHEARSAL_ARENA_CLEAR.FLAT_RADIUS;
            system.setHeight(key, (flat ? 0 : tier) * BLOCK_HEIGHT);
        });

        plan.roads.forEach((key) => {
            system.setRoad(key);
        });

        const obstacleType = engine.currentScene.obstacleStyle || 'WALL';
        plan.obstacles.forEach((key) => {
            const [q, r] = key.split(',').map(Number);
            if (engine.getAgentAt(q, r)) return;
            if (engine.isRehearsal && (HexUtils.dist({ q, r }, FIELD_CENTER) <= REHEARSAL_ARENA_CLEAR.OBSTACLE_RADIUS || (r > 0 && Math.abs(q) <= REHEARSAL_ARENA_CLEAR.FRONT_HALF_Q))) return;
            system.setObstacle(q, r, obstacleType);
        });

        engine.mapVersion++;
        engine.map.generation++;
    }
}
