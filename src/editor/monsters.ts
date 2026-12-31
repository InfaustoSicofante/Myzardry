/// <reference types="vite/client" />
// Editor dei mostri di Abissi di Morvane: dati di MONSTERS (src/data.ts) e immagini con la loro sagoma.
// Con `npm run dev` salva nei file del gioco; nella versione autonoma esporta un file da importare qui.
import { ITEMS, MONSTERS, RANDOM_TABLE, type MonsterDef } from '../data';
import { LEVELS } from '../levels';
import { setMonsterImage } from '../textures';
import type { DungeonView } from '../renderer';
import { cutout, DEFAULT_CUT, maskAlpha, recolor, transparency, type CutParams } from './cutout';
import { checkMonster, ID_RE, MONSTER_FIELDS, monsterLiteral, type Problem } from './monster-format';
import { simulate } from './simulate';
import CUTS from '../../art/mostri/tagli.json';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag) as HTMLElementTagNameMap[K]; Object.assign(e, props); e.append(...kids); return e;
};
const same = (a: MonsterDef, b: MonsterDef) => MONSTER_FIELDS.every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));

/** Originali su fondo uniforme, da cui si ricalcola la sagoma. */
const ORIGINALS = Object.fromEntries(Object.entries(import.meta.glob<string>('../../art/mostri/*.jpg', { eager: true, query: '?url', import: 'default' }))
  .map(([p, url]) => [p.replace(/^.*\/|\.jpg$/g, ''), url]));
type Cut = CutParams & { crop?: number[] };

// ---------- stato ----------
interface ImgDraft { png: string; jpg?: string; cut: Cut }
/** Bozze non ancora salvate nel gioco: restano nel browser. */
interface Drafts { defs: Record<string, MonsterDef>; imgs: Record<string, ImgDraft>; cur: string }
const STORE = 'morvane-mostri-v1';
let drafts: Drafts = { defs: {}, imgs: {}, cur: 'guscio' };
let storeFull = false;
function store() {
  try { localStorage.setItem(STORE, JSON.stringify(drafts)); storeFull = false; }
  catch { if (!storeFull) toast('Memoria del browser piena o assente: scarica il mostro per non perderlo'); storeFull = true; }
}
try {
  const s = JSON.parse(localStorage.getItem(STORE) ?? 'null');
  if (s?.defs && s?.imgs) drafts = s;
} catch { /* bozze illeggibili o memoria assente */ }

let srcAvailable = false;
const ids = () => [...new Set([...Object.keys(MONSTERS), ...Object.keys(drafts.defs)])];
const defOf = (id: string): MonsterDef => drafts.defs[id] ?? MONSTERS[id];
const all = () => Object.fromEntries(ids().map(id => [id, defOf(id)]));
const cur = () => defOf(drafts.cur);
const imageId = (d = cur()) => d.sprite ?? d.id;
const modified = (id: string) => !!drafts.defs[id] || (!defOf(id)?.sprite && !!drafts.imgs[id]);
if (!defOf(drafts.cur)) drafts.cur = Object.keys(MONSTERS)[0];

/** Cambia il mostro aperto; una bozza uguale al gioco sparisce da sola. */
function edit(fn: (d: MonsterDef) => void) {
  const d = clone(cur()); fn(d);
  if (MONSTERS[d.id] && same(d, MONSTERS[d.id])) delete drafts.defs[d.id]; else drafts.defs[d.id] = d;
  store(); refresh();
}

// ---------- immagini ----------
interface Img {
  w: number; h: number;
  src: Uint8ClampedArray;  // originale
  auto: Uint8Array;        // sagoma calcolata
  ov: Int8Array;           // ritocchi a mano: 1 pieno, -1 vuoto
  cut: Cut;
  out: HTMLCanvasElement;  // risultato
  holes: number;           // parte trasparente dentro la sagoma
  undo: Int8Array[];
  jpg?: string;            // originale nuovo, non ancora nel gioco
}
const imgs = new Map<string, Img | null>();

const loadImage = (url: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('immagine illeggibile')); i.src = url;
});
function pixels(i: CanvasImageSource, w: number, h: number, bg?: string) {
  const c = el('canvas', { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true })!;
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.drawImage(i, 0, 0, w, h);
  return { c, data: g.getImageData(0, 0, w, h).data };
}

function build(im: Img, recut: boolean) {
  const { w, h } = im;
  if (recut) im.auto = cutout(im.src, w, h, im.cut);
  const mask = im.auto.slice();
  for (let i = 0; i < mask.length; i++) if (im.ov[i]) mask[i] = im.ov[i] > 0 ? 1 : 0;
  const a = maskAlpha(mask, w, h), px = im.src.slice();
  recolor(px, im.cut.hue, im.cut.sat);
  for (let i = 0; i < a.length; i++) px[i * 4 + 3] = a[i];
  im.out.width = w; im.out.height = h;
  im.out.getContext('2d')!.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  im.holes = transparency(a, w, h, im.cut.gap);
}

