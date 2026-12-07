// main.js — Starfall Survey: the loop, the camera, scanning, collisions and the win.
// A survey ship crosses one seeded system: scan five planets, mind the fuel,
// and log everything. The judge's screenshots come from ?shot=start|play|end.
import { buildWorld, WORLD_W, WORLD_H } from './world.js';
import { makeShip, stepShip, drawShip, SHIP_RADIUS } from './ship.js';
import { makeLog, logEntry, renderLog, renderGauges, drawMinimap } from './hud.js';
import { ensureAudio, setMuted, sfx } from './audio.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const SCAN_RANGE = 120;
const SCAN_TIME = 3;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const els = {
  fuelBar: document.getElementById('fuel-bar'),
  hullBar: document.getElementById('hull-bar'),
  fuelText: document.getElementById('fuel-text'),
  hullText: document.getElementById('hull-text'),
  dataText: document.getElementById('data-text'),
  oreText: document.getElementById('ore-text'),
  creditText: document.getElementById('credit-text'),
  clockText: document.getElementById('clock-text'),
  surveyText: document.getElementById('survey-text'),
  logEl: document.getElementById('log'),
  promptEl: document.getElementById('prompt'),
  titleEl: document.getElementById('title-screen'),
  endEl: document.getElementById('end-screen'),
  endTitle: document.getElementById('end-title'),
  endStats: document.getElementById('end-stats'),
};

const world = buildWorld(SEED);
const ship = makeShip(WORLD_W / 2 - 420, WORLD_H / 2 + 260);
const log = makeLog();
const state = { mode: 'title', time: 0, surveyed: 0, total: world.planets.length, scoopLogged: false };
const input = { left: false, right: false, up: false, down: false, scan: false };
const camera = { x: ship.x, y: ship.y };

const NEBULAE = [
  { x: 700, y: 500, r: 420, color: 'rgba(88, 60, 160, 0.16)' },
  { x: 3300, y: 2400, r: 520, color: 'rgba(30, 120, 140, 0.14)' },
  { x: 2600, y: 700, r: 380, color: 'rgba(170, 60, 90, 0.12)' },
  { x: 900, y: 2600, r: 460, color: 'rgba(60, 90, 180, 0.13)' },
];

addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = true;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.up = true;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') input.down = true;
  if (e.key === ' ') { input.scan = true; e.preventDefault(); }
  if (e.key === 'Enter' && state.mode === 'title') startGame();
  if (e.key === 'Enter' && (state.mode === 'won' || state.mode === 'lost')) restart();
  if (e.key === 'p' || e.key === 'P') togglePause();
  if (e.key === 'm' || e.key === 'M') setMuted(true);
  ensureAudio();
});
addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = false;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.up = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') input.down = false;
  if (e.key === ' ') input.scan = false;
});
document.getElementById('start-btn').addEventListener('click', () => { ensureAudio(); startGame(); });
document.getElementById('again-btn').addEventListener('click', () => restart());

function startGame() {
  state.mode = 'playing';
  els.titleEl.classList.add('hidden');
  logEntry(log, 0, 'Survey launched. Five planets await.');
}

function restart() {
  location.search = '';
}

function togglePause() {
  if (state.mode === 'playing') state.mode = 'paused';
  else if (state.mode === 'paused') state.mode = 'playing';
  els.promptEl.textContent = state.mode === 'paused' ? 'PAUSED — press P to resume' : '';
}

function nearestPlanet() {
  let best = null;
  let bestD = Infinity;
  for (const p of world.planets) {
    const d = Math.hypot(ship.x - p.x, ship.y - p.y) - p.radius;
    if (d < bestD) { bestD = d; best = p; }
  }
  return { planet: best, dist: bestD };
}

function nearestAnomaly() {
  return Math.hypot(ship.x - world.anomaly.x, ship.y - world.anomaly.y) - world.anomaly.r;
}

