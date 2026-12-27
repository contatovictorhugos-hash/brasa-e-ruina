// Main entrypoint: Three.js HD-2D renderer, native <dialog> modals, weapon selector, minimap, touch controls

import { VIEW_W, VIEW_H, WEAPONS } from './palette.js';
import { initSprites } from './sprites.js';
import { AudioManager } from './audio.js';
import { Renderer3D } from './renderer3d.js';
import { GameEngine } from './engine.js';
import { RARITY_LABELS } from './relics.js';
import { BESTIARY } from './enemies.js';
import { META_UPGRADES, getUpgradeCost, buyMetaUpgrade, saveMeta } from './meta.js';

const $ = (id) => document.getElementById(id);

const viewport = $('viewport');
const canvas = $('gameCanvas');
const overlayCanvas = $('overlayCanvas');
const minimapCanvas = $('minimapCanvas');
const dungeonMapCanvas = $('dungeonMapCanvas');
const hud = $('hud');
const titleScreen = $('titleScreen');
const relicModal = $('relicModal');
const guideModal = $('guideModal');
const pauseModal = $('pauseModal');
const gameOverModal = $('gameOverModal');
const metaModal = $('metaModal');
const shopModal = $('shopModal');
const roomClearBanner = $('roomClearBanner');
const crtOverlay = $('crtOverlay');
const waveToast = $('waveToast');
const touchControls = $('touchControls');

const sprites = initSprites();
const audio = new AudioManager();

let renderer3d = null;
try {
  renderer3d = new Renderer3D(canvas, sprites);
} catch (err) {
  console.warn('WebGL/Renderer3D unavailable, falling back to 2D:', err);
}

let currentRelicChoices = [];
let toastTimer = null;
let lastRelicSignature = '';
let selectedWeapon = 'sword';
let touchEnabled = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
let bloomEnabled = true;

function openDialog(dlg) {
  if (!dlg.open) dlg.showModal();
}

function closeDialog(dlg) {
  if (dlg.open) dlg.close();
}

// Progressive fallback for <dialog closedby="any"> (Modern Web Guidance)
if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) closeDialog(dialog);
    });
  }
}

// Populate weapon selector icons & skill hotbar icons
$('iconWepSword').src = sprites.weapons.sword.dataUrl;
$('iconWepHammer').src = sprites.weapons.hammer.dataUrl;
$('iconWepDaggers').src = sprites.weapons.daggers.dataUrl;

$('iconCombo').src = sprites.skills.combo.dataUrl;
$('iconWave').src = sprites.skills.wave.dataUrl;
$('iconDash').src = sprites.skills.dash.dataUrl;
$('iconNova').src = sprites.skills.nova.dataUrl;
$('iconSpears').src = sprites.skills.spears.dataUrl;
$('iconUlt').src = sprites.skills.ult.dataUrl;

function applyWeaponUi(weaponId) {
  selectedWeapon = weaponId;
  const w = WEAPONS[weaponId] || WEAPONS.sword;
  for (const btn of document.querySelectorAll('.weapon-card')) {
    const active = btn.dataset.weapon === weaponId;
    btn.classList.toggle('selected', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  $('iconCombo').src = sprites.weapons[w.iconKey].dataUrl;
  $('comboSlotName').textContent = w.comboLabel;
  $('waveSlotName').textContent = w.waveLabel;
  if (engine && engine.state === 'title') {
    engine.selectedWeapon = weaponId;
    engine.player.weapon = w;
    engine.player.weaponId = w.id;
  }
}

for (const btn of document.querySelectorAll('.weapon-card')) {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    applyWeaponUi(btn.dataset.weapon);
  });
}

// Populate Bestiary modal (all 9 threats including both bosses)
const bestiaryList = $('bestiaryList');
for (const b of BESTIARY) {
  const card = document.createElement('div');
  card.className = 'beast-card';
  const img = document.createElement('img');
  img.src = sprites.enemies[b.key][0].dataUrl;
  img.alt = b.name;
  const info = document.createElement('div');
  info.className = 'beast-info';
  const nameEl = document.createElement('strong');
  nameEl.textContent = b.name;
  const descEl = document.createElement('span');
  descEl.textContent = b.desc;
  info.append(nameEl, descEl);
  card.append(img, info);
  bestiaryList.appendChild(card);
}

