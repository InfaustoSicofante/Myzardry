// Abissi di Morvane – prototipo v0.1
import { ABILITIES, ADVENTURER, Character, GESSO, HEARTS, ITEMS, LUME, MAP_RADIUS, MEDALS, MONSTERS, itemDef, makeParty, xpForLevel } from './data';
import { LEVELS, TUTORIAL, levelMap } from './levels';
import { openEquip, openShop } from './equip';
import { DIRS, DungeonView } from './renderer';
import { allowsDiagonal, altAt, canMove, diagSegments, isBlocker, isDiag, stairUp, wallSegments } from './grid';
import { Action, Combat } from './combat';
import { alive, arts, canAct, canStrike, chance, classDrop, enforceGear, hasVestigia, frontRow, gainPR, has, levelUp, maxCharges, maxHp, rand, roll } from './rules';
import { ambience, heartbeat, initAudio, sfx, toggleMute } from './audio';

const SAVE_KEY = 'morvane-save-v1';
let migrated = false;
// livello corrente (0 = Atrio delle Vestigia, 1 = Sacrario delle Vestigia, 2 = Piano 1)
let MAP = LEVELS[0].map;
let H = MAP.length, W = MAP[0].length;
const lvl = () => LEVELS[s.floor];
const $ = (id: string) => document.getElementById(id)!;
const DIR_NAMES = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];

interface FloorState { opened: string[]; chests: string[]; traps: string[]; explored: string[]; done: string[]; rot?: Record<string, number>; marked?: string[] }
const emptyFloor = (): FloorState => ({ opened: [], chests: [], traps: [], explored: [], done: [] });
interface Save {
  party: Character[]; gold: number; where: 'town' | 'dungeon'; inv: string[];
  x: number; y: number; dir: number;
  opened: string[]; chests: string[]; traps: string[]; explored: string[];
  bossDead: boolean; known: string[]; fast: boolean;
  floor: number; floors: Record<string, FloorState>; bosses: string[]; layout?: number;
  lume?: number;      // cariche rimaste nel Lume votivo
  springs?: string[]; // bracieri votivi gia' usati ("piano:x,y"), si riaccendono alla locanda
  gesso?: number;     // Gessi del cartografo nello zaino
  flags?: string[];   // 'tutorial' = la guida ha dato Medaglie e Lume; 'chiave' = Chiave del Sacrario avuta in locanda
  v: number; // 2 = direzioni a 8 passi, 3 = classe unica Avventuriero
}

// ---- Stato ---------------------------------------------------------------
const LUME_MAX = ITEMS[LUME].device!.charges;
/** Il personaggio porta il Lume votivo? */
const wearsLume = (c: Character) => c.equip.v1 === LUME || c.equip.v2 === LUME;
const lumeSpells = (c: Character) => (wearsLume(c) && alive(c) ? ITEMS[LUME].device!.spells : []);
let s: Save = newGame();
let mode: 'town' | 'explore' | 'combat' | 'automap' | 'gameover' | 'equip' | 'npc' = 'town';
let busy = false;
let stepsSinceFight = 0;
const sets = { opened: new Set<string>(), chests: new Set<string>(), traps: new Set<string>(), explored: new Set<string>(), marked: new Set<string>(), done: new Set<string>(), known: new Set<string>() };

function newGame(): Save {
  const party = makeParty();
  for (const c of party) { c.charges = maxCharges(c); c.hp = maxHp(c); }
  return {
    party, inv: ['rel_legno'], gold: 120, where: 'town', x: LEVELS[0].start.x, y: LEVELS[0].start.y, dir: LEVELS[0].start.dir,
    opened: [], chests: [], traps: [], explored: [], bossDead: false, known: [], fast: false, v: 3,
    floor: 0, floors: {}, bosses: [], layout: 2, lume: LUME_MAX, springs: [], flags: [], gesso: GESSO.start,
  };
}
/** Carica nei set lo stato del piano corrente. */
function syncSets() {
  const f = s.floors[s.floor] ?? emptyFloor();
  sets.opened = new Set(f.opened); sets.chests = new Set(f.chests); sets.traps = new Set(f.traps);
  // i piani di prima del Gesso tengono la mappa gia' esplorata
  sets.explored = new Set(f.explored); sets.marked = new Set(f.marked ?? f.explored); sets.done = new Set(f.done); sets.known = new Set(s.known);
  rot = { ...(f.rot ?? {}) };
}
let rot: Record<string, number> = {}; // quarti di giro delle sezioni rotanti del piano corrente
let loadedFloor: number | null = null; // piano i cui dati sono nei set
function storeSets() {
  if (loadedFloor === null) return;
  s.floors[loadedFloor] = { opened: [...sets.opened], chests: [...sets.chests], traps: [...sets.traps], explored: [...sets.explored], marked: [...sets.marked], done: [...sets.done], rot: { ...rot } };
  s.known = [...sets.known];
}
/** Cambia piano: salva lo stato del piano lasciato e ricostruisce la vista. */
function setLevel(n: number) {
  storeSets();
  s.floor = n;
  syncSets(); loadedFloor = n;
  MAP = levelMap(LEVELS[n], rot); H = MAP.length; W = MAP[0].length;
  view.bossLook = k => {
    const d = MONSTERS[LEVELS[n].bosses[k] ?? 'custode'];
    return { sprite: d.sprite ?? d.id, tint: d.tint ?? 0xbbbbbb };
  };
  view.rough = LEVELS[s.floor].rough ?? 0.8; view.setLook(LEVELS[s.floor].look); view.setMap(MAP, LEVELS[s.floor].alt);
}
const bossAt = (k: string) => { const id = lvl().bosses[k]; return id && !s.bosses.includes(id) ? id : null; };
function save(silent = false) {
  storeSets();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { if (!silent) log('Salvataggio non disponibile in questo browser.', 'bad'); return; }
  if (!silent) log('Partita salvata.', 'gold');
}
function load(): boolean {
  let raw: string | null = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch { return false; }
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    // i salvataggi prima della v3 avevano le classi: non sono compatibili, si ricomincia
    if (!data.v || data.v < 3) { migrated = true; return false; }
    s = { ...newGame(), ...data };
    // salvataggi senza piani: tutto cio' che c'era era il Piano 1
    if (!data.floors) {
      s.floors = { 1: { opened: data.opened ?? [], chests: data.chests ?? [], traps: data.traps ?? [], explored: data.explored ?? [], done: [] } };
      s.floor = data.where === 'dungeon' ? 1 : 0;
      s.bosses = data.bossDead ? ['custode'] : [];
      if (!s.inv.some(i => i.startsWith('rel_'))) s.inv.push('rel_legno');
    }
    // dal Sacrario delle Vestigia: il Piano 1 passa dalla chiave 1 alla 2
    if ((data.layout ?? 1) < 2) {
      if (s.floors[1]) { s.floors[2] = s.floors[1]; delete s.floors[1]; }
      if (s.floor === 1) s.floor = 2;
      s.layout = 2;
    }
    // dalla versione con le Vestigia: accessorio e Cuore diventano Vestigia I e II, classi rinominate
    const ren = (x: string) => ({ alfiere: 'saggio', ninja: 'ombra', signore: 'paladino', cuore_alfiere: 'cuore_saggio', cuore_ninja: 'cuore_ombra', cuore_signore: 'cuore_paladino', ciondolo_guerriero: 'medaglia_guerriero', ciondolo_mago: 'medaglia_mago', ciondolo_sacerdote: 'medaglia_sacerdote', ciondolo_ladro: 'medaglia_ladro' } as Record<string, string>)[x] ?? x;
    for (const c of s.party) {
      const e = c.equip as unknown as Record<string, string | null>;
      if ('acc' in e || 'cuore' in e) { e.v1 = e.acc ?? null; e.v2 = e.cuore ?? null; delete e.acc; delete e.cuore; }
      for (const k of Object.keys(e)) if (e[k]) e[k] = ren(e[k]!);
      c.mastered = c.mastered.map(ren); c.traits = c.traits.map(ren);
      c.pr = Object.fromEntries(Object.entries(c.pr).map(([k, v]) => [ren(k), v]));
    }
    s.inv = (s.inv ?? []).map(ren);
    // dal tutorial: i salvataggi di prima lo considerano gia' fatto e hanno gia' la Chiave del Sacrario
    if (!data.flags) s.flags = ['tutorial', 'chiave'];
    // dal Lume votivo: i salvataggi senza Lume lo ricevono nello zaino, carico
    if (s.flags!.includes('tutorial') && !s.inv.includes(LUME) && !s.party.some(wearsLume)) { s.inv.push(LUME); s.lume = LUME_MAX; }
    s.lume ??= LUME_MAX; s.springs ??= []; s.gesso ??= GESSO.start;
    for (const c of s.party) for (const sl of ['v1', 'v2'] as const) {
      const id = c.equip[sl];
      if (id && id.startsWith('cuore_')) { s.inv.push(id); c.equip[sl] = null; } // le Vestigia ora vanno nei reliquiari
    }
    return true;
  } catch { return false; }
}

