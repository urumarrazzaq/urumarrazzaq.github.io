const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { formatCompact, formatDuration, computeWrappedStats } = require('./wrapped-stats.cjs');
const { validateContent } = require('./content-schema.cjs');
const { renderFiles } = require('./render-site.cjs');

const root = path.resolve(__dirname, '..');

test('formatCompact and formatDuration format numbers cleanly for Passport spreads', () => {
  assert.equal(formatCompact(950), '950');
  assert.equal(formatCompact(1980), '2k');
  assert.equal(formatCompact(30070), '30.1k');
  assert.equal(formatCompact(1250000), '1.3M');
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(900), '15m');
  assert.equal(formatDuration(7589), '2h 6m');
});

test('computeWrappedStats aggregates real portfolio metrics and deterministic passport MRZ from content.json', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const stats = computeWrappedStats(validateContent(source));

  assert.equal(stats.totalProjects, source.projects.length);
  assert.ok(stats.totalViews > 0);
  assert.ok(stats.avgEngagement > 0 && stats.avgEngagement <= 100);
  assert.ok(stats.years.length >= 2);
  assert.ok(stats.peakYear && stats.peakYear.count > 0);
  assert.equal(stats.topProjects.length, 5);
  assert.ok(stats.topProjects[0].views >= stats.topProjects[1].views);
  assert.ok(stats.topDisciplines.length >= 4);
  assert.ok(stats.passport && stats.passport.docNumber.startsWith('UR'));
  assert.equal(stats.passport.mrzLine1.length, 44);
  assert.equal(stats.passport.mrzLine2.length, 44);
  assert.equal(stats.months.length, 12);
  assert.equal(stats.aiStudioWrappedUrl, undefined);
});

test('generated Builder Passport wrapped.html and banner render cleanly without AI Studio branding', () => {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const files = renderFiles(validateContent(source));
  const wrapped = files['wrapped.html'];

  assert.ok(wrapped, 'Expected generated wrapped.html page');
  assert.match(wrapped, /id="wrapped-deck"/);
  assert.match(wrapped, /pm-cutting-mat/);
  assert.match(wrapped, /pm-cover--front/);
  assert.match(wrapped, /pm-cover--back/);
  assert.match(wrapped, /pm-mrz/);
  assert.match(wrapped, /pm-mstamp/);
  assert.match(wrapped, /pm-hello-sticker/);
  assert.match(wrapped, /pm-density-flap/);
  assert.match(wrapped, /pm-gold-seal/);
  assert.match(wrapped, /data-wrapped-slide="0"/);
  assert.match(wrapped, /data-wrapped-slide="7"/);
  assert.match(wrapped, /id="passport-flip-leaf"/);
  assert.match(wrapped, /id="passport-sound"[^>]*aria-pressed="true"[^>]*>Sound: On</);
  assert.match(wrapped, /class="pm-win-open"/);
  assert.match(wrapped, /id="wrapped-prev"/);
  assert.match(wrapped, /id="wrapped-next"/);
  assert.match(wrapped, /id="wrapped-copy"/);
  assert.match(wrapped, /assets\/js\/wrapped\.js\?v=/);
  assert.doesNotMatch(wrapped, /AI Studio/i);
  assert.doesNotMatch(wrapped, /ai\.studio\/wrapped/i);
  assert.doesNotMatch(wrapped, /aistudio\.google\.com\/apps\/wrapped/i);

  assert.match(files['index.html'], /class="wrapped-banner"/);
  assert.match(files['index.html'], /Builder Passport/);
  assert.match(files['index.html'], /href="wrapped\.html">Passport</);
  assert.doesNotMatch(files['index.html'], /AI Studio/i);
  assert.doesNotMatch(files['index.html'], /aistudio\.google\.com\/apps\/wrapped/i);
  assert.match(files['portfolio.html'], /class="wrapped-banner"/);
  assert.match(files['sitemap.xml'], /wrapped\.html/);
});
