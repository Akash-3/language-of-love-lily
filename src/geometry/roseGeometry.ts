import * as THREE from 'three'

/** Golden angle (~137.508 deg) in radians. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export interface PetalMeta {
  index: number
  angle: number
  radius: number
  yOffset: number
  scale: number
  tilt: number // radians outward from vertical
  curl: number // inward roll when in bud state
  colour: THREE.Color
  isInner: boolean
}

export interface StamenMeta {
  angle: number
  tilt: number
  length: number
  isPistil: boolean
}

const HEART_COLOUR = new THREE.Color('#7a1038')
const BLUSH_COLOUR = new THREE.Color('#f8b8d0')

/**
 * Build the 6-tepal lily (Lilium) perianth layout in two alternating whorls:
 * 3 outer sepals at 0, 2pi/3, 4pi/3 and 3 inner tepals at pi/3, pi, 5pi/3.
 */
export function buildRoseLayout(tepalCount = 6): PetalMeta[] {
  const petals: PetalMeta[] = []
  const outerCount = Math.ceil(tepalCount / 2)
  const innerCount = Math.floor(tepalCount / 2)

  // Outer whorl (sepals): 0, 2pi/3, 4pi/3
  for (let i = 0; i < outerCount; i++) {
    const angle = (i / Math.max(1, outerCount)) * Math.PI * 2
    const blend = 0.64 + 0.05 * (i / Math.max(1, outerCount))
    const colour = HEART_COLOUR.clone().lerp(BLUSH_COLOUR, blend)

    petals.push({
      index: i,
      angle,
      radius: 0.052 + i * 0.006,
      yOffset: -0.015,
      scale: 1.05,
      tilt: 1.48,
      curl: 0.35,
      colour,
      isInner: false,
    })
  }

  // Inner whorl (petals): pi/3, pi, 5pi/3
  for (let i = 0; i < innerCount; i++) {
    const angle = ((i + 0.5) / Math.max(1, innerCount)) * Math.PI * 2
    const blend = 0.78 + 0.06 * (i / Math.max(1, innerCount))
    const colour = HEART_COLOUR.clone().lerp(BLUSH_COLOUR, blend)

    petals.push({
      index: outerCount + i,
      angle,
      radius: 0.036 + i * 0.005,
      yOffset: 0.005,
      scale: 1.12,
      tilt: 1.28,
      curl: 0.42,
      colour,
      isInner: true,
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
  const baseRadius = 0.03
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
 * Build the 6 arched stamens + 1 central pistil for the lily flower.
 */
export function buildStamenLayout(): StamenMeta[] {
  const layout: StamenMeta[] = []
  const stamenCount = 6

  for (let i = 0; i < stamenCount; i++) {
    const angle = (i / stamenCount) * Math.PI * 2 + Math.PI / 6
    layout.push({
      angle,
      tilt: 0.36 + (i % 3) * 0.11,
      length: 0.92 + (i % 3) * 0.08,
      isPistil: false,
    })
  }

  // Central pistil rising slightly above the stamens
  layout.push({
    angle: 0,
    tilt: 0.08,
    length: 1.12,
    isPistil: true,
  })

  return layout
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
    const z = 0.08 * Math.sin(t * Math.PI * 0.85) + 0.06 * t * t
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
  geometry.rotateZ(Math.PI * 0.42)
  geometry.computeVertexNormals()
  return geometry
}
