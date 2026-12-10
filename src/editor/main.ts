// Editor delle mappe di Abissi di Morvane.
// Disegna le stesse griglie ASCII che legge il gioco e le mostra come la mappa del gioco (stessi muri, stesse diagonali).
import { DIRS8, canMove, cellAt, diagSegments, isDiag, wallSegments } from '../grid';
import { LEVELS, levelMap, type LevelDef } from '../levels';
import { parseText, toTypeScript } from './format';

// ---------- caselle ----------
interface Tile { ch: string; name: string; color: string; icon?: string; iconColor?: string; key?: string }
const TILES: Tile[] = [
  { ch: '#', name: 'Roccia', color: '#14100b', key: '1' },
  { ch: '.', name: 'Pavimento', color: '#3a3226', key: '2' },
  { ch: '\\', name: 'Corridoio diagonale \\', color: '#3a3226', key: '3' },
  { ch: '/', name: 'Corridoio diagonale /', color: '#3a3226', key: '4' },
  { ch: 'D', name: 'Porta', color: '#3a3226', key: '5' },
  { ch: 'T', name: 'Trappola', color: '#3a3226', icon: '✶', iconColor: '#e0573e', key: '6' },
  { ch: 'C', name: 'Scrigno', color: '#3a3226', icon: '▣', iconColor: '#d9a640', key: '7' },
  { ch: '<', name: 'Scale verso l\'alto', color: '#3a3226', icon: '↑', iconColor: '#d8b45a', key: '8' },
  { ch: '>', name: 'Scale verso il basso', color: '#3a3226', icon: '↓', iconColor: '#d8b45a', key: '9' },
  { ch: 'B', name: 'Boss', color: '#3a3226', icon: '☠', iconColor: '#7dff6a', key: '0' },
  { ch: 'F', name: 'Scontro fisso', color: '#3a3226', icon: '⚔', iconColor: '#ff9a5c', key: '-' },
  { ch: 'P', name: 'Miasma', color: '#2f4a2a', icon: '≈', iconColor: '#7dff6a', key: '=' },
  { ch: 'L', name: 'Leva', color: '#3a3226', icon: '⊥', iconColor: '#9fc4ff' },
];
const tileOf = (ch: string) => TILES.find(t => t.ch === ch);
const DIR_NAMES = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];

// ---------- stato ----------
interface Start { x: number; y: number; dir: number }
type Meta = Omit<LevelDef, 'map' | 'start' | 'arrive'>;
/** Quarti di giro mostrati in anteprima per ogni leva (solo vista, non si salva). */
const rot: Record<string, number> = {};
const rotating = () => Object.values(rot).some(v => v % 4);
interface MapDoc {
  name: string;
  rows: string[];
  start: Start | null;
  arrive?: Start | null;
  /** Numero del piano in LEVELS (src/levels.ts), se la mappa viene dal gioco. */
  level?: number;
  /** Nome del piano in LEVELS: i numeri dei piani possono cambiare, il nome identifica la mappa. */
  levelName?: string;
  /** Righe come sono nei file del gioco, per sapere se ci sono modifiche non salvate. */
  saved?: string;
}
interface History { undo: string[]; redo: string[] }

const STORE = 'morvane-editor-v1';
let maps: MapDoc[] = [];
let cur = 0;
const hist = new WeakMap<MapDoc, History>();
let brush = '.';
type ToolId = 'pen' | 'line' | 'rect' | 'box' | 'fill' | 'pick' | 'start' | 'arrive';
let tool: ToolId = 'pen';
let srcAvailable = false;
const levelLabel = (n: number) => `${n} · ${LEVELS[n].name}`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const doc = () => maps[cur];
const W = () => doc().rows[0].length;
const H = () => doc().rows.length;
const historyOf = (m: MapDoc) => { let h = hist.get(m); if (!h) { h = { undo: [], redo: [] }; hist.set(m, h); } return h; };
const snapshot = (m: MapDoc) => JSON.stringify({ rows: m.rows, start: m.start, arrive: m.arrive ?? null });
/** Metadati del piano (boss, scontri, scrigni, leve) come sono in src/levels.ts: l'editor li mostra e li controlla. */
const meta = (m: MapDoc = doc()): Meta | null => (m.level !== undefined && LEVELS[m.level] ? LEVELS[m.level] as Meta : null);
const isDirty = (m: MapDoc) => m.level !== undefined && m.saved !== JSON.stringify([m.rows, m.start, m.arrive ?? null]);

function pushUndo() {
  const h = historyOf(doc());
  h.undo.push(snapshot(doc()));
  if (h.undo.length > 200) h.undo.shift();
  h.redo.length = 0;
}
function restore(json: string) { const s = JSON.parse(json); doc().rows = s.rows; doc().start = s.start; doc().arrive = s.arrive; changed(); }
function undo() { const h = historyOf(doc()); const s = h.undo.pop(); if (s) { h.redo.push(snapshot(doc())); restore(s); } }
function redo() { const h = historyOf(doc()); const s = h.redo.pop(); if (s) { h.undo.push(snapshot(doc())); restore(s); } }

function setCell(x: number, y: number, ch: string) {
  if (x < 0 || y < 0 || x >= W() || y >= H()) return;
  const r = doc().rows[y];
  if (r[x] === ch) return;
  doc().rows[y] = r.slice(0, x) + ch + r.slice(x + 1);
}

function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ maps, cur })); } catch { /* memoria locale non disponibile */ }
}
function load(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '');
    if (Array.isArray(s.maps) && s.maps.length) { maps = s.maps; cur = Math.min(s.cur ?? 0, maps.length - 1); return true; }
  } catch { /* niente salvataggio */ }
  return false;
}

// ---------- vista ----------
const stage = $<HTMLCanvasElement>('stage');
const g = stage.getContext('2d')!;
const view = { cell: 28, ox: 20, oy: 20 };
let hover: { x: number; y: number } | null = null;
let preview: { x: number; y: number; ch: string }[] = [];
let flash: { x: number; y: number; until: number } | null = null;
let reach = new Set<string>();

