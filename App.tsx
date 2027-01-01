import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { PlayPointerPort } from './hooks/useGameInput';
import GameCanvas from './components/GameCanvas';
import { ShowcaseOverlay } from './components/ui/showcase/ShowcaseOverlay';
import { SystemMenu } from './components/ui/SystemMenu';
import { WindowLayer } from './components/ui/window/WindowLayer';
import { RegisteredWindows } from './components/ui/window/windowRegistry';
import { useWindowActions, useWindowState } from './hooks/useWindowStore';
import { FactionWarning } from './components/ui/FactionWarning';
import { useGameApp } from './hooks/useGameApp';
import { EngineProvider } from './hooks/useEnginePort';
import { isCompactViewport, useCompactViewport } from './hooks/useCompactViewport';

// PLAY 模式的畫面延遲載入：展示模式用不到，不進進入點（docs/plans/play-mode.md P4）
const PlaySetup = lazy(() => import('./components/ui/play/PlaySetup').then((m) => ({ default: m.PlaySetup })));
const PlayResult = lazy(() => import('./components/ui/play/PlayResult').then((m) => ({ default: m.PlayResult })));
const PlayHUD = lazy(() => import('./components/ui/play/PlayHUD').then((m) => ({ default: m.PlayHUD })));
// 地圖編輯工具列只在手動模式（HUD 開著）出現，首屏的展示模式用不到；延遲載入讓出進入點預算（WORKLOG §2 DF）
const MapEditorToolbar = lazy(() => import('./components/ui/MapEditorToolbar').then((m) => ({ default: m.MapEditorToolbar })));
// 播放列在展示模式與 PLAY 模式是隱藏的（hidden），首屏用不到；一樣延遲載入讓出進入點預算（ADR 0026 K3 前置）
const PlaybackHUD = lazy(() => import('./components/ui/PlaybackHUD').then((m) => ({ default: m.PlaybackHUD })));
// 回放規則提示只在載入舊規則的回放時出現，首屏用不到：延遲載入讓出進入點預算
const ReplayNotice = lazy(() => import('./components/ui/ReplayNotice').then((m) => ({ default: m.ReplayNotice })));