/** Riquadro che contiene il mostro. */
function bounds(im: Img): [number, number, number, number] | null {
  const d = im.out.getContext('2d')!.getImageData(0, 0, im.w, im.h).data;
  let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (d[(y * im.w + x) * 4 + 3]) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
/** Il risultato ritagliato sul mostro, come lo carica il gioco. */
function cropped(im: Img) {
  const b = bounds(im); if (!b) return null;
  const c = el('canvas', { width: b[2], height: b[3] });
  c.getContext('2d')!.drawImage(im.out, -b[0], -b[1]);
  return { c, crop: b };
}

/** I ritocchi a mano sono la differenza tra la sagoma salvata e quella calcolata. */
function overrides(im: Img, alpha: Uint8ClampedArray, w: number, [ox, oy]: number[]) {
  const h = alpha.length / 4 / w;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const px = x - ox, py = y - oy, i = y * im.w + x;
    const on = px >= 0 && py >= 0 && px < w && py < h && alpha[(py * w + px) * 4 + 3] >= 254 ? 1 : 0;
    im.ov[i] = on === im.auto[i] ? 0 : on ? 1 : -1;
  }
}

async function getImg(id: string): Promise<Img | null> {
  if (imgs.has(id)) return imgs.get(id)!;
  const draft = drafts.imgs[id];
  let im: Img | null = null;
  try {
    const png = await loadImage(draft?.png ?? `./assets/mon/${id}.png`);
    const jpg = draft?.jpg ?? ORIGINALS[id];
    const full = jpg ? await loadImage(jpg) : png;
    const w = full.naturalWidth, h = full.naturalHeight;
    const cut: Cut = clone(draft?.cut ?? (CUTS as Record<string, Cut>)[id] ?? DEFAULT_CUT);
    im = { w, h, src: pixels(full, w, h, '#000').data, auto: new Uint8Array(w * h), ov: new Int8Array(w * h), cut, out: el('canvas'), holes: 0, undo: [], jpg: draft?.jpg };
    im.auto = cutout(im.src, w, h, cut);
    overrides(im, pixels(png, png.naturalWidth, png.naturalHeight).data, png.naturalWidth, cut.crop ?? [0, 0]);
    build(im, false);
  } catch { im = null; }
  imgs.set(id, im);
  return im;
}

/** L'immagine e' cambiata: aggiorna la bozza (dopo una pausa, la codifica PNG costa). */
let keepTimer = 0;
let pending: (() => void) | null = null;
function keepImage() {
  const id = imageId(), im = imgs.get(id);
  if (!im) return;
  clearTimeout(keepTimer);
  pending = () => {
    pending = null;
    const c = cropped(im);
    if (!c) return;
    drafts.imgs[id] = { png: c.c.toDataURL('image/png'), jpg: im.jpg, cut: { ...im.cut, crop: c.crop } };
    store(); renderList(); renderCheck();
  };
  keepTimer = window.setTimeout(() => pending?.(), 350);
}
const flush = () => { clearTimeout(keepTimer); pending?.(); };

async function importImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const i = await loadImage(url);
    const k = Math.min(1, 512 / Math.max(i.naturalWidth, i.naturalHeight));
    const w = Math.round(i.naturalWidth * k), h = Math.round(i.naturalHeight * k);
    const raw = pixels(i, w, h).data;
    // un'immagine gia' scontornata porta la sua sagoma; altrimenti lo sfondo e' il colore degli angoli
    let clear = 0;
    for (let p = 3; p < raw.length; p += 4) if (raw[p] < 128) clear++;
    const ready = clear > w * h * 0.05;
    const corners = [0, w - 1, (h - 1) * w, h * w - 1].map(p => [...raw.slice(p * 4, p * 4 + 3)]);
    const bg = [0, 1, 2].map(c => corners.map(p => p[c]).sort((a, b) => a - b)[1]) as [number, number, number];
    const cut: Cut = { ...DEFAULT_CUT, ...(!ready && Math.max(...bg) > 12 ? { bg } : {}) };
    const flat = pixels(i, w, h, '#000');
    const jpg = flat.c.toDataURL('image/jpeg', 0.93);
    const src = pixels(await loadImage(jpg), w, h).data; // gli stessi pixel che si rileggeranno dal file
    const im: Img = { w, h, src, auto: new Uint8Array(w * h), ov: new Int8Array(w * h), cut, out: el('canvas'), holes: 0, undo: [], jpg };
    im.auto = cutout(src, w, h, cut);
    if (ready) overrides(im, raw, w, [0, 0]);
    build(im, false);
    const id = drafts.cur;
    imgs.set(id, im);
    if (cur().sprite) edit(d => { delete d.sprite; });
    keepImage(); await select(id);
    toast(ready ? 'Immagine già scontornata: ho tenuto la sua sagoma' : 'Sagoma calcolata: controllala su uno sfondo colorato');
  } catch (e) { toast(`Non riesco a leggere l'immagine: ${(e as Error).message}`); }
  finally { URL.revokeObjectURL(url); }
}