// ---- Vista ---------------------------------------------------------------
const view = new DungeonView($('view'), MAP);

function log(text: string, cls = '') {
  const el = $('log');
  const p = document.createElement('div');
  p.textContent = text; if (cls) p.className = cls;
  el.appendChild(p);
  while (el.children.length > 120) el.removeChild(el.firstChild!);
  el.scrollTop = el.scrollHeight;
}
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, s.fast ? ms * 0.35 : ms));

function renderParty(active = -1) {
  updateHeartbeat();
  const front = frontRow(s.party);
  for (const c of s.party) { c.hp = Math.min(c.hp, maxHp(c)); c.charges = Math.min(c.charges, maxCharges(c)); }
  const el = $('party');
  el.innerHTML = `<div class="rowlabel"><span>Prima fila · seconda fila</span><span>Oro: ${s.gold}</span></div>`;
  s.party.forEach((c, i) => {
    const st = c.status === 'dead' ? '<span style="color:var(--bad)">MORTO</span>' : c.status === 'sleep' ? '<span style="color:var(--magic)">DORME</span>' : '';
    const d = document.createElement('div');
    d.className = `char${front.includes(i) ? ' front' : ''}${c.status === 'dead' ? ' dead' : ''}${i === active ? ' active' : ''}`;
    d.innerHTML = `<div class="st">${st}</div><div class="name">${c.name}</div>
      <div class="cls">${c.race} ${ADVENTURER.name} · Liv ${c.level}</div>
      <div class="bar"><div style="width:${(100 * c.hp) / maxHp(c)}%"></div></div>
      <div class="bar mp"><div style="width:${(100 * c.charges) / maxCharges(c)}%"></div></div>
      <div class="nums"><span>PV ${c.hp}/${maxHp(c)}</span><span>Cariche ${c.charges}/${maxCharges(c)}</span></div>`;
    el.appendChild(d);
  });
}

/** Battito cardiaco se il party sta per cadere: meno di un quarto dei PV totali. */
function updateHeartbeat() {
  const hp = s.party.reduce((a, c) => a + c.hp, 0), max = s.party.reduce((a, c) => a + maxHp(c), 0);
  heartbeat(mode !== 'town' && mode !== 'gameover' && s.party.some(alive) && hp < max * 0.25);
}
/** Ambienza in base al luogo: città, guardiano o dungeon. */
function updateAmbience() {
  if (mode === 'town') ambience('town');
  else if (mode === 'gameover') ambience(null);
  else if (combat?.groups.some(g => g.def.ability === 'boss')) ambience('boss');
  else ambience('dungeon');
}
// sussurri occasionali nel buio
setInterval(() => { if (mode === 'explore' && chance(30)) sfx('whisper', 0.6 + Math.random() * 0.4); }, 25000);

function renderHud() {
  $('compass').innerHTML = `${lvl().name} · <b>${DIR_NAMES[s.dir]}</b> · ${s.x},${s.y}`;
  const here = MAP[s.y][s.x];
  $('hint').textContent = mode !== 'explore' ? ''
    : here === '<' ? (lvl().up === 'town' ? 'Scale verso Morvane – premi Invio per risalire' : `Scale verso ${LEVELS[lvl().up as number].name} – premi Invio`)
    : here === 'L' ? 'Una leva arrugginita – premi Invio per azionarla'
    : here === 'R' ? `Un braciere votivo: ricarica il ${ITEMS[LUME].name}`
    : here === '>' ? `Scale verso ${LEVELS[lvl().down!].name} – premi Invio per scendere`
    : !isDiag(here) && allowsDiagonal(MAP, s.x, s.y, lvl().alt) && s.dir % 2 === 0 ? 'Passaggio diagonale: ruota di 45° con Q/E'
    : '';
  drawMap($('minimap') as HTMLCanvasElement, 16, true);
  view.setState(sets.opened, sets.chests, sets.traps, k => !!bossAt(k));
}

