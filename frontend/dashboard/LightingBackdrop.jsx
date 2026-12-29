import { useEffect, useRef } from "react";

const RGB_FESTIVAL_SWATCHES = [
  [255, 179, 71],   // Warm tungsten gold
  [16, 185, 129],   // Emerald festive green
  [245, 158, 11],   // Marigold amber
  [239, 68, 68],    // Festive crimson
  [253, 224, 71],   // Saffron yellow
  [56, 189, 248],   // Crisp sky accent
];

/**
 * Live architectural & decorative lighting canvas rendered behind the console.
 * Dynamically responds to active light ratio, lighting mode, and Emergency OFF.
 */
export default function LightingBackdrop({
  activeCount = 120,
  installedCount = 200,
  mode = "NORMAL",
  emergencyOff = false,
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ activeCount, installedCount, mode, emergencyOff });

  useEffect(() => {
    stateRef.current = { activeCount, installedCount, mode, emergencyOff };
  }, [activeCount, installedCount, mode, emergencyOff]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    let animId = 0;

    // Pre-generate background ambient bokeh filaments across architectural facade
    const bokehNodes = Array.from({ length: 44 }, (_, idx) => ({
      xNorm: ((idx * 19 + 7) % 100) / 100,
      yNorm: 0.16 + ((idx * 31 + 11) % 78) / 100,
      radius: 2.2 + (idx % 4) * 1.4,
      phase: idx * 0.73,
      speed: 0.4 + (idx % 5) * 0.15,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const drawFrame = (nowMs) => {
      const t = nowMs * 0.001;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { activeCount: active, installedCount: installed, mode: activeMode, emergencyOff: isEmg } =
        stateRef.current;

      const ratio = isEmg || installed <= 0 ? 0 : Math.max(0, Math.min(1, active / installed));
      const modeUpper = (activeMode || "NORMAL").toUpperCase();
      const dimFactor = modeUpper === "ENERGY_SAVING" ? 0.52 : modeUpper === "FESTIVAL" ? 1.15 : 0.92;

      ctx.clearRect(0, 0, w, h);

      // Subtle architectural facade vertical rib glow
      if (ratio > 0.01) {
        const horizon = ctx.createRadialGradient(w * 0.5, 0, 20, w * 0.5, h * 0.12, w * 0.75);
        horizon.addColorStop(0, `rgba(255, 194, 92, ${0.14 * ratio * dimFactor})`);
        horizon.addColorStop(0.55, `rgba(217, 119, 6, ${0.06 * ratio * dimFactor})`);
        horizon.addColorStop(1, "rgba(7, 8, 10, 0)");
        ctx.fillStyle = horizon;
        ctx.fillRect(0, 0, w, h);
      }

      // Draw hanging catenary decorative festoon string along top cornice
      const bulbCount = Math.max(18, Math.min(42, Math.floor(w / 40)));
      const activeBulbs = Math.round(bulbCount * ratio);
      const sag = Math.min(54, h * 0.065);

      ctx.beginPath();
      ctx.strokeStyle = "rgba(180, 152, 108, 0.22)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const px = u * w;
        const py = 14 + Math.sin(u * Math.PI) * sag + Math.sin(u * Math.PI * 3) * 8;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Render each catenary bulb
      for (let i = 0; i < bulbCount; i++) {
        const u = (i + 0.5) / bulbCount;
        const bx = u * w;
        const by = 14 + Math.sin(u * Math.PI) * sag + Math.sin(u * Math.PI * 3) * 8;

        // Distribute lit bulbs deterministically to reflect active quantity
        const isBulbLit = i < activeBulbs;

        let r = 255;
        let g = 192;
        let b = 96;
        let pulse = 1.0;

        if (modeUpper === "RGB") {
          const swatch = RGB_FESTIVAL_SWATCHES[(i + Math.floor(t * 1.4)) % RGB_FESTIVAL_SWATCHES.length];
          [r, g, b] = swatch;
        } else if (modeUpper === "CELEBRATION") {
          const wave = Math.sin(t * 4.2 - i * 0.55);
          pulse = wave > 0 ? 1.15 : 0.35;
          g = wave > 0 ? 178 : 145;
        } else {
          pulse = 0.85 + 0.15 * Math.sin(t * 1.6 + i * 0.9);
        }

        if (isBulbLit && !isEmg) {
          const intensity = Math.min(1, pulse * dimFactor);
          const haloRadius = modeUpper === "FESTIVAL" ? 56 : 42;
          const halo = ctx.createRadialGradient(bx, by + 6, 1, bx, by + 6, haloRadius);
          halo.addColorStop(0, `rgba(255, 244, 214, ${0.85 * intensity})`);
          halo.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, ${0.42 * intensity})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(bx, by + 6, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          // Filament core
          ctx.fillStyle = `rgba(255, 248, 225, ${0.92 * intensity})`;
          ctx.beginPath();
          ctx.arc(bx, by + 6, 2.7, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Dark unlit glass envelope
          ctx.fillStyle = "rgba(58, 63, 74, 0.45)";
          ctx.beginPath();
          ctx.arc(bx, by + 6, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Render ambient architectural bokeh depth lights across facade/garden
      const activeBokeh = Math.round(bokehNodes.length * ratio);
      for (let i = 0; i < bokehNodes.length; i++) {
        if (i >= activeBokeh || isEmg) continue;
        const node = bokehNodes[i];
        const nx = node.xNorm * w;
        const ny = node.yNorm * h + Math.sin(t * 0.4 + node.phase) * 6;
        const shimmer = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * node.speed + node.phase));

        let br = 255;
        let bg = 178;
        let bb = 72;
        if (modeUpper === "RGB") {
          const swatch = RGB_FESTIVAL_SWATCHES[(i + Math.floor(t * 0.8)) % RGB_FESTIVAL_SWATCHES.length];
          [br, bg, bb] = swatch;
        }

        const glowR = node.radius * 9.5;
        const grad = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, glowR);
        grad.addColorStop(0, `rgba(255, 232, 179, ${0.38 * shimmer * dimFactor})`);
        grad.addColorStop(0.35, `rgba(${br}, ${bg}, ${bb}, ${0.14 * shimmer * dimFactor})`);
        grad.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(nx, ny, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(drawFrame);
    };

    animId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="sg-backdrop-canvas" aria-hidden="true" />
      <div className="sg-backdrop-vignette" aria-hidden="true" />
    </>
  );
}
