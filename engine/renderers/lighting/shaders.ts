// ╔══════════════════════════════════════════════════════════╗
// ║  lighting/shaders — 打光通道的 GLSL（ADR 0029）             ║
// ║  職責：只放著色器原始碼。外觀數值一律由 uniform 傳入        ║
// ║        （constants/lighting.ts），這裡的數字只有數學常數    ║
// ║        （gamma、色調映射係數、高斯權重）。                  ║
// ║  [ARCH] 座標：裝置像素 px（左上原點）→ 世界像素             ║
// ║   w = (px − uOrigin) / uScale（uOrigin、uScale 取自本幀世界 ║
// ║   畫布的相機變換）→ 地面座標 g = (w.x, w.y × uGroundPerY, z)。║
// ║   w.y 是「畫出來的」螢幕 Y（已扣地形高度），所以高台上的    ║
// ║   地面與站在上面的單位在地面座標裡仍然相鄰。               ║
// ║  [ARCH] 直立物（單位、障礙物）的像素：幾何遮罩 tGeo 的      ║
// ║   r＝離腳底的高度 ÷ uMaxH、g＝是不是單位、b＝橫向位置       ║
// ║   （0.5＝中線）、a＝覆蓋率。地面座標取它的腳底：            ║
// ║   g = (w.x, (w.y + 高度) × uGroundPerY, 高度)。            ║
// ║  [ARCH] 投影：tCaster 是「站在這個地面像素上的東西有多高」  ║
// ║   （r＝高度，g＝柔邊的存在感，給接觸暗部）；從受光點沿地面  ║
// ║   往光源走，路上有比光線高的東西就被擋住。                  ║
// ╚══════════════════════════════════════════════════════════╝

/** 全螢幕四邊形；vUv 原點在左下（貼圖上傳時已上下翻轉，所以和畫布方向一致） */
export const FULLSCREEN_VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** 像素 → 世界 → 地面座標，直立物像素的位置與法線，沿地面找遮擋。點光與著色共用。 */
const surfaceChunk = (shadowSteps: number): string => `
uniform sampler2D tGeo, tCaster;
uniform vec2 uRes, uOrigin;
uniform float uScale, uGroundPerY, uMaxH, uBevel, uShadowStrength, uShadowSoft;
const int STEPS = ${shadowSteps};
struct Surface { vec3 P; vec3 N; float upright; float unit; };
Surface surfaceAt(vec2 fragCoord){
    vec2 px = vec2(fragCoord.x, uRes.y - fragCoord.y);
    vec2 w = (px - uOrigin) / uScale;
    vec4 geo = texture(tGeo, fragCoord / uRes);
    Surface s;
    s.upright = step(0.5, geo.a);
    vec3 g = geo.rgb / max(geo.a, 1e-4);
    float h = s.upright * g.r * uMaxH;
    s.unit = s.upright * step(0.5, g.g);
    s.P = vec3(w.x, (w.y + h) * uGroundPerY, h);
    float bx = (g.b - 0.5) * 2.0 * uBevel;
    s.N = mix(vec3(0.0, 0.0, 1.0), normalize(vec3(bx, 1.0, 0.25)), s.upright);
    return s;
}
vec2 casterAt(vec2 g){
    vec2 px = vec2(g.x, g.y / uGroundPerY) * uScale + uOrigin;
    return texture(tCaster, vec2(px.x / uRes.x, 1.0 - px.y / uRes.y)).rg;
}
float shadow(vec3 P, vec3 toLight, float len, float skip){
    vec2 dir = toLight.xy; float flatLen = length(dir);
    if (flatLen < 1e-3 || len <= skip) return 1.0;
    dir /= flatLen;
    float rise = toLight.z / flatLen, occ = 0.0;
    for (int i = 1; i <= STEPS; i++) {
        float t = skip + (len - skip) * float(i) / float(STEPS);
        float h = casterAt(P.xy + dir * t).r;
        occ = max(occ, smoothstep(0.0, uShadowSoft, h - (P.z + rise * t)) * (1.0 - smoothstep(len * 0.75, len, t)));
    }
    return 1.0 - occ * uShadowStrength;
}`;

