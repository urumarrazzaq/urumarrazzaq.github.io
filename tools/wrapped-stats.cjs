'use strict';

const DISCIPLINE_LABELS = {
  gameplay: 'Gameplay',
  ai: 'AI & Systems',
  tools: 'Tools & Plugins',
  simulation: 'Simulations',
  archviz: 'ArchViz',
  trailers: 'Trailers',
  uiux: 'UI / UX',
  mobile: 'Mobile',
  uefn: 'UEFN',
  others: 'Other'
};

function formatCompact(value) {
  const n = Math.max(0, Math.round(Number(value) || 0));
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (s < 60) return `${s}s`;
  const hours = Math.floor(s / 3600);
  const mins = Math.round((s % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function normalizeTokens(filterStr) {
  return String(filterStr || '')
    .toLowerCase()
    .split(/\s+/)
    .map(t => t.replace(/^filter-/, '').trim())
    .filter(Boolean);
}

function buildPersona(topDisciplines) {
  const primary = topDisciplines[0]?.key || 'gameplay';
  const secondary = topDisciplines[1]?.key || '';
  if (primary === 'gameplay' && secondary === 'ai') return 'Gameplay & AI Architect';
  if (primary === 'gameplay' && secondary === 'simulation') return 'Gameplay & Simulation Engineer';
  if (primary === 'gameplay' && secondary === 'tools') return 'Gameplay & Tooling Engineer';
  if (primary === 'gameplay' && secondary === 'archviz') return 'Real-Time World Builder';
  if (primary === 'ai') return 'AI Systems Specialist';
  if (primary === 'tools') return 'Engine Tools Developer';
  if (primary === 'simulation') return 'Simulation Engineer';
  return 'Real-Time Systems Developer';
}

function computeWrappedStats(content) {
  const profile = content?.profile || {};
  const about = content?.about || {};
  const contact = content?.contact || {};
  const projects = Array.isArray(content?.projects) ? content.projects : [];
  const testimonials = Array.isArray(content?.testimonials) ? content.testimonials : [];
  const services = Array.isArray(content?.services) ? content.services : [];
  const fabListings = Array.isArray(content?.fabListings) ? content.fabListings : [];

  let totalViews = 0;
  let engagementSum = 0;
  let engagementCount = 0;
  let totalVideoSeconds = 0;
  let videoCount = 0;

  const yearMap = new Map();
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthShort = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const monthBuckets = monthShort.map((short, idx) => ({
    index: idx,
    short,
    label: monthNames[idx],
    count: 0,
    views: 0
  }));
  const disciplineMap = new Map();

  for (const project of projects) {
    if (!project || typeof project !== 'object') continue;
    const views = Math.max(0, Math.round(Number(project.views) || 0));
    const engagement = Number(project.engagement);
    totalViews += views;
    if (Number.isFinite(engagement) && engagement > 0) {
      engagementSum += Math.min(100, Math.max(0, engagement));
      engagementCount += 1;
    }

    const dur = Math.max(0, Math.round(Number(project.videoDurationSeconds) || 0));
    if (dur > 0) totalVideoSeconds += dur;
    if (project.video) videoCount += 1;

    const dateMatch = /^(\d{4})(?:-(\d{2}))?/.exec(String(project.videoPublishedAt || ''));
    const projectYear = dateMatch ? dateMatch[1] : '';
    if (projectYear) {
      const bucket = yearMap.get(projectYear) || { year: projectYear, count: 0, views: 0 };
      bucket.count += 1;
      bucket.views += views;
      yearMap.set(projectYear, bucket);
    }
    if (dateMatch && dateMatch[2]) {
      const monthIdx = Number(dateMatch[2]) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        monthBuckets[monthIdx].count += 1;
        monthBuckets[monthIdx].views += views;
      }
    }

    const tokens = new Set(normalizeTokens(project.filter));
    for (const token of tokens) {
      const label = DISCIPLINE_LABELS[token] || token[0].toUpperCase() + token.slice(1);
      const bucket = disciplineMap.get(token) || { key: token, label, count: 0, views: 0, thumb: '', thumbViews: -1, firstYear: '' };
      bucket.count += 1;
      bucket.views += views;
      if (project.image && views >= bucket.thumbViews) {
        bucket.thumb = String(project.image);
        bucket.thumbViews = views;
      }
      if (projectYear && (!bucket.firstYear || projectYear < bucket.firstYear)) {
        bucket.firstYear = projectYear;
      }
      disciplineMap.set(token, bucket);
    }
  }

  const years = [...yearMap.values()].sort((a, b) => a.year.localeCompare(b.year));
  const maxYearCount = Math.max(1, ...years.map(y => y.count));
  const yearsWithShare = years.map(y => ({
    ...y,
    viewsCompact: formatCompact(y.views),
    barPct: Math.round((y.count / maxYearCount) * 100)
  }));

  const peakYear = years.reduce(
    (best, cur) => (!best || cur.count > best.count || (cur.count === best.count && cur.views > best.views) ? cur : best),
    null
  );

  const spanLabel = years.length >= 2
    ? `${years[0].year}–${years[years.length - 1].year}`
    : (years[0]?.year || String(new Date().getFullYear()));
  const latestYear = years[years.length - 1]?.year || String(new Date().getFullYear());

  const maxMonthCount = Math.max(1, ...monthBuckets.map(m => m.count));
  const peakMonthRaw = monthBuckets.reduce(
    (best, cur) => (cur.count > 0 && (!best || cur.count > best.count || (cur.count === best.count && cur.views > best.views)) ? cur : best),
    null
  );
  const months = monthBuckets.map(m => ({
    index: m.index,
    short: m.short,
    label: m.label,
    count: m.count,
    views: m.views,
    viewsCompact: formatCompact(m.views),
    barPct: m.count > 0 ? Math.round((m.count / maxMonthCount) * 100) : 0,
    isPeak: Boolean(peakMonthRaw && m.index === peakMonthRaw.index)
  }));
  const activeMonthsCount = months.filter(m => m.count > 0).length;
  const peakMonth = peakMonthRaw ? months[peakMonthRaw.index] : null;

  const topDisciplinesRaw = [...disciplineMap.values()]
    .sort((a, b) => b.count - a.count || b.views - a.views)
    .slice(0, 6);
  const maxDiscCount = Math.max(1, ...topDisciplinesRaw.map(d => d.count));
  const topDisciplines = topDisciplinesRaw.map(d => ({
    key: d.key,
    label: d.label,
    count: d.count,
    views: d.views,
    thumb: d.thumb,
    firstYear: d.firstYear || latestYear,
    viewsCompact: formatCompact(d.views),
    sharePct: projects.length ? Math.round((d.count / projects.length) * 100) : 0,
    barPct: Math.round((d.count / maxDiscCount) * 100)
  }));

  const topProjects = [...projects]
    .filter(p => p && typeof p === 'object')
    .sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0) || (Number(b.engagement) || 0) - (Number(a.engagement) || 0))
    .slice(0, 5)
    .map((p, idx) => ({
      rank: idx + 1,
      id: String(p.id || ''),
      title: String(p.title || 'Untitled'),
      category: String(p.category || ''),
      image: String(p.image || ''),
      views: Math.max(0, Math.round(Number(p.views) || 0)),
      viewsCompact: formatCompact(p.views),
      engagement: Math.max(0, Math.min(100, Math.round(Number(p.engagement) || 0))),
      year: /^(\d{4})/.exec(String(p.videoPublishedAt || ''))?.[1] || '',
      href: `work-${String(p.id || '')}.html`
    }));

  const topExpertise = [...(Array.isArray(about.expertise) ? about.expertise : [])]
    .sort((a, b) => (Number(b.percentage) || 0) - (Number(a.percentage) || 0))
    .slice(0, 4)
    .map(item => ({
      title: String(item.title || ''),
      percentage: Math.max(0, Math.min(100, Math.round(Number(item.percentage) || 0))),
      description: String(item.description || '')
    }));

  const avgEngagement = engagementCount ? Number((engagementSum / engagementCount).toFixed(1)) : 0;
  const experienceStat = (about.stats || []).find(s => /year/i.test(String(s.label || '')));

  const fullName = String(profile.name || 'Portfolio').trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const surname = nameParts.length > 1 ? nameParts[nameParts.length - 1] : fullName;
  const givenNames = nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : '';
  const mrzSanitize = str => String(str || '').toUpperCase().replace(/[^A-Z0-9]+/g, '<').replace(/^<+|<+$/g, '');
  const padMrz = (str, len = 44) => String(str || '').slice(0, len).padEnd(len, '<');
  const countryCode = /pakistan|lahore/i.test(String(profile.location || '')) ? 'PAK' : 'DEV';
  const docNumber = `UR${String(projects.length).padStart(3, '0')}${latestYear.slice(-2)}${String(Math.round(avgEngagement)).padStart(2, '0')}`;
  const mrzLine1 = padMrz(`P<${countryCode}${mrzSanitize(surname)}<<${mrzSanitize(givenNames)}`, 44);
  const mrzLine2 = padMrz(`${docNumber}<${countryCode}${String(years[0]?.year || latestYear).slice(-2)}0101M${latestYear.slice(-2)}1231${String(totalViews).slice(0, 8)}`, 44);

  return {
    latestYear,
    spanLabel,
    totalProjects: projects.length,
    videoCount,
    totalViews,
    totalViewsCompact: formatCompact(totalViews),
    avgEngagement,
    totalVideoSeconds,
    totalVideoDuration: formatDuration(totalVideoSeconds),
    totalVideoMinutes: Math.round(totalVideoSeconds / 60),
    years: yearsWithShare,
    peakYear,
    months,
    activeMonthsCount,
    peakMonth,
    topDisciplines,
    topProjects,
    topExpertise,
    skillsCount: Array.isArray(about.skills) ? about.skills.length : 0,
    toolsCount: Array.isArray(about.tools) ? about.tools.length : 0,
    toolsSample: Array.isArray(about.tools) ? about.tools.slice(0, 8) : [],
    servicesCount: services.length,
    fabCount: fabListings.length,
    fabHighlight: fabListings[0] ? { title: String(fabListings[0].title || ''), url: String(fabListings[0].url || '') } : null,
    testimonialsCount: testimonials.length,
    testimonials: testimonials.slice(0, 3).map(t => ({
      quote: String(t.quote || ''),
      name: String(t.name || ''),
      role: String(t.role || ''),
      image: String(t.image || '')
    })),
    experienceValue: experienceStat ? String(experienceStat.value) : '',
    persona: buildPersona(topDisciplines),
    passport: {
      docNumber,
      countryCode,
      surname,
      givenNames: givenNames || fullName,
      issuingCity: String(profile.location || 'Global'),
      issuePeriod: spanLabel,
      mrzLine1,
      mrzLine2
    },
    profile: {
      name: fullName,
      role: String(profile.role || ''),
      location: String(profile.location || ''),
      image: String(profile.image || ''),
      email: String(contact.email || '')
    }
  };
}

module.exports = {
  formatCompact,
  formatDuration,
  computeWrappedStats
};
