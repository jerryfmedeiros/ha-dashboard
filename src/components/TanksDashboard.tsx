import { useEffect, useState } from 'react';
import { useEntity } from '@hakit/core';
import type { EntityName } from '@hakit/core';
import { Icon } from '@iconify/react';
import { GlassCard } from './MetricUi.tsx';
import { SparklineChart } from './SparklineChart.tsx';
import { accent, alpha, cool, danger, fill, ink, muted, shade, success, sun, warning } from '../styles/tokens';
import { formatNumber, isUnavailable, timeAgo } from '../utils/format';

/*
 * Read-only tracker for the frog terrarium and the fish tank. There are no
 * controls here on purpose: a stray tap on a wall tablet should not be able to
 * switch off the waterfall pump or the tank light.
 *
 * Entity IDs are typed against supported-types.d.ts: re-run `npm run sync` if
 * a device is renamed in HA and this stops compiling.
 */

// --- Entities -------------------------------------------------------------
const FROG = {
  temp: 'sensor.ibs_th_0672_temperature',
  humidity: 'sensor.ibs_th_0672_humidity',
  battery: 'sensor.ibs_th_0672_battery',
  sun: 'switch.mini_smart_plug_4_socket_1',
  waterfall: 'switch.mini_smart_plug_3_socket_1',
} as const;

const FT = 'hfjh_cn_2006092630_m100';
const FISH = {
  power: `switch.${FT}_on_p_2_1`,
  temp: `sensor.${FT}_temperature_p_2_4`,
  warnMin: `number.${FT}_temperature_warn_min_p_9_4`,
  warnMax: `number.${FT}_temperature_warn_max_p_9_5`,
  pump: `sensor.${FT}_water_pump_status_p_2_6`,
  // The tank reports two filters, both just named "Filter" in HA.
  filter1Life: `sensor.${FT}_filter_life_level_p_10_1`,
  filter1Hours: `sensor.${FT}_filter_left_time_p_10_2`,
  filter2Life: `sensor.${FT}_filter_life_level_p_11_1`,
  filter2Hours: `sensor.${FT}_filter_left_time_p_11_2`,
  fedToday: `sensor.${FT}_today_feeded_num_p_6_2`,
  light: `light.${FT}_s_15_light`,
} as const;

// --- Thresholds -------------------------------------------------------------
// No frog comfort range is set: nothing in HA defines one, and the right numbers
// depend on the species. Only sensor health is flagged until one is chosen.
/** BLE sensor counts as offline after this long without an update. */
const SENSOR_STALE_MIN = 60;
const LOW_BATTERY_PCT = 20;
const FILTER_LOW_PCT = 10;
/** 'Opened' is the only healthy pump state; the others are Closed, Low, Blocked, Fault and Not Inserted. */
const PUMP_OK_STATE = 'Opened';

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
        {value}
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
export function TanksDashboard() {
  // Re-render each minute so "updated 5m ago" and "for 3h" stay current.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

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

  const frogTone: Tone = frogStale
    ? { text: `Sensor offline · last reading ${timeAgo(lastReading, now)}`, color: danger }
    : lowBattery
      ? { text: `Sensor battery low (${battery}%)`, color: warning }
      : { text: `Sensor live · updated ${timeAgo(lastReading, now)}`, color: ink.muted };

  const plugState = (e: typeof sunPlug): boolean | null => (e && (e.state === 'on' || e.state === 'off') ? e.state === 'on' : null);
  const plugDetail = (e: typeof sunPlug) => {
    const on = plugState(e);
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
        <GlassCard title='Frog tank' grow statusColor={frogStale ? alpha(danger, 0.4) : lowBattery ? alpha(warning, 0.4) : undefined}>
          <SummaryLine tone={frogTone} />
          <div style={{ display: 'flex', gap: '12px' }}>
            <Readout label='Temperature' value={formatNumber(frogTemp?.state, 1)} unit='°C' color={frogStale ? muted : ink.primary} />
            <Readout label='Humidity' value={formatNumber(frogHum?.state, 0)} unit='%' color={frogStale ? muted : ink.primary} />
          </div>
          <Trend label='Temperature' entityId={FROG.temp} color={warning} />
          <Trend label='Humidity' entityId={FROG.humidity} color={cool} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <StateTile icon='mdi:white-balance-sunny' label='Sun' on={plugState(sunPlug)} detail={plugDetail(sunPlug)} onColor={sun} />
            <StateTile
              icon='mdi:waterfall'
              label='Waterfall'
              on={plugState(waterfallPlug)}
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
              detail={tankLight ? `since ${sinceLabel(tankLight.last_changed, now)}` : 'No data'}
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
    </div>
  );
}
