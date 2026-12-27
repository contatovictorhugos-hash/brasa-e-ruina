// Core Game Engine: fixed-dt loop, hitstop, camera, waves, projectiles, pickups, rendering

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, FIXED_DT, WALL_THICK,
  clamp, lerp, dist, randRange, randChoice, segmentIntersectsCircle,
} from './palette.js';
import { Arena, DOOR_POS } from './arena.js';
import { Player } from './player.js';
import { EffectsManager } from './effects.js';
import { createEnemy, updateEnemy, renderEnemy, renderEnemyTelegraphs } from './enemies.js';
import { rollRelicChoices } from './relics.js';
import { drawSprite } from './sprites.js';
import {
  generateFloor, getRoomById, getReachableRoomIds,
  randomRunSeed, formatSeed, ROOM_TYPES,
} from './dungeon.js';
import { loadMeta, saveMeta, applyMetaToPlayer, getMerchantOffers } from './meta.js';

export class GameEngine {
  constructor(canvas, sprites, audio, callbacks, opts = {}) {
    this.canvas = canvas;
    this.renderer3d = opts.renderer3d || null;
    this.overlayCanvas = opts.overlayCanvas || null;
    if (this.overlayCanvas) {
      this.overlayCtx = this.overlayCanvas.getContext('2d');
      this.overlayCtx.imageSmoothingEnabled = false;
      this.ctx = this.overlayCtx;
    } else {
      this.overlayCtx = null;
      this.ctx = canvas.getContext('2d');
      if (this.ctx) this.ctx.imageSmoothingEnabled = false;
    }
    this.sprites = sprites;
    this.audio = audio;
    this.cb = callbacks;

    this.arena = new Arena(sprites);
    this.effects = new EffectsManager();
    this.selectedWeapon = 'sword';
    this.player = new Player(WORLD_W / 2, WORLD_H / 2 + 64, sprites, this.selectedWeapon);
    this.miniCtx = null;
    this.dungeonCtx = null;
    this.meta = loadMeta();

    // V3 Procedural Dungeon state
    this.runSeed = randomRunSeed();
    this.floorNum = 1;
    this.floor = null;
    this.currentRoom = null;
    this.roomsCleared = 0;
    this.doorCooldown = 0;
    this.transitionAlpha = 0;
    this.roomClearedNotified = false;
    this.nearPrompt = null;
    this.playerFireTick = 0;

    // Respect prefers-reduced-motion live
    this.motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reducedMotion = !!(this.motionQuery && this.motionQuery.matches);
    this.effects.reducedMotion = this.reducedMotion;
    if (this.motionQuery && this.motionQuery.addEventListener) {
      this.motionQuery.addEventListener('change', (ev) => {
        this.reducedMotion = ev.matches;
        this.effects.reducedMotion = ev.matches;
      });
    }

    this.state = 'title'; // 'title' | 'playing' | 'paused' | 'relic' | 'gameover'
    this.time = 0;
    this.rafId = null;
    this.lastFrame = 0;
    this.accumulator = 0;
    this.hudTimer = 0;

    // Juice
    this.hitstop = 0;
    this.shake = 0;
    this.flashAlpha = 0;
    this.camX = WORLD_W / 2 - VIEW_W / 2;
    this.camY = WORLD_H / 2 - VIEW_H / 2;

    // Entities
    this.enemies = [];
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.pickups = [];

    // Run progression
    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.waveClearDelay = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.pendingRelicDrafts = 0;
    this.pendingBossBonus = false;
    this.ambientEmberTimer = 0;

    // Input state
    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      mouseScreenX: VIEW_W / 2,
      mouseScreenY: VIEW_H / 2,
      mouseNdcX: 0,
      mouseNdcY: 0,
      mouseWorldX: WORLD_W / 2 + 40,
      mouseWorldY: WORLD_H / 2,
      hasMouse: false,
      lmbDown: false,
    };

