import type { Skill } from '../../types';

export interface SkillDbView {
    readonly skills: readonly Skill[];
    readonly totalCount: number;
}
