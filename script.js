(() => {
  const canvas = document.getElementById("particle-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: true });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const smallScreen = window.matchMedia("(max-width: 700px)").matches;
  const particles = [];
  let width = 0, height = 0, frame = 0, dpr = 1;
  const count = reduceMotion ? 0 : (smallScreen ? 20 : 42);
  const pointer = { x: -1000, y: -1000 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth; height = window.innerHeight;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px"; canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function seed() {
    particles.length = 0;
    for (let i = 0; i < count; i++) particles.push({
      x: Math.random() * width, y: Math.random() * height,
      vx: (Math.random() - .5) * .14, vy: (Math.random() - .5) * .13,
      r: Math.random() * 1.15 + .45, a: Math.random() * .25 + .12,
      phase: Math.random() * Math.PI * 2
    });
  }
  function draw() {
    ctx.clearRect(0, 0, width, height); frame += .004;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx + Math.sin(frame + p.phase) * .045;
      p.y += p.vy + Math.cos(frame * .8 + p.phase) * .04;
      if (p.x < -8) p.x = width + 8; if (p.x > width + 8) p.x = -8;
      if (p.y < -8) p.y = height + 8; if (p.y > height + 8) p.y = -8;
      const dx = p.x - pointer.x, dy = p.y - pointer.y, distance = Math.hypot(dx, dy);
      if (distance < 100 && distance > 0) { p.x += dx / distance * .1; p.y += dy / distance * .1; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(174, 145, 255, ${p.a})`; ctx.fill();
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 115) {
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(145, 112, 224, ${(1 - d / 115) * .075})`;
          ctx.lineWidth = .55; ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  resize(); seed();
  window.addEventListener("resize", () => { resize(); seed(); }, { passive: true });
  window.addEventListener("pointermove", e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  window.addEventListener("pointerleave", () => { pointer.x = -1000; pointer.y = -1000; });
  if (!reduceMotion) requestAnimationFrame(draw);
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();