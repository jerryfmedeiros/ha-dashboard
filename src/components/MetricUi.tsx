import React from 'react';
import { Icon } from '@iconify/react';
import { accent, alpha, danger, fill, ink, night, shade, warning } from '../styles/tokens';
import { isUnavailable } from '../utils/format';
import { Tick } from './Tick';

// Explicitly define what a sensor value can be
type DisplayValue = string | number | undefined | null;

// 'unknown' / 'unavailable' are HA states, not readings: show the fallback
// instead of printing the raw word next to a unit.
export const SafeValue = ({ value, fallback = '--' }: { value: DisplayValue; fallback?: string }) => (
  <span>{isUnavailable(value) ? fallback : value}</span>
);
export const GlassCard = ({
  title,
  children,
  statusColor,
  nightMode,
  grow,
}: {
  title: string;
  children: React.ReactNode;
  statusColor?: string;
  nightMode?: boolean;
  /** Take the remaining height of a flex column (e.g. a card holding a chart). */
  grow?: boolean;
}) => (
  <div
    style={{
      backgroundColor: nightMode ? night.dim : fill.card,
      borderRadius: '16px',
      padding: '12px',
      border: `1px solid ${statusColor || (nightMode ? alpha(danger, 0.2) : fill.hairline)}`,
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      transition: 'all 0.3s ease',
      boxSizing: 'border-box', // Prevents padding from cutting off the right side
      width: '100%',
      overflow: 'hidden',
      ...(grow ? { flex: 1, minHeight: 0 } : {}),
    }}
  >
    <div
      style={{
        fontSize: '0.7rem',
        fontWeight: 800,
        color: nightMode ? danger : ink.muted,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
      }}
    >
      {title}
    </div>
    {children}
  </div>
);

export const BigMetric = ({
  icon,
  label,
  value,
  unit,
  color = ink.primary,
  nightMode,
  onClick,
  iconStyle,
  visual,
}: {
  icon: string;
  label: string;
  value: DisplayValue;
  unit?: string;
  color?: string;
  nightMode?: boolean;
  onClick?: () => void;
  iconStyle?: React.CSSProperties;
  /** Replaces the icon with a custom graphic of the same height. */
  visual?: React.ReactNode;
}) => (
  <div
    onClick={onClick}
    style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      // Flat: the parent GlassCard is already the container, so a second
      // inset well per metric only spent padding the label then lacked.
      padding: '4px 2px',
      borderRadius: '10px',
      minWidth: 0,
      overflow: 'hidden',
      gap: '2px',
      cursor: onClick ? 'pointer' : 'default',
      transition: 'all 0.2s ease',
    }}
  >
    {visual ?? <Icon icon={icon} style={{ fontSize: '1.2rem', color: nightMode ? danger : color, marginBottom: '1px', ...iconStyle }} />}
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
      <span style={{ fontSize: '1.2rem', fontWeight: 900, color: nightMode ? danger : ink.primary, lineHeight: 1 }}>
        <Tick value={value}>
          <SafeValue value={value} />
        </Tick>
      </span>
      {unit && !isUnavailable(value) && (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            color: nightMode ? alpha(danger, 0.6) : ink.half,
          }}
        >
          {unit}
        </span>
      )}
    </div>
    <span
      style={{
        fontSize: '0.7rem',
        fontWeight: 800,
        color: nightMode ? alpha(danger, 0.5) : ink.muted,
        textTransform: 'uppercase',
        letterSpacing: '0.3px',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        maxWidth: '100%',
      }}
    >
      {label}
    </span>
  </div>
);

export const RoomCard = ({ title, children, icon }: { title: string; children: React.ReactNode; icon?: string }) => (
  <div
    style={{
      backgroundColor: fill.card,
      borderRadius: '16px',
      padding: '10px',
      border: `1px solid ${fill.hairline}`,
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
      height: '100%',
      boxSizing: 'border-box',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
      <span style={{ fontSize: '0.7rem', fontWeight: 900, color: ink.primary, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        {title}
      </span>
      {icon && <Icon icon={icon} style={{ fontSize: '0.9rem', color: ink.ghost }} />}
    </div>
    {children}
  </div>
);

export const CompactSensor = ({
  value,
  unit,
  icon,
  color = accent,
}: {
  value: DisplayValue;
  unit: string;
  icon: string;
  color?: string;
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      backgroundColor: shade.inset,
      padding: '2px 6px',
      borderRadius: '6px',
    }}
  >
    <Icon icon={icon} style={{ fontSize: '0.8rem', color: color }} />
    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: ink.primary }}>
      <SafeValue value={value} />
      {!isUnavailable(value) && <span style={{ fontSize: '0.7rem', opacity: 0.5, marginLeft: '1px' }}>{unit}</span>}
    </span>
  </div>
);

export const GlassRow = ({
  children,
  isActive,
  activeColor = warning,
}: {
  children: React.ReactNode;
  isActive?: boolean;
  activeColor?: string;
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      padding: '4px 10px',
      backgroundColor: isActive ? fill.hairline : shade.inset,
      borderRadius: '12px',
      // Was `activeColor + '40'` / `${activeColor}10` — hex alpha suffixes that
      // silently break on any non-6-digit colour. alpha() is equivalent
      // (0x40 ≈ 0.25, 0x10 ≈ 0.06) and works for every token.
      border: `1px solid ${isActive ? alpha(activeColor, 0.25) : fill.faint}`,
      boxShadow: isActive ? `0 0 15px ${alpha(activeColor, 0.06)}` : 'none',
      transition: 'all 0.3s ease',
      position: 'relative',
      overflow: 'hidden',
      boxSizing: 'border-box',
      width: '100%',
    }}
  >
    {isActive && (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '20%',
          bottom: '20%',
          width: '3px',
          backgroundColor: activeColor,
          borderRadius: '0 4px 4px 0',
          boxShadow: `0 0 10px ${activeColor}`,
        }}
      />
    )}
    <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
  </div>
);
export const SensorGrid = ({ children }: { children: React.ReactNode }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap', // This is the secret sauce
      gap: '6px',
      marginBottom: '4px',
      width: '100%',
    }}
  >
    {children}
  </div>
);
