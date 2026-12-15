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
  uniform float uFocusBlend;
  uniform float uIsFocusPetal;
  uniform float uFocusCol;
  uniform float uFocusTileX;
  uniform float uFocusTileY;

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
      (1.0 - vUv.x) * 1.55 + uSeed * 0.37,
      vUv.y * 6.2 + uSeed * 0.19
    );
    vec4 tex = texture2D(uAtlas, tiledUv);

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

    vec2 cellId = floor(fract(tiledUv) * vec2(16.0, 32.0));
    vec2 tileId = floor(tiledUv);
    float isTargetCell = (
      uIsFocusPetal > 0.5 &&
      abs(cellId.x - uFocusCol) < 0.25 &&
      cellId.y > 30.5 &&
      abs(tileId.x - uFocusTileX) < 0.25 &&
      abs(tileId.y - uFocusTileY) < 0.25
    ) ? 1.0 : 0.0;
    float hl = uFocusBlend * isTargetCell;
    float bgDim = 1.0 - 0.25 * uFocusBlend;
    float nonTargetTextDim = 1.0 - 0.45 * uFocusBlend;
    vec3 glyphGlow = vec3(1.0, 0.97, 0.99) * 1.45;
    textColor = mix(textColor * nonTargetTextDim, glyphGlow, 0.88 * hl);

    float glyphAlpha = smoothstep(0.06, 0.36, tex.a);
    float alpha = mix(0.24, 0.98, glyphAlpha) * uOpacity;
    vec3 finalColor = mix(mix(petalHue, deepThroat, 0.45) * 0.75 * bgDim, textColor, glyphAlpha);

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
      uFocusBlend: { value: 0 },
      uIsFocusPetal: { value: 0 },
      uFocusCol: { value: 0 },
      uFocusTileX: { value: 0 },
      uFocusTileY: { value: 3 },
    },
    vertexShader: PETAL_VERTEX_SHADER,
    fragmentShader: PETAL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}
