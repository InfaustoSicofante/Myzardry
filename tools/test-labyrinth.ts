// Controlla il generatore del Labirinto Mutevole su molti semi: npm run test:labirinto
import { IDOLS, checkLevel, generateLabyrinth, isChokepoint, newSeed, normIdols } from '../src/labyrinth';

let bad = 0;
const n = Number(process.argv[2] ?? 500);
for (let i = 0; i < n; i++) {
  const seed = newSeed(), depth = 1 + (i % 6);
  const ids = Object.keys(IDOLS), idols = normIdols(Array.from({ length: i % 4 }, () => ids[Math.floor(Math.random() * ids.length)]).join(''));
  const a = generateLabyrinth(seed, depth, idols), b = generateLabyrinth(seed, depth, idols);
  const probs = checkLevel(a);
  const guard = Object.keys(a.fights)[0]; // il guardiano e' sempre il primo scontro
  const issues = [
    ...probs.map(p => `${p.level}: ${p.text}`),
    ...(a.map.join() !== b.map.join() ? ['stesso seme, mappe diverse'] : []),
    ...(!isChokepoint(a, guard) ? ['il guardiano si può aggirare'] : []),
    ...(Object.keys(a.chests).length < 2 ? ['meno di 2 scrigni'] : []),
  ];
  if (issues.length) { bad++; console.log(seed, depth, idols, issues.slice(0, 3)); }
}
for (const c of Object.keys(IDOLS)) { const d = generateLabyrinth('K3F9QA', 1, c); console.log(c, IDOLS[c].name, d.map.length + 'x' + d.map.length, 'scrigni', Object.keys(d.chests).length, 'scontri', Object.keys(d.fights).length, 'trappole', d.map.join('').split('T').length - 1, 'rate', d.rate); }
const ex = generateLabyrinth('K3F9QA');
console.log(ex.map.join('\n'));
console.log(`${n - bad}/${n} labirinti validi`);
if (bad) process.exit(1);
