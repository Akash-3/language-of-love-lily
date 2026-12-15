import * as THREE from 'three'

export const WORD_PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aCtrlPos;
  attribute vec3 aFullPos;
  attribute vec4 aTepalMeta; // tepal: (angle, scale, idx, 0) | stem/leaf: (0,0,0,1) | centre: (phase, tipWeight, isPistil, 2)
  attribute vec3 aScatter;
  attribute float aPhase;
  attribute vec2 aAtlasCell;
  attribute float aColorMix; // 0=tepal, 1=stem/leaf, 2=filament/ovary/style, 3=anther, 4=stigma
  attribute float aShade;
  attribute float aPriorityId; // 0=Tulu, 1=Odia, 2=English, -1=other

  uniform float uTime;
  uniform float uBloom;
  uniform float uConverge;
  uniform float uDisperse;
  uniform float uPixelRatio;
  uniform vec3 uHeadOrigin;
  uniform float uHeadTiltX;
  uniform float uFocusIndex; // -1=none, 0=Tulu, 1=Odia, 2=English

  varying vec2 vAtlasCell;
  varying float vColorMix;
  varying float vShade;
  varying float vAlpha;
  varying float vFocused;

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
    float inv = 1.0 - easeB;

    vec3 targetPos;
    float mode = aTepalMeta.w;

    if (mode < 0.5) {
      // 6 Stargazer tepals: exact quadratic Bezier morph matching PETAL_VERTEX_SHADER + LilyPetals.tsx
      vec3 localPt = inv * inv * position + 2.0 * inv * easeB * aCtrlPos + easeB * easeB * aFullPos;
      localPt *= aTepalMeta.y;

      float breathe = sin(uTime * 0.85 + aTepalMeta.z * 1.05) * 0.008 * easeB;
      localPt = rotateX(localPt, breathe);
      localPt = rotateY(localPt, aTepalMeta.x);
      targetPos = rotateX(localPt, uHeadTiltX) + uHeadOrigin;
    } else if (mode < 1.5) {
      // Stem & 5 lance leaves
      targetPos = position;
    } else {
      // Reproductive centre (6 filaments, 6 anthers, ovary, style, 3-lobed stigma):
      // Synchronized bud-to-bloom Bezier morph + gentle biological sway anchored at the receptacle
      vec3 localPt = inv * inv * position + 2.0 * inv * easeB * aCtrlPos + easeB * easeB * aFullPos;

      float swaySpeed = aTepalMeta.z > 0.5 ? 0.72 : 0.95;
      float swayAmp = (aTepalMeta.z > 0.5 ? 0.008 : 0.015) * aTepalMeta.y * easeB;
      float phaseAng = aTepalMeta.x;
      localPt.x += sin(uTime * swaySpeed + phaseAng) * swayAmp;
      localPt.z += cos(uTime * swaySpeed * 0.85 + phaseAng) * swayAmp * 0.7;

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

    // Keep all 22,186 particles at natural fine-grained scale (no flat billboard stickers);
    // soften particles slightly during active focus so the curved petal surface phrase reads clearly.
    float hasFocus = uFocusIndex > -0.5 ? 1.0 : 0.0;
    float isFocused = (hasFocus > 0.5 && aPriorityId > -0.5 && abs(aPriorityId - uFocusIndex) < 0.25) ? 1.0 : 0.0;
    vFocused = isFocused;

    float centreReveal = mix(0.25, 0.85, smoothstep(0.08, 0.55, easeB)) * mix(1.0, 0.55, hasFocus);
    float tepalAlpha = mix(0.84, 0.26, easeB) * mix(1.0, 0.45, hasFocus);
    float focusedOrTepal = mix(tepalAlpha, 0.94, isFocused);
    float baseAlpha = (mode > 1.5 ? centreReveal : focusedOrTepal) * (1.0 - 0.85 * uDisperse);
    vAlpha = baseAlpha * smoothstep(0.0, 0.15, easeC + 0.15);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float baseSize = mode > 1.5 ? (aColorMix > 2.5 ? 15.0 : 12.0) : mix(15.0, 6.6, isFocused);
    float sizeVar = mix(0.82 + 0.32 * aShade, 1.0, isFocused);
    gl_PointSize = clamp((baseSize * sizeVar * uPixelRatio) / max(-mvPosition.z, 0.20), 2.2, mix(24.0, 11.0, isFocused));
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
  varying float vFocused;

  void main() {
    // Render 256x128 (2:1) phrase cells at true 2:1 aspect ratio without horizontal squishing
    float localY = 0.5 + (gl_PointCoord.y - 0.5) * 2.0;
    float texAlpha = 0.0;
    if (localY >= 0.0 && localY <= 1.0) {
      vec2 cellUv = vAtlasCell + vec2(
        gl_PointCoord.x / 16.0,
        (1.0 - localY) / 32.0
      );
      texAlpha = texture2D(uAtlas, cellUv).a;
    }

    // For focused glyph-stroke particles, blend micro-text with a soft circular particle core
    // so individual strokes trace readable letters directly on the curved 3D petal surface.
    float radialDot = smoothstep(0.46, 0.14, length(gl_PointCoord - vec2(0.5)));
    float alphaShape = mix(texAlpha, radialDot, vFocused);
    if (alphaShape < 0.14) discard;

    vec3 color;
    if (vColorMix < 0.5) {
      // Stargazer rose/blush tepals (crisp luminous ivory-white for focused glyph particles)
      vec3 baseRose = mix(vec3(0.76, 0.14, 0.40), vec3(0.99, 0.76, 0.87), vShade);
      color = mix(baseRose, vec3(1.0, 0.97, 0.99), vFocused);
    } else if (vColorMix < 1.5) {
      // Emerald stem & lance leaves
      color = mix(vec3(0.18, 0.68, 0.38), vec3(0.55, 0.94, 0.68), vShade);
    } else if (vColorMix < 2.5) {
      // Filaments, ovary & style: pale green to yellow-green
      color = mix(vec3(0.48, 0.78, 0.38), vec3(0.85, 0.96, 0.62), vShade);
    } else if (vColorMix < 3.5) {
      // Anthers: warm orange, rust & copper-brown pollen
      color = mix(vec3(0.68, 0.22, 0.08), vec3(0.94, 0.48, 0.18), vShade);
    } else {
      // 3-lobed Stigma: luminous pale yellow-green
      color = mix(vec3(0.66, 0.90, 0.48), vec3(0.92, 1.0, 0.74), vShade);
    }

    gl_FragColor = vec4(color, alphaShape * vAlpha);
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
      uHeadTiltX: { value: 0.26 },
      uFocusIndex: { value: -1 },
    },
    vertexShader: WORD_PARTICLE_VERTEX_SHADER,
    fragmentShader: WORD_PARTICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
