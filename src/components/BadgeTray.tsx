import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEntity, useEntities, useService } from '@hakit/core';
import { Icon } from '@iconify/react';
import * as styles from '../styles/MainDashboard.styles';
import { isUnavailable } from '../utils/format';
import { accent, danger, fill, ink, slate, success, warning } from '../styles/tokens';
import { FILTER_LOW_PCT, FISH, FROG, LOW_BATTERY_PCT, PUMP_OK_STATE, SENSOR_STALE_MIN, assessFrog } from '../config/tanks';
import { WATCHED_BATTERIES, WATCHED_ONLINE } from '../config/watchlist';

/*
 * The Overview's alert strip. Every badge is an Alert descriptor; the strip,
 * the "+N" overflow list, the grouped "to do" list and the screen-wake logic
 * all derive from that one array.
 *
 * Order on screen is by tier. Whatever does not fit collapses into "+N", so
 * the least important badges are the ones hidden. Maintenance items (batteries,
 * filters, offline devices) never get a badge each: they share one "N TO DO".
 */

/** Lower = more important = further left. */
const TIER = { critical: 0, action: 1, routine: 2, activity: 3, maintenance: 4 } as const;
type Tier = (typeof TIER)[keyof typeof TIER];

interface Alert {
  key: string;
  tier: Tier;
  icon: string;
  text: string;
  color: string;
  pulse?: boolean;
  /** CSS animation class on the icon (appliance running). */
  anim?: string;
  /** Tapping the badge (or the row's button in a list) runs this. */
  action?: { label: string; run: () => void };
  /** A newly appearing key wakes the tablet screens. */
  wake?: boolean;
}

const num = (v: string | undefined | null): number | null => {
  if (isUnavailable(v)) return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
};

const GAP_PX = 6;
const BADGE_IN = 'badge-in 320ms var(--ease-out) both';

/**
 * Wake keys last seen by the tray. Module-level, not a ref: the Overview
 * unmounts on every view change (and the tablets return to it when idle), so
 * a ref would reset and re-wake both screens for a badge that was already
 * showing. Kept here, only badges that are new since the tray last looked
 * wake the screens, including ones that appeared while another view was open.
 */
let lastWakeKeys: string[] | null = null;

