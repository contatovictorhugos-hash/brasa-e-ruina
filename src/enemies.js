// 7 Creative Enemy Archetypes + Mini-Slime + Boss "Arconte das Cinzas"

import { dist, angleBetween, randRange, clamp } from './palette.js';
import { drawSprite } from './sprites.js';

let nextEnemyId = 1;

export const BESTIARY = [
  { key: 'ember_mite', name: 'Brasa-Rastejante', desc: 'Avança em ziguezague e salta em investida flamejante.' },
  { key: 'spore_weaver', name: 'Lançador de Esporos', desc: 'Dispara esporos que explodem em 4 gotas tóxicas.' },
  { key: 'prism_sentinel', name: 'Sentinela de Espelho', desc: 'Marca mira laser vermelha antes de disparar feixe arcano.' },
  { key: 'bramble_golem', name: 'Carapaça Espinhosa', desc: 'Brutamontes que esmaga o chão e lança anel de espinhos.' },
  { key: 'rift_blinker', name: 'Espectro da Fenda', desc: 'Teleporta em runa violeta e desfere corte duplo.' },
  { key: 'bell_acolyte', name: 'Necro-Sino', desc: 'Toca o sino para acelerar aliados e dispara almas lentas.' },
  { key: 'fission_ooze', name: 'Slime Prismático', desc: 'Deixa poças lentas e se divide em 2 mini-slimes.' },
  { key: 'ashen_archon', name: 'Arconte das Cinzas', desc: 'Chefe: espirais de brasa, investidas ígneas e meteoros.' },
  { key: 'void_weaver', name: 'Tecelão do Abismo', desc: 'Chefe: grade de lasers, enxames da fenda e orbes orbitais.' },
  { key: 'obsidian_colossus', name: 'Colosso de Obsidiana', desc: 'Chefe: esmagamento vulcânico, cruz de magma e investidas sísmicas.' },
];

export const ENEMY_SPECS = {
  ember_mite: {
    name: 'Brasa-Rastejante', hp: 38, speed: 62, r: 7, damage: 11, xp: 12, score: 45,
    hitColor: '#ff7b3b',
  },
  spore_weaver: {
    name: 'Lançador de Esporos', hp: 46, speed: 42, r: 7, damage: 10, xp: 15, score: 60,
    hitColor: '#aaff54',
  },
  prism_sentinel: {
    name: 'Sentinela de Espelho', hp: 58, speed: 34, r: 7, damage: 14, xp: 19, score: 85,
    hitColor: '#4ce6e6',
  },
  bramble_golem: {
    name: 'Carapaça Espinhosa', hp: 125, speed: 28, r: 10, damage: 16, xp: 28, score: 120,
    hitColor: '#58b863',
  },
  rift_blinker: {
    name: 'Espectro da Fenda', hp: 62, speed: 58, r: 7, damage: 15, xp: 22, score: 105,
    hitColor: '#c48aff',
  },
  bell_acolyte: {
    name: 'Necro-Sino', hp: 68, speed: 36, r: 7, damage: 11, xp: 24, score: 110,
    hitColor: '#ffd978',
  },
  fission_ooze: {
    name: 'Slime Prismático', hp: 54, speed: 38, r: 8, damage: 11, xp: 16, score: 65,
    hitColor: '#52f0b6',
  },
  mini_ooze: {
    name: 'Mini-Slime', hp: 20, speed: 56, r: 5, damage: 7, xp: 6, score: 25,
    hitColor: '#7cf7ff',
  },
  ashen_archon: {
    name: 'Arconte das Cinzas', hp: 720, speed: 44, r: 14, damage: 18, xp: 140, score: 650,
    hitColor: '#ff7326', isBoss: true,
  },
  void_weaver: {
    name: 'Tecelão do Abismo', hp: 820, speed: 42, r: 14, damage: 18, xp: 170, score: 820,
    hitColor: '#c48aff', isBoss: true,
  },
  obsidian_colossus: {
    name: 'Colosso de Obsidiana', hp: 900, speed: 36, r: 16, damage: 21, xp: 185, score: 900,
    hitColor: '#ff7b3b', isBoss: true,
  },
};

