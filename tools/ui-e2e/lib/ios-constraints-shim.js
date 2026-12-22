// ╔══════════════════════════════════════════════════════════════════╗
// ║  ios-constraints-shim — 在桌機瀏覽器裡模擬 iPhone 會出事的條件   ║
// ║  職責：頁面的程式執行前注入（Playwright addInitScript）。做四件  ║
// ║        事，結果放在 window.__IOS_SIM__：                         ║
// ║    1. 上傳偵測：貼圖上傳的來源是 2D 畫布（或由畫布產生的         ║
// ║       ImageBitmap）就記一筆，連同位元組數；ALPHA／LUMINANCE      ║
// ║       格式、開著 UNPACK_FLIP_Y 的上傳另外記（WebKit 會走 CPU     ║
// ║       轉換，docs/archive/plans/ios-webgl-research.md）。                 ║
// ║    2. 記憶體記帳：貼圖、renderbuffer、畫布各佔多少位元組，       ║
// ║       記下目前值與最高值。                                       ║
// ║    3. 能力裁剪：getExtension／getSupportedExtensions／           ║
// ║       getParameter 只回報裝置設定檔裡有的（iPhone 沒有的擴充     ║
// ║       回 null，上限取較小的）。                                  ║
// ║    4. 幀計數：數 requestAnimationFrame 的回呼次數。              ║
// ║  上游：tools/ui-e2e/ios-sim.mjs 先設好 window.__IOS_SIM_CONFIG__ ║
// ║  [ARCH] 這是模型，不是 iPhone：只抓「已知會出事的型態」。位元組  ║
// ║  是估計值（不含顯示卡驅動的額外配置）。判定門檻在 ios-sim.mjs。  ║
// ╚══════════════════════════════════════════════════════════════════╝
(() => {
    const config = window.__IOS_SIM_CONFIG__ || {};
    const profile = config.profile || null;
    const MB = 1024 * 1024;

    const sim = {
        frames: 0,
        uploads: { canvas: 0, canvasBytes: 0, bitmap: 0, bitmapBytes: 0, slowFormat: 0, flipY: 0 },
        memory: { textureBytes: 0, renderbufferBytes: 0, canvasBytes: 0, peakBytes: 0, peakTextureBytes: 0, peakRenderbufferBytes: 0, peakGpuBytes: 0 },
        denied: { extensions: {}, powerPreference: 0 },
        canvases: 0,
        snapshot() {
            return JSON.parse(JSON.stringify({ frames: sim.frames, uploads: sim.uploads, memory: sim.memory, denied: sim.denied, canvases: sim.canvases }));
        },
    };
    window.__IOS_SIM__ = sim;

    const touchPeak = () => {
        const total = sim.memory.textureBytes + sim.memory.renderbufferBytes + sim.memory.canvasBytes;
        if (total > sim.memory.peakBytes) sim.memory.peakBytes = total;
        // 貼圖與 renderbuffer 各自的最高值，以及兩者合計的最高值（r3d-bench-gate 用；不含畫布）
        const m = sim.memory;
        if (m.textureBytes > m.peakTextureBytes) m.peakTextureBytes = m.textureBytes;
        if (m.renderbufferBytes > m.peakRenderbufferBytes) m.peakRenderbufferBytes = m.renderbufferBytes;
        if (m.textureBytes + m.renderbufferBytes > m.peakGpuBytes) m.peakGpuBytes = m.textureBytes + m.renderbufferBytes;
    };

    // ── 幀計數 ───────────────────────────────────────────────────────
    const nativeRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => nativeRaf((t) => {
        sim.frames++;
        cb(t);
    });

    // ── 畫布記帳（2D 與 WebGL 的畫布都算；被回收時扣掉）──────────────
    const CANVAS_BPP = 4;
    const canvasBytes = new WeakMap();
    const registry = typeof FinalizationRegistry === 'function'
        ? new FinalizationRegistry((bytes) => { sim.memory.canvasBytes -= bytes.value; sim.canvases--; })
        : null;
    const trackCanvas = (canvas) => {
        const bytes = canvas.width * canvas.height * CANVAS_BPP;
        let holder = canvasBytes.get(canvas);
        if (!holder) {
            holder = { value: 0 };
            canvasBytes.set(canvas, holder);
            sim.canvases++;
            if (registry) registry.register(canvas, holder);
        }
        sim.memory.canvasBytes += bytes - holder.value;
        holder.value = bytes;
        touchPeak();
    };
    const hookCanvas = (Ctor) => {
        if (!Ctor) return;
        const native = Ctor.prototype.getContext;
        Ctor.prototype.getContext = function (type, attrs) {
            if (attrs && attrs.powerPreference === 'high-performance') sim.denied.powerPreference++;
            const ctx = native.call(this, type, attrs);
            if (ctx) trackCanvas(this);
            return ctx;
        };
        for (const prop of ['width', 'height']) {
            const desc = Object.getOwnPropertyDescriptor(Ctor.prototype, prop);
            if (!desc || !desc.set) continue;
            Object.defineProperty(Ctor.prototype, prop, {
                configurable: true,
                enumerable: desc.enumerable,
                get: desc.get,
                set(v) {
                    desc.set.call(this, v);
                    if (canvasBytes.has(this)) trackCanvas(this);
                },
            });
        }
    };
    hookCanvas(window.HTMLCanvasElement);
    hookCanvas(window.OffscreenCanvas);

    // ── 由畫布產生的 ImageBitmap 也算畫布來源 ─────────────────────────
    const isCanvas = (x) => (window.HTMLCanvasElement && x instanceof HTMLCanvasElement)
        || (window.OffscreenCanvas && x instanceof OffscreenCanvas);
    const fromCanvas = new WeakSet();
    if (window.createImageBitmap) {
        const native = window.createImageBitmap.bind(window);
        window.createImageBitmap = (source, ...rest) => native(source, ...rest).then((bitmap) => {
            if (isCanvas(source)) fromCanvas.add(bitmap);
            return bitmap;
        });
    }

    // ── WebGL：上傳偵測、貼圖與 renderbuffer 記帳、能力裁剪 ───────────
    const GL = { ALPHA: 0x1906, LUMINANCE: 0x1909, LUMINANCE_ALPHA: 0x190A, UNPACK_FLIP_Y_WEBGL: 0x9240 };
    /** 內部格式或型別 → 每像素位元組（估計；沒列到的當 4） */
    const BPP = {
        0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C43: 4, 0x8C41: 4, // R8 RG8 RGB8 RGBA8 SRGB8_A8 SRGB8
        0x822D: 2, 0x822F: 4, 0x881B: 8, 0x881A: 8, // R16F RG16F RGB16F RGBA16F
        0x822E: 4, 0x8230: 8, 0x8815: 16, 0x8814: 16, // R32F RG32F RGB32F RGBA32F
        0x8C3A: 4, // R11F_G11F_B10F
        0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, // DEPTH16 DEPTH24 DEPTH32F DEPTH24_STENCIL8 DEPTH32F_STENCIL8
        0x1906: 1, 0x1909: 1, 0x190A: 2,
    };
    const TYPE_BPP = { 0x140B: 8, 0x8D61: 8, 0x1406: 16 }; // HALF_FLOAT、HALF_FLOAT_OES、FLOAT（RGBA）
    const bytesPerPixel = (internalFormat, type) => BPP[internalFormat] || TYPE_BPP[type] || 4;
    const mipChain = (w, h, levels) => {
        let total = 0;
        for (let i = 0; i < levels && (w > 0 || h > 0); i++) {
            total += Math.max(1, w) * Math.max(1, h);
            w >>= 1;
            h >>= 1;
        }
        return total;
    };

    const allowExt = profile && profile.webgl2 && Array.isArray(profile.webgl2.extensions) ? new Set(profile.webgl2.extensions) : null;
    const limits = (profile && profile.webgl2 && profile.webgl2.parameters) || {};

    const hookGl = (Ctor) => {
        if (!Ctor) return;
        const proto = Ctor.prototype;
        const state = new WeakMap(); // gl → { bound: {target: texture}, rb, flipY, tex: WeakMap, rbs: WeakMap }
        const stateOf = (gl) => {
            let s = state.get(gl);
            if (!s) {
                s = { bound: {}, rb: null, flipY: false, tex: new WeakMap(), rbs: new WeakMap() };
                state.set(gl, s);
            }
            return s;
        };
        const setTexBytes = (gl, target, level, bytes) => {
            const s = stateOf(gl);
            // 立方體貼圖的六個面共用一個綁定點
            const key = target >= 0x8515 && target <= 0x851A ? 0x8513 : target;
            const tex = s.bound[key];
            if (!tex) return;
            let rec = s.tex.get(tex);
            if (!rec) {
                rec = { levels: {}, total: 0 };
                s.tex.set(tex, rec);
            }
            const slot = `${target}:${level}`;
            const delta = bytes - (rec.levels[slot] || 0);
            rec.levels[slot] = bytes;
            rec.total += delta;
            sim.memory.textureBytes += delta;
            touchPeak();
        };
        const wrap = (name, fn) => {
            const native = proto[name];
            if (typeof native !== 'function') return;
            proto[name] = function (...args) { return fn.call(this, native, args); };
        };

        wrap('bindTexture', function (native, args) {
            stateOf(this).bound[args[0]] = args[1];
            return native.apply(this, args);
        });
        wrap('deleteTexture', function (native, args) {
            const rec = args[0] && stateOf(this).tex.get(args[0]);
            if (rec) {
                sim.memory.textureBytes -= rec.total;
                stateOf(this).tex.delete(args[0]);
            }
            return native.apply(this, args);
        });
        wrap('pixelStorei', function (native, args) {
            if (args[0] === GL.UNPACK_FLIP_Y_WEBGL) stateOf(this).flipY = !!args[1];
            return native.apply(this, args);
        });
        const noteSource = (gl, source, format) => {
            if (!source || typeof source !== 'object' || ArrayBuffer.isView(source)) return;
            const w = source.width || source.videoWidth || 0;
            const h = source.height || source.videoHeight || 0;
            if (isCanvas(source)) {
                sim.uploads.canvas++;
                sim.uploads.canvasBytes += w * h * CANVAS_BPP;
            } else if (window.ImageBitmap && source instanceof ImageBitmap) {
                if (fromCanvas.has(source)) {
                    sim.uploads.canvas++;
                    sim.uploads.canvasBytes += w * h * CANVAS_BPP;
                } else {
                    sim.uploads.bitmap++;
                    sim.uploads.bitmapBytes += w * h * CANVAS_BPP;
                }
            } else {
                return;
            }
            if (format === GL.ALPHA || format === GL.LUMINANCE || format === GL.LUMINANCE_ALPHA) sim.uploads.slowFormat++;
            if (stateOf(gl).flipY) sim.uploads.flipY++;
        };
        wrap('texImage2D', function (native, args) {
            // (target, level, internalformat, format, type, source) 或 (target, level, internalformat, w, h, border, format, type, pixels)
            if (args.length <= 6) {
                const src = args[5];
                noteSource(this, src, args[3]);
                const w = (src && (src.width || src.videoWidth)) || 0;
                const h = (src && (src.height || src.videoHeight)) || 0;
                setTexBytes(this, args[0], args[1], w * h * bytesPerPixel(args[2], args[4]));
            } else {
                noteSource(this, args[8], args[6]);
                setTexBytes(this, args[0], args[1], args[3] * args[4] * bytesPerPixel(args[2], args[7]));
            }
            return native.apply(this, args);
        });
        wrap('texSubImage2D', function (native, args) {
            if (args.length <= 7) noteSource(this, args[6], args[4]);
            else noteSource(this, args[8], args[6]);
            return native.apply(this, args);
        });
        wrap('texStorage2D', function (native, args) {
            setTexBytes(this, args[0], 'storage', mipChain(args[3], args[4], args[1]) * bytesPerPixel(args[2]));
            return native.apply(this, args);
        });
        wrap('texStorage3D', function (native, args) {
            setTexBytes(this, args[0], 'storage', mipChain(args[3], args[4], args[1]) * args[5] * bytesPerPixel(args[2]));
            return native.apply(this, args);
        });
        wrap('texImage3D', function (native, args) {
            setTexBytes(this, args[0], args[1], args[3] * args[4] * args[5] * bytesPerPixel(args[2], args[8]));
            return native.apply(this, args);
        });
        wrap('generateMipmap', function (native, args) {
            // mip 鏈約多三分之一：用第 0 層估
            const s = stateOf(this);
            const rec = s.bound[args[0]] && s.tex.get(s.bound[args[0]]);
            if (rec && !rec.levels.mips) {
                const base = rec.levels[`${args[0]}:0`] || 0;
                rec.levels.mips = Math.floor(base / 3);
                rec.total += rec.levels.mips;
                sim.memory.textureBytes += rec.levels.mips;
                touchPeak();
            }
            return native.apply(this, args);
        });

        wrap('bindRenderbuffer', function (native, args) {
            stateOf(this).rb = args[1];
            return native.apply(this, args);
        });
        const setRbBytes = (gl, bytes) => {
            const s = stateOf(gl);
            if (!s.rb) return;
            const prev = s.rbs.get(s.rb) || 0;
            s.rbs.set(s.rb, bytes);
            sim.memory.renderbufferBytes += bytes - prev;
            touchPeak();
        };
        wrap('renderbufferStorage', function (native, args) {
            setRbBytes(this, args[2] * args[3] * bytesPerPixel(args[1]));
            return native.apply(this, args);
        });
        wrap('renderbufferStorageMultisample', function (native, args) {
            setRbBytes(this, args[3] * args[4] * bytesPerPixel(args[2]) * Math.max(1, args[1]));
            return native.apply(this, args);
        });
        wrap('deleteRenderbuffer', function (native, args) {
            const s = stateOf(this);
            const prev = args[0] && s.rbs.get(args[0]);
            if (prev) {
                sim.memory.renderbufferBytes -= prev;
                s.rbs.delete(args[0]);
            }
            return native.apply(this, args);
        });

        // 能力裁剪：設定檔沒有的擴充當作不存在；數值上限取較小的
        if (allowExt) {
            wrap('getExtension', function (native, args) {
                if (!allowExt.has(args[0])) {
                    sim.denied.extensions[args[0]] = (sim.denied.extensions[args[0]] || 0) + 1;
                    return null;
                }
                return native.apply(this, args);
            });
            wrap('getSupportedExtensions', function (native, args) {
                const list = native.apply(this, args) || [];
                return list.filter((name) => allowExt.has(name));
            });
        }
        wrap('getParameter', function (native, args) {
            const real = native.apply(this, args);
            const cap = limits[args[0]];
            return typeof cap === 'number' && typeof real === 'number' ? Math.min(real, cap) : real;
        });
    };
    hookGl(window.WebGL2RenderingContext);
    hookGl(window.WebGLRenderingContext);

    sim.toMB = (bytes) => Math.round((bytes / MB) * 10) / 10;
})();