/** L'automappa mostra le celle esplorate vicine al party; le altre solo se segnate col Gesso. */
const nearParty = (x: number, y: number) => Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) <= MAP_RADIUS;
const shown = (x: number, y: number) => { const k = `${x},${y}`; return sets.marked.has(k) || (sets.explored.has(k) && nearParty(x, y)); };
/** Usa un Gesso del cartografo: cio' che l'automappa mostra ora resta per sempre sulla mappa generale. */
function useGesso() {
  if (!(s.gesso ?? 0)) { log(`Non avete più ${GESSO.name}: lo vende Orzabal in bottega.`, 'dim'); return; }
  let n = 0;
  sets.explored.forEach(k => { const [x, y] = k.split(',').map(Number); if (nearParty(x, y) && !sets.marked.has(k)) { sets.marked.add(k); n++; } });
  if (!n) { log('Questa zona è già segnata sulla mappa: tenete il gesso.', 'dim'); return; }
  s.gesso = (s.gesso ?? 1) - 1; sfx('map');
  log(`Segnate ${n} caselle sulla mappa generale con il ${GESSO.name} (ne restano ${s.gesso}).`, 'gold');
  renderHud();
}
function drawMap(cv: HTMLCanvasElement, cell: number, local: boolean) {
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, cv.width, cv.height);
  const span = Math.floor(cv.width / cell);
  const ox = local ? s.x - Math.floor(span / 2) : 0, oy = local ? s.y - Math.floor(span / 2) : 0;
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || MAP[y][x] === '#';
  for (let y = oy; y < oy + span; y++) for (let x = ox; x < ox + span; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const k = `${x},${y}`;
    if (!shown(x, y) || MAP[y][x] === '#') continue;
    const px = (x - ox) * cell, py = (y - oy) * cell;
    const ch = MAP[y][x];
    const alt = lvl().alt, hh = altAt(alt, x, y);
    g.fillStyle = hh ? `rgb(${58 + hh * 14},${50 + hh * 12},${38 + hh * 9})` : '#3a3226';
    if (isDiag(ch)) {
      const m = ch === '\\' ? 1 : -1, c = px + cell / 2, h2 = cell / 2;
      const pts = [[-1, -1], [0, -1], [1, 0], [1, 1], [0, 1], [-1, 0]];
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo : g.moveTo).call(g, c + u * m * h2, py + (v + 1) * h2));
      g.fill();
    } else g.fillRect(px, py, cell, cell);
    g.fillStyle = '#d8b45a';
    if (ch === '<') { g.font = `${cell * 0.8}px Georgia`; g.fillText('↑', px + cell * 0.25, py + cell * 0.8); }
    if (ch === '>') { g.font = `${cell * 0.8}px Georgia`; g.fillText('↓', px + cell * 0.25, py + cell * 0.8); }
    if (ch === 'L') { g.strokeStyle = '#d8b45a'; g.lineWidth = Math.max(1.5, cell / 8); g.beginPath(); g.moveTo(px + cell * 0.35, py + cell * 0.8); g.lineTo(px + cell * 0.65, py + cell * 0.25); g.stroke(); g.beginPath(); g.arc(px + cell * 0.65, py + cell * 0.25, cell * 0.12, 0, 7); g.fill(); }
    if (ch === 'S') {
      // gradini perpendicolari alla salita, fitti verso la cima
      const u = stairUp(MAP, alt, x, y), ax = u === 2 || u === 6;
      g.strokeStyle = '#d8b45a'; g.lineWidth = Math.max(1, cell / 14); g.beginPath();
      for (let i = 1; i <= 3; i++) {
        const f = i / 4;
        if (ax) { g.moveTo(px + f * cell, py + cell * 0.15); g.lineTo(px + f * cell, py + cell * 0.85); }
        else { g.moveTo(px + cell * 0.15, py + f * cell); g.lineTo(px + cell * 0.85, py + f * cell); }
      }
      g.stroke();
    }
    if (isBlocker(ch)) { g.fillStyle = '#9a9080'; g.beginPath(); g.arc(px + cell / 2, py + cell / 2, cell * (ch === 'O' ? 0.3 : 0.22), 0, 7); g.fill(); }
    if (alt) {
      // dislivelli: bordo spesso dove due celle vicine hanno altezze diverse e non si passa
      g.strokeStyle = '#e8d8b0'; g.lineWidth = Math.max(2, cell / 7); g.beginPath();
      for (const [d, ax, ay, bx, by] of [[0, 0, 0, 1, 0], [2, 1, 0, 1, 1], [4, 0, 1, 1, 1], [6, 0, 0, 0, 1]] as const) {
        const nx = x + DIRS[d].x, ny = y + DIRS[d].y, nc = MAP[ny]?.[nx] ?? '#';
        if (nc === '#' || isBlocker(nc) || altAt(alt, nx, ny) === hh && ch !== 'S' && nc !== 'S') continue;
        if (canMove(MAP, x, y, d, alt)) continue;
        if (altAt(alt, nx, ny) === hh) continue;
        g.moveTo(px + ax * cell, py + ay * cell); g.lineTo(px + bx * cell, py + by * cell);
      }
      g.stroke();
    }
    if (ch === 'P') { g.fillStyle = 'rgba(90,255,106,0.25)'; g.fillRect(px, py, cell, cell); }
    if (ch === 'N' && !s.flags?.includes('tutorial')) { g.fillStyle = '#ffcf6a'; g.beginPath(); g.arc(px + cell / 2, py + cell / 2, cell * 0.25, 0, 7); g.fill(); }
    if (ch === 'R') { g.fillStyle = s.springs?.includes(`${s.floor}:${k}`) ? '#5a5048' : '#ffb347'; g.beginPath(); g.arc(px + cell / 2, py + cell / 2, cell * 0.22, 0, 7); g.fill(); }
    if (ch === 'C' && !sets.chests.has(k)) { g.fillStyle = '#c99a3a'; g.fillRect(px + cell * 0.3, py + cell * 0.35, cell * 0.4, cell * 0.3); }
    if (ch === 'T' && sets.traps.has(k)) { g.fillStyle = '#c0392b'; g.fillRect(px + cell * 0.3, py + cell * 0.3, cell * 0.4, cell * 0.4); }
    if (ch === 'B' && bossAt(k)) { g.fillStyle = '#7dff6a'; g.beginPath(); g.arc(px + cell / 2, py + cell / 2, cell * 0.25, 0, 7); g.fill(); }
    g.strokeStyle = '#c8b48a'; g.lineWidth = Math.max(1.5, cell / 10);
    const segs = isDiag(ch) ? diagSegments(MAP, x, y) : wallSegments(MAP, x, y);
    g.beginPath();
    for (const [ax, ay, bx, by] of segs) {
      g.moveTo(px + (ax + 1) * cell / 2, py + (ay + 1) * cell / 2);
      g.lineTo(px + (bx + 1) * cell / 2, py + (by + 1) * cell / 2);
    }
    g.stroke();
    if (ch === 'D' || ch === 'K') {
      g.fillStyle = sets.opened.has(k) ? '#5a4128' : ch === 'K' ? '#c9a24a' : '#a0703a';
      const ns = solid(x - 1, y) && solid(x + 1, y);
      if (ns) g.fillRect(px + 1, py + cell * 0.42, cell - 2, cell * 0.16); else g.fillRect(px + cell * 0.42, py + 1, cell * 0.16, cell - 2);
    }
  }
  // freccia del party
  const px = (s.x - ox) * cell + cell / 2, py = (s.y - oy) * cell + cell / 2;
  g.save(); g.translate(px, py); g.rotate((s.dir * Math.PI) / 4);
  g.fillStyle = '#ff5a3a'; g.beginPath();
  g.moveTo(0, -cell * 0.38); g.lineTo(cell * 0.3, cell * 0.3); g.lineTo(-cell * 0.3, cell * 0.3); g.closePath(); g.fill();
  g.restore();
}

function explore() {
  // segna come esplorate la cella attuale e quelle visibili in linea retta
  sets.explored.add(`${s.x},${s.y}`);
  DIRS.forEach((d, i) => {
    let x = s.x, y = s.y;
    for (let n = 0; n < 3; n++) {
      if (!canMove(MAP, x, y, i, lvl().alt)) { if (isBlocker(MAP[y + d.y]?.[x + d.x] ?? '#')) sets.explored.add(`${x + d.x},${y + d.y}`); break; }
      x += d.x; y += d.y;
      sets.explored.add(`${x},${y}`);
      if (MAP[y][x] === 'D' && !sets.opened.has(`${x},${y}`)) break;
    }
  });
}

