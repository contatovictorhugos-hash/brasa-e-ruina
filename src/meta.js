// Permanent Meta-Progression (Altar das Almas) & Merchant Shop Offers for BRASA & RUÍNA V3

const STORAGE_KEY = 'brasa_meta_v3';

export const META_UPGRADES = [
  {
    id: 'vitality',
    name: 'Vitalidade Eterna',
    desc: '+12 PV Máximo por nível.',
    maxLevel: 5,
    baseCost: 80,
    costStep: 65,
    icon: 'heart',
  },
  {
    id: 'might',
    name: 'Aço Temperado',
    desc: '+8% de dano base em todas as armas.',
    maxLevel: 5,
    baseCost: 100,
    costStep: 80,
    icon: 'blade',
  },
  {
    id: 'focus',
    name: 'Fôlego das Cinzas',
    desc: '+15% regeneração de energia.',
    maxLevel: 3,
    baseCost: 90,
    costStep: 75,
    icon: 'siphon',
  },
  {
    id: 'agility',
    name: 'Agilidade Sombria',
    desc: '+6% velocidade e -6% recarga.',
    maxLevel: 3,
    baseCost: 110,
    costStep: 90,
    icon: 'boots',
  },
  {
    id: 'luck',
    name: 'Sorte das Relíquias',
    desc: 'Aumenta chance de relíquias Raras e Lendárias.',
    maxLevel: 3,
    baseCost: 120,
    costStep: 95,
    icon: 'eye',
  },
  {
    id: 'greed',
    name: 'Espólio das Almas',
    desc: '+15% Almas ganhas (Nv 3: +1 Relíquia grátis ao iniciar).',
    maxLevel: 3,
    baseCost: 140,
    costStep: 110,
    icon: 'crown',
  },
];

function defaultMeta() {
  return {
    souls: 0,
    totalRuns: 0,
    bestFloor: 0,
    upgrades: {
      vitality: 0,
      might: 0,
      focus: 0,
      agility: 0,
      luck: 0,
      greed: 0,
    },
  };
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw);
    const base = defaultMeta();
    return {
      souls: Math.max(0, Number(parsed.souls || 0)),
      totalRuns: Math.max(0, Number(parsed.totalRuns || 0)),
      bestFloor: Math.max(0, Number(parsed.bestFloor || 0)),
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
    };
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUpgradeCost(upg, currentLevel) {
  return upg.baseCost + currentLevel * upg.costStep;
}

export function buyMetaUpgrade(meta, upgId) {
  const upg = META_UPGRADES.find((u) => u.id === upgId);
  if (!upg) return false;
  const lvl = meta.upgrades[upgId] || 0;
  if (lvl >= upg.maxLevel) return false;
  const cost = getUpgradeCost(upg, lvl);
  if (meta.souls < cost) return false;
  meta.souls -= cost;
  meta.upgrades[upgId] = lvl + 1;
  saveMeta(meta);
  return true;
}

export function applyMetaToPlayer(player, meta) {
  const u = meta.upgrades || {};
  if (u.vitality > 0) {
    const bonus = u.vitality * 12;
    player.maxHp += bonus;
    player.hp = player.maxHp;
  }
  if (u.might > 0) {
    player.mods.damageMult += u.might * 0.08;
  }
  if (u.focus > 0) {
    player.mods.energyRegenMult += u.focus * 0.15;
  }
  if (u.agility > 0) {
    player.mods.speedMult += u.agility * 0.06;
    player.mods.cdMult = Math.max(0.45, player.mods.cdMult * Math.pow(0.94, u.agility));
  }
  if (u.greed > 0) {
    player.mods.soulMult += u.greed * 0.15;
  }
}

export function getMerchantOffers(floorNum) {
  const scale = 1 + (floorNum - 1) * 0.3;
  return [
    {
      id: 'elixir',
      name: 'Elixir de Cura',
      desc: 'Restaura 50 PV imediatamente.',
      cost: Math.round(90 * scale),
      icon: 'heart',
      purchased: false,
    },
    {
      id: 'relic_tome',
      name: 'Tomo das Relíquias',
      desc: 'Abre um Altar com 3 relíquias à sua escolha.',
      cost: Math.round(160 * scale),
      icon: 'crown',
      purchased: false,
    },
    {
      id: 'whetstone',
      name: 'Forja de Guerra',
      desc: '+15% de dano pelo resto desta descida.',
      cost: Math.round(135 * scale),
      icon: 'blade',
      purchased: false,
    },
    {
      id: 'chalice',
      name: 'Cálice de Cinzas',
      desc: '+25 PV Máximo e cura 25 PV agora.',
      cost: Math.round(125 * scale),
      icon: 'siphon',
      purchased: false,
    },
  ];
}
