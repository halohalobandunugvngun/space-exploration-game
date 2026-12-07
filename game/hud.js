// hud.js — everything the pilot reads: gauges, the mission log and the minimap.
// The log is the game's memory: every discovery lands there with a mission time.
import { WORLD_W, WORLD_H } from './world.js';

export function makeLog() {
  return [];
}

export function logEntry(log, time, text) {
  const mm = String(Math.floor(time / 60)).padStart(2, '0');
  const ss = String(Math.floor(time % 60)).padStart(2, '0');
  log.push({ time: `${mm}:${ss}`, text });
  if (log.length > 40) log.shift();
}

export function renderLog(el, log) {
  const shown = log.slice(-6);
  el.innerHTML = shown
    .map((e) => `<div class="log-line"><span class="log-time">${e.time}</span> ${escapeHtml(e.text)}</div>`)
    .join('');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderGauges(els, ship, state) {
  setBar(els.fuelBar, ship.fuel);
  setBar(els.hullBar, ship.hull);
  els.fuelText.textContent = `${Math.round(ship.fuel)}%`;
  els.hullText.textContent = `${Math.round(ship.hull)}%`;
  els.dataText.textContent = `${ship.data}`;
  els.oreText.textContent = `${ship.ore}`;
  els.creditText.textContent = `${ship.credits}`;
  const t = state.time;
  els.clockText.textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  els.surveyText.textContent = `${state.surveyed} / ${state.total}`;
}

function setBar(el, value) {
  el.style.width = `${Math.max(0, Math.min(100, value))}%`;
  el.classList.toggle('low', value < 25);
}

export function drawMinimap(canvas, world, ship) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8, 14, 30, 0.85)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.25)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  for (const p of world.planets) {
    ctx.fillStyle = p.scanned ? p.color : 'rgba(200, 210, 230, 0.55)';
    ctx.beginPath();
    ctx.arc(p.x * sx, p.y * sy, p.scanned ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c084fc';
  ctx.beginPath();
  ctx.arc(world.anomaly.x * sx, world.anomaly.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd27d';
  ctx.beginPath();
  ctx.arc(world.sun.x * sx, world.sun.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  // The ship, always on top, with a white ring so it never hides.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ship.x * sx, ship.y * sy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ship.x * sx, ship.y * sy, 6, 0, Math.PI * 2);
  ctx.stroke();
}
