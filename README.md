# PROJECT APEX

A lightweight, browser-based Formula racing prototype. The current milestone is a single-player Monza-inspired practice session with a fixed-step vehicle model, chase/cockpit views, keyboard driving, and lap timing.

## Run locally

Requires Node.js 20+ and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Production output is created with `npm run build`; preview it with `npm run preview`.

## Controls

- W / Up: throttle
- S / Down: brake
- A,D / Left,Right: steer
- C: switch chase/cockpit camera
- R: reset car
- Escape or pause button: pause

## Current scope and limitations

This is the Phase 1 foundation. It uses a procedural low-detail perspective renderer and a custom bicycle-model style vehicle simulation. The track is a Monza-inspired loop scaffold, not a surveyed or fully accurate replica. Lap timing, basic aero/drag, steering response, and controls are implemented. The camera views and HUD are functional.

Not yet implemented: accurate circuit survey data, tire slip/temperature/wear, suspension, AI, setup tuning, audio, endurance systems, accounts, persistence, multiplayer, controller support, telemetry comparison, and deployment. This prototype has no backend and does not claim online play. Graphics are intentionally kept lightweight; physics always uses the same 120 Hz fixed step.

## Architecture

- `src/vehicle.ts` — fixed-step car state and forces.
- `src/scene.ts` — lightweight perspective track and car drawing.
- `src/main.ts` — session loop, controls, HUD, and lap timing.
- `src/style.css` — responsive motorsport HUD styling.

## Deploy to GitHub Pages

Push this project to a GitHub repository on the `main` branch. The included Actions workflow installs dependencies, type-checks and builds the site, then deploys `dist` to GitHub Pages. In the repository, open **Settings → Pages** and set the source to **GitHub Actions**. The workflow automatically uses the repository subpath for project pages.

The first successful deployment URL is shown in the workflow run and in the `github-pages` environment. GitHub Pages hosts only the static frontend. Production multiplayer/auth requires a separately hosted backend and persistent database; none is included in this Phase 1 prototype.