export function createEnemy(type, x, y, wave, elite = null) {
  const spec = ENEMY_SPECS[type];
  const waveScale = 1 + (wave - 1) * 0.14;
  const eliteMult = elite ? 1.7 : 1;
  const hp = Math.round(spec.hp * waveScale * eliteMult);
  return {
    id: nextEnemyId++,
    type,
    name: elite ? `${spec.name} (${elite === 'igneo' ? 'Ígneo' : 'Sombrio'})` : spec.name,
    isBoss: !!spec.isBoss,
    elite,
    x,
    y,
    r: spec.r,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    hp,
    maxHp: hp,
    speed: spec.speed * (elite ? 1.12 : 1),
    damage: Math.round(spec.damage * (1 + (wave - 1) * 0.06) * (elite ? 1.2 : 1)),
    xp: Math.round(spec.xp * (elite ? 2 : 1)),
    score: Math.round(spec.score * (elite ? 2.2 : 1)),
    hitColor: spec.hitColor,

    state: 'chase',
    timer: randRange(0.5, 1.3),
    subTimer: 0,
    animTime: randRange(0, 6),
    facingLeft: false,
    dead: false,

    // Status
    flashTimer: 0,
    burnTimer: 0,
    burnTick: 0,
    burnDps: 0,
    chillTimer: 0,
    buffTimer: 0,

    // Telegraph/attack fields
    aimAngle: 0,
    targetX: x,
    targetY: y,
    dashDirX: 0,
    dashDirY: 0,
    bossPhase: 0,
    bossLungeCount: 0,
    meteors: [],
    laserLines: [],
  };
}

