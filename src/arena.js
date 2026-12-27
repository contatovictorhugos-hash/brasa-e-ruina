// Procedural Room Generator (BRASA & RUÍNA V3)
// 8 distinct seeded room layouts, 3 hazards (lava pits, spike traps, volatile crystals),
// interactive doors (W/N/E), Treasure Chest, Shrine Campfire, Merchant NPC, and Floor Portal.

import {
  WORLD_COLS, WORLD_ROWS, WORLD_W, WORLD_H, TILE_SIZE, WALL_THICK,
  getBiomeForFloor, dist, resolveCircleRect,
} from './palette.js';
import { createRng, getLayoutName } from './dungeon.js';

export const DOOR_POS = {
  N: { x: WORLD_W / 2, y: WALL_THICK, entryX: WORLD_W / 2, entryY: WALL_THICK + 34, side: 'top' },
  W: { x: WALL_THICK, y: WORLD_H / 2, entryX: WALL_THICK + 36, entryY: WORLD_H / 2, side: 'left' },
  E: { x: WORLD_W - WALL_THICK, y: WORLD_H / 2, entryX: WORLD_W - WALL_THICK - 36, entryY: WORLD_H / 2, side: 'right' },
  S: { x: WORLD_W / 2, y: WORLD_H - WALL_THICK, entryX: WORLD_W / 2, entryY: WORLD_H - WALL_THICK - 34, side: 'bottom' },
};

export class Arena {
  constructor(sprites) {
    this.sprites = sprites;
    this.biome = getBiomeForFloor(1);
    this.floorMap = [];
    this.pillars = [];
    this.braziers = [];
    this.portals = [];
    this.urns = [];
    this.crystals = [];
    this.lavaPools = [];
    this.spikeTraps = [];
    this.doors = [];
    this.chest = null;
    this.shrine = null;
    this.merchant = null;
    this.floorPortal = null;
    this.layoutName = 'Salão dos Pilares';
    this.roomType = 'combat';
    this.revision = 0;

    this.staticLayer = document.createElement('canvas');
    this.staticLayer.width = WORLD_W;
    this.staticLayer.height = WORLD_H;

    // Default attract room for Title screen
    this.generateRoom({
      id: 0,
      type: 'combat',
      layoutId: 0,
      roomSeed: 1337,
      doors: [
        { dir: 'W', targetId: 0, targetType: 'treasure' },
        { dir: 'E', targetId: 0, targetType: 'shrine' },
      ],
      cleared: false,
      chestOpened: false,
      shrineUsed: false,
    }, 1, 0);
  }

  // Backward-compatible wrapper if anything calls generate(wave)
  generate(wave) {
    this.generateRoom({
      id: wave,
      type: wave % 3 === 0 ? 'boss' : 'combat',
      layoutId: (wave - 1) % 8,
      roomSeed: wave * 2654435761,
      doors: [],
      cleared: false,
    }, Math.ceil(wave / 3), 0);
  }

