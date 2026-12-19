import type { StatusDisplayKey } from '../../data/status/status_display';
import type { StatusPartKey } from '../../data/vfx/status_parts';
import { bakeStatusIcon, statusIconsReady } from '../../engine/renderers/hud/StatusIconSheet';

const urls = new Map<StatusPartKey, string>();
void statusIconsReady.then(() => urls.clear());

/** Inspector 用的圖示網址，和血條上方的圖示列同一份字形 */
export function getStatusIconUrl(key: StatusDisplayKey): string {
    const part: StatusPartKey = key === 'DOT' || key === 'BLEED' ? 'POISON' : key;
    let url = urls.get(part);
    if (!url) urls.set(part, url = bakeStatusIcon(part).toDataURL());
    return url;
}
