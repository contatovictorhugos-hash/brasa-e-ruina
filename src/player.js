// Player controller & full action-roguelike combat kit

import { clamp, dist, WEAPONS } from './palette.js';
import { drawSprite } from './sprites.js';

export class Player {
  constructor(x, y, sprites, weaponId = 'sword') {
    this.sprites = sprites;
    this.weapon = WEAPONS[weaponId] || WEAPONS.sword;
    this.weaponId = this.weapon.id;
    this.x = x;
    this.y = y;
    this.r = 6;
    this.vx = 0;
    this.vy = 0;

    this.maxHp = 100;
    this.hp = 100;
    this.maxEnergy = 100;
    this.energy = 100;

    this.xp = 0;
    this.level = 1;
    this.xpToNext = 55;

    this.baseSpeed = 108 * this.weapon.speedBonus;
    this.aimAngle = 0;
    this.facingLeft = false;
    this.animTime = 0;
    this.moving = false;

    // Combat state
    this.attackCd = 0;
    this.comboStep = 0; // 0 = ready for 1, 1 = next is 2, 2 = next is 3
    this.comboResetTimer = 0;
    this.attackBuffer = 0;
    this.swingAnim = 0;
    this.swingDir = 1;
    this.swingAngle = 0;
    this.swingRadius = 0;
    this.lungeVx = 0;
    this.lungeVy = 0;

    // Skills
    this.waveCd = 0;
    this.dashMaxCd = 1.6;
    this.dashRecharge = 0;
    this.maxDashCharges = 1;
    this.dashCharges = 1;
    this.dashTimer = 0;
    this.dashDirX = 1;
    this.dashDirY = 0;
    this.dashHitSet = new Set();
    this.afterimageTimer = 0;

    this.novaMaxCd = 5.5;
    this.novaCd = 0;
    this.spearMaxCd = 4.5;
    this.spearCd = 0;

    this.ultCharge = 0; // 0..100
    this.incandescentTimer = 0;
    this.shieldHits = 0;

    // Defense / Juice
    this.invulnTimer = 0;
    this.hurtFlash = 0;
    this.slowTimer = 0;

    // Orbital wisp (from relic)
    this.wispAngle = 0;
    this.wispFireCd = 0;

    // Relics & modifier stats
    this.relicCounts = {};
    this.relicOrder = [];
    this.mods = {
      damageMult: 1,
      speedMult: 1,
      cdMult: this.weapon.cdBonus,
      critChance: 0.08 + this.weapon.critBonus,
      energyRegenMult: 1,
      energyOnHit: 3,
      burnOnHit: 0,
      dashClone: 0,
      tripleWave: 0,
      frostNova: 0,
      spearBonus: 0,
      spearRicochet: 0,
      orbitalWisp: 0,
      vampiric: 0,
      chainLightning: 0,
      shadowEcho: 0,
      ultChargeMult: 1,
      incandescentShield: 0,
      soulMult: 1,
      healOnClear: 0,
      dashFire: 0,
      extraCrystals: 0,
      crystalPower: 1,
      bossSlayer: 0,
    };
  }

  addRelic(relic) {
    if (!this.relicCounts[relic.id]) {
      this.relicCounts[relic.id] = 0;
      this.relicOrder.push(relic);
    }
    this.relicCounts[relic.id] += 1;
    relic.apply(this);
  }

  addUltCharge(amount) {
    this.ultCharge = clamp(this.ultCharge + amount * this.mods.ultChargeMult, 0, 100);
  }

