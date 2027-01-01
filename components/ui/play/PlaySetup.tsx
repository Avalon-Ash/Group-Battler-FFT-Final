import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Role, Team } from '../../../types';
import type { BodyTypeId, PlayHero } from '../../../types';
import { Popover } from 'radix-ui';
import { TEAM_COLORS, UI_Z } from '../../../constants';
import { ROLE_OPTIONS, SKILL_TAG_LABEL, TEAM_LABEL } from '../../../data/ui/labels/l3';
import { HeroBackdrop } from './HeroBackdrop';
import { SkillTipBody } from './SkillTipBody';
import { PLAY_TEXT } from '../../../data/ui/labels/play';
import { PLAY_DEFAULT_TEAM, playLoadoutOptions } from '../../../engine/systems/ui/views/play';
import { selectSkillDbView } from '../../../engine/systems/ui/views/l4';
import { useView } from '../../../hooks/useEnginePort';
import { useHeroStage } from '../../../hooks/useHeroStage';
import { usePlayRehearsal } from '../../../hooks/usePlayRehearsal';
import { heroFacePath } from '../../../data/ui/heroArt';
import { UNIT_MODEL_FILES } from '../../../data/units/appearance/unitModels';
import { BODY_TYPE_PROFILE } from '../../../data/units/appearance/bodyTypes';
import { Button, IconButton, Segmented } from '../primitives';
import { SkillIcon } from '../../inspector/parts/SkillIcon';
import { Icons } from '../icons';
import { isCoarsePointer, readQuickCast, writeQuickCast, readShowSafeFrame, writeShowSafeFrame } from './playPrefs';

/**
 * 選主角畫面（PLAY P4，docs/plans/play-mode.md；排版是使用者 2027-01-01 選的 MOBA 版）：主角站一邊（戰場上的 3D 模型，播待機；看哪一招就演那一招的出手動作）、下面一排頭像換職業；
 * 四類技能各一列圖示，骰子＝隨機（照一般生成抽）；說明一次只顯示一招，開戰鈕留在底部。
 * 其他設定收在右上角的選項鈕。排法在 index.css 的 .play-setup。
 */
export interface PlaySetupProps {
    isCompact?: boolean;
    onStart: (hero: PlayHero) => void;
    onCancel: () => void;
}

/** 性別是開場隨機抽的，兩個都畫；第一個站後面 */
const BODIES = (Object.keys(BODY_TYPE_PROFILE) as BodyTypeId[]).filter((b) => BODY_TYPE_PROFILE[b].enabled);
/** 職業頭像用哪一個性別 */
const FACE_BODY: BodyTypeId = 'FEMALE';
const POPOVER_GAP_PX = 8;
/** 滑鼠停在技能圖示上多久才演那一招 */
const ACT_DWELL_MS = 180;
/** 技能槽的「隨機」選項值（PlayHero.skillIds 該槽為 undefined） */
const RANDOM = '';