/**
 * instance 矩形（點光與投影物共用）：iPos.xy＝地面座標中心，iPos.w＝地面平面上的半徑 × uReach；
 * 矩形上緣再往上加 uLift 世界像素（直立物的像素畫在腳底上方）。
 */
export const INSTANCE_VERT = `#version 300 es
in vec2 aPos;
in vec4 iPos;
in vec3 iCol;
uniform vec2 uRes, uOrigin;
uniform float uScale, uGroundPerY, uReach, uLift;
out vec4 vInst; out vec3 vCol;
void main(){
    vInst = iPos; vCol = iCol;
    float r = iPos.w * uReach;
    vec2 world = vec2(iPos.x + aPos.x * r, (iPos.y + aPos.y * r) / uGroundPerY - step(aPos.y, 0.0) * uLift);
    vec2 px = world * uScale + uOrigin;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}`;

/**
 * 幾何遮罩（GL 路徑，docs/plans/gpu-geo-mask.md）：一張精靈貼圖一個 instance。
 * iM0、iM1.xy＝drawImage 當下的畫布變換 (a,b,c,d,e,f)（裝置像素）；iDst＝局部目的矩形；iUv＝來源矩形（貼圖已上下翻轉）；
 * iM1.z＝不透明度，iM1.w＝是不是單位；iStamp＝章的世界矩形 (x0, y0, 寬)，高＝uStampH。uK＝遮罩相對主畫布的解析度。
 * iOrder.x＝這張貼圖屬於本幀第幾個 op（繪製順序）→ 深度：之後才畫的地塊柱（OCCLUDER_VERT）把它擋掉。
 */
export const GEO_VERT = `#version 300 es
in vec2 aPos;
in vec4 iM0, iM1, iDst, iUv, iStamp, iOrder;
uniform vec2 uRes;
uniform float uK, uOrderScale;
out vec2 vUv; out vec2 vFlags; out vec3 vStamp;
void main(){
    vec2 t = aPos * 0.5 + 0.5;
    vec2 l = iDst.xy + iDst.zw * vec2(t.x, 1.0 - t.y);
    vec2 px = (vec2(iM0.x * l.x + iM0.z * l.y, iM0.y * l.x + iM0.w * l.y) + iM1.xy) * uK;
    vUv = vec2(mix(iUv.x, iUv.z, t.x), mix(iUv.y, iUv.w, 1.0 - t.y));
    vFlags = iM1.zw; vStamp = iStamp.xyz;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 1.0 - 2.0 * iOrder.x * uOrderScale, 1.0);
}`;

/**
 * 幾何遮罩的遮擋物（GeoMaskGpu）：地塊柱（SilhouetteMask.columnShape，頂面六角往下 COLUMN_DEPTH 的凸包）只寫深度。
 * aPos＝凸包頂點（相對頂面中心，世界像素，TRIANGLE_FAN）；iOcc＝(頂面中心 x, y, 第幾個 op)。
 * 深度＝1 − 順序 × uOrderScale（越晚畫越近）；直立物的貼圖用同一個換算，比它晚畫的地塊柱蓋住的地方深度測試不過。
 */
export const OCCLUDER_VERT = `#version 300 es
in vec2 aPos;
in vec3 iOcc;
uniform vec2 uRes, uOrigin;
uniform float uScale, uOrderScale;
void main(){
    vec2 px = (iOcc.xy + aPos) * uScale + uOrigin;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 1.0 - 2.0 * iOcc.z * uOrderScale, 1.0);
}`;

/** 遮擋物只寫深度（畫的時候關掉顏色寫入） */
export const OCCLUDER_FRAG = `#version 300 es
precision highp float;
out vec4 o;
void main(){ o = vec4(0.0); }`;

