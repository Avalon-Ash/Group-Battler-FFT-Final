import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { UI_PIN, UI_PANEL_PARAM, UI_WINDOW } from '../constants';

export interface DraggableOptions {
    initialX?: number;
    initialY?: number;
    anchor?: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
    margin?: number;
    storageKey?: string;
}

export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

export function loadStoredPosition(
    storageKey: string | undefined,
    storage?: StorageLike
): { x: number; y: number; width?: number } | null {
    if (!storageKey) return null;
    try {
        const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
        if (!s) return null;
        const raw = s.getItem(storageKey);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
                return { x: parsed.x, y: parsed.y, width: typeof parsed.width === 'number' ? parsed.width : undefined };
            }
        }
    } catch {
        // Ignore storage error or corrupted JSON
    }
    return null;
}

export function saveStoredPosition(
    storageKey: string | undefined,
    pos: { x: number; y: number; width?: number },
    storage?: StorageLike
): void {
    if (!storageKey) return;
    try {
        const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
        if (!s) return;
        s.setItem(storageKey, JSON.stringify(pos));
    } catch {
        // Ignore storage error
    }
}

export function clampToolbarPosition(
    pos: { x: number; y: number },
    size: { width: number; height: number },
    viewport: { vw: number; vh: number },
    margin: number
): { x: number; y: number } {
    const slackX = viewport.vw - size.width;
    const slackY = viewport.vh - size.height;

    const effMarginX = Math.max(0, Math.min(margin, slackX / 2));
    const effMarginY = Math.max(0, Math.min(margin, slackY / 2));

    const minX = effMarginX;
    const minY = effMarginY;
    const maxX = Math.max(minX, slackX - effMarginX);
    const maxY = Math.max(minY, slackY - effMarginY);

    const clampedX = Math.min(Math.max(pos.x, minX), maxX);
    const clampedY = Math.min(Math.max(pos.y, minY), maxY);

    return { x: clampedX, y: clampedY };
}