function resizeCanvas() {
  const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  stage.width = Math.round(r.width * dpr); stage.height = Math.round(r.height * dpr);
  draw();
}

function fitView() {
  const r = stage.getBoundingClientRect();
  view.cell = Math.max(6, Math.min(48, Math.floor(Math.min((r.width - 40) / W(), (r.height - 40) / H()))));
  view.ox = Math.round((r.width - view.cell * W()) / 2);
  view.oy = Math.round((r.height - view.cell * H()) / 2);
}

function rowsWithPreview(): string[] {
  const md = meta();
  if (md && rotating()) return levelMap({ ...md, map: doc().rows } as LevelDef, rot);
  if (!preview.length) return doc().rows;
  const rows = doc().rows.slice();
  for (const p of preview) {
    if (p.x < 0 || p.y < 0 || p.x >= W() || p.y >= H()) continue;
    rows[p.y] = rows[p.y].slice(0, p.x) + p.ch + rows[p.y].slice(p.x + 1);
  }
  return rows;
}

function draw() {
  const dpr = devicePixelRatio || 1;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cw = stage.width / dpr, chh = stage.height / dpr;
  g.fillStyle = '#050403'; g.fillRect(0, 0, cw, chh);
  if (!doc()) return;
  const map = rowsWithPreview();
  const c = view.cell, w = map[0].length, h = map.length;
  const solid = (x: number, y: number) => cellAt(map, x, y) === '#';
  const showChars = $<HTMLInputElement>('showchars').checked;
  const showGrid = $<HTMLInputElement>('showgrid').checked;
  const showUnreach = $<HTMLInputElement>('showunreach').checked;
  const x0 = Math.max(0, Math.floor(-view.ox / c)), y0 = Math.max(0, Math.floor(-view.oy / c));
  const x1 = Math.min(w, Math.ceil((cw - view.ox) / c)), y1 = Math.min(h, Math.ceil((chh - view.oy) / c));

  g.fillStyle = '#14100b';
  g.fillRect(view.ox, view.oy, w * c, h * c);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const ch = map[y][x];
    if (ch === '#') continue;
    const px = view.ox + x * c, py = view.oy + y * c;
    const t = tileOf(ch);
    g.fillStyle = t?.color ?? '#3a3226';
    if (isDiag(ch)) {
      const m = ch === '\\' ? 1 : -1, cx = px + c / 2, h2 = c / 2;
      const pts = [[-1, -1], [0, -1], [1, 0], [1, 1], [0, 1], [-1, 0]];
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo : g.moveTo).call(g, cx + u * m * h2, py + (v + 1) * h2));
      g.fill();
    } else g.fillRect(px, py, c, c);
    if (showUnreach && reach.size && !reach.has(`${x},${y}`)) { g.fillStyle = 'rgba(255,60,40,0.28)'; g.fillRect(px, py, c, c); }
  }
  // muri, come li calcola il gioco
  g.strokeStyle = '#c8b48a'; g.lineWidth = Math.max(1.2, c / 12); g.lineCap = 'round';
  g.beginPath();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const ch = map[y][x];
    if (ch === '#') continue;
    const px = view.ox + x * c, py = view.oy + y * c;
    for (const [ax, ay, bx, by] of isDiag(ch) ? diagSegments(map, x, y) : wallSegments(map, x, y)) {
      g.moveTo(px + (ax + 1) * c / 2, py + (ay + 1) * c / 2);
      g.lineTo(px + (bx + 1) * c / 2, py + (by + 1) * c / 2);
    }
  }
  g.stroke();
  // oggetti
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const ch = map[y][x];
    if (ch === '#' || ch === '.' || isDiag(ch)) continue;
    const px = view.ox + x * c, py = view.oy + y * c;
    const t = tileOf(ch);
    if (ch === 'D') {
      g.fillStyle = '#a0703a';
      const ns = solid(x - 1, y) && solid(x + 1, y);
      if (ns) g.fillRect(px + 1, py + c * 0.4, c - 2, c * 0.2); else g.fillRect(px + c * 0.4, py + 1, c * 0.2, c - 2);
    } else if (t?.icon) {
      g.fillStyle = t.iconColor ?? '#fff'; g.font = `${Math.round(c * 0.7)}px Georgia, serif`;
      g.fillText(t.icon, px + c / 2, py + c / 2 + 1);
    } else if (!t && !showChars) {
      // carattere che l'editor non conosce ancora: lo mostro com'e'
      g.fillStyle = '#e07ad8'; g.font = `bold ${Math.round(c * 0.6)}px Consolas, monospace`;
      g.fillText(ch, px + c / 2, py + c / 2 + 1);
    }
  }
  if (showChars && c >= 10) {
    g.font = `${Math.round(c * 0.5)}px Consolas, monospace`;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const ch = map[y][x];
      g.fillStyle = ch === '#' ? 'rgba(200,180,140,0.25)' : tileOf(ch) ? 'rgba(255,255,255,0.75)' : '#e07ad8';
      g.fillText(ch, view.ox + x * c + c / 2, view.oy + y * c + c / 2 + 1);
    }
  }
  if (showGrid && c >= 8) {
    g.strokeStyle = 'rgba(216,180,90,0.10)'; g.lineWidth = 1; g.beginPath();
    for (let x = x0; x <= x1; x++) { g.moveTo(view.ox + x * c + 0.5, view.oy + y0 * c); g.lineTo(view.ox + x * c + 0.5, view.oy + y1 * c); }
    for (let y = y0; y <= y1; y++) { g.moveTo(view.ox + x0 * c, view.oy + y * c + 0.5); g.lineTo(view.ox + x1 * c, view.oy + y * c + 0.5); }
    g.stroke();
  }
  g.strokeStyle = '#4a3b28'; g.lineWidth = 1; g.strokeRect(view.ox - 0.5, view.oy - 0.5, w * c + 1, h * c + 1);
  // metadati del piano: nomi di boss, scontri e scrigni, quadrati delle sezioni rotanti
  const md = meta();
  if (md) {
    if (c >= 22) {
      g.font = `${Math.max(9, Math.round(c * 0.3))}px Consolas, monospace`; g.fillStyle = 'rgba(255,255,255,0.8)';
      const label = (k: string, t: string) => { const [x, y] = k.split(',').map(Number); g.fillText(t, view.ox + x * c + c / 2, view.oy + y * c + c * 0.92); };
      for (const [k, v] of Object.entries(md.bosses ?? {})) label(k, v);
      for (const [k, v] of Object.entries(md.fights ?? {})) label(k, v.join('+'));
      for (const [k, v] of Object.entries(md.chests ?? {})) label(k, v);
    }
    for (const r of md.rotors ?? []) {
      g.strokeStyle = '#9fc4ff'; g.setLineDash([5, 4]); g.lineWidth = 2;
      g.strokeRect(view.ox + r.x * c, view.oy + r.y * c, r.size * c, r.size * c); g.setLineDash([]);
      const [lx, ly] = r.lever.split(',').map(Number);
      g.beginPath(); g.moveTo(view.ox + lx * c + c / 2, view.oy + ly * c + c / 2);
      g.lineTo(view.ox + (r.x + r.size / 2) * c, view.oy + (r.y + r.size / 2) * c); g.stroke();
    }
  }
  // partenza (rossa) e arrivo risalendo (azzurro)
  const arrow = (st: Start | null | undefined, color: string) => {
    if (!st) return;
    g.save(); g.translate(view.ox + st.x * c + c / 2, view.oy + st.y * c + c / 2); g.rotate(st.dir * Math.PI / 4);
    g.fillStyle = color; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath();
    g.moveTo(0, -c * 0.38); g.lineTo(c * 0.3, c * 0.3); g.lineTo(-c * 0.3, c * 0.3); g.closePath(); g.fill(); g.stroke();
    g.restore();
  };
  arrow(doc().arrive, '#5ab4ff');
  arrow(doc().start, '#ff5a3a');
  // cursore e segnalazioni
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < w && hover.y < h) {
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(view.ox + hover.x * c + 1, view.oy + hover.y * c + 1, c - 2, c - 2);
  }
  if (flash && performance.now() < flash.until) {
    const a = 0.5 + 0.5 * Math.sin(performance.now() / 80);
    g.strokeStyle = `rgba(255,220,80,${a})`; g.lineWidth = 3;
    g.strokeRect(view.ox + flash.x * c - 3, view.oy + flash.y * c - 3, c + 6, c + 6);
    requestAnimationFrame(draw);
  }
}