// ---------- vista ----------
const BGS = ['#ff00c8', '#3c8cff', '#2fae4a', '#ffffff', '#000000', 'checker'];
let bg = BGS[0];
let tool: 'look' | 'fill' | 'erase' = 'look';

function tinted(im: Img, tint?: number): HTMLCanvasElement {
  if (tint === undefined || tint === 0xffffff) return im.out;
  const c = el('canvas', { width: im.w, height: im.h }), g = c.getContext('2d')!;
  g.drawImage(im.out, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `#${tint.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, im.w, im.h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im.out, 0, 0);
  return c;
}

function draw() {
  const box = $('stagebox'), c = $<HTMLCanvasElement>('sprite'), im = imgs.get(imageId());
  const mask = $<HTMLInputElement>('showmask').checked;
  box.classList.toggle('checker', !mask && bg === 'checker');
  box.style.background = mask ? '#000' : bg === 'checker' ? '' : bg;
  $('noimg').hidden = !!im; c.hidden = !im;
  const s = $('solid');
  s.textContent = '';
  if (!im) return;
  c.width = im.w; c.height = im.h;
  const fit = Math.min((box.clientWidth - 32) / im.w, (box.clientHeight - 32) / im.h) * +$<HTMLInputElement>('zoom').value;
  c.style.width = `${Math.max(40, im.w * fit)}px`; c.style.height = `${Math.max(40, im.h * fit)}px`;
  c.style.cursor = tool === 'look' ? 'default' : 'crosshair';
  const g = c.getContext('2d')!;
  if ($<HTMLInputElement>('showorig').checked && !mask) {
    const o = el('canvas', { width: im.w, height: im.h });
    o.getContext('2d')!.putImageData(new ImageData(im.src as Uint8ClampedArray<ArrayBuffer>, im.w, im.h), 0, 0);
    g.globalAlpha = 0.45; g.drawImage(o, 0, 0); g.globalAlpha = 1;
  }
  g.drawImage(tinted(im, cur().tint), 0, 0);
  if (mask) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, im.w, im.h); g.globalCompositeOperation = 'source-over'; }
  const pct = im.holes * 100;
  s.className = pct < 0.5 ? 'ok' : 'no';
  s.textContent = pct < 0.5 ? 'Sagoma piena' : `Trasparente dentro la sagoma: ${pct.toFixed(1)}%`;
}

const SLIDERS: { k: 'gap' | 'threshold' | 'speck' | 'hole' | 'hue' | 'sat'; name: string; tip: string; min: number; max: number; step: number; def: number }[] = [
  { k: 'gap', name: 'Chiudi fessure', tip: 'Quanto possono essere larghe le interruzioni del contorno da chiudere. Se il corpo ha buchi, alza.', min: 0, max: 30, step: 1, def: 10 },
  { k: 'threshold', name: 'Soglia sfondo', tip: 'Quanto un pixel deve staccare dallo sfondo per far parte del mostro. Alza per togliere aloni e polvere.', min: 2, max: 160, step: 1, def: 18 },
  { k: 'speck', name: 'Togli macchie', tip: 'Elimina le macchie staccate più piccole di così (in pixel).', min: 0, max: 1500, step: 10, def: 40 },
  { k: 'hole', name: 'Lascia fori', tip: 'I fori chiusi più grandi di così (in pixel) restano aperti. 0: tutti pieni.', min: 0, max: 4000, step: 50, def: 0 },
  { k: 'hue', name: 'Tonalità', tip: 'Ruota i colori dell\'immagine.', min: -180, max: 180, step: 1, def: 0 },
  { k: 'sat', name: 'Saturazione', tip: 'Colori più spenti o più vivi.', min: 0, max: 200, step: 5, def: 100 },
];
function renderImagePanel() {
  const im = imgs.get(imageId()), d = cur();
  $('sliders').replaceChildren(...SLIDERS.map(s => {
    const out = el('output', { textContent: String(im?.cut[s.k] ?? s.def) });
    const r = el('input', { type: 'range', id: `cut-${s.k}`, min: String(s.min), max: String(s.max), step: String(s.step), disabled: !im });
    r.value = out.textContent!;
    r.oninput = () => {
      if (!im) return;
      im.cut[s.k] = +r.value; out.textContent = r.value;
      build(im, s.k !== 'hue' && s.k !== 'sat'); draw(); keepImage();
    };
    return el('label', { title: s.tip }, s.name, r, out);
  }));
  for (const b of ['undo', 'clearov', 'png']) $<HTMLButtonElement>(b).disabled = !im;
  const users = ids().filter(id => id !== d.id && imageId(defOf(id)) === imageId());
  $('imgnote').textContent = users.length
    ? `Immagine usata anche da: ${users.map(id => defOf(id).name).join(', ')}. Sagoma e colori cambiano per tutti; la tinta nella scheda vale solo per questo mostro.${d.sprite ? ' Caricando un\'immagine, questo mostro ne avrà una sua.' : ''}`
    : 'Se il corpo ha buchi alza «Chiudi fessure»; per le parti rimaste usa Riempi e Cancella sull\'immagine.';
}

function setupBrush() {
  const c = $<HTMLCanvasElement>('sprite');
  let last: { x: number; y: number } | null = null;
  const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * c.width, y: (e.clientY - r.top) / r.height * c.height }; };
  const dab = (im: Img, p: { x: number; y: number }) => {
    const r = +$<HTMLInputElement>('brush').value, v = tool === 'fill' ? 1 : -1;
    for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(im.h - 1, p.y + r); y++)
      for (let x = Math.max(0, Math.floor(p.x - r)); x <= Math.min(im.w - 1, p.x + r); x++)
        if ((x - p.x) ** 2 + (y - p.y) ** 2 <= r * r) im.ov[y * im.w + x] = v;
  };
  const stroke = (im: Img, to: { x: number; y: number }) => {
    const from = last ?? to, n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 2) || 1;
    for (let i = 1; i <= n; i++) dab(im, { x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n });
    last = to; build(im, false); draw();
  };
  c.onpointerdown = e => {
    const im = imgs.get(imageId());
    if (!im || tool === 'look' || e.button) return;
    c.setPointerCapture(e.pointerId);
    im.undo.push(im.ov.slice()); if (im.undo.length > 30) im.undo.shift();
    last = null; stroke(im, at(e)); last = at(e);
  };
  c.onpointermove = e => { const im = imgs.get(imageId()); if (last && im) stroke(im, at(e)); };
  c.onpointerup = c.onpointercancel = () => { if (last) { last = null; keepImage(); } };
}
function undoStroke() {
  const im = imgs.get(imageId()), ov = im?.undo.pop();
  if (!im || !ov) { toast('Nessun tratto da annullare'); return; }
  im.ov = ov; build(im, false); draw(); keepImage();
}

// ---------- scheda ----------
type Key = keyof MonsterDef;
function renderForm() {
  const d = cur();
  const row = (label: string, control: Node, tip = '') => el('label', { className: 'f', title: tip }, label, control);
  const text = (k: Key, label: string, tip = '') => {
    const i = el('input', { type: 'text', id: `f-${k}`, value: String(d[k] ?? '') });
    i.oninput = () => edit(x => { (x as unknown as Record<string, unknown>)[k] = i.value; });
    return row(label, i, tip);
  };
  const number = (value: number | undefined, id: string, set: (v: number | undefined) => void, label = '') => {
    const i = el('input', { type: 'number', id, value: value === undefined ? '' : String(value), ariaLabel: label });
    i.oninput = () => set(i.value === '' ? undefined : +i.value);
    return i;
  };
  const num = (k: Key, label: string, tip = '') => row(label, number(d[k] as number, `f-${k}`, v => edit(x => {
    if (v === undefined && k === 'pr') delete x.pr; else (x as unknown as Record<string, unknown>)[k] = v ?? null;
  }), label), tip);
  const dice = (value: number[], id: string, set: (v: number[]) => void, label: string) => {
    const v = [...value], avg = el('small');
    const show = () => { avg.textContent = `media ${(v[0] * (v[1] + 1) / 2 + v[2]).toFixed(1).replace('.', ',')}`; };
    const part = (i: number) => number(v[i], `${id}-${i}`, n => { v[i] = n ?? 0; show(); set([...v]); }, `${label}: ${['numero di dadi', 'facce', 'aggiunta fissa'][i]}`);
    show();
    return el('span', { className: 'dice' }, part(0), 'd', part(1), '+', part(2), avg);
  };
  const diceRow = (k: 'hp' | 'dmg' | 'gold', label: string) => el('div', { className: 'f' }, label, dice(d[k], `f-${k}`, v => edit(x => { x[k] = v as MonsterDef['hp']; }), label));
  const select = (id: string, value: string, options: [string, string][], set: (v: string) => void) => {
    const s = el('select', { id }, ...options.map(([v, t]) => new Option(t, v)));
    if (value && !options.some(([v]) => v === value)) s.add(new Option(`${value} (sconosciuto)`, value));
    s.value = value; s.onchange = () => set(s.value);
    return s;
  };
  const sec = (title: string, ...kids: Node[]) => el('section', {}, el('h2', { textContent: title }), ...kids);

  const count = el('span', { className: 'dice' }, 'da', number(d.count[0], 'f-count-0', v => edit(x => { x.count[0] = v ?? 0; }), 'minimo'), 'a', number(d.count[1], 'f-count-1', v => edit(x => { x.count[1] = v ?? 0; }), 'massimo'));
  const tint = el('input', { type: 'color', id: 'f-tint', value: `#${(d.tint ?? 0xffffff).toString(16).padStart(6, '0')}` });
  tint.oninput = () => edit(x => { const v = parseInt(tint.value.slice(1), 16); if (v === 0xffffff) delete x.tint; else x.tint = v; });
  const noTint = el('button', { type: 'button', textContent: 'Nessuna' });
  noTint.onclick = () => { edit(x => { delete x.tint; }); renderForm(); };

  const sp = d.special;
  const special: Node[] = [row('Mossa', select('f-special', sp?.kind ?? '', [['', 'Nessuna'], ['aoe', 'Colpisce tutti'], ['front', 'Colpisce la prima fila'], ['back', 'Colpisce la seconda fila'], ['heal', 'Si cura']], v => {
    edit(x => { if (!v) delete x.special; else x.special = { every: 3, dice: [1, 6, 0], text: 'scatena la sua mossa!', ...x.special, kind: v as NonNullable<MonsterDef['special']>['kind'] }; });
    renderForm();
  }))];
  if (sp) {
    const t = el('input', { type: 'text', id: 'f-special-text', value: sp.text });
    t.oninput = () => edit(x => { x.special!.text = t.value; });
    special.push(
      row('Ogni quanti turni', number(sp.every, 'f-special-every', v => edit(x => { x.special!.every = v ?? 0; }))),
      el('div', { className: 'f' }, sp.kind === 'heal' ? 'Cura' : 'Danno', dice(sp.dice, 'f-special-dice', v => edit(x => { x.special!.dice = v as MonsterDef['hp']; }), 'Mossa')),
      row('Testo', t, 'Viene dopo il nome: «Il mostro … »'));
  }
  const weak = el('input', { type: 'checkbox', id: 'f-weak', checked: !!d.weakMagic });
  weak.onchange = () => edit(x => { if (weak.checked) x.weakMagic = true; else delete x.weakMagic; });

  const owners = ids().filter(id => id !== d.id && !defOf(id).sprite);
  $('form').replaceChildren(
    sec('Nomi', text('name', 'Nome'), text('plural', 'Plurale'), text('unknownName', 'Non identificato', 'Come lo chiama il gioco finché il party non lo conosce'),
      row('Identificativo', el('span', { className: 'tip', textContent: d.id }))),
    sec('Aspetto',
      row('Immagine', select('f-sprite', d.sprite ?? '', [['', 'Propria'], ...owners.map((id): [string, string] => [id, `Quella di ${defOf(id).name}`])], v => {
        edit(x => { if (v) x.sprite = v; else delete x.sprite; }); void select_(d.id);
      })),
      el('div', { className: 'f' }, 'Tinta', el('span', { className: 'dice' }, tint, noTint))),
    sec('Numeri', num('level', 'Livello'), diceRow('hp', 'Punti vita'), num('atk', 'Attacco'), num('def', 'Difesa'), diceRow('dmg', 'Danno'),
      num('attacks', 'Attacchi per turno'), el('div', { className: 'f' }, 'Quanti per gruppo', count)),
    sec('Comportamento',
      row('Tipo', select('f-ability', d.ability ?? '', [['', 'Comune'], ['sleep', 'Addormenta'], ['boss', 'Boss (niente fuga)']], v => edit(x => { if (v) x.ability = v as MonsterDef['ability']; else delete x.ability; }))),
      row('Debole alla magia', weak, 'Scintilla fa danno ×1,5'), ...special),
    sec('Ricompense', num('xp', 'Esperienza'), num('pr', 'Punti Risonanza', `Vuoto: livello × 2`), diceRow('gold', 'Oro'),
      row('Lascia (boss)', select('f-drop', d.drop ?? '', [['', 'Niente'], ...Object.entries(ITEMS).map(([id, i]): [string, string] => [id, i.name])], v => edit(x => { if (v) x.drop = v; else delete x.drop; })))),
  );
}

// ---------- elenco, controllo, dove compare ----------
function renderList() {
  $('list').replaceChildren(...ids().map(id => {
    const d = defOf(id), im = imgs.get(imageId(d));
    const c = el('canvas', { width: 88, height: 88 });
    if (im) { const k = 88 / Math.max(im.w, im.h); c.getContext('2d')!.drawImage(tinted(im, d.tint), (88 - im.w * k) / 2, (88 - im.h * k) / 2, im.w * k, im.h * k); }
    const state = !MONSTERS[id] ? 'nuovo, da salvare' : modified(id) ? 'modificato' : `livello ${d.level}${d.ability === 'boss' ? ', boss' : ''}`;
    const b = el('button', { className: `${id === drafts.cur ? 'active' : ''} ${modified(id) ? 'mod' : ''}` }, c, el('span', {}, d.name || id, el('small', { textContent: state })));
    b.dataset.id = id; b.onclick = () => void select(id);
    return b;
  }));
}
function problems(): Problem[] {
  const out = checkMonster(cur(), all(), ITEMS), im = imgs.get(imageId());
  if (im === null) out.push({ level: 'err', text: 'Manca l\'immagine: caricane una o usa quella di un altro mostro.' });
  else if (im && !bounds(im)) out.push({ level: 'err', text: 'La sagoma è vuota: abbassa la soglia dello sfondo.' });
  else if (im && im.holes >= 0.005) out.push({ level: 'warn', text: `La sagoma ha buchi o zone trasparenti (${(im.holes * 100).toFixed(1)}%): su uno sfondo colorato si vedranno.` });
  return out;
}
function renderCheck() {
  const list = problems();
  $('problems').replaceChildren(...(list.length ? list.map(p => el('div', { className: p.level, textContent: p.text })) : [el('div', { className: 'ok', textContent: 'Nessun problema.' })]));
  const changed = modified(drafts.cur) || !!drafts.imgs[imageId()], bad = list.some(p => p.level === 'err');
  $<HTMLButtonElement>('save').disabled = !changed || bad;
  $<HTMLButtonElement>('pack').disabled = $<HTMLButtonElement>('copyts').disabled = bad;
  $<HTMLButtonElement>('sim').disabled = bad;
  $<HTMLButtonElement>('revert').disabled = !changed;
}
function renderWhere() {
  const id = drafts.cur, out: string[] = [];
  const at = (n: number, what: string) => out.push(`${LEVELS[n].name}: ${what}`);
  for (const n of Object.keys(LEVELS).map(Number)) {
    const L = LEVELS[n], times = (a: string[]) => a.filter(x => x === id).length;
    const r = times(L.random);
    if (r) at(n, `incontri casuali, ${Math.round(r / L.random.length * 100)}%`);
    for (const [k, v] of Object.entries(L.fights)) if (times(v)) at(n, `scontro fisso in (${k})`);
    for (const [k, v] of Object.entries(L.bosses)) if (v === id) at(n, `boss in (${k})`);
  }
  $('where').replaceChildren(...(out.length ? out : ['Ancora da nessuna parte. Dopo averlo salvato, mettilo in un piano con l\'editor delle mappe.']).map(t => el('div', { textContent: t })));
}
function refresh() { renderList(); renderCheck(); draw(); }

async function select(id: string) {
  flush();
  drafts.cur = id; store();
  renderForm(); renderWhere(); renderList();
  await getImg(imageId());
  if (drafts.cur !== id) return;
  $('simout').textContent = 'Il party di partenza attacca e basta, senza abilità né cure: serve a confrontare i mostri tra loro.';
  renderImagePanel(); refresh();
}
const select_ = select; // dentro renderForm il nome e' preso dal menu a tendina

// ---------- finestre ----------
let toastTimer = 0;
function toast(msg: string) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('show'), 3200);
}
/** Finestra di conferma nella pagina (confirm() non funziona negli artifact). `check` restituisce un errore o ''. */
function ask(title: string, body: string, ok: string, fields: boolean, check: () => string = () => ''): Promise<boolean> {
  const dlg = $<HTMLDialogElement>('ask');
  $('asktitle').textContent = title; $('asktext').textContent = body; $('askok').textContent = ok; $('askfields').hidden = !fields; $('askerr').textContent = '';
  dlg.returnValue = ''; dlg.showModal();
  return new Promise(res => {
    $('askok').onclick = e => { const err = check(); if (err) { e.preventDefault(); $('askerr').textContent = err; } };
    dlg.onclose = () => res(dlg.returnValue === 'ok');
  });
}
async function createMonster() {
  const name = $<HTMLInputElement>('newname'), idIn = $<HTMLInputElement>('newid');
  name.value = idIn.value = '';
  let typed = false;
  idIn.oninput = () => { typed = true; };
  name.oninput = () => { if (!typed) idIn.value = name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[_0-9]+|_+$/g, '').slice(0, 32); };
  const from = cur();
  const ok = await ask('Nuovo mostro', `Parte come copia di «${from.name}»: numeri e immagine si cambiano dopo.`, 'Crea', true, () =>
    !name.value.trim() ? 'Scrivi il nome.' : !ID_RE.test(idIn.value) ? 'Identificativo non valido.' : defOf(idIn.value) ? 'Questo identificativo esiste già.' : '');
  if (!ok) return;
  const d: MonsterDef = { ...clone(from), id: idIn.value, name: name.value.trim(), plural: name.value.trim(), sprite: imageId(from) };
  delete d.drop;
  drafts.defs[d.id] = d;
  await select(d.id);
}

