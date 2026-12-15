import React from 'react'
import type { PhaseName } from '../../animation/lilyAnimation'

export interface HudState {
  phase: PhaseName
  phraseCount: number
  languageCount: number
  progress: number
}

export interface HudOverlayProps {
  state: HudState
  isPlaying: boolean
  autoRotate: boolean
  onSelectPhase: (phase: PhaseName) => void
  onTogglePlay: () => void
  onRestart: () => void
  onToggleAutoRotate: () => void
  onResetCamera: () => void
}

const PHASES: { id: PhaseName; label: string }[] = [
  { id: 'bud', label: 'bud' },
  { id: 'stem', label: 'stem' },
  { id: 'bloom', label: 'bloom' },
  { id: 'quote', label: 'quote' },
]

export const HudOverlay: React.FC<HudOverlayProps> = ({
  state,
  isPlaying,
  autoRotate,
  onSelectPhase,
  onTogglePlay,
  onRestart,
  onToggleAutoRotate,
  onResetCamera,
}) => {
  const formattedPhrases = state.phraseCount.toLocaleString('en-US')
  const formattedLanguages = state.languageCount.toLocaleString('en-US')
  const progressPct = Math.max(0, Math.min(100, state.progress * 100))

  return (
    <div className="hud-root">
      {/* Top-left: Title & Live Counters */}
      <header className="hud-header">
        <div className="hud-title">Language of Love</div>
        <div className="hud-stats">
          <div className="hud-stat">
            <span className="hud-stat-value">{formattedPhrases}</span>
            <span className="hud-stat-label">sentences</span>
          </div>
          <span className="hud-stat-divider" aria-hidden="true" />
          <div className="hud-stat">
            <span className="hud-stat-value">{formattedLanguages}</span>
            <span className="hud-stat-label">languages</span>
          </div>
        </div>
      </header>

      {/* Center-bottom subtle romantic quote during 'quote' phase */}
      {state.phase === 'quote' && (
        <div className="hud-quote" aria-live="polite">
          <p className="hud-quote-line">“In every tongue, the heart speaks one bloom.”</p>
          <span className="hud-quote-sub">22,186 ways to say I love you</span>
        </div>
      )}

      {/* Bottom Controls Bar */}
      <footer className="hud-footer">
        <div className="hud-bar">
          {/* Progress hairline */}
          <div className="hud-progress-track" aria-hidden="true">
            <div className="hud-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="hud-controls-row">
            {/* Phase selector pills */}
            <nav className="hud-phases" aria-label="Animation phases">
              {PHASES.map((p, idx) => {
                const active = state.phase === p.id
                return (
                  <React.Fragment key={p.id}>
                    <button
                      type="button"
                      className={`hud-phase-btn${active ? ' is-active' : ''}`}
                      onClick={() => onSelectPhase(p.id)}
                      aria-current={active ? 'step' : undefined}
                    >
                      {p.label}
                    </button>
                    {idx < PHASES.length - 1 && (
                      <span className="hud-phase-dot" aria-hidden="true">
                        &bull;
                      </span>
                    )}
                  </React.Fragment>
                )
              })}
            </nav>

            {/* Playback & Camera Icon Buttons */}
            <div className="hud-actions">
              <button
                type="button"
                className="hud-icon-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M7 5.25a.75.75 0 0 1 1.14-.64l11 6.75a.75.75 0 0 1 0 1.28l-11 6.75A.75.75 0 0 1 7 18.75V5.25Z" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                className="hud-icon-btn"
                onClick={onRestart}
                aria-label="Restart animation"
                title="Restart"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              <button
                type="button"
                className={`hud-icon-btn${autoRotate ? ' is-active' : ''}`}
                onClick={onToggleAutoRotate}
                aria-label={autoRotate ? 'Disable auto-rotate' : 'Enable auto-rotate'}
                aria-pressed={autoRotate}
                title="Auto-Rotate"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c1.66 0 3-4.03 3-9s-1.34-9-3-9m0 18c-1.66 0-3-4.03-3-9s1.34-9 3-9" />
                </svg>
              </button>

              <button
                type="button"
                className="hud-icon-btn"
                onClick={onResetCamera}
                aria-label="Reset camera"
                title="Reset Camera"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 3h6v6" />
                  <path d="M9 21H3v-6" />
                  <path d="M21 3l-7 7" />
                  <path d="M3 21l7-7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
