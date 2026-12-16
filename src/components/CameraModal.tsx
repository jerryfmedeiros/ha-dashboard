import { CameraCard } from '@hakit/components';
import type { EntityName } from '@hakit/core';
import { Icon } from '@iconify/react';

type CameraEntity = Extract<EntityName, `camera.${string}`>;

/** Full-screen live view. Tap outside the video (or the X) to close. */
export function CameraModal({ entity, onClose }: { entity: CameraEntity; onClose: () => void }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.9)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div style={{ width: '90%', maxHeight: '90vh', aspectRatio: '16/9', position: 'relative' }} onClick={e => e.stopPropagation()}>
        <button
          style={{ position: 'absolute', top: '-40px', right: 0, background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}
          onClick={onClose}
          aria-label='Close camera'
        >
          <Icon icon='mdi:close' style={{ fontSize: '2rem' }} />
        </button>
        <CameraCard entity={entity} view='live' hideName hideFooter style={{ width: '100%', height: '100%', borderRadius: '16px' }} />
      </div>
    </div>
  );
}

/**
 * Snapshot thumbnail (refreshed every 15 s) that opens the live view when tapped.
 * Poster, not MJPEG: HA's MJPEG feed sends no frames for stream-only cameras
 * such as the BombeCam ones, and a slow refresh is kinder to the tablets.
 */
export function CameraThumb({ entity, onOpen, height }: { entity: CameraEntity; onOpen: () => void; height: string }) {
  return (
    <div
      role='button'
      onClick={onOpen}
      style={{ position: 'relative', height, flexShrink: 0, cursor: 'pointer', overflow: 'hidden', borderRadius: '12px' }}
    >
      {/* Catch taps so the card's own controls never get them. */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 10 }} />
      <CameraCard
        entity={entity}
        hideName
        hideFooter
        view='poster'
        posterUpdateInterval={15_000}
        style={{ width: '100%', height: '100%', borderRadius: '12px' }}
      />
    </div>
  );
}
