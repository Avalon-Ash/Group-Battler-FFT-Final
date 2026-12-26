
import { useRef, useCallback } from 'react';
import { GameEngine } from '../engine/game';
import { effectiveViewport } from '../engine/presentation/ViewInsets';
import { landBox, landFrame } from '../engine/presentation/cameraFraming';
import { queryCameraTargetZoom } from '../engine/systems/ui/editorQueries';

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

        const box = landBox(engine);
        if (!box) return;
        const vp = effectiveViewport(width, height, engine.director.viewInsets);
        const land = landFrame(box, engine.mapConfig.layout, vp.w, vp.h);
        const zoom = land.zoom * engine.director.user.closeness;

        camera.current.x = land.x - vp.shiftX / zoom;
        camera.current.y = land.y - vp.shiftY / zoom;
        camera.current.zoom = zoom;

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