function syncTouchControls() {
  touchControls.classList.toggle('hidden', !touchEnabled);
  $('btnTouchToggle').setAttribute('aria-pressed', touchEnabled ? 'true' : 'false');
}
syncTouchControls();

function refreshMetaUi() {
  $('titleMetaSouls').textContent = engine.meta.souls.toLocaleString('pt-BR');
  $('metaSoulsCount').textContent = engine.meta.souls.toLocaleString('pt-BR');
  const grid = $('metaGrid');
  grid.innerHTML = '';
  for (const upg of META_UPGRADES) {
    const lvl = engine.meta.upgrades[upg.id] || 0;
    const maxed = lvl >= upg.maxLevel;
    const cost = getUpgradeCost(upg, lvl);
    const canBuy = !maxed && engine.meta.souls >= cost;

    const card = document.createElement('div');
    card.className = 'meta-card';
    const img = document.createElement('img');
    img.src = sprites.relics[upg.icon].dataUrl;
    img.alt = upg.name;

    const body = document.createElement('div');
    body.className = 'meta-card-body';
    body.innerHTML = `
      <strong>${upg.name}</strong>
      <span class="meta-card-lvl">Nv ${lvl}/${upg.maxLevel}</span>
      <span>${upg.desc}</span>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pixel-btn ${canBuy ? 'primary-btn' : 'secondary-btn'}`;
    btn.style.padding = '6px 9px';
    btn.style.fontSize = '9px';
    btn.textContent = maxed ? 'MÁX' : `${cost}`;
    btn.disabled = !canBuy;
    btn.addEventListener('click', () => {
      audio.unlock();
      if (buyMetaUpgrade(engine.meta, upg.id)) {
        audio.playShopBuy();
        refreshMetaUi();
      }
    });

    card.append(img, body, btn);
    grid.appendChild(card);
  }
}

function openShopModal(offers, currentSouls) {
  $('shopSoulsCount').textContent = currentSouls.toLocaleString('pt-BR');
  const grid = $('shopGrid');
  grid.innerHTML = '';
  for (const off of offers) {
    const canBuy = !off.purchased && currentSouls >= off.cost;
    const card = document.createElement('div');
    card.className = 'meta-card';
    const img = document.createElement('img');
    img.src = sprites.relics[off.icon].dataUrl;
    img.alt = off.name;
    const body = document.createElement('div');
    body.className = 'meta-card-body';
    body.innerHTML = `<strong>${off.name}</strong><span>${off.desc}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pixel-btn ${canBuy ? 'primary-btn' : 'secondary-btn'}`;
    btn.style.padding = '6px 9px';
    btn.style.fontSize = '9px';
    btn.textContent = off.purchased ? 'COMPRADO' : `${off.cost}`;
    btn.disabled = !canBuy;
    btn.addEventListener('click', () => {
      engine.buyShopOffer(off);
    });
    card.append(img, body, btn);
    grid.appendChild(card);
  }
  openDialog(shopModal);
}

function showWaveToast(floorNum, label, isBoss, bossLabel = 'Arconte') {
  $('waveToastSub').textContent = isBoss ? `${label} · Chefe` : label;
  $('waveToastMain').textContent = isBoss ? `Andar ${floorNum} — ${bossLabel}` : `Andar ${floorNum}`;
  waveToast.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => waveToast.classList.add('hidden'), 2200);
}

function updateRelicStrip(relics, counts) {
  const sig = relics.map((r) => `${r.id}:${counts[r.id]}`).join(',');
  if (sig === lastRelicSignature) return;
  lastRelicSignature = sig;

  const strip = $('relicStrip');
  strip.innerHTML = '';
  for (const r of relics) {
    const chip = document.createElement('div');
    chip.className = `relic-chip ${r.rarity}`;
    chip.title = `${r.name} — ${r.desc}`;
    const img = document.createElement('img');
    img.src = sprites.relics[r.icon].dataUrl;
    img.alt = r.name;
    chip.appendChild(img);
    if (counts[r.id] > 1) {
      const st = document.createElement('span');
      st.className = 'stack-count';
      st.textContent = String(counts[r.id]);
      chip.appendChild(st);
    }
    strip.appendChild(chip);
  }
}