// ---------- controllo della mappa ----------
interface Problem { level: 'err' | 'warn' | 'info'; text: string; at?: { x: number; y: number } }

function computeReach(map: string[], start: Start | null): Set<string> {
  const seen = new Set<string>();
  let s = start;
  if (!s || cellAt(map, s.x, s.y) === '#') {
    outer: for (let y = 0; y < map.length; y++) for (let x = 0; x < map[0].length; x++) if (map[y][x] !== '#') { s = { x, y, dir: 0 }; break outer; }
  }
  if (!s) return seen;
  const q = [[s.x, s.y]]; seen.add(`${s.x},${s.y}`);
  while (q.length) {
    const [x, y] = q.pop()!;
    for (let d = 0; d < 8; d++) {
      if (!canMove(map, x, y, d)) continue;
      const k = `${x + DIRS8[d].x},${y + DIRS8[d].y}`;
      if (!seen.has(k)) { seen.add(k); q.push([x + DIRS8[d].x, y + DIRS8[d].y]); }
    }
  }
  return seen;
}

function check(): Problem[] {
  const map = doc().rows, w = W(), h = H(), st = doc().start;
  const out: Problem[] = [];
  const counts: Record<string, number> = {};
  const unknown = new Map<string, { x: number; y: number }>();
  let firstUnreach: { x: number; y: number } | null = null, unreach = 0, open = 0, edge = 0;
  const shown = rowsWithPreview();
  reach = computeReach(shown, st);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = map[y][x];
    counts[ch] = (counts[ch] ?? 0) + 1;
    if (ch === '#') continue;
    open++;
    if (!tileOf(ch) && !unknown.has(ch)) unknown.set(ch, { x, y });
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { if (!edge) out.push({ level: 'warn', text: `Casella aperta sul bordo (${x}, ${y}): il gioco la chiude con roccia, meglio un bordo di roccia.`, at: { x, y } }); edge++; }
    if (isDiag(ch)) {
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        if (cellAt(map, x + dx, y + dy) !== '#') { out.push({ level: 'err', text: `Diagonale in (${x}, ${y}): le caselle accanto (nord, sud, est, ovest) devono essere roccia.`, at: { x, y } }); break; }
      }
    }
    if (ch === 'D') {
      const s = (dx: number, dy: number) => cellAt(map, x + dx, y + dy) === '#';
      if (!((s(-1, 0) && s(1, 0)) || (s(0, -1) && s(0, 1)))) out.push({ level: 'warn', text: `Porta in (${x}, ${y}) senza muri su due lati opposti: nel gioco sembrerà sospesa.`, at: { x, y } });
    }
    if (shown[y][x] !== '#' && !reach.has(`${x},${y}`)) { unreach++; firstUnreach ??= { x, y }; }
  }
  if (!st) out.unshift({ level: 'err', text: 'Manca la partenza: usa lo strumento Partenza.' });
  else if (cellAt(map, st.x, st.y) === '#') out.unshift({ level: 'err', text: `La partenza (${st.x}, ${st.y}) è nella roccia.`, at: st });
  if (doc().arrive && cellAt(map, doc().arrive!.x, doc().arrive!.y) === '#') out.push({ level: 'err', text: 'L\'arrivo risalendo è nella roccia.', at: doc().arrive! });
  if (unreach) out.push({ level: 'warn', text: `${unreach} caselle non si raggiungono dalla partenza (in rosso).`, at: firstUnreach! });
  out.push(...checkMeta(map));
  for (const [ch, at] of unknown) out.push({ level: 'warn', text: `Carattere "${ch}" non ancora conosciuto dall'editor (lo disegno in viola).`, at });
  if (!out.some(p => p.level !== 'info')) out.push({ level: 'info', text: '✓ Nessun problema trovato.' });
  const objs = TILES.filter(t => !'#.'.includes(t.ch) && counts[t.ch]).map(t => `${t.name}: ${counts[t.ch]}`);
  out.push({ level: 'info', text: `${w}×${h}, ${open} caselle percorribili${objs.length ? '. ' + objs.join(', ') : ''}.` });
  return out;
}

