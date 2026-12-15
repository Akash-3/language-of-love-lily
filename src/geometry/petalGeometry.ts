import * as THREE from 'three'

/**
 * A single lily (Lilium) tepal built as a high-resolution parametric 3D surface.
 *
 * Parameterisation:
 * - u in [0, 1] runs from tepal base (0) to graceful pointed tip (1).
 * - v in [0, 1] runs across the tepal width, mapped to s = 2 * v - 1 in [-1, 1].
 *
 * Features a lance-ovate silhouette (wider in the lower-mid third), a raised
 * central midrib ridge along s = 0, subtle longitudinal veining, gentle edge
 * ruffling, and a trumpet-to-starburst outward recurve controlled by `bloomFactor`.
 */
export const U_STEPS = 32
export const V_STEPS = 24

const MIN_HALF_WIDTH = 0.008

function halfWidth(u: number, isInner: boolean): number {
  const peakWidth = isInner ? 0.28 : 0.23
  // Smooth botanical lance-ovate taper: narrow neck at base, full belly at u~0.4, graceful pointed tip
  const bell = Math.sin(Math.PI * Math.pow(u, 0.78))
  const tipTaper = 1.0 - 0.18 * Math.pow(u, 3.0)
  return MIN_HALF_WIDTH + peakWidth * Math.pow(Math.max(bell, 0), 0.76) * tipTaper
}

export function buildPetalGeometry({
  bloomFactor = 1,
  isInner = false,
}: {
  bloomFactor?: number
  isInner?: boolean
} = {}): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const bloomValues: number[] = []

  const stride = V_STEPS + 1

  for (let i = 0; i <= U_STEPS; i++) {
    const u = i / U_STEPS
    const width = halfWidth(u, isInner)
    const baseArch = Math.pow(Math.max(0, u - 0.2) / 0.8, 1.6) * (0.08 + 0.16 * bloomFactor)
    const tipRecurve =
      Math.pow(Math.max(0, u - 0.45) / 0.55, 2.0) * (0.10 + 0.42 * bloomFactor)
    const recurve = baseArch + tipRecurve
    const bowlDepth = Math.sin(Math.PI * u) * (0.065 - 0.02 * bloomFactor)
    const lengthY =
      1.15 * Math.pow(u, 0.94) -
      0.14 * bloomFactor * Math.pow(Math.max(0, u - 0.45) / 0.55, 2.0)

    for (let j = 0; j <= V_STEPS; j++) {
      const v = j / V_STEPS
      const s = v * 2 - 1 // -1 (left margin) to +1 (right margin)

      const x = width * s * (1.0 - 0.04 * s * s)
      const y = lengthY - 0.03 * s * s * u

      // Cupping, raised central midrib ridge, subtle longitudinal veins, edge ruffling, and recurve
      const cupZ = bowlDepth * (1.0 - s * s * 0.85)
      const midrib = 0.026 * Math.exp(-s * s * 18.0) * Math.sin(Math.PI * Math.pow(u, 0.75))
      const veins = 0.004 * Math.cos(s * Math.PI * 6) * (1 - s * s) * Math.sin(Math.PI * u)
      const ruffle =
        0.018 * Math.sin(u * Math.PI * 5) * Math.pow(Math.abs(s), 1.6) * Math.sin(Math.PI * u)
      const z = cupZ - recurve + midrib + veins + ruffle

      positions.push(x, y, z)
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
