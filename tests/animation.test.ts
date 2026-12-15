import { describe, it, expect } from 'vitest'
import {
  REEL_DURATION,
  evaluateAnimation,
  getPhaseStartTime,
  type AnimationState,
  type PhaseName,
} from '../src/animation/lilyAnimation'
import { VERIFIED_LANGUAGES } from '../src/data/languageCatalog'

function expectFiniteTuple(tuple: [number, number, number]) {
  expect(tuple).toHaveLength(3)
  for (const v of tuple) {
    expect(Number.isFinite(v)).toBe(true)
  }
}

describe('lilyAnimation', () => {
  it('evaluates key timestamps accurately', () => {
    const t0 = evaluateAnimation(0)
    expect(t0.elapsed).toBe(0)
    expect(t0.normalized).toBe(0)
    expect(t0.phase).toBe('bud')
    expect(t0.converge).toBe(0)
    expect(t0.stemReveal).toBe(0)
    expect(t0.bloom).toBe(0)
    expect(t0.disperse).toBe(0)
    expect(t0.phraseCount).toBe(0)
    expect(t0.languageCount).toBe(0)
    expect(t0.cameraPos[0]).toBeCloseTo(0, 5)
    expect(t0.cameraPos[1]).toBeCloseTo(0.1, 5)
    expect(t0.cameraPos[2]).toBeCloseTo(4.2, 5)

    const t2 = evaluateAnimation(2.0)
    expect(t2.phase).toBe('bud')
    expect(t2.converge).toBeGreaterThan(0)
    expect(t2.converge).toBeLessThan(1)
    expect(t2.stemReveal).toBe(0)
    expect(t2.bloom).toBe(0)
    expect(t2.disperse).toBe(0)
    expect(t2.phraseCount).toBeGreaterThan(0)
    expect(t2.phraseCount).toBeLessThan(22186)
    expect(t2.languageCount).toBeGreaterThan(0)
    expect(t2.languageCount).toBeGreaterThan(0)
    expect(t2.languageCount).toBeLessThan(VERIFIED_LANGUAGES.length)

    const t5 = evaluateAnimation(5.0)
    expect(t5.phase).toBe('stem')
    expect(t5.converge).toBe(1)
    expect(t5.stemReveal).toBeGreaterThan(0)
    expect(t5.stemReveal).toBeLessThan(1)
    expect(t5.bloom).toBeGreaterThan(0)
    expect(t5.bloom).toBeLessThan(1)
    expect(t5.disperse).toBe(0)
    expect(t5.phraseCount).toBe(22186)
    expect(t5.languageCount).toBe(VERIFIED_LANGUAGES.length)

    const t85 = evaluateAnimation(8.5)
    expect(t85.phase).toBe('bloom')
    expect(t85.bloom).toBeGreaterThan(0.8)
    expect(t85.bloom).toBeLessThan(1)

    const t10 = evaluateAnimation(10.0)
    expect(t10.phase).toBe('bloom')
    expect(t10.bloom).toBe(1)
    expect(t10.focusLanguage).toBe('tulu')

    expect(evaluateAnimation(13.8).focusLanguage).toBe('odia')
    expect(evaluateAnimation(17.2).focusLanguage).toBe('english')
    expect(evaluateAnimation(21.0).focusLanguage).toBeNull()

    const t12 = evaluateAnimation(12.0)
    expect(t12.phase).toBe('bloom')
    expect(t12.converge).toBe(1)
    expect(t12.stemReveal).toBe(1)
    expect(t12.bloom).toBe(1)
    expect(t12.disperse).toBe(0)

    const t18 = evaluateAnimation(18.0)
    expect(t18.phase).toBe('bloom')
    expect(t18.converge).toBe(1)
    expect(t18.bloom).toBe(1)
    expect(t18.disperse).toBe(0)

    const t245 = evaluateAnimation(24.5)
    expect(t245.phase).toBe('quote')
    expect(t245.bloom).toBeGreaterThan(0)
    expect(t245.bloom).toBeLessThan(1)
    expect(t245.disperse).toBeGreaterThan(0)
    expect(t245.disperse).toBeLessThan(1)

    const tWrap = evaluateAnimation(REEL_DURATION)
    expect(tWrap.elapsed).toBe(0)
    expect(tWrap.normalized).toBe(0)
    expect(tWrap.phase).toBe('bud')
    expect(tWrap.converge).toBe(0)
    expect(tWrap.bloom).toBe(0)
    expect(tWrap.disperse).toBe(0)
    expect(tWrap.cameraPos[0]).toBeCloseTo(t0.cameraPos[0], 5)
    expect(tWrap.cameraPos[1]).toBeCloseTo(t0.cameraPos[1], 5)
    expect(tWrap.cameraPos[2]).toBeCloseTo(t0.cameraPos[2], 5)
  })

  it('keeps converge, bloom, disperse in [0, 1] and camera coordinates finite across the reel', () => {
    const sampleTimes = [0, 2.0, 5.0, 12.0, 18.0, 24.5, 25.7, -1.5, 30.0]
    for (const t of sampleTimes) {
      const state = evaluateAnimation(t)
      expect(state.elapsed).toBeGreaterThanOrEqual(0)
      expect(state.elapsed).toBeLessThan(REEL_DURATION)
      expect(state.normalized).toBeGreaterThanOrEqual(0)
      expect(state.normalized).toBeLessThan(1)

      expect(state.converge).toBeGreaterThanOrEqual(0)
      expect(state.converge).toBeLessThanOrEqual(1)
      expect(state.stemReveal).toBeGreaterThanOrEqual(0)
      expect(state.stemReveal).toBeLessThanOrEqual(1)
      expect(state.bloom).toBeGreaterThanOrEqual(0)
      expect(state.bloom).toBeLessThanOrEqual(1)
      expect(state.disperse).toBeGreaterThanOrEqual(0)
      expect(state.disperse).toBeLessThanOrEqual(1)

      expect(Number.isFinite(state.flowerRotationY)).toBe(true)
      expectFiniteTuple(state.cameraPos)
      expectFiniteTuple(state.cameraTarget)
      expect(state.cameraTarget[1]).toBeGreaterThanOrEqual(-0.5)
      expect(state.cameraTarget[1]).toBeLessThanOrEqual(0.5)
    }
  })

  it('zooms into macro close-up around 12s-14s and pulls back cleanly by 21s', () => {
    const distance = (state: AnimationState) => {
      const dx = state.cameraPos[0] - state.cameraTarget[0]
      const dy = state.cameraPos[1] - state.cameraTarget[1]
      const dz = state.cameraPos[2] - state.cameraTarget[2]
      return Math.hypot(dx, dy, dz)
    }

    for (const t of [12.0, 13.0, 14.0]) {
      const macro = evaluateAnimation(t)
      expect(distance(macro)).toBeLessThan(1.5)
      expect(macro.bloom).toBe(1)
    }

    const pullback = evaluateAnimation(21.0)
    expect(distance(pullback)).toBeGreaterThan(3.0)
  })

  it('reaches target phraseCount (22186) and verified languageCount', () => {
    const at3s = evaluateAnimation(3.0)
    expect(at3s.languageCount).toBe(VERIFIED_LANGUAGES.length)

    const at4s = evaluateAnimation(4.0)
    expect(at4s.phraseCount).toBe(22186)
    expect(at4s.languageCount).toBe(VERIFIED_LANGUAGES.length)
  })

  it('supports zero-allocation out buffer reuse', () => {
    const out: AnimationState = {
      elapsed: 0,
      normalized: 0,
      phase: 'bud',
      converge: 0,
      stemReveal: 0,
      bloom: 0,
      disperse: 0,
      phraseCount: 0,
      languageCount: 0,
      flowerRotationY: 0,
      focusLanguage: null,
      focusBlend: 0,
      cameraPos: [0, 0, 0],
      cameraTarget: [0, 0, 0],
    }

    const res = evaluateAnimation(12.0, out)
    expect(res).toBe(out)
    expect(out.phase).toBe('bloom')
    expect(out.phraseCount).toBe(22186)
    expect(out.languageCount).toBe(VERIFIED_LANGUAGES.length)
  })

  it('returns valid phase start times in [0, REEL_DURATION)', () => {
    const phases: PhaseName[] = ['bud', 'stem', 'bloom', 'quote']
    const expected: Record<PhaseName, number> = {
      bud: 0,
      stem: 4.0,
      bloom: 8.5,
      quote: 20.0,
    }

    for (const phase of phases) {
      const start = getPhaseStartTime(phase)
      expect(start).toBe(expected[phase])
      expect(start).toBeGreaterThanOrEqual(0)
      expect(start).toBeLessThan(REEL_DURATION)
    }
  })
})
