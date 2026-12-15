import * as THREE from 'three'
import { sampleStemPoint } from './roseGeometry'

const U_STEPS = 28
const V_STEPS = 12
const MIN_HALF_WIDTH = 0.006

/**
 * Build a slender, pointed, naturally arched 3D lily lance leaf surface.
 * u in [0, 1] runs from stem attachment (0) to pointed tip (1).
 * v in [0, 1] runs across the blade from left margin to right margin.
 */
export function buildLeafGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const stride = V_STEPS + 1

  for (let i = 0; i <= U_STEPS; i++) {
    const t = i / U_STEPS
    // Slender lance-shaped profile with smooth margins
    const envelope = Math.sin(Math.PI * Math.pow(t, 0.65))
    const halfW = MIN_HALF_WIDTH + 0.105 * Math.pow(Math.max(envelope, 0), 0.75)
    const length = 0.88 * t

    for (let j = 0; j <= V_STEPS; j++) {
      const v = j / V_STEPS
      const s = v * 2 - 1 // -1 to +1

      const x = length
      const z = halfW * s
      // Subtle midrib crease + graceful downward arch toward the pointed tip
      const crease = 0.016 * Math.abs(s) * Math.sin(Math.PI * t)
      const arch = -0.18 * Math.pow(t, 1.85) + 0.055 * Math.sin(Math.PI * t)
      const y = arch + crease

      positions.push(x, y, z)
      uvs.push(v, t)
    }
  }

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
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

export interface LeafPlacement {
  position: THREE.Vector3
  rotation: [number, number, number]
  scale: number
  stemT: number
}

/**
 * Five spiraled/whorled lily lance leaves anchored directly along the curved stem
 * from t = 0.25 to t = 0.78.
 */
export function buildLeafPlacements(): LeafPlacement[] {
  const specs = [
    { stemT: 0.44, rotation: [0.16, 0.4, 0.36] as [number, number, number], scale: 0.96 },
    { stemT: 0.56, rotation: [-0.14, 2.75, 0.38] as [number, number, number], scale: 1.04 },
    { stemT: 0.68, rotation: [0.18, -1.25, 0.34] as [number, number, number], scale: 1.0 },
    { stemT: 0.79, rotation: [-0.16, 1.55, 0.32] as [number, number, number], scale: 0.9 },
    { stemT: 0.9, rotation: [0.2, -2.55, 0.28] as [number, number, number], scale: 0.8 },
  ]

  return specs.map((spec) => ({
    ...spec,
    position: sampleStemPoint(spec.stemT),
  }))
}
