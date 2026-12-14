import React from 'react';
import { fill } from './tokens';

export const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  padding: '1.25rem',
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  overflow: 'hidden',
  backgroundColor: 'transparent',
};

export const mainGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: '1rem',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
};

export const cardGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: '0.4rem',
};

export const cardGrid3ColStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: '0.4rem',
};

export const sparklineFixedStyle: React.CSSProperties = {
  width: '100%',
  height: '55px',
  marginTop: '4px',
  position: 'relative',
};

// Barometric tendency readout that sits above the pressure sparkline.
export const tendencyRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  marginTop: '6px',
  paddingTop: '5px',
  borderTop: `1px solid ${fill.hairline}`,
};

export const tendencyLabelStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 900,
  letterSpacing: '0.5px',
};

export const tendencyDeltaStyle: React.CSSProperties = {
  marginLeft: 'auto',
  fontSize: '0.7rem',
  fontWeight: 700,
  color: 'rgba(255,255,255,0.35)',
};

export const scrollableColumnStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
  height: '100%',
  overflow: 'hidden',
};
