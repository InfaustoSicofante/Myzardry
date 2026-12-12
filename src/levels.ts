// Livelli del dungeon. Legenda delle mappe:
// # muro, . pavimento, < scale verso l'alto, > scale verso il basso, D porta, T trappola, C scrigno,
// B boss (quale boss: campo bosses), F scontro fisso (campo fights), P miasma, R braciere votivo (ricarica il Lume),
// K porta chiusa a chiave (si apre con la Chiave del Sacrario), N personaggio non giocante (campo npcs),
// \ e / corridoi diagonali, S scala (sale verso l'unico vicino piu' alto nel campo alt),
// O colonna, M statua, H altare (oggetti in rilievo: occupano la cella).
import { FLOOR1 } from './data';
import type { Look } from './renderer';

export interface LevelDef {
  name: string;
  map: string[];
  start: { x: number; y: number; dir: number };   // dove si arriva scendendo dall'alto
  arrive?: { x: number; y: number; dir: number }; // dove si arriva risalendo dal basso
  up: number | 'town';
  down?: number;
  bosses: Record<string, string>;       // cella -> mostro
  fights: Record<string, string[]>;     // cella -> gruppi dello scontro fisso
  chests: Record<string, string>;       // cella -> oggetto (gli scrigni non elencati hanno un contenuto scritto in main)
  random: string[];                     // tabella degli incontri casuali
  rate: number;                         // probabilita' di incontro per passo (%)
  wings?: Record<string, string>;       // cella del boss -> nome della prova, per i messaggi
  rotors?: Rotor[];                     // sezioni quadrate che ruotano di 90° azionando una leva 'L'
  tips?: Record<string, string>;        // cella -> consiglio mostrato la prima volta che ci si passa (tutorial)
  npcs?: Record<string, string>;        // cella 'N' -> personaggio non giocante
  alt?: string[];
  look?: Partial<Look>;                 // atmosfera: nebbia, luce ambiente, torce, pulviscolo (manca = predefinita)
  rough?: number;                       // pareti da caverna: 0 lisce, 1 roccia viva (manca = 0.8)                       // altezza del pavimento in gradini, una cifra 0-4 per cella (manca = tutto 0)
}

/** Griglia delle altezze: tutto a 0 tranne le celle elencate ('x,y' -> gradini, 0-4). */
export function alza(map: string[], cells: Record<string, number>): string[] {
  return map.map((r, y) => [...r].map((_, x) => String(cells[`${x},${y}`] ?? 0)).join(''));
}
const tratto = (x0: number, x1: number, y: number, h: number) =>
  Object.fromEntries(Array.from({ length: x1 - x0 + 1 }, (_, i) => [`${x0 + i},${y}`, h]));

/** Piano del tutorial (sopra l'Atrio). */
export const TUTORIAL = -1;

/** Sezione rotante: il quadrato size x size con angolo in alto a sinistra (x, y) ruota in senso orario
 *  ogni volta che si aziona la leva nella cella `lever`. Dentro il quadrato solo '#', '.', '\\' e '/'. */
export interface Rotor { lever: string; x: number; y: number; size: number }

/** Mappa del piano con le sezioni rotanti girate: rot[leva] = numero di quarti di giro. */
export function levelMap(def: LevelDef, rot: Record<string, number> = {}): string[] {
  const m = def.map.map(r => r.split(''));
  for (const r of def.rotors ?? []) {
    const turns = ((rot[r.lever] ?? 0) % 4 + 4) % 4;
    for (let t = 0; t < turns; t++) {
      const old = Array.from({ length: r.size }, (_, i) => m[r.y + i].slice(r.x, r.x + r.size));
      for (let i = 0; i < r.size; i++) for (let j = 0; j < r.size; j++) {
        const c = old[r.size - 1 - j][i];
        m[r.y + i][r.x + j] = c === '\\' ? '/' : c === '/' ? '\\' : c;
      }
    }
  }
  return m.map(r => r.join(''));
}

// Piano 0: l'Atrio delle Vestigia. Quattro ali, ognuna con una prova e la Vestigia di una classe base.
// Nord: Guerriero (scontri obbligati) · Ovest: Ladro (trappole) · Est: Mago (falene e un boss che resiste
// alle armi) · Sud: Sacerdote (miasma che consuma i PV).
const ATRIO = [
  '###################',
  '#########B#########',
  '#########S#########',
  '#########F#########',
  '#########.#########',
  '#########F#########',
  '#########D#########',
  '#######<...H#######',
  '#######.O.O.#######',
  '#B.T.TD..R..D.F.SB#',
  '#######.O.O.#######',
  '#######C....K>#####',
  '#########D#########',
  '#########P#########',
  '#########P#########',
  '#########P#########',
  '#########S#########',
  '#########B#########',
  '###################',
];

// Piano 1 del tempio: il Sacrario delle Vestigia, sotto l'Atrio. Le Vestigia Antiche lasciano le Vestigia avanzate.
// Nord: Guerriero (due scontri doppi) · Ovest: Ladro (corridoio diagonale e trappole) · Est: Mago (una leva fa
// ruotare la sezione che sbarra l'ala) · Sud: Sacerdote (miasma piu' lungo con uno scontro in mezzo).
const SACRARIO = [
  '###################',
  '#########B#########',
  '#########S#########',
  '#########F#########',
  '#########.#########',
  '#########F#########',
  '#########D#########',
  '#######<...H#######',
  '#######.O.O.###.###',
  '####..D..R..DL#.#.#',
  '###/###.O.O.###.#F#',
  '##/####C...>#####S#',
  '#.#######D#######B#',
  '#T#######P#########',
  '#.#######P#########',
  '#T#######F#########',
  '#F#######P#########',
  '#B#######B#########',
  '###################',
];

