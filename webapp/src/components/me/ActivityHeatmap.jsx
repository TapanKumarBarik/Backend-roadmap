import { useMemo, useState } from 'react';
import { buildHeatmapGrid } from '../../lib/game/activity.js';
import { Card } from '../ui/Card.jsx';

const CELL = 10;
const GAP = 3;
const STEP = CELL + GAP;
const LEFT_PAD = 28;
const TOP_PAD = 18;
const WEEKS = 53;
const SVG_W = LEFT_PAD + WEEKS * STEP;
const SVG_H = TOP_PAD + 7 * STEP + 4;
const DAY_LABELS = [
  { row: 1, label: 'Mon' },
  { row: 3, label: 'Wed' },
  { row: 5, label: 'Fri' }
];

function formatDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function describeCell(cell) {
  const n = cell.count;
  const word = n === 1 ? 'activity' : 'activities';
  return `${n === 0 ? 'No' : n} ${word} on ${formatDay(cell.key)}`;
}

/**
 * 53 x 7 GitHub-style study activity heatmap with current/longest streak stats,
 * interactive tooltip status line, and a screen-reader table of active days.
 */
export default function ActivityHeatmap({ days, today, currentStreak, longestStreak, loading }) {
  const [hovered, setHovered] = useState(null);
  const grid = useMemo(() => buildHeatmapGrid(days || {}, today, WEEKS, 0), [days, today]);
  const summaryText = hovered ? describeCell(hovered) : 'Hover or focus a day to see study activity.';

  return (
    <Card className="me-heatmap-card">
      <div className="me-heatmap-head">
        <div className="me-heatmap-stats">
          <span>
            <strong>{loading ? '…' : grid.totalCount}</strong>{' '}
            {grid.totalCount === 1 ? 'activity' : 'activities'} in the last year
          </span>
          <span className="me-heatmap-sep" aria-hidden="true">·</span>
          <span>
            Current streak: <strong>{currentStreak} {currentStreak === 1 ? 'day' : 'days'}</strong>
          </span>
          <span className="me-heatmap-sep" aria-hidden="true">·</span>
          <span>
            Longest streak: <strong>{longestStreak} {longestStreak === 1 ? 'day' : 'days'}</strong>
          </span>
        </div>
      </div>

      <div className="me-heatmap-scroll">
        <svg
          className="me-heatmap-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label={`Study activity heatmap for the last year: ${grid.totalCount} activities across ${grid.activeDayCount} days`}
        >
          {grid.months.map((m) => (
            <text
              key={`${m.label}-${m.weekIndex}`}
              x={LEFT_PAD + m.weekIndex * STEP}
              y={11}
              className="me-heatmap-label"
            >
              {m.label}
            </text>
          ))}
          {DAY_LABELS.map((d) => (
            <text
              key={d.label}
              x={0}
              y={TOP_PAD + d.row * STEP + CELL - 1}
              className="me-heatmap-label"
            >
              {d.label}
            </text>
          ))}
          {grid.weeks.map((col, w) =>
            col.map((cell, r) => {
              if (cell.future) return null;
              const label = describeCell(cell);
              return (
                <rect
                  key={cell.key}
                  x={LEFT_PAD + w * STEP}
                  y={TOP_PAD + r * STEP}
                  width={CELL}
                  height={CELL}
                  rx={2}
                  ry={2}
                  tabIndex={0}
                  aria-label={label}
                  className={`me-heatmap-cell is-l${cell.level}${cell.today ? ' is-today' : ''}`}
                  onMouseEnter={() => setHovered(cell)}
                  onMouseLeave={() => setHovered((cur) => (cur?.key === cell.key ? null : cur))}
                  onFocus={() => setHovered(cell)}
                  onBlur={() => setHovered((cur) => (cur?.key === cell.key ? null : cur))}
                >
                  <title>{label}</title>
                </rect>
              );
            })
          )}
        </svg>
      </div>

      <div className="me-heatmap-foot">
        <span className="me-heatmap-hover" aria-live="polite">{summaryText}</span>
        <span className="me-heatmap-legend" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span key={lvl} className={`me-heatmap-swatch is-l${lvl}`} />
          ))}
          <span>More</span>
        </span>
      </div>

      <table className="sr-only">
        <caption>Study activity by day</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Activities</th>
          </tr>
        </thead>
        <tbody>
          {grid.activeList.length === 0 ? (
            <tr>
              <td colSpan={2}>No recorded study activity in the last year.</td>
            </tr>
          ) : (
            grid.activeList.map((entry) => (
              <tr key={entry.day}>
                <td>{formatDay(entry.day)}</td>
                <td>{entry.count}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Card>
  );
}