  generateRoom(room, floorNum = 1, extraCrystals = 0) {
    this.revision += 1;
    this.biome = getBiomeForFloor(floorNum);
    this.roomType = room.type;
    this.layoutName = room.type === 'treasure'
      ? 'Câmara do Tesouro'
      : room.type === 'shrine'
        ? 'Santuário das Cinzas'
        : room.type === 'boss'
          ? 'Arena do Guardião'
          : getLayoutName(room.layoutId);

    const rng = createRng(room.roomSeed || 1337);
    this.floorMap = [];
    this.portals = [];
    this.urns = [];
    this.crystals = [];
    this.lavaPools = [];
    this.spikeTraps = [];
    this.chest = null;
    this.shrine = null;
    this.merchant = null;
    this.floorPortal = null;

    // Build doors from room graph
    this.doors = (room.doors || []).map((d) => {
      const pos = DOOR_POS[d.dir] || DOOR_POS.N;
      return {
        dir: d.dir,
        targetId: d.targetId,
        targetType: d.targetType,
        x: pos.x,
        y: pos.y,
        open: !!room.cleared,
      };
    });

    // Seeded floor tiles
    for (let r = 0; r < WORLD_ROWS; r++) {
      const row = [];
      for (let c = 0; c < WORLD_COLS; c++) {
        const roll = rng();
        if (roll < 0.56) row.push(0);
        else if (roll < 0.74) row.push(1);
        else if (roll < 0.86) row.push(2);
        else row.push(3);
      }
      this.floorMap.push(row);
    }

    // Build pillars & hazards by room type / layoutId
    this.pillars = [];
    if (room.type === 'treasure') {
      this.pillars = [
        { x: 140, y: 112, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 164, y: 112, w: 24, h: 20, capH: 10 },
        { x: 140, y: WORLD_H - 132, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 164, y: WORLD_H - 132, w: 24, h: 20, capH: 10 },
      ];
      this.chest = { x: WORLD_W / 2, y: WORLD_H / 2 - 12, opened: !!room.chestOpened, r: 12 };
    } else if (room.type === 'shrine') {
      this.pillars = [
        { x: 118, y: 102, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 142, y: 102, w: 24, h: 20, capH: 10 },
      ];
      this.shrine = { x: WORLD_W / 2 - 72, y: WORLD_H / 2 - 6, used: !!room.shrineUsed, r: 14 };
      this.merchant = { x: WORLD_W / 2 + 72, y: WORLD_H / 2 - 6, r: 14 };
    } else if (room.type === 'boss') {
      this.pillars = [
        { x: 118, y: 112, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 142, y: 112, w: 24, h: 20, capH: 10 },
        { x: 118, y: WORLD_H - 132, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 142, y: WORLD_H - 132, w: 24, h: 20, capH: 10 },
      ];
      this.floorPortal = { x: WORLD_W / 2, y: WORLD_H / 2, active: !!room.cleared, r: 18 };
    } else {
      this._buildCombatLayout(room.layoutId % 8, rng, room.type === 'challenge');
    }

    // Flickering braziers
    this.braziers = [
      { x: WALL_THICK + 30, y: WALL_THICK + 26, phase: 0.0 },
      { x: WORLD_W - WALL_THICK - 30, y: WALL_THICK + 26, phase: 1.4 },
      { x: WALL_THICK + 30, y: WORLD_H - WALL_THICK - 28, phase: 2.3 },
      { x: WORLD_W - WALL_THICK - 30, y: WORLD_H - WALL_THICK - 28, phase: 3.1 },
    ];
    if (room.layoutId === 6 || room.type === 'shrine' || room.type === 'treasure') {
      this.braziers.push(
        { x: WORLD_W / 2 - 86, y: WALL_THICK + 24, phase: 0.7 },
        { x: WORLD_W / 2 + 86, y: WALL_THICK + 24, phase: 1.9 }
      );
    }

    // Pre-bake static stone floor & walls
    this._bakeStaticLayer(rng);

    // Spawn destructible urns (safe from doors/pillars)
    const urnCount = room.type === 'treasure' ? 10 : (room.layoutId === 7 ? 9 : 6);
    for (let i = 0; i < urnCount * 3 && this.urns.length < urnCount; i++) {
      const ux = WALL_THICK + 26 + rng() * (WORLD_W - WALL_THICK * 2 - 52);
      const uy = WALL_THICK + 26 + rng() * (WORLD_H - WALL_THICK * 2 - 52);
      if (this._nearDoorway(ux, uy, 46)) continue;
      if (this.hitsWallOrPillar(ux, uy, 12)) continue;
      if (this.inLava(ux, uy, 10)) continue;
      if (dist(ux, uy, WORLD_W / 2, WORLD_H / 2) < 42) continue;
      if (this.urns.some((u) => dist(u.x, u.y, ux, uy) < 28)) continue;
      this.urns.push({ x: ux, y: uy, r: 7, broken: false });
    }

    // Spawn volatile explosive crystals in combat/challenge/elite/boss rooms
    if (room.type !== 'treasure' && room.type !== 'shrine') {
      let cCount = room.type === 'challenge' ? 4 : (room.type === 'boss' ? 3 : 2);
      if (room.layoutId === 4 || room.layoutId === 7) cCount += 1;
      cCount += extraCrystals;
      for (let i = 0; i < cCount * 4 && this.crystals.length < cCount; i++) {
        const cx = WALL_THICK + 52 + rng() * (WORLD_W - WALL_THICK * 2 - 104);
        const cy = WALL_THICK + 44 + rng() * (WORLD_H - WALL_THICK * 2 - 88);
        if (this._nearDoorway(cx, cy, 56)) continue;
        if (this.hitsWallOrPillar(cx, cy, 14)) continue;
        if (this.inLava(cx, cy, 10)) continue;
        if (dist(cx, cy, WORLD_W / 2, WORLD_H / 2) < 46) continue;
        if (this.crystals.some((c) => dist(c.x, c.y, cx, cy) < 52)) continue;
        this.crystals.push({ x: cx, y: cy, r: 9, exploded: false });
      }
    }

    // Extra elite reward chest spawns only when room is cleared (managed by engine)
    if (room.type === 'elite' && room.cleared && !room.chestOpened) {
      this.chest = { x: WORLD_W / 2, y: WORLD_H / 2, opened: false, r: 12 };
    }
  }

