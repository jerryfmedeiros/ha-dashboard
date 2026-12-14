import { useState } from 'react';
import { useEntity } from '@hakit/core';
import { Icon } from '@iconify/react';
import { GlassCard, BigMetric } from './MetricUi.tsx';
import { SparklineChart } from './SparklineChart.tsx';
import * as styles from '../styles/MeteorologyDashboard.styles';
import { accent, alpha, cool, danger, frost, heat, ink, night, success, sun, violet, warning } from '../styles/tokens';

const formatRawValue = (value: string | undefined | null, decimals = 1) => {
  if (value === undefined || value === null || value === 'unknown' || value === 'unavailable') return undefined;
  const num = Number(value);
  if (isNaN(num)) return value;
  return Number(num.toFixed(decimals)).toLocaleString();
};

const getCardinalDirection = (degree: number) => {
  const val = Math.floor(degree / 22.5 + 0.5);
  const arr = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return arr[val % 16];
};

// WHO UV index exposure bands. A bare number is not actionable; the band is.
const getUvBand = (uv: number) => {
  if (uv < 3) return { label: 'LOW', color: success };
  if (uv < 6) return { label: 'MODERATE', color: sun };
  if (uv < 8) return { label: 'HIGH', color: warning };
  if (uv < 11) return { label: 'VERY HIGH', color: danger };
  return { label: 'EXTREME', color: violet };
};

// True only when every reading is a real number equal to zero. An offline
// sensor ('unknown') is not "no rain": it keeps the full card so the gap shows.
const allZero = (...states: Array<string | undefined | null>) =>
  states.every(v => v !== undefined && v !== null && v !== '' && Number(v) === 0);

// One-line stand-in for a card whose readings are all zero, so quiet
// conditions take a line instead of a grid of zeros.
const QuietLine = ({ icon, text, color }: { icon: string; text: string; color: string }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: ink.secondary, fontSize: '0.85rem', fontWeight: 700 }}>
    <Icon icon={icon} style={{ fontSize: '1.2rem', color }} />
    {text}
  </div>
);

