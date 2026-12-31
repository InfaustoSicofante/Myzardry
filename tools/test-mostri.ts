// Controlla i mostri: dati validi, immagini presenti e con la sagoma piena, riscrittura di src/data.ts.
// npm run test:mostri
import fs from 'node:fs';
import zlib from 'node:zlib';
import { ITEMS, MONSTERS, type MonsterDef } from '../src/data';
import { cutout, DEFAULT_CUT, maskAlpha, transparency } from '../src/editor/cutout';
import { checkMonster, removeMonster, writeMonster } from '../src/editor/monster-format';

const CUTS = JSON.parse(fs.readFileSync('art/mostri/tagli.json', 'utf8')) as Record<string, { gap: number }>;
const ok = (cond: unknown, text: string) => { if (!cond) throw new Error(text); };

/** Canale alfa di un PNG RGBA a 8 bit non interlacciato (come li scrive l'editor). */
function pngAlpha(file: string) {
  const b = fs.readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  ok(b[24] === 8 && b[25] === 6 && b[28] === 0, `${file}: serve un PNG RGBA a 8 bit`);
  const idat: Buffer[] = [];
  for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + n)); p += n + 12; }
  const d = zlib.inflateSync(Buffer.concat(idat)), row = w * 4, a = new Uint8Array(w * h);
  let prev = new Uint8Array(row);
  for (let y = 0; y < h; y++) {
    const f = d[y * (row + 1)], line = new Uint8Array(d.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let x = 0; x < row; x++) {
      const l = x > 3 ? line[x - 4] : 0, u = prev[x], ul = x > 3 ? prev[x - 4] : 0, e = l + u - ul;
      const pa = Math.abs(e - l), pb = Math.abs(e - u), pc = Math.abs(e - ul);
      line[x] += [0, l, u, (l + u) >> 1, pa <= pb && pa <= pc ? l : pb <= pc ? u : ul][f];
    }
    for (let x = 0; x < w; x++) a[y * w + x] = line[x * 4 + 3];
    prev = line;
  }
  return { w, h, a };
}

// 1. dati e immagini
for (const [id, d] of Object.entries(MONSTERS)) {
  ok(d.id === id, `${id}: id diverso dalla chiave`);
  const bad = checkMonster(d, MONSTERS, ITEMS).filter(p => p.level === 'err');
  ok(!bad.length, `${id}: ${bad.map(p => p.text).join(' ')}`);
  ok(fs.existsSync(`public/assets/mon/${d.sprite ?? id}.png`), `${id}: manca l'immagine`);
}
for (const id of new Set(Object.values(MONSTERS).map(d => d.sprite ?? d.id))) {
  const { w, h, a } = pngAlpha(`public/assets/mon/${id}.png`);
  const t = transparency(a, w, h, CUTS[id].gap);
  console.log(`${id}: trasparente dentro la sagoma ${(t * 100).toFixed(2)}%`);
  ok(t < 0.01, `${id}: la sagoma ha buchi o zone trasparenti`);
}

// 2. sagoma: un contorno interrotto con l'interno nero deve restare pieno, un foro grande si puo' lasciare aperto
const S = 60, px = new Uint8ClampedArray(S * S * 4);
for (let i = 0; i < S * S; i++) {
  const x = i % S, y = (i / S) | 0, r = Math.hypot(x - 30, y - 30);
  px.fill(r > 18 && r < 21 && !(y < 30 && Math.abs(x - 30) < 4) ? 200 : 0, i * 4, i * 4 + 3); px[i * 4 + 3] = 255;
}
const centre = 30 * S + 30, at = (gap: number, hole = 0) => cutout(px, S, S, { ...DEFAULT_CUT, speck: 0, gap, hole });
ok(at(0)[centre] === 0 && at(6)[centre] === 1, 'la fessura del contorno non viene chiusa');
ok(at(6, 100)[centre] === 0, 'il foro grande non resta aperto');
ok(at(6)[0] === 0, 'lo sfondo non viene tolto');
ok(maskAlpha(at(6), S, S)[centre] === 255, 'l\'interno non è opaco');

// 3. riscrittura del sorgente
const src = fs.readFileSync('src/data.ts', 'utf8');
const edited = writeMonster(src, { ...MONSTERS.vmago, atk: 9, tint: 0x00aaff, drop: undefined, pr: 3 }, MONSTERS.vmago);
ok(edited.includes('atk: 9') && edited.includes('tint: 0x00aaff') && !edited.includes("drop: 'cuore_mago'"), 'modifica dei campi');
ok(edited.split('\n').filter((l, i) => l !== src.split('\n')[i]).length === 2, 'la modifica tocca righe che non deve');
ok(writeMonster(src, MONSTERS.guscio, MONSTERS.guscio) === src, 'senza modifiche il file resta identico');
const neu: MonsterDef = { ...MONSTERS.custode, id: 'prova_x', name: "L'Ombra \"X\"", tint: 0xff };
const added = writeMonster(src, neu);
ok(added.includes('  prova_x: {') && added.includes('tint: 0x0000ff'), 'mostro nuovo');
ok(removeMonster(added, 'prova_x') === src, 'aggiungere e togliere lascia il file identico');
let twice = false; try { writeMonster(src, MONSTERS.guscio); } catch { twice = true; }
ok(twice, 'un mostro esistente non va aggiunto due volte');
console.log('Mostri: tutto a posto.');
