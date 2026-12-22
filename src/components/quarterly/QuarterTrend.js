import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  CSF_FUNCTIONS,
  MAX_SCORE,
  MIN_SCORE,
  TOO_MUCH_ABOVE,
  buildTrend,
  comparePeriods,
  isTooMuch,
  nextPeriod,
  periodLabel
} from '../../utils/quarterlyProfile';
import { formatScore } from '../../utils/scoringScale';
import TooMuchFlag from './TooMuchFlag';

// The Dashboard trend chart's function hues: each clears 3:1 on both themes'
// card backgrounds.
const FUNCTION_COLORS = {
  GV: '#A07E0C',
  ID: '#2989C5',
  PR: '#8477CD',
  DE: '#BB710A',
  RS: '#DA5753',
  RC: '#2C9455'
};

const TICKS = Array.from({ length: MAX_SCORE - MIN_SCORE + 1 }, (_, i) => MIN_SCORE + i);

/** Chart rows for every calendar quarter in range; unassessed ones break the line. */
const chartRows = (trend) => {
  if (trend.length === 0) return [];
  const byLabel = new Map(trend.map((column) => [column.label, column]));
  const last = trend[trend.length - 1].quarter;
  const rows = [];
  for (let period = trend[0].quarter; comparePeriods(period, last) <= 0; period = nextPeriod(period)) {
    const label = periodLabel(period);
    const summary = byLabel.get(label)?.summary;
    rows.push({
      label,
      overall: summary?.overall.average ?? null,
      ...Object.fromEntries(
        CSF_FUNCTIONS.map((fn) => [fn.id, summary?.functions[fn.id].average ?? null])
      )
    });
  }
  return rows;
};

const AverageCell = ({ summary }) => (
  <td className="qp-num">
    {summary.average === null ? '\u2013' : formatScore(summary.average)}
    <TooMuchFlag score={summary.average} />
    {summary.scored < summary.total && (
      <span className="qp-muted qp-block">{summary.scored} of {summary.total} scored</span>
    )}
  </td>
);

const QuarterTrend = ({ profile }) => {
  const trend = useMemo(() => buildTrend(profile.quarters), [profile.quarters]);
  const rows = useMemo(() => chartRows(trend), [trend]);
  const latest = trend[trend.length - 1];
  const hasReselection = trend.some((column) => column.reselected.length > 0);
  const hasGap = trend.some((column) => column.gapBefore);

  return (
    <div className="qp-stack">
      <div className="card qp-panel">
        <h2 className="qp-heading">Average score by quarter</h2>
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={rows} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <ReferenceArea
              y1={TOO_MUCH_ABOVE}
              y2={MAX_SCORE}
              fill="var(--score-too-much)"
              fillOpacity={0.12}
              label={{ value: 'Too Much Security', position: 'insideTopLeft', fontSize: 12, fill: 'var(--score-too-much)' }}
            />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} tickLine={false} />
            <YAxis
              domain={[MIN_SCORE, MAX_SCORE]}
              ticks={TICKS}
              interval={0}
              tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              tickLine={false}
              axisLine={false}
              width={30}
            />
            <Tooltip
              formatter={(value, name) => [`${formatScore(value)}${isTooMuch(value) ? ', Too Much Security' : ''}`, name]}
              contentStyle={{
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-dark)',
                borderRadius: 6,
                fontSize: 12,
                color: 'var(--text-primary)'
              }}
            />
            <Legend
              formatter={(value) => <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{value}</span>}
            />
            {CSF_FUNCTIONS.map((fn) => (
              <Line
                key={fn.id}
                type="linear"
                dataKey={fn.id}
                name={fn.name}
                stroke={FUNCTION_COLORS[fn.id]}
                strokeWidth={1.5}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            ))}
            <Line
              type="linear"
              dataKey="overall"
              name="Overall"
              stroke="var(--text-primary)"
              strokeWidth={3}
              dot={{ r: 4 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <p className="qp-muted">
          Each point averages the categories scored in that quarter. The shaded band, above 8, is Too
          Much Security.
          {hasGap && ' A break in a line is a quarter with no assessment.'}
          {hasReselection &&
            ' Some subcategories changed between quarters, so those averages are not like for like. The Compare view leaves them out.'}
        </p>
      </div>

      <div className="card qp-table-wrap">
        <table className="table-professional qp-table">
          <caption className="sr-only">{profile.company} scores by category and quarter</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {trend.map((column) => <th key={column.key} scope="col">{column.label}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="qp-group">
              <th scope="row">Overall</th>
              {trend.map((column) => <AverageCell key={column.key} summary={column.summary.overall} />)}
            </tr>
          </tbody>
          {CSF_FUNCTIONS.map((fn) => (
            <tbody key={fn.id}>
              <tr className="qp-group">
                <th scope="row">{fn.name} ({fn.id})</th>
                {trend.map((column) => (
                  <AverageCell key={column.key} summary={column.summary.functions[fn.id]} />
                ))}
              </tr>
              {fn.categories.map((category) => (
                <tr key={category.id}>
                  <th scope="row" className="qp-cell-category">
                    <span className="qp-id">{latest.quarter.entries[category.id].subcategoryId}</span>
                    <span className="qp-name">{category.name}</span>
                  </th>
                  {trend.map((column) => {
                    const entry = column.quarter.entries[category.id];
                    return (
                      <td key={column.key} className="qp-num">
                        {entry.score ?? <span className="qp-muted">Not scored</span>}
                        <TooMuchFlag score={entry.score} />
                        {column.reselected.includes(category.id) && (
                          <span className="qp-reselected qp-block">Changed to {entry.subcategoryId}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
};

export default QuarterTrend;
