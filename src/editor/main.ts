// Editor delle mappe di Abissi di Morvane.
// Disegna le stesse griglie ASCII che legge il gioco, le mostra come la mappa del gioco (stessi muri, stesse diagonali)
// e modifica anche i dati del piano in src/levels.ts: boss, scontri, scrigni, PNG, consigli, sezioni rotanti, altezze.
import { BLOCKERS, DIRS8, canMove, cellAt, diagSegments, isDiag, wallSegments } from '../grid';
import { LEVELS, levelMap, type LevelDef } from '../levels';
import { ITEMS, MONSTERS } from '../data';
import { parseText, toTypeScript } from './format';

// ---------- caselle ----------
interface Tile { ch: string; name: string; color: string; icon?: string; iconColor?: string; key?: string; group: string }
const TILES: Tile[] = [
  { ch: '#', name: 'Roccia', color: '#14100b', key: '1', group: 'Base' },
  { ch: '.', name: 'Pavimento', color: '#3a3226', key: '2', group: 'Base' },
  { ch: '\\', name: 'Corridoio diagonale \\', color: '#3a3226', key: '3', group: 'Base' },
  { ch: '/', name: 'Corridoio diagonale /', color: '#3a3226', key: '4', group: 'Base' },
  { ch: 'D', name: 'Porta', color: '#3a3226', key: '5', group: 'Passaggi' },
  { ch: 'K', name: 'Porta chiusa a chiave', color: '#3a3226', group: 'Passaggi' },
  { ch: '<', name: 'Scale verso l\'alto', color: '#3a3226', icon: '↑', iconColor: '#d8b45a', key: '8', group: 'Passaggi' },
  { ch: '>', name: 'Scale verso il basso', color: '#3a3226', icon: '↓', iconColor: '#d8b45a', key: '9', group: 'Passaggi' },
  { ch: 'S', name: 'Scala (dislivello)', color: '#3a3226', group: 'Passaggi' },
  { ch: 'L', name: 'Leva', color: '#3a3226', icon: '⊥', iconColor: '#9fc4ff', group: 'Passaggi' },
  { ch: 'B', name: 'Boss', color: '#3a3226', icon: '☠', iconColor: '#7dff6a', key: '0', group: 'Incontri' },
  { ch: 'F', name: 'Scontro fisso', color: '#3a3226', icon: '⚔', iconColor: '#ff9a5c', key: '-', group: 'Incontri' },
  { ch: 'N', name: 'Personaggio (PNG)', color: '#3a3226', icon: '☺', iconColor: '#ffcf6a', group: 'Incontri' },
  { ch: 'T', name: 'Trappola', color: '#3a3226', icon: '✶', iconColor: '#e0573e', key: '6', group: 'Luoghi' },
  { ch: 'C', name: 'Scrigno', color: '#3a3226', icon: '▣', iconColor: '#d9a640', key: '7', group: 'Luoghi' },
  { ch: 'P', name: 'Miasma', color: '#2f4a2a', icon: '≈', iconColor: '#7dff6a', key: '=', group: 'Luoghi' },
  { ch: 'R', name: 'Braciere votivo', color: '#3a3226', icon: '♨', iconColor: '#ffb347', group: 'Luoghi' },
  { ch: 'O', name: 'Colonna', color: '#3a3226', icon: '●', iconColor: '#b9ab90', group: 'Rilievi' },
  { ch: 'M', name: 'Statua', color: '#3a3226', icon: '♜', iconColor: '#b9ab90', group: 'Rilievi' },
  { ch: 'H', name: 'Altare', color: '#3a3226', icon: '▬', iconColor: '#d8c9a8', group: 'Rilievi' },
];
const tileOf = (ch: string) => TILES.find(t => t.ch === ch);
/** Celle che non si attraversano pur non essendo roccia (oggetti in rilievo). */
const PROPS = BLOCKERS;
const DIR_NAMES = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];
const MAX_ALT = 4;

// ---------- stato ----------
interface Start { x: number; y: number; dir: number }
interface Rotor { lever: string; x: number; y: number; size: number }
/** Dati del piano oltre alla mappa, come nel LevelDef di src/levels.ts. */
type Meta = Omit<LevelDef, 'map' | 'start' | 'arrive'> & { alt?: string[]; rotors?: Rotor[]; tips?: Record<string, string>; npcs?: Record<string, string> };
/** Campi del LevelDef che l'editor scrive; gli altri restano come sono nel file. */
const META_FIELDS = ['name', 'up', 'down', 'bosses', 'fights', 'chests', 'random', 'rate', 'wings', 'rotors', 'tips', 'npcs', 'alt'] as const;
/** Campi per cella: cella "x,y" -> valore. */
const CELL_FIELDS = ['bosses', 'fights', 'chests', 'wings', 'tips', 'npcs'] as const;
type CellField = typeof CELL_FIELDS[number];

interface MapDoc {
  name: string;
  rows: string[];
  start: Start | null;
  arrive?: Start | null;
  meta: Meta;
  /** Numero del piano in LEVELS (src/levels.ts), se la mappa viene dal gioco. */
  level?: number;
  /** Nome del piano in LEVELS: i numeri dei piani possono cambiare, il nome identifica la mappa. */
  levelName?: string;
  /** Stato come nei file del gioco, per sapere se ci sono modifiche non salvate. */
  saved?: string;
}
interface History { undo: string[]; redo: string[] }

/** Quarti di giro mostrati in anteprima per ogni leva (solo vista, non si salva). */
const rot: Record<string, number> = {};
const rotating = () => Object.values(rot).some(v => v % 4);

const STORE = 'morvane-editor-v1';
let maps: MapDoc[] = [];
let cur = 0;
const hist = new WeakMap<MapDoc, History>();
let brush = '.';
let altBrush = 1;
type ToolId = 'pen' | 'line' | 'rect' | 'box' | 'fill' | 'pick' | 'start' | 'arrive' | 'inspect' | 'select' | 'alt';
let tool: ToolId = 'pen';
let srcAvailable = false;
const levelLabel = (n: number) => `${n} · ${LEVELS[n].name}`;
const levelIds = () => Object.keys(LEVELS).map(Number).sort((a, b) => a - b);

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const doc = () => maps[cur];
const W = () => doc().rows[0].length;
const H = () => doc().rows.length;
const meta = (m: MapDoc = doc()) => m.meta;
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const key = (x: number, y: number) => `${x},${y}`;
const pos = (k: string) => { const [x, y] = k.split(',').map(Number); return { x, y }; };
const historyOf = (m: MapDoc) => { let h = hist.get(m); if (!h) { h = { undo: [], redo: [] }; hist.set(m, h); } return h; };
const snapshot = (m: MapDoc) => JSON.stringify({ rows: m.rows, start: m.start, arrive: m.arrive ?? null, meta: m.meta });
const stateKey = (m: { rows: string[]; start: Start | null; arrive?: Start | null; meta: Meta }) =>
  JSON.stringify([m.rows, m.start, m.arrive ?? null, META_FIELDS.map(f => m.meta[f] ?? null)]);
const isDirty = (m: MapDoc) => m.level !== undefined && m.saved !== stateKey(m);

function defaultMeta(name: string): Meta {
  return { name, up: 'town', bosses: {}, fights: {}, chests: {}, random: [], rate: 0 };
}
function metaFromLevel(L: LevelDef): Meta {
  const m: Record<string, unknown> = {};
  for (const f of META_FIELDS) if ((L as unknown as Record<string, unknown>)[f] !== undefined) m[f] = clone((L as unknown as Record<string, unknown>)[f]);
  return m as Meta;
}

function pushUndo() {
  const h = historyOf(doc());
  h.undo.push(snapshot(doc()));
  if (h.undo.length > 200) h.undo.shift();
  h.redo.length = 0;
}
function restore(json: string) {
  const s = JSON.parse(json);
  Object.assign(doc(), { rows: s.rows, start: s.start, arrive: s.arrive, meta: s.meta });
  changed();
}
function undo() { const h = historyOf(doc()); const s = h.undo.pop(); if (s) { h.redo.push(snapshot(doc())); restore(s); } }
function redo() { const h = historyOf(doc()); const s = h.redo.pop(); if (s) { h.undo.push(snapshot(doc())); restore(s); } }

function setCell(x: number, y: number, ch: string) {
  if (x < 0 || y < 0 || x >= W() || y >= H()) return;
  const r = doc().rows[y];
  if (r[x] === ch) return;
  doc().rows[y] = r.slice(0, x) + ch + r.slice(x + 1);
}

