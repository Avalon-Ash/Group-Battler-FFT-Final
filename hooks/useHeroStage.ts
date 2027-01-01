import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { HeroStage } from '../engine/render3d/preview/HeroStage';
import type { Skill } from '../types';

export interface HeroStageView {
    /** 第一批角色出來了沒有；開不起來就一直是 false，其餘介面照常用 */
    readonly ready: boolean;
    /** 演一次這一招的出手動作 */
    readonly play: (skill: Skill) => void;
    /** 隱藏舞台時暫停小畫布重繪，回到舞台時恢復 */
    readonly setPaused: (paused: boolean) => void;
}

/** 在 host 裡放 3D 角色（型錄檔名，前面的站後面） */
export function useHeroStage(host: RefObject<HTMLElement | null>, files: readonly string[]): HeroStageView {
    const stage = useRef<HeroStage | null>(null);
    const wanted = useRef(files);
    const pausedRef = useRef(false);
    const [ready, setReady] = useState(false);
    const key = files.join();

    useEffect(() => {
        let gone = false;
        // three 在延後載入的那一包，不進啟動要抓的檔
        void import('../engine/render3d/preview/HeroStage').then(async ({ createHeroStage }) => {
            if (gone || !host.current) return;
            stage.current = createHeroStage(host.current, matchMedia('(prefers-reduced-motion: reduce)').matches);
            if (pausedRef.current) stage.current.setPaused(true);
            if (await stage.current.show(wanted.current) && !gone) setReady(true);
        }).catch((error: unknown) => console.warn('[useHeroStage]', error));
        return () => {
            gone = true;
            stage.current?.dispose();
            stage.current = null;
        };
    }, [host]);

    useEffect(() => {
        wanted.current = files;
        void stage.current?.show(files).then((shown) => { if (shown) setReady(true); });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- key 就是 files 的內容
    }, [key]);

    const play = useCallback((skill: Skill) => stage.current?.play(skill), []);
    const setPaused = useCallback((paused: boolean) => {
        pausedRef.current = paused;
        stage.current?.setPaused(paused);
    }, []);
    return { ready, play, setPaused };
}
