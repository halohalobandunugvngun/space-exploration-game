// ship.js — the survey ship: thrust, drift, damage and its own drawing.
// Physics are simple Newtonian: thrust adds velocity, space keeps it.
export const SHIP_RADIUS = 14;

export function makeShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: 100,
    hull: 100,
    ore: 0,
    data: 0,
    credits: 0,
    thrusting: false,
    braking: false,
    dead: false,
    stranded: false,
    particles: [],
  };
}

export function stepShip(ship, input, dt) {
  if (ship.dead || ship.stranded) return;
  const TURN = 3.4;
  const THRUST = 260;
  if (input.left) ship.angle -= TURN * dt;
  if (input.right) ship.angle += TURN * dt;
  ship.thrusting = false;
  ship.braking = false;
  if (input.up && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST * dt;
    ship.vy += Math.sin(ship.angle) * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - 5.5 * dt);
    ship.thrusting = true;
    spawnThrust(ship);
  }
  if (input.down) {
    ship.vx *= Math.pow(0.12, dt);
    ship.vy *= Math.pow(0.12, dt);
    ship.braking = true;
  }
  // Gentle drag keeps drift readable instead of endless.
  ship.vx *= Math.pow(0.995, dt * 60);
  ship.vy *= Math.pow(0.995, dt * 60);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 4) ship.stranded = true;
  updateParticles(ship, dt);
}

function spawnThrust(ship) {
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 2; i++) {
    ship.particles.push({
      x: ship.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 90 + (Math.random() - 0.5) * 40,
      vy: Math.sin(back) * 90 + (Math.random() - 0.5) * 40,
      life: 0.35 + Math.random() * 0.2,
      max: 0.55,
    });
  }
  if (ship.particles.length > 90) ship.particles.splice(0, ship.particles.length - 90);
}

function updateParticles(ship, dt) {
  for (const p of ship.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  ship.particles = ship.particles.filter((p) => p.life > 0);
}

export function drawShip(ctx, ship, view) {
  const sx = ship.x - view.x;
  const sy = ship.y - view.y;
  for (const p of ship.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = a > 0.5 ? '#ffd27d' : '#ff7a3c';
    ctx.beginPath();
    ctx.arc(p.x - view.x, p.y - view.y, 2.5 * a + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Hull: a long dart silhouette, white with a teal stripe, so it reads at a glance.
  ctx.fillStyle = '#e8eef2';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2ec4b6';
  ctx.fillRect(-2, -2.5, 10, 5);
  ctx.fillStyle = '#0b1020';
  ctx.beginPath();
  ctx.arc(8, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (ship.thrusting) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-24 - Math.random() * 8, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
