// Labirinto Mutevole: un piano a parte che si rigenera a ogni ingresso, seguendo le regole in RULES.
// Lo stesso seme produce sempre lo stesso labirinto, quindi un percorso si puo' rigiocare.
import { DIRS8, canMove, cellAt, isDiag } from './grid';
import type { LevelDef } from './levels';

/** Indice del piano nei LEVELS (non e' un piano dell'Abisso: ci si entra dalla citta'). */
export const LABY = 100;

/** Regole del generatore. Cambiare questi numeri cambia tutti i labirinti futuri. */
export const RULES = {
  size: 21,            // lato alla profondita' 1 (dispari)
  sizePerDepth: 2,     // il labirinto cresce di 2 caselle per lato a ogni profondita'...
  maxSize: 31,         // ...fino a questo lato
  rooms: [2, 4],       // stanze (min, max), lati 3 o 5
  loops: 0.3,          // quota di vicoli ciechi riaperti per creare anelli (0 = un solo percorso)
  doorChance: 0.5,     // probabilita' di una porta all'imbocco di ogni stanza
  chests: 3,           // scrigni alla profondita' 1 (+1 ogni due profondita'), nei vicoli ciechi
  traps: 2,            // trappole alla profondita' 1 (+1 per profondita'), mai vicino alla partenza
  fightPerRoom: true,  // uno scontro fisso al centro di ogni stanza
  rate: 6,             // incontri casuali per passo (%) alla profondita' 1 (+1 per profondita')
  tierBonus: 0,        // mostri come se si fosse N profondita' piu' in basso
  richLoot: false,     // tutti gli scrigni pescano dai premi
  prizes: 1,           // scrigni con un premio (nei vicoli piu' lontani)
  miasma: 0,           // caselle di miasma nei corridoi
  noMap: false,        // la mappa automatica non registra nulla
};
export type Rules = typeof RULES;

// ---- Idoli ---------------------------------------------------------------
// Si offrono all'altare prima di entrare (al massimo MAX_IDOLS, si consumano): ognuno impone una regola al labirinto.
export interface IdolDef { name: string; rule: string; price: number; excl?: string; apply: (r: Rules) => void }
export const MAX_IDOLS = 3;
export const IDOLS: Record<string, IdolDef> = {
  A: { name: 'Idolo della Vastità', rule: 'Labirinto molto più grande (+8 caselle per lato)', price: 40, excl: 'B', apply: r => { r.size += 8; r.maxSize += 8; r.rooms = [r.rooms[0] + 1, r.rooms[1] + 2]; } },
  B: { name: "Idolo dell'Angustia", rule: 'Labirinto piccolo (13×13), al massimo una stanza', price: 30, excl: 'A', apply: r => { r.size = 13; r.sizePerDepth = 2; r.maxSize = 17; r.rooms = [0, 1]; } },
  C: { name: 'Idolo del Filo', rule: 'Nessun anello: una sola strada per ogni punto', price: 30, excl: 'D', apply: r => { r.loops = 0; } },
  D: { name: 'Idolo dei Crocevia', rule: 'Molti anelli: quasi nessun vicolo cieco', price: 30, excl: 'C', apply: r => { r.loops = 0.85; } },
  E: { name: 'Idolo delle Sale', rule: 'Da 5 a 7 stanze, ognuna con il suo scontro', price: 50, apply: r => { r.rooms = [5, 7]; } },
  F: { name: 'Idolo della Cupidigia', rule: 'Il doppio degli scrigni, ma più incontri casuali', price: 60, apply: r => { r.chests *= 2; r.rate += 4; } },
  G: { name: 'Idolo delle Insidie', rule: 'Il triplo delle trappole, due premi invece di uno', price: 50, apply: r => { r.traps *= 3; r.prizes = 2; } },
  H: { name: 'Idolo del Sangue', rule: 'Mostri di una profondità più forti, tutti gli scrigni sono premi', price: 80, apply: r => { r.tierBonus += 1; r.richLoot = true; } },
  J: { name: 'Idolo della Quiete', rule: 'Nessun incontro casuale: solo gli scontri fissi', price: 70, apply: r => { r.rate = -99; } },
  K: { name: 'Idolo del Miasma', rule: 'Corridoi invasi dal miasma, uno scrigno in più', price: 30, apply: r => { r.miasma = 8; r.chests += 1; } },
  L: { name: "Idolo dell'Oblio", rule: 'La mappa non registra nulla: si va a memoria, un premio in più', price: 40, apply: r => { r.noMap = true; r.prizes += 1; } },
};
/** Lettere degli idoli in ordine, senza doppioni, senza esclusi a vicenda, al massimo MAX_IDOLS. */
export function normIdols(code: string) {
  const out: string[] = [];
  for (const c of code.toUpperCase()) if (IDOLS[c] && !out.includes(c) && !out.some(o => IDOLS[o].excl === c) && out.length < MAX_IDOLS) out.push(c);
  return out.sort().join('');
}
export function rulesFor(idols: string): Rules {
  const r: Rules = { ...RULES, rooms: [...RULES.rooms] as [number, number] } as Rules;
  for (const c of normIdols(idols)) IDOLS[c].apply(r);
  return r;
}
/** Codice da annotare: seme e idoli, es. K3F9QA-CH. */
export const labyCode = (seed: string, idols: string) => (idols ? `${seed}-${idols}` : seed);
export function parseCode(code: string): { seed: string; idols: string } | null {
  const [a, b = ''] = code.trim().split(/[-\s]+/);
  const seed = normSeed(a ?? '');
  return seed ? { seed, idols: normIdols(b) } : null;
}

