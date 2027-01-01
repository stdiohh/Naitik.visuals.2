/* Naitik Pathak (naitik.visuals) — Arch Linux 6-Cursor Build Engine
 * Flow:
 * 1. User lands on minimal Entry Gate with just the lime "Enter" button.
 * 2. Clicking Enter bursts 6 sharp Arch-style cursors radially from the button.
 * 3. Each cursor claims an unbuilt DOM element, draws its wireframe blueprint
 *    bounding box in real time, emits a click snap ripple, and materializes it.
 * 4. Every scroll wakes the 6 cursors to live-build whatever elements enter view.
 */

(function initArchCursorBuilder() {
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.documentElement;
  const body = document.body;
  const gate = document.getElementById('entry-gate');
  const enterBtn = document.getElementById('enter-btn');
  const ghostLayer = document.getElementById('ghost-layer');
  const cursorLayer = document.getElementById('cursor-layer');
  const rippleLayer = document.getElementById('ripple-layer');
  const replayBtn = document.getElementById('replay-intro-btn');

  if (!gate || !enterBtn || !cursorLayer || !ghostLayer || !rippleLayer) return;

  const buildTargets = Array.from(document.querySelectorAll('[data-build]'));

  // 6 Arch Linux / Bibata-inspired sharp cursors (strictly palette-matched)
  const CURSOR_SPECS = [
    { id: 'c1', label: 'CORE-01', fill: '#C8F317', stroke: '#0B0E17', accent: '#C8F317', park: [0.06, 0.16] },
    { id: 'c2', label: 'HDR-02',  fill: '#E0E2EF', stroke: '#0B0E17', accent: '#AFC8EF', park: [0.94, 0.18] },
    { id: 'c3', label: 'VID-03',  fill: '#AFC8EF', stroke: '#0B0E17', accent: '#AFC8EF', park: [0.05, 0.52] },
    { id: 'c4', label: 'TYPE-04', fill: '#D4FF2A', stroke: '#0B0E17', accent: '#D4FF2A', park: [0.95, 0.50] },
    { id: 'c5', label: 'GRID-05', fill: '#8FA8CC', stroke: '#0B0E17', accent: '#8FA8CC', park: [0.08, 0.84] },
    { id: 'c6', label: 'IO-06',   fill: '#E0E2EF', stroke: '#1A2200', accent: '#C8F317', park: [0.92, 0.84] },
  ];

  function createArchCursorSVG(fill, stroke) {
    return `
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path
          d="M3.2 1.8L20.4 10.6C21.2 11.0 21.0 12.2 20.1 12.4L13.1 13.8L10.3 20.7C9.9 21.6 8.7 21.4 8.5 20.5L2.3 2.9C2.1 2.2 2.6 1.5 3.2 1.8Z"
          fill="${fill}"
          stroke="${stroke}"
          stroke-width="1.65"
          stroke-linejoin="round"
        />
        <path
          d="M5.2 4.6L10.9 10.2"
          stroke="${stroke}"
          stroke-opacity="0.22"
          stroke-width="1"
          stroke-linecap="round"
        />
      </svg>
    `;
  }

  // Create cursor DOM elements & state objects
  const cursors = CURSOR_SPECS.map((spec, idx) => {
    const el = document.createElement('div');
    el.className = 'arch-cursor';
    el.style.setProperty('--cursor-accent', spec.accent);
    el.innerHTML = `
      ${createArchCursorSVG(spec.fill, spec.stroke)}
      <span class="cursor-tag">
        <span class="cursor-tag-dot"></span>
        <span>${spec.label}</span>
        <span class="cursor-action-badge" data-role="state">IDLE</span>
      </span>
    `;
    cursorLayer.appendChild(el);

    return {
      ...spec,
      idx,
      el,
      stateLabel: el.querySelector('[data-role="state"]'),
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.5,
      vx: 0,
      vy: 0,
      angle: 0,
      task: null,
      visible: false,
      parked: false,
    };
  });

  // Enable unbuilt styling right away
  root.classList.add('build-ready');

  const builtSet = new WeakSet();
  const queuedOrActiveSet = new WeakSet();
  const buildQueue = [];
  let hasEntered = false;
  let rafId = null;
  let lastTs = 0;

  function markAllUnbuilt() {
    buildQueue.length = 0;
    buildTargets.forEach((el) => {
      builtSet.delete(el);
      queuedOrActiveSet.delete(el);
      el.classList.remove('is-built');
      el.classList.add('is-unbuilt');
    });
  }

  function instantRevealAll() {
    buildQueue.length = 0;
    buildTargets.forEach((el) => {
      builtSet.add(el);
      queuedOrActiveSet.delete(el);
      el.classList.remove('is-unbuilt');
      el.classList.add('is-built');
    });
  }

  function spawnRipple(x, y, isGate = false) {
    const ring = document.createElement('div');
    ring.className = isGate ? 'click-ripple is-gate' : 'click-ripple';
    ring.style.setProperty('--rx', `${x.toFixed(1)}px`);
    ring.style.setProperty('--ry', `${y.toFixed(1)}px`);
    rippleLayer.appendChild(ring);
    window.setTimeout(() => ring.remove(), isGate ? 700 : 460);
  }

  function createGhost(mode) {
    const ghost = document.createElement('div');
    ghost.className = mode === 'curtain-right' || mode === 'rail' ? 'build-ghost is-lime' : 'build-ghost';
    ghost.innerHTML = `
      <span class="ghost-corner tl"></span>
      <span class="ghost-corner tr"></span>
      <span class="ghost-corner bl"></span>
      <span class="ghost-corner br"></span>
      <span class="ghost-dims">0×0</span>
    `;
    ghostLayer.appendChild(ghost);
    return {
      el: ghost,
      dims: ghost.querySelector('.ghost-dims'),
    };
  }

  function setCursorState(cursor, text) {
    if (cursor.stateLabel && cursor.stateLabel.textContent !== text) {
      cursor.stateLabel.textContent = text;
    }
  }

  function getTargetRect(el) {
    const r = el.getBoundingClientRect();
    // Ensure tiny/line targets (like the process rail) still have a visible draw box
    const width = Math.max(r.width, 18);
    const height = Math.max(r.height, 14);
    const left = r.width < 18 ? r.left - (width - r.width) * 0.5 : r.left;
    const top = r.height < 14 ? r.top - (height - r.height) * 0.5 : r.top;
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    };
  }

  function isElementVisibleInViewport(el) {
    if (el.hidden) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const vh = window.innerHeight;
    return r.top < vh * 1.04 && r.bottom > -24;
  }

  function enqueueVisibleTargets(onlyHero = false) {
    if (!hasEntered) return;

    const candidates = [];
    buildTargets.forEach((el) => {
      if (builtSet.has(el) || queuedOrActiveSet.has(el)) return;
      if (el.hidden) return;

      const r = el.getBoundingClientRect();
      // Fast-scroll safeguard: elements scrolled completely above viewport snap built cleanly
      if (r.bottom < -120 && !onlyHero) {
        builtSet.add(el);
        el.classList.remove('is-unbuilt');
        el.classList.add('is-built');
        return;
      }

      if (onlyHero && el.getAttribute('data-build-group') !== 'hero') return;
      if (!onlyHero && !isElementVisibleInViewport(el)) return;

      const prio = parseInt(el.getAttribute('data-build-priority') || '10', 10);
      candidates.push({ el, top: r.top, left: r.left, prio });
    });

    candidates.sort((a, b) => {
      if (onlyHero && a.prio !== b.prio) return a.prio - b.prio;
      if (Math.abs(a.top - b.top) > 36) return a.top - b.top;
      return a.left - b.left;
    });

    candidates.forEach((item) => {
      queuedOrActiveSet.add(item.el);
      buildQueue.push(item.el);
    });

    if (candidates.length > 0) {
      wakeLoop();
    }
  }

  function finishTask(cursor) {
    const task = cursor.task;
    if (!task) return;

    const el = task.el;
    const rect = getTargetRect(el);
    builtSet.add(el);
    queuedOrActiveSet.delete(el);
    el.classList.remove('is-unbuilt');
    el.classList.add('is-built');

    // Flash wireframe solid lime then fade out
    task.ghost.el.classList.add('is-snapped');
    task.ghost.el.style.transform = `translate3d(${rect.left.toFixed(1)}px, ${rect.top.toFixed(1)}px, 0)`;
    task.ghost.el.style.width = `${Math.round(rect.width)}px`;
    task.ghost.el.style.height = `${Math.round(rect.height)}px`;
    task.ghost.dims.textContent = `${Math.round(rect.width)}×${Math.round(rect.height)} · OK`;

    spawnRipple(cursor.x, cursor.y, false);
    cursor.el.classList.add('is-clicking');
    setCursorState(cursor, 'SNAP');
    window.setTimeout(() => cursor.el.classList.remove('is-clicking'), 120);

    const ghostEl = task.ghost.el;
    window.setTimeout(() => {
      ghostEl.style.opacity = '0';
      window.setTimeout(() => ghostEl.remove(), 220);
    }, 110);

    cursor.task = null;
  }

  function assignNextTask(cursor) {
    if (buildQueue.length === 0) return false;

    // Pick the unbuilt queued item closest to this cursor for fluid, natural routing
    let bestIdx = 0;
    let bestDist = Infinity;
    const limit = Math.min(buildQueue.length, 6);
    for (let i = 0; i < limit; i++) {
      const r = getTargetRect(buildQueue[i]);
      const dx = r.left - cursor.x;
      const dy = r.top - cursor.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    const el = buildQueue.splice(bestIdx, 1)[0];
    if (!el || builtSet.has(el)) return assignNextTask(cursor);

    const mode = el.getAttribute('data-build') || 'box';
    const isWideSweep = mode === 'curtain-right' || mode === 'rail' || mode === 'timeline' || mode === 'slide-down';

    cursor.task = {
      el,
      mode,
      phase: 'seek',
      elapsed: 0,
      seekDuration: 0.24 + Math.random() * 0.14,
      drawDuration: isWideSweep ? 0.36 + Math.random() * 0.1 : 0.28 + Math.random() * 0.14,
      startX: cursor.x,
      startY: cursor.y,
      ghost: null,
    };
    cursor.parked = false;
    cursor.el.classList.remove('is-parked');
    cursor.el.classList.add('is-visible');
    setCursorState(cursor, 'SEEK');
    return true;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function renderCursor(cursor) {
    cursor.el.classList.toggle('flip-tag', cursor.x > window.innerWidth - 150);
    cursor.el.style.transform = `translate3d(${(cursor.x - 3).toFixed(1)}px, ${(cursor.y - 2).toFixed(1)}px, 0) rotate(${cursor.angle.toFixed(1)}deg)`;
  }

  function stepFrame(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    let anyBusy = false;

    cursors.forEach((cursor) => {
      if (!cursor.task) {
        if (assignNextTask(cursor)) {
          anyBusy = true;
        }
      }

      if (cursor.task) {
        anyBusy = true;
        const task = cursor.task;
        const rect = getTargetRect(task.el);
        const prevX = cursor.x;

        if (task.phase === 'seek') {
          task.elapsed += dt;
          const p = Math.min(1, task.elapsed / task.seekDuration);
          const e = easeOutCubic(p);

          // Target start corner (clamp inside visible window slightly for huge sections)
          const tx = Math.max(12, Math.min(window.innerWidth - 28, rect.left));
          const ty = Math.max(12, Math.min(window.innerHeight - 28, rect.top));

          cursor.x = task.startX + (tx - task.startX) * e;
          cursor.y = task.startY + (ty - task.startY) * e;

          if (p >= 1) {
            task.phase = 'draw';
            task.elapsed = 0;
            task.ghost = createGhost(task.mode);
            cursor.el.classList.add('is-clicking');
            setCursorState(cursor, task.mode === 'curtain-right' ? 'MASK' : 'DRAW');
            spawnRipple(cursor.x, cursor.y, false);
            window.setTimeout(() => cursor.el.classList.remove('is-clicking'), 90);
          }
        } else if (task.phase === 'draw') {
          task.elapsed += dt;
          const p = Math.min(1, task.elapsed / task.drawDuration);
          const e = easeInOutCubic(p);

          // Clamp end corner so tall elements stay cleanly drawn inside viewport
          const drawLeft = rect.left;
          const drawTop = rect.top;
          const drawW = Math.max(20, rect.width * e);
          const drawH =
            task.mode === 'slide-down' || task.mode === 'rail'
              ? rect.height
              : Math.max(16, rect.height * e);

          const gx = drawLeft;
          const gy = drawTop;
          task.ghost.el.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
          task.ghost.el.style.width = `${drawW.toFixed(1)}px`;
          task.ghost.el.style.height = `${drawH.toFixed(1)}px`;
          task.ghost.dims.textContent = `${Math.round(drawW)}×${Math.round(drawH)}px`;

          const tipX =
            task.mode === 'curtain-right' || task.mode === 'timeline' || task.mode === 'slide-down' || task.mode === 'rail'
              ? drawLeft + drawW
              : drawLeft + drawW;
          const tipY =
            task.mode === 'curtain-right' || task.mode === 'timeline'
              ? drawTop + Math.min(rect.height * 0.5, window.innerHeight * 0.45)
              : task.mode === 'rail'
              ? drawTop + drawH * 0.5
              : drawTop + drawH;

          cursor.x = Math.max(10, Math.min(window.innerWidth - 24, tipX));
          cursor.y = Math.max(10, Math.min(window.innerHeight - 24, tipY));

          if (p >= 1) {
            finishTask(cursor);
          }
        }

        const vx = (cursor.x - prevX) / Math.max(0.008, dt);
        cursor.angle += (Math.max(-14, Math.min(14, vx * 0.012)) - cursor.angle) * 0.25;
        renderCursor(cursor);
      } else if (hasEntered) {
        // Glide gracefully to subtle edge parking spot when queue is empty
        const px = cursor.park[0] * window.innerWidth;
        const py = cursor.park[1] * window.innerHeight;
        const dx = px - cursor.x;
        const dy = py - cursor.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 2) {
          cursor.x += dx * 0.08;
          cursor.y += dy * 0.08;
          cursor.angle += (0 - cursor.angle) * 0.16;
          renderCursor(cursor);
          anyBusy = true;
        } else if (!cursor.parked) {
          cursor.parked = true;
          cursor.el.classList.add('is-parked');
          setCursorState(cursor, 'IDLE');
        }
      }
    });

    if (anyBusy || buildQueue.length > 0) {
      rafId = window.requestAnimationFrame(stepFrame);
    } else {
      rafId = null;
      lastTs = 0;
    }
  }

  function wakeLoop() {
    if (rafId !== null) return;
    lastTs = 0;
    rafId = window.requestAnimationFrame(stepFrame);
  }

  function triggerEnterBurst() {
    if (hasEntered) return;

    const btnRect = enterBtn.getBoundingClientRect();
    const originX = btnRect.left + btnRect.width * 0.5;
    const originY = btnRect.top + btnRect.height * 0.5;

    enterBtn.classList.add('is-triggered');
    spawnRipple(originX, originY, true);

    if (prefersReduced) {
      hasEntered = true;
      gate.classList.add('is-hidden');
      body.classList.remove('gate-locked');
      instantRevealAll();
      return;
    }

    hasEntered = true;

    // Pop all 6 Arch Linux cursors radially outward from the Enter button
    cursors.forEach((cursor, i) => {
      const theta = (i / cursors.length) * Math.PI * 2 - Math.PI / 6;
      const burstDist = Math.min(window.innerWidth, window.innerHeight) * 0.16;
      cursor.x = originX;
      cursor.y = originY;
      cursor.angle = 0;
      cursor.parked = false;
      cursor.el.classList.remove('is-parked');
      cursor.el.classList.add('is-visible');
      setCursorState(cursor, 'INIT');
      renderCursor(cursor);

      // Give each cursor a quick radial pop before claiming its first hero target
      cursor.task = {
        el: document.body,
        mode: 'pop-burst',
        phase: 'burst',
        elapsed: 0,
        duration: 0.22,
        startX: originX,
        startY: originY,
        targetX: originX + Math.cos(theta) * burstDist,
        targetY: originY + Math.sin(theta) * burstDist,
      };
    });

    // Replace burst dummy tasks with real hero build tasks right after pop-out
    window.setTimeout(() => {
      gate.classList.add('is-exiting');
      body.classList.remove('gate-locked');
      window.scrollTo({ top: 0, behavior: 'auto' });

      cursors.forEach((c) => {
        if (c.task && c.task.phase === 'burst') c.task = null;
      });

      enqueueVisibleTargets(false);
    }, 180);

    // Run lightweight radial burst animation immediately
    const burstStart = performance.now();
    function burstStep(now) {
      const p = Math.min(1, (now - burstStart) / 180);
      const e = easeOutCubic(p);
      cursors.forEach((c) => {
        if (c.task && c.task.phase === 'burst') {
          c.x = c.task.startX + (c.task.targetX - c.task.startX) * e;
          c.y = c.task.startY + (c.task.targetY - c.task.startY) * e;
          renderCursor(c);
        }
      });
      if (p < 1) {
        window.requestAnimationFrame(burstStep);
      }
    }
    window.requestAnimationFrame(burstStep);

    window.setTimeout(() => {
      gate.classList.add('is-hidden');
    }, 640);
  }

  function resetToGate() {
    hasEntered = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    // Clear any in-flight ghosts & reset cursors
    ghostLayer.innerHTML = '';
    rippleLayer.innerHTML = '';
    cursors.forEach((c) => {
      c.task = null;
      c.parked = false;
      c.el.classList.remove('is-visible', 'is-parked', 'is-clicking');
      setCursorState(c, 'IDLE');
    });

    window.scrollTo({ top: 0, behavior: 'instant' });
    markAllUnbuilt();

    enterBtn.classList.remove('is-triggered');
    gate.classList.remove('is-hidden', 'is-exiting');
    body.classList.add('gate-locked');
    enterBtn.focus();
  }

  // Initial state: all targets start unbuilt behind the Entry Gate
  markAllUnbuilt();

  // Wire Enter button
  enterBtn.addEventListener('click', triggerEnterBurst);

  // Wire Footer Replay button
  if (replayBtn) {
    replayBtn.addEventListener('click', resetToGate);
  }

  // Every scroll wakes the 6 cursors to build elements entering view
  let scrollQueued = false;
  function onScrollCheck() {
    if (!hasEntered || scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      scrollQueued = false;
      enqueueVisibleTargets(false);
    });
  }

  window.addEventListener('scroll', onScrollCheck, { passive: true });
  window.addEventListener('resize', onScrollCheck, { passive: true });

  // Also trigger build when nav anchor clicks jump straight to a section
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', () => {
      window.setTimeout(() => enqueueVisibleTargets(false), 180);
      window.setTimeout(() => enqueueVisibleTargets(false), 520);
    });
  });

  // Also build newly-revealed cards when Sample Works filter chips switch
  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      window.setTimeout(() => enqueueVisibleTargets(false), 60);
    });
  });
})();
