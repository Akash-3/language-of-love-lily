import * as THREE from 'three'

export const PETAL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Subtle organic breathing & tip wave proportional to bloom progress
    float wave = sin(uTime * 1.1 + pos.y * 4.5 + pos.x * 3.0) * 0.008 * uBloom;
    pos.z += wave * smoothstep(0.25, 1.0, uv.y);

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

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    // Dense, legible multilingual text rows conforming to the curved tepal UVs
    vec2 tiledUv = vec2(
      vUv.x * 1.6 + uSeed * 0.37,
      vUv.y * 6.5 + uSeed * 0.19
    );
    vec4 tex = texture2D(uAtlas, tiledUv);

    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 keyDir = normalize(vec3(0.45, 0.85, 0.55));
    vec3 fillDir = normalize(vec3(-0.6, 0.3, -0.5));

    float ndl = max(dot(n, keyDir), 0.0);
    float fill = max(dot(n, fillDir), 0.0);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.4);

    // Stargazer lily palette: deep crimson-magenta throat + vivid magenta midrib stripe -> luminous blush-pink/white margins & tips
    vec3 deepThroat = vec3(0.42, 0.02, 0.18);
    vec3 vividMagenta = mix(vec3(0.88, 0.12, 0.48), uBaseColor, 0.25);
    vec3 blushMargin = vec3(1.0, 0.88, 0.93);

    float throat = 1.0 - smoothstep(0.0, 0.25, vUv.y);
    float midribStripe = exp(-pow((vUv.x - 0.5) / 0.16, 2.0)) * (1.0 - smoothstep(0.55, 0.96, vUv.y));

    vec3 petalHue = mix(blushMargin, vividMagenta, clamp(midribStripe * 0.92, 0.0, 1.0));
    petalHue = mix(petalHue, deepThroat, throat * 0.9);

    float lighting = 0.85 + 0.55 * ndl + 0.30 * fill;
    vec3 textColor = petalHue * lighting * 1.22 + blushMargin * rim * 0.52;

    // Subtle crimson-magenta translucent body behind bright glowing multilingual text
    float glyphAlpha = smoothstep(0.05, 0.35, tex.a);
    float alpha = mix(0.22, 1.0, glyphAlpha) * uOpacity;
    vec3 finalColor = mix(mix(petalHue, deepThroat, 0.55) * 0.85, textColor, glyphAlpha);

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
    },
    vertexShader: PETAL_VERTEX_SHADER,
    fragmentShader: PETAL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}
