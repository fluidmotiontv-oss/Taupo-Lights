import React from 'react';
import { X } from 'lucide-react';
import {
  COSMIC_STAGES,
  CosmicStageId,
  PLANETS,
  PlanetProfile,
  wavelengthToHex,
} from '../data/cosmos';

interface FieldGuideDrawerProps {
  open: boolean;
  onClose: () => void;
  activeStageId: CosmicStageId;
  onSelectStage: (stageId: CosmicStageId) => void;
  selectedPlanet: PlanetProfile;
  onSelectPlanet: (planetId: string) => void;
}

export const FieldGuideDrawer: React.FC<FieldGuideDrawerProps> = ({
  open,
  onClose,
  activeStageId,
  onSelectStage,
  selectedPlanet,
  onSelectPlanet,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Taupo Observatory Field Guide"
    >
      <div className="w-full max-w-xl h-full bg-[#080b14] border-l border-white/12 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl text-slate-100 font-semibold">
              Taupo, the Star Maker
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Stellar Genesis · Return-Light Refraction · Elemental Spectroscopy
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-md border border-white/12 text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
            aria-label="Close Field Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7 text-sm text-slate-300 leading-relaxed">
          {/* Section 1: Stellar Birth */}
          <section>
            <h3 className="text-xs font-mono-tabular text-amber-400 tracking-wide mb-2">
              I. How the Stars Were Born
            </h3>
            <p className="text-slate-300 mb-4">
              Before light existed in this sector, Taupo began as a cold, dark molecular
              cloud of hydrogen, helium, and ancient silicate grains at 18 Kelvin. Under
              gravitational collapse, angular momentum flattened the infall into a
              Keplerian disk while core compression ignited proton-proton fusion,
              radiating visible starlight across the newborn planetary nursery.
            </p>
            <div className="space-y-3 border-t border-white/10 pt-3">
              {COSMIC_STAGES.map((stage) => {
                const isActive = stage.id === activeStageId;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      onSelectStage(stage.id);
                      onClose();
                    }}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/10 border-amber-400/45'
                        : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">
                        {stage.index} {stage.label}
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-400">
                        {stage.epochLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5">{stage.mechanism}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 2: Return-Light Spectroscopy */}
          <section className="border-t border-white/10 pt-5">
            <h3 className="text-xs font-mono-tabular text-amber-400 tracking-wide mb-2">
              II. Light Bending Back to the Source
            </h3>
            <p className="text-slate-300 mb-3">
              When Taupo’s white-gold starlight grazes an orbiting planet’s atmosphere
              and gravitational field, refractive gradients curve the beam around the
              planetary limb and return it toward Taupo’s optical prism ring.
            </p>
            <p className="text-slate-400 text-xs leading-relaxed">
              Because shorter blue-violet wavelengths bend more sharply than longer red
              wavelengths, the returning beam fans apart into a shimmering rainbow. Each
              element inside the planet’s sky absorbs or re-emits photons at exact
              quantum energies—leaving bright needles and dark Fraunhofer troughs that
              reveal what the world is made of.
            </p>
          </section>

          {/* Section 3: Worlds Sculpted by Taupo */}
          <section className="border-t border-white/10 pt-5">
            <h3 className="text-xs font-mono-tabular text-amber-400 tracking-wide mb-3">
              III. Planetary Spectral Signatures
            </h3>
            <div className="space-y-2.5">
              {PLANETS.map((planet) => {
                const isSelected = planet.id === selectedPlanet.id;
                return (
                  <button
                    key={planet.id}
                    type="button"
                    onClick={() => {
                      onSelectPlanet(planet.id);
                      onClose();
                    }}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.06] border-amber-400/50'
                        : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">
                        {planet.name}
                        <span className="text-slate-400 font-normal ml-2 text-xs">
                          · {planet.classification}
                        </span>
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-400">
                        {planet.orbitAu.toFixed(2)} AU · {planet.temperatureK} K
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5">
                      {planet.spectrumNotes}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs font-mono-tabular text-slate-300">
                      {planet.composition.map((el) => (
                        <span key={el.symbol} className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-xs inline-block"
                            style={{
                              backgroundColor: wavelengthToHex(el.primaryWavelengthNm),
                            }}
                          />
                          <span>
                            {el.symbol} {el.percentage.toFixed(1)}%
                          </span>
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
