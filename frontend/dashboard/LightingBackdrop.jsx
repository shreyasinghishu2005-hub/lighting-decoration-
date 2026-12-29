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

      // Subtle architectural facade warm light wash
      if (ratio > 0.01) {
        const horizon = ctx.createRadialGradient(w * 0.5, 58, 20, w * 0.5, h * 0.24, w * 0.78);
        horizon.addColorStop(0, `rgba(255, 190, 86, ${0.18 * ratio * dimFactor})`);
        horizon.addColorStop(0.5, `rgba(217, 119, 6, ${0.08 * ratio * dimFactor})`);
        horizon.addColorStop(1, "rgba(7, 8, 10, 0)");
        ctx.fillStyle = horizon;
        ctx.fillRect(0, 0, w, h);
      }

      // Draw hanging catenary decorative festoon string below topbar so bulbs are clearly visible
      const bulbCount = Math.max(20, Math.min(44, Math.floor(w / 36)));
      const activeBulbs = Math.round(bulbCount * ratio);
      const topAnchor = 72;
      const sag = Math.min(62, h * 0.075);

      ctx.beginPath();
      ctx.strokeStyle = "rgba(215, 178, 120, 0.28)";
      ctx.lineWidth = 1.25;
      for (let i = 0; i <= 72; i++) {
        const u = i / 72;
        const px = u * w;
        const py = topAnchor + Math.sin(u * Math.PI) * sag + Math.sin(u * Math.PI * 4) * 10;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Render each catenary bulb
      for (let i = 0; i < bulbCount; i++) {
        const u = (i + 0.5) / bulbCount;
        const bx = u * w;
        const by = topAnchor + Math.sin(u * Math.PI) * sag + Math.sin(u * Math.PI * 4) * 10;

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
          pulse = wave > 0 ? 1.2 : 0.35;
          g = wave > 0 ? 178 : 145;
        } else {
          pulse = 0.86 + 0.14 * Math.sin(t * 1.6 + i * 0.9);
        }

        if (isBulbLit && !isEmg) {
          const intensity = Math.min(1.1, pulse * dimFactor);
          const haloRadius = modeUpper === "FESTIVAL" ? 68 : 50;
          const halo = ctx.createRadialGradient(bx, by + 7, 1, bx, by + 7, haloRadius);
          halo.addColorStop(0, `rgba(255, 246, 220, ${0.9 * intensity})`);
          halo.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, ${0.48 * intensity})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(bx, by + 7, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          // Filament core
          ctx.fillStyle = `rgba(255, 249, 230, ${0.95 * intensity})`;
          ctx.beginPath();
          ctx.arc(bx, by + 7, 3.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Dark unlit glass envelope
          ctx.fillStyle = "rgba(62, 68, 79, 0.5)";
          ctx.beginPath();
          ctx.arc(bx, by + 7, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Vertical architectural fairy-light strands along left and right perimeter
      const strandOffsets = [0.02, 0.05, 0.95, 0.98];
      strandOffsets.forEach((xNorm, sIdx) => {
        const sx = xNorm * w;
        ctx.beginPath();
        ctx.strokeStyle = "rgba(215, 178, 120, 0.14)";
        ctx.lineWidth = 1;
        ctx.moveTo(sx, topAnchor);
        ctx.lineTo(sx, h * 0.92);
        ctx.stroke();

        const drops = 9;
        for (let d = 0; d < drops; d++) {
          const dy = topAnchor + 36 + d * ((h * 0.84 - topAnchor) / drops);
          const idxGlobal = sIdx * drops + d;
          if (idxGlobal >= Math.round(strandOffsets.length * drops * ratio) || isEmg) continue;

          const shimmer = 0.65 + 0.35 * Math.sin(t * 2.1 + d * 0.8 + sIdx);
          let sr = 255;
          let sg = 186;
          let sb = 82;
          if (modeUpper === "RGB") {
            [sr, sg, sb] = RGB_FESTIVAL_SWATCHES[(idxGlobal + Math.floor(t)) % RGB_FESTIVAL_SWATCHES.length];
          }
          const glow = ctx.createRadialGradient(sx, dy, 0.5, sx, dy, 30);
          glow.addColorStop(0, `rgba(255, 242, 204, ${0.75 * shimmer * dimFactor})`);
          glow.addColorStop(0.35, `rgba(${sr}, ${sg}, ${sb}, ${0.28 * shimmer * dimFactor})`);
          glow.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, dy, 30, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Render ambient architectural bokeh depth lights across facade/garden
      const activeBokeh = Math.round(bokehNodes.length * ratio);
      for (let i = 0; i < bokehNodes.length; i++) {
        if (i >= activeBokeh || isEmg) continue;
        const node = bokehNodes[i];
        const nx = node.xNorm * w;
        const ny = node.yNorm * h + Math.sin(t * 0.4 + node.phase) * 6;
        const shimmer = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(t * node.speed + node.phase));

        let br = 255;
        let bg = 178;
        let bb = 72;
        if (modeUpper === "RGB") {
          const swatch = RGB_FESTIVAL_SWATCHES[(i + Math.floor(t * 0.8)) % RGB_FESTIVAL_SWATCHES.length];
          [br, bg, bb] = swatch;
        }

        const glowR = node.radius * 12;
        const grad = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, glowR);
        grad.addColorStop(0, `rgba(255, 236, 188, ${0.46 * shimmer * dimFactor})`);
        grad.addColorStop(0.38, `rgba(${br}, ${bg}, ${bb}, ${0.18 * shimmer * dimFactor})`);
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
