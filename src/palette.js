// Shared 16-bit palette, biome themes, and math utilities for BRASA & RUÍNA

export const VIEW_W = 480;
export const VIEW_H = 270;
export const TILE_SIZE = 16;
export const FIXED_DT = 1 / 60;

export const WEAPONS = {
  sword: {
    id: 'sword',
    name: 'Lâmina das Cinzas',
    comboLabel: 'Corte',
    waveLabel: 'Lunar',
    critBonus: 0,
    speedBonus: 1,
    cdBonus: 1,
    iconKey: 'sword',
  },
  hammer: {
    id: 'hammer',
    name: 'Martelo da Forja',
    comboLabel: 'Impacto',
    waveLabel: 'Sísmica',
    critBonus: 0.04,
    speedBonus: 0.94,
    cdBonus: 1.05,
    iconKey: 'hammer',
  },
  daggers: {
    id: 'daggers',
    name: 'Adagas do Vazio',
    comboLabel: 'Rajada',
    waveLabel: 'Gêmeas',
    critBonus: 0.16,
    speedBonus: 1.08,
    cdBonus: 0.88,
    iconKey: 'daggers',
  },
};

export const WORLD_COLS = 40; // 640px
export const WORLD_ROWS = 26; // 416px
export const WORLD_W = WORLD_COLS * TILE_SIZE;
export const WORLD_H = WORLD_ROWS * TILE_SIZE;
export const WALL_THICK = 32; // 2 tiles border

export const PALETTE = {
  outline: '#0e0a16',
  obsidian: '#0d0a14',
  bone: '#f2ead7',
  gold: '#e5a93c',
  goldHi: '#ffd978',
  ember: '#ff6e2a',
  emberHi: '#ffb952',
  crimson: '#e03c4d',
  crimsonHi: '#ff707d',
  cyan: '#4ce6e6',
  cyanHi: '#aefafa',
  violet: '#a66bff',
  violetHi: '#d4b3ff',
  emerald: '#4ee68a',
  toxic: '#8fff42',
  white: '#fffdf7',
};

export const BIOMES = [
  {
    id: 'catacombs',
    name: 'Catacumbas',
    bg: '#0c0914',
    floor: ['#262033', '#221c2e', '#2c253b', '#1c1726'],
    floorLine: '#15111f',
    floorAccent: '#463a5c',
    floorRune: '#6d588e',
    wallTop: '#161121',
    wallFace: '#382f4a',
    wallTrim: '#54476b',
    wallDark: '#231d30',
    pillarTop: '#564970',
    pillarFace: '#352c47',
    pillarDark: '#1c1729',
    torchGlow: 'rgba(255, 148, 56, 0.24)',
    torchCore: 'rgba(255, 214, 118, 0.34)',
    emberColor: '#ff8e3c',
  },
  {
    id: 'forge',
    name: 'Forja Sombria',
    bg: '#11080a',
    floor: ['#2b2022', '#261c1f', '#342628', '#1d1517'],
    floorLine: '#140c0e',
    floorAccent: '#59332b',
    floorRune: '#ff6e2a',
    wallTop: '#1b1012',
    wallFace: '#452b2a',
    wallTrim: '#6b3e35',
    wallDark: '#261618',
    pillarTop: '#664038',
    pillarFace: '#3f2623',
    pillarDark: '#1e1112',
    torchGlow: 'rgba(255, 96, 36, 0.28)',
    torchCore: 'rgba(255, 200, 96, 0.38)',
    emberColor: '#ff6426',
  },
  {
    id: 'sanctum',
    name: 'Santuário Abissal',
    bg: '#080614',
    floor: ['#1e1b36', '#19162e', '#262144', '#141126'],
    floorLine: '#0d0b1a',
    floorAccent: '#3d336e',
    floorRune: '#a66bff',
    wallTop: '#110e24',
    wallFace: '#2e2752',
    wallTrim: '#52448a',
    wallDark: '#1b1636',
    pillarTop: '#564791',
    pillarFace: '#312859',
    pillarDark: '#16112e',
    torchGlow: 'rgba(166, 107, 255, 0.26)',
    torchCore: 'rgba(130, 230, 255, 0.30)',
    emberColor: '#b37dff',
  },
];

export function getBiomeForWave(wave) {
  const idx = Math.floor((Math.max(1, wave) - 1) / 3) % BIOMES.length;
  return BIOMES[idx];
}

export function getBiomeForFloor(floor) {
  const idx = (Math.max(1, floor) - 1) % BIOMES.length;
  return BIOMES[idx];
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function distSq(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

export function angleBetween(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

export function randChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

export function resolveCircleRect(ent, rx, ry, rw, rh) {
  const nx = clamp(ent.x, rx, rx + rw);
  const ny = clamp(ent.y, ry, ry + rh);
  let dx = ent.x - nx;
  let dy = ent.y - ny;
  const dSq = dx * dx + dy * dy;
  if (dSq >= ent.r * ent.r) return false;

  if (dSq === 0) {
    // Inside rect: push out along nearest edge
    const left = ent.x - rx;
    const right = rx + rw - ent.x;
    const top = ent.y - ry;
    const bottom = ry + rh - ent.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) ent.x = rx - ent.r;
    else if (m === right) ent.x = rx + rw + ent.r;
    else if (m === top) ent.y = ry - ent.r;
    else ent.y = ry + rh + ent.r;
    return true;
  }

  const d = Math.sqrt(dSq);
  const overlap = ent.r - d;
  ent.x += (dx / d) * overlap;
  ent.y += (dy / d) * overlap;
  return true;
}

export function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  let t = 0;
  if (lenSq > 0) {
    t = clamp(((cx - x1) * vx + (cy - y1) * vy) / lenSq, 0, 1);
  }
  const px = x1 + t * vx;
  const py = y1 + t * vy;
  return distSq(px, py, cx, cy) <= r * r;
}
