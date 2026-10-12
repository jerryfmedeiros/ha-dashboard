import React, { useState, useEffect, useRef } from 'react';
import { CameraCard } from '@hakit/components';
import { useEntity, useHass } from '@hakit/core';
import type { HassEntityWithService } from '@hakit/core';
import { Icon } from '@iconify/react';
import * as styles from '../styles/CatsDashboard.styles';
import { BigMetric, GlassCard } from './MetricUi';
import { formatNumber, formatScaled, isUnavailable } from '../utils/format';
import { accent, alpha, danger, fill, ink, shade, success, violet, warning } from '../styles/tokens';

// ==========================================
// TYPES & HELPERS
// ==========================================
type CameraEntity = 'camera.feeding_area_camera' | 'camera.litter_box_area_camera';

const ML_PER_FL_OZ = 29.5735;
const OZZY_COLOR = warning;
const DOLORES_COLOR = '#e91e63';
const LITTER_COLOR = '#8d6e63';

const num = (val: string | number | undefined | null): number | null => {
  if (isUnavailable(val)) return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
};

/** ISO timestamp → "12m ago" / "3h ago" / "2d ago". */
const timeAgo = (iso: string | undefined, now: number): string => {
  if (isUnavailable(iso)) return '--';
  const then = Date.parse(iso as string);
  if (isNaN(then)) return '--';
  const mins = Math.max(0, Math.round((now - then) / 60000));
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)}h ago`;
  return `${Math.floor(mins / (60 * 24))}d ago`;
};

/** ISO timestamp → local "7:30 PM", or null when unknown. */
const clockTime = (iso: string | undefined): string | null => {
  if (isUnavailable(iso)) return null;
  const t = new Date(iso as string);
  return isNaN(t.getTime()) ? null : t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

const sectionLabelStyle: React.CSSProperties = { fontSize: '0.55rem', opacity: 0.4, fontWeight: 800, letterSpacing: '0.5px' };

/** Thin horizontal gauge, with an optional tick (e.g. the low-water threshold). */
const Bar = ({ pct, color, markerPct }: { pct: number | null; color: string; markerPct?: number | null }) => (
  <div style={{ position: 'relative', height: '6px', borderRadius: '3px', background: fill.hairline, overflow: 'hidden' }}>
    <div
      style={{
        width: `${Math.min(100, Math.max(0, pct ?? 0))}%`,
        height: '100%',
        background: color,
        borderRadius: '3px',
        transition: 'width 0.4s ease',
      }}
    />
    {markerPct != null && (
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${Math.min(100, markerPct)}%`, width: '2px', background: ink.half }} />
    )}
  </div>
);

