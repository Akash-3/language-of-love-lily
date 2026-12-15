import * as THREE from 'three'

export const WORD_PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aBloomPos;
  attribute vec3 aScatter;
  attribute float aPhase;
  attribute vec2 aAtlasCell;
  attribute float aColorMix;
  attribute float aShade;
  attribute float aPetalPhase;

  uniform float uTime;
  uniform float uBloom;
  uniform float uConverge;
  uniform float uDisperse;
  uniform float uPixelRatio;

  varying vec2 vAtlasCell;
  varying float vColorMix;
  varying float vShade;
  varying float vAlpha;

  void main() {
    vAtlasCell = aAtlasCell;
    vColorMix = aColorMix;
    vShade = aShade;

    // Swirl smoothly from outer 3D cloud (aScatter) into closed lily bud (position),
    // then unfurl along the 6 true lily tepal surfaces (aBloomPos) as uBloom -> 1.
    float localC = clamp((uConverge - aPhase * 0.28) / 0.72, 0.0, 1.0);
    float easeC = localC * localC * (3.0 - 2.0 * localC);
    float easeB = smoothstep(0.0, 1.0, uBloom);

    vec3 targetPos = mix(position, aBloomPos, easeB);

    // Subtle, coherent organic petal breathing (no noisy random jitter)
    float sway = sin(uTime * 0.85 + aPetalPhase * 1.047) * 0.012 * easeB * (1.0 - aColorMix);
    targetPos.y += sway;

    // Only disperse outward during the final loop reset (uDisperse > 0)
    float dispAng = uTime * 0.25 + aPhase * 6.2831853;
    vec3 disperseOffset = vec3(cos(dispAng), sin(dispAng * 0.7) * 0.5, sin(dispAng)) * (2.2 * uDisperse);

    float swirl = (1.0 - easeC) * 2.4;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec3 swirledScatter = vec3(
      aScatter.x * cs - aScatter.z * sn,
      aScatter.y,
      aScatter.x * sn + aScatter.z * cs
    );

    vec3 pos = mix(swirledScatter, targetPos + disperseOffset, easeC);

    float baseAlpha = mix(0.82, 0.36, easeB) * (1.0 - 0.85 * uDisperse);
    vAlpha = baseAlpha * smoothstep(0.0, 0.15, easeC + 0.15);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float sizeVar = 0.82 + 0.34 * aShade;
    gl_PointSize = clamp((24.0 * sizeVar * uPixelRatio) / max(-mvPosition.z, 0.4), 4.5, 24.0);
  }
`

export const WORD_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uTime;
  uniform float uBloom;

  varying vec2 vAtlasCell;
  varying float vColorMix;
  varying float vShade;
  varying float vAlpha;

  void main() {
    vec2 cellUv = vAtlasCell + vec2(
      gl_PointCoord.x / 8.0,
      (1.0 - gl_PointCoord.y) / 16.0
    );
    vec4 tex = texture2D(uAtlas, cellUv);
    if (tex.a < 0.12) discard;

    vec3 deepRose = vec3(0.84, 0.16, 0.44);
    vec3 blushRose = vec3(1.0, 0.72, 0.86);
    vec3 roseTint = mix(deepRose, blushRose, vShade);

    vec3 deepGreen = vec3(0.18, 0.72, 0.42);
    vec3 mintGreen = vec3(0.55, 0.96, 0.70);
    vec3 stemTint = mix(deepGreen, mintGreen, vShade);

    vec3 color = mix(roseTint, stemTint, vColorMix);
    gl_FragColor = vec4(color, tex.a * vAlpha);
  }
`

export function createWordStreamMaterial(atlas: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uBloom: { value: 0 },
      uConverge: { value: 0 },
      uDisperse: { value: 0 },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    },
    vertexShader: WORD_PARTICLE_VERTEX_SHADER,
    fragmentShader: WORD_PARTICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
