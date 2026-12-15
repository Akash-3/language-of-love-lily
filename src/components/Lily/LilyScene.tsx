import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import {
  evaluateAnimation,
  REEL_DURATION,
  type AnimationState,
} from '../../animation/lilyAnimation'
import buildPhraseStream, { TOTAL_TARGET_PHRASES } from '../../data/phraseStream'
import {
  buildLeafPlacements,
  buildLilyLayout,
  buildStamenLayout,
  evaluatePetalPoint,
  HEAD_TILT_X,
  sampleAntherPoint,
  sampleFilamentCenterline,
  sampleStemPoint,
  sampleStigmaLobePoint,
} from '../../geometry'
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  createMultilingualTextAtlas,
  getAtlasCellUv,
  samplePhraseGlyphParticles,
} from '../../shaders/textAtlas'
import languageData from '../../data/languageData.json'
import { createWordStreamMaterial } from '../../shaders/wordShaders'
import { LilyLeaves } from '../Leaves/LilyLeaves'
import { LilyPetals } from '../Petals/LilyPetals'
import { LilyStem } from '../Stem/LilyStem'
import type { HudState } from '../Controls/HudOverlay'

export interface LilySceneProps {
  isPlaying: boolean
  autoRotate: boolean
  seekTime: number | null
  seekSignal: number
  resetSignal: number
  onStateUpdate: (state: HudState) => void
}

const DEFAULT_CAMERA_POS: [number, number, number] = [0, 0.2, 3.6]
const DEFAULT_CAMERA_TARGET: [number, number, number] = [0, 0.15, 0]

/** Deterministic PRNG (Mulberry32) so the 22,186-phrase cloud is reproducible. */
function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

interface LanguageClusterSpec {
  id: 'tulu' | 'odia' | 'english'
  priorityIndex: number
  langIndex: number
  petalIndex: number
  uCenter: number
  vCenter: number
  particleCount: number
}

const LANGUAGE_CLUSTERS: readonly LanguageClusterSpec[] = [
  { id: 'tulu', priorityIndex: 0, langIndex: 0, petalIndex: 1, uCenter: 0.46, vCenter: 0.50, particleCount: 600 },
  { id: 'odia', priorityIndex: 1, langIndex: 1, petalIndex: 4, uCenter: 0.46, vCenter: 0.50, particleCount: 760 },
  { id: 'english', priorityIndex: 2, langIndex: 2, petalIndex: 2, uCenter: 0.45, vCenter: 0.50, particleCount: 360 },
]

interface ClusterAnchor {
  localPos: THREE.Vector3
  localNormal: THREE.Vector3
  halfWidth: number
  halfHeight: number
}

function buildGlyphSamples(): Record<'tulu' | 'odia' | 'english', { nx: number; ny: number }[]> {
  return {
    tulu: samplePhraseGlyphParticles(languageData[0]?.text ?? 'Yan nika preeti malpuve', LANGUAGE_CLUSTERS[0].particleCount),
    odia: samplePhraseGlyphParticles(languageData[1]?.text ?? 'ମୁଁ ତୁମକୁ ଭଲ ପାଏ', LANGUAGE_CLUSTERS[1].particleCount),
    english: samplePhraseGlyphParticles(languageData[2]?.text ?? 'I love you', LANGUAGE_CLUSTERS[2].particleCount),
  }
}

function mapGlyphToPetalUv(spec: LanguageClusterSpec, nx: number, ny: number): [number, number] {
  const u = Math.min(0.86, Math.max(0.20, spec.uCenter + ny * 0.115))
  const v = Math.min(0.84, Math.max(0.16, spec.vCenter - nx * 0.44))
  return [u, v]
}

