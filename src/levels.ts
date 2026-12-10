// Livelli del dungeon. Legenda delle mappe:
// # muro, . pavimento, < scale verso l'alto, > scale verso il basso, D porta, T trappola, C scrigno,
// B boss (quale boss: campo bosses), F scontro fisso (campo fights), P miasma, \ e / corridoi diagonali.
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
  '#B.T.TD.....D.F..B#',
  '#######.....#######',
  '#######C....>######',
  '#########D#########',
  '#########P#########',
  '#########P#########',
  '#########P#########',
  '#########.#########',
  '#########B#########',
  '###################',
];

export const LEVELS: Record<number, LevelDef> = {
  0: {
    name: 'Atrio delle Vestigia',
    map: ATRIO,
    start: { x: 7, y: 7, dir: 2 },
    arrive: { x: 12, y: 11, dir: 6 },
    up: 'town', down: 1,
    bosses: { '9,1': 'vguerriero', '1,9': 'vladro', '17,9': 'vmago', '9,17': 'vsacerdote' },
    fights: { '9,3': ['minatore'], '9,5': ['mastino'], '14,9': ['falena', 'falena'] },
    chests: { '7,11': 'rel_ossidiana' },
    random: ['guscio', 'guscio', 'falena'],
    rate: 5,
    wings: { '9,1': 'Prova della Forza', '1,9': "Prova dell'Astuzia", '17,9': 'Prova del Sapere', '9,17': 'Prova della Fede' },
  },
  1: {
    name: 'Piano 1',
    map: FLOOR1,
    start: { x: 1, y: 1, dir: 4 },
    up: 0,
    bosses: { '14,7': 'custode' },
    fights: {},
    chests: {},
    random: ['guscio', 'guscio', 'minatore', 'falena', 'falena', 'mastino'],
    rate: 9,
  },
};
