// Legge, controlla e riscrive le voci di MONSTERS in src/data.ts. Usato dall'editor dei mostri nel browser,
// dal plugin di Vite che salva e dai test: niente DOM e niente file qui dentro.
import type { MonsterDef } from '../data';
import { jsLiteral, matchBracket, objectProps, setObjectFields } from './format';

/** Campi scritti dall'editor, nell'ordine e nelle righe usate in src/data.ts. */
const ROWS: (keyof MonsterDef)[][] = [
  ['id', 'name', 'plural', 'unknownName'],
  ['hp', 'def', 'atk', 'dmg', 'attacks', 'xp', 'gold', 'count', 'level', 'pr'],
  ['ability', 'sprite', 'tint', 'drop', 'weakMagic'],
  ['special'],
];
export const MONSTER_FIELDS = ROWS.flat();
export const ID_RE = /^[a-z][a-z0-9_]{0,31}$/;

const literal = (k: string, v: unknown, indent = '') =>
  k === 'tint' && typeof v === 'number' ? `0x${v.toString(16).padStart(6, '0')}` : jsLiteral(v, indent, Infinity);

function monstersObject(src: string) {
  const at = src.search(/\bconst\s+MONSTERS\b[^=]*=\s*\{/);
  if (at < 0) throw new Error('MONSTERS non trovato');
  const open = src.indexOf('{', src.indexOf('=', at));
  return { open, close: matchBracket(src, open) };
}
function entry(src: string, id: string) {
  const o = monstersObject(src);
  const p = objectProps(src, o.open, o.close).find(p => p.key === id);
  return p ? { prop: p, open: p.valueStart, close: p.end - 1 } : null;
}

export const monsterLiteral = (def: MonsterDef) => {
  const rows = ROWS.map(r => r.filter(k => def[k] !== undefined).map(k => `${k}: ${literal(k, def[k])}`).join(', ')).filter(Boolean);
  return `{\n${rows.map(r => `    ${r},`).join('\n')}\n  }`;
};

/** Aggiunge il mostro, oppure cambia solo i campi diversi da `before` lasciando il resto com'e' scritto. */
export function writeMonster(src: string, def: MonsterDef, before?: MonsterDef): string {
  const e = entry(src, def.id);
  if (!before) {
    if (e) throw new Error(`Il mostro "${def.id}" esiste già`);
    const { open, close } = monstersObject(src);
    let end = close;
    while (/\s/.test(src[end - 1])) end--;
    const comma = src[end - 1] === ',' || end - 1 === open ? '' : ',';
    return `${src.slice(0, end)}${comma}\n  ${def.id}: ${monsterLiteral(def)},\n${src.slice(close)}`;
  }
  if (!e) throw new Error(`Il mostro "${def.id}" non c'è più in src/data.ts`);
  const changes: Record<string, unknown> = {};
  for (const k of MONSTER_FIELDS) if (JSON.stringify(def[k]) !== JSON.stringify(before[k])) changes[k] = def[k];
  return setObjectFields(src, e, changes, literal);
}

export function removeMonster(src: string, id: string): string {
  const e = entry(src, id);
  if (!e) throw new Error(`Il mostro "${id}" non c'è in src/data.ts`);
  const from = src.lastIndexOf('\n', e.prop.start);
  let to = e.prop.end;
  if (src[to] === ',') to++;
  return src.slice(0, from) + src.slice(to);
}

export interface Problem { level: 'err' | 'warn'; text: string }
const int = (v: unknown, min: number) => typeof v === 'number' && Number.isInteger(v) && v >= min;
const dice = (v: unknown) => Array.isArray(v) && v.length === 3 && int(v[0], 0) && int(v[1], 1) && Number.isInteger(v[2]);

/** Errori che impediscono di salvare e avvisi. `others`: gli altri mostri; `items`: id degli oggetti. */
export function checkMonster(d: MonsterDef, others: Record<string, MonsterDef>, items: Record<string, unknown>): Problem[] {
  const out: Problem[] = [];
  const err = (text: string) => out.push({ level: 'err', text }), warn = (text: string) => out.push({ level: 'warn', text });
  if (!ID_RE.test(d.id)) err('Identificativo: solo lettere minuscole, cifre e _, e deve iniziare con una lettera.');
  if (!d.name?.trim()) err('Manca il nome.');
  if (!d.plural?.trim()) err('Manca il plurale.');
  if (!d.unknownName?.trim()) err('Manca il nome da non identificato.');
  if (d.name && Object.values(others).some(o => o.id !== d.id && o.name === d.name)) err('Un altro mostro ha già questo nome.');
  if (!dice(d.hp)) err('Punti vita: dadi non validi.');
  if (!dice(d.dmg)) err('Danno: dadi non validi.');
  if (!dice(d.gold)) err('Oro: dadi non validi.');
  if (!int(d.level, 1)) err('Il livello deve essere almeno 1.');
  if (!int(d.attacks, 1)) err('Serve almeno un attacco per turno.');
  if (!int(d.xp, 0)) err('Esperienza non valida.');
  if (!int(d.def, 0) || !int(d.atk, 0)) err('Attacco e Difesa devono essere numeri interi da 0 in su.');
  if (d.pr !== undefined && !int(d.pr, 0)) err('Punti Risonanza non validi.');
  if (!Array.isArray(d.count) || !int(d.count[0], 1) || !int(d.count[1], 1) || d.count[1] < d.count[0]) err('Quanti ne compaiono: il massimo non può essere sotto il minimo.');
  if (d.special && (!dice(d.special.dice) || !int(d.special.every, 1) || !d.special.text?.trim())) err('Mossa speciale: servono turni, dadi e testo.');
  if (d.drop && !items[d.drop]) err(`L'oggetto lasciato "${d.drop}" non esiste.`);
  if (d.sprite && !others[d.sprite]) err(`L'immagine viene da "${d.sprite}", che non esiste.`);
  if (d.sprite && others[d.sprite]?.sprite) err('L\'immagine va presa da un mostro che ne ha una sua.');
  if (d.ability === 'boss' && d.count?.[1] > 1) warn('È un boss ma può comparire in più copie.');
  if (d.drop && d.ability !== 'boss') warn('L\'oggetto lasciato funziona solo per i boss.');
  return out;
}