/** Confronta la mappa con i metadati del piano in src/levels.ts. */
function checkMeta(map: string[]): Problem[] {
  const md = meta();
  if (!md) return [];
  const out: Problem[] = [];
  const pos = (k: string) => { const [x, y] = k.split(',').map(Number); return { x, y }; };
  const cells = (ch: string) => { const r: string[] = []; map.forEach((row, y) => [...row].forEach((c, x) => { if (c === ch) r.push(`${x},${y}`); })); return r; };
  const pairs: [string, Record<string, unknown> | undefined, string, string][] = [
    ['B', md.bosses, 'boss', 'bosses'], ['F', md.fights, 'scontro fisso', 'fights'], ['C', md.chests, 'scrigno', 'chests'],
  ];
  for (const [ch, rec, what, field] of pairs) {
    for (const k of Object.keys(rec ?? {})) if (cellAt(map, pos(k).x, pos(k).y) !== ch)
      out.push({ level: 'warn', text: `In levels.ts c'è un ${what} in (${k}) (${field}), ma lì la mappa non ha "${ch}".`, at: pos(k) });
    if (ch !== 'C') for (const k of cells(ch)) if (!(rec ?? {})[k])
      out.push({ level: ch === 'B' ? 'warn' : 'warn', text: `"${ch}" in (${k}) non ha una voce in ${field} di levels.ts${ch === 'B' ? ' (il gioco usa il Custode)' : ''}.`, at: pos(k) });
  }
  for (const k of Object.keys(md.wings ?? {})) if (!md.bosses?.[k]) out.push({ level: 'warn', text: `wings ha la cella (${k}) che non è un boss.`, at: pos(k) });
  if (cells('>').length && md.down === undefined) out.push({ level: 'warn', text: 'Ci sono scale verso il basso ma il piano non ha "down" in levels.ts.', at: pos(cells('>')[0]) });
  if (!cells('<').length) out.push({ level: 'warn', text: 'Il piano non ha scale verso l\'alto ("<").' });
  const levers = new Set((md.rotors ?? []).map(r => r.lever));
  for (const k of cells('L')) if (!levers.has(k)) out.push({ level: 'warn', text: `Leva in (${k}) senza sezione rotante in rotors di levels.ts.`, at: pos(k) });
  for (const r of md.rotors ?? []) {
    const l = pos(r.lever);
    if (cellAt(map, l.x, l.y) !== 'L') out.push({ level: 'warn', text: `La leva della sezione rotante in (${r.lever}) non è una "L" sulla mappa.`, at: l });
    if (r.x < 0 || r.y < 0 || r.x + r.size > map[0].length || r.y + r.size > map.length) { out.push({ level: 'err', text: `Sezione rotante in (${r.x}, ${r.y}) di lato ${r.size} esce dalla mappa.`, at: { x: r.x, y: r.y } }); continue; }
    if (l.x >= r.x && l.y >= r.y && l.x < r.x + r.size && l.y < r.y + r.size) out.push({ level: 'err', text: `La leva (${r.lever}) è dentro la sua sezione rotante: deve stare fuori.`, at: l });
    let bad: { x: number; y: number } | null = null;
    for (let y = r.y; y < r.y + r.size && !bad; y++) for (let x = r.x; x < r.x + r.size; x++) if (!'#.\\/'.includes(map[y][x])) { bad = { x, y }; break; }
    if (bad) out.push({ level: 'err', text: `Nella sezione rotante in (${r.x}, ${r.y}) sono ammessi solo # . \\ /, ma c'è "${map[bad.y][bad.x]}" in (${bad.x}, ${bad.y}).`, at: bad });
    // raggiungibilita' in ognuna delle 4 posizioni (le altre leve ferme)
    const ok = [0, 1, 2, 3].filter(t => {
      const m = levelMap({ ...md, map } as LevelDef, { [r.lever]: t });
      return [...computeReach(m, doc().start)].some(k => { const p = pos(k); return p.x >= r.x && p.y >= r.y && p.x < r.x + r.size && p.y < r.y + r.size; });
    });
    if (ok.length < 4) out.push({ level: 'info', text: `Sezione della leva (${r.lever}): si entra dalla partenza con ${ok.length ? ok.map(t => t * 90 + '°').join(', ') : 'nessuna rotazione'}.` });
  }
  return out;
}

function renderProblems() {
  const box = $('problems');
  box.innerHTML = '';
  for (const p of check()) {
    const d = document.createElement('div');
    d.className = p.level === 'info' && p.text.startsWith('✓') ? 'ok' : p.level;
    d.textContent = (p.level === 'err' ? '✗ ' : p.level === 'warn' ? '⚠ ' : '') + p.text;
    if (p.at) d.onclick = () => focusCell(p.at!.x, p.at!.y);
    box.appendChild(d);
  }
}

function focusCell(x: number, y: number) {
  const r = stage.getBoundingClientRect();
  const c = view.cell;
  if (view.ox + x * c < 0 || view.oy + y * c < 0 || view.ox + (x + 1) * c > r.width || view.oy + (y + 1) * c > r.height) {
    view.ox = Math.round(r.width / 2 - (x + 0.5) * c); view.oy = Math.round(r.height / 2 - (y + 0.5) * c);
  }
  flash = { x, y, until: performance.now() + 1600 };
  draw();
}

