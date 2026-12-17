import './style.css';
import { Scene, type GraphicsQuality } from './scene';
import { Vehicle, type CarSetup, type TireCompound } from './vehicle';
import { EngineAudio } from './audio';
import { ComputerDriver } from './ai';
import { resolveVehicleContacts } from './collision';
import { trackCorners, trackCountry, trackCurve, trackId, trackLength, trackName } from './track';

type SessionMode = 'menu' | 'countdown' | 'racing' | 'paused' | 'results';
type GhostSample = { time: number; x: number; y: number; z: number; heading: number };

const format = (seconds: number) => {
  const safe = Math.max(0, seconds), minutes = Math.floor(safe / 60), rest = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(3).padStart(6, '0')}`;
};
const bestKey = `apex-best-lap:${trackId}`;
const ghostKey = `apex-best-ghost:${trackId}`;
const sectorKey = `apex-best-sectors:${trackId}`;
type SectorTimes = [number | null, number | null, number | null];
const savedBestSectors = (): SectorTimes => {
  try {
    const saved = JSON.parse(localStorage.getItem(sectorKey) || '[]') as unknown;
    if (!Array.isArray(saved)) return [null, null, null];
    return [0, 1, 2].map((index) => Number.isFinite(saved[index]) && saved[index] > 0 ? saved[index] : null) as SectorTimes;
  } catch { return [null, null, null]; }
};
const savedBest = () => {
  try { const value = Number(localStorage.getItem(bestKey) ?? (trackId === 'monza' ? localStorage.getItem('apex-best-lap') : null)); return Number.isFinite(value) && value > 0 ? value : Infinity; }
  catch { return Infinity; }
};
const savedSetup = (): CarSetup => {
  try {
    const saved = JSON.parse(localStorage.getItem('apex-car-setup') || '{}') as Partial<CarSetup>;
    const tireCompound: TireCompound = ['soft', 'medium', 'hard', 'wet'].includes(saved.tireCompound || '') ? saved.tireCompound as TireCompound : 'medium';
    return { tireCompound, brakeBias: Number.isFinite(saved.brakeBias) ? Math.max(0.5, Math.min(0.7, saved.brakeBias!)) : 0.58, aero: Number.isFinite(saved.aero) ? Math.max(0.65, Math.min(1.35, saved.aero!)) : 1, fuelLoadKg: Number.isFinite(saved.fuelLoadKg) ? Math.max(12, Math.min(65, saved.fuelLoadKg!)) : 32 };
  } catch { return { tireCompound: 'medium', brakeBias: 0.58, aero: 1, fuelLoadKg: 32 }; }
};
const setup = savedSetup();
type RaceDifficulty = 'casual' | 'standard' | 'expert';
const savedRaceOptions = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('apex-race-options') || '{}') as { laps?: number; difficulty?: string };
    return {
      laps: [3, 5, 10].includes(saved.laps ?? 0) ? saved.laps! : 3,
      difficulty: (['casual', 'standard', 'expert'].includes(saved.difficulty || '') ? saved.difficulty : 'standard') as RaceDifficulty,
    };
  } catch { return { laps: 3, difficulty: 'standard' as RaceDifficulty }; }
};
const raceOptions = savedRaceOptions();
const racePace: Record<RaceDifficulty, number> = { casual: 0.9, standard: 1, expert: 1.08 };
const savedGraphicsQuality = (): GraphicsQuality => {
  try {
    const saved = localStorage.getItem('apex-graphics-quality');
    return saved === 'low' || saved === 'medium' || saved === 'high' ? saved : 'auto';
  } catch { return 'auto'; }
};
const graphicsQuality = savedGraphicsQuality();

const mapSamples = Array.from({ length: 180 }, (_, i) => trackCurve.getPointAt(i / 180));
const mapBounds = mapSamples.reduce((b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minZ: Math.min(b.minZ, p.z), maxZ: Math.max(b.maxZ, p.z) }), { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
const toMap = (x: number, z: number) => ({
  x: 8 + (x - mapBounds.minX) / (mapBounds.maxX - mapBounds.minX) * 164,
  y: 8 + (mapBounds.maxZ - z) / (mapBounds.maxZ - mapBounds.minZ) * 84,
});
const trackPath = mapSamples.map((p, i) => {
  const point = toMap(p.x, p.z);
  return `${i ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
}).join(' ') + ' Z';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <canvas id="world" aria-label="Project Apex low-poly racing game"></canvas>
  <div class="shade"></div>
  <header class="topbar"><div class="brand"><span class="brand-icon">A</span><span>APEX<span class="brand-sub">MOTORSPORT</span></span></div><div class="track-chip"><i></i> ${trackName} <span>/</span> ${trackCountry}</div><button class="pause-btn" id="pause" aria-label="Pause race">Ⅱ</button></header>
  <section class="menu-card" id="menu">
    <div class="kicker"><span>01</span> &nbsp; FORMULA SERIES &nbsp;·&nbsp; TIME TRIAL</div>
    <h1>PROJECT<br><em>APEX</em></h1>
    <p class="intro">Brake late. Find your line.<br>Make every lap count at ${trackName.replace('*', '') }.</p>
    <div class="quick-stats"><div><strong>${(trackLength / 1000).toFixed(2)}</strong><span>KM / LAP</span></div><div><strong>${trackCorners}</strong><span>CORNERS</span></div><div><strong>5</strong><span>CAR FIELD</span></div></div>
    <button class="play-button" id="quick-race"><span>START QUICK RACE · ${raceOptions.laps} LAPS</span><b>↗</b></button><button class="secondary-button menu-time-trial" id="time-trial">PRACTICE / TIME TRIAL</button>
    <div class="menu-actions"><button id="camera-btn">CAMERA <span>CHASE</span></button><button id="settings-btn">SETUP <span>CAR + CONTROLS</span></button></div>
    <div class="car-label"><span class="car-dot"></span><span><b>APX-26</b><small>OPEN-WHEEL FORMULA</small></span><strong>01</strong></div>
  </section>
  <section class="notes-card"><div class="notes-head"><span>${trackName.replace('*', '')} CIRCUIT${trackId === 'suzuka' ? ' · APPROX.' : ''}</span><b>ROUND 01</b></div><div class="track-map-wrap"><svg class="track-map" viewBox="0 0 180 100" role="img" aria-label="${trackName.replace('*', '')} circuit map"><path class="map-shadow" d="${trackPath}"/><path class="map-line" d="${trackPath}"/><circle id="map-marker" r="3.2" cx="8" cy="8"/></svg></div><div class="note-row"><span>PERSONAL BEST</span><strong id="best">—:—.———</strong></div><div class="note-row"><span>SESSION</span><strong>TIME TRIAL</strong></div><div class="corner-label">${trackId === 'suzuka' ? 'SCHEMATIC LAYOUT · FIGURE EIGHT' : 'START / FINISH · CURVA GRANDE'}</div></section>
  <section class="race-hud" id="hud"><div class="hud-top"><div class="position-box"><span>POSITION</span><b id="position">1 / 1</b></div><div class="lap-box"><span>LAP</span><b id="lap">01</b><small id="lap-count">/ ∞</small></div><div class="timer-box"><span>TIME</span><b id="time">00:00.000</b></div><div class="hud-track">${trackName.replace('*', '')} <i>·</i> <span id="session-label">TIME TRIAL</span></div></div><div class="speed-box"><strong id="speed">000</strong><span>KM/H</span><div class="gear-box">GEAR <b id="gear">1</b><small id="transmission">AUTO</small></div></div><div class="rpm-box"><div><span>ENGINE RPM</span><b id="rpm">1050</b></div><div class="rpm-track"><i id="rpmbar"></i></div></div><div class="inputs"><span>THR</span><i><b id="throttle"></b></i><span>BRK</span><i><b id="brake"></b></i></div><div class="fuel-box"><div><span>FUEL</span><strong id="fuel-hud">32.0 KG</strong></div><i><b id="fuelbar"></b></i></div><div class="slip-box">TIRE SLIP <b id="slip">F 0° · R 0°</b><small>TYRES <b id="tire-readout">MEDIUM · 100%</b></small></div><div class="sector-pill"><span id="sector-label">SECTOR 01</span><b id="sector-time">00:00.000</b><small id="sector-best">PB —:—.———</small></div><div class="bottom-hint"><kbd>W</kbd> THROTTLE &nbsp;<kbd>A</kbd><kbd>D</kbd> STEER &nbsp;<kbd>S</kbd> BRAKE/REVERSE &nbsp;<kbd>SPACE</kbd> HANDBRAKE <span>·</span> <kbd>E</kbd> PIT SERVICE <span>·</span> <kbd>SHIFT</kbd>/<kbd>CTRL</kbd> GEAR <span>·</span> <kbd>C</kbd> CAMERA <span>·</span> <kbd>G</kbd> GHOST</div></section>
  <div class="countdown" id="countdown" aria-live="assertive"></div>
  <div class="pause-overlay" id="pause-overlay"><div class="pause-card"><span class="kicker">SESSION PAUSED</span><h2>TAKE A BREATHER</h2><button class="play-button" id="resume"><span>RESUME DRIVE</span><b>▶</b></button><button class="secondary-button" id="restart">RESTART SESSION</button><button class="secondary-button" id="return-menu">RETURN TO GARAGE</button></div></div>
  <div class="pause-overlay" id="results-overlay"><div class="pause-card results-card"><span class="kicker">${trackName.replace('*', '')} · RACE COMPLETE</span><h2 id="result-heading">RACE RESULTS</h2><div id="result-list" class="result-list"></div><button class="play-button" id="race-again"><span>RACE AGAIN</span><b>↗</b></button><button class="secondary-button" id="results-garage">RETURN TO GARAGE</button></div></div>
  <div class="toast" id="toast">LAP COMPLETE</div><div class="pit-prompt" id="pit-prompt" aria-live="polite"></div>
  <div class="settings-pop" id="settings"><b>CAR SETUP &amp; CONTROLS</b><label class="setup-field">GRAPHICS QUALITY<select id="graphics-quality"><option value="auto" ${graphicsQuality === 'auto' ? 'selected' : ''}>AUTO · ADAPT TO PERFORMANCE</option><option value="low" ${graphicsQuality === 'low' ? 'selected' : ''}>LOW · CHROMEBOOK FRIENDLY</option><option value="medium" ${graphicsQuality === 'medium' ? 'selected' : ''}>MEDIUM</option><option value="high" ${graphicsQuality === 'high' ? 'selected' : ''}>HIGH</option></select></label><div class="setup-note">Auto adjusts resolution and scenery density to keep the game responsive. Physics is unchanged by graphics quality.</div><label class="setup-field">TIRE COMPOUND<select id="tire-compound"><option value="soft" ${setup.tireCompound === 'soft' ? 'selected' : ''}>SOFT · MAXIMUM GRIP / FAST WEAR</option><option value="medium" ${setup.tireCompound === 'medium' ? 'selected' : ''}>MEDIUM · BALANCED</option><option value="hard" ${setup.tireCompound === 'hard' ? 'selected' : ''}>HARD · LONG LIFE / LESS GRIP</option><option value="wet" ${setup.tireCompound === 'wet' ? 'selected' : ''}>WET · REDUCED DRY GRIP</option></select></label><label class="setup-field">BRAKE BIAS <span id="bias-readout">${Math.round(setup.brakeBias * 100)}% FRONT</span><input id="brake-bias" type="range" min="50" max="70" value="${Math.round(setup.brakeBias * 100)}"></label><label class="setup-field">AERO LOAD <span id="aero-readout">${Math.round(setup.aero * 100)}%</span><input id="aero-level" type="range" min="65" max="135" value="${Math.round(setup.aero * 100)}"></label><div class="setup-note">More aero adds high-speed grip and drag. Rearward brake bias can make the car rotate under braking.</div><label class="setup-field">START FUEL <span id="fuel-setting-value">${setup.fuelLoadKg} KG</span><input id="fuel-load" type="range" min="12" max="65" step="1" value="${setup.fuelLoadKg}"></label><div class="setup-note">More fuel adds mass and range. Pit service restores the selected fuel load and tires.</div><b>CIRCUIT</b><label class="setup-field">CHOOSE TRACK<select id="track-select"><option value="monza" ${trackId === 'monza' ? 'selected' : ''}>MONZA · ITALY</option><option value="suzuka" ${trackId === 'suzuka' ? 'selected' : ''}>SUZUKA* · JAPAN · SCHEMATIC</option></select></label><div class="setup-note">* Suzuka is an authored approximation, not surveyed track geometry. Changing circuit reloads the game.</div><b>RACE OPTIONS</b><label class="setup-field">RACE LENGTH<select id="race-length"><option value="3" ${raceOptions.laps === 3 ? 'selected' : ''}>3 LAPS · SPRINT</option><option value="5" ${raceOptions.laps === 5 ? 'selected' : ''}>5 LAPS · FEATURE</option><option value="10" ${raceOptions.laps === 10 ? 'selected' : ''}>10 LAPS · LONG RACE</option></select></label><label class="setup-field">AI PACE<select id="ai-difficulty"><option value="casual" ${raceOptions.difficulty === 'casual' ? 'selected' : ''}>CASUAL</option><option value="standard" ${raceOptions.difficulty === 'standard' ? 'selected' : ''}>STANDARD</option><option value="expert" ${raceOptions.difficulty === 'expert' ? 'selected' : ''}>EXPERT</option></select></label><div class="setup-note">Race options are saved in this browser and apply to the next quick race.</div><b>DRIVING CONTROLS</b><span><strong>W / ↑</strong> ACCELERATE</span><span><strong>S / ↓</strong> BRAKE · HOLD TO REVERSE</span><span><strong>A/D · ←/→</strong> STEER THE CAR</span><span><strong>SPACE</strong> HANDBRAKE</span><span><strong>E</strong> PIT SERVICE · HOLD 5 SECONDS</span><span><strong>GAMEPAD</strong> LEFT STICK · RT THROTTLE · LT BRAKE · A HANDBRAKE</span><span><strong>SHIFT / CTRL</strong> MANUAL UP / DOWN SHIFT</span><span><strong>T</strong> RETURN TO AUTO SHIFT</span><span><strong>C</strong> CHANGE CAMERA</span><span><strong>G</strong> TOGGLE PERSONAL-BEST GHOST</span><span><strong>R</strong> RESTART SESSION</span><button id="sound-toggle" class="sound-toggle">ENGINE SOUND: ON</button><button id="close-settings">GOT IT</button></div>
  <div class="touch-controls" id="touch-controls" aria-label="Touch driving controls"><button data-key="a" aria-label="Steer left">◀</button><button data-key="d" aria-label="Steer right">▶</button><span></span><button data-key="s" aria-label="Brake and reverse">▼</button><button data-key="w" aria-label="Accelerate">▲</button></div>`;

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const scene = new Scene(canvas);
scene.setGraphicsQuality(graphicsQuality);
const car = new Vehicle();
car.setSetup(setup);
const sound = new EngineAudio();
const keys = new Set<string>();
let previous = performance.now(), accumulator = 0, elapsed = 0, mode: SessionMode = 'menu', pausedMode: SessionMode = 'racing', countdownTime = 5.8;
let lap = 1, lapStart = 0, best = savedBest(), toastTimeout = 0, quickRace = false;
let raceLaps = raceOptions.laps;
let rivals: ComputerDriver[] = [];
let bestSectors = savedBestSectors();
let sectorIndex = 0, sectorStartElapsed = 0;
let activeTrace: GhostSample[] = [], traceSampledAt = 0, ghostIndex = 0, ghostEnabled = true;
let bestTrace: GhostSample[] = [];
try {
  const stored = JSON.parse(localStorage.getItem(ghostKey) ?? (trackId === 'monza' ? localStorage.getItem('apex-best-ghost') : null) ?? '[]') as unknown;
  if (Array.isArray(stored) && stored.every((p) => p && Number.isFinite(p.time) && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Number.isFinite(p.heading))) bestTrace = stored as GhostSample[];
} catch { bestTrace = []; }
const fixed = 1 / 120;
const $ = (id: string) => document.getElementById(id)!;
const showBest = () => { $('best').textContent = Number.isFinite(best) ? format(best) : '—:—.———'; };
showBest();

function setMode(next: SessionMode) {
  mode = next;
  $('menu').classList.toggle('hidden', next !== 'menu');
  $('hud').classList.toggle('active', next === 'countdown' || next === 'racing' || next === 'paused');
  $('pause-overlay').classList.toggle('show', next === 'paused');
  $('results-overlay').classList.toggle('show', next === 'results');
  $('countdown').classList.toggle('show', next === 'countdown');
  if (next === 'menu') $('settings').classList.remove('show');
}
function startSession(withRivals = quickRace) {
  sound.start(); keys.clear(); quickRace = withRivals; raceLaps = raceOptions.laps; car.reset(); elapsed = 0; lap = 1; lapStart = 0; countdownTime = 5.8; activeTrace = []; traceSampledAt = 0; ghostIndex = 0; sectorIndex = 0; sectorStartElapsed = 0;
  rivals = quickRace ? [
    new ComputerDriver('A. Vega', 0.93 * racePace[raceOptions.difficulty], -5.4),
    new ComputerDriver('M. Vale', 0.98 * racePace[raceOptions.difficulty], -2.7),
    new ComputerDriver('K. Sato', 1.02 * racePace[raceOptions.difficulty], 2.7),
    new ComputerDriver('L. Costa', 1.06 * racePace[raceOptions.difficulty], 5.4),
  ] : [];
  $('lap').textContent = '01'; $('time').textContent = '00:00.000'; $('toast').classList.remove('show');
  $('lap-count').textContent = quickRace ? `/ ${raceLaps}` : '/ ∞';
  $('position').textContent = quickRace ? '5 / 5' : '1 / 1';
  $('session-label').textContent = quickRace ? 'QUICK RACE' : 'TIME TRIAL';
  setMode('countdown');
}
function pauseSession() {
  if (mode === 'paused') { setMode(pausedMode); return; }
  if (mode !== 'racing' && mode !== 'countdown') return;
  pausedMode = mode; keys.clear(); setMode('paused');
}
function returnToGarage() { keys.clear(); car.reset(); rivals = []; setMode('menu'); }

const switchCamera = () => {
  scene.toggleCamera();
  $('camera-btn').querySelector('span')!.textContent = scene.cameraName;
};
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key);
  if (!event.repeat && key === 'c') switchCamera();
  if (!event.repeat && key === 'g') ghostEnabled = !ghostEnabled;
  if (!event.repeat && key === 'shift') car.shiftUp();
  if (!event.repeat && key === 'control') car.shiftDown();
  if (!event.repeat && key === 't') car.selectAutomatic();
  if (!event.repeat && key === 'r' && mode !== 'menu') startSession();
  if (!event.repeat && key === 'escape') {
    if (mode === 'paused') setMode(pausedMode);
    else pauseSession();
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function driverInput() {
  const gamepad = Array.from(navigator.getGamepads?.() ?? []).find((pad): pad is Gamepad => Boolean(pad?.connected));
  if (!gamepad) return undefined;
  const axis = gamepad.axes[0] ?? 0;
  const steering = Math.abs(axis) < 0.12 ? 0 : Math.sign(axis) * (Math.abs(axis) - 0.12) / 0.88;
  const buttonValue = (index: number) => gamepad.buttons[index]?.value ?? (gamepad.buttons[index]?.pressed ? 1 : 0);
  return {
    steering: Math.max(-1, Math.min(1, steering + +(keys.has('d') || keys.has('arrowright')) - +(keys.has('a') || keys.has('arrowleft')))),
    throttle: Math.max(+(keys.has('w') || keys.has('arrowup')), buttonValue(7)),
    brake: Math.max(+(keys.has('s') || keys.has('arrowdown')), buttonValue(6)),
    handbrake: Math.max(+(keys.has(' ')), buttonValue(0)),
  };
}

document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((button) => {
  const key = button.dataset.key!;
  const press = (event: PointerEvent) => { event.preventDefault(); button.setPointerCapture(event.pointerId); keys.add(key); button.classList.add('pressed'); };
  const release = (event: PointerEvent) => { event.preventDefault(); keys.delete(key); button.classList.remove('pressed'); };
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
});

$('quick-race').addEventListener('click', () => startSession(true));
$('time-trial').addEventListener('click', () => startSession(false));
$('pause').addEventListener('click', pauseSession);
$('resume').addEventListener('click', () => setMode(pausedMode));
$('restart').addEventListener('click', () => startSession());
$('race-again').addEventListener('click', () => startSession(true));
$('results-garage').addEventListener('click', returnToGarage);
$('return-menu').addEventListener('click', returnToGarage);
$('camera-btn').addEventListener('click', switchCamera);
$('settings-btn').addEventListener('click', () => $('settings').classList.add('show'));
$('close-settings').addEventListener('click', () => $('settings').classList.remove('show'));
$('tire-compound').addEventListener('change', () => applySetup());
$('brake-bias').addEventListener('input', () => applySetup());
$('aero-level').addEventListener('input', () => applySetup());
$('graphics-quality').addEventListener('change', () => {
  const selected = ($('graphics-quality') as HTMLSelectElement).value as GraphicsQuality;
  scene.setGraphicsQuality(selected);
  try { localStorage.setItem('apex-graphics-quality', selected); } catch { /* Keep this session's setting. */ }
});
$('fuel-load').addEventListener('input', () => applySetup());
$('race-length').addEventListener('change', () => {
  raceOptions.laps = Number(($('race-length') as HTMLSelectElement).value);
  saveRaceOptions();
});
$('ai-difficulty').addEventListener('change', () => {
  raceOptions.difficulty = ($('ai-difficulty') as HTMLSelectElement).value as RaceDifficulty;
  saveRaceOptions();
});
$('track-select').addEventListener('change', () => {
  try {
    localStorage.setItem('apex-track-id', ($('track-select') as HTMLSelectElement).value);
    window.location.reload();
  } catch {
    $('toast').textContent = 'TRACK CHANGE NEEDS BROWSER STORAGE';
    $('toast').classList.add('show');
  }
});
function saveRaceOptions() {
  try { localStorage.setItem('apex-race-options', JSON.stringify(raceOptions)); } catch { /* Keep the selected options for this session. */ }
}
function applySetup() {
  setup.tireCompound = ($('tire-compound') as HTMLSelectElement).value as TireCompound;
  setup.brakeBias = Number(($('brake-bias') as HTMLInputElement).value) / 100;
  setup.aero = Number(($('aero-level') as HTMLInputElement).value) / 100;
  setup.fuelLoadKg = Number(($('fuel-load') as HTMLInputElement).value);
  car.setSetup(setup);
  $('bias-readout').textContent = `${Math.round(setup.brakeBias * 100)}% FRONT`;
  $('aero-readout').textContent = `${Math.round(setup.aero * 100)}%`;
  $('fuel-setting-value').textContent = `${setup.fuelLoadKg} KG`;
  try { localStorage.setItem('apex-car-setup', JSON.stringify(setup)); } catch { /* Keep this session's setup if storage is unavailable. */ }
}
$('sound-toggle').addEventListener('click', () => { const enabled = sound.toggle(); $('sound-toggle').textContent = `ENGINE SOUND: ${enabled ? 'ON' : 'OFF'}`; });

function finishLap() {
  const lapTime = elapsed - lapStart;
  if (lapTime > 0 && lapTime < best) {
    best = lapTime;
    bestTrace = activeTrace.slice();
    try { localStorage.setItem(bestKey, String(best)); localStorage.setItem(ghostKey, JSON.stringify(bestTrace)); } catch { /* Storage may be unavailable in private browsing. */ }
    showBest();
  }
  if (quickRace && lap === raceLaps) {
    $('toast').textContent = `FINISH · ${format(elapsed)}`;
    $('toast').classList.add('show');
    showRaceResults();
    setMode('results');
    return;
  }
  lap++;
  lapStart = elapsed;
  sectorIndex = 0; sectorStartElapsed = 0;
  activeTrace = [{ ...sampleCar(0) }]; traceSampledAt = 0; ghostIndex = 0;
  $('lap').textContent = String(lap).padStart(2, '0');
  $('toast').textContent = `LAP ${String(lap - 1).padStart(2, '0')} · ${format(lapTime)}`;
  $('toast').classList.add('show');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => $('toast').classList.remove('show'), 2400);
}

function completeSector(index: number, splitTime: number) {
  const currentBest = bestSectors[index];
  if (splitTime <= 0 || (currentBest !== null && splitTime >= currentBest)) return;
  bestSectors[index] = splitTime;
  try { localStorage.setItem(sectorKey, JSON.stringify(bestSectors)); } catch { /* Sector bests remain available for this session. */ }
}

function updateSectorHud() {
  const sectorNumber = Math.max(0, Math.min(2, Math.floor(car.distance / trackLength * 3)));
  const currentElapsed = Math.max(0, elapsed - lapStart - sectorStartElapsed);
  const sectorBest = bestSectors[sectorNumber];
  $('sector-label').textContent = `SECTOR 0${sectorNumber + 1}`;
  $('sector-time').textContent = format(currentElapsed);
  $('sector-best').textContent = sectorBest === null
    ? 'PB —:—.———'
    : `PB ${format(sectorBest)} · ${currentElapsed - sectorBest >= 0 ? '+' : ''}${(currentElapsed - sectorBest).toFixed(3)}s`;
}

function showRaceResults() {
  const playerProgress = raceLaps * trackLength;
  const order = [
    { name: 'YOU · APX-26', progress: playerProgress, time: elapsed, isPlayer: true },
    ...rivals.map((rival) => ({ name: rival.name, progress: rival.progress, time: rival.finishTime, isPlayer: false })),
  ].sort((a, b) => (b.progress - a.progress) || ((a.time ?? Infinity) - (b.time ?? Infinity)));
  const position = order.findIndex((entry) => entry.isPlayer) + 1;
  $('result-heading').textContent = `P${position} · ${position === 1 ? 'WINNER' : 'CLASSIFIED'}`;
  $('result-list').innerHTML = order.map((entry, index) => `<div class="result-row"><span><b>${String(index + 1).padStart(2, '0')}</b>${entry.name}</span><strong>${entry.isPlayer || entry.time !== null ? format(entry.time ?? 0) : `${Math.floor(entry.progress / trackLength)}/${raceLaps} LAPS`}</strong></div>`).join('');
}

function updateRacePosition() {
  if (!quickRace) { $('position').textContent = '1 / 1'; return; }
  const playerProgress = (lap - 1) * trackLength + car.distance;
  const position = 1 + rivals.filter((rival) => rival.progress >= playerProgress).length;
  $('position').textContent = `${position} / ${rivals.length + 1}`;
}

function sampleCar(time: number): GhostSample {
  const pose = car.pose;
  return { time, x: pose.position.x, y: pose.position.y, z: pose.position.z, heading: pose.heading };
}

function updateGhost() {
  if (mode !== 'racing' || quickRace || !ghostEnabled || bestTrace.length < 2) { scene.setGhostPose(null); return; }
  const time = elapsed - lapStart;
  if (time > bestTrace[bestTrace.length - 1].time) { scene.setGhostPose(null); return; }
  while (ghostIndex + 1 < bestTrace.length && bestTrace[ghostIndex + 1].time < time) ghostIndex++;
  const a = bestTrace[ghostIndex], b = bestTrace[Math.min(ghostIndex + 1, bestTrace.length - 1)];
  const amount = Math.max(0, Math.min(1, (time - a.time) / Math.max(0.001, b.time - a.time)));
  const headingDelta = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
  scene.setGhostPose({ x: a.x + (b.x - a.x) * amount, y: a.y + (b.y - a.y) * amount, z: a.z + (b.z - a.z) * amount, heading: a.heading + headingDelta * amount });
}

function frame(now: number) {
  const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
  if (mode === 'countdown') {
    countdownTime -= dt;
    $('countdown').textContent = countdownTime > 0.8 ? String(Math.ceil(countdownTime - 0.8)) : 'GO!';
    if (countdownTime <= 0) { setMode('racing'); activeTrace = [{ ...sampleCar(0) }]; traceSampledAt = 0; }
  } else if (mode === 'racing') {
    accumulator += dt;
    while (accumulator >= fixed) {
      const crossedLine = car.step(fixed, keys, driverInput());
      if (car.servicePitStop(fixed, keys.has('e'))) {
        $('toast').textContent = 'PIT SERVICE COMPLETE · FULL FUEL & FRESH TIRES';
        $('toast').classList.add('show');
        window.clearTimeout(toastTimeout);
        toastTimeout = window.setTimeout(() => $('toast').classList.remove('show'), 3200);
      }
      const field = quickRace ? [car, ...rivals.map((rival) => rival.vehicle)] : [];
      for (const rival of rivals) rival.step(fixed, elapsed, raceLaps, field.filter((vehicle) => vehicle !== rival.vehicle));
      if (quickRace) resolveVehicleContacts(field);
      elapsed += fixed;
      const currentSector = Math.max(0, Math.min(2, Math.floor(car.distance / trackLength * 3)));
      const sectorsCompleted = crossedLine ? 3 : currentSector;
      while (sectorIndex < sectorsCompleted) {
        completeSector(sectorIndex, elapsed - lapStart - sectorStartElapsed);
        sectorIndex++;
        sectorStartElapsed = elapsed - lapStart;
      }
      if (!crossedLine && currentSector < sectorIndex) {
        sectorIndex = currentSector;
        sectorStartElapsed = elapsed - lapStart;
      }
      const lapElapsed = elapsed - lapStart;
      if (lapElapsed - traceSampledAt >= 0.1 || crossedLine) { activeTrace.push(sampleCar(lapElapsed)); traceSampledAt = lapElapsed; }
      if (crossedLine) {
        const finishedFinalLap = quickRace && lap === raceLaps;
        finishLap();
        if (finishedFinalLap) { accumulator = 0; break; }
      }
      accumulator -= fixed;
    }
  }

  scene.setStartLights(mode === 'countdown' ? (countdownTime > 0.8 ? Math.ceil(countdownTime - 0.8) : 0) : null);
  updateGhost();
  scene.render(car, rivals.map((rival) => rival.vehicle));
  updateRacePosition();
  $('time').textContent = format(elapsed - lapStart);
  $('speed').textContent = String(Math.round(Math.abs(car.speed) * 3.6)).padStart(3, '0');
  $('gear').textContent = String(car.gear);
  $('transmission').textContent = car.transmissionMode;
  $('rpm').textContent = String(Math.round(car.rpm)).padStart(4, '0');
  $('rpmbar').style.width = `${Math.min(car.rpm / 12_000 * 100, 100)}%`;
  $('throttle').style.height = `${car.throttle * 100}%`;
  $('brake').style.height = `${Math.max(car.brake, car.handbrake) * 100}%`;
  $('fuel-hud').textContent = `${car.fuelKg.toFixed(1)} KG`;
  $('fuelbar').style.width = `${Math.max(0, Math.min(100, car.fuelFraction * 100))}%`;
  $('pit-prompt').textContent = car.pitPrompt;
  $('pit-prompt').classList.toggle('show', Boolean(car.pitPrompt));
  $('slip').textContent = `F ${Math.round(Math.abs(car.frontSlip) * 57.3)}° · R ${Math.round(Math.abs(car.rearSlip) * 57.3)}°`;
  $('tire-readout').textContent = `${car.setup.tireCompound.toUpperCase()} · ${Math.round(car.tireCondition * 100)}%`;
  updateSectorHud();
  const marker = $('map-marker');
  const markerPoint = toMap(car.pose.position.x, car.pose.position.z);
  marker.setAttribute('cx', markerPoint.x.toFixed(1)); marker.setAttribute('cy', markerPoint.y.toFixed(1));
  sound.update(car.rpm, car.speed, car.throttle, mode === 'countdown' || mode === 'racing');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