const Chip = ({ icon, label, color }: { icon: string; label: string; color: string }) => (
  <div
    style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '4px',
      background: alpha(color, 0.1),
      border: `1px solid ${alpha(color, 0.2)}`,
      padding: '4px 6px',
      borderRadius: '6px',
      minWidth: 0,
    }}
  >
    <Icon icon={icon} style={{ color, fontSize: '0.85rem', flexShrink: 0 }} />
    <span style={{ fontSize: '0.55rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {label}
    </span>
  </div>
);

const Segmented = ({
  options,
  active,
  onSelect,
}: {
  options: { key: string; label: string }[];
  active: string | null;
  onSelect: (key: string) => void;
}) => (
  <div style={{ display: 'flex', gap: '2px', background: shade.inset, borderRadius: '8px', padding: '2px' }}>
    {options.map(o => {
      const isActive = o.key === active;
      return (
        <div
          key={o.key}
          onClick={() => !isActive && onSelect(o.key)}
          role='button'
          style={{
            flex: 1,
            textAlign: 'center',
            padding: '5px 2px',
            borderRadius: '6px',
            fontSize: '0.55rem',
            fontWeight: 900,
            cursor: isActive ? 'default' : 'pointer',
            background: isActive ? alpha(accent, 0.2) : 'transparent',
            color: isActive ? accent : ink.faint,
            transition: 'all 0.2s ease',
          }}
        >
          {o.label}
        </div>
      );
    })}
  </div>
);

/**
 * Maintenance countdown (filter / cleaning / desiccant) with a two-tap reset —
 * the first tap arms it for a few seconds so a stray touch on the wall tablet
 * can't silently zero a counter.
 */
const MaintenanceRow = ({
  icon,
  label,
  remaining,
  cycle,
  color,
  resetBtn,
}: {
  icon: string;
  label: string;
  remaining: string | undefined;
  cycle: string | number | undefined;
  color: string;
  resetBtn: HassEntityWithService<'button'> | undefined;
}) => {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const days = num(remaining);
  const total = num(cycle);
  const pct = days !== null && total ? (days / total) * 100 : null;
  const barColor = days === null ? ink.ghost : days <= 0 ? danger : days <= 2 ? warning : color;

  const handleReset = () => {
    if (!resetBtn) return;
    if (!armed) return setArmed(true);
    resetBtn.service.press();
    setArmed(false);
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <Icon icon={icon} style={{ color: barColor, fontSize: '0.9rem', flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.55rem', fontWeight: 800 }}>
          <span style={{ color: ink.faint }}>{label}</span>
          <span>{days === null ? '--' : `${days}d`}</span>
        </div>
        <Bar pct={pct} color={barColor} />
      </div>
      <div
        onClick={handleReset}
        role='button'
        title={`Reset ${label.toLowerCase()}`}
        style={{
          cursor: 'pointer',
          padding: '3px 5px',
          borderRadius: '6px',
          background: armed ? alpha(danger, 0.25) : fill.hairline,
          color: armed ? danger : ink.faint,
          fontSize: '0.5rem',
          fontWeight: 900,
          display: 'flex',
          alignItems: 'center',
          minWidth: '18px',
          justifyContent: 'center',
        }}
      >
        {armed ? 'RESET?' : <Icon icon='mdi:restore' style={{ fontSize: '0.8rem' }} />}
      </div>
    </div>
  );
};

/** Camera thumbnail with a BUSY pill driven by the area presence sensor. */
const CameraTile = ({ entity, busy, onOpen }: { entity: CameraEntity; busy: boolean; onOpen: () => void }) => (
  <div style={{ flex: 1, cursor: 'pointer', position: 'relative' }} onClick={onOpen}>
    {/* Click Catcher Overlay */}
    <div style={{ position: 'absolute', inset: 0, zIndex: 10 }} />
    <CameraCard entity={entity} hideName hideFooter view='motion' style={{ width: '100%', height: '100%', borderRadius: '12px' }} />
    {busy && (
      <div
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          zIndex: 11,
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          background: alpha(warning, 0.85),
          color: '#000',
          padding: '2px 8px',
          borderRadius: '10px',
          fontSize: '0.55rem',
          fontWeight: 900,
        }}
      >
        <Icon icon='mdi:cat' style={{ fontSize: '0.8rem' }} />
        BUSY
      </div>
    )}
  </div>
);

type WeighIn = { kg: number; at: number };

/** Latest litter-box weigh-in across both boxes (each sensor carries an end_time). */
const latestWeighIn = (...sensors: (HassEntityWithService<'sensor'> | undefined)[]): WeighIn | null =>
  sensors.reduce<WeighIn | null>((best, s) => {
    const kg = num(s?.state);
    const at = Date.parse(String(s?.attributes?.end_time ?? ''));
    if (!kg || isNaN(at)) return best;
    return !best || at > best.at ? { kg, at } : best;
  }, null);

const CatRow = ({
  name,
  color,
  avatar,
  age,
  breed,
  weighIn,
  profileWeight,
  litter,
  food,
  water,
}: {
  name: string;
  color: string;
  avatar: string | null;
  age: string | undefined;
  breed: string | undefined;
  weighIn: WeighIn | null;
  profileWeight: string | undefined;
  litter: string | undefined;
  food: string | undefined;
  water: string | undefined;
}) => {
  // Prefer the litter-box scale reading; fall back to the weight set in the PetLibro profile.
  const weight = weighIn ? weighIn.kg.toFixed(1) : formatNumber(profileWeight, 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            border: `2px solid ${color}`,
            overflow: 'hidden',
            flexShrink: 0,
            background: fill.hairline,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {avatar ? (
            <img src={avatar} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Icon icon='mdi:cat' style={{ color, fontSize: '1rem' }} />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.65rem', fontWeight: 900, color }}>{name.toUpperCase()}</div>
          <div
            style={{
              fontSize: '0.5rem',
              color: ink.faint,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {[!isUnavailable(age) && `${age}y`, !isUnavailable(breed) && breed].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 900, lineHeight: 1 }}>
            {weight}
            <span style={{ fontSize: '0.5rem', opacity: 0.5 }}>kg</span>
          </div>
          <div style={{ fontSize: '0.45rem', color: ink.faint, fontWeight: 700 }}>{weighIn ? 'SCALE' : 'PROFILE'}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '3px' }}>
        <BigMetric icon='mdi:toilet' label='Litter' value={litter || '0'} color={LITTER_COLOR} />
        <BigMetric icon='mdi:bowl' label='Food' value={food || '0'} color={success} />
        <BigMetric icon='mdi:water' label='Water' value={water || '0'} color={accent} />
      </div>
    </div>
  );
};

const LitterBoxRow = ({
  label,
  state,
  bin,
  cycles,
}: {
  label: string;
  state: string | undefined;
  bin: string | undefined;
  cycles: string | undefined;
}) => {
  const binBad = bin === 'full' || bin === 'missing';
  const levelBad = state === 'insufficient';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
      <div style={sectionLabelStyle}>{label}</div>
      <div style={{ display: 'flex', gap: '3px' }}>
        <LitterTile icon='mdi:star-four-points' label='Litter' value={state || '--'} color={levelBad ? danger : accent} />
        <LitterTile icon='mdi:delete' label='Bin' value={bin || '--'} color={binBad ? danger : ink.primary} />
        <LitterTile icon='mdi:cached' label='Cycles' value={cycles || '0'} color={warning} />
      </div>
    </div>
  );
};

/** Smaller sibling of BigMetric — litter states are words ("sufficient"), which overflow BigMetric's 1.1rem value. */
const LitterTile = ({ icon, label, value, color }: { icon: string; label: string; value: string; color: string }) => (
  <div
    style={{
      flex: 1,
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '2px',
      padding: '6px 4px',
      backgroundColor: shade.inset,
      borderRadius: '10px',
      border: `1px solid ${fill.faint}`,
    }}
  >
    <Icon icon={icon} style={{ fontSize: '1rem', color }} />
    <span
      style={{
        maxWidth: '100%',
        fontSize: '0.7rem',
        fontWeight: 900,
        lineHeight: 1.1,
        textTransform: 'capitalize',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {value}
    </span>
    <span style={{ fontSize: '0.5rem', fontWeight: 800, color: ink.faint, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
      {label}
    </span>
  </div>
);

const actionButtonStyle = (color: string): React.CSSProperties => ({
  flex: 1,
  background: alpha(color, 0.12),
  border: `1px solid ${alpha(color, 0.2)}`,
  color,
  padding: '7px 4px',
  borderRadius: '8px',
  fontSize: '0.6rem',
  fontWeight: 900,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '4px',
});

export function CatsDashboard() {
  const { hassUrl } = useHass();

  // --- FEEDER: PETLIBRO Granary 2 Vision Duo (PLAF205) ---
  const leftBowl = useEntity('sensor.plaf205_food_in_left_bowl');
  const rightBowl = useEntity('sensor.plaf205_food_in_right_bowl');
  const leftBowlProblem = useEntity('binary_sensor.plaf205_left_food_status');
  const rightBowlProblem = useEntity('binary_sensor.plaf205_right_food_status');
  const hopperProblem = useEntity('binary_sensor.plaf205_food_status');
  const dispenserProblem = useEntity('binary_sensor.plaf205_food_dispenser');
  const todayFedWeight = useEntity('sensor.plaf205_today_s_feeding_quantity_weight');
  const todayFeeds = useEntity('sensor.plaf205_today_s_feeding_times');
  const lastFeedTime = useEntity('sensor.plaf205_last_feed_time');
  const nextFeedTime = useEntity('sensor.plaf205_next_feed_time');
  const nextFeedWeight = useEntity('sensor.plaf205_next_feed_quantity_weight');
  const feedingMode = useEntity('sensor.plaf205_feeding_mode');
  const freeFeedMax = useEntity('sensor.plaf205_free_feeding_daily_max_count');
  const desiccantDays = useEntity('sensor.plaf205_desiccant_remaining_days');
  const desiccantCycle = useEntity('number.plaf205_desiccant_frequency');
  const desiccantReset = useEntity('button.plaf205_desiccant_reset');
  const feedQuantity = useEntity('select.plaf205_manual_feed_quantity');
  const manualFeed = useEntity('button.plaf205_manual_feed');
  const smartFeedBtn = useEntity('button.plaf205_enable_free_feeding_smart_feed');
  const scheduleBtn = useEntity('button.plaf205_enable_feeding_plan_mode');
  const feederMotion = useEntity('binary_sensor.plaf205_motion_detected');

  // --- FOUNTAIN: PETLIBRO Dockstream 2 (PLWF106) ---
  const waterMl = useEntity('sensor.dockstream_2_smart_fountain_remaining_water');
  const waterPct = useEntity('sensor.dockstream_2_smart_fountain_remaining_water_2');
  const waterLowThreshold = useEntity('number.dockstream_2_smart_fountain_water_low_threshold');
  const waterFlowing = useEntity('binary_sensor.dockstream_2_smart_fountain_water_dispensing_state');
  const waterMode = useEntity('select.dockstream_2_smart_fountain_water_dispensing_mode');
  const drankToday = useEntity('sensor.dockstream_2_smart_fountain_today_s_water_consumption');
  const drankYesterday = useEntity('sensor.dockstream_2_smart_fountain_yesterday_s_water_consumption');
  const drinksToday = useEntity('sensor.dockstream_2_smart_fountain_today_s_total_drinking_times');
  const drinksYesterday = useEntity('sensor.dockstream_2_smart_fountain_yesterday_s_total_drinking_times');
  const avgDrinkTime = useEntity('sensor.dockstream_2_smart_fountain_today_s_average_drinking_time');
  const filterDays = useEntity('sensor.dockstream_2_smart_fountain_remaining_filter_day');
  const filterCycle = useEntity('number.dockstream_2_smart_fountain_filter_cycle');
  const filterReset = useEntity('button.dockstream_2_smart_fountain_filter_reset');
  const cleaningDays = useEntity('sensor.dockstream_2_smart_fountain_remaining_cleaning_days');
  const cleaningCycle = useEntity('number.dockstream_2_smart_fountain_cleaning_cycle');
  const cleaningReset = useEntity('button.dockstream_2_smart_fountain_cleaning_reset');

  // --- LITTER ---
  const litterState = useEntity('sensor.cat_litter_state');
  const litterBin = useEntity('sensor.litter_box_bin_state');
  const litterCycles = useEntity('counter.litter_box_waste_cycles');

  const litterState2 = useEntity('sensor.jq01009g24410010959_cat_litter_state');
  const litterBin2 = useEntity('sensor.jq01009g24410010959_bin_state');
  const litterCycles2 = useEntity('counter.litter_box_2_waste_cycles');

  const cleanBtn = useEntity('button.litter_clean');
  const cleanBtn2 = useEntity('button.jq01009g24410010959_clean');
  const levelBtn = useEntity('button.litter_level');
  const levelBtn2 = useEntity('button.jq01009g24410010959_level');

  const occupancyLitter = useEntity('binary_sensor.litter_box_occupancy_sensor');
  const occupancyFeeding = useEntity('binary_sensor.feeding_area_presence_sensor_occupancy');

  // --- CATS ---
  const ozzyAvatar = useEntity('image.ozzy_avatar_2');
  const ozzyAge = useEntity('sensor.ozzy_age_2');
  const ozzyBreed = useEntity('sensor.ozzy_breed_2');
  const ozzyProfileWeight = useEntity('number.ozzy_current_weight_2');
  const ozzyScale1 = useEntity('sensor.jq01009g24410010174_cat_ozzy');
  const ozzyScale2 = useEntity('sensor.jq01009g24410010959_cat_ozzy');
  const ozzyLitter = useEntity('sensor.ozzy_visits_today');
  const ozzyFood = useEntity('sensor.ozzy_food_visits_today');
  const ozzyWater = useEntity('sensor.ozzy_water_visits_today');

  const doloresAvatar = useEntity('image.dolores_avatar_2');
  const doloresAge = useEntity('sensor.dolores_age_2');
  const doloresBreed = useEntity('sensor.dolores_breed_2');
  const doloresProfileWeight = useEntity('number.dolores_current_weight_2');
  const doloresScale1 = useEntity('sensor.jq01009g24410010174_cat_dolores');
  const doloresScale2 = useEntity('sensor.jq01009g24410010959_cat_dolores');
  const doloresLitter = useEntity('sensor.dolores_visits_today');
  const doloresFood = useEntity('sensor.dolores_food_visits_today');
  const doloresWater = useEntity('sensor.dolores_water_visits_today');

  const [popupCamera, setPopupCamera] = useState<CameraEntity | null>(null);

  // Ticks once a minute so "last fed 12m ago" stays current between state pushes.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const prevOccupancyFeeding = useRef(false);
  const prevOccupancyLitter = useRef(false);

  // Auto-expand cameras when motion is detected
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const isFeeding = occupancyFeeding?.state === 'on';
      const isLitter = occupancyLitter?.state === 'on';

      // RISING EDGES (Opening)
      if (isFeeding && !prevOccupancyFeeding.current) {
        setPopupCamera('camera.feeding_area_camera');
      } else if (isLitter && !prevOccupancyLitter.current) {
        setPopupCamera('camera.litter_box_area_camera');
      }

      // FALLING EDGES (Closing)
      if (!isFeeding && prevOccupancyFeeding.current) {
        setPopupCamera(curr => (curr === 'camera.feeding_area_camera' ? null : curr));
      }
      if (!isLitter && prevOccupancyLitter.current) {
        setPopupCamera(curr => (curr === 'camera.litter_box_area_camera' ? null : curr));
      }

      prevOccupancyFeeding.current = isFeeding;
      prevOccupancyLitter.current = isLitter;
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [occupancyFeeding?.state, occupancyLitter?.state]);

  // --- DERIVED: FEEDER ---
  // PETLIBRO status binary_sensors are problem-class: 'on' means low/empty/jammed.
  const bowlColor = (problem: string | undefined) => (problem === 'on' ? danger : success);
  const hopperLow = hopperProblem?.state === 'on';
  const dispenserJam = dispenserProblem?.state === 'on';
  const isSmartFeed = feedingMode?.state === 'FREE';
  const nextFeedAt = clockTime(nextFeedTime?.state);

  const qtyOptions: string[] = (feedQuantity?.attributes?.options as string[] | undefined) ?? [];
  const qtyIndex = feedQuantity ? qtyOptions.indexOf(feedQuantity.state) : -1;
  const stepQuantity = (delta: number) => {
    const next = qtyOptions[qtyIndex + delta];
    if (next) feedQuantity?.service.selectOption({ serviceData: { option: next } });
  };

  // --- DERIVED: FOUNTAIN ---
  const ml = num(waterMl?.state);
  const pct = num(waterPct?.state);
  const thresholdMl = (num(waterLowThreshold?.state) ?? 0) * ML_PER_FL_OZ;
  // Derive tank capacity from the mL/% pair so the threshold tick lands in the right spot.
  const capacityMl = ml !== null && pct ? ml / (pct / 100) : null;
  const thresholdPct = capacityMl && thresholdMl ? (thresholdMl / capacityMl) * 100 : null;
  const waterLow = ml !== null && thresholdMl > 0 && ml <= thresholdMl;
  const waterColor = waterLow ? danger : accent;

  const todayMl = num(drankToday?.state);
  const yesterdayMl = num(drankYesterday?.state);
  const waterModeShort: Record<string, string> = {
    'Flowing Water (Constant)': 'FLOW',
    'Intermittent Water (Scheduled)': 'INTERVAL',
    Off: 'OFF',
  };
  const waterModeOptions = ((waterMode?.attributes?.options as string[] | undefined) ?? Object.keys(waterModeShort)).map(o => ({
    key: o,
    label: waterModeShort[o] ?? o.toUpperCase(),
  }));

  const avatarUrl = (img: { attributes?: { entity_picture?: string } } | undefined) =>
    img?.attributes?.entity_picture ? `${hassUrl}${img.attributes.entity_picture}` : null;

  return (
    <div style={{ ...styles.containerStyle, height: '100vh', overflow: 'hidden', padding: '8px 12px' }}>
      <div style={{ ...styles.headerContainerStyle, marginBottom: '6px' }}>
        <div style={styles.headerSubtitleStyle}>Feline Operations</div>
        <div style={styles.headerTitleStyle}>Cats Dashboard</div>
      </div>

      {/* CLICKABLE CAMERA ROW */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', height: '120px', flexShrink: 0 }}>
        <CameraTile
          entity='camera.feeding_area_camera'
          busy={occupancyFeeding?.state === 'on' || feederMotion?.state === 'on'}
          onOpen={() => setPopupCamera('camera.feeding_area_camera')}
        />
        <CameraTile
          entity='camera.litter_box_area_camera'
          busy={occupancyLitter?.state === 'on'}
          onOpen={() => setPopupCamera('camera.litter_box_area_camera')}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '8px', alignItems: 'start' }}>
        {/* COL 1: FEEDER */}
        <GlassCard title='Feeder' statusColor={hopperLow || dispenserJam ? alpha(danger, 0.4) : undefined}>
          <div style={{ display: 'flex', gap: '3px' }}>
            <BigMetric
              icon='mdi:bowl'
              label='Left'
              value={formatNumber(leftBowl?.state, 0)}
              unit='g'
              color={bowlColor(leftBowlProblem?.state)}
            />
            <BigMetric
              icon='mdi:bowl'
              label='Right'
              value={formatNumber(rightBowl?.state, 0)}
              unit='g'
              color={bowlColor(rightBowlProblem?.state)}
            />
            <BigMetric icon='mdi:food-drumstick' label='Today' value={formatNumber(todayFedWeight?.state, 0)} unit='g' color={warning} />
          </div>

          <div style={{ display: 'flex', gap: '4px' }}>
            <Chip
              icon={hopperLow ? 'mdi:tray-alert' : 'mdi:tray-full'}
              label={hopperLow ? 'HOPPER LOW' : 'HOPPER OK'}
              color={hopperLow ? danger : success}
            />
            <Chip
              icon={dispenserJam ? 'mdi:alert-octagon' : 'mdi:cog-outline'}
              label={dispenserJam ? 'JAMMED' : 'DISPENSER'}
              color={dispenserJam ? danger : success}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.55rem', fontWeight: 800, color: ink.faint }}>
            <span>
              Last <span style={{ color: ink.primary }}>{timeAgo(lastFeedTime?.state, now)}</span>
            </span>
            <span>{isUnavailable(todayFeeds?.state) ? '--' : todayFeeds?.state} feeds</span>
            <span>
              {nextFeedAt ? (
                <>
                  Next <span style={{ color: ink.primary }}>{nextFeedAt}</span>
                  {num(nextFeedWeight?.state) ? ` · ${nextFeedWeight?.state}g` : ''}
                </>
              ) : isSmartFeed ? (
                `max ${formatNumber(freeFeedMax?.state, 0)}/day`
              ) : (
                'No plan'
              )}
            </span>
          </div>

          <Segmented
            options={[
              { key: 'smart', label: 'SMART FEED' },
              { key: 'plan', label: 'SCHEDULE' },
            ]}
            active={feedingMode ? (isSmartFeed ? 'smart' : 'plan') : null}
            onSelect={k => (k === 'smart' ? smartFeedBtn : scheduleBtn)?.service.press()}
          />

          {/* Manual feed: step through the feeder's cup fractions, then dispense */}
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '4px', background: fill.hairline, padding: '4px', borderRadius: '10px' }}
          >
            <div
              role='button'
              onClick={() => stepQuantity(-1)}
              style={{ cursor: 'pointer', padding: '4px', opacity: qtyIndex > 0 ? 1 : 0.25, display: 'flex' }}
            >
              <Icon icon='mdi:minus' style={{ fontSize: '0.9rem' }} />
            </div>
            <span style={{ flex: 1, textAlign: 'center', fontSize: '0.75rem', fontWeight: 900 }}>
              {feedQuantity?.state ?? '--'}
              <span style={{ fontSize: '0.5rem', opacity: 0.5 }}> cup</span>
            </span>
            <div
              role='button'
              onClick={() => stepQuantity(1)}
              style={{ cursor: 'pointer', padding: '4px', opacity: qtyIndex < qtyOptions.length - 1 ? 1 : 0.25, display: 'flex' }}
            >
              <Icon icon='mdi:plus' style={{ fontSize: '0.9rem' }} />
            </div>
            <button
              onClick={() => manualFeed?.service.press()}
              style={{ ...actionButtonStyle(success), flex: 'none', padding: '6px 10px' }}
            >
              <Icon icon='mdi:bowl-mix' style={{ fontSize: '0.9rem' }} />
              FEED
            </button>
          </div>

          <MaintenanceRow
            icon='mdi:water-off'
            label='Desiccant'
            remaining={desiccantDays?.state}
            cycle={desiccantCycle?.state}
            color={violet}
            resetBtn={desiccantReset}
          />
        </GlassCard>

        {/* COL 2: FOUNTAIN */}
        <GlassCard title='Fountain' statusColor={waterLow ? alpha(danger, 0.4) : undefined}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                <Icon
                  icon={waterLow ? 'mdi:water-alert' : 'mdi:water'}
                  style={{ color: waterColor, fontSize: '1.1rem', alignSelf: 'center' }}
                />
                <span style={{ fontSize: '1.3rem', fontWeight: 900, lineHeight: 1 }}>{pct ?? '--'}</span>
                <span style={{ fontSize: '0.6rem', opacity: 0.5, fontWeight: 700 }}>%</span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 900 }}>{formatScaled(ml, 1000, 2)} L</div>
                <div style={{ fontSize: '0.5rem', fontWeight: 800, color: waterFlowing?.state === 'on' ? accent : ink.faint }}>
                  {waterLow ? 'REFILL' : waterFlowing?.state === 'on' ? 'FLOWING' : 'IDLE'}
                </div>
              </div>
            </div>
            <Bar pct={pct} color={waterColor} markerPct={thresholdPct} />
          </div>

          <div style={{ display: 'flex', gap: '3px' }}>
            <BigMetric icon='mdi:cup-water' label='Drank' value={todayMl ?? '--'} unit='ml' color={accent} />
            <BigMetric
              icon='mdi:counter'
              label='Drinks'
              value={isUnavailable(drinksToday?.state) ? '--' : drinksToday?.state}
              color={success}
            />
            <BigMetric icon='mdi:timer-sand' label='Avg' value={formatNumber(avgDrinkTime?.state, 0)} unit='s' color={warning} />
          </div>

          <div style={{ fontSize: '0.55rem', fontWeight: 800, color: ink.faint, display: 'flex', justifyContent: 'space-between' }}>
            <span>Yesterday</span>
            <span>
              <span style={{ color: ink.primary }}>{yesterdayMl ?? '--'} ml</span> ·{' '}
              {isUnavailable(drinksYesterday?.state) ? '--' : drinksYesterday?.state} drinks
              {todayMl !== null && yesterdayMl ? (
                <span style={{ color: todayMl >= yesterdayMl ? success : warning }}>
                  {' '}
                  ({todayMl >= yesterdayMl ? '+' : ''}
                  {Math.round(((todayMl - yesterdayMl) / yesterdayMl) * 100)}%)
                </span>
              ) : null}
            </span>
          </div>

          <Segmented
            options={waterModeOptions}
            active={waterMode?.state ?? null}
            onSelect={o => waterMode?.service.selectOption({ serviceData: { option: o } })}
          />

          <MaintenanceRow
            icon='mdi:air-filter'
            label='Filter'
            remaining={filterDays?.state}
            cycle={filterCycle?.state}
            color={violet}
            resetBtn={filterReset}
          />
          <MaintenanceRow
            icon='mdi:spray-bottle'
            label='Cleaning'
            remaining={cleaningDays?.state}
            cycle={cleaningCycle?.state}
            color={accent}
            resetBtn={cleaningReset}
          />
        </GlassCard>

        {/* COL 3: LITTER STATION */}
        <GlassCard title='Litter Station'>
          <LitterBoxRow label='BOX 01 - MAIN' state={litterState?.state} bin={litterBin?.state} cycles={litterCycles?.state} />
          <LitterBoxRow label='BOX 02 - JQ01' state={litterState2?.state} bin={litterBin2?.state} cycles={litterCycles2?.state} />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              onClick={() => {
                cleanBtn.service.press();
                cleanBtn2.service.press();
              }}
              style={actionButtonStyle(accent)}
            >
              CLEAN ALL
            </button>
            <button
              onClick={() => {
                levelBtn.service.press();
                levelBtn2.service.press();
              }}
              style={actionButtonStyle(warning)}
            >
              LEVEL ALL
            </button>
          </div>
        </GlassCard>

        {/* COL 4: CATS */}
        <GlassCard title='Cats (Today)'>
          <CatRow
            name='Ozzy'
            color={OZZY_COLOR}
            avatar={avatarUrl(ozzyAvatar)}
            age={ozzyAge?.state}
            breed={ozzyBreed?.state}
            weighIn={latestWeighIn(ozzyScale1, ozzyScale2)}
            profileWeight={ozzyProfileWeight?.state}
            litter={ozzyLitter?.state}
            food={ozzyFood?.state}
            water={ozzyWater?.state}
          />
          <div style={styles.dividerStyle} />
          <CatRow
            name='Dolores'
            color={DOLORES_COLOR}
            avatar={avatarUrl(doloresAvatar)}
            age={doloresAge?.state}
            breed={doloresBreed?.state}
            weighIn={latestWeighIn(doloresScale1, doloresScale2)}
            profileWeight={doloresProfileWeight?.state}
            litter={doloresLitter?.state}
            food={doloresFood?.state}
            water={doloresWater?.state}
          />
        </GlassCard>
      </div>

      {/* FULLSCREEN CAMERA MODAL */}
      {popupCamera && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setPopupCamera(null)}
        >
          <div style={{ width: '90%', aspectRatio: '16/9', position: 'relative' }} onClick={e => e.stopPropagation()}>
            <button
              style={{
                position: 'absolute',
                top: '-40px',
                right: '0',
                background: 'none',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
              }}
              onClick={() => setPopupCamera(null)}
            >
              <Icon icon='mdi:close' style={{ fontSize: '2rem' }} />
            </button>
            <CameraCard
              entity={popupCamera}
              view='live'
              hideName
              hideFooter
              style={{ width: '100%', height: '100%', borderRadius: '16px' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
