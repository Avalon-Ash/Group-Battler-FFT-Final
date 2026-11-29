// C1 #4：擁有權檢查看的是寫法（`+=`），不能用偽裝的累加繞過；表上也要列出真正的寫入者。
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { AGENT_FIELD_OWNERS, type AgentFieldOwnership } from '../engine/core/AgentOwnership';
import { StatusPresentationSystem } from '../engine/presentation/StatusPresentationSystem';
import { createAgentView } from '../engine/core/ViewCommands';
import { STATUS_CHANGE } from '../types';
import type { Agent } from '../engine/core/Agent';

const ROOT = path.resolve(__dirname, '..');

/** `x.f += 新值 - x.f`（或 -=）：寫成累加、實際是指派。 */
const DISGUISED_ASSIGN = /([\w.]+\.physics\.\w+)\s*[+-]=\s*[^;]*-\s*\1\b/;

describe('C1 #4 擁有權', () => {
    it('只准累加的模組沒有把指派寫成累加', () => {
        const files = AGENT_FIELD_OWNERS.physics!.accumulators!;
        const offenders = files.filter((f) => DISGUISED_ASSIGN.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
        expect(offenders).toEqual([]);
    });

    it('StatusPresentationSystem 會寫 agent.view，擁有者清單要列它', () => {
        const view = createAgentView();
        const agent = { id: 'a1', view } as Agent;
        StatusPresentationSystem.process(
            { type: 'STATUS_OBSERVATION', pos: { x: 0, y: 0 }, targetId: 'a1', effectKind: 'ROOT', skillId: 's', statusResult: 'APPLIED', statusChanges: STATUS_CHANGE.DURATION },
            [agent],
        );
        expect(view.statusPresentation.effects.ROOT.duration.skillId).toBe('s');
        const own: AgentFieldOwnership = AGENT_FIELD_OWNERS.view!;
        expect(own.owners).toContain('engine/presentation/StatusPresentationSystem.ts');
    });
});
