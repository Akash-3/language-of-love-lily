import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildCalyxGeometry, buildStemGeometry } from '../../geometry'
import { createStemShaderMaterial } from '../../shaders/stemShaders'

export interface LilyStemProps {
  atlas: THREE.CanvasTexture
  stemRevealRef: React.MutableRefObject<number>
  bloomRef: React.MutableRefObject<number>
}

export const LilyStem: React.FC<LilyStemProps> = ({ atlas, stemRevealRef, bloomRef }) => {
  const stemGeometry = useMemo(() => buildStemGeometry(), [])
  const calyxGeometry = useMemo(() => buildCalyxGeometry(), [])

  const stemMaterial = useMemo(
    () => createStemShaderMaterial(atlas, new THREE.Vector2(2.0, 12.0)),
    [atlas]
  )
  const calyxMaterial = useMemo(
    () => createStemShaderMaterial(atlas, new THREE.Vector2(1.5, 4.0)),
    [atlas]
  )

  useEffect(() => {
    return () => {
      stemGeometry.dispose()
      calyxGeometry.dispose()
      stemMaterial.dispose()
      calyxMaterial.dispose()
    }
  }, [stemGeometry, calyxGeometry, stemMaterial, calyxMaterial])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const reveal = Math.max(0, Math.min(1, stemRevealRef.current))
    const bloom = Math.max(0, Math.min(1, bloomRef.current))

    stemMaterial.uniforms.uTime.value = t
    stemMaterial.uniforms.uBloom.value = bloom
    stemMaterial.uniforms.uOpacity.value = reveal

    calyxMaterial.uniforms.uTime.value = t
    calyxMaterial.uniforms.uBloom.value = bloom
    calyxMaterial.uniforms.uOpacity.value = reveal
  })

  return (
    <group>
      <mesh geometry={stemGeometry} material={stemMaterial} renderOrder={0} />
      <mesh geometry={calyxGeometry} material={calyxMaterial} renderOrder={0} />
    </group>
  )
}