/** 漸層章（LightingPass 檔頭、LIGHTING.GEO）：r＝離腳底的高度、g＝是不是單位、b＝橫向位置；章的矩形外不畫；輸出預乘 alpha */
export const GEO_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vFlags; in vec3 vStamp; out vec4 o;
uniform sampler2D tSprite;
uniform vec2 uRes, uOrigin;
uniform float uScale, uMaxH, uStampH;
void main(){
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 w = (px - uOrigin) / uScale;
    vec2 rel = (w - vStamp.xy) / vec2(vStamp.z, uStampH);
    if (rel.x < 0.0 || rel.x > 1.0 || rel.y < 0.0 || rel.y > 1.0) discard;
    float a = texture(tSprite, vUv).a * vFlags.x;
    float h = max(0.0, 1.0 - (w.y - vStamp.y) / uMaxH);
    o = vec4(vec3(h, vFlags.y, rel.x) * a, a);
}`;

/**
 * 遮罩串流（MaskStream，ADR 0034）：一筆一個 instance。iM0、iM1.xy＝drawImage 當下的畫布變換 (a,b,c,d,e,f)（裝置像素）；
 * iM1.z＝不透明度；iM1.w＝要不要裁成本幀的鋪設六角（中心 iHex.xy，裝置像素）；iDst＝局部目的矩形；iUv＝來源矩形
 * （貼圖已上下翻轉）。uK＝目的相對裝置像素的解析度（主串流＝MASK_SCALE，鋪設暫存＝1）。
 */
export const STREAM_VERT = `#version 300 es
in vec2 aPos;
in vec4 iM0, iM1, iDst, iUv, iHex;
uniform vec2 uRes;
uniform float uK;
out vec2 vUv; out vec2 vDev; out vec3 vHex; out float vAlpha;
void main(){
    vec2 t = aPos * 0.5 + 0.5;
    vec2 l = iDst.xy + iDst.zw * vec2(t.x, 1.0 - t.y);
    vec2 dev = vec2(iM0.x * l.x + iM0.z * l.y, iM0.y * l.x + iM0.w * l.y) + iM1.xy;
    vec2 px = dev * uK;
    vUv = vec2(mix(iUv.x, iUv.z, t.x), mix(iUv.y, iUv.w, 1.0 - t.y));
    vDev = dev; vHex = vec3(iHex.xy, iM1.w); vAlpha = iM1.z;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}`;

/**
 * 覆蓋率＝來源 alpha × 不透明度 × 裁切。裁切：每個半平面 (n, c)（裝置像素，n·p + c ≥ 0 在裡面）的距離換成目的像素、
 * 加 0.5 當反鋸齒、取最小；uClip 是這一段的一般裁切（uClipN 個），uHex 是鋪設六角（相對格中心）。
 * 四個通道都輸出覆蓋率，寫哪個通道由 colorMask 選；混合在 MaskStream 依 Canvas 2D 的 alpha 規則設。
 */
export const STREAM_FRAG = (maxClip: number, hexPlanes: number): string => `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vDev; in vec3 vHex; in float vAlpha; out vec4 o;
uniform sampler2D tSrc;
uniform float uK;
uniform int uClipN;
uniform vec3 uClip[${maxClip}];
uniform vec3 uHex[${hexPlanes}];
void main(){
    float cov = 1.0;
    for (int i = 0; i < ${maxClip}; i++) {
        if (i >= uClipN) break;
        cov = min(cov, clamp((dot(uClip[i].xy, vDev) + uClip[i].z) * uK + 0.5, 0.0, 1.0));
    }
    if (vHex.z > 0.5) {
        vec2 r = vDev - vHex.xy;
        for (int i = 0; i < ${hexPlanes}; i++) cov = min(cov, clamp((dot(uHex[i].xy, r) + uHex[i].z) * uK + 0.5, 0.0, 1.0));
    }
    o = vec4(texture(tSrc, vUv).a * vAlpha * cov);
}`;

/** 投影物：腳底的橢圓，r＝高度（iPos.z）、g＝往外淡出的存在感；以 MAX 混合 */
export const CASTER_FRAG = `#version 300 es
precision highp float;
in vec4 vInst; out vec4 o;
uniform vec2 uRes, uOrigin;
uniform float uScale, uGroundPerY, uReach;
void main(){
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 w = (px - uOrigin) / uScale;
    float d = length(vec2(w.x, w.y * uGroundPerY) - vInst.xy) / vInst.w;
    o = vec4(vInst.z * step(d, 1.0), 1.0 - smoothstep(0.5, uReach, d), 0.0, 1.0);
}`;

export const lightFrag = (shadowSteps: number): string => `#version 300 es
precision highp float;
in vec4 vInst; in vec3 vCol; out vec4 o;
uniform float uKnee, uSkipGround, uSkipUpright, uObstacleLight, uUnitLight;
${surfaceChunk(shadowSteps)}
void main(){
    Surface s = surfaceAt(gl_FragCoord.xy);
    vec3 d = vInst.xyz - s.P;
    float dist2 = dot(d, d), r2 = vInst.w * vInst.w;
    float fall = max(0.0, 1.0 - dist2 / r2);
    if (fall <= 0.0) discard;
    fall = fall * fall / (1.0 + dist2 / (r2 * uKnee));
    float ndl = max(dot(s.N, d * inversesqrt(dist2)), 0.0);
    float skip = mix(uSkipGround, uSkipUpright, s.upright);
    // 障礙物整面朝鏡頭，站在光旁邊會整棵被打亮、比地上的光池還搶眼：點光打在障礙物上時減弱
    float obstacle = s.upright * (1.0 - s.unit);
    // 單位身上另有倍率（UNIT_LIGHT.ON_UNIT、PART_LIGHT.ON_UNIT）：腳前光只負責地上的光池，單位的亮度由方向主光撐起
    o = vec4(vCol * ndl * fall * mix(1.0, uObstacleLight, obstacle) * mix(1.0, uUnitLight, s.unit) * shadow(s.P, d, max(length(d.xy), skip + 1.0), skip), 1.0);
}`;

/** 世界 × 光照；特效自發光、環境降彩、背景只調色；輸出線性 HDR */
export const shadeFrag = (shadowSteps: number): string => `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tWorld;   // 世界畫布（預乘 alpha，透明處＝沒有世界）
uniform sampler2D tBack;    // 主畫布此刻的內容（只有背景）
uniform sampler2D tLight;   // 點光累加
uniform sampler2D tGlow;    // 特效遮罩（alpha＝特效覆蓋率）
uniform sampler2D tInfo;    // 玩法標示遮罩（射程、預警、縮圈格）：照原樣顯示，不打光、不降彩
uniform sampler2D tGlowLight;   // 上一幀的特效餘光（泛光亮部再抹開）：特效照亮周圍
uniform sampler2D tStream;  // 遮罩串流（GL，ADR 0034）：r＝特效覆蓋率、g＝玩法標示覆蓋率
uniform vec3 uAmbient, uMoonCol, uMoonDir, uSkyTint, uUnitFill, uKeyCol, uKeyDir;
uniform float uKeyWrap, uKeyBevel, uFootShade, uFootReach;
uniform float uEmissiveGain, uInfoGain, uEnvChroma, uMoonShadowLen, uContact, uRim, uSkipGround, uSkipUpright;
uniform float uGlowCoverage, uInfoCoverage, uGlowLight;
${surfaceChunk(shadowSteps)}
vec3 toLinear(vec3 c){ return pow(c, vec3(2.2)); }
vec3 chroma(vec3 c, float k){ return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, k); }
void main(){
    vec4 w = texture(tWorld, vUv);
    // 同一個通道 Canvas 2D 與串流各有一部分時取聯集（a + b − ab）；串流目前只有挖洞（全 0），等於只讀 Canvas 2D
    vec2 st = texture(tStream, vUv).rg;
    float glowA = texture(tGlow, vUv).a, infoA = texture(tInfo, vUv).a;
    float glow = min(1.0, (glowA + st.r - glowA * st.r) * uGlowCoverage);
    float info = min(1.0, (infoA + st.g - infoA * st.g) * uInfoCoverage);
    vec3 sky = chroma(toLinear(texture(tBack, vUv).rgb), uEnvChroma) * uSkyTint;
    Surface s = surfaceAt(gl_FragCoord.xy);
    vec3 albedo = chroma(toLinear(w.rgb / max(w.a, 1e-4)), mix(uEnvChroma, 1.0, max(s.unit, max(glow, info))));

    // 接觸暗部只壓地面的環境光；直立物正面照不到月光，改給一道朝月亮那側的冷色邊光
    vec3 light = uAmbient * mix(1.0 - uContact * casterAt(s.P.xy).g, 1.0, s.upright);
    float moon = max(dot(s.N, uMoonDir), 0.0);
    float skip = mix(uSkipGround, uSkipUpright, s.upright);
    if (moon > 0.0) light += uMoonCol * moon * shadow(s.P, uMoonDir, uMoonShadowLen, skip);
    light += s.upright * uMoonCol * uRim * pow(max(dot(s.N, normalize(vec3(uMoonDir.xy, 0.15))), 0.0), 1.5);
    light += texture(tLight, vUv).rgb;
    light += texture(tGlowLight, vUv).rgb * uGlowLight;
    // 單位的方向主光（UNIT_KEY）：包覆式的 N·L，亮面在光源那側、背光面只剩補光與環境光；不算投影。
    // 法線的左右彎另外放大 uKeyBevel 倍（N.x ÷ N.y 就是遮罩估的左右彎）；腳邊的補光與主光往下壓暗（uFootShade、uFootReach）
    vec3 kn = normalize(vec3(s.N.x / max(s.N.y, 1e-3) * uKeyBevel, 1.0, s.N.z / max(s.N.y, 1e-3)));
    float foot = mix(uFootShade, 1.0, smoothstep(0.0, uFootReach, s.P.z));
    light += s.unit * foot * (uUnitFill + uKeyCol * max((dot(kn, uKeyDir) + uKeyWrap) / (1.0 + uKeyWrap), 0.0));

    vec3 lit = albedo * mix(mix(light, vec3(uInfoGain), info), vec3(uEmissiveGain), glow);
    // alpha＝特效權重：合成那一步依它在環境的色調映射與特效的保色相曲線之間混合（rgb 不動，泛光照舊）
    o = vec4(mix(sky, lit, w.a), glow * w.a);
}`;

export const BRIGHT_FRAG = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tColor; uniform float uThreshold;
void main(){ vec3 c = texture(tColor, vUv).rgb; float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uThreshold, uThreshold * 1.6, l), 1.0); }`;

