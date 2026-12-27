// HD-2D / 2.5D Three.js Renderer for BRASA & RUÍNA
// Real 3D dungeon arena, flickering torch PointLights, soft shadows, subtle UnrealBloom,
// pooled 3D combat VFX, and crisp NearestFilter pixel-art billboards.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WORLD_W, WORLD_H, WALL_THICK, clamp, lerp, randRange } from './palette.js';
import { ROOM_TYPES } from './dungeon.js';

const SCALE = 1 / 16; // 16px = 1.0 Three.js world unit -> 40 x 26 arena
const ARENA_W = WORLD_W * SCALE;
const ARENA_D = WORLD_H * SCALE;
const WALL_U = WALL_THICK * SCALE;
const BILLBOARD_TILT = -0.34; // Tilt sprites slightly back toward the 3/4 camera

function toPixelTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function makeBiomeHex(biomeId) {
  if (biomeId === 'forge') return { torch: 0xff6b2a, rune: 0xff6e2a, fog: 0x160b0c, hemiSky: 0x8f5b66, hemiGnd: 0x331b1b, dir: 0xffd2b3 };
  if (biomeId === 'sanctum') return { torch: 0xb072ff, rune: 0xa66bff, fog: 0x0c081c, hemiSky: 0x7770bd, hemiGnd: 0x241a45, dir: 0xd8e0ff };
  return { torch: 0xff9b42, rune: 0x9b7be0, fog: 0x0e0a18, hemiSky: 0x8d82bd, hemiGnd: 0x322848, dir: 0xffe8cc };
}

function disposeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child.geometry && !child.userData.sharedGeom) {
      child.geometry.dispose();
    }
    if (child.material && !child.userData.sharedMat) {
      if (Array.isArray(child.material)) {
        for (const m of child.material) m.dispose();
      } else {
        if (child.material.map && child.material.userData?.ownsMap) {
          child.material.map.dispose();
        }
        child.material.dispose();
      }
    }
  }
}

