import React, { useCallback, useState } from 'react'
import { getPhaseStartTime, type PhaseName } from './animation/lilyAnimation'
import { HudOverlay, type HudState } from './components/Controls/HudOverlay'
import { LilyScene } from './components/Lily/LilyScene'

const INITIAL_HUD_STATE: HudState = {
  phase: 'bud',
  phraseCount: 0,
  languageCount: 0,
  progress: 0,
}

export const App: React.FC = () => {
  const [hudState, setHudState] = useState<HudState>(INITIAL_HUD_STATE)
  const [isPlaying, setIsPlaying] = useState<boolean>(true)
  const [autoRotate, setAutoRotate] = useState<boolean>(true)
  const [seekTime, setSeekTime] = useState<number | null>(null)
  const [seekSignal, setSeekSignal] = useState<number>(0)
  const [resetSignal, setResetSignal] = useState<number>(0)

  const handleStateUpdate = useCallback((next: HudState) => {
    setHudState(next)
  }, [])

  const handleSelectPhase = useCallback((phase: PhaseName) => {
    setSeekTime(getPhaseStartTime(phase))
    setSeekSignal((n) => n + 1)
  }, [])

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev)
  }, [])

  const handleRestart = useCallback(() => {
    setSeekTime(0)
    setSeekSignal((n) => n + 1)
    setResetSignal((n) => n + 1)
    setIsPlaying(true)
  }, [])

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => !prev)
  }, [])

  const handleResetCamera = useCallback(() => {
    setResetSignal((n) => n + 1)
  }, [])

  return (
    <main className="app-shell">
      <LilyScene
        isPlaying={isPlaying}
        autoRotate={autoRotate}
        seekTime={seekTime}
        seekSignal={seekSignal}
        resetSignal={resetSignal}
        onStateUpdate={handleStateUpdate}
      />
      <HudOverlay
        state={hudState}
        isPlaying={isPlaying}
        autoRotate={autoRotate}
        onSelectPhase={handleSelectPhase}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onToggleAutoRotate={handleToggleAutoRotate}
        onResetCamera={handleResetCamera}
      />
    </main>
  )
}

export default App
