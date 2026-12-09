**[推測] 顧問與 Astra 的共同決定：先做一次 iPhone 關橋檢查。** 手機交付暫留開燈舊管線，下一包等結果再定。這六分鐘能回答一個會改變決策的問題：保留目前的 3D 世界，假使畫家橋成本全消失，還剩多少幀時間可把畫面補完整？

**[已查證]** α 落在開案書的「輸了，回來談」。iPhone 14 Pro 上，r3d 對 `lit=0`，20 人平均為 49.2 對 55.6 FPS，40 人加奧義為 16.8 對 21.5，兩組 1% low 也輸。r3d 當趟沒有變黑、重啟或遺失 context，穩態上傳為零。替身把排名判反；桌機的提交 40%、記錄 22%、全關橋 49.4 FPS，都不足以推算手機餘裕。包 1 的危害直出也只讓替身 FPS 增加約 6～9%，繪製仍逾 2,500 次（`ea9e4902` 的 `measure-u40ult.json`）。[開案分支](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/seams.md:26) · [α 實測](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/alpha-iphone.md:5) · [桌機拆解](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/measure-cpu-breakdown.md:128)

**[推測] 六分鐘只跑最重回放，橋開 → 關 → 開，各 120 秒。** 同建置、同回放區段，固定畫質並逐段核對實際繪圖解析度。關橋要跳過記錄、同步與提交；單位、陰影、打光、後製和模擬照跑。記平均 FPS、1% low、p95 幀時間與重啟／context 事件。兩段橋開若明顯漂移，或手機休眠，保留不確定性。這趟省下「再關單位與陰影」的一組，把時間用來辨認熱降頻或順序效應。α 的 `225×113` 只在收尾讀到。[α 解析度紀錄](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/alpha-iphone.md:12)

**[推測]** 若關橋後仍只略高於 21.5 FPS、尾幀仍慢，就停下「保持現有世界、只改橋」的長鏈；剩餘成本仍包含模擬、HUD 等，不能單指陰影。若接近 60 FPS 且尾幀改善，只值得做一個補回必要畫面的代表場，再驗實機與盲評。介於兩者就帶回毫秒差，暫緩整批搬遷。21.5 是關燈參照；這個上限只適用於固定畫質與現有橋外實作。

**[推測]** 這次拿掉「每幀必跑 painter」來挑戰原假設，值得做一次。若把缺畫面的高 FPS 當成交付證明，或用低 FPS 淘汰所有 3D，就重犯了硬鑽的毛病。[檢討](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:146)

### 阻礙

**[已查證]** 開燈舊管線的 9v9 平均 29.2 FPS、20 人多奧義低點約 18，均非同回放，尚不能判交付勝負。指定文件皆已讀；查讀時遇到路徑誤植、搜尋未命中、PowerShell 編碼受限及 Python 不在 PATH，已用正確路徑、Git 與 Node 補查。本次全程只讀。[舊管線實測](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:48)
