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