function buildClusterAnchors(
  glyphSamples: Record<'tulu' | 'odia' | 'english', { nx: number; ny: number }[]>
): Record<'tulu' | 'odia' | 'english', ClusterAnchor> {
  const petals = buildLilyLayout(6)
  const headOrigin = sampleStemPoint(1)
  const headEuler = new THREE.Euler(HEAD_TILT_X, 0, 0)
  const yAxis = new THREE.Vector3(0, 1, 0)

  const transformPoint = (pt: THREE.Vector3, meta: (typeof petals)[number]) =>
    pt.multiplyScalar(meta.scale).applyAxisAngle(yAxis, meta.angle).applyEuler(headEuler).add(headOrigin)

  const anchors = {} as Record<'tulu' | 'odia' | 'english', ClusterAnchor>
  for (const spec of LANGUAGE_CLUSTERS) {
    const meta = petals[spec.petalIndex]
    const samples = glyphSamples[spec.id]
    const box = new THREE.Box3()
    for (const s of samples) {
      const [u, v] = mapGlyphToPetalUv(spec, s.nx, s.ny)
      const pt = transformPoint(
        evaluatePetalPoint(u, v, meta.isInner, 1.0, meta.variation, new THREE.Vector3(), meta.radius, meta.yOffset),
        meta
      )
      box.expandByPoint(pt)
    }

    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const pBase = evaluatePetalPoint(spec.uCenter, spec.vCenter, meta.isInner, 1.0, meta.variation, new THREE.Vector3(), meta.radius, meta.yOffset)
    const pFront = pBase.clone()
    pFront.z -= 0.05
    const pBaseWorld = transformPoint(pBase, meta)
    const pFrontWorld = transformPoint(pFront, meta)
    // Guaranteed to point out from the exact (-Z) petal face where pFull.z -= 0.009 sits
    const normal = pFrontWorld.sub(pBaseWorld).normalize()

    anchors[spec.id] = {
      localPos: center,
      localNormal: normal,
      halfWidth: Math.max(0.09, Math.hypot(size.x, size.z) * 0.5 + 0.025),
      halfHeight: Math.max(0.05, size.y * 0.5 + 0.02),
    }
  }
  return anchors
}