// ---------- altezze ----------
const altAt = (x: number, y: number, m: MapDoc = doc()) => +(m.meta.alt?.[y]?.[x] ?? '0') || 0;
function setAlt(x: number, y: number, v: number) {
  if (x < 0 || y < 0 || x >= W() || y >= H()) return;
  const md = meta();
  if (!md.alt) { if (!v) return; md.alt = doc().rows.map(r => '0'.repeat(r.length)); }
  const r = md.alt[y];
  md.alt[y] = r.slice(0, x) + String(v) + r.slice(x + 1);
}
/** Toglie il livello delle altezze se e' tutto piatto. */
function tidyAlt() {
  const md = meta();
  if (md.alt && md.alt.every(r => /^0*$/.test(r))) delete md.alt;
}
/** Per una scala 'S': la cella di cima (vicino ortogonale piu' alto di 1 o 2) e quella di fondo. */
function stairAxis(map: string[], x: number, y: number) {
  const a = altAt(x, y);
  const tops = [0, 2, 4, 6].filter(d => {
    const nx = x + DIRS8[d].x, ny = y + DIRS8[d].y, c = cellAt(map, nx, ny);
    const diff = altAt(nx, ny) - a;
    return c !== '#' && !PROPS.includes(c) && diff >= 1 && diff <= 2;
  });
  return { tops, top: tops.length === 1 ? tops[0] : -1 };
}
/** Movimento come nel gioco (grid.ts), con oggetti in rilievo e dislivelli. */
const passable = (map: string[], x: number, y: number, d: number) => canMove(map, x, y, d, meta().alt);

function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ maps, cur })); } catch { /* memoria locale non disponibile */ }
}
function load(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '');
    if (Array.isArray(s.maps) && s.maps.length) {
      maps = s.maps;
      // salvataggi della prima versione: niente dati del piano
      for (const m of maps) m.meta ??= defaultMeta(m.name);
      cur = Math.min(s.cur ?? 0, maps.length - 1);
      return true;
    }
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
let inspected: { x: number; y: number } | null = null;
/** Rettangolo selezionato, inclusivo. */
let selection: { x0: number; y0: number; x1: number; y1: number } | null = null;
/** Pezzo copiato che segue il mouse finche' non si fa clic. */
let floating: Clip | null = null;
let clip: Clip | null = null;
/** Leva di cui si sta scegliendo il quadrato della sezione rotante. */
let pickingRotor: string | null = null;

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

