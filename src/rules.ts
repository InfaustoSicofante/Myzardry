// Regole: dadi, tiri per colpire, livelli, equipaggiamento e abilita'.
import { ABILITIES, ADVENTURER, CLASS_DROP, Character, DROPPABLE, ITEMS, Dice, HEARTS, ItemDef, RelicBonus, SLOTS, SYNERGIES, Slot, itemDef, itemSlotOf, relicContents, statBonus, xpForLevel } from './data';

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
export const items = (c: Character) => SLOTS.map(sl => c.equip[sl]).filter((x): x is string => !!x).map(id => itemDef(id));
export const weapon = (c: Character) => (c.equip.arma ? itemDef(c.equip.arma) : FISTS);

/** Abilita' che il personaggio puo' usare ora: quelle imparate piu' quelle date dagli oggetti indossati. */
export function available(c: Character): string[] {
  const set = new Set(c.mastered);
  for (const it of items(c)) for (const a of it.abilities) set.add(a);
  const ban = banned(c);
  const vest = hasVestigia(c);
  return [...set].filter(a => !ban.has(a) && (vest || ABILITIES[a].kind !== 'arte'));
}
/** Senza almeno una Vestigia in un reliquiario indossato le abilita' (azioni) non si usano ne' si imparano;
 *  i tratti e le Medaglie funzionano comunque. */
export const hasVestigia = (c: Character) => wornHearts(c).length > 0;
/** Classi delle Vestigia contenute in un oggetto (vuoto se non e' un reliquiario pieno o in parte). */
export const heartsIn = (id: string | null) => (id ? relicContents(id).map(h => h.replace('cuore_', '')) : []);
/** Vestigia portate (id di classe), dai reliquiari indossati. */
export const wornHearts = (c: Character) => (['v1', 'v2'] as Slot[]).flatMap(sl => heartsIn(c.equip[sl]));
/** Effetti dei reliquiari pieni indossati (non sono abilita' e non si imparano). */
export function relicBonus(c: Character): Required<RelicBonus> {
  const out = { hp: 0, atk: 0, def: 0, charges: 0 };
  for (const sl of ['v1', 'v2'] as Slot[]) {
    const id = c.equip[sl];
    const r = id ? itemDef(id).reliquary : undefined;
    if (!r || relicContents(id!).length < r.sockets) continue;
    out.hp += r.full.hp ?? 0; out.atk += r.full.atk ?? 0; out.def += r.full.def ?? 0; out.charges += r.full.charges ?? 0;
  }
  return out;
}
/** Abilita' vietate dai limiti delle Vestigia portate. */
export function banned(c: Character) {
  const out = new Set<string>();
  for (const h of wornHearts(c)) for (const a of HEARTS[h].limits.bans ?? []) out.add(a);
  return out;
}
/** Abilita' (azioni) utilizzabili in combattimento. */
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

