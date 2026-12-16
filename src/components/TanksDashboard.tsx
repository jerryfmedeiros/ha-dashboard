import { useEffect, useState } from 'react';
import { useEntity } from '@hakit/core';
import type { EntityName } from '@hakit/core';
import { Icon } from '@iconify/react';
import { CameraModal, CameraThumb } from './CameraModal.tsx';
import { GlassCard } from './MetricUi.tsx';
import { SparklineChart } from './SparklineChart.tsx';
import { Tick } from './Tick';
import { accent, alpha, cool, danger, fill, ink, muted, shade, success, sun, warning } from '../styles/tokens';
import { formatNumber, isUnavailable, timeAgo } from '../utils/format';
import { FILTER_LOW_PCT, FISH, FROG, FROG_RANGE, LOW_BATTERY_PCT, PUMP_OK_STATE, SENSOR_STALE_MIN, assessFrog } from '../config/tanks';
import type { Level } from '../config/tanks';

/*
 * Read-only tracker for the frog terrarium and the fish tank, each with its
 * camera (tap for live view). There are no controls here on purpose: a stray tap on a wall tablet should not be able to
 * switch off the waterfall pump or the tank light.
 *
 * Entities and thresholds live in config/tanks.ts (shared with the badge tray).
 */

// --- Helpers ----------------------------------------------------------------
/** Entity lookup that returns null (not a throw) if HA drops the entity. */
const useOptEntity = <E extends EntityName>(id: E) => useEntity(id, { returnNullIfNotFound: true });

const num = (val: string | number | undefined | null): number | null => {
  if (isUnavailable(val)) return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
};

type Tone = { text: string; color: string };

/** ISO → "3:59 AM" for today, otherwise "Dec 12". */
const sinceLabel = (iso: string | undefined, now: number): string => {
  if (!iso) return '--';
  const t = new Date(iso);
  if (isNaN(t.getTime())) return '--';
  const sameDay = new Date(now).toDateString() === t.toDateString();
  return sameDay
    ? t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : t.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

/** Switch state as a boolean, or null when offline. */
const plugOn = (e: { state: string } | null): boolean | null => (e && (e.state === 'on' || e.state === 'off') ? e.state === 'on' : null);

// --- Building blocks --------------------------------------------------------
const SummaryLine = ({ tone }: { tone: Tone }) => (
  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: tone.color, lineHeight: 1.25 }}>{tone.text}</div>
);

/** Large hero reading: the number you read from across the room. */
const Readout = ({
  label,
  value,
  unit,
  sub,
  color = ink.primary,
  small,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  color?: string;
  /** For word values ("Running") that would overflow at number size. */
  small?: boolean;
}) => (
  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: ink.muted, textTransform: 'uppercase', letterSpacing: '0.3px' }}>
      {label}
    </span>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
      <span
        style={{
          fontSize: small ? '1.5rem' : '2.2rem',
          fontWeight: 900,
          lineHeight: small ? '2.4rem' : 1.1,
          color,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        <Tick value={value} />
      </span>
      {unit && value !== '--' && <span style={{ fontSize: '1rem', fontWeight: 700, color: ink.half }}>{unit}</span>}
    </div>
    {sub && <span style={{ fontSize: '0.75rem', fontWeight: 700, color: ink.muted }}>{sub}</span>}
  </div>
);

/** Labelled 24 h trend that grows to fill its share of the card. */
const Trend = ({
  label,
  entityId,
  color,
  domain,
  stepped,
}: {
  label: string;
  entityId: EntityName;
  color: string;
  domain?: [number, number];
  stepped?: boolean;
}) => (
  <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: ink.muted, textTransform: 'uppercase', letterSpacing: '0.3px' }}>
      {label} · 24 h
    </span>
    <SparklineChart entityId={entityId} color={color} height='fill' hoursToShow={24} domain={domain} stepped={stepped} />
  </div>
);

