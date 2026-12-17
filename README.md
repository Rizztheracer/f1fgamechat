# PROJECT APEX

A single-player, browser-based Formula racing game built with Three.js. Choose the Monza-inspired circuit or a schematic Suzuka-inspired circuit, drive with fixed-step vehicle dynamics, and use the live map, lap timing, per-track personal-best ghost, and low-poly landscape.

## Run locally

Requires Node.js 20+ and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Production output is created with `npm run build`; preview it with `npm run preview`.

## Controls

- W / Up: accelerate
- S / Down: brake; keep holding to reverse after stopping
- A,D / Left,Right: steer the car
- Space: handbrake
- Shift / Ctrl: switch to manual mode and shift up / down
- T: return to automatic shifting
- C: cycle chase, far, cockpit, and nose cameras
- Garage setup: choose soft, medium, hard, or wet tires; adjust brake bias, aero load, and starting fuel
- Graphics: choose Auto, Low, Medium, or High. Auto adjusts resolution and scenery density from recent frame rate; graphics settings do not affect vehicle physics.
- E: hold for five seconds while stopped in the marked pit box to refuel and fit fresh tires
- R: restart the session
- Escape or pause button: pause; use the pause screen to resume, restart, or return to the garage
- Touch screens: use the on-screen steering, brake, and accelerator buttons
- Gamepads: left stick steers, right trigger accelerates, left trigger brakes, and A / Cross is the handbrake; keyboard input remains available alongside a connected pad

Choose **START QUICK RACE** for a three-, five-, or ten-lap event against four computer drivers, or **PRACTICE / TIME TRIAL** to drive alone. Choose the circuit and set AI pace to Casual, Standard, or Expert in the garage; circuit, race options, setup, and lap data are saved in the browser. The Suzuka course uses an authored schematic approximation, not surveyed geometry. Opponents use the same vehicle physics, choose a clear lane when catching traffic, and slow down if boxed in. Cars can make contact and transfer momentum; the simplified contact model does not include damage or penalties.

The session begins with a five-light countdown. The live circuit map follows the car. The sector HUD times the current split and compares it with the best split for that circuit. Sector bests, the best completed lap, and a translucent replay ghost are saved in the browser. Press G to toggle the ghost. Engine and wind audio can be switched off in the controls panel.

The driving model is simplified: tire slip, front/rear cornering forces, load transfer, aero drag and downforce, configurable brake bias, compound grip, tire wear, fuel consumption, fuel mass, and combined tire-force limits affect the car. A marked pit box supports a five-second refuel and tire service. Setup choices and personal lap data are saved in the current browser. The cockpit camera includes a steering wheel and live digital dash. It is not a validated real-world simulator; wet tires are modeled as a distinct low-grip compound, but rain and wet track conditions are not implemented. Steering and throttle move the car freely through the 3D world; grass and runoff reduce grip and increase tire wear. Both circuits are authored approximations, not surveyed replicas. Multiplayer, accounts, damage, and server leaderboards are not implemented. Personal bests and their ghost replays stay in the current browser's local storage, separately for each circuit.

## Architecture

- `src/track.ts` — selected circuit geometry, metadata, length, and terrain height for the Monza-style route and schematic Suzuka-inspired figure eight.
- `src/vehicle.ts` — fixed-step acceleration, braking, player steering, circuit projection, fuel use, fuel mass, and pit service.
- `src/ai.ts` — computer racing drivers using look-ahead steering, corner-speed targets, and clear-lane passing behavior.
- `src/collision.ts` — lightweight oriented-car contact detection and momentum transfer for quick races.
- `src/physics.ts` — simplified fixed-step tire, braking, load-transfer, and aerodynamic calculations, including driver setup inputs.
- `src/scene.ts` — Three.js road, low-poly terrain and scenery, car interior and live cockpit dash, cameras, start lights, skid marks, and ghost car.
- `src/audio.ts` — synthesized engine and wind audio.
- `src/main.ts` — countdown, session states, input, map, HUD, and saved lap timing.
- `src/style.css` — responsive motorsport HUD styling.

## Deploy to GitHub Pages

Push this project to a GitHub repository on the `main` branch. The included Actions workflow installs dependencies, type-checks and builds the site, then deploys `dist` to GitHub Pages. In the repository, open **Settings → Pages** and set the source to **GitHub Actions**. The workflow automatically uses the repository subpath for project pages.

The first successful deployment URL is shown in the workflow run and in the `github-pages` environment. GitHub Pages hosts only the static frontend. Production multiplayer/auth requires a separately hosted backend and persistent database; none is included in this Phase 1 prototype.

