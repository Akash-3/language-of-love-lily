# Language of Love — 3D Multilingual Lily (`Lilium`)

An interactive real-time 3D WebGL recreation of the *Language of Love* visual experience, sculpted as a **3D Lily (`Lilium`)** constructed from **22,186 multilingual `"I love you"` phrases** across **117 languages**.

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite 5
- **3D & Shaders**: Three.js (`0.171`), React Three Fiber (`8.17`), Drei (`9.115`), custom GLSL vertex/fragment shaders
- **Testing**: Vitest (`2.1`)

## Getting Started

```bash
npm install
npm run dev
```

### Verification & Production Build

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run (dataset, geometry, shaders, animation)
npm run build       # tsc && vite build
npm run preview     # serve dist/ on http://localhost:4173
```

## Architecture

- **`src/data/languageData.json` & `src/data/phraseStream.ts`**: Verified dataset of 117 languages deterministically cycled into `22,186` phrase entries.
- **`src/geometry/`**:
  - `petalGeometry.ts`: Parametric 3D lily tepal surfaces (`32×24` grid) with raised central midrib, longitudinal veining, ruffled margins, and `bloomFactor`-driven trumpet-to-starburst recurve.
  - `lilyGeometry.ts`: 6 alternating outer/inner lily tepal layout (`0°, 60°, 120°, 180°, 240°, 300°`), 6 arched stamens + anthers + central pistil, curved cylindrical stem, and receptacle collar.
  - `leafGeometry.ts`: Slender, pointed, arching lily lance leaves anchored along the stem curve.
- **`src/shaders/`**:
  - `textAtlas.ts`: Procedural `4096×4096` (`16×32` cells) `CanvasTexture` packing all 149 verified languages with automatic Unicode font fitting.
  - `petalShaders.ts` & `stemShaders.ts`: Custom GLSL shaders tiling multilingual text rows across 3D tepal, stem, and leaf UVs with crimson-to-blush and emerald-to-mint gradients, directional + rim lighting, and translucent overlap.
  - `wordShaders.ts`: GPU-accelerated `22,186`-phrase `Points` stream sampling per-particle atlas cells during `bud` convergence, `Tulu → Odia → English` focus, and `quote` dispersal.
- **`src/animation/lilyAnimation.ts`**: Frame-rate-independent `25.7s` timeline (`bud` → `stem` → `bloom` → `quote`) with Catmull-Rom camera keyframes and zero-allocation state evaluation.
- **`src/components/`**: `LilyScene.tsx`, `LilyPetals.tsx`, `LilyStem.tsx`, `LilyLeaves.tsx`, and `HudOverlay.tsx` with mouse/touch orbit, zoom, phase jumping, play/pause, restart, auto-rotate, and camera reset.