/** Mappa come si vede: sezioni ruotate in anteprima, oppure con l'anteprima del tratto in corso o del pezzo da incollare. */
function rowsWithPreview(): string[] {
  if (rotating()) return levelMap({ ...meta(), map: doc().rows } as LevelDef, rot);
  const extra = floating && hover ? floatCells(floating, hover) : preview;
  if (!extra.length) return doc().rows;
  const rows = doc().rows.slice();
  for (const p of extra) {
    if (p.x < 0 || p.y < 0 || p.x >= W() || p.y >= H()) continue;
    rows[p.y] = rows[p.y].slice(0, p.x) + p.ch + rows[p.y].slice(p.x + 1);
  }
  return rows;
}

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.min(255, Math.round(v + (255 - v) * k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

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
  const showAlt = $<HTMLInputElement>('showalt').checked || tool === 'alt';
  const x0 = Math.max(0, Math.floor(-view.ox / c)), y0 = Math.max(0, Math.floor(-view.oy / c));
  const x1 = Math.min(w, Math.ceil((cw - view.ox) / c)), y1 = Math.min(h, Math.ceil((chh - view.oy) / c));
  const md = meta();

  g.fillStyle = '#14100b';
  g.fillRect(view.ox, view.oy, w * c, h * c);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const ch = map[y][x];
    if (ch === '#') continue;
    const px = view.ox + x * c, py = view.oy + y * c;
    const t = tileOf(ch);
    const a = altAt(x, y);
    g.fillStyle = a ? shade(t?.color ?? '#3a3226', a * 0.09) : t?.color ?? '#3a3226';
    if (isDiag(ch)) {
      const m = ch === '\\' ? 1 : -1, cx = px + c / 2, h2 = c / 2;
      const pts = [[-1, -1], [0, -1], [1, 0], [1, 1], [0, 1], [-1, 0]];
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo : g.moveTo).call(g, cx + u * m * h2, py + (v + 1) * h2));
      g.fill();
    } else g.fillRect(px, py, c, c);
    if (showUnreach && reach.size && !reach.has(key(x, y)) && !PROPS.includes(ch)) { g.fillStyle = 'rgba(255,60,40,0.28)'; g.fillRect(px, py, c, c); }
  }
  // sezioni rotanti sotto i muri
  for (const r of md.rotors ?? []) { g.fillStyle = 'rgba(159,196,255,0.08)'; g.fillRect(view.ox + r.x * c, view.oy + r.y * c, r.size * c, r.size * c); }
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
  // dislivelli: gradoni tra celle aperte di altezza diversa
  if (md.alt) {
    g.strokeStyle = '#e8963a'; g.lineWidth = Math.max(2, c / 8); g.setLineDash([c / 5, c / 8]);
    g.beginPath();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (map[y][x] === '#') continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx >= w || y + dy >= h || map[y + dy][x + dx] === '#') continue;
        if (altAt(x, y) === altAt(x + dx, y + dy)) continue;
        // tra una scala e la sua cima non c'e' gradone: si sale
        const sTop = (sx: number, sy: number, ox: number, oy: number) => map[sy][sx] === 'S' && (() => { const t = stairAxis(map, sx, sy).top; return t >= 0 && sx + DIRS8[t].x === ox && sy + DIRS8[t].y === oy; })();
        if (sTop(x, y, x + dx, y + dy) || sTop(x + dx, y + dy, x, y)) continue;
        const px = view.ox + (x + dx) * c, py = view.oy + (y + dy) * c;
        if (dx) { g.moveTo(px, py + 2); g.lineTo(px, py + c - 2); } else { g.moveTo(px + 2, py); g.lineTo(px + c - 2, py); }
      }
    }
    g.stroke(); g.setLineDash([]);
  }
  // oggetti
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const ch = map[y][x];
    if (ch === '#' || ch === '.' || isDiag(ch)) continue;
    const px = view.ox + x * c, py = view.oy + y * c;
    const t = tileOf(ch);
    if (ch === 'D' || ch === 'K') {
      g.fillStyle = ch === 'K' ? '#c9a24a' : '#a0703a';
      const ns = solid(x - 1, y) && solid(x + 1, y);
      if (ns) g.fillRect(px + 1, py + c * 0.4, c - 2, c * 0.2); else g.fillRect(px + c * 0.4, py + 1, c * 0.2, c - 2);
      if (ch === 'K') { g.fillStyle = '#1a140c'; g.beginPath(); g.arc(px + c / 2, py + c / 2, c * 0.08, 0, 7); g.fill(); }
    } else if (ch === 'S') {
      const { top } = stairAxis(map, x, y);
      g.save(); g.translate(px + c / 2, py + c / 2); g.rotate(((top < 0 ? 0 : top) * Math.PI) / 4);
      g.fillStyle = top < 0 ? '#ff7a5c' : '#e8c35a';
      for (let i = 0; i < 4; i++) g.fillRect(-c * 0.32, c * 0.3 - i * c * 0.18, c * 0.64, c * 0.08);
      g.restore();
    } else if (t?.icon) {
      g.fillStyle = t.iconColor ?? '#fff'; g.font = `${Math.round(c * 0.7)}px Georgia, serif`;
      g.fillText(t.icon, px + c / 2, py + c / 2 + 1);
    } else if (!t && !showChars) {
      // carattere che l'editor non conosce ancora: lo mostro com'e'
      g.fillStyle = '#e07ad8'; g.font = `bold ${Math.round(c * 0.6)}px Consolas, monospace`;
      g.fillText(ch, px + c / 2, py + c / 2 + 1);
    }
  }
  if (showAlt && md.alt && c >= 12) {
    g.font = `bold ${Math.round(c * 0.32)}px Consolas, monospace`; g.textAlign = 'right';
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (map[y][x] === '#' || !altAt(x, y)) continue;
      g.fillStyle = '#f0b060'; g.fillText(String(altAt(x, y)), view.ox + x * c + c - 2, view.oy + y * c + c * 0.22);
    }
    g.textAlign = 'center';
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
  // dati del piano: nomi di boss, scontri, scrigni e PNG, consigli, sezioni rotanti
  if (c >= 22) {
    g.font = `${Math.max(9, Math.round(c * 0.3))}px Consolas, monospace`; g.fillStyle = 'rgba(255,255,255,0.8)';
    const label = (k: string, t: string) => { const p = pos(k); g.fillText(t, view.ox + p.x * c + c / 2, view.oy + p.y * c + c * 0.92); };
    for (const [k, v] of Object.entries(md.bosses ?? {})) label(k, v);
    for (const [k, v] of Object.entries(md.fights ?? {})) label(k, v.join('+'));
    for (const [k, v] of Object.entries(md.chests ?? {})) label(k, v);
    for (const [k, v] of Object.entries(md.npcs ?? {})) label(k, v);
  }
  for (const k of Object.keys(md.tips ?? {})) {
    const p = pos(k), px = view.ox + p.x * c, py = view.oy + p.y * c;
    g.fillStyle = '#9fc4ff'; g.beginPath(); g.moveTo(px + 2, py + 2); g.lineTo(px + c * 0.32, py + 2); g.lineTo(px + 2, py + c * 0.32); g.fill();
  }
  for (const r of md.rotors ?? []) {
    g.strokeStyle = '#9fc4ff'; g.setLineDash([5, 4]); g.lineWidth = 2;
    g.strokeRect(view.ox + r.x * c, view.oy + r.y * c, r.size * c, r.size * c); g.setLineDash([]);
    const l = pos(r.lever);
    g.beginPath(); g.moveTo(view.ox + l.x * c + c / 2, view.oy + l.y * c + c / 2);
    g.lineTo(view.ox + (r.x + r.size / 2) * c, view.oy + (r.y + r.size / 2) * c); g.stroke();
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
  // selezione, casella ispezionata, cursore e segnalazioni
  const sel = drag?.tool === 'select' && hover ? normRect(drag.from, hover) : selection;
  if (sel) {
    g.strokeStyle = pickingRotor ? '#9fc4ff' : '#fff'; g.setLineDash([4, 3]); g.lineWidth = 1.5;
    g.strokeRect(view.ox + sel.x0 * c + 0.5, view.oy + sel.y0 * c + 0.5, (sel.x1 - sel.x0 + 1) * c - 1, (sel.y1 - sel.y0 + 1) * c - 1);
    g.setLineDash([]);
  }
  if (floating && hover) {
    g.strokeStyle = '#e8c35a'; g.lineWidth = 1.5;
    g.strokeRect(view.ox + hover.x * c + 0.5, view.oy + hover.y * c + 0.5, floating.w * c - 1, floating.h * c - 1);
  }
  if (inspected && tool === 'inspect') {
    g.strokeStyle = '#9fc4ff'; g.lineWidth = 2.5; g.strokeRect(view.ox + inspected.x * c - 1, view.oy + inspected.y * c - 1, c + 2, c + 2);
  }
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
  const q = [[s.x, s.y]]; seen.add(key(s.x, s.y));
  while (q.length) {
    const [x, y] = q.pop()!;
    for (let d = 0; d < 8; d++) {
      if (!passable(map, x, y, d)) continue;
      const k = key(x + DIRS8[d].x, y + DIRS8[d].y);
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
    if (ch === 'D' || ch === 'K') {
      const s = (dx: number, dy: number) => cellAt(map, x + dx, y + dy) === '#';
      if (!((s(-1, 0) && s(1, 0)) || (s(0, -1) && s(0, 1)))) out.push({ level: 'warn', text: `Porta in (${x}, ${y}) senza muri su due lati opposti: nel gioco sembrerà sospesa.`, at: { x, y } });
    }
    if (ch === 'S') {
      const { tops, top } = stairAxis(map, x, y);
      if (top < 0) out.push({ level: 'err', text: `Scala in (${x}, ${y}): serve esattamente un vicino (nord, sud, est o ovest) più alto di 1 o 2 gradini, ne ha ${tops.length}. Usa lo strumento Altezza.`, at: { x, y } });
      else {
        const b = (top + 4) % 8, bx = x + DIRS8[b].x, by = y + DIRS8[b].y;
        if (cellAt(map, bx, by) === '#' || altAt(bx, by) !== altAt(x, y)) out.push({ level: 'warn', text: `Scala in (${x}, ${y}): la casella ai piedi della scala deve essere aperta e alla stessa altezza.`, at: { x, y } });
      }
    }
    if (shown[y][x] !== '#' && !PROPS.includes(shown[y][x]) && !reach.has(key(x, y))) { unreach++; firstUnreach ??= { x, y }; }
  }
  if (!st) out.unshift({ level: 'err', text: 'Manca la partenza: usa lo strumento Partenza.' });
  else if (cellAt(map, st.x, st.y) === '#') out.unshift({ level: 'err', text: `La partenza (${st.x}, ${st.y}) è nella roccia.`, at: st });
  if (doc().arrive && cellAt(map, doc().arrive!.x, doc().arrive!.y) === '#') out.push({ level: 'err', text: 'L\'arrivo risalendo è nella roccia.', at: doc().arrive! });
  if (unreach) out.push({ level: 'warn', text: `${unreach} caselle non si raggiungono dalla partenza (in rosso).`, at: firstUnreach! });
  out.push(...checkMeta(map));
  for (const [ch, at] of unknown) out.push({ level: 'warn', text: `Carattere "${ch}" non ancora conosciuto dall'editor (lo disegno in viola).`, at });
  if (!out.some(p => p.level !== 'info')) out.unshift({ level: 'info', text: '✓ Nessun problema trovato.' });
  const objs = TILES.filter(t => !'#.'.includes(t.ch) && counts[t.ch]).map(t => `${t.name}: ${counts[t.ch]}`);
  out.push({ level: 'info', text: `${w}×${h}, ${open} caselle aperte${objs.length ? '. ' + objs.join(', ') : ''}.` });
  return out;
}

/** Voci per cella che non stanno sul carattere giusto. */
const FIELD_CHAR: Partial<Record<CellField, string>> = { bosses: 'B', fights: 'F', chests: 'C', npcs: 'N', wings: 'B' };
function orphans(map: string[]): { field: CellField; key: string }[] {
  const md = meta(), out: { field: CellField; key: string }[] = [];
  for (const f of CELL_FIELDS) {
    const want = FIELD_CHAR[f];
    for (const k of Object.keys((md[f] as Record<string, unknown>) ?? {})) {
      const p = pos(k), c = cellAt(map, p.x, p.y);
      if (want ? c !== want : c === '#') out.push({ field: f, key: k });
    }
  }
  return out;
}

/** Confronta la mappa con i dati del piano. */
function checkMeta(map: string[]): Problem[] {
  const md = meta();
  const out: Problem[] = [];
  const cells = (ch: string) => { const r: string[] = []; map.forEach((row, y) => [...row].forEach((c, x) => { if (c === ch) r.push(key(x, y)); })); return r; };
  const names: Record<CellField, string> = { bosses: 'boss', fights: 'scontro fisso', chests: 'scrigno', npcs: 'personaggio', wings: 'nome della prova', tips: 'consiglio' };
  const orph = orphans(map);
  for (const o of orph) out.push({ level: 'warn', text: `C'è un ${names[o.field]} in (${o.key}), ma lì la mappa ha "${cellAt(map, pos(o.key).x, pos(o.key).y)}".`, at: pos(o.key) });
  if (orph.length > 1) out.push({ level: 'info', text: `Il pulsante "Togli le voci orfane" nel pannello Piano le elimina tutte.` });
  for (const k of cells('B')) if (!md.bosses?.[k]) out.push({ level: 'warn', text: `Boss in (${k}) senza mostro: il gioco usa il Custode. Scegli il mostro con Ispeziona.`, at: pos(k) });
  for (const k of cells('F')) if (!md.fights?.[k]?.length) out.push({ level: 'warn', text: `Scontro fisso in (${k}) senza mostri: sceglili con Ispeziona.`, at: pos(k) });
  for (const k of cells('N')) if (!md.npcs?.[k]) out.push({ level: 'warn', text: `Personaggio in (${k}) senza nome: scrivilo con Ispeziona.`, at: pos(k) });
  for (const [k, v] of Object.entries(md.bosses ?? {})) if (!MONSTERS[v]) out.push({ level: 'err', text: `Il boss in (${k}) è "${v}", che non esiste tra i mostri.`, at: pos(k) });
  for (const [k, v] of Object.entries(md.fights ?? {})) for (const id of v) if (!MONSTERS[id]) out.push({ level: 'err', text: `Lo scontro in (${k}) usa "${id}", che non esiste tra i mostri.`, at: pos(k) });
  for (const [k, v] of Object.entries(md.chests ?? {})) if (!ITEMS[v]) out.push({ level: 'err', text: `Lo scrigno in (${k}) contiene "${v}", che non esiste tra gli oggetti.`, at: pos(k) });
  for (const id of md.random ?? []) if (!MONSTERS[id]) out.push({ level: 'err', text: `Gli incontri casuali usano "${id}", che non esiste tra i mostri.` });
  if (cells('>').length && md.down === undefined) out.push({ level: 'warn', text: 'Ci sono scale verso il basso ma il piano non dice dove portano (Piano → Piano sotto).', at: pos(cells('>')[0]) });
  if (md.down !== undefined && !cells('>').length) out.push({ level: 'warn', text: 'Il piano ha un piano sotto ma la mappa non ha scale verso il basso (">").' });
  if (!cells('<').length) out.push({ level: 'warn', text: 'Il piano non ha scale verso l\'alto ("<").' });
  if (md.alt && (md.alt.length !== map.length || md.alt.some(r => r.length !== map[0].length))) out.push({ level: 'err', text: 'Il livello delle altezze ha dimensioni diverse dalla mappa.' });
  const levers = new Set((md.rotors ?? []).map(r => r.lever));
  for (const k of cells('L')) if (!levers.has(k)) out.push({ level: 'warn', text: `Leva in (${k}) senza sezione rotante: scegli il quadrato con Ispeziona.`, at: pos(k) });
  for (const r of md.rotors ?? []) {
    const l = pos(r.lever);
    if (cellAt(map, l.x, l.y) !== 'L') out.push({ level: 'warn', text: `La leva della sezione rotante in (${r.lever}) non è una "L" sulla mappa.`, at: l });
    if (r.x < 0 || r.y < 0 || r.x + r.size > map[0].length || r.y + r.size > map.length) { out.push({ level: 'err', text: `Sezione rotante in (${r.x}, ${r.y}) di lato ${r.size} esce dalla mappa.`, at: { x: r.x, y: r.y } }); continue; }
    if (l.x >= r.x && l.y >= r.y && l.x < r.x + r.size && l.y < r.y + r.size) out.push({ level: 'err', text: `La leva (${r.lever}) è dentro la sua sezione rotante: deve stare fuori.`, at: l });
    let bad: { x: number; y: number } | null = null, bumpy = false;
    const ref = altAt(r.x, r.y);
    for (let y = r.y; y < r.y + r.size; y++) for (let x = r.x; x < r.x + r.size; x++) {
      if (!bad && !'#.\\/'.includes(map[y][x])) bad = { x, y };
      if (altAt(x, y) !== ref) bumpy = true;
    }
    if (bad) out.push({ level: 'err', text: `Nella sezione rotante in (${r.x}, ${r.y}) sono ammessi solo # . \\ /, ma c'è "${map[bad.y][bad.x]}" in (${bad.x}, ${bad.y}).`, at: bad });
    if (bumpy) out.push({ level: 'err', text: `La sezione rotante in (${r.x}, ${r.y}) deve essere piatta: tutte le caselle alla stessa altezza.`, at: { x: r.x, y: r.y } });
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
  { id: 'select', name: 'Selezione', key: 'M', tip: 'Seleziona un rettangolo: Ctrl+C copia, Ctrl+X taglia, Ctrl+V incolla, Canc svuota, [ ruota' },
  { id: 'inspect', name: 'Ispeziona', key: 'V', tip: 'Clic su una casella per scegliere boss, scontro, scrigno, personaggio, consiglio o sezione rotante' },
  { id: 'alt', name: 'Altezza', key: 'H', tip: 'Trascina per alzare il pavimento (0-4 gradini). Tasto destro: torna a 0' },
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
    const set = new Set(pts.map(p => key(p.x, p.y)));
    for (const p of pts.slice()) if (isDiag(p.ch)) {
      for (const [ox, oy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const k = key(p.x + ox, p.y + oy);
        if (!set.has(k)) { set.add(k); pts.push({ x: p.x + ox, y: p.y + oy, ch: '#' }); }
      }
    }
    return pts;
  }
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) pts.push({ x: Math.round(a.x + (dx * i) / (n || 1)), y: Math.round(a.y + (dy * i) / (n || 1)), ch });
  return pts;
}

const normRect = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
  x0: Math.max(0, Math.min(a.x, b.x)), y0: Math.max(0, Math.min(a.y, b.y)),
  x1: Math.min(W() - 1, Math.max(a.x, b.x)), y1: Math.min(H() - 1, Math.max(a.y, b.y)),
});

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

