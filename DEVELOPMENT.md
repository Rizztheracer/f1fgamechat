# Development notes

## Simulation loop

`src/main.ts` advances the car with a fixed 1/120 second step. Rendering remains frame-rate driven. Vehicle state is kept in world coordinates and projected to the circuit only for lap progress, sectors, surface grip, and the map marker; the track does not steer or move the car.

The pure `stepVehicleDynamics` function in `src/physics.ts` handles the current simplified bicycle model. It computes front and rear slip angles, lateral tire forces, longitudinal drive and brake forces, load transfer, aerodynamic drag and downforce, combined tire-force limits, yaw response, and lateral velocity. Exponential yaw damping helps the car settle when steering is released or a contact disturbs it. `src/vehicle.ts` owns player inputs, automatic/manual gearing, world integration, and track projection. Keyboard, touch, and gamepad inputs all feed this same driver-control path; gamepad steering uses an analog dead zone and the triggers provide analog throttle and braking.

Fuel load ranges from 12 to 65 kg and adds to the 800 kg base vehicle mass. Fuel burns from throttle demand and speed on fixed simulation steps; an empty tank removes engine throttle. A marked pit box is placed beside the start straight on each circuit. The player must stop inside the box and hold E for five seconds to restore the selected fuel load and reset tire condition. This is a simplified single-player service mechanic; pit crew animation, lane limits, and AI pit strategy are not implemented.

`src/ai.ts` uses look-ahead steering and a curvature-derived corner-speed target for four single-player opponents. It drives those cars through the same `Vehicle` and physics code as the player, checks nearby traffic, eases toward a clear passing lane, and slows when blocked. Casual, Standard, and Expert settings scale opponent pace. Race length can be set to three, five, or ten laps and is saved with the difficulty preference in browser storage. `src/collision.ts` uses oriented-box overlap checks and a modest impulse/separation response for car contacts. The model has no damage, yellow flags, or stewarding. Results sort by completed laps and circuit distance.

`src/main.ts` divides each lap into three equal-distance sectors. It records elapsed time at each boundary, updates the saved per-track best for that sector, and compares the active split with that best in the HUD. These sector bests are browser-local and are independent of the full-lap personal best.

## Current handling parameters

These are game tuning values, not measured telemetry from a real car:

- Vehicle mass: 800 kg; wheelbase: 3.55 m; yaw inertia: 1,520 kg·m².
- Front/rear static normal-load split: 48/52 percent.
- Front/rear cornering stiffness: 82/88 kN per radian.
- Dry circuit grip coefficient: 1.62; shoulders and off-track terrain reduce grip.
- Steering lock falls with speed from a maximum of 0.43 radians; yaw rate uses 1.15/s exponential damping, increased slightly off road.
- Peak engine power: 690 kW, with a 12,400 rpm limiter.
- Service braking: 23 kN, nominal front/rear split 58/42; the handbrake applies additional rear braking.
- Aerodynamic downforce coefficient: 5.2 m²; drag area: 1.08 m².
- Automatic transmission shifts at approximately 11,750 rpm up and 5,700 rpm down. Shift/Control switches into manual mode; T returns to automatic.
- Brake bias is adjustable from 50 to 70 percent front; the default remains 58 percent front.
- Aero load is adjustable from 65 to 135 percent and scales both downforce and induced drag.
- Soft, medium, hard, and wet tire presets use different grip and wear rates. Tire condition falls faster with slip and off-track driving and reduces available grip down to a 45 percent condition floor.

The model treats front and rear axles as combined tire-force groups. Tire wear is a simple slip-based condition value, without temperature or per-wheel damage; wet tires are a lower-grip compound on the currently dry track, with no rain model. It does not yet simulate individual wheel suspension, differential behavior, weather, or validated real-car setup data. Car contact is a lightweight arcade response, not a detailed chassis or damage simulation. Both circuits use authored approximations rather than survey-grade geometry. The Suzuka route keeps the signature esses, hairpin, 130R, chicane, and crossover character in a schematic figure-eight path; it is deliberately identified as approximate in the garage and circuit panel.

## Rendering and performance

Graphics quality can be set to Auto, Low, Medium, or High in the setup panel. Graphics changes renderer pixel ratio and environment density, leaving fixed-step physics unchanged. Auto samples frame rate every 2.5 seconds; below 43 FPS it lowers resolution and scenery density, and above 57 FPS it restores detail gradually. Low uses fewer trees, rocks, distance posts, and mountains and caps pixel ratio at 0.75; Medium uses about three quarters of trees, most rocks, and a reduced mountain ring while capping pixel ratio at 1.0; High draws the full authored environment and uses the device ratio up to 1.4. The selected mode is saved in browser storage.

The cockpit camera shows a modeled steering wheel, shift controls, and a small canvas-driven speed/gear/RPM display. Instrument texture updates are limited to about 7.5 Hz and only run in cockpit view.

The scene reuses geometries, instances trees, rocks, and 1,600 alternating curb tiles in two draw calls, limits device pixel ratio to 1.4, and uses a 72 by 72 vertex terrain mesh. Track projection checks 57 nearby segments per physics step and searches the full 1,024-segment circuit only after a large off-track excursion. Staying near the previous projection prevents progress jumps at the schematic Suzuka crossover. Per-object LOD and shadow quality controls are not implemented; shadow maps are disabled across all graphics modes.

## Build and deploy

- `npm run build` runs the TypeScript check and Vite production build.
- GitHub Actions deploys the `main` branch to GitHub Pages after a successful build.
- GitHub Pages serves only the single-player client. Multiplayer, accounts, career records, and leaderboards need a separately hosted server and persistent database; they are not implemented.

