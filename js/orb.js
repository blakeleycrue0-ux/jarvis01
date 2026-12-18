// The Jarvis presence: a restrained monochrome ring of ticks that breathes when idle,
// swells when listening, rotates while thinking and ripples while speaking.

import { voice } from './voice.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountOrb(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, amp = 0.3, spin = 0, raf;
  const t0 = performance.now();

  const fit = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fit();
  const ro = new ResizeObserver(fit); ro.observe(canvas);

  const N = 120;
  function frame(now) {
    if (!canvas.isConnected) { ro.disconnect(); return; }
    const t = (now - t0) / 1000;
    const state = voice.state;
    const target = { idle: 0.28, standby: 0.5, listening: 1.5, thinking: 0.7, speaking: 2.0 }[state] ?? 0.3;
    amp += (target - amp) * 0.06;
    spin += (state === 'thinking' ? 0.035 : state === 'idle' ? 0.002 : 0.008) * (REDUCED ? 0 : 1);

    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.3;
    const live = state === 'listening' || state === 'speaking';
    const jitter = live ? (0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 5.3)) : 1;

    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + spin;
      const n = Math.abs(Math.sin(a * 3 + t * 1.3) * 0.5 + Math.sin(a * 7 - t * 2.1) * 0.3 + Math.sin(a * 13 + t * 3.1) * 0.2);
      const len = 3 + amp * jitter * (R * 0.34) * n * (REDUCED ? 0.3 : 1);
      const alpha = 0.22 + Math.min(0.7, n * amp * 0.55);
      ctx.strokeStyle = `rgba(240,240,242,${alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
      ctx.stroke();
    }

    // inner hairline ring
    ctx.strokeStyle = 'rgba(240,240,242,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R - 9, 0, Math.PI * 2); ctx.stroke();

    // thinking arc
    if (state === 'thinking') {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, R - 9, t * 3, t * 3 + Math.PI * 0.55); ctx.stroke();
    }

    // core
    const breathe = 1 + Math.sin(t * (state === 'idle' ? 1.2 : 3)) * (state === 'idle' ? 0.05 : 0.1);
    const cr = R * 0.2 * breathe * (1 + amp * 0.06);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr * 2.4);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, cr * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f4f5';
    ctx.beginPath(); ctx.arc(cx, cy, cr * 0.55, 0, Math.PI * 2); ctx.fill();

    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
