import React, { useMemo, useState } from 'react';
import { Role, Team } from '../../../types';
import type { PlayHero } from '../../../types';
import { UI_Z } from '../../../constants';
import { ROLE_OPTIONS, SKILL_TAG_LABEL, TEAM_LABEL } from '../../../data/ui/labels/l3';
import { PLAY_PARAM, TEAM_COLORS } from '../../../constants';
import { SkillTipBody } from './SkillTipBody';
import { PLAY_TEXT } from '../../../data/ui/labels/play';
import { PLAY_DEFAULT_TEAM, playLoadoutOptions } from '../../../engine/systems/ui/views/play';
import { selectSkillDbView } from '../../../engine/systems/ui/views/l4';
import { useView } from '../../../hooks/useEnginePort';
import { Button, Combobox, Segmented } from '../primitives';
import { Icons } from '../icons';
import { cn } from '../primitives/cn';
import { isCoarsePointer, readPace, writePace, readQuickCast, writeQuickCast, readShowSafeFrame, writeShowSafeFrame } from './playPrefs';

/** 選主角畫面（PLAY P4，docs/plans/play-mode.md）：陣營＋職業＋四個技能槽，「隨機」＝照一般生成抽。 */
export interface PlaySetupProps {
    isCompact?: boolean;
    onStart: (hero: PlayHero) => void;
    onCancel: () => void;
}

const ROLE_ICON: Readonly<Record<Role, React.ComponentType<{ className?: string }>>> = {
    [Role.TANK]: Icons.RoleTank,
    [Role.WARRIOR]: Icons.RoleWarrior,
    [Role.RANGER]: Icons.RoleRanger,
    [Role.MAGE]: Icons.RoleMage,
    [Role.SUPPORT]: Icons.RoleSupport,
};
/** 技能槽的「隨機」選項值（PlayHero.skillIds 該槽為 undefined） */
const RANDOM = '';

