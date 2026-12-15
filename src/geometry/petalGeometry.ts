import * as THREE from 'three'

/**
 * Shared C2-continuous parametric definition of a mature Stargazer lily (Lilium) tepal.
 *
 * Anatomical progression along u in [0, 1]:
 *   BASE (0.0 - 0.22): narrow attachment, rises upward from the receptacle.
 *   MIDDLE (0.22 - 0.62): widens gracefully, arches outward with concave/convex cupping.
 *   TIP (0.62 - 1.0): narrows to a pointed tip while bending smoothly backward.
 *
 * Both the 3D tepal meshes (`buildPetalGeometry`) and the 22,186-phrase particle
 * cloud (`LilyScene`) evaluate `evaluatePetalPoint` so meshes and particles share
 * the exact same surface and curvature.
 */
export const U_STEPS = 32
export const V_STEPS = 24
export const HEAD_TILT_X = 0.26

const MIN_HALF_WIDTH = 0.008

export interface PetalVariation {
  lengthScale?: number
  widthScale?: number
  recurveScale?: number
  baseTiltOffset?: number
  twist?: number
}

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * c * (c * (c * 6 - 15) + 10)
}

export function halfWidth(u: number, isInner: boolean, widthScale = 1): number {
  const peakWidth = (isInner ? 0.215 : 0.175) * widthScale
  // Narrow attachment neck -> broad middle belly around u~0.42 -> graceful pointed tip
  const bell = Math.sin(Math.PI * Math.pow(u, 0.74))
  const tipTaper = 1.0 - 0.24 * Math.pow(u, 3.0)
  return MIN_HALF_WIDTH + peakWidth * Math.pow(Math.max(bell, 0), 0.8) * tipTaper
}

/**
 * Evaluate a single point (u, v) on the Stargazer lily tepal surface in local
 * flower-whorl coordinates (before `angle` Y-rotation and `HEAD_TILT_X`).
 *
 * Integrates the tepal centerline from a smooth C2 tangent-angle function theta(u)
 * so the base rises upward, the middle arches outward, and the tip folds backward
 * with continuous derivatives and zero kinks.
 */
export function evaluatePetalPoint(
  u: number,
  v: number,
  isInner: boolean,
  bloomFactor: number,
  variation: PetalVariation = {},
  target = new THREE.Vector3(),
  radiusOffset = 0,
  yOffset = 0
): THREE.Vector3 {
  const s = v * 2 - 1 // -1 (left margin) to +1 (right margin)
  const b = Math.max(0, Math.min(1, bloomFactor))
  const lengthScale = variation.lengthScale ?? 1
  const widthScale = variation.widthScale ?? 1
  const recurveScale = variation.recurveScale ?? 1
  const baseTiltOffset = variation.baseTiltOffset ?? 0
  const twist = variation.twist ?? 0

  const totalLength = (isInner ? 1.16 : 1.12) * lengthScale * (0.82 + 0.18 * b)

  // Tangent angle theta(t) from vertical (+Y):
  // - At bud (b=0): stays tightly upright (0.06 -> 0.18 rad), tips slightly inward
  // - At mid-bloom (b=0.5): bases rise, middle spreads into a trumpet arch
  // - At full bloom (b=1.0): base rises upward (~15-26 deg), middle arches outward (~90 deg),
  //   tip gracefully folds backward (~125-148 deg)
  const baseThetaBud = isInner ? 0.06 : 0.11
  const baseThetaOpen = (isInner ? 0.24 : 0.44) + baseTiltOffset
  const thetaBase = THREE.MathUtils.lerp(baseThetaBud, baseThetaOpen, smootherstep(Math.min(1, b * 1.25)))

  const tipThetaBud = isInner ? -0.06 : 0.02
  const tipThetaOpen = (isInner ? 2.18 : 2.52) * recurveScale
  const thetaTip = THREE.MathUtils.lerp(tipThetaBud, tipThetaOpen, smootherstep(b))

  // Integrate centerline along u in small steps so arc-length is exact and C2-smooth
  const steps = 16
  const du = u / steps
  const ds = totalLength * du
  let cy = yOffset
  let cz = radiusOffset * (0.4 + 0.6 * b)
  let thetaAtU = thetaBase

  for (let k = 0; k < steps; k++) {
    const tMid = (k + 0.5) * du
    // Delayed recurve progression: base stays upright, middle arches, outer third folds back
    const progress = smootherstep(Math.pow(tMid, 1.15))
    thetaAtU = thetaBase + (thetaTip - thetaBase) * progress
    cy += Math.cos(thetaAtU) * ds
    cz += Math.sin(thetaAtU) * ds
  }

  // Local cross-section normal in the (Y, Z) plane: perpendicular to centerline tangent
  const ny = -Math.sin(thetaAtU)
  const nz = Math.cos(thetaAtU)

  const width = halfWidth(u, isInner, widthScale)
  const x = width * s * (1.0 - 0.04 * s * s)

  // Cross-section cupping, raised central midrib ridge, subtle veins, and edge undulation
  const cup = Math.sin(Math.PI * u) * (0.055 - 0.015 * b) * (1.0 - s * s * 0.9)
  const midrib = 0.022 * Math.exp(-s * s * 18.0) * Math.sin(Math.PI * Math.pow(u, 0.75))
  const veins = 0.003 * Math.cos(s * Math.PI * 6) * (1 - s * s) * Math.sin(Math.PI * u)
  const ruffle =
    0.012 * Math.sin(u * Math.PI * 5) * Math.pow(Math.abs(s), 1.6) * Math.sin(Math.PI * u)
  const subtleTwist = twist * s * u
  const nOffset = cup + midrib + veins + ruffle + subtleTwist

  return target.set(x, cy + ny * nOffset, cz + nz * nOffset)
}