// Galleria dei Novizi (NOME PROVVISORIO): breve percorso guidato prima dell'Atrio. Una guida dona le Medaglie
// e il Lume votivo; poi porta, trappola, scrigno, uno scontro facile, un braciere e le scale per l'Atrio.
const NOVIZI = [
  '#############',
  '#<.N.D...T.C#',
  '########M#.##',
  '#>....R.S.F.#',
  '#############',
];

export const LEVELS: Record<number, LevelDef> = {
  [TUTORIAL]: {
    name: 'Galleria dei Novizi',
    map: NOVIZI,
    rough: 0.6,
    look: { fog: 0x0a0705, ambient: 0x7a6650, ambientI: 0.3, torch: 0xffa050, torches: 0.45, dust: 0xe0c890, dustI: 0.3 },
    alt: alza(NOVIZI, tratto(1, 7, 3, 2)), // la galleria sale di mezzo muro prima delle scale
    start: { x: 1, y: 1, dir: 2 },
    up: 'town', down: 0,
    bosses: {},
    fights: { '10,3': ['guscio'] },
    chests: { '11,1': 'guanti' },
    random: [],
    rate: 0,
    npcs: { '3,1': 'guida' },
    tips: {
      '2,1': 'Una figura con una lanterna vi aspetta poco più avanti. Camminate verso di lei (W).',
      '4,1': 'Le porte si aprono camminandoci contro.',
      '8,1': 'Il pavimento davanti sembra smosso: le trappole feriscono il party. Chi ha Fiuto per trappole può evitarle.',
      '10,1': "C'è uno scrigno a est: gli scrigni si aprono passandoci sopra. M apre la mappa, I l'equipaggiamento.",
      '10,2': 'Qualcosa si muove più avanti: è uno scontro obbligato. In combattimento 1 attacca, 2 para, 3 usa le abilità; in mischia colpisce solo la prima fila.',
      '7,3': 'Il braciere votivo davanti ricarica il Lume votivo. Ognuno funziona una volta finché non riposate alla locanda.',
      '3,3': "Le scale scendono all'Atrio delle Vestigia: premete Invio sopra le scale. Da ora la città vi porterà direttamente nell'Atrio.",
    },
  },
  0: {
    name: 'Atrio delle Vestigia',
    map: ATRIO,
    rough: 0.35, // il tempio e' scavato e squadrato, ma vecchio
    look: { fog: 0x0c0905, far: 15, ambient: 0x8a7650, ambientI: 0.32, torch: 0xffb050, torches: 0.5, dust: 0xffd890, dustI: 0.45 }, // oro caldo
    alt: alza(ATRIO, { '9,1': 2, '17,9': 1, '9,17': 1 }), // i boss delle ali stanno su un podio
    start: { x: 7, y: 7, dir: 2 },
    arrive: { x: 13, y: 11, dir: 6 },
    up: 'town', down: 1,
    bosses: { '9,1': 'vguerriero', '1,9': 'vladro', '17,9': 'vmago', '9,17': 'vsacerdote' },
    fights: { '9,3': ['minatore'], '9,5': ['mastino'], '14,9': ['falena', 'falena'] },
    chests: { '7,11': 'rel_ossidiana' },
    random: ['guscio', 'guscio', 'falena'],
    rate: 5,
    wings: { '9,1': 'Prova della Forza', '1,9': "Prova dell'Astuzia", '17,9': 'Prova del Sapere', '9,17': 'Prova della Fede' },
  },
  1: {
    name: 'Sacrario delle Vestigia',
    map: SACRARIO,
    rough: 0.45,
    look: { fog: 0x06060c, ambient: 0x5a5a90, ambientI: 0.3, torch: 0x8fb0ff, torches: 0.45, dust: 0xb0c0ff, dustI: 0.4 }, // fiamme fredde
    alt: alza(SACRARIO, { '9,1': 2, '17,12': 1 }),
    start: { x: 7, y: 7, dir: 2 },
    arrive: { x: 11, y: 11, dir: 6 },
    up: 0, down: 2,
    bosses: { '9,1': 'vguerriero2', '1,17': 'vladro2', '17,12': 'vmago2', '9,17': 'vsacerdote2' },
    fights: {
      '9,3': ['minatore', 'minatore'], '9,5': ['mastino', 'mastino'], '17,10': ['falena', 'falena', 'falena'],
      '9,15': ['minatore', 'guscio'], '1,16': ['mastino', 'mastino'],
    },
    chests: { '7,11': 'rel_ottone' },
    random: ['minatore', 'mastino', 'falena', 'guscio'],
    rate: 6,
    wings: { '9,1': 'Seconda prova della Forza', '1,17': "Seconda prova dell'Astuzia", '17,12': 'Seconda prova del Sapere', '9,17': 'Seconda prova della Fede' },
    rotors: [{ lever: '13,9', x: 14, y: 8, size: 3 }],
  },
  2: {
    name: 'Piano 1',
    map: FLOOR1,
    rough: 1,
    look: { fog: 0x040604, far: 12, ambient: 0x4a6a50, ambientI: 0.25, torch: 0xff9040, torches: 0.2, dust: 0x9aff8a, dustI: 0.3 }, // miniera: poche torce, spore verdi
    alt: alza(FLOOR1, { '14,7': 1 }), // il Custode sta su un podio: ci si sale dalla scala a sud
    start: { x: 1, y: 1, dir: 4 },
    up: 1,
    bosses: { '14,7': 'custode' },
    fights: {},
    rotors: [{ lever: '10,4', x: 6, y: 3, size: 3 }],
    chests: {},
    random: ['guscio', 'guscio', 'minatore', 'falena', 'falena', 'mastino'],
    rate: 9,
  },
};
