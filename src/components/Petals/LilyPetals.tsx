import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  buildLilyLayout,
  buildPetalGeometry,
  HEAD_TILT_X,
  sampleStemPoint,
} from '../../geometry'
import { createPetalShaderMaterial } from '../../shaders/petalShaders'

export interface PetalFocusInfo {
  blend: number
  petalIdx: number
  col: number
  tileX: number
  tileY: number
}

export interface LilyPetalsProps {
  atlas: THREE.CanvasTexture
  bloomRef: React.MutableRefObject<number>
  opacityRef: React.MutableRefObject<number>
  focusRef?: React.MutableRefObject<PetalFocusInfo>
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export const LilyPetals: React.FC<LilyPetalsProps> = ({ atlas, bloomRef, opacityRef, focusRef }) => {
  const headOrigin = useMemo(() => sampleStemPoint(1), [])
  const petals = useMemo(() => buildLilyLayout(6), [])

  // One geometry per tepal using the shared C2 parametric surface + per-tepal organic variation
  const petalGeometries = useMemo(
    () =>
      petals.map((meta) =>
        buildPetalGeometry({
          bloomFactor: 1,
          isInner: meta.isInner,
          variation: meta.variation,
          radiusOffset: meta.radius,
          yOffset: meta.yOffset,
        })
      ),
    [petals]
  )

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

  const petalMeshRefs = useRef<(THREE.Mesh | null)[]>([])

  useEffect(() => {
    return () => {
      petalGeometries.forEach((geom) => geom.dispose())
      petalMaterials.forEach((mat) => mat.dispose())
    }
  }, [petalGeometries, petalMaterials])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const bloom = Math.max(0, Math.min(1, bloomRef.current))
    const opacity = Math.max(0, Math.min(1, opacityRef.current))
    const easedBloom = smoothstep(0, 1, bloom)

    // Animate the 6 lily tepals with exact hinge math matching wordShaders.ts
    const focus = focusRef?.current
    for (let i = 0; i < petals.length; i++) {
      const meta = petals[i]
      const mat = petalMaterials[i]
      if (mat) {
        mat.uniforms.uTime.value = t
        mat.uniforms.uBloom.value = easedBloom
        mat.uniforms.uOpacity.value = opacity
        if (focus) {
          mat.uniforms.uFocusBlend.value = focus.blend
          mat.uniforms.uIsFocusPetal.value = i === focus.petalIdx ? 1 : 0
          mat.uniforms.uFocusCol.value = focus.col
          mat.uniforms.uFocusTileX.value = focus.tileX
          mat.uniforms.uFocusTileY.value = focus.tileY
        } else {
          mat.uniforms.uFocusBlend.value = 0
        }
      }

      const mesh = petalMeshRefs.current[i]
      if (mesh) {
        const breathe = Math.sin(t * 0.85 + meta.index * 1.05) * 0.008 * easedBloom
        mesh.rotation.x = breathe
        mesh.position.set(0, 0, 0)
        mesh.scale.setScalar(meta.scale)
      }
    }
  })

  return (
    <group position={[headOrigin.x, headOrigin.y, headOrigin.z]} rotation={[HEAD_TILT_X, 0, 0]}>
      {/* 6 Lily Tepals (3 outer + 3 inner); reproductive centre & focus phrases are rendered from particles */}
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
    </group>
  )
}