export function updateEnemy(e, dt, engine) {
  if (e.dead) return;
  const p = engine.player;
  const d = dist(e.x, e.y, p.x, p.y);
  const toPlayer = angleBetween(e.x, e.y, p.x, p.y);

  e.animTime += dt;
  if (e.flashTimer > 0) e.flashTimer -= dt;
  if (e.chillTimer > 0) e.chillTimer -= dt;
  if (e.buffTimer > 0) e.buffTimer -= dt;

  // Burn DoT
  if (e.burnTimer > 0) {
    e.burnTimer -= dt;
    e.burnTick -= dt;
    if (e.burnTick <= 0) {
      e.burnTick = 0.45;
      engine.damageEnemy(e, Math.max(3, e.burnDps), {
        isDot: true,
        color: '#ff8e3c',
        source: 'burn',
      });
      if (e.dead) return;
    }
  }

  const speedMult = (e.chillTimer > 0 ? 0.52 : 1) * (e.buffTimer > 0 ? 1.32 : 1);
  const sp = e.speed * speedMult;

  if (e.type === 'ember_mite') {
    if (e.state === 'chase') {
      const zig = Math.sin(e.animTime * 8 + e.id) * 0.55;
      const moveA = toPlayer + zig;
      e.vx = Math.cos(moveA) * sp;
      e.vy = Math.sin(moveA) * sp;
      e.timer -= dt;
      if (d < 105 && e.timer <= 0) {
        e.state = 'telegraph';
        e.timer = 0.42;
        e.aimAngle = toPlayer;
        e.dashDirX = Math.cos(toPlayer);
        e.dashDirY = Math.sin(toPlayer);
        e.vx = 0;
        e.vy = 0;
      }
    } else if (e.state === 'telegraph') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'dash';
        e.timer = 0.28;
        e.vx = e.dashDirX * 195 * speedMult;
        e.vy = e.dashDirY * 195 * speedMult;
        engine.effects.spawnParticles(e.x, e.y, 5, {
          colors: ['#ff6e2a', '#ffd566'],
          angle: e.aimAngle + Math.PI,
          spread: 0.7,
        });
      }
    } else if (e.state === 'dash') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'chase';
        e.timer = randRange(1.2, 2.0);
      }
    }
  } else if (e.type === 'spore_weaver') {
    if (e.state === 'chase') {
      const desired = 112;
      if (d > desired + 16) {
        e.vx = Math.cos(toPlayer) * sp;
        e.vy = Math.sin(toPlayer) * sp;
      } else if (d < desired - 24) {
        e.vx = -Math.cos(toPlayer) * sp * 0.85;
        e.vy = -Math.sin(toPlayer) * sp * 0.85;
      } else {
        e.vx = Math.cos(toPlayer + Math.PI / 2) * sp * 0.6;
        e.vy = Math.sin(toPlayer + Math.PI / 2) * sp * 0.6;
      }
      e.timer -= dt;
      if (e.timer <= 0 && d < 210) {
        e.state = 'telegraph';
        e.timer = 0.45;
        e.vx = 0;
        e.vy = 0;
      }
    } else if (e.state === 'telegraph') {
      e.timer -= dt;
      if (e.timer <= 0) {
        const a = toPlayer;
        engine.enemyProjectiles.push({
          kind: 'spore_orb',
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 84,
          vy: Math.sin(a) * 84,
          r: 5,
          damage: e.damage,
          life: 1.05,
          color: '#aaff54',
          split: true,
        });
        e.state = 'chase';
        e.timer = randRange(1.9, 2.8);
      }
    }
  } else if (e.type === 'prism_sentinel') {
    if (e.state === 'chase') {
      const desired = 135;
      if (d > desired + 20) {
        e.vx = Math.cos(toPlayer) * sp;
        e.vy = Math.sin(toPlayer) * sp;
      } else if (d < desired - 28) {
        e.vx = -Math.cos(toPlayer) * sp;
        e.vy = -Math.sin(toPlayer) * sp;
      } else {
        e.vx = Math.cos(toPlayer - Math.PI / 2) * sp * 0.5;
        e.vy = Math.sin(toPlayer - Math.PI / 2) * sp * 0.5;
      }
      e.timer -= dt;
      if (e.timer <= 0 && d < 235) {
        e.state = 'charge';
        e.timer = 0.78;
        e.aimAngle = toPlayer;
        e.vx = 0;
        e.vy = 0;
        engine.audio.playLaserCharge();
      }
    } else if (e.state === 'charge') {
      e.timer -= dt;
      // Track player until last 0.22s so dodge feels fair
      if (e.timer > 0.22) {
        let diff = toPlayer - e.aimAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.aimAngle += diff * Math.min(1, dt * 6);
      }
      if (e.timer <= 0) {
        engine.fireEnemyLaser(e.x, e.y, e.aimAngle, 230, e.damage);
        e.state = 'chase';
        e.timer = randRange(2.3, 3.2);
      }
    }
  } else if (e.type === 'bramble_golem') {
    if (e.state === 'chase') {
      e.vx = Math.cos(toPlayer) * sp;
      e.vy = Math.sin(toPlayer) * sp;
      e.timer -= dt;
      if ((d < 85 && e.timer <= 0) || e.timer <= -1.2) {
        e.state = 'slam_charge';
        e.timer = 0.65;
        e.vx = 0;
        e.vy = 0;
      }
    } else if (e.state === 'slam_charge') {
      e.timer -= dt;
      if (e.timer <= 0) {
        engine.audio.playNova();
        engine.addShake(3.2);
        engine.effects.spawnRing(e.x, e.y, 46, '#ffb852', 0.28, 3);
        engine.effects.spawnDecal(e.x, e.y, 'scorch', 14, 7);
        const count = 8;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + 0.12;
          engine.enemyProjectiles.push({
            kind: 'spike',
            x: e.x + Math.cos(a) * 8,
            y: e.y + Math.sin(a) * 8,
            vx: Math.cos(a) * 96,
            vy: Math.sin(a) * 96,
            r: 4,
            damage: e.damage,
            life: 1.6,
            color: '#c9a677',
          });
        }
        // Close slam damage
        if (dist(e.x, e.y, p.x, p.y) <= 44 + p.r) {
          p.takeDamage(e.damage, engine);
        }
        e.state = 'chase';
        e.timer = randRange(2.4, 3.2);
      }
    }
  } else if (e.type === 'rift_blinker') {
    if (e.state === 'chase') {
      e.vx = Math.cos(toPlayer) * sp;
      e.vy = Math.sin(toPlayer) * sp;
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'blink_out';
        e.timer = 0.56;
        const offsetA = randRange(0, Math.PI * 2);
        const tx = p.x + Math.cos(offsetA) * 34;
        const ty = p.y + Math.sin(offsetA) * 34;
        e.targetX = clamp(tx, 46, 640 - 46);
        e.targetY = clamp(ty, 46, 416 - 46);
        e.vx = 0;
        e.vy = 0;
        engine.audio.playTeleport();
        engine.effects.spawnParticles(e.x, e.y, 10, {
          colors: ['#c48aff', '#7b42cc', '#ff52e5'],
          speedMin: 20,
          speedMax: 70,
        });
      }
    } else if (e.state === 'blink_out') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.x = e.targetX;
        e.y = e.targetY;
        engine.arena.constrainEntity(e);
        const sa = angleBetween(e.x, e.y, p.x, p.y);
        engine.effects.spawnSlashArc(e.x, e.y, sa + 0.35, 1.5, 24, {
          color: '#ffe8ff',
          edge: '#c48aff',
          dur: 0.18,
          thickness: 6,
        });
        engine.effects.spawnSlashArc(e.x, e.y, sa - 0.35, 1.5, 24, {
          color: '#aefafa',
          edge: '#7b42cc',
          dur: 0.18,
          thickness: 6,
        });
        if (dist(e.x, e.y, p.x, p.y) <= 32 + p.r) {
          p.takeDamage(e.damage, engine);
        }
        e.state = 'chase';
        e.timer = randRange(1.8, 2.7);
      }
    }
  } else if (e.type === 'bell_acolyte') {
    const desired = 128;
    if (d > desired + 24) {
      e.vx = Math.cos(toPlayer) * sp;
      e.vy = Math.sin(toPlayer) * sp;
    } else if (d < desired - 30) {
      e.vx = -Math.cos(toPlayer) * sp;
      e.vy = -Math.sin(toPlayer) * sp;
    } else {
      e.vx = Math.cos(toPlayer + Math.PI / 2) * sp * 0.55;
      e.vy = Math.sin(toPlayer + Math.PI / 2) * sp * 0.55;
    }
    e.timer -= dt;
    e.subTimer -= dt;
    if (e.timer <= 0) {
      e.timer = randRange(3.2, 4.4);
      engine.audio.playBellBuff();
      engine.effects.spawnRing(e.x, e.y, 95, '#ffe078', 0.42, 3);
      for (const ally of engine.enemies) {
        if (!ally.dead && dist(e.x, e.y, ally.x, ally.y) <= 98) {
          ally.buffTimer = 3.2;
        }
      }
    }
    if (e.subTimer <= 0 && d < 220) {
      e.subTimer = randRange(2.1, 3.0);
      engine.enemyProjectiles.push({
        kind: 'wisp',
        x: e.x,
        y: e.y,
        vx: Math.cos(toPlayer) * 72,
        vy: Math.sin(toPlayer) * 72,
        r: 4,
        damage: e.damage,
        life: 2.3,
        color: '#4ce6e6',
        homing: true,
      });
    }
  } else if (e.type === 'fission_ooze' || e.type === 'mini_ooze') {
    const hop = 0.55 + Math.max(0, Math.sin(e.animTime * 6 + e.id)) * 0.9;
    e.vx = Math.cos(toPlayer) * sp * hop;
    e.vy = Math.sin(toPlayer) * sp * hop;
    if (e.type === 'fission_ooze') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 1.65;
        engine.effects.spawnDecal(e.x, e.y + 4, 'slime', 11, 4.5);
      }
    }
  } else if (e.type === 'ashen_archon') {
    _updateBoss(e, dt, engine, toPlayer, d, sp);
  } else if (e.type === 'void_weaver') {
    _updateVoidWeaver(e, dt, engine, toPlayer, d, sp);
  } else if (e.type === 'obsidian_colossus') {
    _updateObsidianColossus(e, dt, engine, toPlayer, d, sp);
  }

  // Apply movement + knockback decay (skip normal move while blinked out)
  if (e.state !== 'blink_out') {
    e.x += (e.vx + e.kbX) * dt;
    e.y += (e.vy + e.kbY) * dt;
  }
  e.kbX *= Math.pow(0.015, dt);
  e.kbY *= Math.pow(0.015, dt);

  e.facingLeft = p.x < e.x;
  engine.arena.constrainEntity(e);

  // Contact damage (skip blink_out)
  if (e.state !== 'blink_out' && dist(e.x, e.y, p.x, p.y) < e.r + p.r - 1) {
    p.takeDamage(e.damage, engine);
  }
}

