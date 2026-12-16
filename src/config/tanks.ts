/*
 * Frog terrarium and fish tank entities, shared by the Tanks view and the
 * Overview badge tray. Typed against supported-types.d.ts: re-run
 * `npm run sync` if a device is renamed in HA and this stops compiling.
 */

export const FROG = {
  temp: 'sensor.ibs_th_0672_temperature',
  humidity: 'sensor.ibs_th_0672_humidity',
  battery: 'sensor.ibs_th_0672_battery',
  sun: 'switch.mini_smart_plug_4_socket_1',
  waterfall: 'switch.mini_smart_plug_3_socket_1',
  // OSAIO camera, served locally by the BombeCam add-on
  camera: 'camera.terrarium',
} as const;

const FT = 'hfjh_cn_2006092630_m100';
export const FISH = {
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
  // OSAIO camera, served locally by the BombeCam add-on
  camera: 'camera.fish_tank',
} as const;

// No frog comfort range is set: nothing in HA defines one, and the right numbers
// depend on the species. Only sensor health is flagged until one is chosen.
/** BLE sensor counts as offline after this long without an update. */
export const SENSOR_STALE_MIN = 60;
export const LOW_BATTERY_PCT = 20;
export const FILTER_LOW_PCT = 10;
/** 'Opened' is the only healthy pump state; the others are Closed, Low, Blocked, Fault and Not Inserted. */
export const PUMP_OK_STATE = 'Opened';

// --- Frog comfort: red-eyed tree frog (Agalychnis callidryas) ---------------
// From common care sheets: 24–29 °C (75–85 °F) by day, a 3–5 °C drop at night,
// humidity 60–90 % with spikes after misting. "Day" is the sun plug being on.
export const FROG_RANGE = {
  dayTemp: [24, 29],
  nightTemp: [19, 24],
  humidity: [60, 90],
  /** Outside this at any time is an emergency: the badge wakes the screens. */
  dangerTemp: [18, 31],
  /** Below this the tank is drying out: a badge, but no wake. */
  humidityLow: 50,
} as const;

/** The tank lags the light by a while: both bands count for this long after the sun plug switches. */
const FROG_TRANSITION_MIN = 120;

export type Level = 'ok' | 'warn' | 'danger';

export interface FrogAssessment {
  /** Comfort band that applies right now, °C. */
  band: readonly [number, number];
  /** 'day' | 'night', or 'changing' during the transition after the sun plug switches. */
  phase: 'day' | 'night' | 'changing';
  temp: Level | null;
  humidity: Level | null;
}

/**
 * Judge frog tank readings against FROG_RANGE. Pass null for anything offline:
 * a missing reading is never judged (it gets null, not 'danger').
 */
export function assessFrog(temp: number | null, humidity: number | null, sunOn: boolean | null, sunChangedMinsAgo: number): FrogAssessment {
  const { dayTemp, nightTemp, dangerTemp, humidityLow } = FROG_RANGE;
  const changing = sunOn === null || sunChangedMinsAgo < FROG_TRANSITION_MIN;
  const band: readonly [number, number] = changing
    ? [Math.min(dayTemp[0], nightTemp[0]), Math.max(dayTemp[1], nightTemp[1])]
    : sunOn
      ? dayTemp
      : nightTemp;
  const phase = changing ? 'changing' : sunOn ? 'day' : 'night';
  const tempLevel: Level | null =
    temp === null ? null : temp < dangerTemp[0] || temp > dangerTemp[1] ? 'danger' : temp < band[0] || temp > band[1] ? 'warn' : 'ok';
  const humLevel: Level | null =
    humidity === null
      ? null
      : humidity < humidityLow
        ? 'danger'
        : humidity < FROG_RANGE.humidity[0] || humidity > FROG_RANGE.humidity[1]
          ? 'warn'
          : 'ok';
  return { band, phase, temp: tempLevel, humidity: humLevel };
}