// ---------- file ----------
interface Pack { formato: 'morvane-mostro'; versione: 1; def: MonsterDef; image?: ImgDraft & { id: string } }
async function makePack(): Promise<Pack> {
  flush();
  const id = imageId(), d = drafts.imgs[id];
  return { formato: 'morvane-mostro', versione: 1, def: clone(cur()), ...(d ? { image: { id, ...d } } : {}) };
}
async function offer(filename: string, data: Blob) {
  const w = window as unknown as { claude?: { use(n: string): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> } };
  if (w.claude) {
    const dl = await w.claude.use('downloads');
    if (!dl) { toast('Qui non si possono scaricare file'); return; }
    try { await dl.save({ filename, data }); } catch (e) { if ((e as { code?: string }).code !== 'declined') toast('Il file non è stato scaricato'); }
    return;
  }
  const a = el('a', { href: URL.createObjectURL(data), download: filename }); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importPack(file: File) {
  try {
    const p = JSON.parse(await file.text()) as Pack;
    if (p.formato !== 'morvane-mostro' || !p.def) throw new Error('non è un mostro esportato da qui');
    const def = Object.fromEntries(MONSTER_FIELDS.filter(k => p.def[k] !== undefined).map(k => [k, p.def[k]])) as unknown as MonsterDef;
    const bad = checkMonster(def, { ...all(), [def.id]: def }, ITEMS).find(x => x.level === 'err');
    if (bad) throw new Error(bad.text);
    const im = p.image;
    if (im && (!ID_RE.test(im.id) || !im.png.startsWith('data:image/png;base64,') || (im.jpg && !im.jpg.startsWith('data:image/jpeg;base64,')))) throw new Error('immagine non valida');
    if (drafts.defs[def.id] && !(await ask('Importa', `«${defOf(def.id).name}» ha modifiche non salvate: le sostituisco?`, 'Sostituisci', false))) return;
    drafts.defs[def.id] = def;
    if (im) { drafts.imgs[im.id] = { png: im.png, jpg: im.jpg, cut: { ...DEFAULT_CUT, ...im.cut } }; imgs.delete(im.id); }
    await select(def.id); toast(`Importato: ${def.name}`);
  } catch (e) { toast(`Non importato: ${(e as Error).message}`); }
}
async function post(url: string, body: unknown): Promise<string> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.ok ? '' : (await r.json().catch(() => null))?.error ?? 'risposta non valida';
  } catch { return 'il server di sviluppo non risponde'; }
}
async function saveToGame() {
  const p = await makePack(), id = p.def.id, before = MONSTERS[id];
  const kept = clone(drafts);
  // le bozze si tolgono prima: Vite ricarica la pagina appena il file cambia
  delete drafts.defs[id]; if (p.image) delete drafts.imgs[p.image.id];
  store();
  const err = await post('./__mostri', { def: p.def, before: before ?? null, image: p.image });
  if (err) { drafts = kept; store(); refresh(); toast(`Non salvato: ${err}`); return; }
  MONSTERS[id] = p.def;
  if (p.image) { const im = imgs.get(p.image.id); if (im?.jpg) { ORIGINALS[p.image.id] = im.jpg; im.jpg = undefined; } }
  refresh(); toast(`Salvato nel gioco: ${p.def.name}`);
}
async function revert() {
  const id = drafts.cur, img = imageId();
  if (!(await ask('Scarta le modifiche', MONSTERS[id] ? `«${cur().name}» torna com'è nel gioco.` : `«${cur().name}» non è ancora nel gioco: sparirà.`, 'Scarta', false))) return;
  clearTimeout(keepTimer); pending = null;
  delete drafts.defs[id]; delete drafts.imgs[img]; imgs.delete(img);
  await select(MONSTERS[id] ? id : Object.keys(MONSTERS)[0]);
}
async function remove() {
  const id = drafts.cur;
  if (!MONSTERS[id]) { await revert(); return; }
  if (!(await ask('Elimina', `«${cur().name}» e la sua immagine vengono tolti dai file del gioco. Se un piano o un altro mostro lo usa, non si può.`, 'Elimina', false))) return;
  const err = await post('./__mostri/delete', { id });
  if (err) { toast(`Non eliminato: ${err}`); return; }
  delete MONSTERS[id]; delete drafts.defs[id]; delete drafts.imgs[id]; imgs.delete(id);
  await select(Object.keys(MONSTERS)[0]); toast('Eliminato');
}

