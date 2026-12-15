import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  buildAntherGeometry,
  buildPetalGeometry,
  buildRoseLayout,
  buildStamenGeometry,
  buildStamenLayout,
  sampleStemPoint,
  type StamenMeta,
} from '../../geometry'
import { createPetalShaderMaterial } from '../../shaders/petalShaders'

export interface LilyPetalsProps {
  atlas: THREE.CanvasTexture
  bloomRef: React.MutableRefObject<number>
  opacityRef: React.MutableRefObject<number>
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export const LilyPetals: React.FC<LilyPetalsProps> = ({ atlas, bloomRef, opacityRef }) => {
  const headOrigin = useMemo(() => sampleStemPoint(1), [])
  const petals = useMemo(() => buildRoseLayout(6), [])
  const stamens = useMemo<StamenMeta[]>(() => buildStamenLayout(), [])

  const outerGeometry = useMemo(
    () => buildPetalGeometry({ bloomFactor: 1, isInner: false }),
    []
  )
  const innerGeometry = useMemo(
    () => buildPetalGeometry({ bloomFactor: 1, isInner: true }),
    []
  )
  const stamenGeometry = useMemo(() => buildStamenGeometry(), [])
  const antherGeometry = useMemo(() => buildAntherGeometry(), [])

  const petalMaterials = useMemo(
    () =>
      petals.map((meta) =>
        createPetalShaderMaterial(atlas, {
          seed: meta.index * 0.73,
          color: meta.colour,
        })
      ),
    [atlas, petals]
  )

  const filamentMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd9b3'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  const antherMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#d97a54'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  const pistilMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#d9ffd9'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  const petalMeshRefs = useRef<(THREE.Mesh | null)[]>([])
  const stamenGroupRefs = useRef<(THREE.Group | null)[]>([])
  const antherMeshRefs = useRef<(THREE.Mesh | null)[]>([])

  useEffect(() => {
    return () => {
      outerGeometry.dispose()
      innerGeometry.dispose()
      stamenGeometry.dispose()
      antherGeometry.dispose()
      petalMaterials.forEach((mat) => mat.dispose())
      filamentMaterial.dispose()
      antherMaterial.dispose()
      pistilMaterial.dispose()
    }
  }, [
    outerGeometry,
    innerGeometry,
    stamenGeometry,
    antherGeometry,
    petalMaterials,
    filamentMaterial,
    antherMaterial,
    pistilMaterial,
  ])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const bloom = Math.max(0, Math.min(1, bloomRef.current))
    const opacity = Math.max(0, Math.min(1, opacityRef.current))
    const easedBloom = smoothstep(0, 1, bloom)

    // Animate the 6 lily tepals from tight upright bud (bloom=0) to recurved starburst (bloom=1)
    for (let i = 0; i < petals.length; i++) {
      const meta = petals[i]
      const mat = petalMaterials[i]
      if (mat) {
        mat.uniforms.uTime.value = t
        mat.uniforms.uBloom.value = easedBloom
        mat.uniforms.uOpacity.value = opacity
      }

      const mesh = petalMeshRefs.current[i]
      if (mesh) {
        const budTilt = meta.isInner ? 0.08 : 0.14
        const currentTilt = THREE.MathUtils.lerp(budTilt, meta.tilt, easedBloom)
        const recurveTilt = Math.pow(easedBloom, 2.2) * (meta.isInner ? 0.03 : 0.05)
        const currentRadius = THREE.MathUtils.lerp(meta.radius * 0.35, meta.radius, easedBloom)
        const currentScale = THREE.MathUtils.lerp(meta.scale * 0.78, meta.scale, easedBloom)
        const breathe = Math.sin(t * 0.9 + meta.index * 1.05) * 0.014 * easedBloom

        mesh.rotation.x = currentTilt + recurveTilt + breathe
        mesh.position.set(0, meta.yOffset * (1 - 0.25 * easedBloom), currentRadius)
        mesh.scale.setScalar(currentScale)
      }
    }

    // Emerge 6 stamens + anthers + 1 central pistil as the lily opens
    const stamenReveal = smoothstep(0.18, 0.78, bloom) * opacity
    filamentMaterial.opacity = 0.78 * stamenReveal
    antherMaterial.opacity = 0.95 * stamenReveal
    pistilMaterial.opacity = 0.88 * stamenReveal

    for (let i = 0; i < stamens.length; i++) {
      const meta = stamens[i]
      const group = stamenGroupRefs.current[i]
      if (group) {
        const currentTilt = THREE.MathUtils.lerp(0.05, meta.tilt, easedBloom)
        const stamenSplay = meta.isPistil ? 0 : Math.pow(easedBloom, 1.8) * 0.04
        const currentRadius = meta.isPistil ? 0 : THREE.MathUtils.lerp(0.01, 0.042, easedBloom)
        const sScale = THREE.MathUtils.lerp(0.35, meta.length, easedBloom)
        group.rotation.x =
          currentTilt + stamenSplay + Math.sin(t * 1.15 + i) * 0.012 * easedBloom
        group.position.set(0, 0.02, currentRadius)
        group.scale.setScalar(sScale)
      }

      const anther = antherMeshRefs.current[i]
      if (anther && !meta.isPistil) {
        anther.rotation.z = Math.sin(t * 1.3 + i * 0.9) * 0.08 * easedBloom
      }
    }
  })

  return (
    <group position={[headOrigin.x, headOrigin.y, headOrigin.z]} rotation={[0.28, 0, 0]}>
      {/* 6 Lily Tepals (3 outer + 3 inner) */}
      {petals.map((meta, idx) => (
        <group key={`tepal-${meta.index}`} rotation={[0, meta.angle, 0]}>
          <mesh
            ref={(el) => {
              petalMeshRefs.current[idx] = el
            }}
            geometry={meta.isInner ? innerGeometry : outerGeometry}
            material={petalMaterials[idx]}
            renderOrder={meta.isInner ? 2 : 1}
          />
        </group>
      ))}

      {/* 6 Curved Stamens + Anthers + 1 Central Pistil */}
      {stamens.map((meta, idx) => (
        <group key={`stamen-${idx}`} rotation={[0, meta.angle, 0]}>
          <group
            ref={(el) => {
              stamenGroupRefs.current[idx] = el
            }}
          >
            <mesh
              geometry={stamenGeometry}
              material={meta.isPistil ? pistilMaterial : filamentMaterial}
              renderOrder={3}
            />
            <mesh
              ref={(el) => {
                antherMeshRefs.current[idx] = el
              }}
              geometry={antherGeometry}
              material={meta.isPistil ? pistilMaterial : antherMaterial}
              position={[0, 0.78, 0.06]}
              scale={meta.isPistil ? [0.85, 0.85, 0.85] : [1, 1, 1]}
              renderOrder={4}
            />
          </group>
        </group>
      ))}
    </group>
  )
}
