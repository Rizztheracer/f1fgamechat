import './style.css';
import { Scene } from './scene';
import { Vehicle } from './vehicle';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <canvas id="world" aria-label="Project Apex racing game"></canvas>
  <header class="topbar"><div class="brand"><span class="mark">A</span><span>PROJECT <b>APEX</b></span></div><div class="session"><span class="live-dot"></span> SOLO SESSION <i>·</i> ITALY <i>·</i> LOW</div><button class="icon-button" id="pause" aria-label="Pause">Ⅱ</button></header>
  <aside class="left-rail"><div class="eyebrow">CIRCUIT / 01</div><h1>MONZA</h1><div class="subtitle">AUTODROMO NAZIONALE</div><div class="rule"></div><div class="rail-stat"><span>SESSION</span><strong>PRACTICE</strong></div><div class="rail-stat"><span>CONDITIONS</span><strong><i class="sun">◉</i> CLEAR <small>22°C</small></strong></div><div class="rail-stat"><span>CAR</span><strong>APX-26 <small>FORMULA</small></strong></div><div class="key-hint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>DRIVE</span></div><div class="key-hint"><kbd>C</kbd><span>CAMERA</span><kbd>R</kbd><span>RESET</span></div></aside>
  <div class="lap-card"><div class="eyebrow">CURRENT LAP</div><div id="lap">01</div><div class="lap-divider"></div><div class="eyebrow">BEST LAP <b id="best">—:—.———</b></div></div>
  <div class="timing"><div><span class="eyebrow">LAP TIME</span><strong id="time">00:00.000</strong></div><div><span class="eyebrow">LAST LAP</span><strong id="last">—:—.———</strong></div><div class="sector"><span class="eyebrow">SECTOR</span><strong id="sector">S1</strong></div></div>
  <div class="telemetry"><div class="speed"><strong id="speed">000</strong><span>KM/H</span></div><div class="gear"><span>GEAR</span><b id="gear">N</b></div><div class="rpm"><div class="rpm-head"><span>ENGINE RPM</span><b id="rpm">0</b></div><div class="rpm-track"><i id="rpmbar"></i></div></div><div class="pedals"><span>THR</span><i id="throttle"></i><span>BRK</span><i id="brake"></i></div></div>
  <div class="camera-tag" id="camera">CHASE CAM <span>·</span> C</div>
  <div class="toast" id="toast">SESSION PAUSED</div>`;

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const ctx = canvas.getContext('2d')!;
const scene = new Scene(canvas, ctx);
const car = new Vehicle();
const keys = new Set<string>();
let last = performance.now(), accumulator = 0, elapsed = 0, running = true, lap = 1, best = Infinity, lapStart = 0;
const fixed = 1 / 120;
const $ = (id: string) => document.getElementById(id)!;
const format = (seconds: number) => { const m = Math.floor(seconds / 60), s = seconds % 60; return `${String(m).padStart(2,'0')}:${s.toFixed(3).padStart(6,'0')}`; };
const setPaused = (paused: boolean) => { running = !paused; $('toast').classList.toggle('show', paused); };
window.addEventListener('keydown', (e) => { const k=e.key.toLowerCase(); if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault(); keys.add(k); if(k==='c'&&!e.repeat){scene.toggleCamera();$('camera').innerHTML=`${scene.cockpit?'COCKPIT':'CHASE'} CAM <span>·</span> C`;} if(k==='r'&&!e.repeat){car.reset();} if(k==='escape'&&!e.repeat)setPaused(running); });
window.addEventListener('keyup',(e)=>keys.delete(e.key.toLowerCase()));
$('pause').addEventListener('click',()=>setPaused(running));
function frame(now:number){const dt=Math.min((now-last)/1000,.05); last=now; if(running){accumulator+=dt;while(accumulator>=fixed){const crossed=car.step(fixed,keys);elapsed+=fixed;if(crossed){const lapTime=elapsed-lapStart; $('last').textContent=format(lapTime);if(lapTime<best){best=lapTime;$('best').textContent=format(best);}lap++;lapStart=elapsed;$('lap').textContent=String(lap).padStart(2,'0');}accumulator-=fixed;}} scene.render(car,dt); const t=elapsed-lapStart; $('time').textContent=format(t); $('speed').textContent=String(Math.round(Math.abs(car.speed)*3.6)).padStart(3,'0'); $('gear').textContent=car.gear?String(car.gear):'N'; $('rpm').textContent=String(Math.round(car.rpm)).padStart(4,'0'); $('rpmbar').style.width=`${Math.min(car.rpm/12000*100,100)}%`; $('throttle').style.height=`${car.throttle*100}%`; $('brake').style.height=`${car.brake*100}%`; $('sector').textContent=car.progress<.33?'S1':car.progress<.67?'S2':'S3'; requestAnimationFrame(frame); }
requestAnimationFrame(frame);