  _buildCombatLayout(layoutId, rng, isChallenge) {
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    if (layoutId === 0) {
      // Salão dos Pilares
      this.pillars = [
        { x: 148, y: 118, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 172, y: 118, w: 24, h: 20, capH: 10 },
        { x: 148, y: WORLD_H - 138, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 172, y: WORLD_H - 138, w: 24, h: 20, capH: 10 },
      ];
    } else if (layoutId === 1) {
      // Corredor em Cruz (4 quadrant stone blocks)
      this.pillars = [
        { x: cx - 108, y: cy - 72, w: 46, h: 20, capH: 10 },
        { x: cx + 62, y: cy - 72, w: 46, h: 20, capH: 10 },
        { x: cx - 108, y: cy + 52, w: 46, h: 20, capH: 10 },
        { x: cx + 62, y: cy + 52, w: 46, h: 20, capH: 10 },
      ];
    } else if (layoutId === 2) {
      // Fosso de Brasa (4 corner hazard lava/void pools with central cross bridge)
      this.lavaPools = [
        { x: cx - 148, y: cy - 92, w: 86, h: 52 },
        { x: cx + 62, y: cy - 92, w: 86, h: 52 },
        { x: cx - 148, y: cy + 40, w: 86, h: 52 },
        { x: cx + 62, y: cy + 40, w: 86, h: 52 },
      ];
      this.pillars = [
        { x: cx - 12, y: cy - 10, w: 24, h: 20, capH: 10 },
      ];
    } else if (layoutId === 3) {
      // Câmara das Estacas (open hall + rhythmic spike grates)
      const coords = [
        [cx - 110, cy - 58], [cx + 110, cy - 58],
        [cx - 110, cy + 58], [cx + 110, cy + 58],
        [cx, cy - 58], [cx, cy + 58],
      ];
      coords.forEach(([sx, sy], i) => {
        this.spikeTraps.push({ x: sx, y: sy, r: 16, phase: i * 0.7, cycle: 3.4, active: false, warn: false, t: (i * 0.55) % 3.4 });
      });
    } else if (layoutId === 4) {
      // Bastião Gêmeo
      this.pillars = [
        { x: cx - 118, y: cy - 34, w: 28, h: 68, capH: 10 },
        { x: cx + 90, y: cy - 34, w: 28, h: 68, capH: 10 },
      ];
      this.lavaPools = [
        { x: cx - 32, y: cy - 86, w: 64, h: 24 },
        { x: cx - 32, y: cy + 62, w: 64, h: 24 },
      ];
    } else if (layoutId === 5) {
      // Claustro Circular (6 pillars in ring)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.52;
        const px = Math.round(cx + Math.cos(a) * 116 - 12);
        const py = Math.round(cy + Math.sin(a) * 86 - 10);
        if (!this._nearDoorway(px + 12, py + 10, 44)) {
          this.pillars.push({ x: px, y: py, w: 24, h: 20, capH: 10 });
        }
      }
    } else if (layoutId === 6) {
      // Galeria dos Braseiros (corner lava pits + side cover)
      this.pillars = [
        { x: 186, y: cy - 10, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 210, y: cy - 10, w: 24, h: 20, capH: 10 },
      ];
      this.lavaPools = [
        { x: WALL_THICK + 18, y: WALL_THICK + 62, w: 54, h: 42 },
        { x: WORLD_W - WALL_THICK - 72, y: WALL_THICK + 62, w: 54, h: 42 },
      ];
    } else {
      // Ruína Quebrada (procedural asymmetric cover)
      let placed = 0;
      for (let tries = 0; tries < 36 && placed < 5; tries++) {
        const w = 24;
        const h = 20;
        const px = Math.round(WALL_THICK + 64 + rng() * (WORLD_W - WALL_THICK * 2 - 152));
        const py = Math.round(WALL_THICK + 52 + rng() * (WORLD_H - WALL_THICK * 2 - 124));
        if (this._nearDoorway(px + w / 2, py + h / 2, 54)) continue;
        if (dist(px + w / 2, py + h / 2, cx, cy) < 50) continue;
        if (this.pillars.some((p) => dist(p.x, p.y, px, py) < 58)) continue;
        this.pillars.push({ x: px, y: py, w, h, capH: 10 });
        placed++;
      }
    }