// ---- Seme ----------------------------------------------------------------
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // niente 0/O e 1/I per leggerlo senza equivoci
export function newSeed(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}
/** Seme valido: 6 caratteri dell'alfabeto, maiuscole o minuscole. */
export const normSeed = (s: string) => (/^[2-9A-HJ-NP-Z]{6}$/i.test(s.trim()) ? s.trim().toUpperCase() : null);

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Generatore pseudo-casuale riproducibile (mulberry32). */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Tabelle per profondita' ---------------------------------------------
const FIGHTS = [
  [['guscio'], ['falena', 'falena'], ['minatore']],
  [['minatore', 'falena'], ['mastino'], ['guscio', 'minatore']],
  [['mastino', 'falena'], ['mastino', 'minatore'], ['mastino', 'guscio']],
];
const GUARDIAN = [['mastino', 'minatore'], ['mastino', 'mastino', 'falena'], ['mastino', 'mastino', 'minatore']];
const RANDOM = [
  ['guscio', 'guscio', 'falena', 'minatore'],
  ['guscio', 'minatore', 'falena', 'falena', 'mastino'],
  ['minatore', 'falena', 'mastino', 'mastino'],
];
// contenuto degli scrigni: 'oro:N' sono monete, il resto sono oggetti
const LOOT = ['oro:30', 'oro:45', 'oro:60', 'fionda', 'giaco', 'cappuccio', 'lanterna', 'spada', 'pugnale', 'mazza', 'bastone', 'ciondolo', 'guanti'];
const PRIZE = ['lama', 'anello', 'arco', 'elmo', 'tunica', 'oro:150'];
const tier = <T>(t: T[], depth: number) => t[Math.min(depth, t.length) - 1];

// ---- Generazione ---------------------------------------------------------
export function labyName(seed: string, depth: number, idols = '') { return `Labirinto Mutevole ${depth > 1 ? `(prof. ${depth}) ` : ''}· ${labyCode(seed, idols)}`; }

/** Genera il labirinto; se per qualche seme un controllo fallisse, prova le varianti seme#1, seme#2... */
export function generateLabyrinth(seed: string, depth = 1, idols = ''): LevelDef {
  idols = normIdols(idols);
  for (let attempt = 0; attempt < 20; attempt++) {
    const def = build(seed, depth, attempt, idols);
    if (!checkLevel(def).some(p => p.level === 'err')) return def;
  }
  throw new Error(`Labirinto non valido per il seme ${seed}`);
}

