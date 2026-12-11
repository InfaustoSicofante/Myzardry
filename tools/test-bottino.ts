// Simulazione del bottino di classe: quanti scontri servono per trovare gli oggetti (valori provvisori).
// npm run test:bottino
import { CLASS_DROP, DROPPABLE, HEARTS, ITEMS, MONSTERS, RANDOM_TABLE } from '../src/data';
import { classDrop } from '../src/rules';
import { LEVELS } from '../src/levels';

const elite = DROPPABLE.filter(id => HEARTS[ITEMS[id].req!].needs);
const base = DROPPABLE.filter(id => !HEARTS[ITEMS[id].req!].needs);
if (DROPPABLE.length !== 35 || base.length !== 19 || elite.length !== 16) throw new Error(`oggetti da bottino: ${DROPPABLE.length} (${base.length} base, ${elite.length} élite), attesi 35 (19 + 16)`);
if (DROPPABLE.some(id => ITEMS[id].shop)) throw new Error('un oggetto da bottino è anche in bottega');
// senza Sacrario non cadono oggetti d'élite
for (let i = 0; i < 2000; i++) { const d = classDrop(3, 0, new Set()); if (d && elite.includes(d)) throw new Error('oggetto d\'élite nell\'Atrio'); }

const RUNS = 2000;
console.log(`Probabilità per vittoria: ${CLASS_DROP.base}% + ${CLASS_DROP.perLevel}% × livello del mostro più forte`);
console.log('| Piano | Probabilità media | Scontri per il 1° oggetto | per metà | per tutti |');
console.log('| --- | --- | --- | --- | --- |');
for (const f of [0, 1, 2]) {
  const table = LEVELS[f]?.random ?? RANDOM_TABLE;
  const pool = f >= CLASS_DROP.eliteFromFloor ? DROPPABLE.length : base.length;
  let first = 0, half = 0, all = 0, pSum = 0;
  for (let r = 0; r < RUNS; r++) {
    const owned = new Set<string>(); let n = 0;
    let gotFirst = 0, gotHalf = 0;
    while (owned.size < pool && n < 100000) {
      n++;
      const lvl = MONSTERS[table[Math.floor(Math.random() * table.length)]].level;
      if (r === 0) pSum += CLASS_DROP.base + CLASS_DROP.perLevel * lvl;
      const d = classDrop(lvl, f, owned);
      if (d) owned.add(d);
      if (!gotFirst && owned.size >= 1) gotFirst = n;
      if (!gotHalf && owned.size >= pool / 2) gotHalf = n;
    }
    first += gotFirst; half += gotHalf; all += n;
    if (r === 0) pSum /= n;
  }
  console.log(`| ${LEVELS[f].name} (${pool} oggetti) | ${pSum.toFixed(1)}% | ${(first / RUNS).toFixed(0)} | ${(half / RUNS).toFixed(0)} | ${(all / RUNS).toFixed(0)} |`);
}
console.log('bottino ok');
