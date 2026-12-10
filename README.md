# PROJECT APEX

A lightweight browser-based Formula racing game with a bright low-poly 3D circuit environment, procedural scenery, chase/cockpit cameras, a fixed-step driving model, and lap timing.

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

The current build is a playable Formula practice loop inspired by Monza. Its road shape is a custom approximation, not a surveyed circuit replica. The low-poly 3D scene uses Three.js with instanced trees, simple mountain meshes, lightweight lighting, and restrained post-processing. The vehicle model is intentionally simple; advanced tire slip, suspension, AI, setup tuning, audio, endurance systems, accounts, persistence, multiplayer, and telemetry comparison are not implemented. This is a single-player browser game and does not claim online play.

## Architecture

- `src/track.ts` — reusable closed circuit path and vehicle pose lookup.
- `src/vehicle.ts` — fixed-step car acceleration, braking, and steering.
- `src/scene.ts` — Three.js track, low-poly environment, car model, and camera.
- `src/main.ts` — session loop, controls, menu, HUD, and lap timing.
- `src/style.css` — responsive motorsport HUD styling.

## Deploy to GitHub Pages

Push this project to a GitHub repository on the `main` branch. The included Actions workflow installs dependencies, type-checks and builds the site, then deploys `dist` to GitHub Pages. In the repository, open **Settings → Pages** and set the source to **GitHub Actions**. The workflow automatically uses the repository subpath for project pages.

The first successful deployment URL is shown in the workflow run and in the `github-pages` environment. GitHub Pages hosts only the static frontend. Production multiplayer/auth requires a separately hosted backend and persistent database; none is included in this Phase 1 prototype.
