/** 遠景隨舞台展寬，星盤維持正圓，腳下的光圈對齊預覽畫布底緣。 */
export const HeroBackdrop = () => (
    <div className="play-sky">
        <svg viewBox="0 0 800 360" preserveAspectRatio="none" className="play-ridge">
            <path fill="var(--mat-play-sky)" d="M0 146 86 238 143 191 205 242 261 211 386 265 512 251 608 162 633 182 661 173 721 221 800 117V360H0Z" />
            <path fill="var(--mat-play-haze)" opacity=".38" d="m143 191 62 51-49-25 5 12-25-18-50 27Zm465-29 25 20 28-9 60 48-61-33-30 11 5-9-23-9-48 26Z" />
            <path fill="var(--mat-play-rock)" d="M0 164 76 231 104 226 112 204V144L108 141 117 106 126 141 122 144V169H139V151L136 149 143 130 150 149 147 151V207L187 233 206 231 293 275 532 281 645 233 675 235 758 168 800 171V360H0Z" />
            <path fill="var(--mat-play-ink)" d="M0 226 109 269 175 265 245 294 526 300 645 273 702 269 800 214V360H0Z" />
            <path fill="currentColor" d="M118 152h2v9h-2zm25 8h2v6h-2zM84 43l2 8 7 2-7 2-2 8-2-8-7-2 7-2zm616 55 2 9 9 2-9 2-2 9-2-9-9-2 9-2zM198 109l2 5 5 2-5 1-2 6-1-6-6-1 6-2zm423-69 1 6 6 1-6 2-1 6-2-6-5-2 5-1Z" />
        </svg>
        <svg className="play-astrolabe" viewBox="-200 -200 400 400" fill="none" stroke="currentColor">
            <circle r="177" opacity=".55" />
            <circle r="170" strokeDasharray="1 7" strokeWidth="3" />
            <circle r="164" opacity=".5" />
            <path d="M-177 0 0-177 177 0 0 177Z" opacity=".35" />
            <path d="M0-198 5-182 21-177 5-172 0-156-5-172-21-177-5-182Z" fill="currentColor" />
            <path d="M-177-8l8 8-8 8-8-8zm354 0 8 8-8 8-8-8zM-130-125l5-5 5 5-5 5zm250 0 5-5 5 5-5 5z" fill="var(--mat-play-sky)" />
        </svg>
        <svg className="play-dais" viewBox="-300 -45 600 90" preserveAspectRatio="none" stroke="currentColor" fill="none">
            <ellipse rx="294" ry="41" opacity=".5" />
            <ellipse rx="280" ry="37" strokeDasharray="9 4" />
            <ellipse rx="254" ry="31" opacity=".65" />
            <path d="M-60 40H60L0 44Z" fill="currentColor" />
        </svg>
    </div>
);
