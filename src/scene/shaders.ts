import * as THREE from 'three';

/**
 * Animated convective photosphere shader for Taupo.
 * Shifts smoothly from cold collapsing molecular core -> protostar -> main-sequence star.
 */
export const STAR_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewPos;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const STAR_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uIgnition; // 0.0 = cold dark dust core, 1.0 = blazing star

  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewPos;

  // Compact 3D simplex-style value noise
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3D(p);
      p = p * 2.05 + vec3(0.17, 0.31, 0.11);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 n = normalize(vLocalPos);
    float cells = fbm(n * 4.2 + vec3(uTime * 0.18, -uTime * 0.12, uTime * 0.14));
    float fine = fbm(n * 11.0 - vec3(uTime * 0.32));

    vec3 viewDir = normalize(vViewPos);
    float ndotv = max(0.0, dot(normalize(vNormal), viewDir));
    float limb = pow(ndotv, 0.55);

    // Cold core palette (deep crimson/violet infrared dust)
    vec3 coldBase = vec3(0.22, 0.06, 0.14);
    vec3 coldHot = vec3(0.75, 0.24, 0.12);
    vec3 coldCol = mix(coldBase, coldHot, smoothstep(0.32, 0.78, cells));

    // Ignited Taupo stellar palette (amber-gold photosphere to white-hot granulation)
    vec3 starDark = vec3(0.85, 0.34, 0.04);
    vec3 starMid = vec3(1.0, 0.72, 0.24);
    vec3 starCore = vec3(1.0, 0.96, 0.86);
    float heat = clamp(cells * 0.75 + fine * 0.38, 0.0, 1.0);
    vec3 starCol = mix(starDark, starMid, smoothstep(0.25, 0.65, heat));
    starCol = mix(starCol, starCore, smoothstep(0.62, 0.92, heat) * limb);

    vec3 col = mix(coldCol, starCol, uIgnition);
    col *= mix(0.65, 1.45, limb) * (0.4 + 0.85 * uIgnition);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const CORONA_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uIgnition;
  uniform vec3 uColor;

  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = 1.0 - max(0.0, dot(normalize(vNormal), viewDir));
    float rim = pow(fresnel, 2.8);
    float ripple = 0.88 + 0.12 * sin(vLocalPos.x * 5.0 + uTime * 2.1) * cos(vLocalPos.y * 5.0 - uTime * 1.6);
    float alpha = rim * ripple * (0.2 + 0.75 * uIgnition);
    gl_FragColor = vec4(uColor * (0.8 + 0.8 * uIgnition), alpha);
  }
`;

export const DISK_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vPos;

  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const DISK_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uDiskDensity;
  uniform float uIgnition;

  varying vec2 vUv;
  varying vec3 vPos;

  void main() {
    float r = length(vPos.xy);
    float normR = clamp((r - 2.6) / 22.0, 0.0, 1.0);
    float angle = atan(vPos.y, vPos.x);

    // Keplerian differential spiral arms
    float spiral = sin(angle * 3.0 - normR * 18.0 + uTime * (1.2 - normR * 0.7));
    float spiral2 = cos(angle * 5.0 - normR * 26.0 + uTime * 0.9);
    float bands = 0.55 + 0.25 * spiral + 0.2 * spiral2;

    // Planetary cleared orbital gaps appear as disk matures
    float gap1 = smoothstep(0.0, 0.035, abs(normR - 0.21));
    float gap2 = smoothstep(0.0, 0.035, abs(normR - 0.36));
    float gap3 = smoothstep(0.0, 0.04, abs(normR - 0.52));
    float gap4 = smoothstep(0.0, 0.045, abs(normR - 0.72));
    float gaps = mix(1.0, gap1 * gap2 * gap3 * gap4, smoothstep(0.25, 0.85, uIgnition));

    float radialFade = smoothstep(0.0, 0.08, normR) * (1.0 - smoothstep(0.55, 1.0, normR));

    vec3 innerHot = vec3(1.0, 0.68, 0.26);
    vec3 midAmber = vec3(0.58, 0.31, 0.22);
    vec3 outerIce = vec3(0.14, 0.42, 0.56);

    vec3 col = mix(innerHot, midAmber, smoothstep(0.05, 0.42, normR));
    col = mix(col, outerIce, smoothstep(0.42, 0.92, normR));

    float alpha = radialFade * bands * gaps * uDiskDensity * 0.58;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ATMOSPHERE_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;

  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = 1.0 - max(0.0, dot(normalize(vNormal), viewDir));
    float limb = pow(fresnel, 3.2);
    float shimmer = 0.9 + 0.1 * sin(vLocalPos.y * 8.0 + uTime * 2.8);
    gl_FragColor = vec4(uColor * 1.25, limb * shimmer * uIntensity);
  }
`;

export const BEAM_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const BEAM_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPhaseOffset;
  uniform float uDirection; // 1.0 = outward, -1.0 = returning

  varying vec2 vUv;

  void main() {
    float wave1 = 0.5 + 0.5 * sin(vUv.x * 26.0 - uTime * 4.2 * uDirection + uPhaseOffset);
    float wave2 = 0.5 + 0.5 * sin(vUv.x * 52.0 - uTime * 7.8 * uDirection + uPhaseOffset * 1.7);
    float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
    core = pow(clamp(core, 0.0, 1.0), 1.6);

    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    float shimmer = 0.45 + 0.35 * wave1 + 0.2 * wave2;

    float alpha = core * edgeFade * shimmer * uIntensity;
    vec3 col = uColor * (0.9 + 0.6 * wave1);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

/**
 * Generates a high-contrast procedural planetary surface texture on an HTML5 Canvas.
 */
export function createPlanetSurfaceTexture(
  primary: string,
  secondary: string,
  accent: string,
  seed: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.25, primary);
  grad.addColorStop(0.5, secondary);
  grad.addColorStop(0.75, primary);
  grad.addColorStop(1, accent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Atmospheric / tectonic bands
  for (let i = 0; i < 26; i++) {
    const y = ((i * 37 + seed * 53) % 256);
    const h = 4 + ((i * 13 + seed * 7) % 18);
    ctx.fillStyle = i % 2 === 0 ? secondary : accent;
    ctx.globalAlpha = 0.14 + ((i * 19) % 10) * 0.018;
    ctx.fillRect(0, y, 512, h);
  }

  // Swirl / crater / storm features
  for (let i = 0; i < 48; i++) {
    const x = ((i * 97 + seed * 41) % 512);
    const y = 24 + ((i * 61 + seed * 29) % 208);
    const rx = 10 + ((i * 23) % 34);
    const ry = 4 + ((i * 11) % 14);
    ctx.fillStyle = i % 3 === 0 ? secondary : accent;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates radial planetary ring texture.
 */
export function createRingTexture(colorHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(colorHex);
  const r = Math.round(base.r * 255);
  const g = Math.round(base.g * 255);
  const b = Math.round(base.b * 255);

  for (let x = 0; x < 512; x++) {
    const t = x / 512;
    const envelope = Math.sin(t * Math.PI);
    const ringlets = 0.45 + 0.55 * Math.sin(t * 72.0) * Math.cos(t * 31.0);
    const gap = Math.abs(t - 0.58) < 0.035 ? 0.12 : 1.0;
    const alpha = Math.max(0, Math.min(0.85, envelope * ringlets * gap * 0.78));
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    ctx.fillRect(x, 0, 1, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
