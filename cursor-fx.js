(() => {
  // Respect touch devices and prefers-reduced-motion
  const isTouch = window.matchMedia("(pointer: coarse), (hover: none)").matches;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (isTouch || prefersReduced) return;

  // Create overlay elements
  const canvas = document.createElement("canvas");
  canvas.className = "cursor-particles";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: true });

  const halo = document.createElement("div");
  halo.className = "cursor-halo";
  halo.setAttribute("aria-hidden", "true");

  const dot = document.createElement("div");
  dot.className = "cursor-dot";
  dot.setAttribute("aria-hidden", "true");

  document.body.append(canvas, halo, dot);

  // Canvas sizing
  let width = 0;
  let height = 0;
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas, { passive: true });

  // Cursor state
  const pointer = { x: width * 0.5, y: height * 0.5, active: false };
  const haloPos = { x: width * 0.5, y: height * 0.5 };
  const dotPos = { x: width * 0.5, y: height * 0.5 };
  let hoveredEl = null;

  // Hero parallax targets
  const heroStage = document.getElementById("stage-tour") || document.querySelector(".page-hero");
  const heroOverlay =
    document.querySelector(".sticky-viewport .overlays") ||
    document.querySelector(".page-hero .container");
  const parallax = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };

  // Micro-particle pool (soft ice-blue, teal, white medical palette)
  const PALETTE = [
    "rgba(223, 247, 255,",
    "rgba(165, 243, 252,",
    "rgba(103, 213, 232,",
    "rgba(255, 255, 255,",
  ];
  const MAX_PARTICLES = 68;
  const particles = [];
  let lastEmitTime = 0;
  let lastEmitX = pointer.x;
  let lastEmitY = pointer.y;

  function emitParticle(x, y, vx = 0, vy = 0) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.25 + Math.random() * 0.55;
    particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      vx: Math.cos(angle) * speed + vx * 0.08,
      vy: Math.sin(angle) * speed + vy * 0.08 - 0.18,
      size: 1.4 + Math.random() * 2.4,
      life: 1,
      decay: 0.014 + Math.random() * 0.016,
      seed: Math.random() * 1000,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
    });
  }

  function isInHero(y) {
    if (!heroStage) return false;
    const rect = heroStage.getBoundingClientRect();
    return y >= Math.max(0, rect.top) && y <= Math.min(height, rect.bottom);
  }

  // Interactive selector for magnetic glow & subtle pull
  const INTERACTIVE_SELECTOR =
    "a, button, .card, .service-card, .review-card, .gallery-item, .slot-pill, .care-tab, .filter-pill, .fab-btn";

  function clearMagnetic(el) {
    if (!el) return;
    el.style.transform = "";
    el.classList.remove("fx-magnetic");
  }

  function onPointerMove(event) {
    const dx = event.clientX - lastEmitX;
    const dy = event.clientY - lastEmitY;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (!pointer.active) {
      pointer.active = true;
      haloPos.x = pointer.x;
      haloPos.y = pointer.y;
      dotPos.x = pointer.x;
      dotPos.y = pointer.y;
      halo.classList.add("is-visible");
      dot.classList.add("is-visible");
    }

    // Subtle hero 3D parallax target
    if (heroOverlay) {
      const nx = (pointer.x / Math.max(1, width) - 0.5) * 2;
      const ny = (pointer.y / Math.max(1, height) - 0.5) * 2;
      parallax.targetX = nx;
      parallax.targetY = ny;
    }

    // Emit micro-particles smoothly across the hero section
    const now = performance.now();
    const dist = Math.hypot(dx, dy);
    if (isInHero(pointer.y) && dist > 6 && now - lastEmitTime > 16) {
      const count = dist > 28 ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        emitParticle(pointer.x, pointer.y, dx, dy);
      }
      lastEmitTime = now;
      lastEmitX = pointer.x;
      lastEmitY = pointer.y;
    }

    // Detect interactive element hover
    const hit = event.target.closest(INTERACTIVE_SELECTOR);
    if (hit !== hoveredEl) {
      clearMagnetic(hoveredEl);
      hoveredEl = hit;
      const hovering = Boolean(hoveredEl);
      halo.classList.toggle("is-hovering", hovering);
      dot.classList.toggle("is-hovering", hovering);
      if (hoveredEl && (hoveredEl.matches("a, button, .fab-btn, .slot-pill, .care-tab, .filter-pill"))) {
        hoveredEl.classList.add("fx-magnetic");
      }
    }

    // Apply subtle magnetic pull to buttons and links
    if (hoveredEl && hoveredEl.classList.contains("fx-magnetic")) {
      const rect = hoveredEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const pullX = (pointer.x - cx) * 0.14;
      const pullY = (pointer.y - cy) * 0.14;
      const maxPull = 6;
      const tx = Math.max(-maxPull, Math.min(maxPull, pullX));
      const ty = Math.max(-maxPull, Math.min(maxPull, pullY));
      hoveredEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
    }
  }

  function onPointerLeave() {
    pointer.active = false;
    halo.classList.remove("is-visible", "is-hovering");
    dot.classList.remove("is-visible", "is-hovering");
    clearMagnetic(hoveredEl);
    hoveredEl = null;
    parallax.targetX = 0;
    parallax.targetY = 0;
  }

  function onPointerDown() {
    halo.classList.add("is-pressed");
  }

  function onPointerUp() {
    halo.classList.remove("is-pressed");
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("pointerleave", onPointerLeave);
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });

  // Main animation loop (single lightweight rAF)
  function animate(time) {
    // 1. Smooth spring/lerp cursor halo & dot
    haloPos.x += (pointer.x - haloPos.x) * 0.14;
    haloPos.y += (pointer.y - haloPos.y) * 0.14;
    dotPos.x += (pointer.x - dotPos.x) * 0.48;
    dotPos.y += (pointer.y - dotPos.y) * 0.48;

    const pressScale = halo.classList.contains("is-pressed") ? 0.86 : 1;
    halo.style.transform = `translate3d(${haloPos.x.toFixed(2)}px, ${haloPos.y.toFixed(2)}px, 0) scale(${pressScale})`;
    dot.style.transform = `translate3d(${dotPos.x.toFixed(2)}px, ${dotPos.y.toFixed(2)}px, 0)`;

    // 2. Organic curl-noise-like micro-particle trail
    if (particles.length > 0) {
      ctx.clearRect(0, 0, width, height);
      const t = time * 0.0014;
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        const curlX = Math.sin(t + p.seed + p.y * 0.012) * 0.16;
        const curlY = Math.cos(t * 0.9 + p.seed + p.x * 0.012) * 0.14;
        p.vx += curlX * 0.18;
        p.vy += curlY * 0.18;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        const alpha = p.life * 0.65;
        const glowRadius = p.size * 3.4;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius);
        grad.addColorStop(0, `${p.color}${alpha.toFixed(3)})`);
        grad.addColorStop(0.4, `${p.color}${(alpha * 0.35).toFixed(3)})`);
        grad.addColorStop(1, `${p.color}0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    // 3. Subtle 3D mouse parallax on hero overlay
    if (heroOverlay) {
      parallax.currentX += (parallax.targetX - parallax.currentX) * 0.06;
      parallax.currentY += (parallax.targetY - parallax.currentY) * 0.06;
      const moveX = (-parallax.currentX * 8).toFixed(2);
      const moveY = (-parallax.currentY * 6).toFixed(2);
      const rotY = (parallax.currentX * 1.4).toFixed(2);
      const rotX = (-parallax.currentY * 1.2).toFixed(2);
      heroOverlay.style.transform = `perspective(1200px) translate3d(${moveX}px, ${moveY}px, 0) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