// ---------- strumenti ----------
const TOOLS: { id: ToolId; name: string; key: string; tip: string }[] = [
  { id: 'pen', name: 'Matita', key: 'P', tip: 'Disegna casella per casella' },
  { id: 'line', name: 'Linea', key: 'L', tip: 'Linea dritta o a 45°: col pavimento a 45° scava un corridoio diagonale' },
  { id: 'rect', name: 'Rettangolo', key: 'R', tip: 'Rettangolo pieno' },
  { id: 'box', name: 'Stanza', key: 'O', tip: 'Pavimento dentro, roccia sul bordo' },
  { id: 'fill', name: 'Riempi', key: 'F', tip: 'Riempie l\'area di caselle uguali' },
  { id: 'pick', name: 'Preleva', key: 'I', tip: 'Prende la casella sotto il cursore' },
  { id: 'start', name: 'Partenza', key: 'S', tip: 'Dove si arriva scendendo. Clic: posa; clic di nuovo: ruota (destro: al contrario)' },
  { id: 'arrive', name: 'Arrivo', key: 'A', tip: 'Dove si arriva risalendo dal piano sotto (facoltativo). Clic: posa; clic di nuovo: ruota; Maiusc+clic: togli' },
];

function linePoints(a: { x: number; y: number }, b: { x: number; y: number }, ch: string) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const pts: { x: number; y: number; ch: string }[] = [];
  const diag45 = Math.abs(dx) === Math.abs(dy) && dx !== 0;
  if (diag45 && (ch === '.' || isDiag(ch))) {
    // corridoio diagonale: estremi di pavimento, celle intermedie oblique, roccia ai lati
    const sx = Math.sign(dx), sy = Math.sign(dy), n = Math.abs(dx);
    const d = sx * sy > 0 ? '\\' : '/';
    for (let i = 0; i <= n; i++) {
      const x = a.x + sx * i, y = a.y + sy * i;
      if (i === 0 || i === n) { if (cellAt(doc().rows, x, y) === '#' || isDiag(cellAt(doc().rows, x, y))) pts.push({ x, y, ch: '.' }); continue; }
      pts.push({ x, y, ch: d });
    }
    const set = new Set(pts.map(p => `${p.x},${p.y}`));
    for (const p of pts.slice()) if (isDiag(p.ch)) {
      for (const [ox, oy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const k = `${p.x + ox},${p.y + oy}`;
        if (!set.has(k)) { set.add(k); pts.push({ x: p.x + ox, y: p.y + oy, ch: '#' }); }
      }
    }
    return pts;
  }
  // linea qualunque (Bresenham); se e' quasi dritta resta dritta
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) pts.push({ x: Math.round(a.x + (dx * i) / (n || 1)), y: Math.round(a.y + (dy * i) / (n || 1)), ch });
  return pts;
}

function rectPoints(a: { x: number; y: number }, b: { x: number; y: number }, ch: string, room: boolean) {
  const pts: { x: number; y: number; ch: string }[] = [];
  const xa = Math.min(a.x, b.x), xb = Math.max(a.x, b.x), ya = Math.min(a.y, b.y), yb = Math.max(a.y, b.y);
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const border = x === xa || x === xb || y === ya || y === yb;
    pts.push({ x, y, ch: room ? (border ? '#' : (ch === '#' ? '.' : ch)) : ch });
  }
  return pts;
}

