// 元件拿去當 effect 依賴的指令物件，重繪之間要是同一個參考（稽核書 C2.11）。
// 沒有 DOM 測試環境：用 react-dom/server，render 階段改一次 state 讓同一個元件重繪。
import { describe, it, expect } from 'vitest';
import { createElement, useState, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useWindowActions } from '../hooks/useWindowStore';
import { EngineProvider, useCommands } from '../hooks/useEnginePort';
import type { GameEngine } from '../engine/game';

function acrossRenders<T>(useHook: () => T, wrap: (el: ReactElement) => ReactElement = (el) => el): T[] {
    const seen: T[] = [];
    const Probe = () => {
        const [renders, setRenders] = useState(0);
        seen.push(useHook());
        if (renders === 0) setRenders(1);
        return null;
    };
    renderToStaticMarkup(wrap(createElement(Probe)));
    return seen;
}

describe('hook results used as effect dependencies', () => {
    it('useWindowActions returns the same object', () => {
        const [first, second] = acrossRenders(useWindowActions);
        expect(second).toBeDefined();
        expect(second).toBe(first);
    });

    it('useCommands returns the same object for the same engine', () => {
        const engine = { bus: { emit: () => undefined } } as unknown as GameEngine;
        const [first, second] = acrossRenders(useCommands, (el) => createElement(EngineProvider, { engine, children: el }));
        expect(second).toBeDefined();
        expect(second).toBe(first);
    });
});
