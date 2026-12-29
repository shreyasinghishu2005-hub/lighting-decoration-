import { useEffect, useRef } from "react";

const DIWALI_FESTIVAL_COLORS = [
  [255, 198, 92],   // Warm tungsten gold
  [255, 149, 42],   // Marigold orange
  [255, 224, 138],  // Diya flame ivory
  [239, 98, 54],    // Terracotta saffron
  [251, 191, 36],   // Amber brass
];

const RGB_FESTIVAL_SWATCHES = [
  [255, 179, 71],   // Warm tungsten gold
  [16, 185, 129],   // Emerald festive green
  [245, 158, 11],   // Marigold amber
  [239, 68, 68],    // Festive crimson
  [253, 224, 71],   // Saffron yellow
  [56, 189, 248],   // Crisp sky accent
];

/**
 * Diwali Night Lighting Canvas:
 * Renders cascading top jhalar fairy-light curtains, drifting warm Diwali sky-lantern bokeh,
 * and an architectural roofline/diya silhouette reacting live to SmartGlow endpoints & modes.
 */
export default function LightingBackdrop({
  activeCount = 120,
  installedCount = 200,
  mode = "NORMAL",
  emergencyOff = false,
  zones = [],
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ activeCount, installedCount, mode, emergencyOff, zones });

  useEffect(() => {
    stateRef.current = { activeCount, installedCount, mode, emergencyOff, zones };
  }, [activeCount, installedCount, mode, emergencyOff, zones]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    let animId = 0;

    // Distant night stars
    const stars = Array.from({ length: 55 }, (_, i) => ({
      x: ((i * 37 + 13) % 100) / 100,
      y: ((i * 23 + 5) % 62) / 100,
      r: 0.6 + (i % 3) * 0.45,
      twinkle: i * 1.1,
    }));

    // Floating warm Diwali lantern / diya bokeh orbs
    const lanterns = Array.from({ length: 28 }, (_, i) => ({
      xNorm: ((i * 29 + 7) % 100) / 100,
      yBase: ((i * 41 + 19) % 100) / 100,
      speed: 0.008 + (i % 5) * 0.003,
      swayPhase: i * 0.9,
      size: 2.8 + (i % 4) * 1.8,
      colorIdx: i % DIWALI_FESTIVAL_COLORS.length,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const drawGlowBulb = (x, y, r, g, b, intensity, haloR = 34, coreR = 2.6) => {
      const grad = ctx.createRadialGradient(x, y, 0.4, x, y, haloR);
      grad.addColorStop(0, `rgba(255, 248, 224, ${Math.min(1, 0.95 * intensity)})`);
      grad.addColorStop(0.2, `rgba(${r}, ${g}, ${b}, ${Math.min(1, 0.62 * intensity)})`);
      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${Math.min(1, 0.18 * intensity)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 250, 232, ${Math.min(1, 0.98 * intensity)})`;
      ctx.beginPath();
      ctx.arc(x, y, coreR, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawFrame = (nowMs) => {
      const t = nowMs * 0.001;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { activeCount: active, installedCount: installed, mode: activeMode, emergencyOff: isEmg } =
        stateRef.current;

      const ratio = isEmg || installed <= 0 ? 0 : Math.max(0, Math.min(1, active / installed));
      const modeUpper = (activeMode || "NORMAL").toUpperCase();
      const dimFactor = modeUpper === "ENERGY_SAVING" ? 0.52 : modeUpper === "FESTIVAL" ? 1.25 : 1.0;

      // 1. Deep Diwali Night Sky Background
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#030306");
      sky.addColorStop(0.65, "#08070a");
      sky.addColorStop(1, ratio > 0.05 ? "#150d06" : "#050507");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle starlight
      for (const s of stars) {
        const alpha = 0.18 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.twinkle));
        ctx.fillStyle = `rgba(255, 238, 200, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Warm Diwali Horizon & Roofline Ambient Bloom
      if (ratio > 0.01) {
        const topWash = ctx.createRadialGradient(w * 0.5, 65, 20, w * 0.5, h * 0.2, w * 0.85);
        topWash.addColorStop(0, `rgba(255, 178, 64, ${0.22 * ratio * dimFactor})`);
        topWash.addColorStop(0.45, `rgba(217, 119, 6, ${0.1 * ratio * dimFactor})`);
        topWash.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = topWash;
        ctx.fillRect(0, 0, w, h);

        const groundGlow = ctx.createRadialGradient(w * 0.5, h, 30, w * 0.5, h * 0.92, w * 0.72);
        groundGlow.addColorStop(0, `rgba(245, 158, 11, ${0.18 * ratio * dimFactor})`);
        groundGlow.addColorStop(0.6, `rgba(180, 83, 9, ${0.07 * ratio * dimFactor})`);
        groundGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = groundGlow;
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Drifting Warm Diwali Sky Lanterns & Diya Bokeh Orbs
      const litLanterns = Math.round(lanterns.length * Math.max(ratio, 0));
      for (let i = 0; i < lanterns.length; i++) {
        if (i >= litLanterns || isEmg) continue;
        const ln = lanterns[i];
        const yCycle = (ln.yBase - t * ln.speed) % 1;
        const ly = (yCycle < 0 ? yCycle + 1 : yCycle) * h;
        const lx = ln.xNorm * w + Math.sin(t * 0.65 + ln.swayPhase) * 18;
        const flicker = 0.65 + 0.35 * Math.sin(t * 2.4 + ln.swayPhase);

        let [lr, lg, lb] = DIWALI_FESTIVAL_COLORS[ln.colorIdx];
        if (modeUpper === "RGB") {
          [lr, lg, lb] = RGB_FESTIVAL_SWATCHES[(i + Math.floor(t * 0.7)) % RGB_FESTIVAL_SWATCHES.length];
        }

        const orbR = ln.size * 11.5;
        const orbGrad = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, orbR);
        orbGrad.addColorStop(0, `rgba(255, 240, 195, ${0.6 * flicker * dimFactor})`);
        orbGrad.addColorStop(0.32, `rgba(${lr}, ${lg}, ${lb}, ${0.24 * flicker * dimFactor})`);
        orbGrad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0)`);
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(lx, ly, orbR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Cascading Diwali Jhalar (Fairy-Light Curtain) Across Top & Sides
      const jhalarCols = Math.max(18, Math.min(36, Math.floor(w / 46)));
      const anchorY = 66;
      const litCols = Math.round(jhalarCols * ratio);

      // Curved festoon wire across the top
      ctx.beginPath();
      ctx.strokeStyle = "rgba(218, 178, 115, 0.25)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        const px = u * w;
        const py = anchorY + Math.abs(Math.sin(u * Math.PI * 4)) * 28;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      for (let c = 0; c < jhalarCols; c++) {
        const u = (c + 0.5) / jhalarCols;
        const cx = u * w;
        const topY = anchorY + Math.abs(Math.sin(u * Math.PI * 4)) * 28;
        const isEdgeCurtain = u < 0.14 || u > 0.86;
        const dropLen = isEdgeCurtain
          ? h * (0.48 + (c % 3) * 0.14)
          : 70 + (c % 4) * 34;
        const bulbsInStrand = isEdgeCurtain ? 11 : 5;

        // Vertical wire strand
        ctx.beginPath();
        ctx.strokeStyle = "rgba(218, 178, 115, 0.12)";
        ctx.lineWidth = 0.85;
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx, topY + dropLen);
        ctx.stroke();

        const strandLit = c < litCols && !isEmg;
        for (let bIdx = 0; bIdx < bulbsInStrand; bIdx++) {
          const frac = bIdx / Math.max(1, bulbsInStrand - 1);
          const bx = cx + Math.sin(t * 0.9 + c + bIdx * 0.4) * 1.5;
          const by = topY + frac * dropLen;

          if (!strandLit) {
            ctx.fillStyle = "rgba(64, 68, 78, 0.42)";
            ctx.beginPath();
            ctx.arc(bx, by, 1.9, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          let [br, bg, bb] = DIWALI_FESTIVAL_COLORS[(c + bIdx) % DIWALI_FESTIVAL_COLORS.length];
          let pulse = 0.72 + 0.28 * Math.sin(t * 2.6 + c * 0.7 + bIdx * 1.1);

          if (modeUpper === "RGB") {
            [br, bg, bb] = RGB_FESTIVAL_SWATCHES[(c + bIdx + Math.floor(t * 1.5)) % RGB_FESTIVAL_SWATCHES.length];
          } else if (modeUpper === "CELEBRATION") {
            const wave = Math.sin(t * 5.0 - c * 0.55 - bIdx * 0.35);
            pulse = wave > 0.1 ? 1.25 : 0.28;
          }

          drawGlowBulb(
            bx,
            by,
            br,
            bg,
            bb,
            pulse * dimFactor,
            bIdx === 0 || bIdx === bulbsInStrand - 1 ? 40 : 28,
            2.3
          );
        }
      }

      // 5. Architectural Villa Parapet & Flickering Diyas Along Bottom Horizon
      const horizonY = h - 42;
      ctx.fillStyle = "rgba(4, 4, 7, 0.88)";
      ctx.fillRect(0, horizonY, w, 42);

      const diyaCount = Math.max(10, Math.floor(w / 95));
      const litDiyas = Math.round(diyaCount * ratio);
      for (let d = 0; d < diyaCount; d++) {
        const dx = ((d + 0.5) / diyaCount) * w;
        const dy = horizonY;

        // Clay diya base silhouette
        ctx.fillStyle = "#1c130d";
        ctx.beginPath();
        ctx.ellipse(dx, dy + 4, 8, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (d < litDiyas && !isEmg) {
          const flicker = 0.82 + 0.25 * Math.sin(t * 7.5 + d * 2.1);
          drawGlowBulb(dx, dy - 2, 255, 168, 52, flicker * dimFactor, 36, 2.8);
        }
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