  heal(amount, effects) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = Math.round(this.hp - before);
    if (gained > 0 && effects) {
      effects.spawnText(this.x, this.y - 12, `+${gained}`, '#52f08e', { heal: true, vy: -32 });
      effects.spawnParticles(this.x, this.y, 6, {
        colors: ['#52f08e', '#c7ffda'],
        speedMin: 18,
        speedMax: 44,
        lifeMin: 0.25,
        lifeMax: 0.48,
      });
    }
    return gained;
  }

  takeDamage(amount, engine) {
    if (this.invulnTimer > 0 || this.dashTimer > 0) return false;
    if (this.shieldHits > 0) {
      this.shieldHits -= 1;
      this.invulnTimer = 0.55;
      engine.effects.spawnRing(this.x, this.y, 24, '#ffd978', 0.26, 2);
      engine.effects.spawnText(this.x, this.y - 12, 'ESCUDO', '#ffe285');
      engine.audio.playHit(true);
      return false;
    }

    const dmg = Math.max(1, Math.round(amount));
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnTimer = 0.65;
    this.hurtFlash = 0.16;
    engine.addShake(6.5);
    engine.hitstop = Math.max(engine.hitstop, 0.05);
    engine.audio.playPlayerHurt();
    engine.effects.spawnText(this.x, this.y - 12, `-${dmg}`, '#ff5c6c', { crit: true });
    engine.effects.spawnParticles(this.x, this.y, 12, {
      colors: ['#ff4258', '#fff5d1', '#b01c2e'],
      speedMin: 40,
      speedMax: 110,
      lifeMin: 0.2,
      lifeMax: 0.45,
    });
    engine.breakCombo();
    return true;
  }

  getDamageMultiplier() {
    const inc = this.incandescentTimer > 0 ? 1.25 : 1;
    return this.mods.damageMult * inc;
  }

  rollCrit() {
    return Math.random() < this.mods.critChance;
  }

  queueAttack() {
    this.attackBuffer = 0.14;
  }

  tryWave(engine) {
    if (this.waveCd > 0 || this.energy < 25) return false;
    this.energy -= 25;
    this.waveCd = 0.46 * this.mods.cdMult;

    const isHammer = this.weaponId === 'hammer';
    const isDaggers = this.weaponId === 'daggers';

    let baseDmg = 30 * this.getDamageMultiplier();
    let count = 1 + this.mods.tripleWave * 2;
    let spread = count === 1 ? 0 : 0.24;
    let speed = 225;
    let projR = 11;
    let projColor = '#4ce6e6';
    let burnOnWave = 0;

    if (isHammer) {
      baseDmg = 40 * this.getDamageMultiplier();
      speed = 178;
      projR = 15;
      projColor = '#ff8e3c';
      burnOnWave = 1;
    } else if (isDaggers) {
      baseDmg = 21 * this.getDamageMultiplier();
      count = 2 + this.mods.tripleWave * 2;
      spread = 0.19;
      speed = 268;
      projR = 8;
      projColor = '#c48aff';
    }

    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i - (count - 1) / 2) * spread;
      const a = this.aimAngle + offset;
      engine.playerProjectiles.push({
        kind: 'wave',
        x: this.x + Math.cos(a) * 10,
        y: this.y + Math.sin(a) * 10,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        angle: a,
        r: projR,
        damage: baseDmg * (i === Math.floor(count / 2) ? 1 : 0.85),
        life: isHammer ? 0.82 : 0.92,
        maxLife: isHammer ? 0.82 : 0.92,
        pierce: 99,
        hitIds: new Set(),
        bounces: 0,
        color: projColor,
        burn: burnOnWave,
      });
    }

    this.swingAnim = 0.16;
    this.swingAngle = this.aimAngle;
    this.swingDir *= -1;
    if (isHammer) engine.audio.playHammerSlam(2);
    else if (isDaggers) engine.audio.playDaggerSlash(2);
    else engine.audio.playWave();
    engine.addShake(isHammer ? 3.5 : 2.2);
    engine.effects.spawnParticles(
      this.x + Math.cos(this.aimAngle) * 10,
      this.y + Math.sin(this.aimAngle) * 10,
      8,
      {
        colors: [projColor, '#ffffff'],
        angle: this.aimAngle,
        spread: 1.0,
        speedMin: 40,
        speedMax: 100,
      }
    );
    return true;
  }

  tryDash(moveX, moveY, engine) {
    if (this.dashCharges <= 0 || this.dashTimer > 0) return false;
    this.dashCharges -= 1;
    this.dashTimer = 0.17;
    this.dashHitSet.clear();
    this.afterimageTimer = 0;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      this.dashDirX = moveX / len;
      this.dashDirY = moveY / len;
    } else {
      this.dashDirX = Math.cos(this.aimAngle);
      this.dashDirY = Math.sin(this.aimAngle);
    }

    // Spawn explosive shadow clone relic
    if (this.mods.dashClone > 0) {
      const frame = this.sprites.hero[0];
      engine.effects.spawnClone(
        this.x,
        this.y,
        frame,
        this.facingLeft,
        (36 + this.mods.dashClone * 22) * this.getDamageMultiplier(),
        44,
        0.45
      );
    }

    engine.audio.playDash();
    engine.effects.spawnParticles(this.x, this.y, 10, {
      colors: ['#a66bff', '#d9c2ff', '#4ce6e6'],
      speedMin: 25,
      speedMax: 85,
      lifeMin: 0.18,
      lifeMax: 0.36,
    });
    return true;
  }

  tryNova(engine) {
    if (this.novaCd > 0) return false;
    this.novaCd = this.novaMaxCd * this.mods.cdMult;
    const radius = 70;
    const isFrost = this.mods.frostNova > 0;
    const dmg = 38 * this.getDamageMultiplier();

    engine.audio.playNova();
    engine.addShake(5.5);
    engine.hitstop = Math.max(engine.hitstop, 0.045);

    engine.effects.spawnRing(this.x, this.y, radius, isFrost ? '#7ffafa' : '#ff6e2a', 0.34, 6);
    engine.effects.spawnRing(this.x, this.y, radius * 0.72, '#fff5d1', 0.25, 3);
    engine.effects.spawnDecal(this.x, this.y, 'scorch', 22, 10);
    engine.effects.spawnParticles(this.x, this.y, 26, {
      colors: isFrost
        ? ['#7ffafa', '#4ce6e6', '#ffffff', '#ff9642']
        : ['#ff5226', '#ff9642', '#ffe278', '#fff8d4'],
      speedMin: 60,
      speedMax: 165,
      lifeMin: 0.26,
      lifeMax: 0.56,
      sizeMin: 2,
      sizeMax: 3,
    });

    // Clear nearby enemy projectiles & smash urns
    engine.clearEnemyProjectilesInRadius(this.x, this.y, radius + 6);
    engine.smashUrns(this.x, this.y, radius);

    // Hit enemies
    for (const e of engine.enemies) {
      if (e.dead) continue;
      if (dist(this.x, this.y, e.x, e.y) <= radius + e.r) {
        const crit = this.rollCrit();
        const a = Math.atan2(e.y - this.y, e.x - this.x);
        engine.damageEnemy(e, dmg * (crit ? 1.75 : 1), {
          crit,
          kbX: Math.cos(a) * 180,
          kbY: Math.sin(a) * 180,
          burn: 1 + (this.mods.burnOnHit > 0 ? 1 : 0),
          chill: isFrost ? 3.0 + this.mods.frostNova * 0.8 : 0,
          source: 'nova',
        });
      }
    }
    return true;
  }

  trySpears(engine) {
    if (this.spearCd > 0) return false;
    this.spearCd = this.spearMaxCd * this.mods.cdMult;
    const count = 5 + this.mods.spearBonus;
    const baseDmg = 18 * this.getDamageMultiplier();
    const spread = Math.min(1.05, 0.55 + count * 0.04);

    engine.audio.playSpectralBlades();
    for (let i = 0; i < count; i++) {
      const f = count === 1 ? 0 : i / (count - 1) - 0.5;
      const a = this.aimAngle + f * spread;
      const sp = 215;
      engine.playerProjectiles.push({
        kind: 'spear',
        x: this.x + Math.cos(a) * 8,
        y: this.y + Math.sin(a) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        angle: a,
        r: 4,
        damage: baseDmg,
        life: 1.5,
        maxLife: 1.5,
        pierce: 2,
        hitIds: new Set(),
        bounces: this.mods.spearRicochet,
        homing: true,
      });
    }
    engine.effects.spawnParticles(this.x, this.y, 10, {
      colors: ['#7ffafa', '#4ce6e6', '#ffffff'],
      angle: this.aimAngle,
      spread: 1.2,
      speedMin: 35,
      speedMax: 95,
    });
    return true;
  }

  tryUltimate(engine) {
    if (this.ultCharge < 100) return false;
    this.ultCharge = 0;
    this.incandescentTimer = 5.0;
    if (this.mods.incandescentShield > 0) {
      this.shieldHits = Math.max(this.shieldHits, this.mods.incandescentShield + 1);
    }

    engine.audio.playUltimate();
    engine.addShake(9);
    engine.hitstop = 0.085;
    engine.flashAlpha = 0.42;

    // Clear enemy bullets across generous area
    engine.clearEnemyProjectilesInRadius(this.x, this.y, 260);
    this.heal(15, engine.effects);
    engine.effects.spawnRing(this.x, this.y, 120, '#ffd978', 0.45, 5);

    // Strike up to 8 closest living enemies with flame pillars
    const targets = engine.enemies
      .filter((e) => !e.dead)
      .sort((a, b) => dist(this.x, this.y, a.x, a.y) - dist(this.x, this.y, b.x, b.y))
      .slice(0, 8);

    const dmg = 75 * this.getDamageMultiplier();
    let healedCount = 0;
    for (const e of targets) {
      engine.effects.spawnPillar(e.x, e.y, 22, '#ff6e2a', 0.52);
      engine.effects.spawnDecal(e.x, e.y, 'scorch', 16, 12);
      engine.effects.spawnRing(e.x, e.y, 32, '#ffe278', 0.34, 3);
      engine.effects.spawnParticles(e.x, e.y, 14, {
        colors: ['#ff5226', '#ffd566', '#fff8d4'],
        speedMin: 40,
        speedMax: 120,
      });

      const crit = this.rollCrit();
      const dealt = engine.damageEnemy(e, dmg * (crit ? 1.5 : 1), {
        crit,
        burn: 2,
        kbX: (e.x - this.x) * 1.6,
        kbY: (e.y - this.y) * 1.6,
        source: 'ult',
      });
      if (dealt > 0 && this.mods.vampiric > 0) healedCount++;
    }

    if (healedCount > 0) {
      this.heal(healedCount * this.mods.vampiric, engine.effects);
    }

    // If no enemies, still summon dramatic surrounding pillars
    if (targets.length === 0) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        engine.effects.spawnPillar(this.x + Math.cos(a) * 56, this.y + Math.sin(a) * 42, 18, '#ff6e2a', 0.45);
      }
    }
    return true;
  }

  _executeComboStep(engine) {
    const step = this.comboStep + 1; // 1, 2, 3
    this.comboStep = step % 3;
    this.comboResetTimer = 0.65;
    const speedBonus = this.incandescentTimer > 0 ? 0.72 : 1;
    const isHammer = this.weaponId === 'hammer';
    const isDaggers = this.weaponId === 'daggers';

    let range = 38;
    let arc = (128 * Math.PI) / 180;
    let dmg = 16;
    let cd = 0.22 * speedBonus;
    let kb = 95;
    let isSpin = false;
    let color = '#ffe8a3';
    let edge = '#ff6e2a';

    if (isHammer) {
      range = step === 3 ? 58 : 44;
      arc = step === 3 ? Math.PI * 2 : (155 * Math.PI) / 180;
      dmg = step === 1 ? 26 : (step === 2 ? 31 : 48);
      cd = (step === 3 ? 0.44 : 0.34) * speedBonus;
      kb = step === 3 ? 280 : 175;
      isSpin = step === 3;
      color = '#fff2c4';
      edge = '#ff5c26';
      this.lungeVx += Math.cos(this.aimAngle) * (step === 3 ? 110 : 80);
      this.lungeVy += Math.sin(this.aimAngle) * (step === 3 ? 110 : 80);
      if (step === 3) {
        engine.addShake(6.2);
        engine.effects.spawnDecal(this.x, this.y, 'scorch', 20, 9);
      }
    } else if (isDaggers) {
      range = step === 3 ? 42 : 34;
      arc = step === 3 ? Math.PI * 2 : (115 * Math.PI) / 180;
      dmg = step === 1 ? 12 : (step === 2 ? 15 : 27);
      cd = (step === 3 ? 0.22 : 0.14) * speedBonus;
      kb = step === 3 ? 130 : 65;
      isSpin = step === 3;
      color = '#f5e8ff';
      edge = '#b07aff';
      this.lungeVx += Math.cos(this.aimAngle) * (step === 3 ? 195 : 120);
      this.lungeVy += Math.sin(this.aimAngle) * (step === 3 ? 195 : 120);
      if (step === 3) engine.addShake(3.2);
    } else {
      if (step === 2) {
        range = 40;
        arc = (140 * Math.PI) / 180;
        dmg = 20;
        cd = 0.24 * speedBonus;
        kb = 115;
        color = '#ffffff';
        edge = '#ff9642';
        this.lungeVx += Math.cos(this.aimAngle) * 135;
        this.lungeVy += Math.sin(this.aimAngle) * 135;
      } else if (step === 3) {
        range = 48;
        arc = Math.PI * 2;
        dmg = 34;
        cd = 0.34 * speedBonus;
        kb = 210;
        isSpin = true;
        color = '#fff8d4';
        edge = '#ff4824';
        this.lungeVx += Math.cos(this.aimAngle) * 165;
        this.lungeVy += Math.sin(this.aimAngle) * 165;
        engine.addShake(4.2);
      }
    }

    this.attackCd = cd;
    this.swingAnim = step === 3 ? 0.22 : 0.14;
    this.swingAngle = this.aimAngle;
    this.swingDir = step === 2 ? -1 : 1;
    this.swingRadius = range;

    if (isHammer) engine.audio.playHammerSlam(step);
    else if (isDaggers) engine.audio.playDaggerSlash(step);
    else engine.audio.playSlash(step);

    engine.effects.spawnSlashArc(this.x, this.y, this.aimAngle, arc, range - 10, {
      color,
      edge,
      dur: step === 3 ? 0.24 : 0.15,
      dir: this.swingDir,
      thickness: isHammer ? (step === 3 ? 13 : 10) : (isDaggers ? 6 : (step === 3 ? 11 : 8)),
      isSpin,
    });

    if (isDaggers && step === 3) {
      engine.effects.spawnSlashArc(this.x, this.y, this.aimAngle + Math.PI, Math.PI, range - 14, {
        color: '#aefafa',
        edge: '#4ce6e6',
        dur: 0.2,
        thickness: 6,
        isSpin: false,
      });
    }

    if (step === 3) {
      engine.effects.spawnRing(this.x, this.y, range, edge, 0.26, isHammer ? 4 : 3);
      engine.effects.spawnParticles(this.x, this.y, isHammer ? 18 : 14, {
        colors: [edge, color, '#ffd566'],
        speedMin: 45,
        speedMax: isHammer ? 145 : 120,
      });
    }

    // Break nearby urns on every swing
    engine.smashUrns(
      this.x + Math.cos(this.aimAngle) * 14,
      this.y + Math.sin(this.aimAngle) * 14,
      range * 0.72
    );

    // Shadow echo relic delayed slash
    if (this.mods.shadowEcho > 0) {
      engine.effects.spawnEchoSlash(
        this.x,
        this.y,
        this.aimAngle,
        arc,
        range,
        dmg * 0.6 * this.mods.shadowEcho * this.getDamageMultiplier(),
        0.26
      );
    }

    const totalDmg = dmg * this.getDamageMultiplier();
    let hitCount = 0;

    for (const e of engine.enemies) {
      if (e.dead) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d > range + e.r) continue;
      if (!isSpin) {
        const ea = Math.atan2(e.y - this.y, e.x - this.x);
        let diff = ea - this.aimAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > arc / 2 + 0.18) continue;
      }

      hitCount++;
      const crit = this.rollCrit();
      const hitAngle = Math.atan2(e.y - this.y, e.x - this.x);
      engine.damageEnemy(e, totalDmg * (crit ? 1.75 : 1), {
        crit,
        kbX: Math.cos(hitAngle) * kb,
        kbY: Math.sin(hitAngle) * kb,
        burn: this.mods.burnOnHit > 0 || step === 3 ? Math.max(1, this.mods.burnOnHit) : 0,
        source: step === 3 ? 'combo3' : 'combo',
      });

      this.energy = Math.min(this.maxEnergy, this.energy + this.mods.energyOnHit);
      this.addUltCharge(step === 3 ? 4.5 : 2.6);

      if (this.mods.chainLightning > 0 && (crit || step === 3)) {
        engine.triggerChainLightning(e, (14 + this.mods.chainLightning * 10) * this.getDamageMultiplier(), 3);
      }
    }

    if (hitCount > 0) {
      if (step === 3) {
        engine.hitstop = Math.max(engine.hitstop, 0.055);
        if (this.mods.vampiric > 0) {
          this.heal(hitCount * this.mods.vampiric, engine.effects);
        }
      } else {
        engine.hitstop = Math.max(engine.hitstop, 0.025);
        engine.addShake(1.6);
      }
    }
  }

  update(dt, input, engine) {
    // Timers
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.attackBuffer > 0) this.attackBuffer -= dt;
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.swingAnim > 0) this.swingAnim -= dt;
    if (this.waveCd > 0) this.waveCd -= dt;
    if (this.novaCd > 0) this.novaCd -= dt;
    if (this.spearCd > 0) this.spearCd -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;

    if (this.incandescentTimer > 0) {
      this.incandescentTimer -= dt;
      if (Math.random() < dt * 24) {
        engine.effects.spawnParticles(this.x + (Math.random() - 0.5) * 12, this.y + 4, 1, {
          colors: ['#ff6e2a', '#ffd566', '#fff8d4'],
          angle: -Math.PI / 2,
          spread: 0.7,
          speedMin: 18,
          speedMax: 42,
          lifeMin: 0.2,
          lifeMax: 0.4,
        });
      }
    }

    // Energy regen
    this.energy = Math.min(this.maxEnergy, this.energy + 18 * this.mods.energyRegenMult * dt);

    // Dash charge recharge
    if (this.dashCharges < this.maxDashCharges) {
      this.dashRecharge += dt;
      const req = this.dashMaxCd * this.mods.cdMult;
      if (this.dashRecharge >= req) {
        this.dashRecharge -= req;
        this.dashCharges += 1;
      }
    } else {
      this.dashRecharge = 0;
    }

    // Movement vector
    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    if (mx !== 0 && my !== 0) {
      const inv = 1 / Math.SQRT2;
      mx *= inv;
      my *= inv;
    }

    // Aiming (mouse or movement fallback)
    if (input.hasMouse) {
      this.aimAngle = Math.atan2(input.mouseWorldY - this.y, input.mouseWorldX - this.x);
    } else if (mx !== 0 || my !== 0) {
      this.aimAngle = Math.atan2(my, mx);
    }
    this.facingLeft = Math.cos(this.aimAngle) < -0.05;

    // Buffered combo attack
    if (this.attackBuffer > 0 && this.attackCd <= 0 && this.dashTimer <= 0) {
      this.attackBuffer = 0;
      this._executeComboStep(engine);
    }

    // Dash vs walk
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 325;
      this.vx = this.dashDirX * dashSpeed;
      this.vy = this.dashDirY * dashSpeed;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.032;
        const fi = Math.floor(this.animTime * 10) % this.sprites.hero.length;
        engine.effects.spawnAfterimage(this.sprites.hero[fi], this.x, this.y, this.facingLeft);
        if (this.mods.dashFire > 0) {
          engine.effects.spawnDecal(this.x, this.y + 4, 'player_fire', 11, 2.8 + this.mods.dashFire * 0.8);
        }
      }

      // Pass-through dash damage & smash urns
      engine.smashUrns(this.x, this.y, this.r + 6);
      for (const e of engine.enemies) {
        if (e.dead || this.dashHitSet.has(e.id)) continue;
        if (dist(this.x, this.y, e.x, e.y) <= this.r + e.r + 6) {
          this.dashHitSet.add(e.id);
          engine.damageEnemy(e, 10 * this.getDamageMultiplier(), {
            kbX: this.dashDirX * 80,
            kbY: this.dashDirY * 80,
            source: 'dash',
          });
        }
      }
    } else {
      const slowFactor = this.slowTimer > 0 ? 0.62 : 1;
      const incFactor = this.incandescentTimer > 0 ? 1.25 : 1;
      const maxSp = this.baseSpeed * this.mods.speedMult * incFactor * slowFactor;
      const targetVx = mx * maxSp;
      const targetVy = my * maxSp;
      const accel = mx === 0 && my === 0 ? 18 : 22;
      this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
      this.vy += (targetVy - this.vy) * Math.min(1, accel * dt);

      this.x += (this.vx + this.lungeVx) * dt;
      this.y += (this.vy + this.lungeVy) * dt;
      this.lungeVx *= Math.pow(0.08, dt);
      this.lungeVy *= Math.pow(0.08, dt);
    }

    this.moving = Math.hypot(this.vx, this.vy) > 12;
    this.animTime += dt * (this.moving ? 1.2 : 0.35);

    // Arena boundary & pillars
    engine.arena.constrainEntity(this);

    // Orbital wisp relic
    if (this.mods.orbitalWisp > 0) {
      this.wispAngle += dt * 3.1;
      this.wispFireCd -= dt;
      if (this.wispFireCd <= 0) {
        let closest = null;
        let bestD = 128;
        for (const e of engine.enemies) {
          if (e.dead) continue;
          const d = dist(this.x, this.y, e.x, e.y);
          if (d < bestD) {
            bestD = d;
            closest = e;
          }
        }
        if (closest) {
          this.wispFireCd = Math.max(0.32, 0.78 / Math.sqrt(this.mods.orbitalWisp));
          const wx = this.x + Math.cos(this.wispAngle) * 18;
          const wy = this.y + Math.sin(this.wispAngle) * 18;
          engine.effects.spawnLightning(wx, wy, closest.x, closest.y, '#7ffafa', 0.16);
          engine.audio.playLightning();
          engine.damageEnemy(closest, (11 + this.mods.orbitalWisp * 7) * this.getDamageMultiplier(), {
            source: 'wisp',
          });
        }
      }
    }
  }

  render(ctx, time) {
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + 7, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Incandescent aura
    if (this.incandescentTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#ff9642';
      ctx.globalAlpha = 0.45 + Math.sin(time * 20) * 0.2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry + 2, 12 + Math.sin(time * 16) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Shield ring
    if (this.shieldHits > 0) {
      ctx.save();
      ctx.strokeStyle = '#ffe285';
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rx, ry, 11, time * 2, time * 2 + Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();
    }

    // Hero sprite (blink slightly on invulnerability)
    const blinkSkip = this.invulnTimer > 0 && this.hurtFlash <= 0 && Math.floor(time * 20) % 2 === 0;
    const frameIdx = this.moving ? Math.floor(this.animTime * 9) % 4 : 0;
    const sprite = this.sprites.hero[frameIdx];
    drawSprite(ctx, sprite, this.x, this.y, {
      flip: this.facingLeft,
      flash: this.hurtFlash > 0,
      alpha: this.dashTimer > 0 ? 0.65 : (blinkSkip ? 0.55 : 1),
    });

    // Dynamic equipped weapon orbiting around aim angle
    const swingOffset = this.swingAnim > 0
      ? (this.swingDir * (this.swingAnim / 0.16 - 0.5) * 1.8)
      : 0.45;
    const bAngle = this.aimAngle + swingOffset;
    if (this.weaponId === 'daggers') {
      const dg = this.sprites.dagger;
      for (const s of [-1, 1]) {
        const da = this.aimAngle + s * (0.52 + (this.swingAnim > 0 ? 0.55 : 0));
        const dx = this.x + Math.cos(da) * 7;
        const dy = this.y + Math.sin(da) * 7 + 1;
        ctx.save();
        ctx.translate(Math.round(dx), Math.round(dy));
        ctx.rotate(da);
        ctx.drawImage(dg.canvas, -2, -Math.floor(dg.h / 2));
        ctx.restore();
      }
    } else {
      const wepSp = this.weaponId === 'hammer' ? this.sprites.hammer : this.sprites.blade;
      const bx = this.x + Math.cos(bAngle) * 7;
      const by = this.y + Math.sin(bAngle) * 7 + 1;
      ctx.save();
      ctx.translate(Math.round(bx), Math.round(by));
      ctx.rotate(bAngle);
      ctx.drawImage(wepSp.canvas, -2, -Math.floor(wepSp.h / 2));
      ctx.restore();
    }

    // Orbital Wisp(s)
    if (this.mods.orbitalWisp > 0) {
      const count = Math.min(3, this.mods.orbitalWisp);
      for (let i = 0; i < count; i++) {
        const a = this.wispAngle + (i * Math.PI * 2) / count;
        const wx = Math.round(this.x + Math.cos(a) * 19);
        const wy = Math.round(this.y + Math.sin(a) * 19);
        ctx.fillStyle = '#4ce6e6';
        ctx.fillRect(wx - 2, wy - 2, 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(wx - 1, wy - 1, 3, 3);
      }
    }
  }
}
