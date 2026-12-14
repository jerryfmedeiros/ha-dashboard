// Shared area sparkline over HA history. Used by Meteorology and Tanks.
import { useMemo } from 'react';
import { useHistory } from '@hakit/core';
import type { EntityName } from '@hakit/core';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import { Icon } from '@iconify/react';
import * as styles from '../styles/MeteorologyDashboard.styles';
import { danger, ink, success, warning } from '../styles/tokens';

// Standard 3-hour barometric tendency. Direction matters far more than the
// absolute reading — falling pressure is what precedes deteriorating weather.
const PRESSURE_WINDOW_MS = 3 * 60 * 60 * 1000;

const getPressureTendency = (delta: number) => {
  if (delta <= -2) return { label: 'FALLING FAST', icon: 'mdi:chevron-double-down', color: danger };
  if (delta <= -0.5) return { label: 'FALLING', icon: 'mdi:chevron-down', color: warning };
  if (delta >= 2) return { label: 'RISING FAST', icon: 'mdi:chevron-double-up', color: success };
  if (delta >= 0.5) return { label: 'RISING', icon: 'mdi:chevron-up', color: '#8bc34a' };
  return { label: 'STEADY', icon: 'mdi:minus', color: '#90a4ae' };
};

// --- SPARKLINE CHART COMPONENT ---
// `showTendency` reuses this component's existing history fetch to derive the
// 3h barometric trend, rather than issuing a second useHistory for the same
// entity.
export const SparklineChart = ({
  entityId,
  color,
  showTendency,
  height = 55,
  hoursToShow = 12,
  domain,
  stepped,
}: {
  entityId: EntityName;
  color: string;
  showTendency?: boolean;
  /**
   * Explicit pixel height. Recharts' ResponsiveContainer cannot measure inside
   * a flex parent without a definite height — it silently renders nothing — so
   * this is a fixed number by default. Pass 'fill' to grow into the parent
   * instead: the chart then sits absolutely inside a flex:1 box, which gives
   * ResponsiveContainer a definite size to measure.
   */
  height?: number | 'fill';
  /** History window. */
  hoursToShow?: number;
  /** Fixed y-range, widened to include the data. Use for coarse sensors so a
   * one-step change doesn't fill the whole chart height. */
  domain?: [number, number];
  /** Draw as steps: for integer-resolution sensors, where a smooth curve
   * between 23 and 24 invents values that were never read. */
  stepped?: boolean;
}) => {
  const historyData = useHistory(entityId, { hoursToShow, significantChangesOnly: true });

  const chartData = useMemo(() => {
    if (!historyData || historyData.loading || !historyData.entityHistory) return null;
    // HA history rows arrive either expanded ({ state, last_updated }) or
    // minified ({ s, lu }). Timestamps are seconds since epoch.
    return (
      historyData.entityHistory as ReadonlyArray<{
        state?: string | number;
        s?: string | number;
        last_updated?: number;
        lu?: number;
      }>
    )
      .map(entry => ({ value: Number(entry.state ?? entry.s), t: (entry.last_updated ?? entry.lu ?? 0) * 1000 }))
      .filter(entry => !isNaN(entry.value));
  }, [historyData]);

  // Change across the last 3h of the series (falls back to the whole window if
  // history is shorter than that).
  const tendency = useMemo(() => {
    if (!showTendency || !chartData || chartData.length < 2) return null;
    const latest = chartData[chartData.length - 1];
    const cutoff = latest.t - PRESSURE_WINDOW_MS;
    const baseline = chartData.find(d => d.t >= cutoff) ?? chartData[0];
    const delta = latest.value - baseline.value;
    return { delta, ...getPressureTendency(delta) };
  }, [showTendency, chartData]);

  if (!chartData || chartData.length === 0) {
    return (
      <div
        style={{
          height: '50px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.7rem',
          color: ink.ghost,
        }}
      >
        {historyData.loading ? 'Gathering history...' : 'No trend data'}
      </div>
    );
  }

  const values = chartData.map(d => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);

  // A flat series (common for pressure over 12h) gives max - min === 0, which
  // would produce a zero-width domain and render nothing. Fall back to a small
  // absolute pad so the line still draws, centred.
  const spread = max - min;
  const pad = spread > 0 ? spread * 0.1 : Math.max(Math.abs(max) * 0.001, 0.5);

  const gradientId = `spark-${entityId.replace(/\./g, '-')}`;

  return (
    <div style={{ width: '100%', ...(height === 'fill' ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : {}) }}>
      {tendency && (
        <div style={styles.tendencyRowStyle}>
          <Icon icon={tendency.icon} style={{ fontSize: '1rem', color: tendency.color }} />
          <span style={{ ...styles.tendencyLabelStyle, color: tendency.color }}>{tendency.label}</span>
          <span style={styles.tendencyDeltaStyle}>
            {tendency.delta >= 0 ? '+' : ''}
            {tendency.delta.toFixed(1)} hPa/3h
          </span>
        </div>
      )}
      <div
        style={
          height === 'fill'
            ? { ...styles.sparklineFixedStyle, flex: 1, minHeight: '60px', height: 'auto' }
            : { ...styles.sparklineFixedStyle, height: `${height}px` }
        }
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          <ResponsiveContainer width='100%' height='100%'>
            <AreaChart data={chartData} margin={{ top: 5, right: 2, left: 2, bottom: 5 }}>
              <defs>
                <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
                  <stop offset='0%' stopColor={color} stopOpacity={0.5} />
                  <stop offset='100%' stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>

              {/* YAxis handles the scaling/domain, hide it so it doesn't draw ticks/lines */}
              <YAxis hide domain={domain ? [Math.min(domain[0], min - pad), Math.max(domain[1], max + pad)] : [min - pad, max + pad]} />

              <Area
                type={stepped ? 'stepAfter' : 'monotone'}
                dataKey='value'
                stroke={color}
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                isAnimationActive={true}
                animationDuration={1000}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
