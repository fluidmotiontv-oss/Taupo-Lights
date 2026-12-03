import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  COSMIC_STAGES,
  CameraPresetId,
  CosmicStageId,
  LUNAR_PHASE_PRESETS,
  PLANETS,
  SOLAR_TIME_PRESETS,
  ViewMode,
  computeStellarMetrics,
  getLiveSolarAndLunarTime,
  getLunarPhaseInfo,
  getStageForProgress,
  wavelengthToHex,
} from './data/cosmos';
import { TaupoSceneController } from './scene/TaupoScene';
import { SpectrometerDisplay } from './components/SpectrometerDisplay';
import { CanvasFallback } from './components/CanvasFallback';
import { FieldGuideDrawer } from './components/FieldGuideDrawer';

type DockTab = 'spectrum' | 'birth' | 'optics' | 'cycles';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TaupoSceneController | null>(null);

  // Core simulation state (starts in Terrestrial Mountain Observatory mode showing Taupo and mountains)
  const [birthProgress, setBirthProgress] = useState<number>(0.94);
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>('atea');
  const [hoveredPlanetId, setHoveredPlanetId] = useState<string | null>(null);
  const [bendStrength, setBendStrength] = useState<number>(1.25);
  const [dispersion, setDispersion] = useState<number>(1.15);
  const [orbitalSpeed, setOrbitalSpeed] = useState<number>(0.85);
  const [highlightedWavelengthNm, setHighlightedWavelengthNm] = useState<number | null>(null);
  const [paused, setPaused] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [viewMode, setViewMode] = useState<ViewMode>('terrestrial');
  const [inverseColorPhysics, setInverseColorPhysics] = useState<boolean>(false);
  const [solarHour, setSolarHour] = useState<number>(12.0);
  const [lunarDay, setLunarDay] = useState<number>(14.76);
  const [earthVantage, setEarthVantage] = useState<'cosmic' | 'ground'>('cosmic');
  const [isLiveTime, setIsLiveTime] = useState<boolean>(false);

  // UI chrome state
  const [dockTab, setDockTab] = useState<DockTab>('spectrum');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [webglLost, setWebglLost] = useState<boolean>(false);

  const activeStage = useMemo(
    () => getStageForProgress(birthProgress),
    [birthProgress],
  );
  const metrics = useMemo(
    () => computeStellarMetrics(birthProgress),
    [birthProgress],
  );
  const selectedPlanet = useMemo(
    () => PLANETS.find((p) => p.id === selectedPlanetId) ?? PLANETS[2],
    [selectedPlanetId],
  );
  const hoveredPlanet = useMemo(
    () => (hoveredPlanetId ? PLANETS.find((p) => p.id === hoveredPlanetId) ?? null : null),
    [hoveredPlanetId],
  );
  const lunarPhase = useMemo(
    () => getLunarPhaseInfo(lunarDay),
    [lunarDay],
  );

  // Synchronize with real-world live time and astronomical lunar phase when active
  useEffect(() => {
    if (!isLiveTime) return;

    const syncLive = () => {
      const live = getLiveSolarAndLunarTime();
      setSolarHour(live.solarHour);
      setLunarDay(live.lunarDay);
    };

    syncLive();
    const intervalId = window.setInterval(syncLive, 1000);
    return () => window.clearInterval(intervalId);
  }, [isLiveTime]);

  // Initialize Three.js WebGL Observatory once on mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    try {
      const controller = new TaupoSceneController(
        mount,
        {
          birthProgress,
          selectedPlanetId,
          bendStrength,
          dispersion,
          orbitalSpeed,
          highlightedWavelengthNm,
          paused: prefersReducedMotion ? true : paused,
          cameraPreset,
          viewMode,
          inverseColorPhysics,
          solarHour,
          lunarDay,
          earthVantage,
          isLiveTime,
        },
        {
          onSelectPlanet: (planetId) => {
            setSelectedPlanetId(planetId);
            setHighlightedWavelengthNm(null);
            setBirthProgress((prev) => (prev < 0.8 ? 0.94 : prev));
          },
          onHoverPlanet: (planetId) => {
            setHoveredPlanetId(planetId);
          },
          onContextLost: () => setWebglLost(true),
          onContextRestored: () => setWebglLost(false),
          onCyclesUpdate: (sHour, lDay) => {
            if (!isLiveTime) {
              setSolarHour(sHour);
              setLunarDay(lDay);
            }
          },
        },
      );
      sceneRef.current = controller;
      return () => {
        controller.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebglLost(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize React state changes into the WebGL controller without recreating it
  useEffect(() => {
    sceneRef.current?.updateParams({
      birthProgress,
      selectedPlanetId,
      bendStrength,
      dispersion,
      orbitalSpeed,
      highlightedWavelengthNm,
      paused,
      cameraPreset,
      viewMode,
      inverseColorPhysics,
      solarHour,
      lunarDay,
      earthVantage,
      isLiveTime,
    });
  }, [
    birthProgress,
    selectedPlanetId,
    bendStrength,
    dispersion,
    orbitalSpeed,
    highlightedWavelengthNm,
    paused,
    cameraPreset,
    viewMode,
    inverseColorPhysics,
    solarHour,
    lunarDay,
    earthVantage,
    isLiveTime,
  ]);

  // Keyboard shortcut 'H' to toggle Zen Mode / HUD collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectStage = useCallback((stageId: CosmicStageId) => {
    const stage = COSMIC_STAGES.find((s) => s.id === stageId);
    if (!stage) return;
    setBirthProgress(stage.defaultProgress);
    if (stageId === 'nebula' || stageId === 'ignition') {
      setCameraPreset('core');
      setDockTab('birth');
    } else if (stageId === 'accretion') {
      setCameraPreset('overview');
      setDockTab('birth');
    } else {
      setCameraPreset('refraction');
      setDockTab('spectrum');
    }
  }, []);

  const handleSelectPlanet = useCallback((planetId: string) => {
    setSelectedPlanetId(planetId);
    setHighlightedWavelengthNm(null);
    setBirthProgress((prev) => (prev < 0.8 ? 0.94 : prev));
  }, []);

  const handleResetView = useCallback(() => {
    setCameraPreset('overview');
    sceneRef.current?.resetCameraPreset('overview');
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06080f] text-slate-100 select-none">
      {/* Isolated 3D WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 z-0"
        aria-label="Taupo 3D Mountain Observatory and Planetary Spectrum Simulation"
      />

      {/* Graceful 2D Canvas Fallback if WebGL is unavailable or lost */}
      {webglLost && (
        <div className="absolute inset-0 z-0">
          <CanvasFallback
            birthProgress={birthProgress}
            selectedPlanet={selectedPlanet}
            bendStrength={bendStrength}
            paused={paused}
          />
        </div>
      )}

      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="relative z-20 flex items-center justify-between gap-8 px-6 h-14 bg-[#070a13]/92 border-b border-white/10">
        {/* Zone 1: Single text element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleResetView();
          }}
          className="font-display text-xl font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-xs"
        >
          Taupo
        </a>

        {/* Zone 2: 4 single-line chapter navigation links */}
        <nav
          aria-label="Stellar genesis stages"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {COSMIC_STAGES.map((stage) => {
            const isActive = activeStage.id === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => handleSelectStage(stage.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  isActive
                    ? 'text-amber-300'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span>
                  {stage.index} {stage.shortLabel}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + Live Time link */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsLiveTime((prev) => {
                const next = !prev;
                if (next) {
                  if (viewMode !== 'hermetic') {
                    setViewMode('hermetic');
                  }
                  setDockTab('cycles');
                }
                return next;
              });
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
              isLiveTime
                ? 'border-emerald-400/70 bg-emerald-400/20 text-emerald-200'
                : 'border-white/12 text-slate-300 hover:text-white hover:border-white/25'
            }`}
            title="Link Sun and Moon cycles to live clock and current astronomical lunar phase"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isLiveTime ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            <span>{isLiveTime ? 'Live Time Synced' : 'Link Live Time'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode((m: ViewMode) => {
                if (m === 'terrestrial') {
                  setDockTab('cycles');
                  return 'hermetic';
                }
                if (m === 'hermetic') {
                  return 'orbital';
                }
                return 'terrestrial';
              });
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'hermetic'
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                : viewMode === 'terrestrial'
                ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                : 'border-white/12 text-slate-300 hover:text-white'
            }`}
          >
            {viewMode === 'terrestrial'
              ? '⛰️ Mountaintop'
              : viewMode === 'hermetic'
              ? '🔮 Earth Cycles & Cosmos'
              : '🪐 Orbital Space'}
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="px-4 py-2 text-xs font-medium text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Field Guide
          </button>
        </div>
      </header>

      {/* Top-Left Contextual Readout (Unboxed editorial typography, zero pills, zero pulsing dots) */}
      <aside className="relative z-10 pointer-events-none px-6 pt-4 max-w-lg">
        <div className="text-xs font-mono-tabular text-amber-300/90 flex flex-wrap items-center gap-2">
          <span>
            {activeStage.index} {activeStage.label}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400">{activeStage.epochLabel}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-300">
            {metrics.photosphereTempK.toLocaleString()} K
          </span>
          {isLiveTime && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-emerald-300 font-semibold">
                ● Live Time Linked
              </span>
            </>
          )}
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-normal text-slate-100 mt-1 text-balance leading-tight">
          {viewMode === 'hermetic'
            ? `${lunarPhase.glyph} ${lunarPhase.phaseName} · ${lunarPhase.illuminationPct}% Lit`
            : activeStage.id === 'spectra'
            ? `${selectedPlanet.name} · ${selectedPlanet.classification}`
            : viewMode === 'terrestrial'
            ? 'Taupo & The Volcanic Mountains'
            : 'Taupo, the Star Maker'}
        </h1>

        <p className="text-xs sm:text-sm text-slate-300/90 mt-1.5 max-w-md leading-relaxed">
          {viewMode === 'hermetic'
            ? `${
                isLiveTime ? '⏱️ Real-time clock & lunar ephemeris: ' : ''
              }Sun & Moon observed from Earth (${
                earthVantage === 'ground' ? 'Ground Observer' : 'Cosmic View'
              }). Solar hour ${Math.floor(solarHour)
                .toString()
                .padStart(2, '0')}:${Math.floor((solarHour % 1) * 60)
                .toString()
                .padStart(2, '0')} · Lunar day ${lunarPhase.lunarAgeDays} / 29.5d. ${
                lunarPhase.description
              }`
            : activeStage.id === 'spectra'
            ? selectedPlanet.spectrumNotes
            : viewMode === 'terrestrial'
            ? 'Starlight streams from Taupo high in the night sky, curving around orbiting worlds and returning across the jagged mountain peaks.'
            : activeStage.summary}
        </p>

        {hoveredPlanet && hoveredPlanet.id !== selectedPlanet.id && (
          <p className="text-xs font-mono-tabular text-sky-300 mt-2">
            Click {hoveredPlanet.name} ({hoveredPlanet.orbitAu.toFixed(2)} AU) to bend starlight overhead
          </p>
        )}
      </aside>

      {/* Collapsible Bottom Observatory Dock (Zero backdrop-blur over WebGL) */}
      <section
        aria-label="Observatory controls and elemental spectrometer"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(1040px,94vw)] transition-transform duration-200 ease-out"
        style={{
          transform: dockCollapsed
            ? 'translate(-50%, calc(100% - 34px))'
            : 'translate(-50%, 0)',
        }}
      >
        {/* Top Edge Collapse / Expand Toggle */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="h-[34px] px-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#080b14]/95 border border-b-0 border-white/14 rounded-t-md cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Observatory</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Surface */}
        <div className="bg-[#080b14]/95 border border-white/14 rounded-lg shadow-2xl overflow-hidden">
          {/* Dock Navigation & World Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10">
            {/* Left: Mode Tabs */}
            <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-md border border-white/8">
              {(
                [
                  { id: 'cycles', label: '🌙 Cycles' },
                  { id: 'spectrum', label: '🌈 Spectrum' },
                  { id: 'birth', label: '⭐ Star Birth' },
                  { id: 'optics', label: '🔬 Optics' },
                ] as { id: DockTab; label: string }[]
              ).map((tab) => {
                const active = dockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setDockTab(tab.id);
                      if (tab.id === 'cycles' && viewMode !== 'hermetic') {
                        setViewMode('hermetic');
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      active
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Center: Vantage Toggle or Planet Selector */}
            {dockTab === 'cycles' ? (
              <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-md border border-white/8">
                <button
                  type="button"
                  onClick={() => setEarthVantage('cosmic')}
                  className={`px-3 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer ${
                    earthVantage === 'cosmic'
                      ? 'bg-sky-400/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  🌍 Cosmic View
                </button>
                <button
                  type="button"
                  onClick={() => setEarthVantage('ground')}
                  className={`px-3 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer ${
                    earthVantage === 'ground'
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  🔭 Ground Observer
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {PLANETS.map((planet) => {
                  const isSelected = planet.id === selectedPlanet.id;
                  return (
                    <button
                      key={planet.id}
                      type="button"
                      onClick={() => handleSelectPlanet(planet.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isSelected
                          ? 'bg-white/[0.1] border-amber-400/60 text-white'
                          : 'bg-transparent border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: planet.atmosphereColor }}
                      />
                      <span>{planet.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Right: Camera Presets & Play/Pause */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCameraPreset((prev) =>
                    prev === 'refraction' ? 'overview' : 'refraction',
                  )
                }
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  cameraPreset === 'refraction'
                    ? 'border-sky-400/60 bg-sky-400/12 text-sky-200'
                    : 'border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                }`}
              >
                {cameraPreset === 'refraction' ? 'System View' : 'Follow Light Arc'}
              </button>

              <button
                type="button"
                onClick={handleResetView}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                title="Reset camera overview"
                aria-label="Reset camera overview"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                title={paused ? 'Resume orbit and shimmer' : 'Pause orbit and shimmer'}
                aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
              >
                {paused ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Dock Tab Body */}
          <div className="p-4">
            {dockTab === 'cycles' && (
              <div className="space-y-4">
                {/* Live Astronomical Time Sync Banner & Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg border border-white/10 bg-white/[0.03]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIsLiveTime((v) => !v);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isLiveTime
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isLiveTime ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                      <span>
                        {isLiveTime ? 'Live Time Active' : 'Link to Live Time'}
                      </span>
                    </button>

                    <div className="text-xs text-slate-300 hidden sm:block">
                      {isLiveTime ? (
                        <span>
                          Locked to current local time and real-world lunar synodic phase
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          Click to link simulation to actual local solar time and current moon phase
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono-tabular">
                    <span className="text-slate-400">Live Clock:</span>
                    <span className="text-emerald-300 font-semibold">
                      {getLiveSolarAndLunarTime().formattedClock}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">
                      Day {getLiveSolarAndLunarTime().lunarDay.toFixed(1)} Moon
                    </span>
                  </div>
                </div>

                {/* 1. Solar Diurnal Orbit and Elevation */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        ☀️ Solar Diurnal Orbit (Day & Night)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · 24-Hour Cycle along 23.4° Ecliptic
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono-tabular">
                      <span className="text-amber-300 font-medium">
                        {Math.floor(solarHour).toString().padStart(2, '0')}:
                        {Math.floor((solarHour % 1) * 60)
                          .toString()
                          .padStart(2, '0')}{' '}
                        Solar Time
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-300">
                        Alt{' '}
                        {Math.round(
                          Math.asin(
                            Math.sin(
                              (solarHour / 24) * Math.PI * 2 - Math.PI / 2,
                            ) * Math.cos(0.409),
                          ) *
                            (180 / Math.PI),
                        )}
                        °
                      </span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.05}
                    value={solarHour}
                    onChange={(e) => {
                      setIsLiveTime(false);
                      setSolarHour(parseFloat(e.target.value));
                    }}
                    aria-label="Solar diurnal hour"
                    className="obs-slider w-full"
                  />

                  {/* Solar Quick Jump Buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SOLAR_TIME_PRESETS.map((preset) => {
                      const isNear = !isLiveTime && Math.abs(solarHour - preset.hour) < 1.0;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setIsLiveTime(false);
                            setSolarHour(preset.hour);
                          }}
                          className={`px-2.5 py-1.5 rounded-md border text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                            isNear
                              ? 'border-amber-400/50 bg-amber-400/10 text-amber-200 font-medium'
                              : 'border-white/8 text-slate-400 hover:text-slate-200 hover:border-white/20'
                          }`}
                        >
                          <span>{preset.icon}</span>
                          <span>{preset.label}</span>
                          <span className="text-[10px] text-slate-400 font-mono-tabular">
                            {preset.hour.toString().padStart(2, '0')}:00
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Lunar Synodic Orbit and Phase Illumination */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {lunarPhase.glyph} Lunar Synodic Cycle & 3D Phase
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · 29.53-Day Month inclined 5.1°
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono-tabular">
                      <span className="text-sky-300 font-medium">
                        {lunarPhase.phaseName}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-amber-300">
                        {lunarPhase.illuminationPct}% Illuminated
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">
                        Day {lunarPhase.lunarAgeDays.toFixed(1)} / 29.5d
                      </span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={29.530588}
                    step={0.05}
                    value={lunarDay}
                    onChange={(e) => {
                      setIsLiveTime(false);
                      setLunarDay(parseFloat(e.target.value));
                    }}
                    aria-label="Lunar synodic day"
                    className="obs-slider w-full"
                  />

                  {/* 8 Lunar Phase Quick Presets */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-1.5">
                    {LUNAR_PHASE_PRESETS.map((preset) => {
                      const isNear =
                        !isLiveTime &&
                        (Math.abs(lunarDay - preset.day) < 1.8 ||
                          (preset.day === 0 && Math.abs(lunarDay - 29.53) < 1.8));
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setIsLiveTime(false);
                            setLunarDay(preset.day);
                          }}
                          className={`px-2 py-1.5 rounded-md border text-xs transition-colors cursor-pointer flex flex-col items-center gap-0.5 ${
                            isNear
                              ? 'border-sky-400/50 bg-sky-400/10 text-sky-200 font-medium'
                              : 'border-white/8 text-slate-400 hover:text-slate-200 hover:border-white/20'
                          }`}
                        >
                          <span className="text-sm">{preset.glyph}</span>
                          <span className="text-[11px] truncate">{preset.label}</span>
                          <span className="text-[10px] text-slate-400 font-mono-tabular">
                            Day {preset.day}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Physical Real-time Telemetry & Reflection Optics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
                  <div className="bg-white/[0.02] p-2.5 rounded-md border border-white/8">
                    <div className="text-[11px] text-slate-400">Phase & Geometry</div>
                    <div className="font-mono-tabular text-sm font-semibold text-slate-100 mt-0.5 flex items-center gap-1.5">
                      <span className="text-base">{lunarPhase.glyph}</span>
                      <span>{lunarPhase.phaseName}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Elongation: {lunarPhase.elongationDeg}°
                    </div>
                  </div>

                  <div className="bg-white/[0.02] p-2.5 rounded-md border border-white/8">
                    <div className="text-[11px] text-slate-400">Lunar Illumination</div>
                    <div className="font-mono-tabular text-sm font-semibold text-amber-300 mt-0.5">
                      {lunarPhase.illuminationPct}% Lit Face
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Reflects Sun/Taupo light
                    </div>
                  </div>

                  <div className="bg-white/[0.02] p-2.5 rounded-md border border-white/8">
                    <div className="text-[11px] text-slate-400">Observer Vantage</div>
                    <div className="font-mono-tabular text-sm font-semibold text-sky-300 mt-0.5">
                      {earthVantage === 'ground' ? '🔭 Ground Observer' : '🌍 Cosmic Overview'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {earthVantage === 'ground'
                        ? 'Looking up at sky dome'
                        : 'Geocentric celestial orbits'}
                    </div>
                  </div>

                  <div className="bg-white/[0.02] p-2.5 rounded-md border border-white/8">
                    <div className="text-[11px] text-slate-400">Atmosphere / Sky</div>
                    <div className="font-mono-tabular text-sm font-semibold text-slate-200 mt-0.5">
                      {Math.asin(
                        Math.sin((solarHour / 24) * Math.PI * 2 - Math.PI / 2) *
                          Math.cos(0.409),
                      ) > 0.08
                        ? '☀️ Radiant Daylight'
                        : Math.asin(
                            Math.sin((solarHour / 24) * Math.PI * 2 - Math.PI / 2) *
                              Math.cos(0.409),
                          ) >= -0.08
                        ? '🌅 Twilight Sky'
                        : '🌌 Starry Night'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Dynamic Ray scattering
                    </div>
                  </div>
                </div>

                {/* Explanatory Context */}
                <div className="text-xs text-slate-400 bg-white/[0.015] px-3 py-2 rounded-md border border-white/6 leading-relaxed">
                  <span className="font-semibold text-slate-200">
                    Cycles from Earth's Perspective:
                  </span>{' '}
                  Taupo starlight radiates from the Sun orb along the 23.4° tilted ecliptic. The Moon has no intrinsic illumination—it reflects solar starlight back toward Earth. As the Moon travels around Earth during its 29.5-day synodic journey, the angle between the Sun, Moon, and Earth dynamically creates the true 3D spherical phase illumination visible from Earth.
                </div>
              </div>
            )}

            {dockTab === 'spectrum' && (
              <div className="space-y-3">
                <SpectrometerDisplay
                  planet={selectedPlanet}
                  birthProgress={birthProgress}
                  bendStrength={bendStrength}
                  dispersion={dispersion}
                  highlightedWavelengthNm={highlightedWavelengthNm}
                  onHighlightWavelength={setHighlightedWavelengthNm}
                  paused={paused}
                  inverseColorPhysics={inverseColorPhysics}
                />

                {/* Interactive Elemental Composition Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 border-t border-white/10">
                  {selectedPlanet.composition.map((el) => {
                    const isHighlighted =
                      highlightedWavelengthNm !== null &&
                      Math.abs(highlightedWavelengthNm - el.primaryWavelengthNm) < 12;
                    const hex = wavelengthToHex(el.primaryWavelengthNm);
                    return (
                      <button
                        key={el.symbol}
                        type="button"
                        onMouseEnter={() =>
                          setHighlightedWavelengthNm(el.primaryWavelengthNm)
                        }
                        onMouseLeave={() => setHighlightedWavelengthNm(null)}
                        onClick={() =>
                          setHighlightedWavelengthNm((cur) =>
                            cur === el.primaryWavelengthNm
                              ? null
                              : el.primaryWavelengthNm,
                          )
                        }
                        className={`text-left px-3 py-2 rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          isHighlighted
                            ? 'bg-white/[0.08] border-white/35'
                            : 'bg-white/[0.02] border-white/8 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                            <span>
                              {el.symbol} · {el.name}
                            </span>
                          </span>
                          <span className="font-mono-tabular text-xs font-semibold text-slate-100">
                            {el.percentage.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-400">
                          <span className="truncate">{el.role}</span>
                          <span className="font-mono-tabular shrink-0 text-slate-300">
                            {el.primaryWavelengthNm.toFixed(1)} nm
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {dockTab === 'birth' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-100">
                      Stellar Genesis Epoch · {activeStage.index} {activeStage.label}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeStage.mechanism}
                    </p>
                  </div>
                  <div className="font-mono-tabular text-xs text-amber-300 shrink-0">
                    {Math.round(birthProgress * 100)}% · T + {metrics.epochMyr.toFixed(2)} Myr
                  </div>
                </div>

                {/* Scrubber */}
                <div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.005}
                    value={birthProgress}
                    onChange={(e) => setBirthProgress(parseFloat(e.target.value))}
                    aria-label="Stellar birth epoch timeline"
                    className="obs-slider w-full"
                  />
                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {COSMIC_STAGES.map((stage) => (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => handleSelectStage(stage.id)}
                        className={`text-left px-2.5 py-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
                          activeStage.id === stage.id
                            ? 'border-amber-400/50 bg-amber-400/10 text-amber-200'
                            : 'border-white/8 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="block font-medium truncate">
                          {stage.index} {stage.shortLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Calibrated Telemetry Readouts */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
                  <div>
                    <div className="text-[11px] text-slate-400">Photosphere</div>
                    <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-0.5">
                      {metrics.photosphereTempK.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-slate-400">K</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Core Fusion</div>
                    <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-0.5">
                      {metrics.coreTempMK.toFixed(2)}{' '}
                      <span className="text-xs font-normal text-slate-400">MK</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Luminosity</div>
                    <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-0.5">
                      {metrics.luminositySolar.toFixed(3)}{' '}
                      <span className="text-xs font-normal text-slate-400">L☉</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Cloud Radius</div>
                    <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-0.5">
                      {metrics.nebulaRadiusAu.toFixed(1)}{' '}
                      <span className="text-xs font-normal text-slate-400">AU</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {dockTab === 'optics' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Light Bending Curvature
                      </span>
                      <span className="font-mono-tabular text-amber-300">
                        {bendStrength.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      value={bendStrength}
                      onChange={(e) => setBendStrength(parseFloat(e.target.value))}
                      aria-label="Light bending curvature"
                      className="obs-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Spectral Dispersion
                      </span>
                      <span className="font-mono-tabular text-amber-300">
                        {dispersion.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.0}
                      step={0.05}
                      value={dispersion}
                      onChange={(e) => setDispersion(parseFloat(e.target.value))}
                      aria-label="Spectral dispersion"
                      className="obs-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Orbital Velocity
                      </span>
                      <span className="font-mono-tabular text-amber-300">
                        {orbitalSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={orbitalSpeed}
                      onChange={(e) => setOrbitalSpeed(parseFloat(e.target.value))}
                      aria-label="Orbital velocity"
                      className="obs-slider w-full"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <div>
                    <div className="text-xs font-medium text-slate-100">
                      Inverse Colour Physics (Optical Negative Spectrum)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Inverts spectral wavelengths and returning bent light to complementary colors.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInverseColorPhysics((v) => !v)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      inverseColorPhysics
                        ? 'bg-amber-400 border-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/5 border-white/12 text-slate-300 hover:text-white'
                    }`}
                  >
                    {inverseColorPhysics ? 'Active (Inverted)' : 'Standard Physics'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="text-xs text-slate-400">
                    Camera Focus Presets · Drag viewport to orbit manually, press{' '}
                    <span className="font-mono-tabular text-slate-200">H</span> to hide
                    controls
                  </div>
                  <div className="flex items-center gap-2">
                    {(
                      [
                        { id: 'overview', label: 'System Overview' },
                        { id: 'core', label: 'Taupo Core' },
                        { id: 'refraction', label: 'Return-Light Arc' },
                      ] as { id: CameraPresetId; label: string }[]
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => {
                          setCameraPreset(cam.id);
                          sceneRef.current?.resetCameraPreset(cam.id);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          cameraPreset === cam.id
                            ? 'bg-amber-400/15 border-amber-400/55 text-amber-200'
                            : 'border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* On-Demand Field Guide Drawer */}
      <FieldGuideDrawer
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        activeStageId={activeStage.id}
        onSelectStage={handleSelectStage}
        selectedPlanet={selectedPlanet}
        onSelectPlanet={handleSelectPlanet}
      />
    </div>
  );
}