export const PlaySetup: React.FC<PlaySetupProps> = ({ isCompact, onStart, onCancel }) => {
    const db = useView(selectSkillDbView)?.skills;
    const [team, setTeam] = useState<Team>(PLAY_DEFAULT_TEAM);
    const [role, setRole] = useState<Role>(Role.WARRIOR);
    // 兩隊同職業能帶的技能不同：選過的技能照陣營＋職業各記一份
    const [picks, setPicks] = useState<Readonly<Record<string, readonly string[]>>>({});
    const pickKey = `${team}:${role}`;
    const [pace, setPace] = useState<number>(() => readPace());
    const [quickCast, setQuickCast] = useState<boolean>(() => readQuickCast());
    const slots = useMemo(() => (db ? playLoadoutOptions(db, role, team) : []), [db, role, team]);
    const chosen = picks[pickKey] ?? slots.map(() => RANDOM);

    const setSlot = (slot: number, value: string) => {
        const next = [...chosen];
        next[slot] = value;
        setPicks((p) => ({ ...p, [pickKey]: next }));
    };
    const [showSafeFrame, setShowSafeFrame] = useState<boolean>(() => readShowSafeFrame());
    const toggleSafeFrame = () => {
        const next = !showSafeFrame;
        writeShowSafeFrame(next);
        setShowSafeFrame(next);
    };
    const toggleQuickCast = () => {
        const next = !quickCast;
        writeQuickCast(next);
        setQuickCast(next);
    };
    const start = () => onStart({ role, team, pace, skillIds: chosen.map((id) => (id === RANDOM ? undefined : id)) });

    return (
        <div
            data-testid="play-setup"
            className="pointer-events-auto absolute inset-0 flex overflow-y-auto ui-scrim mat-blur"
            style={{ zIndex: UI_Z.OVERLAY }}
        >
            <div className={cn('play-setup-panel shell shell-window rounded-ui-window m-auto flex w-full max-w-lg flex-col', isCompact ? '[--play-setup-pad:20px] gap-3' : '[--play-setup-pad:32px] gap-5')}>
                <header className="play-setup-head space-y-1 text-center">
                    <span className="ui-heading text-ui-label text-fg-muted block">{PLAY_TEXT.SETUP_KICKER}</span>
                    <h2 className="ui-heading text-ui-title text-fg-primary">{PLAY_TEXT.SETUP_TITLE}</h2>
                </header>

                <Segmented
                    className="play-setup-teams self-center"
                    ariaLabel={PLAY_TEXT.TEAM_ARIA}
                    value={String(team)}
                    onValueChange={(v) => setTeam(Number(v) as Team)}
                    options={[Team.BLUE, Team.RED].map((value) => ({
                        value: String(value),
                        label: TEAM_LABEL[value],
                        icon: <span aria-hidden className="h-2 w-2 rounded-ui-pill" style={{ background: TEAM_COLORS[value].primary }} />,
                        testId: `play-team-${value}`,
                    }))}
                />

                <Segmented
                    className="play-setup-roles self-center"
                    ariaLabel={PLAY_TEXT.ROLE_ARIA}
                    value={role}
                    onValueChange={(v) => { if (v) setRole(v as Role); }}
                    options={ROLE_OPTIONS.map(({ value, label }) => {
                        const Icon = ROLE_ICON[value];
                        return { value, label, title: label, icon: <Icon className="play-role-icon h-4 w-4" />, testId: `play-role-${value}` };
                    })}
                />

                <div className="play-setup-slots flex flex-col gap-2">
                    {slots.map((s) => {
                        const tip = s.skills.find((k) => k.id === chosen[s.slot])?.tip;
                        return (
                        <div key={s.slot} className="flex flex-col gap-1">
                        <label className="flex items-center gap-3">
                            <span className="w-16 shrink-0 text-ui-label text-fg-muted">{SKILL_TAG_LABEL[s.tag]}</span>
                            <Combobox
                                data-testid={`play-slot-${s.slot}`}
                                ariaLabel={`${SKILL_TAG_LABEL[s.tag]}技能`}
                                value={chosen[s.slot] ?? RANDOM}
                                onValueChange={(v) => setSlot(s.slot, v)}
                                options={[{ value: RANDOM, label: PLAY_TEXT.RANDOM }, ...s.skills.map((k) => ({ value: k.id, label: k.name }))]}
                                size={isCompact ? 'sm' : 'md'}
                                className="min-w-0 flex-1"
                            />
                        </label>
                        {tip && <div data-testid={`play-slot-tip-${s.slot}`} className="pl-20"><SkillTipBody tip={tip} /></div>}
                        </div>
                        );
                    })}
                </div>

                <div className="play-setup-prefs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <span className="ui-heading text-ui-label text-fg-primary block">{PLAY_TEXT.PACE}</span>
                        <span className="text-ui-label text-fg-muted block">{PLAY_TEXT.PACE_HINT}</span>
                    </div>
                    <Segmented
                        ariaLabel={PLAY_TEXT.PACE_HINT}
                        value={String(pace)}
                        onValueChange={(v) => { setPace(Number(v)); writePace(Number(v)); }}
                        options={PLAY_PARAM.PACES.map((p, i) => ({ value: String(p), label: PLAY_TEXT.PACE_LABELS[i], testId: `play-pace-${p}` }))}
                    />
                </div>

                {!isCoarsePointer() && (
                    <div className="play-setup-prefs flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <span className="ui-heading text-ui-label text-fg-primary block">{PLAY_TEXT.QUICK_CAST}</span>
                            <span className="text-ui-label text-fg-muted block">{PLAY_TEXT.QUICK_CAST_HINT}</span>
                        </div>
                        <Button
                            data-testid="play-quickcast-toggle"
                            aria-label={PLAY_TEXT.QUICK_CAST}
                            aria-pressed={quickCast}
                            variant={quickCast ? 'primary' : 'secondary'}
                            size={isCompact ? 'sm' : 'md'}
                            onClick={toggleQuickCast}
                        >
                            <span>{quickCast ? PLAY_TEXT.QUICK_CAST_ON : PLAY_TEXT.QUICK_CAST_OFF}</span>
                        </Button>
                    </div>
                )}

                <div className="play-setup-prefs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <span className="ui-heading text-ui-label text-fg-primary block">{PLAY_TEXT.SAFE_FRAME}</span>
                        <span className="text-ui-label text-fg-muted block">{PLAY_TEXT.SAFE_FRAME_HINT}</span>
                    </div>
                    <Button
                        data-testid="play-safeframe-toggle"
                        aria-label={PLAY_TEXT.SAFE_FRAME}
                        aria-pressed={showSafeFrame}
                        variant={showSafeFrame ? 'primary' : 'secondary'}
                        size={isCompact ? 'sm' : 'md'}
                        onClick={toggleSafeFrame}
                    >
                        <span>{showSafeFrame ? PLAY_TEXT.QUICK_CAST_ON : PLAY_TEXT.QUICK_CAST_OFF}</span>
                    </Button>
                </div>

                <div className="play-setup-actions flex gap-3">
                    <Button data-testid="play-cancel-btn" variant="secondary" size={isCompact ? 'sm' : 'md'} onClick={onCancel} className="flex-1">
                        <Icons.Close className="h-4 w-4" />
                        <span>{PLAY_TEXT.CANCEL}</span>
                    </Button>
                    <Button data-testid="play-start-btn" variant="primary" size={isCompact ? 'sm' : 'md'} onClick={start} className="flex-1">
                        <Icons.Play className="h-4 w-4" />
                        <span>{PLAY_TEXT.START}</span>
                    </Button>
                </div>
            </div>
        </div>
    );
};

