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

export function canMove(map: string[], x: number, y: number, d: number) {
  const { x: dx, y: dy } = DIRS8[d];
  const a = cellAt(map, x, y), b = cellAt(map, x + dx, y + dy);
  if (b === '#') return false;
  if (d % 2 === 0) return !isDiag(a) && !isDiag(b);
  const t = diagType(d);
  if (isDiag(b)) return b === t && (a === t || !isDiag(a));
  return a === t;
}

/** Vero se da questa cella si puo ruotare di 45 gradi (dentro o all'imbocco di un corridoio diagonale). */
export function allowsDiagonal(map: string[], x: number, y: number) {
  if (isDiag(cellAt(map, x, y))) return true;
  return [1, 3, 5, 7].some(d => canMove(map, x, y, d));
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
