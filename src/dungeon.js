// Seeded procedural branching dungeon generator for BRASA & RUÍNA V3

export function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function randomRunSeed() {
  const raw = Math.floor(Math.random() * 0xfffff);
  return raw >>> 0;
}

export function formatSeed(seed) {
  return (seed >>> 0).toString(16).toUpperCase().padStart(5, '0').slice(0, 5);
}

export const ROOM_TYPES = {
  combat: {
    id: 'combat',
    label: 'Combate',
    short: 'COMBATE',
    color: '#4ce6e6',
    hex: 0x4ce6e6,
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    short: 'ELITE',
    color: '#b07aff',
    hex: 0xb07aff,
  },
  treasure: {
    id: 'treasure',
    label: 'Tesouro',
    short: 'TESOURO',
    color: '#ffd978',
    hex: 0xffd978,
  },
  shrine: {
    id: 'shrine',
    label: 'Santuário',
    short: 'SANTUÁRIO',
    color: '#52f08e',
    hex: 0x52f08e,
  },
  challenge: {
    id: 'challenge',
    label: 'Desafio',
    short: 'DESAFIO',
    color: '#ff9642',
    hex: 0xff9642,
  },
  boss: {
    id: 'boss',
    label: 'Chefe',
    short: 'CHEFE',
    color: '#ff4d5e',
    hex: 0xff4d5e,
  },
};

const LAYOUT_NAMES = [
  'Salão dos Pilares',
  'Corredor em Cruz',
  'Fosso de Brasa',
  'Câmara das Estacas',
  'Bastião Gêmeo',
  'Claustro Circular',
  'Galeria dos Braseiros',
  'Ruína Quebrada',
];

export function getLayoutName(layoutId) {
  return LAYOUT_NAMES[((layoutId % LAYOUT_NAMES.length) + LAYOUT_NAMES.length) % LAYOUT_NAMES.length];
}

