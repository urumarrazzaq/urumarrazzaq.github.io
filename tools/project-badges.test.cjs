const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateContent } = require('./content-schema.cjs');
const { projectCard, renderFiles } = require('./render-site.cjs');

const root = path.resolve(__dirname, '..');

test('project badges validate allowed values and normalize case', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  source.projects[0].badge = 'FEATURED';
  source.projects[1].badge = 'New';
  delete source.projects[2].badge;

  const clean = validateContent(source);
  assert.equal(clean.projects[0].badge, 'featured');
  assert.equal(clean.projects[1].badge, 'new');
  assert.equal(clean.projects[2].badge, undefined);

  const bad = structuredClone(source);
  bad.projects[0].badge = 'popular';
  assert.throws(() => validateContent(bad), /featured, new, or empty/);
});

test('projectCard renders featured and new badges only when configured', () => {
  const base = {
    id: 'demo-work',
    title: 'Demo Work',
    category: 'Gameplay & System',
    filter: 'gameplay',
    image: 'assets/img/portfolio/compressed/MaleStrom.png',
    video: 'https://www.youtube.com/watch?v=7LBtRuz9Ttc',
    description: 'Test project card.'
  };

  const featuredHtml = projectCard({ ...base, badge: 'featured' });
  assert.match(featuredHtml, /class="project-badge project-badge--featured"[^>]*>Featured<\/span>/);

  const newHtml = projectCard({ ...base, badge: 'new' });
  assert.match(newHtml, /class="project-badge project-badge--new"[^>]*>New<\/span>/);

  const plainHtml = projectCard(base);
  assert.doesNotMatch(plainHtml, /project-badge/);
});

test('generated index.html includes featured/new project badges, light/dark theme toggle, and bg-only hero video', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const files = renderFiles(validateContent(source));
  const index = files['index.html'];

  assert.match(index, /project-badge--featured/);
  assert.match(index, /project-badge--new/);
  assert.match(index, /id="theme-toggle"/);
  assert.match(index, /data-theme="dark"/);
  assert.match(index, /assets\/vendor\/gsap\/gsap\.min\.js/);
  assert.match(index, /assets\/vendor\/gsap\/ScrollTrigger\.min\.js/);
  assert.ok(index.indexOf('gsap.min.js') < index.indexOf('ScrollTrigger.min.js'));
  assert.ok(index.indexOf('ScrollTrigger.min.js') < index.indexOf('assets/js/portfolio.js'));

  const bgIdx = index.indexOf('class="hero-media-bg"');
  const splitIdx = index.indexOf('class="hero-split"');
  const portraitIdx = index.indexOf('class="portrait-frame"');
  const toggleIdx = index.indexOf('id="hero-video-toggle"');
  assert.ok(bgIdx > -1 && splitIdx > bgIdx && portraitIdx > splitIdx && toggleIdx > portraitIdx);
});

test('site.theme validates dark/light default theme and propagates into generated HTML', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  delete source.site.theme;
  assert.equal(validateContent(source).site.theme, 'dark');

  source.site.theme = 'LIGHT';
  const lightContent = validateContent(source);
  assert.equal(lightContent.site.theme, 'light');

  const files = renderFiles(lightContent);
  assert.match(files['index.html'], /<html lang="en" data-theme="light">/);
  assert.match(files['index.html'], /<meta name="theme-color" content="#F6F4EE">/);

  const bad = structuredClone(source);
  bad.site.theme = 'neon';
  assert.throws(() => validateContent(bad), /dark or light default theme/);
});

