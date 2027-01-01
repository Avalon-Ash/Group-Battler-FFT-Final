
import React, { Suspense, lazy, useRef, useEffect, useCallback } from 'react';
import { Agent, GameEngine } from '../engine/game';
import { GameRenderer } from '../engine/renderer';
import { SpriteManager } from '../engine/sprites';
import { VisualMath } from '../engine/math/VisualMath';
import { Team, ToolType, Role, BodyTypeId, BattleSetup, MatchPhase } from '../types';
import { useGameLoop } from '../hooks/useGameLoop';
import { useGameCamera } from '../hooks/useGameCamera';
import { useGameInput, type PlayPointerPort } from '../hooks/useGameInput';
import { useCameraControl } from '../hooks/useCameraControl';
import { useCompactViewport } from '../hooks/useCompactViewport';
import { useViewInsets } from '../hooks/useViewInsets';
import { GAME_CANVAS_PARAM } from '../constants';
import { getRenderDpr } from '../engine/renderers/RenderQuality';
import { PedestalGhostPainter } from '../engine/renderers/units/painters/PedestalGhostPainter';
import { HexUtils } from '../engine/utils';
import { drawOrderPing } from '../engine/renderers/OrderPing';

// 手動模式的結算卡：首屏的展示模式用不到，延遲載入讓出進入點預算
const loadVictoryOverlay = () => import('./ui/VictoryOverlay');
const VictoryOverlay = lazy(() => loadVictoryOverlay().then((m) => ({ default: m.VictoryOverlay })));