    // Challenge rooms always add extra spike traps!
    if (isChallenge && this.spikeTraps.length < 4) {
      const extra = [[cx - 72, cy], [cx + 72, cy], [cx, cy - 66], [cx, cy + 66]];
      extra.forEach(([sx, sy], i) => {
        if (!this.hitsWallOrPillar(sx, sy, 18) && !this.inLava(sx, sy, 12)) {
          this.spikeTraps.push({ x: sx, y: sy, r: 15, phase: i, cycle: 3.1, active: false, warn: false, t: (i * 0.75) % 3.1 });
        }
      });
    }
  }

  _nearDoorway(x, y, rad) {
    for (const key of ['N', 'W', 'E', 'S']) {
      const dp = DOOR_POS[key];
      if (dist(x, y, dp.x, dp.y) < rad) return true;
      if (dist(x, y, dp.entryX, dp.entryY) < rad * 0.72) return true;
    }
    return false;
  }

  inLava(x, y, pad = 0) {
    for (const lv of this.lavaPools) {
      if (x + pad > lv.x && x - pad < lv.x + lv.w && y + pad > lv.y && y - pad < lv.y + lv.h) {
        return true;
      }
    }
    return false;
  }

  openAllDoors() {
    for (const d of this.doors) d.open = true;
    if (this.floorPortal) this.floorPortal.active = true;
  }

  updateHazards(dt, engine) {
    const p = engine.player;

    // Spike traps cycle: 0..1.7s calm, 1.7..2.35s amber telegraph, 2.35..3.1s active spikes
    for (const st of this.spikeTraps) {
      const wasActive = st.active;
      st.t = (st.t + dt) % st.cycle;
      const warnAt = st.cycle - 1.35;
      const actAt = st.cycle - 0.72;
      st.warn = st.t >= warnAt && st.t < actAt;
      st.active = st.t >= actAt;

      if (st.active && !wasActive) {
        if (dist(st.x, st.y, p.x, p.y) < 160) engine.audio.playTrapSnap();
      }
      if (st.active) {
        if (p.dashTimer <= 0 && dist(st.x, st.y, p.x, p.y) <= st.r + p.r - 2) {
          p.takeDamage(10, engine);
        }
        for (const e of engine.enemies) {
          if (e.dead || e.isBoss) continue;
          if (dist(st.x, st.y, e.x, e.y) <= st.r + e.r - 2 && e.flashTimer <= 0) {
            engine.damageEnemy(e, 14, { color: '#ffd978', isDot: true });
          }
        }
      }
    }

    // Lava pools burn walkers (safe to dash over!)
    if (p.dashTimer <= 0 && this.inLava(p.x, p.y, -2)) {
      p.takeDamage(9, engine);
    }
    for (const e of engine.enemies) {
      if (e.dead || e.type === 'spore_weaver' || e.type === 'prism_sentinel') continue;
      if (this.inLava(e.x, e.y, -2) && e.burnTimer < 0.5) {
        e.burnTimer = 2.0;
        e.burnDps = Math.max(e.burnDps, 6);
      }
    }
  }

  _bakeStaticLayer(rng) {
    const ctx = this.staticLayer.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tiles = this.sprites.biomes[this.biome.id];

    ctx.fillStyle = this.biome.bg;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    for (let r = 2; r < WORLD_ROWS - 2; r++) {
      for (let c = 2; c < WORLD_COLS - 2; c++) {
        const v = this.floorMap[r][c];
        ctx.drawImage(tiles.floors[v], c * TILE_SIZE, r * TILE_SIZE);
      }
    }

    // Subtle scattered skull debris
    for (let i = 0; i < 6; i++) {
      const sx = Math.round(WALL_THICK + 22 + rng() * (WORLD_W - WALL_THICK * 2 - 44));
      const sy = Math.round(WALL_THICK + 22 + rng() * (WORLD_H - WALL_THICK * 2 - 44));
      if (dist(sx, sy, WORLD_W / 2, WORLD_H / 2) < 60) continue;
      ctx.globalAlpha = 0.72;
      ctx.drawImage(this.sprites.skullProp.canvas, sx, sy);
    }
    ctx.globalAlpha = 1;

    // Pixel-stepped center floor medallion
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 46, this.biome.floorRune, 0.36, 2);
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 32, this.biome.floorAccent, 0.45, 2);
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 18, this.biome.floorRune, 0.25, 2);

    // Outer walls
    for (let r = 0; r < WORLD_ROWS; r++) {
      for (let c = 0; c < WORLD_COLS; c++) {
        const isBorder = r < 2 || r >= WORLD_ROWS - 2 || c < 2 || c >= WORLD_COLS - 2;
        if (!isBorder) continue;
        if (r === 1 || r === WORLD_ROWS - 2 || c === 1 || c === WORLD_COLS - 2) {
          ctx.drawImage(tiles.wall, c * TILE_SIZE, r * TILE_SIZE);
        } else {
          ctx.fillStyle = this.biome.wallTop;
          ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(WALL_THICK, WALL_THICK, WORLD_W - WALL_THICK * 2, 7);
  }

  _drawPixelCircleRing(ctx, cx, cy, r, color, alpha = 1, step = 2) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    const count = Math.max(16, Math.round(r * 3.2));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const px = Math.round((cx + Math.cos(a) * r) / step) * step;
      const py = Math.round((cy + Math.sin(a) * r) / step) * step;
      ctx.fillRect(px, py, step, step);
    }
    ctx.restore();
  }

  damageUrnsInRadius(x, y, radius, onBreak) {
    let broken = 0;
    for (const u of this.urns) {
      if (u.broken) continue;
      if (dist(x, y, u.x, u.y) <= radius + u.r) {
        u.broken = true;
        broken += 1;
        if (onBreak) onBreak(u);
      }
    }
    return broken;
  }

  damageCrystalsInRadius(x, y, radius, onExplode) {
    let hit = 0;
    for (const c of this.crystals) {
      if (c.exploded) continue;
      if (dist(x, y, c.x, c.y) <= radius + c.r) {
        c.exploded = true;
        hit += 1;
        if (onExplode) onExplode(c);
      }
    }
    return hit;
  }

  constrainEntity(ent) {
    const minX = WALL_THICK + ent.r;
    const maxX = WORLD_W - WALL_THICK - ent.r;
    const minY = WALL_THICK + ent.r;
    const maxY = WORLD_H - WALL_THICK - ent.r;
    let hitWall = false;
    if (ent.x < minX) { ent.x = minX; hitWall = true; }
    if (ent.x > maxX) { ent.x = maxX; hitWall = true; }
    if (ent.y < minY) { ent.y = minY; hitWall = true; }
    if (ent.y > maxY) { ent.y = maxY; hitWall = true; }

    for (const p of this.pillars) {
      if (resolveCircleRect(ent, p.x, p.y, p.w, p.h)) hitWall = true;
    }
    return hitWall;
  }

  hitsWallOrPillar(x, y, r = 2) {
    if (
      x - r < WALL_THICK ||
      x + r > WORLD_W - WALL_THICK ||
      y - r < WALL_THICK ||
      y + r > WORLD_H - WALL_THICK
    ) return true;
    for (const p of this.pillars) {
      if (x + r > p.x && x - r < p.x + p.w && y + r > p.y && y - r < p.y + p.h) return true;
    }
    return false;
  }

  findOpenSpawnPoint(playerX, playerY, minDist = 78) {
    for (let tries = 0; tries < 50; tries++) {
      const x = WALL_THICK + 28 + Math.random() * (WORLD_W - WALL_THICK * 2 - 56);
      const y = WALL_THICK + 28 + Math.random() * (WORLD_H - WALL_THICK * 2 - 56);
      if (dist(x, y, playerX, playerY) < minDist) continue;
      if (this.hitsWallOrPillar(x, y, 16)) continue;
      if (this.inLava(x, y, 10)) continue;
      return { x, y };
    }
    return {
      x: playerX < WORLD_W / 2 ? WORLD_W - 96 : 96,
      y: playerY < WORLD_H / 2 ? WORLD_H - 96 : 96,
    };
  }

  queuePortal(x, y, type, elite = null, delay = 0.95) {
    this.portals.push({ x, y, type, elite, t: 0, delay });
  }

  updatePortals(dt, onSpawn) {
    for (let i = this.portals.length - 1; i >= 0; i--) {
      const p = this.portals[i];
      p.t += dt;
      if (p.t >= p.delay) {
        this.portals.splice(i, 1);
        onSpawn(p.type, p.x, p.y, p.elite);
      }
    }
  }

  // Fallback 2D renderer (used only if WebGL unavailable)
  renderFloor(ctx) {
    ctx.drawImage(this.staticLayer, 0, 0);
  }

  renderLighting() {}

  getRenderProps(time) {
    const tiles = this.sprites.biomes[this.biome.id];
    const items = [];
    for (const p of this.pillars) {
      items.push({
        sortY: p.y + p.h,
        draw: (ctx) => ctx.drawImage(tiles.pillar, Math.round(p.x), Math.round(p.y - p.capH)),
      });
    }
    for (const b of this.braziers) {
      items.push({
        sortY: b.y + 6,
        draw: (ctx) => {
          const fi = Math.floor(time * 9 + b.phase * 2) % this.sprites.brazier.length;
          const sp = this.sprites.brazier[fi];
          ctx.drawImage(sp.canvas, Math.round(b.x - sp.w / 2), Math.round(b.y - sp.h / 2));
        },
      });
    }
    return items;
  }
}
