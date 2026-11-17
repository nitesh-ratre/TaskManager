import { useEffect, useRef } from 'react';

function hexToRgb(hex) {
  const clean = (hex || '#16a34a').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mulberry32(seed) {
  let a = Math.floor(seed * 100000) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Interactive magnetic pixel-swarm background component.
 * Renders discrete grid-snapped square particles that flow toward (or away from)
 * a damped magnetic cursor attractor with velocity activation and radial falloff.
 */
export function PixelMagnet({
  width = '100%',
  height = '100%',
  className = '',
  style,
  children,
  count = 25,
  seed = 1,
  resolution = 100,
  flow = 'contract',
  speed = 1,
  spread = 1,
  sizeSpread = 1.5,
  falloff = 1.05,
  falloffCurve = 0.5,
  color = '#16a34a',
  hotColor = '#bbf7d0',
  backgroundColor = '#0a0a0a',
  blendMode = 'normal',
  opacity = 1,
  cursorInteraction = true,
  follow = 10.5,
  velocityActivation = true,
  velocityScale = 1.6,
  idleStrength = 0,
  decay = 1.2,
  dpr = 2,
  paused = false,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const baseRgb = hexToRgb(color);
    const hotRgb = hexToRgb(hotColor);

    const rand = mulberry32(seed);
    const particleCount = Math.max(1, Math.round(count));
    const particles = Array.from({ length: particleCount }, () => {
      const angle = rand() * Math.PI * 2;
      const phase = rand();
      const speedMult = 0.55 + rand() * 0.9;
      const radiusMult = 0.45 + rand() * 0.55;
      const sizeFactor = rand();
      const swirl = (rand() - 0.5) * 0.6;
      const jitterX = (rand() - 0.5) * 0.14;
      const jitterY = (rand() - 0.5) * 0.14;
      return { angle, phase, speedMult, radiusMult, sizeFactor, swirl, jitterX, jitterY };
    });

    let cw = container.clientWidth || window.innerWidth;
    let ch = container.clientHeight || window.innerHeight;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, dpr);

    function resize() {
      cw = container.clientWidth || window.innerWidth;
      ch = container.clientHeight || window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, dpr);
      canvas.width = Math.max(1, Math.floor(cw * pixelRatio));
      canvas.height = Math.max(1, Math.floor(ch * pixelRatio));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    // Attractor & pointer tracking state
    let targetX = cw * 0.5;
    let targetY = ch * 0.5;
    let attractorX = targetX;
    let attractorY = targetY;
    let prevPointerX = targetX;
    let prevPointerY = targetY;
    let hasPointerMoved = false;
    let strength = velocityActivation ? clamp(idleStrength, 0, 1) : 1;
    let pendingVelocity = 0;

    function handlePointerMove(e) {
      if (!cursorInteraction) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (!hasPointerMoved) {
        hasPointerMoved = true;
        prevPointerX = x;
        prevPointerY = y;
      }

      const dx = x - prevPointerX;
      const dy = y - prevPointerY;
      const dist = Math.hypot(dx, dy);
      pendingVelocity += dist;

      prevPointerX = x;
      prevPointerY = y;
      targetX = x;
      targetY = y;
    }

    function handlePointerLeave() {
      hasPointerMoved = false;
    }

    if (cursorInteraction) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    function render(now) {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (!paused && !prefersReducedMotion) {
        elapsed += dt * speed;
      }

      // Smooth magnetic follow
      const followAlpha = 1 - Math.exp(-Math.max(0.1, follow) * dt);
      attractorX += (targetX - attractorX) * followAlpha;
      attractorY += (targetY - attractorY) * followAlpha;

      // Velocity activation + decay
      if (velocityActivation) {
        const refLen = Math.max(240, ch * 0.5);
        const instSpeed = dt > 0 ? pendingVelocity / (refLen * dt) : 0;
        pendingVelocity = 0;

        const targetExcited = clamp(instSpeed / Math.max(0.05, velocityScale), 0, 1);
        const floorStrength = clamp(idleStrength, 0, 1);

        if (targetExcited > strength) {
          const riseAlpha = 1 - Math.exp(-14 * dt);
          strength += (targetExcited - strength) * riseAlpha;
        } else {
          const decayAlpha = Math.exp(-Math.max(0.05, decay) * dt);
          strength = floorStrength + (strength - floorStrength) * decayAlpha;
        }
      } else {
        strength = 1;
      }

      // Clear / background fill
      ctx.globalCompositeOperation = 'source-over';
      if (backgroundColor && backgroundColor !== 'transparent') {
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, cw, ch);
      } else {
        ctx.clearRect(0, 0, cw, ch);
      }

      if (strength > 0.005 && opacity > 0.005) {
        const res = Math.max(10, resolution);
        const cell = Math.max(2, ch / res);
        const maxRadius = Math.max(80, ch * 0.5 * spread);
        const falloffRadius = Math.max(1, maxRadius * Math.max(0.1, falloff));
        const isExpand = flow === 'expand';

        ctx.globalCompositeOperation = blendMode === 'additive' ? 'lighter' : 'source-over';

        // Velocity drag offset gives trailing tail feel behind fast cursor movement
        const lagX = targetX - attractorX;
        const lagY = targetY - attractorY;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const t = (p.phase + elapsed * 0.55 * p.speedMult) % 1;

          // Contract: outer -> core (accelerating inward); Expand: core -> outer
          const progress = isExpand ? t : 1 - t;
          const easedRadius = Math.pow(progress, 1.35) * maxRadius * p.radiusMult;

          // Subtle orbital drift + cursor trailing
          const angle = p.angle + p.swirl * t * Math.PI;
          const trailFactor = isExpand ? t * 0.45 : (1 - t) * 0.45;
          const rawX =
            attractorX +
            Math.cos(angle) * easedRadius +
            p.jitterX * maxRadius * progress -
            lagX * trailFactor;
          const rawY =
            attractorY +
            Math.sin(angle) * easedRadius +
            p.jitterY * maxRadius * progress -
            lagY * trailFactor;

          // Discrete pixel grid snapping
          const snapX = Math.round(rawX / cell) * cell;
          const snapY = Math.round(rawY / cell) * cell;

          // Square size scaled by sizeSpread + subtle core emphasis
          const cellsWide = Math.max(
            1,
            Math.round(1 + p.sizeFactor * sizeSpread * (0.65 + 0.55 * strength))
          );
          const sqSize = Math.round(cellsWide * cell);

          // Radial falloff + smooth birth/death envelope
          const distFromCenter = Math.hypot(rawX - attractorX, rawY - attractorY);
          const normDist = clamp(distFromCenter / falloffRadius, 0, 1);
          const radialAlpha = Math.pow(1 - normDist, Math.max(0.05, falloffCurve));
          const lifecycleFade = Math.sin(t * Math.PI);
          const alpha = clamp(radialAlpha * lifecycleFade * strength * opacity, 0, 1);

          if (alpha <= 0.01) continue;

          // Heat color: faster / closer to core -> hotColor
          const heat = clamp((1 - normDist) * 0.65 + strength * 0.45 * p.speedMult - 0.15, 0, 1);
          const r = Math.round(baseRgb.r + (hotRgb.r - baseRgb.r) * heat);
          const g = Math.round(baseRgb.g + (hotRgb.g - baseRgb.g) * heat);
          const b = Math.round(baseRgb.b + (hotRgb.b - baseRgb.b) * heat);

          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
          ctx.fillRect(
            Math.round(snapX - sqSize * 0.5),
            Math.round(snapY - sqSize * 0.5),
            sqSize,
            sqSize
          );
        }
      }

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (cursorInteraction) {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerleave', handlePointerLeave);
      }
    };
  }, [
    count,
    seed,
    resolution,
    flow,
    speed,
    spread,
    sizeSpread,
    falloff,
    falloffCurve,
    color,
    hotColor,
    backgroundColor,
    blendMode,
    opacity,
    cursorInteraction,
    follow,
    velocityActivation,
    velocityScale,
    idleStrength,
    decay,
    dpr,
    paused,
  ]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: 'relative',
        width,
        height,
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 0,
          display: 'block',
        }}
      />
      {children}
    </div>
  );
}
