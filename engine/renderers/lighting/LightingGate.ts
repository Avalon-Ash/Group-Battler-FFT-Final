// 打光通道（ADR 0029）只給 2.5D 用，網頁只剩 3D：不再載入，永遠是 null。和 LightingPass 一起等著刪掉。
import type { LightingPass } from './LightingPass';

export function getLightingPass(): LightingPass | null {
    return null;
}