/** On/off state of a plug or light, with how long it has been that way. */
const StateTile = ({
  icon,
  label,
  on,
  detail,
  onColor,
  value,
}: {
  icon: string;
  label: string;
  on: boolean | null;
  detail: string;
  onColor: string;
  /** Replaces the On/Off text, e.g. a count. */
  value?: string;
}) => {
  const color = on === null ? muted : on ? onColor : ink.muted;
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '8px 10px',
        borderRadius: '12px',
        backgroundColor: on ? alpha(onColor, 0.1) : shade.inset,
        border: `1px solid ${on ? alpha(onColor, 0.25) : fill.faint}`,
      }}
    >
      <Icon icon={icon} style={{ fontSize: '1.6rem', color, flexShrink: 0 }} />
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: ink.muted, textTransform: 'uppercase', letterSpacing: '0.3px' }}>
          {label}
        </span>
        <span style={{ fontSize: '1rem', fontWeight: 900, color: on === null ? muted : ink.primary }}>
          {on === null ? '--' : (value ?? (on ? 'On' : 'Off'))}
        </span>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            color: ink.muted,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {detail}
        </span>
      </div>
    </div>
  );
};

const FilterBar = ({ label, life, hoursLeft }: { label: string; life: number | null; hoursLeft: number | null }) => {
  const color = life === null ? ink.ghost : life <= FILTER_LOW_PCT ? danger : life <= 25 ? warning : accent;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 800 }}>
        <span style={{ color: ink.muted }}>{label}</span>
        <span>
          {life === null ? '--' : `${life}%`}
          {hoursLeft !== null && <span style={{ color: ink.muted }}> · {Math.round(hoursLeft / 24)} days left</span>}
        </span>
      </div>
      <div style={{ height: '6px', borderRadius: '3px', background: fill.hairline, overflow: 'hidden' }}>
        <div style={{ width: `${Math.min(100, Math.max(0, life ?? 0))}%`, height: '100%', background: color, borderRadius: '3px' }} />
      </div>
    </div>
  );
};

// --- View -------------------------------------------------------------------
/** Camera strip height: enough to see the animals, leaving the trends room. */
const CAM_HEIGHT = '30vh';