function floodFill(x: number, y: number, ch: string) {
  const from = cellAt(doc().rows, x, y);
  if (from === ch) return;
  const q = [[x, y]];
  while (q.length) {
    const [cx, cy] = q.pop()!;
    if (cx < 0 || cy < 0 || cx >= W() || cy >= H() || doc().rows[cy][cx] !== from) continue;
    setCell(cx, cy, ch);
    q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
}

// ---------- mouse ----------
const wrap = $('stagewrap');
let drag: { button: number; from: { x: number; y: number }; ch: string; tool: ToolId } | null = null;
let pan: { x: number; y: number; ox: number; oy: number } | null = null;
let spaceDown = false;

const cellFromEvent = (e: MouseEvent) => {
  const r = stage.getBoundingClientRect();
  return { x: Math.floor((e.clientX - r.left - view.ox) / view.cell), y: Math.floor((e.clientY - r.top - view.oy) / view.cell) };
};
const inside = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < W() && p.y < H();

stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('mousedown', e => {
  if (e.button === 1 || spaceDown) { pan = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; wrap.classList.add('panning'); e.preventDefault(); return; }
  const p = cellFromEvent(e);
  if (!inside(p)) return;
  const t: ToolId = e.altKey ? 'pick' : tool;
  if (rotating() && t !== 'pick') { toast('Stai guardando le sezioni ruotate: riportale a 0 per modificare'); return; }
  if (t === 'pick') { selectBrush(cellAt(rowsWithPreview(), p.x, p.y)); return; }
  const ch = e.button === 2 ? '#' : brush;
  if (t === 'start' || t === 'arrive') {
    pushUndo();
    const s = doc()[t];
    const next = s && s.x === p.x && s.y === p.y ? { ...s, dir: (s.dir + (e.button === 2 ? 6 : 2)) % 8 } : { x: p.x, y: p.y, dir: s?.dir ?? 4 };
    doc()[t] = t === 'arrive' && e.shiftKey ? null : next;
    changed(); return;
  }
  pushUndo();
  if (t === 'fill') { floodFill(p.x, p.y, ch); changed(); return; }
  drag = { button: e.button, from: p, ch, tool: t };
  if (t === 'pen') { setCell(p.x, p.y, ch); changed(); }
  else { preview = shapePoints(p); draw(); }
});

function shapePoints(to: { x: number; y: number }) {
  if (!drag) return [];
  if (drag.tool === 'line') return linePoints(drag.from, to, drag.ch);
  return rectPoints(drag.from, to, drag.ch, drag.tool === 'box');
}

window.addEventListener('mousemove', e => {
  if (pan) { view.ox = pan.ox + e.clientX - pan.x; view.oy = pan.oy + e.clientY - pan.y; draw(); return; }
  const p = cellFromEvent(e);
  const old = hover;
  hover = e.target === stage ? p : null;
  $('coords').textContent = hover && inside(hover) ? `x ${p.x}, y ${p.y}  ·  "${cellAt(doc().rows, p.x, p.y)}" ${tileOf(cellAt(doc().rows, p.x, p.y))?.name ?? ''}${metaAt(p.x, p.y)}` : '';
  if (drag) {
    if (drag.tool === 'pen') { if (inside(p)) { setCell(p.x, p.y, drag.ch); changed(false); } }
    else preview = shapePoints(p);
    draw();
  } else if (!old || !hover || old.x !== hover.x || old.y !== hover.y) draw();
});

function metaAt(x: number, y: number) {
  const md = meta(), k = `${x},${y}`;
  if (!md) return '';
  const parts: string[] = [];
  if (md.bosses?.[k]) parts.push(`boss: ${md.bosses[k]}${md.wings?.[k] ? ` (${md.wings[k]})` : ''}`);
  if (md.fights?.[k]) parts.push(`scontro: ${md.fights[k].join(', ')}`);
  if (md.chests?.[k]) parts.push(`contiene: ${md.chests[k]}`);
  for (const r of md.rotors ?? []) if (r.lever === k) parts.push(`leva della sezione ${r.size}×${r.size} in (${r.x}, ${r.y})`);
  return parts.length ? '  ·  ' + parts.join(' · ') : '';
}

window.addEventListener('mouseup', e => {
  if (pan) { pan = null; wrap.classList.remove('panning'); return; }
  if (!drag) return;
  if (drag.tool !== 'pen') {
    preview = shapePoints(cellFromEvent(e));
    for (const q of preview) setCell(q.x, q.y, q.ch);
    preview = [];
  }
  drag = null;
  changed();
});

stage.addEventListener('wheel', e => {
  e.preventDefault();
  const r = stage.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const old = view.cell;
  view.cell = Math.max(6, Math.min(64, Math.round(old * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
  if (view.cell === old) view.cell = Math.max(6, Math.min(64, old + (e.deltaY < 0 ? 1 : -1)));
  view.ox = Math.round(mx - (mx - view.ox) * view.cell / old);
  view.oy = Math.round(my - (my - view.oy) * view.cell / old);
  draw();
}, { passive: false });

// ---------- tastiera ----------
window.addEventListener('keydown', e => {
  const el = e.target as HTMLElement;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); if (srcAvailable && doc().level !== undefined) saveToSource(); else download(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') { spaceDown = true; wrap.classList.add('panning'); e.preventDefault(); return; }
  const t = TOOLS.find(t => t.key.toLowerCase() === k);
  if (t) { selectTool(t.id); return; }
  const tile = TILES.find(t => t.key === e.key);
  if (tile) { selectBrush(tile.ch); return; }
  if (k === 'home') { fitView(); draw(); }
});
window.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; if (!pan) wrap.classList.remove('panning'); } });

// ---------- pannelli ----------
function selectTool(id: ToolId) {
  tool = id;
  document.querySelectorAll<HTMLButtonElement>('#tools button').forEach(b => b.classList.toggle('active', b.dataset.id === id));
}
function selectBrush(ch: string) {
  brush = ch;
  const custom = $<HTMLInputElement>('customch');
  custom.value = tileOf(ch) ? '' : ch;
  document.querySelectorAll<HTMLButtonElement>('#palette button').forEach(b => b.classList.toggle('active', b.dataset.ch === ch));
  if (tool === 'pick' || tool === 'start' || tool === 'arrive') selectTool('pen');
}

function buildPanels() {
  const tools = $('tools');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.textContent = t.name; b.title = `${t.tip} (${t.key})`; b.dataset.id = t.id;
    b.onclick = () => selectTool(t.id);
    tools.appendChild(b);
  }
  const pal = $('palette');
  for (const t of TILES) {
    const b = document.createElement('button');
    b.dataset.ch = t.ch; b.title = `Carattere "${t.ch}"${t.key ? ` – tasto ${t.key}` : ''}`;
    const sw = document.createElement('span');
    sw.className = 'sw'; sw.style.background = t.color;
    sw.style.color = t.iconColor ?? '#c8b48a';
    sw.textContent = t.icon ?? (t.ch === 'D' ? '▬' : isDiag(t.ch) ? t.ch : '');
    const name = document.createElement('span'); name.textContent = t.name;
    const key = document.createElement('small'); key.textContent = t.ch;
    b.append(sw, name, key);
    b.onclick = () => selectBrush(t.ch);
    pal.appendChild(b);
  }
  $<HTMLInputElement>('customch').addEventListener('input', e => {
    const v = (e.target as HTMLInputElement).value;
    if (v && v !== ' ') selectBrush(v);
  });
  const sd = $<HTMLSelectElement>('startdir');
  DIR_NAMES.forEach((n, i) => { if (i % 2 === 0) sd.add(new Option(`guarda a ${n}`, String(i))); });
  sd.onchange = () => { if (!doc().start) return; pushUndo(); doc().start!.dir = +sd.value; changed(); };
  for (const id of ['showchars', 'showgrid', 'showunreach']) $(id).addEventListener('change', draw);
  $<HTMLInputElement>('mapname').addEventListener('change', e => { doc().name = (e.target as HTMLInputElement).value.trim() || 'MAPPA'; changed(false); renderTabs(); });
  $('resize').onclick = () => {
    const nw = Math.max(3, Math.min(128, +$<HTMLInputElement>('mapw').value | 0)), nh = Math.max(3, Math.min(128, +$<HTMLInputElement>('maph').value | 0));
    const a = $<HTMLSelectElement>('anchor').value;
    const dx = a === 'tl' ? 0 : a === 'c' ? Math.floor((nw - W()) / 2) : nw - W();
    const dy = a === 'tl' ? 0 : a === 'c' ? Math.floor((nh - H()) / 2) : nh - H();
    pushUndo();
    const old = doc().rows;
    doc().rows = Array.from({ length: nh }, (_, y) => Array.from({ length: nw }, (_, x) => old[y - dy]?.[x - dx] ?? '#').join(''));
    const s = doc().start;
    if (s) { s.x += dx; s.y += dy; if (s.x < 0 || s.y < 0 || s.x >= nw || s.y >= nh) doc().start = null; }
    fitView(); changed();
  };
  $('copyts').onclick = () => copy(tsExport(), 'Copiato come TypeScript');
  $('copytxt').onclick = () => copy(doc().rows.join('\n') + '\n', 'Copiato come testo');
  $('download').onclick = download;
  $('importbtn').onclick = () => { $<HTMLTextAreaElement>('importtext').value = ''; $<HTMLDialogElement>('importdlg').showModal(); };
  $<HTMLInputElement>('importfile').onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) $<HTMLTextAreaElement>('importtext').value = await f.text();
  };
  $<HTMLDialogElement>('importdlg').addEventListener('close', () => {
    const mode = $<HTMLDialogElement>('importdlg').returnValue;
    if (mode !== 'new' && mode !== 'replace') return;
    const { name, rows } = parseText($<HTMLTextAreaElement>('importtext').value);
    if (rows.length < 3) { toast('Servono almeno 3 righe'); return; }
    if (mode === 'new') { maps.push({ name: name ?? `MAPPA${maps.length + 1}`, rows, start: null }); cur = maps.length - 1; }
    else { pushUndo(); doc().rows = rows; if (doc().start && !inside(doc().start!)) doc().start = null; }
    fitView(); changed(); renderTabs();
    toast('Mappa importata');
  });
  $('savesrc').onclick = saveToSource;
  $('reloadsrc').onclick = reloadFromSource;
}