// ---------- prova nel dungeon ----------
let view: DungeonView | null = null;
const arena = { floor: 0 };
async function openArena() {
  const im = imgs.get(imageId());
  $('arena').hidden = false;
  if (im) { const c = cropped(im); if (c) setMonsterImage(imageId(), c.c); }
  const { DungeonView } = await import('../renderer');
  if (!view) view = new DungeonView($('arenaview'), LEVELS[arena.floor].map);
  else view.renderer.setAnimationLoop(() => (view as unknown as { frame(): void }).frame());
  showArena();
}
function showArena() {
  if (!view) return;
  const L = LEVELS[arena.floor], d = cur(), n = Math.max(1, Math.min(4, +$<HTMLInputElement>('arenagroups').value || 1));
  view.rough = L.rough ?? 0.8;
  view.setLook(L.look);
  view.setMap(L.map, L.alt);
  view.resize(); view.place(L.start.x, L.start.y, L.start.dir);
  view.showMonsters(Array.from({ length: n }, () => ({ id: d.id, alive: d.count[1], boss: d.ability === 'boss', sprite: d.sprite, tint: d.tint })));
}
function closeArena() { $('arena').hidden = true; view?.renderer.setAnimationLoop(null); }

async function runSim() {
  const b = $<HTMLButtonElement>('sim'), out = $('simout');
  const clampIn = (id: string, max: number) => { const i = $<HTMLInputElement>(id), v = Math.max(1, Math.min(max, Math.round(+i.value) || 1)); i.value = String(v); return v; };
  const level = clampIn('simlevel', 20), groups = clampIn('simgroups', 4);
  b.disabled = true; out.textContent = 'Sto simulando…';
  await new Promise(r => setTimeout(r, 20));
  const r = await simulate(clone(cur()), level, groups);
  const n = (v: number) => v.toFixed(1).replace('.', ',');
  out.replaceChildren(el('b', { textContent: `Vittorie ${Math.round(r.win * 100)}%` }), ` · durata ${n(r.rounds)} round · PV persi ${Math.round(r.hpLost * 100)}% · caduti ${n(r.dead)} su 6. Senza abilità né cure.`);
  b.disabled = false;
}

