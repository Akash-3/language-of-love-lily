import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import {
  evaluateAnimation,
  REEL_DURATION,
  type AnimationState,
} from '../../animation/roseAnimation'
import buildPhraseStream, { TOTAL_TARGET_PHRASES } from '../../data/phraseStream'
import {
  buildLeafPlacements,
  buildRoseLayout,
  evaluatePetalPoint,
  HEAD_TILT_X,
  sampleStemPoint,
} from '../../geometry'
import { ATLAS_COLS, ATLAS_ROWS, createMultilingualTextAtlas } from '../../shaders/textAtlas'
import { createWordStreamMaterial } from '../../shaders/wordShaders'
import { LilyLeaves } from '../Leaves/LilyLeaves'
import { LilyPetals } from '../Petals/LilyPetals'
import { LilyStem } from '../Stem/LilyStem'
import type { HudState } from '../Controls/HudOverlay'

export interface RoseSceneProps {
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

function buildPhraseCloudGeometry(): THREE.BufferGeometry {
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

  const petals = buildRoseLayout(6)
  const leaves = buildLeafPlacements()
  const stemSample = new THREE.Vector3()
  const pBud = new THREE.Vector3()
  const pMid = new THREE.Vector3()
  const pFull = new THREE.Vector3()
  const leafPos = new THREE.Vector3()
  const totalCells = ATLAS_COLS * ATLAS_ROWS

  for (let i = 0; i < count; i++) {
    const i2 = i * 2
    const i3 = i * 3
    const i4 = i * 4

    // 72% of phrases lie directly on the 6 shared lily tepal surfaces; 28% form stem & lance leaves
    const isStemOrLeaf = rand() > 0.72
    if (!isStemOrLeaf) {
      const petalIdx = i % petals.length
      const meta = petals[petalIdx]
      const u = Math.pow(rand(), 0.78)
      const v = rand()

      evaluatePetalPoint(u, v, meta.isInner, 0.0, meta.variation, pBud, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 0.5, meta.variation, pMid, meta.radius, meta.yOffset)
      evaluatePetalPoint(u, v, meta.isInner, 1.0, meta.variation, pFull, meta.radius, meta.yOffset)

      positions[i3] = pBud.x
      positions[i3 + 1] = pBud.y
      positions[i3 + 2] = pBud.z

      ctrlPositions[i3] = 2 * pMid.x - 0.5 * (pBud.x + pFull.x)
      ctrlPositions[i3 + 1] = 2 * pMid.y - 0.5 * (pBud.y + pFull.y)
      ctrlPositions[i3 + 2] = 2 * pMid.z - 0.5 * (pBud.z + pFull.z)

      fullPositions[i3] = pFull.x
      fullPositions[i3 + 1] = pFull.y
      fullPositions[i3 + 2] = pFull.z

      tepalMetas[i4] = meta.angle
      tepalMetas[i4 + 1] = meta.scale
      tepalMetas[i4 + 2] = meta.index
      tepalMetas[i4 + 3] = 0

      colorMixes[i] = 0
      shades[i] = Math.min(1, 0.25 + 0.75 * u)
    } else if (rand() > 0.45) {
      const t = rand()
      sampleStemPoint(t, stemSample)
      const r = 0.032 * (0.88 + 0.12 * t + 0.85 * Math.pow(Math.max(0, t - 0.86) / 0.14, 2))
      const ang = rand() * Math.PI * 2
      const px = stemSample.x + Math.cos(ang) * r
      const py = stemSample.y
      const pz = stemSample.z + Math.sin(ang) * r

      positions[i3] = px
      positions[i3 + 1] = py
      positions[i3 + 2] = pz
      ctrlPositions[i3] = px
      ctrlPositions[i3 + 1] = py
      ctrlPositions[i3 + 2] = pz
      fullPositions[i3] = px
      fullPositions[i3 + 1] = py
      fullPositions[i3 + 2] = pz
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

      positions[i3] = leafPos.x
      positions[i3 + 1] = leafPos.y
      positions[i3 + 2] = leafPos.z
      ctrlPositions[i3] = leafPos.x
      ctrlPositions[i3 + 1] = leafPos.y
      ctrlPositions[i3 + 2] = leafPos.z
      fullPositions[i3] = leafPos.x
      fullPositions[i3 + 1] = leafPos.y
      fullPositions[i3 + 2] = leafPos.z
      tepalMetas[i4 + 3] = 1
      colorMixes[i] = 1
      shades[i] = t
    }

    // Outer 3D scatter cloud
    const scatterRadius = 1.65 + rand() * 2.55
    const sTheta = rand() * Math.PI * 2
    const sPhi = Math.acos(2 * rand() - 1)
    scatters[i3] = scatterRadius * Math.sin(sPhi) * Math.cos(sTheta)
    scatters[i3 + 1] = scatterRadius * Math.cos(sPhi) * 0.85
    scatters[i3 + 2] = scatterRadius * Math.sin(sPhi) * Math.sin(sTheta)

    phases[i] = rand()

    const cellIdx = i % totalCells
    const col = cellIdx % ATLAS_COLS
    const row = Math.floor(cellIdx / ATLAS_COLS)
    atlasCells[i2] = col / ATLAS_COLS
    atlasCells[i2 + 1] = 1 - (row + 1) / ATLAS_ROWS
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
  return geometry
}

interface RoseExperienceProps extends RoseSceneProps {}

const RoseExperience: React.FC<RoseExperienceProps> = ({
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
  const cloudGeometry = useMemo(() => buildPhraseCloudGeometry(), [])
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
    petalOpacityRef.current =
      smoothstep(0.12, 0.82, state.converge) * (1 - state.disperse * 0.85)

    // Update word cloud shader uniforms
    cloudMaterial.uniforms.uTime.value = clock.getElapsedTime()
    cloudMaterial.uniforms.uBloom.value = state.bloom
    cloudMaterial.uniforms.uConverge.value = state.converge
    cloudMaterial.uniforms.uDisperse.value = state.disperse

    if (flowerGroupRef.current) {
      flowerGroupRef.current.rotation.y = state.flowerRotationY
    }

    // Apply automatic camera keyframes only when user is not orbiting/zooming
    if (!userControllingRef.current && isPlaying) {
      camera.position.set(state.cameraPos[0], state.cameraPos[1], state.cameraPos[2])
      if (controlsRef.current) {
        controlsRef.current.target.set(
          state.cameraTarget[0],
          state.cameraTarget[1],
          state.cameraTarget[2]
        )
        controlsRef.current.update()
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
        <points geometry={cloudGeometry} material={cloudMaterial} frustumCulled={false} />
        <LilyStem atlas={atlas} stemRevealRef={stemRevealRef} bloomRef={bloomRef} />
        <LilyLeaves atlas={atlas} stemRevealRef={stemRevealRef} bloomRef={bloomRef} />
        <LilyPetals atlas={atlas} bloomRef={bloomRef} opacityRef={petalOpacityRef} />
      </group>

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.06}
        minDistance={0.55}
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

export const RoseScene: React.FC<RoseSceneProps> = (props) => {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: DEFAULT_CAMERA_POS, fov: 42, near: 0.1, far: 50 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <RoseExperience {...props} />
    </Canvas>
  )
}
