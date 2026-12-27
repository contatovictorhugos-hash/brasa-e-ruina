// Programmatic 16-bit pixel-art sprite compiler for BRASA & RUÍNA
// Every sprite includes a dark 1px outline, 3-tone shading, and auto-generated flash + flip variants.

import { PALETTE, BIOMES } from './palette.js';

const O = PALETTE.outline;

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function compileSprite(grid, colors) {
  const h = grid.length;
  const w = grid[0].length;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const flash = createCanvas(w, h);
  const fctx = flash.getContext('2d');
  const flip = createCanvas(w, h);
  const xctx = flip.getContext('2d');
  const flipFlash = createCanvas(w, h);
  const ffctx = flipFlash.getContext('2d');

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (!ch || ch === '.' || ch === ' ') continue;
      const col = colors[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
      fctx.fillStyle = '#fffdf7';
      fctx.fillRect(x, y, 1, 1);
    }
  }

  xctx.translate(w, 0);
  xctx.scale(-1, 1);
  xctx.drawImage(canvas, 0, 0);

  ffctx.translate(w, 0);
  ffctx.scale(-1, 1);
  ffctx.drawImage(flash, 0, 0);

  return { canvas, flash, flip, flipFlash, w, h, dataUrl: canvas.toDataURL() };
}

function padGrid(rows, targetW) {
  return rows.map((r) => (r.length >= targetW ? r.slice(0, targetW) : r + '.'.repeat(targetW - r.length)));
}

function makeSprite(rows, colors) {
  const w = Math.max(...rows.map((r) => r.length));
  return compileSprite(padGrid(rows, w), colors);
}

// ============================================================
// HERO (Ash Knight with flowing crimson/ember scarf) - 16x16 x 4 frames
// ============================================================
const HERO_PAL = {
  k: O,
  a: '#383d52', // dark steel
  b: '#5c6685', // mid steel
  c: '#96a5c7', // bright steel
  d: '#211c2e', // hood shadow
  r: '#9e1f2f', // scarf dark
  s: '#e03c4d', // scarf bright
  f: '#ff9642', // ember accent
  e: '#ffe885', // visor glow
  t: '#1a1524', // boots
};

const HERO_FRAMES = [
  makeSprite([
    '......kkkk......',
    '....kkcbbakk....',
    '...kcbbabbbak...',
    '...kbaeeeeabk...',
    '...kbaaaaaabk...',
    '..kkrrssffsskk..',
    '.krrkssbbsskrrk.',
    '.ksk.kcbbck.ksk.',
    '..k..kbaabk..k..',
    '.....krrrrk.....',
    '.....kbkkbk.....',
    '.....kbkkbk.....',
    '.....ktkktk.....',
    '.....ktkktk.....',
    '.....kkk.kkk....',
    '................',
  ], HERO_PAL),
  makeSprite([
    '......kkkk......',
    '....kkcbbakk....',
    '...kcbbabbbak...',
    '...kbaeeeeabk...',
    '...kbaaaaaabk...',
    '.kkkrrssffsskk..',
    'krsrkssbbssksk..',
    '.kfk.kcbbck.k...',
    '..k..kbaabk.....',
    '.....krrrrk.....',
    '....kbk..kbk....',
    '....ktk..kbk....',
    '...ktk....ktk...',
    '...kkk....kkk...',
    '................',
    '................',
  ], HERO_PAL),
  makeSprite([
    '......kkkk......',
    '....kkcbbakk....',
    '...kcbbabbbak...',
    '...kbaeeeeabk...',
    '...kbaaaaaabk...',
    '..kkrrssffsskk..',
    '.krrkssbbssksk..',
    '.ksk.kcbbck..k..',
    '.....kbaabk.....',
    '.....krrrrk.....',
    '.....kbkkbk.....',
    '.....ktkktk.....',
    '.....ktkktk.....',
    '.....kkkkkk.....',
    '................',
    '................',
  ], HERO_PAL),
  makeSprite([
    '......kkkk......',
    '....kkcbbakk....',
    '...kcbbabbbak...',
    '...kbaeeeeabk...',
    '...kbaaaaaabk...',
    '..kkrrssffsskk..',
    '.krrkssbbsskrsrk',
    '.ksk.kcbbck.kfk.',
    '.....kbaabk..k..',
    '.....krrrrk.....',
    '....kbk..kbk....',
    '...kbk....ktk...',
    '...ktk....ktk...',
    '...kkk....kkk...',
    '................',
    '................',
  ], HERO_PAL),
];

// Ember Blade (18x7) pointed right
const BLADE_SPRITE = makeSprite([
  '..........kkkkk...',
  '.kk..kkkkkfffwwkk.',
  'kggkkbbbbwweeffwwk',
  'kgggkaaaabbbwwewwk',
  'kggkkbbbbffffeewwk',
  '.kk..kkkkkfffwwkk.',
  '..........kkkkk...',
], {
  k: O,
  g: '#e5a93c',
  a: '#784824',
  b: '#b0b8d4',
  w: '#fff2cc',
  f: '#ff6e2a',
  e: '#ffbe4a',
});

// Forge Warhammer (18x11) pointed right
const HAMMER_SPRITE = makeSprite([
  '...........kkkkkk.',
  '..........kssffssk',
  '..........ksfwwfsk',
  '..........ksfyffsk',
  'kggkkkkkkkdsfyffsk',
  'kggkaaaaaadsfwwfsk',
  'kggkkkkkkkdsfyffsk',
  '..........ksfyffsk',
  '..........ksfwwfsk',
  '..........kssffssk',
  '...........kkkkkk.',
], {
  k: O,
  g: '#e5a93c',
  a: '#734424',
  d: '#3d394d',
  s: '#6c6882',
  f: '#ff6e2a',
  y: '#ffd566',
  w: '#fff5d1',
});

// Void Dagger (14x7) pointed right
const DAGGER_SPRITE = makeSprite([
  '........kkkk..',
  '.kk.kkkkppwwk.',
  'kgkkvvvppccwwk',
  'kggkddvvppwwwk',
  'kgkkvvvppccwwk',
  '.kk.kkkkppwwk.',
  '........kkkk..',
], {
  k: O,
  g: '#c78c28',
  d: '#281845',
  v: '#6d39b8',
  p: '#c48aff',
  c: '#4ce6e6',
  w: '#ffffff',
});

// ============================================================
// ENEMIES (7 creative types + mini_ooze + boss)
// ============================================================

