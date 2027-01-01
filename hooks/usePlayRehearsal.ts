// ╔══════════════════════════════════════════════════════════╗
// ║  usePlayRehearsal — 選主角畫面的戰場技能試演 Hook         ║
// ║  職責：進畫面就先在舞台後方佈好試演場；點技能讓開舞台、    ║
// ║        同步有效視口給鏡頭、推進運鏡與收尾判定，收乾淨再回  ║
// ║        舞台；隱藏的那一張 3D 畫布停畫省效能。              ║
// ║  上游：components/ui/play/PlaySetup.tsx（延後載入，不進    ║
// ║        進入點）。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { BodyTypeId, Role, Skill, Team } from '../types';
import { useEngineInstance } from './useEnginePort';
import {
    enterRehearsalArena,
    exitRehearsalArena,
    stageIdleHero,
    startRehearsalCast,
    type RehearsalCast,
} from '../engine/systems/match/PlayRehearsal';
import {
    applyRehearsalCamera,
    createRehearsalCamera,
    isRehearsalCastFinished,
} from '../engine/presentation/RehearsalDirector';

const CURTAIN_FADE_MS = 200;

export interface PlayRehearsalView {
    /** 正在真戰場試演（舞台透明讓開） */
    readonly rehearsing: boolean;
    /** 舞台背景挖空開啟中（含回舞台淡回的 200ms，避免邊緣跳閃） */
    readonly windowOpen: boolean;
    /** 點一招：在真戰場演完整招 */
    readonly play: (skill: Skill) => void;
    /** 切回舞台（點骰子、換職業或陣營） */
    readonly stop: () => void;
    /** 離開選主角畫面前的收尾（返回或開戰） */
    readonly exit: () => void;
}

