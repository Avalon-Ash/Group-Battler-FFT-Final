import React, { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { CAMERA_PLAYER, TACTICAL_COLORS, UI_SETTINGS, UI_Z } from '../../../constants';
import type { PlayPointerPort } from '../../../hooks/useGameInput';
import { SKILL_TAG_LABEL } from '../../../data/ui/labels/l3';
import { PLAY_TEXT, skillShortLabel } from '../../../data/ui/labels/play';
import { selectHeroBar, selectManualZoom, type HeroBarView, type HeroSkillSlotView } from '../../../engine/systems/ui/views/play';
import { useCommands, useView } from '../../../hooks/useEnginePort';
import { useCompactViewport } from '../../../hooks/useCompactViewport';
import { VIEW_INSET_KIND } from '../../../hooks/useViewInsets';
import { selectHintTop } from '../../../hooks/adapters/battleAlert';
import { heroFacePath } from '../../../data/ui/heroArt';
import { IconButton, Segmented, Tooltip } from '../primitives';
import { SkillTipBody } from './SkillTipBody';
import { Icons } from '../icons';
import { SkillIcon } from '../../inspector/parts/SkillIcon';
import { cn } from '../primitives/cn';
import { isCoarsePointer, readPlayZoom, readQuickCast, readShowSafeFrame, writePlayZoom } from './playPrefs';

/**
 * PLAY 戰鬥 HUD（P5，docs/plans/play-mode.md；ADR 0026 K3、K4、0056）：主角的技能鈕（普攻沒有按鈕；快捷鍵 1～3 照位置）、停止（S）、
 * 暫停（空白鍵）；主角倒下後改成觀戰（可加速）。觸控長按看說明，放開不出招。按技能：射程 0 的直接放；Quick Cast 開著時鍵盤快捷鍵優先對
 * 游標下施放，沒有合法目標再進入瞄準（SET_AIM）；非 SELF 且未被拒收的槽也可從技能鈕拖到戰場放開施放（拖曳中
 * 透過 playPointerRef.hoverAt 更新預覽，放開由 dropSkill 決定施放／留在瞄準／取消，拖回按鈕取消），與點鈕切換
 * 瞄準並存。Esc、右鍵（useGameInput）或瞄準提示上的取消鈕取消。
 * 「能不能放」「能點誰」都讀引擎的投影（selectHeroBar），這裡不判斷。
 * 版面（使用者 2027-01-01 選的 MOBA 版）：桌機合成一塊貼在底部正中間，頭像｜技能在血條與魔條上面｜停下與暫停。
 * 手機（useCompactViewport）拆開：頭像與血魔條在左下（純色外殼），操作列在血魔條上方，技能繞著右下角、奧義最大。
 * .play-hud 在手機只有左下那一塊的高度，技能往上超出它；鏡頭與底部面板讀的遮擋也只算那一塊。
 * 排法在 index.css 的 .play-hud，尺寸讀 --ui-play-* token。
 */
export interface PlayHUDProps {
    onTogglePause: () => void;
    /** 不等打完，直接回主畫面 */
    onExit: () => void;
    /** PLAY 輸入埠（ADR 0026 K3、K4）：由 useGameInput 填入 Quick Cast 與技能鈕拖曳查詢 */
    playPointerRef?: MutableRefObject<PlayPointerPort | null>;
}

/** 觀戰時的倍率選項（在 UI_SETTINGS.TIME_SCALE 的範圍內） */
const SPECTATE_SPEEDS: readonly number[] = [UI_SETTINGS.TIME_SCALE.default, 2, 4];
/** 快捷鍵照技能鈕由左到右的位置（普攻沒有按鈕，使用者 2026-12-16），不照技能槽編號 */
const SLOT_KEYS: readonly string[] = ['1', '2', '3', '4'];
/** 技能鈕頂端的對象色帶：和戰場上瞄準時的目標圈同一組顏色（敵紅、友綠），不限對象用主角標記的金色 */
const TEAM_MARK_COLOR: Readonly<Record<HeroSkillSlotView['teams'], string>> = {
    ENEMY: TACTICAL_COLORS.TARGET_ENEMY,
    ALLY: TACTICAL_COLORS.TARGET_ALLY,
    ANY: TACTICAL_COLORS.PLAYER_MARK,
};

/** 技能因冷卻或魔力不足無法施放時，提示條顯示的毫秒數（ADR 0026） */
const CAST_BLOCK_HINT_MS = 1500;
/** 滑過技能鈕多久後出現說明（ms） */
const SKILL_TIP_DELAY_MS = 150;
const TOUCH_HOLD_MS = 420;
type CastBlockReason = 'COOLDOWN' | 'MANA';
const CAST_BLOCK_LABEL: Readonly<Record<CastBlockReason, string>> = {
    COOLDOWN: PLAY_TEXT.CAST_BLOCK_COOLDOWN,
    MANA: PLAY_TEXT.CAST_BLOCK_MANA,
};

const slotTitle = (s: HeroSkillSlotView, pos: number): string => `${SKILL_TAG_LABEL[s.tag]}：${s.name}（${SLOT_KEYS[pos]}）`;

/** 血條、魔條：數字寫在條上 */
const VitalBar: React.FC<{ value: number; max: number; kind: 'hp' | 'mp'; label: string }> = ({ value, max, kind, label }) => (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={`play-vital play-vital-${kind}`}>
        <span aria-hidden className="play-vital-fill" style={{ width: `${max > 0 ? Math.min(1, value / max) * 100 : 0}%` }} />
        {kind === 'hp' ? <Icons.Heart aria-hidden /> : <Icons.Droplet aria-hidden />}
        <span className="play-vital-text">{value} / {max}</span>
    </div>
);

export const PlayHUD: React.FC<PlayHUDProps> = ({ onTogglePause, onExit, playPointerRef }) => {
    const bar = useView(selectHeroBar);
    const hintTop = useView(selectHintTop);
    const { send } = useCommands();
    const isCompact = useCompactViewport();
    const barRef = useRef<HeroBarView | null>(bar);
    barRef.current = bar;
    const [castBlock, setCastBlock] = useState<{ readonly name: string; readonly reason: CastBlockReason } | null>(null);
    const blockTimerRef = useRef<number | null>(null);
    const dragRef = useRef<{
        pointerId: number;
        slot: HeroSkillSlotView;
        startX: number;
        startY: number;
        active: boolean;
        inspecting: boolean;
        canDrag: boolean;
    } | null>(null);
    const holdTimer = useRef<number | undefined>(undefined);
    const [heldSlot, setHeldSlot] = useState<number | null>(null);
    const endHold = () => {
        window.clearTimeout(holdTimer.current);
        setHeldSlot(null);
    };
    const suppressClickRef = useRef(false);
    /** 現在的焦點是滑鼠或手指點過去的（不是用 Tab 走過去的） */
    const focusByPointerRef = useRef(false);

    const clearCastBlock = useCallback(() => {
        if (blockTimerRef.current !== null) {
            window.clearTimeout(blockTimerRef.current);
            blockTimerRef.current = null;
        }
        setCastBlock(null);
    }, []);

    const showCastBlock = useCallback((name: string, reason: CastBlockReason) => {
        if (blockTimerRef.current !== null) window.clearTimeout(blockTimerRef.current);
        setCastBlock({ name, reason });
        blockTimerRef.current = window.setTimeout(() => {
            blockTimerRef.current = null;
            setCastBlock(null);
        }, CAST_BLOCK_HINT_MS);
    }, []);

    useEffect(() => () => {
        window.clearTimeout(holdTimer.current);
        if (blockTimerRef.current !== null) window.clearTimeout(blockTimerRef.current);
        if (dragRef.current) {
            dragRef.current = null;
            playPointerRef?.current?.hoverAt(null);
        }
    }, [playPointerRef]);

    useEffect(() => {
        if (bar?.alive || !dragRef.current) return;
        window.clearTimeout(holdTimer.current);
        setHeldSlot(null);
        dragRef.current = null;
        playPointerRef?.current?.hoverAt(null);
    }, [bar?.alive, playPointerRef]);

    const pressSlot = useCallback((slot: HeroSkillSlotView, fromKeyboard: boolean, pointerType?: string) => {
        const b = barRef.current;
        if (!b || !b.alive) return;
        if (slot.refusal !== null) {
            // 瞄準中的那一槽放不了了（冷卻、魔力）：再按一次照樣結束瞄準，不讓瞄準卡住（終審 #2）
            if (b.aimSlot === slot.slot) send({ type: 'SET_AIM', aim: null });
            showCastBlock(slot.name, slot.refusal);
            return;
        }
        clearCastBlock();
        if (slot.mode === 'SELF') {
            send({ type: 'ORDER_CAST', agentId: b.heroId, slot: slot.slot });
            return;
        }
        if (fromKeyboard && readQuickCast()) {
            const cmd = playPointerRef?.current?.quickCast(slot.slot) ?? null;
            if (cmd) {
                send(cmd);
                return;
            }
        }
        if (b.aimSlot === slot.slot) {
            // 瞄準中再按同一顆：觸控＝對最近目標施放（連點兩下；沒有目標就取消）；滑鼠與鍵盤照舊是取消
            const cmd = pointerType === 'touch' ? playPointerRef?.current?.repressSkill(slot.slot) ?? null : null;
            send(cmd ?? { type: 'SET_AIM', aim: null });
            return;
        }
        // 放慢只給觸控開始的瞄準（ADR 0056）；鍵盤與滑鼠不放慢
        send({ type: 'SET_AIM', aim: { agentId: b.heroId, slot: slot.slot, slowmo: pointerType === 'touch' } });
    }, [send, showCastBlock, clearCastBlock, playPointerRef]);

    const onSlotPointerDown = (s: HeroSkillSlotView, e: React.PointerEvent<HTMLButtonElement>) => {
        const b = barRef.current;
        if (!b || !b.alive) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        suppressClickRef.current = false;
        const canDrag = s.refusal === null && s.mode !== 'SELF';
        if (dragRef.current || (e.pointerType !== 'touch' && !canDrag)) return;
        const drag = { pointerId: e.pointerId, slot: s, startX: e.clientX, startY: e.clientY, canDrag, active: false, inspecting: false };
        dragRef.current = drag;
        e.currentTarget.setPointerCapture(e.pointerId);
        // 不能拖曳的技能也能長按看說明。開始滑動後交還給原本的瞄準流程。
        if (e.pointerType === 'touch') {
            holdTimer.current = window.setTimeout(() => {
                drag.inspecting = true;
                setHeldSlot(s.slot);
            }, TOUCH_HOLD_MS);
        }
    };

    const onSlotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        const b = barRef.current;
        if (!b || !b.alive) {
            endHold();
            dragRef.current = null;
            playPointerRef?.current?.hoverAt(null);
            return;
        }
        if (!drag.active) {
            // 開始拖了沒由輸入埠回答（規則在 tapIntent.isPastDragSlop）；埠還沒填就當還沒開始拖
            if (!playPointerRef?.current?.isPastDragSlop(e.clientX - drag.startX, e.clientY - drag.startY, e.pointerType)) return;
            endHold();
            if (!drag.canDrag) {
                drag.inspecting = true;
                return;
            }
            drag.active = true;
            clearCastBlock();
            send({ type: 'SET_AIM', aim: { agentId: b.heroId, slot: drag.slot.slot, slowmo: e.pointerType === 'touch' } });
        }
        playPointerRef?.current?.hoverAt({ clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType });
    };

    const onSlotPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        endHold();
        if (!drag.inspecting && !drag.canDrag) return;
        suppressClickRef.current = true;
        if (drag.inspecting && !drag.active) return;
        if (!drag.active) {
            const latest = barRef.current?.slots.find((x) => x.slot === drag.slot.slot) ?? drag.slot;
            pressSlot(latest, false, e.pointerType);
            return;
        }
        const intent = playPointerRef?.current?.dropSkill(drag.slot.slot, { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType }) ?? { kind: 'CANCEL' };
        if (intent.kind === 'ORDER') send(intent.command);
        else if (intent.kind === 'CANCEL') send({ type: 'SET_AIM', aim: null });
        playPointerRef?.current?.hoverAt(null);
    };

    const onSlotPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        endHold();
        if (!drag.canDrag) return;
        send({ type: 'SET_AIM', aim: null });
        playPointerRef?.current?.hoverAt(null);
    };

    const onSlotClick = (s: HeroSkillSlotView, e: React.MouseEvent<HTMLButtonElement>) => {
        if (suppressClickRef.current) {
            suppressClickRef.current = false;
            if (e.detail !== 0) return;
        }
        pressSlot(s, false);
    };

    useEffect(() => {
        const onPointerDown = () => { focusByPointerRef.current = true; };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Tab') focusByPointerRef.current = false;
            const b = barRef.current;
            if (!b || e.repeat) return;
            const target = e.target as HTMLElement | null;
            // 滑桿與開關（SETTINGS）：滑鼠點過、焦點還留在上面時快捷鍵照樣有效；用 Tab 走過去的才把按鍵留給它
            const isControl = target instanceof HTMLInputElement && (target.type === 'range' || target.type === 'checkbox');
            if (isControl ? !focusByPointerRef.current : target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            const idx = SLOT_KEYS.indexOf(e.key);
            if (idx >= 0) {
                const slot = b.slots[idx];
                if (slot) { pressSlot(slot, true); e.preventDefault(); }
            } else if (e.key === 'Escape' && b.aimSlot !== null) {
                send({ type: 'SET_AIM', aim: null });
            } else if ((e.key === 's' || e.key === 'S') && b.alive) {
                send({ type: 'ORDER_STOP', agentId: b.heroId });
            } else if (e.key === ' ') {
                onTogglePause();
                e.preventDefault();
            }
        };
        // capture：工具視窗會擋下 pointerdown 的冒泡
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('keydown', onKey);
        };
    }, [send, onTogglePause, pressSlot]);

    // 記住使用者調的縮放：調了就存；開場、重來把鏡頭還給導播時（null）套回存過的值
    const manualZoom = useView(selectManualZoom);
    useEffect(() => {
        if (manualZoom !== null) { writePlayZoom(manualZoom); return; }
        const saved = readPlayZoom();
        if (saved !== null) send({ type: 'CAMERA_ZOOM', zoom: saved });
    }, [manualZoom, send]);

    // 安全框（鏡頭跟隨框）：和導播同一組比例。有效區域照 useViewInsets 的規則：窄螢幕扣掉底部技能列，寬螢幕是整個畫面
    const hudRef = useRef<HTMLDivElement | null>(null);
    const [hudTop, setHudTop] = useState<number | null>(null);
    const showSafeFrame = useMemo(() => readShowSafeFrame(), []);
    const hasBar = bar !== null;
    useEffect(() => {
        if (!showSafeFrame || !hasBar) return;
        const measure = () => setHudTop(hudRef.current ? hudRef.current.getBoundingClientRect().top : null);
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [showSafeFrame, hasBar]);

    if (!bar) return null;
    const aimed = bar.aimSlot !== null ? bar.slots.find((s) => s.slot === bar.aimSlot) ?? null : null;
    const held = bar.alive ? bar.slots.find((s) => s.slot === heldSlot) : undefined;
    const shownBlock = bar.alive && !held ? castBlock : null;
    const shell = isCompact ? 'shell shell-inactive' : 'shell shell-hud mat-blur';

    return (
        <>
            {(held || aimed || shownBlock) && (
                <div className={cn('pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 py-4', isCompact ? 'play-hints-touch' : 'px-4')} style={{ zIndex: UI_Z.HUD, paddingTop: hintTop ?? undefined }}>
                    {held && (
                        <div className={cn('play-type play-held-tip rounded-ui-control p-3', shell)}>
                            <SkillTipBody tip={held.tip} showName />
                        </div>
                    )}
                    {aimed && !held && (
                        <div data-testid="play-aim-hint" className={cn('play-type play-aim rounded-ui-window flex items-center gap-2 py-1 pl-3 pr-1 text-ui-label text-fg-secondary', shell)}>
                            <SkillTipBody tip={aimed.tip} showName />
                            <span className="shrink-0">{isCoarsePointer() ? PLAY_TEXT.AIM_HINT_TOUCH : `${PLAY_TEXT.AIM_HINT_TOUCH} · ${PLAY_TEXT.AIM_HINT_KEYS}`}</span>
                            <IconButton
                                data-testid="play-aim-cancel"
                                className="pointer-events-auto"
                                label={PLAY_TEXT.AIM_CANCEL}
                                size="sm"
                                variant="ghost"
                                onClick={() => send({ type: 'SET_AIM', aim: null })}
                            >
                                <Icons.Close className="h-4 w-4" />
                            </IconButton>
                        </div>
                    )}
                    {shownBlock && (
                        <div data-testid="play-cast-block" role="status" className={cn('play-type rounded-ui-pill flex items-center gap-2 px-3 py-1 text-ui-label text-fg-secondary', shell)}>
                            <span className="text-fg-primary">{shownBlock.name}</span>
                            <span>{CAST_BLOCK_LABEL[shownBlock.reason]}</span>
                        </div>
                    )}
                </div>
            )}
            {showSafeFrame && bar.alive && (!isCompact || hudTop !== null) && (
                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center" style={{ height: isCompact && hudTop !== null ? hudTop : '100%', zIndex: UI_Z.HUD }}>
                    <div
                        data-testid="play-safe-frame"
                        aria-hidden
                        className="rounded-ui-control border border-dashed border-fg-muted opacity-50"
                        style={{ width: `${CAMERA_PLAYER.SAFE_FRAME.X * 100}%`, height: `${CAMERA_PLAYER.SAFE_FRAME.Y * 100}%` }}
                    />
                </div>
            )}
            {/* 視窗讓開整條，不只中間這塊：PLAY 的視窗不進畫面最底下這一段（PLAY_BAR_CLEAR_PX），排到技能列旁邊會被往上推去蓋住選單鈕 */}
            <div data-window-avoid className="play-hud-dock pointer-events-none absolute inset-x-0 bottom-0 flex justify-center" data-compact={isCompact} style={{ zIndex: UI_Z.HUD }}>
                <div
                    ref={hudRef}
                    data-testid="play-hud"
                    onContextMenu={(e) => e.preventDefault()}
                    data-view-inset={VIEW_INSET_KIND.BOTTOM_BAR}
                    className={cn('play-hud play-type', !isCompact && 'pointer-events-auto shell')}
                >
                    <div className={cn('play-hud-hero', isCompact && 'pointer-events-auto rounded-ui-window shell shell-inactive')}>
                        <img src={`${import.meta.env.BASE_URL}${heroFacePath(bar.team, bar.role, bar.bodyType)}`} alt="" className="play-hud-face" draggable={false} />
                        <div className="play-hud-meters">
                            <VitalBar value={bar.hp} max={bar.maxHp} kind="hp" label={PLAY_TEXT.HP_ARIA} />
                            <VitalBar value={bar.mp} max={bar.maxMp} kind="mp" label={PLAY_TEXT.MP_ARIA} />
                        </div>
                    </div>

                    {bar.alive ? (
                        <div className="play-hud-slots">
                            {bar.slots.map((s, pos) => {
                                const noMana = s.refusal === 'MANA';
                                const unavailable = s.refusal !== null || (s.block !== null && s.block !== 'COOLDOWN' && s.block !== 'BUSY' && s.block !== 'RECOVERY');
                                const look = s.cooldownSec > 0 ? 'cooldown' : noMana ? 'mana' : unavailable ? 'off' : s.targetInRange ? 'ready' : 'far';
                                return (
                                    <Tooltip key={s.slot} content={<SkillTipBody tip={s.tip} showName />} delayDuration={SKILL_TIP_DELAY_MS}>
                                    <IconButton
                                        hasTooltip
                                        data-testid={`play-skill-${s.slot}`}
                                        data-block={s.block ?? 'READY'}
                                        label={slotTitle(s, pos)}
                                        size="auto"
                                        variant="ghost"
                                        aria-pressed={bar.aimSlot === s.slot}
                                        onPointerDown={(e) => onSlotPointerDown(s, e)}
                                        onPointerMove={onSlotPointerMove}
                                        onPointerUp={onSlotPointerUp}
                                        onPointerCancel={onSlotPointerCancel}
                                        onClick={(e) => onSlotClick(s, e)}
                                        data-in-range={s.targetInRange}
                                        data-look={look}
                                        data-ult={s.tag === 'ULT'}
                                        className="play-slot pointer-events-auto"
                                    >
                                        <span className="play-slot-face">
                                            <SkillIcon skill={{ id: s.skillId, name: s.name, visual: s.visual, color: s.color }} className="play-slot-icon" data-testid={`play-skill-icon-${s.slot}`} />
                                            {s.cooldownFrac > 0 && (
                                                <span aria-hidden className="play-slot-cooldown" style={{ '--play-cd': `${(1 - s.cooldownFrac) * 100}%` } as React.CSSProperties} />
                                            )}
                                            {s.cooldownSec > 0 && <span className="play-slot-num font-mono">{s.cooldownSec}</span>}
                                            {look === 'off' && <Icons.Lock aria-hidden className="play-slot-lock" />}
                                            {look === 'mana' && <span className="play-slot-short">{PLAY_TEXT.MANA_SHORT} {s.manaShort}</span>}
                                            <span aria-hidden data-testid={`play-skill-mark-${s.slot}`} data-teams={s.teams} className="play-slot-mark" style={{ backgroundColor: TEAM_MARK_COLOR[s.teams] }} />
                                            {!isCompact && <span aria-hidden className="play-slot-key font-mono">{SLOT_KEYS[pos]}</span>}
                                            {!isCompact && s.cost > 0 && s.cooldownSec === 0 && <span aria-hidden className="play-slot-cost font-mono">{s.cost}</span>}
                                        </span>
                                        {s.tag === 'ULT' && <Icons.Crown aria-hidden className="play-slot-crown" />}
                                        <span data-testid={`play-skill-label-${s.slot}`} className="play-slot-label">{skillShortLabel({ id: s.skillId, name: s.name })}</span>
                                    </IconButton>
                                    </Tooltip>
                                );
                            })}
                        </div>
                    ) : (
                        <div data-testid="play-spectate" className={cn('play-hud-slots play-hud-spectate pointer-events-auto', isCompact && 'rounded-ui-window shell shell-inactive')}>
                            <span className="text-ui-label text-fg-muted">{PLAY_TEXT.SPECTATING}</span>
                            <Segmented
                                ariaLabel={PLAY_TEXT.SPECTATE_SPEED_ARIA}
                                value={String(SPECTATE_SPEEDS.find((v) => Math.abs(bar.timeScale - v) < UI_SETTINGS.TIME_SCALE.step / 2) ?? '')}
                                onValueChange={(v) => send({ type: 'SET_TIME_SCALE', timeScale: Number(v) })}
                                options={SPECTATE_SPEEDS.map((v) => ({ value: String(v), label: `×${v}`, testId: `play-speed-${v}` }))}
                            />
                        </div>
                    )}

                    <div className="play-hud-sys pointer-events-auto">
                        <IconButton
                            data-testid="play-pause-btn" className="play-hud-pause"
                            label={bar.isRunning ? PLAY_TEXT.PAUSE : PLAY_TEXT.RESUME}
                            size="sm"
                            variant="secondary"
                            onClick={onTogglePause}
                        >
                            {bar.isRunning ? <Icons.Pause className="h-4 w-4" /> : <Icons.Play className="h-4 w-4" />}
                        </IconButton>
                        {bar.alive && (
                            <IconButton
                                data-testid="play-stop-btn"
                                className="play-hud-stop"
                                label={PLAY_TEXT.STOP}
                                size="sm"
                                variant="secondary"
                                onClick={() => send({ type: 'ORDER_STOP', agentId: bar.heroId })}
                            >
                                <Icons.Stop className="h-4 w-4" />
                            </IconButton>
                        )}
                        {/* 暫停時與觀戰時才出現：戰鬥中不會誤按而丟掉這一場 */}
                        {(!bar.isRunning || !bar.alive) && (
                            <IconButton data-testid="play-exit-btn" className="play-hud-exit" label={PLAY_TEXT.EXIT} size="sm" variant="secondary" onClick={onExit}>
                                <Icons.DirectionLeft className="h-4 w-4" />
                            </IconButton>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
};
