import { useEntity } from '@hakit/core';

/*
 * Night theme: from sunset to sunrise (sun.sun below the horizon) a dark,
 * slightly warm veil sits over the whole dashboard, cameras and popups
 * included. It ignores touches, so everything stays usable underneath.
 *
 * A plain translucent layer rather than a CSS filter on the app: a full-screen
 * filter over live camera video is expensive on the Fire HD 8, this is not.
 *
 * Pairs with the HA automation in ha-config/night-backlight.yaml, which lowers
 * the tablets' backlight on the same schedule.
 */

/** How much the veil darkens the screen at night (0 = off, 1 = black). */
const NIGHT_DIM = 0.4;

export function NightDim() {
  const sun = useEntity('sun.sun', { returnNullIfNotFound: true });
  const night = sun?.state === 'below_horizon';
  return (
    <div
      aria-hidden
      data-night={night ? 'on' : 'off'}
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 10000, // above popups (camera modal is 9999)
        background: `rgba(12, 6, 0, ${NIGHT_DIM})`,
        opacity: night ? 1 : 0,
        transition: 'opacity 3s ease',
      }}
    />
  );
}