interface GameCanvasProps {
    engine: GameEngine;
    tool: ToolType;
    selectedObstacle: string; 
    hpInput: number;
    selectedAgent: Agent | null; 
    isShowcaseMode: boolean; 
    /** PLAY 模式有自己的結算畫面（App 畫 PlayResult），這裡不畫手動的勝利畫面 */
    isPlayMode?: boolean;
    /** 手動模式打完了，要畫結算（appModeOf）；平手時 winner 是 null，所以不能只看 winner */
    isGameOver: boolean;
    spawnMode: 'RANDOM' | 'DRAFT';
    draftRole: Role; 
    draftBodyType?: BodyTypeId;
    onSelect: (a: Agent | null) => void;
    winner: Team | null;
    winnerId?: string | null;
    /** 勝方單位的陣營（Allegiance side） */
    winnerSide?: number | null;
    /** 這一局的陣營設定：決定結算顯示陣營名、第幾陣營或最後倖存者 */
    battleSetup?: BattleSetup;
    rematch: () => void;
    /** 結算畫面：從開戰快照重播這一場（契約 S3） */
    onReplay: () => void;
    /** 結算畫面：下載這一場的回放檔 */
    onSaveReplay: () => void;
    nextLevel: () => void;
    onOpenLogs: () => void;
    /** PLAY 輸入埠（ADR 0026 K3、K4）：交給 useGameInput 填入 Quick Cast 與技能鈕拖曳查詢 */
    playPointerRef?: React.MutableRefObject<PlayPointerPort | null>;
}
const GameCanvas: React.FC<GameCanvasProps> = (props) => {
    const { 
        engine, tool, selectedObstacle, hpInput, selectedAgent, 
        isShowcaseMode, isPlayMode, isGameOver, spawnMode, draftRole, draftBodyType, onSelect, winner, winnerId, winnerSide, battleSetup, rematch, nextLevel, onOpenLogs, onReplay, onSaveReplay, playPointerRef 
    } = props;
    const isCompact = useCompactViewport();
    /** 這一場打完了（展示模式含換場期間）：盤面不收編輯 */
    const isOver = isGameOver || winner !== null;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<GameRenderer | null>(null);
    
    // Lazy init renderer
    if (rendererRef.current === null) {
        rendererRef.current = new GameRenderer();
        rendererRef.current.bind(engine);
        engine.renderer = rendererRef.current;
    }

    const attachWorldHost = useCallback((el: HTMLDivElement | null) => rendererRef.current?.attachWorldHost(el), []);

    const { camera, centerCamera, zoom } = useGameCamera(engine);
    useViewInsets(wrapperRef, engine);
    // 進手動模式就先抓結算卡，打完當下不用等
    useEffect(() => { if (!isShowcaseMode && !isPlayMode) loadVictoryOverlay().catch(() => {}); }, [isShowcaseMode, isPlayMode]);
    useCameraControl({
        canvasRef, 
        onZoom: zoom,
        engine 
    });
    
    const { pressedAgent, draggedObstacle, hoveredHexRef, orderPingRef, refreshHover } = useGameInput({
        canvasRef, engine, rendererRef: rendererRef as React.MutableRefObject<GameRenderer>,
        tool, selectedObstacle, hpInput, spawnMode, draftRole, draftBodyType, isOver, selectedAgent,
        onSelect, playPointerRef
    });

    const handleDraw = useCallback((ctx: CanvasRenderingContext2D, fps: number) => {
        if (!rendererRef.current) return;
        if (ctx.canvas.width === 0 || ctx.canvas.height === 0) return;
        
        const highlight = pressedAgent || selectedAgent || null;
        // 滑鼠不動時游標格也跟著局面（瞄準中＝點下去會施放的位置，預覽＝點擊）
        refreshHover();
        const currentHoverHex = hoveredHexRef.current;
        
        const realTime = performance.now() / 1000;
        
        rendererRef.current.draw(
            ctx, 
            engine, 
            camera.current, 
            highlight, 
            fps, 
            currentHoverHex, 
            engine.battleTime,
            realTime
        );

        const ping = orderPingRef.current;
        if (ping && canvasRef.current) {
            const { x, y, zoom: camZoom } = camera.current;
            const dpr = getRenderDpr();
            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.translate(canvasRef.current.width / dpr / 2, canvasRef.current.height / dpr / 2);
            ctx.scale(camZoom, camZoom);
            ctx.translate(-x, -y);
            drawOrderPing(ctx, engine, ping, performance.now());
            ctx.restore();
        }

        // 放置預覽：放置工具啟用時，游標所在的空格顯示「實體」（棋座＋核心），角色投影放下後才出現
        const isPlaceTool = tool === ToolType.ADD_BLUE || tool === ToolType.ADD_RED;
        if (isPlaceTool && !engine.isRunning && !isOver && currentHoverHex && canvasRef.current
            && !engine.getAgentAt(currentHoverHex.q, currentHoverHex.r)
            && !engine.hasObstacle(currentHoverHex.q, currentHoverHex.r)) {
            const { x, y, zoom: camZoom } = camera.current;
            const dpr = getRenderDpr();
            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.translate(canvasRef.current.width / dpr / 2, canvasRef.current.height / dpr / 2);
            ctx.scale(camZoom, camZoom);
            ctx.translate(-x, -y);
            const p = HexUtils.toPx(currentHoverHex.q, currentHoverHex.r, engine.mapConfig);
            const visualY = VisualMath.getIsoVisualY(p.y, engine.getTerrainHeight(currentHoverHex.q, currentHoverHex.r));
            PedestalGhostPainter.draw(
                ctx,
                tool === ToolType.ADD_BLUE ? Team.BLUE : Team.RED,
                spawnMode === 'DRAFT' ? draftRole : Role.WARRIOR,
                draftBodyType ?? 'MALE',
                engine.mapConfig.layout, p.x, visualY, realTime
            );
            ctx.restore();
        }

        // Editor Drag Overlay
        // 按下後、第一次移動前還沒有投影座標（terrainHeight 未填），這時不畫
        if (draggedObstacle?.terrainHeight !== undefined && canvasRef.current) {
            const { type, px, py } = draggedObstacle;
            const { x, y, zoom: camZoom } = camera.current;
            const dpr = getRenderDpr();
            ctx.save();
            ctx.scale(dpr, dpr);
            const logicalW = canvasRef.current.width / dpr;
            const logicalH = canvasRef.current.height / dpr;
            ctx.translate(logicalW / 2, logicalH / 2);
            ctx.scale(camZoom, camZoom);
            ctx.translate(-x, -y); 
            const sprite = SpriteManager.getObstacleSprite(type ?? "WALL", engine.mapConfig.layout, draggedObstacle.originQ, draggedObstacle.originR);
            const liftOffset = GAME_CANVAS_PARAM.DRAG_LIFT_PX; 
            ctx.shadowBlur = GAME_CANVAS_PARAM.DRAG_SHADOW_BLUR;
            ctx.shadowOffsetY = GAME_CANVAS_PARAM.DRAG_SHADOW_OFFSET_Y;
            ctx.globalAlpha = GAME_CANVAS_PARAM.DRAG_ALPHA;
            const visualY = VisualMath.getIsoVisualY(py, draggedObstacle.terrainHeight);
            if (sprite.sw !== undefined) ctx.drawImage(sprite.image, sprite.sx ?? 0, sprite.sy ?? 0, sprite.sw, sprite.sh ?? 0, px - sprite.anchorX, visualY - sprite.anchorY - liftOffset, sprite.width, sprite.height);
            else ctx.drawImage(sprite.image, px - sprite.anchorX, visualY - sprite.anchorY - liftOffset, sprite.width, sprite.height);
            ctx.restore();
        }
    }, [engine, pressedAgent, selectedAgent, hoveredHexRef, orderPingRef, refreshHover, draggedObstacle, camera, tool, spawnMode, draftRole, draftBodyType, isOver]);

    const handleResize = useCallback((w: number, h: number) => {
        // 戰鬥中尺寸變了（手機工具列收合、旋轉）交給導播重新取景，不瞬間跳回全圖
        if (w > 0 && h > 0 && !engine.isRunning && !engine.isRehearsal) {
            centerCamera(w, h);
        }
    }, [centerCamera, engine]);

    useGameLoop(
        engine, 
        canvasRef, 
        wrapperRef, 
        rendererRef, 
        handleDraw, 
        handleResize,
        camera
    );

    // 置中鏡頭（等版面穩定後）：地圖大小變了、切換展示／手動時
    const recenterSoon = useCallback(() => {
        const t = setTimeout(() => {
            if (wrapperRef.current && !engine.isRehearsal) centerCamera(wrapperRef.current.clientWidth, wrapperRef.current.clientHeight);
        }, GAME_CANVAS_PARAM.RECENTER_DELAY_MS);
        return () => clearTimeout(t);
    }, [centerCamera, engine]);

    useEffect(() => recenterSoon(), [engine.mapConfig.w, engine.mapConfig.h, isShowcaseMode, recenterSoon]);

    // 轉場只在全黑（進場開始）時重新置中；退場、進場結束那時畫面看得到，跳了就穿幫。
    // 轉場階段由對局流程持有（契約 R2），這裡聽它公布的階段，不經 props。
    useEffect(() => {
        let cancel: (() => void) | null = null;
        const recenter = () => {
            cancel?.();
            cancel = recenterSoon();
        };
        const onPhase = (data: { phase: MatchPhase }) => {
            if (data.phase === 'TRANSITION_IN') recenter();
        };
        // 清盤會重設鏡頭；「清空戰場」不換地圖，靠這裡回到全圖。展示模式清盤那時正在退場，不動
        const onClear = () => {
            if (!isShowcaseMode) recenter();
        };
        engine.bus.on('MATCH_PHASE', onPhase);
        engine.bus.on('GAME_CLEAR', onClear);
        return () => {
            engine.bus.off('MATCH_PHASE', onPhase);
            engine.bus.off('GAME_CLEAR', onClear);
            cancel?.();
        };
    }, [engine, isShowcaseMode, recenterSoon]);

    return (
        <div ref={wrapperRef} className="w-full h-full overflow-hidden relative grid bg-surface-base">
            <canvas 
                ref={canvasRef} 
                className="block w-full h-full relative col-start-1 row-start-1"
                style={{ 
                    backgroundColor: 'transparent',
                    touchAction: 'none' 
                }} 
                onContextMenu={(e) => e.preventDefault()}
            />
            {/*
              3D 世界的 GL 畫布放這裡。和主畫布同一個 grid 格；主畫布有定位、這一層沒有，所以這一層畫在下面，
              不用 z-index、不另建 stacking context（勝利畫面等疊層的層級才出得去）。
              DOM 順序在主畫布之後：工具抓第一張 canvas 仍是主畫布。
            */}
            <div ref={attachWorldHost} className="col-start-1 row-start-1 overflow-hidden" />
            {isGameOver && (
                <Suspense fallback={null}>
                    <VictoryOverlay
                        winner={winner}
                        winnerId={winnerId}
                        winnerSide={winnerSide}
                        battleSetup={battleSetup}
                        isCompact={isCompact}
                        nextLevel={nextLevel}
                        onOpenLogs={onOpenLogs}
                        rematch={rematch}
                        onReplay={onReplay}
                        onSaveReplay={onSaveReplay}
                    />
                </Suspense>
            )}
        </div>
    );
};
export default GameCanvas;
