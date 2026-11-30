'use client';

import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  phase: number;
}

interface FloatingReticle {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  color: string;
  label: string;
  phase: number;
}

const COLORS = ['#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b'];

export function LoginCanvasBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const mouse = { x: width * 0.5, y: height * 0.5, active: false };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particleCount = Math.min(75, Math.max(36, Math.floor((width * height) / 22000)));
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.55,
      radius: 1.6 + Math.random() * 2.4,
      color: COLORS[i % COLORS.length],
      alpha: 0.45 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const reticles: FloatingReticle[] = [
      {
        x: width * 0.14,
        y: height * 0.22,
        w: 96,
        h: 74,
        vx: 0.18,
        vy: 0.12,
        color: '#06b6d4',
        label: 'RF1 · 96%',
        phase: 0.3,
      },
      {
        x: width * 0.78,
        y: height * 0.18,
        w: 112,
        h: 82,
        vx: -0.15,
        vy: 0.16,
        color: '#f43f5e',
        label: 'BẤT THƯỜNG',
        phase: 1.8,
      },
      {
        x: width * 0.72,
        y: height * 0.74,
        w: 88,
        h: 68,
        vx: -0.14,
        vy: -0.13,
        color: '#10b981',
        label: 'ĐỒNG THUẬN',
        phase: 3.1,
      },
      {
        x: width * 0.18,
        y: height * 0.76,
        w: 104,
        h: 72,
        vx: 0.16,
        vy: -0.11,
        color: '#8b5cf6',
        label: 'VX-005400',
        phase: 4.5,
      },
    ];

    const orbs = [
      { bx: 0.18, by: 0.22, r: 340, c: 'rgba(6, 182, 212, 0.24)', sx: 0.00045, sy: 0.00035 },
      { bx: 0.82, by: 0.25, r: 380, c: 'rgba(139, 92, 246, 0.22)', sx: 0.00035, sy: 0.0005 },
      { bx: 0.55, by: 0.82, r: 360, c: 'rgba(236, 72, 153, 0.18)', sx: 0.0005, sy: 0.0003 },
      { bx: 0.25, by: 0.78, r: 300, c: 'rgba(16, 185, 129, 0.18)', sx: 0.0004, sy: 0.00042 },
    ];

    const onPointerMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };
    const onPointerLeave = () => {
      mouse.active = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerleave', onPointerLeave);

    const drawCornerBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      color: string,
      label: string,
      alpha: number
    ) => {
      const cLen = 12;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.moveTo(x, y + cLen);
      ctx.lineTo(x, y);
      ctx.lineTo(x + cLen, y);
      ctx.moveTo(x + w - cLen, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + cLen);
      ctx.moveTo(x + w, y + h - cLen);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - cLen, y + h);
      ctx.moveTo(x + cLen, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - cLen);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * 0.12;
      ctx.fillRect(x, y, w, h);

      ctx.globalAlpha = alpha * 0.9;
      ctx.font = '600 10px monospace';
      ctx.fillText(label, x + 4, y - 6);
      ctx.restore();
    };

    const render = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#040814');
      bg.addColorStop(0.5, '#070d20');
      bg.addColorStop(1, '#0b081c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      for (const orb of orbs) {
        const ox = orb.bx * width + Math.sin(now * orb.sx) * 90;
        const oy = orb.by * height + Math.cos(now * orb.sy) * 70;
        const grad = ctx.createRadialGradient(ox, oy, 10, ox, oy, orb.r);
        grad.addColorStop(0, orb.c);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = 1;
      const gridSize = 48;
      for (let gx = 0; gx < width; gx += gridSize) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
      ctx.restore();

      const scanY = ((now * 0.055) % (height + 160)) - 80;
      const scanGrad = ctx.createLinearGradient(0, scanY - 45, 0, scanY + 45);
      scanGrad.addColorStop(0, 'rgba(6, 182, 212, 0)');
      scanGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
      scanGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, scanY - 45, width, 90);

      for (const rt of reticles) {
        rt.x += rt.vx;
        rt.y += rt.vy;
        if (rt.x < 24 || rt.x + rt.w > width - 24) rt.vx *= -1;
        if (rt.y < 24 || rt.y + rt.h > height - 24) rt.vy *= -1;
        const pulse = 0.22 + 0.14 * Math.sin(now * 0.002 + rt.phase);
        drawCornerBox(rt.x, rt.y, rt.w, rt.h, rt.color, rt.label, pulse);
      }

      if (mouse.active) {
        const mg = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 190);
        mg.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
        mg.addColorStop(0.6, 'rgba(168, 85, 247, 0.07)');
        mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 190, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        if (mouse.active) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 180 && dist > 1) {
            p.x += (dx / dist) * 0.25;
            p.y += (dy / dist) * 0.25;
          }
        }

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = Math.hypot(dx, dy);
          if (d < 135) {
            const lineAlpha = (1 - d / 135) * 0.28;
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = lineAlpha;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        const rPulse = p.radius + Math.sin(now * 0.003 + p.phase) * 0.6;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, rPulse), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}
