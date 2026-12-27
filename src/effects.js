// Visual juice & effects: particles, slash arcs, shockwaves, lightning, lasers, decals, floating numbers

import { randRange, clamp } from './palette.js';

export class EffectsManager {
  constructor() {
    this.particles = [];
    this.slashes = [];
    this.rings = [];
    this.bolts = [];
    this.beams = [];
    this.pillars = [];
    this.decals = [];
    this.texts = [];
    this.afterimages = [];
    this.clones = [];
    this.echoSlashes = [];
    this.reducedMotion = false;
  }

  clear() {
    this.particles.length = 0;
    this.slashes.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.beams.length = 0;
    this.pillars.length = 0;
    this.decals.length = 0;
    this.texts.length = 0;
    this.afterimages.length = 0;
    this.clones.length = 0;
    this.echoSlashes.length = 0;
  }

  spawnParticles(x, y, count, opts = {}) {
    const {
      colors = ['#ff9642', '#ffd566', '#ff5226'],
      speedMin = 25,
      speedMax = 95,
      lifeMin = 0.22,
      lifeMax = 0.52,
      sizeMin = 1,
      sizeMax = 3,
      gravity = 0,
      spread = Math.PI * 2,
      angle = 0,
      drag = 0.92,
    } = opts;

    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.45)) : count;
    for (let i = 0; i < actualCount; i++) {
      const a = angle + randRange(-spread / 2, spread / 2);
      const sp = randRange(speedMin, speedMax);
      const life = randRange(lifeMin, lifeMax);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: randRange(sizeMin, sizeMax),
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity,
        drag,
      });
    }
    if (this.particles.length > 420) {
      this.particles.splice(0, this.particles.length - 420);
    }
  }

  spawnSlashArc(x, y, angle, arc, radius, opts = {}) {
    const {
      color = '#ffe285',
      edge = '#ff6e2a',
      dur = 0.16,
      dir = 1,
      thickness = 9,
      isSpin = false,
    } = opts;
    this.slashes.push({
      x, y, angle, arc, radius, color, edge, dur, t: 0, dir, thickness, isSpin,
    });
  }

  spawnRing(x, y, maxRadius, color = '#ff8e3c', dur = 0.3, width = 3) {
    this.rings.push({ x, y, maxRadius, color, dur, t: 0, width });
  }

  spawnLightning(x1, y1, x2, y2, color = '#aefafa', dur = 0.18) {
    const pts = [{ x: x1, y: y1 }];
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      pts.push({
        x: x1 + (x2 - x1) * f + randRange(-7, 7),
        y: y1 + (y2 - y1) * f + randRange(-7, 7),
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, dur, t: 0 });
  }

  spawnBeam(x1, y1, x2, y2, core = '#ffffff', outer = '#4ce6e6', width = 5, dur = 0.24) {
    this.beams.push({ x1, y1, x2, y2, core, outer, width, dur, t: 0 });
  }

  spawnPillar(x, y, radius, color = '#ff6e2a', dur = 0.45) {
    this.pillars.push({ x, y, radius, color, dur, t: 0 });
  }

  spawnDecal(x, y, kind = 'scorch', radius = 10, life = 10) {
    this.decals.push({ x, y, kind, radius, life, maxLife: life });
    if (this.decals.length > 40) {
      this.decals.shift();
    }
  }

  spawnText(x, y, text, color = '#fffdf7', opts = {}) {
    const { crit = false, heal = false, vy = -44, dur = 0.72 } = opts;
    this.texts.push({
      x: x + randRange(-5, 5),
      y: y + randRange(-3, 2),
      text: String(text),
      color,
      crit,
      heal,
      vy,
      vx: randRange(-14, 14),
      dur,
      t: 0,
    });
  }

  spawnAfterimage(sprite, x, y, flip, color = '#9b6bff', dur = 0.22) {
    this.afterimages.push({ sprite, x, y, flip, color, dur, t: 0 });
  }

  spawnClone(x, y, sprite, flip, damage, radius, delay = 0.45) {
    this.clones.push({ x, y, sprite, flip, damage, radius, t: 0, delay, exploded: false });
  }

  spawnEchoSlash(x, y, angle, arc, radius, damage, delay = 0.28) {
    this.echoSlashes.push({ x, y, angle, arc, radius, damage, t: 0, delay, triggered: false });
  }

  update(dt, engine) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t = (p.t || 0) + dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].t += dt;
      if (this.slashes[i].t >= this.slashes[i].dur) this.slashes.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].t += dt;
      if (this.rings[i].t >= this.rings[i].dur) this.rings.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].t += dt;
      if (this.bolts[i].t >= this.bolts[i].dur) this.bolts.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].t += dt;
      if (this.beams[i].t >= this.beams[i].dur) this.beams.splice(i, 1);
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      this.pillars[i].t += dt;
      if (this.pillars[i].t >= this.pillars[i].dur) this.pillars.splice(i, 1);
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i];
      tx.t += dt;
      if (tx.t >= tx.dur) {
        this.texts.splice(i, 1);
        continue;
      }
      tx.x += tx.vx * dt;
      tx.y += tx.vy * dt;
      tx.vy += 90 * dt;
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].t += dt;
      if (this.afterimages[i].t >= this.afterimages[i].dur) this.afterimages.splice(i, 1);
    }

    if (engine) {
      for (let i = this.clones.length - 1; i >= 0; i--) {
        const c = this.clones[i];
        c.t += dt;
        if (c.t >= c.delay && !c.exploded) {
          c.exploded = true;
          engine.detonateClone(c);
          this.clones.splice(i, 1);
        }
      }

      for (let i = this.echoSlashes.length - 1; i >= 0; i--) {
        const s = this.echoSlashes[i];
        s.t += dt;
        if (s.t >= s.delay && !s.triggered) {
          s.triggered = true;
          engine.triggerEchoSlash(s);
          this.echoSlashes.splice(i, 1);
        }
      }
    }
  }

  renderDecals(ctx) {
    for (const d of this.decals) {
      const alpha = clamp(d.life / 2, 0, 1) * 0.72;
      ctx.save();
      ctx.globalAlpha = alpha;
      const rx = Math.round(d.x);
      const ry = Math.round(d.y);
      if (d.kind === 'slime') {
        ctx.fillStyle = '#1b8a7a';
        ctx.beginPath();
        ctx.ellipse(rx, ry, d.radius, d.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ce6c2';
        ctx.fillRect(rx - 3, ry - 2, 2, 2);
        ctx.fillRect(rx + 2, ry + 1, 2, 1);
      } else if (d.kind === 'fire') {
        ctx.fillStyle = '#29120d';
        ctx.beginPath();
        ctx.ellipse(rx, ry, d.radius, d.radius * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6e2a';
        if (Math.floor(d.life * 8) % 2 === 0) {
          ctx.fillRect(rx - 4, ry - 2, 2, 2);
          ctx.fillRect(rx + 2, ry + 1, 2, 2);
        } else {
          ctx.fillRect(rx - 1, ry - 3, 2, 2);
          ctx.fillRect(rx + 3, ry - 1, 2, 2);
        }
      } else {
        ctx.fillStyle = '#0e0914';
        ctx.beginPath();
        ctx.ellipse(rx, ry, d.radius, d.radius * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2b1b26';
        ctx.beginPath();
        ctx.ellipse(rx, ry, d.radius * 0.62, d.radius * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderAfterimages(ctx) {
    for (const a of this.afterimages) {
      const alpha = (1 - a.t / a.dur) * 0.55;
      ctx.save();
      ctx.globalAlpha = alpha;
      const img = a.flip ? a.sprite.flipFlash : a.sprite.flash;
      ctx.drawImage(img, Math.round(a.x - a.sprite.w / 2), Math.round(a.y - a.sprite.h / 2));
      ctx.restore();
    }

    for (const c of this.clones) {
      const f = c.t / c.delay;
      const rx = Math.round(c.x);
      const ry = Math.round(c.y);
      ctx.save();
      ctx.strokeStyle = f > 0.7 ? '#ffe078' : '#a66bff';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(rx, ry, c.radius * (0.4 + f * 0.6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.65 + Math.sin(c.t * 32) * 0.25;
      const img = c.flip ? c.sprite.flipFlash : c.sprite.flash;
      ctx.drawImage(img, Math.round(c.x - c.sprite.w / 2), Math.round(c.y - c.sprite.h / 2));
      ctx.restore();
    }
  }

  renderWorldEffects(ctx) {
    // Pillars (meteor / ultimate fire beams)
    for (const p of this.pillars) {
      const f = p.t / p.dur;
      const alpha = f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8;
      const w = p.radius * (1.2 - f * 0.65);
      const rx = Math.round(p.x);
      const ry = Math.round(p.y);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(rx - w), ry - 200, Math.round(w * 2), 204);
      ctx.fillStyle = '#fff5d1';
      ctx.fillRect(Math.round(rx - w * 0.45), ry - 200, Math.round(w * 0.9), 204);
      ctx.beginPath();
      ctx.ellipse(rx, ry, p.radius * (0.8 + f * 0.5), p.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.restore();
    }

    // Shockwave rings
    for (const r of this.rings) {
      const f = r.t / r.dur;
      const rad = r.maxRadius * (0.2 + 0.8 * (1 - Math.pow(1 - f, 2)));
      ctx.save();
      ctx.globalAlpha = 1 - f;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.width * (1 - f));
      ctx.beginPath();
      ctx.arc(Math.round(r.x), Math.round(r.y), Math.round(rad), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Slash arcs
    for (const s of this.slashes) {
      const f = s.t / s.dur;
      const alpha = 1 - f * f;
      const rx = Math.round(s.x);
      const ry = Math.round(s.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      const start = s.isSpin ? s.angle + f * Math.PI * 1.4 : s.angle - s.arc / 2;
      const end = s.isSpin ? start + Math.PI * 1.85 : s.angle + s.arc / 2;

      // Outer flame/energy sweep
      ctx.strokeStyle = s.edge;
      ctx.lineWidth = Math.max(2, s.thickness * (1 - f * 0.4));
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(rx, ry, s.radius - 2, start, end);
      ctx.stroke();

      // Inner bright core
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1, (s.thickness * 0.45) * (1 - f * 0.35));
      ctx.beginPath();
      ctx.arc(rx, ry, s.radius + 1, start + 0.08, end - 0.08);
      ctx.stroke();
      ctx.restore();
    }

    // Beams (laser)
    for (const b of this.beams) {
      const f = b.t / b.dur;
      const alpha = 1 - f;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = b.outer;
      ctx.lineWidth = b.width * (1.2 - f * 0.6);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = b.core;
      ctx.lineWidth = Math.max(1, b.width * 0.45 * (1 - f * 0.5));
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Lightning bolts
    for (const l of this.bolts) {
      const f = l.t / l.dur;
      ctx.save();
      ctx.globalAlpha = 1 - f;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.pts[0].x, l.pts[0].y);
      for (let i = 1; i < l.pts.length; i++) {
        ctx.lineTo(l.pts[i].x, l.pts[i].y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Particles (snapped to pixel grid)
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      const sz = Math.max(1, Math.round(p.size * (0.4 + alpha * 0.6)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      ctx.restore();
    }
  }

  renderTexts(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tx of this.texts) {
      const f = tx.t / tx.dur;
      ctx.globalAlpha = f > 0.65 ? 1 - (f - 0.65) / 0.35 : 1;
      ctx.font = tx.crit ? 'bold 9px "Press Start 2P", monospace' : 'bold 7px "Silkscreen", monospace';
      const rx = Math.round(tx.x);
      const ry = Math.round(tx.y);
      ctx.fillStyle = '#0c0812';
      ctx.fillText(tx.text, rx + 1, ry);
      ctx.fillText(tx.text, rx - 1, ry);
      ctx.fillText(tx.text, rx, ry + 1);
      ctx.fillText(tx.text, rx, ry - 1);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, rx, ry);
    }
    ctx.restore();
  }
}
