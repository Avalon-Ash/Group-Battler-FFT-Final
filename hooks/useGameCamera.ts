
import { useRef, useCallback } from 'react';
import { GameEngine } from '../engine/game';
import { HexUtils } from '../engine/utils';
import { BLOCK_HEIGHT, HEX_SIZE, GAME_CAMERA_FIT } from '../constants';
import { effectiveViewport } from '../engine/presentation/ViewInsets';
import { queryMapKeys, queryTerrainHeight, queryCameraTargetZoom } from '../engine/systems/ui/editorQueries';

/**
 * 攝像機座標映射鉤子 v29.0
 * 僅保留初始化與座標獲取。位移交給 CameraSystem。
 * 契約 R3：手動置中依 effectiveViewport(width, height, engine.director.viewInsets) 計算縮放與中心位移。
 */
export const useGameCamera = (engine: GameEngine) => {
    const camera = useRef({ x: 0, y: 0, zoom: 1.0 });

    const centerCamera = useCallback((width: number, height: number) => {
        if (!width || !height || width <= 0 || height <= 0) return;

        engine.bus.emit('UI_COMMAND', { type: 'SET_VIEWPORT', width, height });

        const mapConfig = engine.mapConfig;
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        let validTiles = 0;

        queryMapKeys(engine).forEach(k => {
            const [q, r] = k.split(',').map(Number);
            const p = HexUtils.toPx(q, r, mapConfig);
            const h = queryTerrainHeight(engine, q, r);
            const topY = p.y - h;

            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (topY < minY) minY = topY;
            if (topY > maxY) maxY = topY;
            
            validTiles++;
        });

        if (validTiles === 0) return;

        const visualCenterX = (minX + maxX) / 2;
        const visualCenterY = (minY + maxY) / 2;

        let offsetY = mapConfig.layout === 'FLAT' ? BLOCK_HEIGHT * GAME_CAMERA_FIT.FLAT_OFFSET_BLOCKS : BLOCK_HEIGHT * GAME_CAMERA_FIT.POINTY_OFFSET_BLOCKS;

        const mapWidth = maxX - minX;
        const mapHeight = maxY - minY;
        const paddedW = mapWidth + HEX_SIZE * GAME_CAMERA_FIT.PAD_HEXES;
        const paddedH = mapHeight + HEX_SIZE * GAME_CAMERA_FIT.PAD_HEXES;

        const vp = effectiveViewport(width, height, engine.director.viewInsets);
        const targetZoom = Math.max(GAME_CAMERA_FIT.MIN_ZOOM, Math.min(GAME_CAMERA_FIT.MAX_ZOOM, Math.min(vp.w / paddedW, vp.h / paddedH)));

        camera.current.x = visualCenterX - vp.shiftX / targetZoom;
        camera.current.y = visualCenterY + offsetY - vp.shiftY / targetZoom;
        camera.current.zoom = targetZoom;
        
        // 同步至物理系統
        engine.bus.emit('UI_COMMAND', {
            type: 'CAMERA_SNAP',
            x: camera.current.x,
            y: camera.current.y,
            zoom: camera.current.zoom,
        });

    // 只在換地圖時重新置中：mapVersion 連縮圈塌陷都會變，鏡頭會每次塌陷就瞬間跳回全圖
    }, [engine.mapConfig, engine.map.generation]);

    const zoom = useCallback((factor: number) => {
        if (!Number.isFinite(factor) || factor <= 0) return;
        const target = queryCameraTargetZoom(engine);
        if (target === undefined) return;
        engine.bus.emit('UI_COMMAND', { type: 'CAMERA_ZOOM', zoom: target * factor });
    }, [engine]);

    return { 
        camera, 
        centerCamera, 
        zoom
    };
};
