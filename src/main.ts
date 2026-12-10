// Abissi di Morvane – prototipo v0.1
import { ABILITIES, ADVENTURER, Character, HEARTS, MONSTERS, itemDef, makeParty, xpForLevel } from './data';
import { LEVELS, levelMap } from './levels';
import { IDOLS, LABY, MAX_IDOLS, generateLabyrinth, labyCode, newSeed, normIdols, parseCode } from './labyrinth';
import { openEquip, openShop } from './equip';
import { DIRS, DungeonView } from './renderer';
import { allowsDiagonal, canMove, diagSegments, isDiag, wallSegments } from './grid';
import { Action, Combat } from './combat';
import { alive, arts, canAct, canStrike, chance, frontRow, gainPR, has, levelUp, maxCharges, maxHp, rand, roll } from './rules';
import { ambience, heartbeat, initAudio, sfx, toggleMute } from './audio';

const SAVE_KEY = 'morvane-save-v1';
let migrated = false;
// livello corrente (0 = Atrio delle Vestigia, 1 = Piano 1)
let MAP = LEVELS[0].map;
let H = MAP.length, W = MAP[0].length;
const lvl = () => LEVELS[s.floor];
const $ = (id: string) => document.getElementById(id)!;
const DIR_NAMES = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];

interface FloorState { opened: string[]; chests: string[]; traps: string[]; explored: string[]; done: string[]; rot?: Record<string, number> }
const emptyFloor = (): FloorState => ({ opened: [], chests: [], traps: [], explored: [], done: [] });
interface Save {
  party: Character[]; gold: number; where: 'town' | 'dungeon'; inv: string[];
  x: number; y: number; dir: number;
  opened: string[]; chests: string[]; traps: string[]; explored: string[];
  bossDead: boolean; known: string[]; fast: boolean;
  floor: number; floors: Record<string, FloorState>; bosses: string[];
  laby?: { seed: string; depth: number; idols?: string }; // ultimo Labirinto Mutevole (seme, profondita', idoli offerti)
  idols?: Record<string, number>; // Idoli posseduti (lettera -> quantita')
  v: number; // 2 = direzioni a 8 passi, 3 = classe unica Avventuriero
}

// ---- Stato ---------------------------------------------------------------
let s: Save = newGame();
let mode: 'town' | 'explore' | 'combat' | 'automap' | 'gameover' | 'equip' = 'town';
let busy = false;
let stepsSinceFight = 0;
const sets = { opened: new Set<string>(), chests: new Set<string>(), traps: new Set<string>(), explored: new Set<string>(), done: new Set<string>(), known: new Set<string>() };