    // High score persistence
    this.bestScore = Number(localStorage.getItem('brasa_best_score') || 0);
    this.bestWave = Number(localStorage.getItem('brasa_best_wave') || 0);
  }

  setMinimapCanvas(canvas) {
    if (!canvas) return;
    this.miniCtx = canvas.getContext('2d');
    this.miniCtx.imageSmoothingEnabled = false;
  }

  setDungeonMapCanvas(canvas) {
    if (!canvas) return;
    this.dungeonCtx = canvas.getContext('2d');
    this.dungeonCtx.imageSmoothingEnabled = false;
  }

  startLoop() {
    this.lastFrame = performance.now();
    const tick = (now) => {
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        this._update(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  clearInputs() {
    this.input.up = false;
    this.input.down = false;
    this.input.left = false;
    this.input.right = false;
    this.input.lmbDown = false;
  }

  startRun(weaponId = this.selectedWeapon) {
    this.selectedWeapon = weaponId;
    this.audio.unlock();
    this.audio.startBgm();
    this.clearInputs();
    this.effects.clear();
    this.enemies = [];
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.spawnQueue = [];
    this.pendingRelicDrafts = 0;
    this.pendingBossBonus = false;
    this.accumulator = 0;

    this.runSeed = randomRunSeed();
    this.floorNum = 1;
    this.roomsCleared = 0;
    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.flashAlpha = 0;
    this.doorCooldown = 0.6;
    this.transitionAlpha = 0.9;

    this.player = new Player(WORLD_W / 2, WORLD_H / 2 + 48, this.sprites, this.selectedWeapon);
    applyMetaToPlayer(this.player, this.meta);
    if ((this.meta.upgrades.greed || 0) >= 3) {
      this.pendingRelicDrafts += 1;
    }

    this.floor = generateFloor(this.floorNum, this.runSeed);
    this.enterRoom(this.floor.startRoomId, 'S');
    this.state = 'playing';
    this.cb.onHudUpdate(this._getHudSnapshot());
  }

  enterRoom(roomId, entrySide = 'S') {
    const room = getRoomById(this.floor, roomId);
    if (!room) return;

    this.currentRoom = room;
    room.visited = true;
    this.roomClearedNotified = !!room.cleared;
    this.doorCooldown = 0.65;
    this.transitionAlpha = 1;
    this.nearPrompt = null;

    this.enemies = [];
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.spawnQueue = [];
    this.effects.clear();

    this.arena.generateRoom(room, this.floorNum, this.player.mods.extraCrystals || 0);

    // Place player safely at entrance opposite the door taken
    const entry = DOOR_POS[entrySide] || DOOR_POS.S;
    this.player.x = entry.entryX;
    this.player.y = entry.entryY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.lungeVx = 0;
    this.player.lungeVy = 0;

    this.camX = this.player.x - VIEW_W / 2;
    this.camY = this.player.y - VIEW_H / 2;
    this.audio.playRoomEnter();

    // Populate room encounters
    const isPeaceful = room.type === 'treasure' || room.type === 'shrine';
    if (isPeaceful || room.cleared) {
      room.cleared = true;
      this.roomClearedNotified = true;
      this.arena.openAllDoors();
      this.cb.onRoomClear(false);
    } else {
      const diffWave = (this.floorNum - 1) * 3 + room.depth + 1;
      this.wave = diffWave;
      this.spawnQueue = this._buildRoomQueue(room, this.floorNum);
      this.spawnTimer = 0.35;
      this.cb.onRoomClear(false);
      if (room.type === 'boss') {
        this.audio.playBossRoar();
      }
    }

    const rt = ROOM_TYPES[room.type] || ROOM_TYPES.combat;
    this.cb.onWaveToast(
      this.floorNum,
      `${this.arena.biome.name} · ${rt.label}`,
      room.type === 'boss',
      this._getFloorBossName()
    );
  }

  _getFloorBossName() {
    const idx = (this.floorNum - 1) % 3;
    if (idx === 0) return 'Arconte das Cinzas';
    if (idx === 1) return 'Colosso de Obsidiana';
    return 'Tecelão do Abismo';
  }

  _getFloorBossType() {
    const idx = (this.floorNum - 1) % 3;
    if (idx === 0) return 'ashen_archon';
    if (idx === 1) return 'obsidian_colossus';
    return 'void_weaver';
  }

  _buildRoomQueue(room, floorNum) {
    const q = [];
    if (room.type === 'boss') {
      q.push({ type: this._getFloorBossType(), elite: null });
      const escortCount = Math.min(4, 2 + Math.floor(floorNum / 2));
      for (let i = 0; i < escortCount; i++) {
        q.push({ type: i % 2 === 0 ? 'ember_mite' : 'spore_weaver', elite: null });
      }
      return q;
    }

    let total = 5 + floorNum * 2 + room.depth;
    if (room.type === 'elite') total = Math.max(4, total - 1);
    if (room.type === 'challenge') total += 3;

    const pool = ['ember_mite', 'spore_weaver'];
    if (floorNum >= 1 && room.depth >= 1) pool.push('fission_ooze', 'prism_sentinel');
    if (floorNum >= 2 || room.depth >= 2) pool.push('bramble_golem', 'rift_blinker');
    if (floorNum >= 2 || room.depth >= 3) pool.push('bell_acolyte');

    for (let i = 0; i < total; i++) {
      let type = randChoice(pool);
      if (room.depth === 0 && i === 0) type = 'ember_mite';
      else if (room.depth === 0 && i === 1) type = 'spore_weaver';
      let elite = null;
      if (room.type === 'elite' && i < 2) {
        elite = i === 0 ? 'igneo' : 'sombrio';
      } else if (room.type === 'challenge' && i === 0) {
        elite = 'igneo';
      } else if (floorNum >= 2 && Math.random() < 0.16) {
        elite = Math.random() < 0.5 ? 'igneo' : 'sombrio';
      }
      q.push({ type, elite });
    }
    return q;
  }

  _onRoomCleared() {
    if (!this.currentRoom || this.roomClearedNotified) return;
    this.currentRoom.cleared = true;
    this.roomClearedNotified = true;
    this.roomsCleared += 1;
    this.arena.openAllDoors();
    this.audio.playDoorOpen();

    if (this.player.mods.healOnClear > 0) {
      this.player.heal(this.player.mods.healOnClear, this.effects);
    }

    if (this.currentRoom.type === 'elite' && !this.currentRoom.chestOpened) {
      this.arena.chest = { x: WORLD_W / 2, y: WORLD_H / 2, opened: false, r: 12 };
      this.arena.revision += 1; // rebuild 3D chest
    }

    if (this.currentRoom.type === 'boss') {
      this.pendingBossBonus = true;
      this.score += Math.round(250 * this.player.mods.soulMult);
      this.cb.onRoomClear(true, 'PORTAL DO ANDAR ABERTO');
    } else {
      this.cb.onRoomClear(true, 'SALA LIMPA — ESCOLHA UMA PORTA');
    }
  }

  tryInteract() {
    if (this.state !== 'playing' || !this.nearPrompt) return false;
    const p = this.player;
    if (this.nearPrompt.kind === 'chest' && this.arena.chest && !this.arena.chest.opened) {
      this.arena.chest.opened = true;
      this.currentRoom.chestOpened = true;
      this.audio.playChestOpen();
      this.effects.spawnParticles(this.arena.chest.x, this.arena.chest.y, 18, {
        colors: ['#ffd978', '#fff8d4', '#4ce6e6'],
        speedMin: 35, speedMax: 110,
      });
      this._openRelicDraft(true);
      return true;
    }
    if (this.nearPrompt.kind === 'shrine' && this.arena.shrine && !this.arena.shrine.used) {
      this.arena.shrine.used = true;
      this.currentRoom.shrineUsed = true;
      this.audio.playLevelUp();
      p.heal(Math.round(p.maxHp * 0.6), this.effects);
      p.energy = p.maxEnergy;
      this.effects.spawnRing(this.arena.shrine.x, this.arena.shrine.y, 48, '#52f08e', 0.4, 3);
      this.effects.spawnText(p.x, p.y - 16, 'VIGOR RESTAURADO', '#52f08e');
      return true;
    }
    if (this.nearPrompt.kind === 'merchant' && this.arena.merchant) {
      if (!this.currentRoom.shopOffers) {
        this.currentRoom.shopOffers = getMerchantOffers(this.floorNum);
      }
      this.state = 'shop';
      this.clearInputs();
      this.cb.onOpenShop(this.currentRoom.shopOffers, this.score);
      return true;
    }
    return false;
  }

  buyShopOffer(offer) {
    if (!offer || offer.purchased || this.score < offer.cost) return false;
    this.score -= offer.cost;
    offer.purchased = true;
    this.audio.playShopBuy();

    if (offer.id === 'elixir') {
      this.player.heal(50, this.effects);
    } else if (offer.id === 'whetstone') {
      this.player.mods.damageMult += 0.15;
      this.effects.spawnText(this.player.x, this.player.y - 16, '+15% DANO', '#ffd978');
    } else if (offer.id === 'chalice') {
      this.player.maxHp += 25;
      this.player.heal(25, this.effects);
    } else if (offer.id === 'relic_tome') {
      this.cb.onCloseShop();
      this._openRelicDraft(false);
      return true;
    }
    this.cb.onOpenShop(this.currentRoom.shopOffers, this.score);
    return true;
  }

  closeShop() {
    if (this.state === 'shop') {
      this.state = 'playing';
      this.lastFrame = performance.now();
      this.cb.onHudUpdate(this._getHudSnapshot());
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.clearInputs();
      this.cb.onPauseChange(true);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.lastFrame = performance.now();
      this.cb.onPauseChange(false);
    }
  }

  goToTitle() {
    this.state = 'title';
    this.clearInputs();
    this.effects.clear();
    this.enemies = [];
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.arena.generate(1);
    this.player = new Player(WORLD_W / 2, WORLD_H / 2 + 64, this.sprites, this.selectedWeapon);
    this.camX = WORLD_W / 2 - VIEW_W / 2;
    this.camY = WORLD_H / 2 - VIEW_H / 2 + 16;
    this.cb.onShowTitle();
  }

  addShake(amount) {
    const scaled = this.reducedMotion ? amount * 0.25 : amount;
    this.shake = Math.min(11, Math.max(this.shake, scaled));
  }

  smashUrns(x, y, radius) {
    this.arena.damageUrnsInRadius(x, y, radius, (u) => {
      this.audio.playUrnBreak();
      this.effects.spawnParticles(u.x, u.y, 10, {
        colors: ['#c4794b', '#8a4d36', '#e5a93c', '#4ce6e6'],
        speedMin: 25,
        speedMax: 85,
        lifeMin: 0.22,
        lifeMax: 0.48,
      });
      const roll = Math.random();
      if (roll < 0.28) this._spawnPickup(u.x, u.y, 'energy', 24);
      else if (roll < 0.56) this._spawnPickup(u.x, u.y, 'soul', 40);
      else if (roll < 0.78) this._spawnPickup(u.x, u.y, 'xp', 14);
      else this._spawnPickup(u.x, u.y, 'heart', 14);
    });

    // Detonate volatile explosive crystals in chain reactions!
    this.arena.damageCrystalsInRadius(x, y, radius, (c) => {
      this.audio.playCrystalBoom();
      this.addShake(6.2);
      const blastR = 68 * (this.player.mods.crystalPower || 1);
      const dmg = 58 * this.player.getDamageMultiplier() * (this.player.mods.crystalPower || 1);
      this.effects.spawnRing(c.x, c.y, blastR, '#ff4fd8', 0.34, 5);
      this.effects.spawnRing(c.x, c.y, blastR * 0.65, '#7ffafa', 0.24, 3);
      this.effects.spawnDecal(c.x, c.y, 'scorch', 18, 10);
      this.effects.spawnParticles(c.x, c.y, 20, {
        colors: ['#ff4fd8', '#7ffafa', '#ffffff'],
        speedMin: 45, speedMax: 150,
      });
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (dist(c.x, c.y, e.x, e.y) <= blastR + e.r) {
          const a = Math.atan2(e.y - c.y, e.x - c.x);
          this.damageEnemy(e, dmg, {
            kbX: Math.cos(a) * 190,
            kbY: Math.sin(a) * 190,
            color: '#ff9ef0',
          });
        }
      }
    });
  }

  breakCombo() {
    if (this.combo > 0) {
      this.combo = 0;
      this.comboTimer = 0;
    }
  }

  _bumpCombo(amount = 1) {
    this.combo += amount;
    this.comboTimer = 3.2;
  }

  _startWave(waveNum) {
    this.wave = waveNum;
    if (waveNum > 1 && (waveNum - 1) % 3 === 0) {
      // Shift biome cleanly every 3 waves
      this.arena.generate(waveNum);
      this.player.x = WORLD_W / 2;
      this.player.y = WORLD_H / 2;
      this.effects.decals.length = 0;
      this.effects.spawnRing(this.player.x, this.player.y, 90, this.arena.biome.floorRune, 0.5, 4);
    }

    const isBossWave = waveNum % 3 === 0;
    this.spawnQueue = this._buildWaveQueue(waveNum, isBossWave);
    this.spawnTimer = 0.25;
    this.waveClearDelay = 0;

    const bossLabel = (Math.floor(waveNum / 3) % 2 === 0) ? 'Tecelão do Abismo' : 'Arconte das Cinzas';
    this.cb.onWaveToast(waveNum, this.arena.biome.name, isBossWave, bossLabel);
    if (isBossWave) {
      this.audio.playBossRoar();
    }
  }

  _buildWaveQueue(wave, isBossWave) {
    const q = [];
    if (isBossWave) {
      const bossType = (Math.floor(wave / 3) % 2 === 0) ? 'void_weaver' : 'ashen_archon';
      q.push({ type: bossType, elite: null });
    }

    let total = 4 + wave * 2 + (isBossWave ? -2 : 0);
    if (wave === 1) total = 6;
    if (wave === 2) total = 8;

    const pool = ['ember_mite', 'spore_weaver'];
    if (wave >= 2) pool.push('fission_ooze', 'prism_sentinel');
    if (wave >= 3) pool.push('bramble_golem');
    if (wave >= 4) pool.push('rift_blinker', 'bell_acolyte');

    for (let i = 0; i < total; i++) {
      let type = randChoice(pool);
      // Guarantee creative variety in early waves
      if (wave === 1 && i < 2) type = 'ember_mite';
      else if (wave === 1 && i === 2) type = 'spore_weaver';
      else if (wave === 2 && i === 0) type = 'fission_ooze';
      else if (wave === 2 && i === 1) type = 'prism_sentinel';
      else if (wave === 3 && i === 0) type = 'bramble_golem';
      else if (wave === 4 && i === 0) type = 'rift_blinker';
      else if (wave === 4 && i === 1) type = 'bell_acolyte';

      let elite = null;
      if (wave >= 4 && Math.random() < Math.min(0.28, 0.08 + wave * 0.025)) {
        elite = Math.random() < 0.5 ? 'igneo' : 'sombrio';
      }
      q.push({ type, elite });
    }
    return q;
  }

  _spawnEnemyFromPortal(type, x, y, elite) {
    const e = createEnemy(type, x, y, this.wave, elite);
    this.enemies.push(e);
    this.effects.spawnParticles(x, y, e.isBoss ? 22 : 10, {
      colors: e.isBoss ? ['#ff6e2a', '#ffd566', '#fff8d4'] : ['#c48aff', '#7ffafa', '#ffffff'],
      speedMin: 30,
      speedMax: e.isBoss ? 120 : 75,
    });
    if (e.isBoss) {
      this.addShake(6);
      this.effects.spawnRing(x, y, 56, '#ff6e2a', 0.4, 4);
    }
  }

  damageEnemy(e, amount, opts = {}) {
    if (e.dead) return 0;
    const {
      crit = false,
      kbX = 0,
      kbY = 0,
      burn = 0,
      chill = 0,
      isDot = false,
      color = null,
    } = opts;

    const dmgMult = (e.isBoss || e.elite) ? (1 + (this.player.mods.bossSlayer || 0)) : 1;
    const dmg = Math.max(1, Math.round(amount * dmgMult));
    e.hp -= dmg;
    e.flashTimer = isDot ? 0.05 : 0.1;

    const kbResist = e.isBoss ? 0.12 : (e.type === 'bramble_golem' ? 0.35 : 1);
    e.kbX += kbX * kbResist;
    e.kbY += kbY * kbResist;

    if (burn > 0) {
      e.burnTimer = Math.max(e.burnTimer, 3.0);
      e.burnDps = Math.max(e.burnDps, 4 + burn * 3);
    }
    if (chill > 0) {
      e.chillTimer = Math.max(e.chillTimer, chill);
    }

    const txtColor = color || (crit ? '#ffe278' : '#fffdf7');
    this.effects.spawnText(e.x, e.y - e.r - 4, crit ? `${dmg}!` : `${dmg}`, txtColor, {
      crit,
      vy: crit ? -56 : -38,
    });

    if (!isDot) {
      this.audio.playHit(crit);
      this._bumpCombo(1);
      this.effects.spawnParticles(e.x, e.y, crit ? 9 : 4, {
        colors: [e.hitColor, '#fffdf7'],
        speedMin: 28,
        speedMax: crit ? 105 : 70,
        lifeMin: 0.15,
        lifeMax: 0.34,
      });
    }

    if (e.hp <= 0) {
      this._killEnemy(e);
    }
    return dmg;
  }

  _killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    this.kills += 1;
    const comboMult = 1 + Math.min(2.0, this.combo * 0.04);
    this.score += Math.round(e.score * comboMult * (this.player.mods.soulMult || 1));
    this.player.addUltCharge(e.isBoss ? 40 : (e.elite ? 10 : 5.5));
    this.audio.playEnemyDeath();
    this.addShake(e.isBoss ? 10 : (e.type === 'bramble_golem' ? 4.2 : 2.3));

    this.effects.spawnParticles(e.x, e.y, e.isBoss ? 36 : 14, {
      colors: [e.hitColor, '#ff6e2a', '#fff5d1'],
      speedMin: 35,
      speedMax: e.isBoss ? 155 : 105,
      lifeMin: 0.28,
      lifeMax: 0.65,
      sizeMin: 2,
      sizeMax: 3,
    });
    this.effects.spawnRing(e.x, e.y, e.isBoss ? 68 : 22, e.hitColor, 0.28, e.isBoss ? 4 : 2);
    if (e.isBoss) {
      this.flashAlpha = 0.45;
      this.hitstop = 0.11;
      this.effects.spawnDecal(e.x, e.y, 'scorch', 28, 16);
      this.pendingBossBonus = true;
    }

    // Fission Ooze splits into 2 mini-slimes
    if (e.type === 'fission_ooze') {
      for (let i = 0; i < 2; i++) {
        const ang = Math.random() * Math.PI * 2;
        const m = createEnemy(
          'mini_ooze',
          clamp(e.x + Math.cos(ang) * 10, 44, WORLD_W - 44),
          clamp(e.y + Math.sin(ang) * 10, 44, WORLD_H - 44),
          this.wave
        );
        m.kbX = Math.cos(ang) * 90;
        m.kbY = Math.sin(ang) * 90;
        this.enemies.push(m);
      }
    }

    // Spawn pickups
    const xpCount = e.isBoss ? 6 : (e.elite ? 3 : 1);
    for (let i = 0; i < xpCount; i++) {
      this._spawnPickup(e.x, e.y, 'xp', Math.round(e.xp / xpCount));
    }
    if (e.isBoss || e.elite || Math.random() < 0.14) {
      this._spawnPickup(e.x, e.y, 'heart', e.isBoss ? 28 : 16);
    }
    if (e.elite || Math.random() < 0.24) {
      this._spawnPickup(e.x, e.y, 'soul', e.isBoss ? 200 : 50);
    }
    if (Math.random() < 0.22) {
      this._spawnPickup(e.x, e.y, 'energy', 28);
    }
  }

  _spawnPickup(x, y, kind, value) {
    const a = randRange(0, Math.PI * 2);
    const sp = randRange(24, 62);
    this.pickups.push({
      kind,
      value,
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 16,
      bob: randRange(0, 6),
    });
  }

  clearEnemyProjectilesInRadius(x, y, r) {
    let cleared = 0;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const b = this.enemyProjectiles[i];
      if (dist(x, y, b.x, b.y) <= r + b.r) {
        this.effects.spawnParticles(b.x, b.y, 4, {
          colors: ['#7ffafa', '#ffffff'],
          speedMin: 18,
          speedMax: 52,
          lifeMin: 0.15,
          lifeMax: 0.28,
        });
        this.enemyProjectiles.splice(i, 1);
        cleared++;
      }
    }
    return cleared;
  }

  fireEnemyLaser(x, y, angle, length, damage, outerColor = '#ff4fd8') {
    this.audio.playLaserFire();
    this.addShake(3.2);
    // Stop beam on walls/pillars
    let endX = x;
    let endY = y;
    const steps = 46;
    const dx = (Math.cos(angle) * length) / steps;
    const dy = (Math.sin(angle) * length) / steps;
    for (let i = 0; i < steps; i++) {
      endX += dx;
      endY += dy;
      if (this.arena.hitsWallOrPillar(endX, endY, 2)) break;
    }

    this.effects.spawnBeam(x, y, endX, endY, '#ffffff', outerColor, 6, 0.26);
    if (segmentIntersectsCircle(x, y, endX, endY, this.player.x, this.player.y, this.player.r + 3)) {
      this.player.takeDamage(damage, this);
    }
  }

  triggerChainLightning(originEnemy, damage, maxJumps = 3) {
    const visited = new Set([originEnemy.id]);
    let curr = originEnemy;
    for (let j = 0; j < maxJumps; j++) {
      let next = null;
      let best = 108;
      for (const e of this.enemies) {
        if (e.dead || visited.has(e.id)) continue;
        const d = dist(curr.x, curr.y, e.x, e.y);
        if (d < best) {
          best = d;
          next = e;
        }
      }
      if (!next) break;
      visited.add(next.id);
      this.effects.spawnLightning(curr.x, curr.y, next.x, next.y, '#ffe278', 0.2);
      this.audio.playLightning();
      this.damageEnemy(next, damage, { color: '#ffe278', source: 'bolt' });
      curr = next;
    }
  }

  detonateClone(clone) {
    this.audio.playNova();
    this.addShake(4);
    this.effects.spawnRing(clone.x, clone.y, clone.radius, '#c48aff', 0.28, 4);
    this.effects.spawnParticles(clone.x, clone.y, 18, {
      colors: ['#c48aff', '#ff6e2a', '#fff5d1'],
      speedMin: 40,
      speedMax: 120,
    });
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (dist(clone.x, clone.y, e.x, e.y) <= clone.radius + e.r) {
        const a = Math.atan2(e.y - clone.y, e.x - clone.x);
        this.damageEnemy(e, clone.damage, {
          kbX: Math.cos(a) * 140,
          kbY: Math.sin(a) * 140,
          color: '#d4b3ff',
        });
      }
    }
  }

  triggerEchoSlash(slash) {
    this.audio.playSlash(2);
    this.effects.spawnSlashArc(slash.x, slash.y, slash.angle, slash.arc, slash.radius - 10, {
      color: '#f0dbff',
      edge: '#8e4cff',
      dur: 0.16,
      thickness: 8,
      isSpin: slash.arc >= Math.PI * 1.9,
    });
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = dist(slash.x, slash.y, e.x, e.y);
      if (d > slash.radius + e.r) continue;
      if (slash.arc < Math.PI * 1.9) {
        const ea = Math.atan2(e.y - slash.y, e.x - slash.x);
        let diff = ea - slash.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > slash.arc / 2 + 0.2) continue;
      }
      this.damageEnemy(e, slash.damage, { color: '#d4b3ff' });
    }
  }

  _grantXp(amount) {
    this.player.xp += amount;
    while (this.player.xp >= this.player.xpToNext) {
      this.player.xp -= this.player.xpToNext;
      this.player.level += 1;
      this.player.xpToNext = Math.round(this.player.xpToNext * 1.32 + 15);
      this.pendingRelicDrafts += 1;
      this.audio.playLevelUp();
      this.effects.spawnRing(this.player.x, this.player.y, 44, '#ffd978', 0.36, 3);
      this.effects.spawnText(this.player.x, this.player.y - 16, `NÍVEL ${this.player.level}!`, '#ffd978', { crit: true });
    }
  }

  _openRelicDraft(isBossAltar = false) {
    const luckLvl = (this.meta && this.meta.upgrades.luck) || 0;
    const choices = rollRelicChoices(this.player, 3, isBossAltar, luckLvl);
    if (choices.length === 0) {
      // Fallback if maxed out: heal & bonus score
      this.player.heal(35, this.effects);
      this.score += 250;
      return;
    }
    this.state = 'relic';
    this.clearInputs();
    this.cb.onOpenRelicModal(choices, isBossAltar);
  }

  chooseRelic(relic) {
    if (this.state !== 'relic') return;
    this.audio.playUiClick();
    this.player.addRelic(relic);
    this.effects.spawnRing(this.player.x, this.player.y, 48, '#ffd978', 0.35, 3);
    this.effects.spawnText(this.player.x, this.player.y - 16, relic.name, '#ffe285', { vy: -30, dur: 1.0 });

    if (this.pendingRelicDrafts > 0) {
      this.pendingRelicDrafts -= 1;
      this._openRelicDraft(false);
    } else {
      this.state = 'playing';
      this.lastFrame = performance.now();
      this.cb.onHudUpdate(this._getHudSnapshot());
    }
  }

  _triggerGameOver() {
    this.state = 'gameover';
    this.clearInputs();
    const soulsBanked = Math.round(this.score * 0.55);
    this.meta.souls += soulsBanked;
    this.meta.totalRuns += 1;
    if (this.floorNum > this.meta.bestFloor) this.meta.bestFloor = this.floorNum;
    saveMeta(this.meta);

    let newRecord = false;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('brasa_best_score', String(this.bestScore));
      newRecord = true;
    }
    if (this.floorNum > this.bestWave) {
      this.bestWave = this.floorNum;
      localStorage.setItem('brasa_best_wave', String(this.bestWave));
      newRecord = true;
    }
    this.cb.onGameOver({
      wave: this.floorNum,
      roomsCleared: this.roomsCleared,
      runSeed: formatSeed(this.runSeed),
      soulsBanked,
      totalSouls: this.meta.souls,
      score: this.score,
      kills: this.kills,
      relics: this.player.relicOrder,
      relicCounts: this.player.relicCounts,
      bestScore: this.bestScore,
      bestWave: this.bestWave,
      newRecord,
    });
  }

  _update(dt) {
    this.time += dt;

    // Ambient torch embers in all visible states
    this.ambientEmberTimer -= dt;
    if (this.ambientEmberTimer <= 0) {
      this.ambientEmberTimer = 0.24;
      const b = randChoice(this.arena.braziers);
      this.effects.spawnParticles(b.x + randRange(-3, 3), b.y - 6, 1, {
        colors: [this.arena.biome.emberColor, '#ffd566'],
        angle: -Math.PI / 2,
        spread: 0.55,
        speedMin: 12,
        speedMax: 28,
        lifeMin: 0.55,
        lifeMax: 1.0,
        sizeMin: 1,
        sizeMax: 2,
      });
    }

    if (this.state === 'title') {
      this.effects.update(dt, null);
      this.camX = WORLD_W / 2 - VIEW_W / 2 + (this.reducedMotion ? 0 : Math.sin(this.time * 0.25) * 10);
      this.camY = WORLD_H / 2 - VIEW_H / 2 + 16;
      return;
    }

    if (this.state !== 'playing') return;

    // Decay flash, shake & room fade curtain
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);
    if (this.transitionAlpha > 0) this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 2.6);
    if (this.doorCooldown > 0) this.doorCooldown -= dt;

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    // Update world mouse coordinates (exact 3D raycast when Renderer3D is active)
    if (this.renderer3d && this.input.hasMouse) {
      const wp = this.renderer3d.screenToWorld(this.input.mouseNdcX, this.input.mouseNdcY);
      this.input.mouseWorldX = wp.x;
      this.input.mouseWorldY = wp.y;
    } else {
      this.input.mouseWorldX = this.input.mouseScreenX + this.camX;
      this.input.mouseWorldY = this.input.mouseScreenY + this.camY;
    }

    // Continuous attack if holding LMB
    if (this.input.lmbDown && this.player.attackCd <= 0.08) {
      this.player.queueAttack();
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Update player
    this.player.update(dt, this.input, this);

    // Standing on slowing slime, burning enemy fire, or player fire trail (Passo Flamejante)
    this.playerFireTick -= dt;
    for (const d of this.effects.decals) {
      if (d.kind === 'slime' && dist(this.player.x, this.player.y, d.x, d.y) <= d.radius) {
        this.player.slowTimer = Math.max(this.player.slowTimer, 0.25);
      } else if (d.kind === 'fire' && this.player.dashTimer <= 0 && dist(this.player.x, this.player.y, d.x, d.y) <= d.radius - 2) {
        this.player.takeDamage(6, this);
      } else if (d.kind === 'player_fire' && this.playerFireTick <= 0) {
        for (const e of this.enemies) {
          if (!e.dead && dist(e.x, e.y, d.x, d.y) <= d.radius + e.r) {
            this.damageEnemy(e, 8 * this.player.getDamageMultiplier(), { isDot: true, color: '#ff9642', burn: 1 });
          }
        }
      }
    }
    if (this.playerFireTick <= 0) this.playerFireTick = 0.35;

    // Room environmental hazards (spike traps & lava pools)
    this.arena.updateHazards(dt, this);

    // Spawn portals
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      const aliveAndPending = this.enemies.length + this.arena.portals.length;
      const cap = 10 + this.floorNum * 2;
      if (this.spawnTimer <= 0 && aliveAndPending < cap) {
        const next = this.spawnQueue.shift();
        const isBoss = next.type === 'ashen_archon' || next.type === 'void_weaver' || next.type === 'obsidian_colossus';
        const pt = isBoss
          ? { x: WORLD_W / 2, y: 112 }
          : this.arena.findOpenSpawnPoint(this.player.x, this.player.y, 76);
        this.arena.queuePortal(pt.x, pt.y, next.type, next.elite, isBoss ? 1.25 : 0.9);
        this.spawnTimer = randRange(0.45, 0.9);
      }
    }

    this.arena.updatePortals(dt, (type, x, y, elite) => {
      this._spawnEnemyFromPortal(type, x, y, elite);
    });

    // Update enemies + gentle separation
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      updateEnemy(e, dt, this);
      if (e.dead) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const o = this.enemies[j];
        if (o.dead) continue;
        const dx = o.x - e.x;
        const dy = o.y - e.y;
        const d = Math.hypot(dx, dy);
        const minD = e.r + o.r - 1;
        if (d > 0 && d < minD) {
          const push = (minD - d) * 0.35;
          const nx = dx / d;
          const ny = dy / d;
          if (!e.isBoss) { e.x -= nx * push; e.y -= ny * push; }
          if (!o.isBoss) { o.x += nx * push; o.y += ny * push; }
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // Update projectiles
    this._updatePlayerProjectiles(dt);
    this._updateEnemyProjectiles(dt);

    // Update pickups
    this._updatePickups(dt);

    // Update effects
    this.effects.update(dt, this);

    // Camera follow with subtle mouse look-ahead
    const lookX = this.input.hasMouse ? (this.input.mouseScreenX - VIEW_W / 2) * 0.08 : 0;
    const lookY = this.input.hasMouse ? (this.input.mouseScreenY - VIEW_H / 2) * 0.08 : 0;
    const targetCamX = clamp(this.player.x + lookX - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W));
    const targetCamY = clamp(this.player.y + lookY - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H));
    this.camX = lerp(this.camX, targetCamX, Math.min(1, dt * 8));
    this.camY = lerp(this.camY, targetCamY, Math.min(1, dt * 8));

    // Check death
    if (this.player.hp <= 0) {
      this._triggerGameOver();
      return;
    }

    // Check Relic Draft trigger (post-level-up or post-boss)
    if (this.pendingBossBonus && this.enemies.length === 0 && this.spawnQueue.length === 0 && this.arena.portals.length === 0) {
      this.pendingBossBonus = false;
      this._openRelicDraft(true);
      return;
    }
    if (this.pendingRelicDrafts > 0 && this.state === 'playing') {
      this.pendingRelicDrafts -= 1;
      this._openRelicDraft(false);
      return;
    }

    // Room clear check -> open doors & spawn rewards
    if (this.spawnQueue.length === 0 && this.arena.portals.length === 0 && this.enemies.length === 0) {
      if (!this.roomClearedNotified) {
        this._onRoomCleared();
      }
    }

    // Check open doorway triggers & Boss Floor Descent Portal
    if (this.doorCooldown <= 0) {
      for (const dr of this.arena.doors) {
        if (!dr.open) continue;
        if (dist(this.player.x, this.player.y, dr.x, dr.y) < 26) {
          const opp = dr.dir === 'W' ? 'E' : (dr.dir === 'E' ? 'W' : 'S');
          this.enterRoom(dr.targetId, opp);
          return;
        }
      }
      if (this.arena.floorPortal && this.arena.floorPortal.active) {
        if (dist(this.player.x, this.player.y, this.arena.floorPortal.x, this.arena.floorPortal.y) < 24) {
          this.floorNum += 1;
          this.floor = generateFloor(this.floorNum, this.runSeed);
          this.audio.playLevelUp();
          this.enterRoom(this.floor.startRoomId, 'S');
          return;
        }
      }
    }

    // Check proximity interactable prompt (Chest / Campfire / Merchant)
    this.nearPrompt = null;
    if (this.arena.chest && !this.arena.chest.opened && dist(this.player.x, this.player.y, this.arena.chest.x, this.arena.chest.y) < 34) {
      this.nearPrompt = { kind: 'chest', label: '[F] Abrir Baú', x: this.arena.chest.x, y: this.arena.chest.y };
    } else if (this.arena.shrine && !this.arena.shrine.used && dist(this.player.x, this.player.y, this.arena.shrine.x, this.arena.shrine.y) < 36) {
      this.nearPrompt = { kind: 'shrine', label: '[F] Descansar (+60% PV)', x: this.arena.shrine.x, y: this.arena.shrine.y };
    } else if (this.arena.merchant && dist(this.player.x, this.player.y, this.arena.merchant.x, this.arena.merchant.y) < 38) {
      this.nearPrompt = { kind: 'merchant', label: '[F] Mercador das Cinzas', x: this.arena.merchant.x, y: this.arena.merchant.y };
    }

    // Throttled DOM HUD refresh (~20 Hz)
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.05;
      this.cb.onHudUpdate(this._getHudSnapshot());
    }
  }

  _updatePlayerProjectiles(dt) {
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const b = this.playerProjectiles[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.playerProjectiles.splice(i, 1);
        continue;
      }

      // Spectral spears gently home toward nearest living enemy
      if (b.homing) {
        let best = null;
        let bestD = 150;
        for (const e of this.enemies) {
          if (e.dead || b.hitIds.has(e.id)) continue;
          const d = dist(b.x, b.y, e.x, e.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const desired = Math.atan2(best.y - b.y, best.x - b.x);
          let diff = desired - b.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          b.angle += diff * Math.min(1, dt * 6.5);
          const sp = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(b.angle) * sp;
          b.vy = Math.sin(b.angle) * sp;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Energy wave slices enemy projectiles & breaks urns
      if (b.kind === 'wave') {
        this.clearEnemyProjectilesInRadius(b.x, b.y, b.r + 4);
      }
      this.smashUrns(b.x, b.y, b.r);

      // Walls/pillars
      if (this.arena.hitsWallOrPillar(b.x, b.y, b.kind === 'wave' ? 4 : 2)) {
        if (b.bounces > 0) {
          b.bounces -= 1;
          b.vx *= -1;
          b.vy *= -1;
          b.angle = Math.atan2(b.vy, b.vx);
        } else {
          this.effects.spawnParticles(b.x, b.y, 4, {
            colors: ['#7ffafa', '#ffffff'],
            speedMin: 20,
            speedMax: 60,
          });
          this.playerProjectiles.splice(i, 1);
          continue;
        }
      }

      // Hit enemies
      let remove = false;
      for (const e of this.enemies) {
        if (e.dead || b.hitIds.has(e.id)) continue;
        if (dist(b.x, b.y, e.x, e.y) <= b.r + e.r) {
          b.hitIds.add(e.id);
          const crit = this.player.rollCrit();
          this.damageEnemy(e, b.damage * (crit ? 1.75 : 1), {
            crit,
            burn: b.burn || 0,
            kbX: (b.vx / 220) * (b.kind === 'wave' ? 120 : 50),
            kbY: (b.vy / 220) * (b.kind === 'wave' ? 120 : 50),
            source: b.kind,
          });
          this.player.addUltCharge(1.6);

          if (b.kind === 'spear') {
            if (b.bounces > 0) {
              b.bounces -= 1;
              // Redirect to next unhit enemy
              let next = null;
              let bestD = 140;
              for (const o of this.enemies) {
                if (o.dead || b.hitIds.has(o.id)) continue;
                const d = dist(b.x, b.y, o.x, o.y);
                if (d < bestD) { bestD = d; next = o; }
              }
              if (next) {
                const na = Math.atan2(next.y - b.y, next.x - b.x);
                const sp = Math.hypot(b.vx, b.vy);
                b.angle = na;
                b.vx = Math.cos(na) * sp;
                b.vy = Math.sin(na) * sp;
              }
            } else {
              b.pierce -= 1;
              if (b.pierce <= 0) { remove = true; break; }
            }
          }
        }
      }
      if (remove) this.playerProjectiles.splice(i, 1);
    }
  }

  _updateEnemyProjectiles(dt) {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const b = this.enemyProjectiles[i];
      b.life -= dt;
      if (b.life <= 0) {
        if (b.split) {
          this.effects.spawnParticles(b.x, b.y, 6, { colors: ['#aaff54', '#52c445'] });
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2 + 0.35;
            this.enemyProjectiles.push({
              kind: 'spore_mini',
              x: b.x,
              y: b.y,
              vx: Math.cos(a) * 86,
              vy: Math.sin(a) * 86,
              r: 3,
              damage: Math.max(6, Math.round(b.damage * 0.75)),
              life: 1.15,
              color: '#8fff42',
            });
          }
        }
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      if (b.homing) {
        const desired = Math.atan2(this.player.y - b.y, this.player.x - b.x);
        const sp = Math.hypot(b.vx, b.vy);
        let a = Math.atan2(b.vy, b.vx);
        let diff = desired - a;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a += diff * Math.min(1, dt * 1.9);
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (this.arena.hitsWallOrPillar(b.x, b.y, b.r)) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      if (dist(b.x, b.y, this.player.x, this.player.y) <= b.r + this.player.r - 1) {
        const hit = this.player.takeDamage(b.damage, this);
        if (hit || this.player.dashTimer <= 0) {
          this.enemyProjectiles.splice(i, 1);
        }
      }
    }
  }

  _updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.bob += dt * 6;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      pk.vx *= Math.pow(0.05, dt);
      pk.vy *= Math.pow(0.05, dt);

      const d = dist(pk.x, pk.y, this.player.x, this.player.y);
      const magnetR = pk.kind === 'xp' ? 76 : 56;
      if (d < magnetR && d > 1) {
        const pull = 220 * (1 - d / magnetR) + 80;
        pk.vx += ((this.player.x - pk.x) / d) * pull * dt * 6;
        pk.vy += ((this.player.y - pk.y) / d) * pull * dt * 6;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      if (d < this.player.r + 7) {
        this.audio.playPickup(pk.kind);
        if (pk.kind === 'xp') {
          this._grantXp(pk.value);
        } else if (pk.kind === 'heart') {
          this.player.heal(pk.value, this.effects);
        } else if (pk.kind === 'energy') {
          this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + pk.value);
          this.effects.spawnText(pk.x, pk.y - 8, `+${pk.value} EN`, '#7ffafa', { vy: -26, dur: 0.55 });
        } else if (pk.kind === 'soul') {
          this.score += pk.value;
          this.effects.spawnText(pk.x, pk.y - 8, `+${pk.value}`, '#ffd978', { vy: -28, dur: 0.6 });
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  _render() {
    if (this.renderer3d) {
      this.renderer3d.render(this);
      this._renderOverlay2D();
      if (this.state === 'playing') {
        if (this.miniCtx) this._renderMinimap(this.miniCtx);
        if (this.dungeonCtx) this._renderDungeonMap(this.dungeonCtx);
      }
      return;
    }

    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.arena.biome.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const sx = this.shake > 0 ? randRange(-this.shake, this.shake) : 0;
    const sy = this.shake > 0 ? randRange(-this.shake, this.shake) : 0;
    const cx = Math.round(this.camX + sx);
    const cy = Math.round(this.camY + sy);

    ctx.save();
    ctx.translate(-cx, -cy);

    // 1. Floor, walls, portals
    this.arena.renderFloor(ctx, this.time);

    // 2. Floor decals
    this.effects.renderDecals(ctx);

    // 3. Enemy ground telegraphs
    for (const e of this.enemies) {
      renderEnemyTelegraphs(ctx, e, this.time);
    }

    // 4. Dash afterimages & explosive clones
    this.effects.renderAfterimages(ctx);

    // 5. Pickups
    for (const pk of this.pickups) {
      const sp = this.sprites.pickups[pk.kind];
      const by = Math.sin(pk.bob) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(Math.round(pk.x), Math.round(pk.y + 4), 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, sp, pk.x, pk.y + by);
    }

    // 6. Y-sorted entities & props (pillars, braziers, player, enemies)
    const drawList = this.arena.getRenderProps(this.time);
    drawList.push({
      sortY: this.player.y + 6,
      draw: (c) => this.player.render(c, this.time),
    });
    for (const e of this.enemies) {
      drawList.push({
        sortY: e.y + e.r,
        draw: (c) => renderEnemy(c, e, this.sprites, this.time),
      });
    }
    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw(ctx);

    // 7. Projectiles
    this._renderProjectiles(ctx);

    // 8. Combat FX & particles
    this.effects.renderWorldEffects(ctx);

    // 9. Warm brazier lighting overlay
    this.arena.renderLighting(ctx, this.time);

    // 10. Floating damage numbers
    this.effects.renderTexts(ctx);

    ctx.restore();

    // 11. Screen flash (ultimate / boss kill)
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.reducedMotion ? Math.min(0.14, this.flashAlpha * 0.4) : this.flashAlpha;
      ctx.fillStyle = '#fff5d1';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }

    // 12. Off-screen enemy directional indicators & crosshair
    if (this.state === 'playing') {
      this._renderOffscreenIndicators(ctx, cx, cy);
      if (this.input.hasMouse) {
        this._renderCrosshair(ctx, Math.round(this.input.mouseScreenX), Math.round(this.input.mouseScreenY));
      }
      if (this.miniCtx) {
        this._renderMinimap(this.miniCtx);
      }
    }
  }

  _renderOverlay2D() {
    const ctx = this.overlayCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.imageSmoothingEnabled = false;

    // Screen flash (ultimate / boss kill)
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.reducedMotion ? Math.min(0.14, this.flashAlpha * 0.4) : this.flashAlpha;
      ctx.fillStyle = '#fff5d1';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }

    if (this.state !== 'playing') return;

    // Projected damaged enemy mini-HP bars & offscreen directional arrows
    const pad = 12;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'blink_out') continue;
      const topElev = e.isBoss ? 2.5 : (e.type === 'bramble_golem' ? 1.65 : 1.25);
      const pt = this.renderer3d.worldToOverlay(e.x, e.y, topElev, VIEW_W, VIEW_H);
      if (!pt || pt.x < 4 || pt.x > VIEW_W - 4 || pt.y < 4 || pt.y > VIEW_H - 4) {
        const refX = pt ? pt.x : VIEW_W / 2;
        const refY = pt ? pt.y : VIEW_H / 2;
        const ix = clamp(refX, pad, VIEW_W - pad);
        const iy = clamp(refY, pad + 26, VIEW_H - pad - 24);
        const a = Math.atan2(refY - iy, refX - ix);
        ctx.save();
        ctx.translate(Math.round(ix), Math.round(iy));
        ctx.rotate(a);
        ctx.fillStyle = e.isBoss ? '#ffd566' : '#ff5252';
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3, -4);
        ctx.lineTo(-3, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.type === 'bramble_golem' ? 20 : 15;
        const bh = 3;
        const bx = Math.round(pt.x - bw / 2);
        const by = Math.round(pt.y - 4);
        ctx.fillStyle = '#09060d';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#331c2a';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = e.elite ? '#ffd566' : '#e03c4d';
        ctx.fillRect(bx, by, Math.max(1, Math.round(bw * (e.hp / e.maxHp))), bh);
      }
    }

    // Projected door labels when room is cleared & [F] interact prompt
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 7px "Silkscreen", monospace';
    for (const dr of this.arena.doors) {
      if (!dr.open) continue;
      const pt = this.renderer3d.worldToOverlay(dr.x, dr.y, 2.75, VIEW_W, VIEW_H);
      if (!pt) continue;
      const rt = ROOM_TYPES[dr.targetType] || ROOM_TYPES.combat;
      const arrow = dr.dir === 'W' ? '← ' : (dr.dir === 'E' ? '→ ' : '↑ ');
      const txt = `${arrow}${rt.short}`;
      const rx = Math.round(clamp(pt.x, 32, VIEW_W - 32));
      const ry = Math.round(clamp(pt.y, 28, VIEW_H - 28));
      ctx.fillStyle = '#0c0812';
      ctx.fillText(txt, rx + 1, ry + 1);
      ctx.fillStyle = rt.color;
      ctx.fillText(txt, rx, ry);
    }
    if (this.arena.floorPortal && this.arena.floorPortal.active) {
      const pt = this.renderer3d.worldToOverlay(this.arena.floorPortal.x, this.arena.floorPortal.y, 1.8, VIEW_W, VIEW_H);
      if (pt) {
        const txt = `ANDAR ${this.floorNum + 1} ↓`;
        ctx.fillStyle = '#0c0812';
        ctx.fillText(txt, Math.round(pt.x) + 1, Math.round(pt.y) + 1);
        ctx.fillStyle = '#ffd978';
        ctx.fillText(txt, Math.round(pt.x), Math.round(pt.y));
      }
    }
    if (this.nearPrompt) {
      const pt = this.renderer3d.worldToOverlay(this.nearPrompt.x, this.nearPrompt.y, 2.1, VIEW_W, VIEW_H);
      if (pt) {
        const rx = Math.round(clamp(pt.x, 48, VIEW_W - 48));
        const ry = Math.round(clamp(pt.y, 28, VIEW_H - 34));
        ctx.fillStyle = 'rgba(12, 8, 18, 0.85)';
        ctx.fillRect(rx - 44, ry - 7, 88, 14);
        ctx.strokeStyle = '#ffd978';
        ctx.strokeRect(rx - 44, ry - 7, 88, 14);
        ctx.fillStyle = '#ffe89e';
        ctx.fillText(this.nearPrompt.label, rx, ry);
      }
    }
    ctx.restore();

    // Room transition fade curtain
    if (this.transitionAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(this.transitionAlpha, 0, 1);
      ctx.fillStyle = '#07050b';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }

    // Projected floating damage numbers (crisp outlined pixel font!)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tx of this.effects.texts) {
      const elev = 1.0 + (tx.t / tx.dur) * 1.1;
      const pt = this.renderer3d.worldToOverlay(tx.x, tx.y, elev, VIEW_W, VIEW_H);
      if (!pt) continue;
      const f = tx.t / tx.dur;
      ctx.globalAlpha = f > 0.65 ? 1 - (f - 0.65) / 0.35 : 1;
      ctx.font = tx.crit ? 'bold 9px "Press Start 2P", monospace' : 'bold 7px "Silkscreen", monospace';
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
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

  _renderMinimap(mctx) {
    const mw = mctx.canvas.width;
    const mh = mctx.canvas.height;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    mctx.fillStyle = '#0d0914';
    mctx.fillRect(0, 0, mw, mh);

    // Inner playable floor
    const fx = Math.round(WALL_THICK * sx);
    const fy = Math.round(WALL_THICK * sy);
    mctx.fillStyle = '#241d36';
    mctx.fillRect(fx, fy, Math.round((WORLD_W - WALL_THICK * 2) * sx), Math.round((WORLD_H - WALL_THICK * 2) * sy));

    // Pillars
    mctx.fillStyle = '#5c4e7a';
    for (const p of this.arena.pillars) {
      mctx.fillRect(Math.round(p.x * sx), Math.round(p.y * sy), Math.max(2, Math.round(p.w * sx)), Math.max(2, Math.round(p.h * sy)));
    }

    // Intact urns
    mctx.fillStyle = '#c4794b';
    for (const u of this.arena.urns) {
      if (!u.broken) mctx.fillRect(Math.round(u.x * sx), Math.round(u.y * sy), 1, 1);
    }

    // Pickups
    for (const pk of this.pickups) {
      mctx.fillStyle = pk.kind === 'heart' ? '#52f08e' : (pk.kind === 'soul' ? '#ffd978' : '#4ce6e6');
      mctx.fillRect(Math.round(pk.x * sx), Math.round(pk.y * sy), 1, 1);
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      const ex = Math.round(e.x * sx);
      const ey = Math.round(e.y * sy);
      if (e.isBoss) {
        mctx.fillStyle = Math.floor(this.time * 6) % 2 === 0 ? '#ffd566' : '#ff5226';
        mctx.fillRect(ex - 1, ey - 1, 3, 3);
      } else {
        mctx.fillStyle = e.elite ? '#ffd566' : '#ff4d5e';
        mctx.fillRect(ex, ey, 2, 2);
      }
    }

    // Player
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(Math.round(this.player.x * sx) - 1, Math.round(this.player.y * sy) - 1, 2, 2);
  }

  _renderDungeonMap(dctx) {
    if (!this.floor) return;
    const w = dctx.canvas.width;
    const h = dctx.canvas.height;
    dctx.fillStyle = '#0d0914';
    dctx.fillRect(0, 0, w, h);

    const padX = 10;
    const padY = 7;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;
    const pos = (n) => ({
      x: Math.round(padX + n.nx * usableW),
      y: Math.round(padY + n.ny * usableH),
    });

    // Edges
    dctx.strokeStyle = '#473a61';
    dctx.lineWidth = 1;
    for (const n of this.floor.nodes) {
      const a = pos(n);
      for (const dr of n.doors) {
        const target = getRoomById(this.floor, dr.targetId);
        if (!target) continue;
        const b = pos(target);
        dctx.beginPath();
        dctx.moveTo(a.x, a.y);
        dctx.lineTo(b.x, b.y);
        dctx.stroke();
      }
    }

    // Nodes
    const reach = getReachableRoomIds(this.floor, this.currentRoom?.id);
    for (const n of this.floor.nodes) {
      const p = pos(n);
      const rt = ROOM_TYPES[n.type] || ROOM_TYPES.combat;
      const isCurrent = this.currentRoom && n.id === this.currentRoom.id;
      const sz = n.type === 'boss' ? 5 : 4;
      dctx.fillStyle = isCurrent
        ? '#ffffff'
        : (n.visited ? '#574a75' : (reach.has(n.id) ? rt.color : '#2c243d'));
      dctx.fillRect(p.x - Math.floor(sz / 2), p.y - Math.floor(sz / 2), sz, sz);
      if (isCurrent || (reach.has(n.id) && Math.floor(this.time * 4) % 2 === 0)) {
        dctx.strokeStyle = isCurrent ? '#ffd978' : rt.color;
        dctx.strokeRect(p.x - 3, p.y - 3, 6, 6);
      }
    }
  }

  _renderProjectiles(ctx) {
    // Player projectiles
    for (const b of this.playerProjectiles) {
      const rx = Math.round(b.x);
      const ry = Math.round(b.y);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(b.angle);
      if (b.kind === 'wave') {
        const wCol = b.color || '#4ce6e6';
        const wRad = b.r > 12 ? 15 : (b.r < 9 ? 9 : 12);
        ctx.strokeStyle = wCol;
        ctx.lineWidth = b.r > 12 ? 5 : 4;
        ctx.beginPath();
        ctx.arc(-4, 0, wRad, -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-3, 0, wRad, -0.7, 0.7);
        ctx.stroke();
      } else {
        // Spectral spear dagger
        ctx.fillStyle = '#22a3bd';
        ctx.fillRect(-7, -2, 12, 4);
        ctx.fillStyle = '#7ffafa';
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(4, -1, 4, 2);
      }
      ctx.restore();
    }

    // Enemy projectiles
    for (const b of this.enemyProjectiles) {
      const rx = Math.round(b.x);
      const ry = Math.round(b.y);
      const sz = b.r;
      ctx.fillStyle = '#0e0a16';
      ctx.beginPath();
      ctx.arc(rx, ry, sz + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(rx, ry, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(rx - 1, ry - 1, 2, 2);
    }
  }

  _renderOffscreenIndicators(ctx, camX, camY) {
    const pad = 14;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (sx >= 6 && sx <= VIEW_W - 6 && sy >= 6 && sy <= VIEW_H - 6) continue;
      const ix = clamp(sx, pad, VIEW_W - pad);
      const iy = clamp(sy, pad + 26, VIEW_H - pad - 24);
      const a = Math.atan2(sy - iy, sx - ix);
      ctx.save();
      ctx.translate(Math.round(ix), Math.round(iy));
      ctx.rotate(a);
      ctx.fillStyle = e.isBoss ? '#ffd566' : '#ff5252';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-3, -4);
      ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _renderCrosshair(ctx, mx, my) {
    ctx.fillStyle = '#0e0a16';
    ctx.fillRect(mx - 6, my - 1, 13, 3);
    ctx.fillRect(mx - 1, my - 6, 3, 13);
    ctx.fillStyle = '#ffe278';
    ctx.fillRect(mx - 5, my, 4, 1);
    ctx.fillRect(mx + 2, my, 4, 1);
    ctx.fillRect(mx, my - 5, 1, 4);
    ctx.fillRect(mx, my + 2, 1, 4);
    ctx.fillStyle = '#ff6e2a';
    ctx.fillRect(mx, my, 1, 1);
  }

  _getHudSnapshot() {
    const boss = this.enemies.find((e) => e.isBoss && !e.dead) || null;
    return {
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      energy: Math.round(this.player.energy),
      maxEnergy: this.player.maxEnergy,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      level: this.player.level,
      wave: this.floorNum,
      floorNum: this.floorNum,
      runSeed: formatSeed(this.runSeed),
      layoutName: this.arena.layoutName,
      roomTypeLabel: (ROOM_TYPES[this.currentRoom?.type] || ROOM_TYPES.combat).label,
      biomeName: this.arena.biome.name,
      hasInteract: !!this.nearPrompt,
      remaining: this.enemies.length + this.spawnQueue.length + this.arena.portals.length,
      score: this.score,
      combo: this.combo,
      comboRatio: clamp(this.comboTimer / 3.2, 0, 1),
      comboStep: this.player.comboStep,
      comboReset: this.player.comboResetTimer > 0,
      waveCd: this.player.waveCd,
      waveMaxCd: 0.46 * this.player.mods.cdMult,
      dashCharges: this.player.dashCharges,
      maxDashCharges: this.player.maxDashCharges,
      dashRecharge: this.player.dashRecharge,
      dashMaxCd: this.player.dashMaxCd * this.player.mods.cdMult,
      novaCd: this.player.novaCd,
      novaMaxCd: this.player.novaMaxCd * this.player.mods.cdMult,
      spearCd: this.player.spearCd,
      spearMaxCd: this.player.spearMaxCd * this.player.mods.cdMult,
      ultCharge: Math.floor(this.player.ultCharge),
      incandescent: this.player.incandescentTimer > 0,
      relics: this.player.relicOrder,
      relicCounts: this.player.relicCounts,
      boss: boss ? { name: boss.name, hp: Math.max(0, Math.round(boss.hp)), maxHp: boss.maxHp } : null,
    };
  }
}