function _updateBoss(e, dt, engine, toPlayer, d, sp) {
  const p = engine.player;

  // Update active meteor markers
  for (let i = e.meteors.length - 1; i >= 0; i--) {
    const m = e.meteors[i];
    m.t += dt;
    if (m.t >= m.delay) {
      e.meteors.splice(i, 1);
      engine.effects.spawnPillar(m.x, m.y, 20, '#ff5226', 0.42);
      engine.effects.spawnDecal(m.x, m.y, 'fire', 14, 4.2);
      engine.effects.spawnRing(m.x, m.y, 28, '#ffd566', 0.28, 3);
      engine.addShake(3.2);
      if (dist(m.x, m.y, p.x, p.y) <= 22 + p.r) {
        p.takeDamage(e.damage, engine);
      }
    }
  }

  if (e.state === 'chase') {
    e.vx = Math.cos(toPlayer) * sp;
    e.vy = Math.sin(toPlayer) * sp;
    e.timer -= dt;
    if (e.timer <= 0) {
      const pattern = e.bossPhase % 3;
      e.bossPhase += 1;
      if (pattern === 0) {
        e.state = 'spiral';
        e.timer = 1.65;
        e.subTimer = 0;
        e.vx = 0;
        e.vy = 0;
      } else if (pattern === 1) {
        e.state = 'lunge_charge';
        e.bossLungeCount = 3;
        e.timer = 0.55;
        e.aimAngle = toPlayer;
        e.dashDirX = Math.cos(toPlayer);
        e.dashDirY = Math.sin(toPlayer);
        e.vx = 0;
        e.vy = 0;
      } else {
        e.state = 'meteors';
        e.timer = 1.1;
        e.vx = 0;
        e.vy = 0;
        engine.audio.playBossRoar();
        for (let i = 0; i < 5; i++) {
          const offsetR = i === 0 ? 0 : randRange(36, 98);
          const oa = randRange(0, Math.PI * 2);
          e.meteors.push({
            x: clamp(p.x + Math.cos(oa) * offsetR, 52, 640 - 52),
            y: clamp(p.y + Math.sin(oa) * offsetR, 52, 416 - 52),
            t: 0,
            delay: 0.78 + i * 0.14,
          });
        }
      }
    }
  } else if (e.state === 'spiral') {
    e.timer -= dt;
    e.subTimer -= dt;
    if (e.subTimer <= 0) {
      e.subTimer = 0.14;
      const base = e.animTime * 3.8;
      for (let i = 0; i < 3; i++) {
        const a = base + (i * Math.PI * 2) / 3;
        engine.enemyProjectiles.push({
          kind: 'ember',
          x: e.x + Math.cos(a) * 12,
          y: e.y + Math.sin(a) * 12,
          vx: Math.cos(a) * 92,
          vy: Math.sin(a) * 92,
          r: 4,
          damage: Math.round(e.damage * 0.8),
          life: 2.2,
          color: '#ff7b3b',
        });
      }
    }
    if (e.timer <= 0) {
      e.state = 'chase';
      e.timer = 1.45;
    }
  } else if (e.state === 'lunge_charge') {
    e.timer -= dt;
    if (e.timer > 0.18) {
      e.aimAngle = toPlayer;
      e.dashDirX = Math.cos(toPlayer);
      e.dashDirY = Math.sin(toPlayer);
    }
    if (e.timer <= 0) {
      e.state = 'lunge';
      e.timer = 0.32;
      e.subTimer = 0;
      e.vx = e.dashDirX * 225;
      e.vy = e.dashDirY * 225;
      engine.audio.playSlash(3);
    }
  } else if (e.state === 'lunge') {
    e.timer -= dt;
    e.subTimer -= dt;
    if (e.subTimer <= 0) {
      e.subTimer = 0.08;
      engine.effects.spawnDecal(e.x, e.y + 6, 'fire', 11, 3.6);
    }
    if (e.timer <= 0) {
      e.bossLungeCount -= 1;
      if (e.bossLungeCount > 0) {
        e.state = 'lunge_charge';
        e.timer = 0.42;
        e.vx = 0;
        e.vy = 0;
      } else {
        e.state = 'chase';
        e.timer = 1.5;
      }
    }
  } else if (e.state === 'meteors') {
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 'chase';
      e.timer = 1.65;
    }
  }
}

