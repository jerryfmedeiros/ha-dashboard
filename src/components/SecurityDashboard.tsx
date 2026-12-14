import { useEffect, useState } from 'react';
import { CameraCard } from '@hakit/components';
import { useEntity } from '@hakit/core';
import { Icon } from '@iconify/react';
import { GlassCard, BigMetric } from '../components/MetricUi';
import * as styles from '../styles/SecurityDashboard.styles';
import { accent, alpha, danger, fill, ink, muted, shade, success, warning } from '../styles/tokens';
import { PinPad } from './PinPad';

const SECURITY_CAMERAS = [
  { entity: 'camera.reolink_video_doorbell_camera_fluent', label: 'Doorbell' },
  { entity: 'camera.back_door_fluent', label: 'Back Door' },
  { entity: 'camera.front_yard_fluent', label: 'Front Yard' },
  { entity: 'camera.back_yard_fluent', label: 'Back Yard' },
] as const;

type SecurityCamera = (typeof SECURITY_CAMERAS)[number]['entity'];

// Three states, not two: an offline contact sensor must not read as "Closed".
type Status = 'ok' | 'problem' | 'unknown';
type Reading = { text: string; status: Status };

const OFFLINE = ['unknown', 'unavailable', '', undefined];

const contactReading = (state: string | undefined): Reading => {
  if (OFFLINE.includes(state)) return { text: '--', status: 'unknown' };
  return state === 'on' ? { text: 'Open', status: 'problem' } : { text: 'Closed', status: 'ok' };
};

const lockReading = (state: string | undefined): Reading => {
  if (OFFLINE.includes(state)) return { text: '--', status: 'unknown' };
  if (state === 'locked') return { text: 'Locked', status: 'ok' };
  // unlocked / jammed / open / locking … — anything else needs a look.
  const label = (state ?? '').replace(/_/g, ' ');
  return { text: label.charAt(0).toUpperCase() + label.slice(1), status: 'problem' };
};

const coverReading = (state: string | undefined): Reading => {
  if (OFFLINE.includes(state)) return { text: '--', status: 'unknown' };
  if (state === 'closed') return { text: 'Closed', status: 'ok' };
  return { text: (state ?? '').charAt(0).toUpperCase() + (state ?? '').slice(1), status: 'problem' };
};

// Problem colour per kind of opening: an open door is urgent, an unlocked lock
// or open garage is a warning, a dead sensor is muted. Locks keep a green "ok"
// (locked is a positive state); a closed door is just the quiet default.
const readingColor = (r: Reading, problemColor: string, okColor: string = muted) =>
  r.status === 'ok' ? okColor : r.status === 'problem' ? problemColor : muted;

/** Camera tile, or a dimmed placeholder when HA reports the camera offline. */
const CameraSlot = ({ entity, label, onOpen }: { entity: SecurityCamera; label: string; onOpen: () => void }) => {
  const cam = useEntity(entity);
  const offline = cam.state === 'unavailable' || cam.state === 'unknown';
  return (
    <div
      style={{ ...styles.cameraWrapperStyle, position: 'relative', overflow: 'hidden', cursor: offline ? 'default' : 'pointer' }}
      onClick={offline ? undefined : onOpen}
    >
      {offline ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            backgroundColor: fill.faint,
            color: ink.muted,
            fontSize: '0.8rem',
            fontWeight: 800,
          }}
        >
          <Icon icon='mdi:cctv-off' style={{ fontSize: '1.8rem' }} />
          Camera offline
        </div>
      ) : (
        <>
          {/* Click catcher overlay ensures the div's onClick fires */}
          <div style={{ position: 'absolute', inset: 0, zIndex: 10 }} />
          <CameraCard hideName entity={entity} view='motion' hideFooter hideViewControls style={styles.cameraCardStyle} />
        </>
      )}
      <div
        style={{
          position: 'absolute',
          bottom: '8px',
          left: '8px',
          zIndex: 11,
          backgroundColor: shade.dark,
          padding: '2px 8px',
          borderRadius: '6px',
          fontSize: '0.7rem',
          fontWeight: 800,
          color: ink.primary,
        }}
      >
        {label.toUpperCase()}
      </div>
    </div>
  );
};

/** How long to wait for HA to report 'disarmed' before calling the PIN wrong. */
const DISARM_TIMEOUT_MS = 3000;

