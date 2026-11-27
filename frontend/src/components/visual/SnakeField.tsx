import React, { useEffect, useRef } from 'react';

interface Point {
  x: number;
  y: number;
}

interface Snake {
  pts: Point[];
  angle: number;
  speed: number;
  seed: number;
  width: number;
  alpha: number;
}

/**
 * Canvas-rendered wandering "snakes" with tapered acid-yellow trails.
 * The lead snake loosely follows the cursor while it is over the canvas.
 */
export const SnakeField: React.FC<{ className?: string; count?: number }> = ({
  className,
  count = 3,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let raf = 0;
    let t = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const mouse = { x: 0, y: 0, active: false };
    const onMove = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = mouse.x >= 0 && mouse.x <= w && mouse.y >= 0 && mouse.y <= h;
    };
    window.addEventListener('mousemove', onMove);

    const snakes: Snake[] = Array.from({ length: count }, (_, i) => ({
      pts: Array.from({ length: 90 - i * 15 }, () => ({ x: w * (0.3 + 0.2 * i), y: h * 0.5 })),
      angle: i * 2.1,
      speed: 2.4 - i * 0.45,
      seed: i * 97.3,
      width: 3.2 - i * 0.9,
      alpha: 0.95 - i * 0.28,
    }));

    const step = () => {
      t += 0.008;
      ctx.clearRect(0, 0, w, h);

      snakes.forEach((s, si) => {
        const head = s.pts[0];
        let gx = w * 0.5 + Math.sin(t * 0.7 + s.seed) * w * 0.4 + Math.sin(t * 1.9 + s.seed * 2) * w * 0.07;
        let gy = h * 0.5 + Math.cos(t * 0.9 + s.seed) * h * 0.34 + Math.sin(t * 2.3 + s.seed) * h * 0.08;
        if (mouse.active && si === 0) {
          gx = gx * 0.35 + mouse.x * 0.65;
          gy = gy * 0.35 + mouse.y * 0.65;
        }

        const desired = Math.atan2(gy - head.y, gx - head.x);
        const diff = Math.atan2(Math.sin(desired - s.angle), Math.cos(desired - s.angle));
        s.angle += diff * 0.055;

        s.pts.unshift({ x: head.x + Math.cos(s.angle) * s.speed, y: head.y + Math.sin(s.angle) * s.speed });
        s.pts.pop();

        ctx.lineCap = 'round';
        for (let i = 0; i < s.pts.length - 1; i++) {
          const k = 1 - i / s.pts.length;
          ctx.strokeStyle = `rgba(212, 255, 63, ${s.alpha * k * k})`;
          ctx.lineWidth = s.width * k + 0.25;
          ctx.beginPath();
          ctx.moveTo(s.pts[i].x, s.pts[i].y);
          ctx.lineTo(s.pts[i + 1].x, s.pts[i + 1].y);
          ctx.stroke();
        }

        ctx.shadowColor = 'rgba(212, 255, 63, 0.9)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = `rgba(212, 255, 63, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.pts[0].x, s.pts[0].y, s.width * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    };

    if (reduceMotion) {
      for (let i = 0; i < 120; i++) step();
    } else {
      const loop = () => {
        step();
        raf = requestAnimationFrame(loop);
      };
      loop();
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
    };
  }, [count]);

  return <canvas ref={ref} className={className} />;
};