// ---- Movimento -----------------------------------------------------------
async function step(rel: number, turn = 0) {
  if (busy) return;
  if (turn) {
    busy = true;
    // si ruota di 45 gradi solo dove c'e' un corridoio diagonale, altrimenti di 90
    const stepSize = allowsDiagonal(MAP, s.x, s.y, lvl().alt) || s.dir % 2 ? 1 : 2;
    s.dir = (s.dir + turn * stepSize + 8) % 8;
    sfx('step', 0.4);
    await view.moveTo(s.x, s.y, s.dir, 0.14);
    busy = false; renderHud(); return;
  }
  const di = (s.dir + rel) % 8;
  const d = DIRS[di];
  const nx = s.x + d.x, ny = s.y + d.y;
  const ch = MAP[ny]?.[nx] ?? '#';
  if (!canMove(MAP, s.x, s.y, di, lvl().alt)) { view.bump(); sfx('bump', 0.7); return; }
  const k = `${nx},${ny}`;
  if (ch === 'K' && !sets.opened.has(k)) {
    if (!s.flags?.includes('chiave')) { view.bump(); sfx('bump', 0.7); log('Una porta di bronzo chiusa a chiave: dietro scendono le scale del Sacrario. Forse alla locanda sanno qualcosa.', 'dim'); return; }
    sets.opened.add(k); sfx('door'); log('La Chiave del Sacrario gira nella serratura: la porta di bronzo si apre.', 'magic'); view.setState(sets.opened, sets.chests, sets.traps, kk => !!bossAt(kk));
  }
  busy = true;
  if (ch === 'D' && !sets.opened.has(k)) { sets.opened.add(k); sfx('door'); log('La porta cigola e si apre.', 'dim'); view.setState(sets.opened, sets.chests, sets.traps, kk => !!bossAt(kk)); }
  s.x = nx; s.y = ny;
  sfx('step');
  await view.moveTo(s.x, s.y, s.dir);
  explore();
  renderHud();
  busy = false;
  await cellEvent(ch, k);
}

async function cellEvent(ch: string, k: string) {
  stepsSinceFight++;
  if (ch === 'T' && !sets.traps.has(k)) {
    sets.traps.add(k);
    const master = s.party.find(c => has(c, 'ladro') && canAct(c));
    const thief = master ?? s.party.find(c => has(c, 'trappole') && canAct(c));
    if (thief && (master || chance(45 + (thief.stats.des - 10) * 5))) { sfx('trap', 0.6); log(`${thief.name} nota una piastra a pressione e la evita.`, 'good'); }
    else {
      sfx('trap'); sfx('boulder', 1, 0.35); sfx('phit', 0.8, 0.5);
      log('Scatta una trappola: spuntoni dal pavimento!', 'bad'); view.hit();
      const victims = s.party.filter(alive).sort(() => Math.random() - 0.5).slice(0, 2);
      for (const v of victims) {
        const dmg = roll([1, 6, 0]); v.hp = Math.max(0, v.hp - dmg);
        if (v.hp === 0) { v.status = 'dead'; sfx('ko', 1, 0.7); log(`${v.name} cade a terra!`, 'bad'); } else log(`${v.name} subisce ${dmg} ${dmg === 1 ? "danno" : "danni"}.`, 'bad');
      }
      checkWipe();
    }
    renderParty(); renderHud(); return;
  }
  if (ch === 'C' && !sets.chests.has(k)) {
    sets.chests.add(k);
    sfx('chest');
    const loot = lvl().chests[k];
    if (loot) {
      s.inv.push(loot); sfx('gold', 0.8, 0.8);
      log(`Nello scrigno: ${itemDef(loot).name}. È nello zaino.`, 'gold');
    } else if (k === '14,1') {
      const gold = 60 + roll([2, 10, 0]); s.gold += gold; sfx('gold', 1, 0.8); sfx('gold', 0.8, 1.0);
      log(`Nello scrigno: ${gold} monete d'oro e un vecchio sigillo minerario.`, 'gold');
    } else {
      s.inv.push('lama');
      sfx('miss', 0.8, 0.8);
      log('Nello scrigno: la Lama del Pozzo (1d8+2, insegna Colpo rapido e Doppio fendente). È nello zaino: I per equipaggiarla.', 'gold');
    }
    renderParty(); renderHud(); return;
  }
  const boss = ch === 'B' ? bossAt(k) : null;
  if (boss) {
    sfx('roar');
    if (boss === 'custode') log("Il colosso di ottone si volta. L'astrolabio sul suo petto si accende di verde.", 'bad');
    else log(`${lvl().wings?.[k] ?? 'Prova'}: la ${MONSTERS[boss].name} si desta e vi sbarra la strada.`, 'bad');
    await wait(500);
    startCombat([boss]);
    return;
  }
  if (ch === 'F' && !sets.done.has(k)) {
    sets.done.add(k);
    log('La prova non si evita: qualcosa vi attende qui.', 'bad');
    await wait(300);
    startCombat(lvl().fights[k] ?? ['guscio']);
    return;
  }
  const tip = lvl().tips?.[k];
  if (tip && !sets.done.has(`tip:${k}`)) { sets.done.add(`tip:${k}`); log(tip, 'magic'); }
  if (ch === 'N' && lvl().npcs?.[k] && !s.flags?.includes('tutorial')) { startNpc(); return; }
  if (ch === 'R') {
    const key = `${s.floor}:${k}`;
    if (s.springs!.includes(key)) log('Il braciere votivo è spento. Si riaccende quando riposate alla locanda.', 'dim');
    else if ((s.lume ?? 0) >= LUME_MAX) log(`Un braciere votivo arde qui. Il ${ITEMS[LUME].name} è già carico: lo lasciate acceso.`, 'dim');
    else { s.springs!.push(key); s.lume = LUME_MAX; sfx('heal', 0.7); log(`Accostate il ${ITEMS[LUME].name} al braciere votivo: torna a ${LUME_MAX} cariche. Il braciere si spegne.`, 'magic'); }
  }
  if (ch === 'P') {
    const victims = s.party.filter(c => alive(c) && c.hp > 1);
    for (const v of victims) v.hp = Math.max(1, v.hp - (1 + rand(2)));
    if (victims.length) { sfx('phit', 0.5); log('Un miasma vi brucia la gola: tutti perdono qualche PV.', 'bad'); }
    renderParty();
  }
  const table = lvl().random;
  if ((ch === '.' || ch === 'P' || isDiag(ch)) && stepsSinceFight > 4 && chance(lvl().rate)) {
    const ids = [table[rand(table.length)]];
    if (chance(35)) ids.push(table[rand(table.length)]);
    startCombat([...new Set(ids)]);
  }
}

// ---- Combattimento -------------------------------------------------------
let combat: Combat | null = null;
let actions: (Action | null)[] = [];
let chooser = -1;
let sub: { kind: 'main' } | { kind: 'group' } | { kind: 'spells' } | { kind: 'target'; spell: string; device?: boolean } = { kind: 'main' };

