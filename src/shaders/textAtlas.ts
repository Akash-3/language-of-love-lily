import * as THREE from 'three'
import languageData from '../data/languageData.json'

export const ATLAS_SIZE = 4096
export const ATLAS_COLS = 16
export const ATLAS_ROWS = 32
export const CELL_W = ATLAS_SIZE / ATLAS_COLS // 256
export const CELL_H = ATLAS_SIZE / ATLAS_ROWS // 128

export interface PhraseEntry {
  lang: string
  text: string
  script: string
}

const UNICODE_FONT_STACK =
  '"Nirmala UI", "Noto Sans", "Segoe UI", "Noto Sans Odia", "Noto Sans Kannada", "Noto Sans Devanagari", "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", "Noto Sans Arabic", "Noto Sans Hebrew", "Noto Sans Ethiopic", "Segoe UI Emoji", Arial, sans-serif'

/**
 * Estimate rendered glyph width/height in normalized [0, 1] cell coordinates
 * matching the font sizing used in `createMultilingualTextAtlas`.
 */
export function getPhraseCellBounds(text: string): { widthRatio: number; heightRatio: number } {
  let fontSize = 50
  if (text.length > 14) fontSize = 38
  if (text.length > 20) fontSize = 30
  const approxWidth = Math.min(CELL_W - 20, text.length * fontSize * 0.54)
  return {
    widthRatio: Math.max(0.25, approxWidth / CELL_W),
    heightRatio: Math.max(0.25, (fontSize * 1.2) / CELL_H),
  }
}

/**
 * Sample normalized (nx, ny) in [-0.5, 0.5] coordinates along the actual glyph
 * strokes of `text` so individual flower particles can assemble into the curved
 * 3D phrase directly on a Stargazer petal surface without any rectangular decal.
 */
export function samplePhraseGlyphParticles(
  text: string,
  targetCount = 420
): { nx: number; ny: number }[] {
  if (typeof document === 'undefined') {
    return Array.from({ length: targetCount }, (_, i) => ({
      nx: ((i / Math.max(1, targetCount - 1)) - 0.5) * 0.8,
      ny: Math.sin(i * 0.7) * 0.12,
    }))
  }

  const w = 512
  const h = 128
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx || typeof ctx.getImageData !== 'function') {
    return Array.from({ length: targetCount }, (_, i) => ({
      nx: ((i / Math.max(1, targetCount - 1)) - 0.5) * 0.8,
      ny: 0,
    }))
  }

  ctx.clearRect(0, 0, w, h)
  let fontSize = 68
  ctx.font = `500 ${fontSize}px ${UNICODE_FONT_STACK}`
  const measured = ctx.measureText(text).width
  if (measured > w - 32 && measured > 0) {
    fontSize = Math.max(24, Math.floor(fontSize * ((w - 32) / measured)))
    ctx.font = `500 ${fontSize}px ${UNICODE_FONT_STACK}`
  }
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w * 0.5, h * 0.5)

  const data = ctx.getImageData(0, 0, w, h).data
  const hits: { nx: number; ny: number }[] = []
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = data[(y * w + x) * 4 + 3]
      if (a > 128) {
        hits.push({
          nx: x / w - 0.5,
          ny: 0.5 - y / h,
        })
      }
    }
  }

  if (hits.length === 0) {
    return [{ nx: 0, ny: 0 }]
  }

  // Stratified golden-ratio permutation across glyph pixels so thin curves and diacritics
  // (especially Odia vowel loops) are sampled evenly without horizontal scanline clumping.
  const sampled: { nx: number; ny: number }[] = []
  const phi = 0.6180339887498949
  for (let i = 0; i < targetCount; i++) {
    const t = ((i + 0.5) * phi) % 1
    const idx = Math.floor(t * hits.length) % hits.length
    sampled.push(hits[idx])
  }
  return sampled
}

/**
 * Return the (u, v) bottom-left origin of the atlas cell for a given phrase index
 * (matching Three.js CanvasTexture flipY = true).
 */
export function getAtlasCellUv(index: number): [number, number] {
  const totalCells = ATLAS_COLS * ATLAS_ROWS
  const cellIdx = ((index % totalCells) + totalCells) % totalCells
  const col = cellIdx % ATLAS_COLS
  const row = Math.floor(cellIdx / ATLAS_COLS)
  return [col / ATLAS_COLS, 1 - (row + 1) / ATLAS_ROWS]
}

/**
 * Build a 4096x4096 multilingual text atlas (16 columns x 32 rows = 512 cells).
 * Each 256x128 cell renders a crisp white "I love you" phrase on a transparent
 * background with full Unicode script shaping and automatic width fitting.
 */
export function createMultilingualTextAtlas(
  phrases: PhraseEntry[] = languageData
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = ATLAS_SIZE
  canvas.height = ATLAS_SIZE

  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE)

  const totalCells = ATLAS_COLS * ATLAS_ROWS
  const maxTextWidth = CELL_W - 20

  for (let idx = 0; idx < totalCells; idx++) {
    const entry = phrases[idx % phrases.length]
    if (!entry) continue

    const col = idx % ATLAS_COLS
    const row = Math.floor(idx / ATLAS_COLS)
    const cx = col * CELL_W + CELL_W * 0.5
    const cy = row * CELL_H + CELL_H * 0.5

    let fontSize = 50
    if (entry.text.length > 14) fontSize = 38
    if (entry.text.length > 20) fontSize = 30

    ctx.font = `700 ${fontSize}px ${UNICODE_FONT_STACK}`
    const measured = ctx.measureText(entry.text).width
    if (measured > maxTextWidth && measured > 0) {
      fontSize = Math.max(18, Math.floor(fontSize * (maxTextWidth / measured)))
      ctx.font = `700 ${fontSize}px ${UNICODE_FONT_STACK}`
    }

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(entry.text, cx, cy)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}
