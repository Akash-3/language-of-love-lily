import * as THREE from 'three'
import type { PetalVariation } from './petalGeometry'

/** Golden angle (~137.508 deg) in radians. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export interface PetalMeta {
  index: number
  angle: number
  radius: number
  yOffset: number
  scale: number
  tilt: number // radians outward from vertical
  budTilt: number
  curl: number // inward roll when in bud state
  colour: THREE.Color
  isInner: boolean
  variation: PetalVariation
}

export interface StamenMeta {
  index: number
  angle: number
  budTilt: number
  tilt: number
  length: number
  antherYaw: number
  antherPitch: number
  isPistil: boolean
}

const HEART_COLOUR = new THREE.Color('#7a1038')
const BLUSH_COLOUR = new THREE.Color('#f8b8d0')

// Restrained botanical asymmetry across the 6 tepals
const OUTER_VARIATIONS: readonly PetalVariation[] = [
  { lengthScale: 1.0, widthScale: 1.0, recurveScale: 1.0, baseTiltOffset: 0.0, twist: 0.01 },
  { lengthScale: 0.96, widthScale: 1.03, recurveScale: 1.06, baseTiltOffset: 0.03, twist: -0.01 },
  { lengthScale: 1.03, widthScale: 0.97, recurveScale: 0.95, baseTiltOffset: -0.02, twist: 0.008 },
]
const INNER_VARIATIONS: readonly PetalVariation[] = [
  { lengthScale: 1.02, widthScale: 1.0, recurveScale: 0.96, baseTiltOffset: -0.02, twist: -0.01 },
  { lengthScale: 0.98, widthScale: 1.03, recurveScale: 1.05, baseTiltOffset: 0.02, twist: 0.01 },
  { lengthScale: 1.01, widthScale: 0.98, recurveScale: 1.0, baseTiltOffset: 0.0, twist: -0.006 },
]

/**
 * Build the 6-tepal Stargazer lily (Lilium) perianth layout in two alternating whorls:
 * 3 outer sepals near 0, 2pi/3, 4pi/3 and 3 inner tepals near pi/3, pi, 5pi/3,
 * separated vertically and radially so mid-sections and tips never collide.
 */
export function buildLilyLayout(tepalCount = 6): PetalMeta[] {
  const petals: PetalMeta[] = []
  const outerCount = Math.ceil(tepalCount / 2)
  const innerCount = Math.floor(tepalCount / 2)

  // Outer whorl (sepals): lower attachment, slightly further out, stronger downward recurve
  for (let i = 0; i < outerCount; i++) {
    const angleJitter = (i - 1) * 0.035
    const angle = (i / Math.max(1, outerCount)) * Math.PI * 2 + angleJitter
    const blend = 0.64 + 0.05 * (i / Math.max(1, outerCount))
    const colour = HEART_COLOUR.clone().lerp(BLUSH_COLOUR, blend)

    petals.push({
      index: i,
      angle,
      radius: 0.052 + i * 0.003,
      yOffset: -0.015,
      scale: 1.0 + (i === 2 ? 0.02 : 0),
      tilt: 1.38 + (i - 1) * 0.04,
      budTilt: 0.14,
      curl: 0.35,
      colour,
      isInner: false,
      variation: OUTER_VARIATIONS[i % OUTER_VARIATIONS.length],
    })
  }

  // Inner whorl (petals): higher attachment, tighter radius, broader & slightly more upright arch
  for (let i = 0; i < innerCount; i++) {
    const angleJitter = (1 - i) * 0.03
    const angle = ((i + 0.5) / Math.max(1, innerCount)) * Math.PI * 2 + angleJitter
    const blend = 0.78 + 0.06 * (i / Math.max(1, innerCount))
    const colour = HEART_COLOUR.clone().lerp(BLUSH_COLOUR, blend)

    petals.push({
      index: outerCount + i,
      angle,
      radius: 0.028 + i * 0.003,
      yOffset: 0.025,
      scale: 1.04 + (i === 0 ? 0.02 : 0),
      tilt: 1.16 + (1 - i) * 0.035,
      budTilt: 0.08,
      curl: 0.42,
      colour,
      isInner: true,
      variation: INNER_VARIATIONS[i % INNER_VARIATIONS.length],
    })
  }

  return petals
}

/**
 * Sample a point along the tall, graceful curved lily stem.
 * t=0 is the bottom of the stem (y = -1.75), t=1 meets the receptacle (y = 0.05).
 */
export function sampleStemPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
  const clamped = Math.max(0, Math.min(1, t))
  const x = 0.14 * Math.sin(clamped * Math.PI * 1.1 + 0.2) - 0.05 * (1 - clamped)
  const y = -1.75 + clamped * 1.8
  const z = 0.09 * Math.sin(clamped * Math.PI * 0.85) - 0.03
  return target.set(x, y, z)
}

/**
 * Curved cylindrical stem tube built from rings along `sampleStemPoint`.
 */
