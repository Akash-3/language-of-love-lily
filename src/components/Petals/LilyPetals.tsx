import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  buildAntherGeometry,
  buildPetalGeometry,
  buildRoseLayout,
  buildStamenGeometry,
  buildStamenLayout,
  HEAD_TILT_X,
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

  // One geometry per tepal using the shared parametric surface + per-tepal organic variation
  const petalGeometries = useMemo(
    () =>
      petals.map((meta) =>
        buildPetalGeometry({
          bloomFactor: 1,
          isInner: meta.isInner,
          variation: meta.variation,
        })
      ),
    [petals]
  )

  const ovaryGeometry = useMemo(() => {
    const geom = new THREE.CylinderGeometry(0.02, 0.036, 0.085, 16)
    geom.translate(0, 0.035, 0)
    return geom
  }, [])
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

  const ovaryMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#8ec97a'),
        transparent: true,
        opacity: 0,
      }),
    []
  )

  const filamentMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#e8f2c9'),
        transparent: true,
        opacity: 0,
      }),
    []
  )

  const antherMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#c4512d'),
        transparent: true,
        opacity: 0,
      }),
    []
  )

  const pistilMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#b6e89e'),
        transparent: true,
        opacity: 0,
      }),
    []
  )

  const petalMeshRefs = useRef<(THREE.Mesh | null)[]>([])
  const stamenGroupRefs = useRef<(THREE.Group | null)[]>([])
  const antherMeshRefs = useRef<(THREE.Mesh | null)[]>([])

  useEffect(() => {
    return () => {
      petalGeometries.forEach((geom) => geom.dispose())
      ovaryGeometry.dispose()
      stamenGeometry.dispose()
      antherGeometry.dispose()
      petalMaterials.forEach((mat) => mat.dispose())
      ovaryMaterial.dispose()
      filamentMaterial.dispose()
      antherMaterial.dispose()
      pistilMaterial.dispose()
    }
  }, [
    petalGeometries,
    ovaryGeometry,
    stamenGeometry,
    antherGeometry,
    petalMaterials,
    ovaryMaterial,
    filamentMaterial,
    antherMaterial,
    pistilMaterial,
  ])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const bloom = Math.max(0, Math.min(1, bloomRef.current))
    const opacity = Math.max(0, Math.min(1, opacityRef.current))
    const easedBloom = smoothstep(0, 1, bloom)

    // Animate the 6 lily tepals with exact hinge math matching wordShaders.ts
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
        const currentTilt = THREE.MathUtils.lerp(meta.budTilt, meta.tilt, easedBloom)
        const currentRadius = THREE.MathUtils.lerp(meta.radius * 0.35, meta.radius, easedBloom)
        const currentScale = THREE.MathUtils.lerp(meta.scale * 0.78, meta.scale, easedBloom)
        const breathe = Math.sin(t * 0.85 + meta.index * 1.05) * 0.008 * easedBloom

        mesh.rotation.x = currentTilt + breathe
        mesh.position.set(0, meta.yOffset * (1 - 0.2 * easedBloom), currentRadius)
        mesh.scale.setScalar(currentScale)
      }
    }

    // Emerge central ovary, 6 arched stamens + copper anthers, and 1 central pistil
    const centerReveal = smoothstep(0.14, 0.72, bloom) * opacity
    ovaryMaterial.opacity = 0.9 * opacity
    filamentMaterial.opacity = 0.88 * centerReveal
    antherMaterial.opacity = 0.96 * centerReveal
    pistilMaterial.opacity = 0.94 * centerReveal

    for (let i = 0; i < stamens.length; i++) {
      const meta = stamens[i]
      const group = stamenGroupRefs.current[i]
      if (group) {
        const currentTilt = THREE.MathUtils.lerp(0.05, meta.tilt, easedBloom)
        const currentRadius = meta.isPistil ? 0 : THREE.MathUtils.lerp(0.008, 0.026, easedBloom)
        const sScale = THREE.MathUtils.lerp(0.35, meta.length, easedBloom)
        group.rotation.x = currentTilt + Math.sin(t * 0.95 + i) * 0.008 * easedBloom
        group.position.set(0, 0.04, currentRadius)
        group.scale.setScalar(sScale)
      }

      const anther = antherMeshRefs.current[i]
      if (anther && !meta.isPistil) {
        anther.rotation.z = Math.sin(t * 1.1 + i * 0.9) * 0.05 * easedBloom
      }
    }
  })

  return (
    <group position={[headOrigin.x, headOrigin.y, headOrigin.z]} rotation={[HEAD_TILT_X, 0, 0]}>
      {/* Integrated Central Ovary / Receptacle */}
      <mesh geometry={ovaryGeometry} material={ovaryMaterial} renderOrder={1} />

      {/* 6 Lily Tepals (3 outer + 3 inner) */}
      {petals.map((meta, idx) => (
        <group key={`tepal-${meta.index}`} rotation={[0, meta.angle, 0]}>
          <mesh
            ref={(el) => {
              petalMeshRefs.current[idx] = el
            }}
            geometry={petalGeometries[idx]}
            material={petalMaterials[idx]}
            renderOrder={meta.isInner ? 2 : 1}
          />
        </group>
      ))}

      {/* 6 Curved Stamens + Copper Anthers + 1 Central Pistil */}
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
