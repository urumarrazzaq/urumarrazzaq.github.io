(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ScrollProgress = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DARK_SECTIONS = new Set(['home', 'services', 'contact']);

  function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.min(1, Math.max(0, value));
  }

  function computeSectionProgress(sectionRects, scrollY, viewportHeight, scrollHeight, themeMode = 'auto') {
    const maxScroll = Math.max(0, (scrollHeight || 0) - (viewportHeight || 0));
    const y = Math.min(maxScroll, Math.max(0, scrollY || 0));
    const overall = maxScroll > 0 ? clamp01(y / maxScroll) : 0;

    if (!Array.isArray(sectionRects) || sectionRects.length === 0) {
      return { overall, activeIndex: 0, activeId: '', activeTone: themeMode === 'light' ? 'light' : 'dark', sections: [] };
    }

    const leadOffset = Math.round((viewportHeight || 900) * 0.34);
    const starts = [];
    for (let i = 0; i < sectionRects.length; i++) {
      if (i === 0) {
        starts.push(0);
      } else {
        const raw = Math.max(0, Math.round(sectionRects[i].top - leadOffset));
        const ceiling = i === sectionRects.length - 1 && maxScroll > 120
          ? maxScroll - Math.min(180, Math.round((sectionRects[i].height || 240) * 0.35))
          : maxScroll;
        const clamped = Math.min(Math.max(0, ceiling), raw);
        starts.push(Math.max(starts[i - 1], clamped));
      }
    }

    const result = [];
    let activeIndex = 0;

    for (let i = 0; i < sectionRects.length; i++) {
      const start = starts[i];
      const end = i < sectionRects.length - 1 ? starts[i + 1] : maxScroll;
      const span = Math.max(1, end - start);
      let progress;
      if (maxScroll === 0 || (y >= maxScroll && maxScroll > 0)) {
        progress = 1;
      } else if (i < sectionRects.length - 1 && y >= end) {
        progress = 1;
      } else if (y <= start) {
        progress = 0;
      } else {
        progress = clamp01((y - start) / span);
      }

      if (y >= start) activeIndex = i;

      result.push({
        id: sectionRects[i].id || '',
        label: sectionRects[i].label || sectionRects[i].id || '',
        start,
        end,
        weight: Math.max(8, Math.round((sectionRects[i].height || span) / 120)),
        progress,
        completed: progress >= 0.999 && i < activeIndex,
        active: false
      });
    }

    if (y >= maxScroll && maxScroll > 0) {
      activeIndex = result.length - 1;
    }

    for (let i = 0; i < result.length; i++) {
      result[i].active = i === activeIndex;
      result[i].completed = i < activeIndex || (i === result.length - 1 && y >= maxScroll && maxScroll > 0 && result[i].progress >= 0.999);
    }

    let activeTone;
    if (themeMode === 'dark' || themeMode === 'light') {
      activeTone = themeMode;
    } else {
      const midY = y + (viewportHeight || 900) * 0.5;
      let toneId = result[activeIndex].id;
      for (let i = 0; i < sectionRects.length; i++) {
        const sTop = sectionRects[i].top;
        const sBottom = sTop + (sectionRects[i].height || 0);
        if (midY >= sTop && midY <= sBottom) {
          toneId = sectionRects[i].id;
          break;
        }
      }
      activeTone = DARK_SECTIONS.has(toneId) ? 'dark' : 'light';
    }

    return {
      overall,
      activeIndex,
      activeId: result[activeIndex].id,
      activeTone,
      sections: result
    };
  }

  function computeDescriptionProgress(copyTop, copyHeight, scrollY, viewportHeight, scrollHeight) {
    const vh = Math.max(1, viewportHeight || 0);
    const docH = Math.max(vh, scrollHeight || 0);
    const maxScroll = Math.max(0, docH - vh);
    const y = Math.min(maxScroll, Math.max(0, scrollY || 0));
    const height = Math.max(1, copyHeight || 0);
    const copyBottom = (copyTop || 0) + height;

    if (maxScroll === 0 || y >= maxScroll - 1) return 1;

    const startRaw = Math.max(0, Math.round((copyTop || 0) - vh * 0.78));
    const endRaw = Math.round(copyBottom - vh * 0.52);
    const end = Math.min(maxScroll, Math.max(startRaw + 1, endRaw));
    const start = Math.min(startRaw, end - 1);

    if (y <= start) return 0;
    if (y >= end) return 1;
    return clamp01((y - start) / (end - start));
  }

  return { computeSectionProgress, computeDescriptionProgress, DARK_SECTIONS };
}));