function _updateVoidWeaver(e, dt, engine, toPlayer, d, sp) {
  const p = engine.player;

  if (e.state === 'chase') {
    const desired = 120;
    const strafe = toPlayer + (d < desired ? Math.PI * 0.72 : Math.PI * 0.25);
    e.vx = Math.cos(strafe) * sp;
    e.vy = Math.sin(strafe) * sp;
    e.timer -= dt;
    if (e.timer <= 0) {
      const pattern = e.bossPhase % 3;
      e.bossPhase += 1;
      e.vx = 0;
      e.vy = 0;
      if (pattern === 0) {
        // Grade Abissal: 4 crossing violet laser telegraphs
        e.state = 'grid_charge';
        e.timer = 0.85;
        engine.audio.playLaserCharge();
        e.laserLines = [
          { x1: 36, y1: clamp(p.y - 36, 56, 360), x2: 604, y2: clamp(p.y - 36, 56, 360) },
          { x1: 36, y1: clamp(p.y + 36, 56, 360), x2: 604, y2: clamp(p.y + 36, 56, 360) },
          { x1: clamp(p.x - 46, 56, 584), y1: 36, x2: clamp(p.x - 46, 56, 584), y2: 380 },
          { x1: clamp(p.x + 46, 56, 584), y1: 36, x2: clamp(p.x + 46, 56, 584), y2: 380 },
        ];
      } else if (pattern === 1) {
        // Enxame da Fenda: spawn 2 helpers + radial burst
        e.state = 'swarm';
        e.timer = 0.9;
        engine.audio.playBossRoar();
        for (let i = 0; i < 2; i++) {
          const pt = engine.arena.findOpenSpawnPoint(p.x, p.y, 70);
          engine.arena.queuePortal(pt.x, pt.y, i === 0 ? 'ember_mite' : 'mini_ooze', null, 0.7);
        }
        for (let k = 0; k < 6; k++) {
          const a = toPlayer + (k * Math.PI * 2) / 6;
          engine.enemyProjectiles.push({
            kind: 'void_orb',
            x: e.x + Math.cos(a) * 14,
            y: e.y + Math.sin(a) * 14,
            vx: Math.cos(a) * 86,
            vy: Math.sin(a) * 86,
            r: 4,
            damage: Math.round(e.damage * 0.8),
            life: 2.3,
            color: '#c48aff',
          });
        }
      } else {
        // Orbes Orbitais: rotating alternating cyan/violet barrage
        e.state = 'orb_barrage';
        e.timer = 1.5;
        e.subTimer = 0;
      }
    }
  } else if (e.state === 'grid_charge') {
    e.timer -= dt;
    if (e.timer <= 0) {
      for (const ln of e.laserLines) {
        const a = Math.atan2(ln.y2 - ln.y1, ln.x2 - ln.x1);
        const len = dist(ln.x1, ln.y1, ln.x2, ln.y2);
        engine.fireEnemyLaser(ln.x1, ln.y1, a, len, e.damage, '#c48aff');
      }
      e.laserLines = [];
      e.state = 'chase';
      e.timer = 1.55;
    }
  } else if (e.state === 'swarm') {
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 'chase';
      e.timer = 1.65;
    }
  } else if (e.state === 'orb_barrage') {
    e.timer -= dt;
    e.subTimer -= dt;
    if (e.subTimer <= 0) {
      e.subTimer = 0.24;
      const base = e.animTime * 2.8;
      for (let i = 0; i < 8; i++) {
        const a = base + (i * Math.PI * 2) / 8;
        engine.enemyProjectiles.push({
          kind: 'void_ring',
          x: e.x + Math.cos(a) * 14,
          y: e.y + Math.sin(a) * 14,
          vx: Math.cos(a) * 82,
          vy: Math.sin(a) * 82,
          r: 4,
          damage: Math.round(e.damage * 0.72),
          life: 2.3,
          color: i % 2 === 0 ? '#4ce6e6' : '#c48aff',
        });
      }
    }
    if (e.timer <= 0) {
      e.state = 'chase';
      e.timer = 1.55;
    }
  }
}

