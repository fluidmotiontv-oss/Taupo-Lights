import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraPresetId,
  PLANETS,
  PlanetProfile,
  ViewMode,
  wavelengthToRgb,
} from '../data/cosmos';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  BEAM_FRAGMENT_SHADER,
  BEAM_VERTEX_SHADER,
  CORONA_FRAGMENT_SHADER,
  DISK_FRAGMENT_SHADER,
  DISK_VERTEX_SHADER,
  STAR_FRAGMENT_SHADER,
  STAR_VERTEX_SHADER,
  createPlanetSurfaceTexture,
  createRingTexture,
} from './shaders';

export interface SceneParams {
  birthProgress: number; // 0..1
  selectedPlanetId: string;
  bendStrength: number; // 0.4..2.2
  dispersion: number; // 0.4..2.0
  orbitalSpeed: number; // 0..2.5
  highlightedWavelengthNm: number | null;
  paused: boolean;
  cameraPreset: CameraPresetId;
  viewMode: ViewMode;
  inverseColorPhysics: boolean;
  solarHour: number; // 0..24
  lunarDay: number; // 0..29.53
  earthVantage: 'cosmic' | 'ground';
  isLiveTime?: boolean;
}

export interface TaupoSceneCallbacks {
  onSelectPlanet: (planetId: string) => void;
  onHoverPlanet: (planetId: string | null) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
  onCyclesUpdate?: (solarHour: number, lunarDay: number) => void;
}

interface PlanetRig {
  profile: PlanetProfile;
  group: THREE.Group;
  mesh: THREE.Mesh;
  atmosphere: THREE.Mesh;
  atmosphereMat: THREE.ShaderMaterial;
  moonPivot?: THREE.Group;
  orbitLine: THREE.LineLoop;
  hitProxy: THREE.Mesh;
  angle: number;
}

interface SpectralArcRig {
  wavelengthNm: number;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  curve: THREE.CatmullRomCurve3;
}

const SPECTRAL_BAND_WAVELENGTHS = [408, 455, 495, 535, 585, 628, 682];

