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

// Posti dell'equipaggiamento: arma, corpo, testa e due accessori. I reliquiari si portano come accessori.
// Le Vestigia di classe non si indossano da sole: si incastonano per sempre in un reliquiario.
export type ItemSlot = 'arma' | 'corpo' | 'testa' | 'acc' | 'vestigia';
export type Slot = 'arma' | 'corpo' | 'testa' | 'v1' | 'v2';
export const SLOT_NAMES: Record<Slot, string> = { arma: 'Arma', corpo: 'Corpo', testa: 'Testa', v1: 'Accessorio I', v2: 'Accessorio II' };
export const ITEM_SLOT_NAMES: Record<ItemSlot, string> = { arma: 'Arma', corpo: 'Corpo', testa: 'Testa', acc: 'Accessorio', vestigia: 'Vestigia (va in un reliquiario)' };
export const SLOTS: Slot[] = ['arma', 'corpo', 'testa', 'v1', 'v2'];
export const itemSlotOf = (sl: Slot): ItemSlot => (sl === 'v1' || sl === 'v2' ? 'acc' : sl);

// ---- Reliquiari ----------------------------------------------------------------
// Contengono le Vestigia. Una Vestigia incastonata non si toglie piu'. Pieno, il reliquiario da' un effetto
// in piu' che non e' un'abilita' e non si impara.
export interface RelicBonus { hp?: number; atk?: number; def?: number; charges?: number }
export interface ReliquaryDef { sockets: number; full: RelicBonus; fullDesc: string }

// ---- Vestigia delle classi ---------------------------------------------------
// Otto Vestigia, una per ogni classe classica del genere, da incastonare in un reliquiario.
// Chi porta una Vestigia puo' usare l'equipaggiamento riservato a quella classe e ottiene l'abilita' omonima,
// ma ne subisce i limiti finche' lo indossa. Imparata per sempre (costa molti PR), l'abilita' da' accesso
// a quell'equipaggiamento anche senza la Vestigia, e senza limiti.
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
  guerriero: { name: 'Guerriero', heart: 'Vestigia del Guerriero', limits: { bans: MAGIC }, limitDesc: 'Non può usare magie' },
  mago: { name: 'Mago', heart: 'Vestigia del Mago', limits: { maxBodyDef: 1, noHelm: true }, limitDesc: 'Niente armature (corpo oltre Dif 1) né elmi' },
  sacerdote: { name: 'Sacerdote', heart: 'Vestigia del Sacerdote', limits: { noEdge: true }, limitDesc: 'Niente armi da taglio' },
  ladro: { name: 'Ladro', heart: 'Vestigia del Ladro', limits: { maxBodyDef: 2 }, limitDesc: 'Niente armature pesanti (corpo oltre Dif 2)' },
  saggio: { name: 'Saggio', heart: 'Vestigia del Saggio', needs: ['mago', 'sacerdote'], limits: { maxBodyDef: 1, noEdge: true }, limitDesc: 'Niente armature (corpo oltre Dif 1) né armi da taglio' },
  samurai: { name: 'Samurai', heart: 'Vestigia del Samurai', needs: ['guerriero', 'mago'], limits: { noRanged: true, maxBodyDef: 3 }, limitDesc: 'Niente armi a distanza né corazze oltre Dif 3' },
  paladino: { name: 'Paladino', heart: 'Vestigia del Paladino', needs: ['guerriero', 'sacerdote'], limits: { noRanged: true, bans: ['critico', 'trappole'] }, limitDesc: 'Niente armi a distanza, Occhio critico né Fiuto per trappole' },
  ombra: { name: 'Ombra', heart: "Vestigia dell'Ombra", needs: ['guerriero', 'ladro'], limits: { noBody: true, bans: MAGIC }, limitDesc: 'Niente sul corpo e niente magie' },
};
export const HEART_PR = 200;