export function TanksDashboard() {
  // Re-render each minute so "updated 5m ago" and "for 3h" stay current.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const [popupCamera, setPopupCamera] = useState<typeof FROG.camera | typeof FISH.camera | null>(null);

  // Frogs
  const frogTemp = useOptEntity(FROG.temp);
  const frogHum = useOptEntity(FROG.humidity);
  const frogBattery = useOptEntity(FROG.battery);
  const sunPlug = useOptEntity(FROG.sun);
  const waterfallPlug = useOptEntity(FROG.waterfall);

  // Fish
  const tankPower = useOptEntity(FISH.power);
  const fishTemp = useOptEntity(FISH.temp);
  const warnMin = useOptEntity(FISH.warnMin);
  const warnMax = useOptEntity(FISH.warnMax);
  const pump = useOptEntity(FISH.pump);
  const filter1Life = useOptEntity(FISH.filter1Life);
  const filter1Hours = useOptEntity(FISH.filter1Hours);
  const filter2Life = useOptEntity(FISH.filter2Life);
  const filter2Hours = useOptEntity(FISH.filter2Hours);
  const fedToday = useOptEntity(FISH.fedToday);
  const tankLight = useOptEntity(FISH.light);

  // --- Frog status ---
  const frogT = num(frogTemp?.state);
  const battery = num(frogBattery?.state);
  const lastReading = frogTemp?.last_updated;
  const minsSince = lastReading ? (now - Date.parse(lastReading)) / 60000 : Infinity;
  const frogStale = frogT === null || minsSince > SENSOR_STALE_MIN;
  const lowBattery = battery !== null && battery <= LOW_BATTERY_PCT;

  // Comfort: judged only on a live reading.
  const frogH = num(frogHum?.state);
  const sunOn = plugOn(sunPlug);
  const sunChanged = sunPlug?.last_changed ? (now - Date.parse(sunPlug.last_changed)) / 60000 : Infinity;
  const frog = assessFrog(frogStale ? null : frogT, frogStale ? null : frogH, sunOn, sunChanged);
  const frogProblems: string[] = [];
  if (frog.temp === 'danger') frogProblems.push(`${frogT}°C is dangerous`);
  else if (frog.temp === 'warn') frogProblems.push(frogT! < frog.band[0] ? 'Too cool' : 'Too warm');
  if (frog.humidity === 'danger') frogProblems.push('Drying out: mist the tank');
  else if (frog.humidity === 'warn') frogProblems.push(frogH! < FROG_RANGE.humidity[0] ? 'Humidity low' : 'Humidity high');
  const worst: Level | null = [frog.temp, frog.humidity].includes('danger') ? 'danger' : frogProblems.length ? 'warn' : null;
  const levelColor = (l: Level | null) => (l === 'danger' ? danger : l === 'warn' ? warning : ink.primary);
  const phaseLabel = frog.phase === 'changing' ? 'day→night' : frog.phase;

  const frogTone: Tone = frogStale
    ? { text: `Sensor offline · last reading ${timeAgo(lastReading, now)}`, color: danger }
    : worst
      ? { text: frogProblems.join(' · '), color: worst === 'danger' ? danger : warning }
      : lowBattery
        ? { text: `Sensor battery low (${battery}%)`, color: warning }
        : { text: `Comfortable · updated ${timeAgo(lastReading, now)}`, color: success };

  const plugDetail = (e: typeof sunPlug) => {
    const on = plugOn(e);
    if (on === null || !e) return 'No data';
    return `since ${sinceLabel(e.last_changed, now)}`;
  };

  // --- Fish status ---
  const waterT = num(fishTemp?.state);
  const tMin = num(warnMin?.state);
  const tMax = num(warnMax?.state);
  const tempOut = waterT !== null && ((tMin !== null && waterT < tMin) || (tMax !== null && waterT > tMax));
  const pumpState = pump?.state;
  const pumpOk = pumpState === PUMP_OK_STATE;
  const pumpKnown = !isUnavailable(pumpState);
  const powerOff = tankPower?.state === 'off';
  const f1 = num(filter1Life?.state);
  const f2 = num(filter2Life?.state);
  const filterLow = [f1, f2].some(f => f !== null && f <= FILTER_LOW_PCT);
  const fed = num(fedToday?.state);
  const lightOn = tankLight && (tankLight.state === 'on' || tankLight.state === 'off') ? tankLight.state === 'on' : null;
  // The tank reports its light program as the light's effect ("Water Grass", "Color_2", ...).
  const lightEffect = tankLight?.attributes?.effect;
  const lightMode = lightOn && typeof lightEffect === 'string' && lightEffect ? lightEffect.replace(/_/g, ' ') : undefined;
  const lightBrightness = num(tankLight?.attributes?.brightness as number | undefined);
  const lightPct = lightOn && lightBrightness !== null ? Math.max(1, Math.round((lightBrightness / 255) * 100)) : null;

  const fishProblems: string[] = [];
  if (powerOff) fishProblems.push('Tank switched off');
  if (tempOut) fishProblems.push(`Water ${waterT}°C out of range`);
  if (pumpKnown && !pumpOk) fishProblems.push(`Pump ${String(pumpState).toLowerCase()}`);
  if (filterLow) fishProblems.push('Filter needs changing');
  const fishTone: Tone =
    fishProblems.length > 0
      ? { text: fishProblems.join(' · '), color: powerOff || tempOut || (pumpKnown && !pumpOk) ? danger : warning }
      : waterT === null
        ? { text: 'No data from the tank', color: muted }
        : { text: 'Water in range · pump running', color: success };

  const rangeLabel = tMin !== null && tMax !== null ? `alert outside ${tMin}–${tMax}°C` : undefined;

  return (
    <div
      style={{
        height: '100vh',
        width: '100%',
        boxSizing: 'border-box',
        padding: '12px',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '10px',
        overflow: 'hidden',
      }}
    >
      {/* FROG TANK */}
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <GlassCard
          title='Frog tank'
          grow
          statusColor={frogStale || worst === 'danger' ? alpha(danger, 0.4) : worst || lowBattery ? alpha(warning, 0.4) : undefined}
        >
          <CameraThumb entity={FROG.camera} height={CAM_HEIGHT} onOpen={() => setPopupCamera(FROG.camera)} />
          <SummaryLine tone={frogTone} />
          <div style={{ display: 'flex', gap: '12px' }}>
            <Readout
              label='Temperature'
              value={formatNumber(frogTemp?.state, 1)}
              unit='°C'
              sub={`ideal ${frog.band[0]}–${frog.band[1]}°C · ${phaseLabel}`}
              color={frogStale ? muted : levelColor(frog.temp)}
            />
            <Readout
              label='Humidity'
              value={formatNumber(frogHum?.state, 0)}
              unit='%'
              sub={`ideal ${FROG_RANGE.humidity[0]}–${FROG_RANGE.humidity[1]}%`}
              color={frogStale ? muted : levelColor(frog.humidity)}
            />
          </div>
          <Trend label='Temperature' entityId={FROG.temp} color={warning} />
          <Trend label='Humidity' entityId={FROG.humidity} color={cool} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <StateTile icon='mdi:white-balance-sunny' label='Sun' on={plugOn(sunPlug)} detail={plugDetail(sunPlug)} onColor={sun} />
            <StateTile
              icon='mdi:waterfall'
              label='Waterfall'
              on={plugOn(waterfallPlug)}
              detail={plugDetail(waterfallPlug)}
              onColor={accent}
            />
          </div>
          {battery !== null && (
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: lowBattery ? warning : ink.muted }}>Inkbird battery {battery}%</div>
          )}
        </GlassCard>
      </div>

      {/* FISH TANK */}
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <GlassCard title='Fish tank' grow statusColor={fishProblems.length > 0 ? alpha(fishTone.color, 0.4) : undefined}>
          <CameraThumb entity={FISH.camera} height={CAM_HEIGHT} onOpen={() => setPopupCamera(FISH.camera)} />
          <SummaryLine tone={fishTone} />
          <div style={{ display: 'flex', gap: '12px' }}>
            <Readout
              label='Water'
              value={formatNumber(fishTemp?.state, 0)}
              unit='°C'
              sub={rangeLabel}
              color={tempOut ? danger : ink.primary}
            />
            <Readout
              label='Pump'
              small
              value={!pumpKnown ? '--' : pumpOk ? 'Running' : String(pumpState)}
              color={!pumpKnown ? muted : pumpOk ? ink.primary : danger}
            />
          </div>
          {/* Whole-degree sensor: steps, on a scale that spans the alert range. */}
          <Trend
            label='Water temperature'
            entityId={FISH.temp}
            color={cool}
            stepped
            domain={tMin !== null && tMax !== null ? [tMin - 1, tMax + 1] : undefined}
          />
          <FilterBar label='Filter 1' life={f1} hoursLeft={num(filter1Hours?.state)} />
          <FilterBar label='Filter 2' life={f2} hoursLeft={num(filter2Hours?.state)} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <StateTile
              icon='mdi:lightbulb-outline'
              label='Light'
              on={lightOn}
              value={lightMode}
              detail={
                tankLight ? `${lightPct !== null ? `${lightPct}% · ` : ''}since ${sinceLabel(tankLight.last_changed, now)}` : 'No data'
              }
              onColor={sun}
            />
            <StateTile
              icon='mdi:fish'
              label='Fed today'
              on={fed === null ? null : fed > 0}
              value={fed === null ? undefined : String(fed)}
              detail={fed === null ? 'No data' : fed === 1 ? 'feeding' : 'feedings'}
              onColor={success}
            />
          </div>
        </GlassCard>
      </div>

      {popupCamera && <CameraModal entity={popupCamera} onClose={() => setPopupCamera(null)} />}
    </div>
  );
}