export function buildPetalGeometry({
  bloomFactor = 1,
  isInner = false,
  variation = {},
  radiusOffset = 0,
  yOffset = 0,
}: {
  bloomFactor?: number
  isInner?: boolean
  variation?: PetalVariation
  radiusOffset?: number
  yOffset?: number
} = {}): THREE.BufferGeometry {
  const positions: number[] = []
  const budPositions: number[] = []
  const ctrlPositions: number[] = []
  const uvs: number[] = []
  const bloomValues: number[] = []

  const stride = V_STEPS + 1
  const pBud = new THREE.Vector3()
  const pMid = new THREE.Vector3()
  const pFull = new THREE.Vector3()
  const pEval = new THREE.Vector3()

  for (let i = 0; i <= U_STEPS; i++) {
    const u = i / U_STEPS
    for (let j = 0; j <= V_STEPS; j++) {
      const v = j / V_STEPS
      evaluatePetalPoint(u, v, isInner, 0.0, variation, pBud, radiusOffset, yOffset)
      evaluatePetalPoint(u, v, isInner, 0.5, variation, pMid, radiusOffset, yOffset)
      evaluatePetalPoint(u, v, isInner, 1.0, variation, pFull, radiusOffset, yOffset)
      evaluatePetalPoint(u, v, isInner, bloomFactor, variation, pEval, radiusOffset, yOffset)

      // Quadratic Bezier control point so B(0)=pBud, B(0.5)=pMid, B(1)=pFull
      const cx = 2 * pMid.x - 0.5 * (pBud.x + pFull.x)
      const cy = 2 * pMid.y - 0.5 * (pBud.y + pFull.y)
      const cz = 2 * pMid.z - 0.5 * (pBud.z + pFull.z)

      positions.push(pEval.x, pEval.y, pEval.z)
      budPositions.push(pBud.x, pBud.y, pBud.z)
      ctrlPositions.push(cx, cy, cz)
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
  geometry.setAttribute('aBudPos', new THREE.Float32BufferAttribute(budPositions, 3))
  geometry.setAttribute('aCtrlPos', new THREE.Float32BufferAttribute(ctrlPositions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('bloomFactor', new THREE.Float32BufferAttribute(bloomValues, 1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}
