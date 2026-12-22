// 場景主題：天氣、障礙物與地形種類。外觀（天空、光、地塊顏色）在 constants/render3d.ts 的群系表，以 textureType 查。
import { SceneTheme } from "../types";

export const SCENE_DB: SceneTheme[] = [
    {
        id: 'VOID',
        name: '虛空星河',
        textureType: 'VOID',
        obstacleStyle: 'WALL',
        ambientType: 'SPORES',
    },
    {
        id: 'FOREST',
        name: '秘境古樹',
        textureType: 'FOREST',
        obstacleStyle: 'TREE',
        ambientType: 'SPORES',
    },
    {
        id: 'ICE',
        name: '極光凍土',
        textureType: 'ICE',
        obstacleStyle: 'ICE_CRYSTAL',
        ambientType: 'SNOW',
    },
    {
        id: 'MAGMA',
        name: '地核熔爐',
        textureType: 'MAGMA',
        obstacleStyle: 'OBSIDIAN_PILLAR',
        ambientType: 'EMBER',
    },
    {
        id: 'DESERT',
        name: '風蝕遺跡',
        textureType: 'DESERT',
        obstacleStyle: 'SANDSTONE',
        ambientType: 'SAND', // Changed from EMBER to SAND
    }
];
