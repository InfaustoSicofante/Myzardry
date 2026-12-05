// Regole: dadi, tiri per colpire, livelli.
import { CLASSES, Character, Dice, statBonus, xpForLevel } from './data';

export const rand = (n: number) => Math.floor(Math.random() * n);
export const roll = ([n, d, b]: Dice) => {
  let t = b;
  for (let i = 0; i < n; i++) t += 1 + rand(d);
  return t;
};
export const chance = (pct: number) => Math.random() * 100 < pct;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function charAtk(c: Character) {
  return Math.floor(CLASSES[c.cls].atkPerLevel * c.level) + statBonus(c.stats.des) + 1;
}
export function charDef(c: Character, bonus = 0) {
  return CLASSES[c.cls].baseDef + c.armorDef + statBonus(c.stats.des) + bonus;
}
export function hitChance(atk: number, def: number) {
  return clamp(62 + (atk - def) * 6, 5, 95);
}
export function meleeDamage(c: Character) {
  return Math.max(1, roll(c.weapon.dmg) + statBonus(c.stats.for));
}

export const alive = (c: Character) => c.status !== 'dead';
export const canAct = (c: Character) => c.status === 'ok';

/** Indici dei personaggi in prima fila: i primi tre ancora vivi. */
export function frontRow(party: Character[]) {
  return party.map((c, i) => ({ c, i })).filter(e => alive(e.c)).slice(0, 3).map(e => e.i);
}

/** Sale di livello finché l'esperienza lo permette. Restituisce le righe da mostrare. */
export function levelUp(c: Character): string[] {
  const out: string[] = [];
  while (c.xp >= xpForLevel(c.level + 1)) {
    c.level++;
    const gain = Math.max(1, 1 + rand(CLASSES[c.cls].hitDie) + statBonus(c.stats.tem));
    c.maxHp += gain;
    const ups: string[] = [];
    for (const k of Object.keys(c.stats) as (keyof typeof c.stats)[]) {
      if (c.stats[k] < 18 && chance(30)) { c.stats[k]++; ups.push(k.toUpperCase()); }
    }
    if (c.maxCharges > 0) c.maxCharges += 1;
    out.push(`${c.name} sale al livello ${c.level}! +${gain} PV${ups.length ? ', migliora ' + ups.join(' ') : ''}.`);
  }
  return out;
}