function updateHud(s) {
  const hpPct = (s.hp / s.maxHp) * 100;
  $('hpFill').style.width = `${hpPct}%`;
  $('hpLag').style.width = `${hpPct}%`;
  $('hpText').textContent = `${s.hp}/${s.maxHp}`;

  $('enFill').style.width = `${(s.energy / s.maxEnergy) * 100}%`;
  $('enText').textContent = String(s.energy);

  $('levelBadge').textContent = `NV ${s.level}`;
  $('xpFill').style.width = `${Math.min(100, (s.xp / s.xpToNext) * 100)}%`;

  $('waveText').textContent = `Andar ${s.floorNum} · ${s.roomTypeLabel} · #${s.runSeed}`;
  $('enemyCount').textContent = s.remaining > 0 ? `Inimigos: ${s.remaining}` : s.layoutName;
  $('scoreText').textContent = s.score.toLocaleString('pt-BR');
  $('tBtnInteract').classList.toggle('hidden', !s.hasInteract);

  const comboBadge = $('comboBadge');
  if (s.combo >= 2) {
    comboBadge.classList.remove('hidden');
    $('comboNum').textContent = `${s.combo}x`;
    $('comboBar').style.width = `${s.comboRatio * 100}%`;
  } else {
    comboBadge.classList.add('hidden');
  }

  // Boss HUD
  const bossHud = $('bossHud');
  if (s.boss) {
    bossHud.classList.remove('hidden');
    $('bossName').textContent = s.boss.name;
    $('bossHpNum').textContent = `${s.boss.hp}/${s.boss.maxHp}`;
    const bp = (s.boss.hp / s.boss.maxHp) * 100;
    $('bossFill').style.width = `${bp}%`;
    $('bossLag').style.width = `${bp}%`;
  } else {
    bossHud.classList.add('hidden');
  }

  // Combo pips
  const nextPip = s.comboReset ? s.comboStep : 0;
  $('pip1').className = nextPip >= 1 ? 'pip lit' : 'pip';
  $('pip2').className = nextPip >= 2 ? 'pip lit' : 'pip';
  $('pip3').className = nextPip === 2 ? 'pip lit-3' : 'pip';

  // Wave slot
  const slotWave = $('slotWave');
  const wPct = s.waveCd > 0 ? Math.min(100, (s.waveCd / s.waveMaxCd) * 100) : 0;
  $('cdWave').style.height = `${wPct}%`;
  slotWave.classList.toggle('no-energy', s.energy < 25);

  // Dash slot
  $('dashCharges').textContent = `${s.dashCharges}/${s.maxDashCharges}`;
  const dPct = s.dashCharges < s.maxDashCharges
    ? Math.max(0, 100 - (s.dashRecharge / s.dashMaxCd) * 100)
    : 0;
  $('cdDash').style.height = s.dashCharges === 0 ? `${dPct}%` : '0%';
  $('slotDash').classList.toggle('on-cd', s.dashCharges === 0);

  // Nova (Q)
  const nPct = s.novaCd > 0 ? (s.novaCd / s.novaMaxCd) * 100 : 0;
  $('cdNova').style.height = `${nPct}%`;
  $('cdNovaText').textContent = s.novaCd > 0 ? s.novaCd.toFixed(1) : '';
  $('slotNova').classList.toggle('on-cd', s.novaCd > 0);

  // Spears (E)
  const spPct = s.spearCd > 0 ? (s.spearCd / s.spearMaxCd) * 100 : 0;
  $('cdSpears').style.height = `${spPct}%`;
  $('cdSpearsText').textContent = s.spearCd > 0 ? s.spearCd.toFixed(1) : '';
  $('slotSpears').classList.toggle('on-cd', s.spearCd > 0);

  // Ultimate (R)
  $('ultFill').style.height = `${s.ultCharge}%`;
  $('ultPct').textContent = s.ultCharge >= 100 ? '100%' : `${s.ultCharge}%`;
  $('slotUlt').classList.toggle('ult-ready', s.ultCharge >= 100);
  $('incandescentBanner').classList.toggle('hidden', !s.incandescent);

  updateRelicStrip(s.relics, s.relicCounts);
}