function newGame(): Save {
  const party = makeParty();
  for (const c of party) { c.charges = maxCharges(c); c.hp = maxHp(c); }
  return {
    party, inv: ['rel_legno'], gold: 120, where: 'town', x: LEVELS[0].start.x, y: LEVELS[0].start.y, dir: LEVELS[0].start.dir,
    opened: [], chests: [], traps: [], explored: [], bossDead: false, known: [], fast: false, v: 3,
    floor: 0, floors: {}, bosses: [],
  };
}
/** Carica nei set lo stato del piano corrente. */
function syncSets() {
  const f = s.floors[s.floor] ?? emptyFloor();
  sets.opened = new Set(f.opened); sets.chests = new Set(f.chests); sets.traps = new Set(f.traps);
  sets.explored = new Set(f.explored); sets.done = new Set(f.done); sets.known = new Set(s.known);
  rot = { ...(f.rot ?? {}) };
}
let rot: Record<string, number> = {}; // quarti di giro delle sezioni rotanti del piano corrente
let loadedFloor: number | null = null; // piano i cui dati sono nei set
function storeSets() {
  if (loadedFloor === null) return;
  s.floors[loadedFloor] = { opened: [...sets.opened], chests: [...sets.chests], traps: [...sets.traps], explored: [...sets.explored], done: [...sets.done], rot: { ...rot } };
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
  view.setMap(MAP);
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
    // dalla versione con le Vestigia: accessorio e Cuore diventano Vestigia I e II, classi rinominate
    const ren = (x: string) => ({ alfiere: 'saggio', ninja: 'ombra', signore: 'paladino', cuore_alfiere: 'cuore_saggio', cuore_ninja: 'cuore_ombra', cuore_signore: 'cuore_paladino' } as Record<string, string>)[x] ?? x;
    for (const c of s.party) {
      const e = c.equip as unknown as Record<string, string | null>;
      if ('acc' in e || 'cuore' in e) { e.v1 = e.acc ?? null; e.v2 = e.cuore ?? null; delete e.acc; delete e.cuore; }
      for (const k of Object.keys(e)) if (e[k]) e[k] = ren(e[k]!);
      c.mastered = c.mastered.map(ren); c.traits = c.traits.map(ren);
      c.pr = Object.fromEntries(Object.entries(c.pr).map(([k, v]) => [ren(k), v]));
    }
    s.inv = (s.inv ?? []).map(ren);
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
    : here === '>' && s.floor === LABY ? `Il labirinto continua più in basso (profondità ${(s.laby?.depth ?? 1) + 1}) – premi Invio per scendere`
    : here === '>' ? `Scale verso ${LEVELS[lvl().down!].name} – premi Invio per scendere`
    : !isDiag(here) && allowsDiagonal(MAP, s.x, s.y) && s.dir % 2 === 0 ? 'Passaggio diagonale: ruota di 45° con Q/E'
    : '';
  drawMap($('minimap') as HTMLCanvasElement, 16, true);
  view.setState(sets.opened, sets.chests, sets.traps, k => !!bossAt(k));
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
    if (!sets.explored.has(k) || MAP[y][x] === '#') continue;
    const px = (x - ox) * cell, py = (y - oy) * cell;
    const ch = MAP[y][x];
    g.fillStyle = '#3a3226';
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
    if (ch === 'P') { g.fillStyle = 'rgba(90,255,106,0.25)'; g.fillRect(px, py, cell, cell); }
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
    if (ch === 'D') {
      g.fillStyle = sets.opened.has(k) ? '#5a4128' : '#a0703a';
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
  if (lvl().noMap) return; // Idolo dell'Oblio: la mappa non registra nulla
  // segna come esplorate la cella attuale e quelle visibili in linea retta
  sets.explored.add(`${s.x},${s.y}`);
  DIRS.forEach((d, i) => {
    let x = s.x, y = s.y;
    for (let n = 0; n < 3; n++) {
      if (!canMove(MAP, x, y, i)) break;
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
    const stepSize = allowsDiagonal(MAP, s.x, s.y) || s.dir % 2 ? 1 : 2;
    s.dir = (s.dir + turn * stepSize + 8) % 8;
    sfx('step', 0.4);
    await view.moveTo(s.x, s.y, s.dir, 0.14);
    busy = false; renderHud(); return;
  }
  const di = (s.dir + rel) % 8;
  const d = DIRS[di];
  const nx = s.x + d.x, ny = s.y + d.y;
  const ch = MAP[ny]?.[nx] ?? '#';
  if (!canMove(MAP, s.x, s.y, di)) { view.bump(); sfx('bump', 0.7); return; }
  busy = true;
  const k = `${nx},${ny}`;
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
    // un idolo gia' posseduto diventa uno di quelli che mancano; se ci sono tutti, oro
    const missingIdols = Object.keys(IDOLS).filter(i => !owned(i));
    const idol = loot?.startsWith('idolo:') ? (owned(loot.slice(6)) ? missingIdols[rand(missingIdols.length)] : loot.slice(6)) : undefined;
    if (idol) {
      s.idols = s.idols ?? {}; s.idols[idol] = 1; sfx('levelup', 0.8, 0.3);
      log(`Nello scrigno: ${IDOLS[idol].name} (${IDOLS[idol].rule.toLowerCase()}). È vostro per sempre: si offre all'altare del labirinto.`, 'magic');
    } else if (loot?.startsWith('idolo:')) {
      const gold = 80 + roll([2, 10, 0]); s.gold += gold; sfx('gold', 1, 0.8);
      log(`Nello scrigno: ${gold} monete d'oro (avete già tutti gli idoli).`, 'gold');
    } else if (loot?.startsWith('oro:')) {
      const gold = Number(loot.slice(4)) + roll([1, 10, 0]); s.gold += gold; sfx('gold', 1, 0.8);
      log(`Nello scrigno: ${gold} monete d'oro.`, 'gold');
    } else if (loot) {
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
let sub: { kind: 'main' } | { kind: 'group' } | { kind: 'spells' } | { kind: 'target'; spell: string } = { kind: 'main' };

const monsterView = () => combat!.groups.map(g => ({ id: g.def.id, alive: combat!.aliveIn(g), boss: g.def.ability === 'boss', sprite: g.def.sprite, tint: g.def.tint }));
function startCombat(ids: string[]) {
  stepsSinceFight = 0;
  mode = 'combat';
  combat = new Combat(s.party, ids, sets.known, {
    log, wait,
    update: () => { renderParty(); renderEnemies(); view.showMonsters(monsterView()); },
    flashMonster: i => view.flashMonster(combat!.liveGroups().findIndex(e => e.i === i)),
    partyHit: () => view.hit(),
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
    buttons.push({ key: '3', label: `Arti (${c.charges} cariche)`, disabled: !spells.length || c.charges <= 0, fn: () => { sub = { kind: 'spells' }; renderMenu(); } });
    if (chooser === nextChooser(-1)) {
      buttons.push({ key: '4', label: 'Fuggi', fn: () => flee() });
      if (combat.lastActions) buttons.push({ key: 'R', label: 'Ripeti round precedente', fn: () => repeat() });
    }
  } else if (sub.kind === 'group') {
    title = `${c.name} attacca…`;
    groups.forEach((e, n) => buttons.push({ key: String(n + 1), label: `${combat!.groupName(e.g)} (${combat!.hitPctVs(c, e.i)}%)`, fn: () => choose({ kind: 'attack', group: e.i }) }));
  } else if (sub.kind === 'spells') {
    title = `${c.name} – arti`;
    arts(c).forEach((id, n) => {
      const sp = ABILITIES[id];
      const melee = id === 'doppio' || id === 'mirato' || id === 'spacca';
      const off = melee && !canStrike(s.party, chooser);
      buttons.push({ key: String(n + 1), label: `${sp.name} – ${off ? 'serve la prima fila o un\'arma a distanza' : sp.desc}`, disabled: off || c.charges < (sp.cost ?? 1), fn: () => pickSpell(id) });
    });
  } else if (sub.kind === 'target') {
    const sp = ABILITIES[sub.spell];
    const spell = sub.spell;
    title = `${sp.name}: bersaglio`;
    if (sp.target === 'ally') s.party.forEach((a, n) => buttons.push({ key: String(n + 1), label: `${a.name} (${a.hp}/${maxHp(a)})`, disabled: !alive(a), fn: () => choose({ kind: 'spell', spell, target: n }) }));
    else groups.forEach((e, n) => buttons.push({ key: String(n + 1), label: combat!.groupName(e.g), fn: () => choose({ kind: 'spell', spell, target: e.i }) }));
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

function pickSpell(id: string) {
  const sp = ABILITIES[id];
  const groups = combat!.liveGroups();
  if (sp.target === 'party') return choose({ kind: 'spell', spell: id, target: 0 });
  if ((sp.target === 'enemy' || sp.target === 'group') && groups.length === 1) return choose({ kind: 'spell', spell: id, target: groups[0].i });
  sub = { kind: 'target', spell: id }; renderMenu();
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
    if (!a || (a.kind === 'spell' && (c.charges <= 0 || !arts(c).includes(a.spell))) || (a.kind === 'attack' && !canStrike(s.party, i))) a = { kind: 'parry' };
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
  if (Object.values(LEVELS[0].bosses).every(b => s.bosses.includes(b)) && combat!.groups.some(g => g.def.id.startsWith('v') && g.def.ability === 'boss'))
    log("Tutte e quattro le prove dell'Atrio sono superate.", 'gold');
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
  if (altar) { renderAltar(t); return; }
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
      <button data-k="7" ${s.party.some(alive) ? '' : 'disabled'}><kbd>7</kbd>Altare del Labirinto Mutevole: idoli e ingresso</button>
      <button data-k="4"><kbd>4</kbd>Bottega: compra e vendi equipaggiamento</button>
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
    setLevel(0);
    s.x = LEVELS[0].start.x; s.y = LEVELS[0].start.y; s.dir = LEVELS[0].start.dir;
    mode = 'explore'; stepsSinceFight = 0;
    sfx('stairs'); sfx('descend', 0.9, 1.2); updateAmbience();
    view.place(s.x, s.y, s.dir); explore();
    log("Scendete nell'Atrio delle Vestigia. Quattro ali, quattro prove.", 'dim');
    renderParty(); renderHud();
    return;
  } else if (k === '7') {
    if (!s.party.some(alive)) return;
    sfx('menu'); altar = true; altarMsg = ''; chosen = ''; renderTown(); return;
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

// ---- Altare degli Idoli ----------------------------------------------------
let altar = false, altarMsg = '', chosen = '';
const owned = (id: string) => (s.idols?.[id] ?? 0) > 0;
function renderAltar(t: HTMLElement) {
  const rows = Object.entries(IDOLS).map(([id, d]) => {
    if (!owned(id)) return `<tr class="unk"><td><b>Idolo sconosciuto</b><div class="small">Si trova negli scrigni del labirinto</div></td><td></td></tr>`;
    const on = chosen.includes(id), blocked = !on && (chosen.length >= MAX_IDOLS || [...chosen].some(c => IDOLS[c].excl === id || d.excl === c));
    return `<tr class="${on ? 'on' : ''}"><td><b>${d.name}</b><div class="small">${d.rule}</div></td>
      <td><button class="tog ${on ? 'on' : ''}" data-t="${id}" ${(!owned(id) && !on) || blocked ? 'disabled' : ''}>${!owned(id) ? 'Non trovato' : on ? 'Offerto' : 'Offri'}</button></td></tr>`;
  }).join('');
  t.innerHTML = `<div class="box altar">
    <h1>ALTARE DEL LABIRINTO</h1>
    <div class="sub">Gli Idoli offerti impongono le loro regole al labirinto (al massimo ${MAX_IDOLS}). Restano vostri: si trovano negli scrigni del labirinto.</div>
    <div class="card"><table class="idols"><tr><th>Idoli trovati: ${Object.keys(IDOLS).filter(owned).length} di ${Object.keys(IDOLS).length}</th><th></th></tr>${rows}</table></div>
    <div class="card">
      <div class="small">Offerti: ${chosen ? [...chosen].map(c => IDOLS[c].name).join(', ') : 'nessuno (regole di base)'}</div>
      <button id="al-new"><kbd>Invio</kbd>Entra in un labirinto nuovo</button>
      <div class="seedline"><input id="seed" maxlength="10" spellcheck="false" placeholder="codice" value="${s.laby ? labyCode(s.laby.seed, s.laby.idols ?? '') : ''}">
        <button id="al-code">Entra con il codice</button></div>
      <div class="small">Il codice (es. K3F9QA-CH) è il seme più le lettere degli idoli: rifà lo stesso labirinto, se hai quegli idoli.</div>
      <div class="msg">${altarMsg}</div>
      <button id="al-back"><kbd>Esc</kbd>Torna in città</button>
    </div></div>`;
  t.querySelectorAll<HTMLElement>('[data-t]').forEach(b => (b.onclick = () => {
    const id = b.dataset.t!; sfx('menu', 0.6);
    chosen = chosen.includes(id) ? chosen.replace(id, '') : normIdols(chosen + id); altarMsg = ''; renderTown();
  }));
  $('al-new').onclick = () => altarEnter(false);
  $('al-code').onclick = () => altarEnter(true);
  $('al-back').onclick = () => { altar = false; renderTown(); };
}
/** Entra nel labirinto offrendo gli idoli scelti (o quelli del codice). */
function altarEnter(withCode: boolean) {
  let seed = newSeed(), idols = chosen;
  if (withCode) {
    const c = parseCode(($('seed') as HTMLInputElement | null)?.value ?? '');
    if (!c) { altarMsg = 'Codice non valido: 6 caratteri di seme (lettere e cifre 2-9, senza O, I, 0, 1), poi eventualmente - e le lettere degli idoli.'; renderTown(); return; }
    seed = c.seed; idols = c.idols;
  }
  const missing = [...idols].filter(id => !owned(id));
  if (missing.length) { altarMsg = `Non avete ancora trovato: ${missing.map(id => IDOLS[id].name).join(', ')}.`; renderTown(); return; }
  altar = false; chosen = '';
  $('town').classList.add('hidden');
  townMsg = ''; s.where = 'dungeon';
  enterLabyrinth(seed, 1, idols);
  sfx('descend', 0.9, 1.2); updateAmbience(); renderParty();
}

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
<kbd>M</kbd> mappa · <kbd>I</kbd> equipaggiamento e abilità · <kbd>P</kbd> salva · <kbd>Invio</kbd> usa le scale<br>
<kbd>1-4</kbd> azioni in combattimento · <kbd>R</kbd> ripeti round<br>
<kbd>V</kbd> velocità combattimento · <kbd>N</kbd> audio sì/no · <kbd>H</kbd> mostra/nascondi aiuto`;

window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') { if (e.key === 'Enter') altarEnter(true); return; }
  const k = e.key.toLowerCase();
  if (k === 'h') { sfx('menu', 0.6); $('help').classList.toggle('hidden'); return; }
  if (k === 'n') { log(toggleMute() ? 'Audio disattivato (N per riattivarlo).' : 'Audio attivato.', 'dim'); return; }
  if (k === 'v') { s.fast = !s.fast; log(`Velocità combattimento: ${s.fast ? 'veloce' : 'normale'}.`, 'dim'); if (mode === 'combat') renderMenu(); return; }
  if (mode === 'equip') return; // gestito dalla schermata
  if (mode === 'town') { if (document.getElementById('equip')?.classList.contains('hidden') === false) return; if (altar && k === 'escape') { altar = false; renderTown(); return; } if (altar && k === 'enter') { altarEnter(false); return; } if (!altar && '1234567'.includes(k)) townAction(k); return; }
  if (mode === 'gameover') { if (k === '1') $('go-load').click(); if (k === '2') $('go-new').click(); return; }
  if (mode === 'automap') { if (k === 'm' || k === 'escape') { sfx('map', 0.7); mode = 'explore'; $('automap').classList.add('hidden'); } return; }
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
  if (k === 'm') { sfx('map'); mode = 'automap'; $('automap').classList.remove('hidden'); drawMap($('automap').querySelector('canvas')!, 32, false); return; }
  if (k === 'p') { s.where = 'dungeon'; save(); return; }
  if (k === 'i') { sfx('menu'); mode = 'equip'; openEquip(s, () => { mode = 'explore'; renderParty(); renderHud(); }); return; }
  if (k === 'enter' && MAP[s.y][s.x] === 'L') { pullLever(); return; }
  if (k === 'enter' && (MAP[s.y][s.x] === '<' || MAP[s.y][s.x] === '>')) {
    const L = lvl();
    if (s.floor === LABY && MAP[s.y][s.x] === '>') { sfx('stairs'); enterLabyrinth(s.laby!.seed, s.laby!.depth + 1, s.laby!.idols ?? ''); return; }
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

/** Entra nel Labirinto Mutevole: lo stesso seme e la stessa profondita' danno sempre lo stesso labirinto. */
function enterLabyrinth(seed: string, depth: number, idols = '') {
  storeSets(); loadedFloor = null;
  s.laby = { seed, depth, idols };
  LEVELS[LABY] = generateLabyrinth(seed, depth, idols);
  s.floors[LABY] = emptyFloor(); // ogni ingresso e' un labirinto nuovo: scrigni, porte e mappa azzerati
  setLevel(LABY);
  const p = LEVELS[LABY].start;
  s.x = p.x; s.y = p.y; s.dir = p.dir;
  mode = 'explore'; stepsSinceFight = 0;
  view.place(s.x, s.y, s.dir); explore();
  log(depth === 1
    ? `Le pareti del Labirinto Mutevole si richiudono alle vostre spalle. Codice ${labyCode(seed, idols)}: annotatelo per ritrovare questo percorso.${idols ? ' Regole degli idoli: ' + [...idols].map(c => IDOLS[c].rule.toLowerCase()).join('; ') + '.' : ''}`
    : `Scendete più a fondo nel labirinto (profondità ${depth}). Le pareti si ricompongono.`, 'magic');
  renderHud();
}

/** Aziona la leva sotto il gruppo: ogni sezione collegata ruota di 90° in senso orario. */
function pullLever() {
  const key = `${s.x},${s.y}`;
  const rotors = (lvl().rotors ?? []).filter(r => r.lever === key);
  if (!rotors.length) { log('La leva gira a vuoto.', 'dim'); return; }
  rot[key] = ((rot[key] ?? 0) + 1) % 4;
  MAP = levelMap(lvl(), rot);
  view.setMap(MAP);
  sfx('trap'); setTimeout(() => sfx('boulder'), 250); view.hit();
  log('Abbassate la leva: con un boato di pietra una sezione del dungeon ruota di un quarto di giro.', 'magic');
  explore(); renderHud();
}

// ---- Avvio ---------------------------------------------------------------
function boot() {
  $('help').innerHTML = HELP;
  if (s.laby) LEVELS[LABY] = generateLabyrinth(s.laby.seed, s.laby.depth, s.laby.idols ?? '');
  if (!LEVELS[s.floor]) { s.floor = 0; s.where = 'town'; }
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
