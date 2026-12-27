// Arena map generator: offscreen cached floor/walls, wall banners, destructible urns,
// symmetrical stone pillars, pixel-stepped banded torchlight, portals, biomes

import {
  WORLD_COLS, WORLD_ROWS, WORLD_W, WORLD_H, TILE_SIZE, WALL_THICK,
  getBiomeForWave, dist, resolveCircleRect, randRange,
} from './palette.js';

export class Arena {
  constructor(sprites) {
    this.sprites = sprites;
    this.biome = getBiomeForWave(1);
    this.floorMap = [];
    this.pillars = [];
    this.braziers = [];
    this.portals = [];
    this.urns = [];
    this.revision = 0;
    this.staticLayer = document.createElement('canvas');
    this.staticLayer.width = WORLD_W;
    this.staticLayer.height = WORLD_H;
    this.generate(1);
  }

  generate(wave) {
    this.revision += 1;
    this.biome = getBiomeForWave(wave);
    this.floorMap = [];
    this.portals = [];
    this.urns = [];

    // Deterministic pseudo-random per wave so layouts feel curated
    let seed = wave * 2654435761;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < WORLD_ROWS; r++) {
      const row = [];
      for (let c = 0; c < WORLD_COLS; c++) {
        const roll = rng();
        if (roll < 0.56) row.push(0);
        else if (roll < 0.74) row.push(1);
        else if (roll < 0.85) row.push(2);
        else row.push(3);
      }
      this.floorMap.push(row);
    }

    // Symmetrical pillars with generous center & walkways
    const layout = wave % 3;
    if (layout === 1) {
      this.pillars = [
        { x: 152, y: 120, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 152 - 24, y: 120, w: 24, h: 20, capH: 10 },
        { x: 152, y: WORLD_H - 120 - 20, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 152 - 24, y: WORLD_H - 120 - 20, w: 24, h: 20, capH: 10 },
      ];
    } else if (layout === 2) {
      this.pillars = [
        { x: 120, y: 196, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 120 - 24, y: 196, w: 24, h: 20, capH: 10 },
        { x: WORLD_W / 2 - 12, y: 102, w: 24, h: 20, capH: 10 },
        { x: WORLD_W / 2 - 12, y: WORLD_H - 102 - 20, w: 24, h: 20, capH: 10 },
      ];
    } else {
      // Boss / open ring: 4 wide-spaced pillars for clean dodge lanes
      this.pillars = [
        { x: 118, y: 112, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 118 - 24, y: 112, w: 24, h: 20, capH: 10 },
        { x: 118, y: WORLD_H - 112 - 20, w: 24, h: 20, capH: 10 },
        { x: WORLD_W - 118 - 24, y: WORLD_H - 112 - 20, w: 24, h: 20, capH: 10 },
      ];
    }

    // Flickering braziers at arena corners & sides
    this.braziers = [
      { x: WALL_THICK + 28, y: WALL_THICK + 24, phase: 0.0 },
      { x: WORLD_W - WALL_THICK - 28, y: WALL_THICK + 24, phase: 1.4 },
      { x: WALL_THICK + 28, y: WORLD_H - WALL_THICK - 26, phase: 2.3 },
      { x: WORLD_W - WALL_THICK - 28, y: WORLD_H - WALL_THICK - 26, phase: 3.1 },
      { x: WORLD_W / 2, y: WALL_THICK + 18, phase: 0.7 },
      { x: WORLD_W / 2, y: WORLD_H - WALL_THICK - 20, phase: 1.9 },
    ];

    // Pre-bake static dungeon floor, walls, medallion, banners, and skull debris
    this._bakeStaticLayer(rng);

