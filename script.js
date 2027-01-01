/* Naitik Pathak (naitik.visuals) — UI Interactions
 * Note: Intentionally lightweight right now. Main scroll/reveal animations
 * will be layered onto the data-anim hooks in the next phase.
 */

const EDITOR_EMAIL = 'notstdio.h@gmail.com';

const SAMPLE_CUTS = {
  reel1: {
    tag: 'SHORT-FORM REEL · 9:16 VERTICAL',
    title: 'Sample Reel 01',
    src: 'https://stdiohh.github.io/naitik.visuals/reel1.mp4#t=0.1',
    aspect: 'portrait',
    desc: 'Vertical short-form cut designed to hook in the first second with tight pacing, readable captions, and sound that fits the edit.',
    meta: 'HOSTED LIVE · REEL1.MP4',
    scopePreset: 'Reels & Shorts',
  },
  reel2: {
    tag: 'SHORT-FORM REEL · 9:16 VERTICAL',
    title: 'Sample Reel 02',
    src: 'https://stdiohh.github.io/naitik.visuals/reel2.mp4#t=0.1',
    aspect: 'portrait',
    desc: 'Creator-first vertical edit built for retention across Reels, Shorts, and UGC-style ad placements.',
    meta: 'HOSTED LIVE · REEL2.MP4',
    scopePreset: 'UGC-style Ad',
  },
  long: {
    tag: 'LONG-FORM EDIT · 16:9 WIDESCREEN',
    title: 'Long-Form Feature Cut',
    src: 'https://stdiohh.github.io/naitik.visuals/long.mp4#t=0.1',
    aspect: 'landscape',
    desc: 'Horizontal YouTube-style edit shaped with clear story structure, purposeful b-roll, and balanced audio.',
    meta: 'HOSTED LIVE · LONG.MP4',
    scopePreset: 'YouTube Video',
  },
};

(function initNavigation() {
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  if (!menuBtn || !mobileNav) return;

  menuBtn.addEventListener('click', () => {
    const isOpen = !mobileNav.hidden;
    mobileNav.hidden = isOpen;
    menuBtn.setAttribute('aria-expanded', String(!isOpen));
    menuBtn.querySelector('.material-symbols-outlined').textContent = isOpen ? 'menu' : 'close';
  });

  mobileNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileNav.hidden = true;
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.querySelector('.material-symbols-outlined').textContent = 'menu';
    });
  });

  // Highlight active section link on scroll
  const navLinks = Array.from(document.querySelectorAll('.primary-nav .nav-link'));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  if (typeof IntersectionObserver !== 'undefined' && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = '#' + entry.target.id;
          navLinks.forEach((link) => {
            link.setAttribute('aria-current', link.getAttribute('href') === id ? 'true' : 'false');
          });
        });
      },
      { rootMargin: '-40% 0px -50% 0px' }
    );
    sections.forEach((sec) => observer.observe(sec));
  }
})();

(function initVideoExclusivity() {
  const videos = Array.from(document.querySelectorAll('video'));
  videos.forEach((video) => {
    video.addEventListener('play', () => {
      videos.forEach((other) => {
        if (other !== video && !other.paused) {
          other.pause();
        }
      });
    });
  });
})();

(function initWorkFilters() {
  const chips = Array.from(document.querySelectorAll('.filter-chip'));
  const cards = Array.from(document.querySelectorAll('.work-card'));
  if (!chips.length) return;

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const filter = chip.getAttribute('data-filter');
      chips.forEach((c) => {
        c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
      });

      cards.forEach((card) => {
        const cats = (card.getAttribute('data-category') || '').split(' ');
        const visible = filter === 'all' || cats.includes(filter);
        card.hidden = !visible;
        if (!visible) {
          const vid = card.querySelector('video');
          if (vid && !vid.paused) vid.pause();
        }
      });
    });
  });
})();

(function initProcessSelector() {
  const steps = Array.from(document.querySelectorAll('.process-step'));
  const fill = document.getElementById('process-track-fill');
  if (!steps.length) return;

  const updateStep = (index) => {
    steps.forEach((step, idx) => {
      step.classList.toggle('is-active', idx <= index);
    });
    if (fill) {
      const ratio = (index + 1) / steps.length;
      const isDesktop = window.matchMedia('(min-width: 900px)').matches;
      fill.style.transform = isDesktop ? `scaleX(${ratio})` : `scaleY(${ratio})`;
    }
  };

  steps.forEach((step, idx) => {
    step.addEventListener('mouseenter', () => updateStep(idx));
    step.addEventListener('click', () => updateStep(idx));
  });

  window.addEventListener('resize', () => {
    const activeCount = steps.filter((s) => s.classList.contains('is-active')).length;
    updateStep(Math.max(0, activeCount - 1));
  });
})();

