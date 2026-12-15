import * as THREE from 'three'

export const PETAL_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aBudPos;
  attribute vec3 aCtrlPos;

  uniform float uTime;
  uniform float uBloom;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float b = clamp(uBloom, 0.0, 1.0);
    float inv = 1.0 - b;
    vec3 pos = inv * inv * aBudPos + 2.0 * inv * b * aCtrlPos + b * b * position;

    // Subtle, restrained organic tip wave proportional to bloom progress
    float wave = sin(uTime * 0.9 + pos.y * 3.8 + pos.x * 2.5) * 0.004 * b;
    pos.z += wave * smoothstep(0.35, 1.0, uv.y);

    vec4 world = modelMatrix * vec4(pos, 1.0);
    vWorldPos = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

export const PETAL_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uTime;
  uniform float uBloom;
  uniform float uOpacity;
  uniform float uSeed;
  uniform vec3 uBaseColor;
  uniform vec2 uFocusCell;
  uniform vec2 uFocusCenter;
  uniform float uFocusIntensity;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // Crisp, legible multilingual text rows conforming to the curved tepal UVs
    vec2 tiledUv = vec2(
      vUv.x * 1.55 + uSeed * 0.37,
      vUv.y * 6.2 + uSeed * 0.19
    );
    vec4 tex = texture2D(uAtlas, tiledUv);

    // Surface-conforming focus phrase mapped directly onto the 3D petal UVs (2:1 cell aspect)
    float focusMask = 0.0;
    vec4 focusTex = vec4(0.0);
    if (uFocusIntensity > 0.01) {
      vec2 span = vec2(0.56, 0.11);
      vec2 localUv = (vUv - (uFocusCenter - span * 0.5)) / span;
      if (localUv.x >= 0.0 && localUv.x <= 1.0 && localUv.y >= 0.0 && localUv.y <= 1.0) {
        vec2 focusAtlasUv = uFocusCell + vec2((1.0 - localUv.x) / 16.0, localUv.y / 32.0);
        focusTex = texture2D(uAtlas, focusAtlasUv);
        float edgeFade = smoothstep(0.0, 0.10, localUv.x) * (1.0 - smoothstep(0.90, 1.0, localUv.x))
                       * smoothstep(0.0, 0.14, localUv.y) * (1.0 - smoothstep(0.86, 1.0, localUv.y));
        focusMask = edgeFade * uFocusIntensity;
      }
    }

    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 keyDir = normalize(vec3(0.45, 0.85, 0.55));
    vec3 fillDir = normalize(vec3(-0.6, 0.3, -0.5));

    float ndl = max(dot(n, keyDir), 0.0);
    float fill = max(dot(n, fillDir), 0.0);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5);

    // Natural Stargazer lily palette:
    // Soft blush-white margins -> rose-pink body -> deeper crimson-magenta midrib & throat
    vec3 deepThroat = vec3(0.38, 0.03, 0.16);
    vec3 roseMidrib = mix(vec3(0.76, 0.16, 0.42), uBaseColor, 0.30);
    vec3 softPink = vec3(0.94, 0.62, 0.76);
    vec3 blushMargin = vec3(0.99, 0.90, 0.94);

    float s = abs(vUv.x - 0.5) * 2.0; // 0 at midrib, 1 at margin
    float throat = 1.0 - smoothstep(0.0, 0.24, vUv.y);
    float midribStripe = exp(-pow(s / 0.34, 2.0)) * (1.0 - smoothstep(0.55, 0.95, vUv.y));
    float bodyBand = (1.0 - smoothstep(0.45, 0.92, s)) * (1.0 - smoothstep(0.65, 0.98, vUv.y));

    vec3 petalHue = mix(blushMargin, softPink, bodyBand * 0.78);
    petalHue = mix(petalHue, roseMidrib, clamp(midribStripe * 0.88, 0.0, 1.0));
    petalHue = mix(petalHue, deepThroat, throat * 0.88);

    // Subtle Stargazer crimson speckles in the lower-mid throat region
    vec2 speckleGrid = vec2(vUv.x * 26.0 + uSeed * 7.0, vUv.y * 42.0);
    vec2 cell = floor(speckleGrid);
    vec2 f = fract(speckleGrid) - 0.5;
    float dotDist = length(f);
    float speckleMask = smoothstep(0.08, 0.22, vUv.y) * (1.0 - smoothstep(0.42, 0.64, vUv.y)) * (1.0 - smoothstep(0.28, 0.62, s));
    float speckle = step(0.84, hash21(cell)) * smoothstep(0.24, 0.10, dotDist) * speckleMask;
    petalHue = mix(petalHue, deepThroat * 0.85, speckle * 0.65);

    float lighting = 0.78 + 0.52 * ndl + 0.25 * fill;
    vec3 textColor = petalHue * lighting + blushMargin * rim * 0.38;

    float baseGlyph = smoothstep(0.06, 0.36, tex.a);
    float focusGlyph = smoothstep(0.08, 0.42, focusTex.a);
    float glyphAlpha = mix(baseGlyph * (1.0 - 0.72 * focusMask), max(baseGlyph * 0.18, focusGlyph), focusMask);
    vec3 activeTextColor = mix(textColor, mix(textColor, blushMargin * 1.08, 0.45), focusMask * focusGlyph);
    float alpha = mix(0.24, 0.98, glyphAlpha) * uOpacity;
    vec3 finalColor = mix(mix(petalHue, deepThroat, 0.45) * 0.75, activeTextColor, glyphAlpha);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalColor, alpha);
  }
`

export function createPetalShaderMaterial(
  atlas: THREE.CanvasTexture,
  options: { seed?: number; color?: THREE.Color } = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uBloom: { value: 1 },
      uOpacity: { value: 1 },
      uSeed: { value: options.seed ?? 0 },
      uBaseColor: { value: options.color ?? new THREE.Color('#e65c8a') },
      uFocusCell: { value: new THREE.Vector2(0, 0) },
      uFocusCenter: { value: new THREE.Vector2(0.5, 0.56) },
      uFocusIntensity: { value: 0 },
    },
    vertexShader: PETAL_VERTEX_SHADER,
    fragmentShader: PETAL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}
