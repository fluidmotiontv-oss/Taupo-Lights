import React, { useEffect, useRef } from 'react';
import { PLANETS, PlanetProfile, wavelengthToRgb } from '../data/cosmos';

interface CanvasFallbackProps {
  birthProgress: number;
  selectedPlanet: PlanetProfile;
  bendStrength: number;
  paused: boolean;
}

export const CanvasFallback: React.FC<CanvasFallbackProps> = ({
  birthProgress,
  selectedPlanet,
  bendStrength,
  paused,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const draw = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      if (!paused) t += 0.016;

      ctx.fillStyle = '#05070e';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.34;
      const cy = h * 0.45;

      // Taupo star glow
      const starR = 26 + birthProgress * 28;
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, starR * 4.5);
      glow.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
      glow.addColorStop(0.25, 'rgba(245, 158, 11, 0.55)');
      glow.addColorStop(0.65, 'rgba(56, 189, 248, 0.14)');
      glow.addColorStop(1, 'rgba(5, 7, 14, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, starR * 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Selected planet
      const px = w * 0.68;
      const py = cy + Math.sin(t * 0.5) * 18;
      const pr = 18 + selectedPlanet.radiusScene * 12;

      // Bending spectral return arcs
      if (birthProgress > 0.65) {
        const wavelengths = [410, 460, 500, 540, 588, 630, 685];
        wavelengths.forEach((wl, idx) => {
          const [r, g, b] = wavelengthToRgb(wl);
          const spread = (idx - 3) * 14 * bendStrength;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.72)`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px, py - pr * 0.9);
          ctx.bezierCurveTo(
            (cx + px) * 0.55,
            cy - 95 - spread,
            (cx + px) * 0.42,
            cy - 65 - spread * 0.6,
            cx + starR * 1.15,
            cy - 8 - spread * 0.12,
          );
          ctx.stroke();
        });
      }

      // Planet orb
      const pGrad = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, 2, px, py, pr);
      pGrad.addColorStop(0, selectedPlanet.surfaceSecondary);
      pGrad.addColorStop(0.6, selectedPlanet.surfacePrimary);
      pGrad.addColorStop(1, selectedPlanet.surfaceAccent);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = selectedPlanet.atmosphereColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, pr + 3, 0, Math.PI * 2);
      ctx.stroke();

      // Other orbital markers
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      PLANETS.forEach((p, idx) => {
        if (p.id === selectedPlanet.id) return;
        const ox = cx + 90 + idx * 46;
        const oy = cy + Math.cos(t * 0.3 + idx) * 28;
        ctx.beginPath();
        ctx.arc(ox, oy, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [birthProgress, selectedPlanet, bendStrength, paused]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block"
      aria-label="2D Observatory fallback visualization"
    />
  );
};
