// 告訴引擎地圖工具列在畫面上哪裡，畫布上緣的警告（SUDDEN DEATH、LAST STAND）才避得開它。
// 只送位置，不影響鏡頭（鏡頭用的是 useViewInsets 的 SET_VIEW_INSETS）。

import { useEffect, type RefObject } from 'react';
import { useCommands } from './useEnginePort';

/** @param position useDraggable 算好的左上角；大小直接量元素（選了部署工具會多一排設定） */
export function useTopBarReport(ref: RefObject<HTMLElement | null>, { x, y }: { x: number; y: number }): void {
    const { send } = useCommands();
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const report = () => send({ type: 'SET_TOP_BAR', bar: { left: x, top: y, right: x + el.offsetWidth, bottom: y + el.offsetHeight } });
        report();
        const observer = new ResizeObserver(report);
        observer.observe(el);
        return () => observer.disconnect();
    }, [ref, send, x, y]);
    useEffect(() => () => send({ type: 'SET_TOP_BAR', bar: null }), [send]);
}