function _updateObsidianColossus(e, dt, engine, toPlayer, d, sp) {
  const p = engine.player;
  if (e.state === 'chase') {
    e.vx = Math.cos(toPlayer) * sp;
    e.vy = Math.sin(toPlayer) * sp;
    e.timer -= dt;
    if (e.timer <= 0) {
      const pattern = e.bossPhase % 3;
      e.bossPhase += 1;
      e.vx = 0;
      e.vy = 0;
      if (pattern === 0) {
        e.state = 'slam_charge';
        e.timer = 0.78;
      } else if (pattern === 1) {
        e.state = 'cross_charge';
        e.timer = 0.72;
        engine.audio.playLaserCharge();
        e.laserLines = [
          { x1: e.x, y1: e.y, x2: Math.min(604, e.x + 220), y2: e.y },
          { x1: e.x, y1: e.y, x2: Math.max(36, e.x - 220), y2: e.y },
          { x1: e.x, y1: e.y, x2: e.x, y2: Math.min(380, e.y + 220) },
          { x1: e.x, y1: e.y, x2: e.x, y2: Math.max(36, e.y - 220) },
        ];
      } else {
        e.state = 'lunge_charge';
        e.bossLungeCount = 2;
        e.timer = 0.56;
        e.dashDirX = Math.cos(toPlayer);
        e.dashDirY = Math.sin(toPlayer);
      }
    }
  } else if (e.state === 'slam_charge') {
    e.timer -= dt;
    if (e.timer <= 0) {
      engine.audio.playHammerSlam(3);
      engine.addShake(7.5);
      engine.effects.spawnRing(e.x, e.y, 72, '#ff6e2a', 0.35, 5);
      engine.effects.spawnDecal(e.x, e.y, 'scorch', 26, 10);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        engine.enemyProjectiles.push({
          kind: 'boulder',
          x: e.x + Math.cos(a) * 14,
          y: e.y + Math.sin(a) * 14,
          vx: Math.cos(a) * 102,
          vy: Math.sin(a) * 102,
          r: 5,
          damage: Math.round(e.damage * 0.85),
          life: 1.8,
          color: '#ff9642',
        });
      }
      if (dist(e.x, e.y, p.x, p.y) <= 72 + p.r) p.takeDamage(e.damage, engine);
      e.state = 'chase';
      e.timer = 1.6;
    }
  } else if (e.state === 'cross_charge') {
    e.timer -= dt;
    if (e.timer <= 0) {
      engine.audio.playNova();
      engine.addShake(5.5);
      for (const ln of e.laserLines) {
        const a = Math.atan2(ln.y2 - ln.y1, ln.x2 - ln.x1);
        const len = dist(ln.x1, ln.y1, ln.x2, ln.y2);
        engine.fireEnemyLaser(ln.x1, ln.y1, a, len, e.damage, '#ff6e2a');
      }
      e.laserLines = [];
      e.state = 'chase';
      e.timer = 1.5;
    }
  } else if (e.state === 'lunge_charge') {
    e.timer -= dt;
    if (e.timer > 0.2) {
      e.dashDirX = Math.cos(toPlayer);
      e.dashDirY = Math.sin(toPlayer);
    }
    if (e.timer <= 0) {
      e.state = 'lunge';
      e.timer = 0.34;
      e.vx = e.dashDirX * 245;
      e.vy = e.dashDirY * 245;
      engine.audio.playHammerSlam(2);
    }
  } else if (e.state === 'lunge') {
    e.timer -= dt;
    if (e.timer <= 0) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        engine.enemyProjectiles.push({
          kind: 'shard',
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 95,
          vy: Math.sin(a) * 95,
          r: 4,
          damage: Math.round(e.damage * 0.72),
          life: 1.4,
          color: '#ffd566',
        });
      }
      e.bossLungeCount -= 1;
      if (e.bossLungeCount > 0) {
        e.state = 'lunge_charge';
        e.timer = 0.45;
        e.vx = 0;
        e.vy = 0;
      } else {
        e.state = 'chase';
        e.timer = 1.6;
      }
    }
  }
}