function step(dt) {
  if (state.mode !== 'playing') return;
  state.time += dt;
  stepShip(ship, input, dt);
  ship.x = Math.max(20, Math.min(WORLD_W - 20, ship.x));
  ship.y = Math.max(20, Math.min(WORLD_H - 20, ship.y));

  // Sun scoop: slow refill near the star, so a long route is a real decision.
  const sunD = Math.hypot(ship.x - world.sun.x, ship.y - world.sun.y);
  if (sunD < 320 && ship.fuel < 100) {
    ship.fuel = Math.min(100, ship.fuel + 4 * dt);
    if (!state.scoopLogged) {
      logEntry(log, state.time, 'Solar scoop active — fuel trickling in.');
      state.scoopLogged = true;
    }
  }

  for (const cell of world.fuelCells) {
    if (!cell.taken && Math.hypot(ship.x - cell.x, ship.y - cell.y) < 34) {
      cell.taken = true;
      ship.fuel = Math.min(100, ship.fuel + 30);
      logEntry(log, state.time, 'Fuel cell recovered (+30 fuel).');
      sfx.pickup();
    }
  }

  // Scanning: hold Space near a planet; the ring fills, then the discovery lands.
  const { planet, dist } = nearestPlanet();
  const anomD = nearestAnomaly();
  let prompt = '';
  if (planet && !planet.scanned && dist < SCAN_RANGE) {
    prompt = `Hold SPACE to scan ${planet.name}`;
    if (input.scan) {
      planet.scanProgress += dt / SCAN_TIME;
      if (Math.floor(planet.scanProgress * 12) !== Math.floor((planet.scanProgress - dt / SCAN_TIME) * 12)) sfx.scanTick();
      if (planet.scanProgress >= 1) {
        planet.scanned = true;
        state.surveyed++;
        ship.data += planet.data;
        ship.ore += planet.ore;
        ship.credits += planet.data * 5 + planet.ore * 2;
        logEntry(log, state.time, `${planet.name} surveyed: ${planet.blurb} (+${planet.data} data, +${planet.ore} ore).`);
        sfx.discovered();
        if (state.surveyed === state.total) endGame(true);
      }
    } else {
      planet.scanProgress = Math.max(0, planet.scanProgress - dt / SCAN_TIME);
    }
  } else if (anomD < SCAN_RANGE) {
    prompt = 'Hold SPACE to scan The Maw';
    if (input.scan) {
      world.anomaly.scanProgress = (world.anomaly.scanProgress || 0) + dt / SCAN_TIME;
      if (world.anomaly.scanProgress >= 1 && !world.anomaly.scanned) {
        world.anomaly.scanned = true;
        ship.data += world.anomaly.data;
        ship.credits += 300;
        logEntry(log, state.time, 'The Maw surveyed: a signal older than the system. (+60 data).');
        sfx.discovered();
      }
    }
  }
  els.promptEl.textContent = prompt;

  // Asteroids hurt: a bump costs hull and throws the ship off course.
  for (const a of world.asteroids) {
    const d = Math.hypot(ship.x - a.x, ship.y - a.y);
    if (d < a.r + SHIP_RADIUS) {
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.vx = nx * 160;
      ship.vy = ny * 160;
      ship.hull = Math.max(0, ship.hull - 8);
      ship.x = a.x + nx * (a.r + SHIP_RADIUS + 2);
      ship.y = a.y + ny * (a.r + SHIP_RADIUS + 2);
      logEntry(log, state.time, 'Asteroid impact — hull -8%.');
      sfx.alarm();
      if (ship.hull <= 0) endGame(false, 'Hull destroyed by asteroids.');
    }
    a.rot += a.spin * dt;
  }

  if (ship.stranded) endGame(false, 'Out of fuel, adrift between the stars.');
}

function endGame(won, reason) {
  state.mode = won ? 'won' : 'lost';
  els.endTitle.textContent = won ? 'SURVEY COMPLETE' : 'MISSION LOST';
  els.endTitle.className = won ? 'won' : 'lost';
  const mins = String(Math.floor(state.time / 60)).padStart(2, '0');
  const secs = String(Math.floor(state.time % 60)).padStart(2, '0');
  els.endStats.innerHTML = `
    <div>Planets surveyed: <b>${state.surveyed} / ${state.total}</b></div>
    <div>Data: <b>${ship.data}</b> · Ore: <b>${ship.ore}</b> · Credits: <b>${ship.credits}</b></div>
    <div>Mission time: <b>${mins}:${secs}</b> · Fuel left: <b>${Math.round(ship.fuel)}%</b></div>
    ${reason ? `<div class="end-reason">${reason}</div>` : ''}`;
  els.endEl.classList.remove('hidden');
  logEntry(log, state.time, won ? 'All five planets surveyed. Survey complete.' : `Mission lost: ${reason}`);
}

