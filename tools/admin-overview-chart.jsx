import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  DISCIPLINE_OPTIONS,
  formatCompactViews,
  aggregateProjectAnalytics
} from './admin-analytics.cjs';

function AnalyticsTooltip({ active, payload, label, mode }) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const heading = mode === 'projects' && row.fullTitle ? row.fullTitle : label;
  return (
    <div className="analytics-tooltip">
      <div className="analytics-tooltip-head">
        <strong>{heading}</strong>
        {mode !== 'projects' && (
          <span>{row.releases} {row.releases === 1 ? 'release' : 'releases'}</span>
        )}
      </div>
      <div className="analytics-tooltip-rows">
        <div className="analytics-tooltip-row">
          <span className="analytics-dot analytics-dot--views" aria-hidden="true" />
          <span>{mode === 'cumulative' ? 'Cumulative views' : 'Total views'}</span>
          <strong>{Number(row.views || 0).toLocaleString()}</strong>
        </div>
        <div className="analytics-tooltip-row">
          <span className="analytics-dot analytics-dot--eng" aria-hidden="true" />
          <span>{mode === 'projects' ? 'Engagement rate' : 'Avg. engagement'}</span>
          <strong>{Number(row.engagement || 0).toFixed(1)}%</strong>
        </div>
        {row.liveEvents > 0 && (
          <div className="analytics-tooltip-row">
            <span className="analytics-dot analytics-dot--live" aria-hidden="true" />
            <span>Live interactions</span>
            <strong>{row.liveEvents}</strong>
          </div>
        )}
      </div>
      {row.topProject && mode !== 'projects' && (
        <div className="analytics-tooltip-foot">
          Top release: {row.topProject}
        </div>
      )}
      {mode === 'projects' && row.dateStr && (
        <div className="analytics-tooltip-foot">
          Published {row.dateStr}
        </div>
      )}
    </div>
  );
}