// ---------- selezione e appunti ----------
/** Pezzo di mappa con altezze e dati per cella (coordinate relative all'angolo in alto a sinistra). */
interface Clip { w: number; h: number; rows: string[]; alt: string[]; cells: Partial<Record<CellField, Record<string, unknown>>> }

function copySelection(): Clip | null {
  if (!selection) return null;
  const s = selection, md = meta();
  const rows: string[] = [], alt: string[] = [];
  for (let y = s.y0; y <= s.y1; y++) {
    rows.push(doc().rows[y].slice(s.x0, s.x1 + 1));
    alt.push(Array.from({ length: s.x1 - s.x0 + 1 }, (_, i) => String(altAt(s.x0 + i, y))).join(''));
  }
  const cells: Clip['cells'] = {};
  for (const f of CELL_FIELDS) for (const [k, v] of Object.entries((md[f] as Record<string, unknown>) ?? {})) {
    const p = pos(k);
    if (p.x < s.x0 || p.x > s.x1 || p.y < s.y0 || p.y > s.y1) continue;
    (cells[f] ??= {})[key(p.x - s.x0, p.y - s.y0)] = clone(v);
  }
  return { w: s.x1 - s.x0 + 1, h: s.y1 - s.y0 + 1, rows, alt, cells };
}

function clearArea(s: { x0: number; y0: number; x1: number; y1: number }) {
  const md = meta();
  for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { setCell(x, y, '#'); setAlt(x, y, 0); }
  for (const f of CELL_FIELDS) {
    const rec = md[f] as Record<string, unknown> | undefined;
    if (!rec) continue;
    for (const k of Object.keys(rec)) { const p = pos(k); if (p.x >= s.x0 && p.x <= s.x1 && p.y >= s.y0 && p.y <= s.y1) delete rec[k]; }
  }
  tidyAlt();
}

const swapDiag = (c: string) => (c === '\\' ? '/' : c === '/' ? '\\' : c);
/** Ruota il pezzo di 90° in senso orario (come le sezioni rotanti) o lo specchia. */
function transformClip(cl: Clip, op: 'rot' | 'flipH' | 'flipV'): Clip {
  const map = (x: number, y: number) => op === 'rot' ? { x: cl.h - 1 - y, y: x } : op === 'flipH' ? { x: cl.w - 1 - x, y } : { x, y: cl.h - 1 - y };
  const nw = op === 'rot' ? cl.h : cl.w, nh = op === 'rot' ? cl.w : cl.h;
  const rows = Array.from({ length: nh }, () => Array(nw).fill('#'));
  const alt = Array.from({ length: nh }, () => Array(nw).fill('0'));
  for (let y = 0; y < cl.h; y++) for (let x = 0; x < cl.w; x++) {
    const p = map(x, y);
    // le diagonali cambiano verso sia ruotando di 90° sia specchiando
    rows[p.y][p.x] = swapDiag(cl.rows[y][x]);
    alt[p.y][p.x] = cl.alt[y][x];
  }
  const cells: Clip['cells'] = {};
  for (const f of CELL_FIELDS) for (const [k, v] of Object.entries(cl.cells[f] ?? {})) { const p0 = pos(k), p = map(p0.x, p0.y); (cells[f] ??= {})[key(p.x, p.y)] = v; }
  return { w: nw, h: nh, rows: rows.map(r => r.join('')), alt: alt.map(r => r.join('')), cells };
}

const floatCells = (cl: Clip, at: { x: number; y: number }) =>
  cl.rows.flatMap((r, y) => [...r].map((ch, x) => ({ x: at.x + x, y: at.y + y, ch })));

/** Scrive il pezzo sulla mappa (senza cronologia: chi chiama fa pushUndo). */
function writeClip(cl: Clip, at: { x: number; y: number }) {
  const md = meta();
  for (let y = 0; y < cl.h; y++) for (let x = 0; x < cl.w; x++) {
    const tx = at.x + x, ty = at.y + y;
    if (tx < 0 || ty < 0 || tx >= W() || ty >= H()) continue;
    setCell(tx, ty, cl.rows[y][x]); setAlt(tx, ty, +cl.alt[y][x]);
    for (const f of CELL_FIELDS) { const rec = md[f] as Record<string, unknown> | undefined; if (rec) delete rec[key(tx, ty)]; }
  }
  for (const f of CELL_FIELDS) for (const [k, v] of Object.entries(cl.cells[f] ?? {})) {
    const p = pos(k), tx = at.x + p.x, ty = at.y + p.y;
    if (tx < 0 || ty < 0 || tx >= W() || ty >= H()) continue;
    ((md as Record<string, unknown>)[f] ??= {});
    (md[f] as Record<string, unknown>)[key(tx, ty)] = clone(v);
  }
  tidyAlt();
  selection = { x0: Math.max(0, at.x), y0: Math.max(0, at.y), x1: Math.min(W() - 1, at.x + cl.w - 1), y1: Math.min(H() - 1, at.y + cl.h - 1) };
}