export function BadgeTray({ onNewBadge }: { onNewBadge?: () => void }) {
  // ==========================================
  // 🛰️ CORE ENTITY HOOKS
  // ==========================================
  const doorbellPerson = useEntity('binary_sensor.reolink_video_doorbell_wifi_person');
  const drivewayVehicle = useEntity('binary_sensor.reolink_video_doorbell_wifi_vehicle');
  const garageDoor = useEntity('cover.garage_door');
  const leakSensor = useEntity('binary_sensor.all_leak_sensors');
  const smokeSensor = useEntity('binary_sensor.all_smoke_sensors');

  // --- DOORS & LOCKS ---
  const frontLock = useEntity('lock.front_door');
  const backLock = useEntity('lock.back_door');
  const frontDoor = useEntity('binary_sensor.main_entrance_door_sensor_contact_door');
  const backDoor = useEntity('binary_sensor.backyard_door_sensor_contact_door');
  const manDoor = useEntity('binary_sensor.garage_man_door_sensor_contact_door');
  const sorentoLock = useEntity('lock.sorento_uma_ex_v6_premium_door_lock');

  // --- LITTER BOX 1 ---
  const litterBinStatus = useEntity('sensor.litter_box_bin_state');
  const litterLevel = useEntity('sensor.cat_litter_state');
  const isBinFullBinary = useEntity('binary_sensor.litter_box_garbage_can_full');
  const wasteCounter = useEntity('counter.litter_box_waste_cycles');
  const wasteCounter2 = useEntity('counter.litter_box_2_waste_cycles');

  // --- LITTER BOX 2 ---
  const litterBinStatus2 = useEntity('sensor.jq01009g24410010959_bin_state');
  const litterLevel2 = useEntity('sensor.jq01009g24410010959_cat_litter_state');
  const isBinFullBinary2 = useEntity('binary_sensor.jq01009g24410010959_garbage_can_full');

  // --- PETS (PETLIBRO feeder + fountain) ---
  // Feeder status binary_sensors are problem-class: 'on' = hopper low / dispenser jammed.
  const feederEmpty = useEntity('binary_sensor.plaf205_food_status');
  const feederJammed = useEntity('binary_sensor.plaf205_food_dispenser');
  const fountainWater = useEntity('sensor.dockstream_2_smart_fountain_remaining_water');
  const fountainThreshold = useEntity('number.dockstream_2_smart_fountain_water_low_threshold');
  const fountainFilter = useEntity('sensor.dockstream_2_smart_fountain_remaining_filter_day');
  const fountainCleaning = useEntity('sensor.dockstream_2_smart_fountain_remaining_cleaning_days');

  // --- TANKS (null, not a throw, if HA drops the device) ---
  const opt = { returnNullIfNotFound: true } as const;
  const fishPower = useEntity(FISH.power, opt);
  const fishTemp = useEntity(FISH.temp, opt);
  const fishMin = useEntity(FISH.warnMin, opt);
  const fishMax = useEntity(FISH.warnMax, opt);
  const fishPump = useEntity(FISH.pump, opt);
  const fishFilter1 = useEntity(FISH.filter1Life, opt);
  const fishFilter2 = useEntity(FISH.filter2Life, opt);
  const frogTemp = useEntity(FROG.temp, opt);
  const frogHum = useEntity(FROG.humidity, opt);
  const frogSun = useEntity(FROG.sun, opt);

  // --- WATCHED DEVICES (config/watchlist.ts) ---
  const batteries = useEntities(
    WATCHED_BATTERIES.map(([id]) => id),
    opt
  );
  const watched = useEntities(
    WATCHED_ONLINE.map(([id]) => id),
    opt
  );

  // --- AIR QUALITY ---
  const pm25Sensors = useEntities(['sensor.air_quality_meter_pm2_5', 'sensor.office_air_quality_meter_pm2_5']);
  const co2Sensors = useEntities(['sensor.office_air_quality_meter_carbon_dioxide', 'sensor.air_quality_meter_carbon_dioxide']);
  const vocSensors = useEntities([
    'sensor.air_quality_meter_volatile_organic_compounds',
    'sensor.office_air_quality_meter_volatile_organic_compounds',
  ]);

  // --- APPLIANCES & UTILITIES ---
  const vacuumStatus = useEntity('sensor.x50_ultra_task_status');
  const washerFinished = useEntity('input_boolean.washer_finished');
  const dryerFinished = useEntity('input_boolean.dryer_finished');
  const dishwasherFinished = useEntity('input_boolean.dishwasher_finished');
  const washerRunning = useEntity('binary_sensor.washer_running');
  const dryerRunning = useEntity('binary_sensor.dryer_running');
  const dishwasherStatus = useEntity('sensor.dishwasher_status');
  const binSensors = useEntities(['sensor.days_to_black_cart_2', 'sensor.days_to_blue_cart_2', 'sensor.days_to_green_cart_2']);
  const deliveryStatus = useEntity('input_boolean.delivery');

  const switchService = useService('switch');

  // The frog sensor going quiet is only visible against the clock.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  // ==========================================
  // 🧮 DERIVED CONDITIONS
  // ==========================================
  const getMaxValue = (entities: ReturnType<typeof useEntities>) => Math.max(...Object.values(entities).map(e => Number(e.state) || 0));
  const maxPM25 = getMaxValue(pm25Sensors);
  const maxCO2 = getMaxValue(co2Sensors);
  const maxVOC = getMaxValue(vocSensors);

  // NB: an offline fountain must NOT read as 0 — that would trip the low-water
  // badge and wake the tablet screen every time the sensor drops out.
  const fountainMl = num(fountainWater.state);
  const fountainLowMl = Number(fountainThreshold.state) * 29.5735; // threshold entity is in fl. oz.
  const isFountainLow = fountainMl !== null && fountainLowMl > 0 && fountainMl <= fountainLowMl;
  const isFilterDue = !isUnavailable(fountainFilter.state) && Number(fountainFilter.state) <= 0;
  const isCleaningDue = !isUnavailable(fountainCleaning.state) && Number(fountainCleaning.state) <= 0;
  const isVacuumCleaning = vacuumStatus.state?.toLowerCase().includes('cleaning') ?? false;
  const isGarbageTomorrow = Object.values(binSensors).some(s => Number(s.state) === 1);
  const cycles = Math.max(Number(wasteCounter.state) || 0, Number(wasteCounter2.state) || 0);

  // Tanks: same rule as the fountain — offline is never read as a fault.
  // An offline tank shows up through the watch list instead.
  const fishOn = fishPower?.state === 'on';
  const waterT = num(fishTemp?.state);
  const tMin = num(fishMin?.state);
  const tMax = num(fishMax?.state);
  const fishTempOut = waterT !== null && tMin !== null && tMax !== null && (waterT < tMin || waterT > tMax);
  const pumpStopped = fishOn && !isUnavailable(fishPump?.state) && fishPump?.state !== PUMP_OK_STATE;
  const fishFilterLow = [fishFilter1?.state, fishFilter2?.state].map(num).some(f => f !== null && f <= FILTER_LOW_PCT);
  const frogUpdated = frogTemp?.last_updated ? Date.parse(frogTemp.last_updated) : NaN;
  const frogStale = frogTemp !== null && !isNaN(frogUpdated) && (now - frogUpdated) / 60000 > SENSOR_STALE_MIN;
  const frogSunOn = frogSun?.state === 'on' ? true : frogSun?.state === 'off' ? false : null;
  const frogSunChanged = frogSun?.last_changed ? (now - Date.parse(frogSun.last_changed)) / 60000 : Infinity;
  const frogT = frogStale ? null : num(frogTemp?.state);
  const frogH = frogStale ? null : num(frogHum?.state);
  const frog = assessFrog(frogT, frogH, frogSunOn, frogSunChanged);

  // ==========================================
  // 📋 ALERT LIST
  // ==========================================
  const alerts: Alert[] = [];
  const add = (a: Alert) => alerts.push(a);
  const { critical, action, routine, activity, maintenance } = TIER;

  // --- critical: safety, and the fish tank's life support ---
  if (smokeSensor.state === 'on')
    add({
      key: 'smoke',
      tier: critical,
      icon: 'mdi:smoke-detector-variant-alert',
      text: 'SMOKE DETECTED',
      color: danger,
      pulse: true,
      wake: true,
    });
  if (leakSensor.state === 'on')
    add({ key: 'leak', tier: critical, icon: 'mdi:water-alert', text: 'LEAK DETECTED', color: accent, pulse: true, wake: true });
  if (garageDoor.state === 'open')
    add({ key: 'garage', tier: critical, icon: 'mdi:garage-open-variant', text: 'GARAGE OPEN', color: danger, wake: true });
  if (pumpStopped)
    add({ key: 'fish_pump', tier: critical, icon: 'mdi:pump-off', text: 'FISH PUMP STOPPED', color: danger, pulse: true, wake: true });
  if (fishTempOut)
    add({
      key: 'fish_temp',
      tier: critical,
      icon: 'mdi:thermometer-alert',
      text: `FISH TANK ${waterT}°C`,
      color: danger,
      pulse: true,
      wake: true,
    });

  if (frog.temp === 'danger')
    add({
      key: 'frog_temp',
      tier: critical,
      icon: 'mdi:thermometer-alert',
      text: `FROG TANK ${frogT}°C`,
      color: danger,
      pulse: true,
      wake: true,
    });

  // --- action: someone should do something today ---
  if (frog.humidity === 'danger')
    add({ key: 'frog_dry', tier: action, icon: 'mdi:water-off', text: `FROG TANK ${frogH}% RH`, color: warning });
  if (doorbellPerson.state === 'on')
    add({ key: 'doorbell', tier: action, icon: 'mdi:motion-sensor', text: 'PERSON AT DOOR', color: warning, wake: true });
  if (drivewayVehicle.state === 'on')
    add({ key: 'vehicle', tier: action, icon: 'mdi:car-side', text: 'VEHICLE DETECTED', color: warning, wake: true });
  if (feederJammed.state === 'on')
    add({ key: 'feeder_jammed', tier: action, icon: 'mdi:alert-octagon', text: 'FEEDER JAMMED', color: danger, pulse: true, wake: true });
  if (feederEmpty.state === 'on')
    add({ key: 'feeder_empty', tier: action, icon: 'mdi:paw-off', text: 'FEEDER LOW', color: danger, pulse: true, wake: true });
  if (isFountainLow)
    add({
      key: 'fountain_low',
      tier: action,
      icon: 'mdi:water-percent-alert',
      text: `FOUNTAIN LOW: ${((fountainMl ?? 0) / 1000).toFixed(1)}L`,
      color: danger,
      pulse: true,
      wake: true,
    });
  if (
    isBinFullBinary.state === 'on' ||
    isBinFullBinary2.state === 'on' ||
    litterBinStatus.state === 'full' ||
    litterBinStatus2.state === 'full'
  )
    add({ key: 'litter_full', tier: action, icon: 'mdi:delete-alert', text: 'CAT BIN FULL', color: danger, pulse: true, wake: true });
  if (litterBinStatus.state === 'missing' || litterBinStatus2.state === 'missing')
    add({ key: 'litter_missing', tier: action, icon: 'mdi:delete-variant', text: 'BIN MISSING', color: warning, wake: true });
  if (litterLevel.state === 'insufficient' || litterLevel2.state === 'insufficient')
    add({ key: 'litter_low', tier: action, icon: 'mdi:tray-full', text: 'LOW LITTER', color: warning, wake: true });
  if (fishPower?.state === 'off') add({ key: 'fish_off', tier: action, icon: 'mdi:power-plug-off', text: 'FISH TANK OFF', color: warning });
  // Doors: shown, never wake the screen (they change too often).
  if (frontDoor.state === 'on') add({ key: 'front_open', tier: action, icon: 'mdi:door-open', text: 'FRONT DOOR OPEN', color: warning });
  if (backDoor.state === 'on') add({ key: 'back_open', tier: action, icon: 'mdi:door-open', text: 'BACK DOOR OPEN', color: warning });
  if (manDoor.state === 'on') add({ key: 'man_open', tier: action, icon: 'mdi:door-open', text: 'MAN DOOR OPEN', color: warning });
  if (frontLock.state === 'unlocked')
    add({ key: 'front_unlocked', tier: action, icon: 'mdi:lock-open-variant', text: 'FRONT UNLOCKED', color: warning });
  if (backLock.state === 'unlocked')
    add({ key: 'back_unlocked', tier: action, icon: 'mdi:lock-open-variant', text: 'BACK UNLOCKED', color: warning });
  if (sorentoLock.state === 'unlocked')
    add({ key: 'sorento_unlocked', tier: action, icon: 'mdi:car-key', text: 'SORENTO UNLOCKED', color: warning });
  if (maxPM25 > 15) add({ key: 'aqi_pm25', tier: action, icon: 'mdi:blur', text: `PM2.5: ${maxPM25}`, color: warning, wake: true });
  if (maxCO2 > 1000) add({ key: 'aqi_co2', tier: action, icon: 'mdi:molecule-co2', text: `CO2: ${maxCO2}`, color: warning, wake: true });
  if (maxVOC > 250) add({ key: 'aqi_voc', tier: action, icon: 'mdi:test-tube', text: 'VOC HIGH', color: warning, wake: true });

  // --- routine: good to know, dismissable ---
  if (deliveryStatus.state === 'on')
    add({
      key: 'delivery',
      tier: routine,
      icon: 'mdi:package-variant-closed',
      text: 'PACKAGE DELIVERED',
      color: success,
      pulse: true,
      wake: true,
      action: { label: 'Dismiss', run: () => deliveryStatus.service.turnOff() },
    });
  if (washerRunning.state !== 'on' && washerFinished.state === 'on')
    add({
      key: 'washer_done',
      tier: routine,
      icon: 'mdi:check-circle-outline',
      text: 'WASHER DONE',
      color: success,
      pulse: true,
      wake: true,
      action: { label: 'Dismiss', run: () => washerFinished.service.turnOff() },
    });
  if (dryerRunning.state !== 'on' && dryerFinished.state === 'on')
    add({
      key: 'dryer_done',
      tier: routine,
      icon: 'mdi:check-circle-outline',
      text: 'DRYER DONE',
      color: success,
      pulse: true,
      wake: true,
      action: { label: 'Dismiss', run: () => dryerFinished.service.turnOff() },
    });
  if (dishwasherStatus.state !== 'Running' && dishwasherFinished.state === 'on')
    add({
      key: 'dishwasher_done',
      tier: routine,
      icon: 'mdi:check-circle-outline',
      text: 'DISHWASHER DONE',
      color: success,
      pulse: true,
      wake: true,
      action: { label: 'Dismiss', run: () => dishwasherFinished.service.turnOff() },
    });
  if (isGarbageTomorrow)
    add({ key: 'garbage', tier: routine, icon: 'mdi:delete-empty', text: 'BINS OUT TOMORROW', color: success, wake: true });

  // --- activity: something is running ---
  if (washerRunning.state === 'on')
    add({ key: 'washer_run', tier: activity, icon: 'mdi:washing-machine', text: 'WASHER RUNNING', color: accent, anim: 'washer-anim' });
  if (dryerRunning.state === 'on')
    add({ key: 'dryer_run', tier: activity, icon: 'mdi:tumble-dryer', text: 'DRYER RUNNING', color: accent, anim: 'dryer-anim' });
  if (dishwasherStatus.state === 'Running')
    add({
      key: 'dishwasher_run',
      tier: activity,
      icon: 'mdi:dishwasher',
      text: 'DISHWASHER RUNNING',
      color: accent,
      anim: 'dishwasher-anim',
    });
  if (isVacuumCleaning)
    add({ key: 'vacuum_run', tier: activity, icon: 'mdi:robot-vacuum', text: 'VACUUM RUNNING', color: accent, anim: 'vacuum-anim' });

  // --- maintenance: grouped into one "N TO DO" badge ---
  if (isFilterDue)
    add({ key: 'fountain_filter', tier: maintenance, icon: 'mdi:air-filter', text: 'Replace fountain filter', color: warning, wake: true });
  if (isCleaningDue)
    add({ key: 'fountain_clean', tier: maintenance, icon: 'mdi:spray-bottle', text: 'Clean the fountain', color: warning, wake: true });
  if (cycles >= 20)
    add({
      key: 'litter_cycles',
      tier: maintenance,
      icon: 'mdi:sync',
      text: `${cycles} litter cycles`,
      color: warning,
      wake: true,
      action: {
        label: 'Reset',
        run: () => {
          wasteCounter.service.reset();
          wasteCounter2.service.reset();
        },
      },
    });
  if (fishFilterLow)
    add({ key: 'fish_filter', tier: maintenance, icon: 'mdi:air-filter', text: 'Change fish tank filter', color: warning });
  if (frogStale)
    add({
      key: 'frog_stale',
      tier: maintenance,
      icon: 'mdi:access-point-network-off',
      text: 'Frog tank sensor not updating',
      color: warning,
    });
  WATCHED_BATTERIES.forEach(([id, name], i) => {
    const pct = num(batteries[i]?.state);
    if (pct !== null && pct <= LOW_BATTERY_PCT)
      add({
        key: `bat:${id}`,
        tier: maintenance,
        icon: 'mdi:battery-alert-variant-outline',
        text: `${name} battery ${Math.round(pct)}%`,
        color: warning,
      });
  });
  WATCHED_ONLINE.forEach(([id, name], i) => {
    const e = watched[i];
    if (!e || isUnavailable(e.state))
      add({ key: `off:${id}`, tier: maintenance, icon: 'mdi:lan-disconnect', text: `${name} offline`, color: warning });
  });

  // ==========================================
  // 📱 SCREEN WAKE
  // ==========================================
  // Only keys flagged `wake` count. Keyed per item, never per group, so the
  // "TO DO" count changing from 4 to 5 is not a new badge.
  const wakeSig = alerts
    .filter(a => a.wake)
    .map(a => a.key)
    .join('|');
  useEffect(() => {
    const keys = wakeSig ? wakeSig.split('|') : [];
    const prev = lastWakeKeys;
    lastWakeKeys = keys;
    // First sight after a page load is the baseline: a reload must not wake.
    if (prev === null || !keys.some(k => !prev.includes(k))) return;
    switchService.turnOff({ target: ['switch.fire_tablet_screensaver', 'switch.lenovo_starview_screensaver'] });
    onNewBadge?.();
  }, [wakeSig, switchService, onNewBadge]);

  // ==========================================
  // 🧩 STRIP LAYOUT
  // ==========================================
  const sorted = [...alerts].sort((a, b) => a.tier - b.tier);
  const todo = sorted.filter(a => a.tier === TIER.maintenance);
  const pills: Alert[] = sorted.filter(a => a.tier !== TIER.maintenance);
  if (todo.length === 1) pills.push(todo[0]);
  if (todo.length > 1)
    pills.push({ key: 'todo', tier: TIER.maintenance, icon: 'mdi:wrench-outline', text: `${todo.length} TO DO`, color: warning });

  const [open, setOpen] = useState<'todo' | 'more' | null>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fitCount, setFitCount] = useState(pills.length);

  // Measure every pill in the off-screen copy, then keep as many as fit,
  // reserving room for the "+N" pill only when something will be hidden.
  // Re-runs when the tray resizes and when the copy resizes (late web-font
  // loads widen the pills without changing any badge).
  const pillSig = pills.map(p => p.key + p.text).join('|');
  useLayoutEffect(() => {
    const tray = trayRef.current;
    const m = measureRef.current;
    if (!tray || !m) return;
    const fit = () => {
      const avail = tray.clientWidth;
      const kids = [...m.children] as HTMLElement[];
      const widths = kids.slice(0, -1).map(k => k.offsetWidth);
      const plusW = kids[kids.length - 1]?.offsetWidth ?? 0;
      const total = widths.reduce((s, w) => s + w, 0) + GAP_PX * Math.max(0, widths.length - 1);
      let n = widths.length;
      if (total > avail) {
        let used = plusW;
        n = 0;
        for (const w of widths) {
          if (used + GAP_PX + w > avail) break;
          used += GAP_PX + w;
          n++;
        }
      }
      setFitCount(prev => (prev === n ? prev : n));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(tray);
    ro.observe(m);
    return () => ro.disconnect();
  }, [pillSig]);

  const shown = pills.slice(0, fitCount);
  const hidden = pills.slice(fitCount);
  // The +N list expands a hidden "TO DO" group into its items.
  const hiddenItems = hidden.flatMap(p => (p.key === 'todo' ? todo : [p]));

  const tap = (a: Alert) => {
    if (a.key === 'todo') return setOpen('todo');
    a.action?.run();
  };

  const listItems = open === 'todo' ? todo : open === 'more' ? hiddenItems : [];
  // Close an empty list (its last item was dismissed or resolved).
  useEffect(() => {
    if (open && listItems.length === 0) setOpen(null);
  }, [open, listItems.length]);

  return (
    <div ref={trayRef} style={styles.badgeTrayStyle} className='badge-tray'>
      {shown.map(a => (
        <Pill key={a.key} alert={a} onTap={a.key === 'todo' || a.action ? () => tap(a) : undefined} />
      ))}
      {hidden.length > 0 && (
        <Pill
          alert={{ key: 'more', tier: TIER.maintenance, icon: 'mdi:dots-horizontal', text: `+${hiddenItems.length}`, color: slate }}
          onTap={() => setOpen('more')}
        />
      )}

      {/* Off-screen copy used only to measure pill widths. */}
      <div
        ref={measureRef}
        aria-hidden
        style={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', display: 'flex', left: -9999, top: 0 }}
      >
        {pills.map(a => (
          <Pill key={a.key} alert={a} />
        ))}
        <Pill alert={{ key: 'more', tier: TIER.maintenance, icon: 'mdi:dots-horizontal', text: '+99', color: slate }} />
      </div>

      {open && listItems.length > 0 && (
        <AlertList title={open === 'todo' ? 'To do' : 'More alerts'} items={listItems} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

// ==========================================
// 🖼️ PIECES
// ==========================================
function Pill({ alert: a, onTap }: { alert: Alert; onTap?: () => void }) {
  const label = a.action && a.key !== 'todo' ? `${a.text} ×` : a.text;
  return (
    <div
      style={{
        ...styles.getBadgeStyle(a.color, a.pulse),
        flexShrink: 0,
        cursor: onTap ? 'pointer' : 'default',
        // Ease in when the badge appears, then (if it pulses) breathe.
        animation: a.pulse ? `${BADGE_IN}, alert-pulse 2.8s ease-in-out 320ms infinite` : BADGE_IN,
      }}
      onClick={onTap}
      role={onTap ? 'button' : undefined}
      data-badge={a.key}
    >
      {a.anim ? (
        <span className={a.anim} style={styles.animWrapperStyle}>
          <Icon icon={a.icon} style={styles.badgeIconStyle} />
        </span>
      ) : (
        <Icon icon={a.icon} style={styles.badgeIconStyle} />
      )}
      <span>{label}</span>
    </div>
  );
}

function AlertList({ title, items, onClose }: { title: string; items: Alert[]; onClose: () => void }) {
  return createPortal(
    <div
      onClick={onClose}
      data-alert-list
      className='fade-in'
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingTop: '56px',
      }}
    >
      <div
        className='pop-in'
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(440px, 90vw)',
          maxHeight: 'calc(100vh - 96px)',
          overflowY: 'auto',
          background: '#1a1d24',
          border: `1px solid ${fill.strong}`,
          borderRadius: '16px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 4px' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', color: ink.muted }}>
            {title}
          </span>
          <div onClick={onClose} role='button' data-alert-close style={{ cursor: 'pointer', padding: '4px', display: 'flex' }}>
            <Icon icon='mdi:close' style={{ fontSize: '1.2rem', color: ink.secondary }} />
          </div>
        </div>
        {items.map(a => (
          <Row key={a.key} alert={a} />
        ))}
      </div>
    </div>,
    document.body
  );
}

function Row({ alert: a }: { alert: Alert }): ReactNode {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '8px 10px',
        borderRadius: '10px',
        background: fill.subtle,
        minHeight: '36px',
      }}
    >
      <Icon icon={a.icon} style={{ fontSize: '1.2rem', color: a.color, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 700, color: ink.primary }}>{a.text}</span>
      {a.action && (
        <div
          onClick={a.action.run}
          role='button'
          data-alert-action={a.key}
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            background: fill.hover,
            fontSize: '0.7rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            color: ink.primary,
            cursor: 'pointer',
          }}
        >
          {a.action.label}
        </div>
      )}
    </div>
  );
}
