/*
 * Devices the Overview's "to do" badge keeps an eye on.
 *
 * Deliberately a short hand-picked list, not a scan of every battery in HA:
 * HA has ~60 battery sensors, a third of them spares or long-gone devices, and
 * a scan would show a permanent "27 TO DO". Add a device here if a dead
 * battery or a dropped connection on it would matter.
 *
 * A battery counts as low only when it reports a number at or below
 * LOW_BATTERY_PCT; an unavailable battery never counts as low.
 */

/** [battery sensor, short name] */
export const WATCHED_BATTERIES = [
  ['sensor.third_reality_inc_3rws18bz_battery', 'Basement leak sensor'],
  ['sensor.third_reality_inc_3rws18bz_battery_2', 'Kitchen sink leak sensor'],
  ['sensor.third_reality_inc_3rws18bz_battery_3', 'Shutoff valve leak sensor'],
  ['sensor.unk_manufacturer_unk_model_battery', 'Water tank leak sensor'],
  ['sensor.hall_way_smoke_sensor_battery', 'Hallway smoke detector'],
  ['sensor.basement_smoke_detectro_battery', 'Basement smoke detector 1'],
  ['sensor.tze284_rccxox8p_ts0601_battery', 'Basement smoke detector 2'],
  ['sensor.garage_smoke_sensor_battery', 'Garage smoke detector'],
  ['sensor.laundry_area_smoke_detector_battery', 'Laundry smoke detector'],
  ['sensor.main_entrace_door_lock_battery', 'Front door lock'],
  ['sensor.backyard_entrace_door_lock_battery', 'Back door lock'],
  ['sensor.main_entrance_door_sensor_contact_battery', 'Front door sensor'],
  ['sensor.backyard_door_sensor_contact_battery', 'Back door sensor'],
  ['sensor.garage_man_door_sensor_contact_battery', 'Man door sensor'],
  ['sensor.tz3000_famkxci2_ts0043_battery', 'Front alarm keypad'],
  ['sensor.tz3000_famkxci2_ts0043_battery_4', 'Garage alarm keypad'],
  ['sensor.ibs_th_0672_battery', 'Frog tank sensor'],
] as const;

/** [entity, short name]: flagged when HA reports it unavailable. */
export const WATCHED_ONLINE = [
  ['binary_sensor.basement_laundry_leak_sensor', 'Basement leak sensor'],
  ['binary_sensor.kitchen_sink_leak_sensor', 'Kitchen sink leak sensor'],
  ['binary_sensor.main_shuttoff_valve_sensor', 'Shutoff valve leak sensor'],
  ['binary_sensor.water_tank_leak_sensor', 'Water tank leak sensor'],
  ['binary_sensor.hall_way_smoke_sensor', 'Hallway smoke detector'],
  ['binary_sensor.basement_smoke_detector', 'Basement smoke detector 1'],
  ['binary_sensor.basement_smoke_detector_2', 'Basement smoke detector 2'],
  ['binary_sensor.garage_smoke_detector', 'Garage smoke detector'],
  ['binary_sensor.laundry_area_smoke_detector', 'Laundry smoke detector'],
  ['lock.front_door', 'Front door lock'],
  ['lock.back_door', 'Back door lock'],
  ['binary_sensor.main_entrance_door_sensor_contact_door', 'Front door sensor'],
  ['binary_sensor.backyard_door_sensor_contact_door', 'Back door sensor'],
  ['binary_sensor.garage_man_door_sensor_contact_door', 'Man door sensor'],
  ['sensor.hfjh_cn_2006092630_m100_water_pump_status_p_2_6', 'Fish tank'],
] as const;
