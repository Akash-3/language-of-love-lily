import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildLeafGeometry, buildLeafPlacements } from '../../geometry'
import { createStemShaderMaterial } from '../../shaders/stemShaders'

export interface LilyLeavesProps {
  atlas: THREE.CanvasTexture
  stemRevealRef: React.MutableRefObject<number>
  bloomRef: React.MutableRefObject<number>
}

export const LilyLeaves: React.FC<LilyLeavesProps> = ({ atlas, stemRevealRef, bloomRef }) => {
  const leafGeometry = useMemo(() => buildLeafGeometry(), [])
  const placements = useMemo(() => buildLeafPlacements(), [])
  const leafMaterial = useMemo(
    () => createStemShaderMaterial(atlas, new THREE.Vector2(1.1, 4.0)),
    [atlas]
  )

  const leafRefs = useRef<(THREE.Mesh | null)[]>([])

  useEffect(() => {
    return () => {
      leafGeometry.dispose()
      leafMaterial.dispose()
    }
  }, [leafGeometry, leafMaterial])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const reveal = Math.max(0, Math.min(1, stemRevealRef.current))
    const bloom = Math.max(0, Math.min(1, bloomRef.current))

    leafMaterial.uniforms.uTime.value = t
    leafMaterial.uniforms.uBloom.value = bloom
    leafMaterial.uniforms.uOpacity.value = reveal

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i]
      const mesh = leafRefs.current[i]
      if (!mesh) continue

      const unfurl = THREE.MathUtils.lerp(0.25, 1.0, reveal)
      const sway = Math.sin(t * 0.85 + i * 1.3) * 0.035 * reveal
      mesh.rotation.set(p.rotation[0] + sway, p.rotation[1], p.rotation[2] + sway * 0.6)
      mesh.scale.setScalar(p.scale * unfurl)
    }
  })

  return (
    <group>
      {placements.map((placement, idx) => (
        <mesh
          key={`lily-leaf-${idx}`}
          ref={(el) => {
            leafRefs.current[idx] = el
          }}
          geometry={leafGeometry}
          material={leafMaterial}
          position={[placement.position.x, placement.position.y, placement.position.z]}
          rotation={placement.rotation}
          scale={placement.scale}
          renderOrder={0}
        />
      ))}
    </group>
  )
}
