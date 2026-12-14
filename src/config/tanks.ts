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
} as const;

// No frog comfort range is set: nothing in HA defines one, and the right numbers
// depend on the species. Only sensor health is flagged until one is chosen.
/** BLE sensor counts as offline after this long without an update. */
export const SENSOR_STALE_MIN = 60;
export const LOW_BATTERY_PCT = 20;
export const FILTER_LOW_PCT = 10;
/** 'Opened' is the only healthy pump state; the others are Closed, Low, Blocked, Fault and Not Inserted. */
export const PUMP_OK_STATE = 'Opened';