function selectionAction(a: 'copy' | 'cut' | 'paste' | 'clear' | 'rot' | 'flipH' | 'flipV' | 'cancel') {
  if (a === 'cancel') { floating = null; selection = null; renderSelPanel(); draw(); return; }
  if (a === 'paste') {
    if (!clip) { toast('Prima copia un pezzo con la Selezione'); return; }
    floating = clone(clip); selectTool('select'); renderSelPanel(); draw();
    toast('Clic sulla mappa per incollare. [ ruota, Esc annulla.');
    return;
  }
  if (a === 'rot' || a === 'flipH' || a === 'flipV') {
    if (floating) { floating = transformClip(floating, a); renderSelPanel(); draw(); return; }
    if (!selection) { toast('Nessuna selezione: usa lo strumento Selezione (M)'); return; }
    // trasforma il pezzo selezionato sul posto (ruotando, un rettangolo non quadrato cambia forma)
    const cl = copySelection()!, at = { x: selection.x0, y: selection.y0 };
    pushUndo(); clearArea(selection); writeClip(transformClip(cl, a), at);
    changed(); renderSelPanel();
    return;
  }
  if (!selection) { toast('Nessuna selezione: usa lo strumento Selezione (M)'); return; }
  if (a === 'copy' || a === 'cut') { clip = copySelection(); toast(a === 'cut' ? 'Tagliato: Ctrl+V per incollarlo altrove' : 'Copiato: Ctrl+V per incollare'); }
  if (a === 'cut' || a === 'clear') { pushUndo(); clearArea(selection); changed(); }
  renderSelPanel();
}

function renderSelPanel() {
  const s = selection;
  $('selinfo').textContent = floating ? `Pezzo da incollare ${floating.w}×${floating.h}: clic sulla mappa` : s ? `Selezione ${s.x1 - s.x0 + 1}×${s.y1 - s.y0 + 1} da (${s.x0}, ${s.y0})` : clip ? `Negli appunti: ${clip.w}×${clip.h}` : 'Niente selezionato: trascina sulla mappa';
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
  if (floating) {
    if (e.button === 0) { pushUndo(); writeClip(floating, p); floating = null; changed(); renderSelPanel(); }
    else { floating = null; renderSelPanel(); draw(); }
    return;
  }
  if (!inside(p)) return;
  if (pickingRotor) { drag = { button: e.button, from: p, ch: '', tool: 'select' }; draw(); return; }
  const t: ToolId = e.altKey ? 'pick' : tool;
  if (rotating() && t !== 'pick' && t !== 'inspect') { toast('Stai guardando le sezioni ruotate: riportale a 0 per modificare'); return; }
  if (t === 'pick') { selectBrush(cellAt(rowsWithPreview(), p.x, p.y)); return; }
  if (t === 'inspect') { inspected = p; renderInspector(); draw(); return; }
  if (t === 'select') { drag = { button: e.button, from: p, ch: '', tool: 'select' }; selection = null; draw(); return; }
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
  else if (t !== 'alt') { preview = shapePoints(p); draw(); }
  else draw();
});

function shapePoints(to: { x: number; y: number }, d = drag) {
  if (!d) return [];
  if (d.tool === 'line') return linePoints(d.from, to, d.ch);
  if (d.tool === 'rect' || d.tool === 'box') return rectPoints(d.from, to, d.ch, d.tool === 'box');
  return [];
}

function metaAt(x: number, y: number) {
  const md = meta(), k = key(x, y);
  const parts: string[] = [];
  if (altAt(x, y)) parts.push(`altezza ${altAt(x, y)}`);
  if (md.bosses?.[k]) parts.push(`boss: ${MONSTERS[md.bosses[k]]?.name ?? md.bosses[k]}${md.wings?.[k] ? ` (${md.wings[k]})` : ''}`);
  if (md.fights?.[k]) parts.push(`scontro: ${md.fights[k].map(id => MONSTERS[id]?.name ?? id).join(', ')}`);
  if (md.chests?.[k]) parts.push(`contiene: ${ITEMS[md.chests[k]]?.name ?? md.chests[k]}`);
  if (md.npcs?.[k]) parts.push(`personaggio: ${md.npcs[k]}`);
  if (md.tips?.[k]) parts.push(`consiglio: «${md.tips[k].slice(0, 60)}${md.tips[k].length > 60 ? '…' : ''}»`);
  for (const r of md.rotors ?? []) if (r.lever === k) parts.push(`leva della sezione ${r.size}×${r.size} in (${r.x}, ${r.y})`);
  return parts.length ? '  ·  ' + parts.join(' · ') : '';
}

window.addEventListener('mousemove', e => {
  if (pan) { view.ox = pan.ox + e.clientX - pan.x; view.oy = pan.oy + e.clientY - pan.y; draw(); return; }
  const p = cellFromEvent(e);
  const old = hover;
  hover = e.target === stage || drag ? p : null;
  $('coords').textContent = hover && inside(hover) ? `x ${p.x}, y ${p.y}  ·  "${cellAt(doc().rows, p.x, p.y)}" ${tileOf(cellAt(doc().rows, p.x, p.y))?.name ?? ''}${metaAt(p.x, p.y)}` : '';
  if (drag) {
    if (drag.tool === 'pen') { if (inside(p)) { setCell(p.x, p.y, drag.ch); changed(false); } }
    else preview = shapePoints(p);
    draw();
  } else if (floating || !old || !hover || old.x !== hover.x || old.y !== hover.y) draw();
});