// Pre-allocated scratch vectors (Zero GC inside tick)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _planetWorldPos = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TaupoSceneController {
  private container: HTMLElement;
  private callbacks: TaupoSceneCallbacks;
  private params: SceneParams;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Star Maker (Taupo) composite group
  private taupoGroup = new THREE.Group();
  private starMesh!: THREE.Mesh;
  private starMat!: THREE.ShaderMaterial;
  private coronaMesh!: THREE.Mesh;
  private coronaMat!: THREE.ShaderMaterial;
  private starLight!: THREE.PointLight;
  private jetGroup = new THREE.Group();
  private jetMat!: THREE.MeshBasicMaterial;
  private diskMesh!: THREE.Mesh;
  private diskMat!: THREE.ShaderMaterial;
  private prismGroup = new THREE.Group();
  private prismCrystalMat!: THREE.MeshPhysicalMaterial;

  // Terrestrial Mountain Observatory Group
  private mountainGroup = new THREE.Group();

  // Hermetic Geocentric Group (Earth center, Sun/Moon reflections, planet rainbow, stars)
  private hermeticGroup = new THREE.Group();
  private centralEarthMesh!: THREE.Mesh;
  private earthAtmosphere!: THREE.Mesh;
  private sunRig = new THREE.Group();
  private sunReflectionMesh!: THREE.Mesh;
  private sunGlowMesh!: THREE.Mesh;
  private sunPointLight!: THREE.PointLight;
  private moonRig = new THREE.Group();
  private moonReflectionMesh!: THREE.Mesh;
  private sunBeamLine!: THREE.Line;
  private moonBeamLine!: THREE.Line;
  private skyDomeMesh!: THREE.Mesh;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private observerHorizonRing!: THREE.Mesh;
  private eclipticTorus!: THREE.Mesh;
  private lunarOrbitTorus!: THREE.Mesh;
  private rainbowRingsGroup = new THREE.Group();

  // Nebula collapse particle cloud
  private nebulaPoints!: THREE.Points;
  private nebulaBasePositions!: Float32Array;
  private nebulaSwirlSeeds!: Float32Array;
  private nebulaMat!: THREE.PointsMaterial;

  // Background stars
  private bgStars!: THREE.Points;

  // Planets
  private planetRigs = new Map<string, PlanetRig>();
  private hitProxies: THREE.Object3D[] = [];

  // Bending Return-Light & Spectral Arcs
  private beamAnchorGroup = new THREE.Group();
  private incidentBeamMesh: THREE.Mesh | null = null;
  private incidentBeamMat: THREE.ShaderMaterial;
  private spectralArcs: SpectralArcRig[] = [];
  private returnPhotonPoints!: THREE.Points;
  private returnPhotonSeeds!: Float32Array;
  private lastBeamKey = '';

  // Camera choreography
  private cameraTransitionActive = true;
  private lastPreset: CameraPresetId;
  private lastSelectedPlanet: string;
  private lastHoverRaycast = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lastCyclesCallback = 0;

  constructor(
    container: HTMLElement,
    initialParams: SceneParams,
    callbacks: TaupoSceneCallbacks,
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.lastPreset = initialParams.cameraPreset;
    this.lastSelectedPlanet = initialParams.selectedPlanetId;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#05070e');
    this.scene.fog = new THREE.FogExp2('#05070e', 0.0085);

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 240);
    this.camera.position.set(0, 16, 30);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 68;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.target.set(0, 0, 0);

    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.incidentBeamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#fde68a') },
        uIntensity: { value: 0.85 },
        uPhaseOffset: { value: 0 },
        uDirection: { value: 1.0 },
      },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.raycaster.layers.set(1);

    this.setupLighting();
    this.buildBackgroundStars();
    this.buildTaupoStarMaker();
    this.buildMountainObservatory();
    this.buildHermeticGeocentric();
    this.buildNebulaCloud();
    this.buildPlanets();
    this.buildReturnPhotonField();

    this.scene.add(this.beamAnchorGroup);
    this.rebuildLightBendingArcs();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#93c5fd', '#1e1b4b', 0.48);
    this.scene.add(hemi);

    const rimDir = new THREE.DirectionalLight('#cbd5e1', 0.55);
    rimDir.position.set(-18, 14, -22);
    this.scene.add(rimDir);

    this.starLight = new THREE.PointLight('#fbbf24', 80, 95, 1.35);
    this.starLight.position.set(0, 0, 0);
    this.scene.add(this.starLight);
  }

  private buildBackgroundStars(): void {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const r = 48 + Math.random() * 75;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      if (tint < 0.3) {
        colors[i * 3] = 0.72;
        colors[i * 3 + 1] = 0.84;
        colors[i * 3 + 2] = 1.0;
      } else if (tint < 0.7) {
        colors[i * 3] = 0.94;
        colors[i * 3 + 1] = 0.95;
        colors[i * 3 + 2] = 0.98;
      } else {
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.85;
        colors[i * 3 + 2] = 0.68;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    this.bgStars = new THREE.Points(geo, mat);
    this.scene.add(this.bgStars);
  }

  private buildTaupoStarMaker(): void {
    this.scene.add(this.taupoGroup);

    const starGeo = new THREE.SphereGeometry(2.15, 48, 48);
    this.starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIgnition: { value: 1 },
      },
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
    });
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);
    this.taupoGroup.add(this.starMesh);

    const coronaGeo = new THREE.SphereGeometry(2.68, 40, 40);
    this.coronaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIgnition: { value: 1 },
        uColor: { value: new THREE.Color('#f59e0b') },
      },
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: CORONA_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);
    this.taupoGroup.add(this.coronaMesh);

    const jetGeo = new THREE.ConeGeometry(1.15, 11, 24, 1, true);
    this.jetMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const topJet = new THREE.Mesh(jetGeo, this.jetMat);
    topJet.position.y = 6.8;
    topJet.rotation.x = Math.PI;
    const botJet = new THREE.Mesh(jetGeo, this.jetMat);
    botJet.position.y = -6.8;
    this.jetGroup.add(topJet, botJet);
    this.taupoGroup.add(this.jetGroup);

    const diskGeo = new THREE.RingGeometry(2.6, 25.0, 96, 8);
    this.diskMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDiskDensity: { value: 0.5 },
        uIgnition: { value: 0.8 },
      },
      vertexShader: DISK_VERTEX_SHADER,
      fragmentShader: DISK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.diskMesh = new THREE.Mesh(diskGeo, this.diskMat);
    this.diskMesh.rotation.x = -Math.PI / 2;
    this.taupoGroup.add(this.diskMesh);

    const housingGeo = new THREE.TorusGeometry(3.55, 0.045, 14, 72);
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      metalness: 0.92,
      roughness: 0.22,
    });
    const housingRing = new THREE.Mesh(housingGeo, housingMat);
    housingRing.rotation.x = Math.PI / 2;

    const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.prismCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      metalness: 0.1,
      roughness: 0.08,
      ior: 1.78,
      clearcoat: 1.0,
      transmission: this.isSoftwareGl ? 0 : 0.85,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.55 : 1.0,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.45,
    });
    const prismCrystal = new THREE.Mesh(crystalGeo, this.prismCrystalMat);
    prismCrystal.position.set(3.55, 0, 0);
    prismCrystal.scale.set(0.65, 1.35, 0.65);

    const mountRingGeo = new THREE.TorusGeometry(0.42, 0.03, 12, 32);
    const mountRing = new THREE.Mesh(mountRingGeo, housingMat);
    mountRing.position.set(3.55, 0, 0);
    mountRing.rotation.y = Math.PI / 2;

    this.prismGroup.add(housingRing, prismCrystal, mountRing);
    this.beamAnchorGroup.add(this.prismGroup);
  }

  private buildMountainObservatory(): void {
    const shape = new THREE.Shape();
    shape.moveTo(-52, -16);
    shape.lineTo(-52, -4);
    const peaks = [
      [-44, 1.5], [-37, -0.5], [-30, 6.2], [-23, 2.1], [-16, 9.4],
      [-9, 4.5], [0, 12.8], [8, 5.2], [16, 10.2], [23, 3.1],
      [31, 8.5], [38, 2.0], [46, 6.8], [52, -2], [52, -16]
    ];
    peaks.forEach(([x, y]) => shape.lineTo(x, y));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      steps: 1,
      depth: 4.5,
      bevelEnabled: true,
      bevelThickness: 1.0,
      bevelSize: 1.0,
      bevelSegments: 3,
    });
    const mat = new THREE.MeshStandardMaterial({
      color: '#0a0d18',
      roughness: 0.94,
      metalness: 0.08,
    });
    const mountains = new THREE.Mesh(geo, mat);
    mountains.position.set(0, -7.5, -24);
    this.mountainGroup.add(mountains);

    const domeGeo = new THREE.SphereGeometry(1.4, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.3,
      metalness: 0.88,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(0, -3.8, 4.5);
    this.mountainGroup.add(dome);

    const baseGeo = new THREE.CylinderGeometry(1.8, 2.1, 1.8, 32);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.75,
      metalness: 0.35,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, -4.7, 4.5);
    this.mountainGroup.add(base);

    this.mountainGroup.visible = false;
    this.scene.add(this.mountainGroup);
  }

  private createHorizonCompassTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(10, 15, 29, 0.72)';
    ctx.beginPath();
    ctx.arc(256, 256, 240, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 230, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(256, 256, 175, 0, Math.PI * 2);
    ctx.stroke();

    for (let deg = 0; deg < 360; deg += 10) {
      const rad = (deg * Math.PI) / 180;
      const isCardinal = deg % 90 === 0;
      const isMajor = deg % 30 === 0;
      const r1 = isCardinal ? 155 : isMajor ? 185 : 208;
      const r2 = 230;

      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(rad) * r1, 256 + Math.sin(rad) * r1);
      ctx.lineTo(256 + Math.cos(rad) * r2, 256 + Math.sin(rad) * r2);
      ctx.strokeStyle = isCardinal
        ? '#f59e0b'
        : isMajor
        ? 'rgba(56, 189, 248, 0.7)'
        : 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = isCardinal ? 3.5 : isMajor ? 2 : 1;
      ctx.stroke();
    }

    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#38bdf8';
    ctx.fillText('EAST', 256 + 120, 256);

    ctx.fillStyle = '#38bdf8';
    ctx.fillText('WEST', 256 - 120, 256);

    ctx.fillStyle = '#f59e0b';
    ctx.fillText('NORTH', 256, 256 - 120);

    ctx.fillStyle = '#94a3b8';
    ctx.fillText('SOUTH', 256, 256 + 120);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  private buildHermeticGeocentric(): void {
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Central Earth Globe (Atea)
    const ateaProfile = PLANETS[2];
    const earthTex = createPlanetSurfaceTexture(
      ateaProfile.surfacePrimary,
      ateaProfile.surfaceSecondary,
      ateaProfile.surfaceAccent,
      3,
      maxAnisotropy,
    );
    const earthGeo = new THREE.SphereGeometry(2.0, 48, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.45,
      metalness: 0.1,
    });
    this.centralEarthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.hermeticGroup.add(this.centralEarthMesh);

    const earthAtmoGeo = new THREE.SphereGeometry(2.28, 32, 32);
    const earthAtmoMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.earthAtmosphere = new THREE.Mesh(earthAtmoGeo, earthAtmoMat);
    this.hermeticGroup.add(this.earthAtmosphere);

    // 2. Observer platform & Horizon on Earth's surface
    const horizonGeo = new THREE.RingGeometry(0.8, 3.0, 48);
    const horizonTex = this.createHorizonCompassTexture();
    const horizonMat = new THREE.MeshBasicMaterial({
      map: horizonTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.observerHorizonRing = new THREE.Mesh(horizonGeo, horizonMat);
    this.observerHorizonRing.rotation.x = -Math.PI / 2;
    this.observerHorizonRing.position.set(0, 2.01, 0);
    this.hermeticGroup.add(this.observerHorizonRing);

    // Dynamic Sky Dome over observer
    const skyDomeGeo = new THREE.SphereGeometry(18, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.25,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    this.skyDomeMesh = new THREE.Mesh(skyDomeGeo, this.skyDomeMat);
    this.hermeticGroup.add(this.skyDomeMesh);

    // 3. Ecliptic & Lunar Orbit Path Rings
    const eclipticGeo = new THREE.TorusGeometry(11.8, 0.035, 12, 128);
    const eclipticMat = new THREE.MeshBasicMaterial({
      color: '#eab308',
      transparent: true,
      opacity: 0.45,
    });
    this.eclipticTorus = new THREE.Mesh(eclipticGeo, eclipticMat);
    this.eclipticTorus.rotation.x = Math.PI / 2 - 0.409;
    this.hermeticGroup.add(this.eclipticTorus);

    const lunarOrbitGeo = new THREE.TorusGeometry(8.6, 0.03, 12, 128);
    const lunarOrbitMat = new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.45,
    });
    this.lunarOrbitTorus = new THREE.Mesh(lunarOrbitGeo, lunarOrbitMat);
    this.lunarOrbitTorus.rotation.x = Math.PI / 2 - 0.498;
    this.hermeticGroup.add(this.lunarOrbitTorus);

    // 4. Sun Rig (Golden Luminous Orb & Sun Point Light illuminating Earth & Moon)
    const sunGeo = new THREE.SphereGeometry(1.25, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    this.sunReflectionMesh = new THREE.Mesh(sunGeo, sunMat);

    const sunGlowGeo = new THREE.SphereGeometry(1.95, 24, 24);
    const sunGlowMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.sunGlowMesh = new THREE.Mesh(sunGlowGeo, sunGlowMat);

    this.sunPointLight = new THREE.PointLight('#fef08a', 45, 60, 1.2);
    this.sunRig.add(this.sunReflectionMesh, this.sunGlowMesh, this.sunPointLight);
    this.hermeticGroup.add(this.sunRig);

    // 5. Moon Rig (Illuminated by Sun's Light -> displays true 3D phase)
    const moonGeo = new THREE.SphereGeometry(0.85, 32, 32);
    const moonMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.85,
      metalness: 0.05,
    });
    this.moonReflectionMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonRig.add(this.moonReflectionMesh);
    this.hermeticGroup.add(this.moonRig);

    // 6. Reflection Beams connecting Sun & Moon to Earth
    const sunLineMat = new THREE.LineBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const sunLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-11.8, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    this.sunBeamLine = new THREE.Line(sunLineGeo, sunLineMat);
    this.hermeticGroup.add(this.sunBeamLine);

    const moonLineMat = new THREE.LineBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const moonLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(8.6, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    this.moonBeamLine = new THREE.Line(moonLineGeo, moonLineMat);
    this.hermeticGroup.add(this.moonBeamLine);

    // 7. Planet Rainbow Rings (Concentric spectrum spheres)
    const rainbowColors = ['#b45309', '#ef4444', '#0284c7', '#fcd34d', '#0d9488'];
    rainbowColors.forEach((col, idx) => {
      const rInner = 3.8 + idx * 1.35;
      const rOuter = rInner + 0.85;
      const ringGeo = new THREE.RingGeometry(rInner, rOuter, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      this.rainbowRingsGroup.add(ringMesh);

      const beadGeo = new THREE.SphereGeometry(0.24 + idx * 0.05, 16, 16);
      const beadMat = new THREE.MeshBasicMaterial({ color: col });
      const bead = new THREE.Mesh(beadGeo, beadMat);
      const angle = (idx * Math.PI * 2) / 5;
      bead.position.set(Math.cos(angle) * (rInner + 0.42), 0, Math.sin(angle) * (rInner + 0.42));
      this.rainbowRingsGroup.add(bead);
    });
    this.hermeticGroup.add(this.rainbowRingsGroup);

    this.hermeticGroup.visible = false;
    this.scene.add(this.hermeticGroup);
  }

  private buildNebulaCloud(): void {
    const count = 2200;
    this.nebulaBasePositions = new Float32Array(count * 3);
    this.nebulaSwirlSeeds = new Float32Array(count);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cInner = new THREE.Color('#f59e0b');
    const cMid = new THREE.Color('#818cf8');
    const cOuter = new THREE.Color('#0ea5e9');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const arm = i % 3;
      const t = Math.random();
      const radius = 3.2 + Math.pow(t, 0.85) * 24.0;
      const angle = arm * ((Math.PI * 2) / 3) + radius * 0.28 + (Math.random() - 0.5) * 1.4;
      const height = (Math.random() - 0.5) * (6.5 * (1 - t * 0.4));

      const x = Math.cos(angle) * radius;
      const y = height;
      const z = Math.sin(angle) * radius;

      this.nebulaBasePositions[i * 3] = x;
      this.nebulaBasePositions[i * 3 + 1] = y;
      this.nebulaBasePositions[i * 3 + 2] = z;
      this.nebulaSwirlSeeds[i] = Math.random() * Math.PI * 2;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      if (t < 0.35) tmp.copy(cInner).lerp(cMid, t / 0.35);
      else tmp.copy(cMid).lerp(cOuter, (t - 0.35) / 0.65);

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.nebulaMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.nebulaPoints = new THREE.Points(geo, this.nebulaMat);
    this.scene.add(this.nebulaPoints);
  }

  private buildPlanets(): void {
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    PLANETS.forEach((profile, index) => {
      const group = new THREE.Group();

      const tex = createPlanetSurfaceTexture(
        profile.surfacePrimary,
        profile.surfaceSecondary,
        profile.surfaceAccent,
        index + 1,
        maxAnisotropy,
      );
      const geo = new THREE.SphereGeometry(profile.radiusScene, 36, 36);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: profile.id === 'atea' ? 0.48 : 0.72,
        metalness: profile.id === 'kowhai' ? 0.32 : 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);

      const atmoGeo = new THREE.SphereGeometry(profile.radiusScene * 1.18, 32, 32);
      const atmosphereMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(profile.atmosphereColor) },
          uIntensity: { value: 0.75 },
          uTime: { value: 0 },
        },
        vertexShader: STAR_VERTEX_SHADER,
        fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      });
      const atmosphere = new THREE.Mesh(atmoGeo, atmosphereMat);
      group.add(atmosphere);

      if (profile.hasRings && profile.ringColor) {
        const ringGeo = new THREE.RingGeometry(
          profile.radiusScene * 1.38,
          profile.radiusScene * 2.25,
          64,
        );
        const uv = ringGeo.attributes.uv;
        const pos = ringGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const dist = Math.sqrt(vx * vx + vy * vy);
          const u = (dist - profile.radiusScene * 1.38) / (profile.radiusScene * 0.87);
          uv.setXY(i, u, 0.5);
        }
        const ringTex = createRingTexture(profile.ringColor, maxAnisotropy);
        const ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.6,
          metalness: 0.15,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 - 0.32;
        group.add(ringMesh);
      }

      let moonPivot: THREE.Group | undefined;
      if (profile.hasMoon) {
        moonPivot = new THREE.Group();
        const moonGeo = new THREE.SphereGeometry(profile.radiusScene * 0.22, 16, 16);
        const moonMat = new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          roughness: 0.88,
          metalness: 0.05,
        });
        const moon = new THREE.Mesh(moonGeo, moonMat);
        moon.position.set(profile.radiusScene * 2.05, 0.14, 0);
        moonPivot.add(moon);
        group.add(moonPivot);
      }

      const hitGeo = new THREE.SphereGeometry(Math.max(1.2, profile.radiusScene * 1.75), 14, 14);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitProxy = new THREE.Mesh(hitGeo, hitMat);
      hitProxy.layers.set(1);
      hitProxy.userData.planetId = profile.id;
      group.add(hitProxy);
      this.hitProxies.push(hitProxy);

      const segs = 112;
      const orbitPts: THREE.Vector3[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        orbitPts.push(
          new THREE.Vector3(
            Math.cos(a) * profile.orbitRadiusScene,
            0,
            Math.sin(a) * profile.orbitRadiusScene,
          ),
        );
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: profile.id === this.params.selectedPlanetId ? profile.atmosphereColor : '#334155',
        transparent: true,
        opacity: profile.id === this.params.selectedPlanetId ? 0.58 : 0.22,
      });
      const orbitLine = new THREE.LineLoop(orbitGeo, orbitMat);
      this.scene.add(orbitLine);

      this.scene.add(group);
      this.planetRigs.set(profile.id, {
        profile,
        group,
        mesh,
        atmosphere,
        atmosphereMat,
        moonPivot,
        orbitLine,
        hitProxy,
        angle: profile.initialAngle,
      });
    });
  }

  private buildReturnPhotonField(): void {
    const count = 210;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.returnPhotonSeeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.returnPhotonSeeds[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.returnPhotonPoints = new THREE.Points(geo, mat);
    this.beamAnchorGroup.add(this.returnPhotonPoints);
  }

  private rebuildLightBendingArcs(): void {
    const planet =
      PLANETS.find((p) => p.id === this.params.selectedPlanetId) ?? PLANETS[2];
    const key = `${planet.id}_${this.params.bendStrength.toFixed(2)}_${this.params.dispersion.toFixed(2)}_${this.params.inverseColorPhysics}`;
    if (key === this.lastBeamKey) return;
    this.lastBeamKey = key;

    if (this.incidentBeamMesh) {
      this.incidentBeamMesh.geometry.dispose();
      this.beamAnchorGroup.remove(this.incidentBeamMesh);
      this.incidentBeamMesh = null;
    }
    for (const arc of this.spectralArcs) {
      arc.mesh.geometry.dispose();
      arc.material.dispose();
      this.beamAnchorGroup.remove(arc.mesh);
    }
    this.spectralArcs = [];

    const R = planet.orbitRadiusScene;
    const limbOffset = planet.radiusScene * 1.15;
    const bend = this.params.bendStrength * (1.0 + (planet.deflectionArcsec - 1.4) * 0.28);
    const disp = this.params.dispersion;

    const incidentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.2, 0.12, 0.22),
      new THREE.Vector3(R * 0.45, 0.22, limbOffset * (1.1 + 0.3 * bend)),
      new THREE.Vector3(R * 0.88, 0.14, limbOffset * 1.18),
      new THREE.Vector3(R + planet.radiusScene * 0.42, 0.0, limbOffset * 0.88),
      new THREE.Vector3(R + planet.radiusScene * 0.85, -0.05, 0.0),
    ]);
    const incidentGeo = new THREE.TubeGeometry(incidentCurve, 64, 0.085, 8, false);
    this.incidentBeamMesh = new THREE.Mesh(incidentGeo, this.incidentBeamMat);
    this.beamAnchorGroup.add(this.incidentBeamMesh);

    const photonColors = this.returnPhotonPoints.geometry.attributes
      .color as THREE.BufferAttribute;

    SPECTRAL_BAND_WAVELENGTHS.forEach((wl, idx) => {
      const bandFraction = idx / (SPECTRAL_BAND_WAVELENGTHS.length - 1);
      const spreadSign = bandFraction - 0.5;
      const refractDelta = (1.0 - bandFraction) * 0.85 * disp;
      const verticalFan = spreadSign * 1.45 * disp;
      const lateralBulge = limbOffset * (1.25 + 0.65 * bend + refractDelta * 0.55);

      const returnCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(R + planet.radiusScene * 0.85, -0.05, 0.0),
        new THREE.Vector3(R + planet.radiusScene * 0.36, verticalFan * 0.22, -limbOffset * 0.96),
        new THREE.Vector3(R * 0.72, verticalFan * 0.82, -lateralBulge),
        new THREE.Vector3(R * 0.38, verticalFan * 0.65, -lateralBulge * 0.66),
        new THREE.Vector3(3.55, verticalFan * 0.16, -0.18 - spreadSign * 0.22 * disp),
      ]);

      let [r, g, b] = wavelengthToRgb(wl);
      if (this.params.inverseColorPhysics) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      const color = new THREE.Color(r / 255, g / 255, b / 255);

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: color },
          uIntensity: { value: 0.75 },
          uPhaseOffset: { value: idx * 0.9 },
          uDirection: { value: 1.0 },
        },
        vertexShader: BEAM_VERTEX_SHADER,
        fragmentShader: BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const tubeGeo = new THREE.TubeGeometry(returnCurve, 72, 0.068, 8, false);
      const mesh = new THREE.Mesh(tubeGeo, mat);
      this.beamAnchorGroup.add(mesh);

      this.spectralArcs.push({
        wavelengthNm: wl,
        mesh,
        material: mat,
        curve: returnCurve,
      });

      for (let p = 0; p < 30; p++) {
        const pIdx = idx * 30 + p;
        photonColors.setXYZ(pIdx, color.r, color.g, color.b);
      }
    });
    photonColors.needsUpdate = true;

    this.planetRigs.forEach((rig, id) => {
      const lineMat = rig.orbitLine.material as THREE.LineBasicMaterial;
      if (id === planet.id) {
        lineMat.color.set(planet.atmosphereColor);
        lineMat.opacity = 0.62;
      } else {
        lineMat.color.set('#334155');
        lineMat.opacity = 0.2;
      }
    });

    this.prismCrystalMat.emissive.set(planet.atmosphereColor);
  }

  public updateParams(next: Partial<SceneParams>): void {
    const prevPreset = this.params.cameraPreset;
    const prevPlanet = this.params.selectedPlanetId;
    const prevMode = this.params.viewMode;
    const prevVantage = this.params.earthVantage;
    Object.assign(this.params, next);

    if (
      this.params.cameraPreset !== prevPreset ||
      this.params.viewMode !== prevMode ||
      this.params.earthVantage !== prevVantage ||
      (this.params.cameraPreset === 'refraction' &&
        this.params.selectedPlanetId !== prevPlanet)
    ) {
      this.cameraTransitionActive = true;
      this.lastPreset = this.params.cameraPreset;
      this.lastSelectedPlanet = this.params.selectedPlanetId;

      if (this.params.earthVantage === 'ground') {
        this.controls.minDistance = 0.2;
        this.controls.maxDistance = 35;
      } else {
        this.controls.minDistance = 4;
        this.controls.maxDistance = 68;
      }
    }

    const isTerrestrial = this.params.viewMode === 'terrestrial';
    const isHermetic =
      this.params.viewMode === 'hermetic' || this.params.viewMode === 'cycles';
    this.mountainGroup.visible = isTerrestrial;
    this.hermeticGroup.visible = isHermetic;
    this.taupoGroup.visible = !isHermetic;
    this.beamAnchorGroup.visible = !isHermetic;
    this.nebulaPoints.visible = !isHermetic;

    if (isTerrestrial) {
      this.taupoGroup.position.set(0, 10, -22);
      this.beamAnchorGroup.position.set(0, 10, -22);
      this.nebulaPoints.position.set(0, 10, -22);
    } else {
      this.taupoGroup.position.set(0, 0, 0);
      this.beamAnchorGroup.position.set(0, 0, 0);
      this.nebulaPoints.position.set(0, 0, 0);
    }

    this.rebuildLightBendingArcs();
  }

  public resetCameraPreset(preset: CameraPresetId): void {
    this.params.cameraPreset = preset;
    this.cameraTransitionActive = true;
    this.lastPreset = preset;
  }

  private updateSimulation(dt: number): void {
    if (!this.params.paused) {
      this.elapsed += dt;
    }

    const isHermetic =
      this.params.viewMode === 'hermetic' || this.params.viewMode === 'cycles';
    if (isHermetic) {
      if (!this.params.paused && !this.params.isLiveTime) {
        const speed = this.params.orbitalSpeed > 0 ? this.params.orbitalSpeed : 0.85;
        this.params.solarHour = (this.params.solarHour + dt * 0.75 * speed) % 24;
        this.params.lunarDay =
          (this.params.lunarDay + (dt * 0.75 * speed) / 29.530588 * 3.5) % 29.530588;

        const now = performance.now();
        if (now - this.lastCyclesCallback > 80 && this.callbacks.onCyclesUpdate) {
          this.lastCyclesCallback = now;
          this.callbacks.onCyclesUpdate(this.params.solarHour, this.params.lunarDay);
        }
      }

      this.centralEarthMesh.rotation.y += dt * (this.params.paused ? 0 : 0.12);

      const sunAngle = (this.params.solarHour / 24) * Math.PI * 2 - Math.PI / 2;
      const sunR = 11.8;
      const sunX = sunR * Math.cos(sunAngle);
      const sunY = sunR * Math.sin(sunAngle) * Math.cos(0.409);
      const sunZ = sunR * Math.sin(sunAngle) * Math.sin(0.409);
      this.sunRig.position.set(sunX, sunY, sunZ);
      this.sunPointLight.position.set(0, 0, 0);

      const synodicFrac =
        (((this.params.lunarDay % 29.530588) + 29.530588) % 29.530588) / 29.530588;
      const moonAngle = sunAngle - synodicFrac * Math.PI * 2;
      const moonTilt = 0.409 + Math.sin(moonAngle) * 0.0897;
      const moonR = 8.6;
      const moonX = moonR * Math.cos(moonAngle);
      const moonY = moonR * Math.sin(moonAngle) * Math.cos(moonTilt);
      const moonZ = moonR * Math.sin(moonAngle) * Math.sin(moonTilt);
      this.moonRig.position.set(moonX, moonY, moonZ);
      this.moonReflectionMesh.rotation.y = moonAngle + Math.PI / 2;

      const sunPosAttr = this.sunBeamLine.geometry.attributes.position as THREE.BufferAttribute;
      sunPosAttr.setXYZ(0, sunX, sunY, sunZ);
      sunPosAttr.setXYZ(1, 0, 0, 0);
      sunPosAttr.needsUpdate = true;

      const moonPosAttr = this.moonBeamLine.geometry.attributes.position as THREE.BufferAttribute;
      moonPosAttr.setXYZ(0, moonX, moonY, moonZ);
      moonPosAttr.setXYZ(1, 0, 0, 0);
      moonPosAttr.needsUpdate = true;

      const solarElevation = sunY / sunR;
      if (solarElevation > 0.12) {
        this.skyDomeMat.color.set('#0284c7');
        this.skyDomeMat.opacity = 0.32;
        this.scene.fog?.color.set('#071328');
      } else if (solarElevation >= -0.12) {
        const t = (solarElevation + 0.12) / 0.24;
        const twilightColor = new THREE.Color('#f97316').lerp(new THREE.Color('#0284c7'), t);
        this.skyDomeMat.color.copy(twilightColor);
        this.skyDomeMat.opacity = 0.44;
        this.scene.fog?.color.set('#1a0f1c');
      } else {
        this.skyDomeMat.color.set('#030712');
        this.skyDomeMat.opacity = 0.12;
        this.scene.fog?.color.set('#05070e');
      }

      this.rainbowRingsGroup.rotation.y = this.elapsed * 0.1;
    }

    const p = Math.max(0, Math.min(1, this.params.birthProgress));
    const ignition = THREE.MathUtils.smoothstep(p, 0.14, 0.5);
    const planetScaleFactor = THREE.MathUtils.smoothstep(p, 0.42, 0.78);
    const spectraOpacity = THREE.MathUtils.smoothstep(p, 0.68, 0.92);
    const diskDensity =
      THREE.MathUtils.smoothstep(p, 0.18, 0.48) *
      (1.0 - 0.58 * THREE.MathUtils.smoothstep(p, 0.68, 0.98));
    const jetStrength =
      THREE.MathUtils.smoothstep(p, 0.2, 0.36) *
      (1.0 - THREE.MathUtils.smoothstep(p, 0.48, 0.66));

    const starScale = 0.42 + 0.58 * THREE.MathUtils.smoothstep(p, 0.05, 0.48);
    this.starMesh.scale.setScalar(starScale);
    this.coronaMesh.scale.setScalar(starScale * (0.95 + 0.1 * Math.sin(this.elapsed * 1.4)));
    this.starMat.uniforms.uTime.value = this.elapsed;
    this.starMat.uniforms.uIgnition.value = ignition;
    this.coronaMat.uniforms.uTime.value = this.elapsed;
    this.coronaMat.uniforms.uIgnition.value = ignition;
    this.starLight.intensity = 8 + ignition * 86;

    this.jetMat.opacity = jetStrength * 0.42;
    this.jetGroup.rotation.y = this.elapsed * 0.6;

    this.diskMat.uniforms.uTime.value = this.elapsed;
    this.diskMat.uniforms.uDiskDensity.value = diskDensity;
    this.diskMat.uniforms.uIgnition.value = ignition;

    const posAttr = this.nebulaPoints.geometry.attributes.position as THREE.BufferAttribute;
    const collapse = THREE.MathUtils.smoothstep(p, 0.0, 0.58);
    const swirlRot = this.elapsed * (0.08 + 0.18 * (1 - collapse));
    const cosR = Math.cos(swirlRot);
    const sinR = Math.sin(swirlRot);

    for (let i = 0; i < posAttr.count; i++) {
      const bx = this.nebulaBasePositions[i * 3];
      const by = this.nebulaBasePositions[i * 3 + 1];
      const bz = this.nebulaBasePositions[i * 3 + 2];

      const contract = 1.0 - collapse * 0.72;
      const flattenY = 1.0 - collapse * 0.82;
      const sx = bx * contract;
      const sz = bz * contract;

      const rx = sx * cosR - sz * sinR;
      const rz = sx * sinR + sz * cosR;
      const ry = by * flattenY + Math.sin(this.elapsed * 0.7 + this.nebulaSwirlSeeds[i]) * 0.08;

      posAttr.setXYZ(i, rx, ry, rz);
    }
    posAttr.needsUpdate = true;
    this.nebulaMat.opacity = 0.76 * (1.0 - THREE.MathUtils.smoothstep(p, 0.45, 0.9) * 0.82);

    const speedMult = this.params.paused ? 0 : this.params.orbitalSpeed;
    const isTerrestrial = this.params.viewMode === 'terrestrial';
    const centerOffsetZ = isTerrestrial ? -22 : 0;
    const centerOffsetY = isTerrestrial ? 10 : 0;

    this.planetRigs.forEach((rig) => {
      rig.angle += dt * rig.profile.orbitSpeed * speedMult * 0.42;
      const r = rig.profile.orbitRadiusScene;
      const px = Math.cos(rig.angle) * r;
      const pz = Math.sin(rig.angle) * r + centerOffsetZ;
      const py = centerOffsetY;
      rig.group.position.set(px, py, pz);

      const s = Math.max(0.001, planetScaleFactor);
      rig.group.scale.setScalar(s);
      rig.group.visible = !isHermetic && planetScaleFactor > 0.02;
      rig.orbitLine.visible = !isHermetic && planetScaleFactor > 0.15 && !isTerrestrial;

      rig.mesh.rotation.y += dt * (this.params.paused ? 0 : 0.35);
      if (rig.moonPivot && !this.params.paused) {
        rig.moonPivot.rotation.y += dt * 1.15;
      }

      rig.atmosphereMat.uniforms.uTime.value = this.elapsed;
      rig.atmosphereMat.uniforms.uIntensity.value =
        (rig.profile.id === this.params.selectedPlanetId ? 1.15 : 0.65) *
        (0.4 + 0.6 * spectraOpacity);
    });

    const selectedRig =
      this.planetRigs.get(this.params.selectedPlanetId) ??
      this.planetRigs.values().next().value;

    if (selectedRig && !isHermetic) {
      this.beamAnchorGroup.rotation.y = -selectedRig.angle;
      this.beamAnchorGroup.visible = spectraOpacity > 0.03;

      this.incidentBeamMat.uniforms.uTime.value = this.elapsed;
      this.incidentBeamMat.uniforms.uIntensity.value = spectraOpacity * 0.88;

      const hlWl = this.params.highlightedWavelengthNm;

      this.spectralArcs.forEach((arc) => {
        let spectralEnergy = 0.22;
        for (const line of selectedRig.profile.spectralLines) {
          const dist = Math.abs(line.wavelengthNm - arc.wavelengthNm);
          if (dist < 42) {
            const weight = (1 - dist / 42) * line.intensity;
            spectralEnergy += weight * 0.65;
          }
        }

        if (hlWl !== null) {
          const hlDist = Math.abs(hlWl - arc.wavelengthNm);
          if (hlDist < 40) {
            spectralEnergy *= 1.65;
          } else {
            spectralEnergy *= 0.32;
          }
        }

        arc.material.uniforms.uTime.value = this.elapsed;
        arc.material.uniforms.uIntensity.value =
          spectraOpacity * Math.min(1.35, spectralEnergy);
      });

      const photonPos = this.returnPhotonPoints.geometry.attributes
        .position as THREE.BufferAttribute;
      for (let i = 0; i < this.spectralArcs.length; i++) {
        const arc = this.spectralArcs[i];
        for (let j = 0; j < 30; j++) {
          const idx = i * 30 + j;
          const t = (this.returnPhotonSeeds[idx] + this.elapsed * 0.36) % 1.0;
          arc.curve.getPointAt(t, _planetWorldPos);
          photonPos.setXYZ(idx, _planetWorldPos.x, _planetWorldPos.y, _planetWorldPos.z);
        }
      }
      photonPos.needsUpdate = true;
      (this.returnPhotonPoints.material as THREE.PointsMaterial).opacity =
        spectraOpacity * 0.94;
    }

    if (this.cameraTransitionActive && selectedRig) {
      const preset = this.params.cameraPreset;
      if (isHermetic) {
        if (this.params.earthVantage === 'ground') {
          _camTargetPos.set(0, 2.12, 0.35);
          const sunAngle = (this.params.solarHour / 24) * Math.PI * 2 - Math.PI / 2;
          const sunX = 11.8 * Math.cos(sunAngle);
          const sunY = 11.8 * Math.sin(sunAngle) * Math.cos(0.409);
          const sunZ = 11.8 * Math.sin(sunAngle) * Math.sin(0.409);
          _camTargetLook.set(sunX * 0.35, Math.max(3.6, sunY * 0.5 + 2.8), sunZ * 0.35);
        } else {
          _camTargetPos.set(0, 9.5, 23.5);
          _camTargetLook.set(0, 0, 0);
        }
      } else if (isTerrestrial) {
        _camTargetPos.set(0, -3.2, 5.8);
        _camTargetLook.set(0, 10, -22);
      } else if (preset === 'overview') {
        _camTargetPos.set(0, 17.5, 31.5);
        _camTargetLook.set(0, 0, 0);
      } else if (preset === 'core') {
        _camTargetPos.set(0, 4.2, 10.5);
        _camTargetLook.set(0, 0, 0);
      } else {
        const a = selectedRig.angle;
        const r = selectedRig.profile.orbitRadiusScene;
        const midX = Math.cos(a) * (r * 0.56);
        const midZ = Math.sin(a) * (r * 0.56);
        const perpX = -Math.sin(a);
        const perpZ = Math.cos(a);
        const dist = Math.max(12, r * 0.95);
        _camTargetPos.set(midX + perpX * dist, 5.2 + r * 0.16, midZ + perpZ * dist);
        _camTargetLook.set(midX * 0.92, 0, midZ * 0.92);
      }

      const lambda = 4.2;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        _camTargetPos.x,
        lambda,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        _camTargetPos.y,
        lambda,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        _camTargetPos.z,
        lambda,
        dt,
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        _camTargetLook.x,
        lambda,
        dt,
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        _camTargetLook.y,
        lambda,
        dt,
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        _camTargetLook.z,
        lambda,
        dt,
      );

      if (
        preset !== 'refraction' &&
        !isTerrestrial &&
        !isHermetic &&
        this.camera.position.distanceTo(_camTargetPos) < 0.08
      ) {
        this.cameraTransitionActive = false;
      }
    }

    this.controls.update();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.updateSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_rayMouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length > 0) {
      const planetId = hits[0].object.userData.planetId as string | undefined;
      if (planetId) {
        this.callbacks.onSelectPlanet(planetId);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 60) return;
    this.lastHoverRaycast = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_rayMouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length > 0) {
      const planetId = hits[0].object.userData.planetId as string | undefined;
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHoverPlanet(planetId ?? null);
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverPlanet(null);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextRestored();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineLoop) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