    // Spawn 6 destructible clay urns tucked near corners and pillars
    const urnSpots = [
      { x: WALL_THICK + 56, y: WALL_THICK + 40 },
      { x: WORLD_W - WALL_THICK - 56, y: WALL_THICK + 40 },
      { x: WALL_THICK + 56, y: WORLD_H - WALL_THICK - 44 },
      { x: WORLD_W - WALL_THICK - 56, y: WORLD_H - WALL_THICK - 44 },
      { x: WORLD_W / 2 - 120, y: WALL_THICK + 22 },
      { x: WORLD_W / 2 + 120, y: WORLD_H - WALL_THICK - 24 },
    ];
    for (const pt of urnSpots) {
      if (!this.hitsWallOrPillar(pt.x, pt.y, 10)) {
        this.urns.push({ x: pt.x, y: pt.y, r: 7, broken: false });
      }
    }
  }

  _bakeStaticLayer(rng) {
    const ctx = this.staticLayer.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tiles = this.sprites.biomes[this.biome.id];

    ctx.fillStyle = this.biome.bg;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Inner floor tiles
    for (let r = 2; r < WORLD_ROWS - 2; r++) {
      for (let c = 2; c < WORLD_COLS - 2; c++) {
        const v = this.floorMap[r][c];
        ctx.drawImage(tiles.floors[v], c * TILE_SIZE, r * TILE_SIZE);
      }
    }

    // Subtle scattered skull debris (non-colliding storytelling props)
    for (let i = 0; i < 6; i++) {
      const sx = Math.round(WALL_THICK + 22 + rng() * (WORLD_W - WALL_THICK * 2 - 44));
      const sy = Math.round(WALL_THICK + 22 + rng() * (WORLD_H - WALL_THICK * 2 - 44));
      if (dist(sx, sy, WORLD_W / 2, WORLD_H / 2) < 60) continue;
      ctx.globalAlpha = 0.72;
      ctx.drawImage(this.sprites.skullProp.canvas, sx, sy);
    }
    ctx.globalAlpha = 1;

    // Pixel-stepped center floor medallion (zero anti-aliased vector curves)
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 46, this.biome.floorRune, 0.34, 2);
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 32, this.biome.floorAccent, 0.45, 2);
    this._drawPixelCircleRing(ctx, WORLD_W / 2, WORLD_H / 2, 18, this.biome.floorRune, 0.25, 2);

    // Outer walls
    for (let r = 0; r < WORLD_ROWS; r++) {
      for (let c = 0; c < WORLD_COLS; c++) {
        const isBorder = r < 2 || r >= WORLD_ROWS - 2 || c < 2 || c >= WORLD_COLS - 2;
        if (!isBorder) continue;
        if (r === 1 && c >= 1 && c <= WORLD_COLS - 2) {
          ctx.drawImage(tiles.wall, c * TILE_SIZE, r * TILE_SIZE);
        } else if (r === WORLD_ROWS - 2 && c >= 1 && c <= WORLD_COLS - 2) {
          ctx.drawImage(tiles.wall, c * TILE_SIZE, r * TILE_SIZE);
        } else if (c === 1 || c === WORLD_COLS - 2) {
          ctx.drawImage(tiles.wall, c * TILE_SIZE, r * TILE_SIZE);
        } else {
          ctx.fillStyle = this.biome.wallTop;
          ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Hanging tattered banners along the north wall
    const bannerXs = [104, 214, WORLD_W - 226, WORLD_W - 116];
    for (const bx of bannerXs) {
      ctx.drawImage(this.sprites.wallBanner.canvas, Math.round(bx), 16);
    }

    // Dark drop-shadow rim along north inner wall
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
      if (resolveCircleRect(ent, p.x, p.y, p.w, p.h)) {
        hitWall = true;
      }
    }
    return hitWall;
  }

  hitsWallOrPillar(x, y, r = 2) {
    if (
      x - r < WALL_THICK ||
      x + r > WORLD_W - WALL_THICK ||
      y - r < WALL_THICK ||
      y + r > WORLD_H - WALL_THICK
    ) {
      return true;
    }
    for (const p of this.pillars) {
      if (x + r > p.x && x - r < p.x + p.w && y + r > p.y && y - r < p.y + p.h) {
        return true;
      }
    }
    return false;
  }

  findOpenSpawnPoint(playerX, playerY, minDist = 78) {
    for (let tries = 0; tries < 40; tries++) {
      const x = randRange(WALL_THICK + 26, WORLD_W - WALL_THICK - 26);
      const y = randRange(WALL_THICK + 26, WORLD_H - WALL_THICK - 26);
      if (dist(x, y, playerX, playerY) < minDist) continue;
      if (this.hitsWallOrPillar(x, y, 16)) continue;
      return { x, y };
    }
    return {
      x: playerX < WORLD_W / 2 ? WORLD_W - 88 : 88,
      y: playerY < WORLD_H / 2 ? WORLD_H - 88 : 88,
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

  renderFloor(ctx, time) {
    // Single blit of cached static arena floor/walls/decor!
    ctx.drawImage(this.staticLayer, 0, 0);

    // Animated summoning portals
    for (const p of this.portals) {
      const f = p.t / p.delay;
      const rx = Math.round(p.x);
      const ry = Math.round(p.y);
      const isBoss = p.type === 'ashen_archon' || p.type === 'void_weaver';
      const maxR = isBoss ? 24 : 13;
      const col = p.type === 'void_weaver'
        ? '#c48aff'
        : (isBoss ? '#ff6e2a' : (p.elite ? '#ffd566' : '#b37dff'));

      ctx.save();
      ctx.globalAlpha = 0.28 + f * 0.62;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(rx, ry, Math.round(maxR * (0.4 + f * 0.6)), Math.round(maxR * 0.55 * (0.4 + f * 0.6)), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fff5d1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(rx, ry, Math.round(maxR * f), Math.round(maxR * 0.55 * f), 0, time * 5, time * 5 + Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pixel-stepped banded torchlight (zero anti-aliased radial mixels!)
  renderLighting(ctx, time) {
    ctx.save();
    for (const b of this.braziers) {
      const stepFlick = Math.round((Math.sin(time * 7 + b.phase) + Math.sin(time * 13 + b.phase) * 0.5) * 2) * 2;
      const bx = Math.round(b.x);
      const by = Math.round(b.y - 4);
      const outerR = 46 + stepFlick;
      const midR = 28 + Math.round(stepFlick * 0.5);
      const innerR = 14;

      ctx.fillStyle = this.biome.torchGlow;
      ctx.globalAlpha = 0.26;
      this._fillSteppedDisc(ctx, bx, by, outerR, 2);

      ctx.globalAlpha = 0.34;
      this._fillSteppedDisc(ctx, bx, by, midR, 2);

      ctx.fillStyle = this.biome.torchCore;
      ctx.globalAlpha = 0.4;
      this._fillSteppedDisc(ctx, bx, by, innerR, 2);
    }
    ctx.restore();
  }

  _fillSteppedDisc(ctx, cx, cy, r, snap = 2) {
    const rSq = r * r;
    for (let dy = -r; dy <= r; dy += snap) {
      const rem = rSq - dy * dy;
      if (rem < 0) continue;
      const halfW = Math.floor(Math.sqrt(rem) / snap) * snap;
      if (halfW > 0) {
        ctx.fillRect(cx - halfW, cy + dy, halfW * 2, snap);
      }
    }
  }

  getRenderProps(time) {
    const tiles = this.sprites.biomes[this.biome.id];
    const items = [];
    for (const p of this.pillars) {
      items.push({
        sortY: p.y + p.h,
        draw: (ctx) => {
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.fillRect(Math.round(p.x + 2), Math.round(p.y + p.h - 2), p.w, 6);
          ctx.drawImage(tiles.pillar, Math.round(p.x), Math.round(p.y - p.capH));
        },
      });
    }
    for (const u of this.urns) {
      if (u.broken) continue;
      items.push({
        sortY: u.y + 5,
        draw: (ctx) => {
          const sp = this.sprites.urn;
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath();
          ctx.ellipse(Math.round(u.x), Math.round(u.y + 6), 5, 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(sp.canvas, Math.round(u.x - sp.w / 2), Math.round(u.y - sp.h / 2));
        },
      });
    }
    for (const b of this.braziers) {
      items.push({
        sortY: b.y + 6,
        draw: (ctx) => {
          const frame = Math.floor(time * 9 + b.phase * 2) % this.sprites.brazier.length;
          const sp = this.sprites.brazier[frame];
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.ellipse(Math.round(b.x), Math.round(b.y + 6), 6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(sp.canvas, Math.round(b.x - sp.w / 2), Math.round(b.y - sp.h / 2));
        },
      });
    }
    return items;
  }
}
