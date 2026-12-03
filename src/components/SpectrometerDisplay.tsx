import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PlanetProfile,
  SpectralLine,
  wavelengthToHex,
  wavelengthToRgb,
} from '../data/cosmos';

interface SpectrometerDisplayProps {
  planet: PlanetProfile;
  birthProgress: number;
  bendStrength: number;
  dispersion: number;
  highlightedWavelengthNm: number | null;
  onHighlightWavelength: (wl: number | null) => void;
  paused: boolean;
  inverseColorPhysics: boolean;
}

const MIN_WL = 380;
const MAX_WL = 750;
const TICKS = [400, 450, 500, 550, 600, 650, 700, 740];

export const SpectrometerDisplay: React.FC<SpectrometerDisplayProps> = ({
  planet,
  birthProgress,
  bendStrength,
  dispersion,
  highlightedWavelengthNm,
  onHighlightWavelength,
  paused,
  inverseColorPhysics,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [probeWl, setProbeWl] = useState<number | null>(null);
  const [probeX, setProbeX] = useState<number>(0);

  const returnReadiness = Math.max(0, Math.min(1, (birthProgress - 0.65) / 0.25));

  const nearestLine = useMemo<SpectralLine | null>(() => {
    const targetWl = probeWl ?? highlightedWavelengthNm;
    if (targetWl === null) return null;
    let best: SpectralLine | null = null;
    let bestDist = 14;
    for (const line of planet.spectralLines) {
      const d = Math.abs(line.wavelengthNm - targetWl);
      if (d < bestDist) {
        bestDist = d;
        best = line;
      }
    }
    return best;
  }, [planet.spectralLines, probeWl, highlightedWavelengthNm]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let startTime = performance.now();

    const renderFrame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(68, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const t = paused || prefersReducedMotion ? 0 : (now - startTime) * 0.001;
      const bandTop = 6;
      const bandHeight = height - 14;

      // Continuum baseline scaled by Taupo ignition and return photon efficiency
      const continuumStrength =
        0.24 +
        0.76 *
          Math.max(0.15, Math.min(1, birthProgress * 1.15)) *
          (0.65 + 0.35 * planet.returnPhotonEfficiency);

      // Draw pixel-column shimmering spectrum
      const step = 2;
      for (let x = 0; x < width; x += step) {
        const normX = x / width;
        // Subtle dispersion zoom shift around 565nm center
        const wl = MIN_WL + normX * (MAX_WL - MIN_WL);
        let [r, g, b] = wavelengthToRgb(wl);
        if (inverseColorPhysics) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }

        // Shimmering interference ripple across the returning bent wavefront
        const shimmerA = Math.sin(normX * 28.0 - t * 2.6 + bendStrength * 2.0);
        const shimmerB = Math.cos(normX * 54.0 + t * 3.8 - dispersion * 1.5);
        const shimmer = 0.86 + 0.09 * shimmerA + 0.05 * shimmerB;

        // Compute absorption troughs & emission peaks from planetary elements
        let absorption = 0;
        let emission = 0;

        if (returnReadiness > 0.04) {
          for (const line of planet.spectralLines) {
            const effectiveWidth = line.widthNm * (0.85 + 0.35 * dispersion);
            const dist = Math.abs(wl - line.wavelengthNm);
            if (dist < effectiveWidth * 2.2) {
              const profile = Math.exp(-(dist * dist) / (2 * effectiveWidth * effectiveWidth * 0.45));
              if (line.kind === 'absorption') {
                absorption = Math.max(absorption, profile * line.intensity * returnReadiness);
              } else {
                emission = Math.max(emission, profile * line.intensity * returnReadiness);
              }
            }
          }
        }

        const flux = Math.max(
          0.03,
          Math.min(1.45, continuumStrength * shimmer * (1 - absorption * 0.88) + emission * 0.52),
        );

        const cr = Math.min(255, Math.round(r * flux + emission * 55));
        const cg = Math.min(255, Math.round(g * flux + emission * 55));
        const cb = Math.min(255, Math.round(b * flux + emission * 55));

        // Vertical gradient inside the spectrum ribbon for silky optical depth
        const vGrad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight);
        vGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.28)`);
        vGrad.addColorStop(0.22, `rgba(${cr}, ${cg}, ${cb}, 0.94)`);
        vGrad.addColorStop(0.5, `rgba(${Math.min(255, cr + 24)}, ${Math.min(255, cg + 24)}, ${Math.min(255, cb + 24)}, 1)`);
        vGrad.addColorStop(0.78, `rgba(${cr}, ${cg}, ${cb}, 0.94)`);
        vGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.24)`);

        ctx.fillStyle = vGrad;
        ctx.fillRect(x, bandTop, step, bandHeight);
      }

      // Draw crisp markers for spectral lines
      if (returnReadiness > 0.05) {
        for (const line of planet.spectralLines) {
          const lx = ((line.wavelengthNm - MIN_WL) / (MAX_WL - MIN_WL)) * width;
          const isHighlighted =
            highlightedWavelengthNm !== null &&
            Math.abs(highlightedWavelengthNm - line.wavelengthNm) < 2.0;

          if (line.kind === 'absorption') {
            ctx.fillStyle = isHighlighted
              ? 'rgba(255, 255, 255, 0.95)'
              : `rgba(4, 6, 12, ${0.72 * returnReadiness})`;
            ctx.fillRect(lx - (isHighlighted ? 1.5 : 1), bandTop, isHighlighted ? 3 : 2, bandHeight);
          } else {
            ctx.fillStyle = isHighlighted
              ? 'rgba(255, 255, 255, 1)'
              : `rgba(255, 255, 255, ${0.65 * returnReadiness})`;
            ctx.fillRect(lx - (isHighlighted ? 1.5 : 0.75), bandTop - 2, isHighlighted ? 3 : 1.5, bandHeight + 4);
          }

          if (isHighlighted) {
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lx, 0);
            ctx.lineTo(lx, height);
            ctx.stroke();
          }
        }
      }

      // Hover crosshair
      if (probeWl !== null) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(probeX, 0);
        ctx.lineTo(probeX, height);
        ctx.stroke();
      }

      ctx.restore();

      if (!paused && !prefersReducedMotion) {
        animId = requestAnimationFrame(renderFrame);
      }
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [
    planet,
    birthProgress,
    bendStrength,
    dispersion,
    highlightedWavelengthNm,
    probeWl,
    probeX,
    paused,
    returnReadiness,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const wl = MIN_WL + (x / rect.width) * (MAX_WL - MIN_WL);
    setProbeX(x);
    setProbeWl(wl);

    // Snap highlight to nearby spectral line
    let matched: number | null = null;
    let bestDist = 11;
    for (const line of planet.spectralLines) {
      const d = Math.abs(line.wavelengthNm - wl);
      if (d < bestDist) {
        bestDist = d;
        matched = line.wavelengthNm;
      }
    }
    onHighlightWavelength(matched);
  };

  const handlePointerLeave = () => {
    setProbeWl(null);
    onHighlightWavelength(null);
  };

  const activeWl = probeWl ?? highlightedWavelengthNm;

  return (
    <div className="w-full select-none">
      {/* Top spectral telemetry line */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <span className="font-medium text-slate-100">
            {planet.name} Return Spectrum
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono-tabular text-slate-400">
            {returnReadiness > 0.25
              ? `Deflection ${planet.deflectionArcsec.toFixed(2)}″ · n = ${planet.refractiveIndex.toFixed(6)}`
              : 'Continuum warming — advance stage to 04. Return Spectra to resolve planetary lines'}
          </span>
        </div>

        <div className="font-mono-tabular text-slate-300 flex items-center gap-2">
          {nearestLine ? (
            <>
              <span
                className="inline-block w-2.5 h-2.5 rounded-xs border border-white/25"
                style={{ backgroundColor: wavelengthToHex(nearestLine.wavelengthNm) }}
              />
              <span className="text-slate-100 font-medium">
                {nearestLine.elementSymbol}
              </span>
              <span className="text-slate-400">
                {nearestLine.wavelengthNm.toFixed(1)} nm
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400">
                {nearestLine.transitionLabel} ({nearestLine.energyEv.toFixed(2)} eV)
              </span>
            </>
          ) : activeWl !== null ? (
            <span className="text-slate-300">
              Probe: {activeWl.toFixed(1)} nm
            </span>
          ) : (
            <span className="text-slate-500">
              Hover spectrum or select element below to isolate wavelength
            </span>
          )}
        </div>
      </div>

      {/* Shimmering Canvas Spectrum */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full h-[76px] rounded-md border border-white/12 bg-[#04060c] overflow-hidden cursor-crosshair"
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {/* Calibrated Wavelength Axis */}
      <div className="relative h-5 mt-1 text-[11px] font-mono-tabular text-slate-400">
        {TICKS.map((tick) => {
          const leftPct = ((tick - MIN_WL) / (MAX_WL - MIN_WL)) * 100;
          return (
            <div
              key={tick}
              style={{ left: `${leftPct}%` }}
              className="absolute -translate-x-1/2 flex flex-col items-center"
            >
              <span className="w-px h-1 bg-slate-600 mb-0.5" />
              <span>{tick}</span>
            </div>
          );
        })}
        <span className="absolute right-0 bottom-0 text-slate-500">nm</span>
      </div>
    </div>
  );
};
