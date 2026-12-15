import * as THREE from 'three'

/**
 * Shared parametric definition of a Stargazer lily (Lilium) tepal.
 *
 * Both the 3D tepal meshes (`buildPetalGeometry`) and the 22,186-phrase
 * particle cloud (`RoseScene`) evaluate `evaluatePetalPoint` and
 * `transformPetalPoint` so there is ONE unified flower silhouette with
 * zero surface mismatch.
 */
export const U_STEPS = 32
export const V_STEPS = 24
export const HEAD_TILT_X = 0.28

const MIN_HALF_WIDTH = 0.008

export interface PetalVariation {
  lengthScale?: number
  widthScale?: number
  recurveScale?: number
  twist?: number
}

export function halfWidth(u: number, isInner: boolean, widthScale = 1): number {
  const peakWidth = (isInner ? 0.275 : 0.225) * widthScale
  // Narrow attachment neck -> broad middle belly -> graceful pointed tip
  const bell = Math.sin(Math.PI * Math.pow(u, 0.76))
  const tipTaper = 1.0 - 0.22 * Math.pow(u, 3.2)
  return MIN_HALF_WIDTH + peakWidth * Math.pow(Math.max(bell, 0), 0.78) * tipTaper
}

/**
 * Evaluate a single point (u, v) on the parametric Stargazer lily tepal surface
 * in local tepal coordinates (attachment at origin, +Y toward tip, +Z outward).
 */
export function evaluatePetalPoint(
  u: number,
  v: number,
  isInner: boolean,
  bloomFactor: number,
  variation: PetalVariation = {},
  target = new THREE.Vector3()
): THREE.Vector3 {
  const s = v * 2 - 1 // -1 (left margin) to +1 (right margin)
  const lengthScale = variation.lengthScale ?? 1
  const widthScale = variation.widthScale ?? 1
  const recurveScale = variation.recurveScale ?? 1
  const twist = variation.twist ?? 0

  const width = halfWidth(u, isInner, widthScale)

  // Gentle longitudinal arch + controlled backward recurvature near the tip
  const baseArch = Math.pow(Math.max(0, u - 0.18) / 0.82, 1.5) * (0.06 + 0.12 * bloomFactor)
  const tipRecurve =
    Math.pow(Math.max(0, u - 0.52) / 0.48, 2.1) * (0.06 + 0.26 * bloomFactor) * recurveScale
  const recurve = baseArch + tipRecurve

  const bowlDepth = Math.sin(Math.PI * u) * (0.062 - 0.018 * bloomFactor)
  const lengthY =
    1.14 * lengthScale * Math.pow(u, 0.94) -
    0.09 * bloomFactor * recurveScale * Math.pow(Math.max(0, u - 0.52) / 0.48, 2.0)

  const x = width * s * (1.0 - 0.04 * s * s)
  const y = lengthY - 0.025 * s * s * u

  // Raised central midrib ridge, subtle longitudinal veining, and natural edge undulation
  const cupZ = bowlDepth * (1.0 - s * s * 0.86)
  const midrib = 0.024 * Math.exp(-s * s * 18.0) * Math.sin(Math.PI * Math.pow(u, 0.75))
  const veins = 0.0035 * Math.cos(s * Math.PI * 6) * (1 - s * s) * Math.sin(Math.PI * u)
  const ruffle =
    0.015 * Math.sin(u * Math.PI * 5) * Math.pow(Math.abs(s), 1.6) * Math.sin(Math.PI * u)
  const subtleTwist = twist * s * u
  const z = cupZ - recurve + midrib + veins + ruffle + subtleTwist

  return target.set(x, y, z)
}

export function buildPetalGeometry({
  bloomFactor = 1,
  isInner = false,
  variation = {},
}: {
  bloomFactor?: number
  isInner?: boolean
  variation?: PetalVariation
} = {}): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const bloomValues: number[] = []

  const stride = V_STEPS + 1
  const pt = new THREE.Vector3()

  for (let i = 0; i <= U_STEPS; i++) {
    const u = i / U_STEPS
    for (let j = 0; j <= V_STEPS; j++) {
      const v = j / V_STEPS
      evaluatePetalPoint(u, v, isInner, bloomFactor, variation, pt)
      positions.push(pt.x, pt.y, pt.z)
      uvs.push(v, u)
      bloomValues.push(bloomFactor)
    }
  }

  const indices: number[] = []
  for (let i = 0; i < U_STEPS; i++) {
    for (let j = 0; j < V_STEPS; j++) {
      const a = i * stride + j
      const b = a + stride
      indices.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('bloomFactor', new THREE.Float32BufferAttribute(bloomValues, 1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}