export type AbilityKind = 'arte' | 'tratto';
export interface AbilityDef {
  name: string;
  kind: AbilityKind;      // 'arte' = abilita' (azione in combattimento, costa cariche), 'tratto' = effetto passivo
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
  // abilita' di classe, date dalle Vestigia: costano 4 Vigore e 200 PR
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
  req?: string;        // classe richiesta: serve la sua Vestigia o l'abilita' di classe attiva
  reliquary?: ReliquaryDef;
  grants?: string[];   // oggetti di classe che si possono indossare finche' questo e' portato (Medaglie)
  limits?: HeartLimits; // limiti all'equipaggiamento finche' e' portato (Medaglie)
  limitDesc?: string;
  unsellable?: boolean; // non si vende in bottega (le Vestigia)
  device?: { charges: number; spells: string[] }; // oggetto a cariche proprie: lancia queste abilita' anche senza Vestigia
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
  ciondolo: { name: 'Ciondolo di falena', slot: 'acc', abilities: ['sonno', 'veglia'], price: 90, shop: true },
  anello: { name: 'Anello di brace', slot: 'acc', abilities: ['fiamma'], price: 110, shop: true },
  guanti: { name: 'Guanti del minatore', slot: 'acc', atk: 1, abilities: ['precisione'], price: 70, shop: true },
  lanterna: { name: 'Lanterna cieca', slot: 'acc', abilities: ['trappole'], price: 40, shop: true },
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
  sapere: { name: 'Anello del sapere', slot: 'acc', atk: 1, abilities: ['precisione', 'risparmio'], price: 180, shop: true, req: 'saggio' },
  katana: { name: 'Lama curva', slot: 'arma', edge: true, dmg: [1, 10, 0], abilities: ['mirato', 'critico'], price: 240, shop: true, req: 'samurai' },
  kabuto: { name: 'Elmo a corna', slot: 'testa', def: 2, abilities: ['veglia', 'pelle'], price: 180, shop: true, req: 'samurai' },
  regale: { name: 'Spada regale', slot: 'arma', edge: true, dmg: [1, 8, 1], abilities: ['doppio', 'cura'], price: 240, shop: true, req: 'paladino' },
  usbergo: { name: 'Usbergo del Paladino', slot: 'corpo', def: 3, abilities: ['velo', 'robusto'], price: 240, shop: true, req: 'paladino' },
  stelle: { name: 'Stelle da lancio', slot: 'arma', dmg: [1, 6, 0], ranged: true, abilities: ['mirato', 'tiratore'], price: 180, shop: true, req: 'ombra' },
  fascia: { name: 'Fascia nera', slot: 'testa', abilities: ['rapido', 'veglia'], price: 200, shop: true, req: 'ombra' },
  // equipaggiamento di classe aggiuntivo (rispetta i limiti della Vestigia della classe)
  lancia: { name: 'Lancia da guardia', slot: 'arma', dmg: [1, 8, 1], abilities: ['mirato', 'robusto'], price: 240, shop: true, req: 'guerriero' },
  mazzaferro: { name: 'Mazza ferrata', slot: 'arma', dmg: [1, 10, 0], abilities: ['spacca', 'pelle'], price: 230, shop: true, req: 'guerriero' },
  maglia: { name: 'Cotta di maglia', slot: 'corpo', def: 3, abilities: ['robusto'], price: 180, shop: true, req: 'guerriero' },
  elmochiuso: { name: 'Elmo chiuso', slot: 'testa', def: 2, abilities: ['pelle', 'veglia'], price: 180, shop: true, req: 'guerriero' },
  bracciali: { name: 'Bracciali da duello', slot: 'acc', def: 1, atk: 1, abilities: ['doppio'], price: 160, shop: true, req: 'guerriero' },
  bastonerune: { name: 'Bastone delle rune', slot: 'arma', dmg: [1, 6, 0], abilities: ['fiamma', 'risparmio'], price: 230, shop: true, req: 'mago' },
  manto: { name: 'Manto arcano', slot: 'corpo', def: 1, abilities: ['velo', 'risparmio'], price: 210, shop: true, req: 'mago' },
  cappello: { name: 'Cappello a punta', slot: 'testa', abilities: ['risparmio', 'veglia'], price: 150, shop: true, req: 'mago' },
  grimorio: { name: 'Grimorio cinereo', slot: 'acc', abilities: ['sonno', 'fiamma'], price: 200, shop: true, req: 'mago' },
  flagello: { name: 'Flagello votivo', slot: 'arma', dmg: [1, 6, 1], abilities: ['spacca', 'devozione'], price: 200, shop: true, req: 'sacerdote' },
  pastorale: { name: 'Pastorale', slot: 'arma', dmg: [1, 6, 0], abilities: ['cura', 'veglia'], price: 190, shop: true, req: 'sacerdote' },
  benedetta: { name: 'Cotta benedetta', slot: 'corpo', def: 3, abilities: ['velo', 'robusto'], price: 230, shop: true, req: 'sacerdote' },
  cuffia: { name: 'Cuffia di maglia', slot: 'testa', def: 1, abilities: ['pelle', 'devozione'], price: 150, shop: true, req: 'sacerdote' },
  rosario: { name: "Rosario d'osso", slot: 'acc', abilities: ['cura', 'devozione'], price: 170, shop: true, req: 'sacerdote' },
  balestra: { name: 'Balestra leggera', slot: 'arma', dmg: [1, 8, 0], ranged: true, abilities: ['mirato', 'tiratore'], price: 220, shop: true, req: 'ladro' },
  coltelli: { name: 'Coltelli da lancio', slot: 'arma', dmg: [1, 4, 1], ranged: true, abilities: ['critico', 'tiratore'], price: 170, shop: true, req: 'ladro' },
  rinforzato: { name: 'Cuoio rinforzato', slot: 'corpo', def: 2, abilities: ['trappole', 'robusto'], price: 170, shop: true, req: 'ladro' },
  maschera: { name: 'Maschera di velluto', slot: 'testa', abilities: ['critico', 'veglia'], price: 160, shop: true, req: 'ladro' },
  grimaldelli: { name: "Grimaldelli d'argento", slot: 'acc', abilities: ['trappole', 'precisione'], price: 140, shop: true, req: 'ladro' },
  giudizio: { name: 'Bastone del giudizio', slot: 'arma', dmg: [1, 6, 1], abilities: ['velo', 'fiamma'], price: 260, shop: true, req: 'saggio' },
  stola: { name: 'Stola del Saggio', slot: 'corpo', def: 1, abilities: ['devozione', 'risparmio'], price: 230, shop: true, req: 'saggio' },
  gemella: { name: 'Lama corta gemella', slot: 'arma', edge: true, dmg: [1, 6, 1], abilities: ['doppio', 'rapido'], price: 260, shop: true, req: 'samurai' },
  laccata: { name: 'Corazza laccata', slot: 'corpo', def: 3, abilities: ['pelle', 'precisione'], price: 260, shop: true, req: 'samurai' },
  giuramento: { name: 'Martello del giuramento', slot: 'arma', dmg: [1, 10, 0], abilities: ['spacca', 'cura'], price: 270, shop: true, req: 'paladino' },
  crestato: { name: 'Elmo crestato', slot: 'testa', def: 2, abilities: ['velo', 'veglia'], price: 220, shop: true, req: 'paladino' },
  artigli: { name: 'Artigli di ferro', slot: 'arma', edge: true, dmg: [1, 6, 1], abilities: ['critico', 'rapido'], price: 250, shop: true, req: 'ombra' },
  silente: { name: 'Cappuccio silente', slot: 'testa', def: 1, abilities: ['trappole', 'critico'], price: 200, shop: true, req: 'ombra' },
};
// le Vestigia: le quattro base dai boss dell'Atrio, le avanzate dalle Vestigia Antiche del Sacrario.
// Non si comprano e non si vendono (gli id restano cuore_* per i salvataggi).
for (const [id, h] of Object.entries(HEARTS)) {
  ITEMS[`cuore_${id}`] = { name: h.heart, slot: 'vestigia', abilities: [id], price: 0, shop: false, unsellable: true };
}
// Medaglie di classe (economiche, per l'inizio del gioco prima delle Vestigia): una parte di cio' che dona la Vestigia,
// solo come equipaggiamento. Ognuna permette un'arma e un'armatura della sua classe e, finche' e' portata, vieta
// l'equipaggiamento che la classe non usa. Nessuna abilita'.
export const MEDALS: Record<string, { name: string; grants: [string, string]; limits: HeartLimits; limitDesc: string }> = { // solo le quattro classi base
  guerriero: { name: 'Medaglia al Valore', grants: ['lancia', 'maglia'], limits: { noRanged: true }, limitDesc: 'Niente armi a distanza' },
  mago: { name: 'Medaglia del Sapere', grants: ['bastonerune', 'manto'], limits: { maxBodyDef: 1, noHelm: true }, limitDesc: 'Niente armature (corpo oltre Dif 1) né elmi' },
  sacerdote: { name: 'Medaglia Sacra', grants: ['flagello', 'benedetta'], limits: { noEdge: true }, limitDesc: 'Niente armi da taglio' },
  ladro: { name: 'Medaglia Annerita', grants: ['coltelli', 'rinforzato'], limits: { maxBodyDef: 2 }, limitDesc: 'Niente armature pesanti (corpo oltre Dif 2)' },
};
for (const [cls, m] of Object.entries(MEDALS)) {
  ITEMS[`medaglia_${cls}`] = { name: m.name, slot: 'acc', abilities: [], grants: [...m.grants], limits: m.limits, limitDesc: m.limitDesc, price: 50, shop: true };
}
// In bottega, tra gli oggetti di classe, si vendono solo quelli che una Medaglia permette di indossare;
// gli altri restano legati alle Vestigia e non si comprano.
const MEDAL_GEAR = new Set(Object.values(MEDALS).flatMap(m => m.grants));
for (const [id, it] of Object.entries(ITEMS)) if (it.req && !MEDAL_GEAR.has(id)) it.shop = false;
// Gli oggetti di classe che non si comprano si trovano come bottino dei nemici (non dei boss).
// VALORI PROVVISORI: probabilita' per vittoria = base + perLevel x livello del mostro piu' forte;
// gli oggetti delle classi d'elite cadono solo dal piano eliteFromFloor in giu' (1 = Sacrario).
export const CLASS_DROP = { base: 5, perLevel: 2, eliteFromFloor: 1 };
export const DROPPABLE = Object.keys(ITEMS).filter(id => ITEMS[id].req && !ITEMS[id].shop);
// Lume votivo (confermato l'11 dicembre): oggetto unico del party, portato come accessorio, donato dalla guida del tutorial. Ha cariche sue
// (non quelle del personaggio) e lancia Cura e Scintilla anche senza Vestigia; si ricarica ai bracieri votivi
// ('R' nelle mappe), ognuno una volta sola finche' il party non riposa alla locanda.
/** Gesso del cartografo: consumabile che fissa sulla mappa generale cio' che l'automappa mostra (prezzo e dotazione provvisori). */
export const GESSO = { name: 'Gesso del cartografo', price: 10, start: 2 };
/** L'automappa ricorda solo le celle entro questa distanza dal party (provvisorio). */
export const MAP_RADIUS = 4;
export const LUME = 'lume';
ITEMS[LUME] = { name: 'Lume votivo', slot: 'acc', abilities: [], price: 0, unsellable: true, device: { charges: 4, spells: ['cura', 'scintilla'] } };
Object.assign(ITEMS, {
  rel_legno: { name: 'Reliquiario di legno', slot: 'acc', abilities: [], price: 120, shop: true,
    reliquary: { sockets: 1, full: { hp: 4 }, fullDesc: '+4 PV massimi' } },
  rel_ottone: { name: 'Reliquiario di ottone', slot: 'acc', abilities: [], price: 300, shop: true,
    reliquary: { sockets: 2, full: { atk: 1 }, fullDesc: '+1 Attacco' } },
  rel_ossidiana: { name: "Reliquiario d'ossidiana", slot: 'acc', abilities: [], price: 400,
    reliquary: { sockets: 1, full: { def: 2 }, fullDesc: '+2 Difesa' } },
  rel_argento: { name: "Reliquiario d'argento", slot: 'acc', abilities: [], price: 600,
    reliquary: { sockets: 2, full: { charges: 2, def: 1 }, fullDesc: '+2 cariche massime e +1 Difesa' } },
} as Record<string, ItemDef>);

