// Formato delle mappe: array di stringhe di uguale lunghezza, una per riga, come FLOOR1 in src/data.ts.
// Usato sia dall'editor nel browser sia dal plugin di Vite che legge e riscrive i sorgenti.

export interface FoundMap {
  /** Etichetta leggibile: nome della costante o della proprieta, con l'id del livello se c'e. */
  label: string;
  /** Posizione dell'array tra le mappe trovate nel file, per ritrovarlo al salvataggio. */
  index: number;
  rows: string[];
  start: number; // offset di '['
  end: number;   // offset subito dopo ']'
}

/** Legge una stringa JS tra apici singoli o doppi a partire da `i` (che punta all'apice). */
function readString(src: string, i: number): { value: string; next: number } | null {
  const q = src[i];
  if (q !== "'" && q !== '"') return null;
  let out = '';
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') {
      const n = src[++j];
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
    } else if (c === q) return { value: out, next: j + 1 };
    else if (c === '\n') return null;
    else out += c;
  }
  return null;
}

/** Prova a leggere un array fatto solo di stringhe a partire da '[' in `i`. */
function readStringArray(src: string, i: number): { rows: string[]; end: number } | null {
  const rows: string[] = [];
  let j = i + 1;
  const skip = () => {
    for (;;) {
      while (j < src.length && /[\s,]/.test(src[j])) j++;
      if (src.startsWith('//', j)) { while (j < src.length && src[j] !== '\n') j++; continue; }
      if (src.startsWith('/*', j)) { const e = src.indexOf('*/', j + 2); j = e < 0 ? src.length : e + 2; continue; }
      break;
    }
  };
  for (;;) {
    skip();
    if (src[j] === ']') return { rows, end: j + 1 };
    const s = readString(src, j);
    if (!s) return null;
    rows.push(s.value);
    j = s.next;
  }
}

/** Una griglia e' plausibile se ha almeno 3 righe di uguale lunghezza e contiene della roccia. */
export function looksLikeMap(rows: string[]) {
  return rows.length >= 3 && rows[0].length >= 3 && rows.every(r => r.length === rows[0].length) && rows.some(r => r.includes('#'));
}

/** Trova tutte le mappe (array di stringhe) in un sorgente TypeScript. */
export function findMaps(src: string): FoundMap[] {
  const out: FoundMap[] = [];
  for (let i = src.indexOf('['); i >= 0; i = src.indexOf('[', i + 1)) {
    const arr = readStringArray(src, i);
    if (!arr || !looksLikeMap(arr.rows)) continue;
    const before = src.slice(Math.max(0, i - 400), i);
    const m = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]*)?=\s*$/.exec(before) ?? /([A-Za-z_$][\w$]*)\s*:\s*$/.exec(before);
    let label = m ? m[1] : `mappa ${out.length + 1}`;
    if (m && !/const|let|var/.test(m[0])) {
      const ids = [...before.matchAll(/\b(?:id|name|nome)\s*:\s*['"]([^'"]+)['"]/g)];
      if (ids.length) label = `${ids[ids.length - 1][1]}.${label}`;
    }
    out.push({ label, index: out.length, rows: arr.rows, start: i, end: arr.end });
    i = arr.end - 1;
  }
  return out;
}

export const quote = (row: string) => `'${row.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Scrive l'array nello stile di src/data.ts, rientrato come la riga che lo apre. */
export function arrayLiteral(rows: string[], indent = '') {
  return `[\n${rows.map(r => `${indent}  ${quote(r)},`).join('\n')}\n${indent}]`;
}

/** Sostituisce nel sorgente la mappa numero `index` con le nuove righe. */
export function replaceMap(src: string, index: number, label: string, rows: string[]): string {
  const found = findMaps(src)[index];
  if (!found || found.label !== label) throw new Error(`Mappa ${label} non trovata (il file e' cambiato?)`);
  const lineStart = src.lastIndexOf('\n', found.start) + 1;
  const indent = /^\s*/.exec(src.slice(lineStart))![0];
  return src.slice(0, found.start) + arrayLiteral(rows, indent) + src.slice(found.end);
}

export function toTypeScript(name: string, rows: string[]) {
  const id = name.replace(/[^\w$]/g, '_').replace(/^(\d)/, '_$1') || 'MAPPA';
  return `export const ${id} = ${arrayLiteral(rows)};\n`;
}

/** Interpreta testo incollato: array TypeScript oppure righe semplici. Le righe corte vengono completate con roccia. */
export function parseText(text: string): { name?: string; rows: string[] } {
  const ts = findMaps(text);
  if (ts.length) return { name: ts[0].label, rows: ts[0].rows };
  // array con righe di lunghezza diversa: accettalo comunque
  const i = text.indexOf('[');
  if (i >= 0) {
    const arr = readStringArray(text, i);
    if (arr && arr.rows.length) return { rows: pad(arr.rows) };
  }
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return { rows: pad(lines) };
}

function pad(rows: string[]) {
  const w = Math.max(3, ...rows.map(r => r.length));
  return rows.map(r => r.replace(/ /g, '#').padEnd(w, '#'));
}

type Pos = { x: number; y: number; dir: number } | null;
const posLiteral = (p: { x: number; y: number; dir: number }) => `{ x: ${p.x}, y: ${p.y}, dir: ${p.dir} }`;

/** Aggiorna `start` e `arrive` del LevelDef che contiene `map: label`. Toglie arrive se e' null. */
export function setLevelPositions(src: string, label: string, start: Pos, arrive: Pos): string {
  const re = new RegExp(`\\bmap\\s*:\\s*${label.replace(/[$]/g, '\\$')}\\b`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    // il resto dell'oggetto: fino alla prossima `map:` o alla fine
    const from = m.index + m[0].length;
    const rest = src.slice(from);
    const stops = [/\bmap\s*:/, /\n\s*\d+\s*:\s*\{/, /\n\};/].map(r => rest.search(r)).filter(i => i >= 0);
    const end = from + (stops.length ? Math.min(...stops) : rest.length);
    let block = src.slice(from, end);
    const posRe = (k: string) => new RegExp(`(\\b${k}\\s*:\\s*)\\{[^}]*\\}`);
    if (start) block = block.replace(posRe('start'), (_, a) => a + posLiteral(start));
    if (arrive) {
      if (posRe('arrive').test(block)) block = block.replace(posRe('arrive'), (_, a) => a + posLiteral(arrive));
      else block = block.replace(/(\n([ \t]*)start\s*:\s*\{[^}]*\},?[^\n]*)/, (_, line, ind) => `${line}\n${ind}arrive: ${posLiteral(arrive)},`);
    } else block = block.replace(/\n[ \t]*arrive\s*:\s*\{[^}]*\},?[^\n]*/, '');
    src = src.slice(0, from) + block + src.slice(end);
    re.lastIndex = from;
  }
  return src;
}