function pickLayout(rng, usedRecently) {
  const options = [];
  for (let i = 0; i < LAYOUT_NAMES.length; i++) {
    if (!usedRecently.has(i)) options.push(i);
  }
  const pool = options.length > 0 ? options : [0, 1, 2, 3, 4, 5, 6, 7];
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * Generates a 5-depth branching DAG (9 rooms per floor):
 * Depth 0: 1 start combat room
 * Depth 1: 2 rooms (combat / treasure / challenge)
 * Depth 2: 3 rooms (combat / elite / challenge / treasure)
 * Depth 3: 2 rooms (at least 1 guaranteed shrine + elite/combat)
 * Depth 4: 1 boss room
 */
export function generateFloor(floorNum, runSeed) {
  const floorSeed = ((runSeed >>> 0) ^ Math.imul(floorNum + 13, 0x9e3779b1)) >>> 0;
  const rng = createRng(floorSeed);

  const depths = [
    [0.5],
    [0.25, 0.75],
    [0.16, 0.5, 0.84],
    [0.28, 0.72],
    [0.5],
  ];

  const nodes = [];
  const byDepth = [];
  let idCounter = 1;

  const pickType = (depth, idx, count) => {
    if (depth === 0) return 'combat';
    if (depth === 4) return 'boss';
    if (depth === 1) {
      const r = rng();
      if (idx === 0) return r < 0.45 ? 'treasure' : (r < 0.78 ? 'combat' : 'challenge');
      return r < 0.35 ? 'challenge' : 'combat';
    }
    if (depth === 2) {
      if (idx === 1) return rng() < 0.6 ? 'elite' : 'challenge';
      const r = rng();
      return r < 0.3 ? 'treasure' : (r < 0.65 ? 'combat' : 'challenge');
    }
    if (depth === 3) {
      // Guarantees at least one Shrine before Boss
      if (idx === 0) return 'shrine';
      return rng() < 0.55 ? 'elite' : (rng() < 0.8 ? 'challenge' : 'shrine');
    }
    void count;
    return 'combat';
  };

  for (let d = 0; d < depths.length; d++) {
    const row = [];
    const xs = depths[d];
    const shuffledTypes = xs.map((_, i) => pickType(d, i, xs.length));
    // Shuffle non-fixed depths so left/right positions change every run
    if (d === 1 || d === 3) {
      if (rng() < 0.5) shuffledTypes.reverse();
    } else if (d === 2) {
      for (let i = shuffledTypes.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = shuffledTypes[i];
        shuffledTypes[i] = shuffledTypes[j];
        shuffledTypes[j] = tmp;
      }
    }

    const usedInRow = new Set();
    for (let i = 0; i < xs.length; i++) {
      const type = shuffledTypes[i];
      const layoutId = (type === 'treasure' || type === 'shrine' || type === 'boss')
        ? 0
        : pickLayout(rng, usedInRow);
      usedInRow.add(layoutId);

      const node = {
        id: idCounter++,
        depth: d,
        nx: xs[i],
        ny: 1 - d / (depths.length - 1), // 1 at bottom (start) -> 0 at top (boss)
        type,
        layoutId,
        roomSeed: (floorSeed ^ Math.imul(idCounter, 0x85ebca6b) ^ Math.floor(rng() * 0xfffff)) >>> 0,
        doors: [],
        visited: false,
        cleared: false,
        chestOpened: false,
        shrineUsed: false,
        shopOffers: null,
      };
      nodes.push(node);
      row.push(node);
    }
    byDepth.push(row);
  }

  // Ensure depth 0..3 doors connect cleanly upward (no unreachable rooms)
  const addEdge = (from, to, dir) => {
    if (from.doors.some((d) => d.targetId === to.id)) return;
    from.doors.push({ dir, targetId: to.id, targetType: to.type });
  };

  // Depth 0 -> Depth 1 (left/right doors)
  addEdge(byDepth[0][0], byDepth[1][0], 'W');
  addEdge(byDepth[0][0], byDepth[1][1], 'E');

  // Depth 1 -> Depth 2 (each D1 reaches center + its side)
  addEdge(byDepth[1][0], byDepth[2][0], 'W');
  addEdge(byDepth[1][0], byDepth[2][1], rng() < 0.5 ? 'N' : 'E');
  addEdge(byDepth[1][1], byDepth[2][1], rng() < 0.5 ? 'W' : 'N');
  addEdge(byDepth[1][1], byDepth[2][2], 'E');

  // Depth 2 -> Depth 3 (guarantee every D2 connects forward & both D3 reachable)
  addEdge(byDepth[2][0], byDepth[3][0], 'N');
  if (rng() < 0.45) addEdge(byDepth[2][0], byDepth[3][1], 'E');
  addEdge(byDepth[2][1], byDepth[3][0], 'W');
  addEdge(byDepth[2][1], byDepth[3][1], 'E');
  addEdge(byDepth[2][2], byDepth[3][1], 'N');
  if (rng() < 0.45) addEdge(byDepth[2][2], byDepth[3][0], 'W');

  // Depth 3 -> Depth 4 (Boss North door)
  addEdge(byDepth[3][0], byDepth[4][0], 'N');
  addEdge(byDepth[3][1], byDepth[4][0], 'N');

  // Guarantee unique door direction per room (W / N / E)
  const dirOrder = ['W', 'N', 'E'];
  for (const n of nodes) {
    const used = new Set();
    for (const d of n.doors) {
      if (used.has(d.dir)) {
        const free = dirOrder.find((x) => !used.has(x));
        if (free) d.dir = free;
      }
      used.add(d.dir);
    }
    n.doors.sort((a, b) => dirOrder.indexOf(a.dir) - dirOrder.indexOf(b.dir));
  }

  return {
    floorNum,
    seed: floorSeed,
    nodes,
    startRoomId: byDepth[0][0].id,
    bossRoomId: byDepth[4][0].id,
  };
}

export function getRoomById(floor, roomId) {
  return floor.nodes.find((n) => n.id === roomId) || null;
}

export function getReachableRoomIds(floor, currentRoomId) {
  const curr = getRoomById(floor, currentRoomId);
  if (!curr) return new Set();
  return new Set(curr.doors.map((d) => d.targetId));
}
