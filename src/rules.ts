// Regole: dadi, tiri per colpire, livelli, equipaggiamento e abilita'.
import { ABILITIES, ADVENTURER, Character, Dice, HEARTS, ITEMS, ItemDef, SLOTS, SYNERGIES, Slot, itemSlotOf, statBonus, xpForLevel } from './data';

export const rand = (n: number) => Math.floor(Math.random() * n);
export const roll = ([n, d, b]: Dice) => {
  let t = b;
  for (let i = 0; i < n; i++) t += 1 + rand(d);
  return t;
};
export const chance = (pct: number) => Math.random() * 100 < pct;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---- Equipaggiamento e abilita' ---------------------------------------------
export const FISTS: ItemDef = { name: 'Pugni', slot: 'arma', dmg: [1, 2, 0], abilities: [], price: 0 };
export const items = (c: Character) => SLOTS.map(sl => c.equip[sl]).filter((x): x is string => !!x).map(id => ITEMS[id]);
export const weapon = (c: Character) => (c.equip.arma ? ITEMS[c.equip.arma] : FISTS);

/** Abilita' che il personaggio puo' usare ora: quelle imparate piu' quelle date dagli oggetti indossati. */
export function available(c: Character): string[] {
  const set = new Set(c.mastered);
  for (const it of items(c)) for (const a of it.abilities) set.add(a);
  const ban = banned(c);
  return [...set].filter(a => !ban.has(a));
}
/** Cuori indossati nelle Vestigia (id di classe). */
export const wornHearts = (c: Character) =>
  (['v1', 'v2'] as Slot[]).map(sl => c.equip[sl]).filter((x): x is string => !!x && x.startsWith('cuore_')).map(x => ITEMS[x].abilities[0]);
/** Abilita' vietate dai limiti dei Cuori indossati. */
export function banned(c: Character) {
  const out = new Set<string>();
  for (const h of wornHearts(c)) for (const a of HEARTS[h].limits.bans ?? []) out.add(a);
  return out;
}
/** Arti utilizzabili in combattimento. */
export const arts = (c: Character) => available(c).filter(a => ABILITIES[a].kind === 'arte');
/** Punti Vigore per tenere attivi i tratti. */
export const vigor = (c: Character) => 3 + c.level;
export const vigorUsed = (c: Character) => activeTraits(c).reduce((t, a) => t + (ABILITIES[a].cost ?? 0), 0);
/** Tratti attivi: scelti dal giocatore e ancora disponibili (oggetto indossato o imparati). */
export function activeTraits(c: Character) {
  const av = new Set(available(c));
  return c.traits.filter(t => av.has(t));
}
/** Il personaggio ha l'abilita' attiva? (arte disponibile o tratto acceso) */
export function has(c: Character, id: string) {
  return ABILITIES[id].kind === 'arte' ? available(c).includes(id) : activeTraits(c).includes(id);
}
export function synergies(c: Character) {
  return Object.entries(SYNERGIES).filter(([, s]) => has(c, s.needs[0]) && has(c, s.needs[1])).map(([id]) => id);
}
export const hasSyn = (c: Character, id: string) => synergies(c).includes(id);

// ---- Cuori e equipaggiamento di classe ----------------------------------------------
/** Classi a cui il personaggio ha accesso: il Cuore indossato piu' le abilita' di classe attive. */
export function classAccess(c: Character): Set<string> {
  const out = new Set<string>(wornHearts(c));
  for (const id of Object.keys(HEARTS)) if (has(c, id)) out.add(id);
  return out;
}
/** Perche' un oggetto non si puo' indossare (null = si puo'). hearts = Cuori che resterebbero indossati. */
export function equipBlock(c: Character, id: string, hearts = wornHearts(c)): string | null {
  const it = ITEMS[id];
  if (it.req && !classAccess(c).has(it.req) && !hearts.includes(it.req)) return `serve ${HEARTS[it.req].name}`;
  const cls = id.startsWith('cuore_') ? it.abilities[0] : null;
  if (cls) {
    const nd = HEARTS[cls].needs;
    if (nd && !nd.every(n => c.mastered.includes(n))) return `bisogna aver imparato ${HEARTS[nd[0]].name} e ${HEARTS[nd[1]].name}`;
    if (hearts.includes(cls)) return 'già indossato';
  }
  for (const h of hearts) {
    const L = HEARTS[h].limits, why = `limite del ${HEARTS[h].name}`;
    if (it.slot === 'corpo' && L.noBody) return why;
    if (it.slot === 'corpo' && L.maxBodyDef !== undefined && (it.def ?? 0) > L.maxBodyDef) return why;
    if (it.slot === 'testa' && L.noHelm && (it.def ?? 0) > 0) return why;
    if (it.slot === 'arma' && L.noEdge && it.edge) return why;
    if (it.slot === 'arma' && L.noRanged && it.ranged) return why;
  }
  return null;
}
export const canEquip = (c: Character, id: string) => !equipBlock(c, id);
/** Puo' mettere l'oggetto in quel posto? Considera il Cuore che verrebbe tolto e quello che verrebbe messo. */
export function equipBlockIn(c: Character, id: string, sl: Slot): string | null {
  if (ITEMS[id].slot !== itemSlotOf(sl)) return 'posto sbagliato';
  const old = c.equip[sl];
  const hearts = wornHearts(c).filter(h => !(old && old === `cuore_${h}`));
  if (id.startsWith('cuore_')) {
    const cls = ITEMS[id].abilities[0];
    const why = equipBlock(c, id, hearts);
    if (why) return why;
    hearts.push(cls);
  }
  return id.startsWith('cuore_') ? null : equipBlock(c, id, hearts);
}
/** Toglie (e mette nello zaino) l'equipaggiamento di classe che il personaggio non puo' piu' usare. */
export function enforceGear(c: Character, inv: string[]): string[] {
  const out: string[] = [];
  for (const sl of SLOTS) {
    const id = c.equip[sl];
    if (id && !id.startsWith('cuore_') && !canEquip(c, id)) { c.equip[sl] = null; inv.push(id); out.push(`${c.name} non può più usare ${ITEMS[id].name}: torna nello zaino.`); }
  }
  return out;
}