function openRelicModal(choices, isBossAltar) {
  currentRelicChoices = choices;
  $('relicModalTitle').textContent = isBossAltar ? 'Relíquia do Chefe' : 'Altar das Relíquias';
  $('relicModalSub').textContent = isBossAltar
    ? 'O chefe caiu — escolha uma relíquia rara ou lendária (1, 2 ou 3)'
    : 'Escolha uma relíquia para fortalecer sua descida (teclas 1, 2 ou 3)';

  const container = $('relicChoices');
  container.innerHTML = '';
  choices.forEach((relic, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `relic-card ${relic.rarity}`;
    if (idx === 0) card.autofocus = true;
    card.innerHTML = `
      <span class="relic-hotkey">${idx + 1}</span>
      <div class="relic-icon-wrap"><img src="${sprites.relics[relic.icon].dataUrl}" alt="${relic.name}" /></div>
      <span class="relic-rarity ${relic.rarity}">${RARITY_LABELS[relic.rarity]}</span>
      <strong class="relic-name">${relic.name}</strong>
      <span class="relic-desc">${relic.desc}</span>
    `;
    card.addEventListener('click', () => {
      closeDialog(relicModal);
      engine.chooseRelic(relic);
    });
    container.appendChild(card);
  });

  openDialog(relicModal);
}

function openGameOver(data) {
  hud.classList.add('hidden');
  closeDialog(relicModal);
  closeDialog(pauseModal);
  closeDialog(shopModal);
  $('goWave').textContent = String(data.wave);
  $('goRooms').textContent = String(data.roomsCleared || 0);
  $('goSeed').textContent = `#${data.runSeed || '00000'}`;
  $('goScore').textContent = data.score.toLocaleString('pt-BR');
  $('goKills').textContent = String(data.kills);
  $('goBankedLine').textContent = `+${(data.soulsBanked || 0).toLocaleString('pt-BR')} Almas guardadas no Altar (${(data.totalSouls || 0).toLocaleString('pt-BR')} total)`;
  $('newRecordBadge').classList.toggle('hidden', !data.newRecord);
  $('titleMetaSouls').textContent = (data.totalSouls || 0).toLocaleString('pt-BR');

  const row = $('goRelicRow');
  row.innerHTML = '';
  for (const r of data.relics) {
    const chip = document.createElement('div');
    chip.className = `relic-chip ${r.rarity}`;
    chip.title = r.name;
    const img = document.createElement('img');
    img.src = sprites.relics[r.icon].dataUrl;
    img.alt = r.name;
    chip.appendChild(img);
    row.appendChild(chip);
  }

  $('bestScore').textContent = data.bestScore.toLocaleString('pt-BR');
  $('bestWave').textContent = String(data.bestWave);
  openDialog(gameOverModal);
}

const engine = new GameEngine(
  canvas,
  sprites,
  audio,
  {
    onHudUpdate: updateHud,
    onWaveToast: showWaveToast,
    onOpenRelicModal: openRelicModal,
    onOpenShop: openShopModal,
    onCloseShop() { closeDialog(shopModal); },
    onRoomClear(show, text = 'SALA LIMPA — ESCOLHA UMA PORTA') {
      roomClearBanner.textContent = text;
      roomClearBanner.classList.toggle('hidden', !show);
    },
    onPauseChange(paused) {
      if (paused) openDialog(pauseModal);
      else closeDialog(pauseModal);
    },
    onGameOver: openGameOver,
    onShowTitle() {
      hud.classList.add('hidden');
      roomClearBanner.classList.add('hidden');
      closeDialog(pauseModal);
      closeDialog(gameOverModal);
      closeDialog(relicModal);
      closeDialog(shopModal);
      titleScreen.classList.remove('hidden');
      $('bestScore').textContent = engine.bestScore.toLocaleString('pt-BR');
      $('bestWave').textContent = String(engine.bestWave);
      refreshMetaUi();
    },
  },
  { renderer3d, overlayCanvas: renderer3d ? overlayCanvas : null }
);

engine.setMinimapCanvas(minimapCanvas);
engine.setDungeonMapCanvas(dungeonMapCanvas);
$('bestScore').textContent = engine.bestScore.toLocaleString('pt-BR');
$('bestWave').textContent = String(engine.bestWave);
refreshMetaUi();
void saveMeta;

