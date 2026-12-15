import * as THREE from 'three'
import languageData from '../data/languageData.json'

export const ATLAS_SIZE = 2048
export const ATLAS_COLS = 8
export const ATLAS_ROWS = 16
export const CELL_W = ATLAS_SIZE / ATLAS_COLS // 256
export const CELL_H = ATLAS_SIZE / ATLAS_ROWS // 128

export interface PhraseEntry {
  lang: string
  text: string
  script: string
}

/**
 * Build a 2048x2048 multilingual text atlas (8 columns x 16 rows = 128 cells).
 * Each 256x128 cell renders a crisp white "I love you" phrase on a transparent
 * background, auto-scaled to fit cleanly without clipping.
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
  const maxTextWidth = CELL_W - 24

  for (let idx = 0; idx < totalCells; idx++) {
    const entry = phrases[idx % phrases.length]
    if (!entry) continue

    const col = idx % ATLAS_COLS
    const row = Math.floor(idx / ATLAS_COLS)
    const cx = col * CELL_W + CELL_W * 0.5
    const cy = row * CELL_H + CELL_H * 0.5

    let fontSize = 54
    if (entry.text.length > 14) fontSize = 42
    if (entry.text.length > 20) fontSize = 34

    ctx.font = `700 ${fontSize}px "Segoe UI", "Noto Sans", Arial, sans-serif`
    const measured = ctx.measureText(entry.text).width
    if (measured > maxTextWidth && measured > 0) {
      fontSize = Math.max(20, Math.floor(fontSize * (maxTextWidth / measured)))
      ctx.font = `700 ${fontSize}px "Segoe UI", "Noto Sans", Arial, sans-serif`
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
