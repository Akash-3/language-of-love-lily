import { describe, it, expect, vi, afterEach } from 'vitest'
import * as THREE from 'three'
import { createMultilingualTextAtlas, ATLAS_SIZE } from '../src/shaders/textAtlas'
import {
  PETAL_VERTEX_SHADER,
  PETAL_FRAGMENT_SHADER,
  createPetalShaderMaterial,
} from '../src/shaders/petalShaders'
import {
  STEM_VERTEX_SHADER,
  STEM_FRAGMENT_SHADER,
  createStemShaderMaterial,
} from '../src/shaders/stemShaders'
import {
  WORD_PARTICLE_VERTEX_SHADER,
  WORD_PARTICLE_FRAGMENT_SHADER,
  createWordStreamMaterial,
} from '../src/shaders/wordShaders'

function countBraces(src: string): { open: number; close: number } {
  const open = (src.match(/\{/g) || []).length
  const close = (src.match(/\}/g) || []).length
  return { open, close }
}

function makeMockAtlas(): THREE.CanvasTexture {
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: () => ({ width: 40 }),
      font: '',
      fillStyle: '',
      textBaseline: '',
      textAlign: '',
    }),
  }
  vi.stubGlobal('document', {
    createElement: vi.fn(() => mockCanvas),
  })
  return createMultilingualTextAtlas()
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('multilingual text atlas', () => {
  it('creates a 2048x2048 CanvasTexture', () => {
    const atlas = makeMockAtlas()
    expect(atlas).toBeInstanceOf(THREE.CanvasTexture)
    expect(atlas.image.width).toBe(ATLAS_SIZE)
    expect(atlas.image.height).toBe(ATLAS_SIZE)
  })
})

describe('custom GLSL shaders', () => {
  it('has balanced braces and required uniforms across all shader sources', () => {
    const pairs = [
      [PETAL_VERTEX_SHADER, PETAL_FRAGMENT_SHADER],
      [STEM_VERTEX_SHADER, STEM_FRAGMENT_SHADER],
      [WORD_PARTICLE_VERTEX_SHADER, WORD_PARTICLE_FRAGMENT_SHADER],
    ]

    for (const [vert, frag] of pairs) {
      const vBraces = countBraces(vert)
      const fBraces = countBraces(frag)
      expect(vBraces.open).toBe(vBraces.close)
      expect(fBraces.open).toBe(fBraces.close)

      const combined = `${vert}\n${frag}`
      expect(combined).toContain('uTime')
      expect(combined).toContain('uBloom')
      expect(combined).toContain('uAtlas')
    }
  })

  it('builds ShaderMaterials with uAtlas, uTime, and uBloom uniforms', () => {
    const atlas = makeMockAtlas()
    const petalMat = createPetalShaderMaterial(atlas)
    const stemMat = createStemShaderMaterial(atlas)
    const wordMat = createWordStreamMaterial(atlas)

    for (const mat of [petalMat, stemMat, wordMat]) {
      expect(mat).toBeInstanceOf(THREE.ShaderMaterial)
      expect(mat.uniforms.uAtlas.value).toBe(atlas)
      expect(mat.uniforms.uTime).toBeDefined()
      expect(mat.uniforms.uBloom).toBeDefined()
    }
  })
})
