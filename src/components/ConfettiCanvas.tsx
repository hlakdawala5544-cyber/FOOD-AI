import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  shape: 'rect' | 'circle' | 'ribbon';
  gravity: number;
  drag: number;
  opacity: number;
}

const COLORS = [
  '#FDE047', // bright gold
  '#FFFFFF', // crisp white
  '#A7F3D0', // mint
  '#FEF08A', // lemon
  '#34D399', // emerald light
  '#F59E0B', // warm amber
  '#F472B6', // celebratory pink accent
];

export function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles: Particle[] = [];

    const spawnBurst = (originX: number, originY: number, count: number, spread: number, baseAngle: number) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spread;
        const speed = 7 + Math.random() * 11;
        const shapeRoll = Math.random();
        const shape: Particle['shape'] =
          shapeRoll < 0.45 ? 'rect' : shapeRoll < 0.75 ? 'ribbon' : 'circle';

        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: shape === 'circle' ? 4 + Math.random() * 5 : 6 + Math.random() * 8,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
          shape,
          gravity: 0.26 + Math.random() * 0.14,
          drag: 0.985,
          opacity: 1,
        });
      }
    };

    // Initial double-cannon celebration burst
    spawnBurst(width * 0.18, height * 0.75, 48, 0.95, -Math.PI * 0.36);
    spawnBurst(width * 0.82, height * 0.75, 48, 0.95, -Math.PI * 0.64);
    spawnBurst(width * 0.5, height * 0.28, 36, Math.PI * 1.4, -Math.PI * 0.5);

    // Secondary joyful shower shortly after
    const secondBurstTimer = window.setTimeout(() => {
      spawnBurst(width * 0.5, height * 0.12, 42, Math.PI * 0.9, Math.PI * 0.5);
    }, 520);

    const tick = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;

        if (p.y > height * 0.88) {
          p.opacity -= 0.025;
        }

        if (p.opacity <= 0 || p.y > height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size * 0.9, -p.size * 0.28, p.size * 1.8, p.size * 0.56);
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.72);
        }

        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(secondBurstTimer);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
    />
  );
}
