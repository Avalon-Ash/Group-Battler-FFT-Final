# 0092 選主角點技能時讓開舞台，在真戰場演完整招

狀態：採用
日期：2027-01-01

## 背景

選主角畫面（`PlaySetup`）原先用獨立小畫布（`HeroStage`）播 3D 模型待機與出手揮擊，沒有技能特效、受擊回饋、聲音與運鏡。使用者（2027-01-01）指出「選角時候有動作沒特效」，並在比較方案後選定「平常舞台，點技能切戰場」：待機、換職業、換陣營維持大隻的角色站在舞台上；點技能才切到背後真正的 3D 戰場對木樁完整施放，演完特效收乾淨再回到舞台，同時保留手機直拿、橫拿與桌機三種版面與配色不變。

同時，首屏啟動包體積已貼近預算上限（入口 227.6／228.5 kB、初始 304.3／304.9 kB），新增的試演邏輯不能拉進進入點。

## 決定

1. **同一套模擬、特效與音訊管線，不另寫簡化版演出。** 試演透過既有 `UI_COMMAND`（新增 `SET_REHEARSAL_MODE` 與 `EDIT_AGENT.mp`）操控主畫布背後的同一顆 `GameEngine`，單位走真實 `CombatSystem`、`SkillExecutor`、`HazardSystem`、`VisualSystem` 與 `AudioSystem`。
2. **試演不是對局，用單一旗標 `engine.isRehearsal` 隔離比賽規則。** 旗標唯一寫入者為 `UICommandSystem`（`SET_REHEARSAL_MODE` 屬 `IMMEDIATE_GAME_COMMANDS` 與 `SIM_NEUTRAL_COMMANDS`）。試演中跳過 `VictorySystem`、`ZoneSystem`、`AnnouncerSystem`、戰報日誌（`GameEngine.log`）與回放／開戰快照錄製（`CommandQueue`）；只有正在執行玩家指令（`order !== null`）的主角跑行為樹，木樁不帶技能也不跑 AI，既不還手又保留受擊、擊飛、拉推、恐懼逃跑、陷阱與狀態圖示。離開試演一律清盤、關閉旗標、重設 `viewInsets` 與鏡頭縮放，確保返回觀戰或按開戰進 PLAY 不帶入任何殘留。
3. **進選主角畫面即在舞台背後預先佈好平坦無遮擋的試演場，點技能立刻開演。** `MapGenerator.rebuild` 在試演模式把中央半徑 4 格壓平、半徑 5 格與前方視線清掉樹石（保留外圍地形與森林景觀），不改動一般對戰的地形生成與亂數流；重演或換招只 `CLEAR_BOARD`（`skipRebuild: true`）換人與木樁、不重建地圖。依技能分類（近戰／中距／遠程貫穿／治療增益／後撤／混合）自動擺放敵方或半血友方木樁，使五個職業、兩隊、四類共 170 招皆能即時起手並呈現實際效果。
4. **兩張 3D 畫布互斥繪製。** 在舞台待機時主戰場同步完 3 幀即暫停重繪（`hooks/useGameLoop.ts`）；點技能讓開舞台時暫停 `HeroStage` 的 `requestAnimationFrame`（`HeroStage.setPaused`），避免手機同時渲染兩份 WebGL 場景而掉幀。
5. **只讓舞台區域透出戰場，運鏡依未遮擋區域取景。** `PlaySetup` 的背景拆到 `::before`（試演期間以 `clip-path: polygon(evenodd, …)` 挖空 `.play-setup-stage` 矩形）與 `::after`（對齊同矩形做淡出／淡入過渡），版面與配色不動；量測舞台矩形寫入 `SET_VIEW_INSETS`。戰場視窗四角切掉、加金框與內側壓暗，和技能鈕同一套。演完等爆發特效粒子收乾淨再淡回舞台。
6. **一招一支鏡頭，由試演自己平滑。** `createRehearsalCamera` 每個畫面算一次位置，用臨界阻尼彈簧追目標，再以 `CAMERA_SNAP` 送出；不借觀戰鏡頭的跟隨速度（使用者可調，調慢會跟不上一招）。奧義先特寫主角，詠唱過半拉開看整個範圍，命中後貼著場上的人推近；大範圍的爆發等最後一下打完、看完整圈再推近。其他招詠唱只有 0.2～0.8 秒，從全景邊演邊推、命中再推。把人推飛的招先把落點算進取景，命中後不推近。開著 `prefers-reduced-motion: reduce` 時固定在全景。`tests/PlayRehearsal.test.ts` 在手機直拿、橫拿、桌機三種視窗逐招演完 170 招，檢查主角全程、目標命中後都在視窗裡。
7. **音訊於試演期間解除展示模式壓低，離開即還原。** `AudioSystem` 收到 `SET_REHEARSAL_MODE` 時把 `setShowcaseMix(isShowcase && !isRehearsal)` 切換回正常 SFX 音量並維持 `SHOWCASE_AMBIENT` 氛圍曲，不寫入使用者音量設定，離開後自動還原。
8. **試演控制器與運鏡全部延後載入。** `PlayRehearsal`、`RehearsalDirector` 與 `usePlayRehearsal` 只由已延後載入的 `PlaySetup` 引入，核心引擎只放最小隔離分支，守住入口與初始包體預算。

## 放棄的做法

- 在 `HeroStage` 小畫布另寫一套特效與受擊演出：與主戰場特效、傷害、狀態、音訊與運鏡分岔，維護兩份規則。
- 把試演邏輯塞進 `MatchFlowSystem` 與 `DirectorSystem`：兩者都在入口包裡，會直接撞破初始包體積預算（剩約 0.6 kB gzip）。
- 讓木樁設成 `controller: 'PLAYER'` 來讓它站著不動：會讓木樁同時長出主角金色輪廓光與頭頂箭頭，與主角混淆；改由 `engine.isRehearsal` 下只對 `order !== null` 的單位執行行為樹，主角與木樁辨識明確且主角放完普攻後也不會自己多打第二下。

## 後果

- 選主角畫面點擊任何技能（五職業 × 兩隊 × 四類共 170 招）皆可在真戰場看到完整特效、受擊／補血／狀態／位移／地面殘留、推近運鏡與正常音量音效，演完自動回到舞台；點骰子維持原狀，連點、中途換招、換角、換隊、返回與開戰皆無殘留。
- 一般對戰與回放的模擬流程、亂數與數值不變（`sim-fingerprint` 與既有關卡全數維持一致）；`PlaySetup` 延後包增加約 3.5 kB gzip，入口與初始包體留在既有上限內。
- 限制：試演場固定使用 `FOREST` 平頂中央平坦區，不隨背後原本的展示地圖地形變化；真手機 Safari 的觸控與實機幀率待實機確認。進選主角會清掉觀戰時自己縮放的倍率（不清的話鏡頭守住那個倍率，特寫推不進去），返回後由觀戰鏡頭重新取景。回退：revert 本次提交即可回復僅舞台動作預覽。

## 證據

- `engine/systems/match/PlayRehearsal.ts`
- `engine/presentation/RehearsalDirector.ts`
- `hooks/usePlayRehearsal.ts`
- `components/ui/play/PlaySetup.tsx`
- `engine/render3d/preview/HeroStage.ts`
- `hooks/useHeroStage.ts`
- `engine/game.ts`
- `engine/systems/ui/UICommandSystem.ts`
- `engine/systems/audio/AudioSystem.ts`
- `engine/presentation/DirectorSystem.ts`
- `engine/systems/map/MapGenerator.ts`
- `tests/PlayRehearsal.test.ts`
