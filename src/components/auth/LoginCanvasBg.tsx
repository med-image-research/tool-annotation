'use client';

import { useEffect, useRef } from 'react';

const FRAME_INTERVAL = 1000 / 24;
const CONTOUR_COUNT = 7;

function drawContours(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsed: number
) {
  context.clearRect(0, 0, width, height);
  context.strokeStyle = 'rgba(3, 105, 161, 0.1)';
  context.lineWidth = 1;

  const driftX = Math.sin(elapsed / 14) * 12;
  const driftY = Math.cos(elapsed / 18) * 10;
  const spacing = Math.min(width, height) * 0.035;

  for (let index = 0; index < CONTOUR_COUNT; index++) {
    const offset = index * spacing;
    context.beginPath();
    context.moveTo(width * 0.52 + offset + driftX, -height * 0.15);
    context.bezierCurveTo(
      width * 0.58 + offset,
      height * 0.2 + driftY,
      width * 0.87 + offset,
      height * 0.18 + driftY,
      width * 1.1,
      height * 0.54 + offset
    );
    context.stroke();

    context.beginPath();
    context.moveTo(-width * 0.15, height * 0.46 + offset);
    context.bezierCurveTo(
      width * 0.12 + driftX,
      height * 0.84 + offset,
      width * 0.38 + driftX,
      height * 0.7 + offset,
      width * 0.46 + offset,
      height * 1.15
    );
    context.stroke();
  }
}

export function LoginCanvasBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animationId = 0;
    let width = 0;
    let height = 0;
    let elapsed = 0;
    let lastFrame = 0;

    const draw = () => drawContours(context, width, height, elapsed);

    const render = (now: number) => {
      if (now - lastFrame >= FRAME_INTERVAL) {
        elapsed +=
          lastFrame === 0 ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
        lastFrame = now;
        draw();
      }
      animationId = window.requestAnimationFrame(render);
    };

    const syncAnimation = () => {
      window.cancelAnimationFrame(animationId);
      lastFrame = 0;
      draw();
      if (!reducedMotion.matches && !document.hidden) {
        animationId = window.requestAnimationFrame(render);
      }
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      draw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    syncAnimation();
    document.addEventListener('visibilitychange', syncAnimation);
    reducedMotion.addEventListener('change', syncAnimation);

    return () => {
      window.cancelAnimationFrame(animationId);
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncAnimation);
      reducedMotion.removeEventListener('change', syncAnimation);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
      style={{
        background:
          'radial-gradient(ellipse at 85% 10%, #e3eff8 0%, transparent 55%), radial-gradient(ellipse at 10% 90%, #edf3f8 0%, transparent 50%)',
      }}
      aria-hidden="true"
    />
  );
}