function renderTabs() {
  const box = $('maps');
  box.innerHTML = '';
  maps.forEach((m, i) => {
    const b = document.createElement('button');
    const dirty = isDirty(m);
    b.textContent = m.name + (dirty ? ' •' : '');
    b.title = m.level !== undefined ? `Piano ${m.level} del gioco${dirty ? ' – modifiche non ancora nel gioco' : ''}` : 'Mappa solo nell\'editor';
    b.className = i === cur ? 'active' : '';
    b.onclick = () => { cur = i; preview = []; for (const k in rot) delete rot[k]; fitView(); changed(); };
    box.appendChild(b);
  });
  const add = document.createElement('button');
  add.textContent = '+ Nuova'; add.title = 'Nuova mappa 20×20 di sola roccia, con un corridoio';
  add.onclick = () => {
    const n = 20;
    const rows = Array.from({ length: n }, () => '#'.repeat(n));
    rows[1] = '#<' + '.'.repeat(n - 3) + '#';
    maps.push({ name: `NUOVA${maps.length + 1}`, rows, start: { x: 1, y: 1, dir: 2 } });
    cur = maps.length - 1; fitView(); changed();
  };
  const dup = document.createElement('button');
  dup.textContent = 'Duplica'; dup.title = 'Copia la mappa aperta come mappa dell\'editor';
  dup.onclick = () => { maps.push({ name: doc().name + ' (copia)', rows: doc().rows.slice(), start: doc().start && { ...doc().start! }, arrive: doc().arrive && { ...doc().arrive! } }); cur = maps.length - 1; changed(); };
  const del = document.createElement('button');
  del.textContent = 'Elimina'; del.title = 'Toglie la mappa dall\'editor (i file del gioco non cambiano)';
  // conferma con un secondo clic: nell'artifact confirm() non funziona
  del.onclick = () => {
    if (doc().level !== undefined) { toast('I piani del gioco non si eliminano da qui'); return; }
    if (del.dataset.armed !== String(cur)) {
      del.dataset.armed = String(cur); del.textContent = 'Clic di nuovo per eliminare';
      setTimeout(() => { del.dataset.armed = ''; del.textContent = 'Elimina'; }, 3000);
      return;
    }
    maps.splice(cur, 1); cur = Math.max(0, cur - 1); fitView(); changed();
  };
  box.append(add, dup, del);
}

function tsExport() {
  const d = doc();
  let out = toTypeScript(d.level !== undefined ? labelFor(d) : d.name, d.rows);
  if (d.start) out += `// start: { x: ${d.start.x}, y: ${d.start.y}, dir: ${d.start.dir} },\n`;
  if (d.arrive) out += `// arrive: { x: ${d.arrive.x}, y: ${d.arrive.y}, dir: ${d.arrive.dir} },\n`;
  return out;
}
/** Nome della costante della mappa nei sorgenti (ATRIO, FLOOR1...), se il server di sviluppo l'ha detto. */
const labelFor = (d: MapDoc) => srcIndex.find(s => s.level === d.level)?.label ?? d.name.replace(/[^\w$]/g, '_').toUpperCase();