window.addEventListener('mouseup', e => {
  if (pan) { pan = null; wrap.classList.remove('panning'); return; }
  if (!drag) return;
  const p = cellFromEvent(e);
  const d = drag;
  drag = null;
  if (pickingRotor) {
    // quadrato della sezione rotante: il lato e' il maggiore dei due
    const r = normRect(d.from, p), size = Math.max(2, Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1);
    const lever = pickingRotor;
    pickingRotor = null;
    pushUndo();
    const md = meta();
    md.rotors = (md.rotors ?? []).filter(x => x.lever !== lever).concat({ lever, x: r.x0, y: r.y0, size });
    changed(); renderInspector();
    return;
  }
  if (d.tool === 'select') { selection = normRect(d.from, p); renderSelPanel(); draw(); return; }
  if (d.tool === 'alt') {
    const r = normRect(d.from, p), v = d.button === 2 ? 0 : altBrush;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) setAlt(x, y, v);
    tidyAlt();
  } else if (d.tool !== 'pen') {
    preview = shapePoints(p, d);
    for (const q of preview) setCell(q.x, q.y, q.ch);
    preview = [];
  }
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
  if (walker.open) { walkerKey(e); return; }
  const t0 = e.target as HTMLElement;
  if (t0.tagName === 'INPUT' || t0.tagName === 'TEXTAREA' || t0.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod && k === 's') { e.preventDefault(); if (srcAvailable && doc().level !== undefined) saveToSource(); else download(); return; }
  if (mod && k === 'c') { e.preventDefault(); selectionAction('copy'); return; }
  if (mod && k === 'x') { e.preventDefault(); selectionAction('cut'); return; }
  if (mod && k === 'v') { e.preventDefault(); selectionAction('paste'); return; }
  if (mod || e.altKey) return;
  if (e.key === 'Escape') { pickingRotor = null; selectionAction('cancel'); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selection) { selectionAction('clear'); return; }
  if (e.key === ' ') { spaceDown = true; wrap.classList.add('panning'); e.preventDefault(); return; }
  if ((floating || selection) && (k === '[' || k === ']')) { selectionAction('rot'); return; }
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
  $('altrow').hidden = id !== 'alt';
  $('inspector').hidden = id !== 'inspect';
  $('selpanel').hidden = id !== 'select' && !floating;
  if (id !== 'select' && !floating) selection = null;
  if (id === 'inspect') renderInspector();
  draw();
}
function selectBrush(ch: string) {
  brush = ch;
  const custom = $<HTMLInputElement>('customch');
  custom.value = tileOf(ch) ? '' : ch;
  document.querySelectorAll<HTMLButtonElement>('#palette button').forEach(b => b.classList.toggle('active', b.dataset.ch === ch));
  if (!['pen', 'line', 'rect', 'box', 'fill'].includes(tool)) selectTool('pen');
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

function buildPanels() {
  const tools = $('tools');
  for (const t of TOOLS) {
    const b = el('button', { textContent: t.name, title: `${t.tip} (${t.key})` });
    b.dataset.id = t.id;
    b.onclick = () => selectTool(t.id);
    tools.appendChild(b);
  }
  const pal = $('palette');
  let group = '';
  for (const t of TILES) {
    if (t.group !== group) { group = t.group; pal.appendChild(el('div', { className: 'pgroup', textContent: group })); }
    const b = el('button', { title: `Carattere "${t.ch}"${t.key ? ` – tasto ${t.key}` : ''}` });
    b.dataset.ch = t.ch;
    const sw = el('span', { className: 'sw', textContent: t.icon ?? (t.ch === 'D' || t.ch === 'K' ? '▬' : t.ch === 'S' ? '≡' : isDiag(t.ch) ? t.ch : '') });
    sw.style.background = t.color;
    sw.style.color = t.ch === 'K' ? '#c9a24a' : t.iconColor ?? '#c8b48a';
    b.append(sw, el('span', { textContent: t.name }), el('small', { textContent: t.ch }));
    b.onclick = () => selectBrush(t.ch);
    pal.appendChild(b);
  }
  const altRow = $('altbtns');
  for (let v = 0; v <= MAX_ALT; v++) {
    const b = el('button', { textContent: String(v), title: v ? `${v} gradini sopra il piano terra` : 'Piano terra' });
    b.onclick = () => { altBrush = v; altRow.querySelectorAll('button').forEach((x, i) => x.classList.toggle('active', i === v)); };
    if (v === altBrush) b.classList.add('active');
    altRow.appendChild(b);
  }
  $<HTMLInputElement>('customch').addEventListener('input', e => {
    const v = (e.target as HTMLInputElement).value;
    if (v && v !== ' ') selectBrush(v);
  });
  const sd = $<HTMLSelectElement>('startdir');
  DIR_NAMES.forEach((n, i) => { if (i % 2 === 0) sd.add(new Option(`guarda a ${n}`, String(i))); });
  sd.onchange = () => { if (!doc().start) return; pushUndo(); doc().start!.dir = +sd.value; changed(); };
  for (const id of ['showchars', 'showgrid', 'showunreach', 'showalt']) $(id).addEventListener('change', draw);
  $('resize').onclick = () => {
    const nw = Math.max(3, Math.min(128, +$<HTMLInputElement>('mapw').value | 0)), nh = Math.max(3, Math.min(128, +$<HTMLInputElement>('maph').value | 0));
    const a = $<HTMLSelectElement>('anchor').value;
    const dx = a === 'tl' ? 0 : a === 'c' ? Math.floor((nw - W()) / 2) : nw - W();
    const dy = a === 'tl' ? 0 : a === 'c' ? Math.floor((nh - H()) / 2) : nh - H();
    pushUndo();
    const grid = (old: string[], fill: string) => Array.from({ length: nh }, (_, y) => Array.from({ length: nw }, (_, x) => old[y - dy]?.[x - dx] ?? fill).join(''));
    const md = meta();
    doc().rows = grid(doc().rows, '#');
    if (md.alt) md.alt = grid(md.alt, '0');
    // sposta tutto quello che ha coordinate
    const move = (k: string) => { const p = pos(k); return key(p.x + dx, p.y + dy); };
    const ok = (k: string) => { const p = pos(k); return p.x >= 0 && p.y >= 0 && p.x < nw && p.y < nh; };
    for (const f of CELL_FIELDS) {
      const rec = md[f] as Record<string, unknown> | undefined;
      if (rec) (md as Record<string, unknown>)[f] = Object.fromEntries(Object.entries(rec).map(([k, v]) => [move(k), v]).filter(([k]) => ok(k as string)));
    }
    if (md.rotors) md.rotors = md.rotors.map(r => ({ ...r, lever: move(r.lever), x: r.x + dx, y: r.y + dy })).filter(r => ok(r.lever));
    for (const f of ['start', 'arrive'] as const) {
      const s = doc()[f];
      if (s) { s.x += dx; s.y += dy; if (!ok(key(s.x, s.y))) doc()[f] = null; }
    }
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
    if (mode === 'new') { const n = name ?? `MAPPA${maps.length + 1}`; maps.push({ name: n, rows, start: null, meta: defaultMeta(n) }); cur = maps.length - 1; }
    else { pushUndo(); doc().rows = rows; delete meta().alt; if (doc().start && !inside(doc().start!)) doc().start = null; }
    fitView(); changed();
    toast('Mappa importata');
  });
  $('savesrc').onclick = saveToSource;
  $('reloadsrc').onclick = reloadFromSource;
  $('createsrc').onclick = createInSource;
  $('orphans').onclick = () => {
    const o = orphans(doc().rows);
    if (!o.length) { toast('Nessuna voce orfana'); return; }
    pushUndo();
    for (const { field, key: k } of o) delete (meta()[field] as Record<string, unknown>)[k];
    changed(); toast(`Tolte ${o.length} voci`);
  };
  for (const [id, a] of [['selcopy', 'copy'], ['selcut', 'cut'], ['selpaste', 'paste'], ['selclear', 'clear'], ['selrot', 'rot'], ['selfliph', 'flipH'], ['selflipv', 'flipV']] as const)
    $(id).onclick = () => selectionAction(a);
  $('walk').onclick = openWalker;
  buildLevelPanel();
}

// ---------- pannello del piano ----------
function buildLevelPanel() {
  const upSel = $<HTMLSelectElement>('lvup'), downSel = $<HTMLSelectElement>('lvdown');
  const commit = (fn: (m: Meta) => void) => { pushUndo(); fn(meta()); changed(); };
  $<HTMLInputElement>('lvname').onchange = e => {
    const v = (e.target as HTMLInputElement).value.trim();
    if (!v) return;
    commit(m => { m.name = v; });
    if (doc().level === undefined) { doc().name = v; renderTabs(); }
  };
  upSel.onchange = () => commit(m => { m.up = upSel.value === 'town' ? 'town' : +upSel.value; });
  downSel.onchange = () => commit(m => { if (downSel.value === '') delete m.down; else m.down = +downSel.value; });
  $<HTMLInputElement>('lvrate').onchange = e => commit(m => { m.rate = Math.max(0, Math.min(100, +(e.target as HTMLInputElement).value | 0)); });
  const addSel = $<HTMLSelectElement>('lvrandadd');
  addSel.add(new Option('+ aggiungi mostro…', ''));
  for (const [id, mo] of Object.entries(MONSTERS)) addSel.add(new Option(`${mo.name} (${id})`, id));
  addSel.onchange = () => { const v = addSel.value; addSel.value = ''; if (v) commit(m => { m.random = [...(m.random ?? []), v]; }); };
}

function renderLevelPanel() {
  const d = doc(), md = meta();
  $<HTMLInputElement>('lvname').value = md.name ?? d.name;
  const fill = (sel: HTMLSelectElement, opts: [string, string][], value: string) => {
    sel.innerHTML = '';
    for (const [v, t] of opts) sel.add(new Option(t, v));
    sel.value = value;
  };
  const levels: [string, string][] = levelIds().map(n => [String(n), levelLabel(n)]);
  fill($<HTMLSelectElement>('lvup'), [['town', 'Città di Morvane'], ...levels], String(md.up ?? 'town'));
  fill($<HTMLSelectElement>('lvdown'), [['', 'nessuno'], ...levels], md.down === undefined ? '' : String(md.down));
  $<HTMLInputElement>('lvrate').value = String(md.rate ?? 0);
  const box = $('lvrandom');
  box.innerHTML = '';
  (md.random ?? []).forEach((id, i) => {
    const chip = el('button', { className: 'chip' + (MONSTERS[id] ? '' : ' bad'), textContent: `${MONSTERS[id]?.name ?? id} ✕`, title: 'Togli' });
    chip.onclick = () => { pushUndo(); meta().random.splice(i, 1); changed(); };
    box.appendChild(chip);
  });
  if (!md.random?.length) box.appendChild(el('span', { className: 'tip', textContent: 'nessun incontro casuale' }));
  $('createrow').hidden = !(srcAvailable && d.level === undefined);
}