export function buildStemGeometry(segments = 32, radialSegments = 12): THREE.BufferGeometry {
  const baseRadius = 0.032
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const pPrev = new THREE.Vector3()
  const pCurr = new THREE.Vector3()
  const pNext = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()
  const ref = new THREE.Vector3(0, 0, 1)

  const stride = radialSegments + 1

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    sampleStemPoint(t, pCurr)
    sampleStemPoint(Math.max(0, t - 0.01), pPrev)
    sampleStemPoint(Math.min(1, t + 0.01), pNext)

    tangent.subVectors(pNext, pPrev).normalize()
    if (Math.abs(tangent.dot(ref)) > 0.95) ref.set(1, 0, 0)
    else ref.set(0, 0, 1)

    binormal.crossVectors(tangent, ref).normalize()
    normal.crossVectors(binormal, tangent).normalize()

    const r = baseRadius * (0.88 + 0.12 * t + 0.85 * Math.pow(Math.max(0, t - 0.86) / 0.14, 2))

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments
      const theta = u * Math.PI * 2
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)

      const vx = pCurr.x + r * (cos * normal.x + sin * binormal.x)
      const vy = pCurr.y + r * (cos * normal.y + sin * binormal.y)
      const vz = pCurr.z + r * (cos * normal.z + sin * binormal.z)

      positions.push(vx, vy, vz)
      uvs.push(u, t)
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j
      const b = a + stride
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

/**
 * Flared green pedicel/receptacle collar at the top of the lily stem (y ~ 0.05).
 */
export function buildCalyxGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const rows = 8
  const radialSegments = 16
  const stride = radialSegments + 1
  const top = sampleStemPoint(1)

  for (let r = 0; r <= rows; r++) {
    const t = r / rows
    const y = top.y - 0.05 + t * 0.12
    const radius = 0.034 + 0.036 * Math.sin(t * Math.PI * 0.72) + 0.012 * t

    for (let c = 0; c <= radialSegments; c++) {
      const u = c / radialSegments
      const theta = u * Math.PI * 2
      const x = top.x + radius * Math.cos(theta)
      const z = top.z + radius * Math.sin(theta)

      positions.push(x, y, z)
      uvs.push(u, t)
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < radialSegments; c++) {
      const a = r * stride + c
      const b = a + stride
      indices.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

/**
 * Build the 6 arched stamens + 1 central pistil for the Stargazer lily.
 * Each stamen has restrained organic asymmetry in angle, tilt, length, and anther poise.
 */
export function buildStamenLayout(): StamenMeta[] {
  const layout: StamenMeta[] = []
  const stamenCount = 6
  const lengthOffsets = [0.94, 1.02, 0.97, 1.04, 0.95, 1.0]
  const tiltOffsets = [0.32, 0.39, 0.35, 0.41, 0.33, 0.37]

  for (let i = 0; i < stamenCount; i++) {
    const angleJitter = ((i % 2 === 0 ? 1 : -1) * 0.04)
    const angle = (i / stamenCount) * Math.PI * 2 + Math.PI / 6 + angleJitter
    layout.push({
      index: i,
      angle,
      budTilt: 0.04,
      tilt: tiltOffsets[i],
      length: lengthOffsets[i],
      antherYaw: (i - 2.5) * 0.14,
      antherPitch: ((i % 3) - 1) * 0.12,
      isPistil: false,
    })
  }

  // Central pistil rising gracefully above the 6 stamens
  layout.push({
    index: 6,
    angle: 0.18,
    budTilt: 0.02,
    tilt: 0.07,
    length: 1.14,
    antherYaw: 0,
    antherPitch: 0,
    isPistil: true,
  })

  return layout
}

/**
 * Sample a point along a curved filament or pistil style in local flower-head coordinates
 * (before HEAD_TILT_X and headOrigin). Used as an invisible sampling surface for particles.
 */
export function sampleFilamentCenterline(
  t: number,
  meta: StamenMeta,
  bloomFactor: number,
  target = new THREE.Vector3()
): THREE.Vector3 {
  const b = Math.max(0, Math.min(1, bloomFactor))
  const ease = b * b * (3 - 2 * b)
  const scale = THREE.MathUtils.lerp(0.42, meta.length, ease)
  const tilt = THREE.MathUtils.lerp(meta.budTilt, meta.tilt, ease)
  const baseRadius = meta.isPistil ? 0 : THREE.MathUtils.lerp(0.01, 0.024, ease)

  // Gentle outward S-curve along the filament
  const yLocal = t * (meta.isPistil ? 0.84 : 0.76) * scale
  const zLocal = (meta.isPistil ? 0.025 : 0.068) * Math.sin(t * Math.PI * 0.85) + (meta.isPistil ? 0.015 : 0.055) * t * t

  target.set(0, yLocal, zLocal)
  target.applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt)
  target.z += baseRadius
  target.y += meta.isPistil ? 0.09 : 0.05
  target.applyAxisAngle(new THREE.Vector3(0, 1, 0), meta.angle)
  return target
}

/**
 * Sample a point on an elongated, gently bowed Stargazer lily anther (versatile T-attachment).
 * u in [-1, 1] along anther length, theta in [0, 2pi) around pollen sac.
 */
export function sampleAntherPoint(
  u: number,
  theta: number,
  meta: StamenMeta,
  bloomFactor: number,
  target = new THREE.Vector3()
): THREE.Vector3 {
  const b = Math.max(0, Math.min(1, bloomFactor))
  const ease = b * b * (3 - 2 * b)
  const tip = sampleFilamentCenterline(1, meta, b, new THREE.Vector3())

  // Elongated capsule profile: tapered ends, never spherical
  const halfLen = 0.058 * THREE.MathUtils.lerp(0.55, 1.0, ease)
  const profile = Math.sqrt(Math.max(0, 1 - u * u * 0.92))
  const r = 0.015 * profile

  const lx = u * halfLen
  const ly = Math.sin(theta) * r - 0.012 * u * u
  const lz = Math.cos(theta) * r

  const localAnther = new THREE.Vector3(lx, ly, lz)
  // Orient nearly horizontal/tangent at bloom, more vertical inside closed bud
  const budPitch = Math.PI * 0.38
  const pitch = THREE.MathUtils.lerp(budPitch, meta.antherPitch, ease)
  localAnther.applyEuler(new THREE.Euler(pitch, meta.angle + meta.antherYaw, 0.12 * ease))
  return target.copy(tip).add(localAnther)
}

/**
 * Sample a point on the 3-lobed terminal stigma at the apex of the central pistil.
 * lobeIdx in {0, 1, 2}, u in [0, 1] along lobe outward reach, theta around lobe cross-section.
 */
export function sampleStigmaLobePoint(
  lobeIdx: number,
  u: number,
  theta: number,
  pistilMeta: StamenMeta,
  bloomFactor: number,
  target = new THREE.Vector3()
): THREE.Vector3 {
  const b = Math.max(0, Math.min(1, bloomFactor))
  const ease = b * b * (3 - 2 * b)
  const tip = sampleFilamentCenterline(1, pistilMeta, b, new THREE.Vector3())

  const lobeAngle = (lobeIdx / 3) * Math.PI * 2 + pistilMeta.angle
  const lobeLen = 0.044 * THREE.MathUtils.lerp(0.45, 1.0, ease)
  const lobeProfile = Math.sin(Math.PI * Math.pow(u, 0.72)) * (1 - 0.18 * u)
  const r = 0.013 * Math.max(0.15, lobeProfile)

  // Each lobe flares outward and slightly downward in a 120-degree Y-trifurcation
  const reach = u * lobeLen
  const lift = 0.016 * Math.sin(u * Math.PI * 0.85) - 0.008 * u * u
  const lx = reach + Math.cos(theta) * r * 0.5
  const ly = lift + Math.sin(theta) * r
  const lz = Math.cos(theta) * r

  const lobeVec = new THREE.Vector3(lx, ly, lz)
  lobeVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), lobeAngle)
  return target.copy(tip).add(lobeVec)
}

