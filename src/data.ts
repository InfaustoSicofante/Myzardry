// Dati di gioco: party, oggetti, abilita', mostri e mappa del piano di prova.
// Tutto originale: nomi, creature e luoghi appartengono all'ambientazione di Morvane.

export type Dice = [number, number, number]; // [quanti, facce, bonus]
export type StatKey = 'for' | 'des' | 'tem' | 'men' | 'spi' | 'fort';
export type Status = 'ok' | 'sleep' | 'dead';

export const STAT_NAMES: Record<StatKey, string> = {
  for: 'Forza', des: 'Destrezza', tem: 'Tempra', men: 'Mente', spi: 'Spirito', fort: 'Fortuna',
};

// ---- Avventuriero: un'unica classe -----------------------------------------
// Tutti i personaggi sono Avventurieri. Si distinguono per razza, caratteristiche e soprattutto
// per l'equipaggiamento: ogni oggetto insegna abilita'. Finche' l'oggetto e' indossato l'abilita' si puo'
// usare; dopo abbastanza Punti Risonanza (PR) guadagnati in battaglia diventa propria per sempre.
export const ADVENTURER = { name: 'Avventuriero', hitDie: 8, baseDef: 2, atkPerLevel: 0.75 };

// Posti dell'equipaggiamento: arma, corpo, testa e due Vestigia (accessori e Cuori di classe).
export type ItemSlot = 'arma' | 'corpo' | 'testa' | 'vestigia';
export type Slot = 'arma' | 'corpo' | 'testa' | 'v1' | 'v2';
export const SLOT_NAMES: Record<Slot, string> = { arma: 'Arma', corpo: 'Corpo', testa: 'Testa', v1: 'Vestigia I', v2: 'Vestigia II' };
export const ITEM_SLOT_NAMES: Record<ItemSlot, string> = { arma: 'Arma', corpo: 'Corpo', testa: 'Testa', vestigia: 'Vestigia' };
export const SLOTS: Slot[] = ['arma', 'corpo', 'testa', 'v1', 'v2'];
export const itemSlotOf = (sl: Slot): ItemSlot => (sl === 'v1' || sl === 'v2' ? 'vestigia' : sl);

// ---- Cuori delle classi ------------------------------------------------------
// Otto artefatti, uno per ogni classe classica del genere, da indossare nelle Vestigia.
// Chi indossa un Cuore puo' usare l'equipaggiamento riservato a quella classe e ottiene l'abilita' omonima,
// ma ne subisce i limiti finche' lo indossa. Imparata per sempre (costa molti PR), l'abilita' da' accesso
// a quell'equipaggiamento anche senza il Cuore, e senza limiti.
export const MAGIC = ['scintilla', 'sonno', 'cura', 'velo'];
export interface HeartLimits {
  bans?: string[];       // abilita' che non si possono usare
  maxBodyDef?: number;   // armatura sul corpo al massimo di questa Difesa
  noHelm?: boolean;      // niente copricapo con Difesa
  noEdge?: boolean;      // niente armi da taglio
  noRanged?: boolean;    // niente armi a distanza
  noBody?: boolean;      // niente sul corpo
}
export interface HeartDef { name: string; heart: string; needs?: [string, string]; limits: HeartLimits; limitDesc: string }
export const HEARTS: Record<string, HeartDef> = {
  guerriero: { name: 'Guerriero', heart: 'Cuore del Guerriero', limits: { bans: MAGIC }, limitDesc: 'Non può usare magie' },
  mago: { name: 'Mago', heart: 'Cuore del Mago', limits: { maxBodyDef: 1, noHelm: true }, limitDesc: 'Niente armature (corpo oltre Dif 1) né elmi' },
  sacerdote: { name: 'Sacerdote', heart: 'Cuore del Sacerdote', limits: { noEdge: true }, limitDesc: 'Niente armi da taglio' },
  ladro: { name: 'Ladro', heart: 'Cuore del Ladro', limits: { maxBodyDef: 2 }, limitDesc: 'Niente armature pesanti (corpo oltre Dif 2)' },
  saggio: { name: 'Saggio', heart: 'Cuore del Saggio', needs: ['mago', 'sacerdote'], limits: { maxBodyDef: 1, noEdge: true }, limitDesc: 'Niente armature (corpo oltre Dif 1) né armi da taglio' },
  samurai: { name: 'Samurai', heart: 'Cuore del Samurai', needs: ['guerriero', 'mago'], limits: { noRanged: true, maxBodyDef: 3 }, limitDesc: 'Niente armi a distanza né corazze oltre Dif 3' },
  paladino: { name: 'Paladino', heart: 'Cuore del Paladino', needs: ['guerriero', 'sacerdote'], limits: { noRanged: true, bans: ['critico', 'trappole'] }, limitDesc: 'Niente armi a distanza, Occhio critico né Fiuto per trappole' },
  ombra: { name: 'Ombra', heart: "Cuore dell'Ombra", needs: ['guerriero', 'ladro'], limits: { noBody: true, bans: MAGIC }, limitDesc: 'Niente sul corpo e niente magie' },
};
export const HEART_PR = 200;

