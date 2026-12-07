// world.js — the star map: one seeded system, its planets, asteroids and anomaly.
// Everything here is data: positions, names and yields. No rendering, no input.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD_W = 4200;
export const WORLD_H = 3200;

const PLANET_DEFS = [
  { name: 'Emberfall', kind: 'volcanic', color: '#e2574c', radius: 92, ore: 40, data: 25, blurb: 'Volcanic plains, rich in rare metals.' },
  { name: 'Tidehollow', kind: 'ocean', color: '#3f8fd2', radius: 110, ore: 15, data: 40, blurb: 'A world ocean under thin ice. Signals below.' },
  { name: 'Verdant', kind: 'jungle', color: '#58b368', radius: 100, ore: 20, data: 35, blurb: 'Chlorophyll seas. Breathable, barely.' },
  { name: 'Cinder Reach', kind: 'desert', color: '#d9a441', radius: 84, ore: 35, data: 20, blurb: 'Dune seas hide old impact glass.' },
  { name: 'Nereid', kind: 'ice', color: '#9fd8e8', radius: 96, ore: 25, data: 30, blurb: 'Frozen methane lakes. Quiet, old ice.' },
];

export function buildWorld(seed = 7) {
  const rand = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 520; i++) {
    stars.push({ x: rand() * WORLD_W, y: rand() * WORLD_H, r: 0.6 + rand() * 1.7, tw: rand() * Math.PI * 2 });
  }
  const planets = PLANET_DEFS.map((def, i) => {
    const angle = (i / PLANET_DEFS.length) * Math.PI * 2 + 0.35;
    const dist = 620 + (i % 3) * 420;
    return {
      ...def,
      x: WORLD_W / 2 + Math.cos(angle) * dist,
      y: WORLD_H / 2 + Math.sin(angle) * dist * 0.78,
      scanned: false,
      scanProgress: 0,
      ring: i === 1,
      moons: i === 2 ? 1 : 0,
    };
  });
  const asteroids = [];
  for (let i = 0; i < 46; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 900 + rand() * 700;
    asteroids.push({
      x: WORLD_W / 2 + Math.cos(angle) * dist,
      y: WORLD_H / 2 + Math.sin(angle) * dist * 0.72,
      r: 10 + rand() * 22,
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.4,
      ore: 5 + Math.floor(rand() * 10),
      mined: false,
    });
  }
  const anomaly = { x: WORLD_W - 320, y: 300, r: 60, name: 'The Maw', data: 60 };
  const sun = { x: WORLD_W / 2, y: WORLD_H / 2, r: 150 };
  const fuelCells = [];
  for (let i = 0; i < 8; i++) {
    fuelCells.push({ x: 300 + rand() * (WORLD_W - 600), y: 300 + rand() * (WORLD_H - 600), taken: false });
  }
  return { stars, planets, asteroids, anomaly, sun, fuelCells, seed };
}