// Keep 3D WebGL canvas & EffectComposer locked to viewport size
function handleResize() {
  if (!renderer3d) return;
  const r = viewport.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) {
    renderer3d.resize(r.width, r.height);
  }
}
window.addEventListener('resize', handleResize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(handleResize).observe(viewport);
}
handleResize();

// Native <dialog> cancel/close guards
pauseModal.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (engine.state === 'paused') engine.togglePause();
});
relicModal.addEventListener('cancel', (e) => e.preventDefault());
gameOverModal.addEventListener('cancel', (e) => e.preventDefault());

// Start run helper
function beginRun() {
  lastRelicSignature = '';
  titleScreen.classList.add('hidden');
  closeDialog(pauseModal);
  closeDialog(gameOverModal);
  closeDialog(relicModal);
  closeDialog(guideModal);
  hud.classList.remove('hidden');
  engine.startRun(selectedWeapon);
}

// Button listeners
$('btnStart').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); beginRun(); });
$('btnRetry').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); beginRun(); });
$('btnRestartPause').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); beginRun(); });
$('btnResume').addEventListener('click', () => { audio.playUiClick(); engine.togglePause(); });
$('btnToTitle').addEventListener('click', () => { audio.playUiClick(); engine.goToTitle(); });

$('btnGuide').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); openDialog(guideModal); });
$('btnPauseGuide').addEventListener('click', () => { audio.playUiClick(); openDialog(guideModal); });
$('btnCloseGuide').addEventListener('click', () => { audio.playUiClick(); closeDialog(guideModal); });

$('btnMeta').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); refreshMetaUi(); openDialog(metaModal); });
$('btnGoMeta').addEventListener('click', () => { audio.unlock(); audio.playUiClick(); refreshMetaUi(); openDialog(metaModal); });
$('btnCloseMeta').addEventListener('click', () => { audio.playUiClick(); closeDialog(metaModal); });
$('btnCloseShop').addEventListener('click', () => { audio.playUiClick(); closeDialog(shopModal); engine.closeShop(); });
shopModal.addEventListener('close', () => {
  if (engine.state === 'shop') engine.closeShop();
});

$('btnMute').addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  $('btnMute').textContent = muted ? '✕' : '♪';
  $('btnMute').style.opacity = muted ? '0.6' : '1';
});

$('btnBloom').addEventListener('click', () => {
  audio.playUiClick();
  bloomEnabled = !bloomEnabled;
  if (renderer3d) renderer3d.setBloomEnabled(bloomEnabled);
  $('btnBloom').setAttribute('aria-pressed', bloomEnabled ? 'true' : 'false');
  $('btnBloom').style.opacity = bloomEnabled ? '1' : '0.55';
});

$('btnCrt').addEventListener('click', () => {
  audio.playUiClick();
  crtOverlay.classList.toggle('active');
});

$('btnTouchToggle').addEventListener('click', () => {
  audio.playUiClick();
  touchEnabled = !touchEnabled;
  syncTouchControls();
});

$('btnPause').addEventListener('click', () => {
  audio.playUiClick();
  engine.togglePause();
});

// Mouse controls on canvas (NDC for exact 3D ground-plane raycast!)
function updateMousePos(e) {
  const rect = canvas.getBoundingClientRect();
  const nx = (e.clientX - rect.left) / rect.width;
  const ny = (e.clientY - rect.top) / rect.height;
  engine.input.mouseScreenX = nx * VIEW_W;
  engine.input.mouseScreenY = ny * VIEW_H;
  engine.input.mouseNdcX = nx * 2 - 1;
  engine.input.mouseNdcY = -(ny * 2 - 1);
  engine.input.hasMouse = true;
}

canvas.addEventListener('mousemove', updateMousePos);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  updateMousePos(e);
  if (engine.state !== 'playing') return;
  if (e.button === 0) {
    engine.input.lmbDown = true;
    engine.player.queueAttack();
  } else if (e.button === 2) {
    engine.player.tryWave(engine);
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) engine.input.lmbDown = false;
});

// Touch Controls (virtual thumbstick + action buttons)
const stickEl = $('touchStick');
const knobEl = $('touchKnob');
let stickPointerId = null;

function resetStick() {
  stickPointerId = null;
  knobEl.style.transform = 'translate(0px, 0px)';
  engine.input.left = false;
  engine.input.right = false;
  engine.input.up = false;
  engine.input.down = false;
}

