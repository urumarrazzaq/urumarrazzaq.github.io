'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  formatMonthLabel,
  formatCompactViews,
  aggregateProjectAnalytics
} = require('./admin-analytics.cjs');

const root = path.resolve(__dirname, '..');

test('formatMonthLabel and formatCompactViews format axis values concisely', () => {
  assert.equal(formatMonthLabel('2025-11'), "Nov '25");
  assert.equal(formatMonthLabel('2026-01'), "Jan '26");
  assert.equal(formatCompactViews(950), '950');
  assert.equal(formatCompactViews(1540), '1.5k');
  assert.equal(formatCompactViews(20000), '20k');
  assert.equal(formatCompactViews(1250000), '1.3M');
});

test('aggregateProjectAnalytics groups monthly views, merges live telemetry, and computes cumulative progression', () => {
  const projects = [
    {
      id: 'alpha',
      title: 'Alpha Mechanics',
      filter: 'gameplay ai',
      views: 1000,
      engagement: 80,
      videoPublishedAt: '2025-01-10'
    },
    {
      id: 'beta',
      title: 'Beta Toolkit',
      filter: 'tools',
      views: 500,
      engagement: 90,
      videoPublishedAt: '2025-01-22'
    },
    {
      id: 'gamma',
      title: 'Gamma Swarm',
      filter: 'filter-ai simulation',
      views: 1200,
      engagement: 85,
      videoPublishedAt: '2025-03-04'
    },
    {
      id: 'evergreen',
      title: 'Evergreen Release',
      filter: 'gameplay',
      views: 300,
      engagement: 70
    }
  ];

  const healthData = {
    projects: [
      { id: 'alpha', impressions: 50, opens: 20, linkClicks: 5, videoPlays: 10, readCompletions: 3 },
      { id: 'gamma', impressions: 30, opens: 15, linkClicks: 2, videoPlays: 8, readCompletions: 1 }
    ]
  };

  const monthly = aggregateProjectAnalytics(projects, healthData, { mode: 'monthly', discipline: 'all' });
  assert.equal(monthly.summary.projectCount, 4);
  assert.equal(monthly.summary.datedCount, 3);
  assert.equal(monthly.summary.undatedCount, 1);
  assert.equal(monthly.summary.totalViews, 3035);
  assert.equal(monthly.summary.avgEngagement, 81.3);
  assert.equal(monthly.summary.totalLiveEvents, 64);
  assert.equal(monthly.summary.peakMonthLabel, "Jan '25");
  assert.equal(monthly.series.length, 2);
  assert.deepEqual(monthly.series[0], {
    key: '2025-01',
    label: "Jan '25",
    views: 1520,
    engagement: 85,
    releases: 2,
    liveEvents: 38,
    topProject: 'Alpha Mechanics'
  });

  const cumulative = aggregateProjectAnalytics(projects, healthData, { mode: 'cumulative', discipline: 'all' });
  assert.equal(cumulative.series.length, 2);
  assert.equal(cumulative.series[1].views, 2735);
  assert.equal(cumulative.series[1].releases, 3);
  assert.equal(cumulative.series[1].liveEvents, 64);

  const aiTop = aggregateProjectAnalytics(projects, healthData, { mode: 'projects', discipline: 'ai' });
  assert.equal(aiTop.summary.projectCount, 2);
  assert.equal(aiTop.series.length, 2);
  assert.equal(aiTop.series[0].key, 'gamma');
  assert.equal(aiTop.series[0].views, 1215);

  const empty = aggregateProjectAnalytics(projects, healthData, { mode: 'monthly', discipline: 'uefn' });
  assert.equal(empty.series.length, 0);
  assert.equal(empty.summary.totalViews, 0);
  assert.equal(empty.summary.peakMonthLabel, '—');
});

test('aggregateProjectAnalytics produces valid timeline series for live portfolio content.json', () => {
  const content = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/content.json'), 'utf8'));
  const result = aggregateProjectAnalytics(content.projects, null, { mode: 'monthly', discipline: 'all' });
  assert.ok(result.series.length >= 5);
  assert.ok(result.summary.totalViews > 10000);
  assert.ok(result.summary.avgEngagement >= 50 && result.summary.avgEngagement <= 100);
  assert.equal(result.engagementDomain[1], 100);
});