const monsterView = () => combat!.groups.map(g => ({ id: g.def.id, alive: combat!.aliveIn(g), boss: g.def.ability === 'boss', sprite: g.def.sprite, tint: g.def.tint }));
function startCombat(ids: string[]) {
  stepsSinceFight = 0;
  mode = 'combat';
  combat = new Combat(s.party, ids, sets.known, {
    log, wait,
    update: () => { renderParty(); renderEnemies(); view.showMonsters(monsterView()); },
    flashMonster: i => view.flashMonster(combat!.liveGroups().findIndex(e => e.i === i)),
    partyHit: () => view.hit(),
    device: { name: ITEMS[LUME].name, max: LUME_MAX, left: () => s.lume ?? 0, use: () => { s.lume = Math.max(0, (s.lume ?? 0) - 1); } },
  });
  const names = combat.liveGroups().map(e => combat!.groupName(e.g)).join(' e ');
  sfx('encounter');
  if (ids.includes('mastino') || ids.some(i => MONSTERS[i].ability === 'boss')) sfx('roar', 0.8, 0.6);
  updateAmbience();
  log(`Incontro! Davanti a voi: ${names}.`, 'bad');
  $('combat').classList.remove('hidden');
  view.showMonsters(monsterView());
  beginRound();
}

function beginRound() {
  actions = s.party.map(() => null);
  chooser = nextChooser(-1);
  sub = { kind: 'main' };
  renderEnemies(); renderMenu(); renderParty(chooser);
}
function nextChooser(from: number) {
  for (let i = from + 1; i < s.party.length; i++) if (canAct(s.party[i])) return i;
  return -1;
}
function prevChooser(from: number) {
  for (let i = from - 1; i >= 0; i--) if (canAct(s.party[i])) return i;
  return -1;
}

function renderEnemies() {
  if (!combat) return;
  $('enemies').innerHTML = `<div style="color:var(--dim);font-size:12px">Round ${combat.round}</div>` +
    combat.liveGroups().map(({ g }, n) => {
      const asleep = g.mons.filter(m => m.hp > 0 && m.asleep).length;
      return `<div class="grp">${n + 1}. ${combat!.groupName(g)} ${asleep ? `<span class="sleep">(${asleep} dorm${asleep > 1 ? 'ono' : 'e'})</span>` : ''}</div>`;
    }).join('');
}

type Btn = { key: string; label: string; disabled?: boolean; fn: () => void };
let buttons: Btn[] = [];

function renderMenu() {
  if (!combat || chooser < 0) { $('menu').innerHTML = ''; return; }
  const c = s.party[chooser];
  const groups = combat.liveGroups();
  const front = frontRow(s.party).includes(chooser);
  buttons = [];
  let title = `Azione per ${c.name}`;
  if (sub.kind === 'main') {
    const pct = groups.length ? combat.hitPctVs(c, groups[0].i) : 0;
    const reach = canStrike(s.party, chooser);
    buttons.push({ key: '1', label: reach ? `Attacca (${pct}% di colpire)` : 'Attacca (serve la prima fila o un\'arma a distanza)', disabled: !reach, fn: () => groups.length > 1 ? (sub = { kind: 'group' }, renderMenu()) : choose({ kind: 'attack', group: groups[0].i }) });
    buttons.push({ key: '2', label: 'Para (dimezza i danni)', fn: () => choose({ kind: 'parry' }) });
    const spells = arts(c);
    const lume = lumeSpells(c).length > 0, lumeTxt = `${ITEMS[LUME].name} ${s.lume ?? 0}/${LUME_MAX}`;
    const abLabel = hasVestigia(c) ? `Abilità (${c.charges} cariche${lume ? `; ${lumeTxt}` : ''})` : lume ? `Abilità (${lumeTxt}; il resto serve una Vestigia)` : 'Abilità (serve una Vestigia)';
    buttons.push({ key: '3', label: abLabel, disabled: !(spells.length && c.charges > 0) && !(lume && (s.lume ?? 0) > 0), fn: () => { sub = { kind: 'spells' }; renderMenu(); } });
    if (chooser === nextChooser(-1)) {
      buttons.push({ key: '4', label: 'Fuggi', fn: () => flee() });
      if (combat.lastActions) buttons.push({ key: 'R', label: 'Ripeti round precedente', fn: () => repeat() });
    }
  } else if (sub.kind === 'group') {
    title = `${c.name} attacca…`;
    groups.forEach((e, n) => buttons.push({ key: String(n + 1), label: `${combat!.groupName(e.g)} (${combat!.hitPctVs(c, e.i)}%)`, fn: () => choose({ kind: 'attack', group: e.i }) }));
  } else if (sub.kind === 'spells') {
    title = `${c.name} – abilità`;
    arts(c).forEach((id, n) => {
      const sp = ABILITIES[id];
      const melee = id === 'doppio' || id === 'mirato' || id === 'spacca';
      const off = melee && !canStrike(s.party, chooser);
      buttons.push({ key: String(n + 1), label: `${sp.name} – ${off ? 'serve la prima fila o un\'arma a distanza' : sp.desc}`, disabled: off || c.charges < (sp.cost ?? 1), fn: () => pickSpell(id) });
    });
    const base = buttons.length;
    lumeSpells(c).forEach((id, n) => {
      const sp = ABILITIES[id];
      buttons.push({ key: String(base + n + 1), label: `${sp.name} con il ${ITEMS[LUME].name} (${s.lume ?? 0}/${LUME_MAX}) – ${sp.desc}`, disabled: (s.lume ?? 0) < 1, fn: () => pickSpell(id, true) });
    });
  } else if (sub.kind === 'target') {
    const sp = ABILITIES[sub.spell];
    const spell = sub.spell, device = sub.device;
    title = `${sp.name}: bersaglio`;
    if (sp.target === 'ally') s.party.forEach((a, n) => buttons.push({ key: String(n + 1), label: `${a.name} (${a.hp}/${maxHp(a)})`, disabled: !alive(a), fn: () => choose({ kind: 'spell', spell, target: n, device }) }));
    else groups.forEach((e, n) => buttons.push({ key: String(n + 1), label: combat!.groupName(e.g), fn: () => choose({ kind: 'spell', spell, target: e.i, device }) }));
  }
  const m = $('menu');
  m.innerHTML = `<h3>${title}</h3>`;
  for (const b of buttons) {
    const el = document.createElement('button');
    el.innerHTML = `<kbd>${b.key}</kbd>${b.label}`;
    el.disabled = !!b.disabled;
    el.onclick = () => !busy && b.fn();
    m.appendChild(el);
  }
  m.insertAdjacentHTML('beforeend', `<div class="small">Esc: indietro · V: velocità ${s.fast ? 'veloce' : 'normale'}</div>`);
}

function pickSpell(id: string, device = false) {
  const sp = ABILITIES[id];
  const groups = combat!.liveGroups();
  if (sp.target === 'party') return choose({ kind: 'spell', spell: id, target: 0, device });
  if ((sp.target === 'enemy' || sp.target === 'group') && groups.length === 1) return choose({ kind: 'spell', spell: id, target: groups[0].i, device });
  sub = { kind: 'target', spell: id, device }; renderMenu();
}

function choose(a: Action) {
  actions[chooser] = a;
  chooser = nextChooser(chooser);
  sub = { kind: 'main' };
  if (chooser < 0) runRound(); else { renderMenu(); renderParty(chooser); }
}

function back() {
  if (sub.kind !== 'main') { sub = sub.kind === 'target' ? { kind: 'spells' } : { kind: 'main' }; renderMenu(); return; }
  const p = prevChooser(chooser);
  if (p >= 0) { chooser = p; actions[p] = null; renderMenu(); renderParty(chooser); }
}