export class Renderer3D {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.sprites = sprites;
    this.bloomEnabled = true;
    this.lastArenaRevision = -1;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0914);
    this.scene.fog = new THREE.FogExp2(0x0e0a18, 0.017);

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 130);
    this.camTarget = new THREE.Vector3(ARENA_W / 2, 0.3, ARENA_D / 2);
    this.camPos = new THREE.Vector3(ARENA_W / 2, 13.6, ARENA_D / 2 + 13.4);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    // Post-processing (RenderPass -> UnrealBloomPass -> OutputPass)
    const initW = Math.max(1, canvas.clientWidth || 960);
    const initH = Math.max(1, canvas.clientHeight || 540);
    this.renderer.setSize(initW, initH, false);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.38, 0.34, 0.78);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    // Global Lights (balanced so dungeon stone & pixel sprites read vividly with soft shadows)
    this.hemiLight = new THREE.HemisphereLight(0x8d82bd, 0x322848, 2.25);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffe8cc, 1.65);
    this.dirLight.position.set(ARENA_W * 0.36, 22, ARENA_D * 0.35);
    this.dirLight.target.position.set(ARENA_W / 2, 0, ARENA_D / 2);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 65;
    this.dirLight.shadow.camera.left = -24;
    this.dirLight.shadow.camera.right = 24;
    this.dirLight.shadow.camera.top = 18;
    this.dirLight.shadow.camera.bottom = -18;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Raycasting helpers (zero per-frame allocation)
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.ndcVec = new THREE.Vector2();
    this.hitVec = new THREE.Vector3();
    this.projVec = new THREE.Vector3();

    // Texture cache
    this.textures = this._buildTextureCache();

    // Shared geometries
    this.sharedGeom = {
      billboard: new THREE.PlaneGeometry(1, 1),
      shadowDisc: new THREE.CircleGeometry(0.45, 16),
      ring: new THREE.RingGeometry(0.76, 1.0, 28),
      solidCircle: new THREE.CircleGeometry(1, 20),
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      unitCyl: new THREE.CylinderGeometry(1, 1, 1, 12),
      orb: new THREE.SphereGeometry(1, 10, 8),
      octa: new THREE.OctahedronGeometry(1, 0),
      slashArc: new THREE.RingGeometry(0.58, 1.0, 20, 1, -1.0, 2.0),
      spinArc: new THREE.RingGeometry(0.62, 1.0, 28, 1, 0, Math.PI * 1.85),
    };
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050308,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    // Groups
    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
    this.brazierRefs = [];
    this.doorRefs = [];
    this.spikeRefs = [];
    this.crystalRefs = [];
    this.chestRef = null;
    this.shrineRef = null;
    this.merchantRef = null;
    this.floorPortalRef = null;

    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    // Initialize pools & persistent hero rig
    this._initHeroRig();
    this._initPools();
  }

  _buildTextureCache() {
    const cache = {
      hero: [],
      weapons: {},
      enemies: {},
      brazier: [],
      pickups: {},
      urn: toPixelTexture(this.sprites.urn.canvas),
      wallBanner: toPixelTexture(this.sprites.wallBanner.canvas),
      chestClosed: toPixelTexture(this.sprites.chestClosed.canvas),
      chestOpen: toPixelTexture(this.sprites.chestOpen.canvas),
      merchant: toPixelTexture(this.sprites.merchant.canvas),
      campfire: this.sprites.campfire.map((sp) => toPixelTexture(sp.canvas)),
      crystal: toPixelTexture(this.sprites.crystal.canvas),
    };

    const pack = (sp) => ({
      normal: toPixelTexture(sp.canvas),
      flip: toPixelTexture(sp.flip),
      flash: toPixelTexture(sp.flash),
      flipFlash: toPixelTexture(sp.flipFlash),
      w: sp.w,
      h: sp.h,
    });

    cache.hero = this.sprites.hero.map(pack);
    cache.weapons.blade = toPixelTexture(this.sprites.blade.canvas);
    cache.weapons.hammer = toPixelTexture(this.sprites.hammer.canvas);
    cache.weapons.dagger = toPixelTexture(this.sprites.dagger.canvas);

    for (const [key, frames] of Object.entries(this.sprites.enemies)) {
      cache.enemies[key] = frames.map(pack);
    }

    cache.brazier = this.sprites.brazier.map((sp) => toPixelTexture(sp.canvas));
    for (const [k, sp] of Object.entries(this.sprites.pickups)) {
      cache.pickups[k] = toPixelTexture(sp.canvas);
    }
    return cache;
  }

  _initHeroRig() {
    this.heroRoot = new THREE.Group();

    // Contact shadow
    const sh = new THREE.Mesh(this.sharedGeom.shadowDisc, this.shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    sh.scale.set(0.95, 0.7, 1);
    this.heroRoot.add(sh);

    // Sprite billboard (emissiveMap keeps pixel art colors vivid even inside deep shadows)
    this.heroMat = new THREE.MeshStandardMaterial({
      map: this.textures.hero[0].normal,
      emissiveMap: this.textures.hero[0].normal,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.42,
      alphaTest: 0.5,
      roughness: 0.65,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.heroSprite = new THREE.Mesh(this.sharedGeom.billboard, this.heroMat);
    this.heroSprite.scale.set(1.28, 1.28, 1);
    this.heroSprite.position.y = 0.62;
    this.heroSprite.rotation.x = BILLBOARD_TILT;
    this.heroSprite.castShadow = true;
    this.heroRoot.add(this.heroSprite);

    // Subtle lantern light attached to hero so nearby stone tiles & foes light up dynamically
    this.heroLight = new THREE.PointLight(0xffb56b, 3.8, 10.5, 1.6);
    this.heroLight.position.set(0, 1.4, 0.35);
    this.heroRoot.add(this.heroLight);

    // Weapon planes (up to 2 for dual daggers)
    this.weaponMats = [
      new THREE.MeshBasicMaterial({ map: this.textures.weapons.blade, alphaTest: 0.5, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: this.textures.weapons.dagger, alphaTest: 0.5, side: THREE.DoubleSide }),
    ];
    this.weaponMeshes = this.weaponMats.map((m) => {
      const mesh = new THREE.Mesh(this.sharedGeom.billboard, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.45;
      this.heroRoot.add(mesh);
      return mesh;
    });

    // Incandescent & shield rings
    this.incandRing = new THREE.Mesh(
      this.sharedGeom.ring,
      new THREE.MeshBasicMaterial({ color: 0xff9642, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.incandRing.rotation.x = -Math.PI / 2;
    this.incandRing.position.y = 0.08;
    this.incandRing.visible = false;
    this.heroRoot.add(this.incandRing);

    this.shieldRing = new THREE.Mesh(
      this.sharedGeom.ring,
      new THREE.MeshBasicMaterial({ color: 0xffe285, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.shieldRing.rotation.x = -Math.PI / 2;
    this.shieldRing.position.y = 0.52;
    this.shieldRing.scale.setScalar(0.85);
    this.shieldRing.visible = false;
    this.heroRoot.add(this.shieldRing);

    // Orbital wisp octahedrons (up to 3)
    this.wispMeshes = [];
    const wispMat = new THREE.MeshBasicMaterial({ color: 0x7ffafa });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(this.sharedGeom.octa, wispMat);
      m.scale.setScalar(0.18);
      m.visible = false;
      this.fxGroup.add(m);
      this.wispMeshes.push(m);
    }

    // 3D Ground Aiming Reticle
    this.reticleGroup = new THREE.Group();
    const rRing = new THREE.Mesh(
      this.sharedGeom.ring,
      new THREE.MeshBasicMaterial({ color: 0xffe278, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    rRing.rotation.x = -Math.PI / 2;
    rRing.scale.setScalar(0.45);
    const rDot = new THREE.Mesh(
      this.sharedGeom.solidCircle,
      new THREE.MeshBasicMaterial({ color: 0xff6e2a, side: THREE.DoubleSide, depthWrite: false })
    );
    rDot.rotation.x = -Math.PI / 2;
    rDot.scale.setScalar(0.08);
    this.reticleGroup.add(rRing, rDot);
    this.reticleGroup.position.y = 0.04;
    this.reticleGroup.visible = false;
    this.fxGroup.add(this.reticleGroup);

    this.entityGroup.add(this.heroRoot);
  }

  _initPools() {
    // Enemies pool (48)
    this.enemyPool = [];
    for (let i = 0; i < 48; i++) {
      const root = new THREE.Group();
      const sh = new THREE.Mesh(this.sharedGeom.shadowDisc, this.shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.02;
      const mat = new THREE.MeshStandardMaterial({
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.42,
        alphaTest: 0.5,
        roughness: 0.65,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      const sprite = new THREE.Mesh(this.sharedGeom.billboard, mat);
      sprite.rotation.x = BILLBOARD_TILT;
      sprite.castShadow = true;
      const aura = new THREE.Mesh(
        this.sharedGeom.ring,
        new THREE.MeshBasicMaterial({ color: 0xffd566, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.04;
      aura.visible = false;
      const statusDot = new THREE.Mesh(
        this.sharedGeom.octa,
        new THREE.MeshBasicMaterial({ color: 0xff6e2a })
      );
      statusDot.scale.setScalar(0.11);
      statusDot.visible = false;

      root.add(sh, sprite, aura, statusDot);
      root.visible = false;
      this.entityGroup.add(root);
      this.enemyPool.push({ root, sh, mat, sprite, aura, statusDot });
    }

    // Urns pool (10)
    this.urnPool = [];
    const urnMat = new THREE.MeshStandardMaterial({
      map: this.textures.urn,
      emissiveMap: this.textures.urn,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.34,
      alphaTest: 0.5,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 10; i++) {
      const root = new THREE.Group();
      const sh = new THREE.Mesh(this.sharedGeom.shadowDisc, this.shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.02;
      sh.scale.set(0.75, 0.55, 1);
      const sp = new THREE.Mesh(this.sharedGeom.billboard, urnMat);
      sp.scale.set(0.95, 1.05, 1);
      sp.position.y = 0.48;
      sp.rotation.x = BILLBOARD_TILT;
      sp.castShadow = true;
      root.add(sh, sp);
      root.visible = false;
      this.entityGroup.add(root);
      this.urnPool.push(root);
    }

    // Pickups pool (48)
    this.pickupPool = [];
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.pickups.xp,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.billboard, mat);
      mesh.rotation.x = BILLBOARD_TILT;
      mesh.scale.setScalar(0.62);
      mesh.visible = false;
      this.entityGroup.add(mesh);
      this.pickupPool.push({ mesh, mat });
    }

    // Afterimages & clones pool (24)
    this.ghostPool = [];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.hero[0].flash,
        color: 0xa66bff,
        transparent: true,
        opacity: 0.5,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.billboard, mat);
      mesh.rotation.x = BILLBOARD_TILT;
      mesh.scale.setScalar(1.26);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.ghostPool.push({ mesh, mat });
    }

    // Player projectiles pool (40)
    this.pProjPool = [];
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x4ce6e6,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.slashArc, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.pProjPool.push({ mesh, mat });
    }

    // Enemy projectiles pool (64)
    this.eProjPool = [];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff6e2a });
      const mesh = new THREE.Mesh(this.sharedGeom.orb, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.eProjPool.push({ mesh, mat });
    }

    // Slash arcs pool (18)
    this.slashPool = [];
    for (let i = 0; i < 18; i++) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff6e2a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.slashArc, outerMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.slashPool.push({ mesh, mat: outerMat });
    }

    // Rings & portals & telegraphs pool (48)
    this.ringPool = [];
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff8e3c,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.ring, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.ringPool.push({ mesh, mat });
    }

    // Floor decals pool (40)
    this.decalPool = [];
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0e0914,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.solidCircle, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.015;
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.decalPool.push({ mesh, mat });
    }

    // Fire Pillars pool (16)
    this.pillarFxPool = [];
    for (let i = 0; i < 16; i++) {
      const group = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff6e2a,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff7d6,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(this.sharedGeom.unitCyl, outerMat);
      outer.position.y = 7;
      const core = new THREE.Mesh(this.sharedGeom.unitCyl, coreMat);
      core.position.y = 7;
      group.add(outer, core);
      group.visible = false;
      this.fxGroup.add(group);
      this.pillarFxPool.push({ group, outer, core, outerMat, coreMat });
    }

    // Beams & laser telegraphs pool (16)
    this.beamPool = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff4fd8,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeom.unitBox, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.beamPool.push({ mesh, mat });
    }

    // Lightning bolts pool (12)
    this.boltPool = [];
    for (let i = 0; i < 12; i++) {
      const geom = new THREE.BufferGeometry();
      const pos = new Float32Array(7 * 3);
      geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe278, transparent: true, opacity: 1 });
      const line = new THREE.Line(geom, mat);
      line.visible = false;
      this.fxGroup.add(line);
      this.boltPool.push({ line, geom, pos, mat });
    }

    // 3D particles pool (200)
    this.particlePool = [];
    for (let i = 0; i < 200; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff9642, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sharedGeom.unitBox, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.particlePool.push({ mesh, mat });
    }
  }

  setBloomEnabled(enabled) {
    this.bloomEnabled = enabled;
  }

  resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  screenToWorld(ndcX, ndcY) {
    this.ndcVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndcVec, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.hitVec)) {
      return {
        x: clamp(this.hitVec.x / SCALE, 0, WORLD_W),
        y: clamp(this.hitVec.z / SCALE, 0, WORLD_H),
      };
    }
    return { x: WORLD_W / 2, y: WORLD_H / 2 };
  }

  worldToOverlay(wx, wy, elev = 0, viewW = 480, viewH = 270) {
    this.projVec.set(wx * SCALE, elev, wy * SCALE);
    this.projVec.project(this.camera);
    if (this.projVec.z > 1) return null;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * viewW,
      y: (-this.projVec.y * 0.5 + 0.5) * viewH,
    };
  }

  rebuildArena(arena) {
    disposeGroup(this.arenaGroup);
    this.brazierRefs = [];
    this.doorRefs = [];
    this.spikeRefs = [];
    this.crystalRefs = [];
    this.chestRef = null;
    this.shrineRef = null;
    this.merchantRef = null;
    this.floorPortalRef = null;

    const biome = arena.biome;
    const theme = makeBiomeHex(biome.id);
    const tiles = this.sprites.biomes[biome.id];

    this.scene.background.setHex(theme.fog);
    this.scene.fog.color.setHex(theme.fog);
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGnd);
    this.dirLight.color.setHex(theme.dir);

    // 1. Floor textured with cached staticLayer (NearestFilter preserves every cracked tile & medallion!)
    const floorTex = toPixelTexture(arena.staticLayer);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.92,
      metalness: 0.05,
    });
    floorMat.userData = { ownsMap: true };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_W, ARENA_D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(ARENA_W / 2, 0, ARENA_D / 2);
    floor.receiveShadow = true;
    this.arenaGroup.add(floor);

    // 2. Extruded perimeter walls
    const wallTopMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(biome.wallTop), roughness: 0.95 });
    const addWall = (w, h, d, cx, cz, repX, repY) => {
      const tex = toPixelTexture(tiles.wall, repX, repY);
      const sideMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.08 });
      sideMat.userData = { ownsMap: true };
      const geom = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geom, [sideMat, sideMat, wallTopMat, wallTopMat, sideMat, sideMat]);
      mesh.position.set(cx, h / 2, cz);
      mesh.castShadow = h > 1;
      mesh.receiveShadow = true;
      this.arenaGroup.add(mesh);
    };
    // North (tall), West, East, South (low rim so camera never clips)
    addWall(ARENA_W, 3.2, WALL_U, ARENA_W / 2, WALL_U / 2, ARENA_W, 3);
    addWall(WALL_U, 2.6, ARENA_D - WALL_U, WALL_U / 2, ARENA_D / 2 + WALL_U / 2, 2, ARENA_D - 2);
    addWall(WALL_U, 2.6, ARENA_D - WALL_U, ARENA_W - WALL_U / 2, ARENA_D / 2 + WALL_U / 2, 2, ARENA_D - 2);
    addWall(ARENA_W - WALL_U * 2, 0.45, WALL_U * 0.65, ARENA_W / 2, ARENA_D - WALL_U * 0.35, ARENA_W - 4, 1);

    // 3. 3D Hanging banners along North wall
    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallBanner,
      emissiveMap: this.textures.wallBanner,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.28,
      alphaTest: 0.5,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    for (const bx of [110, 220, WORLD_W - 220, WORLD_W - 110]) {
      const bm = new THREE.Mesh(this.sharedGeom.billboard, bannerMat);
      bm.scale.set(1.25, 1.65, 1);
      bm.position.set(bx * SCALE, 1.85, WALL_U + 0.06);
      this.arenaGroup.add(bm);
    }

    // 4. Multi-tier 3D carved stone pillars
    const pillarTex = toPixelTexture(tiles.pillar);
    const pillarFaceMat = new THREE.MeshStandardMaterial({ map: pillarTex, roughness: 0.82, metalness: 0.1 });
    pillarFaceMat.userData = { ownsMap: true };
    const pillarCapMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(biome.pillarTop), roughness: 0.85 });
    const runeBandMat = new THREE.MeshBasicMaterial({ color: theme.rune });

    for (const p of arena.pillars) {
      const pw = p.w * SCALE;
      const pd = p.h * SCALE;
      const cx = (p.x + p.w / 2) * SCALE;
      const cz = (p.y + p.h / 2) * SCALE;

      const base = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.24, 0.28, pd + 0.24), pillarCapMat);
      base.position.set(cx, 0.14, cz);
      base.castShadow = true;
      base.receiveShadow = true;
      this.arenaGroup.add(base);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(pw, 2.3, pd), pillarFaceMat);
      shaft.position.set(cx, 0.28 + 1.15, cz);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      this.arenaGroup.add(shaft);

      const band = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.06, 0.1, pd + 0.06), runeBandMat);
      band.position.set(cx, 1.5, cz);
      this.arenaGroup.add(band);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.28, 0.28, pd + 0.28), pillarCapMat);
      cap.position.set(cx, 2.72, cz);
      cap.castShadow = true;
      cap.receiveShadow = true;
      this.arenaGroup.add(cap);
    }

    // 5. 3D Braziers + real flickering PointLights
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2f283d, roughness: 0.55, metalness: 0.65 });
    for (const b of arena.braziers) {
      const bx = b.x * SCALE;
      const bz = b.y * SCALE;

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.52, 8), ironMat);
      bowl.position.set(bx, 0.26, bz);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      this.arenaGroup.add(bowl);

      const flameMat = new THREE.MeshBasicMaterial({
        map: this.textures.brazier[0],
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const flame = new THREE.Mesh(this.sharedGeom.billboard, flameMat);
      flame.scale.set(1.05, 1.15, 1);
      flame.position.set(bx, 0.62, bz);
      flame.rotation.x = BILLBOARD_TILT;
      this.arenaGroup.add(flame);

      const light = new THREE.PointLight(theme.torch, 10.5, 18, 1.45);
      light.position.set(bx, 1.75, bz);
      this.arenaGroup.add(light);

      this.brazierRefs.push({ light, flameMat, phase: b.phase, baseInt: 10.5 });
    }

    // 6. 3D Lava / Void Pools
    const lavaCol = biome.id === 'sanctum' ? 0x6f2cff : 0xff4c1a;
    const lavaRimCol = biome.id === 'sanctum' ? 0xc48aff : 0xffb347;
    const lavaMat = new THREE.MeshBasicMaterial({ color: lavaCol });
    const lavaRimMat = new THREE.MeshBasicMaterial({ color: lavaRimCol, transparent: true, opacity: 0.72 });
    for (const lv of arena.lavaPools) {
      const lw = lv.w * SCALE;
      const ld = lv.h * SCALE;
      const cx = (lv.x + lv.w / 2) * SCALE;
      const cz = (lv.y + lv.h / 2) * SCALE;
      const rim = new THREE.Mesh(new THREE.PlaneGeometry(lw + 0.2, ld + 0.2), lavaRimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(cx, 0.025, cz);
      this.arenaGroup.add(rim);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(lw, ld), lavaMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(cx, 0.04, cz);
      this.arenaGroup.add(pool);
    }

    // 7. 3D Spike Traps (metal grates + rising 3D spike cones)
    const grateMat = new THREE.MeshStandardMaterial({ color: 0x3b3548, roughness: 0.6, metalness: 0.65 });
    const spikeGeom = new THREE.ConeGeometry(0.14, 0.65, 5);
    for (const st of arena.spikeTraps) {
      const grp = new THREE.Group();
      grp.position.set(st.x * SCALE, 0, st.y * SCALE);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(st.r * SCALE, st.r * SCALE, 0.06, 8), grateMat);
      plate.position.y = 0.03;
      plate.receiveShadow = true;
      grp.add(plate);

      const warnMat = new THREE.MeshBasicMaterial({ color: 0xffb852, transparent: true, opacity: 0, depthWrite: false });
      const warnRing = new THREE.Mesh(this.sharedGeom.ring, warnMat);
      warnRing.rotation.x = -Math.PI / 2;
      warnRing.position.y = 0.07;
      warnRing.scale.setScalar(st.r * SCALE * 1.05);
      grp.add(warnRing);

      const coneMat = new THREE.MeshStandardMaterial({ color: 0xd9dbe8, roughness: 0.35, metalness: 0.8 });
      const cones = [];
      for (const [ox, oz] of [[0, 0], [-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]]) {
        const cone = new THREE.Mesh(spikeGeom, coneMat);
        cone.position.set(ox, -0.22, oz);
        grp.add(cone);
        cones.push(cone);
      }
      this.arenaGroup.add(grp);
      this.spikeRefs.push({ trap: st, cones, warnMat });
    }

    // 8. 3D Volatile Explosive Crystals
    for (const cr of arena.crystals) {
      const grp = new THREE.Group();
      grp.position.set(cr.x * SCALE, 0, cr.y * SCALE);
      const cMat = new THREE.MeshBasicMaterial({ map: this.textures.crystal, alphaTest: 0.5, side: THREE.DoubleSide });
      const sp = new THREE.Mesh(this.sharedGeom.billboard, cMat);
      sp.scale.set(0.95, 1.2, 1);
      sp.position.y = 0.58;
      sp.rotation.x = BILLBOARD_TILT;
      grp.add(sp);
      const glow = new THREE.Mesh(
        this.sharedGeom.ring,
        new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.05;
      glow.scale.setScalar(0.65);
      grp.add(glow);
      this.arenaGroup.add(grp);
      this.crystalRefs.push({ crystal: cr, grp, sp, glow });
    }

    // 9. 3D Stone Archway Doors (W / N / E)
    const archMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(biome.pillarTop), roughness: 0.8 });
    const barMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
    for (const d of arena.doors) {
      const grp = new THREE.Group();
      grp.position.set(d.x * SCALE, 0, d.y * SCALE);
      if (d.dir === 'W') grp.rotation.y = Math.PI / 2;
      else if (d.dir === 'E') grp.rotation.y = -Math.PI / 2;
      const zOff = 0.14;

      const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.3, 0.55), archMat);
      leftP.position.set(-1.15, 1.15, zOff);
      leftP.castShadow = true;
      const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.3, 0.55), archMat);
      rightP.position.set(1.15, 1.15, zOff);
      rightP.castShadow = true;
      const topL = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.45, 0.68), archMat);
      topL.position.set(0, 2.4, zOff);
      topL.castShadow = true;
      grp.add(leftP, rightP, topL);

      const lockGrp = new THREE.Group();
      for (const bx of [-0.65, -0.22, 0.22, 0.65]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.1, 0.12), barMat);
        bar.position.set(bx, 1.05, zOff);
        lockGrp.add(bar);
      }
      grp.add(lockGrp);

      const rt = ROOM_TYPES[d.targetType] || ROOM_TYPES.combat;
      const portalMat = new THREE.MeshBasicMaterial({
        color: rt.hex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const portalPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.1), portalMat);
      portalPlane.position.set(0, 1.08, zOff);
      grp.add(portalPlane);

      const dLight = new THREE.PointLight(rt.hex, 0, 8.5, 1.6);
      dLight.position.set(0, 1.4, zOff + 1.1);
      grp.add(dLight);

      this.arenaGroup.add(grp);
      this.doorRefs.push({ door: d, lockGrp, portalPlane, portalMat, dLight });
    }

    // 10. Interactive Room Props (Chest, Campfire, Merchant, Floor Portal)
    if (arena.chest) {
      const grp = new THREE.Group();
      grp.position.set(arena.chest.x * SCALE, 0, arena.chest.y * SCALE);
      const cMat = new THREE.MeshStandardMaterial({
        map: arena.chest.opened ? this.textures.chestOpen : this.textures.chestClosed,
        emissiveMap: arena.chest.opened ? this.textures.chestOpen : this.textures.chestClosed,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.5,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const sp = new THREE.Mesh(this.sharedGeom.billboard, cMat);
      sp.scale.set(1.4, 1.2, 1);
      sp.position.y = 0.6;
      sp.rotation.x = BILLBOARD_TILT;
      grp.add(sp);
      const cLight = new THREE.PointLight(0xffd978, arena.chest.opened ? 1.5 : 5.5, 10, 1.5);
      cLight.position.set(0, 1.3, 0.5);
      grp.add(cLight);
      this.arenaGroup.add(grp);
      this.chestRef = { chest: arena.chest, mat: cMat, light: cLight };
    }

    if (arena.shrine) {
      const grp = new THREE.Group();
      grp.position.set(arena.shrine.x * SCALE, 0, arena.shrine.y * SCALE);
      const fMat = new THREE.MeshBasicMaterial({
        map: this.textures.campfire[0],
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const sp = new THREE.Mesh(this.sharedGeom.billboard, fMat);
      sp.scale.set(1.45, 1.35, 1);
      sp.position.y = 0.65;
      sp.rotation.x = BILLBOARD_TILT;
      grp.add(sp);
      const sLight = new THREE.PointLight(0x52f08e, arena.shrine.used ? 2.2 : 6.2, 11, 1.5);
      sLight.position.set(0, 1.4, 0.5);
      grp.add(sLight);
      this.arenaGroup.add(grp);
      this.shrineRef = { shrine: arena.shrine, mat: fMat, light: sLight };
    }

    if (arena.merchant) {
      const grp = new THREE.Group();
      grp.position.set(arena.merchant.x * SCALE, 0, arena.merchant.y * SCALE);
      const mMat = new THREE.MeshStandardMaterial({
        map: this.textures.merchant,
        emissiveMap: this.textures.merchant,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.48,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const sp = new THREE.Mesh(this.sharedGeom.billboard, mMat);
      sp.scale.set(1.42, 1.6, 1);
      sp.position.y = 0.78;
      sp.rotation.x = BILLBOARD_TILT;
      grp.add(sp);
      const mLight = new THREE.PointLight(0x4ce6e6, 5.2, 9.5, 1.5);
      mLight.position.set(0.5, 1.3, 0.6);
      grp.add(mLight);
      this.arenaGroup.add(grp);
      this.merchantRef = { merchant: arena.merchant, sp };
    }

    if (arena.floorPortal) {
      const grp = new THREE.Group();
      grp.position.set(arena.floorPortal.x * SCALE, 0.08, arena.floorPortal.y * SCALE);
      const outer = new THREE.Mesh(
        this.sharedGeom.ring,
        new THREE.MeshBasicMaterial({ color: 0xffd978, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      outer.rotation.x = -Math.PI / 2;
      outer.scale.setScalar(1.55);
      const inner = new THREE.Mesh(
        this.sharedGeom.solidCircle,
        new THREE.MeshBasicMaterial({ color: 0xb07aff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.scale.setScalar(1.15);
      const pLight = new THREE.PointLight(0xffd978, 8.5, 14, 1.4);
      pLight.position.set(0, 1.4, 0);
      grp.add(outer, inner, pLight);
      grp.visible = !!arena.floorPortal.active;
      this.arenaGroup.add(grp);
      this.floorPortalRef = { portal: arena.floorPortal, grp, outer };
    }

    this.lastArenaRevision = arena.revision;
  }

  render(engine) {
    if (this.lastArenaRevision !== engine.arena.revision) {
      this.rebuildArena(engine.arena);
    }

    const t = engine.time;
    const p = engine.player;

    // 1. Update dynamic flickering torch lights & brazier flame frames
    for (const br of this.brazierRefs) {
      const flick = Math.sin(t * 9 + br.phase) * 1.1 + Math.sin(t * 17 + br.phase) * 0.55;
      br.light.intensity = br.baseInt + flick;
      const fi = Math.floor(t * 9 + br.phase * 2) % this.textures.brazier.length;
      br.flameMat.map = this.textures.brazier[fi];
    }

    // 1b. Update V3 Doors, Spike Traps, Crystals, Chest, Shrine, Merchant, Boss Portal
    for (const dr of this.doorRefs) {
      const open = !!dr.door.open;
      dr.lockGrp.visible = !open;
      dr.portalPlane.visible = open;
      dr.dLight.intensity = open ? (5.5 + Math.sin(t * 6) * 1.1) : 0;
      if (open) dr.portalMat.opacity = 0.65 + Math.sin(t * 5) * 0.16;
    }
    for (const sr of this.spikeRefs) {
      const st = sr.trap;
      const targetY = st.active ? 0.34 : (st.warn ? -0.06 : -0.24);
      for (const cone of sr.cones) {
        cone.position.y = lerp(cone.position.y, targetY, 0.35);
      }
      sr.warnMat.opacity = st.warn ? (0.45 + Math.sin(t * 28) * 0.3) : (st.active ? 0.85 : 0);
      sr.warnMat.color.setHex(st.active ? 0xff4d5e : 0xffb852);
    }
    for (const cr of this.crystalRefs) {
      cr.grp.visible = !cr.crystal.exploded;
      if (!cr.crystal.exploded) {
        cr.sp.position.y = 0.58 + Math.sin(t * 4 + cr.crystal.x) * 0.08;
        cr.glow.scale.setScalar(0.62 + Math.sin(t * 6) * 0.08);
      }
    }
    if (this.chestRef) {
      const tex = this.chestRef.chest.opened ? this.textures.chestOpen : this.textures.chestClosed;
      this.chestRef.mat.map = tex;
      this.chestRef.mat.emissiveMap = tex;
      this.chestRef.light.intensity = this.chestRef.chest.opened ? 1.5 : 5.5 + Math.sin(t * 4) * 0.8;
    }
    if (this.shrineRef) {
      const fi = Math.floor(t * 7) % this.textures.campfire.length;
      this.shrineRef.mat.map = this.textures.campfire[fi];
      this.shrineRef.light.intensity = this.shrineRef.shrine.used ? 2.2 : 6.0 + Math.sin(t * 8) * 0.8;
    }
    if (this.merchantRef) {
      this.merchantRef.sp.position.y = 0.78 + Math.sin(t * 3) * 0.05;
    }
    if (this.floorPortalRef) {
      this.floorPortalRef.grp.visible = !!this.floorPortalRef.portal.active;
      if (this.floorPortalRef.grp.visible) {
        this.floorPortalRef.outer.rotation.z = t * 2.5;
      }
    }

    // 2. Smooth 3/4 HD-2D camera + zoom + 3-axis trauma shake
    const isTitle = engine.state === 'title';
    const baseTargetX = isTitle ? ARENA_W / 2 : engine.camX * SCALE + 15;
    const baseTargetZ = isTitle ? ARENA_D / 2 + 1.0 : engine.camY * SCALE + 8.4375;

    const targetX = isTitle ? ARENA_W / 2 + (engine.reducedMotion ? 0 : Math.sin(t * 0.25) * 0.8) : p.x * SCALE;
    const targetZ = isTitle ? ARENA_D / 2 - 0.6 : p.y * SCALE;
    const lookBiasX = (!isTitle && engine.input.hasMouse) ? (engine.input.mouseWorldX - p.x) * SCALE * 0.14 : 0;
    const lookBiasZ = (!isTitle && engine.input.hasMouse) ? (engine.input.mouseWorldY - p.y) * SCALE * 0.14 : 0;

    this.camTarget.x = lerp(this.camTarget.x, clamp(targetX + lookBiasX, 11, ARENA_W - 11), isTitle ? 0.04 : 0.12);
    this.camTarget.z = lerp(this.camTarget.z, clamp(targetZ + lookBiasZ, 6, ARENA_D - 4.5), isTitle ? 0.04 : 0.12);
    this.camTarget.y = 0.25;

    const zoomPull = p.incandescentTimer > 0 ? -1.4 : (isTitle ? 1.2 : 0);
    const shk = engine.shake > 0 ? engine.shake * 0.045 : 0;
    const sx = shk > 0 ? randRange(-shk, shk) : 0;
    const sy = shk > 0 ? randRange(-shk, shk) : 0;
    const sz = shk > 0 ? randRange(-shk, shk) : 0;

    this.camera.position.set(
      this.camTarget.x + sx,
      13.6 + zoomPull + sy,
      this.camTarget.z + 12.6 + zoomPull * 0.8 + sz
    );
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, this.camTarget.z);

    // 3. Sync Hero Rig
    this._syncHero(p, t, engine);

    // 4. Sync Enemies, Urns, Pickups
    this._syncEnemies(engine.enemies, t);
    this._syncUrns(engine.arena.urns);
    this._syncPickups(engine.pickups);

    // 5. Sync VFX pools
    this._syncGhosts(engine.effects);
    this._syncProjectiles(engine.playerProjectiles, engine.enemyProjectiles);
    this._syncSlashes(engine.effects.slashes);
    this._syncDecals(engine.effects.decals);
    this._syncRingsAndTelegraphs(engine);
    this._syncPillars(engine.effects.pillars);
    this._syncBeams(engine);
    this._syncBolts(engine.effects.bolts);
    this._syncParticles(engine.effects.particles);

    // 6. Ground aiming reticle
    if (engine.state === 'playing' && engine.input.hasMouse) {
      this.reticleGroup.visible = true;
      this.reticleGroup.position.set(engine.input.mouseWorldX * SCALE, 0.04, engine.input.mouseWorldY * SCALE);
      this.reticleGroup.rotation.y = t * 1.8;
    } else {
      this.reticleGroup.visible = false;
    }

    // Unused references guarded
    void baseTargetX;
    void baseTargetZ;

    // 7. Render with optional UnrealBloomPass
    if (this.bloomEnabled) {
      this.bloomPass.strength = engine.reducedMotion ? 0.14 : 0.36;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _syncHero(p, t, engine) {
    this.heroRoot.position.set(p.x * SCALE, 0, p.y * SCALE);
    const fi = p.moving ? Math.floor(p.animTime * 9) % 4 : 0;
    const texPack = this.textures.hero[fi];
    const useFlash = p.hurtFlash > 0;
    const heroTex = p.facingLeft
      ? (useFlash ? texPack.flipFlash : texPack.flip)
      : (useFlash ? texPack.flash : texPack.normal);
    this.heroMat.map = heroTex;
    this.heroMat.emissiveMap = heroTex;
    this.heroMat.emissive.setHex(useFlash ? 0xffffff : (p.incandescentTimer > 0 ? 0xff9a52 : 0xffffff));
    this.heroMat.emissiveIntensity = useFlash ? 1.5 : (p.incandescentTimer > 0 ? 0.78 : 0.45);
    this.heroLight.color.setHex(p.incandescentTimer > 0 ? 0xff7b2a : 0xffb56b);
    this.heroLight.intensity = p.incandescentTimer > 0 ? 6.5 : 3.8;
    this.heroMat.opacity = p.dashTimer > 0 ? 0.65 : 1;
    this.heroMat.transparent = p.dashTimer > 0;

    // Subtle walk bob
    const bob = p.moving ? Math.abs(Math.sin(p.animTime * 10)) * 0.08 : Math.sin(t * 2.5) * 0.025;
    this.heroSprite.position.y = 0.6 + bob;

    // Equipped 3D orbiting weapon(s)
    const swingOffset = p.swingAnim > 0
      ? (p.swingDir * (p.swingAnim / 0.16 - 0.5) * 1.8)
      : 0.45;
    if (p.weaponId === 'daggers') {
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? -1 : 1;
        const da = p.aimAngle + s * (0.55 + (p.swingAnim > 0 ? 0.55 : 0));
        this.weaponMats[i].map = this.textures.weapons.dagger;
        this.weaponMeshes[i].visible = true;
        this.weaponMeshes[i].scale.set(0.88, 0.44, 1);
        this.weaponMeshes[i].position.set(Math.cos(da) * 0.56, 0.46, Math.sin(da) * 0.56);
        this.weaponMeshes[i].rotation.set(-Math.PI / 2, 0, -da);
      }
    } else {
      const ba = p.aimAngle + swingOffset;
      const isHammer = p.weaponId === 'hammer';
      this.weaponMats[0].map = isHammer ? this.textures.weapons.hammer : this.textures.weapons.blade;
      this.weaponMeshes[0].visible = true;
      this.weaponMeshes[0].scale.set(isHammer ? 1.25 : 1.15, isHammer ? 0.78 : 0.45, 1);
      this.weaponMeshes[0].position.set(Math.cos(ba) * 0.62, 0.48, Math.sin(ba) * 0.62);
      this.weaponMeshes[0].rotation.set(-Math.PI / 2, 0, -ba);
      this.weaponMeshes[1].visible = false;
    }

    // Incandescent & Shield rings
    this.incandRing.visible = p.incandescentTimer > 0;
    if (this.incandRing.visible) {
      this.incandRing.scale.setScalar(1.0 + Math.sin(t * 14) * 0.12);
    }
    this.shieldRing.visible = p.shieldHits > 0;
    if (this.shieldRing.visible) {
      this.shieldRing.rotation.z = t * 2.5;
    }

    // Orbital wisp octahedrons
    const wispCount = Math.min(3, p.mods.orbitalWisp);
    for (let i = 0; i < 3; i++) {
      const m = this.wispMeshes[i];
      if (i < wispCount && engine.state === 'playing') {
        const a = p.wispAngle + (i * Math.PI * 2) / wispCount;
        m.visible = true;
        m.position.set(p.x * SCALE + Math.cos(a) * 1.25, 0.78 + Math.sin(t * 6 + i) * 0.12, p.y * SCALE + Math.sin(a) * 1.25);
        m.rotation.set(t * 3, t * 4, 0);
      } else {
        m.visible = false;
      }
    }
  }

  _syncEnemies(enemies, t) {
    for (let i = 0; i < this.enemyPool.length; i++) {
      const slot = this.enemyPool[i];
      const e = enemies[i];
      if (!e || e.dead || e.state === 'blink_out') {
        slot.root.visible = false;
        continue;
      }
      slot.root.visible = true;
      slot.root.position.set(e.x * SCALE, 0, e.y * SCALE);

      const frames = this.textures.enemies[e.type];
      const fi = Math.floor(e.animTime * (e.isBoss ? 4.5 : 6)) % frames.length;
      const pack = frames[fi];
      const telegraphFlash =
        (e.state === 'telegraph' || e.state === 'slam_charge' || e.state === 'lunge_charge') &&
        Math.floor(t * 20) % 2 === 0;
      const isFlash = e.flashTimer > 0 || telegraphFlash;

      const eTex = e.facingLeft
        ? (isFlash ? pack.flipFlash : pack.flip)
        : (isFlash ? pack.flash : pack.normal);
      slot.mat.map = eTex;
      slot.mat.emissiveMap = eTex;
      slot.mat.emissive.setHex(isFlash ? 0xffffff : (e.elite === 'igneo' ? 0xffb366 : (e.elite === 'sombrio' ? 0xc48aff : 0xffffff)));
      slot.mat.emissiveIntensity = isFlash ? 1.4 : (e.elite ? 0.65 : 0.42);

      const spScale = e.isBoss ? 2.65 : (e.type === 'bramble_golem' ? 1.68 : (e.type === 'mini_ooze' ? 0.85 : 1.28));
      slot.sprite.scale.set(spScale, spScale, 1);
      const bob = (e.type === 'spore_weaver' || e.type === 'prism_sentinel') ? 0.2 + Math.sin(t * 4 + e.id) * 0.1 : 0;
      slot.sprite.position.y = spScale * 0.46 + bob;
      slot.sh.scale.set(spScale * 0.72, spScale * 0.52, 1);

      if (e.elite || e.buffTimer > 0) {
        slot.aura.visible = true;
        slot.aura.scale.setScalar(e.r * SCALE * 1.45);
        slot.aura.material.color.setHex(e.buffTimer > 0 ? 0xffe078 : (e.elite === 'igneo' ? 0xffd566 : 0xc48aff));
      } else {
        slot.aura.visible = false;
      }

      if (e.burnTimer > 0 || e.chillTimer > 0) {
        slot.statusDot.visible = true;
        slot.statusDot.position.set(0.32, spScale * 0.92 + bob, 0);
        slot.statusDot.material.color.setHex(e.burnTimer > 0 ? 0xff6e2a : 0x7ffafa);
      } else {
        slot.statusDot.visible = false;
      }
    }
  }

  _syncUrns(urns) {
    for (let i = 0; i < this.urnPool.length; i++) {
      const root = this.urnPool[i];
      const u = urns[i];
      if (!u || u.broken) {
        root.visible = false;
      } else {
        root.visible = true;
        root.position.set(u.x * SCALE, 0, u.y * SCALE);
      }
    }
  }

  _syncPickups(pickups) {
    for (let i = 0; i < this.pickupPool.length; i++) {
      const slot = this.pickupPool[i];
      const pk = pickups[i];
      if (!pk) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      slot.mat.map = this.textures.pickups[pk.kind] || this.textures.pickups.xp;
      slot.mesh.position.set(pk.x * SCALE, 0.36 + Math.sin(pk.bob) * 0.14, pk.y * SCALE);
    }
  }

  _syncGhosts(effects) {
    let idx = 0;
    for (const a of effects.afterimages) {
      if (idx >= this.ghostPool.length) break;
      const g = this.ghostPool[idx++];
      g.mesh.visible = true;
      g.mesh.position.set(a.x * SCALE, 0.6, a.y * SCALE);
      g.mat.color.setHex(0x9b6bff);
      g.mat.opacity = (1 - a.t / a.dur) * 0.55;
      g.mat.map = a.flip ? this.textures.hero[0].flipFlash : this.textures.hero[0].flash;
    }
    for (const c of effects.clones) {
      if (idx >= this.ghostPool.length) break;
      const g = this.ghostPool[idx++];
      g.mesh.visible = true;
      g.mesh.position.set(c.x * SCALE, 0.6, c.y * SCALE);
      g.mat.color.setHex(c.t / c.delay > 0.7 ? 0xffe078 : 0xa66bff);
      g.mat.opacity = 0.72 + Math.sin(c.t * 32) * 0.2;
      g.mat.map = c.flip ? this.textures.hero[0].flipFlash : this.textures.hero[0].flash;
    }
    while (idx < this.ghostPool.length) {
      this.ghostPool[idx++].mesh.visible = false;
    }
  }

  _syncProjectiles(pProjs, eProjs) {
    for (let i = 0; i < this.pProjPool.length; i++) {
      const slot = this.pProjPool[i];
      const b = pProjs[i];
      if (!b) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      slot.mesh.position.set(b.x * SCALE, 0.52, b.y * SCALE);
      if (b.kind === 'wave') {
        const s = (b.r / 11) * 0.95;
        slot.mesh.geometry = this.sharedGeom.slashArc;
        slot.mesh.scale.set(s, s, 1);
        slot.mesh.rotation.set(-Math.PI / 2, 0, -b.angle);
        slot.mat.color.set(b.color || '#4ce6e6');
        slot.mat.opacity = 0.95;
      } else {
        slot.mesh.geometry = this.sharedGeom.octa;
        slot.mesh.scale.set(0.45, 0.14, 0.14);
        slot.mesh.rotation.set(0, -b.angle, 0);
        slot.mat.color.setHex(0x7ffafa);
        slot.mat.opacity = 1;
      }
    }

    for (let i = 0; i < this.eProjPool.length; i++) {
      const slot = this.eProjPool[i];
      const b = eProjs[i];
      if (!b) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      const r = b.r * SCALE * 1.15;
      slot.mesh.position.set(b.x * SCALE, 0.48, b.y * SCALE);
      slot.mesh.scale.setScalar(r);
      slot.mat.color.set(b.color || '#ff6e2a');
    }
  }

  _syncSlashes(slashes) {
    for (let i = 0; i < this.slashPool.length; i++) {
      const slot = this.slashPool[i];
      const s = slashes[i];
      if (!s) {
        slot.mesh.visible = false;
        continue;
      }
      const f = s.t / s.dur;
      slot.mesh.visible = true;
      slot.mesh.geometry = s.isSpin ? this.sharedGeom.spinArc : this.sharedGeom.slashArc;
      const rad = s.radius * SCALE;
      slot.mesh.scale.set(rad, rad, 1);
      slot.mesh.position.set(s.x * SCALE, 0.46, s.y * SCALE);
      slot.mesh.rotation.set(-Math.PI / 2, 0, -(s.angle + (s.isSpin ? f * Math.PI * 1.5 : 0)));
      slot.mat.color.set(s.edge || '#ff6e2a');
      slot.mat.opacity = (1 - f * f) * 0.95;
    }
  }

  _syncDecals(decals) {
    for (let i = 0; i < this.decalPool.length; i++) {
      const slot = this.decalPool[i];
      const d = decals[i];
      if (!d) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      const rad = d.radius * SCALE;
      slot.mesh.position.set(d.x * SCALE, 0.018, d.y * SCALE);
      slot.mesh.scale.set(rad, rad * 0.9, 1);
      if (d.kind === 'slime') slot.mat.color.setHex(0x20b58d);
      else if (d.kind === 'fire' || d.kind === 'player_fire') slot.mat.color.setHex(d.kind === 'player_fire' ? 0xff9642 : 0xff5a1f);
      else slot.mat.color.setHex(0x0b0710);
      slot.mat.opacity = clamp(d.life / 2, 0, 1) * 0.65;
    }
  }

  _syncRingsAndTelegraphs(engine) {
    let idx = 0;
    const putRing = (wx, wy, radUnits, color, opacity, y = 0.06, rot = 0) => {
      if (idx >= this.ringPool.length) return;
      const slot = this.ringPool[idx++];
      slot.mesh.visible = true;
      slot.mesh.position.set(wx * SCALE, y, wy * SCALE);
      slot.mesh.scale.setScalar(Math.max(0.1, radUnits));
      slot.mesh.rotation.set(-Math.PI / 2, 0, rot);
      slot.mat.color.set(color);
      slot.mat.opacity = clamp(opacity, 0, 1);
    };

    // Shockwave rings
    for (const r of engine.effects.rings) {
      const f = r.t / r.dur;
      const rad = r.maxRadius * SCALE * (0.2 + 0.8 * (1 - Math.pow(1 - f, 2)));
      putRing(r.x, r.y, rad, r.color, (1 - f) * 0.95, 0.12);
    }

    // Summoning portals
    for (const p of engine.arena.portals) {
      const f = p.t / p.delay;
      const isBoss = p.type === 'ashen_archon' || p.type === 'void_weaver';
      const maxR = (isBoss ? 24 : 13) * SCALE;
      const col = p.type === 'void_weaver' ? '#c48aff' : (isBoss ? '#ff6e2a' : (p.elite ? '#ffd566' : '#b37dff'));
      putRing(p.x, p.y, maxR * (0.35 + f * 0.65), col, 0.4 + f * 0.55, 0.05, engine.time * 4);
    }

    // Enemy ground telegraphs
    for (const e of engine.enemies) {
      if (e.dead) continue;
      if (e.type === 'bramble_golem' && e.state === 'slam_charge') {
        const f = 1 - e.timer / 0.65;
        putRing(e.x, e.y, 44 * SCALE, '#ffb852', 0.8, 0.05);
        putRing(e.x, e.y, 44 * SCALE * f, '#fff5d1', 0.9, 0.06);
      } else if (e.type === 'rift_blinker' && e.state === 'blink_out') {
        const f = 1 - e.timer / 0.56;
        putRing(e.targetX, e.targetY, 18 * SCALE * (0.5 + f * 0.5), '#c48aff', 0.85, 0.06);
      } else if (e.type === 'ashen_archon') {
        for (const m of e.meteors) {
          const f = m.t / m.delay;
          putRing(m.x, m.y, 22 * SCALE, '#ff5226', 0.85, 0.05);
          putRing(m.x, m.y, 22 * SCALE * f, '#fff5d1', 0.95, 0.07);
        }
      }
    }

    // Explosive clones
    for (const c of engine.effects.clones) {
      const f = c.t / c.delay;
      putRing(c.x, c.y, c.radius * SCALE * (0.35 + f * 0.65), f > 0.7 ? '#ffe078' : '#a66bff', 0.85, 0.06);
    }

    while (idx < this.ringPool.length) {
      this.ringPool[idx++].mesh.visible = false;
    }
  }

  _syncPillars(pillars) {
    for (let i = 0; i < this.pillarFxPool.length; i++) {
      const slot = this.pillarFxPool[i];
      const p = pillars[i];
      if (!p) {
        slot.group.visible = false;
        continue;
      }
      const f = p.t / p.dur;
      const alpha = f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8;
      const r = p.radius * SCALE * (1.15 - f * 0.65);
      slot.group.visible = true;
      slot.group.position.set(p.x * SCALE, 0, p.y * SCALE);
      slot.outer.scale.set(r, 14, r);
      slot.core.scale.set(r * 0.45, 14, r * 0.45);
      slot.outerMat.color.set(p.color || '#ff6e2a');
      slot.outerMat.opacity = clamp(alpha, 0, 1) * 0.75;
      slot.coreMat.opacity = clamp(alpha, 0, 1) * 0.95;
    }
  }

  _syncBeams(engine) {
    let idx = 0;
    const putBeam = (x1, y1, x2, y2, width, color, opacity, elev = 0.55) => {
      if (idx >= this.beamPool.length) return;
      const slot = this.beamPool[idx++];
      const dx = (x2 - x1) * SCALE;
      const dz = (y2 - y1) * SCALE;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(dz, dx);
      slot.mesh.visible = true;
      slot.mesh.position.set(((x1 + x2) * 0.5) * SCALE, elev, ((y1 + y2) * 0.5) * SCALE);
      slot.mesh.scale.set(len, width * 0.5, width);
      slot.mesh.rotation.set(0, -ang, 0);
      slot.mat.color.set(color);
      slot.mat.opacity = clamp(opacity, 0, 1);
    };

    for (const b of engine.effects.beams) {
      const f = b.t / b.dur;
      putBeam(b.x1, b.y1, b.x2, b.y2, b.width * SCALE * (1.3 - f * 0.7), b.outer, 1 - f, 0.55);
    }

    // Laser sightline telegraphs
    for (const e of engine.enemies) {
      if (e.dead) continue;
      if (e.type === 'prism_sentinel' && e.state === 'charge') {
        const locked = e.timer <= 0.22;
        putBeam(
          e.x, e.y,
          e.x + Math.cos(e.aimAngle) * 230, e.y + Math.sin(e.aimAngle) * 230,
          locked ? 0.14 : 0.06,
          locked ? '#ff4fd8' : '#ff4258',
          locked ? 0.92 : 0.5,
          0.5
        );
      } else if (e.type === 'ember_mite' && e.state === 'telegraph') {
        putBeam(e.x, e.y, e.x + e.dashDirX * 52, e.y + e.dashDirY * 52, 0.14, '#ff9642', 0.65, 0.1);
      } else if (e.type === 'ashen_archon' && e.state === 'lunge_charge') {
        putBeam(e.x, e.y, e.x + e.dashDirX * 82, e.y + e.dashDirY * 82, 0.22, '#ff6e2a', 0.68, 0.1);
      } else if (e.type === 'void_weaver' && e.state === 'grid_charge') {
        const locked = e.timer <= 0.25;
        for (const ln of e.laserLines) {
          putBeam(ln.x1, ln.y1, ln.x2, ln.y2, locked ? 0.15 : 0.07, locked ? '#ff4fd8' : '#c48aff', locked ? 0.9 : 0.55, 0.45);
        }
      }
    }

    while (idx < this.beamPool.length) {
      this.beamPool[idx++].mesh.visible = false;
    }
  }

  _syncBolts(bolts) {
    for (let i = 0; i < this.boltPool.length; i++) {
      const slot = this.boltPool[i];
      const l = bolts[i];
      if (!l) {
        slot.line.visible = false;
        continue;
      }
      slot.line.visible = true;
      const count = Math.min(7, l.pts.length);
      for (let k = 0; k < count; k++) {
        slot.pos[k * 3] = l.pts[k].x * SCALE;
        slot.pos[k * 3 + 1] = 0.65 + (k % 2 === 0 ? 0.1 : -0.1);
        slot.pos[k * 3 + 2] = l.pts[k].y * SCALE;
      }
      slot.geom.setDrawRange(0, count);
      slot.geom.attributes.position.needsUpdate = true;
      slot.mat.color.set(l.color || '#ffe278');
      slot.mat.opacity = 1 - l.t / l.dur;
    }
  }

  _syncParticles(particles) {
    const count = Math.min(particles.length, this.particlePool.length);
    for (let i = 0; i < count; i++) {
      const slot = this.particlePool[i];
      const pt = particles[i];
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      const sz = Math.max(0.06, pt.size * 0.075 * (0.45 + alpha * 0.55));
      slot.mesh.visible = true;
      const py = 0.28 + Math.max(0, (1 - alpha) * 0.95 - (pt.gravity > 0 ? (1 - alpha) * (1 - alpha) * 1.1 : 0));
      slot.mesh.position.set(pt.x * SCALE, py, pt.y * SCALE);
      slot.mesh.scale.setScalar(sz);
      slot.mat.color.set(pt.color);
      slot.mat.opacity = alpha;
    }
    for (let i = count; i < this.particlePool.length; i++) {
      this.particlePool[i].mesh.visible = false;
    }
  }
}
