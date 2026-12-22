import React from 'react';
import { AlertTriangle, TrendingUp, TrendingDown, Minus } from 'lucide-react';

/**
 * KPICard — Reusable key performance indicator card component.
 *
 * Props:
 *   title    {string}  — Label shown below the value
 *   value    {string|number} — Primary displayed value (use "--" for no data)
 *   subtitle {string}  — Optional secondary line of text
 *   trend    {object}  — Optional { value: number|string, direction: 'up'|'down'|'neutral'|'tooMuch', note?: string }
 *   flag     {node}    — Optional label under the value, e.g. TooMuchFlag
 *   darkMode {boolean} — Accepted for API compatibility. Theming now comes from the
 *                        terminal design tokens (.terminal-kpi*) which self-theme via
 *                        CSS custom properties under the .dark root, so it is not read here.
 */
const KPICard = ({ title, value, subtitle, trend, flag }) => {
  const renderTrend = () => {
    if (!trend) return null;

    const { value: delta, direction, note } = trend;
    const isUp = direction === 'up';
    const isDown = direction === 'down';

    const colorClass = isUp
      ? 'text-green-500'
      : isDown
      ? 'text-red-500'
      : direction === 'tooMuch'
      ? 'score-too-much'
      : 'text-gray-400';

    const Icon = isUp ? TrendingUp : isDown ? TrendingDown : direction === 'tooMuch' ? AlertTriangle : Minus;

    return (
      <div className={`flex items-center gap-1 mt-1 text-xs font-medium ${colorClass}`}>
        <Icon size={12} />
        <span>{delta} vs prev quarter{note && `, ${note}`}</span>
      </div>
    );
  };

  return (
    <div className="terminal-kpi p-4">
      <div className="terminal-kpi-label text-xs mb-1">
        {title}
      </div>
      <div className="terminal-kpi-value text-3xl tracking-tight">
        {value}
      </div>
      {flag}
      {subtitle && (
        <div className="terminal-kpi-sub text-xs mt-1">{subtitle}</div>
      )}
      {renderTrend()}
    </div>
  );
};

export default KPICard;