export const PlaySetup: React.FC<PlaySetupProps> = ({ isCompact, onStart, onCancel }) => {
    const db = useView(selectSkillDbView)?.skills;
    const [team, setTeam] = useState<Team>(PLAY_DEFAULT_TEAM);
    const [role, setRole] = useState<Role>(Role.WARRIOR);
    // 兩隊同職業能帶的技能不同：選過的技能照陣營＋職業各記一份
    const [picks, setPicks] = useState<Readonly<Record<string, readonly string[]>>>({});
    const pickKey = `${team}:${role}`;
    const [quickCast, setQuickCast] = useState<boolean>(() => readQuickCast());
    const slots = useMemo(() => (db ? playLoadoutOptions(db, role, team) : []), [db, role, team]);
    const chosen = picks[pickKey] ?? slots.map(() => RANDOM);

    /** 說明顯示哪一格：最後點的那一列；滑鼠移到圖示上時先看那一招 */
    const [focusSlot, setFocusSlot] = useState(0);
    const [preview, setPreview] = useState<{ readonly slot: number; readonly id: string } | null>(null);
    const shown = preview ?? { slot: focusSlot, id: chosen[focusSlot] ?? RANDOM };
    const shownSlot = slots.find((s) => s.slot === shown.slot);
    const shownTip = shownSlot?.skills.find((k) => k.id === shown.id)?.tip;
    /** 每一列都用同樣的欄數，圖示上下才對得齊 */
    const columns = Math.max(0, ...slots.map((s) => s.skills.length)) + 1;
    const setup = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const models = BODIES.map((body) => UNIT_MODEL_FILES[team][role][body]).filter((file) => file !== undefined);
    const hero = useHeroStage(stage, models);
    const heroBody = BODIES[BODIES.length - 1] ?? FACE_BODY;
    const rehearsal = usePlayRehearsal(setup, stage, role, team, heroBody, hero.setPaused);
    const art = (path: string) => `${import.meta.env.BASE_URL}${path}`;

    const actStage = (id: string) => {
        if (rehearsal.rehearsing) return;
        const skill = db?.find((s) => s.id === id);
        if (skill) hero.play(skill);
    };
    /** 滑鼠停在圖示上一下才演，掃過一排不會每招都抽一下 */
    const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(dwell.current), []);
    const look = (slot: number, id: string) => {
        setPreview({ slot, id });
        clearTimeout(dwell.current);
        dwell.current = setTimeout(() => actStage(id), ACT_DWELL_MS);
    };
    const unlook = () => {
        setPreview(null);
        clearTimeout(dwell.current);
    };

    const setSlot = (slot: number, value: string) => {
        const next = [...chosen];
        next[slot] = value;
        setFocusSlot(slot);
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
    const cancel = () => { rehearsal.exit(); onCancel(); };
    const start = () => { rehearsal.exit(); onStart({ role, team, skillIds: chosen.map((id) => (id === RANDOM ? undefined : id)) }); };

    const option = (slot: number, id: string, label: string, icon: React.ReactNode) => {
        const selected = (chosen[slot] ?? RANDOM) === id;
        return (
            <IconButton
                key={id}
                data-testid={`play-slot-${slot}-${id || 'random'}`}
                label={label}
                size="auto"
                variant="ghost"
                aria-pressed={selected}
                className="play-pick"
                onClick={() => {
                    clearTimeout(dwell.current);
                    setSlot(slot, id);
                    if (id === RANDOM) {
                        rehearsal.stop();
                    } else {
                        const skill = db?.find((s) => s.id === id);
                        if (skill) rehearsal.play(skill);
                    }
                }}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') look(slot, id); }}
                onPointerLeave={unlook}
            >
                {icon}
                {selected && <Icons.Check aria-hidden className="play-pick-check" />}
            </IconButton>
        );
    };

    const toggleRow = (testId: string, label: string, hint: string, on: boolean, toggle: () => void) => (
        <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
                <span className="ui-heading text-ui-label text-fg-primary block">{label}</span>
                <span className="text-ui-label text-fg-muted block">{hint}</span>
            </div>
            <Button data-testid={testId} aria-label={label} aria-pressed={on} variant={on ? 'primary' : 'secondary'} onClick={toggle}>
                <span>{on ? PLAY_TEXT.QUICK_CAST_ON : PLAY_TEXT.QUICK_CAST_OFF}</span>
            </Button>
        </div>
    );

    return (
        <div
            ref={setup}
            data-testid="play-setup"
            data-compact={isCompact === true}
            data-rehearsing={rehearsal.rehearsing}
            data-rehearsal-window={rehearsal.windowOpen}
            className="play-setup play-type pointer-events-auto absolute inset-0 overflow-y-auto"
            style={{ zIndex: UI_Z.OVERLAY }}
        >
            <header className="play-setup-head">
                <IconButton data-testid="play-cancel-btn" label={PLAY_TEXT.CANCEL} onClick={cancel}>
                    <Icons.DirectionLeft className="h-5 w-5" />
                </IconButton>
                <h2 className="play-setup-title ui-heading">{PLAY_TEXT.SETUP_TITLE}</h2>
                <Segmented
                    className="play-teams"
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
                <Popover.Root>
                    <Popover.Trigger asChild>
                        <IconButton data-testid="play-options-btn" label={PLAY_TEXT.OPTIONS}>
                            <Icons.Options className="h-5 w-5" />
                        </IconButton>
                    </Popover.Trigger>
                    <Popover.Portal>
                        <Popover.Content align="end" sideOffset={POPOVER_GAP_PX} collisionPadding={POPOVER_GAP_PX} className="play-type shell shell-popover mat-blur rounded-ui-card flex w-80 flex-col gap-3 p-4" style={{ zIndex: UI_Z.POPOVER, maxWidth: 'var(--radix-popover-content-available-width)' }}>
                            {!isCoarsePointer() && toggleRow('play-quickcast-toggle', PLAY_TEXT.QUICK_CAST, PLAY_TEXT.QUICK_CAST_HINT, quickCast, toggleQuickCast)}
                            {toggleRow('play-safeframe-toggle', PLAY_TEXT.SAFE_FRAME, PLAY_TEXT.SAFE_FRAME_HINT, showSafeFrame, toggleSafeFrame)}
                        </Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
            </header>

            <div ref={stage} aria-hidden data-testid="play-setup-stage" data-ready={hero.ready} className="play-setup-stage">
                <HeroBackdrop />
            </div>

            <div aria-hidden className="play-rehearsal-frame" />

            <div role="group" aria-label={PLAY_TEXT.ROLE_ARIA} className="play-setup-roles">
                {ROLE_OPTIONS.map(({ value, label }) => (
                    <Button key={value} data-testid={`play-role-${value}`} size="auto" variant="ghost" aria-pressed={role === value} className="play-role" onClick={() => setRole(value)}>
                        <img src={art(heroFacePath(team, value, FACE_BODY))} alt="" draggable={false} className="play-role-face" />
                        <span>{label}</span>
                    </Button>
                ))}
            </div>

            <div className="play-setup-slots" style={{ '--play-columns': columns } as React.CSSProperties}>
                <h3 className="play-setup-subtitle ui-heading">{PLAY_TEXT.SKILLS}</h3>
                {slots.map((s) => (
                    <div key={s.slot} role="group" aria-label={`${SKILL_TAG_LABEL[s.tag]}技能`} data-testid={`play-slot-${s.slot}`} data-focus={shown.slot === s.slot} className="play-setup-row">
                        <span className="play-setup-tag">{SKILL_TAG_LABEL[s.tag]}</span>
                        {option(s.slot, RANDOM, PLAY_TEXT.RANDOM, <Icons.Dice className="play-pick-dice" />)}
                        {s.skills.map((k) => option(s.slot, k.id, k.name, <SkillIcon skill={k} className="play-pick-icon h-full w-full" />))}
                    </div>
                ))}
            </div>

            <div key={shown.id} data-testid="play-slot-tip" className="play-setup-tip">
                {shownSlot && <span className="play-tip-tag">{SKILL_TAG_LABEL[shownSlot.tag]}</span>}
                <span className="play-tip-name font-bold">{shownTip?.name ?? PLAY_TEXT.RANDOM}</span>
                {shownTip ? <SkillTipBody tip={shownTip} /> : <span className="play-random-hint">{PLAY_TEXT.RANDOM_HINT}</span>}
            </div>

            <div className="play-setup-actions">
                <Button data-testid="play-start-btn" variant="primary" size="auto" onClick={start} className="play-setup-start">
                    <Icons.RoleWarrior aria-hidden className="h-6 w-6" />
                    <span>{PLAY_TEXT.START}</span>
                </Button>
            </div>
        </div>
    );
};
