# Project: Language of Love (`language-of-love`)

## Tech Stack & Commands (Windows PowerShell)
- **Stack**: React 18, TypeScript, Vite 5, Three.js, `@react-three/fiber` v8, `@react-three/drei` v9, Vitest.
- **Run tests**: `npx.cmd vitest run`
- **Typecheck**: `npx.cmd tsc --noEmit`
- **Build**: `npx.cmd vite build`
- **Rules**: Always use `npx.cmd` / `npm.cmd`, `;` instead of `&&`, and `Write` instead of `Edit` when replacing a file under 150 lines. Read `REFERENCE_ANALYSIS.md` for visual truth. Append progress and issues to `NOTES.md`.

## Key Files
- `src/data/languageData.json` — 117 verified "I love you" translations
- `src/data/phraseStream.ts` — `buildPhraseStream(22186)`
- `src/geometry/petalGeometry.ts` — `buildPetalGeometry({ bloomFactor })`
- `src/geometry/roseGeometry.ts` — `buildRoseLayout`, `buildStemGeometry`, `buildCalyxGeometry`
- `src/geometry/leafGeometry.ts` — `buildLeafGeometry`, `buildLeafPlacements`
- `tests/dataset.test.ts`, `tests/geometry.test.ts` — Vitest suites