function handleStickMove(clientX, clientY) {
  const rect = stickEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.34;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > maxR) {
    dx = (dx / len) * maxR;
    dy = (dy / len) * maxR;
  }
  knobEl.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
  const dead = maxR * 0.25;
  engine.input.left = dx < -dead;
  engine.input.right = dx > dead;
  engine.input.up = dy < -dead;
  engine.input.down = dy > dead;
  if (len > dead) {
    engine.input.hasMouse = false;
    engine.player.aimAngle = Math.atan2(dy, dx);
  }
}

stickEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  stickPointerId = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  handleStickMove(e.clientX, e.clientY);
});
stickEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickPointerId) return;
  e.preventDefault();
  handleStickMove(e.clientX, e.clientY);
});
stickEl.addEventListener('pointerup', (e) => {
  if (e.pointerId === stickPointerId) resetStick();
});
stickEl.addEventListener('pointercancel', resetStick);

const bindTouchBtn = (id, fn) => {
  $(id).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    if (engine.state === 'playing') fn();
  });
};
bindTouchBtn('tBtnAtk', () => engine.player.queueAttack());
bindTouchBtn('tBtnWave', () => engine.player.tryWave(engine));
bindTouchBtn('tBtnDash', () => {
  const mx = (engine.input.right ? 1 : 0) - (engine.input.left ? 1 : 0);
  const my = (engine.input.down ? 1 : 0) - (engine.input.up ? 1 : 0);
  engine.player.tryDash(mx, my, engine);
});
bindTouchBtn('tBtnNova', () => engine.player.tryNova(engine));
bindTouchBtn('tBtnSpears', () => engine.player.trySpears(engine));
bindTouchBtn('tBtnUlt', () => engine.player.tryUltimate(engine));
bindTouchBtn('tBtnInteract', () => engine.tryInteract());

// Keyboard controls
window.addEventListener('keydown', (e) => {
  audio.unlock();
  const code = e.code;

  if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
    e.preventDefault();
  }

  // Relic selection hotkeys 1/2/3
  if (engine.state === 'relic') {
    if (code === 'Digit1' && currentRelicChoices[0]) {
      closeDialog(relicModal);
      engine.chooseRelic(currentRelicChoices[0]);
    } else if (code === 'Digit2' && currentRelicChoices[1]) {
      closeDialog(relicModal);
      engine.chooseRelic(currentRelicChoices[1]);
    } else if (code === 'Digit3' && currentRelicChoices[2]) {
      closeDialog(relicModal);
      engine.chooseRelic(currentRelicChoices[2]);
    }
    return;
  }

  if (guideModal.open) return;

  if (code === 'KeyM') {
    const muted = audio.toggleMute();
    $('btnMute').textContent = muted ? '✕' : '♪';
    return;
  }

  if (e.key === 'Escape' || code === 'Escape' || code === 'KeyP') {
    if (engine.state === 'playing' || engine.state === 'paused') {
      engine.togglePause();
    }
    return;
  }

  if (engine.state === 'title' && code === 'Enter') {
    beginRun();
    return;
  }

  if (engine.state !== 'playing') return;

  if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = true;
  if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = true;
  if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = true;
  if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = true;

  if (!e.repeat) {
    if (code === 'KeyJ') engine.player.queueAttack();
    if (code === 'KeyK') engine.player.tryWave(engine);
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      const mx = (engine.input.right ? 1 : 0) - (engine.input.left ? 1 : 0);
      const my = (engine.input.down ? 1 : 0) - (engine.input.up ? 1 : 0);
      engine.player.tryDash(mx, my, engine);
    }
    if (code === 'KeyQ') engine.player.tryNova(engine);
    if (code === 'KeyE') engine.player.trySpears(engine);
    if (code === 'KeyR') engine.player.tryUltimate(engine);
    if (code === 'KeyF') engine.tryInteract();
  }
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = false;
  if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = false;
  if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = false;
  if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = false;
});

// Lifecycle hygiene: auto-pause on tab hidden & clear stuck keys on blur
document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.state === 'playing') {
    engine.togglePause();
  }
});
window.addEventListener('blur', () => {
  engine.clearInputs();
  resetStick();
});

// Boot live HD-2D dungeon attract screen
engine.startLoop();