export function usePlayRehearsal(
    setupRef: RefObject<HTMLDivElement | null>,
    stageRef: RefObject<HTMLDivElement | null>,
    role: Role,
    team: Team,
    bodyType: BodyTypeId,
    setStagePaused: (paused: boolean) => void,
): PlayRehearsalView {
    const engine = useEngineInstance();
    const [rehearsing, setRehearsing] = useState(false);
    const [windowOpen, setWindowOpen] = useState(false);

    const castRef = useRef<RehearsalCast | null>(null);
    const rafRef = useRef(0);
    const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const exitedRef = useRef(false);
    const prevKeyRef = useRef(`${team}:${role}:${bodyType}`);
    const latestRef = useRef({ role, team, bodyType, setStagePaused });
    latestRef.current = { role, team, bodyType, setStagePaused };

    const syncStageWindow = useCallback(() => {
        const setupEl = setupRef.current;
        const stageEl = stageRef.current;
        if (!setupEl || !stageEl || !engine) return;
        const rect = stageEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const vw = window.innerWidth || engine.screenW;
        const vh = window.innerHeight || engine.screenH;
        const left = Math.max(0, Math.round(rect.left));
        const top = Math.max(0, Math.round(rect.top));
        const right = Math.max(0, Math.round(rect.right));
        const bottom = Math.max(0, Math.round(rect.bottom));
        setupEl.style.setProperty('--rehearsal-l', `${left}px`);
        setupEl.style.setProperty('--rehearsal-t', `${top}px`);
        setupEl.style.setProperty('--rehearsal-r', `${right}px`);
        setupEl.style.setProperty('--rehearsal-b', `${bottom}px`);
        engine.bus.emit('UI_COMMAND', {
            type: 'SET_VIEW_INSETS',
            top,
            right: Math.max(0, vw - right),
            bottom: Math.max(0, vh - bottom),
            left,
        });
    }, [engine, setupRef, stageRef]);

    const cancelCloseTimer = useCallback(() => {
        if (closeTimerRef.current !== null) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const stopLoop = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = 0;
        }
    }, []);

    const returnToStage = useCallback((resetBoard: boolean) => {
        stopLoop();
        castRef.current = null;
        latestRef.current.setStagePaused(false);
        setRehearsing(false);
        cancelCloseTimer();
        closeTimerRef.current = setTimeout(() => {
            closeTimerRef.current = null;
            setWindowOpen(false);
            if (resetBoard && engine && engine.isRehearsal && !exitedRef.current) {
                const cur = latestRef.current;
                stageIdleHero(engine, cur.role, cur.team, cur.bodyType);
            }
        }, CURTAIN_FADE_MS);
    }, [cancelCloseTimer, engine, stopLoop]);

    // 進選主角畫面就先在舞台後方佈好試演場，點技能立刻演
    useEffect(() => {
        if (!engine) return;
        exitedRef.current = false;
        const cur = latestRef.current;
        prevKeyRef.current = `${cur.team}:${cur.role}:${cur.bodyType}`;
        enterRehearsalArena(engine, cur.role, cur.team, cur.bodyType);
        syncStageWindow();

        const stageEl = stageRef.current;
        const setupEl = setupRef.current;
        const ro = typeof ResizeObserver !== 'undefined' && stageEl ? new ResizeObserver(syncStageWindow) : null;
        if (ro && stageEl) ro.observe(stageEl);
        window.addEventListener('resize', syncStageWindow);
        setupEl?.addEventListener('scroll', syncStageWindow, { passive: true });

        return () => {
            stopLoop();
            cancelCloseTimer();
            ro?.disconnect();
            window.removeEventListener('resize', syncStageWindow);
            setupEl?.removeEventListener('scroll', syncStageWindow);
            if (!exitedRef.current) {
                exitedRef.current = true;
                exitRehearsalArena(engine);
            }
        };
    }, [cancelCloseTimer, engine, setupRef, stageRef, stopLoop, syncStageWindow]);

    // 換職業或陣營：若正在試演就回舞台，並同步更新背景場上的主角
    useEffect(() => {
        const key = `${team}:${role}:${bodyType}`;
        if (!engine || exitedRef.current || key === prevKeyRef.current) return;
        prevKeyRef.current = key;
        stopLoop();
        castRef.current = null;
        latestRef.current.setStagePaused(false);
        setRehearsing(false);
        cancelCloseTimer();
        setWindowOpen(false);
        stageIdleHero(engine, role, team, bodyType);
    }, [bodyType, cancelCloseTimer, engine, role, stopLoop, team]);

    const play = useCallback((skill: Skill) => {
        if (!engine || exitedRef.current) return;
        cancelCloseTimer();
        stopLoop();
        syncStageWindow();

        const cur = latestRef.current;
        const cast = startRehearsalCast(engine, cur.role, cur.team, cur.bodyType, skill);
        if (!cast) return;
        castRef.current = cast;

        const reducedMotion = typeof window !== 'undefined'
            && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const camera = createRehearsalCamera(engine, cast, reducedMotion);
        // 先站到起手的位置，舞台讓開那一格主角已在正中央
        if (camera) applyRehearsalCamera(engine, camera.update(0));

        setWindowOpen(true);
        setRehearsing(true);
        cur.setStagePaused(true);

        let last = performance.now();
        const step = (now: number) => {
            const active = castRef.current;
            if (!active || exitedRef.current || !engine.isRehearsal) {
                rafRef.current = 0;
                return;
            }
            if (camera) applyRehearsalCamera(engine, camera.update(Math.max(0, now - last) / 1000));
            last = now;

            if (isRehearsalCastFinished(engine, active)) {
                returnToStage(true);
                return;
            }
            rafRef.current = requestAnimationFrame(step);
        };
        rafRef.current = requestAnimationFrame(step);
    }, [cancelCloseTimer, engine, returnToStage, stopLoop, syncStageWindow]);

    const stop = useCallback(() => {
        if (!castRef.current && !rehearsing) return;
        returnToStage(true);
    }, [rehearsing, returnToStage]);

    const exit = useCallback(() => {
        if (exitedRef.current) return;
        exitedRef.current = true;
        stopLoop();
        cancelCloseTimer();
        castRef.current = null;
        latestRef.current.setStagePaused(false);
        if (engine) exitRehearsalArena(engine);
    }, [cancelCloseTimer, engine, stopLoop]);

    return { rehearsing, windowOpen, play, stop, exit };
}
