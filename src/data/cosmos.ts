export type CosmicStageId = 'nebula' | 'ignition' | 'accretion' | 'spectra';

export type CameraPresetId = 'overview' | 'core' | 'refraction';

export type ViewMode = 'orbital' | 'terrestrial' | 'hermetic' | 'cycles';

export interface CosmicStage {
  id: CosmicStageId;
  index: string;
  label: string;
  shortLabel: string;
  progressRange: [number, number];
  defaultProgress: number;
  epochLabel: string;
  summary: string;
  mechanism: string;
}

export interface SpectralLine {
  wavelengthNm: number;
  elementSymbol: string;
  elementName: string;
  transitionLabel: string;
  kind: 'absorption' | 'emission';
  intensity: number; // 0.1 to 1.0
  widthNm: number;
  energyEv: number;
}

export interface ElementalComposition {
  symbol: string;
  name: string;
  percentage: number;
  primaryWavelengthNm: number;
  role: string;
}

export interface PlanetProfile {
  id: string;
  name: string;
  classification: string;
  subtitle: string;
  orbitRadiusScene: number;
  orbitAu: number;
  orbitSpeed: number;
  initialAngle: number;
  radiusScene: number;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceAccent: string;
  atmosphereColor: string;
  hasRings: boolean;
  ringColor?: string;
  hasMoon: boolean;
  temperatureK: number;
  massEarths: number;
  refractiveIndex: number; // e.g., 1.000293 to 1.00084
  deflectionArcsec: number;
  returnPhotonEfficiency: number;
  spectrumNotes: string;
  composition: ElementalComposition[];
  spectralLines: SpectralLine[];
}

export const COSMIC_STAGES: CosmicStage[] = [
  {
    id: 'nebula',
    index: '01.',
    label: 'Molecular Cloud Collapse',
    shortLabel: 'Nebula',
    progressRange: [0.0, 0.28],
    defaultProgress: 0.14,
    epochLabel: 'T + 0.04 Myr',
    summary:
      'Cold interstellar hydrogen and silicate dust spiral inward toward Taupo under gravitational instability.',
    mechanism:
      'As filaments compress, gravitational potential energy converts into thermal radiation, warming the dense protostellar core from 18 K to 1,400 K.',
  },
  {
    id: 'ignition',
    index: '02.',
    label: 'Protostellar Ignition',
    shortLabel: 'Ignition',
    progressRange: [0.28, 0.56],
    defaultProgress: 0.44,
    epochLabel: 'T + 0.38 Myr',
    summary:
      'Core pressure triggers hydrogen fusion while bipolar magnetohydrodynamic jets clear the surrounding envelope.',
    mechanism:
      'Angular momentum flattens infalling gas into a luminous accretion disk; Taupo ignites at 15 million Kelvin in its core and radiates across the visible spectrum.',
  },
  {
    id: 'accretion',
    index: '03.',
    label: 'Planetary Accretion',
    shortLabel: 'Accretion',
    progressRange: [0.56, 0.8],
    defaultProgress: 0.68,
    epochLabel: 'T + 4.20 Myr',
    summary:
      'Dust grains condense along thermal frost lines, sculpting five distinct worlds from inner iron-silicates to outer ices.',
    mechanism:
      'Refractory metals settle close to Taupo while lighter hydrogen, helium, and methane volatiles accumulate in outer orbits.',
  },
  {
    id: 'spectra',
    index: '04.',
    label: 'Return-Light Spectroscopy',
    shortLabel: 'Spectra',
    progressRange: [0.8, 1.0],
    defaultProgress: 0.94,
    epochLabel: 'T + 42.0 Myr',
    summary:
      'Starlight skims each planetary atmosphere, curves smoothly around the limb, and returns toward Taupo split into shimmering elemental bands.',
    mechanism:
      'Gravitational and atmospheric refraction bend returning photons back toward the source collector, imprinting sharp absorption and emission lines unique to every world.',
  },
];

