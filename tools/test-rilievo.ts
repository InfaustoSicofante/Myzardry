// Controlli del rilievo 3D: scale, dislivelli e oggetti in rilievo. npm run test:rilievo
import { LEVELS, levelMap } from '../src/levels';
import { DIRS8, altAt, canMove, cellAt, floorLevel, isBlocker, stairUp } from '../src/grid';

const ok = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg); };
let stairs = 0, blockers = 0;
for (const [n, L] of Object.entries(LEVELS)) {
  const alt = L.alt;
  if (alt) {
    ok(alt.length === L.map.length && alt.every((r, y) => r.length === L.map[y].length), `${L.name}: alt non ha le misure della mappa`);
    ok(alt.every(r => /^[0-4]*$/.test(r)), `${L.name}: alt ammette solo cifre 0-4`);
    for (const r of L.rotors ?? []) {
      const h = altAt(alt, r.x, r.y);
      for (let i = 0; i < r.size; i++) for (let j = 0; j < r.size; j++) ok(altAt(alt, r.x + j, r.y + i) === h, `${L.name}: la sezione rotante deve essere piatta`);
    }
  }
  L.map.forEach((row, y) => [...row].forEach((c, x) => {
    if (isBlocker(c)) blockers++;
    if (c !== 'S') return;
    stairs++;
    const u = stairUp(L.map, alt, x, y);
    ok(u >= 0, `${L.name}: la scala in ${x},${y} non ha una cima sola`);
    const rise = altAt(alt, x + DIRS8[u].x, y + DIRS8[u].y) - altAt(alt, x, y);
    ok(rise >= 1 && rise <= 2, `${L.name}: la scala in ${x},${y} sale di ${rise}`);
    const b = (u + 4) % 8;
    ok(canMove(L.map, x, y, u, alt) && canMove(L.map, x, y, b, alt), `${L.name}: dalla scala in ${x},${y} si deve poter salire e scendere`);
    ok(floorLevel(L.map, alt, x, y) === altAt(alt, x, y) + rise / 2, 'sulla scala si sta a metà');
  }));
  // tutto quello che conta si raggiunge dall'arrivo, con le porte aperte e la leva in qualunque posizione
  const seen = new Set<string>();
  const levers = (L.rotors ?? []).map(r => r.lever);
  const combos = levers.length ? [0, 1, 2, 3].map(t => Object.fromEntries(levers.map(l => [l, t]))) : [{}];
  for (const rot of combos) {
    const map = levelMap(L, rot);
    const q = [[L.start.x, L.start.y]];
    if (L.arrive) q.push([L.arrive.x, L.arrive.y]);
    const vis = new Set(q.map(p => p.join(',')));
    while (q.length) {
      const [x, y] = q.pop()!;
      for (let d = 0; d < 8; d++) {
        if (!canMove(map, x, y, d, alt)) continue;
        const k = `${x + DIRS8[d].x},${y + DIRS8[d].y}`;
        if (!vis.has(k)) { vis.add(k); q.push([x + DIRS8[d].x, y + DIRS8[d].y]); }
      }
    }
    vis.forEach(k => seen.add(k));
  }
  L.map.forEach((row, y) => [...row].forEach((c, x) => {
    if ('BC<>RNFKL'.includes(c)) ok(seen.has(`${x},${y}`), `${L.name} (${n}): ${c} in ${x},${y} non si raggiunge`);
  }));
  ok(!isBlocker(cellAt(L.map, L.start.x, L.start.y)), `${L.name}: si parte dentro un oggetto`);
}
ok(stairs >= 7 && blockers >= 10, `poche scale (${stairs}) o oggetti in rilievo (${blockers})`);
console.log(`rilievo ok: ${stairs} scale, ${blockers} oggetti in rilievo`);
