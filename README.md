# Jerry's Home Assistant Dashboard

A personal smart home dashboard built on top of [ha-component-kit](https://shannonhochkins.github.io/ha-component-kit/), running as a custom panel inside Home Assistant. Built with React, TypeScript, and Vite.

## Dashboards

Screenshots are taken at the Lenovo Smart Display's 1280×800. Camera feeds are blurred for privacy.

| View | Description | Screenshot |
|---|---|---|
| **Main** | Primary hub: badge tray (alerts sorted by priority, maintenance grouped into a to-do list), clock, climate, indoor/outdoor temperatures, utilities, doorbell camera | ![Main](screenshots/main.png) |
| **Cats** | Feeder, water fountain, two litter boxes and per-cat activity, with the feeding and litter cameras | ![Cats](screenshots/cats.png) |
| **Tanks** | Frog terrarium (red-eyed tree frog comfort ranges, sun and waterfall plugs) and fish tank (water temperature, pump, filters) | ![Tanks](screenshots/tanks.png) |
| **Astro** | All-sky camera, tonight's hourly deep-sky forecast, seeing, transparency, moon and aurora | ![Astro](screenshots/astro.png) |
| **Security** | Cameras, alarm state with a one-line perimeter summary, locks, doors and garage | ![Security](screenshots/security.png) |
| **Media** | Music Assistant queue, library search and speaker selection | ![Media](screenshots/media.png) |
| **Meteorology** | Weather station: temperature and pressure trends, wind, rain, solar and comfort | ![Meteorology](screenshots/meteorology.png) |
| **Command Center** | Room-by-room lights, switches, sensors and garage controls | ![Command Center](screenshots/command-center.png) |
| **Utilities** | Electricity, water and gas usage and cost (popup from the Main view) | ![Utilities](screenshots/utilities.png) |

The `AutoDashboardController` watches specific entity states (e.g. litter box occupancy, feeding area presence) and automatically switches the active view, returning after a timeout. Any view left untouched for 3 minutes returns to Main, where the badge tray can wake the screens for new alerts. From sunset to sunrise the dashboard dims itself (see `ha-config/` for the matching backlight automation).

## Tech Stack

- **React 19** + **TypeScript**
- **Vite** for bundling
- **@hakit/core** + **@hakit/components** for HA entity bindings and pre-built cards
- **Recharts** for metric charts
- **react-simple-keyboard** for on-screen keyboard

## Prerequisites

- [NVM](https://github.com/nvm-sh/nvm) (Node version manager)
- Node.js ≥ 18 and npm ≥ 7 (`.nvmrc` pins the exact version)

## Environment Setup

Copy `.env.development` and fill in your values:

```bash
VITE_HA_URL=https://your-ha-instance.local
VITE_HA_TOKEN=<long-lived access token>   # dev/sync only — do not bundle into prod
VITE_SSH_USERNAME=<ha ssh user>
VITE_SSH_PASSWORD=<ha ssh password>
VITE_SSH_HOSTNAME=<ha host or IP>
VITE_FOLDER_NAME=ha-dashboard             # folder created under /config/www/
```

> **Important:** `VITE_HA_TOKEN` in `.env.development` is never bundled into the production build. If you intentionally want it bundled, move it to `.env` and read the [security warning](https://shannonhochkins.github.io/ha-component-kit/?path=/docs/introduction-deploying--docs#important) first.

## Local Development

```bash
nvm use
npm install
npm run dev
```

Starts Vite dev server with HMR. The HA WebSocket connection is authenticated via `VITE_HA_TOKEN` in `.env.development`, so no manual login is needed locally.

A proxy for Music Assistant is pre-configured at `/mass-api` → `http://homeassistant.local:8095`.

## TypeScript Sync

Generates typed entity names from your live HA instance:

```bash
npm run sync
```

Requires `VITE_HA_URL` and `VITE_HA_TOKEN` to be set. Output goes to `supported-types.d.ts`, which is already wired into `tsconfig.app.json`'s `include` array — so every `useEntity('...')` call is checked against real entity IDs at compile time.

> **Run this once after cloning, before the first build:** the file is not committed (it lists every entity in the house), and `tsc` needs it.

> **Re-run this after adding or renaming entities in Home Assistant.** The file is a point-in-time snapshot; if it drifts, entity IDs stop being validated and typos fail silently at runtime instead of at build time.

See the [full instructions](https://shannonhochkins.github.io/ha-component-kit/?path=/docs/introduction-typescriptsync--docs).

## Building

```bash
npm run build
```

Runs Prettier, then TypeScript compilation, then Vite. Output goes to `./dist`. The `base` path is automatically set to `/local/<VITE_FOLDER_NAME>/` so all asset URLs resolve correctly once deployed.

## Deploying to Home Assistant

```bash
npm run deploy
```

Uploads the `./dist` directory to your HA instance over SSH at `/config/www/<VITE_FOLDER_NAME>/` (also tries `/homeassistant/www/` for newer HA installs). Any existing remote directory is wiped before upload to keep the deployment clean.

After deploying, visit:

```
https://<your-ha-url>/local/<VITE_FOLDER_NAME>/index.html
```

Or follow the [ha-component-kit addon guide](https://shannonhochkins.github.io/ha-component-kit/?path=/docs/introduction-deploying--docs) to add it as a sidebar panel.

## Further Reading

- [ha-component-kit documentation](https://shannonhochkins.github.io/ha-component-kit/)
- [Deploying guide](https://shannonhochkins.github.io/ha-component-kit/?path=/docs/introduction-deploying--docs)
- [TypeScript Sync guide](https://shannonhochkins.github.io/ha-component-kit/?path=/docs/introduction-typescriptsync--docs)
