import * as THREE from 'three'

export const STEM_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float sway = sin(uTime * 0.8 + pos.y * 1.4) * 0.008 * smoothstep(-1.6, 0.2, pos.y);
    pos.x += sway;

    vec4 world = modelMatrix * vec4(pos, 1.0);
    vWorldPos = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

export const STEM_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uTime;
  uniform float uBloom;
  uniform float uOpacity;
  uniform vec2 uTiling;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec2 tiledUv = vec2(vUv.x * uTiling.x, vUv.y * uTiling.y);
    vec4 tex = texture2D(uAtlas, tiledUv);

    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndl = max(dot(n, normalize(vec3(0.45, 0.85, 0.55))), 0.0);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.3);

    vec3 deepEmerald = vec3(0.14, 0.52, 0.28);
    vec3 mintGreen = vec3(0.58, 0.98, 0.72);
    vec3 base = mix(deepEmerald, mintGreen, smoothstep(0.0, 1.0, vUv.y));

    vec3 lit = base * (0.85 + 0.65 * ndl) * 1.2 + vec3(0.62, 1.0, 0.78) * rim * 0.5;
    float glyphAlpha = smoothstep(0.05, 0.35, tex.a);
    float alpha = mix(0.22, 1.0, glyphAlpha) * uOpacity;
    vec3 finalColor = mix(deepEmerald * 0.72, lit, glyphAlpha);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(finalColor, alpha);
  }
`

export function createStemShaderMaterial(
  atlas: THREE.CanvasTexture,
  tiling = new THREE.Vector2(2.0, 10.0)
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uBloom: { value: 1 },
      uOpacity: { value: 1 },
      uTiling: { value: tiling },
    },
    vertexShader: STEM_VERTEX_SHADER,
    fragmentShader: STEM_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}