// 1. Brasa-Rastejante (ember_mite) - horned fiery carapace beetle-imp
const MITE_PAL = {
  k: O,
  r: '#6e1922',
  s: '#b8292f',
  f: '#ff6e2a',
  y: '#ffd566',
  w: '#fff5d1',
  d: '#2e161d',
};
const EMBER_MITE = [
  makeSprite([
    '..kk........kk..',
    '.kyk.kkkkkk.kyk.',
    '.kfkksffffskkfk.',
    '..kksfyyyyfskk..',
    '..krsfwwwwfsrk..',
    '.krrssffffssrrk.',
    '.krdsrrffrrsdrk.',
    '.krrkrsrrsrkrrk.',
    '.kdkkrrrrrrkkdk.',
    '..k.kdk..kdk.k..',
    '....kkk..kkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ], MITE_PAL),
  makeSprite([
    '................',
    '..kk........kk..',
    '.kyk.kkkkkk.kyk.',
    '.kfkksffffskkfk.',
    '..kksfyyyyfskk..',
    '..krsfwwwwfsrk..',
    '.krrssffffssrrk.',
    '.krdsrrffrrsdrk.',
    'krrk.rsrrsr.krrk',
    'kdk..krrrrk..kdk',
    'kk...dk..kd...kk',
    '.....kk..kk.....',
    '................',
    '................',
    '................',
    '................',
  ], MITE_PAL),
];

// 2. Lançador de Esporos (spore_weaver) - floating toxic mushroom wraith
const SPORE_PAL = {
  k: O,
  p: '#3f2259',
  m: '#6f3a8f',
  h: '#a66bff',
  g: '#52c445',
  l: '#aaff54',
  s: '#d8d0ba',
  d: '#968b76',
  w: '#eaffd1',
};
const SPORE_WEAVER = [
  makeSprite([
    '.....kkkkkk.....',
    '...kkmmhhmmkk...',
    '..kmmllhhmmllk..',
    '.kmhmllmmmmhhmk.',
    '.kppmmmmmmmmlpk.',
    'kpglppppppppglpk',
    'kkkkkkkkkkkkkkkk',
    '...ksdssssdsk...',
    '...ksklsslksk...',
    '...ksdswwsdsk...',
    '....kssddssk....',
    '....ksd..dsk....',
    '...ksk.kk.ksk...',
    '...kkk.kk.kkk...',
    '................',
    '................',
  ], SPORE_PAL),
  makeSprite([
    '................',
    '.....kkkkkk.....',
    '...kkmmhhmmkk...',
    '..kmmllhhmmllk..',
    '.kmhmllmmmmhhmk.',
    '.kppmmmmmmmmlpk.',
    'kpglppppppppglpk',
    'kkkkkkkkkkkkkkkk',
    '...ksdssssdsk...',
    '...ksklsslksk...',
    '...ksdswwsdsk...',
    '...kssddddssk...',
    '..ksk.kssk.ksk..',
    '..kk..kkkk..kk..',
    '................',
    '................',
  ], SPORE_PAL),
];

// 3. Sentinela de Espelho (prism_sentinel) - floating obsidian crystal with glowing eye
const PRISM_PAL = {
  k: O,
  d: '#1b182e',
  b: '#37325c',
  s: '#6a65a3',
  l: '#a6a8e0',
  c: '#4ce6e6',
  m: '#ff4fd8',
  w: '#ffffff',
};
const PRISM_SENTINEL = [
  makeSprite([
    '.......kk.......',
    '......klsk......',
    '.....klsbsk.....',
    '....klsbbbsk....',
    '...klsbccbbsk...',
    '..klsbcmmwcbdk..',
    '..klbbcmmwcbdk..',
    '..kdbbcmcccbdk..',
    '...kdbbcbbddk...',
    '..k.kdbbbddk.k..',
    '.kck.kdbddk.kck.',
    '..k...kddk...k..',
    '.......kk.......',
    '......kmmk......',
    '.......kk.......',
    '................',
  ], PRISM_PAL),
  makeSprite([
    '................',
    '.......kk.......',
    '......klsk......',
    '.....klsbsk.....',
    '..k.klsbbbsk.k..',
    '.kmkklsbccbbkmk.',
    '..kklsbcmmwcbk..',
    '...klbbcmmwcdk..',
    '...kdbbcmcccdk..',
    '....kdbbcbddk...',
    '.....kdbbddk....',
    '......kdddk.....',
    '.......kdk......',
    '.......kck......',
    '........k.......',
    '................',
  ], PRISM_PAL),
];

// 4. Carapaça Espinhosa (bramble_golem) - 20x20 mossy stone brute
const GOLEM_PAL = {
  k: O,
  d: '#282633',
  s: '#4a475c',
  l: '#7a7594',
  g: '#2f6e44',
  m: '#58b863',
  t: '#c9a677',
  e: '#ff8e3c',
  y: '#ffe278',
};
const BRAMBLE_GOLEM = [
  makeSprite([
    '.....kk..kk..kk.....',
    '....kmmkktkkkmkk....',
    '...kssgsssssgsssk...',
    '..kslssssmlssslssk..',
    '..kssddssllssddssk..',
    '.kssdyeksssskeydssk.',
    '.kglsssssddssssslgk.',
    'kssgllssssssssllgssk',
    'kslsssgddssddgssslsk',
    'kddsskssddddssksdddk',
    'kttskkssssssskkskttk',
    '.kkk.kssllssssk.kkk.',
    '.....kssgmmgssk.....',
    '.....kddssssddk.....',
    '....ksslskkslssk....',
    '....ksssk..ksssk....',
    '....kdddk..kdddk....',
    '...kssddk..kddssk...',
    '...kkkkkk..kkkkkk...',
    '....................',
  ], GOLEM_PAL),
  makeSprite([
    '....................',
    '.....kk..kk..kk.....',
    '....kmmkktkkkmkk....',
    '...kssgsssssgsssk...',
    '..kslssssmlssslssk..',
    '..kssddssllssddssk..',
    '.kssdyeksssskeydssk.',
    '.kglsssssddssssslgk.',
    'kssgllssssssssllgssk',
    'kslsssgddssddgssslsk',
    'kddsskssddddssksdddk',
    '.kkk.kssssssskk.kkk.',
    '.kttk.ssllssssk.kttk',
    '..kk.kssgmmgssk..kk.',
    '.....kddssssddk.....',
    '....ksssk..ksssk....',
    '....kdddk..kssddk...',
    '....kdddk..kkkkkk...',
    '...kkkkkk...........',
    '....................',
  ], GOLEM_PAL),
];

// 5. Espectro da Fenda (rift_blinker) - violet hooded void assassin with twin blades
const RIFT_PAL = {
  k: O,
  d: '#19102b',
  v: '#3c2166',
  p: '#7b42cc',
  h: '#c48aff',
  e: '#ff52e5',
  w: '#ffe8ff',
  b: '#5ce8ff',
};
const RIFT_BLINKER = [
  makeSprite([
    '......kkkk......',
    '....kkvppvkk....',
    '...kvpphhppvk...',
    '...kpvddddvpk...',
    '..k.kdwkkwdk.k..',
    '.kbkkddeeddKkbk.',
    '.kwbkdvppvdkbwk.',
    '.kbkkvvppvvkkbk.',
    '..k.kvphhpvk.k..',
    '....kdvppvdk....',
    '...kdvvddvvdk...',
    '...kdvk..kvdk...',
    '..kvdk.kk.kdv...',
    '..kdk..kk..kk...',
    '................',
    '................',
  ].map((r) => r.replace('K', 'k')), RIFT_PAL),
  makeSprite([
    '......kkkk......',
    '....kkvppvkk....',
    '...kvpphhppvk...',
    '...kpvddddvpk...',
    '....kdwkkwdk....',
    '..kbkddeeddkbk..',
    '..kwkdvppvdkwk..',
    '..kbkvvppvvkbk..',
    '...kkvphhpvkk...',
    '....kdvppvdk....',
    '...kdvvddvvdk...',
    '..kdvdk..kdvdk..',
    '..kdk..kk..kdk..',
    '.......kk.......',
    '................',
    '................',
  ], RIFT_PAL),
];

// 6. Necro-Sino (bell_acolyte) - golden-masked cultist holding brass bell
const BELL_PAL = {
  k: O,
  r: '#2f1930',
  m: '#57284b',
  c: '#8a3d66',
  g: '#d99a2e',
  y: '#ffe078',
  w: '#fff9de',
  s: '#3b3347',
  e: '#4ce6e6',
};
const BELL_ACOLYTE = [
  makeSprite([
    '.....kkkkkk.....',
    '...kkrmmmmrkk...',
    '..krmcggggcmrk..',
    '..kmcgyggygcmk..',
    '..kmcgkggkgcmk..',
    '..kmcgegggecmk..',
    '...krmggggmrk...',
    '..kkrmmccmmrkk..',
    '.krmkmmccmmkyyk.',
    '.kmmkrmccmrkgygk',
    '..k.krmccmrkgygk',
    '....krmggmrkywyk',
    '...krmmggmmrkkkk',
    '...krrrmmrrrk...',
    '...krrk..krrk...',
    '................',
  ], BELL_PAL),
  makeSprite([
    '.....kkkkkk.....',
    '...kkrmmmmrkk...',
    '..krmcggggcmrk..',
    '..kmcgyggygcmk..',
    '..kmcgkggkgcmk..',
    '..kmcgegggecmk..',
    '...krmggggmrk...',
    '..kkrmmccmmrkk..',
    '.krmkmmccmmk.k..',
    '.kmmkrmccmrkyyk.',
    '..k.krmccmrkgygk',
    '....krmggmrkgygk',
    '...krmmggmmkywyk',
    '...krrrmmrrkkkk.',
    '....krrkkrrk....',
    '................',
  ], BELL_PAL),
];

// 7. Slime Prismático (fission_ooze) - shimmering emerald-cyan jelly cube
const OOZE_PAL = {
  k: O,
  d: '#136e5c',
  m: '#20b58d',
  l: '#52f0b6',
  c: '#7cf7ff',
  w: '#ffffff',
  e: '#0d262b',
};
const FISSION_OOZE = [
  makeSprite([
    '................',
    '....kkkkkkkk....',
    '..kkllllllllkk..',
    '.klwwclllllcllk.',
    '.klwcllmmllclmk.',
    'kllmmlmmmmmmmmmk',
    'kmmmeemmmeemmmmk',
    'kmmmeemmmeemmmmk',
    'kmcmmmmmmmmmmcmk',
    'kdmcmmmmmmmmmcdk',
    'kddmmmmmmmmmmdmk',
    '.kddddmmmmddddk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................',
  ], OOZE_PAL),
  makeSprite([
    '................',
    '................',
    '................',
    '...kkkkkkkkkk...',
    '.kkllllllllllkk.',
    'klwwclllllcllllk',
    'klwcllmmmmclmmmk',
    'kmmeemmmeemmmcmk',
    'kmmeemmmeemmmcmk',
    'kdmcmmmmmmmmcdmk',
    'kdddmmmmmmmmdddk',
    '.kkddddddddddkk.',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
  ], OOZE_PAL),
];

const MINI_OOZE = [
  makeSprite([
    '..kkkkkk..',
    '.klwwlllk.',
    'klclmmlmlk',
    'kmmeememmk',
    'kmmmmmmmmk',
    'kddmmmmddk',
    '.kddddddk.',
    '..kkkkkk..',
    '..........',
    '..........',
  ], OOZE_PAL),
  makeSprite([
    '..........',
    '..kkkkkk..',
    '.klwwlllk.',
    'klclmmlmlk',
    'kmmeememmk',
    'kddmmmmddk',
    'kddddddddk',
    '.kkkkkkkk.',
    '..........',
    '..........',
  ], OOZE_PAL),
];

// 8. BOSS: Arconte das Cinzas (ashen_archon) - 32x32
const ARCHON_PAL = {
  k: O,
  d: '#1b1121',
  r: '#4a1b26',
  m: '#8c222e',
  s: '#cf3832',
  f: '#ff7326',
  y: '#ffd566',
  w: '#fff7db',
  g: '#c78c28',
  a: '#38324a',
  b: '#695f85',
  l: '#9c92ba',
};

const ARCHON_FRAME_0 = [
  '...........kyykk.kkyyk..........',
  '..........kywyykkyywyk..........',
  '.........kkfgffyyffgfkk.........',
  '.......kkffkkggwwggkkffkk.......',
  '......kfykk..kgwwgk..kkyfk......',
  '.....kfyk...kgayyagk...kyfk.....',
  '.....kfk...kgbddddbgk...kfk.....',
  '....kffk..kgbdwwwwdbgk..kffk....',
  '....kfk...kaddfyyfddak...kfk....',
  '....kfk...kaddkddkddak...kfk....',
  '.....k..kkabddddddddbakk..k.....',
  '.......kabblbaaggablbabak.......',
  '......kaabblbggyyggblbbaak......',
  '.....krmkabbbsgwwgsbbbakmrk.....',
  '....krrskkabbssffssbbakkssrk....',
  '...krrsmmkkbbrsffsrbbkkmmssrk...',
  '..krrsmrrkkbbrsmmsrbkkrrsmssrk..',
  '..krmsmrrk.krrsmmsrrk.krrsmfyk..',
  '..kr.kmrrk.krrkggkrrk.krrkfywk..',
  '.....kmmrk.krrsggsrrk.kmrkkywk..',
  '.....krrrk.krrssfsrrk.krrk.kfk..',
  '....krrsmk.krmmsfmmrk.kmsrk.kk..',
  '....krrsmk.krrsmmsrrk.kmsrk.....',
  '...krrssmk.krrsmmsrrk.kmssrk....',
  '...krmmrrk.krmmddmmrk.krrmrk....',
  '...krrkrrk.krrk..krrk.krrkrk....',
  '...kkk.kk..krk....krk..kk.kk....',
  '...........kk......kk...........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const ARCHON_FRAME_1 = [
  '...........kffkk.kkffk..........',
  '..........kfyffkkffyfk..........',
  '.........kkywyfwwfywykk.........',
  '.......kkyykkggwwggkkyykk.......',
  '......kffkk..kgwwgk..kkffk......',
  '.....kfyfk..kgayyagk..kfyfk.....',
  '.....kfk...kgbddddbgk...kfk.....',
  '....kffk..kgbdwwwwdbgk..kffk....',
  '....kfk...kaddfyyfddak...kfk....',
  '....kfk...kaddkddkddak...kfk....',
  '.....kk.kkabddddddddbakk.kk.....',
  '.......kabblbaaggablbabak.......',
  '......kaabblbggyyggblbbaak......',
  '.....krmkabbbsgwwgsbbbakmrk.....',
  '....krrskkabbssffssbbakkssrk....',
  '...krrsmmkkbbrsffsrbbkkmmssrk...',
  '..krrsmrrkkbbrsmmsrbkkrrsmssrk..',
  '..krmsmrrk.krrsmmsrrk.krrsmwwk..',
  '..kr.kmrrk.krrkggkrrk.krrkyffk..',
  '.....kmmrk.krrsggsrrk.kmrkkyfk..',
  '.....krrrk.krrssfsrrk.krrk.kfk..',
  '....krrsmk.krmmsfmmrk.kmsrk.kk..',
  '...krrssmk.krrsmmsrrk.kmssrk....',
  '...krrsmrk.krrsmmsrrk.krmsrk....',
  '..krmmrk...krmmddmmrk...krmrk...',
  '..krrkk....krrk..krrk....krrk...',
  '..kk.......krk....krk......kk...',
  '...........kk......kk...........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const ASHEN_ARCHON = [
  makeSprite(ARCHON_FRAME_0, ARCHON_PAL),
  makeSprite(ARCHON_FRAME_1, ARCHON_PAL),
];

// 9. BOSS 2: Tecelão do Abismo (void_weaver) - 32x32 arachnid-lich
const WEAVER_PAL = {
  k: O,
  d: '#140e24',
  a: '#2b1e4a',
  b: '#523885',
  p: '#9b66ff',
  h: '#d9b8ff',
  c: '#4ce6e6',
  w: '#ffffff',
  m: '#ff4fd8',
  g: '#c78c28',
};

const WEAVER_FRAME_0 = [
  '............kkkkkkkk............',
  '..........kkbppppppbkk..........',
  '.........kbpphwwwhhppbk.........',
  '........kbppdccccccdppbk........',
  '.......kbppdcwwccwwcdppbk.......',
  '..kk...kappdccmwwmccdpapk...kk..',
  '.kbpk..kappddccccccddppak..kpbk.',
  '.kpk.kkkbaappddddddppaabkkk.kpk.',
  '.kbk.kbkaabggppppppggbaakbk.kbk.',
  '..kpk.kkabggpphhhhppggbakk.kpk..',
  '..kbbkkkabpphcwwwwchppbakkkbbk..',
  '...kbbbaabpphcwmmwchppbaabbbk...',
  '...kaabbbbpphcwwwwchppbbbbaak...',
  '..kbbk.kabbpphcccchppb bak.kbbk.'.replace(' ', ''),
  '.kbbk..kkabbppmmmmppbbakk..kbbk.',
  '.kpk..kbbkaabbbppbbbaakbbk..kpk.',
  '.kbk..kpk.kkabbbbbbbakk.kpk.kbk.',
  '..k...kpk..kdaaaaaaadk..kpk..k..',
  '......kbk..kdaa..aadk...kbk.....',
  '......kk..kbbk....kbbk...kk.....',
  '..........kpk......kpk..........',
  '..........kpk......kpk..........',
  '.........kbbk......kbbk.........',
  '.........kdk........kdk.........',
  '.........kk..........kk.........',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const WEAVER_FRAME_1 = [
  '................................',
  '............kkkkkkkk............',
  '..........kkbppppppbkk..........',
  '.........kbpphwwwhhppbk.........',
  '........kbppdccccccdppbk........',
  '.kk....kbppdcwwccwwcdppbk....kk.',
  'kbpk...kappdccmwwmccdpapk...kpbk',
  'kpk..kkkappddccccccddppakkk..kpk',
  '.kbkkbkaabggppppppggbaakbkkbbk..',
  '..kpk.kabggpphhhhppggbak.kpk....',
  '..kbbkkabpphcwwwwchppbakkkbbk...',
  '...kbbbaabpphcwmmwchppbaabbbk...',
  '...kaabbbbpphcwwwwchppbbbbaak...',
  '..kbbk.kabbpphcccchppb bak.kbbk.'.replace(' ', ''),
  '..kpk..kkabbppmmmmppbbakk..kpk..',
  '.kbk..kbbkaabbbppbbbaakbbk..kbk.',
  '.kbk..kpk.kkabbbbbbbakk.kpk.kbk.',
  '..k...kpk..kdaaaaaaadk..kpk..k..',
  '......kbk..kdaa..aadk...kbk.....',
  '......kk...kbbk..kbbk....kk.....',
  '...........kpk....kpk...........',
  '..........kbbk....kbbk..........',
  '..........kpk......kpk..........',
  '..........kdk......kdk..........',
  '..........kk........kk..........',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const VOID_WEAVER = [
  makeSprite(WEAVER_FRAME_0, WEAVER_PAL),
  makeSprite(WEAVER_FRAME_1, WEAVER_PAL),
];

// 10. BOSS 3: Colosso de Obsidiana (obsidian_colossus) - 32x32 molten basalt titan
const COLOSSUS_PAL = {
  k: O,
  d: '#1b1621',
  s: '#362e40',
  l: '#5e526b',
  h: '#8c7d9e',
  r: '#8f1f14',
  f: '#ff6e2a',
  y: '#ffd566',
  w: '#fff7d6',
  g: '#c78c28',
};

const COLOSSUS_FRAME_0 = [
  '........kkk..kkkkkk..kkk........',
  '.......kfyk.kssllssk.kyfk.......',
  '......kfyfkkslhhhhlsdkfyfk......',
  '......kfkkssllssssllsskkfk......',
  '....kkksslllssddddsslllsskkk....',
  '...kssllhllssdywwydssllhllssk...',
  '..kssllssllssdfyyfdssllssllssk..',
  '.ksslssddssssssddssssssddsslssk.',
  '.kslssffffssllhhhhllssffffsslsk.',
  'ksslssfwyyfssllssllssfyywfsslssk',
  'kslssdfyffsssdfwwfdsssffyfdsslsk',
  'kslsssffffssdfywwyfdssffffssslsk',
  'kssllssrrssdfyffffyfdssrrssllssk',
  'kddllssssssdfyffffyfdssssssllddk',
  'ksllssddssllssffffssllssddssllsk',
  'ksslsdddssllsssrrsssllssdddslssk',
  'kddssllssklssllssllsskssllssdddk',
  '.kssllssk.kssllssllssk.kssllssk.',
  '.kffyffk..kssllssllssk..kffyffk.',
  '.kfywyfk..kddssddssddk..kfywyfk.',
  '.kffrffk..kssll..llssk..kffrffk.',
  '..kkkkk...kssll..llssk...kkkkk..',
  '..........kssdd..ddssk..........',
  '.........kssllk..kllssk.........',
  '.........kssddk..kddssk.........',
  '.........kssddk..kddssk.........',
  '.........kddkdk..kdkddk.........',
  '........kssllkk..kkllssk........',
  '........kkkkkkk..kkkkkkk........',
  '................................',
  '................................',
  '................................',
];

const COLOSSUS_FRAME_1 = [
  '................................',
  '........kkk..kkkkkk..kkk........',
  '.......kyfk.kssllssk.kfyk.......',
  '......kfyfkkslhhhhlsdkfyfk......',
  '......kfkkssllssssllsskkfk......',
  '....kkksslllssddddsslllsskkk....',
  '...kssllhllssdywwydssllhllssk...',
  '..kssllssllssdfyyfdssllssllssk..',
  '.ksslssddssssssddssssssddsslssk.',
  '.kslssffffssllhhhhllssffffsslsk.',
  'ksslssfwyyfssllssllssfyywfsslssk',
  'kslssdfyffsssdfwwfdsssffyfdsslsk',
  'kslsssffffssdfywwyfdssffffssslsk',
  'kssllssrrssdfyffffyfdssrrssllssk',
  'kddllssssssdfyffffyfdssssssllddk',
  'ksllssddssllssffffssllssddssllsk',
  '.ksslsddssllsssrrsssllssddslssk.',
  '.kddssllk.kssllssllssk.kllssddk.',
  '.kffyffk..kssllssllssk..kffyffk.',
  '.kfywyfk..kddssddssddk..kfywyfk.',
  '.kffrffk..kssll..llssk..kffrffk.',
  '..kkkkk...kssdd..ddssk...kkkkk..',
  '..........kssll..llssk..........',
  '.........kssddk..kddssk.........',
  '.........kssddk..kllssk.........',
  '.........kssllk..kddssk.........',
  '........kssllkk..kdkddk.........',
  '........kkkkkkk..kkllssk........',
  '.................kkkkkkk........',
  '................................',
  '................................',
  '................................',
];

const OBSIDIAN_COLOSSUS = [
  makeSprite(COLOSSUS_FRAME_0, COLOSSUS_PAL),
  makeSprite(COLOSSUS_FRAME_1, COLOSSUS_PAL),
];

// ============================================================
// V3 ROOM PROPS: Chest, Merchant, Campfire, Crystal
// ============================================================
const CHEST_PAL = {
  k: O,
  d: '#402116',
  w: '#783f22',
  l: '#a85f32',
  g: '#c78c28',
  y: '#ffe078',
  h: '#fff9d6',
  c: '#4ce6e6',
};
const CHEST_CLOSED = makeSprite([
  '..kkkkkkkkkkkk..',
  '.kggggggggggggk.',
  'kgwwwwwyywwwwwgk',
  'kglllllhylllllgk',
  'kggggggyyggggggk',
  'kdddddkhhkdddddk',
  'kgwwwwwyywwwwwgk',
  'kgwwwwwggwwwwwgk',
  'kgdddddggdddddgk',
  'kgwwwwwggwwwwwgk',
  '.kggggggggggggk.',
  '..kkkkkkkkkkkk..',
], CHEST_PAL);

const CHEST_OPEN = makeSprite([
  '..kkkkkkkkkkkk..',
  '.kggggggggggggk.',
  'kgdddddhhdddddgk',
  'kgwcccchhccccwgk',
  'kgwcyyyhhyyycwgk',
  'kggggggggggggggk',
  'kddddddggddddddk',
  'kgwwwwwyywwwwwgk',
  'kgwwwwwggwwwwwgk',
  'kgdddddggdddddgk',
  '.kggggggggggggk.',
  '..kkkkkkkkkkkk..',
], CHEST_PAL);

const MERCHANT_PAL = {
  k: O,
  d: '#192638',
  b: '#2c4666',
  l: '#4e759e',
  g: '#c78c28',
  y: '#ffe078',
  c: '#4ce6e6',
  w: '#e8ffff',
  e: '#7ffafa',
};
const MERCHANT_SPRITE = makeSprite([
  '.....kkkkkk.....',
  '...kkbbbbbbkk...',
  '..kbbllbbllbbk..',
  '..kbddddddddbk..',
  '..kbdeeddeedbk..',
  '..kbbddddddbbk..',
  '...kkggggggkk...',
  '..kbbllggllbbk..',
  '.kbbkbbggbbkggk.',
  '.kbbkbbggbbkcyk.',
  '.kbdkbbggbbkwck.',
  '..k.kbbggbbkcck.',
  '....kbbbbbbkggk.',
  '....kddbbddk.k..',
  '....kddkkddk....',
  '....kkk..kkk....',
], MERCHANT_PAL);

const CAMPFIRE_FRAMES = [
  makeSprite([
    '.......kk.......',
    '......kfk.......',
    '.....kfyk.......',
    '....kfwyyk......',
    '...krfwyyfrk....',
    '..krffyyyyfrk...',
    '..krrffffffrk...',
    '...krrffrfrk....',
    '.kkdddddddddkk..',
    'kbbwwkkwwkkwwbk.',
    'kddbbwwbbwwbbdk.',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
  ], { k: O, r: '#cc2e2e', f: '#ff6e2a', y: '#ffd566', w: '#fff8d4', d: '#3d2218', b: '#6e3f27' }),
  makeSprite([
    '......kk........',
    '.....kfk..k.....',
    '....kfyfkfk.....',
    '...kfwyyfyk.....',
    '..krfwyyffrk....',
    '..krffyyyyfrk...',
    '..krrffffffrk...',
    '...krrffrfrk....',
    '.kkdddddddddkk..',
    'kbbwwkkwwkkwwbk.',
    'kddbbwwbbwwbbdk.',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
  ], { k: O, r: '#cc2e2e', f: '#ff6e2a', y: '#ffd566', w: '#fff8d4', d: '#3d2218', b: '#6e3f27' }),
];

const CRYSTAL_SPRITE = makeSprite([
  '.....kk.....',
  '....kwwk....',
  '...kcwwck...',
  '..kccmmcck..',
  '.kcbmwwmbck.',
  'kcbmmwwmmbck',
  'kcbmccccmbck',
  '.kbbmccbmbk.',
  '.kddbbbbddk.',
  '..kddbbddk..',
  '...kddddk...',
  '....kkkk....',
], { k: O, w: '#ffffff', c: '#7ffafa', b: '#26baba', m: '#ff4fd8', d: '#164d6e' });

// ============================================================
// DESTRUCTIBLE URNS & WALL DECOR
// ============================================================
const URN_PAL = {
  k: O,
  d: '#4f2c24',
  m: '#8a4d36',
  l: '#c4794b',
  g: '#e5a93c',
  r: '#4ce6e6',
};
const URN_SPRITE = makeSprite([
  '...kkkkkk...',
  '..kggggggk..',
  '...kddddk...',
  '..kmmllmmk..',
  '.kmllllllmk.',
  '.kmllrrllmk.',
  'kmmmlrrmmmmk',
  'kmmmlrrlmmmk',
  'kdmmllllmmdk',
  'kdmmmmmmmmdk',
  '.kddmmmdddk.',
  '..kddddddk..',
  '...kkkkkk...',
  '............',
], URN_PAL);

const WALL_BANNER = makeSprite([
  'kkkkkkkkkkkk',
  'kggggggggggk',
  'krrrmmmmrrrk',
  'krmmssssmmrk',
  'krmmsyysmmrk',
  'krmmsyysmmrk',
  'krmmssssmmrk',
  'krmmsyysmmrk',
  'krmmssssmmrk',
  'krrrmmmmrrrk',
  'krmm.mm.mmrk',
  '.krm.km.mrk.',
  '.krk.kk.krk.',
  '..k......k..',
  '............',
  '............',
], { k: O, g: '#e5a93c', r: '#591625', m: '#942433', s: '#d63e45', y: '#ffd978' });

const SKULL_PROP = makeSprite([
  '..kkkk..',
  '.kwwwwk.',
  'kwkwwkwk',
  'kddwwddk',
  '.kkddkk.',
  '........',
], { k: O, w: '#d9ceb8', d: '#8a7e6b' });

// ============================================================
// ENVIRONMENT PROPS: Brazier (3 flame frames) & Pickups
// ============================================================
const BRAZIER_PAL = {
  k: O,
  d: '#282233',
  s: '#4f4461',
  g: '#c78c28',
  r: '#cc2e2e',
  f: '#ff6e2a',
  y: '#ffd566',
  w: '#fff8d4',
};
const BRAZIER_FRAMES = [
  makeSprite([
    '.......kk.......',
    '......kfk.......',
    '.....kfyk.......',
    '....kfwwyk......',
    '...krfyyfrk.....',
    '...krffffrk.....',
    '..kkggggggkk....',
    '..kdssssssdk....',
    '...kddssddk.....',
    '....kddddk......',
    '....kssddk......',
    '....kddddk......',
    '...kssssssk.....',
    '..kddddddddk....',
    '..kkkkkkkkkk....',
    '................',
  ], BRAZIER_PAL),
  makeSprite([
    '......kk........',
    '.....kfk........',
    '....kfyfk.k.....',
    '....kfwyykfk....',
    '...krfwyffrk....',
    '...krffffrrk....',
    '..kkggggggkk....',
    '..kdssssssdk....',
    '...kddssddk.....',
    '....kddddk......',
    '....kssddk......',
    '....kddddk......',
    '...kssssssk.....',
    '..kddddddddk....',
    '..kkkkkkkkkk....',
    '................',
  ], BRAZIER_PAL),
  makeSprite([
    '........kk......',
    '.......kfk......',
    '....k.kfyfk.....',
    '...kfkyywfk.....',
    '...krffwyfrk....',
    '...krffffrrk....',
    '..kkggggggkk....',
    '..kdssssssdk....',
    '...kddssddk.....',
    '....kddddk......',
    '....kssddk......',
    '....kddddk......',
    '...kssssssk.....',
    '..kddddddddk....',
    '..kkkkkkkkkk....',
    '................',
  ], BRAZIER_PAL),
];

// Pickups
const PICKUP_XP = makeSprite([
  '...kk...',
  '..kwwk..',
  '.kwyywk.',
  'kyggggyk',
  '.kggggk.',
  '..kddk..',
  '...kk...',
  '........',
], { k: O, w: '#fff8cf', y: '#ffd966', g: '#4ce6e6', d: '#1d758a' });

const PICKUP_HEART = makeSprite([
  '.kkk..kkk.',
  'krsskkssrk',
  'kswsssrssk',
  'krssssssrk',
  '.krssssrk.',
  '..krrrrk..',
  '...krrk...',
  '....kk....',
], { k: O, r: '#a31c2e', s: '#ff4258', w: '#ffbcc4' });

const PICKUP_ENERGY = makeSprite([
  '...kk...',
  '..kcck..',
  '.kcwwck.',
  'kccbbcck',
  'kcbccbck',
  '.kbbbbk.',
  '..kddk..',
  '...kk...',
], { k: O, w: '#ffffff', c: '#7ffafa', b: '#22baba', d: '#115d73' });

const PICKUP_SOUL = makeSprite([
  '..kkkk..',
  '.kywwyk.',
  'kyggggyk',
  'kygwwgyk',
  'kggggggk',
  '.kddddk.',
  '..kkkk..',
  '........',
], { k: O, w: '#fff7d1', y: '#ffe078', g: '#e5a93c', d: '#7d4d15' });

// ============================================================
// BIOME FLOOR TILES (pre-baked 16x16 canvases per biome)
// ============================================================
function buildBiomeTiles(biome) {
  const floors = [];
  for (let v = 0; v < 4; v++) {
    const c = createCanvas(16, 16);
    const ctx = c.getContext('2d');
    ctx.fillStyle = biome.floor[v % biome.floor.length];
    ctx.fillRect(0, 0, 16, 16);

    // Subtle mortar border
    ctx.fillStyle = biome.floorLine;
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(15, 0, 1, 16);
    // Subtle top bevel highlight
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(0, 0, 15, 1);
    ctx.fillRect(0, 0, 1, 15);

    if (v === 1) {
      // Cracked stone tile
      ctx.fillStyle = biome.floorLine;
      ctx.fillRect(4, 3, 2, 1);
      ctx.fillRect(6, 4, 1, 3);
      ctx.fillRect(7, 7, 3, 1);
      ctx.fillRect(9, 8, 1, 3);
      ctx.fillStyle = biome.floorAccent;
      ctx.fillRect(3, 11, 2, 1);
      ctx.fillRect(11, 3, 2, 1);
    } else if (v === 2) {
      // Rune / ember vein tile
      ctx.fillStyle = biome.floorAccent;
      ctx.fillRect(5, 5, 6, 6);
      ctx.fillStyle = biome.floor[0];
      ctx.fillRect(6, 6, 4, 4);
      ctx.fillStyle = biome.floorRune;
      ctx.fillRect(7, 7, 2, 2);
      ctx.fillRect(7, 3, 2, 1);
      ctx.fillRect(7, 12, 2, 1);
      ctx.fillRect(3, 7, 1, 2);
      ctx.fillRect(12, 7, 1, 2);
    } else if (v === 3) {
      // Pebbled worn slab
      ctx.fillStyle = biome.floorAccent;
      ctx.fillRect(2, 3, 2, 2);
      ctx.fillRect(10, 9, 3, 2);
      ctx.fillRect(5, 12, 2, 1);
      ctx.fillStyle = biome.floorLine;
      ctx.fillRect(8, 2, 1, 2);
      ctx.fillRect(3, 8, 2, 1);
    }
    floors.push(c);
  }

  // Wall brick tile (16x16)
  const wall = createCanvas(16, 16);
  const wctx = wall.getContext('2d');
  wctx.fillStyle = biome.wallFace;
  wctx.fillRect(0, 0, 16, 16);
  wctx.fillStyle = biome.wallDark;
  wctx.fillRect(0, 7, 16, 1);
  wctx.fillRect(0, 15, 16, 1);
  wctx.fillRect(7, 0, 1, 7);
  wctx.fillRect(15, 0, 1, 7);
  wctx.fillRect(3, 8, 1, 7);
  wctx.fillRect(11, 8, 1, 7);
  wctx.fillStyle = biome.wallTrim;
  wctx.fillRect(0, 0, 7, 1);
  wctx.fillRect(8, 0, 7, 1);
  wctx.fillRect(4, 8, 7, 1);

  // Pillar (24x30 tall block with 3D cap)
  const pillar = createCanvas(24, 30);
  const pctx = pillar.getContext('2d');
  pctx.fillStyle = O;
  pctx.fillRect(0, 0, 24, 30);
  pctx.fillStyle = biome.pillarTop;
  pctx.fillRect(1, 1, 22, 10);
  pctx.fillStyle = biome.wallTrim;
  pctx.fillRect(2, 2, 20, 2);
  pctx.fillRect(3, 5, 18, 4);
  pctx.fillStyle = biome.pillarFace;
  pctx.fillRect(1, 11, 22, 14);
  pctx.fillStyle = biome.pillarDark;
  pctx.fillRect(4, 12, 2, 12);
  pctx.fillRect(11, 12, 2, 12);
  pctx.fillRect(18, 12, 2, 12);
  pctx.fillRect(1, 25, 22, 4);
  pctx.fillStyle = biome.floorRune;
  pctx.fillRect(9, 15, 6, 1);
  pctx.fillRect(11, 16, 2, 5);
  pctx.fillRect(9, 21, 6, 1);

  return { floors, wall, pillar };
}

// ============================================================
// HUD SKILL ICONS (16x16)
// ============================================================
const SKILL_ICONS = {
  combo: makeSprite([
    '............kkkk',
    '...........kwwwk',
    '..........kwyywk',
    '.........kwyffwk',
    '........kwyffkk.',
    '.......kwyffk...',
    '......kwyffk....',
    '..kk.kwyffk.....',
    '..kgkwyffk......',
    '...kggffk.......',
    '...kgggk........',
    '..kagkgk........',
    '.kaa..kk........',
    '.kkk............',
    '................',
    '................',
  ], { k: O, w: '#ffffff', y: '#ffe278', f: '#ff6e2a', g: '#e5a93c', a: '#704422' }),

  wave: makeSprite([
    '.......kkkkk....',
    '.....kkcccccwk..',
    '...kkcwwwwwwwck.',
    '..kcwwbbbbbwwwk.',
    '.kcwbbk...kkwwk.',
    '.kcwbk.....kwwk.',
    'kcwbbk......kwk.',
    'kcwbk.......kkk.',
    'kcwbk...........',
    '.kcwbk..........',
    '.kcwbbk....kkk..',
    '..kcwwbbkkbbwk..',
    '...kkcwwwwwwck..',
    '.....kkcccccwk..',
    '.......kkkkk....',
    '................',
  ], { k: O, c: '#26baba', b: '#4ce6e6', w: '#e6ffff' }),

  dash: makeSprite([
    '..........kkkk..',
    '........kkcwwk..',
    '..kkkk.kcwwbck..',
    'kkbbbbkkcwwbk...',
    '.kkbbccbcwwbkk..',
    '..kkbbbccbbccck.',
    '....kkcbbccwwck.',
    '..kkbbkbbcbbck..',
    '.kbbbk.kbbckk...',
    '..kkk..kcbck....',
    '.......kcck.....',
    '......kcbk......',
    '......kkk.......',
    '................',
    '................',
    '................',
  ], { k: O, b: '#4c3e8f', c: '#8f7aff', w: '#d9d2ff' }),

  nova: makeSprite([
    '......k..k......',
    '.....kfk.kf.....',
    '..k..kfyfkfk..k.',
    '.kfkkfywyffkkfk.',
    '.kfyffyyyyffyfk.',
    '..kfywyyyywyfk..',
    'kkfyywyyyywyyfkk',
    'kfyyywwffwwyyffk',
    '.kfywyyffyywyfk.',
    '..kfywwffwwyfk..',
    '.kfyffyyyyffyfk.',
    '.kfkkfyyffkkfk..',
    '..k..kfkkfk..k..',
    '.....k....k.....',
    '................',
    '................',
  ], { k: O, f: '#e03c28', y: '#ff8e2b', w: '#fff099' }),

  spears: makeSprite([
    '............kk..',
    '..........kkwwk.',
    '....kk..kkccwwk.',
    '..kkwk.kccwwck..',
    '.kccwk.kcbbck...',
    'kccwwk.kbbk.....',
    'kcbbk..kk...kk..',
    '.kk.......kkwwk.',
    '........kkccwwk.',
    '..kk..kkccwwck..',
    '.kwk.kcbbcck....',
    'kwwk.kbbkk......',
    'kcbk.kk.........',
    '.kk.............',
    '................',
    '................',
  ], { k: O, w: '#ffffff', c: '#7ffafa', b: '#22a3bd' }),

  ult: makeSprite([
    '......kkkk......',
    '.....kywwyk.....',
    '..kk.kfyyfk.kk..',
    '.kyyk.kffk.kyyk.',
    '.kfyfkkyykfyfk..',
    '..kffkkyykffk...',
    'k.kfyffwwffyfk.k',
    'kfkfyywwwwyyfkfk',
    'kffywwffffwwyffk',
    '.kfywwfwwfwwyfk.',
    '..kfywwffwwyfk..',
    '...kffyyyyffk...',
    '..kfffkffkfffk..',
    '..krrk.kk.krrk..',
    '...kk......kk...',
    '................',
  ], { k: O, r: '#9e1c20', f: '#ff6e2a', y: '#ffd566', w: '#fffbe0' }),
};

// ============================================================
// RELIC ICONS (16x16)
// ============================================================
const RELIC_ICONS = {
  flame: SKILL_ICONS.nova,
  blade: SKILL_ICONS.combo,
  boots: makeSprite([
    '......kkkkk.....',
    '.....kcccbck....',
    '....kcwwwcck....',
    '....kbbccbbk....',
    '...kbbccccbbk...',
    '...kbbcbbccbk...',
    '..kggbbbbbbgk...',
    '..kgyggggggyk...',
    '..kggbbbbbbgkk..',
    '..kbbccbbccbbck.',
    '.kbbcccccccccck.',
    '.kbbbbbggbbbbbk.',
    '.kddddggggddddk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
  ], { k: O, b: '#3d6e8f', c: '#66d9e8', w: '#e6ffff', g: '#c78c28', y: '#ffe078', d: '#1f2b38' }),

  heart: makeSprite([
    '................',
    '..kkkk...kkkk...',
    '.krrrrkkkrrrrk..',
    'krssssrrssssrrk.',
    'krswssssssssrrk.',
    'krswssssssssrrk.',
    'krrsssssssssrrk.',
    '.krrsssssssrrk..',
    '..krrsssssrrk...',
    '...krrsssrrk....',
    '....krrsrrk.....',
    '.....krrrk......',
    '......krk.......',
    '.......k........',
    '................',
    '................',
  ], { k: O, r: '#9e1c2e', s: '#ff4258', w: '#ffcad0' }),

  siphon: makeSprite([
    '......kkkk......',
    '.....kwwwwk.....',
    '....kwccccwk....',
    '...kwcbbbbcw k..'.replace(' ', ''),
    '..kwcbkwwkbcwk..',
    '..kcbkwwwwkbck..',
    '..kcbkwwwwkbck..',
    '..kwcbkwwkbcwk..',
    '...kwcbbbbcw k..'.replace(' ', ''),
    '....kwccccwk....',
    '.....kbbbbk.....',
    '....kggyyggk....',
    '.....kggggk.....',
    '......kkkk......',
    '................',
    '................',
  ], { k: O, w: '#e8ffff', c: '#66f7f7', b: '#1e90b0', g: '#c78c28', y: '#ffe078' }),

  eye: makeSprite([
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkwwwwwwkk...',
    '..kwweeeeeewwk..',
    '.kwweeyyyyeewk..',
    'kwwweeykkyeewwk.',
    'kwwweeykkyeewwk.',
    '.kwweeyyyyeewk..',
    '..kwweeeeeewwk..',
    '...kkwwwwwwkk...',
    '.....kkkkkk.....',
    '......kggk......',
    '.......kk.......',
    '................',
    '................',
  ], { k: O, w: '#f0e6d2', e: '#cf2d3e', y: '#ffd966', g: '#c78c28' }),

  echo: makeSprite([
    '.....kkkkkk.....',
    '...kkppppppkk...',
    '..kppvvvvvvppk..',
    '..kpvwwwwwwvpk..',
    '..kpvwkppkwvpk..',
    '..kpvwwwwwwvpk..',
    '..kpvppffppvpk..',
    '..kppvfyyfvppk..',
    '...kppvffvppk...',
    '..kppkkppkkppk..',
    '.kppk..kk..kppk.',
    '.kkk........kkk.',
    '................',
    '................',
    '................',
    '................',
  ], { k: O, p: '#5c2e91', v: '#a66bff', w: '#f0dbff', f: '#ff6e2a', y: '#ffe078' }),

  triple: makeSprite([
    '......kkkk......',
    '....kkcwwckk....',
    '...kcwbbbbwck...',
    '..kwwbk..kbwwk..',
    '.kwwb..kk..bwwk.',
    '.kcwk.kcck.kwck.',
    'kcwwk.kwwk.kwwck',
    'kcbk..kwwk..kbck',
    '.kk...kcwk...kk.',
    '.....kkwwkk.....',
    '....kcwwwwck....',
    '...kccbbbbcck...',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
  ], { k: O, w: '#eaffff', c: '#4ce6e6', b: '#1e8aa8' }),

  frost: makeSprite([
    '.......kk.......',
    '......kwwk......',
    '..kk..kcck..kk..',
    '.kcwkkcwwckkwck.',
    '..kccwbbbwwcck..',
    '...kkbwwwwbkk...',
    'kkkkwbwccwbwkkkk',
    'kccwwbcwwcbwwcck',
    'kkkkwbwccwbwkkkk',
    '...kkbwwwwbkk...',
    '..kccwbbbwwcck..',
    '.kcwkkcwwckkwck.',
    '..kk..kcck..kk..',
    '......kwwk......',
    '.......kk.......',
    '................',
  ], { k: O, w: '#ffffff', c: '#7af2ff', b: '#2a9fd6' }),

  ricochet: SKILL_ICONS.spears,
  double_dash: SKILL_ICONS.dash,

  orb: makeSprite([
    '................',
    '......kkkk......',
    '....kkggggkk....',
    '...kgccccccgk...',
    '..kgcwwwwwwcgk..',
    '.kgcwwbbbbwwcgk.',
    '.kgcwbwwwwbwcgk.',
    '.kgcwbwwwwbwcgk.',
    '.kgcwwbbbbwwcgk.',
    '..kgcwwwwwwcgk..',
    '...kgccccccgk...',
    '....kkggggkk....',
    '......kkkk......',
    '................',
    '................',
    '................',
  ], { k: O, g: '#e5a93c', c: '#4ce6e6', b: '#2980b9', w: '#f0ffff' }),

  vamp: makeSprite([
    '............kkkk',
    '...........krrwk',
    '..........krsrwk',
    '.........krsrrk.',
    '........krsrrk..',
    '.......krsrrk...',
    '..kk..krsrrk....',
    '.kgk.krsrrk.....',
    '..kgkrsrrk......',
    '...kggsrk.......',
    '...kgggk........',
    '..krgkgk........',
    '.krr..kk........',
    '.kkk............',
    '................',
    '................',
  ], { k: O, w: '#ffd4da', r: '#7d1424', s: '#ff3856', g: '#e5a93c' }),

  bolt: makeSprite([
    '........kkkkk...',
    '.......kyyyyk...',
    '......kywwwyk...',
    '.....kywwwyk....',
    '....kywwwykkkk..',
    '...kywwwwwwwwyk.',
    '...kyyyywwwwwyk.',
    '....kkkkkywwyk..',
    '........kywyk...',
    '.......kywyk....',
    '......kywyk.....',
    '.....kyyk.......',
    '....kyyk........',
    '...kyk..........',
    '...kk...........',
    '................',
  ], { k: O, y: '#ffb703', w: '#fff8c4' }),

  shadow: makeSprite([
    '............kkkk',
    '...........kpppk',
    '..........kpwwpk',
    '.........kpvvwk.',
    '........kpvvwk..',
    '.......kpvvwk...',
    '..kk..kpvvwk....',
    '.kvk.kpvvwk.....',
    '..kvkpvvwk......',
    '...kvvpvk.......',
    '...kpppk........',
    '..kdpkpk........',
    '.kdd..kk........',
    '.kkk............',
    '................',
    '................',
  ], { k: O, d: '#231338', v: '#5e2c9e', p: '#b07aff', w: '#f5e8ff' }),

  crown: makeSprite([
    '................',
    '................',
    '.kk...kkkk...kk.',
    'kyyk.kywwyk.kyyk',
    'kgfk.kfyyfk.kfgk',
    'kggfkkfyyfkkfggk',
    'kggyyyywwyyyyggk',
    'kgggggyyyggggggk',
    'kgggrrgggrrggggk',
    'kgggrrgggrrggggk',
    'kddddggggggddddk',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
    '................',
    '................',
  ], { k: O, d: '#6e4513', g: '#d99a2e', y: '#ffe078', w: '#fffce0', f: '#ff6e2a', r: '#e03c4d' }),
  fire_step: SKILL_ICONS.nova,
  crystal_icon: CRYSTAL_SPRITE,
  slayer: SKILL_ICONS.combo,
  pouch: PICKUP_SOUL,
};

// ============================================================
// WEAPON SELECTOR ICONS (16x16)
// ============================================================
const WEAPON_ICONS = {
  sword: SKILL_ICONS.combo,
  hammer: makeSprite([
    '........kkkkkk..',
    '.......kssffssk.',
    '......ksfwwwwfsk',
    '.....ksfyyyyffsk',
    '....kdsfwwffssdk',
    '...kaakssffssk..',
    '..kaa..kkkkkk...',
    '.kaa............',
    'kggk............',
    '.kk.............',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ], { k: O, g: '#e5a93c', a: '#734424', d: '#3d394d', s: '#6c6882', f: '#ff6e2a', y: '#ffd566', w: '#fff5d1' }),
  daggers: makeSprite([
    '............kkkk',
    '...........kwwwk',
    '..........kpccwk',
    '....kk...kpvppk.',
    '...kggk.kpvvpk..',
    '....kggkdvvpk...',
    '.....kdk.kk.....',
    '..kkkk..........',
    '.kwwwk...kk.....',
    '.kccwpk.kggk....',
    '..kppvpk.kggk...',
    '..kpvvpk..kdk...',
    '...kpvvdk.......',
    '....kk..k.......',
    '................',
    '................',
  ], { k: O, g: '#c78c28', d: '#281845', v: '#6d39b8', p: '#c48aff', c: '#4ce6e6', w: '#ffffff' }),
};

export function initSprites() {
  const biomes = {};
  for (const b of BIOMES) {
    biomes[b.id] = buildBiomeTiles(b);
  }

  return {
    hero: HERO_FRAMES,
    blade: BLADE_SPRITE,
    hammer: HAMMER_SPRITE,
    dagger: DAGGER_SPRITE,
    enemies: {
      ember_mite: EMBER_MITE,
      spore_weaver: SPORE_WEAVER,
      prism_sentinel: PRISM_SENTINEL,
      bramble_golem: BRAMBLE_GOLEM,
      rift_blinker: RIFT_BLINKER,
      bell_acolyte: BELL_ACOLYTE,
      fission_ooze: FISSION_OOZE,
      mini_ooze: MINI_OOZE,
      ashen_archon: ASHEN_ARCHON,
      void_weaver: VOID_WEAVER,
      obsidian_colossus: OBSIDIAN_COLOSSUS,
    },
    brazier: BRAZIER_FRAMES,
    urn: URN_SPRITE,
    chestClosed: CHEST_CLOSED,
    chestOpen: CHEST_OPEN,
    merchant: MERCHANT_SPRITE,
    campfire: CAMPFIRE_FRAMES,
    crystal: CRYSTAL_SPRITE,
    wallBanner: WALL_BANNER,
    skullProp: SKULL_PROP,
    pickups: {
      xp: PICKUP_XP,
      heart: PICKUP_HEART,
      energy: PICKUP_ENERGY,
      soul: PICKUP_SOUL,
    },
    skills: SKILL_ICONS,
    weapons: WEAPON_ICONS,
    relics: RELIC_ICONS,
    biomes,
  };
}

export function drawSprite(ctx, sprite, x, y, opts = {}) {
  const { flip = false, flash = false, alpha = 1, scale = 1 } = opts;
  const img = flip
    ? (flash ? sprite.flipFlash : sprite.flip)
    : (flash ? sprite.flash : sprite.canvas);
  const w = sprite.w * scale;
  const h = sprite.h * scale;
  const dx = Math.round(x - w / 2);
  const dy = Math.round(y - h / 2);
  if (alpha < 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, dx, dy, w, h);
    ctx.restore();
  } else {
    ctx.drawImage(img, dx, dy, w, h);
  }
}
