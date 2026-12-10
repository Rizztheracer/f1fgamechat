import './style.css';
import { Scene } from './scene';
import { Vehicle } from './vehicle';
import { trackLength } from './track';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <canvas id="world" aria-label="Project Apex low-poly racing game"></canvas>
  <div class="shade"></div>
  <header class="topbar"><div class="brand"><span class="brand-icon">A</span><span>APEX<span class="brand-sub">MOTORSPORT</span></span></div><div class="track-chip"><i></i> MONZA <span>/</span> ITALY</div><button class="pause-btn" id="pause" aria-label="Pause race">Ⅱ</button></header>
  <section class="menu-card" id="menu">
    <div class="kicker"><span>01</span> &nbsp; FORMULA SERIES &nbsp;·&nbsp; PRACTICE</div>
    <h1>PROJECT<br><em>APEX</em></h1>
    <p class="intro">Find your line. Carry the speed.<br>Welcome to Monza.</p>
    <div class="quick-stats"><div><strong>${(trackLength / 1000).toFixed(2)}</strong><span>KM / LAP</span></div><div><strong>11</strong><span>CORNERS</span></div><div><strong>DRY</strong><span>TRACK</span></div></div>
    <button class="play-button" id="drive"><span>DRIVE MONZA</span><b>↗</b></button>
    <div class="menu-actions"><button id="camera-btn">CAMERA <span>CHASE</span></button><button id="settings-btn">SETTINGS <span>LOW</span></button></div>
    <div class="car-label"><span class="car-dot"></span><span><b>APX-26</b><small>OPEN-WHEEL FORMULA</small></span><strong>01</strong></div>
  </section>
  <section class="notes-card"><div class="notes-head"><span>TRACK NOTES</span><b>ROUND 01</b></div><h2>TEMPLE OF<br>SPEED</h2><div class="note-row"><span>BEST TIME</span><strong id="best">—:—.———</strong></div><div class="note-row"><span>SESSION</span><strong>PRACTICE</strong></div><div class="track-meter"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="corner-label">START / FINISH <span>·</span> CURVA GRANDE</div></section>
  <section class="race-hud" id="hud"><div class="hud-top"><div class="lap-box"><span>LAP</span><b id="lap">01</b><small>/ ∞</small></div><div class="timer-box"><span>TIME</span><b id="time">00:00.000</b></div><div class="hud-track">MONZA <i>·</i> PRACTICE</div></div><div class="speed-box"><strong id="speed">000</strong><span>KM/H</span><div class="gear-box">GEAR <b id="gear">1</b></div></div><div class="rpm-box"><div><span>ENGINE RPM</span><b id="rpm">1000</b></div><div class="rpm-track"><i id="rpmbar"></i></div></div><div class="inputs"><span>THR</span><i><b id="throttle"></b></i><span>BRK</span><i><b id="brake"></b></i></div><div class="sector-pill" id="sector">SECTOR 01</div><div class="bottom-hint"><kbd>W</kbd> THROTTLE &nbsp;<kbd>A</kbd><kbd>D</kbd> STEER &nbsp;<kbd>S</kbd> BRAKE <span>·</span> <kbd>C</kbd> CAMERA <span>·</span> <kbd>R</kbd> RESET</div></section>
  <div class="toast" id="toast">SESSION PAUSED</div>
  <div class="settings-pop" id="settings"><b>DRIVING SETTINGS</b><span>GRAPHICS PRESET <strong>LOW</strong></span><span>ASSISTS <strong>OFF</strong></span><button id="close-settings">DONE</button></div>`;

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const scene = new Scene(canvas);
const car = new Vehicle();
const keys = new Set<string>();
let previous = performance.now(), accumulator = 0, elapsed = 0, running = false, lap = 1, best = Infinity, lapStart = 0;
const fixed = 1 / 120;
const $ = (id: string) => document.getElementById(id)!;
const format = (seconds: number) => { const m = Math.floor(seconds / 60), s = seconds % 60; return `${String(m).padStart(2,'0')}:${s.toFixed(3).padStart(6,'0')}`; };
const togglePause = () => { running = !running; $('menu').classList.toggle('hidden', running); $('hud').classList.toggle('active', running); $('toast').classList.toggle('show', !running && elapsed > 1); };
const switchCamera = () => { scene.toggleCamera(); const label = $('camera-btn').querySelector('span')!; label.textContent = scene.cameraName; };
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key)) event.preventDefault();
  keys.add(key);
  if (!event.repeat && key === 'c') switchCamera();
  if (!event.repeat && key === 'r') car.reset();
  if (!event.repeat && key === 'escape') togglePause();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
$('drive').addEventListener('click', () => { running = true; $('menu').classList.add('hidden'); $('hud').classList.add('active'); $('toast').classList.remove('show'); });
$('pause').addEventListener('click', togglePause);
$('camera-btn').addEventListener('click', switchCamera);
$('settings-btn').addEventListener('click', () => $('settings').classList.add('show'));
$('close-settings').addEventListener('click', () => $('settings').classList.remove('show'));

function frame(now: number) {
  const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
  if (running) {
    accumulator += dt;
    while (accumulator >= fixed) {
      if (car.step(fixed, keys)) { const lapTime = elapsed - lapStart; $('best').textContent = format(Math.min(best, lapTime)); best = Math.min(best, lapTime); lap++; lapStart = elapsed; $('lap').textContent = String(lap).padStart(2, '0'); }
      elapsed += fixed; accumulator -= fixed;
    }
  }
  scene.render(car);
  $('time').textContent = format(elapsed - lapStart);
  $('speed').textContent = String(Math.round(Math.abs(car.speed) * 3.6)).padStart(3, '0');
  $('gear').textContent = String(car.gear);
  $('rpm').textContent = String(Math.round(car.rpm)).padStart(4, '0');
  $('rpmbar').style.width = `${Math.min(car.rpm / 12_000 * 100, 100)}%`;
  $('throttle').style.height = `${car.throttle * 100}%`; $('brake').style.height = `${car.brake * 100}%`;
  const sector = Math.floor((car.distance / trackLength) * 3) + 1; $('sector').textContent = `SECTOR 0${Math.min(sector, 3)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
