# 混音重做（不加新素材）

你在獨立 clone `C:\Git\_wt_audio`，分支 `feat/audio-mix`。先讀 `AGENTS.md`、`engine/audio/AudioEngine.ts`、`engine/systems/audio/AudioSystem.ts`、`data/audio/cues.ts`、`constants/audio.ts` 和它們的測試。

## 為什麼
使用者：「視覺目前 75 分，音效 40 分不到」，方向「厚重寫實，參考 DOTA」。把 40 隻混戰離線算成音檔量過：
- 每秒播 36.5 個音效；大招落地 0.3 秒內比同時的其他聲音**小 8 dB**，97% 的大招被蓋掉。
- 60～250 Hz 被所有聲音擠滿，佔 45% 能量，所以糊、沒重量。
原型 `docs/ref-audio/mix-prototype.py` 用同一場、同一批音檔換混音規則後：主要大招比其他大 12～13 dB、限幅最多壓 2 dB、整體響度不變。**你要把這套規則做進引擎，數字以原型為準。**

## 要做成
1. **層級取代手調音量**。每個 cue 只宣告 `tier`；`gain`、`priority` 拿掉。戰鬥四層：LEAD（大招落地）、HEAVY（重擊、死亡、崩塌、落地、非大招的轟隆）、MID（詠唱、控場、火、冰）、LIGHT（輕擊、揮空、弓、治療）。介面音、結算、擊殺播報另列層級：不低切、不讓位、不進殘響，**聽起來的音量和現在一樣**。
   每層定義目標響度、同時最多幾個、低切頻率、殘響送出量，全部放在 `constants/audio.ts` 一處。
2. **響度自動對齊**：音檔解碼後量一次最響 150 毫秒的 RMS 與尖峰，算出這個檔要乘多少才到層級的目標，單聲尖峰不超過 −7 dBFS；量測結果快取。換音檔不用再調數字。
3. **讓位**：LEAD 響起時 HEAVY／MID／LIGHT 與音樂退下（形狀照原型：約 10 毫秒內退、停 0.25 秒、約 0.7 秒回來；音樂退 6 dB）。0.8 秒內的第二個大招小 6 dB、不觸發讓位、沒有低頻層。玩家的音量設定不能被讓位蓋掉（讓位用自己的 GainNode）。
4. **低頻的重量**：LEAD 加一個合成的低頻（70 → 38 Hz、約 0.45 秒，衰減照原型），保持乾聲。
5. **空間**：一個共用的 `ConvolverNode`，脈衝響應用程式產生（有種子、決定性），五張地圖各自的長度與明暗寫成表；換地圖時切換，不爆音。
6. **總輸出限幅**：`DynamicsCompressorNode` 防爆音，平常不該動作。
7. 大招落地現在同時播 RUMBLE 與 ULT_IMPACT，改成只播 ULT_IMPACT（低頻層取代 RUMBLE）。
8. 讓主席能離線驗收：`AudioEngine` 可以注入 `BaseAudioContext`（例如 `OfflineAudioContext`），時間與節流讀 context 的時間。不要為此開公開的除錯後門。

## 硬限制
- 靜音、音量設定與存檔、第一次點擊喚醒、切分頁淡出、展示模式壓低、下載失敗重試、合成後備、播報互斥、換曲淡化：行為全部不變。
- 裝置沒有 `ConvolverNode` 或 `DynamicsCompressorNode` 時退回直通，不能沒聲音。
- 手機：每一聲最多多一個節點；低切與讓位做在層級的匯流排上，不是每一聲。
- 模擬與事件不動；`AudioSystem` 照舊只聽匯流排。
- 不加素材、不加套件、不 commit、不 push、不開瀏覽器、不跑整套測試與建置。`docs/HANDOFF.md`、`docs/TODO.md`、`docs/DECISIONS.md`、`docs/adr/**`、`CLAUDE.md`、`AGENTS.md` 不改。

## 驗收
- `npx tsc --noEmit` 0；音訊相關的單支測試全過，被刪欄位的測試改寫成驗新規則，不能只刪掉。
- 新測試：每個 cue 都有層級；響度換算（含尖峰上限）；LEAD 讓位與 0.8 秒內第二個大招；層級滿了怎麼取捨；沒有 convolver／compressor 時仍有聲音；玩家音量不被讓位改掉；介面音與播報的音量和舊版相同。
- 回報：先寫結論（300 字內），再列改檔、和原型不同的地方與理由、你沒把握的地方。

長指令照 `AGENTS.md` 分段跑。硬限制互相衝突就停下回報。
