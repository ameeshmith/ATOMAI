import React, { useEffect, useRef } from 'react';

/**
 * Global cursor layer: a soft acid spotlight that lags behind the pointer
 * plus a short fading trail. Sits behind content, so glass panels blur it.
 */
export const CursorFX: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (coarse || reduce) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let raf = 0;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const target = { x: w / 2, y: h / 2 };
    const glow = { x: w / 2, y: h / 2 };
    const trail: { x: number; y: number; life: number }[] = [];
    let visible = false;

    const onMove = (e: MouseEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      visible = true;
      trail.unshift({ x: e.clientX, y: e.clientY, life: 1 });
      if (trail.length > 40) trail.pop();
    };
    const onLeave = () => {
      visible = false;
    };
    window.addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', onLeave);

    const loop = () => {
      ctx.clearRect(0, 0, w, h);

      glow.x += (target.x - glow.x) * 0.08;
      glow.y += (target.y - glow.y) * 0.08;

      if (visible) {
        const g = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 380);
        g.addColorStop(0, 'rgba(212, 255, 63, 0.075)');
        g.addColorStop(0.45, 'rgba(212, 255, 63, 0.025)');
        g.addColorStop(1, 'rgba(212, 255, 63, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.lineCap = 'round';
      for (let i = 0; i < trail.length - 1; i++) {
        const p = trail[i];
        const q = trail[i + 1];
        p.life -= 0.035;
        if (p.life <= 0) continue;
        ctx.strokeStyle = `rgba(212, 255, 63, ${p.life * 0.55})`;
        ctx.lineWidth = p.life * 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      while (trail.length && trail[trail.length - 1].life <= 0) trail.pop();

      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-screen w-screen" />;
};