function repeat() {
  const last = combat!.lastActions!;
  s.party.forEach((c, i) => {
    let a = last[i];
    if (!canAct(c)) { actions[i] = null; return; }
    if (!a || (a.kind === 'spell' && (a.device ? (s.lume ?? 0) <= 0 || !lumeSpells(c).includes(a.spell) : c.charges <= 0 || !arts(c).includes(a.spell))) || (a.kind === 'attack' && !canStrike(s.party, i))) a = { kind: 'parry' };
    actions[i] = a;
  });
  chooser = -1;
  runRound();
}

async function runRound() {
  busy = true; $('menu').innerHTML = ''; renderParty();
  const res = await combat!.resolve(actions);
  busy = false;
  afterRound(res);
}
async function flee() {
  busy = true; $('menu').innerHTML = '';
  const res = await combat!.tryFlee();
  busy = false;
  if (res === 'fled') endCombat(false); else afterRound(res);
}

function afterRound(res: 'win' | 'lose' | 'continue') {
  if (res === 'continue') { beginRound(); return; }
  if (res === 'lose') { endCombat(false); gameOver(); return; }
  const r = combat!.rewards();
  const { xp, pr } = r;
  const living = s.party.filter(alive);
  const gold = living.some(c => has(c, 'ladro')) ? Math.floor(r.gold * 1.25) : r.gold;
  const each = Math.floor(xp / living.length);
  living.forEach(c => (c.xp += each));
  s.gold += gold;
  for (const g of combat!.groups) {
    if (!sets.known.has(g.def.id)) { sets.known.add(g.def.id); log(`Ora sapete cosa erano: ${g.def.plural}.`, 'magic'); }
  }
  sfx('victory', 0.8, 0.4); if (gold > 0) sfx('gold', 0.7, 0.2);
  log(`Vittoria! ${each} punti esperienza a testa, ${pr} Punti Risonanza e ${gold} monete d'oro.`, 'gold');
  const learned = living.flatMap(c => gainPR(c, pr));
  if (learned.length) { sfx('levelup', 0.8, 1.2); learned.forEach(l => log(l, 'magic')); }
  if (living.some(c => c.xp >= xpForLevel(c.level + 1))) log('Qualcuno è pronto a salire di livello: riposate alla locanda.', 'gold');
  // bottino di classe (non dagli scontri con i boss)
  if (!combat!.groups.some(g => g.def.ability === 'boss')) {
    const owned = new Set([...s.inv, ...s.party.flatMap(c => Object.values(c.equip).filter((x): x is string => !!x))]);
    const drop = classDrop(Math.max(...combat!.groups.map(g => g.def.level)), s.floor, owned);
    if (drop) { s.inv.push(drop); sfx('chest', 0.7, 0.3); log(`Tra i resti trovate: ${itemDef(drop).name} (oggetto di classe). È nello zaino.`, 'gold'); }
  }
  for (const g of combat!.groups) {
    if (g.def.ability !== 'boss') continue;
    if (!s.bosses.includes(g.def.id)) s.bosses.push(g.def.id);
    if (g.def.id === 'custode') {
      s.bossDead = true;
      log("Il Custode crolla. Sotto di lui, una scala scende verso il secondo piano... (prossima versione)", 'gold');
    } else log(`La ${g.def.name} si spegne e si raccoglie in un frammento che pulsa.`, 'magic');
    if (g.def.drop) {
      s.inv.push(g.def.drop);
      const d = itemDef(g.def.drop);
      log(`Ottenuto: ${d.name}${d.slot === 'vestigia' ? ' (Vestigia: va incastonata in un reliquiario)' : ''}. È nello zaino.`, 'magic');
    }
  }
  const vest = (n: number) => Object.values(LEVELS[n].bosses);
  if (combat!.groups.some(g => g.def.id.startsWith('v') && g.def.ability === 'boss')) {
    if ([0, 1].every(n => vest(n).every(b => s.bosses.includes(b))))
      log('Tutte e otto le Vestigia sono state vinte: il tempio tace.', 'gold');
    else if (vest(s.floor).every(b => s.bosses.includes(b)))
      log(`${lvl().name}: tutte e quattro le prove sono superate.`, 'gold');
  }
  endCombat(true);
}

function endCombat(_won: boolean) {
  combat = null; mode = 'explore';
  updateAmbience();
  for (const c of s.party) if (c.status === 'sleep') c.status = 'ok';
  $('combat').classList.add('hidden');
  view.showMonsters([]);
  renderParty(); renderHud();
}

function checkWipe() {
  if (!s.party.some(alive)) gameOver();
}

// ---- Guida del tutorial ----------------------------------------------------------
// Appare come un mostro in combattimento. Dona una Medaglia a ogni personaggio (la sceglie il giocatore) e il Lume votivo.
const NPC_NAME = 'Sorella Vessa'; // NOME PROVVISORIO
let npcStep = 0;
let npcPicks: string[] = [];
function startNpc() {
  mode = 'npc'; npcStep = 0; npcPicks = [];
  $('combat').classList.remove('hidden');
  $('enemies').innerHTML = `<div class="grp">${NPC_NAME}, guardiana del tempio</div>`;
  view.showMonsters([{ id: 'guida', alive: 1, boss: true }]);
  sfx('heal', 0.6);
  log(`${NPC_NAME}: «Benvenuti, novizi. Nessuno di voi porta ancora una Vestigia: senza, le abilità degli oggetti restano mute. Prendete queste Medaglie, una a testa, e scegliete bene.»`, 'gold');
  renderNpc();
}
function npcButtons(title: string) {
  const m = $('menu');
  m.innerHTML = `<h3>${title}</h3>`;
  for (const b of buttons) {
    const el = document.createElement('button');
    el.innerHTML = `<kbd>${b.key}</kbd>${b.label}`;
    el.disabled = !!b.disabled;
    el.onclick = () => b.fn();
    m.appendChild(el);
  }
  m.insertAdjacentHTML('beforeend', `<div class="small">${npcStep > 0 ? 'Esc: indietro' : ''}</div>`);
}
function renderNpc() {
  buttons = [];
  if (npcStep < s.party.length) {
    const c = s.party[npcStep];
    Object.entries(MEDALS).forEach(([cls, md], n) => buttons.push({
      key: String(n + 1), label: `${md.name} – ${md.grants.map(g => itemDef(g).name).join(' e ')}; vieta: ${md.limitDesc.toLowerCase()}`,
      fn: () => { npcPicks[npcStep] = cls; npcStep++; renderNpc(); },
    }));
    npcButtons(`Medaglia per ${c.name} (${npcStep + 1}/${s.party.length})`);
  } else {
    s.party.forEach((c, n) => buttons.push({ key: String(n + 1), label: c.name, fn: () => finishNpc(n) }));
    npcButtons(`«E questo è il ${ITEMS[LUME].name}.» A chi lo date?`);
  }
}
function npcBack() { if (npcStep > 0) { npcStep--; renderNpc(); } }
function giveAcc(c: Character, id: string) {
  const slot = (['v1', 'v2'] as const).find(sl => !c.equip[sl]);
  if (slot) c.equip[slot] = id; else s.inv.push(id);
  return !!slot;
}
function finishNpc(lumeTo: number) {
  s.party.forEach((c, i) => {
    const id = `medaglia_${npcPicks[i]}`;
    const worn = giveAcc(c, id);
    log(`${c.name} riceve la ${itemDef(id).name}${worn ? ' e la indossa' : ' (nello zaino: nessun posto accessorio libero)'}.`, 'good');
    enforceGear(c, s.inv).forEach(l => log(l, 'dim'));
  });
  const lc = s.party[lumeTo];
  const worn = giveAcc(lc, LUME); s.lume = LUME_MAX;
  log(`${lc.name} riceve il ${ITEMS[LUME].name}${worn ? ' e lo porta con sé' : ' (nello zaino)'}: ${LUME_MAX} cariche di Cura e Scintilla, anche senza Vestigia.`, 'good');
  log(`${NPC_NAME}: «I pezzi che una Medaglia sblocca si comprano nella bottega di Orzabal. Più avanti c'è una prova: mostratemi cosa sapete fare. Quando avrete riposato alla locanda, vi farò avere la chiave del Sacrario.»`, 'gold');
  s.flags = [...(s.flags ?? []), 'tutorial'];
  $('combat').classList.add('hidden');
  view.showMonsters([]);
  mode = 'explore';
  save(true); renderParty(); renderHud();
}

