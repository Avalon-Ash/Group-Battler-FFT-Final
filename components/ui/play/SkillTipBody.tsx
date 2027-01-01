import React from 'react';
import type { SkillTip } from '../../../data/ui/labels/skillTip';

/** 技能說明的內容：敘述一行、附帶狀態與數值一行（每一項不拆開換行） */
export const SkillTipBody: React.FC<{ tip: SkillTip; showName?: boolean }> = ({ tip, showName }) => (
    <span className="play-type play-tip-body flex max-w-xs flex-col gap-1 text-ui-label">
        {showName && <span className="text-ui-body text-fg-primary">{tip.name}</span>}
        {tip.desc && <span className="text-fg-primary">{tip.desc}</span>}
        <span className="play-tip-facts flex flex-wrap gap-x-3 text-fg-muted">
            {tip.effects.map((fact) => <span key={fact} className="play-tip-effect whitespace-nowrap">{fact}</span>)}
            {tip.stats.map((fact) => <span key={fact} className="whitespace-nowrap">{fact}</span>)}
        </span>
    </span>
);