export function renderEnemyTelegraphs(ctx, e, time) {
  if (e.dead) return;
  ctx.save();

  if (e.type === 'ember_mite' && e.state === 'telegraph') {
    ctx.strokeStyle = '#ff9642';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + e.dashDirX * 52, e.y + e.dashDirY * 52);
    ctx.stroke();
  } else if (e.type === 'prism_sentinel' && e.state === 'charge') {
    const locked = e.timer <= 0.22;
    ctx.strokeStyle = locked ? '#ff4fd8' : '#ff4258';
    ctx.lineWidth = locked ? 2 : 1;
    ctx.globalAlpha = locked ? 0.9 : 0.45 + Math.sin(time * 28) * 0.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + Math.cos(e.aimAngle) * 230, e.y + Math.sin(e.aimAngle) * 230);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (e.type === 'bramble_golem' && e.state === 'slam_charge') {
    const f = 1 - e.timer / 0.65;
    ctx.strokeStyle = '#ffb852';
    ctx.fillStyle = 'rgba(255, 140, 40, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.round(e.x), Math.round(e.y), 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.round(e.x), Math.round(e.y), 44 * f, 0, Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'rift_blinker' && e.state === 'blink_out') {
    const f = 1 - e.timer / 0.56;
    ctx.strokeStyle = '#c48aff';
    ctx.fillStyle = 'rgba(166, 107, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(e.targetX), Math.round(e.targetY), 18 * (0.5 + f * 0.5), 11 * (0.5 + f * 0.5), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (e.type === 'ashen_archon') {
    if (e.state === 'lunge_charge') {
      ctx.strokeStyle = '#ff6e2a';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + e.dashDirX * 82, e.y + e.dashDirY * 82);
      ctx.stroke();
    }
    for (const m of e.meteors) {
      const f = m.t / m.delay;
      ctx.strokeStyle = '#ff5226';
      ctx.fillStyle = `rgba(255, 82, 38, ${0.14 + f * 0.24})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(m.x), Math.round(m.y), 22, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fff5d1';
      ctx.beginPath();
      ctx.ellipse(Math.round(m.x), Math.round(m.y), 22 * f, 14 * f, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (e.type === 'void_weaver' && e.state === 'grid_charge') {
    const locked = e.timer <= 0.25;
    ctx.strokeStyle = locked ? '#ff4fd8' : '#c48aff';
    ctx.lineWidth = locked ? 2 : 1;
    ctx.globalAlpha = locked ? 0.92 : 0.45 + Math.sin(time * 24) * 0.22;
    ctx.setLineDash([5, 4]);
    for (const ln of e.laserLines) {
      ctx.beginPath();
      ctx.moveTo(ln.x1, ln.y1);
      ctx.lineTo(ln.x2, ln.y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else if (e.type === 'obsidian_colossus') {
    if (e.state === 'slam_charge') {
      const f = 1 - e.timer / 0.78;
      ctx.strokeStyle = '#ff6e2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), 72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), 72 * f, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.state === 'cross_charge') {
      ctx.strokeStyle = '#ff6e2a';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      for (const ln of e.laserLines) {
        ctx.beginPath();
        ctx.moveTo(ln.x1, ln.y1);
        ctx.lineTo(ln.x2, ln.y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

export function renderEnemy(ctx, e, sprites, time) {
  if (e.dead || e.state === 'blink_out') return;
  const rx = Math.round(e.x);
  const ry = Math.round(e.y);
  const frames = sprites.enemies[e.type];
  const fi = Math.floor(e.animTime * (e.isBoss ? 4.5 : 6)) % frames.length;
  const sp = frames[fi];

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + e.r, e.r * 0.9, Math.max(2, e.r * 0.4), 0, 0, Math.PI * 2);
  ctx.fill();

  // Elite / Buff aura
  if (e.elite) {
    ctx.save();
    ctx.strokeStyle = e.elite === 'igneo' ? '#ffd566' : '#c48aff';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(rx, ry + e.r - 1, e.r + 3, (e.r + 2) * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (e.buffTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#ffe078';
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, e.r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const telegraphFlash =
    (e.state === 'telegraph' || e.state === 'slam_charge' || e.state === 'lunge_charge') &&
    Math.floor(time * 22) % 2 === 0;

  drawSprite(ctx, sp, e.x, e.y, {
    flip: e.facingLeft,
    flash: e.flashTimer > 0 || telegraphFlash,
  });

  // Chill blue tint dot indicator
  if (e.chillTimer > 0) {
    ctx.fillStyle = '#7ffafa';
    ctx.fillRect(rx - 2, ry - e.r - 5, 4, 2);
  }
  // Burn flame pixel indicator
  if (e.burnTimer > 0 && Math.floor(time * 12) % 2 === 0) {
    ctx.fillStyle = '#ff6e2a';
    ctx.fillRect(rx + 2, ry - e.r - 6, 3, 3);
    ctx.fillStyle = '#ffe278';
    ctx.fillRect(rx + 3, ry - e.r - 5, 1, 1);
  }

  // Regular enemy mini HP bar when damaged
  if (!e.isBoss && e.hp < e.maxHp) {
    const bw = e.type === 'bramble_golem' ? 18 : 14;
    const bh = 3;
    const bx = Math.round(e.x - bw / 2);
    const by = Math.round(e.y - e.r - 6);
    ctx.fillStyle = '#09060d';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#331c2a';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = e.elite ? '#ffd566' : '#e03c4d';
    ctx.fillRect(bx, by, Math.max(1, Math.round(bw * (e.hp / e.maxHp))), bh);
  }
}
