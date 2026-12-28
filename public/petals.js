'use strict';

/* Fire-colored sakura petals drifting down behind the app. Light, self-contained, and
   paused when the tab is hidden or the user prefers reduced motion. */
(function () {
  const canvas = document.getElementById('petals');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let w = 0;
  let h = 0;
  let dpr = 1;
  function resize() {
    // Cap at 1.5: a 2x canvas on a phone doubles the fill cost for no visible gain here.
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.width = Math.floor(window.innerWidth * dpr);
    h = canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // Ember palette: gold core → warm orange → deep FUZZY red.
  const COLORS = [
    ['#ffe8a3', '#ff7a18'],
    ['#ffd765', '#d81f2a'],
    ['#ffb347', '#9c0f18'],
  ];
  const COUNT = Math.max(6, Math.min(10, Math.round(window.innerWidth / 60)));
  const rnd = (a, b) => a + Math.random() * (b - a);

  function spawn(top) {
    const c = COLORS[(Math.random() * COLORS.length) | 0];
    return {
      x: rnd(0, w),
      y: top ? rnd(-h * 0.4, -20) : rnd(-h, h),
      size: rnd(7, 15) * dpr,
      speed: rnd(0.35, 1.15) * dpr,
      sway: rnd(0.5, 1.7),
      swaySpeed: rnd(0.007, 0.018),
      phase: rnd(0, Math.PI * 2),
      angle: rnd(0, Math.PI * 2),
      spin: rnd(-0.018, 0.018),
      c0: c[0],
      c1: c[1],
      alpha: rnd(0.35, 0.8),
    };
  }

  let petals = Array.from({ length: COUNT }, () => spawn(false));

  function draw(p) {
    const s = p.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.globalAlpha = p.alpha;
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, p.c0);
    g.addColorStop(1, p.c1);
    ctx.fillStyle = g;
    // No shadowBlur: per-petal canvas blur is the single most expensive op on mobile GPUs.
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.78, -s * 0.6, s * 0.52, s * 0.62, 0, s);
    ctx.bezierCurveTo(-s * 0.52, s * 0.62, -s * 0.78, -s * 0.6, 0, -s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  let last = performance.now();
  let drawn = last;
  let raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // Cap the canvas to ~30fps: at 60fps the extra repaints buy nothing visible but cost phone battery and frames.
    if (now - drawn < 30) return;
    const dt = Math.min(3.5, (now - last) / 16.67);
    last = now;
    drawn = now;
    ctx.clearRect(0, 0, w, h);
    for (const p of petals) {
      p.phase += p.swaySpeed * dt;
      p.y += p.speed * dt;
      p.x += Math.sin(p.phase) * p.sway * dpr * dt;
      p.angle += p.spin * dt;
      if (p.y - p.size > h) Object.assign(p, spawn(true));
      draw(p);
    }
  }

  if (reduce) {
    for (const p of petals) draw(p);
    return;
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
})();
