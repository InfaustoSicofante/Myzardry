// Livelli del dungeon. Legenda delle mappe:
// # muro, . pavimento, < scale verso l'alto, > scale verso il basso, D porta, T trappola, C scrigno,
// B boss (quale boss: campo bosses), F scontro fisso (campo fights), P miasma, R braciere votivo (ricarica il Lume),
// K porta chiusa a chiave (si apre con la Chiave del Sacrario), N personaggio non giocante (campo npcs),
// \ e / corridoi diagonali.
import { FLOOR1 } from './data';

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
}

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
  '#########.#########',
  '#########F#########',
  '#########.#########',
  '#########F#########',
  '#########D#########',
  '#######<....#######',
  '#######.....#######',
  '#B.T.TD..R..D.F..B#',
  '#######.....#######',
  '#######C....K>#####',
  '#########D#########',
  '#########P#########',
  '#########P#########',
  '#########P#########',
  '#########.#########',
  '#########B#########',
  '###################',
];

// Piano 1 del tempio: il Sacrario delle Vestigia, sotto l'Atrio. Le Vestigia Antiche lasciano le Vestigia avanzate.
// Nord: Guerriero (due scontri doppi) · Ovest: Ladro (corridoio diagonale e trappole) · Est: Mago (una leva fa
// ruotare la sezione che sbarra l'ala) · Sud: Sacerdote (miasma piu' lungo con uno scontro in mezzo).
const SACRARIO = [
  '###################',
  '#########B#########',
  '#########.#########',
  '#########F#########',
  '#########.#########',
  '#########F#########',
  '#########D#########',
  '#######<....#######',
  '#######.....###.###',
  '####..D..R..DL#.#.#',
  '###/###.....###.#F#',
  '##/####C...>#####.#',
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
  '##########.##',
  '#>....R...F.#',
  '#############',
];

export const LEVELS: Record<number, LevelDef> = {
  [TUTORIAL]: {
    name: 'Galleria dei Novizi',
    map: NOVIZI,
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
