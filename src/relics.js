// 16 Roguelike Relics across Comum, Rara, and Lendária tiers (Brazilian Portuguese)

export const RARITY_LABELS = {
  comum: 'Comum',
  rara: 'Rara',
  lendaria: 'Lendária',
};

export const RELICS = [
  // COMUM
  {
    id: 'chama_viva',
    name: 'Chama Viva',
    rarity: 'comum',
    icon: 'flame',
    desc: 'Golpes de espada aplicam Queimadura (dano de fogo contínuo).',
    maxStacks: 3,
    apply(player) {
      player.mods.burnOnHit += 1;
    },
  },
  {
    id: 'lamina_afiada',
    name: 'Lâmina Afiada',
    rarity: 'comum',
    icon: 'blade',
    desc: '+22% de dano em todos os golpes e habilidades.',
    maxStacks: 5,
    apply(player) {
      player.mods.damageMult += 0.22;
    },
  },
  {
    id: 'passos_mercurio',
    name: 'Passos de Mercúrio',
    rarity: 'comum',
    icon: 'boots',
    desc: '+15% velocidade de movimento e -15% recarga das habilidades.',
    maxStacks: 3,
    apply(player) {
      player.mods.speedMult += 0.15;
      player.mods.cdMult = Math.max(0.45, player.mods.cdMult * 0.85);
    },
  },
  {
    id: 'coracao_cinza',
    name: 'Coração de Cinza',
    rarity: 'comum',
    icon: 'heart',
    desc: '+30 Vida Máxima e recupera 30 de Vida imediatamente.',
    maxStacks: 5,
    apply(player) {
      player.maxHp += 30;
      player.hp = Math.min(player.maxHp, player.hp + 30);
    },
  },
  {
    id: 'sifao_arcano',
    name: 'Sifão Arcano',
    rarity: 'comum',
    icon: 'siphon',
    desc: '+40% regeneração de Energia e +6 Energia por acerto corpo a corpo.',
    maxStacks: 3,
    apply(player) {
      player.mods.energyRegenMult += 0.4;
      player.mods.energyOnHit += 6;
    },
  },
  {
    id: 'olho_critico',
    name: 'Olho Crítico',
    rarity: 'comum',
    icon: 'eye',
    desc: '+18% chance de crítico (críticos causam 1.75x de dano).',
    maxStacks: 4,
    apply(player) {
      player.mods.critChance = Math.min(0.85, player.mods.critChance + 0.18);
    },
  },

  // RARA
  {
    id: 'eco_explosivo',
    name: 'Eco Explosivo',
    rarity: 'rara',
    icon: 'echo',
    desc: 'Passo Fantasma deixa um clone sombrio que explode após 0.45s.',
    maxStacks: 2,
    apply(player) {
      player.mods.dashClone += 1;
    },
  },
  {
    id: 'onda_tripla',
    name: 'Onda Tripla',
    rarity: 'rara',
    icon: 'triple',
    desc: 'Lâmina Lunar (RMB) dispara 3 ondas cortantes em leque.',
    maxStacks: 2,
    apply(player) {
      player.mods.tripleWave += 1;
    },
  },
  {
    id: 'nova_gelida',
    name: 'Nova Gélida',
    rarity: 'rara',
    icon: 'frost',
    desc: 'Nova de Chamas (Q) também congela e desacelera inimigos por 3s.',
    maxStacks: 2,
    apply(player) {
      player.mods.frostNova += 1;
    },
  },
  {
    id: 'lancas_ricochete',
    name: 'Lanças Ricochete',
    rarity: 'rara',
    icon: 'ricochet',
    desc: 'Lanças Espectrais (E) ganham +2 projéteis e ricocheteiam.',
    maxStacks: 2,
    apply(player) {
      player.mods.spearBonus += 2;
      player.mods.spearRicochet += 2;
    },
  },
  {
    id: 'passos_duplos',
    name: 'Passos Duplos',
    rarity: 'rara',
    icon: 'double_dash',
    desc: 'Passo Fantasma ganha +1 carga extra de avanço.',
    maxStacks: 2,
    apply(player) {
      player.maxDashCharges += 1;
      player.dashCharges = player.maxDashCharges;
    },
  },
  {
    id: 'orbe_guardiao',
    name: 'Orbe Guardião',
    rarity: 'rara',
    icon: 'orb',
    desc: 'Invoca um orbe orbital que dispara raios em inimigos próximos.',
    maxStacks: 3,
    apply(player) {
      player.mods.orbitalWisp += 1;
    },
  },

  // LENDÁRIA
  {
    id: 'lamina_vampirica',
    name: 'Lâmina Vampírica',
    rarity: 'lendaria',
    icon: 'vamp',
    desc: 'O 3º golpe do combo e a Suprema curam 4 PV por inimigo atingido.',
    maxStacks: 2,
    apply(player) {
      player.mods.vampiric += 4;
    },
  },
  {
    id: 'furia_relampago',
    name: 'Fúria Relâmpago',
    rarity: 'lendaria',
    icon: 'bolt',
    desc: 'Críticos e o 3º golpe disparam relâmpagos em cadeia em até 3 alvos.',
    maxStacks: 2,
    apply(player) {
      player.mods.chainLightning += 1;
    },
  },
  {
    id: 'lamina_sombria',
    name: 'Lâmina Sombria',
    rarity: 'lendaria',
    icon: 'shadow',
    desc: 'Todo golpe do combo invoca um corte espectral atrasado (+60% dano).',
    maxStacks: 2,
    apply(player) {
      player.mods.shadowEcho += 1;
    },
  },
  {
    id: 'coroa_cinzas',
    name: 'Coroa das Cinzas',
    rarity: 'lendaria',
    icon: 'crown',
    desc: 'Carga da Suprema (R) 45% mais rápida e escudo durante Incandescente.',
    maxStacks: 2,
    apply(player) {
      player.mods.ultChargeMult += 0.45;
      player.mods.incandescentShield += 1;
    },
  },
  // V3 RELICS
  {
    id: 'bolsa_andarilho',
    name: 'Bolsa do Andarilho',
    rarity: 'comum',
    icon: 'pouch',
    desc: '+25% Almas ganhas e recupera 12 PV ao limpar cada sala.',
    maxStacks: 3,
    apply(player) {
      player.mods.soulMult += 0.25;
      player.mods.healOnClear += 12;
    },
  },
  {
    id: 'passo_flamejante',
    name: 'Passo Flamejante',
    rarity: 'rara',
    icon: 'fire_step',
    desc: 'Passo Fantasma deixa chamas no chão que queimam inimigos.',
    maxStacks: 2,
    apply(player) {
      player.mods.dashFire += 1;
    },
  },
  {
    id: 'cristalizador',
    name: 'Cristalizador',
    rarity: 'rara',
    icon: 'crystal_icon',
    desc: '+2 Cristais Voláteis por sala e explosões 40% maiores.',
    maxStacks: 2,
    apply(player) {
      player.mods.extraCrystals += 2;
      player.mods.crystalPower += 0.4;
    },
  },
  {
    id: 'matador_chefes',
    name: 'Matador de Chefes',
    rarity: 'lendaria',
    icon: 'slayer',
    desc: '+35% de dano contra Elites e Chefes.',
    maxStacks: 2,
    apply(player) {
      player.mods.bossSlayer += 0.35;
    },
  },
];

export function rollRelicChoices(player, count = 3, boostRare = false, luckLevel = 0) {
  const pool = RELICS.filter((r) => (player.relicCounts[r.id] || 0) < r.maxStacks);
  if (pool.length === 0) return [];

  const chosen = [];
  const remaining = [...pool];
  const luckBonus = luckLevel * 0.6;

  while (chosen.length < count && remaining.length > 0) {
    const weights = remaining.map((r) => {
      if (r.rarity === 'comum') return boostRare ? 2.2 : Math.max(2.0, 5.0 - luckLevel * 0.5);
      if (r.rarity === 'rara') return (boostRare ? 4.4 : 2.8) + luckBonus;
      return (boostRare ? 3.0 : 1.1) + luckBonus * 0.8; // lendaria
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let pick = Math.random() * total;
    let idx = 0;
    for (; idx < remaining.length; idx++) {
      pick -= weights[idx];
      if (pick <= 0) break;
    }
    idx = Math.min(idx, remaining.length - 1);
    chosen.push(remaining.splice(idx, 1)[0]);
  }
  return chosen;
}
