import { VERIFIED_LANGUAGES } from '../data/languageCatalog'

export const REEL_DURATION = 25.7

export type PhaseName = 'bud' | 'stem' | 'bloom' | 'quote'
export type FocusLanguage = 'tulu' | 'odia' | 'english'

export interface AnimationState {
  elapsed: number
  normalized: number
  phase: PhaseName
  converge: number
  stemReveal: number
  bloom: number
  disperse: number
  phraseCount: number
  languageCount: number
  flowerRotationY: number
  focusLanguage: FocusLanguage | null
  focusBlend: number
  cameraPos: [number, number, number]
  cameraTarget: [number, number, number]
}

const TARGET_PHRASE_COUNT = 22186
const TARGET_LANGUAGE_COUNT = VERIFIED_LANGUAGES.length
const TWO_PI = Math.PI * 2

const PHASE_START_TIMES: Record<PhaseName, number> = {
  bud: 0,
  stem: 4.0,
  bloom: 8.5,
  quote: 20.0,
}

interface CameraKeyframe {
  readonly time: number
  readonly pos: readonly [number, number, number]
  readonly target: readonly [number, number, number]
}

const CAMERA_KEYFRAMES: readonly CameraKeyframe[] = [
  // 0.0s - 4.0s (bud -> stem): pulls out & orbits as the stem & bud form
  { time: 0.0, pos: [0, 0.1, 4.2], target: [0, 0.15, 0] },
  { time: 4.0, pos: [1.2, 0.75, 3.3], target: [0, 0.05, 0] },
  // 4.0s - 8.5s (stem -> bloom opening): orbits to show the 6 lily tepals splaying wide open
  { time: 8.5, pos: [0.45, 0.55, 2.85], target: [0.02, 0.18, 0.05] },
  // 8.5s - 15.5s (Macro Text Zoom): zooms in close & glides across curved tepal surface & stamen heart
  { time: 11.0, pos: [-0.35, 0.42, 1.25], target: [0.08, 0.28, 0.15] },
  { time: 15.5, pos: [0.38, 0.25, 1.18], target: [0.08, 0.28, 0.15] },
  // 15.5s - 19.5s (Leaf/Stem Macro Sweep): glides past emerald text-covered lance leaves
  { time: 18.0, pos: [-0.75, -0.45, 1.65], target: [0, -0.35, 0] },
  // 19.5s - 23.0s (quote pull-back): frames the entire wide-open lily above the quote
  { time: 21.0, pos: [0.55, 0.45, 3.65], target: [0, -0.15, 0] },
  { time: 23.0, pos: [0.45, 0.35, 3.85], target: [0, -0.05, 0] },
  // 23.0s - 25.7s: returns smoothly to [0, 0.1, 4.2] for seamless loop
  { time: REEL_DURATION, pos: [0, 0.1, 4.2], target: [0, 0.15, 0] },
]

function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

/** Quintic smoothstep (6t^5 - 15t^4 + 10t^3) with zero 1st and 2nd derivatives at endpoints. */
function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

/** Cubic smoothstep (3t^2 - 2t^3). */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function cosineEase(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t))
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  )
}

function wrapElapsed(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds)) return 0
  const mod = ((elapsedSeconds % REEL_DURATION) + REEL_DURATION) % REEL_DURATION
  return mod >= REEL_DURATION ? 0 : mod + 0
}

function getPhaseAtTime(elapsed: number): PhaseName {
  if (elapsed < PHASE_START_TIMES.stem) return 'bud'
  if (elapsed < PHASE_START_TIMES.bloom) return 'stem'
  if (elapsed < PHASE_START_TIMES.quote) return 'bloom'
  return 'quote'
}

function evaluateCamera(
  elapsed: number,
  outPos: [number, number, number],
  outTarget: [number, number, number]
): void {
  const count = CAMERA_KEYFRAMES.length
  let seg = count - 2
  for (let i = 0; i < count - 1; i++) {
    if (elapsed <= CAMERA_KEYFRAMES[i + 1].time) {
      seg = i
      break
    }
  }

  const k1 = CAMERA_KEYFRAMES[seg]
  const k2 = CAMERA_KEYFRAMES[seg + 1]
  // Wrap neighbor keyframes across the loop boundary (k0 == k_{count-1}).
  const k0 = seg === 0 ? CAMERA_KEYFRAMES[count - 2] : CAMERA_KEYFRAMES[seg - 1]
  const k3 = seg + 1 === count - 1 ? CAMERA_KEYFRAMES[1] : CAMERA_KEYFRAMES[seg + 2]

  const span = k2.time - k1.time
  const t = span > 0 ? clamp01((elapsed - k1.time) / span) : 0

  for (let axis = 0; axis < 3; axis++) {
    outPos[axis] = catmullRom1D(k0.pos[axis], k1.pos[axis], k2.pos[axis], k3.pos[axis], t)
    outTarget[axis] = catmullRom1D(
      k0.target[axis],
      k1.target[axis],
      k2.target[axis],
      k3.target[axis],
      t
    )
  }
}

