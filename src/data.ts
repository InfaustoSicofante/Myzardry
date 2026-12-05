// Dati di gioco: party, classi, magie, mostri e mappa del piano di prova.
// Tutto originale: nomi, creature e luoghi appartengono all'ambientazione di Morvane.

export type Dice = [number, number, number]; // [quanti, facce, bonus]
export type StatKey = 'for' | 'des' | 'tem' | 'men' | 'spi' | 'fort';
export type Status = 'ok' | 'sleep' | 'dead';

export const STAT_NAMES: Record<StatKey, string> = {
  for: 'Forza', des: 'Destrezza', tem: 'Tempra', men: 'Mente', spi: 'Spirito', fort: 'Fortuna',
};

export interface ClassDef {
  name: string;
  hitDie: number;
  baseDef: number;
  atkPerLevel: number;
  spells: string[];
  baseCharges: number;
}

export const CLASSES: Record<string, ClassDef> = {
  guerriero: { name: 'Guerriero', hitDie: 10, baseDef: 4, atkPerLevel: 1, spells: [], baseCharges: 0 },
  ladro: { name: 'Ladro', hitDie: 6, baseDef: 3, atkPerLevel: 0.75, spells: [], baseCharges: 0 },
  sacerdote: { name: 'Sacerdote', hitDie: 8, baseDef: 3, atkPerLevel: 0.6, spells: ['cura', 'velo'], baseCharges: 4 },
  arcanista: { name: 'Arcanista', hitDie: 4, baseDef: 1, atkPerLevel: 0.4, spells: ['scintilla', 'sonno'], baseCharges: 4 },
};

export interface Character {
  name: string;
  race: string;
  cls: keyof typeof CLASSES;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  stats: Record<StatKey, number>;
  charges: number;
  maxCharges: number;
  status: Status;
  weapon: { name: string; dmg: Dice };
  armorDef: number;
}

export function makeParty(): Character[] {
  const c = (
    name: string, race: string, cls: keyof typeof CLASSES, hp: number,
    s: [number, number, number, number, number, number], weapon: string, dmg: Dice, armorDef: number,
  ): Character => ({
    name, race, cls, level: 1, xp: 0, hp, maxHp: hp,
    stats: { for: s[0], des: s[1], tem: s[2], men: s[3], spi: s[4], fort: s[5] },
    charges: CLASSES[cls].baseCharges, maxCharges: CLASSES[cls].baseCharges,
    status: 'ok', weapon: { name: weapon, dmg }, armorDef,
  });
  return [
    c('Brann', 'Ferrigno', 'guerriero', 14, [16, 10, 16, 7, 9, 9], 'Ascia da minatore', [1, 8, 0], 2),
    c('Ilsa', 'Umana', 'guerriero', 12, [15, 12, 13, 10, 10, 11], 'Spada corta', [1, 6, 1], 2),
    c('Corvo', 'Lucigno', 'ladro', 8, [10, 17, 10, 11, 9, 16], 'Pugnale ricurvo', [1, 4, 1], 1),
    c('Odo', 'Cineride', 'sacerdote', 9, [12, 9, 12, 10, 16, 8], 'Mazza di ferro', [1, 6, 0], 1),
    c('Maelis', 'Silvana', 'arcanista', 5, [8, 13, 8, 17, 11, 10], 'Bastone', [1, 4, 0], 0),
    c('Tessa', 'Silvana', 'arcanista', 5, [8, 14, 9, 16, 10, 12], 'Fionda', [1, 4, 0], 0),
  ];
}

export const statBonus = (v: number) => Math.floor((v - 10) / 3);

export interface SpellDef {
  name: string;
  school: 'Arcana' | 'Sacra';
  target: 'enemy' | 'group' | 'ally' | 'party';
  desc: string;
}

export const SPELLS: Record<string, SpellDef> = {
  scintilla: { name: 'Scintilla', school: 'Arcana', target: 'enemy', desc: 'Fuoco su un mostro (2d6)' },
  sonno: { name: 'Sonno', school: 'Arcana', target: 'group', desc: 'Addormenta un gruppo' },
  cura: { name: 'Cura', school: 'Sacra', target: 'ally', desc: 'Cura un alleato (1d8+2)' },
  velo: { name: 'Velo', school: 'Sacra', target: 'party', desc: '+2 Difesa al party per lo scontro' },
};

export interface MonsterDef {
  id: string;
  name: string;
  plural: string;
  unknownName: string;
  hp: Dice;
  def: number;
  atk: number;
  dmg: Dice;
  attacks: number;
  xp: number;
  gold: Dice;
  count: [number, number];
  level: number;
  ability?: 'sleep' | 'boss';
}

export const MONSTERS: Record<string, MonsterDef> = {
  guscio: {
    id: 'guscio', name: 'Guscio di Brace', plural: 'Gusci di Brace', unknownName: 'cosa corazzata',
    hp: [2, 6, 1], def: 4, atk: 2, dmg: [1, 4, 0], attacks: 1, xp: 18, gold: [2, 6, 0], count: [2, 4], level: 1,
  },
  minatore: {
    id: 'minatore', name: 'Minatore Svuotato', plural: 'Minatori Svuotati', unknownName: 'figura curva',
    hp: [3, 6, 0], def: 2, atk: 3, dmg: [1, 6, 0], attacks: 1, xp: 26, gold: [3, 8, 0], count: [1, 3], level: 2,
  },
  falena: {
    id: 'falena', name: 'Falena Verdastra', plural: 'Falene Verdastre', unknownName: 'ali luminose',
    hp: [1, 8, 0], def: 5, atk: 1, dmg: [1, 3, 0], attacks: 1, xp: 22, gold: [1, 4, 0], count: [2, 4], level: 1,
    ability: 'sleep',
  },
  mastino: {
    id: 'mastino', name: 'Mastino di Selce', plural: 'Mastini di Selce', unknownName: 'bestia di pietra',
    hp: [4, 6, 2], def: 3, atk: 4, dmg: [1, 8, 0], attacks: 1, xp: 40, gold: [0, 1, 0], count: [1, 2], level: 3,
  },
  custode: {
    id: 'custode', name: "Custode dell'Astrolabio", plural: "Custode dell'Astrolabio", unknownName: 'colosso di ottone',
    hp: [1, 1, 64], def: 5, atk: 5, dmg: [2, 6, 0], attacks: 2, xp: 400, gold: [10, 10, 100], count: [1, 1], level: 6,
    ability: 'boss',
  },
};

export const RANDOM_TABLE = ['guscio', 'guscio', 'minatore', 'falena', 'falena', 'mastino'];

// Legenda: # muro, . pavimento, < scale per la citta, D porta, T trappola, C scrigno, B guardiano,
// \\ e / corridoi diagonali (vedi grid.ts)
export const FLOOR1 = [
  '################',
  '#<..#......#..C#',
  '#.#.#.####.#.###',
  '#.#...#..#.#...#',
  '#.###D#..#.###.#',
  '#...#.#..D.....#',
  '###.#.####.#####',
  '#...#......#..B#',
  '#.#.######.#D#.#',
  '#.#....#..T#.#.#',
  '#.#####\\####.#.#',
  '#.....##\\#...#.#',
  '#.###.###\\####.#',
  '#.#C..####.....#',
  '#.############.#',
  '################',
];

export const START = { x: 1, y: 1, dir: 4 }; // direzioni a 8 passi: 4 = sud

export function xpForLevel(level: number) {
  // esperienza totale necessaria per raggiungere `level`
  return Math.round(100 * Math.pow(level - 1, 1.6));
}
