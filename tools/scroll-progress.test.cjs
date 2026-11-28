const { test } = require('node:test');
const assert = require('node:assert/strict');
const { computeSectionProgress } = require('../assets/js/scroll-progress.js');

const sampleSections = [
  { id: 'home', label: 'Home', top: 0, height: 1000 },
  { id: 'about', label: 'About', top: 1000, height: 1400 },
  { id: 'portfolio', label: 'Portfolio', top: 2400, height: 2200 },
  { id: 'services', label: 'Services', top: 4600, height: 900 },
  { id: 'contact', label: 'Contact', top: 5500, height: 500 }
];

test('computeSectionProgress returns 0% at top and marks first section active', () => {
  const state = computeSectionProgress(sampleSections, 0, 900, 6000);
  assert.equal(state.overall, 0);
  assert.equal(state.activeId, 'home');
  assert.equal(state.activeIndex, 0);
  assert.equal(state.activeTone, 'dark');
  assert.equal(state.sections[0].progress, 0);
  assert.equal(state.sections[0].active, true);
  assert.equal(state.sections[1].progress, 0);
});

test('computeSectionProgress updates active section and tone dynamically while scrolling', () => {
  const state = computeSectionProgress(sampleSections, 2600, 900, 6000);
  assert.equal(state.activeId, 'portfolio');
  assert.equal(state.activeIndex, 2);
  assert.equal(state.activeTone, 'light');
  assert.equal(state.sections[0].progress, 1);
  assert.equal(state.sections[1].progress, 1);
  assert.ok(state.sections[2].progress > 0 && state.sections[2].progress < 1);
  assert.equal(state.sections[3].progress, 0);
});

test('computeSectionProgress reaches 100% across all sections at bottom of page', () => {
  const state = computeSectionProgress(sampleSections, 5100, 900, 6000);
  assert.equal(state.overall, 1);
  assert.equal(state.activeId, 'contact');
  assert.equal(state.activeTone, 'dark');
  for (const s of state.sections) {
    assert.equal(s.progress, 1);
  }
});
