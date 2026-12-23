import { BUILD_ID } from '../core/Replay';

/** 依 Vite 的 BASE_URL 解析素材路徑（開頭的斜線可有可無） */
export function resolveAssetUrl(relativePath: string): string {
    const base = (typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string')
        ? import.meta.env.BASE_URL
        : './';
    const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
    return base.endsWith('/') ? `${base}${cleanRel}` : `${base}/${cleanRel}`;
}

/**
 * 換內容不換檔名的素材（units3d、obstacles3d、cover3d、vfx 的連續圖）的網址：帶建置版本，部署後瀏覽器快取的舊檔不會配到新程式。
 * shortcut: 每次部署，回訪的人都要重抓一次這些檔；嫌多就改成帶素材內容的雜湊（比照 vite.config.ts 的 rulesId）。
 */
export const assetUrl = (path: string): string => `${resolveAssetUrl(path)}?v=${BUILD_ID}`;