export const PLANETS: PlanetProfile[] = [
  {
    id: 'kowhai',
    name: 'Kōwhai',
    classification: 'Silicate-Iron Inner World',
    subtitle: 'Molten refractory crust · 0.42 AU',
    orbitRadiusScene: 7.4,
    orbitAu: 0.42,
    orbitSpeed: 0.46,
    initialAngle: 0.6,
    radiusScene: 0.62,
    surfacePrimary: '#b45309',
    surfaceSecondary: '#f59e0b',
    surfaceAccent: '#451a03',
    atmosphereColor: '#fbbf24',
    hasRings: false,
    hasMoon: false,
    temperatureK: 1420,
    massEarths: 0.86,
    refractiveIndex: 1.00054,
    deflectionArcsec: 1.42,
    returnPhotonEfficiency: 0.79,
    spectrumNotes:
      'Vaporized silicate rock and iron oxides carve crisp blue-green Fraunhofer lines while glowing sodium doublets shimmer in the returning amber beam.',
    composition: [
      { symbol: 'Fe', name: 'Iron Vapor', percentage: 34.8, primaryWavelengthNm: 438.4, role: 'Core & refractory mantle vapor' },
      { symbol: 'Si', name: 'Silicon Dioxide', percentage: 31.2, primaryWavelengthNm: 634.7, role: 'Superheated silicate crust' },
      { symbol: 'Mg', name: 'Magnesium', percentage: 21.5, primaryWavelengthNm: 517.3, role: 'Magnesium b-triplet haze' },
      { symbol: 'Na', name: 'Sodium', percentage: 12.5, primaryWavelengthNm: 589.0, role: 'Resonant sodium exosphere' },
    ],
    spectralLines: [
      { wavelengthNm: 438.4, elementSymbol: 'Fe I', elementName: 'Iron', transitionLabel: 'Fe I Fraunhofer e', kind: 'absorption', intensity: 0.88, widthNm: 2.2, energyEv: 2.83 },
      { wavelengthNm: 517.3, elementSymbol: 'Mg b', elementName: 'Magnesium', transitionLabel: 'Mg I b₂ Triplet', kind: 'absorption', intensity: 0.82, widthNm: 2.6, energyEv: 2.4 },
      { wavelengthNm: 527.0, elementSymbol: 'Fe I', elementName: 'Iron', transitionLabel: 'Fe I E₂ Line', kind: 'absorption', intensity: 0.65, widthNm: 1.8, energyEv: 2.35 },
      { wavelengthNm: 589.0, elementSymbol: 'Na D₂', elementName: 'Sodium', transitionLabel: 'Na I D₂ Resonance', kind: 'emission', intensity: 0.96, widthNm: 2.0, energyEv: 2.11 },
      { wavelengthNm: 589.6, elementSymbol: 'Na D₁', elementName: 'Sodium', transitionLabel: 'Na I D₁ Doublet', kind: 'emission', intensity: 0.9, widthNm: 1.8, energyEv: 2.1 },
      { wavelengthNm: 634.7, elementSymbol: 'Si II', elementName: 'Silicon', transitionLabel: 'Si II Vapor Band', kind: 'absorption', intensity: 0.74, widthNm: 3.1, energyEv: 1.95 },
    ],
  },
  {
    id: 'whero',
    name: 'Whero',
    classification: 'Volcanic Sulfur-Alkali World',
    subtitle: 'Tidal magma plumes · 0.78 AU',
    orbitRadiusScene: 10.6,
    orbitAu: 0.78,
    orbitSpeed: 0.34,
    initialAngle: 2.35,
    radiusScene: 0.76,
    surfacePrimary: '#991b1b',
    surfaceSecondary: '#ef4444',
    surfaceAccent: '#fb923c',
    atmosphereColor: '#f97316',
    hasRings: false,
    hasMoon: true,
    temperatureK: 910,
    massEarths: 1.34,
    refractiveIndex: 1.00068,
    deflectionArcsec: 1.76,
    returnPhotonEfficiency: 0.84,
    spectrumNotes:
      'Dense volcanic sulfur plumes and ionized calcium arcs bend crimson and orange wavelengths tightly back toward Taupo.',
    composition: [
      { symbol: 'S', name: 'Sulfur Dioxide', percentage: 41.6, primaryWavelengthNm: 545.4, role: 'Volcanic aerosol canopy' },
      { symbol: 'Na', name: 'Sodium', percentage: 26.4, primaryWavelengthNm: 589.0, role: 'High-altitude alkali torus' },
      { symbol: 'Ca', name: 'Calcium', percentage: 18.2, primaryWavelengthNm: 393.4, role: 'Ionized plume ejecta' },
      { symbol: 'K', name: 'Potassium', percentage: 13.8, primaryWavelengthNm: 404.4, role: 'Violet alkali resonance' },
    ],
    spectralLines: [
      { wavelengthNm: 393.4, elementSymbol: 'Ca II', elementName: 'Calcium', transitionLabel: 'Ca II K-Line', kind: 'absorption', intensity: 0.92, widthNm: 2.8, energyEv: 3.15 },
      { wavelengthNm: 396.8, elementSymbol: 'Ca II', elementName: 'Calcium', transitionLabel: 'Ca II H-Line', kind: 'absorption', intensity: 0.84, widthNm: 2.5, energyEv: 3.12 },
      { wavelengthNm: 404.4, elementSymbol: 'K I', elementName: 'Potassium', transitionLabel: 'K I Violet Line', kind: 'absorption', intensity: 0.68, widthNm: 2.1, energyEv: 3.07 },
      { wavelengthNm: 545.4, elementSymbol: 'S II', elementName: 'Sulfur', transitionLabel: 'S II Volcanic Plume', kind: 'emission', intensity: 0.87, widthNm: 3.4, energyEv: 2.27 },
      { wavelengthNm: 589.0, elementSymbol: 'Na D', elementName: 'Sodium', transitionLabel: 'Na I D-Doublet', kind: 'emission', intensity: 0.94, widthNm: 2.2, energyEv: 2.11 },
      { wavelengthNm: 671.6, elementSymbol: 'S II', elementName: 'Sulfur', transitionLabel: 'S II Red Forbidden', kind: 'emission', intensity: 0.79, widthNm: 2.4, energyEv: 1.85 },
    ],
  },
  {
    id: 'atea',
    name: 'Atea',
    classification: 'Temperate Oxygen-Ocean World',
    subtitle: 'Nitrogen-oxygen sky · 1.18 AU',
    orbitRadiusScene: 14.2,
    orbitAu: 1.18,
    orbitSpeed: 0.25,
    initialAngle: 4.15,
    radiusScene: 0.86,
    surfacePrimary: '#0369a1',
    surfaceSecondary: '#0ea5e9',
    surfaceAccent: '#e2e8f0',
    atmosphereColor: '#38bdf8',
    hasRings: false,
    hasMoon: true,
    temperatureK: 288,
    massEarths: 1.08,
    refractiveIndex: 1.000293,
    deflectionArcsec: 1.98,
    returnPhotonEfficiency: 0.93,
    spectrumNotes:
      'Rayleigh scattering lifts violet and azure light around Atea’s limb while molecular oxygen and water vapor carve pristine biosignature bands.',
    composition: [
      { symbol: 'N₂', name: 'Nitrogen', percentage: 74.2, primaryWavelengthNm: 391.4, role: 'Atmospheric pressure buffer' },
      { symbol: 'O₂', name: 'Molecular Oxygen', percentage: 21.4, primaryWavelengthNm: 687.0, role: 'Fraunhofer B-band biosignature' },
      { symbol: 'H₂O', name: 'Water Vapor', percentage: 3.2, primaryWavelengthNm: 656.3, role: 'Hydrologic cloud cycle' },
      { symbol: 'O₃', name: 'Ozone', percentage: 1.2, primaryWavelengthNm: 575.0, role: 'Chappuis stratospheric shield' },
    ],
    spectralLines: [
      { wavelengthNm: 391.4, elementSymbol: 'N₂⁺', elementName: 'Nitrogen', transitionLabel: 'N₂⁺ First Negative', kind: 'emission', intensity: 0.78, widthNm: 2.4, energyEv: 3.17 },
      { wavelengthNm: 427.8, elementSymbol: 'N₂⁺', elementName: 'Nitrogen', transitionLabel: 'N₂⁺ Auroral Band', kind: 'emission', intensity: 0.72, widthNm: 2.2, energyEv: 2.9 },
      { wavelengthNm: 486.1, elementSymbol: 'Hβ', elementName: 'Hydrogen (H₂O)', transitionLabel: 'Balmer Hβ', kind: 'absorption', intensity: 0.76, widthNm: 2.1, energyEv: 2.55 },
      { wavelengthNm: 575.0, elementSymbol: 'O₃', elementName: 'Ozone', transitionLabel: 'Chappuis Band', kind: 'absorption', intensity: 0.69, widthNm: 6.5, energyEv: 2.16 },
      { wavelengthNm: 656.3, elementSymbol: 'Hα', elementName: 'Hydrogen (H₂O)', transitionLabel: 'Balmer Hα Vapor', kind: 'absorption', intensity: 0.89, widthNm: 2.3, energyEv: 1.89 },
      { wavelengthNm: 687.0, elementSymbol: 'O₂', elementName: 'Oxygen', transitionLabel: 'Fraunhofer B-Band', kind: 'absorption', intensity: 0.97, widthNm: 3.2, energyEv: 1.8 },
    ],
  },
  {
    id: 'rangi',
    name: 'Rangi',
    classification: 'Primordial Hydrogen-Helium Giant',
    subtitle: 'Banded gas envelope & rings · 2.35 AU',
    orbitRadiusScene: 18.6,
    orbitAu: 2.35,
    orbitSpeed: 0.17,
    initialAngle: 5.5,
    radiusScene: 1.32,
    surfacePrimary: '#c28b5a',
    surfaceSecondary: '#f3d2a2',
    surfaceAccent: '#7c4a2d',
    atmosphereColor: '#fcd34d',
    hasRings: true,
    ringColor: '#e2c59f',
    hasMoon: true,
    temperatureK: 165,
    massEarths: 94.5,
    refractiveIndex: 1.00044,
    deflectionArcsec: 2.84,
    returnPhotonEfficiency: 0.91,
    spectrumNotes:
      'Strong gravitational bending coupled with deep hydrogen-helium clouds returns the full Balmer ladder and bright golden helium D₃ emission.',
    composition: [
      { symbol: 'H₂', name: 'Hydrogen', percentage: 76.5, primaryWavelengthNm: 656.3, role: 'Primordial nebular gas' },
      { symbol: 'He', name: 'Helium', percentage: 21.8, primaryWavelengthNm: 587.6, role: 'Deep convective envelope' },
      { symbol: 'NH₃', name: 'Ammonia', percentage: 1.1, primaryWavelengthNm: 645.0, role: 'Upper cloud deck crystals' },
      { symbol: 'CH₄', name: 'Methane', percentage: 0.6, primaryWavelengthNm: 619.0, role: 'Stratospheric trace carbon' },
    ],
    spectralLines: [
      { wavelengthNm: 410.2, elementSymbol: 'Hδ', elementName: 'Hydrogen', transitionLabel: 'Balmer Hδ', kind: 'absorption', intensity: 0.71, widthNm: 2.0, energyEv: 3.02 },
      { wavelengthNm: 434.0, elementSymbol: 'Hγ', elementName: 'Hydrogen', transitionLabel: 'Balmer Hγ', kind: 'absorption', intensity: 0.8, widthNm: 2.2, energyEv: 2.86 },
      { wavelengthNm: 486.1, elementSymbol: 'Hβ', elementName: 'Hydrogen', transitionLabel: 'Balmer Hβ', kind: 'absorption', intensity: 0.89, widthNm: 2.5, energyEv: 2.55 },
      { wavelengthNm: 587.6, elementSymbol: 'He I', elementName: 'Helium', transitionLabel: 'Helium D₃ Line', kind: 'emission', intensity: 0.93, widthNm: 2.2, energyEv: 2.11 },
      { wavelengthNm: 645.0, elementSymbol: 'NH₃', elementName: 'Ammonia', transitionLabel: 'NH₃ Cloud Band', kind: 'absorption', intensity: 0.64, widthNm: 4.5, energyEv: 1.92 },
      { wavelengthNm: 656.3, elementSymbol: 'Hα', elementName: 'Hydrogen', transitionLabel: 'Balmer Hα', kind: 'absorption', intensity: 0.98, widthNm: 2.8, energyEv: 1.89 },
    ],
  },
  {
    id: 'pounamu',
    name: 'Pounamu',
    classification: 'Cryogenic Methane-Ice Giant',
    subtitle: 'Jade hydrocarbon haze · 4.10 AU',
    orbitRadiusScene: 23.4,
    orbitAu: 4.1,
    orbitSpeed: 0.11,
    initialAngle: 1.45,
    radiusScene: 1.05,
    surfacePrimary: '#0f766e',
    surfaceSecondary: '#2dd4bf',
    surfaceAccent: '#134e4a',
    atmosphereColor: '#14b8a6',
    hasRings: true,
    ringColor: '#5eead4',
    hasMoon: false,
    temperatureK: 74,
    massEarths: 16.8,
    refractiveIndex: 1.00051,
    deflectionArcsec: 2.31,
    returnPhotonEfficiency: 0.86,
    spectrumNotes:
      'Methane absorbs red wavelengths while icy carbon Swan bands scatter luminous emerald-cyan light back across four astronomical units to Taupo.',
    composition: [
      { symbol: 'H₂', name: 'Hydrogen', percentage: 68.4, primaryWavelengthNm: 486.1, role: 'Cold outer envelope' },
      { symbol: 'He', name: 'Helium', percentage: 19.2, primaryWavelengthNm: 447.1, role: 'Primordial gas fraction' },
      { symbol: 'CH₄', name: 'Methane Ice', percentage: 9.8, primaryWavelengthNm: 619.0, role: 'Red-absorbing emerald filter' },
      { symbol: 'C₂', name: 'Diatomic Carbon', percentage: 2.6, primaryWavelengthNm: 516.5, role: 'Cyan Swan emission bands' },
    ],
    spectralLines: [
      { wavelengthNm: 447.1, elementSymbol: 'He I', elementName: 'Helium', transitionLabel: 'He I Blue Transition', kind: 'emission', intensity: 0.72, widthNm: 2.1, energyEv: 2.77 },
      { wavelengthNm: 473.7, elementSymbol: 'C₂', elementName: 'Carbon', transitionLabel: 'Swan Band Δv=+1', kind: 'emission', intensity: 0.82, widthNm: 2.8, energyEv: 2.62 },
      { wavelengthNm: 486.1, elementSymbol: 'Hβ', elementName: 'Hydrogen', transitionLabel: 'Balmer Hβ', kind: 'absorption', intensity: 0.78, widthNm: 2.2, energyEv: 2.55 },
      { wavelengthNm: 516.5, elementSymbol: 'C₂', elementName: 'Carbon', transitionLabel: 'Swan Band (0,0)', kind: 'emission', intensity: 0.94, widthNm: 3.1, energyEv: 2.4 },
      { wavelengthNm: 619.0, elementSymbol: 'CH₄', elementName: 'Methane', transitionLabel: 'CH₄ Deep Absorption', kind: 'absorption', intensity: 0.96, widthNm: 6.2, energyEv: 2.0 },
      { wavelengthNm: 727.0, elementSymbol: 'CH₄', elementName: 'Methane', transitionLabel: 'CH₄ Red Overband', kind: 'absorption', intensity: 0.91, widthNm: 7.5, energyEv: 1.71 },
    ],
  },
];

