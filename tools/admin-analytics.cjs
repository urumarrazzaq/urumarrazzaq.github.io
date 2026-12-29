'use strict';

const DISCIPLINE_OPTIONS = [
  ['all', 'All disciplines'],
  ['gameplay', 'Gameplay'],
  ['ai', 'AI & systems'],
  ['tools', 'Tools & plugins'],
  ['simulation', 'Simulations'],
  ['trailers', 'Trailers'],
  ['archviz', 'ArchViz'],
  ['uiux', 'UI / UX'],
  ['mobile', 'Mobile'],
  ['uefn', 'UEFN'],
  ['others', 'Other']
];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthLabel(ym) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!match) return String(ym || '');
  const monthIdx = Number(match[2]) - 1;
  const shortYear = match[1].slice(2);
  return `${MONTH_NAMES[monthIdx] || match[2]} '${shortYear}`;
}

function formatCompactViews(value) {
  const n = Math.max(0, Number(value || 0));
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(n));
}

function normalizeFilterTokens(filterStr) {
  return String(filterStr || '')
    .toLowerCase()
    .split(/\s+/)
    .map(token => token.replace(/^filter-/, '').trim())
    .filter(Boolean);
}

function aggregateProjectAnalytics(projects = [], healthData = null, options = {}) {
  const discipline = String(options.discipline || 'all').toLowerCase();
  const mode = ['monthly', 'cumulative', 'projects'].includes(options.mode) ? options.mode : 'monthly';

  const healthById = new Map();
  if (healthData && Array.isArray(healthData.projects)) {
    for (const row of healthData.projects) {
      if (row && row.id) healthById.set(row.id, row);
    }
  }

  const filtered = (Array.isArray(projects) ? projects : []).filter(project => {
    if (!project || typeof project !== 'object') return false;
    if (discipline === 'all') return true;
    return normalizeFilterTokens(project.filter).includes(discipline);
  });

  const enriched = filtered.map(project => {
    const telemetry = healthById.get(project.id) || {};
    const baselineViews = Math.max(0, Math.round(Number(project.views || 0)));
    const liveOpens = Math.max(0, Math.round(Number(telemetry.opens || 0)));
    const liveImpressions = Math.max(0, Math.round(Number(telemetry.impressions || 0)));
    const liveClicks = Math.max(0, Math.round(Number(telemetry.linkClicks || 0)));
    const livePlays = Math.max(0, Math.round(Number(telemetry.videoPlays || 0)));
    const liveReads = Math.max(0, Math.round(Number(telemetry.readCompletions || 0)));
    const totalViews = baselineViews + liveOpens;
    const engagement = Math.max(0, Math.min(100, Math.round(Number(project.engagement || 0))));
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(project.videoPublishedAt || ''))
      ? String(project.videoPublishedAt)
      : '';
    const liveEvents = liveOpens + liveClicks + livePlays + liveReads;

    return {
      id: String(project.id || ''),
      title: String(project.title || 'Untitled'),
      category: String(project.category || ''),
      baselineViews,
      liveOpens,
      liveImpressions,
      liveEvents,
      totalViews,
      engagement,
      dateStr,
      monthKey: dateStr ? dateStr.slice(0, 7) : ''
    };
  });

  const dated = enriched.filter(item => item.monthKey).sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const undatedCount = enriched.length - dated.length;

  const totalViews = enriched.reduce((sum, item) => sum + item.totalViews, 0);
  const avgEngagement = enriched.length
    ? Number((enriched.reduce((sum, item) => sum + item.engagement, 0) / enriched.length).toFixed(1))
    : 0;
  const totalLiveEvents = enriched.reduce((sum, item) => sum + item.liveEvents, 0);
  const totalLiveImpressions = enriched.reduce((sum, item) => sum + item.liveImpressions, 0);

  // Group dated releases chronologically by YYYY-MM
  const monthBuckets = new Map();
  for (const item of dated) {
    let bucket = monthBuckets.get(item.monthKey);
    if (!bucket) {
      bucket = {
        monthKey: item.monthKey,
        label: formatMonthLabel(item.monthKey),
        views: 0,
        engagementSum: 0,
        releases: 0,
        liveEvents: 0,
        topProject: item.title,
        topProjectViews: item.totalViews
      };
      monthBuckets.set(item.monthKey, bucket);
    }
    bucket.views += item.totalViews;
    bucket.engagementSum += item.engagement;
    bucket.releases += 1;
    bucket.liveEvents += item.liveEvents;
    if (item.totalViews >= bucket.topProjectViews) {
      bucket.topProjectViews = item.totalViews;
      bucket.topProject = item.title;
    }
  }

  const monthlySeries = [...monthBuckets.values()].map(bucket => ({
    key: bucket.monthKey,
    label: bucket.label,
    views: bucket.views,
    engagement: Number((bucket.engagementSum / bucket.releases).toFixed(1)),
    releases: bucket.releases,
    liveEvents: bucket.liveEvents,
    topProject: bucket.topProject
  }));

  let peakMonth = null;
  for (const point of monthlySeries) {
    if (!peakMonth || point.views > peakMonth.views) peakMonth = point;
  }

  let series;
  if (mode === 'cumulative') {
    let runningViews = 0;
    let runningEngSum = 0;
    let runningReleases = 0;
    let runningLive = 0;
    series = monthlySeries.map(point => {
      runningViews += point.views;
      runningEngSum += point.engagement * point.releases;
      runningReleases += point.releases;
      runningLive += point.liveEvents;
      return {
        key: point.key,
        label: point.label,
        views: runningViews,
        engagement: Number((runningEngSum / runningReleases).toFixed(1)),
        releases: runningReleases,
        liveEvents: runningLive,
        topProject: point.topProject
      };
    });
  } else if (mode === 'projects') {
    series = [...enriched]
      .sort((a, b) => b.totalViews - a.totalViews || b.engagement - a.engagement)
      .slice(0, 10)
      .map(item => ({
        key: item.id,
        label: item.title.length > 13 ? `${item.title.slice(0, 12).trim()}…` : item.title,
        fullTitle: item.title,
        views: item.totalViews,
        engagement: item.engagement,
        releases: 1,
        liveEvents: item.liveEvents,
        topProject: item.title,
        dateStr: item.dateStr
      }));
  } else {
    series = monthlySeries;
  }

  const minEngagement = series.length ? Math.min(...series.map(pt => pt.engagement)) : 0;
  const engagementDomain = [minEngagement >= 55 ? 50 : 0, 100];

  return {
    series,
    engagementDomain,
    summary: {
      projectCount: enriched.length,
      datedCount: dated.length,
      undatedCount,
      totalViews,
      avgEngagement,
      totalLiveEvents,
      totalLiveImpressions,
      peakMonthLabel: peakMonth ? peakMonth.label : '—',
      peakMonthViews: peakMonth ? peakMonth.views : 0
    }
  };
}

module.exports = {
  DISCIPLINE_OPTIONS,
  formatMonthLabel,
  formatCompactViews,
  aggregateProjectAnalytics
};
