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
import { getAtlasCellUv } from '../../shaders/textAtlas'
import type { FocusLanguage } from '../../animation/lilyAnimation'

export interface LilyPetalsProps {
  atlas: THREE.CanvasTexture
  bloomRef: React.MutableRefObject<number>
  opacityRef: React.MutableRefObject<number>
  focusLanguageRef: React.MutableRefObject<FocusLanguage | null>
  focusBlendRef: React.MutableRefObject<number>
}

const FOCUS_PETAL_MAP: Record<FocusLanguage, { petalIdx: number; langIdx: number; uCenter: number }> = {
  tulu: { petalIdx: 1, langIdx: 0, uCenter: 0.62 },
  odia: { petalIdx: 4, langIdx: 1, uCenter: 0.64 },
  english: { petalIdx: 2, langIdx: 2, uCenter: 0.62 },
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export const LilyPetals: React.FC<LilyPetalsProps> = ({
  atlas,
  bloomRef,
  opacityRef,
  focusLanguageRef,
  focusBlendRef,
}) => {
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

    const focusLang = focusLanguageRef.current
    const focusBlend = Math.max(0, Math.min(1, focusBlendRef.current))
    const activeSpec = focusLang ? FOCUS_PETAL_MAP[focusLang] : null

    // Animate the 6 lily tepals with exact hinge math matching wordShaders.ts
    for (let i = 0; i < petals.length; i++) {
      const meta = petals[i]
      const mat = petalMaterials[i]
      if (mat) {
        mat.uniforms.uTime.value = t
        mat.uniforms.uBloom.value = easedBloom
        mat.uniforms.uOpacity.value = opacity
        if (activeSpec && activeSpec.petalIdx === i) {
          const [cu, cv] = getAtlasCellUv(activeSpec.langIdx)
          mat.uniforms.uFocusCell.value.set(cu, cv)
          mat.uniforms.uFocusCenter.value.set(0.5, activeSpec.uCenter)
          mat.uniforms.uFocusIntensity.value = focusBlend
        } else {
          mat.uniforms.uFocusIntensity.value = 0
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
      {/* 6 Lily Tepals (3 outer + 3 inner); reproductive centre is rendered purely from "I love you" particles */}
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
