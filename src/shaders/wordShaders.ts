import * as THREE from 'three'

export const WORD_PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aCtrlPos;
  attribute vec3 aFullPos;
  attribute vec4 aTepalMeta; // (metaAngle, scale, petalIndex, isStemOrLeaf)
  attribute vec3 aScatter;
  attribute float aPhase;
  attribute vec2 aAtlasCell;
  attribute float aColorMix;
  attribute float aShade;

  uniform float uTime;
  uniform float uBloom;
  uniform float uConverge;
  uniform float uDisperse;
  uniform float uPixelRatio;
  uniform vec3 uHeadOrigin;
  uniform float uHeadTiltX;

  varying vec2 vAtlasCell;
  varying float vColorMix;
  varying float vShade;
  varying float vAlpha;

  vec3 rotateX(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  }

  vec3 rotateY(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  void main() {
    vAtlasCell = aAtlasCell;
    vColorMix = aColorMix;
    vShade = aShade;

    float localC = clamp((uConverge - aPhase * 0.28) / 0.72, 0.0, 1.0);
    float easeC = localC * localC * (3.0 - 2.0 * localC);
    float easeB = smoothstep(0.0, 1.0, uBloom);

    vec3 targetPos;
    if (aTepalMeta.w > 0.5) {
      targetPos = position;
    } else {
      // Exact quadratic Bezier morph matching PETAL_VERTEX_SHADER + LilyPetals.tsx bit-for-bit
      float inv = 1.0 - easeB;
      vec3 localPt = inv * inv * position + 2.0 * inv * easeB * aCtrlPos + easeB * easeB * aFullPos;
      localPt *= aTepalMeta.y;

      float breathe = sin(uTime * 0.85 + aTepalMeta.z * 1.05) * 0.008 * easeB;
      localPt = rotateX(localPt, breathe);
      localPt = rotateY(localPt, aTepalMeta.x);
      targetPos = rotateX(localPt, uHeadTiltX) + uHeadOrigin;
    }

    // Disperse outward only during the final loop reset (uDisperse > 0)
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

    // Keep phrases crisp and complementary to the tepal surface without fuzzy blob buildup
    float baseAlpha = mix(0.84, 0.26, easeB) * (1.0 - 0.85 * uDisperse);
    vAlpha = baseAlpha * smoothstep(0.0, 0.15, easeC + 0.15);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float sizeVar = 0.80 + 0.35 * aShade;
    gl_PointSize = clamp((16.0 * sizeVar * uPixelRatio) / max(-mvPosition.z, 0.4), 3.5, 16.0);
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
    if (tex.a < 0.14) discard;

    vec3 deepRose = vec3(0.76, 0.14, 0.40);
    vec3 blushRose = vec3(0.99, 0.76, 0.87);
    vec3 roseTint = mix(deepRose, blushRose, vShade);

    vec3 deepGreen = vec3(0.18, 0.68, 0.38);
    vec3 mintGreen = vec3(0.55, 0.94, 0.68);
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
      uHeadOrigin: { value: new THREE.Vector3(0, 0.05, 0) },
      uHeadTiltX: { value: 0.28 },
    },
    vertexShader: WORD_PARTICLE_VERTEX_SHADER,
    fragmentShader: WORD_PARTICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
