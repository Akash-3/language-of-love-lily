import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import {
  U_STEPS,
  V_STEPS,
  buildPetalGeometry,
  buildLilyLayout,
  sampleStemPoint,
  buildStemGeometry,
  buildCalyxGeometry,
  buildStamenLayout,
  buildStamenGeometry,
  buildAntherGeometry,
  buildLeafGeometry,
  buildLeafPlacements,
} from '../src/geometry'

function expectAttr(geometry: THREE.BufferGeometry, name: string): THREE.BufferAttribute {
  const attr = geometry.getAttribute(name)
  if (!attr) throw new Error(`missing ${name} attribute`)
  return attr as THREE.BufferAttribute
}

function expectValidGeometry(geometry: THREE.BufferGeometry): void {
  const pos = expectAttr(geometry, 'position')
  const normal = expectAttr(geometry, 'normal')
  expect(normal.count).toBe(pos.count)
  expect(geometry.index).toBeTruthy()
  expect(geometry.index!.count).toBeGreaterThan(0)

  for (let i = 0; i < geometry.index!.count; i++) {
    expect(geometry.index!.getX(i)).toBeLessThan(pos.count)
  }

  for (let i = 0; i < pos.count; i++) {
    expect(Number.isFinite(pos.getX(i))).toBe(true)
    expect(Number.isFinite(pos.getY(i))).toBe(true)
    expect(Number.isFinite(pos.getZ(i))).toBe(true)

    const len = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
    expect(len).toBeCloseTo(1, 3)
  }
}

describe('lily tepal geometry', () => {
  it('builds a dense quad grid with U_STEPS=32 and V_STEPS=24', () => {
    expect(U_STEPS).toBe(32)
    expect(V_STEPS).toBe(24)

    const geometry = buildPetalGeometry({ bloomFactor: 1 })
    const expectedVertices = (U_STEPS + 1) * (V_STEPS + 1)
    expect(geometry.index!.count).toBe(U_STEPS * V_STEPS * 6)
    expect(expectAttr(geometry, 'position').count).toBe(expectedVertices)
    expect(expectAttr(geometry, 'uv').count).toBe(expectedVertices)
    expect(expectAttr(geometry, 'normal').count).toBe(expectedVertices)
    expect(expectAttr(geometry, 'bloomFactor').count).toBe(expectedVertices)
  })

  it('has UVs inside the unit square', () => {
    const geometry = buildPetalGeometry({ bloomFactor: 0 })
    const uv = expectAttr(geometry, 'uv')
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0)
      expect(uv.getX(i)).toBeLessThanOrEqual(1)
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0)
      expect(uv.getY(i)).toBeLessThanOrEqual(1)
    }
  })

  it('has valid unit normals and finite coordinates for both outer and inner tepals', () => {
    expectValidGeometry(buildPetalGeometry({ bloomFactor: 1, isInner: false }))
    expectValidGeometry(buildPetalGeometry({ bloomFactor: 0.5, isInner: true }))
    expectValidGeometry(buildPetalGeometry({ bloomFactor: 0, isInner: false }))
  })

  it('makes inner tepals broader than outer tepals', () => {
    const outer = buildPetalGeometry({ bloomFactor: 1, isInner: false })
    const inner = buildPetalGeometry({ bloomFactor: 1, isInner: true })
    outer.computeBoundingBox()
    inner.computeBoundingBox()
    const outerWidth = outer.boundingBox!.max.x - outer.boundingBox!.min.x
    const innerWidth = inner.boundingBox!.max.x - inner.boundingBox!.min.x
    expect(innerWidth).toBeGreaterThan(outerWidth)
  })

  it('carries a bloomFactor attribute', () => {
    const bud = buildPetalGeometry({ bloomFactor: 0 })
    const open = buildPetalGeometry({ bloomFactor: 1 })
    expect(bud.getAttribute('bloomFactor').array[0]).toBeCloseTo(0)
    expect(open.getAttribute('bloomFactor').array[0]).toBeCloseTo(1)
  })
})

describe('lily layout, stem, calyx and stamens', () => {
  it('arranges 6 lily tepals in two alternating whorls (3 outer, 3 inner)', () => {
    const layout = buildLilyLayout()
    expect(layout.length).toBe(6)

    const outer = layout.filter((p) => !p.isInner)
    const inner = layout.filter((p) => p.isInner)
    expect(outer.length).toBe(3)
    expect(inner.length).toBe(3)

    expect(outer[0].angle).toBeCloseTo(0, 1)
    expect(outer[1].angle).toBeCloseTo((2 * Math.PI) / 3, 1)
    expect(outer[2].angle).toBeCloseTo((4 * Math.PI) / 3, 1)
    expect(inner[0].angle).toBeCloseTo(Math.PI / 3, 1)
    expect(inner[1].angle).toBeCloseTo(Math.PI, 1)
    expect(inner[2].angle).toBeCloseTo((5 * Math.PI) / 3, 1)
  })

  it('gives each tepal a crimson-to-blush tint with r > 0.5, r > g, r > b', () => {
    const layout = buildLilyLayout(6)
    for (const p of layout) {
      expect(p.colour.r).toBeGreaterThan(0.5)
      expect(p.colour.r).toBeGreaterThan(p.colour.g)
      expect(p.colour.r).toBeGreaterThan(p.colour.b)
    }
  })

  it('samples stem from y = -1.75 up to y = 0.05 and builds valid stem and calyx geometries', () => {
    expect(sampleStemPoint(0).y).toBeCloseTo(-1.75, 5)
    expect(sampleStemPoint(1).y).toBeCloseTo(0.05, 5)

    const stem = buildStemGeometry()
    expect(stem.getAttribute('uv')).toBeTruthy()
    expectValidGeometry(stem)

    const calyx = buildCalyxGeometry()
    expectValidGeometry(calyx)
  })

  it('builds 6 stamens + 1 central pistil with valid filament and anther geometries', () => {
    const layout = buildStamenLayout()
    expect(layout.length).toBe(7)
    expect(layout.filter((s) => !s.isPistil).length).toBe(6)
    expect(layout.filter((s) => s.isPistil).length).toBe(1)

    expectValidGeometry(buildStamenGeometry())
    expectValidGeometry(buildAntherGeometry())
  })
})

describe('lily lance leaves', () => {
  it('builds slender lance leaf geometry with valid unit normals and 5 stem-anchored placements', () => {
    const leaf = buildLeafGeometry()
    expectValidGeometry(leaf)

    const placements = buildLeafPlacements()
    expect(placements.length).toBe(5)
    for (const p of placements) {
      expect(p.stemT).toBeGreaterThanOrEqual(0.25)
      expect(p.stemT).toBeLessThanOrEqual(0.95)
      expect(Number.isFinite(p.position.x)).toBe(true)
      expect(Number.isFinite(p.position.y)).toBe(true)
      expect(Number.isFinite(p.position.z)).toBe(true)
    }
  })
})