/** Accende o spegne un tratto. Restituisce false se non c'e' abbastanza Vigore. */
export function toggleTrait(c: Character, id: string) {
  if (c.traits.includes(id)) { c.traits = c.traits.filter(t => t !== id); return true; }
  if (vigorUsed(c) + (ABILITIES[id].cost ?? 0) > vigor(c)) return false;
  c.traits.push(id);
  return true;
}

/** Distribuisce i Punti Risonanza alle abilita' degli oggetti indossati. Restituisce le righe da mostrare. */
export function gainPR(c: Character, amount: number): string[] {
  const out: string[] = [];
  if (has(c, 'saggio')) amount = Math.floor(amount * 1.5);
  for (const it of items(c)) for (const a of it.abilities) {
    if (c.mastered.includes(a)) continue;
    c.pr[a] = (c.pr[a] ?? 0) + amount;
    if (c.pr[a] >= ABILITIES[a].pr) { c.mastered.push(a); delete c.pr[a]; out.push(`${c.name} ha imparato ${ABILITIES[a].name}!`); }
  }
  return out;
}

// ---- Valori derivati ---------------------------------------------------------
export const maxHp = (c: Character) => Math.floor(c.maxHp * (has(c, 'robusto') ? 1.2 : 1));
export const maxCharges = (c: Character) => 2 + Math.max(0, statBonus(c.stats.men), statBonus(c.stats.spi)) + Math.floor(c.level / 2) + (has(c, 'mago') ? 2 : 0);
export function charAtk(c: Character) {
  const gear = items(c).reduce((t, it) => t + (it.atk ?? 0), 0);
  return Math.floor(ADVENTURER.atkPerLevel * c.level) + statBonus(c.stats.des) + 1 + gear + (has(c, 'precisione') ? 1 : 0);
}
export function charDef(c: Character, bonus = 0) {
  const ninja = has(c, 'ombra') && !c.equip.corpo ? 3 : 0;
  return ADVENTURER.baseDef + items(c).reduce((t, it) => t + (it.def ?? 0), 0) + statBonus(c.stats.des) + ninja + bonus;
}
export function hitChance(atk: number, def: number) {
  return clamp(62 + (atk - def) * 6, 5, 95);
}
export function meleeDamage(c: Character) {
  const w = weapon(c);
  const base = !c.equip.arma && has(c, 'ombra') ? roll([2, 4, 0]) : roll(w.dmg!);
  return Math.max(1, base + statBonus(c.stats.for) + (w.ranged && has(c, 'tiratore') ? 2 : 0) + (!w.ranged && has(c, 'guerriero') ? 2 : 0));
}
/** Probabilita' di critico: Occhio critico e/o Samurai. */
export function critChance(c: Character) {
  return (has(c, 'critico') ? 10 + statBonus(c.stats.fort) * 3 : 0) + (has(c, 'samurai') ? 10 : 0);
}

export const alive = (c: Character) => c.status !== 'dead';
export const canAct = (c: Character) => c.status === 'ok';

/** Indici dei personaggi in prima fila: i primi tre ancora vivi. */
export function frontRow(party: Character[]) {
  return party.map((c, i) => ({ c, i })).filter(e => alive(e.c)).slice(0, 3).map(e => e.i);
}
/** Puo' attaccare con l'arma: in prima fila, oppure con un'arma a distanza. */
export const canStrike = (party: Character[], i: number) => frontRow(party).includes(i) || !!weapon(party[i]).ranged;

/** Sale di livello finche' l'esperienza lo permette. Restituisce le righe da mostrare. */
export function levelUp(c: Character): string[] {
  const out: string[] = [];
  while (c.xp >= xpForLevel(c.level + 1)) {
    c.level++;
    const gain = Math.max(1, 1 + rand(ADVENTURER.hitDie) + statBonus(c.stats.tem));
    c.maxHp += gain;
    const ups: string[] = [];
    for (const k of Object.keys(c.stats) as (keyof typeof c.stats)[]) {
      if (c.stats[k] < 18 && chance(30)) { c.stats[k]++; ups.push(k.toUpperCase()); }
    }
    out.push(`${c.name} sale al livello ${c.level}! +${gain} PV, +1 Vigore${ups.length ? ', migliora ' + ups.join(' ') : ''}.`);
  }
  return out;
}