/**
 * Slender curved filament geometry for lily stamens and pistil.
 */
export function buildStamenGeometry(segments = 16, radialSegments = 8): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const stride = radialSegments + 1
  const pPrev = new THREE.Vector3()
  const pCurr = new THREE.Vector3()
  const pNext = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()
  const ref = new THREE.Vector3(1, 0, 0)

  const sampleFilament = (t: number, out: THREE.Vector3): THREE.Vector3 => {
    const y = t * 0.78
    const z = 0.075 * Math.sin(t * Math.PI * 0.85) + 0.055 * t * t
    return out.set(0, y, z)
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    sampleFilament(t, pCurr)
    sampleFilament(Math.max(0, t - 0.01), pPrev)
    sampleFilament(Math.min(1, t + 0.01), pNext)

    tangent.subVectors(pNext, pPrev).normalize()
    binormal.crossVectors(tangent, ref).normalize()
    normal.crossVectors(binormal, tangent).normalize()

    const r = 0.011 * (1 - 0.45 * t)

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments
      const theta = u * Math.PI * 2
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)

      positions.push(
        pCurr.x + r * (cos * normal.x + sin * binormal.x),
        pCurr.y + r * (cos * normal.y + sin * binormal.y),
        pCurr.z + r * (cos * normal.z + sin * binormal.z)
      )
      uvs.push(u, t)
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j
      const b = a + stride
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

/**
 * Elongated capsule geometry for the lily anther or stigma tip.
 */
export function buildAntherGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.CapsuleGeometry(0.02, 0.085, 6, 12)
  geometry.rotateZ(Math.PI * 0.45)
  geometry.computeVertexNormals()
  return geometry
}
