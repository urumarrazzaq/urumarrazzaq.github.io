(() => {
  'use strict';

  const deck = document.getElementById('wrapped-deck');
  const book = document.getElementById('passport-book');
  const tiltRig = document.getElementById('passport-tilt-rig');
  if (!deck || !book) return;

  const sheets = [...book.querySelectorAll('.passport-sheet')];
  const sheetCount = sheets.length; // 7 double-sided sheets -> 8 spreads (0..7)
  const totalSpreads = sheetCount + 1;

  const tabs = [...document.querySelectorAll('[data-wrapped-jump]')];
  const prevBtn = document.getElementById('wrapped-prev');
  const nextBtn = document.getElementById('wrapped-next');
  const counterEl = document.getElementById('wrapped-counter');
  const replayBtn = document.getElementById('wrapped-replay');
  const copyBtn = document.getElementById('wrapped-copy');
  const copyFeedback = document.getElementById('wrapped-copy-feedback');
  const startBtns = [...document.querySelectorAll('[data-wrapped-start]')];
  const themeBtn = document.getElementById('wrapped-theme-toggle');
  const soundBtn = document.getElementById('passport-sound');
  const stampInfo = document.getElementById('passport-stamp-info');
  const quoteBtns = [...document.querySelectorAll('[data-wrapped-quote-idx]')];
  const quoteText = document.getElementById('wrapped-quote-text');
  const quoteName = document.getElementById('wrapped-quote-name');
  const quoteRole = document.getElementById('wrapped-quote-role');
  const announcement = document.getElementById('wrapped-announcement');

  const dataNode = document.getElementById('wrapped-data');
  let wrappedData = null;
  try {
    wrappedData = dataNode ? JSON.parse(dataNode.textContent || '{}') : null;
  } catch {
    wrappedData = null;
  }

  const gsapLib = window.gsap || null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(pointer: fine)');
  const tabLabels = ['Cover', 'Your Year', 'Built', 'Footage', 'Skills', 'Rhythm', 'Exit', 'Back'];

  let activeIndex = 0;
  let soundEnabled = true;
  let audioCtx = null;
  let isInitial = true;
  let pendingTimers = [];

  function clearFlipTimers() {
    pendingTimers.forEach(id => clearTimeout(id));
    pendingTimers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers = pendingTimers.filter(t => t !== id);
      fn();
    }, ms);
    pendingTimers.push(id);
  }

  // Theme sync with portfolio
  const syncThemeButton = () => {
    if (!themeBtn) return;
    const isLight = document.documentElement.dataset.theme === 'light';
    themeBtn.setAttribute('aria-pressed', String(isLight));
    themeBtn.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
    const icon = themeBtn.querySelector('.theme-icon');
    const label = themeBtn.querySelector('.theme-label');
    if (icon) icon.textContent = isLight ? '\u263D' : '\u2600';
    if (label) label.textContent = isLight ? 'Dark' : 'Light';
  };
  syncThemeButton();
  themeBtn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      const ver = document.documentElement.dataset.themeVersion || '1';
      localStorage.setItem('portfolio-theme', next);
      localStorage.setItem('portfolio-theme-version', ver);
    } catch {}
    syncThemeButton();
  });

  // Web Audio API paper rustle, riffle, and rubber-stamp thump (opt-in)
  function getAudioCtx() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playPaperRustle(delaySec = 0) {
    if (!soundEnabled || reducedMotion.matches) return;
    const ctx = getAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const dur = 0.22;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.sin((i / bufSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.28;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + dur);
    filter.Q.value = 1.25;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  function playStampThump(delaySec = 0) {
    if (!soundEnabled || reducedMotion.matches) return;
    const ctx = getAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const sGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(sGain);
    sGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  if (soundBtn) {
    soundBtn.setAttribute('aria-pressed', String(soundEnabled));
    soundBtn.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
  }

  // Unlock Web Audio cleanly on first user gesture so default-on sound works in browsers
  const unlockAudio = () => {
    if (!soundEnabled || reducedMotion.matches) return;
    getAudioCtx();
  };
  document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  document.addEventListener('keydown', unlockAudio, { once: true });

  soundBtn?.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute('aria-pressed', String(soundEnabled));
    soundBtn.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
    if (soundEnabled) playPaperRustle(0);
  });

  // Return visible front/back face elements for a given spread (0..5)
  function getVisibleFaces(spread) {
    const faces = [];
    if (spread === 0) {
      faces.push(sheets[0].querySelector('.passport-face--front'));
    } else if (spread === totalSpreads - 1) {
      faces.push(sheets[sheetCount - 1].querySelector('.passport-face--back'));
    } else {
      faces.push(sheets[spread - 1].querySelector('.passport-face--back'));
      faces.push(sheets[spread].querySelector('.passport-face--front'));
    }
    return faces.filter(Boolean);
  }

  function updatePaperThickness(spread) {
    const leftThick = Math.min(16, spread * 2.5);
    const rightThick = Math.min(16, (sheetCount - spread) * 2.5);
    book.style.setProperty('--left-thick', `${leftThick}px`);
    book.style.setProperty('--right-thick', `${rightThick}px`);
  }

  function restingSheetZ(sheetIdx, spread) {
    return sheetIdx < spread ? (sheetIdx + 1) * 2 : (sheetCount - sheetIdx) * 2;
  }

  function setSheetTransform(sheet, zPx, flipped) {
    sheet.style.transform = `translateZ(${zPx}px) rotateY(${flipped ? -180 : 0}deg)`;
  }

  function applyRestingStack(spread) {
    sheets.forEach((sheet, i) => {
      const flipped = i < spread;
      sheet.classList.remove('is-turning');
      sheet.classList.toggle('is-flipped', flipped);
      sheet.style.zIndex = String(flipped ? i + 1 : sheetCount - i);
      setSheetTransform(sheet, restingSheetZ(i, spread), flipped);
    });
    updatePaperThickness(spread);
  }

  function updateFaceAccessibility(spread, extraVisible = []) {
    const resting = getVisibleFaces(spread);
    const restingSet = new Set(resting);
    const visible = new Set([...resting, ...extraVisible]);
    sheets.forEach(sheet => {
      sheet.querySelectorAll('.passport-face').forEach(face => {
        const isShown = visible.has(face);
        face.setAttribute('aria-hidden', String(!isShown));
        face.classList.toggle('is-mobile-visible', restingSet.has(face));
      });
    });
  }

  function animateCounters(faces) {
    faces.forEach(face => {
      face.querySelectorAll('[data-wrapped-count]').forEach(el => {
        const target = Number(el.dataset.wrappedCount || 0);
        const suffix = el.dataset.wrappedSuffix || '';
        const decimals = Number(el.dataset.wrappedDecimals || 0);
        const formatFinal = () => el.dataset.wrappedFinal || `${target.toFixed(decimals)}${suffix}`;

        if (reducedMotion.matches || !Number.isFinite(target)) {
          el.textContent = formatFinal();
          return;
        }
        const duration = 760;
        const start = performance.now();
        const step = now => {
          if (reducedMotion.matches) {
            el.textContent = formatFinal();
            return;
          }
          const progress = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = target * eased;
          if (progress >= 1) {
            el.textContent = formatFinal();
          } else if (decimals > 0) {
            el.textContent = `${current.toFixed(decimals)}${suffix}`;
          } else {
            el.textContent = `${Math.round(current).toLocaleString()}${suffix}`;
          }
          if (progress < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    });
  }

  function animateBars(faces) {
    faces.forEach(face => {
      const bars = [...face.querySelectorAll('.wrapped-bar-fill')];
      bars.forEach((bar, idx) => {
        const scale = Number(bar.dataset.scale || 1);
        if (reducedMotion.matches || !gsapLib) {
          bar.style.transform = `scaleX(${scale})`;
          return;
        }
        gsapLib.killTweensOf(bar);
        gsapLib.fromTo(
          bar,
          { scaleX: 0 },
          { scaleX: scale, duration: 0.72, delay: 0.12 + idx * 0.07, ease: 'power3.out' }
        );
      });
    });
  }

  function animateStamps(faces) {
    if (reducedMotion.matches) return;
    let stampIdx = 0;
    faces.forEach(face => {
      face.querySelectorAll('.passport-stamp, .pm-mstamp[data-stamp-note]').forEach(stamp => {
        const delay = 120 + stampIdx * 75;
        stampIdx += 1;
        schedule(() => {
          stamp.classList.remove('is-restamping');
          void stamp.offsetWidth;
          stamp.classList.add('is-restamping');
          playStampThump(0);
        }, delay);
      });
    });
  }

  function hideStampInfo() {
    if (stampInfo) {
      stampInfo.hidden = true;
      stampInfo.textContent = '';
    }
  }

  function showStampInfo(label, note) {
    if (!stampInfo || !note) return;
    stampInfo.textContent = '';
    if (label) {
      const strong = document.createElement('strong');
      strong.textContent = `${label}:`;
      stampInfo.appendChild(strong);
    }
    stampInfo.appendChild(document.createTextNode(note));
    stampInfo.hidden = false;
  }

  function goToSpread(nextIndex) {
    const clamped = Math.max(0, Math.min(totalSpreads - 1, nextIndex));
    if (!isInitial && clamped === activeIndex) return;

    const prevIndex = activeIndex;
    const forward = clamped > prevIndex;
    activeIndex = clamped;
    hideStampInfo();
    clearFlipTimers();

    // Update spread positioning attribute (drives book translateX centering)
    book.dataset.spread = String(activeIndex);
    book.classList.toggle('is-closed-front', activeIndex === 0);
    book.classList.toggle('is-closed-back', activeIndex === totalSpreads - 1);

    // Sync bookmark tabs & controls
    tabs.forEach((tab, idx) => {
      const active = idx === activeIndex;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-current', active ? 'step' : 'false');
    });

    if (counterEl) {
      counterEl.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(totalSpreads).padStart(2, '0')}`;
    }
    if (prevBtn) {
      prevBtn.disabled = activeIndex === 0;
      prevBtn.textContent = activeIndex === 1 ? '\u2190 Cover' : '\u2190 Prev';
    }
    if (nextBtn) {
      nextBtn.disabled = activeIndex === totalSpreads - 1;
      nextBtn.textContent =
        activeIndex === 0
          ? 'Open Passport \u2192'
          : activeIndex === totalSpreads - 2
            ? 'Back Cover \u2192'
            : activeIndex === totalSpreads - 1
              ? 'Closed'
              : 'Next Spread \u2192';
    }

    const label = tabLabels[activeIndex] || `Spread ${activeIndex + 1}`;
    if (announcement) {
      announcement.textContent = `Showing ${label} (${activeIndex + 1} of ${totalSpreads})`;
    }

    if (isInitial || reducedMotion.matches) {
      applyRestingStack(activeIndex);
      updateFaceAccessibility(activeIndex);
      const visible = getVisibleFaces(activeIndex);
      animateCounters(visible);
      animateBars(visible);
      isInitial = false;
      return;
    }

    // Real physical multi-sheet staggered 3D riffle flip
    const distance = Math.abs(activeIndex - prevIndex);
    const staggerMs = distance > 1 ? 95 : 0;
    const flipDurationMs = 740;

    // Immediately settle any sheet outside the currently flipping range so rapid clicks never strand a sheet
    sheets.forEach((sheet, idx) => {
      const inForward = forward && idx >= prevIndex && idx < activeIndex;
      const inBackward = !forward && idx >= activeIndex && idx < prevIndex;
      if (!inForward && !inBackward) {
        const flipped = idx < activeIndex;
        sheet.classList.remove('is-turning');
        sheet.classList.toggle('is-flipped', flipped);
        sheet.style.zIndex = String(flipped ? idx + 1 : sheetCount - idx);
        setSheetTransform(sheet, restingSheetZ(idx, activeIndex), flipped);
      }
    });

    if (forward) {
      for (let k = prevIndex; k < activeIndex; k++) {
        const order = k - prevIndex;
        const delay = order * staggerMs;
        const sheet = sheets[k];
        schedule(() => {
          sheet.style.zIndex = String(40 + (sheetCount - k));
          sheet.classList.add('is-turning');
          sheet.classList.add('is-flipped');
          setSheetTransform(sheet, 26 + (sheetCount - k) * 2, true);
          playPaperRustle(0);
        }, delay);
        schedule(() => {
          sheet.style.zIndex = String(k + 1);
        }, delay + 340);
        schedule(() => {
          sheet.classList.remove('is-turning');
        }, delay + flipDurationMs);
      }
    } else {
      for (let k = prevIndex - 1; k >= activeIndex; k--) {
        const order = prevIndex - 1 - k;
        const delay = order * staggerMs;
        const sheet = sheets[k];
        schedule(() => {
          sheet.style.zIndex = String(40 + k);
          sheet.classList.add('is-turning');
          sheet.classList.remove('is-flipped');
          setSheetTransform(sheet, 26 + k * 2, false);
          playPaperRustle(0);
        }, delay);
        schedule(() => {
          sheet.style.zIndex = String(sheetCount - k);
        }, delay + 340);
        schedule(() => {
          sheet.classList.remove('is-turning');
        }, delay + flipDurationMs);
      }
    }

    const totalDelay = (distance - 1) * staggerMs + 320;
    const totalFinish = (distance - 1) * staggerMs + flipDurationMs + 40;
    updatePaperThickness(activeIndex);
    updateFaceAccessibility(activeIndex, getVisibleFaces(prevIndex));

    schedule(() => {
      applyRestingStack(activeIndex);
      updateFaceAccessibility(activeIndex);
    }, totalFinish);

    schedule(() => {
      const visible = getVisibleFaces(activeIndex);
      animateCounters(visible);
      animateBars(visible);
      animateStamps(visible);
    }, totalDelay);

    isInitial = false;
  }

  // Smooth damped mouse-driven 3D tilt + hologram/foil sheen tracking
  const tiltState = { tx: 0, ty: 0, cx: 0, cy: 0, sx: 50, sy: 35, angle: 125, raf: null };

  function renderTilt() {
    tiltState.cx += (tiltState.tx - tiltState.cx) * 0.085;
    tiltState.cy += (tiltState.ty - tiltState.cy) * 0.085;

    document.body.style.setProperty('--tilt-x', `${tiltState.cx.toFixed(2)}deg`);
    document.body.style.setProperty('--tilt-y', `${tiltState.cy.toFixed(2)}deg`);
    document.body.style.setProperty('--sheen-x', `${tiltState.sx.toFixed(1)}%`);
    document.body.style.setProperty('--sheen-y', `${tiltState.sy.toFixed(1)}%`);
    document.body.style.setProperty('--holo-angle', `${tiltState.angle.toFixed(1)}deg`);

    if (Math.abs(tiltState.tx - tiltState.cx) > 0.02 || Math.abs(tiltState.ty - tiltState.cy) > 0.02) {
      tiltState.raf = requestAnimationFrame(renderTilt);
    } else {
      tiltState.raf = null;
    }
  }

  function kickTilt() {
    if (!tiltState.raf && !reducedMotion.matches && finePointer.matches && tiltRig) {
      tiltState.raf = requestAnimationFrame(renderTilt);
    }
  }

  deck.addEventListener('pointermove', event => {
    if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
    const rect = deck.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    tiltState.ty = nx * 5.2;
    tiltState.tx = -ny * 3.8;
    tiltState.sx = 50 + nx * 38;
    tiltState.sy = 42 + ny * 38;
    tiltState.angle = 115 + nx * 42 + ny * 18;
    kickTilt();
  });

  deck.addEventListener('pointerleave', () => {
    tiltState.tx = 0;
    tiltState.ty = 0;
    tiltState.sx = 50;
    tiltState.sy = 35;
    tiltState.angle = 125;
    kickTilt();
  });

  // Navigation buttons & tabs
  prevBtn?.addEventListener('click', () => goToSpread(activeIndex - 1));
  nextBtn?.addEventListener('click', () => {
    if (activeIndex < totalSpreads - 1) goToSpread(activeIndex + 1);
  });
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const idx = Number(tab.dataset.wrappedJump);
      if (Number.isFinite(idx)) goToSpread(idx);
    });
  });
  startBtns.forEach(btn => btn.addEventListener('click', () => goToSpread(1)));
  replayBtn?.addEventListener('click', () => goToSpread(0));

  // Interactive stamp re-ink & inspect (stopPropagation so page doesn't flip)
  book.querySelectorAll('.passport-stamp, .pm-mstamp[data-stamp-note]').forEach(stamp => {
    stamp.addEventListener('click', event => {
      event.stopPropagation();
      stamp.classList.remove('is-restamping');
      void stamp.offsetWidth;
      stamp.classList.add('is-restamping');
      playStampThump(0);
      showStampInfo(stamp.dataset.stampLabel || '', stamp.dataset.stampNote || '');
    });
  });

  // Direct click on open left/right pages turns backward/forward
  book.querySelectorAll('.passport-page, .pm-page').forEach(page => {
    page.addEventListener('click', event => {
      if (event.target.closest('a, button, aside, [role="group"], .passport-stamp, .pm-mstamp, .pm-density-flap')) return;
      if (page.classList.contains('passport-page--right') || page.classList.contains('pm-page--right')) {
        goToSpread(activeIndex + 1);
      } else if (page.classList.contains('passport-page--left') || page.classList.contains('pm-page--left')) {
        goToSpread(activeIndex - 1);
      }
    });
  });

  // Keyboard navigation
  document.addEventListener('keydown', event => {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return;
    if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      goToSpread(activeIndex + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      goToSpread(activeIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      goToSpread(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      goToSpread(totalSpreads - 1);
    } else if (event.key === ' ') {
      event.preventDefault();
      if (activeIndex < totalSpreads - 1) goToSpread(activeIndex + 1);
    }
  });

  // Touch / pointer swipe
  let swipeStartX = null;
  let swipeStartY = null;
  deck.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || event.target.closest('a, button')) return;
    swipeStartX = event.clientX;
    swipeStartY = event.clientY;
  });
  deck.addEventListener('pointerup', event => {
    if (swipeStartX === null || swipeStartY === null) return;
    const dx = event.clientX - swipeStartX;
    const dy = event.clientY - swipeStartY;
    swipeStartX = null;
    swipeStartY = null;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goToSpread(activeIndex + 1);
      else goToSpread(activeIndex - 1);
    }
  });

  // Collaborator quote switcher
  quoteBtns.forEach(btn => {
    btn.addEventListener('click', event => {
      event.stopPropagation();
      const idx = Number(btn.dataset.wrappedQuoteIdx);
      const item = wrappedData?.testimonials?.[idx];
      if (!item || !quoteText || !quoteName || !quoteRole) return;
      quoteBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      quoteText.textContent = item.quote;
      quoteName.textContent = item.name;
      quoteRole.textContent = item.role;
      if (gsapLib && !reducedMotion.matches) {
        gsapLib.fromTo(
          quoteText,
          { opacity: 0.35, y: 5 },
          { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' }
        );
      }
    });
  });

  // Copy passport summary
  copyBtn?.addEventListener('click', async () => {
    if (!wrappedData) return;
    const pp = wrappedData.passport || {};
    const lines = [
      `${wrappedData.profile?.name || 'Portfolio'} — Builder Passport (${wrappedData.spanLabel})`,
      pp.docNumber ? `Passport No.: ${pp.docNumber}` : '',
      `Archetype: ${wrappedData.persona}`,
      `Stamped Builds: ${wrappedData.totalProjects} · Views: ${wrappedData.totalViewsCompact} · Avg Engagement: ${wrappedData.avgEngagement}%`,
      `Demo Footage: ${wrappedData.totalVideoDuration} · Peak Year: ${wrappedData.peakYear?.year || ''} (${wrappedData.peakYear?.count || 0} releases)`,
      wrappedData.topProjects?.[0] ? `Top Build: ${wrappedData.topProjects[0].title} (${wrappedData.topProjects[0].viewsCompact} views)` : '',
      `Passport: ${location.href}`
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      if (copyFeedback) copyFeedback.textContent = 'Passport summary copied to clipboard.';
    } catch {
      if (copyFeedback) copyFeedback.textContent = 'Copy unavailable in this browser context.';
    }
    setTimeout(() => {
      if (copyFeedback) copyFeedback.textContent = '';
    }, 3200);
  });

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      clearFlipTimers();
      applyRestingStack(activeIndex);
      document.body.style.setProperty('--tilt-x', '0deg');
      document.body.style.setProperty('--tilt-y', '0deg');
      document.querySelectorAll('[data-wrapped-count]').forEach(el => {
        el.textContent = el.dataset.wrappedFinal || el.textContent;
      });
      document.querySelectorAll('.wrapped-bar-fill').forEach(el => {
        el.style.transform = `scaleX(${el.dataset.scale || 1})`;
      });
    }
  });

  goToSpread(0);
})();