// ---- Citta ---------------------------------------------------------------
let townMsg = '';
function enterTown() {
  mode = 'town'; s.where = 'town';
  updateAmbience(); heartbeat(false);
  for (const c of s.party) if (c.status === 'sleep') c.status = 'ok';
  save(true);
  renderTown();
}
function renderTown() {
  const t = $('town');
  t.classList.remove('hidden');
  const rows = s.party.map(c => `<tr><td>${c.name}</td><td>${c.race} ${ADVENTURER.name}</td><td>${c.level}</td>
    <td>${c.status === 'dead' ? '<span style="color:var(--bad)">morto</span>' : `${c.hp}/${maxHp(c)}`}</td>
    <td>${Math.max(0, xpForLevel(c.level + 1) - c.xp)}</td></tr>`).join('');
  const dead = s.party.filter(c => c.status === 'dead');
  const temple = dead.reduce((a, c) => a + 40 * c.level, 0);
  t.innerHTML = `<div class="box">
    <h1>ABISSI DI MORVANE</h1>
    <div class="sub">La città mineraria di Morvane. Sotto i vostri piedi, l'osservatorio sepolto.</div>
    <div class="card"><table><tr><th>Nome</th><th>Razza e classe</th><th>Liv</th><th>PV</th><th>EXP al prossimo</th></tr>${rows}</table>
      <div class="msg">${townMsg}</div></div>
    <div class="card">
      <div class="goldline">Oro del party: ${s.gold}</div>
      <button data-k="1"><kbd>1</kbd>Locanda: riposa e sali di livello</button>
      <button data-k="2" ${dead.length ? '' : 'disabled'}><kbd>2</kbd>Tempio: resuscita i caduti${dead.length ? ` (${temple} oro)` : ''}</button>
      <button data-k="3" ${s.party.some(alive) ? '' : 'disabled'}><kbd>3</kbd>Scendi nell'Atrio delle Vestigia</button>
      <button data-k="4"><kbd>4</kbd>Bottega di Orzabal, il fabbro: compra e vendi equipaggiamento</button>
      <button data-k="5"><kbd>5</kbd>Equipaggiamento e abilità</button>
      <button data-k="6"><kbd>6</kbd>Nuova partita</button>
      <div style="color:var(--dim);font-size:12px;margin-top:8px">Salvataggio automatico in città.</div>
    </div></div>`;
  t.querySelectorAll('button').forEach(b => (b.onclick = () => townAction((b as HTMLElement).dataset.k!)));
}
function townAction(k: string) {
  if (k === '1') {
    const lines: string[] = [];
    for (const c of s.party) if (alive(c)) { lines.push(...levelUp(c)); c.hp = maxHp(c); c.charges = maxCharges(c); }
    if (s.springs?.length) { s.springs = []; lines.push('I bracieri votivi del dungeon si sono riaccesi.'); }
    if (s.flags?.includes('tutorial') && !s.flags.includes('chiave')) { s.flags.push('chiave'); lines.push("Al mattino l'oste vi consegna una chiave di bronzo annerito: «La guida l'ha lasciata per voi». È la Chiave del Sacrario: apre la porta chiusa nell'Atrio."); }
    sfx('coin');
    if (lines.length) sfx('levelup', 1, 0.3);
    townMsg = 'Il party riposa alla Lanterna Spenta. PV e cariche ripristinati.' + (lines.length ? '\n' + lines.join('\n') : '');
    save(true);
  } else if (k === '2') {
    const lines: string[] = [];
    for (const c of s.party.filter(x => x.status === 'dead')) {
      const cost = 40 * c.level;
      if (s.gold < cost) { lines.push(`Non c'è abbastanza oro per ${c.name} (${cost}).`); continue; }
      s.gold -= cost; sfx('coin');
      if (chance(90)) { c.status = 'ok'; c.hp = 1; sfx('heal', 1, 0.4); lines.push(`${c.name} torna a respirare.`); }
      else lines.push(`Il rito per ${c.name} fallisce. Si può riprovare.`);
    }
    townMsg = lines.join('\n'); save(true);
  } else if (k === '3') {
    if (!s.party.some(alive)) return;
    $('town').classList.add('hidden');
    townMsg = '';
    s.where = 'dungeon';
    const first = !s.flags?.includes('tutorial'), dest = first ? TUTORIAL : 0;
    setLevel(dest);
    s.x = LEVELS[dest].start.x; s.y = LEVELS[dest].start.y; s.dir = LEVELS[dest].start.dir;
    mode = 'explore'; stepsSinceFight = 0;
    sfx('stairs'); sfx('descend', 0.9, 1.2); updateAmbience();
    view.place(s.x, s.y, s.dir); explore();
    if (first) log(`Scendete nella ${LEVELS[TUTORIAL].name}, sotto il tempio. Muovetevi con W/S, A/D di lato, Q/E per girarvi; H mostra i comandi.`, 'magic');
    else log("Scendete nell'Atrio delle Vestigia. Quattro ali, quattro prove.", 'dim');
    renderParty(); renderHud();
    return;
  } else if (k === '4') {
    sfx('menu'); openShop(s, () => { save(true); renderTown(); }); return;
  } else if (k === '5') {
    sfx('menu'); openEquip(s, () => { save(true); renderTown(); }); return;
  } else if (k === '6') {
    if (!confirmNew) { confirmNew = true; townMsg = 'Premi di nuovo "Nuova partita" per cancellare il salvataggio.'; renderTown(); return; }
    s = newGame(); loadedFloor = null; setLevel(0); townMsg = 'Nuova partita iniziata.'; save(true);
  }
  confirmNew = false;
  renderTown();
}
let confirmNew = false;

function gameOver() {
  mode = 'gameover';
  updateAmbience(); heartbeat(false);
  const g = $('gameover');
  g.classList.remove('hidden');
  g.innerHTML = `<div class="panel" style="width:420px"><h2>Il party è perito negli Abissi</h2>
    <p style="color:var(--text)">Le torce si spengono una dopo l'altra.</p>
    <button id="go-load"><kbd>1</kbd>Carica l'ultimo salvataggio</button>
    <button id="go-new"><kbd>2</kbd>Nuova partita</button></div>`;
  $('go-load').onclick = () => { g.classList.add('hidden'); loadedFloor = null; if (!load()) s = newGame(); boot(); };
  $('go-new').onclick = () => { g.classList.add('hidden'); s = newGame(); loadedFloor = null; boot(); save(true); };
}