/** Un reliquiario con Vestigia dentro e' un id composto: "rel_ottone|cuore_guerriero,cuore_mago". */
export function itemDef(id: string): ItemDef {
  const [base, inside] = id.split('|');
  const d = ITEMS[base];
  if (!inside || !d.reliquary) return d;
  const hearts = inside.split(',');
  return { ...d, name: `${d.name} (${hearts.map(h => HEARTS[ITEMS[h].abilities[0]].name).join(', ')})`,
    abilities: hearts.map(h => ITEMS[h].abilities[0]) };
}
export const relicContents = (id: string) => (id.split('|')[1]?.split(',').filter(Boolean) ?? []);
export const relicBase = (id: string) => id.split('|')[0];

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

export interface BossSpecial { every: number; kind: 'aoe' | 'front' | 'back' | 'heal'; dice: Dice; text: string }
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
  sprite?: string;        // immagine di un altro mostro (finche' non c'e' la sua)
  tint?: number;          // tinta dell'immagine
  special?: BossSpecial;  // mossa speciale ogni N turni
  weakMagic?: boolean;    // Scintilla fa danno ×1,5
  drop?: string;          // oggetto lasciato alla sconfitta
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
    ability: 'boss', drop: 'rel_argento',
    special: { every: 3, kind: 'aoe', dice: [1, 6, 1], text: 'scatena un lampo verde!' },
  },
  // le quattro Vestigia dell'Atrio: incarnazioni delle classi base
  vguerriero: {
    id: 'vguerriero', name: 'Vestigia del Guerriero', plural: 'Vestigia del Guerriero', unknownName: 'armatura vuota',
    hp: [1, 1, 40], def: 4, atk: 5, dmg: [1, 8, 1], attacks: 2, xp: 150, gold: [5, 10, 20], count: [1, 1], level: 4, pr: 12,
    ability: 'boss', sprite: 'minatore', tint: 0xff9a7a, drop: 'cuore_guerriero',
    special: { every: 3, kind: 'front', dice: [1, 6, 0], text: 'compie un fendente circolare!' },
  },
  vmago: {
    id: 'vmago', name: 'Vestigia del Mago', plural: 'Vestigia del Mago', unknownName: 'veste fluttuante',
    hp: [1, 1, 28], def: 8, atk: 3, dmg: [1, 4, 0], attacks: 1, xp: 150, gold: [5, 10, 20], count: [1, 1], level: 4, pr: 12,
    ability: 'boss', sprite: 'falena', tint: 0xa89aff, drop: 'cuore_mago', weakMagic: true,
    special: { every: 2, kind: 'aoe', dice: [1, 6, 0], text: 'evoca una pioggia di scintille!' },
  },
  vsacerdote: {
    id: 'vsacerdote', name: 'Vestigia del Sacerdote', plural: 'Vestigia del Sacerdote', unknownName: 'statua orante',
    hp: [1, 1, 36], def: 5, atk: 3, dmg: [1, 6, 0], attacks: 1, xp: 150, gold: [5, 10, 20], count: [1, 1], level: 4, pr: 12,
    ability: 'boss', sprite: 'custode', tint: 0xfff0a0, drop: 'cuore_sacerdote',
    special: { every: 3, kind: 'heal', dice: [2, 6, 2], text: 'intona una litania e si risana.' },
  },
  vladro: {
    id: 'vladro', name: 'Vestigia del Ladro', plural: 'Vestigia del Ladro', unknownName: 'ombra acquattata',
    hp: [1, 1, 30], def: 7, atk: 5, dmg: [1, 6, 0], attacks: 2, xp: 150, gold: [5, 10, 20], count: [1, 1], level: 4, pr: 12,
    ability: 'boss', sprite: 'mastino', tint: 0x8a8ad0, drop: 'cuore_ladro',
    special: { every: 3, kind: 'back', dice: [1, 6, 1], text: 'svanisce e colpisce la seconda fila!' },
  },
  // Sacrario delle Vestigia (secondo piano del tempio): le Vestigia Antiche, una per classe base,
  // custodiscono le Vestigia delle classi avanzate.
  vguerriero2: {
    id: 'vguerriero2', name: 'Vestigia Antica del Guerriero', plural: 'Vestigia Antica del Guerriero', unknownName: 'armatura incrinata',
    hp: [1, 1, 70], def: 3, atk: 6, dmg: [1, 10, 1], attacks: 2, xp: 300, gold: [10, 10, 40], count: [1, 1], level: 6, pr: 20,
    ability: 'boss', sprite: 'minatore', tint: 0xff5a3a, drop: 'cuore_samurai',
    special: { every: 2, kind: 'front', dice: [2, 6, 0], text: 'mulina la lama in un turbine d\'acciaio!' },
  },
  vmago2: {
    id: 'vmago2', name: 'Vestigia Antica del Mago', plural: 'Vestigia Antica del Mago', unknownName: 'mantello di stelle',
    hp: [1, 1, 48], def: 8, atk: 4, dmg: [1, 6, 0], attacks: 1, xp: 300, gold: [10, 10, 40], count: [1, 1], level: 6, pr: 20,
    ability: 'boss', sprite: 'falena', tint: 0x6a5aff, drop: 'cuore_saggio', weakMagic: true,
    special: { every: 2, kind: 'aoe', dice: [2, 4, 0], text: 'fa piovere frammenti di stelle spente!' },
  },
  vsacerdote2: {
    id: 'vsacerdote2', name: 'Vestigia Antica del Sacerdote', plural: 'Vestigia Antica del Sacerdote', unknownName: 'reliquia velata',
    hp: [1, 1, 56], def: 5, atk: 4, dmg: [1, 8, 0], attacks: 1, xp: 300, gold: [10, 10, 40], count: [1, 1], level: 6, pr: 20,
    ability: 'boss', sprite: 'custode', tint: 0xffd060, drop: 'cuore_paladino',
    special: { every: 3, kind: 'heal', dice: [2, 6, 2], text: 'alza le mani al cielo e si risana.' },
  },
  vladro2: {
    id: 'vladro2', name: 'Vestigia Antica del Ladro', plural: 'Vestigia Antica del Ladro', unknownName: 'sagoma senza volto',
    hp: [1, 1, 50], def: 6, atk: 6, dmg: [1, 6, 1], attacks: 3, xp: 300, gold: [10, 10, 40], count: [1, 1], level: 6, pr: 20,
    ability: 'boss', sprite: 'mastino', tint: 0x4a4a90, drop: 'cuore_ombra',
    special: { every: 2, kind: 'back', dice: [2, 4, 1], text: 'scivola tra le ombre e colpisce la seconda fila!' },
  },
};

export const RANDOM_TABLE = ['guscio', 'guscio', 'minatore', 'falena', 'falena', 'mastino'];

// Legenda: # muro, . pavimento, < scale per la citta, D porta, T trappola, C scrigno, B guardiano, L leva, R braciere votivo,
// \\ e / corridoi diagonali (vedi grid.ts)
export const FLOOR1 = [
  '################',
  '#<..#......#..C#',
  '#.#.#.####.#.###',
  '#.#...####.#...#',
  '#.###.....L###.#',
  '#...#.####.....#',
  '###.#.#.##.#####',
  '#...#..R...#..B#',
  '#.#.######.#D#S#',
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
