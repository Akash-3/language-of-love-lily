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
import { buildLeafPlacements, buildRoseLayout, sampleStemPoint } from '../../geometry'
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

function sampleLilyTepalSurface(
  u: number,
  v: number,
  isInner: boolean,
  bloomFactor: number,
  target: THREE.Vector3
): THREE.Vector3 {
  const s = v * 2 - 1
  const peakWidth = isInner ? 0.28 : 0.23
  const bell = Math.sin(Math.PI * Math.pow(u, 0.78))
  const tipTaper = 1.0 - 0.18 * Math.pow(u, 3.0)
  const width = 0.008 + peakWidth * Math.pow(Math.max(bell, 0), 0.76) * tipTaper

  const baseArch = Math.pow(Math.max(0, u - 0.2) / 0.8, 1.6) * (0.08 + 0.16 * bloomFactor)
  const tipRecurve = Math.pow(Math.max(0, u - 0.45) / 0.55, 2.0) * (0.1 + 0.42 * bloomFactor)
  const recurve = baseArch + tipRecurve
  const bowlDepth = Math.sin(Math.PI * u) * (0.065 - 0.02 * bloomFactor)
  const lengthY =
    1.15 * Math.pow(u, 0.94) -
    0.14 * bloomFactor * Math.pow(Math.max(0, u - 0.45) / 0.55, 2.0)

  const x = width * s * (1.0 - 0.04 * s * s)
  const y = lengthY - 0.03 * s * s * u
  const cupZ = bowlDepth * (1.0 - s * s * 0.85)
  const midrib = 0.026 * Math.exp(-s * s * 18.0) * Math.sin(Math.PI * Math.pow(u, 0.75))
  const z = cupZ - recurve + midrib
  return target.set(x, y, z)
}

function buildPhraseCloudGeometry(): THREE.BufferGeometry {
  const phrases = buildPhraseStream(TOTAL_TARGET_PHRASES)
  const count = phrases.length
  const rand = createRng(20260214)

  const positions = new Float32Array(count * 3)
  const bloomPositions = new Float32Array(count * 3)
  const scatters = new Float32Array(count * 3)
  const phases = new Float32Array(count)
  const atlasCells = new Float32Array(count * 2)
  const colorMixes = new Float32Array(count)
  const shades = new Float32Array(count)
  const petalPhases = new Float32Array(count)

  const headOrigin = sampleStemPoint(1)
  const petals = buildRoseLayout(6)
  const leaves = buildLeafPlacements()
  const stemSample = new THREE.Vector3()
  const localPos = new THREE.Vector3()
  const headTilt = new THREE.Euler(0.28, 0, 0)
  const totalCells = ATLAS_COLS * ATLAS_ROWS

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const i2 = i * 2

    // 72% of phrases lie cleanly on the 6 lily tepal surfaces; 28% form the stem & 5 lance leaves
    const isStemOrLeaf = rand() > 0.72
    if (!isStemOrLeaf) {
      const petalIdx = i % petals.length
      const meta = petals[petalIdx]
      // Skew slightly toward mid-upper tepal so density feels uniform across wider regions
      const u = Math.pow(rand(), 0.78)
      const v = rand()

      // Closed bud pose (position)
      const budTilt = meta.isInner ? 0.08 : 0.14
      const budRadius = meta.radius * 0.38
      const budScale = meta.scale * 0.76
      sampleLilyTepalSurface(u, v, meta.isInner, 0.0, localPos)
      localPos.multiplyScalar(budScale)
      localPos.applyAxisAngle(new THREE.Vector3(1, 0, 0), budTilt)
      localPos.z += budRadius
      localPos.y += meta.yOffset
      localPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), meta.angle)
      localPos.applyEuler(headTilt)
      localPos.add(headOrigin)

      positions[i3] = localPos.x
      positions[i3 + 1] = localPos.y
      positions[i3 + 2] = localPos.z

      // Wide-open Stargazer lily pose (aBloomPos)
      sampleLilyTepalSurface(u, v, meta.isInner, 1.0, localPos)
      localPos.multiplyScalar(meta.scale)
      localPos.applyAxisAngle(new THREE.Vector3(1, 0, 0), meta.tilt)
      localPos.z += meta.radius
      localPos.y += meta.yOffset * 0.75
      localPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), meta.angle)
      localPos.applyEuler(headTilt)
      localPos.add(headOrigin)

      bloomPositions[i3] = localPos.x
      bloomPositions[i3 + 1] = localPos.y
      bloomPositions[i3 + 2] = localPos.z

      colorMixes[i] = 0
      shades[i] = Math.min(1, 0.25 + 0.75 * u)
      petalPhases[i] = petalIdx
    } else if (rand() > 0.45) {
      // Curved stem surface (including flared receptacle top)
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
      bloomPositions[i3] = px
      bloomPositions[i3 + 1] = py
      bloomPositions[i3 + 2] = pz
      colorMixes[i] = 1
      shades[i] = t
      petalPhases[i] = 0
    } else {
      // 5 lance-shaped lily leaves
      const leaf = leaves[i % leaves.length]
      const t = Math.pow(rand(), 0.75)
      const s = rand() * 2 - 1
      const halfW = 0.006 + 0.125 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(t, 0.65)), 0), 0.75)
      const arch = -0.22 * Math.pow(t, 1.8) + 0.05 * Math.sin(Math.PI * t)
      const crease = 0.02 * Math.abs(s) * Math.sin(Math.PI * t)

      localPos
        .set(0.88 * t, arch + crease, halfW * s)
        .multiplyScalar(leaf.scale)
        .applyEuler(new THREE.Euler(...leaf.rotation))
        .add(leaf.position)

      positions[i3] = localPos.x
      positions[i3 + 1] = localPos.y
      positions[i3 + 2] = localPos.z
      bloomPositions[i3] = localPos.x
      bloomPositions[i3 + 1] = localPos.y
      bloomPositions[i3 + 2] = localPos.z
      colorMixes[i] = 1
      shades[i] = t
      petalPhases[i] = 0
    }

    // Outer 3D scatter cloud
    const scatterRadius = 1.65 + rand() * 2.55
    const sTheta = rand() * Math.PI * 2
    const sPhi = Math.acos(2 * rand() - 1)
    scatters[i3] = scatterRadius * Math.sin(sPhi) * Math.cos(sTheta)
    scatters[i3 + 1] = scatterRadius * Math.cos(sPhi) * 0.85
    scatters[i3 + 2] = scatterRadius * Math.sin(sPhi) * Math.sin(sTheta)

    phases[i] = rand()

    // Map phrase index to 8x16 atlas cell (flipY=true => row 0 is at top UV y=1)
    const cellIdx = i % totalCells
    const col = cellIdx % ATLAS_COLS
    const row = Math.floor(cellIdx / ATLAS_COLS)
    atlasCells[i2] = col / ATLAS_COLS
    atlasCells[i2 + 1] = 1 - (row + 1) / ATLAS_ROWS
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aBloomPos', new THREE.BufferAttribute(bloomPositions, 3))
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatters, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aAtlasCell', new THREE.BufferAttribute(atlasCells, 2))
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMixes, 1))
  geometry.setAttribute('aShade', new THREE.BufferAttribute(shades, 1))
  geometry.setAttribute('aPetalPhase', new THREE.BufferAttribute(petalPhases, 1))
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
  const cloudMaterial = useMemo(() => createWordStreamMaterial(atlas), [atlas])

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