function build(seed: string, depth: number, attempt: number, idols: string): LevelDef {
  const RULES = rulesFor(idols);
  const rnd = prng(hash(`${seed}/${depth}/${attempt}/${idols}`));
  const mt = depth + RULES.tierBonus; // profondita' dei mostri
  const ri = (n: number) => Math.floor(rnd() * n);
  const pick = <T>(a: T[]) => a[ri(a.length)];
  const N = Math.min(RULES.maxSize, RULES.size + RULES.sizePerDepth * (depth - 1)) | 1;
  const g: string[][] = Array.from({ length: N }, () => Array(N).fill('#'));
  const open = (x: number, y: number) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && g[y][x] !== '#';
  const orth = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const exits = (x: number, y: number) => orth.filter(([dx, dy]) => open(x + dx, y + dy)).length;

  // 1. labirinto perfetto (backtracking) sulle celle dispari
  const stack: [number, number][] = [[1, 1]];
  g[1][1] = '.';
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const next = orth.map(([dx, dy]) => [x + dx * 2, y + dy * 2, dx, dy]).filter(([nx, ny]) => nx > 0 && ny > 0 && nx < N - 1 && ny < N - 1 && g[ny][nx] === '#');
    if (!next.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = pick(next);
    g[y + dy][x + dx] = '.'; g[ny][nx] = '.';
    stack.push([nx, ny]);
  }

  // 2. uscita: il vicolo cieco piu' lontano dalla partenza; il guardiano sta nell'unica casella che vi porta
  const dist = bfs(g.map(r => r.join('')), 1, 1);
  let exit = { x: 1, y: 1, d: -1 };
  for (let y = 1; y < N - 1; y += 2) for (let x = 1; x < N - 1; x += 2)
    if (exits(x, y) === 1 && (dist.get(`${x},${y}`) ?? -1) > exit.d) exit = { x, y, d: dist.get(`${x},${y}`)! };
  const [gdx, gdy] = orth.find(([dx, dy]) => open(exit.x + dx, exit.y + dy))!;
  const guard = { x: exit.x + gdx, y: exit.y + gdy };
  const reserved = new Set([`1,1`, `${exit.x},${exit.y}`, `${guard.x},${guard.y}`]);
  const near = (x: number, y: number, p: { x: number; y: number }, r: number) => Math.abs(x - p.x) <= r && Math.abs(y - p.y) <= r;

  // 3. stanze: rettangoli dispari scavati nel labirinto (lo restano tutto collegato)
  const rooms: { x: number; y: number; w: number; h: number }[] = [];
  const nRooms = RULES.rooms[0] + ri(RULES.rooms[1] - RULES.rooms[0] + 1);
  for (let tries = 0; rooms.length < nRooms && tries < 200; tries++) {
    const w = pick([3, 5]), h = pick([3, 5]);
    const x = 1 + 2 * ri((N - 1 - w) / 2), y = 1 + 2 * ri((N - 1 - h) / 2);
    if (x + w > N - 1 || y + h > N - 1) continue;
    if (near(x + 1, y + 1, { x: 1, y: 1 }, 4) || rooms.some(r => x < r.x + r.w + 2 && r.x < x + w + 2 && y < r.y + r.h + 2 && r.y < y + h + 2)) continue;
    if ([exit, guard].some(p => p.x >= x - 1 && p.x <= x + w && p.y >= y - 1 && p.y <= y + h)) continue;
    rooms.push({ x, y, w, h });
  }
  const inRoom = (x: number, y: number) => rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y][x] = '.';

  // 4. anelli: una parte dei vicoli ciechi si riapre verso una cella vicina (mai l'uscita)
  for (let y = 1; y < N - 1; y += 2) for (let x = 1; x < N - 1; x += 2) {
    if (reserved.has(`${x},${y}`) || exits(x, y) !== 1 || rnd() >= RULES.loops) continue;
    const walls = orth.filter(([dx, dy]) => {
      const wx = x + dx, wy = y + dy, cx = x + 2 * dx, cy = y + 2 * dy;
      return g[wy]?.[wx] === '#' && open(cx, cy) && !reserved.has(`${cx},${cy}`) && !reserved.has(`${wx},${wy}`);
    });
    if (walls.length) { const [dx, dy] = pick(walls); g[y + dy][x + dx] = '.'; }
  }

  // 5. porte agli imbocchi delle stanze (caselle di corridoio con roccia su due lati opposti)
  const solid = (x: number, y: number) => g[y]?.[x] === '#';
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    if (g[y][x] !== '.' || inRoom(x, y) || reserved.has(`${x},${y}`)) continue;
    const touches = orth.some(([dx, dy]) => inRoom(x + dx, y + dy));
    const framed = (solid(x - 1, y) && solid(x + 1, y)) || (solid(x, y - 1) && solid(x, y + 1));
    if (touches && framed && rnd() < RULES.doorChance) g[y][x] = 'D';
  }

  // 6. oggetti: partenza, uscita, guardiano, scontri nelle stanze, scrigni nei vicoli ciechi, trappole nei corridoi
  g[1][1] = '<';
  g[exit.y][exit.x] = '>';
  g[guard.y][guard.x] = 'F';
  const fights: Record<string, string[]> = { [`${guard.x},${guard.y}`]: tier(GUARDIAN, mt) };
  if (RULES.fightPerRoom) for (const r of rooms) {
    const cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1);
    g[cy][cx] = 'F'; fights[`${cx},${cy}`] = pick(tier(FIGHTS, mt));
  }
  const d2 = bfs(g.map(r => r.join('')), 1, 1);
  const deadEnds: [number, number][] = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++)
    if (g[y][x] === '.' && !inRoom(x, y) && exits(x, y) === 1 && !near(x, y, { x: 1, y: 1 }, 2)) deadEnds.push([x, y]);
  deadEnds.sort((a, b) => (d2.get(`${b[0]},${b[1]}`) ?? 0) - (d2.get(`${a[0]},${a[1]}`) ?? 0));
  const chests: Record<string, string> = {};
  const nChests = RULES.chests + Math.floor((depth - 1) / 2);
  const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // i vicoli piu' lontani hanno i premi; gli altri scrigni nei vicoli restanti, poi (se non bastano) nei corridoi
  const extra = shuffle(Array.from({ length: N * N }, (_, i): [number, number] => [i % N, Math.floor(i / N)])
    .filter(([x, y]) => g[y][x] === '.' && !inRoom(x, y) && exits(x, y) === 2 && !near(x, y, { x: 1, y: 1 }, 3) && !near(x, y, guard, 1)));
  [...deadEnds.slice(0, RULES.prizes), ...shuffle(deadEnds.slice(RULES.prizes)), ...extra].filter(Boolean).slice(0, nChests).forEach(([x, y], i) => {
    g[y][x] = 'C'; chests[`${x},${y}`] = i < RULES.prizes || RULES.richLoot ? pick(PRIZE) : rnd() < 0.15 ? `idolo:${pick(Object.keys(IDOLS))}` : pick(LOOT);
  });
  const corridor: [number, number][] = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++)
    if (g[y][x] === '.' && !inRoom(x, y) && !near(x, y, { x: 1, y: 1 }, 3) && !near(x, y, guard, 1)) corridor.push([x, y]);
  for (let i = 0; i < RULES.traps + depth - 1 && corridor.length; i++) {
    const [x, y] = corridor.splice(ri(corridor.length), 1)[0];
    g[y][x] = 'T';
  }
  for (let i = 0; i < RULES.miasma && corridor.length; i++) {
    const [x, y] = corridor.splice(ri(corridor.length), 1)[0];
    g[y][x] = 'P';
  }

  const map = g.map(r => r.join(''));
  // partenza: guardando verso l'unica direzione aperta
  const dir = [0, 2, 4, 6].find(d => canMove(map, 1, 1, d)) ?? 4;
  return {
    name: labyName(seed, depth, idols), map, noMap: RULES.noMap || undefined,
    start: { x: 1, y: 1, dir },
    up: 'town', down: LABY,
    bosses: {}, fights, chests,
    random: tier(RANDOM, mt),
    rate: Math.max(0, RULES.rate + depth - 1),
  };
}

