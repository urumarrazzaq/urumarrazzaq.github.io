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
  assert.match(index, /id="start-conversation"/);
  assert.match(index, /id="contact-dialog"/);
  assert.match(index, /data-theme="dark"/);
  assert.match(index, /assets\/vendor\/gsap\/gsap\.min\.js/);
  assert.match(index, /assets\/vendor\/gsap\/ScrollTrigger\.min\.js/);
  assert.ok(index.indexOf('gsap.min.js') < index.indexOf('ScrollTrigger.min.js'));
  assert.ok(index.indexOf('ScrollTrigger.min.js') < index.indexOf('assets/js/portfolio.js'));
  assert.match(index, /class="hero-ambient-glow"/);
  assert.match(index, /class="hero-glow-orb hero-glow-orb--primary"/);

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
  source.site.themePreset = 'COBALT';
  source.site.themeVersion = 3;
  const lightContent = validateContent(source);
  assert.equal(lightContent.site.theme, 'light');
  assert.equal(lightContent.site.themePreset, 'cobalt');
  assert.equal(lightContent.site.themeVersion, 3);

  const files = renderFiles(lightContent);
  assert.match(files['index.html'], /<html lang="en" data-theme="light" data-accent="cobalt" data-theme-version="3">/);
  assert.match(files['index.html'], /<meta name="theme-color" content="#F6F4EE">/);

  const bad = structuredClone(source);
  bad.site.theme = 'neon';
  assert.throws(() => validateContent(bad), /dark or light default theme/);

  const badPreset = structuredClone(source);
  badPreset.site.themePreset = 'rainbow';
  assert.throws(() => validateContent(badPreset), /supported color preset/);
});

test('project cards render views and engagement stats and validate bounds', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const clean = validateContent(source);
  assert.ok(Number.isInteger(clean.projects[0].views) && clean.projects[0].views > 0);
  assert.ok(clean.projects[0].engagement >= 0 && clean.projects[0].engagement <= 100);

  const html = projectCard({
    id: 'stats-demo',
    title: 'Stats Demo',
    category: 'Gameplay & System',
    filter: 'gameplay',
    views: 1540,
    engagement: 92,
    image: 'assets/img/portfolio/compressed/MaleStrom.png',
    description: 'Testing stats display.'
  });
  assert.match(html, /class="project-stats"/);
  assert.match(html, />1\.5k<\/span>\s*<span class="project-stat-label">views<\/span>/);
  assert.match(html, />92%<\/span>\s*<span class="project-stat-label">engaged<\/span>/);

  const badEng = structuredClone(source);
  badEng.projects[0].engagement = 120;
  assert.throws(() => validateContent(badEng), /engagement must be between 0 and 100/);
});

test('software engineering tools strip validates and renders requested tools', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const clean = validateContent(source);
  for (const name of ['Figma', 'Blender', 'Node.js', 'Python', 'AWS', 'Firebase', 'SDK Integrations', 'Custom Tools & Pipelines', 'Research']) {
    assert.ok(clean.about.tools.includes(name), `Expected tool ${name} in content.json`);
  }
  const files = renderFiles(clean);
  assert.match(files['index.html'], /class="tools-strip"/);
  assert.match(files['index.html'], /data-label="Figma"/);
  assert.match(files['index.html'], /data-label="AWS"/);
  assert.match(files['index.html'], /data-label="Firebase"/);
  assert.match(files['about.html'], /data-label="SDK Integrations"/);
});

test('interactive Three.js 3D Lab page and portfolio showcase render for static hosting', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const files = renderFiles(validateContent(source));
  const lab = files['3d-lab.html'];
  assert.ok(lab, 'Expected generated 3d-lab.html page');
  assert.match(lab, /id="lab-canvas-mount"/);
  assert.match(lab, /id="lab-dock"/);
  assert.match(lab, /id="lab-explode"/);
  assert.match(lab, /id="lab-fire-btn"/);
  assert.match(lab, /id="lab-hits-count"/);
  assert.match(lab, /id="lab-audio-toggle"[^>]*>SFX: On<\/button>/);
  assert.match(lab, /id="lab-lighting-toggle"/);
  assert.match(lab, /id="lab-lighting-panel"/);
  assert.match(lab, /id="lab-sun-intensity"/);
  assert.match(lab, /id="lab-color-temp"/);
  assert.match(lab, /id="lab-bloom-exposure"/);
  assert.match(lab, /id="lab-lighting-reset"/);
  assert.match(lab, /data-rig-mode="intercept"/);
  assert.match(lab, /assets\/js\/lab-page\.js\?v=/);
  assert.match(files['index.html'], /id="portfolio-rig-mount"/);
  assert.match(files['index.html'], /id="lab-inline-fire"/);
  assert.match(files['index.html'], /id="lab-inline-sfx"/);
  assert.match(files['index.html'], /href="3d-lab\.html"/);
  assert.match(files['sitemap.xml'], /3d-lab\.html/);
});