export const BLUR_FRAG = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tColor; uniform vec2 uDir;
void main(){ vec3 c = texture(tColor, vUv).rgb * 0.227027;
  c += (texture(tColor, vUv + uDir * 1.3846).rgb + texture(tColor, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture(tColor, vUv + uDir * 3.2308).rgb + texture(tColor, vUv - uDir * 3.2308).rgb) * 0.070270;
  o = vec4(c, 1.0); }`;

/**
 * 泛光、曝光、暗角、色調映射、暗部偏藍亮部偏暖；輸出 sRGB、不透明。
 * 特效像素（tColor.a＝著色時的特效權重）的亮部保色相（ADR 0033）：逐通道 filmic 會把飽和的亮色壓成奶白
 * （vfx-relook §2.2）。特效先乘 uFxNorm（＝FX_TONE.EXPOSURE ÷（EMISSIVE_GAIN × 曝光），相對畫出來的顏色），
 * 中間調照環境同一條曲線（暗部的彩度照舊），最大通道映射後落在 uHueFrom～uHueTo 之間逐步換成
 * 「三通道同比例、最大通道走 filmic」的保色相版本。
 */
export const COMPOSITE_FRAG = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tColor, tBloom; uniform float uBloom, uExposure, uSplit, uVignette, uFxNorm, uHueFrom, uHueTo;
vec3 filmic(vec3 x){ x = max(x, 0.0); return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 tone(vec3 x){
    vec3 c = filmic(x);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return c * mix(vec3(1.0 - uSplit, 1.0, 1.0 + uSplit * 1.4), vec3(1.0 + uSplit, 1.0, 1.0 - uSplit * 0.8), smoothstep(0.08, 0.6, l));
}
void main(){
    vec4 hdr = texture(tColor, vUv);
    vec3 c = (hdr.rgb + texture(tBloom, vUv).rgb * uBloom) * uExposure;
    vec2 q = (vUv - 0.5) * vec2(1.0, 0.92);
    c *= mix(1.0 - uVignette, 1.0, smoothstep(0.95, 0.3, length(q) * 1.25));
    vec3 e = tone(c);
    if (hdr.a > 0.0) {
        vec3 x = max(c * uFxNorm, 0.0);
        float m = max(x.r, max(x.g, x.b));
        float fm = filmic(vec3(m)).r;
        vec3 keep = x * (fm / max(m, 1e-4));
        e = mix(e, mix(tone(x), keep, smoothstep(uHueFrom, uHueTo, fm)), hdr.a);
    }
    o = vec4(pow(e, vec3(1.0 / 2.2)), 1.0);
}`;