export type AbilityKind = 'arte' | 'tratto';
export interface AbilityDef {
  name: string;
  kind: AbilityKind;      // arte = azione in combattimento (costa cariche), tratto = effetto passivo
  pr: number;             // Punti Risonanza per impararla per sempre
  cost?: number;          // arti: cariche; tratti: punti Vigore per tenerlo attivo
  target?: 'enemy' | 'group' | 'ally' | 'party';
  desc: string;
}

export const ABILITIES: Record<string, AbilityDef> = {
  // arti
  scintilla: { name: 'Scintilla', kind: 'arte', pr: 30, cost: 1, target: 'enemy', desc: 'Fuoco su un mostro: 2d6 + bonus MEN' },
  sonno: { name: 'Sonno', kind: 'arte', pr: 35, cost: 1, target: 'group', desc: 'Addormenta un gruppo' },
  cura: { name: 'Cura', kind: 'arte', pr: 30, cost: 1, target: 'ally', desc: 'Cura un alleato: 1d8 + 2 + bonus SPI' },
  velo: { name: 'Velo', kind: 'arte', pr: 40, cost: 1, target: 'party', desc: '+2 Difesa al party per lo scontro' },
  doppio: { name: 'Doppio fendente', kind: 'arte', pr: 35, cost: 1, target: 'enemy', desc: 'Due attacchi in mischia' },
  mirato: { name: 'Colpo mirato', kind: 'arte', pr: 30, cost: 1, target: 'enemy', desc: 'Attacco con +25% di colpire e danno ×1,5' },
  spacca: { name: 'Spaccacorazza', kind: 'arte', pr: 35, cost: 1, target: 'enemy', desc: 'Attacco che toglie 2 Difesa al gruppo' },
  // tratti
  robusto: { name: 'Robustezza', kind: 'tratto', pr: 25, cost: 2, desc: '+20% PV massimi' },
  precisione: { name: 'Precisione', kind: 'tratto', pr: 25, cost: 2, desc: '+1 Attacco' },
  critico: { name: 'Occhio critico', kind: 'tratto', pr: 40, cost: 3, desc: 'Colpi critici (danno ×2): 10% + 3% × bonus FORT' },
  risparmio: { name: 'Risparmio', kind: 'tratto', pr: 40, cost: 3, desc: '25% di non consumare la carica' },
  trappole: { name: 'Fiuto per trappole', kind: 'tratto', pr: 25, cost: 2, desc: 'Prova a evitare le trappole (DES)' },
  veglia: { name: 'Veglia', kind: 'tratto', pr: 25, cost: 2, desc: 'Immune al sonno' },
  devozione: { name: 'Devozione', kind: 'tratto', pr: 30, cost: 2, desc: 'Le cure di questo personaggio +50%' },
  fiamma: { name: 'Fiamma viva', kind: 'tratto', pr: 40, cost: 3, desc: 'Scintilla +1d6 danni' },
  tiratore: { name: 'Tiratore', kind: 'tratto', pr: 25, cost: 2, desc: '+2 danni con armi a distanza' },
  rapido: { name: 'Colpo rapido', kind: 'tratto', pr: 60, cost: 4, desc: 'Attacca due volte con l\'attacco normale' },
  pelle: { name: 'Pelle dura', kind: 'tratto', pr: 35, cost: 3, desc: 'Subisce 1 danno in meno dai colpi (minimo 1)' },
  // abilita' di classe, date dai Cuori: costano 4 Vigore e 200 PR
  guerriero: { name: 'Guerriero', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Guerriero; +2 danni in mischia' },
  mago: { name: 'Mago', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Mago; +2 cariche massime' },
  sacerdote: { name: 'Sacerdote', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Sacerdote; le cure +3 PV' },
  ladro: { name: 'Ladro', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Ladro; evita sempre le trappole, +25% oro' },
  saggio: { name: 'Saggio', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Saggio; +50% Punti Risonanza' },
  samurai: { name: 'Samurai', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Samurai; +10% di critico' },
  paladino: { name: 'Paladino', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Paladino; +1 Difesa a tutto il party' },
  ombra: { name: 'Ombra', kind: 'tratto', pr: 200, cost: 4, desc: 'Equipaggiamento da Ombra; a mani nude 2d4, +3 Difesa senza armatura' },
};

/** Sinergie: due abilita' attive insieme sullo stesso personaggio sbloccano un effetto in piu'. */
export interface SynergyDef { name: string; needs: [string, string]; desc: string }
export const SYNERGIES: Record<string, SynergyDef> = {
  brace: { name: 'Brace ardente', needs: ['scintilla', 'fiamma'], desc: 'Scintilla brucia anche il resto del gruppo (1d6)' },
  manoferma: { name: 'Mano ferma', needs: ['mirato', 'critico'], desc: 'I critici fanno danno ×3' },
  bastione: { name: 'Bastione', needs: ['velo', 'pelle'], desc: 'Velo dà +3 Difesa invece di +2' },
  ninna: { name: 'Ninna nanna', needs: ['sonno', 'veglia'], desc: 'Sonno ha +15% di riuscita' },
  pellegrino: { name: 'Mani sante', needs: ['cura', 'robusto'], desc: 'Cura sveglia il bersaglio e cura +2' },
  turbine: { name: 'Turbine', needs: ['doppio', 'rapido'], desc: 'Doppio fendente diventa triplo' },
};

export interface ItemDef {
  name: string;
  slot: ItemSlot;
  edge?: boolean;      // arma da taglio
  dmg?: Dice;          // armi
  ranged?: boolean;    // armi a distanza: si usano anche dalla seconda fila
  def?: number;        // protezioni
  atk?: number;
  abilities: string[];
  price: number;       // prezzo in bottega (si rivende a meta')
  shop?: boolean;
  req?: string;        // classe richiesta: serve il suo Cuore o l'abilita' di classe attiva
}

export const ITEMS: Record<string, ItemDef> = {
  ascia: { name: 'Ascia da minatore', slot: 'arma', edge: true, dmg: [1, 8, 0], abilities: ['spacca'], price: 60, shop: true },
  spada: { name: 'Spada corta', slot: 'arma', edge: true, dmg: [1, 6, 1], abilities: ['doppio'], price: 60, shop: true },
  pugnale: { name: 'Pugnale ricurvo', slot: 'arma', edge: true, dmg: [1, 4, 1], atk: 1, abilities: ['mirato', 'critico'], price: 70, shop: true },
  mazza: { name: 'Mazza votiva', slot: 'arma', dmg: [1, 6, 0], abilities: ['cura', 'devozione'], price: 70, shop: true },
  bastone: { name: 'Bastone di brace', slot: 'arma', dmg: [1, 4, 0], abilities: ['scintilla', 'risparmio'], price: 70, shop: true },
  fionda: { name: 'Fionda', slot: 'arma', dmg: [1, 4, 0], ranged: true, abilities: ['tiratore'], price: 40, shop: true },
  arco: { name: 'Arco corto', slot: 'arma', dmg: [1, 6, 0], ranged: true, abilities: ['mirato'], price: 110, shop: true },
  lama: { name: 'Lama del Pozzo', slot: 'arma', edge: true, dmg: [1, 8, 2], abilities: ['rapido', 'doppio'], price: 300 },
  cuoio: { name: 'Cotta di cuoio', slot: 'corpo', def: 2, abilities: ['robusto'], price: 50, shop: true },
  giaco: { name: 'Giaco leggero', slot: 'corpo', def: 1, abilities: ['trappole'], price: 40, shop: true },
  tunica: { name: 'Tunica del pellegrino', slot: 'corpo', def: 1, abilities: ['velo'], price: 80, shop: true },
  mantello: { name: 'Mantello grigio', slot: 'corpo', def: 1, abilities: [], price: 20, shop: true },
  elmo: { name: 'Elmo di ferro', slot: 'testa', def: 1, abilities: ['pelle'], price: 90, shop: true },
  cappuccio: { name: 'Cappuccio di feltro', slot: 'testa', abilities: ['veglia'], price: 50, shop: true },
  ciondolo: { name: 'Ciondolo di falena', slot: 'vestigia', abilities: ['sonno', 'veglia'], price: 90, shop: true },
  anello: { name: 'Anello di brace', slot: 'vestigia', abilities: ['fiamma'], price: 110, shop: true },
  guanti: { name: 'Guanti del minatore', slot: 'vestigia', atk: 1, abilities: ['precisione'], price: 70, shop: true },
  lanterna: { name: 'Lanterna cieca', slot: 'vestigia', abilities: ['trappole'], price: 40, shop: true },
  // equipaggiamento di classe
  spadone: { name: 'Spadone', slot: 'arma', edge: true, dmg: [2, 6, 0], abilities: ['spacca', 'rapido'], price: 220, shop: true, req: 'guerriero' },
  piastre: { name: 'Corazza a piastre', slot: 'corpo', def: 4, abilities: ['pelle', 'robusto'], price: 240, shop: true, req: 'guerriero' },
  verga: { name: 'Verga di cristallo', slot: 'arma', dmg: [1, 4, 0], abilities: ['scintilla', 'fiamma'], price: 200, shop: true, req: 'mago' },
  veste: { name: 'Veste stellata', slot: 'corpo', def: 1, abilities: ['risparmio', 'sonno'], price: 200, shop: true, req: 'mago' },
  martello: { name: 'Martello consacrato', slot: 'arma', dmg: [1, 8, 0], abilities: ['cura', 'velo'], price: 200, shop: true, req: 'sacerdote' },
  mitra: { name: "Mitra d'argento", slot: 'testa', def: 1, abilities: ['devozione', 'veglia'], price: 160, shop: true, req: 'sacerdote' },
  stiletti: { name: 'Stiletti gemelli', slot: 'arma', edge: true, dmg: [1, 4, 2], atk: 2, abilities: ['doppio', 'critico'], price: 200, shop: true, req: 'ladro' },
  ombra: { name: "Mantello d'ombra", slot: 'corpo', def: 2, abilities: ['trappole', 'mirato'], price: 160, shop: true, req: 'ladro' },
  scettro: { name: 'Scettro del Saggio', slot: 'arma', dmg: [1, 6, 0], abilities: ['sonno', 'cura'], price: 220, shop: true, req: 'saggio' },
  sapere: { name: 'Anello del sapere', slot: 'vestigia', atk: 1, abilities: ['precisione', 'risparmio'], price: 180, shop: true, req: 'saggio' },
  katana: { name: 'Lama curva', slot: 'arma', edge: true, dmg: [1, 10, 0], abilities: ['mirato', 'critico'], price: 240, shop: true, req: 'samurai' },
  kabuto: { name: 'Elmo a corna', slot: 'testa', def: 2, abilities: ['veglia', 'pelle'], price: 180, shop: true, req: 'samurai' },
  regale: { name: 'Spada regale', slot: 'arma', edge: true, dmg: [1, 8, 1], abilities: ['doppio', 'cura'], price: 240, shop: true, req: 'paladino' },
  usbergo: { name: 'Usbergo del Paladino', slot: 'corpo', def: 3, abilities: ['velo', 'robusto'], price: 240, shop: true, req: 'paladino' },
  stelle: { name: 'Stelle da lancio', slot: 'arma', dmg: [1, 6, 0], ranged: true, abilities: ['mirato', 'tiratore'], price: 180, shop: true, req: 'ombra' },
  fascia: { name: 'Fascia nera', slot: 'testa', abilities: ['rapido', 'veglia'], price: 200, shop: true, req: 'ombra' },
};
// i Cuori: si trovano (il Custode ne lascia uno) o si comprano a caro prezzo
for (const [id, h] of Object.entries(HEARTS)) {
  ITEMS[`cuore_${id}`] = { name: h.heart, slot: 'vestigia', abilities: [id], price: h.needs ? 600 : 400, shop: true };
}

export interface Character {
  name: string;
  race: string;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;       // PV di base, senza Robustezza (vedi rules.maxHp)
  stats: Record<StatKey, number>;
  charges: number;
  status: Status;
  equip: Record<Slot, string | null>;
  pr: Record<string, number>;   // Punti Risonanza accumulati per abilita'
  mastered: string[];            // abilita' imparate per sempre
  traits: string[];              // tratti tenuti attivi (costano Vigore)
}

export const statBonus = (v: number) => Math.floor((v - 10) / 3);

export function makeParty(): Character[] {
  const c = (
    name: string, race: string, hp: number, s: [number, number, number, number, number, number],
    eq: Partial<Record<Slot, string>>, traits: string[],
  ): Character => ({
    name, race, level: 1, xp: 0, hp, maxHp: hp,
    stats: { for: s[0], des: s[1], tem: s[2], men: s[3], spi: s[4], fort: s[5] },
    charges: 0, status: 'ok',
    equip: { arma: eq.arma ?? null, corpo: eq.corpo ?? null, testa: eq.testa ?? null, v1: eq.v1 ?? null, v2: eq.v2 ?? null },
    pr: {}, mastered: [], traits,
  });
  return [
    c('Brann', 'Ferrigno', 13, [16, 10, 16, 7, 9, 9], { arma: 'ascia', corpo: 'cuoio' }, ['robusto']),
    c('Ilsa', 'Umana', 11, [15, 12, 13, 10, 10, 11], { arma: 'spada', corpo: 'cuoio' }, ['robusto']),
    c('Corvo', 'Lucigno', 8, [10, 17, 10, 11, 9, 16], { arma: 'pugnale', corpo: 'giaco', v1: 'lanterna' }, ['critico']),
    c('Odo', 'Cineride', 9, [12, 9, 12, 10, 16, 8], { arma: 'mazza', corpo: 'tunica' }, ['devozione']),
    c('Maelis', 'Silvana', 6, [8, 13, 8, 17, 11, 10], { arma: 'bastone', corpo: 'mantello' }, ['risparmio']),
    c('Tessa', 'Silvana', 6, [8, 14, 9, 16, 10, 12], { arma: 'fionda', corpo: 'mantello', v1: 'ciondolo' }, ['tiratore']),
  ];
}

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
  pr?: number; // Punti Risonanza dati a fine scontro (default: livello × 2)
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
    hp: [1, 1, 64], def: 5, atk: 5, dmg: [2, 6, 0], attacks: 2, xp: 400, gold: [10, 10, 100], count: [1, 1], level: 6, pr: 20,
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