export const useDraggable = (ref: React.RefObject<HTMLElement | null>, options: DraggableOptions = {}) => {
    const { anchor = 'top-left', margin = UI_PANEL_PARAM.DRAGGABLE_MARGIN, storageKey } = options;
    const [position, setPosition] = useState({ x: options.initialX || 0, y: options.initialY || 0 });
    const [isDragging, setIsDragging] = useState(false);
    const dragStartMouseRef = useRef({ x: 0, y: 0 });
    const dragStartElemRef = useRef({ x: 0, y: 0 });
    const currentPosRef = useRef(position);
    /** 想放的位置（還沒夾進畫面），和當時的寬度 */
    const wantedRef = useRef<{ x: number; y: number; width: number } | null>(null);
    const capturedTargetRef = useRef<Element | null>(null);
    const pointerIdRef = useRef<number | null>(null);

    useEffect(() => {
        if (!isDragging) {
            currentPosRef.current = position;
        }
    }, [position, isDragging]);

    /** 把想放的位置夾進畫面。置中的列寬度變了（選工具後多一排設定）以中心為準，剛按的按鈕才不會從手指底下移走 */
    const settle = useCallback(() => {
        const el = ref.current;
        const wanted = wantedRef.current;
        if (!el || !wanted) return;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;

        const vw = typeof window !== 'undefined' ? window.innerWidth : UI_PIN.FALLBACK_VIEWPORT.w;
        const vh = typeof window !== 'undefined' ? window.innerHeight : UI_PIN.FALLBACK_VIEWPORT.h;
        const shift = anchor.includes('center') ? (wanted.width - rect.width) / 2 : 0;

        const clamped = clampToolbarPosition(
            { x: wanted.x + shift, y: wanted.y },
            { width: rect.width, height: rect.height },
            { vw, vh },
            margin
        );

        if (clamped.x !== currentPosRef.current.x || clamped.y !== currentPosRef.current.y) {
            currentPosRef.current = clamped;
            el.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`; // 同一幀就到位，不等 React 重畫
            setPosition(clamped);
        }
    }, [anchor, margin, ref]);

    // 位置每次都從「拖過存下來的，沒有就用錨點」重新算，再夾進畫面；夾過的結果不存，手機轉向、視窗變回原來大小才回得來
    useEffect(() => {
        const place = () => {
            const el = ref.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const vw = typeof window !== 'undefined' ? window.innerWidth : UI_PIN.FALLBACK_VIEWPORT.w;
            const vh = typeof window !== 'undefined' ? window.innerHeight : UI_PIN.FALLBACK_VIEWPORT.h;

            const loadedPos = loadStoredPosition(storageKey);

            const elementW = rect.width || UI_PIN.FALLBACK_SIZE.w;
            const elementH = rect.height || UI_PIN.FALLBACK_SIZE.h;

            let x = margin;
            let y = margin;
            if (loadedPos) {
                x = loadedPos.x;
                y = loadedPos.y;
            } else {
                if (anchor.includes('center')) x = (vw / 2) - (elementW / 2);
                if (anchor.includes('right')) x = vw - elementW - margin;
                // 手機橫放很矮：貼低一點，把高度留給戰場與視窗
                if (anchor.includes('bottom')) y = vh - elementH - (vh > UI_WINDOW.SHEET_LANDSCAPE_MAX_HEIGHT ? margin * 2 : margin);
                if (options.initialX !== undefined) x = options.initialX;
                if (options.initialY !== undefined) y = options.initialY;
            }

            wantedRef.current = { x, y, width: loadedPos?.width ?? elementW };
            settle();
        };
        const raf = requestAnimationFrame(place);
        window.addEventListener('resize', place);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', place);
        };
    }, [anchor, margin, options.initialX, options.initialY, ref, settle, storageKey]);

    // Settle again on element resize or when shown
    useEffect(() => {
        if (!ref.current || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(settle);
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [settle, ref]);

    useLayoutEffect(() => {
        if (isDragging && ref.current) {
            ref.current.style.transform = `translate3d(${currentPosRef.current.x}px, ${currentPosRef.current.y}px, 0)`;
        }
    });

    const handlePointerDown = (e: React.PointerEvent) => {
        const target = e.target as HTMLElement;
        if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(target.tagName)) return;
        setIsDragging(true);
        dragStartMouseRef.current = { x: e.clientX, y: e.clientY };
        dragStartElemRef.current = currentPosRef.current;
        if (ref.current) ref.current.style.transition = 'none';

        try {
            (e.target as Element).setPointerCapture(e.pointerId);
            capturedTargetRef.current = e.target as Element;
            pointerIdRef.current = e.pointerId;
        } catch {
            // Ignore capture failure
        }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isDragging || !ref.current) return;
        const dx = e.clientX - dragStartMouseRef.current.x;
        const dy = e.clientY - dragStartMouseRef.current.y;
        const newPos = {
            x: dragStartElemRef.current.x + dx,
            y: dragStartElemRef.current.y + dy
        };
        currentPosRef.current = newPos;
        wantedRef.current = { ...newPos, width: ref.current.offsetWidth };
        ref.current.style.transform = `translate3d(${newPos.x}px, ${newPos.y}px, 0)`;
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (isDragging) {
            setIsDragging(false);
            if (capturedTargetRef.current && pointerIdRef.current !== null) {
                try {
                    capturedTargetRef.current.releasePointerCapture(pointerIdRef.current);
                } catch {
                    // Ignore release failure
                }
                capturedTargetRef.current = null;
                pointerIdRef.current = null;
            }
            if (ref.current) ref.current.style.transition = '';
            setPosition(currentPosRef.current);
            settle();

            saveStoredPosition(storageKey, { ...currentPosRef.current, width: ref.current?.offsetWidth });
        }
    };

    return {
        position,
        isDragging,
        dragHandlers: {
            onPointerDown: handlePointerDown,
            onPointerMove: handlePointerMove,
            onPointerUp: handlePointerUp,
            onPointerCancel: handlePointerUp,
        },
        style: {
            position: 'fixed' as const,
            left: 0,
            top: 0,
            transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
            touchAction: 'none' as const,
            userSelect: 'none' as const,
        }
    };
};