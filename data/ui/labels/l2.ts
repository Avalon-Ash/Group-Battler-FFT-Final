import type { AudioBusType } from '../../audio/cues';

export interface AudioBusSliderDef {
    readonly bus: AudioBusType;
    readonly label: string;
    readonly desc: string;
}

export const AUDIO_BUS_SLIDERS: readonly AudioBusSliderDef[] = [
    { bus: 'master', label: '主音量', desc: '整體音訊輸出音量' },
    { bus: 'music', label: '背景音樂', desc: '場景與戰鬥 BGM 旋律' },
    { bus: 'sfx', label: '戰鬥音效', desc: '打擊、施法、技能與環境破壞' },
    { bus: 'ui', label: '介面音效', desc: '按鈕點擊與狀態提示' },
];

/** 要重新載入才生效的畫面選項在 PLAY 進行中鎖住時的說明 */
export const DISPLAY_RELOAD_LOCKED = '要重新載入，PLAY 進行中不能切換';