// ---------- ispettore della casella ----------
function renderInspector() {
  const box = $('inspbody');
  box.innerHTML = '';
  if (!inspected || !inside(inspected)) { box.appendChild(el('p', { className: 'tip', textContent: 'Fai clic su una casella della mappa.' })); return; }
  const { x, y } = inspected, k = key(x, y), md = meta(), mdr = md as unknown as Record<string, unknown>;
  const ch = cellAt(doc().rows, x, y);
  box.appendChild(el('div', { className: 'row' }, el('b', { textContent: `(${x}, ${y})` }), ` "${ch}" ${tileOf(ch)?.name ?? ''}${altAt(x, y) ? ` · altezza ${altAt(x, y)}` : ''}`));
  const setRec = (f: CellField, v: unknown) => {
    pushUndo();
    const rec = ((mdr[f] as Record<string, unknown>) ??= {});
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete rec[k]; else rec[k] = v;
    // i campi facoltativi vuoti spariscono dal file
    if (['wings', 'tips', 'npcs'].includes(f) && !Object.keys(rec).length) delete mdr[f];
    changed(); renderInspector();
  };
  const monsterSelect = (value: string, onChange: (v: string) => void, empty: string) => {
    const s = el('select');
    s.add(new Option(empty, ''));
    for (const [id, mo] of Object.entries(MONSTERS)) s.add(new Option(`${mo.name} (${id})`, id));
    if (value && !MONSTERS[value]) s.add(new Option(`${value} (sconosciuto)`, value));
    s.value = value;
    s.onchange = () => onChange(s.value);
    return s;
  };
  if (ch === 'B') {
    box.append(el('label', { className: 'row' }, 'Boss ', monsterSelect(md.bosses?.[k] ?? '', v => setRec('bosses', v || undefined), '— Custode (predefinito) —')));
    const wing = el('input', { value: md.wings?.[k] ?? '', placeholder: 'es. Prova della Forza', size: 22 });
    wing.onchange = () => setRec('wings', wing.value.trim() || undefined);
    box.append(el('label', { className: 'row' }, 'Nome della prova ', wing));
  }
  if (ch === 'F') {
    const list = [...(md.fights?.[k] ?? [])];
    box.append(el('div', { className: 'row' }, 'Gruppi dello scontro:'));
    list.forEach((id, i) => {
      const rm = el('button', { textContent: '✕', title: 'Togli il gruppo' });
      rm.onclick = () => setRec('fights', list.filter((_, j) => j !== i));
      box.append(el('div', { className: 'row' }, monsterSelect(id, v => { list[i] = v; setRec('fights', list.filter(Boolean)); }, '—'), rm));
    });
    if (list.length < 4) box.append(el('div', { className: 'row' }, monsterSelect('', v => { if (v) setRec('fights', [...list, v]); }, '+ aggiungi gruppo…')));
  }
  if (ch === 'C') {
    const s = el('select');
    s.add(new Option('— contenuto scritto nel codice —', ''));
    for (const [id, it] of Object.entries(ITEMS)) s.add(new Option(`${it.name} (${id})`, id));
    s.value = md.chests?.[k] ?? '';
    s.onchange = () => setRec('chests', s.value || undefined);
    box.append(el('label', { className: 'row' }, 'Contenuto ', s));
  }
  if (ch === 'N') {
    const known = new Set(levelIds().flatMap(n => Object.values(LEVELS[n].npcs ?? {})));
    const inp = el('input', { value: md.npcs?.[k] ?? '', placeholder: 'id del personaggio', size: 16 });
    inp.setAttribute('list', 'npclist');
    const dl = $('npclist');
    dl.innerHTML = '';
    for (const n of known) dl.appendChild(el('option', { value: n }));
    inp.onchange = () => setRec('npcs', inp.value.trim() || undefined);
    box.append(el('label', { className: 'row' }, 'Personaggio ', inp));
  }
  if (ch === 'L') {
    const r = md.rotors?.find(r => r.lever === k);
    box.append(el('div', { className: 'row' }, r ? `Sezione rotante ${r.size}×${r.size} con angolo in (${r.x}, ${r.y}).` : 'Questa leva non muove ancora nessuna sezione.'));
    const pick = el('button', { className: 'primary', textContent: r ? 'Ridisegna il quadrato' : 'Disegna il quadrato sulla mappa' });
    pick.onclick = () => { pickingRotor = k; toast('Trascina sulla mappa il quadrato che ruota (Esc annulla)'); };
    box.append(el('div', { className: 'row' }, pick));
    if (r) {
      const rm = el('button', { textContent: 'Togli la sezione' });
      rm.onclick = () => { pushUndo(); md.rotors = md.rotors!.filter(x => x !== r); if (!md.rotors.length) delete md.rotors; changed(); renderInspector(); };
      box.append(el('div', { className: 'row' }, rm));
    }
  }
  if (ch !== '#') {
    const ta = el('textarea', { value: md.tips?.[k] ?? '', rows: 3, placeholder: 'Messaggio mostrato la prima volta che il party passa di qui' });
    ta.onchange = () => setRec('tips', ta.value.trim() || undefined);
    box.append(el('div', { className: 'row' }, 'Consiglio (tutorial)'), ta);
  }
}

