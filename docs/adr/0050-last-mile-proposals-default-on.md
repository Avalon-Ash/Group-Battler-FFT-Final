# 0050 last-mile 提案 P1、P2、P5～P7 預設開

狀態：採用
日期：2026-12-09

## 背景

[0049](0049-default-3d-and-display-options.md) 把 3D 預設開，但畫面加料「其餘提案關」：鏡頭拉近（`cam`）、移軸（`tilt`）、飄落（`fall`）、網點（`dots`）。
整幀保色相曲線（`?tonecurve=hue`，last-mile 提案 P1）還只是網址試看開關，沒進正本表。
使用者 2026-12-09 在卡片上回答「預設開」。

## 決定

- `camClose`、`tiltShift`、`ambientFall`、`halftone` 的 `default` 改成 `true`。本份取代 0049「其餘提案關」那一句，其餘照舊。
- P1 進正本表，鍵 `hueCurve`（網址 `tonecurve=hue`／`tonecurve=0`），預設開。`constants/render3d.ts` 的 `R3D_TONE_CURVE` 刪掉，`Render3D` 改讀解析結果。
- 正本表加 `overriddenBy` 欄：`fxTone` 在 `hueCurve` 開著時沒有作用。判斷只在 `overridingOption()`，面板據此停用那一列，渲染器據此不畫特效權重那一次。
- 拿像素判斷或取樣的 3D 工具接 `renderer-pin.mjs` 的 `R3D_EXTRAS_OFF`（四項加料關）；色調曲線一般不關，它是出貨畫面的一部分；例外是門檻或取樣在 ACES 下定的工具：`r3d:shots`（亮度門檻、`r3d:palette` 色表，同 0049 釘 `light=0` 的理由）與 `r3d:fxtone-check`（驗 fxTone 本身）另釘 `tonecurve=0`。

## 放棄的做法

- 鏡頭拉近先不翻（顧問擔心手機記憶體，教訓 13）：量了 100 秒，五項全開畫布最高 99 MB、全關 80 MB（+19 MB，多在特效零件與字快取；教訓 13 的事故是 666→1147 MB），不擋。第一次 40 秒的量測（46／79 對 92／94）兩邊沒跑到平、場景組成不同，不算數。
- fxTone 與 hueCurve 同時生效：兩條曲線疊在一起，fxTone 的權重只是多一次繪製。

## 後果

- 3D 首次看到的畫面會拉近、島外模糊、有飄落與暗部網點。
- 新的 3D 像素檢查要接 `R3D_EXTRAS_OFF`，否則量到加料。
- 想加互斥或覆蓋關係的選項時，用 `overriddenBy`，不在面板或渲染器各寫一次。

## 證據

- `constants/displayOptions.ts`、`engine/render3d/Render3D.ts`、`tools/ui-e2e/lib/renderer-pin.mjs`
- `tests/DisplayOptions.test.ts`
- 量測（`tools/ui-e2e/out/chair-flags.txt`、`chair-3dpack2.txt`，不進版控）：`r3d:bench-gate --only=u40ult --gpu=high` 繪製中位 246 → 245；`perf:mem 100`（`r3d=1`，全關對全開）畫布中位 68 → 70 MB、最高 80 → 99 MB。
- `docs/plans/render-arch/last-mile.md` §7