/**
 * Physically grounded visible-spectrum wavelength (380nm - 750nm) to RGB [0..255].
 * Uses Bruton-inspired piecewise spectral curve with smooth intensity rolloff at extremes.
 */
export function wavelengthToRgb(wavelengthNm: number): [number, number, number] {
  const wl = Math.max(380, Math.min(750, wavelengthNm));
  let r = 0;
  let g = 0;
  let b = 0;

  if (wl >= 380 && wl < 440) {
    r = -(wl - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (wl >= 440 && wl < 490) {
    r = 0;
    g = (wl - 440) / (490 - 440);
    b = 1;
  } else if (wl >= 490 && wl < 510) {
    r = 0;
    g = 1;
    b = -(wl - 510) / (510 - 490);
  } else if (wl >= 510 && wl < 580) {
    r = (wl - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (wl >= 580 && wl < 645) {
    r = 1;
    g = -(wl - 645) / (645 - 580);
    b = 0;
  } else if (wl >= 645 && wl <= 750) {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (wl >= 380 && wl < 420) {
    factor = 0.35 + (0.65 * (wl - 380)) / (420 - 380);
  } else if (wl > 700 && wl <= 750) {
    factor = 0.35 + (0.65 * (750 - wl)) / (750 - 700);
  }

  const gamma = 0.82;
  const toByte = (c: number) => (c <= 0 ? 0 : Math.round(255 * Math.pow(c * factor, gamma)));
  return [toByte(r), toByte(g), toByte(b)];
}

export function wavelengthToHex(wavelengthNm: number): string {
  const [r, g, b] = wavelengthToRgb(wavelengthNm);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function getStageForProgress(progress: number): CosmicStage {
  const clamped = Math.max(0, Math.min(1, progress));
  for (const stage of COSMIC_STAGES) {
    if (clamped >= stage.progressRange[0] && clamped <= stage.progressRange[1]) {
      return stage;
    }
  }
  return COSMIC_STAGES[COSMIC_STAGES.length - 1];
}

export interface StellarMetrics {
  photosphereTempK: number;
  coreTempMK: number;
  luminositySolar: number;
  nebulaRadiusAu: number;
  planetFormationRatio: number;
  returnLightIntensity: number;
  epochMyr: number;
}

export function computeStellarMetrics(birthProgress: number): StellarMetrics {
  const p = Math.max(0, Math.min(1, birthProgress));
  // Smooth physical interpolation curves
  const ignitionCurve = Math.max(0, Math.min(1, (p - 0.15) / 0.35));
  const fusionCurve = Math.max(0, Math.min(1, (p - 0.28) / 0.35));
  const planetCurve = Math.max(0, Math.min(1, (p - 0.48) / 0.32));
  const spectraCurve = Math.max(0, Math.min(1, (p - 0.72) / 0.22));

  const photosphereTempK = Math.round(18 + ignitionCurve * 3100 + fusionCurve * 2802);
  const coreTempMK = Number((0.01 + fusionCurve * 15.2).toFixed(2));
  const luminositySolar = Number((0.002 + Math.pow(fusionCurve, 1.4) * 1.14).toFixed(3));
  const nebulaRadiusAu = Number((48 * (1 - p * 0.84)).toFixed(1));
  const epochMyr = Number((0.02 + Math.pow(p, 2.8) * 45.0).toFixed(2));

  return {
    photosphereTempK,
    coreTempMK,
    luminositySolar,
    nebulaRadiusAu,
    planetFormationRatio: planetCurve,
    returnLightIntensity: spectraCurve,
    epochMyr,
  };
}

export interface LunarPhaseInfo {
  phaseName: string;
  illuminationPct: number;
  elongationDeg: number;
  lunarAgeDays: number;
  glyph: string;
  description: string;
}

export const LUNAR_PHASE_PRESETS = [
  { label: 'New Moon', day: 0, glyph: '🌑' },
  { label: 'Waxing Crescent', day: 3.7, glyph: '🌒' },
  { label: 'First Quarter', day: 7.38, glyph: '🌓' },
  { label: 'Waxing Gibbous', day: 11.07, glyph: '🌔' },
  { label: 'Full Moon', day: 14.76, glyph: '🌕' },
  { label: 'Waning Gibbous', day: 18.45, glyph: '🌖' },
  { label: 'Last Quarter', day: 22.14, glyph: '🌗' },
  { label: 'Waning Crescent', day: 25.84, glyph: '🌘' },
];

export const SOLAR_TIME_PRESETS = [
  { label: 'Dawn', hour: 6.0, icon: '🌅' },
  { label: 'Noon', hour: 12.0, icon: '☀️' },
  { label: 'Dusk', hour: 18.0, icon: '🌇' },
  { label: 'Midnight', hour: 0.0, icon: '🌌' },
];

export function getLunarPhaseInfo(lunarDay: number): LunarPhaseInfo {
  const synodicMonth = 29.530588;
  const day = ((lunarDay % synodicMonth) + synodicMonth) % synodicMonth;
  const elongationDeg = (day / synodicMonth) * 360;
  // Illumination: 0% at New Moon (0°), 50% at Quarter (90°/270°), 100% at Full (180°)
  const illuminationPct = Math.round(0.5 * (1 - Math.cos((elongationDeg * Math.PI) / 180)) * 100);

  let phaseName = 'New Moon';
  let glyph = '🌑';
  let description = 'Moon directly aligned with Sun/Taupo; unilluminated face toward Earth.';

  if (day >= 1.5 && day < 6.5) {
    phaseName = 'Waxing Crescent';
    glyph = '🌒';
    description = 'Slender silver sliver visible low in western sky after sunset.';
  } else if (day >= 6.5 && day < 8.5) {
    phaseName = 'First Quarter';
    glyph = '🌓';
    description = 'Moon stands at 90° quadrature; eastern half directly illuminated.';
  } else if (day >= 8.5 && day < 13.5) {
    phaseName = 'Waxing Gibbous';
    glyph = '🌔';
    description = 'Sunlit portion swells beyond half, rising in late afternoon.';
  } else if (day >= 13.5 && day < 16.0) {
    phaseName = 'Full Moon';
    glyph = '🌕';
    description = 'Opposite Sun in the sky (180°); rising in the East as Sun sets in West.';
  } else if (day >= 16.0 && day < 21.0) {
    phaseName = 'Waning Gibbous';
    glyph = '🌖';
    description = 'Moon begins waning, rising late into the evening.';
  } else if (day >= 21.0 && day < 23.5) {
    phaseName = 'Last Quarter';
    glyph = '🌗';
    description = '90° western quadrature; illuminates pre-dawn morning sky.';
  } else if (day >= 23.5 && day < 28.0) {
    phaseName = 'Waning Crescent';
    glyph = '🌘';
    description = 'Slender crescent preceding sunrise in the eastern dawn.';
  }

  return {
    phaseName,
    illuminationPct,
    elongationDeg: Math.round(elongationDeg),
    lunarAgeDays: Number(day.toFixed(1)),
    glyph,
    description,
  };
}

/**
 * Calculates current real-world solar time (0..24h) and astronomical lunar age (0..29.53d)
 * using mean synodic month reference from epoch 2024-01-11 11:57:00 UTC.
 */
export function getLiveSolarAndLunarTime(date = new Date()): {
  solarHour: number;
  lunarDay: number;
  formattedClock: string;
} {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  const solarHour = hours + minutes / 60 + seconds / 3600;

  // Reference New Moon: Jan 11, 2024, 11:57 UTC
  const refEpochMs = Date.UTC(2024, 0, 11, 11, 57, 0);
  const synodicMonthDays = 29.530588853;
  const diffDays = (date.getTime() - refEpochMs) / (1000 * 60 * 60 * 24);
  const lunarDay = ((diffDays % synodicMonthDays) + synodicMonthDays) % synodicMonthDays;

  const formattedClock = `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  return {
    solarHour,
    lunarDay,
    formattedClock,
  };
}