// ---------- esportazione ----------
function tsExport() {
  const d = doc(), md = meta();
  let out = toTypeScript(d.level !== undefined ? labelFor(d) : d.name.replace(/[^\w$]/g, '_').toUpperCase(), d.rows);
  const def: Record<string, unknown> = { ...md, start: d.start ?? undefined, arrive: d.arrive ?? undefined };
  out += `// voce di LEVELS (map: la costante qui sopra)\n// ${JSON.stringify(def)}\n`;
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

function renderTabs() {
  const box = $('maps');
  box.innerHTML = '';
  maps.forEach((m, i) => {
    const dirty = isDirty(m);
    const b = el('button', { textContent: m.name + (dirty ? ' •' : ''), className: i === cur ? 'active' : '' });
    b.title = m.level !== undefined ? `Piano ${m.level} del gioco${dirty ? ' – modifiche non ancora nel gioco' : ''}` : 'Mappa solo nell\'editor';
    b.onclick = () => { cur = i; preview = []; selection = null; floating = null; inspected = null; for (const k in rot) delete rot[k]; fitView(); changed(); };
    box.appendChild(b);
  });
  const add = el('button', { textContent: '+ Nuova', title: 'Nuova mappa 20×20 di sola roccia, con un corridoio' });
  add.onclick = () => {
    const n = 20;
    const rows = Array.from({ length: n }, () => '#'.repeat(n));
    rows[1] = '#<' + '.'.repeat(n - 3) + '#';
    const name = `Nuovo piano ${maps.length + 1}`;
    maps.push({ name, rows, start: { x: 1, y: 1, dir: 2 }, meta: defaultMeta(name) });
    cur = maps.length - 1; fitView(); changed();
  };
  const dup = el('button', { textContent: 'Duplica', title: 'Copia la mappa aperta come mappa dell\'editor' });
  dup.onclick = () => {
    const name = doc().name + ' (copia)';
    maps.push({ name, rows: doc().rows.slice(), start: clone(doc().start), arrive: clone(doc().arrive), meta: { ...clone(meta()), name } });
    cur = maps.length - 1; changed();
  };
  const del = el('button', { textContent: 'Elimina', title: 'Toglie la mappa dall\'editor (i file del gioco non cambiano)' });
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

function renderRotors() {
  const box = $('rotors'), list = meta().rotors ?? [];
  $('rotorsec').hidden = !list.length;
  box.innerHTML = '';
  for (const r of list) {
    const b = el('button', { textContent: 'Ruota ↻', title: 'Anteprima della sezione girata di 90° in senso orario, come fa la leva nel gioco' });
    b.onclick = () => { rot[r.lever] = ((rot[r.lever] ?? 0) + 1) % 4; changed(); };
    box.appendChild(el('div', { className: 'row' }, el('span', { textContent: `Leva (${r.lever}) → ${r.size}×${r.size} in (${r.x}, ${r.y}): ${((rot[r.lever] ?? 0) % 4) * 90}°` }), b));
  }
  if (list.length && rotating()) {
    const z = el('button', { textContent: 'Riporta tutto a 0°' });
    z.onclick = () => { for (const k in rot) rot[k] = 0; changed(); };
    box.appendChild(z);
  }
}

/** Da chiamare dopo ogni modifica: aggiorna pannelli, controlli, salvataggio locale e disegno. */
function changed(full = true) {
  const d = doc();
  $<HTMLInputElement>('mapw').value = String(W());
  $<HTMLInputElement>('maph').value = String(H());
  $('startinfo').textContent = d.start ? `(${d.start.x}, ${d.start.y})` : 'non posata';
  $<HTMLSelectElement>('startdir').value = String(d.start ? d.start.dir - (d.start.dir % 2) : 4);
  $('levelinfo').textContent = d.level !== undefined
    ? `Piano ${d.level} di src/levels.ts.`
    : srcAvailable ? 'Mappa solo nell\'editor: "Crea nel gioco" la aggiunge a src/levels.ts.' : 'Mappa solo nell\'editor: copiala come TypeScript per metterla nel gioco.';
  renderRotors();
  if (full) { renderProblems(); renderTabs(); renderLevelPanel(); if (tool === 'inspect') renderInspector(); }
  save();
  draw();
}

// ---------- passeggiata in prima persona ----------
interface WalkView { setMap(m: string[], alt?: string[]): void; place(x: number, y: number, d: number): void; moveTo(x: number, y: number, d: number, dur?: number): Promise<void>; bump(): void; resize(): void; renderer: { setAnimationLoop(f: (() => void) | null): void } }
const walker = { open: false, x: 0, y: 0, dir: 0, view: null as WalkView | null, busy: false };

async function openWalker() {
  const st = doc().start ?? { x: 1, y: 1, dir: 2 };
  walker.x = st.x; walker.y = st.y; walker.dir = st.dir;
  $('walker').hidden = false;
  walker.open = true;
  $('walkinfo').textContent = 'Caricamento…';
  const { DungeonView } = await import('../renderer');
  const map = rowsWithPreview();
  if (!walker.view) walker.view = new DungeonView($('walkview'), map) as unknown as WalkView;
  else walker.view.renderer.setAnimationLoop(() => (walker.view as unknown as { frame(): void }).frame());
  walker.view.setMap(map, meta().alt);
  walker.view.resize();
  walker.view.place(walker.x, walker.y, walker.dir);
  walkInfo();
}
function closeWalker() {
  walker.open = false;
  $('walker').hidden = true;
  walker.view?.renderer.setAnimationLoop(null);
}
function walkInfo() {
  const ch = cellAt(rowsWithPreview(), walker.x, walker.y);
  $('walkinfo').textContent = `(${walker.x}, ${walker.y}) guarda a ${DIR_NAMES[walker.dir]} · "${ch}" ${tileOf(ch)?.name ?? ''}${metaAt(walker.x, walker.y)}`;
}
async function walkerKey(e: KeyboardEvent) {
  const k = e.key.toLowerCase();
  if (k === 'escape') { closeWalker(); return; }
  if (walker.busy || !walker.view) return;
  const map = rowsWithPreview();
  const diagOk = isDiag(cellAt(map, walker.x, walker.y)) || [1, 3, 5, 7].some(d => passable(map, walker.x, walker.y, d));
  const step = diagOk || walker.dir % 2 ? 1 : 2;
  let dir = walker.dir, move = -1;
  if (k === 'q' || k === 'arrowleft') dir = (walker.dir + 8 - step) % 8;
  else if (k === 'e' || k === 'arrowright') dir = (walker.dir + step) % 8;
  else if (k === 'w' || k === 'arrowup') move = walker.dir;
  else if (k === 's' || k === 'arrowdown') move = (walker.dir + 4) % 8;
  else if (k === 'a') move = (walker.dir + 6) % 8;
  else if (k === 'd') move = (walker.dir + 2) % 8;
  else return;
  e.preventDefault();
  walker.busy = true;
  if (move >= 0) {
    if (!passable(map, walker.x, walker.y, move)) walker.view.bump();
    else { walker.x += DIRS8[move].x; walker.y += DIRS8[move].y; await walker.view.moveTo(walker.x, walker.y, walker.dir); }
  } else { walker.dir = dir; await walker.view.moveTo(walker.x, walker.y, walker.dir, 0.12); }
  walker.busy = false;
  walkInfo();
}

// ---------- file del gioco (solo con npm run dev) ----------
interface SrcMap { file: string; index: number; label: string; rows: string[]; level?: number }
let srcIndex: SrcMap[] = [];
const rowsKey = (rows: string[]) => rows.join('\n');

async function fetchSource(): Promise<SrcMap[] | null> {
  try {
    const r = await fetch('./__maps');
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const list: SrcMap[] = await r.json();
    // ogni array dei sorgenti corrisponde a un piano se ha le stesse righe di LEVELS[n].map
    for (const s of list) s.level = levelIds().find(n => rowsKey(LEVELS[n].map) === rowsKey(s.rows));
    return list;
  } catch { return null; }
}

function levelState(L: LevelDef) {
  return { rows: L.map.slice(), start: clone(L.start), arrive: L.arrive ? clone(L.arrive) : null, meta: metaFromLevel(L) };
}

/** Allinea le mappe dell'editor ai piani di LEVELS. Le modifiche locali non salvate restano. */
function syncLevels() {
  const fresh: MapDoc[] = [];
  for (const n of levelIds()) {
    const L = LEVELS[n];
    const src = levelState(L);
    const srcKey = stateKey(src);
    // prima per nome (i numeri si spostano quando si aggiunge un piano), poi per numero per i salvataggi vecchi
    let m = maps.find(m => m.levelName === L.name) ?? maps.find(m => m.level === n && !m.levelName && m.name === levelLabel(n));
    if (!m) m = { name: levelLabel(n), level: n, ...src, saved: srcKey };
    else if (m.saved !== srcKey) {
      // il file e' cambiato da fuori. Le modifiche locali restano solo se il salvataggio e' di questa versione
      // dell'editor (stato a 4 parti) e ce ne sono davvero
      let localEdits = false;
      try { localEdits = JSON.parse(m.saved ?? 'null')?.length === 4 && m.saved !== stateKey(m); } catch { /* vecchio formato */ }
      if (!localEdits) Object.assign(m, src);
      else toast(`${levelLabel(n)}: il file del gioco è cambiato, tengo le tue modifiche (Ricarica dal gioco per scartarle)`);
      m.saved = srcKey;
    }
    m.name = levelLabel(n); m.level = n; m.levelName = L.name;
    fresh.push(m);
  }
  // piani spariti da LEVELS: restano come mappe dell'editor
  const rest = maps.filter(m => !fresh.includes(m));
  rest.forEach(m => { delete m.level; delete m.levelName; delete m.saved; });
  maps = [...fresh, ...rest];
  cur = Math.max(0, Math.min(cur, maps.length - 1));
}

function reloadFromSource() {
  const d = doc();
  if (d.level === undefined) { toast('Questa mappa non viene dal gioco'); return; }
  pushUndo();
  Object.assign(d, levelState(LEVELS[d.level]));
  fitView(); changed(); toast('Ripresa la versione del gioco');
}

/** Campi del piano cambiati rispetto al file (undefined = da togliere). */
function changedFields(d: MapDoc): Record<string, unknown> {
  const L = LEVELS[d.level!] as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const f of META_FIELDS) if (!same((d.meta as Record<string, unknown>)[f], L[f])) out[f] = clone((d.meta as Record<string, unknown>)[f]);
  if (!same(d.start, L.start)) out.start = clone(d.start);
  if (!same(d.arrive, L.arrive)) out.arrive = d.arrive ? clone(d.arrive) : undefined;
  return out;
}

async function saveToSource() {
  const d = doc();
  if (d.level === undefined) { toast('Questa mappa non è un piano del gioco: usa Crea nel gioco'); return; }
  const target = srcIndex.find(s => s.level === d.level);
  if (!target) { toast('Non trovo la mappa nei file del gioco: riavvia npm run dev'); return; }
  const errs = check().filter(p => p.level === 'err');
  if (errs.length && !confirm(`La mappa ha ${errs.length} errori (vedi Controllo). Salvarla lo stesso?`)) return;
  const fields = changedFields(d);
  const before = d.saved;
  d.saved = stateKey(d); save(); // prima del salvataggio: Vite puo' ricaricare la pagina appena il file cambia
  const r = await fetch('./__maps', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    // undefined non passa in JSON: i campi da togliere viaggiano come null
    body: JSON.stringify({ file: target.file, index: target.index, label: target.label, rows: d.rows, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v ?? null])) }),
  });
  const res = await r.json().catch(() => ({ error: 'risposta non valida' }));
  if (!r.ok) { d.saved = before; save(); renderTabs(); toast(`Non salvata: ${res.error}`); return; }
  renderTabs();
  toast(`Salvata in ${target.file}: il gioco aperto si ricarica da solo`);
}

async function createInSource() {
  const d = doc(), md = meta();
  const used = new Set(levelIds());
  const keyIn = $<HTMLInputElement>('createkey');
  const n = keyIn.value === '' ? Math.max(...used) + 1 : +keyIn.value;
  if (!Number.isInteger(n) || used.has(n)) { toast(`Il numero ${keyIn.value} è già usato o non valido`); return; }
  if (!d.start) { toast('Prima posa la partenza'); return; }
  if (levelIds().some(i => LEVELS[i].name === md.name)) { toast('Esiste già un piano con questo nome'); return; }
  const label = (md.name ?? d.name).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').replace(/^(\d)/, 'P_$1') || 'NUOVO_PIANO';
  const def: Record<string, unknown> = { name: md.name, map: label, start: d.start, arrive: d.arrive ?? undefined };
  for (const f of META_FIELDS) if (f !== 'name') def[f] = (md as Record<string, unknown>)[f];
  // dopo la ricarica di Vite il piano si ritrova per nome
  d.level = n; d.levelName = md.name; d.saved = stateKey(d); save();
  const r = await fetch('./__maps/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label, key: String(n), rows: d.rows, def }) });
  const res = await r.json().catch(() => ({ error: 'risposta non valida' }));
  if (!r.ok) { delete d.level; delete d.levelName; delete d.saved; save(); toast(`Non creato: ${res.error}`); return; }
  toast(`Piano ${n} aggiunto a src/levels.ts come ${label}`);
}

// ---------- avvio ----------
async function init() {
  buildPanels();
  load();
  syncLevels();
  selectTool('pen'); selectBrush('.');
  window.addEventListener('resize', () => { resizeCanvas(); walker.view?.resize(); });
  $('walkclose').onclick = closeWalker;
  resizeCanvas(); fitView(); changed(); renderSelPanel();
  const list = await fetchSource();
  srcAvailable = !!list;
  srcIndex = list ?? [];
  $('srcbtns').hidden = !srcAvailable;
  // dentro l'artifact i download sono bloccati: resta la copia negli appunti
  if (window.top !== window) $('download').hidden = true;
  $('srcstatus').textContent = srcAvailable ? 'collegato ai file del gioco (npm run dev)' : 'versione autonoma: esporta e incolla in src/levels.ts';
  changed();
}
init();
