import { HUD_TEXT_MOTION, HUD_TEXT_DEFAULTS } from "../../constants";

import { GameEngine } from "../game";
import { Team } from "../../types";
import { TEXT_PAINTER_COLORS } from "../../constants";
import { VisualMath } from "../math/VisualMath";

const GRAVITY = 200;
const TEXT_LIFESPAN = 1.0;
const MAX_ACTIVE_TEXTS = 60; // Reduced for performance safety

export interface FloatingText {
    active: boolean;
    x: number; 
    y: number;
    vx: number; 
    vy: number;
    text: string; 
    color: string;
    life: number; 
    maxLife: number;
    size: number;
    type: 'DAMAGE' | 'HEAL' | 'SHOUT' | 'CC' | 'KILL_STREAK';
    isUlt: boolean; 
    
    // New Props for Breakable Text & Progress
    ownerId?: string;      // 用於綁定單位
    isShattered?: boolean; // 標記是否已被打斷/完成
    shatterType?: 'SUCCESS' | 'BREAK'; // 新增：決定演出的類型
    rotation: number;      // 物理旋轉角度
    vRot: number;          // 旋轉速度
    
    // Animation Timer
    time: number;          // 存活時間 (累加)
    totalDuration: number; // 預計總詠唱時間 (用於進度條計算)
    cachedWidth?: number;  // Cached width for text measurement optimization
    healTotal: number;     // 累加中的補血量（addHealText）；0＝不是可累加的補血字
}

export class HUDSystem {
    public damageNumbers: FloatingText[] = [];
    private pool: FloatingText[] = [];

    constructor() {
        for(let i=0; i<HUD_TEXT_MOTION.POOL_SIZE; i++) this.pool.push(this.createEmpty());
    }

    public reset() {
        for (const d of this.damageNumbers) this.release(d);
        this.damageNumbers.length = 0;
    }

    private createEmpty(): FloatingText {
        return {
            active: false,
            x: 0, y: 0, vx: 0, vy: 0,
            text: '', color: HUD_TEXT_DEFAULTS.POOL_INIT_COLOR, life: 0, maxLife: 0, size: 0,
            type: 'DAMAGE', isUlt: false,
            ownerId: undefined, isShattered: false, rotation: 0, vRot: 0,
            time: 0, totalDuration: 0, cachedWidth: undefined, healTotal: 0
        };
    }

    public addFloatingText(
        x: number, y: number, text: string, color: string, size: number, 
        type: 'DAMAGE' | 'HEAL' | 'SHOUT' | 'CC' | 'KILL_STREAK' = 'DAMAGE', 
        isUlt: boolean = false,
        ownerId?: string,
        duration: number = 0
    ) {
        if (this.damageNumbers.length >= MAX_ACTIVE_TEXTS) {
            const old = this.damageNumbers.shift();
            if (old) this.release(old);
        }

        // Kill Streak 清理邏輯
        if (type === 'KILL_STREAK') {
            for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
                if (this.damageNumbers[i].type === 'KILL_STREAK') {
                    this.release(this.damageNumbers[i]);
                    this.damageNumbers.splice(i, 1);
                }
            }
        }

