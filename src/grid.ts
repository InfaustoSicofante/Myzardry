// Regole della griglia con corridoi diagonali.
// Celle: '#' roccia, '\' corridoio diagonale nord-ovest/sud-est, '/' corridoio diagonale nord-est/sud-ovest.
// Direzioni a 8 passi: 0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SO, 6 O, 7 NO.

export const DIRS8 = [
  { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 }, { x: 1, y: 1 },
  { x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 }, { x: -1, y: -1 },
];

export const isDiag = (c: string) => c === '\\' || c === '/';
export const cellAt = (map: string[], x: number, y: number) => map[y]?.[x] ?? '#';
const diagType = (d: number) => (DIRS8[d].x * DIRS8[d].y > 0 ? '\\' : '/');

/** Oggetti in rilievo: occupano la cella (non si attraversa) ma non hanno muri intorno. */
export const BLOCKERS = 'OMH';
export const isBlocker = (c: string) => BLOCKERS.includes(c);

/** Altezza del pavimento della cella in gradini (campo alt del livello; manca = 0). */
export const altAt = (alt: string[] | undefined, x: number, y: number) => Number(alt?.[y]?.[x] ?? 0) || 0;

/** Scala 'S': direzione (0, 2, 4, 6) della cima, cioe' l'unico vicino ortogonale piu' alto; -1 se manca. */
export function stairUp(map: string[], alt: string[] | undefined, x: number, y: number): number {
  const h = altAt(alt, x, y);
  const ups = [0, 2, 4, 6].filter(d => {
    const nx = x + DIRS8[d].x, ny = y + DIRS8[d].y, c = cellAt(map, nx, ny);
    return c !== '#' && !isBlocker(c) && altAt(alt, nx, ny) > h;
  });
  return ups.length === 1 ? ups[0] : -1;
}

/** Quota del pavimento in gradini: sulla scala e' a meta' tra fondo e cima. */
export function floorLevel(map: string[], alt: string[] | undefined, x: number, y: number) {
  const h = altAt(alt, x, y);
  if (cellAt(map, x, y) !== 'S') return h;
  const u = stairUp(map, alt, x, y);
  return u < 0 ? h : (h + altAt(alt, x + DIRS8[u].x, y + DIRS8[u].y)) / 2;
}

export function canMove(map: string[], x: number, y: number, d: number, alt?: string[]) {
  const { x: dx, y: dy } = DIRS8[d];
  const a = cellAt(map, x, y), b = cellAt(map, x + dx, y + dy);
  if (b === '#' || isBlocker(b)) return false;
  if (alt && (a === 'S' || b === 'S')) {
    // la scala collega solo il fondo e la cima, lungo il suo asse
    if (d % 2) return false;
    if (a === 'S') { const u = stairUp(map, alt, x, y); if (d !== u && d !== (u + 4) % 8) return false; }
    if (b === 'S') { const u = stairUp(map, alt, x + dx, y + dy); if (d !== u && d !== (u + 4) % 8) return false; }
    if (a === 'S' && b === 'S') return true;
    const s = a === 'S' ? { x, y } : { x: x + dx, y: y + dy }, o = a === 'S' ? { x: x + dx, y: y + dy } : { x, y };
    const u = stairUp(map, alt, s.x, s.y);
    const isTop = o.x === s.x + DIRS8[u].x && o.y === s.y + DIRS8[u].y;
    return isTop || altAt(alt, o.x, o.y) === altAt(alt, s.x, s.y);
  }
  if (alt && altAt(alt, x, y) !== altAt(alt, x + dx, y + dy)) return false;
  if (d % 2 === 0) return !isDiag(a) && !isDiag(b);
  const t = diagType(d);
  if (isDiag(b)) return b === t && (a === t || !isDiag(a));
  return a === t;
}

/** Vero se da questa cella si puo ruotare di 45 gradi (dentro o all'imbocco di un corridoio diagonale). */
export function allowsDiagonal(map: string[], x: number, y: number, alt?: string[]) {
  if (isDiag(cellAt(map, x, y))) return true;
  return [1, 3, 5, 7].some(d => canMove(map, x, y, d, alt));
}

type Seg = [number, number, number, number];

/** Muri di una cella normale, in coordinate locali (mezza cella = 1); i mezzi muri sugli imbocchi diagonali sono tolti. */
export function wallSegments(map: string[], x: number, y: number): Seg[] {
  const solid = (d: number) => cellAt(map, x + DIRS8[d].x, y + DIRS8[d].y) === '#';
  const cut = (corner: number) => isDiag(cellAt(map, x + DIRS8[corner].x, y + DIRS8[corner].y)) && canMove(map, x, y, corner);
  const sides: [number, [number, number], [number, number], number, number][] = [
    [0, [-1, -1], [1, -1], 7, 1], [2, [1, -1], [1, 1], 1, 3], [4, [1, 1], [-1, 1], 3, 5], [6, [-1, 1], [-1, -1], 5, 7],
  ];
  const out: Seg[] = [];
  for (const [d, p0, p1, c0, c1] of sides) {
    if (!solid(d)) continue;
    const mid: [number, number] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    const a = cut(c0) ? mid : p0, b = cut(c1) ? mid : p1;
    if (a !== b) out.push([a[0], a[1], b[0], b[1]]);
  }
  return out;
}

/** Muri obliqui di una cella diagonale, compresi i tratti che la collegano alle celle vicine della catena. */
export function diagSegments(map: string[], x: number, y: number): Seg[] {
  const c = cellAt(map, x, y);
  const s = c === '\\' ? 1 : -1; // '/' e' lo specchio orizzontale di '\'
  const segs: Seg[] = [[-2, -1, 0, 1], [-1, -2, 1, 0]];
  if (!isDiag(cellAt(map, x + s, y + 1))) segs.push([0, 1, 1, 2], [1, 0, 2, 1]);
  return segs.map(([a, b, c2, d]) => [a * s, b, c2 * s, d] as Seg);
}
