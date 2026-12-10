// Controlla il generatore del Labirinto Mutevole su molti semi: npm run test:labirinto
import { checkLevel, generateLabyrinth, isChokepoint, newSeed } from '../src/labyrinth';

let bad = 0;
const n = Number(process.argv[2] ?? 500);
for (let i = 0; i < n; i++) {
  const seed = newSeed(), depth = 1 + (i % 6);
  const a = generateLabyrinth(seed, depth), b = generateLabyrinth(seed, depth);
  const probs = checkLevel(a);
  const guard = Object.keys(a.fights)[0]; // il guardiano e' sempre il primo scontro
  const issues = [
    ...probs.map(p => `${p.level}: ${p.text}`),
    ...(a.map.join() !== b.map.join() ? ['stesso seme, mappe diverse'] : []),
    ...(!isChokepoint(a, guard) ? ['il guardiano si può aggirare'] : []),
    ...(Object.keys(a.chests).length < 2 ? ['meno di 2 scrigni'] : []),
  ];
  if (issues.length) { bad++; console.log(seed, depth, issues.slice(0, 3)); }
}
const ex = generateLabyrinth('K3F9QA');
console.log(ex.map.join('\n'));
console.log(`${n - bad}/${n} labirinti validi`);
if (bad) process.exit(1);