function buildPhraseCloudGeometry(
  glyphSamples: Record<'tulu' | 'odia' | 'english', { nx: number; ny: number }[]>
): THREE.BufferGeometry {
  const phrases = buildPhraseStream(TOTAL_TARGET_PHRASES)
  const count = phrases.length
  const rand = createRng(20260214)

  const positions = new Float32Array(count * 3)
  const ctrlPositions = new Float32Array(count * 3)
  const fullPositions = new Float32Array(count * 3)
  const tepalMetas = new Float32Array(count * 4)
  const scatters = new Float32Array(count * 3)
  const phases = new Float32Array(count)
  const atlasCells = new Float32Array(count * 2)
  const colorMixes = new Float32Array(count)
  const shades = new Float32Array(count)
  const priorityIds = new Float32Array(count)

  const petals = buildLilyLayout(6)
  const stamens = buildStamenLayout()
  const filamentMetas = stamens.filter((s) => !s.isPistil)
  const pistilMeta = stamens.find((s) => s.isPistil)!
  const leaves = buildLeafPlacements()
  const stemSample = new THREE.Vector3()
  const pBud = new THREE.Vector3()
  const pMid = new THREE.Vector3()
  const pFull = new THREE.Vector3()
  const leafPos = new THREE.Vector3()
  const totalCells = ATLAS_COLS * ATLAS_ROWS

  // Deterministic partition of all 22,186 phrases:
  //   0 .. 14,199 (14,200): 6 tepals
  //   14,200 .. 19,079 (4,880): stem + 5 lance leaves
  //   19,080 .. 22,185 (3,106): reproductive centre (6 filaments, 6 anthers, ovary, style, 3-lobe stigma)
  const TEPAL_END = 14200
  const STEM_LEAF_END = 19080
  const FILAMENT_END = STEM_LEAF_END + 960
  const ANTHER_END = FILAMENT_END + 1080
  const OVARY_END = ANTHER_END + 240
  const STYLE_END = OVARY_END + 466

  const writeBezierTriple = (i3: number) => {
    positions[i3] = pBud.x
    positions[i3 + 1] = pBud.y
    positions[i3 + 2] = pBud.z
    ctrlPositions[i3] = 2 * pMid.x - 0.5 * (pBud.x + pFull.x)
    ctrlPositions[i3 + 1] = 2 * pMid.y - 0.5 * (pBud.y + pFull.y)
    ctrlPositions[i3 + 2] = 2 * pMid.z - 0.5 * (pBud.z + pFull.z)
    fullPositions[i3] = pFull.x
    fullPositions[i3 + 1] = pFull.y
    fullPositions[i3 + 2] = pFull.z
  }

  // Individual glyph-stroke particles per priority language (600 Tulu + 760 Odia + 360 English = 1,720 out of 22,186)
  // forming ONE complete curved 3D phrase on its designated tepal surface
  const clusterOffsets = [
    0,
    LANGUAGE_CLUSTERS[0].particleCount,
    LANGUAGE_CLUSTERS[0].particleCount + LANGUAGE_CLUSTERS[1].particleCount,
  ]
  const PRIORITY_CLUSTER_END =
    LANGUAGE_CLUSTERS[0].particleCount + LANGUAGE_CLUSTERS[1].particleCount + LANGUAGE_CLUSTERS[2].particleCount

  for (let i = 0; i < count; i++) {
    const i2 = i * 2
    const i3 = i * 3
    const i4 = i * 4
    priorityIds[i] = -1

    if (i < PRIORITY_CLUSTER_END) {
      const clusterIdx = i < clusterOffsets[1] ? 0 : i < clusterOffsets[2] ? 1 : 2
      const sampleIdx = i - clusterOffsets[clusterIdx]
      const spec = LANGUAGE_CLUSTERS[clusterIdx]
      const meta = petals[spec.petalIndex]
      const sample = glyphSamples[spec.id][sampleIdx % glyphSamples[spec.id].length]
      const [u, v] = mapGlyphToPetalUv(spec, sample.nx, sample.ny)

      evaluatePetalPoint(u, v, meta.isInner, 0.0, meta.variation, pBud, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 0.5, meta.variation, pMid, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 1.0, meta.variation, pFull, meta.radius, meta.yOffset)
      // Minimal surface offset (+0.009) along local inner face (-Z) to hug petal surface without z-fighting
      pBud.z -= 0.006
      pMid.z -= 0.008
      pFull.z -= 0.009
      writeBezierTriple(i3)

      tepalMetas[i4] = meta.angle
      tepalMetas[i4 + 1] = meta.scale
      tepalMetas[i4 + 2] = meta.index
      tepalMetas[i4 + 3] = 0

      colorMixes[i] = 0
      shades[i] = Math.min(1, 0.35 + 0.65 * u)
      priorityIds[i] = spec.priorityIndex
    } else if (i < TEPAL_END) {
      const petalIdx = i % petals.length
      const meta = petals[petalIdx]
      const u = Math.pow(rand(), 0.78)
      const v = rand()

      evaluatePetalPoint(u, v, meta.isInner, 0.0, meta.variation, pBud, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 0.5, meta.variation, pMid, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 1.0, meta.variation, pFull, meta.radius, meta.yOffset)
      // Minimal surface offset (+0.014) along local inner face (-Z) to prevent z-fighting with petal mesh
      pBud.z -= 0.008
      pMid.z -= 0.011
      pFull.z -= 0.014
      writeBezierTriple(i3)

      tepalMetas[i4] = meta.angle
      tepalMetas[i4 + 1] = meta.scale
      tepalMetas[i4 + 2] = meta.index
      tepalMetas[i4 + 3] = 0

      colorMixes[i] = 0
      shades[i] = Math.min(1, 0.25 + 0.75 * u)
    } else if (i < STEM_LEAF_END) {
      if (rand() > 0.55) {
        const t = rand()
        sampleStemPoint(t, stemSample)
        const r = 0.032 * (0.88 + 0.12 * t + 0.85 * Math.pow(Math.max(0, t - 0.86) / 0.14, 2))
        const ang = rand() * Math.PI * 2
        const px = stemSample.x + Math.cos(ang) * r
        const py = stemSample.y
        const pz = stemSample.z + Math.sin(ang) * r

        pBud.set(px, py, pz)
        pMid.set(px, py, pz)
        pFull.set(px, py, pz)
        writeBezierTriple(i3)
        tepalMetas[i4 + 3] = 1
        colorMixes[i] = 1
        shades[i] = t
      } else {
        const leaf = leaves[i % leaves.length]
        const t = Math.pow(rand(), 0.75)
        const s = rand() * 2 - 1
        const halfW = 0.006 + 0.125 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(t, 0.65)), 0), 0.75)
        const arch = -0.22 * Math.pow(t, 1.8) + 0.05 * Math.sin(Math.PI * t)
        const crease = 0.02 * Math.abs(s) * Math.sin(Math.PI * t)

        leafPos
          .set(0.88 * t, arch + crease, halfW * s)
          .multiplyScalar(leaf.scale)
          .applyEuler(new THREE.Euler(...leaf.rotation))
          .add(leaf.position)

        pBud.copy(leafPos)
        pMid.copy(leafPos)
        pFull.copy(leafPos)
        writeBezierTriple(i3)
        tepalMetas[i4 + 3] = 1
        colorMixes[i] = 1
        shades[i] = t
      }
    } else if (i < FILAMENT_END) {
      // 6 slender filaments (160 particles each)
      const meta = filamentMetas[i % filamentMetas.length]
      const t = (i - STEM_LEAF_END) / (FILAMENT_END - STEM_LEAF_END)
      const u = Math.min(1, Math.max(0, (t * 6) % 1 + (rand() - 0.5) * 0.02))
      const ang = rand() * Math.PI * 2
      const rad = 0.008 * (1 - 0.4 * u)
      const jx = Math.cos(ang) * rad
      const jz = Math.sin(ang) * rad

      sampleFilamentCenterline(u, meta, 0.0, pBud).add(new THREE.Vector3(jx, 0, jz))
      sampleFilamentCenterline(u, meta, 0.5, pMid).add(new THREE.Vector3(jx, 0, jz))
      sampleFilamentCenterline(u, meta, 1.0, pFull).add(new THREE.Vector3(jx, 0, jz))
      writeBezierTriple(i3)

      tepalMetas[i4] = meta.angle
      tepalMetas[i4 + 1] = u // tipWeight: 0 at receptacle base, 1 at anther tip
      tepalMetas[i4 + 2] = 0 // filament
      tepalMetas[i4 + 3] = 2

      colorMixes[i] = 2
      shades[i] = 0.25 + 0.75 * u
    } else if (i < ANTHER_END) {
      // 6 elongated curved anthers (180 particles each)
      const meta = filamentMetas[i % filamentMetas.length]
      const u = rand() * 2 - 1
      const theta = rand() * Math.PI * 2

      sampleAntherPoint(u, theta, meta, 0.0, pBud)
      sampleAntherPoint(u, theta, meta, 0.5, pMid)
      sampleAntherPoint(u, theta, meta, 1.0, pFull)
      writeBezierTriple(i3)

      tepalMetas[i4] = meta.angle
      tepalMetas[i4 + 1] = 1.0 // moves cleanly with filament tip
      tepalMetas[i4 + 2] = 0
      tepalMetas[i4 + 3] = 2

      colorMixes[i] = 3
      shades[i] = 0.2 + 0.8 * Math.abs(Math.sin(theta * 0.5))
    } else if (i < OVARY_END) {
      // Central ovary at base of pistil
      const u = rand()
      const theta = rand() * Math.PI * 2
      const r = 0.028 * Math.sin(Math.PI * (0.15 + 0.75 * u))
      const ox = Math.cos(theta) * r
      const oy = 0.015 + u * 0.095
      const oz = Math.sin(theta) * r

      pBud.set(ox * 0.85, oy, oz * 0.85)
      pMid.set(ox * 0.92, oy, oz * 0.92)
      pFull.set(ox, oy, oz)
      writeBezierTriple(i3)

      tepalMetas[i4] = pistilMeta.angle
      tepalMetas[i4 + 1] = 0.08
      tepalMetas[i4 + 2] = 1
      tepalMetas[i4 + 3] = 2

      colorMixes[i] = 2
      shades[i] = 0.15 + 0.5 * u
    } else if (i < STYLE_END) {
      // Slender central style rising from ovary to stigma
      const u = rand()
      const theta = rand() * Math.PI * 2
      const r = 0.011 * (1 - 0.25 * u)
      const jx = Math.cos(theta) * r
      const jz = Math.sin(theta) * r

      sampleFilamentCenterline(u, pistilMeta, 0.0, pBud).add(new THREE.Vector3(jx, 0, jz))
      sampleFilamentCenterline(u, pistilMeta, 0.5, pMid).add(new THREE.Vector3(jx, 0, jz))
      sampleFilamentCenterline(u, pistilMeta, 1.0, pFull).add(new THREE.Vector3(jx, 0, jz))
      writeBezierTriple(i3)

      tepalMetas[i4] = pistilMeta.angle
      tepalMetas[i4 + 1] = u
      tepalMetas[i4 + 2] = 1
      tepalMetas[i4 + 3] = 2

      colorMixes[i] = 2
      shades[i] = 0.35 + 0.65 * u
    } else {
      // 3-lobed terminal stigma (120 particles per lobe)
      const lobeIdx = i % 3
      const u = rand()
      const theta = rand() * Math.PI * 2

      sampleStigmaLobePoint(lobeIdx, u, theta, pistilMeta, 0.0, pBud)
      sampleStigmaLobePoint(lobeIdx, u, theta, pistilMeta, 0.5, pMid)
      sampleStigmaLobePoint(lobeIdx, u, theta, pistilMeta, 1.0, pFull)
      writeBezierTriple(i3)

      tepalMetas[i4] = pistilMeta.angle
      tepalMetas[i4 + 1] = 1.0
      tepalMetas[i4 + 2] = 1
      tepalMetas[i4 + 3] = 2

      colorMixes[i] = 4
      shades[i] = 0.25 + 0.75 * u
    }

    // Outer 3D scatter cloud
    const scatterRadius = 1.65 + rand() * 2.55
    const sTheta = rand() * Math.PI * 2
    const sPhi = Math.acos(2 * rand() - 1)
    scatters[i3] = scatterRadius * Math.sin(sPhi) * Math.cos(sTheta)
    scatters[i3 + 1] = scatterRadius * Math.cos(sPhi) * 0.85
    scatters[i3 + 2] = scatterRadius * Math.sin(sPhi) * Math.sin(sTheta)

    phases[i] = rand()

    if (i < PRIORITY_CLUSTER_END) {
      const clusterIdx = i < clusterOffsets[1] ? 0 : i < clusterOffsets[2] ? 1 : 2
      const spec = LANGUAGE_CLUSTERS[clusterIdx]
      const [cu, cv] = getAtlasCellUv(spec.langIndex)
      atlasCells[i2] = cu
      atlasCells[i2 + 1] = cv
    } else {
      const [cu, cv] = getAtlasCellUv(i % totalCells)
      atlasCells[i2] = cu
      atlasCells[i2 + 1] = cv
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aCtrlPos', new THREE.BufferAttribute(ctrlPositions, 3))
  geometry.setAttribute('aFullPos', new THREE.BufferAttribute(fullPositions, 3))
  geometry.setAttribute('aTepalMeta', new THREE.BufferAttribute(tepalMetas, 4))
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatters, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aAtlasCell', new THREE.BufferAttribute(atlasCells, 2))
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMixes, 1))
  geometry.setAttribute('aShade', new THREE.BufferAttribute(shades, 1))
  geometry.setAttribute('aPriorityId', new THREE.BufferAttribute(priorityIds, 1))
  return geometry
}