export function MeteorologyDashboard() {
  const [windMode, setWindMode] = useState<'degree' | 'cardinal'>('degree');

  // Weather Station Sensors (GW3000B Hub)
  const temp = useEntity('sensor.gw3000b_outdoor_temperature');
  const feelsLike = useEntity('sensor.gw3000b_feels_like_temperature');
  const humidity = useEntity('sensor.gw3000b_humidity');
  const dewPoint = useEntity('sensor.gw3000b_dewpoint');
  const windChill = useEntity('sensor.gw3000b_windchill');
  const vpd = useEntity('sensor.gw3000b_vapour_pressure_deficit');

  // Pressure. Relative (sea-level corrected) is the one that compares to a
  // forecast; absolute is kept as a secondary reading.
  const relPressure = useEntity('sensor.gw3000b_relative_pressure');
  const absPressure = useEntity('sensor.gw3000b_absolute_pressure');

  const windSpeed = useEntity('sensor.gw3000b_wind_speed');
  const windGust = useEntity('sensor.gw3000b_wind_gust');
  const maxGust = useEntity('sensor.gw3000b_max_daily_gust');
  const windDir = useEntity('sensor.gw3000b_wind_direction');

  const hourlyRain = useEntity('sensor.gw3000b_hourly_rain');
  const dailyRain = useEntity('sensor.gw3000b_daily_rain');
  const rain24h = useEntity('sensor.gw3000b_24h_rain');
  const rainRate = useEntity('sensor.gw3000b_rain_rate');

  // Solar Sensors
  const solarLux = useEntity('sensor.gw3000b_solar_lux');
  const solarRadiation = useEntity('sensor.gw3000b_solar_radiation');
  const uvIndex = useEntity('sensor.gw3000b_uv_index');
  const uvBand = getUvBand(Number(uvIndex.state) || 0);

  // Alerts
  const weatherWarnings = useEntity('sensor.calgary_warnings');
  const hasAlert = weatherWarnings.state !== '0' && weatherWarnings.state !== 'unknown' && weatherWarnings.state !== 'unavailable';

  // Dynamic Styles
  const isRaining = Number(rainRate.state) > 0;
  const isWindy = Number(windSpeed.state) > 30;
  const noRain = allZero(rainRate.state, hourlyRain.state, dailyRain.state, rain24h.state);
  const noSun = allZero(uvIndex.state, solarRadiation.state, solarLux.state);

  return (
    <div style={styles.containerStyle}>
      <style>{`
        @keyframes sway {
          0% { transform: rotate(-10deg); }
          50% { transform: rotate(10deg); }
          100% { transform: rotate(-10deg); }
        }
        @keyframes pulse-rain {
          0% { box-shadow: 0 0 5px ${alpha(cool, 0.2)}; }
          50% { box-shadow: 0 0 20px ${alpha(cool, 0.6)}; }
          100% { box-shadow: 0 0 5px ${alpha(cool, 0.2)}; }
        }
        /* Namespaced: 'alert-pulse' is already taken by MainDashboard.styles.ts
           with a different body, and @keyframes are global. */
        @keyframes weather-alert-pulse {
          0% { opacity: 1; box-shadow: 0 0 10px ${night.border}; }
          50% { opacity: 0.8; box-shadow: 0 0 20px rgba(255, 0, 0, 0.8); }
          100% { opacity: 1; box-shadow: 0 0 10px ${night.border}; }
        }
      `}</style>

      {/* WEATHER ALERT BANNER */}
      {hasAlert && (
        <div
          style={{
            backgroundColor: night.fill,
            border: '1px solid rgba(255, 68, 68, 0.5)',
            borderRadius: '12px',
            padding: '8px 16px',
            marginBottom: '12px',
            color: danger,
            fontWeight: 800,
            textTransform: 'uppercase',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'weather-alert-pulse 2s infinite',
          }}
        >
          ⚠️ ACTIVE WEATHER WARNING FOR CALGARY
          {weatherWarnings.attributes?.title && ` - ${weatherWarnings.attributes.title}`}
        </div>
      )}

      <div style={styles.mainGridStyle}>
        {/* COLUMN 1: AIR */}
        <div style={styles.scrollableColumnStyle}>
          <GlassCard title='Current Conditions' grow>
            <div style={styles.cardGridStyle}>
              <BigMetric icon='mdi:thermometer' label='Temp' value={formatRawValue(temp.state, 1)} unit='°C' color={warning} />
              <BigMetric icon='mdi:account-question' label='Feels Like' value={formatRawValue(feelsLike.state, 1)} unit='°C' color={heat} />
              <BigMetric icon='mdi:water-percent' label='Humidity' value={formatRawValue(humidity.state, 0)} unit='%' color={accent} />
              <BigMetric icon='mdi:thermometer-water' label='Dew Point' value={formatRawValue(dewPoint.state, 1)} unit='°C' color={cool} />
            </div>
            <SparklineChart entityId='sensor.gw3000b_outdoor_temperature' color={warning} height='fill' />
          </GlassCard>
        </div>

        {/* COLUMN 2: WIND & PRESSURE */}
        <div style={styles.scrollableColumnStyle}>
          <GlassCard title='Wind'>
            <div style={styles.cardGridStyle}>
              <BigMetric
                icon='mdi:weather-windy'
                iconStyle={isWindy ? { animation: 'sway 0.5s infinite ease-in-out' } : undefined}
                label='Speed'
                value={formatRawValue(windSpeed.state, 1)}
                unit='km/h'
                color={success}
              />
              <BigMetric
                icon='mdi:navigation'
                iconStyle={{
                  transform: `rotate(${Number(windDir.state) || 0}deg)`,
                  transition: 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
                }}
                label='Direction'
                value={windMode === 'cardinal' ? getCardinalDirection(Number(windDir.state) || 0) : formatRawValue(windDir.state, 0)}
                unit={windMode === 'degree' ? '°' : undefined}
                color='#cddc39'
                onClick={() => setWindMode(prev => (prev === 'degree' ? 'cardinal' : 'degree'))}
              />
              <BigMetric icon='mdi:weather-dust' label='Gust' value={formatRawValue(windGust.state, 1)} unit='km/h' color='#ffb300' />
              <BigMetric icon='mdi:speedometer' label='Max Today' value={formatRawValue(maxGust.state, 1)} unit='km/h' color='#ff7043' />
            </div>
          </GlassCard>

          <GlassCard title='Pressure' grow>
            <div style={{ display: 'flex', flexDirection: 'column', width: '100%', flex: 1, minHeight: 0 }}>
              <div style={styles.cardGridStyle}>
                <BigMetric icon='mdi:gauge' label='Sea Level' value={formatRawValue(relPressure.state, 1)} unit='hPa' color='#78909c' />
                <BigMetric
                  icon='mdi:gauge-empty'
                  label='Absolute'
                  value={formatRawValue(absPressure.state, 1)}
                  unit='hPa'
                  color='#455a64'
                />
              </div>
              {/* Trend is derived from sea-level pressure — the reading that is
                  actually comparable to a forecast. */}
              <SparklineChart entityId='sensor.gw3000b_relative_pressure' color='#78909c' showTendency height='fill' />
            </div>
          </GlassCard>
        </div>

        {/* COLUMN 3: PRECIPITATION & SOLAR */}
        <div style={styles.scrollableColumnStyle}>
          {noRain ? (
            <GlassCard title='Rain'>
              <QuietLine icon='mdi:weather-sunny-off' text='No rain in 24 h' color='#26c6da' />
            </GlassCard>
          ) : (
            <div style={isRaining ? { animation: 'pulse-rain 2s infinite', borderRadius: '16px' } : undefined}>
              <GlassCard title='Rain'>
                <div style={styles.cardGridStyle}>
                  {/* 2dp: at 1dp any light drizzle reads as a flat 0.0 */}
                  <BigMetric
                    icon='mdi:weather-pouring'
                    label='Rain Rate'
                    value={formatRawValue(rainRate.state, 2)}
                    unit='mm/h'
                    color={cool}
                  />
                  <BigMetric
                    icon='mdi:clock-outline'
                    label='Past Hour'
                    value={formatRawValue(hourlyRain.state, 1)}
                    unit='mm'
                    color='#26c6da'
                  />
                  <BigMetric icon='mdi:weather-rainy' label='Daily' value={formatRawValue(dailyRain.state, 1)} unit='mm' color='#2196f3' />
                  <BigMetric icon='mdi:history' label='24h Rain' value={formatRawValue(rain24h.state, 1)} unit='mm' color='#3f51b5' />
                </div>
              </GlassCard>
            </div>
          )}

          {noSun ? (
            <GlassCard title='Solar'>
              <QuietLine icon='mdi:weather-night' text='No sunlight' color={frost} />
            </GlassCard>
          ) : (
            <GlassCard title='Solar'>
              <div style={styles.cardGridStyle}>
                {/* Colour + band make the UV number actionable at a glance. */}
                <BigMetric
                  icon='mdi:sun-wireless'
                  label={`UV · ${uvBand.label}`}
                  value={formatRawValue(uvIndex.state, 0)}
                  color={uvBand.color}
                />
                <BigMetric
                  icon='mdi:solar-power'
                  label='Irradiance'
                  value={formatRawValue(solarRadiation.state, 0)}
                  unit='W/m²'
                  color={warning}
                />
                <BigMetric
                  icon='mdi:brightness-5'
                  label='Illuminance'
                  value={formatRawValue(solarLux.state, 0)}
                  unit='lx'
                  color={warning}
                />
              </div>
            </GlassCard>
          )}
          <GlassCard title='Comfort'>
            <div style={styles.cardGridStyle}>
              <BigMetric
                icon='mdi:snowflake-thermometer'
                label='Wind Chill'
                value={formatRawValue(windChill.state, 1)}
                unit='°C'
                color={frost}
              />
              {/* Sensor reports hPa — do not relabel this kPa. */}
              <BigMetric icon='mdi:leaf' label='VPD' value={formatRawValue(vpd.state, 2)} unit='hPa' color='#8bc34a' />
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
