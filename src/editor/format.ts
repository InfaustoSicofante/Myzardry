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

// ---------- oggetti dei livelli (LevelDef) ----------

/** Salta stringhe e commenti: restituisce l'indice subito dopo, o -1 se in `i` non comincia nessuno dei due. */
function skipToken(src: string, i: number): number {
  const c = src[i];
  if (c === "'" || c === '"' || c === '`') {
    for (let j = i + 1; j < src.length; j++) {
      if (src[j] === '\\') { j++; continue; }
      if (src[j] === c) return j + 1;
    }
    return src.length;
  }
  if (src.startsWith('//', i)) { const e = src.indexOf('\n', i); return e < 0 ? src.length : e; }
  if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); return e < 0 ? src.length : e + 2; }
  return -1;
}

/** Indice della parentesi che chiude quella in `open`. */
export function matchBracket(src: string, open: number): number {
  const pairs: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
  const stack: string[] = [];
  for (let i = open; i < src.length; i++) {
    const s = skipToken(src, i);
    if (s >= 0) { i = s - 1; continue; }
    const c = src[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === '}' || c === ']' || c === ')') {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

export interface Prop { key: string; start: number; valueStart: number; end: number } // end: dopo il valore (prima della virgola)

/** Proprieta' di primo livello dell'oggetto che va da `open` ('{') a `close` ('}'). */
export function objectProps(src: string, open: number, close: number): Prop[] {
  const out: Prop[] = [];
  let i = open + 1;
  while (i < close) {
    while (i < close && /[\s,]/.test(src[i])) i++;
    const s = skipToken(src, i);
    if (s >= 0 && (src[i] === '/' )) { i = s; continue; }
    if (i >= close) break;
    const start = i;
    let key = '';
    if (src[i] === "'" || src[i] === '"') { const e = skipToken(src, i); key = src.slice(i + 1, e - 1); i = e; }
    else if (src[i] === '[') { const e = matchBracket(src, i); key = src.slice(i, e + 1); i = e + 1; }
    else { const m = /^[\w$-]+/.exec(src.slice(i, close)); if (!m) break; key = m[0]; i += key.length; }
    while (i < close && /\s/.test(src[i])) i++;
    if (src[i] !== ':') break;
    i++;
    while (i < close && /\s/.test(src[i])) i++;
    const valueStart = i;
    for (; i < close; i++) {
      const t = skipToken(src, i);
      if (t >= 0) { i = t - 1; continue; }
      if ('{[('.includes(src[i])) { i = matchBracket(src, i); continue; }
      if (src[i] === ',' || src[i] === '\n' && /^\s*[\w$'"[]+\s*:/.test(src.slice(i + 1, close)) && !/[,{[(]\s*$/.test(src.slice(valueStart, i))) break;
    }
    let end = i;
    while (end > valueStart && /\s/.test(src[end - 1])) end--;
    out.push({ key, start, valueStart, end });
  }
  return out;
}

/** Trova l'oggetto del livello che contiene `map: label`: indici delle sue graffe. */
export function findLevelObject(src: string, label: string): { open: number; close: number } | null {
  const re = new RegExp(`\\bmap\\s*:\\s*${label.replace(/\$/g, '\\$')}\\b`);
  const m = re.exec(src);
  if (!m) return null;
  // risale fino alla graffa non chiusa
  for (let i = m.index; i >= 0; i--) {
    if (src[i] !== '{') continue;
    const close = matchBracket(src, i);
    if (close > m.index) return { open: i, close };
  }
  return null;
}

const ident = (k: string) => /^[A-Za-z_$][\w$]*$/.test(k);
const str = (s: string) => (s.includes("'") && !s.includes('"') ? JSON.stringify(s) : quote(s));

/** Scrive un valore come letterale JS nello stile di levels.ts, su una riga se ci sta. */
export function jsLiteral(v: unknown, indent = '', width = 110): string {
  if (v === null || v === undefined) return 'undefined';
  if (typeof v === 'string') return str(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const inner = indent + '  ';
  if (Array.isArray(v)) {
    const one = `[${v.map(x => jsLiteral(x, inner, Infinity)).join(', ')}]`;
    if (one.length + indent.length <= width || !v.length) return one;
    return `[\n${v.map(x => inner + jsLiteral(x, inner, width) + ',').join('\n')}\n${indent}]`;
  }
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  if (!entries.length) return '{}';
  const key = (k: string) => (ident(k) ? k : str(k));
  const one = `{ ${entries.map(([k, x]) => `${key(k)}: ${jsLiteral(x, inner, Infinity)}`).join(', ')} }`;
  if (one.length + indent.length <= width) return one;
  return `{\n${entries.map(([k, x]) => `${inner}${key(k)}: ${jsLiteral(x, inner, width)},`).join('\n')}\n${indent}}`;
}

/** Cambia i campi indicati del LevelDef con `map: label`. Un valore undefined toglie il campo.
 *  I campi non nominati restano com'erano, commenti compresi. */
export function setLevelFields(src: string, label: string, fields: Record<string, unknown>): string {
  const obj = findLevelObject(src, label);
  if (!obj) throw new Error(`Livello con map: ${label} non trovato`);
  return setObjectFields(src, obj, fields);
}

/** Come setLevelFields, per un oggetto qualsiasi del sorgente (graffe in obj.open e obj.close). */
export function setObjectFields(src: string, obj: { open: number; close: number }, fields: Record<string, unknown>,
  literal: (key: string, v: unknown, indent: string) => string = (k, v, indent) => jsLiteral(v, indent, 110 - k.length - 2)): string {
  const props = objectProps(src, obj.open, obj.close);
  const lineStart = src.lastIndexOf('\n', props[0]?.start ?? obj.open) + 1;
  const indent = props.length ? /^[ \t]*/.exec(src.slice(lineStart))![0] : '    ';
  const edits: { from: number; to: number; text: string }[] = [];
  const missing: string[] = [];
  for (const [k, v] of Object.entries(fields)) {
    const p = props.find(p => p.key === k);
    if (p && v === undefined) {
      // toglie la proprieta' con la sua virgola; se e' l'unica sulla riga toglie la riga
      let from = p.start, to = p.end;
      if (src[to] === ',') to++;
      const ls = src.lastIndexOf('\n', from - 1) + 1, le = src.indexOf('\n', to);
      if (/^\s*$/.test(src.slice(ls, from)) && /^\s*(\/\/.*)?$/.test(src.slice(to, le < 0 ? src.length : le))) { from = ls - 1; to = le < 0 ? src.length : le; }
      else while (src[to] === ' ') to++;
      edits.push({ from, to, text: '' });
    } else if (p) edits.push({ from: p.valueStart, to: p.end, text: literal(k, v, indent) });
    else if (v !== undefined) missing.push(k);
  }
  if (missing.length) {
    // nuove proprieta' prima della graffa di chiusura, una per riga
    let at = obj.close;
    while (at > obj.open && /\s/.test(src[at - 1])) at--;
    const comma = src[at - 1] === ',' || src[at - 1] === '{' ? '' : ',';
    edits.push({ from: at, to: at, text: comma + missing.map(k => `\n${indent}${k}: ${literal(k, fields[k], indent)},`).join('') });
  }
  edits.sort((a, b) => b.from - a.from);
  for (const e of edits) src = src.slice(0, e.from) + e.text + src.slice(e.to);
  return src;
}

/** Aggiunge un piano nuovo: la costante della mappa prima di LEVELS e la voce `key: {...}` in fondo a LEVELS. */
export function insertLevel(src: string, label: string, key: string, rows: string[], def: Record<string, unknown>): string {
  const at = src.search(/\n(export\s+)?const\s+LEVELS\b/);
  if (at < 0) throw new Error('LEVELS non trovato');
  if (new RegExp(`\\bconst\\s+${label}\\b`).test(src)) throw new Error(`Esiste già una costante ${label}`);
  src = src.slice(0, at) + `\n\nconst ${label} = ${arrayLiteral(rows)};\n` + src.slice(at);
  const open = src.indexOf('{', src.search(/\n(export\s+)?const\s+LEVELS\b/));
  const close = matchBracket(src, open);
  if (objectProps(src, open, close).some(p => p.key === key)) throw new Error(`Il piano ${key} esiste già`);
  const body = Object.entries(def).filter(([, v]) => v !== undefined)
    .map(([k, v]) => `    ${k}: ${k === 'map' ? label : jsLiteral(v, '    ', 106 - k.length)},`).join('\n');
  let end = close;
  while (/\s/.test(src[end - 1])) end--;
  const comma = src[end - 1] === ',' || src[end - 1] === '{' ? '' : ',';
  return src.slice(0, end) + `${comma}\n  ${/^-?\d+$/.test(key) ? key : `[${key}]`}: {\n${body}\n  },` + src.slice(end);
}