interface LilyExperienceProps extends LilySceneProps {}

const LilyExperience: React.FC<LilyExperienceProps> = ({
  isPlaying,
  autoRotate,
  seekTime,
  seekSignal,
  resetSignal,
  onStateUpdate,
}) => {
  const { camera } = useThree()
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const flowerGroupRef = useRef<THREE.Group | null>(null)

  const atlas = useMemo(() => createMultilingualTextAtlas(), [])
  const glyphSamples = useMemo(() => buildGlyphSamples(), [])
  const cloudGeometry = useMemo(() => buildPhraseCloudGeometry(glyphSamples), [glyphSamples])
  const cloudMaterial = useMemo(() => {
    const mat = createWordStreamMaterial(atlas)
    mat.uniforms.uHeadOrigin.value.copy(sampleStemPoint(1))
    mat.uniforms.uHeadTiltX.value = HEAD_TILT_X
    return mat
  }, [atlas])

  const elapsedRef = useRef<number>(0)
  const userControllingRef = useRef<boolean>(false)
  const lastHudSyncRef = useRef<number>(-1)
  const lastPhaseRef = useRef<string>('')

  const animOutRef = useRef<AnimationState>(evaluateAnimation(0))
  const bloomRef = useRef<number>(0)
  const stemRevealRef = useRef<number>(0)
  const petalOpacityRef = useRef<number>(0)
  const clusterAnchors = useMemo(() => buildClusterAnchors(glyphSamples), [glyphSamples])
  const focusPosVec = useRef(new THREE.Vector3())
  const focusTargetVec = useRef(new THREE.Vector3())
  const focusNormalVec = useRef(new THREE.Vector3())
  const yAxisVec = useRef(new THREE.Vector3(0, 1, 0))

  // Dispose shared GPU resources on unmount
  useEffect(() => {
    return () => {
      cloudGeometry.dispose()
      cloudMaterial.dispose()
      atlas.dispose()
    }
  }, [atlas, cloudGeometry, cloudMaterial])

  // Handle phase jump / restart seek
  useEffect(() => {
    if (seekSignal > 0 && seekTime !== null) {
      elapsedRef.current = ((seekTime % REEL_DURATION) + REEL_DURATION) % REEL_DURATION
      lastHudSyncRef.current = -1
    }
  }, [seekSignal, seekTime])

  // Handle camera reset
  useEffect(() => {
    if (resetSignal > 0) {
      userControllingRef.current = false
      camera.position.set(...DEFAULT_CAMERA_POS)
      if (controlsRef.current) {
        controlsRef.current.target.set(...DEFAULT_CAMERA_TARGET)
        controlsRef.current.update()
      }
    }
  }, [resetSignal, camera])

  useFrame(({ clock }, delta) => {
    if (isPlaying) {
      const clampedDelta = Math.min(delta, 0.1)
      elapsedRef.current = (elapsedRef.current + clampedDelta) % REEL_DURATION
    }

    const state = evaluateAnimation(elapsedRef.current, animOutRef.current)

    bloomRef.current = state.bloom
    stemRevealRef.current = state.stemReveal
    // Gently soften underlying petal mesh during active phrase focus while keeping natural pink petal tone
    const focusDim = 1 - state.focusBlend * 0.32
    petalOpacityRef.current =
      smoothstep(0.12, 0.82, state.converge) * (1 - state.disperse * 0.85) * focusDim

    // Update word cloud shader uniforms
    cloudMaterial.uniforms.uTime.value = clock.getElapsedTime()
    cloudMaterial.uniforms.uBloom.value = state.bloom
    cloudMaterial.uniforms.uConverge.value = state.converge
    cloudMaterial.uniforms.uDisperse.value = state.disperse
    cloudMaterial.uniforms.uFocusIndex.value =
      state.focusLanguage === 'tulu'
        ? 0
        : state.focusLanguage === 'odia'
          ? 1
          : state.focusLanguage === 'english'
            ? 2
            : -1

    if (flowerGroupRef.current) {
      flowerGroupRef.current.rotation.y = state.flowerRotationY
    }

    // Apply automatic camera keyframes + Tulu -> Odia -> English cluster focus when user is not orbiting
    if (!userControllingRef.current && isPlaying) {
      const basePosX = state.cameraPos[0]
      const basePosY = state.cameraPos[1]
      const basePosZ = state.cameraPos[2]
      const baseTgtX = state.cameraTarget[0]
      const baseTgtY = state.cameraTarget[1]
      const baseTgtZ = state.cameraTarget[2]

      if (state.focusLanguage && state.focusBlend > 0) {
        const anchor = clusterAnchors[state.focusLanguage]
        focusTargetVec.current.copy(anchor.localPos).applyAxisAngle(yAxisVec.current, state.flowerRotationY)
        focusNormalVec.current.copy(anchor.localNormal).applyAxisAngle(yAxisVec.current, state.flowerRotationY)

        // Fit camera distance tightly to the complete phrase bounds using camera FOV & aspect
        const persp = camera as THREE.PerspectiveCamera
        const fovV = THREE.MathUtils.degToRad(persp.fov || 42)
        const fovH = 2 * Math.atan(Math.tan(fovV * 0.5) * (persp.aspect || 1.6))
        const fitDist = Math.max(
          anchor.halfHeight / Math.tan(fovV * 0.5),
          anchor.halfWidth / Math.tan(fovH * 0.5)
        ) * 1.75
        const safeDist = THREE.MathUtils.clamp(fitDist, 0.52, 0.78)

        focusPosVec.current.copy(focusTargetVec.current).addScaledVector(focusNormalVec.current, safeDist)

        const b = state.focusBlend
        camera.position.set(
          THREE.MathUtils.lerp(basePosX, focusPosVec.current.x, b),
          THREE.MathUtils.lerp(basePosY, focusPosVec.current.y, b),
          THREE.MathUtils.lerp(basePosZ, focusPosVec.current.z, b)
        )
        if (controlsRef.current) {
          controlsRef.current.target.set(
            THREE.MathUtils.lerp(baseTgtX, focusTargetVec.current.x, b),
            THREE.MathUtils.lerp(baseTgtY, focusTargetVec.current.y, b),
            THREE.MathUtils.lerp(baseTgtZ, focusTargetVec.current.z, b)
          )
          controlsRef.current.update()
        }
      } else {
        camera.position.set(basePosX, basePosY, basePosZ)
        if (controlsRef.current) {
          controlsRef.current.target.set(baseTgtX, baseTgtY, baseTgtZ)
          controlsRef.current.update()
        }
      }
    }

    // Throttle React HUD state updates (~15Hz or on phase change)
    const now = clock.getElapsedTime()
    if (lastHudSyncRef.current < 0 || now - lastHudSyncRef.current > 0.065 || lastPhaseRef.current !== state.phase) {
      lastHudSyncRef.current = now
      lastPhaseRef.current = state.phase
      onStateUpdate({
        phase: state.phase,
        phraseCount: state.phraseCount,
        languageCount: state.languageCount,
        progress: state.normalized,
      })
    }
  })

  return (
    <>
      <color attach="background" args={['#000000']} />

      <group ref={flowerGroupRef}>
        <LilyStem atlas={atlas} stemRevealRef={stemRevealRef} bloomRef={bloomRef} />
        <LilyLeaves atlas={atlas} stemRevealRef={stemRevealRef} bloomRef={bloomRef} />
        <LilyPetals atlas={atlas} bloomRef={bloomRef} opacityRef={petalOpacityRef} />
        <points geometry={cloudGeometry} material={cloudMaterial} frustumCulled={false} renderOrder={4} />
      </group>

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.06}
        minDistance={0.16}
        maxDistance={7.5}
        autoRotate={autoRotate && !isPlaying}
        autoRotateSpeed={0.8}
        onStart={() => {
          userControllingRef.current = true
        }}
      />
    </>
  )
}

export const LilyScene: React.FC<LilySceneProps> = (props) => {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: DEFAULT_CAMERA_POS, fov: 42, near: 0.02, far: 50 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <LilyExperience {...props} />
    </Canvas>
  )
}
