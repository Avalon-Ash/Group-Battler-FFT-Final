
import { useRef, useEffect, MutableRefObject } from 'react';
import { GameEngine } from '../engine/game';
import { GameRenderer } from '../engine/renderer';
import { getRenderDpr, getDefaultQualityGovernor } from '../engine/renderers/RenderQuality';
import { GAME_LOOP_PARAM } from '../constants';
import { planFixedSteps, effectiveTimeScale } from '../engine/core/FixedStep';
import { stepSimulation } from '../engine/core/Replay';
import { loopTiming } from '../engine/core/LoopTiming';

export const useGameLoop = (
    engine: GameEngine,
    canvasRef: MutableRefObject<HTMLCanvasElement | null>,
    wrapperRef: MutableRefObject<HTMLDivElement | null>,
    rendererRef: MutableRefObject<GameRenderer | null>,
    onDraw: (ctx: CanvasRenderingContext2D, fps: number) => void,
    onResize: (logicalWidth: number, logicalHeight: number) => void,
    cameraRef?: MutableRefObject<{ x: number; y: number; zoom: number }> // 新增攝像機引用傳遞
) => {
    const fpsRef = useRef(60);
    const frameRef = useRef<number>(0);
    const isMountedRef = useRef(true);
    const resizeTimerRef = useRef<number | null>(null);
    const realTimeRef = useRef(0); // Add strict monotonic real time tracking
    
    const drawCallbackRef = useRef(onDraw);
    const resizeCallbackRef = useRef(onResize);

    useEffect(() => {
        drawCallbackRef.current = onDraw;
        resizeCallbackRef.current = onResize;
    }, [onDraw, onResize]);

    useEffect(() => {
        isMountedRef.current = true;
        if (!wrapperRef.current || !canvasRef.current) return;
        
        const resizeObserver = new ResizeObserver((entries) => {
            if (!isMountedRef.current) return;

            window.requestAnimationFrame(() => {
                if (!isMountedRef.current || !canvasRef.current || !entries[0]) return;

                const { width, height } = entries[0].contentRect;
                const dpr = getRenderDpr();
                const logicalW = Math.floor(width);
                const logicalH = Math.floor(height);
                const physicalW = Math.floor(width * dpr);
                const physicalH = Math.floor(height * dpr);

                if (logicalW === 0 || logicalH === 0) return;

                // Sync Viewport to Engine via UICommand
                engine.bus.emit('UI_COMMAND', { type: 'SET_VIEWPORT', width: logicalW, height: logicalH });

                if (canvasRef.current.width !== physicalW || canvasRef.current.height !== physicalH) {
                    canvasRef.current.width = physicalW;
                    canvasRef.current.height = physicalH;
                    canvasRef.current.style.width = `${logicalW}px`;
                    canvasRef.current.style.height = `${logicalH}px`;

                    if (resizeTimerRef.current) window.clearTimeout(resizeTimerRef.current);
                    resizeTimerRef.current = window.setTimeout(() => {
                        if (isMountedRef.current) {
                            resizeCallbackRef.current(logicalW, logicalH);
                        }
                    }, GAME_LOOP_PARAM.RESIZE_DEBOUNCE_MS);
                }
            });
        });
        
        resizeObserver.observe(wrapperRef.current);

        return () => {
            isMountedRef.current = false;
            resizeObserver.disconnect();
            if (resizeTimerRef.current) window.clearTimeout(resizeTimerRef.current);
            cancelAnimationFrame(frameRef.current);
        };
    }, [wrapperRef, canvasRef, engine]);

    useEffect(() => {
        let lastTime = 0;
        let acc = 0;
        const step = 1000 / GAME_LOOP_PARAM.SIM_HZ;
        let frameCount = 0;
        let lastFpsTime = 0;
        let lastDpr = getRenderDpr();
        // 試演待機（舞台蓋在主畫布上面、模擬停著）：同步幾幀讓 3D 場景備妥後停畫，避免手機同時跑兩張 3D 畫布
        let idleRehearsalFrames = 0;
        let lastRehearsalSig = '';
        const REHEARSAL_WARM_FRAMES = 3;

        const loop = (t: number) => {
            if (!isMountedRef.current) return;

            if (!canvasRef.current || !rendererRef.current) {
                frameRef.current = requestAnimationFrame(loop);
                return;
            }
            // 3D 世界畫在這張畫布下面：它是透明的，只畫疊層
            const ctx = canvasRef.current.getContext('2d');
            if (!ctx) {
                frameRef.current = requestAnimationFrame(loop);
                return;
            }

            if (!lastTime) lastTime = t;
            const dt = t - lastTime;
            lastTime = t;

            // Main-thread work time of this frame (vsync independent) feeds the quality governor's upgrade decision.
            const workStart = performance.now();

            // Increment Real Time strictly by dt
            realTimeRef.current += dt / 1000;

            frameCount++;
            if (t - lastFpsTime >= 1000) {
                fpsRef.current = frameCount;
                frameCount = 0;
                lastFpsTime = t;

                // 每秒檢查一次 getRenderDpr() 是否變動，變動則重設畫布實體尺寸
                const currentDpr = getRenderDpr();
                if (currentDpr !== lastDpr && canvasRef.current && wrapperRef.current) {
                    lastDpr = currentDpr;
                    const logicalW = Math.floor(wrapperRef.current.clientWidth);
                    const logicalH = Math.floor(wrapperRef.current.clientHeight);
                    const physicalW = Math.floor(logicalW * currentDpr);
                    const physicalH = Math.floor(logicalH * currentDpr);

                    if (logicalW > 0 && logicalH > 0 && (canvasRef.current.width !== physicalW || canvasRef.current.height !== physicalH)) {
                        canvasRef.current.width = physicalW;
                        canvasRef.current.height = physicalH;
                        canvasRef.current.style.width = `${logicalW}px`;
                        canvasRef.current.style.height = `${logicalH}px`;
                        // 邏輯尺寸沒變，鏡頭不動（這裡重新置中會讓自動畫質一切換鏡頭就跳回全圖）
                        engine.bus.emit('UI_COMMAND', { type: 'SET_VIEWPORT', width: logicalW, height: logicalH });
                    }
                }
            }

            // 對局流程（契約 R2）用真實時間推進：每個畫面一次，在模擬步進之前（它這一幀開戰的話，下面就開始跑）
            engine.matchFlow?.update(dt / 1000);

            const timing = loopTiming.enabled;
            const simStart = timing ? performance.now() : 0;
            if (engine.isRunning) {
                // 固定步長：倍率只決定跑幾個 tick，每個 tick 的 dt 都一樣（engine/core/FixedStep.ts）。
                // 倍率在 tick 裡緩動（TimeSystem），這一幀讀到的倍率套用到整幀，變化下一幀才反映。瞄準中另外放慢（ADR 0025）。
                const plan = planFixedSteps(acc, dt, effectiveTimeScale(engine.state), step, GAME_LOOP_PARAM.MAX_TICKS_PER_FRAME);
                acc = plan.acc;
                for (let i = 0; i < plan.ticks && engine.isRunning; i++) {
                    // 模擬前進的唯一入口：步長在它裡面決定；回放中它先餵到期的紀錄（engine/core/Replay.ts）
                    stepSimulation(engine, engine.commands.replay);
                }
            }
            
            // 畫面插值（契約 R1）：累加餘量／步長＝這一幀落在最後一個 tick 之後多遠。沒在跑或暫停時畫最新狀態（1）
            const interpAlpha = engine.isRunning && effectiveTimeScale(engine.state) > 0 ? acc / step : 1;
            const rehearsalIdle = engine.isRehearsal && !engine.isRunning;
            if (rehearsalIdle) {
                const sig = `${engine.mapVersion}:${engine.agents.length}:${engine.agents[0]?.role ?? ''}:${engine.agents[0]?.team ?? ''}`;
                if (sig !== lastRehearsalSig) {
                    lastRehearsalSig = sig;
                    idleRehearsalFrames = 0;
                }
            } else {
                idleRehearsalFrames = 0;
            }
            if (!rehearsalIdle || idleRehearsalFrames < REHEARSAL_WARM_FRAMES) {
                if (rehearsalIdle) idleRehearsalFrames++;
                // Renderer update now handles time splitting internally using Engine state
                const drawStart = timing ? performance.now() : 0;
                rendererRef.current.update(dt / 1000, engine, cameraRef, interpAlpha);
                drawCallbackRef.current(ctx, fpsRef.current);
                const drawEnd = performance.now();
                if (timing) loopTiming.addFrame(drawStart - simStart, drawEnd - drawStart);

                if (dt > 0 && (typeof document === 'undefined' || !document.hidden)) {
                    getDefaultQualityGovernor().feedFrame(dt, undefined, drawEnd - workStart);
                }
            }

            frameRef.current = requestAnimationFrame(loop);
        };

        frameRef.current = requestAnimationFrame(loop);
        
        return () => {
            cancelAnimationFrame(frameRef.current);
        };
    }, [engine, canvasRef, rendererRef, cameraRef]);

    return { fpsRef };
};