function App() {
  const { engineRef, state, setters, actions } = useGameApp();
  const windowActions = useWindowActions();
  const inspectorState = useWindowState('inspector');
  const isInspectorOpen = inspectorState?.isOpen ?? false;
  const prevSelectedAgentIdRef = useRef<string | null>(null);
  const playPointerRef = useRef<PlayPointerPort | null>(null);
  const [playSetupOpen, setPlaySetupOpen] = useState(false);
  const isCompact = useCompactViewport();

  useEffect(() => {
    const currentId = state.selectedAgent?.id ?? null;
    const prevId = prevSelectedAgentIdRef.current;
    if (currentId !== prevId) {
      prevSelectedAgentIdRef.current = currentId;
      if (currentId && !isInspectorOpen) {
        windowActions.open('inspector');
      } else if (!currentId && isInspectorOpen) {
        windowActions.close('inspector');
      }
    }
  }, [state.selectedAgent, isInspectorOpen, windowActions]);

  // 手機上展示模式的視窗開著時標題卡會收起來：從 PLAY 或手動回到展示模式就把 SETTINGS 關掉，START 才看得到
  useEffect(() => {
    if (state.isShowcaseMode && isCompactViewport()) windowActions.close('settings');
  }, [state.isShowcaseMode, windowActions]);

  // PLAY 裡只有結算按「戰鬥記錄」才開紀錄視窗：進結算前、離開結算時都關掉，免得它自己跳出來、或在手機上擋掉 SETTINGS
  useEffect(() => {
    if (state.isPlayMode) return () => windowActions.close('logs');
  }, [state.isPlayMode, state.playOutcome, windowActions]);

  const isGameOver = state.appMode === 'GAME_OVER';
  /** 結算中：手動與 PLAY 看有沒有打完（平手沒有勝方），展示模式從分出勝負到下一局開打 */
  const isOver = isGameOver || state.winner !== null || state.playOutcome !== null;
  // PLAY 的結算和手動模式的結算開同一組視窗（戰鬥記錄）；appMode 這時仍是 PLAY
  const windowMode = state.playOutcome !== null ? 'GAME_OVER' : state.appMode;
  const hideHUD = state.isShowcaseMode || isGameOver || state.isPlayMode;

  const handleEnterManualMode = () => {
    windowActions.close('showcaseSettings');
    actions.enterManualMode();
  };

  return (
    <EngineProvider engine={engineRef.current}>
    <div data-hud={hideHUD ? 'off' : 'on'} className="h-dvh w-screen bg-surface-base text-fg-secondary overflow-hidden overflow-clip font-sans flex flex-col relative select-none">
      <FactionWarning show={state.showFactionWarning} />
      {state.replayNotice && (
        <Suspense fallback={null}>
          <ReplayNotice onDismiss={setters.dismissReplayNotice} />
        </Suspense>
      )}
      
      {state.isShowcaseMode && (
        // 選主角時藏起來但不卸下：返回時入口還停在 PLAY
        <div className={playSetupOpen ? 'hidden' : 'contents'}>
          <ShowcaseOverlay 
              onEnter={handleEnterManualMode}
              onPlay={() => setPlaySetupOpen(true)}
              battleSetup={state.battleSetup}
          />
        </div>
      )}

      <Suspense fallback={null}>
        {playSetupOpen && state.isShowcaseMode && (
          <PlaySetup
            isCompact={isCompact}
            onCancel={() => { setPlaySetupOpen(false); actions.resumeShowcase(); }}
            onStart={(hero) => { setPlaySetupOpen(false); actions.startPlay(hero); }}
          />
        )}
        {state.isPlayMode && state.playOutcome === null && (
          <PlayHUD onTogglePause={actions.togglePlay} onExit={actions.exitPlay} playPointerRef={playPointerRef} />
        )}
        {state.playOutcome !== null && (
          <PlayResult
            outcome={state.playOutcome}
            isCompact={isCompact}
            onNext={actions.nextPlayMatch}
            onMenu={actions.exitPlay}
            onOpenLogs={() => windowActions.open('logs')}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        <PlaybackHUD
            hidden={hideHUD}
            isPlaying={state.isPlaying}
            isOver={isOver}
            onTogglePlay={actions.togglePlay}
            onRestart={actions.handleReset}
            onRandom={actions.handleRandomBattlefield}
            onShowcase={actions.startShowcase}
        />
      </Suspense>
      {!isOver && !playSetupOpen && (
          <SystemMenu 
              mode={state.appMode}
              onLoadReplay={actions.loadReplay}
          />
      )}

      {/* Floating tool windows. RegisteredWindows keeps the windows whose modes include windowMode. */}
      <WindowLayer mode={windowMode}>
          <RegisteredWindows
              onCloseInspector={() => actions.handleSelectAgent(null)}
              mode={windowMode}
          />
      </WindowLayer>

      <div className="flex-1 min-h-0 relative z-0 bg-surface-panel touch-none">
            <GameCanvas 
                engine={engineRef.current} 
                tool={state.tool}
                selectedObstacle={state.selectedObstacle}
                hpInput={state.hpInput}
                selectedAgent={state.selectedAgent}
                isShowcaseMode={state.isShowcaseMode}
                isPlayMode={state.isPlayMode}
                isGameOver={isGameOver}
                spawnMode={state.spawnMode}
                draftRole={state.draftRole}
                draftBodyType={state.draftBodyType}
                onSelect={actions.handleSelectAgent} 
                winner={state.winner}
                winnerId={state.winnerId}
                winnerSide={state.winnerSide}
                battleSetup={state.battleSetup}
                rematch={actions.rematch}
                onReplay={actions.rewindToStart}
                onSaveReplay={actions.saveReplay}
                nextLevel={actions.handleNextLevel} 
                onOpenLogs={() => windowActions.open('logs')}
                playPointerRef={playPointerRef}
            />
      </div>
      {!hideHUD && (
        <Suspense fallback={null}>
          <MapEditorToolbar 
              tool={state.tool}
              setTool={setters.setTool}
              currentSceneId={state.currentSceneId}
              onSetScene={actions.handleSetScene}
              spawnMode={state.spawnMode} setSpawnMode={setters.setSpawnMode}
              draftRole={state.draftRole} setDraftRole={setters.setDraftRole}
              draftBodyType={state.draftBodyType} setDraftBodyType={setters.setDraftBodyType}
              hpInput={state.hpInput} setHpInput={setters.setHpInput}
              selectedObstacle={state.selectedObstacle} setSelectedObstacle={setters.setSelectedObstacle}
              hexLayout={state.hexLayout} onSetLayout={actions.handleUpdateLayout}
              onClear={actions.clearBoard}
          />
        </Suspense>
      )}
    </div>
    </EngineProvider>
  );
}

export default App;