/**
 * Returns the start timestamp (in seconds, within [0, REEL_DURATION)) for a given reel phase.
 */
export function getPhaseStartTime(phase: PhaseName): number {
  return PHASE_START_TIMES[phase]
}

/**
 * Evaluates the 25.7-second looping Reel animation state at `elapsedSeconds`.
 * Pass an optional `out` AnimationState to avoid per-frame allocations.
 */
export function evaluateAnimation(elapsedSeconds: number, out?: AnimationState): AnimationState {
  const elapsed = wrapElapsed(elapsedSeconds)
  const normalized = elapsed / REEL_DURATION
  const phase = getPhaseAtTime(elapsed)

  // Converge: 0 -> 1 during 0.0s - 3.5s, holds 1 until 23.5s, gently eases 1 -> 0 through 25.7s.
  let converge = 1
  if (elapsed < 3.5) {
    converge = smootherstep(0.0, 3.5, elapsed)
  } else if (elapsed > 23.5) {
    converge = 1 - smootherstep(23.5, REEL_DURATION, elapsed)
  }

  // Stem reveal: 0 -> 1 during 2.0s - 6.5s, holds 1 until 23.5s, gently fades for loop.
  let stemReveal = 1
  if (elapsed < 2.0) {
    stemReveal = 0
  } else if (elapsed < 6.5) {
    stemReveal = smootherstep(2.0, 6.5, elapsed)
  } else if (elapsed > 23.5) {
    stemReveal = 1 - smootherstep(23.5, REEL_DURATION, elapsed)
  }

  // Bloom: 0 -> 1 smoothly eased during 3.5s - 10.0s (~87% open at 8.5s),
  // holds open through 22.8s, gently closes 22.8s - 25.7s.
  let bloom = 0
  if (elapsed >= 3.5 && elapsed < 10.0) {
    bloom = cosineEase((elapsed - 3.5) / (10.0 - 3.5))
  } else if (elapsed >= 10.0 && elapsed <= 22.8) {
    bloom = 1
  } else if (elapsed > 22.8) {
    bloom = 1 - smootherstep(22.8, REEL_DURATION, elapsed)
  }

  // Disperse: 0 -> 1 during 22.8s - 25.7s for seamless loop.
  const disperse = elapsed > 22.8 ? smootherstep(22.8, REEL_DURATION, elapsed) : 0

  // Phrase and language counters tick up during the opening bud phase and hold.
  const phraseProgress = elapsed < 4.0 ? smoothstep(0.0, 4.0, elapsed) : 1
  const phraseCount = Math.round(TARGET_PHRASE_COUNT * phraseProgress)

  const languageProgress = elapsed < 3.0 ? smoothstep(0.0, 3.0, elapsed) : 1
  const languageCount = Math.round(TARGET_LANGUAGE_COUNT * languageProgress)

  // Continuous graceful rotation completing one full revolution per reel loop.
  const flowerRotationY = TWO_PI * normalized

  // Deterministic cinematic language zoom sequence during bloom:
  //   1st: Tulu   (8.5s  - 12.2s)
  //   2nd: Odia   (12.2s - 15.8s)
  //   3rd: English(15.8s - 19.5s)
  let focusLanguage: FocusLanguage | null = null
  let focusBlend = 0
  if (elapsed >= 8.5 && elapsed < 12.2) {
    focusLanguage = 'tulu'
    focusBlend =
      smootherstep(8.5, 9.4, elapsed) * (1 - smootherstep(11.6, 12.2, elapsed))
  } else if (elapsed >= 12.2 && elapsed < 15.8) {
    focusLanguage = 'odia'
    focusBlend =
      smootherstep(12.2, 13.0, elapsed) * (1 - smootherstep(15.2, 15.8, elapsed))
  } else if (elapsed >= 15.8 && elapsed < 19.5) {
    focusLanguage = 'english'
    focusBlend =
      smootherstep(15.8, 16.6, elapsed) * (1 - smootherstep(18.8, 19.5, elapsed))
  }

  if (out) {
    out.elapsed = elapsed
    out.normalized = normalized
    out.phase = phase
    out.converge = converge
    out.stemReveal = stemReveal
    out.bloom = bloom
    out.disperse = disperse
    out.phraseCount = phraseCount
    out.languageCount = languageCount
    out.flowerRotationY = flowerRotationY
    out.focusLanguage = focusLanguage
    out.focusBlend = focusBlend
    evaluateCamera(elapsed, out.cameraPos, out.cameraTarget)
    return out
  }

  const cameraPos: [number, number, number] = [0, 0, 0]
  const cameraTarget: [number, number, number] = [0, 0, 0]
  evaluateCamera(elapsed, cameraPos, cameraTarget)

  return {
    elapsed,
    normalized,
    phase,
    converge,
    stemReveal,
    bloom,
    disperse,
    phraseCount,
    languageCount,
    flowerRotationY,
    focusLanguage,
    focusBlend,
    cameraPos,
    cameraTarget,
  }
}