function bfs(map: string[], sx: number, sy: number) {
  const dist = new Map<string, number>([[`${sx},${sy}`, 0]]);
  const q: [number, number][] = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (let d = 0; d < 8; d++) {
      if (!canMove(map, x, y, d)) continue;
      const nx = x + DIRS8[d].x, ny = y + DIRS8[d].y, k = `${nx},${ny}`;
      if (!dist.has(k)) { dist.set(k, dist.get(`${x},${y}`)! + 1); q.push([nx, ny]); }
    }
  }
  return dist;
}

// ---- Controlli (gli stessi dell'editor delle mappe) -----------------------
export interface Problem { level: 'err' | 'warn'; text: string }
const TILES = '#.\\/DTC<>BFPL';

export function checkLevel(def: LevelDef): Problem[] {
  const map = def.map, h = map.length, w = map[0].length, out: Problem[] = [];
  const err = (text: string) => out.push({ level: 'err', text }), warn = (text: string) => out.push({ level: 'warn', text });
  if (map.some(r => r.length !== w)) err('Righe di lunghezza diversa.');
  const st = def.start;
  if (cellAt(map, st.x, st.y) === '#') err('La partenza è nella roccia.');
  const reach = bfs(map, st.x, st.y);
  const cells = (ch: string) => { const r: string[] = []; map.forEach((row, y) => [...row].forEach((c, x) => { if (c === ch) r.push(`${x},${y}`); })); return r; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = map[y][x];
    if (ch === '#') continue;
    if (!TILES.includes(ch)) err(`Carattere sconosciuto "${ch}" in (${x}, ${y}).`);
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) err(`Casella aperta sul bordo (${x}, ${y}).`);
    if (isDiag(ch) && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => cellAt(map, x + dx, y + dy) !== '#')) err(`Diagonale in (${x}, ${y}) senza roccia ai lati.`);
    if (ch === 'D') {
      const s = (dx: number, dy: number) => cellAt(map, x + dx, y + dy) === '#';
      if (!((s(-1, 0) && s(1, 0)) || (s(0, -1) && s(0, 1)))) err(`Porta in (${x}, ${y}) senza muri su due lati opposti.`);
    }
    if (!reach.has(`${x},${y}`)) err(`Casella (${x}, ${y}) non raggiungibile dalla partenza.`);
  }
  const pos = (k: string) => k.split(',').map(Number);
  for (const [ch, rec, field] of [['B', def.bosses, 'bosses'], ['F', def.fights, 'fights'], ['C', def.chests, 'chests']] as const) {
    for (const k of Object.keys(rec)) { const [x, y] = pos(k); if (cellAt(map, x, y) !== ch) err(`${field} ha (${k}) ma lì non c'è "${ch}".`); }
    for (const k of cells(ch)) if (!(rec as Record<string, unknown>)[k]) err(`"${ch}" in (${k}) senza voce in ${field}.`);
  }
  if (!cells('<').length) err('Mancano le scale verso l\'alto ("<").');
  if (cells('>').length && def.down === undefined) err('Scale verso il basso senza "down".');
  if (cells('>').length !== 1) warn('Il labirinto dovrebbe avere una sola uscita.');
  return out;
}

/** Vero se ogni percorso dalla partenza all'uscita passa per la casella k (il guardiano). */
export function isChokepoint(def: LevelDef, k: string) {
  const [gx, gy] = k.split(',').map(Number);
  const map = def.map.map((r, y) => (y === gy ? r.slice(0, gx) + '#' + r.slice(gx + 1) : r));
  const ex = cellsOf(def.map, '>')[0];
  return !bfs(map, def.start.x, def.start.y).has(ex);
}
const cellsOf = (map: string[], ch: string) => map.flatMap((row, y) => [...row].map((c, x) => (c === ch ? `${x},${y}` : '')).filter(Boolean));