export function SecurityDashboard() {
  const alarm = useEntity('alarm_control_panel.house');
  // No hand-written service interface / `as unknown as` cast here. That cast is
  // what allowed `alarmDisarm({ code })` to compile — hakit expects the payload
  // under `serviceData`, so the code was never actually sent and every disarm
  // silently failed.
  const alarmService = alarm.service;
  const state = alarm.state || 'disarmed';

  // Perimeter Entities
  const frontLock = useEntity('lock.front_door');
  const frontDoor = useEntity('binary_sensor.main_entrance_door_sensor_contact_door');
  const backLock = useEntity('lock.back_door');
  const backDoor = useEntity('binary_sensor.backyard_door_sensor_contact_door');
  const sorentoLock = useEntity('lock.sorento_uma_ex_v6_premium_door_lock');
  const garageCover = useEntity('cover.garage_door');
  const manDoor = useEntity('binary_sensor.garage_man_door_sensor_contact_door');

  const perimeter = [
    { label: 'Front lock', reading: lockReading(frontLock.state), problemColor: warning },
    { label: 'Front door', reading: contactReading(frontDoor.state), problemColor: danger },
    { label: 'Back lock', reading: lockReading(backLock.state), problemColor: warning },
    { label: 'Back door', reading: contactReading(backDoor.state), problemColor: danger },
    { label: 'Sorento', reading: lockReading(sorentoLock.state), problemColor: warning },
    { label: 'Garage', reading: coverReading(garageCover.state), problemColor: warning },
    { label: 'Man door', reading: contactReading(manDoor.state), problemColor: danger },
  ];
  const [frontLockR, frontDoorR, backLockR, backDoorR, sorentoR, garageR, manDoorR] = perimeter.map(p => p.reading);
  const problems = perimeter.filter(p => p.reading.status === 'problem');
  const unknowns = perimeter.filter(p => p.reading.status === 'unknown');
  // One line answering "is the house secure?" — exceptions named, normal states
  // summarised. Shown in the alarm card so tile positions never move.
  const summary =
    problems.length > 0
      ? {
          text: problems.map(p => `${p.label} ${p.reading.text.toLowerCase()}`).join(' · '),
          color: problems.some(p => p.problemColor === danger) ? danger : warning,
        }
      : unknowns.length > 0
        ? { text: `No data: ${unknowns.map(p => p.label.toLowerCase()).join(', ')}`, color: muted }
        : { text: 'All doors closed and locked', color: success };

  // Modal States
  const [expandedCamera, setExpandedCamera] = useState<SecurityCamera | null>(null);
  const [showAlarmModal, setShowAlarmModal] = useState(false);

  // Status Logic
  const isTriggered = state === 'triggered';
  // startsWith, not includes: 'disarmed' contains 'armed'.
  const isArmed = state.startsWith('armed_');
  const isArming = state === 'arming' || state === 'pending';
  const statusColor = isTriggered ? danger : isArmed ? success : accent;

  const getStatusText = () => {
    if (isTriggered) return 'ALARM TRIGGERED';
    if (isArming) return 'ARMING...';
    if (isArmed) return state.replace('_', ' ').toUpperCase();
    return 'DISARMED';
  };

  const getStatusIcon = () => {
    if (isTriggered) return 'mdi:shield-alert';
    if (isArmed) return 'mdi:shield-check';
    return 'mdi:shield-off';
  };

  // Disarm flow. The service call is fire-and-forget — HA reports a bad code by
  // simply not changing state — so we submit, then watch `alarm.state` and treat
  // "still armed after DISARM_TIMEOUT_MS" as a rejected PIN. window.prompt gave
  // no feedback at all: a wrong code looked identical to a correct one.
  const [showPinPad, setShowPinPad] = useState(false);
  const [pinPending, setPinPending] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const disarmed = state === 'disarmed';

  // Success is *derived*, not synced: once a submitted code lands and the panel
  // reports disarmed, the pad simply stops rendering. Gated on `pinPending` so
  // opening the pad while already disarmed still works. Only the failure path
  // needs a timer, and its setState happens in the timeout callback rather than
  // the effect body.
  const pinPadOpen = showPinPad && !(pinPending && disarmed);

  useEffect(() => {
    if (!pinPending || disarmed) return;
    const id = setTimeout(() => {
      setPinPending(false);
      setPinError('Incorrect PIN');
    }, DISARM_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [pinPending, disarmed]);

  const openPinPad = () => {
    setPinPending(false);
    setPinError(null);
    setShowPinPad(true);
  };

  const handlePinSubmit = (code: string) => {
    setPinError(null);
    setPinPending(true);
    alarmService.alarmDisarm({ serviceData: { code } });
  };

  return (
    <div style={styles.dashboardWrapperStyle}>
      <div style={styles.macroLayoutStyle}>
        {/* CAMERA GRID */}
        <div style={{ ...styles.cameraGridStyle, flex: 1.8 }}>
          {SECURITY_CAMERAS.map(cam => (
            <CameraSlot key={cam.entity} entity={cam.entity} label={cam.label} onOpen={() => setExpandedCamera(cam.entity)} />
          ))}
        </div>

        {/* DATA COLUMN */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
          <div onClick={() => setShowAlarmModal(true)} style={{ cursor: 'pointer' }}>
            <GlassCard title='Alarm System' statusColor={isTriggered ? alpha(danger, 0.4) : fill.hairline}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    backgroundColor: `${statusColor}20`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon icon={getStatusIcon()} style={{ fontSize: '1.8rem', color: statusColor }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '1.2rem', fontWeight: 900, color: ink.primary }}>{getStatusText()}</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: summary.color, lineHeight: 1.25 }}>{summary.text}</span>
                </div>
              </div>
            </GlassCard>
          </div>

          <GlassCard title='House Perimeter'>
            <div style={{ display: 'flex', gap: '8px' }}>
              <BigMetric
                icon={frontLockR.status === 'problem' ? 'mdi:lock-open-variant' : 'mdi:lock'}
                label='Front Lock'
                value={frontLockR.text}
                color={readingColor(frontLockR, warning, success)}
              />
              <BigMetric icon='mdi:door' label='Front Door' value={frontDoorR.text} color={readingColor(frontDoorR, danger)} />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <BigMetric
                icon={backLockR.status === 'problem' ? 'mdi:lock-open-variant' : 'mdi:lock'}
                label='Back Lock'
                value={backLockR.text}
                color={readingColor(backLockR, warning, success)}
              />
              <BigMetric icon='mdi:door' label='Back Door' value={backDoorR.text} color={readingColor(backDoorR, danger)} />
            </div>
          </GlassCard>

          <GlassCard title='Garage & Auto'>
            <div style={{ display: 'flex', gap: '8px' }}>
              <BigMetric icon='mdi:car' label='Sorento' value={sorentoR.text} color={readingColor(sorentoR, warning, success)} />
              <BigMetric icon='mdi:garage' label='Garage' value={garageR.text} color={readingColor(garageR, warning)} />
              <BigMetric icon='mdi:door' label='Man Door' value={manDoorR.text} color={readingColor(manDoorR, danger)} />
            </div>
          </GlassCard>
        </div>
      </div>

      {/* FULLSCREEN CAMERA MODAL */}
      {expandedCamera && (
        <div style={{ ...styles.modalOverlayStyle, zIndex: 999 }} onClick={() => setExpandedCamera(null)}>
          <div style={styles.modalContentStyle} onClick={e => e.stopPropagation()}>
            <button style={styles.closeButtonStyle} onClick={() => setExpandedCamera(null)}>
              <Icon icon='mdi:close' style={{ fontSize: '1.5rem' }} />
            </button>
            <CameraCard
              entity={expandedCamera}
              view='live'
              hideFooter
              hideViewControls
              hideName
              style={{ width: '100%', height: '100%', borderRadius: '24px', border: 'none' }}
            />
          </div>
        </div>
      )}

      {/* ALARM CONTROL MODAL */}
      {showAlarmModal && (
        <div style={{ ...styles.modalOverlayStyle, zIndex: 999 }} onClick={() => setShowAlarmModal(false)}>
          <div style={styles.alarmModalContentStyle} onClick={e => e.stopPropagation()}>
            <button style={styles.closeButtonStyle} onClick={() => setShowAlarmModal(false)}>
              <Icon icon='mdi:close' style={{ fontSize: '1.5rem' }} />
            </button>
            <div style={styles.alarmModalHeaderStyle}>Alarmo Controls</div>
            <div style={{ textAlign: 'center', marginBottom: '16px', color: statusColor, fontWeight: 800, fontSize: '0.85rem' }}>
              CURRENT STATUS: {getStatusText()}
            </div>
            <button
              style={styles.alarmButtonStyle('arm')}
              onClick={() => {
                alarmService.alarmArmHome();
                setShowAlarmModal(false);
              }}
            >
              <Icon icon='mdi:shield-home' style={{ fontSize: '1.5rem' }} /> Arm Home
            </button>
            <button
              style={styles.alarmButtonStyle('arm')}
              onClick={() => {
                alarmService.alarmArmAway();
                setShowAlarmModal(false);
              }}
            >
              <Icon icon='mdi:shield-lock' style={{ fontSize: '1.5rem' }} /> Arm Away
            </button>
            <button style={styles.alarmButtonStyle('disarm')} onClick={openPinPad}>
              <Icon icon='mdi:shield-off' style={{ fontSize: '1.5rem' }} /> Disarm System
            </button>
          </div>
        </div>
      )}

      {/* PIN ENTRY — sits above the alarm modal so cancelling returns to it. */}
      {pinPadOpen && (
        <div
          style={{ ...styles.modalOverlayStyle, zIndex: 1000 }}
          onClick={() => {
            if (!pinPending) setShowPinPad(false);
          }}
        >
          <div style={styles.pinPadContentStyle} onClick={e => e.stopPropagation()}>
            <PinPad
              title='Disarm System'
              subtitle={getStatusText()}
              error={pinError}
              pending={pinPending}
              onSubmit={handlePinSubmit}
              onCancel={() => {
                setShowPinPad(false);
                setPinError(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