function OverviewAnalyticsChart({
  projects = [],
  healthData = null,
  healthLoading = false,
  onManageProjects,
  onRefreshMetrics
}) {
  const [mode, setMode] = useState('monthly');
  const [discipline, setDiscipline] = useState('all');

  const analytics = useMemo(
    () => aggregateProjectAnalytics(projects, healthData, { mode, discipline }),
    [projects, healthData, mode, discipline]
  );

  const { series, summary, engagementDomain } = analytics;
  const hasFilters = discipline !== 'all';

  return (
    <section className="panel analytics-panel" aria-label="Project views and engagement analytics">
      <div className="analytics-head">
        <div>
          <h2>Project views &amp; engagement over time</h2>
          <p>
            Combines portfolio release baselines ({summary.datedCount} dated
            {summary.undatedCount > 0 ? `, ${summary.undatedCount} evergreen` : ''}) with live session telemetry.
          </p>
        </div>
        <div className="analytics-controls">
          <div className="analytics-segmented" role="group" aria-label="Chart timeline view">
            <button
              type="button"
              className="analytics-seg-btn"
              aria-pressed={mode === 'monthly'}
              onClick={() => setMode('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className="analytics-seg-btn"
              aria-pressed={mode === 'cumulative'}
              onClick={() => setMode('cumulative')}
            >
              Cumulative
            </button>
            <button
              type="button"
              className="analytics-seg-btn"
              aria-pressed={mode === 'projects'}
              onClick={() => setMode('projects')}
            >
              Top Releases
            </button>
          </div>
          <label className="analytics-select-wrap">
            <span className="sr-only">Filter chart by discipline</span>
            <select
              id="overview-analytics-discipline"
              value={discipline}
              onChange={e => setDiscipline(e.target.value)}
              aria-label="Filter analytics by discipline"
            >
              {DISCIPLINE_OPTIONS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          {typeof onRefreshMetrics === 'function' && (
            <button
              type="button"
              className="secondary analytics-refresh-btn"
              onClick={onRefreshMetrics}
              disabled={healthLoading}
            >
              {healthLoading ? 'Syncing…' : 'Sync telemetry'}
            </button>
          )}
        </div>
      </div>

      <div className="analytics-kpis" aria-label="Filtered analytics summary">
        <div className="analytics-kpi">
          <span>Total views</span>
          <strong>{summary.totalViews.toLocaleString()}</strong>
        </div>
        <div className="analytics-kpi">
          <span>Avg. engagement</span>
          <strong>{summary.avgEngagement.toFixed(1)}%</strong>
        </div>
        <div className="analytics-kpi">
          <span>Peak month</span>
          <strong>{summary.peakMonthLabel}</strong>
        </div>
        <div className="analytics-kpi">
          <span>Live interactions</span>
          <strong>
            {healthLoading && !healthData ? '…' : summary.totalLiveEvents.toLocaleString()}
          </strong>
        </div>
      </div>

      <div className="analytics-legend" aria-hidden="true">
        <span className="analytics-legend-item">
          <span className="analytics-dot analytics-dot--views" />
          {mode === 'cumulative' ? 'Cumulative Views' : 'Project Views'}
        </span>
        <span className="analytics-legend-item">
          <span className="analytics-dot analytics-dot--eng" />
          Engagement (%)
        </span>
      </div>

      {series.length === 0 ? (
        <div className="analytics-empty">
          <p>
            {hasFilters
              ? 'No dated projects match this discipline filter.'
              : 'Add projects with publication dates to visualize views and engagement over time.'}
          </p>
          <div className="analytics-empty-actions">
            {hasFilters && (
              <button
                type="button"
                className="secondary"
                onClick={() => setDiscipline('all')}
              >
                Show all disciplines
              </button>
            )}
            {typeof onManageProjects === 'function' && (
              <button
                type="button"
                className="primary"
                onClick={onManageProjects}
              >
                Manage projects
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="analytics-chart-wrap" data-chart-mode={mode}>
          <ResponsiveContainer width="100%" height={300} minWidth={240}>
            <ComposedChart data={series} margin={{ top: 12, right: 16, left: mode === 'projects' ? 22 : 6, bottom: 8 }}>
              <defs>
                <linearGradient id="overviewViewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e0b780" stopOpacity={0.42} />
                  <stop offset="100%" stopColor="#e0b780" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255, 255, 255, 0.07)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#8e8999"
                tick={{ fill: '#b8b5c2', fontSize: 11, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255, 255, 255, 0.14)' }}
                interval="preserveStartEnd"
                minTickGap={mode === 'projects' ? 14 : 26}
                padding={{ left: 6, right: 6 }}
                angle={mode === 'projects' ? -15 : 0}
                textAnchor={mode === 'projects' ? 'end' : 'middle'}
                height={mode === 'projects' ? 54 : 30}
              />
              <YAxis
                yAxisId="views"
                stroke="#e0b780"
                tick={{ fill: '#e0b780', fontSize: 11, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                tickLine={false}
                axisLine={false}
                width={48}
                tickFormatter={formatCompactViews}
              />
              <YAxis
                yAxisId="engagement"
                orientation="right"
                domain={engagementDomain}
                stroke="#58C4E8"
                tick={{ fill: '#58C4E8', fontSize: 11, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={v => `${v}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(224, 183, 128, 0.06)', stroke: 'rgba(224, 183, 128, 0.35)' }}
                content={<AnalyticsTooltip mode={mode} />}
              />
              {mode === 'cumulative' ? (
                <Area
                  yAxisId="views"
                  type="monotone"
                  dataKey="views"
                  name="Cumulative Views"
                  stroke="#e0b780"
                  strokeWidth={2.2}
                  fill="url(#overviewViewsGrad)"
                  isAnimationActive={false}
                />
              ) : (
                <Bar
                  yAxisId="views"
                  dataKey="views"
                  name="Project Views"
                  fill="#e0b780"
                  fillOpacity={0.85}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />
              )}
              <Line
                yAxisId="engagement"
                type="monotone"
                dataKey="engagement"
                name="Engagement (%)"
                stroke="#58C4E8"
                strokeWidth={2.4}
                dot={{ r: 3.5, fill: '#111117', stroke: '#58C4E8', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#58C4E8', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

let activeRoot = null;
let activeContainer = null;

window.PortfolioOverviewChart = {
  mount(container, props) {
    if (!container) return;
    if (activeRoot && activeContainer !== container) {
      activeRoot.unmount();
      activeRoot = null;
      activeContainer = null;
    }
    if (!activeRoot) {
      activeRoot = createRoot(container);
      activeContainer = container;
    }
    activeRoot.render(<OverviewAnalyticsChart {...props} />);
  },
  unmount() {
    if (activeRoot) {
      activeRoot.unmount();
      activeRoot = null;
      activeContainer = null;
    }
  }
};
