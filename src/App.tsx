import { useState } from 'react';
import { HassConnect } from '@hakit/core';
import { ThemeProvider, Row, Column } from '@hakit/components';
import { MainDashboard } from './components/MainDashboard.tsx';
import { AstroDashboard } from './components/AstroPanel';
import { SecurityDashboard } from './components/SecurityDashboard';
import { MeteorologyDashboard } from './components/MeteorologyDashboard.tsx';
import { appTheme } from './styles/theme.ts';
import { CatsDashboard } from './components/CatsDashboard.tsx';
import { CommandCenterDashboard } from './components/CommandCenterDashboard.tsx';
import { Icon } from '@iconify/react';
import { AutoDashboardController } from './components/AutoDashboardController.tsx';
import { MediaDashboard } from './components/MediaDashboard.tsx';
import { TanksDashboard } from './components/TanksDashboard.tsx';
import { ConnectionStatus } from './components/ConnectionStatus.tsx';
import { NightDim } from './components/NightDim.tsx';
import { accent, alpha, fill, inactive } from './styles/tokens';

const NAV = [
  { id: 'overview', icon: 'mdi:home-variant-outline', activeIcon: 'mdi:home-variant' },
  { id: 'cats', icon: 'mdi:cat', activeIcon: 'mdi:cat' },
  { id: 'tanks', icon: 'mdi:fishbowl-outline', activeIcon: 'mdi:fishbowl' },
  { id: 'astro', icon: 'mdi:telescope', activeIcon: 'mdi:telescope' },
  { id: 'security', icon: 'mdi:shield-outline', activeIcon: 'mdi:shield' },
  { id: 'media', icon: 'mdi:music', activeIcon: 'mdi:music' },
  { id: 'meteorology', icon: 'mdi:weather-partly-cloudy', activeIcon: 'mdi:weather-partly-cloudy' },
  { id: 'office', icon: 'mdi:chart-bar', activeIcon: 'mdi:chart-bar' },
];
const NAV_ITEM_PX = 52;
const NAV_GAP_PX = 8; // keep in sync with the rail's gap
const NAV_TOP_PX = 16; // the rail's top padding

export function App() {
  const [activeView, setActiveView] = useState('overview');
  const haUrl = import.meta.env.VITE_HA_URL as string;

  return (
    <HassConnect hassUrl={haUrl}>
      <ThemeProvider theme={appTheme} />
      <AutoDashboardController activeView={activeView} setActiveView={setActiveView} />
      <Row
        fullWidth
        wrap='nowrap'
        style={{
          backgroundColor: 'var(--ha-custom-colors-app-bg)',
          height: '100vh',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* SIDEBAR NAVIGATION */}
        <Column
          style={{
            width: '84px', // Slightly wider for a comfortable touch target
            backgroundColor: fill.faint, // A very subtle lightness to separate it from the background
            borderRight: `1px solid ${fill.hairline}`,
            padding: `${NAV_TOP_PX}px 0`,
            // Full height, icons from the top: the Row centres its children, which
            // only looked right while the icons happened to fill the rail.
            height: '100%',
            boxSizing: 'border-box',
            justifyContent: 'flex-start',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            // 8 views must fit 601 px (Fire HD 8) including the connection fault badge.
            gap: `${NAV_GAP_PX}px`,
            zIndex: 10,
            position: 'relative',
          }}
        >
          {/* Active highlight: one pill that slides to the selected icon. */}
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: NAV_TOP_PX,
              left: '16px',
              width: `${NAV_ITEM_PX}px`,
              height: `${NAV_ITEM_PX}px`,
              borderRadius: '16px',
              backgroundColor: alpha(accent, 0.15),
              transform: `translateY(${
                Math.max(
                  0,
                  NAV.findIndex(n => n.id === activeView)
                ) *
                (NAV_ITEM_PX + NAV_GAP_PX)
              }px)`,
              transition: 'transform 320ms var(--ease-out)',
              pointerEvents: 'none',
            }}
          />
          {NAV.map(item => {
            const isActive = activeView === item.id;

            return (
              <div
                key={item.id}
                onClick={() => setActiveView(item.id)}
                role='button'
                title={item.id.charAt(0).toUpperCase() + item.id.slice(1)}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  width: `${NAV_ITEM_PX}px`,
                  height: `${NAV_ITEM_PX}px`,
                  borderRadius: '16px', // Sleek rounded square (Apple style)
                  position: 'relative', // above the sliding highlight
                  color: isActive ? accent : inactive,
                  transition: 'color 0.25s ease, transform 120ms ease',
                }}
              >
                <Icon
                  icon={isActive ? item.activeIcon : item.icon}
                  style={{
                    fontSize: '28px',
                    filter: isActive ? 'drop-shadow(0px 2px 4px rgba(3,169,244,0.3))' : 'none',
                  }}
                />
              </div>
            );
          })}

          <ConnectionStatus />
        </Column>

        {/* MAIN CONTENT AREA */}
        <Column key={activeView} className='view-enter' style={{ flex: 1, minWidth: 0, height: '100%', position: 'relative' }}>
          {activeView === 'overview' && <MainDashboard />}
          {activeView === 'cats' && <CatsDashboard />}
          {activeView === 'tanks' && <TanksDashboard />}
          {activeView === 'astro' && <AstroDashboard />}
          {activeView === 'security' && <SecurityDashboard />}
          {activeView === 'media' && <MediaDashboard />}
          {activeView === 'meteorology' && <MeteorologyDashboard />}
          {activeView === 'office' && <CommandCenterDashboard />}
        </Column>
      </Row>
      <NightDim />
    </HassConnect>
  );
}

export default App;
