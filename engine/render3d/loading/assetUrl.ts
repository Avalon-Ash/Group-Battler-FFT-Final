import { BUILD_ID } from '../../core/Replay';

/**
 * 換內容不換檔名的模型與場景素材（units3d、obstacles3d、cover3d）的網址：帶建置版本，部署後瀏覽器快取的舊檔不會配到新程式。
 * shortcut: 每次部署，回訪的人都要重抓一次全部模型；嫌多就改成帶素材內容的雜湊（比照 vite.config.ts 的 rulesId）。
 */
export const assetUrl = (path: string): string => `${import.meta.env.BASE_URL}${path}?v=${BUILD_ID}`;