// ---- Input ---------------------------------------------------------------
const HELP = `<b style="color:var(--gold)">Comandi</b><br>
<kbd>W</kbd>/<kbd>↑</kbd> avanti · <kbd>S</kbd>/<kbd>↓</kbd> indietro<br>
<kbd>A</kbd> <kbd>D</kbd> passo laterale · <kbd>Q</kbd> <kbd>E</kbd> / <kbd>←</kbd> <kbd>→</kbd> ruota (45° nei passaggi diagonali)<br>
<kbd>M</kbd> mappa · <kbd>G</kbd> gesso (segna la mappa) · <kbd>I</kbd> equipaggiamento e abilità · <kbd>P</kbd> salva · <kbd>Invio</kbd> usa le scale<br>
<kbd>1-4</kbd> azioni in combattimento · <kbd>R</kbd> ripeti round<br>
<kbd>V</kbd> velocità combattimento · <kbd>N</kbd> audio sì/no · <kbd>H</kbd> mostra/nascondi aiuto`;

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'h') { sfx('menu', 0.6); $('help').classList.toggle('hidden'); return; }
  if (k === 'n') { log(toggleMute() ? 'Audio disattivato (N per riattivarlo).' : 'Audio attivato.', 'dim'); return; }
  if (k === 'v') { s.fast = !s.fast; log(`Velocità combattimento: ${s.fast ? 'veloce' : 'normale'}.`, 'dim'); if (mode === 'combat') renderMenu(); return; }
  if (mode === 'equip') return; // gestito dalla schermata
  if (mode === 'town') { if (document.getElementById('equip')?.classList.contains('hidden') === false) return; if ('123456'.includes(k)) townAction(k); return; }
  if (mode === 'gameover') { if (k === '1') $('go-load').click(); if (k === '2') $('go-new').click(); return; }
  if (mode === 'automap') { if (k === 'g') { useGesso(); drawMap($('automap').querySelector('canvas')!, 32, false); $('automap').querySelector('h2')!.textContent = `Mappa – ${lvl().name} · ${GESSO.name}: ${s.gesso ?? 0} (G)`; return; } if (k === 'm' || k === 'escape') { sfx('map', 0.7); mode = 'explore'; $('automap').classList.add('hidden'); } return; }
  if (mode === 'npc') {
    if (k === 'escape' || k === 'backspace') { npcBack(); return; }
    const b = buttons.find(b => b.key.toLowerCase() === k && !b.disabled);
    if (b) b.fn();
    return;
  }
  if (mode === 'combat') {
    if (busy) return;
    if (k === 'escape' || k === 'backspace') { back(); return; }
    const b = buttons.find(b => b.key.toLowerCase() === k && !b.disabled);
    if (b) b.fn();
    return;
  }
  if (mode !== 'explore') return;
  const moves: Record<string, [number, number]> = {
    w: [0, 0], arrowup: [0, 0], s: [4, 0], arrowdown: [4, 0], a: [6, 0], d: [2, 0],
    q: [0, -1], arrowleft: [0, -1], e: [0, 1], arrowright: [0, 1],
  };
  if (moves[k]) { e.preventDefault(); const [rel, turn] = moves[k]; step(rel, turn); return; }
  if (k === 'm') { sfx('map'); mode = 'automap'; $('automap').classList.remove('hidden'); $('automap').querySelector('h2')!.textContent = `Mappa – ${lvl().name} · ${GESSO.name}: ${s.gesso ?? 0} (G)`; drawMap($('automap').querySelector('canvas')!, 32, false); return; }
  if (k === 'g') { useGesso(); return; }
  if (k === 'p') { s.where = 'dungeon'; save(); return; }
  if (k === 'i') { sfx('menu'); mode = 'equip'; openEquip(s, () => { mode = 'explore'; renderParty(); renderHud(); }); return; }
  if (k === 'enter' && MAP[s.y][s.x] === 'L') { pullLever(); return; }
  if (k === 'enter' && (MAP[s.y][s.x] === '<' || MAP[s.y][s.x] === '>')) {
    const L = lvl();
    const dest = MAP[s.y][s.x] === '<' ? L.up : L.down;
    if (dest === undefined) return;
    sfx('stairs');
    if (dest === 'town') { log('Risalite verso la luce del giorno.', 'dim'); enterTown(); return; }
    const up = MAP[s.y][s.x] === '<';
    setLevel(dest);
    const p = up ? (LEVELS[dest].arrive ?? LEVELS[dest].start) : LEVELS[dest].start;
    s.x = p.x; s.y = p.y; s.dir = p.dir;
    view.place(s.x, s.y, s.dir); explore(); stepsSinceFight = 0;
    log(`${up ? 'Risalite' : 'Scendete'}: ${LEVELS[dest].name}.`, 'dim');
    renderHud();
  }
});

/** Aziona la leva sotto il gruppo: ogni sezione collegata ruota di 90° in senso orario. */
function pullLever() {
  const key = `${s.x},${s.y}`;
  const rotors = (lvl().rotors ?? []).filter(r => r.lever === key);
  if (!rotors.length) { log('La leva gira a vuoto.', 'dim'); return; }
  rot[key] = ((rot[key] ?? 0) + 1) % 4;
  MAP = levelMap(lvl(), rot);
  view.rough = LEVELS[s.floor].rough ?? 0.8; view.setLook(LEVELS[s.floor].look); view.setMap(MAP, LEVELS[s.floor].alt);
  sfx('trap'); setTimeout(() => sfx('boulder'), 250); view.hit();
  log('Abbassate la leva: con un boato di pietra una sezione del dungeon ruota di un quarto di giro.', 'magic');
  explore(); renderHud();
}

// ---- Avvio ---------------------------------------------------------------
function boot() {
  $('help').innerHTML = HELP;
  setLevel(s.floor);
  $('combat').classList.add('hidden');
  view.showMonsters([]);
  if (s.where === 'dungeon' && s.party.some(alive)) {
    if (MAP[s.y]?.[s.x] === '#' || MAP[s.y]?.[s.x] === undefined) { const p = lvl().start; s.x = p.x; s.y = p.y; s.dir = p.dir; } // mappa cambiata sotto i piedi
    mode = 'explore'; view.place(s.x, s.y, s.dir); explore(); updateAmbience();
    $('town').classList.add('hidden');
    renderParty(); renderHud();
  } else {
    view.place(LEVELS[0].start.x, LEVELS[0].start.y, LEVELS[0].start.dir);
    renderParty(); renderHud();
    enterTown();
  }
}

initAudio();
if (!load()) s = newGame();
log('Benvenuti a Morvane. Premete H per i comandi.', 'gold');
if (migrated) log('Nuova versione: tutti sono Avventurieri e imparano abilità dall\'equipaggiamento. Il vecchio salvataggio è stato azzerato.', 'magic');
boot();
// esposto per i test automatici
(window as unknown as { __game: unknown }).__game = { get s() { return s; }, get mode() { return mode; }, MONSTERS, startCombat, view };
