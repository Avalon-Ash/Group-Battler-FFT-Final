# 0065 3D 單位改由設定稿轉成模型，一張材質分成六種受光

狀態：採用
日期：2026-12-22

## 背景

使用者 2026-12-22：「當初的角色是換皮……FFT 一直都是我們的參考標竿」「目前渲染出來材質沒有拆分」「三視圖轉 3D 我們有點土法煉鋼，你應該先上網找方法」「雙陣營每個職業都要男女」。
在這之前 3D 單位是 KayKit 的身體換貼圖，手捏的四版也都被退回。FFT 重製版只當品質標尺，不照抄角色與畫風。

## 決定

1. **人物來源**：20 隻各有定案的設定稿（`art-source/units/concept/`）。設定稿畫成四視圖，用 Pixal3D 在本機轉成 3D，再由 `tools/assets/units/build.py` 減面、投影上色、蒙皮。執行時只有成品 glb，不帶生成器。
2. **骨架與動作不變**：仍是 KayKit 的 41 根骨頭與動作名，頭頂高度 `R3D_UNIT.MODEL_HEAD_TOP` 不變，帽子與頭髮可以高過它。手持物掛在手的插槽，大小與握法在 `props.py`。
3. **一隻一個網格、一個材質、一張 512² 貼圖**（合批照 0043），材質種類寫在資料裡：
   - 底色貼圖的 alpha：1 霧面、0.5 金屬、0 發光。著色器讀完就設回 1，淡出仍只看材質的 opacity。
   - 頂點色：紅是遮蔽，綠是柔高光（皮革、頭髮），藍是絨毛（布、毛）。白色等於都沒有，舊格式的模型照樣能用。
4. **受光**：明暗交界改成柔的色帶；金屬的反射是算出來的天空與地平線，不取環境貼圖；輪廓不朝天的一側壓暗，朝天的一側撿天光。參數都在 `R3D_UNIT`。
5. **顏色在組裝時為戰場重調**（`build.py` 的 `grade`）：同一隊的藍收到同一個色相，隊伍的藍與紅加深，暗部再壓深。設定稿是畫在白紙上的，原色放到熔岩與冰原上會融進背景。
6. **材質 alpha 要逐像素保留**：打包用 `tools/assets/units/pack.mjs`，貼圖不准改成有損 alpha。
7. 2.5D 的精靈不動。變羊的模型沿用。

## 放棄的做法

- 繼續換 KayKit 的貼圖：頭身比、衣服的形與髮型都改不了。
- 程式手捏：四版都被退，辨識度比換皮版還低。
- 付費或上雲端的圖生 3D：設定稿不外傳，也不花錢。
- 每種材質一個網格：會打破一隻一次繪製，合批失效。
- 直接用生成器的貼圖：會在太陽穴多印一對眼睛，髮際線也糊。

## 後果

- 一隻約 7,400～8,600 個三角形、0.7～0.9 MB，比換皮版大約四成。
- 重做一隻要本機的 ComfyUI 與 Pixal3D（顯存峰值約 11.6 GB），環境不在 repo 裡；步驟在 `docs/plans/unit-remodel.md`。只改握法、大小、顏色時用原網格重跑 `build.py` 即可；原網格約 350 MB，備份在本機素材區，不在 repo。
- `tools/assets/blender/export_unit_glb.py` 與 `tools/assets/gltf/build-units.mjs` 只剩 2.5D 與試作頁在用。

## 證據

- `tools/assets/units/build.py`、`tools/assets/units/skin.py`、`tools/assets/units/props.py`、`tools/assets/units/pack.mjs`
- `engine/render3d/scene/units/UnitMaterial.ts`
- `tests/Render3DUnitMaterial.test.ts`
- `docs/plans/unit-remodel.md`
