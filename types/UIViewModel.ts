import { Team, Role, AnimState, Skill, LogEntry } from '../types';

/**
 * Read-only snapshot of an Agent for UI rendering.
 */
export interface AgentView {
    readonly id: string;
    readonly team: Team;
    readonly role: Role;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly shield: number;
    readonly q: number;
    readonly r: number;
    readonly animState: AnimState;
    readonly isDead: boolean;
    readonly targetId?: string;
    readonly targetHex?: { q: number; r: number };
    readonly currentCastSkill?: Skill | null;
    readonly castProgress?: number;
    readonly skills: readonly Skill[];
}

/**
 * Read-only snapshot of Combat and System Logs.
 */
export interface LogView {
    readonly logs: readonly LogEntry[];
    readonly totalCount: number;
    /** 最後一筆的編號：滿 MAX_LOGS 之後陣列與筆數都不再變，靠它看出有新紀錄 */
    readonly lastId: string | null;
}
