(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const escape = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  document.addEventListener('visibilitychange', () => document.body.classList.toggle('page-inactive', document.hidden));

  const batchSize = 9;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  // Trigger hero kinetic entrance cleanly
  requestAnimationFrame(() => document.documentElement.classList.add('is-ready'));

  (function initPortraitEntrance() {
    const portrait = $('.portrait-frame');
    const gsap = window.gsap;
    if (!portrait || !gsap || motion.matches || portrait.dataset.gsapEntered === 'true') return;
    const reloading = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    if (reloading && portrait.getBoundingClientRect().bottom <= 0) return;

    portrait.dataset.gsapEntered = 'true';
    portrait.classList.add('is-gsap-entering');

    const tween = gsap.fromTo(
      portrait,
      { y: 22, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        delay: 0.12,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        onComplete: () => portrait.classList.remove('is-gsap-entering')
      }
    );

    motion.addEventListener('change', () => {
      if (motion.matches) {
        tween.kill();
        gsap.set(portrait, { clearProps: 'transform,opacity' });
        portrait.classList.remove('is-gsap-entering');
      }
    });
  })();

  // Scroll progress tracking is initialized once section elements are resolved below.

  // Interactive 3D wireframe terrain mesh inside hero
  const terrainCanvas = $('.hero-terrain');
  if (terrainCanvas) {
    const ctx = terrainCanvas.getContext('2d');
    const heroSection = $('.hero');
    let width = 0, height = 0, dpr = 1, animId = 0, inView = true;
    let time = 0, pointerX = 0.68, pointerY = 0.42, targetX = 0.68, targetY = 0.42;
    let accentRgb = '255, 90, 38';
    const syncTerrainAccent = () => {
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim();
      if (rgb) accentRgb = rgb;
    };
    syncTerrainAccent();
    window.addEventListener('portfolio-theme-change', syncTerrainAccent);

    const resize = () => {
      if (!heroSection) return;
      const rect = heroSection.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(360, Math.floor(rect.height));
      terrainCanvas.width = width * dpr;
      terrainCanvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (motion.matches) drawFrame(0);
    };

    const drawFrame = t => {
      ctx.clearRect(0, 0, width, height);
      const cols = 32, rows = 18;
      const horizonY = height * (width < 640 ? 0.42 : 0.34);
      const depthSpan = height * (width < 640 ? 0.62 : 0.78);
      pointerX += (targetX - pointerX) * 0.08;
      pointerY += (targetY - pointerY) * 0.08;

      const camShiftX = (pointerX - 0.5) * 90;
      const camShiftY = (pointerY - 0.5) * 28;
      const spreadWidth = Math.max(width * 1.45, 760);
      const points = [];

      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        const perspective = 0.46 + Math.pow(v, 1.35) * 1.38;
        const rowY = horizonY + camShiftY * (1 - v * 0.4) + Math.pow(v, 1.25) * depthSpan;
        const row = [];
        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1) - 0.5;
          const x = width * 0.5 + u * spreadWidth * perspective - camShiftX * perspective * 0.55;
          const wave1 = Math.sin(u * 6.5 + t * 0.9 + r * 0.42) * 18;
          const wave2 = Math.cos(u * 11 - t * 0.65 + r * 0.65) * 9;
          const distCursor = Math.hypot(x / width - pointerX, rowY / height - pointerY);
          const cursorLift = Math.max(0, 1 - distCursor * 3.1) * 34;
          const y = rowY - (wave1 + wave2 + cursorLift) * (0.35 + v * 0.65);
          row.push({x, y, dist: distCursor, crest: wave1 + wave2 + cursorLift});
        }
        points.push(row);
      }

      // Draw wireframe ribs
      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        ctx.beginPath();
        for (let c = 0; c < cols; c++) {
          const pt = points[r][c];
          if (c === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = `rgba(246, 244, 238, ${(0.04 + v * 0.11).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw longitudinal lines + glowing vermilion peaks near pointer
      for (let c = 0; c < cols; c++) {
        ctx.beginPath();
        for (let r = 0; r < rows; r++) {
          const pt = points[r][c];
          if (r === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = 'rgba(246, 244, 238, 0.05)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      for (let r = 1; r < rows; r += 2) {
        for (let c = 1; c < cols; c += 2) {
          const pt = points[r][c];
          const hot = Math.max(0, 1 - pt.dist * 3.6);
          if (hot > 0.05 || pt.crest > 18) {
            const alpha = Math.min(0.85, hot * 0.85 + (pt.crest > 18 ? 0.16 : 0));
            ctx.fillStyle = `rgba(${accentRgb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, hot > 0.2 ? 2.1 : 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    const loop = () => {
      animId = 0;
      if (motion.matches || document.hidden || !inView) return;
      time += 0.018;
      drawFrame(time);
      animId = requestAnimationFrame(loop);
    };

    const syncLoop = () => {
      if (!motion.matches && !document.hidden && inView && !animId) animId = requestAnimationFrame(loop);
      else if ((motion.matches || document.hidden || !inView) && animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
      if (motion.matches) drawFrame(0);
    };

    heroSection?.addEventListener('pointermove', e => {
      if (motion.matches || e.pointerType === 'touch') return;
      const rect = heroSection.getBoundingClientRect();
      targetX = (e.clientX - rect.left) / rect.width;
      targetY = (e.clientY - rect.top) / rect.height;
    }, {passive: true});

    new ResizeObserver(resize).observe(heroSection);
    new IntersectionObserver(entries => { inView = entries[0].isIntersecting; syncLoop(); }, {threshold: 0.02}).observe(heroSection);
    document.addEventListener('visibilitychange', syncLoop);
    motion.addEventListener('change', syncLoop);
    resize();
    syncLoop();
  }

  // Tactile 3D pointer tilt & specular light follow on interactive cards
  function bindTiltCards() {
    if (!finePointer.matches || motion.matches) return;
    document.addEventListener('pointermove', e => {
      if (motion.matches || !finePointer.matches || e.pointerType === 'touch') return;
      const card = e.target.closest('.portrait-frame, .project-card, .service-card, .fab-card, .hire-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 5.5;
      const ry = (px - 0.5) * 6.5;
      card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      card.classList.add('tilting');
    }, {passive: true});

    document.addEventListener('pointerout', e => {
      const card = e.target.closest('.portrait-frame, .project-card, .service-card, .fab-card, .hire-card');
      if (card && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
        card.classList.remove('tilting');
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      }
    }, {passive: true});
  }
  bindTiltCards();

  const testimonialCards = [...document.querySelectorAll('#testimonial-grid .testimonial')];
  const testimonialsMore = $('#testimonials-load-more');
  if (testimonialsMore) {
    let shown = Math.min(4, testimonialCards.length);
    function updateTestimonials() {
      testimonialCards.forEach((card, index) => { card.hidden = index >= shown; });
      testimonialsMore.hidden = shown >= testimonialCards.length;
      $('#testimonials-count').textContent = 'Showing ' + shown + ' of ' + testimonialCards.length + ' testimonials';
    }
    updateTestimonials();
    testimonialsMore.addEventListener('click', () => {
      const previous = shown;
      shown = Math.min(shown + 4, testimonialCards.length);
      updateTestimonials();
      testimonialCards.slice(previous, shown).forEach((card, index) => registerReveal(card, index));
      const first = testimonialCards[previous];
      if (first) { first.tabIndex = -1; first.focus({preventScroll: true}); }
    });
  }

  let navigationTarget = '';
  const typewriter = $('.typewriter');
  if (typewriter) {
    const roles = JSON.parse(typewriter.dataset.roles || '[]');
    const output = $('#typed-role');
    if (roles.length && output) {
      let roleIndex = 0, characterIndex = Array.from(roles[0]).length, deleting = true, timer, heroVisible = true;
      const schedule = delay => { clearTimeout(timer); timer = setTimeout(tick, delay); };
      function tick() {
        if (motion.matches || document.hidden || !heroVisible) return;
        const characters = Array.from(roles[roleIndex]);
        characterIndex += deleting ? -1 : 1;
        output.textContent = characters.slice(0, characterIndex).join('');
        if (characterIndex === 0) {
          roleIndex = (roleIndex + 1) % roles.length;
          deleting = false;
          schedule(360);
        } else if (!deleting && characterIndex === characters.length) {
          deleting = true;
          schedule(1800);
        } else schedule(deleting ? 34 : 65);
      }
      if (!motion.matches && roles.length > 1) schedule(1700);
      motion.addEventListener('change', () => {
        clearTimeout(timer);
        if (motion.matches) {
          roleIndex = 0; characterIndex = Array.from(roles[0]).length;
          deleting = true; output.textContent = roles[0];
        } else if (roles.length > 1 && heroVisible) schedule(1200);
      });
      document.addEventListener('visibilitychange', () => {
        clearTimeout(timer);
        if (!document.hidden && heroVisible && !motion.matches && roles.length > 1) schedule(900);
      });
      new IntersectionObserver(entries => {
        heroVisible = entries[0].isIntersecting;
        clearTimeout(timer);
        if (heroVisible && !document.hidden && !motion.matches && roles.length > 1) schedule(900);
      }, {threshold: .05}).observe($('.hero'));
    }
  }

  let projects = [], filter = 'all', sortMode = 'featured', limit = batchSize;
  const featuredRank = p => p.badge === 'featured' ? 0 : p.studyFocus ? 1 : p.badge === 'new' ? 2 : 3;
  const projectDateKey = p => p.videoPublishedAt || (p.badge === 'new' ? '9999-12-31' : '');
  const sortProjects = list => {
    const order = new Map(projects.map((p, idx) => [p.id, idx]));
    return [...list].sort((a, b) => {
      if (sortMode === 'name') {
        const cmp = a.title.localeCompare(b.title, undefined, {sensitivity: 'base'});
        if (cmp !== 0) return cmp;
      } else if (sortMode === 'newest') {
        const cmp = projectDateKey(b).localeCompare(projectDateKey(a));
        if (cmp !== 0) return cmp;
      } else {
        const cmp = featuredRank(a) - featuredRank(b);
        if (cmp !== 0) return cmp;
      }
      return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
    });
  };
  const safeURL = value => {
    if (typeof value !== 'string') return '';
    if (/^(assets\/(img|uploads)\/|resume\/)[\w ./()-]+$/.test(value)) return value;
    try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; }
  };
  const splitFilter = p => p.filter.split(/\s+/).map(x => x.replace(/^filter-/, ''));
  const discipline = p => ['simulation','tools','archviz','ai','uiux'].find(key => splitFilter(p).includes(key)) || 'gameplay';

  function projectBadge(badge) {
    if (badge === 'featured') return '<span class="project-badge project-badge--featured">Featured</span>';
    if (badge === 'new') return '<span class="project-badge project-badge--new">New</span>';
    return '';
  }

  const ACTIVITY_KEY = 'portfolio-project-activity-v1';
  const readActivity = () => {
    try { return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '{}') || {}; } catch { return {}; }
  };
  const writeActivity = data => {
    try { localStorage.setItem(ACTIVITY_KEY, JSON.stringify(data)); } catch {}
  };
  const formatViews = count => {
    const n = Math.max(0, Math.round(Number(count) || 0));
    return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  };
  const effectiveStats = p => {
    const activity = readActivity()[p.id];
    const baseViews = Math.max(0, Math.round(Number(p.views || 0)));
    const baseEng = Math.max(0, Math.min(100, Math.round(Number(p.engagement || 0))));
    if (!activity) return { views: baseViews, engagement: baseEng, explored: false };
    const views = baseViews + Math.max(0, Number(activity.views || 0));
    const bonus = (activity.views ? 1 : 0) + (activity.played ? 2 : 0) + (activity.read ? 2 : 0);
    return { views, engagement: Math.min(100, baseEng + bonus), explored: true };
  };
  const statsMarkup = p => {
    const { views, engagement, explored } = effectiveStats(p);
    return `<div class="project-stats${explored ? ' is-explored' : ''}" aria-label="Project engagement stats"><span class="project-stat"><svg class="project-stat-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.7"/></svg> <span class="project-stat-num" data-stat="views">${formatViews(views)}</span> <span class="project-stat-label">views</span></span> <span class="project-stat-sep" aria-hidden="true">&middot;</span> <span class="project-stat project-stat--engagement"><span class="project-stat-num" data-stat="engagement">${engagement}%</span> <span class="project-stat-label">engaged</span><span class="project-stat-meter" aria-hidden="true"><span style="transform:scaleX(${(engagement / 100).toFixed(2)})"></span></span></span></div>`;
  };
  const syncCardStats = id => {
    const p = projects.find(item => item.id === id);
    if (!p) return;
    const { views, engagement, explored } = effectiveStats(p);
    document.querySelectorAll(`.project-card[data-id="${CSS.escape(id)}"] .project-stats`).forEach(el => {
      el.classList.toggle('is-explored', explored);
      const vEl = el.querySelector('[data-stat="views"]');
      const eEl = el.querySelector('[data-stat="engagement"]');
      const mEl = el.querySelector('.project-stat-meter > span');
      if (vEl) vEl.textContent = formatViews(views);
      if (eEl) eEl.textContent = `${engagement}%`;
      if (mEl) mEl.style.transform = `scaleX(${(engagement / 100).toFixed(2)})`;
    });
  };
  const seenImpressions = new Set(), seenPlays = new Set(), seenReads = new Set();
  const canSendTelemetry = () => /^https?:$/.test(location.protocol) && !/github\.io$/i.test(location.hostname);
  const emitHealthMetric = (projectId, event, extra = {}, preferBeacon = false) => {
    if (!projectId || !event || !canSendTelemetry()) return;
    const payload = JSON.stringify({ projectId, event, ...extra });
    if (preferBeacon && navigator.sendBeacon) {
      try {
        if (navigator.sendBeacon('/api/metrics', new Blob([payload], { type: 'application/json' }))) return;
      } catch {}
    }
    fetch('/api/metrics', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-Portfolio-Request': '1' },
      body: payload
    }).catch(() => {});
  };
  let dwellId = '', dwellStart = 0, dwellAccum = 0;
  const pauseDwell = () => {
    if (dwellId && dwellStart) {
      dwellAccum += Math.max(0, performance.now() - dwellStart);
      dwellStart = 0;
    }
  };
  const startDwell = id => {
    if (!id) return;
    if (dwellId && dwellId !== id) flushDwell(false);
    dwellId = id;
    dwellAccum = 0;
    dwellStart = document.hidden ? 0 : performance.now();
  };
  const flushDwell = (preferBeacon = false) => {
    if (!dwellId) return;
    pauseDwell();
    const elapsed = Math.round(dwellAccum);
    const id = dwellId;
    dwellId = '';
    dwellStart = 0;
    dwellAccum = 0;
    if (elapsed >= 300) emitHealthMetric(id, 'dwell', { dwellMs: Math.min(elapsed, 3600000) }, preferBeacon);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseDwell();
    else if (dwellId && !dwellStart) dwellStart = performance.now();
  });
  addEventListener('pagehide', () => flushDwell(true));
  const impressionObserver = window.IntersectionObserver ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const id = entry.target.dataset.id;
      impressionObserver.unobserve(entry.target);
      if (id && !seenImpressions.has(id)) {
        seenImpressions.add(id);
        emitHealthMetric(id, 'impression');
      }
    }
  }, { threshold: 0.45 }) : null;
  const observeImpressions = list => {
    if (!impressionObserver) return;
    list.forEach(cardEl => {
      if (cardEl?.dataset?.id && !seenImpressions.has(cardEl.dataset.id)) impressionObserver.observe(cardEl);
    });
  };
  const recordProjectActivity = (id, kind = 'view') => {
    if (!id) return;
    const all = readActivity();
    const cur = all[id] || { views: 0, played: false, read: false };
    if (kind === 'view') cur.views += 1;
    if (kind === 'play') {
      cur.played = true;
      if (!seenPlays.has(id)) {
        seenPlays.add(id);
        emitHealthMetric(id, 'video_play');
      }
    }
    if (kind === 'read') {
      cur.read = true;
      if (!seenReads.has(id)) {
        seenReads.add(id);
        emitHealthMetric(id, 'read_complete');
      }
    }
    all[id] = cur;
    writeActivity(all);
    syncCardStats(id);
  };

  function card(p) {
    return `<article class="project-card" data-discipline="${discipline(p)}" data-id="${escape(p.id)}"${p.badge ? ` data-badge="${escape(p.badge)}"` : ''}><button class="project-image" data-project="${escape(p.id)}"${p.video?' data-play="true"':''} aria-label="${p.video?'Watch':'Explore'} ${escape(p.title)}">${projectBadge(p.badge)}<img src="${escape(safeURL(p.image))}" alt="${escape(p.title)} thumbnail" loading="lazy" width="640" height="360" referrerpolicy="no-referrer">${p.video?'<span class="play-badge" aria-hidden="true">&#9654;</span><span class="play-label">Watch reel</span>':'<span class="play-label">View details</span>'}</button><div class="project-copy"><p class="eyebrow">${escape(p.category)}</p><h3><button data-project="${escape(p.id)}">${escape(p.title)}</button></h3><p>${escape(p.description || 'Project footage and a closer look at the experience.')}</p>${statsMarkup(p)}<a class="text-link" href="work-${escape(p.id)}.html" data-project="${escape(p.id)}">Project details <span aria-hidden="true">&#8599;</span></a></div></article>`;
  }

  const reloading = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  document.body.classList.toggle('restored-page', reloading);
  const entranceAnimations = new Set();

  function revealElement(el) {
    el.classList.add('is-revealed');
    const delay = Number(el.dataset.revealDelay || 0);
    setTimeout(() => el.style.removeProperty('--reveal-delay'), delay + 720);
  }

  const reveals = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (navigationTarget && target.closest('main>section')?.id !== navigationTarget) continue;
      reveals.unobserve(target);
      revealElement(target);
      if (!motion.matches && target.classList.contains('expertise-item')) {
        const bar = target.querySelector('.expertise-meter>span');
        if (bar) bar.animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: 950, delay: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)'});
      }
    }
  }, {threshold: .04, rootMargin: '0px 0px 40px 0px'});

  const sectionObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (navigationTarget && target.id !== navigationTarget) continue;
      sectionObserver.unobserve(target);
      revealElement(target);
    }
  }, {threshold: .02, rootMargin: '0px 0px -32px 0px'});

  function registerReveal(el, index = 0) {
    if (el.hidden || el.dataset.observed) return;
    el.dataset.observed = 'true';
    if (motion.matches) {
      el.classList.add('is-revealed');
      return;
    }
    const rect = el.getBoundingClientRect();
    if (reloading && rect.bottom > 0 && rect.top < innerHeight) {
      el.classList.add('is-revealed');
      return;
    }
    const delay = (index % 3) * 80;
    el.dataset.revealDelay = String(delay);
    el.style.setProperty('--reveal-delay', `${delay}ms`);
    el.classList.add('scroll-reveal');
    reveals.observe(el);
  }

  function registerSectionReveals() {
    document.querySelectorAll('main>section:not(:first-child):not(#home)').forEach(section => {
      if (section.dataset.sectionObserved) return;
      section.dataset.sectionObserved = 'true';
      if (motion.matches) {
        section.classList.add('is-revealed');
        return;
      }
      const rect = section.getBoundingClientRect();
      if ((reloading && rect.top < innerHeight) || rect.bottom <= 0) {
        section.classList.add('is-revealed');
        return;
      }
      section.classList.add('scroll-reveal');
      sectionObserver.observe(section);
    });
  }

  const countObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (navigationTarget && target.closest('main>section')?.id !== navigationTarget) continue;
      countObserver.unobserve(target);
      if (motion.matches) continue;
      const match = target.textContent.trim().match(/^(\d+)(.*)$/);
      if (!match) continue;
      const total = Number(match[1]), suffix = match[2], duration = 950;
      let start;
      function count(frame) {
        if (motion.matches) { target.textContent = match[1] + suffix; return; }
        start ??= frame;
        const progress = Math.min((frame - start) / duration, 1);
        target.textContent = Math.round(total * (1 - Math.pow(1 - progress, 3))) + suffix;
        if (progress < 1) requestAnimationFrame(count);
      }
      requestAnimationFrame(count);
    }
  }, {threshold: .15});

  document.querySelectorAll('.about-stat strong').forEach(el => {
    const rect = el.getBoundingClientRect();
    if (!(reloading && rect.bottom > 0 && rect.top < innerHeight)) countObserver.observe(el);
  });

  function observeCards() { document.querySelectorAll('.project-card:not([data-observed])').forEach(registerReveal); }
  registerSectionReveals();
  document.querySelectorAll('.about-fact,.expertise-item,.testimonial,.service-card,.fab-card,.hire-card,.skill-item').forEach(registerReveal);
  motion.addEventListener('change', () => {
    if (motion.matches) {
      entranceAnimations.forEach(a => a.cancel());
      document.querySelectorAll('.scroll-reveal:not(.is-revealed)').forEach(revealElement);
    }
  });

  const hero = $('.hero');
  const heroVideo = $('#hero-youtube'), videoToggle = $('#hero-video-toggle'), audioToggle = $('#hero-audio-toggle');
  const readHeroMuted = () => {
    try { return localStorage.getItem('portfolio-hero-muted') !== 'false'; } catch { return true; }
  };
  const writeHeroMuted = muted => {
    try { localStorage.setItem('portfolio-hero-muted', String(muted)); } catch {}
  };
  let heroMuted = readHeroMuted();
  const syncAudioButton = (hidden = false) => {
    if (!audioToggle) return;
    const label = heroMuted ? 'Unmute background audio' : 'Mute background audio';
    audioToggle.setAttribute('aria-label', label);
    audioToggle.title = label;
    audioToggle.setAttribute('aria-pressed', String(!heroMuted));
    audioToggle.classList.toggle('is-unmuted', !heroMuted);
    audioToggle.innerHTML = heroMuted
      ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/></svg>'
      : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
    audioToggle.hidden = hidden;
  };
  const onIdleAfterLoad = callback => {
    const schedule = () => {
      if ('requestIdleCallback' in window) requestIdleCallback(callback, {timeout: 450});
      else setTimeout(callback, 140);
    };
    if (document.readyState === 'complete') schedule();
    else addEventListener('load', schedule, {once: true});
  };

  if (heroVideo && videoToggle) {
    let player, ready = false, loading = false, visible = false, loadSettled = false, userPaused = false, userRequested = false, failed = false, revealTimer;
    const wanted = () => visible && (loadSettled || userRequested) && !document.hidden && !motion.matches && !userPaused && (!navigator.connection?.saveData || userRequested);
    const label = () => {
      const playing = ready && player.getPlayerState() === 1;
      const action = playing ? 'Pause background' : 'Play background';
      videoToggle.setAttribute('aria-label', action);
      videoToggle.title = action;
      videoToggle.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">' + (playing ? '<path d="M6 4h4v16H6zm8 0h4v16h-4z"/>' : '<path d="m8 4 12 8-12 8z"/>') + '</svg>';
      videoToggle.hidden = motion.matches || failed;
      syncAudioButton(motion.matches || failed);
    };
    function hidePlayer() { clearTimeout(revealTimer); hero.classList.remove('background-playing'); }
    function syncPlayerVisibility() {
      hidePlayer();
      if (ready && wanted() && player.getPlayerState() === 1) {
        revealTimer = setTimeout(() => { if (ready && wanted() && player.getPlayerState() === 1) hero.classList.add('background-playing'); }, 3000);
      }
    }
    const fail = () => { hidePlayer(); failed = true; ready = false; player?.destroy(); label(); };
    function createPlayer() {
      if (player || failed) return;
      player = new YT.Player('hero-youtube', {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: heroVideo.dataset.videoId,
        playerVars: {autoplay: 0, controls: 0, playsinline: 1, loop: 1, playlist: heroVideo.dataset.videoId, rel: 0, disablekb: 1, origin: location.origin},
        events: {
          onReady: () => {
            ready = true;
            const iframe = player.getIframe();
            iframe.tabIndex = -1;
            iframe.setAttribute('title', 'Background trailer');
            iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            if (heroMuted || !userRequested) { heroMuted = true; player.mute(); } else player.unMute?.();
            updateVideo();
          },
          onStateChange: () => { if (!wanted() && player.getPlayerState() === 1) player.pauseVideo(); syncPlayerVisibility(); label(); },
          onError: fail,
          onAutoplayBlocked: () => {
            if (!heroMuted) {
              heroMuted = true;
              writeHeroMuted(true);
              player.mute();
              player.playVideo();
            } else hidePlayer();
            label();
          }
        }
      });
    }
    function updateVideo() {
      label();
      if (!wanted()) hidePlayer();
      if (ready) {
        if (heroMuted) player.mute(); else player.unMute?.();
        if (wanted()) player.playVideo(); else player.pauseVideo();
        return;
      }
      if (!wanted() || loading || failed) return;
      loading = true;
      if (window.YT?.Player) { createPlayer(); return; }
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { previous?.(); createPlayer(); };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = fail;
      document.head.append(script);
    }
    videoToggle.addEventListener('click', () => { userRequested = true; userPaused = ready && player.getPlayerState() === 1; updateVideo(); });
    audioToggle?.addEventListener('click', () => {
      userRequested = true;
      heroMuted = !heroMuted;
      writeHeroMuted(heroMuted);
      if (!heroMuted) userPaused = false;
      updateVideo();
    });
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; updateVideo(); }, {threshold: 0.12}).observe(hero);
    onIdleAfterLoad(() => { loadSettled = true; updateVideo(); });
    document.addEventListener('visibilitychange', updateVideo);
    motion.addEventListener('change', updateVideo);
    label();
  }

  const localBackground = $('#hero-local-video');
  if (localBackground && videoToggle) {
    let inView = false, loadSettled = false, pausedByUser = false, requested = false, sourceAttached = false;
    const labelLocal = () => {
      const playing = !localBackground.paused;
      const label = playing ? 'Pause reel' : 'Play reel';
      videoToggle.setAttribute('aria-label', label);
      videoToggle.title = label;
      videoToggle.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">' + (playing ? '<path d="M6 4h4v16H6zm8 0h4v16h-4z"/>' : '<path d="m8 4 12 8-12 8z"/>') + '</svg>';
      videoToggle.hidden = motion.matches;
      syncAudioButton(motion.matches);
    };
    const updateLocal = () => {
      const readyToPlay = inView && (loadSettled || requested) && !document.hidden && !motion.matches && !pausedByUser && (!navigator.connection?.saveData || requested);
      if (!readyToPlay) {
        if (!localBackground.paused) localBackground.pause();
        hero?.classList.remove('background-playing');
        labelLocal();
        return;
      }
      if (!sourceAttached && !localBackground.getAttribute('src') && localBackground.dataset.src) {
        localBackground.preload = 'metadata';
        localBackground.src = localBackground.dataset.src;
        sourceAttached = true;
      }
      localBackground.muted = heroMuted;
      localBackground.play().then(() => {
        hero?.classList.add('background-playing');
        labelLocal();
      }).catch(() => {
        if (!localBackground.muted) {
          heroMuted = true;
          localBackground.muted = true;
          writeHeroMuted(true);
          localBackground.play().then(() => {
            hero?.classList.add('background-playing');
            labelLocal();
          }).catch(labelLocal);
        } else labelLocal();
      });
    };
    videoToggle.addEventListener('click', () => { requested = true; pausedByUser = !localBackground.paused; updateLocal(); });
    audioToggle?.addEventListener('click', () => {
      requested = true;
      heroMuted = !heroMuted;
      writeHeroMuted(heroMuted);
      localBackground.muted = heroMuted;
      if (!heroMuted && localBackground.paused) pausedByUser = false;
      if (localBackground.paused) updateLocal();
      else labelLocal();
    });
    localBackground.addEventListener('play', () => { hero?.classList.add('background-playing'); labelLocal(); });
    localBackground.addEventListener('pause', () => { hero?.classList.remove('background-playing'); labelLocal(); });
    localBackground.addEventListener('volumechange', () => {
      if (sourceAttached && localBackground.muted !== heroMuted) {
        heroMuted = localBackground.muted;
        labelLocal();
      }
    });
    new IntersectionObserver(entries => { inView = entries[0].isIntersecting; updateLocal(); }, {threshold: 0.12}).observe(hero);
    onIdleAfterLoad(() => { loadSettled = true; updateLocal(); });
    motion.addEventListener('change', updateLocal);
    document.addEventListener('visibilitychange', updateLocal);
    labelLocal();
  }

  const reel = $('#reel-viewport');
  if (reel) {
    const controls = $('.reel-controls'), previous = $('#reel-prev'), next = $('#reel-next');
    const indicator = document.createElement('div');
    indicator.className = 'reel-indicator';
    indicator.setAttribute('role', 'group');
    indicator.setAttribute('aria-label', 'Gameplay reel scroll position');
    indicator.hidden = true;
    reel.after(indicator);

    let reelVisible = false, reelHovered = false, manualUntil = 0, snapStops = [], dotButtons = [];
    const maxScroll = () => Math.max(0, reel.scrollWidth - reel.clientWidth);
    const computeStops = () => {
      const max = maxScroll();
      if (max < 2) return [];
      const clips = [...reel.querySelectorAll('.reel-clip')];
      const stops = [];
      for (const clip of clips) {
        const target = Math.min(clip.offsetLeft, max);
        if (!stops.length || target - stops.at(-1) > 8) stops.push(target);
        if (target >= max - 4) break;
      }
      if (stops.length && max - stops.at(-1) > 8) stops.push(max);
      return stops;
    };
    const syncDots = () => {
      const max = maxScroll();
      const nextStops = computeStops();
      const changed = nextStops.length !== snapStops.length || nextStops.some((v, i) => Math.abs(v - snapStops[i]) > 2);
      snapStops = nextStops;
      indicator.hidden = snapStops.length < 2;
      if (indicator.hidden) return;
      if (changed) {
        indicator.replaceChildren();
        dotButtons = snapStops.map((target, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'reel-dot';
          btn.setAttribute('aria-label', `Jump to gameplay reel position ${idx + 1} of ${snapStops.length}`);
          btn.addEventListener('click', () => {
            manualUntil = Date.now() + 12000;
            reel.scrollTo({left: target, behavior: motion.matches ? 'instant' : 'smooth'});
          });
          indicator.append(btn);
          return btn;
        });
      }
      let activeIdx = 0;
      if (reel.scrollLeft >= max - 3) activeIdx = snapStops.length - 1;
      else {
        let bestDist = Infinity;
        snapStops.forEach((pos, idx) => {
          const dist = Math.abs(reel.scrollLeft - pos);
          if (dist < bestDist) { bestDist = dist; activeIdx = idx; }
        });
      }
      dotButtons.forEach((btn, idx) => {
        const active = idx === activeIdx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    };
    function updateReel() {
      controls.hidden = maxScroll() < 2;
      previous.disabled = reel.scrollLeft < 3;
      next.disabled = reel.scrollLeft >= maxScroll() - 3;
      syncDots();
    }
    function reelStep(direction) {
      const clip = reel.querySelector('.reel-clip');
      if (!clip) return;
      const gap = parseFloat(getComputedStyle(reel.querySelector('.reel-clips')).gap) || 0;
      reel.scrollBy({left: direction * (clip.getBoundingClientRect().width + gap), behavior: motion.matches ? 'instant' : 'smooth'});
    }
    previous.addEventListener('click', () => { manualUntil = Date.now() + 12000; reelStep(-1); });
    next.addEventListener('click', () => { manualUntil = Date.now() + 12000; reelStep(1); });
    reel.addEventListener('scroll', updateReel, {passive: true});
    reel.addEventListener('pointerenter', () => { reelHovered = true; });
    reel.addEventListener('pointerleave', () => { reelHovered = false; });
    reel.addEventListener('touchstart', () => { manualUntil = Date.now() + 12000; }, {passive: true});
    new ResizeObserver(updateReel).observe(reel);
    new IntersectionObserver(entries => { reelVisible = entries[0].isIntersecting; }, {threshold: .2}).observe(reel);
    setInterval(() => {
      if (motion.matches || document.hidden || !reelVisible || reelHovered || Date.now() < manualUntil || maxScroll() < 2) return;
      if (reel.scrollLeft >= maxScroll() - 3) reel.scrollTo({left: 0, behavior: 'smooth'});
      else reelStep(1);
    }, 5200);
    updateReel();
  }

  function initSpotlight() {
    const toolbar = $('.portfolio-toolbar');
    if (!toolbar) return;
    const candidates = ['gameplay','tools','ai','simulation'].map(tag => projects.find(p => p.video && splitFilter(p).includes(tag))).filter(Boolean);
    const curated = projects.filter(p => p.studyFocus).slice(0, 4);
    const featured = curated.length ? curated : [...new Map(candidates.map(p => [p.id, p])).values()];
    if (!featured.length) return;
    const stage = document.createElement('div');
    stage.className = 'project-spotlight';
    stage.setAttribute('aria-label', 'Featured project spotlight');
    stage.innerHTML = '<div class="spotlight-top"><span class="eyebrow">Featured Showcase</span><span class="spotlight-index"></span></div><div class="spotlight-stage"><button class="spotlight-art" type="button"><img width="960" height="540" loading="lazy" alt="" referrerpolicy="no-referrer"><span class="spotlight-play" aria-hidden="true">&#9654;</span><span class="spotlight-caption">Watch reel</span></button><div class="spotlight-copy"><p class="eyebrow spotlight-category"></p><h3></h3><p class="spotlight-description"></p><p class="spotlight-tech"></p><a class="text-link">Explore project <span aria-hidden="true">&#8599;</span></a></div></div><div class="spotlight-selector" role="group" aria-label="Choose a featured project"></div>';
    const selector = stage.querySelector('.spotlight-selector');
    selector.style.setProperty('--featured-count', featured.length);
    stage.querySelector('.spotlight-top .eyebrow').textContent = curated.length ? 'Selected Case Studies' : 'Featured Showcase';
    featured.forEach((p, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = '<span class="spotlight-number">0' + (index + 1) + '</span><span>' + escape(p.title) + '</span>';
      button.addEventListener('click', () => select(index, true));
      selector.append(button);
    });
    function select(index, animate = false) {
      const p = featured[index], art = stage.querySelector('.spotlight-art'), img = art.querySelector('img'), link = stage.querySelector('.text-link');
      art.dataset.project = p.id;
      art.dataset.play = 'true';
      art.setAttribute('aria-label', 'Watch ' + p.title);
      img.src = safeURL(p.image);
      img.alt = p.title + ' project preview';
      stage.querySelector('.spotlight-index').textContent = '0' + (index + 1) + ' / 0' + featured.length;
      stage.querySelector('.spotlight-category').textContent = p.category;
      stage.querySelector('h3').textContent = p.title;
      const paragraph = p.description.split(/\n/)[0];
      const summary = p.studyFocus || p.contributions || paragraph.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || paragraph;
      stage.querySelector('.spotlight-description').textContent = summary.length > 230 ? summary.slice(0, 227).replace(/\s+\S*$/, '') + '...' : summary;
      const techList = (p.technologies || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 4);
      stage.querySelector('.spotlight-tech').textContent = techList.join(' · ');
      link.href = 'work-' + p.id + '.html';
      link.textContent = p.studyFocus ? 'Read case study ↗' : 'Explore project ↗';
      [...selector.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      if (animate && !motion.matches) {
        const copy = stage.querySelector('.spotlight-copy');
        copy.getAnimations().forEach(a => a.cancel());
        copy.animate([{opacity: 0.35, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)'});
        img.getAnimations().forEach(a => a.cancel());
        img.animate([{opacity: 0.55, transform: 'scale(1.06)'}, {opacity: 0.9, transform: 'scale(1)'}], {duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)'});
      }
    }
    toolbar.before(stage);
    select(0);
  }

  const projectNodes = new Map([...document.querySelectorAll('#project-grid .project-card')].map(el => [el.dataset.id, el]));
  function render(append = false, animate = false) {
    if (!$('#project-grid')) return;
    const term = $('#project-search').value.trim().toLowerCase();
    const spotlight = $('.project-spotlight');
    if (spotlight) spotlight.hidden = !!term || filter !== 'all';
    const matches = sortProjects(projects.filter(p => (filter === 'all' || splitFilter(p).includes(filter)) && `${p.title} ${p.category} ${p.description || ''}`.toLowerCase().includes(term)));
    const visible = matches.slice(0, limit);
    const grid = $('#project-grid');
    const nodes = visible.map(p => {
      if (!projectNodes.has(p.id)) {
        const template = document.createElement('template');
        template.innerHTML = card(p);
        projectNodes.set(p.id, template.content.firstElementChild);
      }
      const el = projectNodes.get(p.id);
      el.dataset.discipline = discipline(p);
      if (!animate && !append) {
        reveals.unobserve(el);
        el.dataset.observed = 'true';
        el.classList.add('scroll-reveal', 'is-revealed');
        el.style.removeProperty('--reveal-delay');
        el.querySelectorAll('*').forEach(child => child.getAnimations().forEach(a => a.cancel()));
      }
      return el;
    });
    if (nodes.length) {
      if (append) nodes.forEach(el => { if (el.parentElement !== grid) grid.append(el); });
      else if (nodes.length !== grid.children.length || nodes.some((el, i) => el !== grid.children[i])) {
        grid.replaceChildren(...nodes);
        if (!motion.matches && !animate) {
          nodes.slice(0, 9).forEach((el, idx) => {
            el.animate([{opacity: 0, transform: 'translateY(16px) scale(0.98)'}, {opacity: 1, transform: 'none'}], {
              duration: 340, delay: idx * 32, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards'
            });
          });
        }
      }
    } else grid.innerHTML = '<p class="empty-state">No projects found. Try another search or category.</p>';
    $('#project-count').textContent = `Showing ${visible.length} of ${matches.length} ${filter === 'all' ? '' : 'matching '}projects`;
    $('#load-more').hidden = limit >= matches.length;
    $('#load-status').textContent = matches.length ? `${Math.max(0, matches.length - visible.length)} more ${filter === 'all' ? 'projects' : 'matching projects'}${visible.length === matches.length ? ' · You’ve reached the end' : ''}` : 'Clear your search to explore the portfolio.';
    if (animate || append) observeCards();
    observeImpressions(nodes);
  }

  const topbar = $('.topbar');
  $('#menu-toggle')?.addEventListener('click', () => {
    topbar?.classList.toggle('menu-open');
    $('#menu-toggle').setAttribute('aria-expanded', String(topbar?.classList.contains('menu-open')));
  });

  const sections = [...document.querySelectorAll('main>section')];
  const onePage = document.body.dataset.layout !== 'multi-page';
  let navigationTimeout = 0;

  function setActiveSection(id) {
    document.querySelectorAll('#nav a').forEach(a => {
      if (onePage ? a.hash === '#' + id : a.getAttribute('href') === id + '.html') {
        if (a.getAttribute('aria-current') !== 'location') a.setAttribute('aria-current', 'location');
      } else if (a.hasAttribute('aria-current')) a.removeAttribute('aria-current');
    });
  }

  function activeFromScroll() {
    if (!sections.length) return;
    const threshold = Math.max(130, Math.min(innerHeight * .38, 300));
    let id = sections[0].id;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= threshold) id = section.id;
    }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) id = sections.at(-1).id;
    setActiveSection(id);
  }

  function finishNavigation() {
    clearTimeout(navigationTimeout);
    navigationTarget = '';
    activeFromScroll();
    document.querySelectorAll('.scroll-reveal:not(.is-revealed)').forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < innerHeight - 20 && rect.bottom > 20) {
        reveals.unobserve(el);
        sectionObserver.unobserve(el);
        revealElement(el);
      }
    });
  }

  function arrivedAtTarget() {
    const target = document.getElementById(navigationTarget);
    if (!target) return true;
    const top = target.getBoundingClientRect().top;
    const desired = target.id === 'home' ? 0 : parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    return Math.abs(top - desired) < 110 || target === sections.at(-1) && innerHeight + scrollY >= document.documentElement.scrollHeight - 3;
  }

  function settleNavigation() {
    if (!navigationTarget) return;
    if (arrivedAtTarget()) finishNavigation();
    else navigationTimeout = setTimeout(settleNavigation, 250);
  }

  function beginNavigation(id) {
    navigationTarget = id;
    setActiveSection(id);
    clearTimeout(navigationTimeout);
    navigationTimeout = setTimeout(settleNavigation, 2200);
  }

  document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => {
    if (onePage) beginNavigation(a.hash.slice(1));
    topbar?.classList.remove('menu-open');
    $('#menu-toggle')?.setAttribute('aria-expanded', 'false');
  }));

  document.addEventListener('click', event => {
    if (topbar?.classList.contains('menu-open') && !event.target.closest('.topbar')) {
      topbar.classList.remove('menu-open');
      $('#menu-toggle')?.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && topbar?.classList.contains('menu-open')) {
      topbar.classList.remove('menu-open');
      $('#menu-toggle')?.setAttribute('aria-expanded', 'false');
      $('#menu-toggle')?.focus();
    }
  });

  const aliases = {entrance:'home',hero:'home',control:'about',skills:'about',projects:'portfolio',career:'about',resume:'about'};
  if (onePage && aliases[location.hash.slice(1)]) {
    const id = aliases[location.hash.slice(1)];
    if (document.getElementById(id)) {
      history.replaceState(null, '', '#' + id);
      beginNavigation(id);
      document.getElementById(id).scrollIntoView();
    }
  }

  addEventListener('scroll', () => { if (navigationTarget && arrivedAtTarget()) finishNavigation(); else if (!navigationTarget) activeFromScroll(); }, {passive: true});
  addEventListener('scrollend', event => { if (navigationTarget && (event.target === document || event.target === window) && arrivedAtTarget()) finishNavigation(); });
  addEventListener('wheel', () => { if (navigationTarget) finishNavigation(); }, {passive: true});
  addEventListener('touchstart', () => { if (navigationTarget) finishNavigation(); }, {passive: true});
  addEventListener('keydown', event => { if (navigationTarget && ['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) finishNavigation(); });
  activeFromScroll();

  (function initScrollProgress() {
    const progressBar = $('.topbar-progress');
    if (!progressBar) return;

    const sectionNames = { home: 'Home', about: 'About', portfolio: 'Portfolio', services: 'Services', fab: 'Fab', hire: 'Hire On', contact: 'Contact' };
    const segmented = onePage && sections.length > 1 && window.ScrollProgress;
    let segmentEls = [], rail = null, railFill = null, railItems = [], progressFrame = 0;

    if (segmented) {
      progressBar.removeAttribute('aria-hidden');
      progressBar.classList.add('is-segmented');
      progressBar.setAttribute('role', 'progressbar');
      progressBar.setAttribute('aria-label', 'Section reading progress');
      progressBar.setAttribute('aria-valuemin', '0');
      progressBar.setAttribute('aria-valuemax', '100');
      progressBar.setAttribute('aria-valuenow', '0');

      const railNav = document.createElement('nav');
      railNav.className = 'scroll-rail';
      railNav.setAttribute('aria-label', 'Section scroll progress');
      railNav.dataset.tone = 'dark';
      railNav.innerHTML = '<div class="scroll-rail-track" aria-hidden="true"><span class="scroll-rail-fill"></span></div>';
      rail = railNav;
      railFill = railNav.querySelector('.scroll-rail-fill');

      sections.forEach(section => {
        const label = sectionNames[section.id] || section.id;

        const seg = document.createElement('span');
        seg.className = 'topbar-progress-segment';
        seg.dataset.section = section.id;
        seg.innerHTML = '<span class="topbar-progress-fill"></span>';
        progressBar.append(seg);
        segmentEls.push({ el: seg, fill: seg.querySelector('.topbar-progress-fill') });

        const item = document.createElement('a');
        item.className = 'scroll-rail-item';
        item.href = '#' + section.id;
        item.dataset.section = section.id;
        item.innerHTML = `<span class="scroll-rail-pct" aria-hidden="true"></span><span class="scroll-rail-label">${escape(label)}</span><span class="scroll-rail-tick" aria-hidden="true"></span>`;
        item.addEventListener('click', () => beginNavigation(section.id));
        railNav.append(item);
        railItems.push({ el: item, pct: item.querySelector('.scroll-rail-pct') });
      });

      document.body.append(railNav);
    } else {
      progressBar.removeAttribute('aria-hidden');
      progressBar.setAttribute('role', 'progressbar');
      progressBar.setAttribute('aria-label', 'Page reading progress');
      progressBar.setAttribute('aria-valuemin', '0');
      progressBar.setAttribute('aria-valuemax', '100');
    }

    const updateProgress = () => {
      progressFrame = 0;
      const docHeight = document.documentElement.scrollHeight;
      if (!segmented) {
        const max = docHeight - innerHeight;
        const ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
        progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
        progressBar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
        return;
      }

      const rects = sections.map(section => ({
        id: section.id,
        label: sectionNames[section.id] || section.id,
        top: section.offsetTop,
        height: section.offsetHeight
      }));
      const themeMode = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      const state = window.ScrollProgress.computeSectionProgress(rects, scrollY, innerHeight, docHeight, themeMode);
      progressBar.setAttribute('aria-valuenow', String(Math.round(state.overall * 100)));
      progressBar.setAttribute('aria-valuetext', `${sectionNames[state.activeId] || state.activeId} · ${Math.round(state.overall * 100)}%`);

      state.sections.forEach((sec, index) => {
        const seg = segmentEls[index];
        if (seg) {
          seg.el.style.flexGrow = String(sec.weight);
          seg.fill.style.transform = `scaleX(${sec.progress.toFixed(4)})`;
          seg.el.classList.toggle('is-active', sec.active);
          seg.el.classList.toggle('is-completed', sec.completed);
        }
        const railItem = railItems[index];
        if (railItem) {
          railItem.el.classList.toggle('is-active', sec.active);
          railItem.el.classList.toggle('is-completed', sec.completed);
          if (sec.active) {
            railItem.el.setAttribute('aria-current', 'location');
            railItem.pct.textContent = `${Math.round(sec.progress * 100)}%`;
          } else {
            railItem.el.removeAttribute('aria-current');
            railItem.pct.textContent = '';
          }
        }
      });

      if (rail && railFill) {
        rail.dataset.tone = state.activeTone;
        railFill.style.transform = `scaleY(${state.overall.toFixed(4)})`;
      }
    };

    const scheduleProgress = () => {
      if (!progressFrame) progressFrame = requestAnimationFrame(updateProgress);
    };

    addEventListener('scroll', scheduleProgress, {passive: true});
    addEventListener('resize', scheduleProgress, {passive: true});
    window.addEventListener('portfolio-theme-change', scheduleProgress);
    if (window.ResizeObserver) new ResizeObserver(scheduleProgress).observe(document.body);
    updateProgress();
  })();

  (function initDescriptionProgress() {
    const bar = $('.description-progress');
    const copy = $('.project-page-copy');
    if (!bar || !copy || !window.ScrollProgress?.computeDescriptionProgress) return;
    const fill = bar.querySelector('.description-progress-fill');
    const pct = bar.querySelector('.description-progress-pct');
    const detailId = location.pathname.match(/work-([a-zA-Z0-9_-]+)\.html$/)?.[1] || '';
    let frame = 0, readRecorded = false;

    bar.hidden = false;
    if (detailId) {
      recordProjectActivity(detailId, 'view');
      emitHealthMetric(detailId, 'open');
      startDwell(detailId);
    }

    const update = () => {
      frame = 0;
      const rect = copy.getBoundingClientRect();
      const copyTop = rect.top + scrollY;
      const ratio = window.ScrollProgress.computeDescriptionProgress(
        copyTop,
        rect.height,
        scrollY,
        innerHeight,
        document.documentElement.scrollHeight
      );
      const percent = Math.round(ratio * 100);
      if (fill) fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (pct) pct.textContent = `${percent}%`;
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-valuetext', `${percent}% read`);
      bar.classList.toggle('is-complete', percent >= 100);
      if (detailId && !readRecorded && percent >= 65) {
        readRecorded = true;
        recordProjectActivity(detailId, 'read');
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    addEventListener('scroll', schedule, {passive: true});
    addEventListener('resize', schedule, {passive: true});
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(schedule);
      ro.observe(copy);
      ro.observe(document.body);
    }
    update();
  })();

  (function initThemeToggle() {
    const toggle = $('#theme-toggle');
    const root = document.documentElement;
    const syncUI = mode => {
      const isLight = mode === 'light';
      root.dataset.theme = mode;
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isLight ? '#F6F4EE' : '#07080C');
      if (!toggle) return;
      toggle.setAttribute('aria-pressed', String(isLight));
      toggle.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
      const icon = toggle.querySelector('.theme-icon');
      const label = toggle.querySelector('.theme-label');
      if (icon) icon.innerHTML = isLight ? '&#9790;' : '&#9728;';
      if (label) label.textContent = isLight ? 'Dark' : 'Light';
    };
    const initial = root.dataset.theme === 'light' ? 'light' : 'dark';
    syncUI(initial);
    toggle?.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem('portfolio-theme', next);
        localStorage.setItem('portfolio-theme-version', root.dataset.themeVersion || '1');
      } catch {}
      syncUI(next);
      window.dispatchEvent(new Event('portfolio-theme-change'));
    });
  })();

  document.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.filter; limit = batchSize;
    document.querySelectorAll('[data-filter]').forEach(el => el.setAttribute('aria-pressed', String(el === b)));
    render();
  }));

  $('#project-sort')?.addEventListener('change', e => {
    sortMode = e.target.value;
    limit = batchSize;
    render();
  });

  let searchTimer;
  $('#project-search')?.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { limit = batchSize; render(); }, 140); });

  $('#load-more')?.addEventListener('click', () => {
    const count = $('#project-grid').children.length;
    limit += batchSize;
    render(true);
    const added = $('#project-grid').children[count];
    added?.querySelector('button')?.focus({preventScroll: true});
    added?.scrollIntoView({behavior: motion.matches ? 'instant' : 'smooth', block: 'start'});
  });

  function youtubeID(url) {
    try {
      const u = new URL(url);
      if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0];
      if (['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)) return u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).at(-1);
    } catch {}
    return null;
  }

  function playEmbedded(id, container = $('.detail-media')) {
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return;
    if (location.protocol === 'file:') {
      const notice = document.createElement('div');
      notice.className = 'video-setup';
      notice.innerHTML = '<strong>Open the portfolio through the local server to play this video here.</strong><p>YouTube requires a website address for embedded playback. In this project folder, run <code>node tools/admin-server.cjs</code>, then open <a href="http://127.0.0.1:3000/">http://127.0.0.1:3000/</a>.</p>';
      container.replaceChildren(notice);
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    iframe.title = ($('#project-title')?.textContent || $('.project-page h1')?.textContent || 'Project') + ' — gameplay video';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    container.replaceChildren(iframe);
    iframe.focus();
  }

  function openProject(p, autoplay = false) {
    const video = safeURL(p.video), link = safeURL(p.link), thumb = safeURL(p.image), yt = youtubeID(video);
    const localVideo = video && /\.(mp4|webm)$/i.test(video);
    const media = localVideo
      ? `<video src="${escape(video)}" controls playsinline preload="metadata" poster="${escape(thumb)}"></video>`
      : yt && /^[a-zA-Z0-9_-]{11}$/.test(yt)
        ? `<button class="video-consent" data-youtube="${escape(yt)}" aria-label="Play ${escape(p.title)} video"><img src="${escape(thumb)}" alt="${escape(p.title)}" referrerpolicy="no-referrer"><span class="video-play-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="m8 4 12 8-12 8z"/></svg></span></button>`
        : `<img src="${escape(thumb)}" alt="${escape(p.title)}" referrerpolicy="no-referrer">`;
    const badgeLabel = p.badge === 'featured' ? 'Featured' : p.badge === 'new' ? 'New' : '';
    $('#project-category').innerHTML = `${escape(p.category)}${badgeLabel ? ` <span class="detail-badge detail-badge--${escape(p.badge)}">${badgeLabel}</span>` : ''}`;
    const techItems = (p.technologies || '').split(',').map(t => t.trim()).filter(Boolean);
    $('#project-detail').dataset.projectId = p.id;
    $('#project-detail').innerHTML = `<div class="detail-media">${media}</div><div class="detail-heading"><h2 id="project-title">${escape(p.title)}</h2>${link && link !== video && !youtubeID(link) ? `<a class="button secondary" href="${escape(link)}" target="_blank" rel="noopener">Project page &#8599;</a>` : ''}</div><p class="detail-description">${escape(p.description || 'Explore the project footage for a closer look at this experience.')}</p>${p.contributions ? `<h3 class="detail-label">My Contributions</h3><p class="detail-description">${escape(p.contributions)}</p>` : ''}${techItems.length ? `<h3 class="detail-label">Technologies</h3><p class="detail-tech-line">${escape(techItems.join(' · '))}</p>` : ''}`;
    if (p.studyFocus) $('#project-detail').insertAdjacentHTML('beforeend', '<p class="detail-study-cta"><a class="button secondary" href="work-' + escape(p.id) + '.html">Read the full case study &#8599;</a></p>');
    recordProjectActivity(p.id, 'view');
    if (autoplay) recordProjectActivity(p.id, 'play');
    emitHealthMetric(p.id, 'open');
    startDwell(p.id);
    $('#project-dialog').showModal();
    $('#project-dialog').scrollTop = 0;
    if (autoplay && yt) playEmbedded(yt);
    else if (autoplay && localVideo) $('.detail-media video').play().catch(() => {});
  }

  document.addEventListener('click', e => {
    const outboundLink = e.target.closest('#project-detail a[href], .project-facts a[target="_blank"], .spotlight-copy a.text-link');
    if (outboundLink) {
      const detailPid = $('#project-detail')?.dataset.projectId || location.pathname.match(/work-([a-zA-Z0-9_-]+)\.html$/)?.[1] || outboundLink.getAttribute('href')?.match(/work-([a-zA-Z0-9_-]+)\.html$/)?.[1];
      if (detailPid) emitHealthMetric(detailPid, 'link_click', {}, true);
    }
    const a = e.target.closest('[data-project]');
    if (a) {
      if (a.tagName === 'A') emitHealthMetric(a.dataset.project, 'link_click', {}, e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1);
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
        const p = projects.find(p => p.id === a.dataset.project);
        if (p) { e.preventDefault(); openProject(p, a.dataset.play === 'true'); }
      }
    }
    const play = e.target.closest('[data-youtube]');
    if (play) {
      e.preventDefault();
      const activeId = $('#project-detail')?.dataset.projectId || location.pathname.match(/work-([a-zA-Z0-9_-]+)\.html$/)?.[1];
      if (activeId) recordProjectActivity(activeId, 'play');
      playEmbedded(play.dataset.youtube, play.closest('.detail-media, .project-page-media'));
    }
  });

  $('#close-project')?.addEventListener('click', () => $('#project-dialog').close());
  $('#project-dialog')?.addEventListener('close', () => { flushDwell(false); $('#project-detail').innerHTML = ''; delete $('#project-detail').dataset.projectId; });

  if ($('#copy-email')) $('#copy-email').hidden = false;
  $('#copy-email')?.addEventListener('click', async () => {
    const email = $('.email-address').textContent;
    try {
      await navigator.clipboard.writeText(email);
      $('#copy-email').textContent = 'Email copied ✓';
      $('#announcement').textContent = 'Email copied';
    } catch {
      $('#copy-email').textContent = 'Select the address below';
      const range = document.createRange();
      range.selectNodeContents($('.email-address'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });

  const contactDialog = $('#contact-dialog');
  const startConversationBtn = $('#start-conversation');
  if (contactDialog && startConversationBtn) {
    const recipient = startConversationBtn.dataset.email || $('.email-address')?.textContent?.trim() || '';
    const nameInput = $('#contact-name');
    const subjectInput = $('#contact-subject');
    const bodyInput = $('#contact-body');
    const gmailLink = $('#contact-gmail');
    const mailtoLink = $('#contact-mailto');
    const copyBtn = $('#contact-copy');
    const feedback = $('#contact-feedback');
    const syncContactLinks = () => {
      const sender = (nameInput?.value || '').trim();
      const subject = (subjectInput?.value || '').trim() || (sender ? `Portfolio inquiry from ${sender}` : 'Portfolio inquiry');
      const rawBody = (bodyInput?.value || '').trim();
      const body = sender && rawBody ? `${rawBody}\n\n— ${sender}` : sender && !rawBody ? `Hi,\n\nI'd like to discuss a project.\n\n— ${sender}` : rawBody;
      if (gmailLink) {
        const params = new URLSearchParams({ view: 'cm', fs: '1', to: recipient, su: subject });
        if (body) params.set('body', body);
        gmailLink.href = `https://mail.google.com/mail/?${params.toString()}`;
      }
      if (mailtoLink) {
        const mailParams = new URLSearchParams({ subject });
        if (body) mailParams.set('body', body);
        mailtoLink.href = `mailto:${recipient}?${mailParams.toString()}`;
      }
      return { subject, body };
    };
    syncContactLinks();
    [nameInput, subjectInput, bodyInput].forEach(el => el?.addEventListener('input', syncContactLinks));
    startConversationBtn.addEventListener('click', e => {
      e.preventDefault();
      if (feedback) feedback.textContent = '';
      contactDialog.showModal();
      nameInput?.focus();
    });
    $('#close-contact')?.addEventListener('click', () => contactDialog.close());
    contactDialog.addEventListener('click', e => {
      if (e.target === contactDialog) contactDialog.close();
    });
    copyBtn?.addEventListener('click', async () => {
      const { subject, body } = syncContactLinks();
      const formatted = body ? `To: ${recipient}\nSubject: ${subject}\n\n${body}` : recipient;
      try {
        await navigator.clipboard.writeText(formatted);
        if (feedback) feedback.textContent = body ? 'Email and drafted message copied to clipboard ✓' : `Copied ${recipient} to clipboard ✓`;
        $('#announcement').textContent = 'Contact details copied';
      } catch {
        if (feedback) feedback.textContent = `Copy directly: ${recipient}`;
      }
    });
  }

  try {
    projects = JSON.parse($('#portfolio-data').textContent);
    projects.forEach(p => syncCardStats(p.id));
    initSpotlight();
    if ($('.portfolio-toolbar')) $('.portfolio-toolbar').hidden = false;
    render(false, true);
  } catch {
    if ($('#project-count')) $('#project-count').textContent = 'Project data could not load. Reload the page to try again.';
  }

  if ($('#fab-grid')) {
    try {
      const listings = JSON.parse($('#fab-data').textContent), batch = 3;
      let shown = Math.min(batch, listings.length);
      const update = () => {
        $('#fab-load-more').hidden = shown >= listings.length;
        $('#fab-count').textContent = listings.length ? `Showing ${shown} of ${listings.length} listings` : 'Listings are being prepared.';
      };
      $('#fab-load-more').addEventListener('click', () => {
        const more = listings.slice(shown, shown + batch);
        $('#fab-grid').insertAdjacentHTML('beforeend', more.map(item => `<article class="fab-card"><div class="fab-art">${item.image?`<img src="${escape(safeURL(item.image))}" alt="${escape(item.title)} artwork" loading="lazy" referrerpolicy="no-referrer">`:'<span aria-hidden="true">FAB</span>'}</div><div class="fab-copy"><span class="eyebrow">Fab Listing</span><h3>${escape(item.title)}</h3><p>${escape(item.description)}</p><a class="text-link" href="${escape(safeURL(item.url))}" target="_blank" rel="noopener">${item.url.includes('/portal/')?'Publisher preview':'View on Fab'} &#8599;</a></div></article>`).join(''));
        shown += more.length;
        update();
        document.querySelectorAll('#fab-grid .fab-card:not([data-observed])').forEach(registerReveal);
        $('#fab-grid .fab-card:nth-child(' + (shown - more.length + 1) + ')')?.scrollIntoView({behavior: motion.matches ? 'instant' : 'smooth', block: 'nearest'});
      });
      update();
    } catch { $('#fab-count').textContent = 'Fab listings could not load.'; }
  }

  const rigMount = $('#portfolio-rig-mount');
  if (rigMount) {
    const partBanner = $('#lab-inline-part');
    const explodeBtn = $('#lab-inline-explode');
    const inlineFireBtn = $('#lab-inline-fire');
    const inlineSfxBtn = $('#lab-inline-sfx');
    const modeButtons = [...document.querySelectorAll('[data-inline-mode]')];
    let rigController = null;
    let currentMode = 'patrol';
    let exploded = false;
    let sfxEnabled = true;

    const bootInlineRig = async () => {
      try {
        const scriptEl = document.querySelector('script[src*="assets/js/portfolio.js"]');
        const modUrl = scriptEl ? new URL('unreal-rig-3d.js', scriptEl.src).href : './assets/js/unreal-rig-3d.js';
        const { initUnrealRigLab } = await import(modUrl);
        rigController = await initUnrealRigLab(rigMount, {
          compact: true,
          mode: currentMode,
          explode: exploded ? 0.78 : 0,
          audioEnabled: sfxEnabled,
          theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
          accent: document.documentElement.dataset.accent || 'vermilion',
          onInspectPart: part => {
            if (!partBanner) return;
            if (!part) {
              partBanner.hidden = true;
              partBanner.textContent = '';
              return;
            }
            partBanner.hidden = false;
            partBanner.textContent = `${part.title} — ${part.spec}`;
          }
        });
      } catch {
        rigMount.innerHTML = '<div class="lab-fallback"><strong>3D Sentinel Preview</strong><p>Open the fullscreen 3D Lab to explore the interactive rig.</p></div>';
      }
    };

    modeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        currentMode = btn.dataset.inlineMode;
        modeButtons.forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
        rigController?.setMode(currentMode);
      });
    });

    inlineFireBtn?.addEventListener('click', () => {
      rigController?.fire();
    });

    explodeBtn?.addEventListener('click', () => {
      exploded = !exploded;
      explodeBtn.setAttribute('aria-pressed', String(exploded));
      rigController?.setExplode(exploded ? 0.78 : 0);
    });

    inlineSfxBtn?.addEventListener('click', () => {
      sfxEnabled = !sfxEnabled;
      inlineSfxBtn.setAttribute('aria-pressed', String(sfxEnabled));
      inlineSfxBtn.textContent = sfxEnabled ? 'SFX: On' : 'SFX: Off';
      rigController?.setAudioEnabled(sfxEnabled);
    });

    window.addEventListener('portfolio-theme-change', () => {
      rigController?.setTheme(
        document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
        document.documentElement.dataset.accent || 'vermilion'
      );
    });
    window.addEventListener('pagehide', () => rigController?.dispose());
    bootInlineRig();
  }
})();