        // 如果該單位已有存在的 SHOUT，先移除舊的 (避免重疊)
        if (type === 'SHOUT' && ownerId) {
            for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
                const t = this.damageNumbers[i];
                if (t.type === 'SHOUT' && t.ownerId === ownerId && !t.isShattered) {
                    this.release(t);
                    this.damageNumbers.splice(i, 1);
                }
            }
        }

        // 多段傷害／治療：同一單位剛出現的傷害字已佔了幾格，新字排到下一格（列往上、左右交錯），數字才不會疊成一團
        if ((type === 'DAMAGE' || type === 'HEAL') && ownerId) {
            const S = HUD_TEXT_MOTION.STAGGER;
            let recent = 0;
            for (let i = 0; i < this.damageNumbers.length; i++) {
                const t = this.damageNumbers[i];
                if ((t.type === 'DAMAGE' || t.type === 'HEAL') && t.ownerId === ownerId && t.time < S.WINDOW) recent++;
            }
            if (recent > 0) {
                // 先往上疊滿一欄（ROWS 列），再換到右欄、左欄（欄偏移 0、+1、−1 個 STEP_X）
                const col = Math.floor(recent / S.ROWS) % 3;
                y -= (recent % S.ROWS) * S.STEP_Y;
                x += (((col + 1) % 3) - 1) * S.STEP_X;
            }
        }

        let vx = 0, vy = 0, life = TEXT_LIFESPAN;
        if (type === 'SHOUT') {
            // SHOUT 的生命週期現在由詠唱時間決定
            const safeDuration = Math.min(HUD_TEXT_MOTION.CAST_MAX_DURATION, duration > 0 ? duration : 1.0);
            life = safeDuration + 0.5;
            if (isUlt) { vy = -HUD_TEXT_MOTION.ULT_SHOUT_RISE; size = HUD_TEXT_MOTION.ULT_SHOUT_SIZE; }
            else { vy = -HUD_TEXT_MOTION.SHOUT_RISE; size = HUD_TEXT_MOTION.SHOUT_SIZE; }
        } else if (type === 'CC') {
            vy = -HUD_TEXT_MOTION.CC_RISE; life = HUD_TEXT_MOTION.CC_LIFE;
        } else if (type === 'KILL_STREAK') {
            vx = 0; vy = -HUD_TEXT_MOTION.STREAK_RISE; life = HUD_TEXT_MOTION.STREAK_LIFE; size = HUD_TEXT_MOTION.STREAK_SIZE; 
        } else {
            vx = (Math.random() - 0.5) * 60; vy = -HUD_TEXT_MOTION.DAMAGE_RISE; 
        }

        let ft = this.pool.length > 0 ? this.pool.pop()! : this.createEmpty();
        ft.active = true;
        ft.x = x; ft.y = y; ft.vx = vx; ft.vy = vy;
        ft.text = text; ft.color = color;
        ft.life = life; ft.maxLife = life;
        ft.size = size; ft.type = type;
        ft.isUlt = isUlt;
        ft.ownerId = ownerId;
        ft.isShattered = false;
        ft.rotation = 0;
        ft.vRot = 0;
        ft.time = 0;
        ft.totalDuration = duration > 0 ? duration : 1.0; 
        ft.cachedWidth = undefined; 
        ft.healTotal = 0;

        this.damageNumbers.push(ft);
    }

    /** 補血：同一單位還有補血字在場時收掉舊字、把量加進新字（位置與壽命重新起算），不疊成一串蓋住血條 */
    public addHealText(x: number, y: number, amount: number, color: string, size: number, ownerId?: string) {
        const i = this.damageNumbers.findIndex(t => t.healTotal > 0 && t.ownerId === ownerId);
        if (i >= 0) {
            amount += this.damageNumbers[i].healTotal;
            this.release(this.damageNumbers.splice(i, 1)[0]);
        }
        this.addFloatingText(x, y, `+${Math.round(amount)}`, color, size, 'HEAL', false, ownerId);
        const ft = this.damageNumbers[this.damageNumbers.length - 1];
        ft.healTotal = amount;
        ft.vx = 0; // 累加的字每次回到原位，不左右飄才讀得到
    }

    /**
     * 成功釋放：文字向上快速升華並消失，帶有白色閃光感
     */
    public completeCastText(ownerId: string) {
        const text = this.damageNumbers.find(t => t.type === 'SHOUT' && t.ownerId === ownerId && !t.isShattered);
        if (text) {
            text.isShattered = true;
            text.shatterType = 'SUCCESS';
            text.vy = -HUD_TEXT_MOTION.SUCCESS_RISE; // 快速向上升華
            text.vx = 0;    // 保持中心
            text.life = HUD_TEXT_MOTION.SUCCESS_LIFE; // 更短的時間，表現俐落感
            text.maxLife = HUD_TEXT_MOTION.SUCCESS_LIFE;
        }
    }

    /** 玩家自己取消詠唱（CAST_CANCEL，ADR 0026）：詠唱字直接收掉，不做崩解或升華演出 */
    public removeCastText(ownerId: string) {
        const text = this.damageNumbers.find(t => t.type === 'SHOUT' && t.ownerId === ownerId && !t.isShattered);
        if (text) text.life = 0;
    }

    /**
     * 強制中斷文字：給予極高的向上速度與旋轉，並縮短壽命
     * 創造出 "文字被打飛/震碎" 的視覺效果
     */
    public breakCastText(ownerId: string, team?: Team) {
        const text = this.damageNumbers.find(t => t.type === 'SHOUT' && t.ownerId === ownerId && !t.isShattered);
        
        if (text) {
            text.isShattered = true;
            text.shatterType = 'BREAK';
            text.color = team === Team.RED ? TEXT_PAINTER_COLORS.CAST_BREAK_RED : TEXT_PAINTER_COLORS.CAST_BREAK_BLUE; // 陣營色錯位（TextPainter）
            text.vy = -HUD_TEXT_MOTION.BREAK_RISE; // 用力向上炸飛
            text.vx = (Math.random() - 0.5) * HUD_TEXT_MOTION.BREAK_SCATTER; // 隨機左右噴飛
            text.vRot = (Math.random() - 0.5) * HUD_TEXT_MOTION.BREAK_SPIN; // 劇烈旋轉
            text.life = HUD_TEXT_MOTION.BREAK_LIFE; // 快速消失
            text.maxLife = HUD_TEXT_MOTION.BREAK_LIFE;
        }
    }

    private release(ft: FloatingText) {
        ft.active = false;
        ft.ownerId = undefined;
        this.pool.push(ft);
    }

    public update(dt: number, engine: GameEngine) {
        for (let i = this.damageNumbers.length - 1; i >= 0; i--) { 
            const d = this.damageNumbers[i]; 
            d.life -= dt; 
            d.time += dt;
            
            // [FIX] Dynamic HUD Coordinate Binding
            // If the text has an ownerId and is a SHOUT, follow the owner's current position
            if (d.ownerId && d.type === 'SHOUT' && !d.isShattered) {
                const agent = engine.agents.find(a => a.id === d.ownerId);
                if (agent && agent.hp > 0) {
                    // Update baseline position to match moving unit's HUD anchor
                    // 腳下高度用 SSOT（與身體、血條同一個值），不直接查 agent.q/r 的格高
                    const h = VisualMath.getUnitGroundHeight(agent, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig);
                    d.x = agent.px + agent.physics.x;
                    // Reference UnitFrame.hudAnchorY (projection head + HUD_ANCHOR.barHeadMargin);
                    // But we don't want the bar-anchor height here as SHOUT has its own vy 
                    // which handled the initial offset and floating.
                    // Instead, we just want to follow the "base" py - z - h.
                    d.y = agent.py + agent.physics.y - agent.physics.z - h;
                }
            }

            d.x += d.vx * dt;
            d.y += d.vy * dt; 
            d.rotation += d.vRot * dt; 

            if (d.type === 'DAMAGE' || d.type === 'HEAL' || d.isShattered) {
                const g = d.isShattered ? GRAVITY * 4.0 : GRAVITY; // 碎片重力更強
                d.vy += g * dt;
            }
            else if (d.type === 'SHOUT' || d.type === 'CC') d.vy *= HUD_TEXT_MOTION.SHOUT_DAMPING; 
            else if (d.type === 'KILL_STREAK') d.vy *= HUD_TEXT_MOTION.STREAK_DAMPING; 
            
            if (d.life <= 0) {
                this.release(d);
                this.damageNumbers.splice(i, 1); 
            }
        }
    }
}