// Lightbox / Cinema modal
let activeModalKey = null;

function openCutModal(key) {
  const data = SAMPLE_CUTS[key];
  const modal = document.getElementById('cut-modal');
  if (!data || !modal) return;

  // Pause inline videos
  document.querySelectorAll('.work-card video').forEach((v) => v.pause());

  activeModalKey = key;
  document.getElementById('modal-tag').textContent = data.tag;
  document.getElementById('modal-title').textContent = data.title;
  document.getElementById('modal-desc').textContent = data.desc;
  document.getElementById('modal-meta').textContent = data.meta;

  const wrap = document.getElementById('modal-video-wrap');
  wrap.className = `modal-video-wrap ${data.aspect === 'portrait' ? 'is-portrait' : 'is-landscape'}`;

  const modalVideo = document.getElementById('modal-video');
  modalVideo.src = data.src;
  modalVideo.setAttribute('aria-label', data.title);

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('modal-close-btn').focus();
}

function closeCutModal() {
  const modal = document.getElementById('cut-modal');
  if (!modal) return;
  const modalVideo = document.getElementById('modal-video');
  modalVideo.pause();
  modalVideo.removeAttribute('src');
  modalVideo.load();
  modal.hidden = true;
  document.body.style.overflow = '';
}

function bookSimilarCut() {
  const data = activeModalKey ? SAMPLE_CUTS[activeModalKey] : null;
  if (data) {
    document.querySelectorAll('.scope-chip').forEach((chip) => {
      const match = chip.textContent.trim() === data.scopePreset;
      chip.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    const formatTarget = data.aspect === 'portrait' ? 'Vertical 9:16' : 'Horizontal 16:9';
    document.querySelectorAll('.format-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-format') === formatTarget ? 'true' : 'false');
    });
  }
  closeCutModal();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('cut-modal');
    if (modal && !modal.hidden) closeCutModal();
  }
});

// Contact form controls
function toggleScopeChip(btn) {
  const pressed = btn.getAttribute('aria-pressed') === 'true';
  btn.setAttribute('aria-pressed', pressed ? 'false' : 'true');
}

function selectFormat(btn) {
  document.querySelectorAll('.format-btn').forEach((b) => {
    b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
  });
}

function copyEditorEmail() {
  const label = document.getElementById('copy-label');
  const icon = document.getElementById('copy-icon');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(EDITOR_EMAIL).catch(() => {});
  }
  if (label) label.textContent = 'Copied!';
  if (icon) icon.textContent = 'check';
  setTimeout(() => {
    if (label) label.textContent = 'Copy Email';
    if (icon) icon.textContent = 'content_copy';
  }, 2000);
}

let latestBriefText = '';

function handleBriefSubmit(e) {
  e.preventDefault();

  const scopes = Array.from(document.querySelectorAll('.scope-chip[aria-pressed="true"]'))
    .map((c) => c.textContent.trim());
  const formatBtn = document.querySelector('.format-btn[aria-pressed="true"]');
  const format = formatBtn ? formatBtn.getAttribute('data-format') : 'Flexible';

  const name = document.getElementById('client-name').value.trim();
  const email = document.getElementById('client-email').value.trim();
  const brief = document.getElementById('client-brief').value.trim();

  const subject = `Video Edit Brief — ${scopes.length ? scopes.join(', ') : 'New Project'} (${name})`;
  const bodyLines = [
    `Hi Naitik,`,
    ``,
    `Name: ${name}`,
    `Reply Email: ${email}`,
    `Edit Type: ${scopes.length ? scopes.join(', ') : 'To be discussed'}`,
    `Format: ${format}`,
    ``,
    `Project Brief / Footage Link:`,
    brief || '(Will share details over email)',
  ];
  latestBriefText = bodyLines.join('\n');

  const mailtoUrl = `mailto:${EDITOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(latestBriefText)}`;

  const status = document.getElementById('form-status');
  status.textContent = 'Brief draft ready — opening your email client.';
  status.classList.add('is-success');

  const banner = document.getElementById('draft-banner');
  const mailLink = document.getElementById('open-mail-draft');
  mailLink.href = mailtoUrl;
  banner.hidden = false;

  // Trigger mailto cleanly without interrupting page state
  const anchor = document.createElement('a');
  anchor.href = mailtoUrl;
  anchor.click();
}

function copyBriefDraft() {
  if (!latestBriefText) return;
  const btn = document.getElementById('copy-brief-btn');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(latestBriefText).catch(() => {});
  }
  btn.textContent = 'Brief Copied';
  setTimeout(() => {
    btn.textContent = 'Copy Brief Text';
  }, 2000);
}