function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([doc().rows.join('\n') + '\n'], { type: 'text/plain' }));
  a.download = `${doc().name}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function copy(text: string, msg: string) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    document.execCommand('copy'); t.remove(); toast(msg);
  }
}

let toastTimer = 0;
function toast(msg: string) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
}

function renderRotors() {
  const box = $('rotors'), list = meta()?.rotors ?? [];
  $('rotorsec').hidden = !list.length;
  box.innerHTML = '';
  for (const r of list) {
    const row = document.createElement('div'); row.className = 'row';
    const label = document.createElement('span');
    label.textContent = `Leva (${r.lever}) → ${r.size}×${r.size} in (${r.x}, ${r.y}): ${((rot[r.lever] ?? 0) % 4) * 90}°`;
    const b = document.createElement('button'); b.textContent = 'Ruota ↻';
    b.title = 'Anteprima della sezione girata di 90° in senso orario, come fa la leva nel gioco';
    b.onclick = () => { rot[r.lever] = ((rot[r.lever] ?? 0) + 1) % 4; changed(); };
    row.append(label, b); box.appendChild(row);
  }
  if (list.length && rotating()) {
    const z = document.createElement('button'); z.textContent = 'Riporta tutto a 0°';
    z.onclick = () => { for (const k in rot) rot[k] = 0; changed(); };
    box.appendChild(z);
  }
}

/** Da chiamare dopo ogni modifica: aggiorna pannelli, controlli, salvataggio locale e disegno. */
function changed(full = true) {
  const d = doc();
  const name = $<HTMLInputElement>('mapname');
  name.value = d.name; name.disabled = d.level !== undefined;
  $<HTMLInputElement>('mapw').value = String(W());
  $<HTMLInputElement>('maph').value = String(H());
  $('startinfo').textContent = d.start ? `(${d.start.x}, ${d.start.y})` : 'non posata';
  $<HTMLSelectElement>('startdir').value = String(d.start ? d.start.dir - (d.start.dir % 2) : 4);
  $('levelinfo').textContent = d.level !== undefined
    ? `Piano ${d.level} di src/levels.ts. Boss, scontri, scrigni e leve si scrivono lì: l'editor li mostra e li controlla.`
    : 'Mappa solo nell\'editor: per metterla nel gioco copiala come TypeScript in src/levels.ts.';
  renderRotors();
  if (full) { renderProblems(); renderTabs(); }
  save();
  draw();
}

// ---------- file del gioco (solo con npm run dev) ----------
interface SrcMap { file: string; index: number; label: string; rows: string[]; level?: number }
let srcIndex: SrcMap[] = [];
const rowsKey = (rows: string[]) => rows.join('\n');
const baseline = (m: MapDoc) => JSON.stringify([m.rows, m.start, m.arrive ?? null]);

async function fetchSource(): Promise<SrcMap[] | null> {
  try {
    const r = await fetch('./__maps');
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const list: SrcMap[] = await r.json();
    // ogni array dei sorgenti corrisponde a un piano se ha le stesse righe di LEVELS[n].map
    for (const s of list) s.level = Object.keys(LEVELS).map(Number).find(n => rowsKey(LEVELS[n].map) === rowsKey(s.rows));
    return list;
  } catch { return null; }
}

/** Allinea le mappe dell'editor ai piani di LEVELS. Le modifiche locali non salvate restano. */
function syncLevels() {
  const ids = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);
  const fresh: MapDoc[] = [];
  for (const n of ids) {
    const L = LEVELS[n];
    const src = { rows: L.map.slice(), start: { ...L.start }, arrive: L.arrive ? { ...L.arrive } : null };
    const srcKey = JSON.stringify([src.rows, src.start, src.arrive]);
    // prima per nome (i numeri si spostano quando si aggiunge un piano), poi per numero per i salvataggi vecchi
    let m = maps.find(m => m.levelName === L.name) ?? maps.find(m => m.level === n && !m.levelName && m.name === levelLabel(n));
    if (!m) m = { name: levelLabel(n), level: n, ...src, saved: srcKey };
    else if (m.saved !== srcKey) {
      // il file e' cambiato da fuori: se qui non c'erano modifiche prendo la versione nuova
      if (!isDirty(m)) Object.assign(m, src);
      else toast(`${levelLabel(n)}: il file del gioco è cambiato, tengo le tue modifiche (Ricarica dal gioco per scartarle)`);
      m.saved = srcKey;
    }
    m.name = levelLabel(n); m.level = n; m.levelName = L.name;
    fresh.push(m);
  }
  // piani spariti da LEVELS: restano come mappe dell'editor
  const rest = maps.filter(m => !fresh.includes(m));
  rest.forEach(m => { delete m.level; delete m.levelName; });
  maps = [...fresh, ...rest];
  cur = Math.max(0, Math.min(cur, maps.length - 1));
}

function reloadFromSource() {
  const d = doc();
  if (d.level === undefined) { toast('Questa mappa non viene dal gioco'); return; }
  const L = LEVELS[d.level];
  pushUndo();
  d.rows = L.map.slice(); d.start = { ...L.start }; d.arrive = L.arrive ? { ...L.arrive } : null;
  fitView(); changed(); toast('Ripresa la versione del gioco');
}

async function saveToSource() {
  const d = doc();
  if (d.level === undefined) { toast('Questa mappa non è un piano del gioco: usa Copia come TypeScript'); return; }
  const target = srcIndex.find(s => s.level === d.level);
  if (!target) { toast('Non trovo la mappa nei file del gioco: riavvia npm run dev'); return; }
  const errs = check().filter(p => p.level === 'err');
  if (errs.length && !confirm(`La mappa ha ${errs.length} errori (vedi Controllo). Salvarla lo stesso?`)) return;
  const before = d.saved;
  d.saved = baseline(d); save(); // prima del salvataggio: Vite puo' ricaricare la pagina appena il file cambia
  const r = await fetch('./__maps', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file: target.file, index: target.index, label: target.label, rows: d.rows, start: d.start, arrive: d.arrive ?? null }),
  });
  const res = await r.json().catch(() => ({ error: 'risposta non valida' }));
  if (!r.ok) { d.saved = before; save(); renderTabs(); toast(`Non salvata: ${res.error}`); return; }
  renderTabs();
  toast(`Salvata in ${target.file}: il gioco aperto si ricarica da solo`);
  // Vite ricarica questa pagina perche' importa levels.ts: lo stato e' gia' nel salvataggio locale
}

// ---------- avvio ----------
async function init() {
  buildPanels();
  load();
  syncLevels();
  selectTool('pen'); selectBrush('.');
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas(); fitView(); changed();
  const list = await fetchSource();
  srcAvailable = !!list;
  srcIndex = list ?? [];
  $('srcbtns').hidden = !srcAvailable;
  // dentro l'artifact i download sono bloccati: resta la copia negli appunti
  if (window.top !== window) $('download').hidden = true;
  $('srcstatus').textContent = srcAvailable ? 'collegato ai file del gioco (npm run dev)' : 'versione autonoma: esporta e incolla in src/levels.ts';
}
init();