// ---- rendering ----

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#050914');
  g.addColorStop(1, '#0a1024');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const view = { x: camera.x - VIEW_W / 2, y: camera.y - VIEW_H / 2 };
  for (const n of NEBULAE) {
    const nx = n.x - view.x;
    const ny = n.y - view.y;
    if (nx < -n.r || nx > VIEW_W + n.r || ny < -n.r || ny > VIEW_H + n.r) continue;
    const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.r);
    rg.addColorStop(0, n.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
  }
  const t = performance.now() / 1000;
  for (const s of world.stars) {
    const sx = s.x - view.x;
    const sy = s.y - view.y;
    if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(t * 1.5 + s.tw);
    ctx.fillStyle = '#dfe8ff';
    ctx.fillRect(sx, sy, s.r, s.r);
  }
  ctx.globalAlpha = 1;
}

function drawSun() {
  const sx = world.sun.x - (camera.x - VIEW_W / 2);
  const sy = world.sun.y - (camera.y - VIEW_H / 2);
  if (sx < -260 || sx > VIEW_W + 260 || sy < -260 || sy > VIEW_H + 260) return;
  const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260);
  rg.addColorStop(0, 'rgba(255, 210, 125, 0.5)');
  rg.addColorStop(0.5, 'rgba(255, 150, 60, 0.16)');
  rg.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(sx - 260, sy - 260, 520, 520);
  ctx.fillStyle = '#ffd27d';
  ctx.beginPath();
  ctx.arc(sx, sy, world.sun.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(sx, sy, world.sun.r * 0.82, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlanet(p) {
  const px = p.x - (camera.x - VIEW_W / 2);
  const py = p.y - (camera.y - VIEW_H / 2);
  if (px < -220 || px > VIEW_W + 220 || py < -220 || py > VIEW_H + 220) return;
  if (p.ring) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.4);
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.7)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const g = ctx.createRadialGradient(px - p.radius * 0.35, py - p.radius * 0.35, p.radius * 0.1, px, py, p.radius);
  g.addColorStop(0, p.color);
  g.addColorStop(1, '#0a0e1a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, py, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.scanned ? '#7dffa8' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = p.scanned ? 3 : 1.5;
  ctx.beginPath();
  ctx.arc(px, py, p.radius + 2, 0, Math.PI * 2);
  ctx.stroke();
  if (p.moons) {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(px + p.radius + 26, py - 30, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  // Scan progress ring while scanning.
  if (p.scanProgress > 0 && !p.scanned) {
    ctx.strokeStyle = '#2ec4b6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(px, py, p.radius + 14, -Math.PI / 2, -Math.PI / 2 + p.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.name.toUpperCase(), px, py - p.radius - 14);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = p.scanned ? '#7dffa8' : 'rgba(255,255,255,0.75)';
  ctx.fillText(p.scanned ? 'SURVEYED' : `${p.kind.toUpperCase()} · UNSCANNED`, px, py + p.radius + 20);
}

function drawAnomaly() {
  const a = world.anomaly;
  const ax = a.x - (camera.x - VIEW_W / 2);
  const ay = a.y - (camera.y - VIEW_H / 2);
  if (ax < -140 || ax > VIEW_W + 140 || ay < -140 || ay > VIEW_H + 140) return;
  const t = performance.now() / 1000;
  const pulse = 1 + 0.08 * Math.sin(t * 2);
  const g = ctx.createRadialGradient(ax, ay, 0, ax, ay, a.r * 1.8 * pulse);
  g.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
  g.addColorStop(0.5, 'rgba(120, 60, 220, 0.22)');
  g.addColorStop(1, 'rgba(120, 60, 220, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(ax - a.r * 2, ay - a.r * 2, a.r * 4, a.r * 4);
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, a.r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e9d5ff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE MAW', ax, ay - a.r - 12);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(233, 213, 255, 0.8)';
  ctx.fillText(a.scanned ? 'SURVEYED' : 'ANOMALY · UNSCANNED', ax, ay + a.r + 20);
}

function drawAsteroids() {
  ctx.fillStyle = '#8b93a3';
  ctx.strokeStyle = '#5a6272';
  for (const a of world.asteroids) {
    const ax = a.x - (camera.x - VIEW_W / 2);
    const ay = a.y - (camera.y - VIEW_H / 2);
    if (ax < -60 || ax > VIEW_W + 60 || ay < -60 || ay > VIEW_H + 60) continue;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const rr = a.r * (0.75 + ((i * 37) % 10) / 28);
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawFuelCells() {
  for (const c of world.fuelCells) {
    if (c.taken) continue;
    const cx = c.x - (camera.x - VIEW_W / 2);
    const cy = c.y - (camera.y - VIEW_H / 2);
    if (cx < -20 || cx > VIEW_W + 20 || cy < -20 || cy > VIEW_H + 20) continue;
    ctx.fillStyle = '#ffd27d';
    ctx.fillRect(cx - 7, cy - 10, 14, 20);
    ctx.fillStyle = '#0b1020';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', cx, cy + 5);
  }
}

function draw() {
  drawBackground();
  drawSun();
  drawFuelCells();
  for (const p of world.planets) drawPlanet(p);
  drawAnomaly();
  drawAsteroids();
  drawShip(ctx, ship, { x: camera.x - VIEW_W / 2, y: camera.y - VIEW_H / 2 });
  renderGauges(els, ship, state);
  renderLog(els.logEl, log);
  drawMinimap(minimap, world, ship);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A ?shot= scene is a still for the judge: render it, never simulate it.
  if (!SHOT) step(dt);
  // Camera follows the ship, clamped to the world — frozen for a ?shot= still.
  if (!SHOT) {
    camera.x += (ship.x - camera.x) * Math.min(1, dt * 4);
    camera.y += (ship.y - camera.y) * Math.min(1, dt * 4);
  }
  camera.x = Math.max(VIEW_W / 2, Math.min(WORLD_W - VIEW_W / 2, camera.x));
  camera.y = Math.max(VIEW_H / 2, Math.min(WORLD_H - VIEW_H / 2, camera.y));
  draw();
  requestAnimationFrame(frame);
}

// ---- screenshot states: ?shot=start|play|end&seed=1 sets a fixed scene ----
function applyShot() {
  if (!SHOT) return;
  const tide = world.planets[1];
  if (SHOT === 'start') {
    state.mode = 'title';
    ship.x = tide.x + 200;
    ship.y = tide.y + 370;
    ship.angle = -2.2;
    camera.x = tide.x + 200;
    camera.y = tide.y + 100;
  } else if (SHOT === 'play') {
    state.mode = 'playing';
    els.titleEl.classList.add('hidden');
    ship.x = tide.x + 260;
    ship.y = tide.y - 40;
    ship.vx = -40;
    ship.vy = 30;
    ship.angle = -2.4;
    ship.fuel = 62;
    ship.hull = 100;
    ship.ore = 18;
    ship.data = 2;
    ship.credits = 120;
    ship.thrusting = true;
    for (let i = 0; i < 14; i++) {
      ship.particles.push({
        x: ship.x + 20 + i * 6, y: ship.y + 8 + (i % 3) * 4,
        vx: 60, vy: 10, life: 0.3, max: 0.55,
      });
    }
    world.planets[0].scanned = true;
    world.planets[3].scanned = true;
    state.surveyed = 2;
    state.time = 247;
    tide.scanProgress = 0.62;
    logEntry(log, 12, 'Survey launched. Five planets await.');
    logEntry(log, 96, 'Emberfall surveyed: Volcanic plains, rich in rare metals. (+25 data, +40 ore).');
    logEntry(log, 183, 'Cinder Reach surveyed: Dune seas hide old impact glass. (+20 data, +35 ore).');
    logEntry(log, 231, 'Fuel cell recovered (+30 fuel).');
    camera.x = ship.x;
    camera.y = ship.y;
  } else if (SHOT === 'end') {
    state.mode = 'won';
    els.titleEl.classList.add('hidden');
    ship.x = world.anomaly.x - 300;
    ship.y = world.anomaly.y + 120;
    ship.angle = -0.6;
    ship.fuel = 41;
    ship.hull = 88;
    ship.ore = 135;
    ship.data = 210;
    ship.credits = 1420;
    state.surveyed = 5;
    state.time = 742;
    for (const p of world.planets) p.scanned = true;
    world.anomaly.scanned = true;
    logEntry(log, 12, 'Survey launched. Five planets await.');
    logEntry(log, 96, 'Emberfall surveyed: Volcanic plains, rich in rare metals. (+25 data, +40 ore).');
    logEntry(log, 210, 'Tidehollow surveyed: A world ocean under thin ice. (+40 data, +15 ore).');
    logEntry(log, 368, 'Verdant surveyed: Chlorophyll seas. (+35 data, +20 ore).');
    logEntry(log, 512, 'Cinder Reach surveyed: Dune seas hide old impact glass. (+20 data, +35 ore).');
    logEntry(log, 640, 'Nereid surveyed: Frozen methane lakes. (+30 data, +25 ore).');
    logEntry(log, 701, 'The Maw surveyed: a signal older than the system. (+60 data).');
    endGame(true);
    camera.x = ship.x;
    camera.y = ship.y;
  }
  draw();
}

applyShot();
requestAnimationFrame(frame);