// ---- Vestigia e equipaggiamento di classe ----------------------------------------------
/** Classi a cui il personaggio ha accesso: le Vestigia portate piu' le abilita' di classe attive. */
/** Oggetti di classe permessi dalle Medaglie indossate. */
export function granted(c: Character): Set<string> {
  return new Set(Object.values(c.equip).flatMap(id => (id ? itemDef(id).grants ?? [] : [])));
}
export function classAccess(c: Character): Set<string> {
  const out = new Set<string>(wornHearts(c));
  for (const id of Object.keys(HEARTS)) if (has(c, id)) out.add(id);
  return out;
}
/** Perche' un oggetto non si puo' indossare (null = si puo'). hearts = Vestigia che resterebbero portate. */
export function equipBlock(c: Character, id: string, hearts = wornHearts(c)): string | null {
  const it = itemDef(id);
  if (it.slot === 'vestigia') return 'va incastonata in un reliquiario';
  if (it.req && !classAccess(c).has(it.req) && !hearts.includes(it.req) && !granted(c).has(id))
    return `serve ${HEARTS[it.req].name} (Vestigia, abilità di classe o la sua Medaglia)`;
  for (const cls of heartsIn(id)) {
    const nd = HEARTS[cls].needs;
    if (nd && !nd.every(n => c.mastered.includes(n))) return `per ${HEARTS[cls].name} bisogna aver imparato ${HEARTS[nd[0]].name} e ${HEARTS[nd[1]].name}`;
  }
  const sources = [
    ...hearts.map(h => ({ L: HEARTS[h].limits, why: `limite del ${HEARTS[h].name}` })),
    ...Object.values(c.equip).filter(e => e && itemDef(e).limits).map(e => ({ L: itemDef(e!).limits!, why: `limite della ${itemDef(e!).name}` })),
  ];
  for (const { L, why } of sources) {
    if (it.slot === 'corpo' && L.noBody) return why;
    if (it.slot === 'corpo' && L.maxBodyDef !== undefined && (it.def ?? 0) > L.maxBodyDef) return why;
    if (it.slot === 'testa' && L.noHelm && (it.def ?? 0) > 0) return why;
    if (it.slot === 'arma' && L.noEdge && it.edge) return why;
    if (it.slot === 'arma' && L.noRanged && it.ranged) return why;
  }
  return null;
}
export const canEquip = (c: Character, id: string) => !equipBlock(c, id);
/** Puo' mettere l'oggetto in quel posto? Considera le Vestigia del reliquiario tolto e di quello messo. */
export function equipBlockIn(c: Character, id: string, sl: Slot): string | null {
  const it = itemDef(id);
  if (it.slot === 'vestigia') return 'va incastonata in un reliquiario';
  if (it.slot !== itemSlotOf(sl)) return 'posto sbagliato';
  const old = c.equip[sl];
  const hearts = wornHearts(c);
  for (const h of heartsIn(old)) hearts.splice(hearts.indexOf(h), 1);
  const mine = heartsIn(id);
  if (mine.some(h => hearts.includes(h))) return 'quella Vestigia è già portata';
  if (mine.length) return equipBlock(c, id, hearts); // i limiti nuovi tolgono l'equipaggiamento incompatibile
  return equipBlock(c, id, hearts);
}
/** Toglie (e mette nello zaino) l'equipaggiamento che il personaggio non puo' piu' usare. */
export function enforceGear(c: Character, inv: string[]): string[] {
  const out: string[] = [];
  for (const sl of SLOTS) {
    const id = c.equip[sl];
    if (id && !heartsIn(id).length && !canEquip(c, id)) { c.equip[sl] = null; inv.push(id); out.push(`${c.name} non può più usare ${itemDef(id).name}: torna nello zaino.`); }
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
    if (ABILITIES[a].kind === 'arte' && !hasVestigia(c)) continue; // senza Vestigia le abilita' non si imparano
    c.pr[a] = (c.pr[a] ?? 0) + amount;
    if (c.pr[a] >= ABILITIES[a].pr) { c.mastered.push(a); delete c.pr[a]; out.push(`${c.name} ha imparato ${ABILITIES[a].name}!`); }
  }
  return out;
}

// ---- Valori derivati ---------------------------------------------------------
export const maxHp = (c: Character) => Math.floor(c.maxHp * (has(c, 'robusto') ? 1.2 : 1)) + relicBonus(c).hp;
export const maxCharges = (c: Character) => 2 + Math.max(0, statBonus(c.stats.men), statBonus(c.stats.spi)) + Math.floor(c.level / 2) + (has(c, 'mago') ? 2 : 0) + relicBonus(c).charges;
export function charAtk(c: Character) {
  const gear = items(c).reduce((t, it) => t + (it.atk ?? 0), 0);
  return Math.floor(ADVENTURER.atkPerLevel * c.level) + statBonus(c.stats.des) + 1 + gear + (has(c, 'precisione') ? 1 : 0) + relicBonus(c).atk;
}
export function charDef(c: Character, bonus = 0) {
  const ninja = has(c, 'ombra') && !c.equip.corpo ? 3 : 0;
  return ADVENTURER.baseDef + items(c).reduce((t, it) => t + (it.def ?? 0), 0) + statBonus(c.stats.des) + ninja + relicBonus(c).def + bonus;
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

/** Incastona una Vestigia in un reliquiario. Restituisce il nuovo id del reliquiario o un messaggio d'errore. */
export function insertHeart(relic: string, heart: string): { id?: string; error?: string } {
  const d = itemDef(relic);
  if (!d.reliquary) return { error: 'Non è un reliquiario.' };
  const inside = relicContents(relic);
  if (inside.length >= d.reliquary.sockets) return { error: 'Il reliquiario è pieno.' };
  if (inside.includes(heart)) return { error: 'Quella Vestigia è già dentro.' };
  return { id: `${relic.split('|')[0]}|${[...inside, heart].join(',')}` };
}

/** Bottino di classe a fine scontro: un oggetto di classe o null. Si preferiscono gli oggetti che il party non ha. */
export function classDrop(maxLevel: number, floor: number, owned: Set<string>, rnd: () => number = Math.random): string | null {
  if (rnd() * 100 >= CLASS_DROP.base + CLASS_DROP.perLevel * maxLevel) return null;
  const pool = DROPPABLE.filter(id => floor >= CLASS_DROP.eliteFromFloor || !HEARTS[ITEMS[id].req!].needs);
  const fresh = pool.filter(id => !owned.has(id));
  const from = fresh.length ? fresh : pool;
  return from.length ? from[Math.floor(rnd() * from.length)] : null;
}