// ---------- avvio ----------
async function init() {
  $('bgs').replaceChildren(...BGS.map(c => {
    const b = el('button', { title: c === 'checker' ? 'Scacchiera' : c, ariaLabel: `Sfondo ${c}`, className: c === 'checker' ? 'checker' : '' });
    if (c !== 'checker') b.style.background = c;
    b.dataset.bg = c; b.onclick = () => setBg(c); return b;
  }));
  const setBg = (c: string) => { bg = c; document.querySelectorAll<HTMLElement>('#bgs button').forEach(b => b.classList.toggle('active', b.dataset.bg === c)); draw(); };
  $<HTMLInputElement>('bgcustom').oninput = e => setBg((e.target as HTMLInputElement).value);
  for (const id of ['showmask', 'showorig', 'zoom']) $(id).oninput = draw;
  const setTool = (t: typeof tool) => { tool = t; document.querySelectorAll<HTMLElement>('#tools button').forEach(b => b.classList.toggle('active', b.dataset.tool === t)); draw(); };
  document.querySelectorAll<HTMLElement>('#tools button').forEach(b => { b.onclick = () => setTool(b.dataset.tool as typeof tool); });
  const picker = (button: string, input: string, fn: (f: File) => void) => {
    const i = $<HTMLInputElement>(input);
    $(button).onclick = () => i.click();
    i.onchange = () => { const f = i.files?.[0]; i.value = ''; if (f) fn(f); };
  };
  picker('load', 'loadfile', f => void importImage(f));
  picker('import', 'importfile', f => void importPack(f));
  const box = $('stagebox');
  box.ondragover = e => { e.preventDefault(); box.classList.add('drop'); };
  box.ondragleave = () => box.classList.remove('drop');
  box.ondrop = e => { e.preventDefault(); box.classList.remove('drop'); const f = e.dataTransfer?.files[0]; if (f?.type.startsWith('image/')) void importImage(f); };
  setupBrush();
  $('undo').onclick = undoStroke;
  $('clearov').onclick = () => { const im = imgs.get(imageId()); if (!im) return; im.undo.push(im.ov.slice()); im.ov.fill(0); build(im, true); draw(); keepImage(); };
  $('new').onclick = () => void createMonster();
  $('save').onclick = () => void saveToGame();
  $('revert').onclick = () => void revert();
  $('delete').onclick = () => void remove();
  $('pack').onclick = async () => offer(`${drafts.cur}.json`, new Blob([JSON.stringify(await makePack())], { type: 'application/json' }));
  $('png').onclick = () => { const im = imgs.get(imageId()), c = im && cropped(im); c?.c.toBlob(b => { if (b) void offer(`${imageId()}.png`, b); }, 'image/png'); };
  $('copyts').onclick = async () => {
    try { await navigator.clipboard.writeText(`  ${cur().id}: ${monsterLiteral(cur())},\n`); toast('Copiato: va dentro MONSTERS in src/data.ts'); } catch { toast('Il browser non permette di copiare'); }
  };
  $('sim').onclick = () => void runSim();
  $('fight').onclick = () => void openArena();
  $('arenaclose').onclick = closeArena;
  $('arenahit').onclick = () => { view?.flashMonster(0); view?.hit(); };
  $('arenagroups').oninput = showArena;
  const fl = $<HTMLSelectElement>('arenafloor');
  for (const n of Object.keys(LEVELS).map(Number).sort((a, b) => a - b)) fl.add(new Option(LEVELS[n].name, String(n)));
  fl.value = '0'; fl.onchange = () => { arena.floor = +fl.value; showArena(); };
  window.onresize = () => { draw(); if (!$('arena').hidden) view?.resize(); };
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('arena').hidden) closeArena();
    const typing = e.target instanceof HTMLInputElement && ['text', 'number'].includes(e.target.type);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undoStroke(); }
  });
  window.addEventListener('pagehide', flush);
  setTool('look'); setBg(bg);

  try { const r = await fetch('./__mostri'); srcAvailable = r.ok && (r.headers.get('content-type') ?? '').includes('json'); } catch { /* versione autonoma */ }
  $('save').hidden = $('delete').hidden = $('maplink').hidden = !srcAvailable;
  $('srcstatus').textContent = srcAvailable ? 'collegato ai file del gioco' : 'versione autonoma';
  $('savehelp').textContent = srcAvailable ? 'Scrive la scheda in src/data.ts e l\'immagine in public/assets/mon.'
    : 'Le bozze restano in questo browser. Per metterle nel gioco scarica il mostro e mandamelo in chat, oppure importalo nell\'editor avviato con npm run mostri.';
  await select(drafts.cur);
  await Promise.all([...new Set(ids().map(id => imageId(defOf(id))))].map(getImg));
  refresh();
}
void init();
